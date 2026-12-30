import assert from 'node:assert/strict';
import test from 'node:test';
import { computeExpiresAt, createGenerationJobsHandler, type GenerationJobsDeps } from './handler';

test('computeExpiresAt adds 30 days in epoch seconds', () => {
  const nowMs = 1_700_000_000_000;
  assert.equal(computeExpiresAt(nowMs), 1_700_000_000 + 30 * 24 * 60 * 60);
});

test('generation-jobs start stores normalized language and expiresAt TTL', async () => {
  let savedItem: Record<string, unknown> | undefined;
  const deps: GenerationJobsDeps = {
    tableName: 'GenerationJobsTable',
    stateMachineArn: 'arn:aws:states:ap-southeast-2:123456789012:stateMachine:test',
    db: {
      async send(cmd: unknown) {
        const name = (cmd as { constructor?: { name?: string }; input?: Record<string, unknown> }).constructor?.name;
        const input = (cmd as { input?: Record<string, unknown> }).input;
        if (name === 'GetCommand') return {};
        if (name === 'PutCommand') {
          savedItem = input?.Item as Record<string, unknown>;
        }
        return {};
      },
    },
    sfn: {
      async send() {
        return { executionArn: 'arn:aws:states:ap-southeast-2:123456789012:execution:test:1' };
      },
    },
  };

  const handler = createGenerationJobsHandler(() => deps);
  const raw = (await handler(
    {
      identity: { sub: 'user-123' },
      arguments: {
        operation: 'start',
        story: 'I always wanted to compose film music.',
        gender: 'Female',
        language: 'te',
        idempotencyKey: 'key_1234567890abcdef',
      },
    },
    {} as never,
    () => {}
  )) ?? '';

  const parsed = JSON.parse(raw) as { language?: string; status: string };
  assert.equal(parsed.status, 'QUEUED');
  assert.equal(parsed.language, 'te');
  assert.equal(savedItem?.language, 'te');
  assert.equal(typeof savedItem?.expiresAt, 'number');
  assert.ok((savedItem?.expiresAt as number) > Math.floor(Date.now() / 1000) + 29 * 24 * 3600);
});
