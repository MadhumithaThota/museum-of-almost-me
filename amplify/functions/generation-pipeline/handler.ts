import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { LambdaClient, InvokeCommand } from '@aws-sdk/client-lambda';
import type { Handler } from 'aws-lambda';
import { normalizeLanguage } from '../_shared/languages';

const defaultDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const defaultLambda = new LambdaClient({});
const DEFAULT_TABLE_NAME = process.env.GENERATION_JOBS_TABLE_NAME;
const DEFAULT_GENERATE_MUSEUM_FN = process.env.GENERATE_MUSEUM_FUNCTION_NAME;

export type Job = {
  jobId: string;
  userId: string;
  story: string;
  gender?: string;
  language?: string;
  resultPayload?: string;
  currentStage?: string;
  retryCount?: number;
};

export type PipelineEvent = {
  operation: 'validate' | 'generate' | 'complete' | 'fail';
  jobId: string;
  userId: string;
  error?: { Error?: string; Cause?: string };
};

export interface PipelineDeps {
  db: { send: (cmd: unknown) => Promise<unknown> };
  lambda: { send: (cmd: unknown) => Promise<unknown> };
  tableName?: string;
  generateMuseumFunction?: string;
}

function getDefaultDeps(): PipelineDeps {
  return {
    db: defaultDb as unknown as PipelineDeps['db'],
    lambda: defaultLambda as unknown as PipelineDeps['lambda'],
    tableName: process.env.GENERATION_JOBS_TABLE_NAME ?? DEFAULT_TABLE_NAME,
    generateMuseumFunction: process.env.GENERATE_MUSEUM_FUNCTION_NAME ?? DEFAULT_GENERATE_MUSEUM_FN,
  };
}

export function buildJobUpdateInput(
  job: Pick<Job, 'userId' | 'jobId'>,
  values: Record<string, unknown>,
  expression: string,
  names?: Record<string, string>,
  targetTableName = process.env.GENERATION_JOBS_TABLE_NAME ?? DEFAULT_TABLE_NAME
): {
  TableName: string | undefined;
  Key: { userId: string; jobId: string };
  UpdateExpression: string;
  ExpressionAttributeNames?: Record<string, string>;
  ExpressionAttributeValues: Record<string, unknown>;
} {
  return {
    TableName: targetTableName,
    Key: { userId: job.userId, jobId: job.jobId },
    UpdateExpression: expression,
    ...(names && Object.keys(names).length > 0 ? { ExpressionAttributeNames: names } : {}),
    ExpressionAttributeValues: { ...values, ':now': new Date().toISOString() },
  };
}

