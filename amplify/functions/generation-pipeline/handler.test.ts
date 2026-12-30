import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildJobUpdateInput, createPipelineHandler, decodeLambdaReturn, readGeneratedMuseum, type PipelineDeps } from './handler';

test('decodes Lambda string returns and serializes object responses', () => {
  assert.equal(decodeLambdaReturn(JSON.stringify('{"alternateLives":[1,2,3]}')), '{"alternateLives":[1,2,3]}');
  assert.equal(decodeLambdaReturn('{"jobId":"job-1"}'), '{"jobId":"job-1"}');
  assert.equal(decodeLambdaReturn('not-json'), 'not-json');
});

test('job update omits empty name aliases', () => {
  const update = buildJobUpdateInput({ userId: 'user-1', jobId: 'job-1' }, { ':progress': 94 }, 'SET progress = :progress', {}, 'jobs');
  assert.equal('ExpressionAttributeNames' in update, false);
});

test('generated museum result stays timeline-free and completes without a timeline invoke', async () => {
  let storedJob: Record<string, unknown> = { jobId: 'job-1', userId: 'user-1', story: 'A story', language: 'fr' };
  const generated = { alternateLives: [{ id: 'life-1', title: 'The Artist' }, { id: 'life-2' }, { id: 'life-3' }] };
  const invoked: string[] = [];
  const deps: PipelineDeps = {
    tableName: 'jobs', generateMuseumFunction: 'museum',
    db: { async send(command: unknown) {
      const cmd = command as { constructor?: { name?: string }; input?: Record<string, unknown> };
      if (cmd.constructor?.name === 'GetCommand') return { Item: storedJob };
      if (cmd.constructor?.name === 'UpdateCommand') {
        const values = cmd.input?.ExpressionAttributeValues as Record<string, unknown>;
        if (values?.[':payload']) storedJob.resultPayload = values[':payload'];
        if (values?.[':status']) storedJob.status = values[':status'];
        if (values?.[':progress']) storedJob.progressPercentage = values[':progress'];
        if (values?.[':stage']) storedJob.currentStage = values[':stage'];
      }
      return {};
    } },
    lambda: { async send(command: unknown) {
      const input = (command as { input?: { FunctionName?: string } }).input;
      invoked.push(input?.FunctionName || '');
      return { Payload: Buffer.from(JSON.stringify(JSON.stringify(generated))) };
    } },
  };
  const handler = createPipelineHandler(() => deps);
  await handler({ operation: 'generate', jobId: 'job-1', userId: 'user-1' }, {} as never, () => {});
  assert.deepEqual(invoked, ['museum']);
  const payload = JSON.parse(String(storedJob.resultPayload));
  assert.ok(payload.alternateLives.every((life: Record<string, unknown>) => !('timeline' in life)));
  assert.equal(storedJob.currentStage, 'Alternate lives are ready');

  await handler({ operation: 'complete', jobId: 'job-1', userId: 'user-1' }, {} as never, () => {});
  assert.equal(storedJob.status, 'COMPLETED');
  assert.ok(JSON.parse(String(storedJob.resultPayload)).alternateLives.every((life: Record<string, unknown>) => !('timeline' in life)));
  assert.deepEqual(readGeneratedMuseum(storedJob as never), JSON.parse(String(storedJob.resultPayload)));
});
