import { createHash } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import type { Handler } from 'aws-lambda';
import { normalizeLanguage } from '../_shared/languages';

const defaultDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const defaultSfn = new SFNClient({});
const DEFAULT_TABLE_NAME = process.env.GENERATION_JOBS_TABLE_NAME;
const DEFAULT_STATE_MACHINE_ARN = process.env.GENERATION_STATE_MACHINE_ARN;
const JOB_TTL_SECONDS = 30 * 24 * 60 * 60;

export type JobStatus = 'QUEUED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type Job = {
  jobId: string;
  userId: string;
  status: JobStatus;
  currentStage: string;
  progressPercentage: number;
  createdAt: string;
  updatedAt: string;
  expiresAt?: number;
  completedAt?: string;
  errorMessage?: string;
  failedStage?: string;
  retryCount: number;
  story?: string;
  gender?: string;
  language?: string;
  resultPayload?: string;
  idempotencyKey?: string;
  executionArn?: string;
};

export type GenerationJobEvent = {
  arguments?: {
    operation?: string;
    story?: string;
    gender?: string;
    language?: string;
    jobId?: string;
    idempotencyKey?: string;
  };
  identity?: { sub?: string; username?: string; claims?: Record<string, unknown> };
};

export interface GenerationJobsDeps {
  db: { send: (cmd: unknown) => Promise<unknown> };
  sfn: { send: (cmd: unknown) => Promise<unknown> };
  tableName?: string;
  stateMachineArn?: string;
}

function getDefaultDeps(): GenerationJobsDeps {
  return {
    db: defaultDb as unknown as GenerationJobsDeps['db'],
    sfn: defaultSfn as unknown as GenerationJobsDeps['sfn'],
    tableName: process.env.GENERATION_JOBS_TABLE_NAME ?? DEFAULT_TABLE_NAME,
    stateMachineArn: process.env.GENERATION_STATE_MACHINE_ARN ?? DEFAULT_STATE_MACHINE_ARN,
  };
}

export function publicJob(job: Job, includeResult = false) {
  return {
    jobId: job.jobId,
    status: job.status,
    currentStage: job.currentStage,
    progressPercentage: job.progressPercentage,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    completedAt: job.completedAt || null,
    errorMessage: job.errorMessage || null,
    failedStage: job.failedStage || null,
    retryCount: job.retryCount || 0,
    language: job.language || 'en',
    ...(includeResult && job.status === 'COMPLETED' && job.resultPayload ? { resultPayload: job.resultPayload } : {}),
  };
}

export function validateStartRequest(story: string, idempotencyKey: string) {
  const cleanStory = story.trim();
  const cleanKey = idempotencyKey.trim();
  if (cleanStory.length < 1 || cleanStory.length > 600) {
    throw new Error('Your story must be between 1 and 600 characters.');
  }
  if (!/^[A-Za-z0-9_-]{12,80}$/.test(cleanKey)) {
    throw new Error('A valid generation request key is required.');
  }
  return { story: cleanStory, idempotencyKey: cleanKey };
}

export function getStableJobId(userId: string, idempotencyKey: string) {
  return createHash('sha256').update(`${userId}#${idempotencyKey}`).digest('hex');
}

export function computeExpiresAt(nowMs = Date.now()): number {
  return Math.floor(nowMs / 1000) + JOB_TTL_SECONDS;
}

async function startExecution(job: Job, deps: GenerationJobsDeps, executionName = job.jobId) {
  if (!deps.stateMachineArn) throw new Error('Generation workflow is not configured.');
  const input = JSON.stringify({ jobId: job.jobId, userId: job.userId });
  const started = (await deps.sfn.send(
    new StartExecutionCommand({ stateMachineArn: deps.stateMachineArn, name: executionName, input })
  )) as { executionArn?: string };
  await deps.db.send(
    new UpdateCommand({
      TableName: deps.tableName,
      Key: { userId: job.userId, jobId: job.jobId },
      UpdateExpression: 'SET executionArn = :arn, #status = :queued, updatedAt = :now',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: {
        ':arn': started.executionArn,
        ':queued': 'QUEUED',
        ':now': new Date().toISOString(),
      },
    })
  );
}

