import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeLambdaReturn } from './handler';

test('decodes Lambda responses whose handler returns a JSON string', () => {
  assert.equal(decodeLambdaReturn(JSON.stringify('{"alternateLives":[1,2,3]}')), '{"alternateLives":[1,2,3]}');
});

test('serializes object Lambda responses and preserves raw text fallbacks', () => {
  assert.equal(decodeLambdaReturn('{"jobId":"job-1"}'), '{"jobId":"job-1"}');
  assert.equal(decodeLambdaReturn('not-json'), 'not-json');
});
