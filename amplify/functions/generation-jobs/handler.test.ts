import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getStableJobId, publicJob, validateStartRequest } from './handler';

test('generation requests validate story size and require an idempotency key', () => {
  assert.deepEqual(validateStartRequest('  A dream worth exploring  ', 'request-key-123'), {
    story: 'A dream worth exploring', idempotencyKey: 'request-key-123',
  });
  assert.throws(() => validateStartRequest('', 'request-key-123'), /between 1 and 600 characters/);
  assert.throws(() => validateStartRequest('A story', 'short'), /request key is required/);
  assert.throws(() => validateStartRequest('x'.repeat(601), 'request-key-123'), /between 1 and 600 characters/);
});

test('job IDs are idempotent within one user and isolated across users', () => {
  assert.equal(getStableJobId('user-a', 'request-key-123'), getStableJobId('user-a', 'request-key-123'));
  assert.notEqual(getStableJobId('user-a', 'request-key-123'), getStableJobId('user-b', 'request-key-123'));
});

test('public status omits content until completion and only returns content when requested', () => {
  const job = {
    jobId: 'job-a', userId: 'user-a', status: 'IN_PROGRESS' as const,
    currentStage: 'Writing lives', progressPercentage: 30,
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:01:00Z',
    retryCount: 0, story: 'private story', resultPayload: '{"secret":true}',
  };
  assert.equal('resultPayload' in publicJob(job, true), false);
  assert.deepEqual(publicJob({ ...job, status: 'COMPLETED' }, true).resultPayload, '{"secret":true}');
  assert.equal('userId' in publicJob(job, true), false);
  assert.equal('story' in publicJob(job, true), false);
});
