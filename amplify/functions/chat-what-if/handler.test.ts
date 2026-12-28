import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { createWhatIfHandler } from './handler';

const response = {
  reply: 'I might have learned a different craft. It could have brought steadier hours, though I may have missed the risk and collaboration of the startup.',
  alternativeDecision: 'Join a software company instead of founding the robotics startup.',
  assumptions: {
    premise: 'The company role replaces the startup decision.',
    immediateChange: 'I join a software team.',
    nextYears: 'I grow as an engineer.',
    opportunities: 'More established product work.',
    challenges: 'Less ownership of the whole company.',
    relationshipsAndGrowth: 'New teammates shape my perspective.',
    longTerm: 'I may become a technical lead.',
    uncertainty: 'This is one plausible path, not a certainty.',
  },
  consequences: { moment: 'Join the team.', ripple: 'Build software experience.', echo: 'A different professional identity.' },
};

function mockClient(result: unknown = response) {
  const commands: ConverseCommand[] = [];
  const client = {
    send: async (command: ConverseCommand) => {
      commands.push(command);
      return { output: { message: { content: [{ text: JSON.stringify(result) }] } } };
    },
  } as unknown as BedrockRuntimeClient;
  return { client, commands };
}

async function invoke(handler: ReturnType<typeof createWhatIfHandler>, overrides: Record<string, unknown> = {}): Promise<string> {
  const result = await handler({
    identity: { sub: 'user-123' },
    arguments: {
      context: JSON.stringify({
        story: 'I dreamed of robotics.',
        life: { title: 'The Founder', bio: 'You built a robotics company.', personaPrompt: 'Curious, collaborative.' },
        timeline: [{ id: 'event-founder', title: 'Founded the studio', category: 'DECISION' }],
        scenario: {
          title: 'The engineering path', originalEventId: 'event-founder',
          originalDecision: 'Founded the robotics company.',
          alternativeDecision: 'Join a software company instead.',
          assumptions: { premise: 'I joined the company.' }, consequences: { moment: 'Joined.' },
        },
      }),
      history: JSON.stringify([{ from: 'you', text: 'What if I did not found the company?' }, { from: 'other-you', text: 'I might have joined a software team.' }]),
      message: 'Would I have been happier?',
      ...overrides,
    },
  }, {} as never, (() => undefined) as never)
  if (typeof result !== 'string') throw new Error('What-if handler did not return text.')
  return result
}

test('answers in the scenario context with timeline decision, biography and prior turns', async () => {
  const { client, commands } = mockClient();
  const result = JSON.parse(await invoke(createWhatIfHandler(client)));
  assert.equal(result.reply, response.reply);
  assert.equal(result.assumptions.premise, response.assumptions.premise);
  assert.equal(commands.length, 1);
  assert.match(commands[0].input.system?.[0]?.text || '', /replace the conflicting assumption/);
  assert.match(commands[0].input.system?.[1]?.text || '', /event-founder/);
  assert.equal(commands[0].input.messages?.length, 3);
});

test('returns replacement assumptions when a user changes the hypothetical decision', async () => {
  const updated = { ...response, alternativeDecision: 'Stay in university research.', assumptions: { ...response.assumptions, premise: 'I stayed in research instead of joining the company.' } };
  const { client } = mockClient(updated);
  const handler = createWhatIfHandler(client);
  const result = JSON.parse(await invoke(handler, { message: 'Change the premise: what if you had stayed in university research?' }));
  assert.equal(result.alternativeDecision, 'Stay in university research.');
  assert.equal(result.assumptions.premise, 'I stayed in research instead of joining the company.');
});

test('rejects unauthenticated callers before invoking Bedrock', async () => {
  const { client, commands } = mockClient();
  const handler = createWhatIfHandler(client);
  await assert.rejects(async () => { await handler({ identity: {}, arguments: { context: '{}', history: '[]', message: 'What if?' } }, {} as never, (() => undefined) as never) }, /authenticated user is required/);
  assert.equal(commands.length, 0);
});

test('rejects malformed Bedrock responses and oversized input', async () => {
  const malformed = createWhatIfHandler(mockClient('not-json').client);
  await assert.rejects(async () => { await invoke(malformed) }, /invalid what-if response/);
  const { client, commands } = mockClient();
  await assert.rejects(async () => { await invoke(createWhatIfHandler(client), { message: 'x'.repeat(1401) }) }, /under 1,400 characters/);
  assert.equal(commands.length, 0);
});
