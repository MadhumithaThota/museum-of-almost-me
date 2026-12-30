import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSharedMuseumHandler,
  sanitizeMuseumForShare,
  type SharedMuseumDeps,
  type SharedMuseumRecord,
} from './handler';

test('sanitizeMuseumForShare strips sensitive data, private S3 imagePath photos, and hidden story', () => {
  const sanitized = sanitizeMuseumForShare(
    {
      id: 'museum-1',
      owner: 'owner-sub-secret',
      userId: 'user-secret',
      email: 'secret@example.com',
      story: 'My deeply personal regret story.',
      language: 'en',
      chatMessages: [{ text: 'private chat' }],
      whatIfScenarios: [{ title: 'private branch' }],
      personaMemories: [{ content: 'private memory' }],
      savedActions: [{ title: 'private action' }],
      alternateLives: [
        {
          id: 'life-1',
          title: 'The Songsmith',
          subtitle: 'Melodies in motion',
          sceneTheme: 'musician',
          owner: 'owner-sub-secret',
          memories: [
            {
              id: 'm1',
              caption: 'Personal photo',
              imagePath: 'museums/us-east-identity-123/my-photo.jpg',
              image: 'https://s3.presigned.private/secret.jpg',
            },
            {
              id: 'm2',
              caption: 'Gallery exhibit',
              image: '/backgrounds/05-musician.webp',
            },
          ],
          goals: [{ title: 'Record debut album', year: '2026', complete: false }],
        },
      ],
    },
    { includeStory: false }
  );

  const json = JSON.stringify(sanitized);
  assert.equal(json.includes('owner-sub-secret'), false);
  assert.equal(json.includes('secret@example.com'), false);
  assert.equal(json.includes('private chat'), false);
  assert.equal(json.includes('private branch'), false);
  assert.equal(json.includes('private memory'), false);
  assert.equal(json.includes('my-photo.jpg'), false);
  assert.equal(json.includes('presigned.private'), false);
  assert.equal(sanitized.story, '');
  const lives = sanitized.alternateLives as Array<{ memories: Array<{ image: string; imagePath?: string }> }>;
  assert.equal(lives[0].memories[0].imagePath, undefined);
  assert.equal(lives[0].memories[0].image, '/backgrounds/05-musician.webp');
});

test('create, guest get, toggleStory, and revoke enforce ownership and strip story unless enabled', async () => {
  const store = new Map<string, SharedMuseumRecord>();

  const deps: SharedMuseumDeps = {
    tableName: 'SharedMuseumsTestTable',
    db: {
      async send(cmd: unknown) {
        const name = (cmd as { constructor?: { name?: string }; input?: Record<string, unknown> }).constructor?.name;
        const input = (cmd as { input?: Record<string, unknown> }).input;
        if (name === 'QueryCommand') {
          const userId = ((input?.ExpressionAttributeValues ?? {}) as Record<string, string>)[':u'];
          return { Items: [...store.values()].filter((r) => r.userId === userId) };
        }
        if (name === 'GetCommand') {
          const tok = ((input?.Key ?? {}) as Record<string, string>).token;
          return { Item: store.get(tok) };
        }
        if (name === 'PutCommand') {
          const item = input?.Item as SharedMuseumRecord;
          store.set(item.token, item);
          return {};
        }
        if (name === 'UpdateCommand') {
          const tok = ((input?.Key ?? {}) as Record<string, string>).token;
          const item = store.get(tok);
          const values = (input?.ExpressionAttributeValues ?? {}) as Record<string, unknown>;
          const ownerCheck = values[':u'] as string;
          if (!item || item.userId !== ownerCheck) throw new Error('ConditionalCheckFailedException');
          item.includeStory = Boolean(values[':inc']);
          store.set(tok, item);
          return {};
        }
        if (name === 'DeleteCommand') {
          const tok = ((input?.Key ?? {}) as Record<string, string>).token;
          store.delete(tok);
          return {};
        }
        return {};
      },
    },
  };

  const handler = createSharedMuseumHandler(() => deps);
  const createdRaw = (await handler(
    {
      identity: { sub: 'owner-1' },
      arguments: {
        operation: 'create',
        museumId: 'museum-1',
        includeStory: false,
        museumPayload: JSON.stringify({
          id: 'museum-1',
          story: 'Secret dream story',
          alternateLives: [{ id: 'l1', title: 'The Composer', sceneTheme: 'musician' }],
        }),
      },
    },
    {} as never,
    () => {}
  )) ?? '';
  const created = JSON.parse(createdRaw) as { token: string };

  // Guest get with includeStory=false omits story text
  const guestRead1 = JSON.parse(
    (await handler({ arguments: { operation: 'get', token: created.token } }, {} as never, () => {})) ?? ''
  ) as { museum: { story: string }; includeStory: boolean };
  assert.equal(guestRead1.includeStory, false);
  assert.equal(guestRead1.museum.story, '');

  // Other user cannot revoke
  await assert.rejects(
    async () =>
      handler(
        { identity: { sub: 'attacker-2' }, arguments: { operation: 'revoke', token: created.token } },
        {} as never,
        () => {}
      ),
    /not found/i
  );

  // Owner toggles story on -> guest now sees story
  await handler(
    {
      identity: { sub: 'owner-1' },
      arguments: { operation: 'toggleStory', token: created.token, includeStory: true },
    },
    {} as never,
    () => {}
  );
  const guestRead2 = JSON.parse(
    (await handler({ arguments: { operation: 'get', token: created.token } }, {} as never, () => {})) ?? ''
  ) as { museum: { story: string }; includeStory: boolean };
  assert.equal(guestRead2.includeStory, true);
  assert.equal(guestRead2.museum.story, 'Secret dream story');

  // Owner revokes -> guest get fails
  await handler(
    { identity: { sub: 'owner-1' }, arguments: { operation: 'revoke', token: created.token } },
    {} as never,
    () => {}
  );
  await assert.rejects(
    async () => handler({ arguments: { operation: 'get', token: created.token } }, {} as never, () => {}),
    /revoked|not be found/i
  );
});