export function createGenerationJobsHandler(
  depsProvider: () => GenerationJobsDeps = getDefaultDeps
): Handler<GenerationJobEvent, string> {
  return async (event) => {
    const deps = depsProvider();
    if (!deps.tableName) throw new Error('Generation job storage is not configured.');
    const args = event.arguments || {};
    const userId =
      event.identity?.sub || (typeof event.identity?.claims?.sub === 'string' ? event.identity.claims.sub : '');
    if (!userId) throw new Error('Sign in to manage museum generation jobs.');
    const operation = args.operation || 'status';

    if (operation === 'start') {
      const { story, idempotencyKey } = validateStartRequest(args.story || '', args.idempotencyKey || '');
      const scopedKey = `${userId}#${idempotencyKey}`;
      const stableJobId = getStableJobId(userId, idempotencyKey);
      let existing: { Item?: Job };
      try {
        existing = (await deps.db.send(
          new GetCommand({ TableName: deps.tableName, Key: { userId, jobId: stableJobId } })
        )) as { Item?: Job };
      } catch (error) {
        console.error('Could not read the generation request record', error);
        throw new Error('We could not check this generation request. Please try again.');
      }
      if (existing.Item) return JSON.stringify(publicJob(existing.Item, true));

      const now = new Date().toISOString();
      const job: Job = {
        jobId: stableJobId,
        userId,
        status: 'QUEUED',
        currentStage: 'Waiting to start',
        progressPercentage: 0,
        createdAt: now,
        updatedAt: now,
        expiresAt: computeExpiresAt(),
        retryCount: 0,
        story,
        gender: args.gender || '',
        language: normalizeLanguage(args.language),
        idempotencyKey: scopedKey,
      };
      try {
        await deps.db.send(
          new PutCommand({
            TableName: deps.tableName,
            Item: job,
            ConditionExpression: 'attribute_not_exists(jobId)',
          })
        );
      } catch (error) {
        try {
          const duplicate = (await deps.db.send(
            new GetCommand({ TableName: deps.tableName, Key: { userId, jobId: stableJobId } })
          )) as { Item?: Job };
          if (duplicate.Item) return JSON.stringify(publicJob(duplicate.Item, true));
        } catch (readError) {
          console.error('Could not resolve a duplicate generation request', readError);
        }
        console.error('Could not create the generation request record', error);
        throw new Error('We could not save this generation request. Please try again.');
      }
      try {
        await startExecution(job, deps);
      } catch (error) {
        await deps.db
          .send(
            new UpdateCommand({
              TableName: deps.tableName,
              Key: { userId, jobId: job.jobId },
              UpdateExpression: 'SET #status = :failed, currentStage = :stage, errorMessage = :message, updatedAt = :now',
              ExpressionAttributeNames: { '#status': 'status' },
              ExpressionAttributeValues: {
                ':failed': 'FAILED',
                ':stage': 'Unable to start generation',
                ':message': 'We could not start this museum generation. Please try again.',
                ':now': new Date().toISOString(),
              },
            })
          )
          .catch(() => undefined);
        console.error('Could not start generation execution', error);
        throw new Error('We could not start this museum generation. Please try again.');
      }
      return JSON.stringify(publicJob(job));
    }

    const jobId = args.jobId?.trim();
    if (!jobId) throw new Error('Generation job ID is required.');
    let result: { Item?: Job };
    try {
      result = (await deps.db.send(
        new GetCommand({ TableName: deps.tableName, Key: { userId, jobId } })
      )) as { Item?: Job };
    } catch (error) {
      console.error('Could not read a generation job', { jobId, error });
      throw new Error('We could not check this generation job. Please try again.');
    }
    const job = result.Item;
    if (!job) throw new Error('Generation job not found.');

    if (operation === 'retry') {
      if (job.status !== 'FAILED') throw new Error('Only failed generation jobs can be retried.');
      const retryCount = (job.retryCount || 0) + 1;
      const executionName = `${job.jobId}-retry-${retryCount}`;
      try {
        await deps.db.send(
          new UpdateCommand({
            TableName: deps.tableName,
            Key: { userId, jobId },
            UpdateExpression:
              'SET #status = :queued, currentStage = :stage, progressPercentage = :progress, retryCount = :retry, updatedAt = :now REMOVE errorMessage, completedAt, failedStage',
            ConditionExpression: '#status = :failed',
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: {
              ':failed': 'FAILED',
              ':queued': 'QUEUED',
              ':stage': 'Restarting generation',
              ':progress': 0,
              ':retry': retryCount,
              ':now': new Date().toISOString(),
            },
          })
        );
      } catch (error) {
        console.error('Could not prepare a generation retry', { jobId, error });
        throw new Error('This generation job changed before the retry could start. Check its status and try again.');
      }
      try {
        await startExecution({ ...job, retryCount }, deps, executionName);
      } catch (error) {
        await deps.db
          .send(
            new UpdateCommand({
              TableName: deps.tableName,
              Key: { userId, jobId },
              UpdateExpression: 'SET #status = :failed, currentStage = :stage, errorMessage = :message, updatedAt = :now',
              ExpressionAttributeNames: { '#status': 'status' },
              ExpressionAttributeValues: {
                ':failed': 'FAILED',
                ':stage': 'Unable to restart generation',
                ':message': 'We could not restart this museum generation. Please try again.',
                ':now': new Date().toISOString(),
              },
            })
          )
          .catch(() => undefined);
        console.error('Could not restart generation execution', error);
        throw new Error('We could not restart this museum generation. Please try again.');
      }
      return JSON.stringify({
        ...publicJob(job),
        status: 'QUEUED',
        currentStage: 'Restarting generation',
        progressPercentage: 0,
        retryCount,
      });
    }
    if (operation !== 'status') throw new Error('Unsupported generation job operation.');
    return JSON.stringify(publicJob(job, true));
  };
}

export const handler: Handler<GenerationJobEvent, string> = createGenerationJobsHandler();
