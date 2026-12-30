import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTimelineHandler, type TimelineDeps } from './handler';

const identity = { sub: 'user-1', username: 'madhan' };
const life = { id: 'life-db-1', owner: 'user-1::madhan', museumId: 'museum-1', title: 'The Baker', bio: 'A thoughtful baker.' };
const museum = { id: 'museum-1', owner: 'user-1::madhan', story: 'A bakery dream', language: 'en' };

function makeDeps(options: { timeline?: unknown; owner?: string; museumOwner?: string; lockAcquired?: boolean } = {}) {
  const storedLife: Record<string, unknown> = { ...life, ...(options.owner ? { owner: options.owner } : {}), ...(options.timeline ? { timeline: options.timeline } : {}) };
  const storedMuseum = { ...museum, ...(options.museumOwner ? { owner: options.museumOwner } : {}) };
  const updates: unknown[] = [];
  const calls: unknown[] = [];
  const deps: TimelineDeps = {
    modelId: 'apac.amazon.nova-lite-v1:0', now: () => Date.parse('2026-12-30T00:00:00Z'),
    async getLife() { return storedLife as never; },
    async getMuseum() { return storedMuseum; },
    async claimLock(_id, lockTime) { updates.push({ lockTime }); if (options.lockAcquired === false) return false; storedLife.timelineGeneratingAt = lockTime; return true; },
    async saveTimeline(_id, timeline) { updates.push({ timeline }); storedLife.timeline = timeline; delete storedLife.timelineGeneratingAt; },
    async clearLock() { delete storedLife.timelineGeneratingAt; },
    bedrock: { async send(command: unknown) {
      calls.push(command);
      return { usage: { inputTokens: 12, outputTokens: 20 }, output: { message: { content: [{ text: JSON.stringify({ events: Array.from({ length: 10 }, (_, index) => ({ id: `event-${index}`, title: `Moment ${index}`, description: `A meaningful moment ${index}.`, approximateAge: index + 10 })) }) }] } } };
    } },
  };
  return { deps, updates, calls, storedLife };
}

test('returns an existing timeline from cache without calling Bedrock', async () => {
  const existing = { events: [{ id: 'saved' }] };
  const { deps, calls, updates } = makeDeps({ timeline: existing });
  const output = await createTimelineHandler(() => deps)({ arguments: { alternateLifeId: life.id }, identity } as never, {} as never, () => {});
  const result = JSON.parse(output as string);
  assert.equal(result.cached, true);
  assert.equal(calls.length, 0);
  assert.equal(updates.length, 0);
});

test('checks ownership before reading/generating and rejects another owner', async () => {
  const { deps, calls } = makeDeps({ owner: 'other-user::someone' });
  await assert.rejects(async () => { await createTimelineHandler(() => deps)({ arguments: { alternateLifeId: life.id }, identity } as never, {} as never, () => {}); }, /access denied/);
  assert.equal(calls.length, 0);
});

test('rejects a timeline lock held by another request without calling Bedrock', async () => {
  const { deps, calls } = makeDeps({ lockAcquired: false });
  await assert.rejects(async () => { await createTimelineHandler(() => deps)({ arguments: { alternateLifeId: life.id }, identity } as never, {} as never, () => {}); }, /already being prepared/);
  assert.equal(calls.length, 0);
});

test('requires ownership of the parent museum as well as the alternate life', async () => {
  const { deps, calls } = makeDeps({ museumOwner: 'other-user::someone' });
  await assert.rejects(async () => { await createTimelineHandler(() => deps)({ arguments: { alternateLifeId: life.id }, identity } as never, {} as never, () => {}); }, /access denied/);
  assert.equal(calls.length, 0);
});

test('generates once with Nova Lite, persists the sorted timeline and returns it', async () => {
  const { deps, calls, updates, storedLife } = makeDeps();
  const output = await createTimelineHandler(() => deps)({ arguments: { alternateLifeId: life.id }, identity } as never, {} as never, () => {});
  const response = JSON.parse(output as string);
  assert.equal(calls.length, 1);
  const model = calls[0] as { input?: { modelId?: string } };
  assert.equal(model.input?.modelId, 'apac.amazon.nova-lite-v1:0');
  assert.equal(response.events.length, 10);
  assert.equal(response.events[0].approximateAge, 10);
  assert.equal(response.review.status, 'CHECKED');
  assert.equal(updates.length, 2);
  assert.deepEqual(storedLife.timeline, response);
});

test('extracts the timeline JSON object even when Bedrock adds trailing text with braces', async () => {
  const { deps } = makeDeps();
  const eventsPayload = JSON.stringify({
    events: Array.from({ length: 10 }, (_, index) => ({
      id: `event-${index}`,
      title: `Moment ${index}`,
      description: `A meaningful moment ${index}.`,
      approximateAge: index + 12,
    })),
  });
  deps.bedrock = {
    async send() {
      return {
        usage: { inputTokens: 10, outputTokens: 20 },
        output: {
          message: {
            content: [{ text: `Here is your chronology:\n\`\`\`json\n${eventsPayload}\n\`\`\`\nNote: {approximate}` }],
          },
        },
      };
    },
  };
  const output = await createTimelineHandler(() => deps)({ arguments: { alternateLifeId: life.id }, identity } as never, {} as never, () => {});
  const response = JSON.parse(output as string);
  assert.equal(response.events.length, 10);
});
