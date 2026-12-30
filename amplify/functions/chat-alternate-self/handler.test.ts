import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createChatHandler,
  isTrivialMessage,
  manageMemories,
  queryPersonaMemories,
  type ChatDependencies,
  type MemoryRecord,
} from './handler';

function makeVector(seed: number): number[] {
  const vec = new Array<number>(64).fill(0);
  vec[seed % 64] = 1;
  return vec;
}

function makeMemory(index: number, overrides: Partial<MemoryRecord> = {}): MemoryRecord {
  const iso = new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString();
  return {
    scopeKey: 'user-1#life-1',
    memoryKey: `${iso}#mem-${index}`,
    memoryId: `mem-${index}`,
    userId: 'user-1',
    museumId: 'museum-1',
    alternateLifeId: 'life-1',
    content: `Memory item ${index}`,
    category: 'interest',
    importance: 4,
    embedding: makeVector(index % 10),
    createdAt: iso,
    lastAccessedAt: iso,
    ...overrides,
  };
}

test('queryPersonaMemories scans newest-first past 250 items and isolates by museumId', async () => {
  const newestItem = makeMemory(300, { museumId: 'museum-1', content: 'Newest piano memory' });
  const otherMuseumItem = makeMemory(299, { museumId: 'museum-2', content: 'Leaked other museum memory' });
  const olderItem = makeMemory(1, { museumId: 'museum-1', content: 'Oldest memory' });

  const page1 = [
    newestItem,
    otherMuseumItem,
    ...Array.from({ length: 248 }, (_, i) =>
      makeMemory(298 - i, { museumId: i % 2 === 0 ? 'museum-2' : 'museum-1' })
    ),
  ];
  const page2 = [olderItem];

  const seenCommands: Array<Record<string, unknown>> = [];
  const fakeDynamo = {
    async send(cmd: unknown) {
      const input = (cmd as { input: Record<string, unknown> }).input;
      seenCommands.push(input);
      if (!input.ExclusiveStartKey) {
        return { Items: page1, LastEvaluatedKey: { scopeKey: 'user-1#life-1', memoryKey: 'cursor-1' } };
      }
      return { Items: page2 };
    },
  };

  const results = await queryPersonaMemories('user-1', 'life-1', {
    allPages: false,
    museumId: 'museum-1',
    maxItems: 500,
    dynamo: fakeDynamo,
    tableName: 'PersonaMemoryTestTable',
  });

  assert.equal(seenCommands[0].ScanIndexForward, false);
  assert.equal(results[0].memoryId, 'mem-300');
  assert.equal(results.some((item) => item.museumId === 'museum-2'), false);
  assert.equal(results.some((item) => item.memoryId === 'mem-1'), true);
});

test('isTrivialMessage skips greetings and short inputs cleanly', () => {
  assert.equal(isTrivialMessage('hi'), true);
  assert.equal(isTrivialMessage('Thanks!'), true);
  assert.equal(isTrivialMessage('Hello there!'), true);
  assert.equal(
    isTrivialMessage('I always wanted to compose film scores for small indie cinema.'),
    false
  );
});

test('chat handler skips embedding and memory extraction for trivial messages', async () => {
  const bedrockCalls: string[] = [];
  const dynamoCalls: string[] = [];

  const deps: ChatDependencies = {
    tableName: 'PersonaMemoryTestTable',
    proModelId: 'apac.amazon.nova-pro-v1:0',
    liteModelId: 'apac.amazon.nova-lite-v1:0',
    embedModelId: 'amazon.titan-embed-text-v2:0',
    bedrock: {
      async send(cmd: unknown) {
        const name = (cmd as { constructor?: { name?: string } }).constructor?.name ?? 'Unknown';
        bedrockCalls.push(name);
        return {
          output: { message: { content: [{ text: 'Glad you dropped by the studio!' }] } },
          usage: { inputTokens: 20, outputTokens: 10 },
        };
      },
    },
    dynamo: {
      async send(cmd: unknown) {
        const name = (cmd as { constructor?: { name?: string } }).constructor?.name ?? 'Unknown';
        dynamoCalls.push(name);
        return {};
      },
    },
  };

  const handler = createChatHandler(() => deps);
  const reply = await handler(
    {
      identity: { sub: 'user-1' },
      arguments: {
        alternateLifeId: 'life-1',
        museumId: 'museum-1',
        message: 'hi there!',
        language: 'es',
      },
    },
    {} as never,
    () => {}
  );

  assert.equal(reply, 'Glad you dropped by the studio!');
  assert.deepEqual(bedrockCalls, ['ConverseCommand']);
  assert.deepEqual(dynamoCalls, []);
});

test('manageMemories search supports short substring fallback and Titan semantic ranking scoped to museum', async () => {
  const m1 = makeMemory(1, { museumId: 'museum-1', content: 'Loved acoustic guitar lessons', embedding: makeVector(3) });
  const m2 = makeMemory(2, { museumId: 'museum-1', content: 'Moved to Melbourne', embedding: makeVector(7) });
  const mOther = makeMemory(3, { museumId: 'museum-2', content: 'Acoustic guitar in another museum', embedding: makeVector(3) });

  let embedCallCount = 0;
  const deps: ChatDependencies = {
    tableName: 'PersonaMemoryTestTable',
    proModelId: 'apac.amazon.nova-pro-v1:0',
    liteModelId: 'apac.amazon.nova-lite-v1:0',
    embedModelId: 'amazon.titan-embed-text-v2:0',
    bedrock: {
      async send() {
        embedCallCount += 1;
        return {
          body: new TextEncoder().encode(JSON.stringify({ embedding: makeVector(3) })),
        };
      },
    },
    dynamo: {
      async send() {
        return { Items: [m1, m2, mOther] };
      },
    },
  };

  const shortRaw = await manageMemories(
    {
      arguments: {
        operation: 'search',
        alternateLifeId: 'life-1',
        museumId: 'museum-1',
        query: 'gui',
      },
    },
    'user-1',
    deps
  );
  assert.equal(embedCallCount, 0);
  const shortParsed = JSON.parse(shortRaw) as Array<{ memoryId: string }>;
  assert.equal(shortParsed.length, 1);
  assert.equal(shortParsed[0].memoryId, 'mem-1');

  const semanticRaw = await manageMemories(
    {
      arguments: {
        operation: 'search',
        alternateLifeId: 'life-1',
        museumId: 'museum-1',
        query: 'playing music',
      },
    },
    'user-1',
    deps
  );
  assert.equal(embedCallCount, 1);
  const semanticParsed = JSON.parse(semanticRaw) as Array<{ memoryId: string }>;
  assert.equal(semanticParsed[0].memoryId, 'mem-1');
  assert.equal(semanticParsed.some((m) => m.memoryId === 'mem-3'), false);
});
