import { createHash } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import type { Handler } from 'aws-lambda';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sfn = new SFNClient({});
const tableName = process.env.GENERATION_JOBS_TABLE_NAME;
const stateMachineArn = process.env.GENERATION_STATE_MACHINE_ARN;

type JobStatus = 'QUEUED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
type Job = {
  jobId: string; userId: string; status: JobStatus; currentStage: string;
  progressPercentage: number; createdAt: string; updatedAt: string;
  completedAt?: string; errorMessage?: string; failedStage?: string; retryCount: number;
  story?: string; gender?: string; resultPayload?: string; idempotencyKey?: string;
  executionArn?: string;
};
type Event = {
  arguments?: { operation?: string; story?: string; gender?: string; jobId?: string; idempotencyKey?: string };
  identity?: { sub?: string; username?: string; claims?: Record<string, unknown> };
};

export function publicJob(job: Job, includeResult = false) {
  return {
    jobId: job.jobId, status: job.status, currentStage: job.currentStage,
    progressPercentage: job.progressPercentage, createdAt: job.createdAt,
    updatedAt: job.updatedAt, completedAt: job.completedAt || null,
    errorMessage: job.errorMessage || null, failedStage: job.failedStage || null,
    retryCount: job.retryCount || 0,
    ...(includeResult && job.status === 'COMPLETED' && job.resultPayload ? { resultPayload: job.resultPayload } : {}),
  };
}

export function validateStartRequest(story: string, idempotencyKey: string) {
  const cleanStory = story.trim();
  const cleanKey = idempotencyKey.trim();
  if (cleanStory.length < 1 || cleanStory.length > 600) throw new Error('Your story must be between 1 and 600 characters.');
  if (!/^[A-Za-z0-9_-]{12,80}$/.test(cleanKey)) throw new Error('A valid generation request key is required.');
  return { story: cleanStory, idempotencyKey: cleanKey };
}

export function getStableJobId(userId: string, idempotencyKey: string) {
  return createHash('sha256').update(`${userId}#${idempotencyKey}`).digest('hex');
}

async function startExecution(job: Job, executionName = job.jobId) {
  if (!stateMachineArn) throw new Error('Generation workflow is not configured.');
  const input = JSON.stringify({ jobId: job.jobId, userId: job.userId });
  const started = await sfn.send(new StartExecutionCommand({ stateMachineArn, name: executionName, input }));
  await db.send(new UpdateCommand({
    TableName: tableName, Key: { userId: job.userId, jobId: job.jobId },
    UpdateExpression: 'SET executionArn = :arn, #status = :queued, updatedAt = :now',
    ExpressionAttributeNames: { '#status': 'status' },
    ExpressionAttributeValues: { ':arn': started.executionArn, ':queued': 'QUEUED', ':now': new Date().toISOString() },
  }));
}

export const handler: Handler<Event, string> = async (event) => {
  if (!tableName) throw new Error('Generation job storage is not configured.');
  const args = event.arguments || {};
  const userId = event.identity?.sub || (typeof event.identity?.claims?.sub === 'string' ? event.identity.claims.sub : '');
  if (!userId) throw new Error('Sign in to manage museum generation jobs.');
  const operation = args.operation || 'status';

  if (operation === 'start') {
    const { story, idempotencyKey } = validateStartRequest(args.story || '', args.idempotencyKey || '');
    const scopedKey = `${userId}#${idempotencyKey}`;
    const stableJobId = getStableJobId(userId, idempotencyKey);
    let existing;
    try {
      existing = await db.send(new GetCommand({ TableName: tableName, Key: { userId, jobId: stableJobId } }));
    } catch (error) {
      console.error('Could not read the generation request record', error);
      throw new Error('We could not check this generation request. Please try again.');
    }
    if (existing.Item) return JSON.stringify(publicJob(existing.Item as Job, true));

    const now = new Date().toISOString();
    const job: Job = {
      jobId: stableJobId, userId, status: 'QUEUED', currentStage: 'Waiting to start',
      progressPercentage: 0, createdAt: now, updatedAt: now, retryCount: 0,
      story, gender: args.gender || '', idempotencyKey: scopedKey,
    };
    try {
      await db.send(new PutCommand({ TableName: tableName, Item: job, ConditionExpression: 'attribute_not_exists(jobId)' }));
    } catch (error) {
      try {
        const duplicate = await db.send(new GetCommand({ TableName: tableName, Key: { userId, jobId: stableJobId } }));
        if (duplicate.Item) return JSON.stringify(publicJob(duplicate.Item as Job, true));
      } catch (readError) {
        console.error('Could not resolve a duplicate generation request', readError);
      }
      console.error('Could not create the generation request record', error);
      throw new Error('We could not save this generation request. Please try again.');
    }
    try {
      await startExecution(job);
    } catch (error) {
      await db.send(new UpdateCommand({
        TableName: tableName, Key: { userId, jobId: job.jobId },
        UpdateExpression: 'SET #status = :failed, currentStage = :stage, errorMessage = :message, updatedAt = :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':failed': 'FAILED', ':stage': 'Unable to start generation', ':message': 'We could not start this museum generation. Please try again.', ':now': new Date().toISOString() },
      })).catch(() => undefined);
      console.error('Could not start generation execution', error);
      throw new Error('We could not start this museum generation. Please try again.');
    }
    return JSON.stringify(publicJob(job));
  }

  const jobId = args.jobId?.trim();
  if (!jobId) throw new Error('Generation job ID is required.');
  let result;
  try {
    result = await db.send(new GetCommand({ TableName: tableName, Key: { userId, jobId } }));
  } catch (error) {
    console.error('Could not read a generation job', { jobId, error });
    throw new Error('We could not check this generation job. Please try again.');
  }
  const job = result.Item as Job | undefined;
  if (!job) throw new Error('Generation job not found.');

  if (operation === 'retry') {
    if (job.status !== 'FAILED') throw new Error('Only failed generation jobs can be retried.');
    const retryCount = (job.retryCount || 0) + 1;
    const executionName = `${job.jobId}-retry-${retryCount}`;
    try {
      await db.send(new UpdateCommand({
      TableName: tableName, Key: { userId, jobId },
      UpdateExpression: 'SET #status = :queued, currentStage = :stage, progressPercentage = :progress, retryCount = :retry, updatedAt = :now REMOVE errorMessage, completedAt, failedStage',
      ConditionExpression: '#status = :failed',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':failed': 'FAILED', ':queued': 'QUEUED', ':stage': 'Restarting generation', ':progress': 0, ':retry': retryCount, ':now': new Date().toISOString() },
      }));
    } catch (error) {
      console.error('Could not prepare a generation retry', { jobId, error });
      throw new Error('This generation job changed before the retry could start. Check its status and try again.');
    }
    try {
      await startExecution({ ...job, retryCount }, executionName);
    } catch (error) {
      await db.send(new UpdateCommand({
        TableName: tableName, Key: { userId, jobId },
        UpdateExpression: 'SET #status = :failed, currentStage = :stage, errorMessage = :message, updatedAt = :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':failed': 'FAILED', ':stage': 'Unable to restart generation', ':message': 'We could not restart this museum generation. Please try again.', ':now': new Date().toISOString() },
      })).catch(() => undefined);
      console.error('Could not restart generation execution', error);
      throw new Error('We could not restart this museum generation. Please try again.');
    }
    return JSON.stringify({ ...publicJob(job), status: 'QUEUED', currentStage: 'Restarting generation', progressPercentage: 0, retryCount });
  }
  if (operation !== 'status') throw new Error('Unsupported generation job operation.');
  return JSON.stringify(publicJob(job, true));
};
