import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { LambdaClient, InvokeCommand } from '@aws-sdk/client-lambda';
import type { Handler } from 'aws-lambda';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const lambda = new LambdaClient({});
const tableName = process.env.GENERATION_JOBS_TABLE_NAME;
const generateMuseumFunction = process.env.GENERATE_MUSEUM_FUNCTION_NAME;
const generateTimelineFunction = process.env.GENERATE_LIFE_TIMELINE_FUNCTION_NAME;
type Job = { jobId: string; userId: string; story: string; gender?: string; resultPayload?: string; currentStage?: string; retryCount?: number };
type Event = { operation: 'validate' | 'generate' | 'timelines' | 'complete' | 'fail'; jobId: string; userId: string; error?: { Error?: string; Cause?: string } };

async function readJob(jobId: string, userId: string): Promise<Job> {
  const result = await db.send(new GetCommand({ TableName: tableName, Key: { userId, jobId } }));
  if (!result.Item) throw new Error('Generation job no longer exists.');
  return result.Item as Job;
}

async function update(job: Job, values: Record<string, unknown>, expression: string, names: Record<string, string> = {}) {
  await db.send(new UpdateCommand({
    TableName: tableName, Key: { userId: job.userId, jobId: job.jobId },
    UpdateExpression: expression,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: { ...values, ':now': new Date().toISOString() },
  }));
}

export function decodeLambdaReturn(text: string): string {
  try {
    const decoded = JSON.parse(text);
    return typeof decoded === 'string' ? decoded : JSON.stringify(decoded);
  } catch {
    return text;
  }
}

async function invoke(functionName: string, payload: unknown): Promise<string> {
  const response = await lambda.send(new InvokeCommand({ FunctionName: functionName, InvocationType: 'RequestResponse', Payload: Buffer.from(JSON.stringify(payload)) }));
  if (response.FunctionError) throw new Error('A generation stage failed.');
  const text = response.Payload ? Buffer.from(response.Payload).toString('utf8') : '';
  if (!text) throw new Error('A generation stage returned no content.');
  return decodeLambdaReturn(text);
}

export const handler: Handler<Event, { jobId: string }> = async (event) => {
  if (!tableName) throw new Error('Generation job storage is not configured.');
  const job = await readJob(event.jobId, event.userId);
  if (event.operation === 'validate') {
    if (job.story.trim().length < 1 || job.story.trim().length > 600) throw new Error('Story validation failed.');
    await update(job, { ':status': 'IN_PROGRESS', ':stage': 'Preparing your three alternate lives', ':progress': 5 }, 'SET #status = :status, currentStage = :stage, progressPercentage = :progress, updatedAt = :now', { '#status': 'status' });
    return { jobId: job.jobId };
  }
  if (event.operation === 'generate') {
    if (job.resultPayload) return { jobId: job.jobId };
    if (!generateMuseumFunction) throw new Error('Museum generation is not configured.');
    await update(job, { ':stage': 'Creating identities, stories, memories, and consistency review', ':progress': 18 }, 'SET currentStage = :stage, progressPercentage = :progress, updatedAt = :now');
    const raw = await invoke(generateMuseumFunction, { arguments: { story: job.story, gender: job.gender } });
    const generated = JSON.parse(raw);
    if (!Array.isArray(generated.alternateLives) || generated.alternateLives.length !== 3) throw new Error('Museum generation returned an invalid result.');
    await update(job, { ':payload': JSON.stringify(generated), ':stage': 'Alternate lives and consistency review complete', ':progress': 58 }, 'SET resultPayload = :payload, currentStage = :stage, progressPercentage = :progress, updatedAt = :now');
    return { jobId: job.jobId };
  }
  if (event.operation === 'timelines') {
    const current = await readJob(job.jobId, job.userId);
    if (!current.resultPayload) throw new Error('Generated museum data is missing.');
    const generated = JSON.parse(current.resultPayload);
    await update(current, { ':stage': 'Building interactive life timelines', ':progress': 65 }, 'SET currentStage = :stage, progressPercentage = :progress, updatedAt = :now');
    for (let index = 0; index < generated.alternateLives.length; index += 1) {
      const life = generated.alternateLives[index];
      if (Array.isArray(life.timeline?.events) && life.timeline.events.length >= 10) continue;
      if (!generateTimelineFunction) throw new Error('Life timeline generation is not configured.');
      const context = JSON.stringify({ story: current.story, life: { ...life, id: life.id, alternateLifeId: life.id } });
      const response = await invoke(generateTimelineFunction, { arguments: { context } });
      life.timeline = JSON.parse(response);
      generated.alternateLives[index] = life;
      await update(current, { ':payload': JSON.stringify(generated), ':stage': `Life timeline ${index + 1} of ${generated.alternateLives.length} complete`, ':progress': 68 + Math.round(((index + 1) / generated.alternateLives.length) * 25) }, 'SET resultPayload = :payload, currentStage = :stage, progressPercentage = :progress, updatedAt = :now');
    }
    return { jobId: job.jobId };
  }
  if (event.operation === 'complete') {
    await update(job, { ':status': 'COMPLETED', ':stage': 'Your museum is ready', ':progress': 100, ':completed': new Date().toISOString() }, 'SET #status = :status, currentStage = :stage, progressPercentage = :progress, completedAt = :completed, updatedAt = :now', { '#status': 'status' });
    return { jobId: job.jobId };
  }
  if (event.operation === 'fail') {
    console.error('Museum generation workflow failed', { jobId: job.jobId, cause: event.error?.Cause, error: event.error?.Error });
    const failedStage = job.currentStage || 'Preparing your museum';
    await update(job, { ':status': 'FAILED', ':stage': `Generation paused during ${failedStage}`, ':failedStage': failedStage, ':message': 'We could not finish this museum yet. Your completed stages are saved, and you can retry safely.', ':retry': (job.retryCount || 0) }, 'SET #status = :status, currentStage = :stage, failedStage = :failedStage, errorMessage = :message, retryCount = :retry, updatedAt = :now', { '#status': 'status' });
    return { jobId: job.jobId };
  }
  throw new Error('Unsupported generation workflow operation.');
};