export function readGeneratedMuseum(job: Job) {
  if (!job.resultPayload) throw new Error('Generated museum data is missing.');
  const generated = JSON.parse(job.resultPayload) as {
    alternateLives?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  if (!Array.isArray(generated.alternateLives)) {
    throw new Error('Museum generation returned an invalid result.');
  }
  return generated;
}

export function decodeLambdaReturn(text: string): string {
  try {
    const decoded = JSON.parse(text);
    return typeof decoded === 'string' ? decoded : JSON.stringify(decoded);
  } catch {
    return text;
  }
}

async function readJob(jobId: string, userId: string, deps: PipelineDeps): Promise<Job> {
  const result = (await deps.db.send(
    new GetCommand({ TableName: deps.tableName, Key: { userId, jobId } })
  )) as { Item?: Job };
  if (!result.Item) throw new Error('Generation job no longer exists.');
  return result.Item;
}

async function update(
  job: Pick<Job, 'userId' | 'jobId'>,
  values: Record<string, unknown>,
  expression: string,
  deps: PipelineDeps,
  names?: Record<string, string>
) {
  await deps.db.send(new UpdateCommand(buildJobUpdateInput(job, values, expression, names, deps.tableName)));
}

async function invoke(functionName: string, payload: unknown, deps: PipelineDeps): Promise<string> {
  const response = (await deps.lambda.send(
    new InvokeCommand({
      FunctionName: functionName,
      InvocationType: 'RequestResponse',
      Payload: Buffer.from(JSON.stringify(payload)),
    })
  )) as { FunctionError?: string; Payload?: Uint8Array };
  if (response.FunctionError) throw new Error('A generation stage failed.');
  const text = response.Payload ? Buffer.from(response.Payload).toString('utf8') : '';
  if (!text) throw new Error('A generation stage returned no content.');
  return decodeLambdaReturn(text);
}

export function createPipelineHandler(
  depsProvider: () => PipelineDeps = getDefaultDeps
): Handler<PipelineEvent, { jobId: string; userId: string }> {
  return async (event) => {
    const deps = depsProvider();
    if (!deps.tableName) throw new Error('Generation job storage is not configured.');
    const job = await readJob(event.jobId, event.userId, deps);
    const language = normalizeLanguage(job.language);

    if (event.operation === 'validate') {
      if (job.story.trim().length < 1 || job.story.trim().length > 600) {
        throw new Error('Story validation failed.');
      }
      await update(
        job,
        { ':status': 'IN_PROGRESS', ':stage': 'Preparing your three alternate lives', ':progress': 5 },
        'SET #status = :status, currentStage = :stage, progressPercentage = :progress, updatedAt = :now',
        deps,
        { '#status': 'status' }
      );
      return { jobId: job.jobId, userId: job.userId };
    }

    if (event.operation === 'generate') {
      if (job.resultPayload) {
        return { jobId: job.jobId, userId: job.userId };
      }
      if (!deps.generateMuseumFunction) throw new Error('Museum generation is not configured.');
      await update(
        job,
        { ':stage': 'Creating identities, stories, memories, and consistency review', ':progress': 18 },
        'SET currentStage = :stage, progressPercentage = :progress, updatedAt = :now',
        deps
      );
      const raw = await invoke(
        deps.generateMuseumFunction,
        { arguments: { story: job.story, gender: job.gender, language } },
        deps
      );
      const generated = JSON.parse(raw) as { alternateLives?: unknown[] };
      if (!Array.isArray(generated.alternateLives) || generated.alternateLives.length !== 3) {
        throw new Error('Museum generation returned an invalid result.');
      }
      await update(
        job,
        {
          ':payload': JSON.stringify(generated),
          ':stage': 'Alternate lives are ready',
          ':progress': 94,
        },
        'SET resultPayload = :payload, currentStage = :stage, progressPercentage = :progress, updatedAt = :now',
        deps
      );
      return { jobId: job.jobId, userId: job.userId };
    }

    if (event.operation === 'complete') {
      const generated = readGeneratedMuseum(job);
      await update(
        job,
        {
          ':payload': JSON.stringify(generated),
          ':status': 'COMPLETED',
          ':stage': 'Your museum is ready',
          ':progress': 100,
          ':completed': new Date().toISOString(),
        },
        'SET resultPayload = :payload, #status = :status, currentStage = :stage, progressPercentage = :progress, completedAt = :completed, updatedAt = :now',
        deps,
        { '#status': 'status' }
      );
      return { jobId: job.jobId, userId: job.userId };
    }

    if (event.operation === 'fail') {
      console.error('Museum generation workflow failed', {
        jobId: job.jobId,
        cause: event.error?.Cause,
        error: event.error?.Error,
      });
      const failedStage = job.currentStage || 'Preparing your museum';
      await update(
        job,
        {
          ':status': 'FAILED',
          ':stage': `Generation paused during ${failedStage}`,
          ':failedStage': failedStage,
          ':message': 'We could not finish this museum yet. Your completed stages are saved, and you can retry safely.',
          ':retry': job.retryCount || 0,
        },
        'SET #status = :status, currentStage = :stage, failedStage = :failedStage, errorMessage = :message, retryCount = :retry, updatedAt = :now',
        deps,
        { '#status': 'status' }
      );
      return { jobId: job.jobId, userId: job.userId };
    }

    throw new Error('Unsupported generation stage.');
  };
}

export const handler: Handler<PipelineEvent, { jobId: string; userId: string }> =
  createPipelineHandler();
