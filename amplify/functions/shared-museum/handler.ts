import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { randomBytes } from 'node:crypto';
import type { Handler } from 'aws-lambda';

const defaultDb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});
const DEFAULT_TABLE_NAME = process.env.SHARED_MUSEUMS_TABLE_NAME ?? '';

const SCENE_THEME_FALLBACK: Record<string, string> = {
  creator: '/backgrounds/05-creator.webp',
  explorer: '/backgrounds/05-explorer.webp',
  researcher: '/backgrounds/05-researcher.webp',
  director: '/backgrounds/05-director.webp',
  musician: '/backgrounds/05-musician.webp',
  community: '/backgrounds/05-community.webp',
  culinary: '/backgrounds/05-culinary.webp',
  gallery: '/backgrounds/05-default.webp',
};

export interface SharedMuseumEvent {
  arguments?: {
    operation?: string;
    token?: string;
    museumId?: string;
    includeStory?: boolean;
    museumPayload?: string;
  };
  identity?: { sub?: string; claims?: Record<string, unknown> };
}

export interface SharedMuseumRecord {
  token: string;
  userId: string;
  museumId: string;
  includeStory: boolean;
  sanitizedMuseum: Record<string, unknown>;
  storySnapshot?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SharedMuseumDeps {
  db: { send: (cmd: unknown) => Promise<unknown> };
  tableName: string;
}

function getDefaultDeps(): SharedMuseumDeps {
  return {
    db: defaultDb as unknown as SharedMuseumDeps['db'],
    tableName: process.env.SHARED_MUSEUMS_TABLE_NAME ?? DEFAULT_TABLE_NAME,
  };
}

function parseJsonObject(input: unknown): Record<string, unknown> {
  if (!input) return {};
  if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof input === 'object' ? (input as Record<string, unknown>) : {};
}

function sanitizePublicImage(value: unknown, fallbackImage: string): string {
  if (typeof value === 'string' && value.startsWith('/backgrounds/')) {
    return value;
  }
  return fallbackImage;
}

export function sanitizeMuseumForShare(
  rawMuseum: unknown,
  options: { includeStory?: boolean } = {}
): Record<string, unknown> {
  const includeStory = Boolean(options.includeStory);
  const museum = parseJsonObject(rawMuseum);
  const rawLives = Array.isArray(museum.alternateLives) ? museum.alternateLives : [];

  const sanitizedLives = rawLives.map((entry, idx) => {
    const life = parseJsonObject(entry);
    const theme = typeof life.sceneTheme === 'string' && SCENE_THEME_FALLBACK[life.sceneTheme]
      ? life.sceneTheme
      : 'gallery';
    const roomBg = sanitizePublicImage(
      life.backgroundImage || life.image,
      SCENE_THEME_FALLBACK[theme] || '/backgrounds/05-default.webp'
    );

    const rawMemories = Array.isArray(life.memories) ? life.memories : [];
    const safeMemories = rawMemories.map((memEntry, memIdx) => {
      const mem = parseJsonObject(memEntry);
      // Strictly strip imagePath and any private S3/presigned/user URLs from shared exhibits.
      const safeImage = mem.imagePath
        ? roomBg
        : sanitizePublicImage(mem.image || mem.thumbnail, roomBg);
      return {
        id: typeof mem.id === 'string' ? mem.id : `memory-${idx}-${memIdx}`,
        caption: typeof mem.caption === 'string' ? mem.caption : '',
        accent: typeof mem.accent === 'string' ? mem.accent : 'warm',
        icon: typeof mem.icon === 'string' ? mem.icon : 'sparkle',
        image: safeImage,
        thumbnail: safeImage,
      };
    });

    const rawGoals = Array.isArray(life.goals) ? life.goals : [];
    const safeGoals = rawGoals.map((goalEntry) => {
      const goal = parseJsonObject(goalEntry);
      return {
        title: typeof goal.title === 'string' ? goal.title : '',
        year: typeof goal.year === 'string' ? goal.year : '',
        complete: Boolean(goal.complete),
      };
    });

    const rawTimeline = parseJsonObject(life.timeline);
    const safeTimeline = Array.isArray(rawTimeline.events)
      ? {
          summary: typeof rawTimeline.summary === 'string' ? rawTimeline.summary : '',
          turningPoints: Array.isArray(rawTimeline.turningPoints) ? rawTimeline.turningPoints.slice(0, 6) : [],
          events: rawTimeline.events.slice(0, 20).map((evt) => {
            const eventObj = parseJsonObject(evt);
            return {
              year: typeof eventObj.year === 'number' || typeof eventObj.year === 'string' ? eventObj.year : '',
              age: typeof eventObj.age === 'number' || typeof eventObj.age === 'string' ? eventObj.age : '',
              title: typeof eventObj.title === 'string' ? eventObj.title : '',
              description: typeof eventObj.description === 'string' ? eventObj.description : '',
              category: typeof eventObj.category === 'string' ? eventObj.category : 'milestone',
              emotion: typeof eventObj.emotion === 'string' ? eventObj.emotion : 'reflective',
              impact: typeof eventObj.impact === 'string' ? eventObj.impact : '',
            };
          }),
        }
      : undefined;

    return {
      id: typeof life.id === 'string' ? life.id : `life-${idx}`,
      title: typeof life.title === 'string' ? life.title : 'Alternate Path',
      subtitle: typeof life.subtitle === 'string' ? life.subtitle : typeof life.tagline === 'string' ? life.tagline : '',
      tagline: typeof life.tagline === 'string' ? life.tagline : typeof life.subtitle === 'string' ? life.subtitle : '',
      sceneTheme: theme,
      backgroundImage: roomBg,
      image: roomBg,
      bio: typeof life.bio === 'string' ? life.bio : typeof life.description === 'string' ? life.description : '',
      description: typeof life.description === 'string' ? life.description : typeof life.bio === 'string' ? life.bio : '',
      location: typeof life.location === 'string' ? life.location : '',
      year: typeof life.year === 'string' ? life.year : '',
      letter: typeof life.letter === 'string' ? life.letter : '',
      memories: safeMemories,
      goals: safeGoals,
      ...(safeTimeline ? { timeline: safeTimeline } : {}),
    };
  });

  const butterflyEffect = Array.isArray(museum.butterflyEffect)
    ? museum.butterflyEffect.map((node) => {
        const obj = parseJsonObject(node);
        return {
          stage: typeof obj.stage === 'string' ? obj.stage : '',
          title: typeof obj.title === 'string' ? obj.title : '',
          description: typeof obj.description === 'string' ? obj.description : '',
        };
      })
    : [];

  const rawPossibilities = parseJsonObject(museum.possibilities);
  const rawActions = Array.isArray(rawPossibilities.actions)
    ? rawPossibilities.actions
    : Array.isArray(rawPossibilities.steps)
      ? rawPossibilities.steps
      : [];
  const safeActions = rawActions.map((step, index) => {
    const obj = parseJsonObject(step);
    return {
      number: typeof obj.number === 'string' ? obj.number : `0${index + 1}`,
      title: typeof obj.title === 'string' ? obj.title : '',
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : '',
      action: typeof obj.action === 'string' ? obj.action : typeof obj.cta === 'string' ? obj.cta : 'Explore',
      icon: typeof obj.icon === 'string' ? obj.icon : 'sparkle',
      accent: typeof obj.accent === 'string' ? obj.accent : 'warm',
    };
  });

  return {
    id: typeof museum.id === 'string' ? museum.id : undefined,
    language: typeof museum.language === 'string' ? museum.language : 'en',
    includeStory,
    story: includeStory && typeof museum.story === 'string' ? museum.story.slice(0, 600) : '',
    alternateLives: sanitizedLives,
    butterflyEffect,
    possibilities: {
      summary: typeof rawPossibilities.summary === 'string' ? rawPossibilities.summary : '',
      actions: safeActions,
    },
  };
}

function buildPublicSharePayload(record: SharedMuseumRecord) {
  const sanitized = { ...record.sanitizedMuseum };
  sanitized.includeStory = Boolean(record.includeStory);
  sanitized.story = record.includeStory && record.storySnapshot ? record.storySnapshot : '';
  return {
    token: record.token,
    museumId: record.museumId,
    includeStory: Boolean(record.includeStory),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    museum: sanitized,
  };
}

export function createSharedMuseumHandler(
  depsProvider: () => SharedMuseumDeps = getDefaultDeps
): Handler<SharedMuseumEvent, string> {
  return async (event) => {
    const deps = depsProvider();
    if (!deps.tableName) throw new Error('Shared museum storage is not configured.');
    const args = event.arguments ?? {};
    const operation = (args.operation ?? 'get').trim();

    if (operation === 'get') {
      const token = (args.token ?? '').trim();
      if (!/^[A-Za-z0-9_-]{12,64}$/.test(token)) {
        throw new Error('A valid share token is required.');
      }
      const result = (await deps.db.send(
        new GetCommand({ TableName: deps.tableName, Key: { token } })
      )) as { Item?: SharedMuseumRecord };
      if (!result.Item) {
        throw new Error('This shared exhibition could not be found or has been revoked.');
      }
      return JSON.stringify(buildPublicSharePayload(result.Item));
    }

    const userId =
      event.identity?.sub || (typeof event.identity?.claims?.sub === 'string' ? event.identity.claims.sub : '');
    if (!userId) throw new Error('Sign in to manage museum sharing.');

    if (operation === 'list') {
      const museumId = (args.museumId ?? '').trim();
      const result = (await deps.db.send(
        new QueryCommand({
          TableName: deps.tableName,
          IndexName: 'byUserId',
          KeyConditionExpression: 'userId = :u',
          ExpressionAttributeValues: { ':u': userId },
          ScanIndexForward: false,
          Limit: 50,
        })
      )) as { Items?: SharedMuseumRecord[] };

      const items = (result.Items ?? [])
        .filter((item) => !museumId || item.museumId === museumId)
        .map((item) => ({
          token: item.token,
          museumId: item.museumId,
          includeStory: Boolean(item.includeStory),
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        }));
      return JSON.stringify(items);
    }

    if (operation === 'create') {
      const museumId = (args.museumId ?? '').trim();
      if (!museumId) throw new Error('A saved museum ID is required to create a share link.');
      const includeStory = Boolean(args.includeStory);
      const rawMuseum = parseJsonObject(args.museumPayload);
      const storySnapshot = typeof rawMuseum.story === 'string' ? rawMuseum.story.slice(0, 600) : '';
      const sanitizedMuseum = sanitizeMuseumForShare(rawMuseum, { includeStory: false });

      const existingQuery = (await deps.db.send(
        new QueryCommand({
          TableName: deps.tableName,
          IndexName: 'byUserId',
          KeyConditionExpression: 'userId = :u',
          ExpressionAttributeValues: { ':u': userId },
          ScanIndexForward: false,
          Limit: 50,
        })
      )) as { Items?: SharedMuseumRecord[] };

      const existing = (existingQuery.Items ?? []).find((item) => item.museumId === museumId);
      const now = new Date().toISOString();

      if (existing) {
        const updatedRecord: SharedMuseumRecord = {
          ...existing,
          includeStory,
          sanitizedMuseum,
          ...(storySnapshot ? { storySnapshot } : {}),
          updatedAt: now,
        };
        await deps.db.send(
          new PutCommand({
            TableName: deps.tableName,
            Item: updatedRecord,
          })
        );
        return JSON.stringify({
          token: updatedRecord.token,
          museumId: updatedRecord.museumId,
          includeStory: updatedRecord.includeStory,
          createdAt: updatedRecord.createdAt,
          updatedAt: updatedRecord.updatedAt,
        });
      }

      const token = randomBytes(18).toString('base64url');
      const record: SharedMuseumRecord = {
        token,
        userId,
        museumId,
        includeStory,
        sanitizedMuseum,
        ...(storySnapshot ? { storySnapshot } : {}),
        createdAt: now,
        updatedAt: now,
      };
      await deps.db.send(
        new PutCommand({
          TableName: deps.tableName,
          Item: record,
          ConditionExpression: 'attribute_not_exists(#tok)',
          ExpressionAttributeNames: { '#tok': 'token' },
        })
      );
      return JSON.stringify({
        token: record.token,
        museumId: record.museumId,
        includeStory: record.includeStory,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      });
    }

    if (operation === 'toggleStory') {
      const token = (args.token ?? '').trim();
      if (!token) throw new Error('Share token is required.');
      const includeStory = Boolean(args.includeStory);
      const existing = (await deps.db.send(
        new GetCommand({ TableName: deps.tableName, Key: { token } })
      )) as { Item?: SharedMuseumRecord };
      if (!existing.Item || existing.Item.userId !== userId) {
        throw new Error('Share link not found.');
      }
      const now = new Date().toISOString();
      await deps.db.send(
        new UpdateCommand({
          TableName: deps.tableName,
          Key: { token },
          UpdateExpression: 'SET includeStory = :inc, updatedAt = :now',
          ConditionExpression: 'userId = :u',
          ExpressionAttributeValues: { ':inc': includeStory, ':now': now, ':u': userId },
        })
      );
      return JSON.stringify({ token, includeStory, updatedAt: now });
    }

    if (operation === 'revoke') {
      const token = (args.token ?? '').trim();
      if (!token) throw new Error('Share token is required.');
      const existing = (await deps.db.send(
        new GetCommand({ TableName: deps.tableName, Key: { token } })
      )) as { Item?: SharedMuseumRecord };
      if (!existing.Item || existing.Item.userId !== userId) {
        throw new Error('Share link not found.');
      }
      await deps.db.send(
        new DeleteCommand({
          TableName: deps.tableName,
          Key: { token },
          ConditionExpression: 'userId = :u',
          ExpressionAttributeValues: { ':u': userId },
        })
      );
      return JSON.stringify({ revoked: true, token });
    }

    throw new Error('Unsupported shared museum operation.');
  };
}

export const handler: Handler<SharedMuseumEvent, string> = createSharedMuseumHandler();
