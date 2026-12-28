import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ConverseCommand, type BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { evaluateAndImprove } from './evaluation';
import fixtures from './evaluation-fixtures.json';

function clientWith(responses: string[]) {
  const calls: ConverseCommand[] = [];
  const client = {
    send: async (command: ConverseCommand) => {
      calls.push(command);
      const text = responses.shift();
      if (!text) throw new Error('Unexpected model call.');
      return { output: { message: { content: [{ text }] } } };
    },
  } as unknown as BedrockRuntimeClient;
  return { client, calls };
}

function evaluation(lives: Array<{ id: string }>, score: number) {
  return JSON.stringify({ evaluations: lives.map(({ id }) => ({
    lifeId: id,
    scores: {
      personalityConsistency: score,
      uniqueness: score,
      narrativeCoherence: score,
      originalStoryRelevance: score,
    },
    issues: [], strengths: ['Specific story connection'], recommendations: [],
  })) });
}

test('strong comparative fixture is kept unchanged without repair', async () => {
  const { client, calls } = clientWith([evaluation(fixtures.highQuality, 92)]);
  const result = await evaluateAndImprove(client, 'test-model', fixtures.story, fixtures.highQuality);
  assert.equal(result.evaluation.status, 'EXCELLENT');
  assert.equal(result.evaluation.evaluations.length, 3);
  assert.deepEqual(result.lives, fixtures.highQuality);
  assert.equal(calls.length, 1);
  assert.match(calls[0].input.system?.[0]?.text || '', /Compare uniqueness across all three/);
});

test('low scores trigger one targeted repair and a verification evaluation', async () => {
  const edits = JSON.stringify({ alternateLives: [{
    id: fixtures.intentionallyFlawed[0].id,
    bio: 'A corrected biography with a plausible timeline and consistent values.',
  }] });
  const { client, calls } = clientWith([
    evaluation(fixtures.intentionallyFlawed, 52),
    edits,
    evaluation(fixtures.intentionallyFlawed, 78),
  ]);
  const result = await evaluateAndImprove(client, 'test-model', fixtures.story, fixtures.intentionallyFlawed);
  assert.equal(calls.length, 3);
  assert.equal(result.evaluation.attempts, 1);
  assert.equal(result.evaluation.overallScore, 78);
  assert.equal(result.lives[0].bio, 'A corrected biography with a plausible timeline and consistent values.');
  assert.equal(result.lives[1], fixtures.intentionallyFlawed[1]);
  assert.match(calls[1].input.system?.[0]?.text || '', /only targeted edits/);
});

test('malformed model JSON is reported as unavailable and preserves the lives', async () => {
  const { client } = clientWith(['not json']);
  const result = await evaluateAndImprove(client, 'test-model', fixtures.story, fixtures.highQuality);
  assert.equal(result.evaluation.status, 'UNAVAILABLE');
  assert.equal(result.evaluation.overallScore, null);
  assert.deepEqual(result.lives, fixtures.highQuality);
});
