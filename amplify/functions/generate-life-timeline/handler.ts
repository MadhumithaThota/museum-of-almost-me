import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import type { Handler } from 'aws-lambda';
import type { Schema } from '../../data/resource';
import { emitBedrockEmf } from '../_shared/metrics';
import { getLiteModelId } from '../_shared/models';
import { buildLanguageInstruction, normalizeLanguage } from '../_shared/languages';

const defaultBedrock = new BedrockRuntimeClient({ maxAttempts: 4, retryMode: 'adaptive' });
const LOCK_STALE_MS = 90_000;
const CATEGORIES = new Set(['EDUCATION', 'CAREER', 'ACHIEVEMENT', 'CHALLENGE', 'RELATIONSHIP', 'DECISION', 'PERSONAL_GROWTH']);
let dataClientPromise: Promise<ReturnType<typeof generateClient<Schema>>> | undefined;
async function getDataClient() {
  dataClientPromise ??= (async () => {
    const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(process.env as Parameters<typeof getAmplifyDataClientConfig>[0]);
    Amplify.configure(resourceConfig, libraryOptions);
    return generateClient<Schema>({ authMode: 'iam' });
  })();
  return dataClientPromise;
}

type TimelineRow = Record<string, unknown> & { id: string; owner?: string; museumId: string; timeline?: Timeline };
type Timeline = { events: Array<Record<string, unknown>>; review: { score: null; status: 'CHECKED'; issues: string[]; recommendations: string[] } };
type TimelineRequest = {
  arguments?: { alternateLifeId?: string };
  identity?: { sub?: string; username?: string; claims?: Record<string, unknown> };
};
export interface TimelineDeps {
  bedrock: { send: (command: unknown) => Promise<any> };
  getLife: (id: string) => Promise<TimelineRow | null>;
  getMuseum: (id: string) => Promise<{ owner?: string; story?: string; language?: string } | null>;
  claimLock: (id: string, lockTime: string, staleBefore: string) => Promise<boolean>;
  saveTimeline: (id: string, timeline: Timeline, lockTime: string) => Promise<void>;
  clearLock: (id: string, lockTime: string) => Promise<void>;
  modelId?: string;
  now?: () => number;
}

function parseBalancedJsonObjects(input: string): unknown[] {
  const results: unknown[] = [];
  let index = 0;
  while (index < input.length) {
    const start = input.indexOf('{', index);
    if (start < 0) break;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;
    for (let cursor = start; cursor < input.length; cursor += 1) {
      const ch = input[cursor];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          end = cursor;
          break;
        }
      }
    }
    if (end > start) {
      const candidate = input.slice(start, end + 1);
      try {
        results.push(JSON.parse(candidate));
      } catch {
        try {
          results.push(JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')));
        } catch { /* try next object */ }
      }
      index = end + 1;
    } else {
      index = start + 1;
    }
  }
  return results;
}

function extractObject(rawText: string): unknown {
  const clean = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const candidates = parseBalancedJsonObjects(clean);
  const withEvents = candidates.find(
    (item) => item && typeof item === 'object' && Array.isArray((item as { events?: unknown }).events),
  );
  if (withEvents) return withEvents;
  if (candidates.length > 0) return candidates[0];
  throw new Error('The curator returned an unreadable timeline.');
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function ownerMatches(record: { owner?: string }, identity: NonNullable<TimelineRequest['identity']>) {
  const owner = text(record.owner);
  const sub = text(identity.sub);
  const username = text(identity.username || identity.claims?.['cognito:username']);
  return Boolean(owner && ((sub && (owner === sub || owner.startsWith(`${sub}::`))) || (username && (owner === username || owner.endsWith(`::${username}`)))));
}

function existingTimeline(value: unknown): Timeline | null {
  const timeline = typeof value === 'string' ? (() => { try { return JSON.parse(value); } catch { return null; } })() : value;
  return timeline && typeof timeline === 'object' && Array.isArray((timeline as Timeline).events) && (timeline as Timeline).events.length > 0
    ? timeline as Timeline
    : null;
}

function inferCategory(title: string, description: string) {
  const value = `${title} ${description}`.toLowerCase();
  if (/school|university|college|degree|study|research|learn|graduat/.test(value)) return 'EDUCATION';
  if (/career|work|company|client|profession|hire|promot|project|founder|studio|office|role/.test(value)) return 'CAREER';
  if (/award|recognition|breakthrough|prize|publish|launch|achiev|success/.test(value)) return 'ACHIEVEMENT';
  if (/setback|challenge|obstacle|struggle|loss|rejection|difficult|recover/.test(value)) return 'CHALLENGE';
  if (/friend|partner|family|mentor|collaborat|relationship|community|team/.test(value)) return 'RELATIONSHIP';
  if (/decid|choose|choice|turning point|instead|left|move|relocat|risk/.test(value)) return 'DECISION';
  return 'PERSONAL_GROWTH';
}

function normalizeEvents(rows: unknown[], lifeId: string) {
  if (rows.length < 10 || rows.length > 15) throw new Error('The curator returned an incomplete timeline. Please retry.');
  const sourceIds = new Map<string, string>();
  const used = new Set<string>();
  rows.forEach((row, index) => {
    const item = row && typeof row === 'object' ? row as Record<string, unknown> : {};
    const raw = text(item.id, `event-${index + 1}`);
    const slug = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `event-${index + 1}`;
    const id = `${lifeId}-${slug}`.slice(0, 120);
    if (used.has(id)) throw new Error('The curator returned duplicate timeline moments. Please retry.');
    used.add(id);
    sourceIds.set(raw, id);
  });
  return rows.map((row, index) => {
    const item = row as Record<string, unknown>;
    const source = text(item.id, `event-${index + 1}`);
    const title = text(item.title, text(item.description).split(/[.!?]/)[0]).slice(0, 160);
    const description = text(item.description, text(item.whyItMattered, title)).slice(0, 1200);
    const requestedCategory = text(item.category).toUpperCase();
    const yearValue = item.year;
    const year = typeof yearValue === 'number' && Number.isFinite(yearValue)
      ? String(Math.round(yearValue))
      : typeof yearValue === 'string' && /\b(?:18|19|20|21)\d{2}\b/.test(yearValue) ? yearValue.trim().slice(0, 48) : null;
    const age = typeof item.approximateAge === 'number' && Number.isFinite(item.approximateAge)
      ? Math.max(0, Math.min(110, Math.round(item.approximateAge))) : null;
    const related = Array.isArray(item.relatedEventIds)
      ? item.relatedEventIds.map((id) => sourceIds.get(text(id))).filter((id): id is string => Boolean(id)) : [];
    return {
      id: sourceIds.get(source), alternateLifeId: lifeId, title, description,
      approximateAge: age, year,
      category: CATEGORIES.has(requestedCategory) ? requestedCategory : inferCategory(title, description),
      emotionalSignificance: text(item.emotionalSignificance).slice(0, 220),
      importanceScore: typeof item.importanceScore === 'number' && Number.isFinite(item.importanceScore)
        ? Math.max(1, Math.min(5, Math.round(item.importanceScore))) : 3,
      memoryId: null, location: text(item.location).slice(0, 140) || null, relatedEventIds: related,
      whyItMattered: text(item.whyItMattered, description).slice(0, 500), turningPoint: item.turningPoint === true,
      order: index,
    };
  }).sort((left, right) => {
    if (left.approximateAge !== null && right.approximateAge !== null) return left.approximateAge - right.approximateAge || left.order - right.order;
    const leftYear = String(left.year || '').match(/\b(?:18|19|20|21)\d{2}\b/);
    const rightYear = String(right.year || '').match(/\b(?:18|19|20|21)\d{2}\b/);
    return leftYear && rightYear ? Number(leftYear[0]) - Number(rightYear[0]) || left.order - right.order : left.order - right.order;
  }).map(({ order: _order, ...event }) => event);
}

export function createTimelineHandler(depsProvider: () => TimelineDeps): Handler<TimelineRequest, string> {
  return async (event) => {
    const deps = depsProvider();
    const lifeId = text(event.arguments?.alternateLifeId);
    const identity = event.identity;
    if (!lifeId || !identity || !text(identity.sub)) throw new Error('Sign in to prepare this timeline.');
    const life = await deps.getLife(lifeId);
    if (!life || !ownerMatches(life, identity)) throw new Error('Alternate life not found or access denied.');
    const museum = await deps.getMuseum(life.museumId);
    if (!museum || !ownerMatches(museum, identity)) throw new Error('Alternate life not found or access denied.');
    const cached = existingTimeline(life.timeline);
    if (cached) return JSON.stringify({ ...cached, cached: true });

    const now = (deps.now || Date.now)();
    const lockTime = new Date(now).toISOString();
    const staleBefore = new Date(now - LOCK_STALE_MS).toISOString();
    const acquired = await deps.claimLock(lifeId, lockTime, staleBefore);
    if (!acquired) {
      const latest = await deps.getLife(lifeId);
      const arrived = existingTimeline(latest?.timeline);
      if (arrived) return JSON.stringify({ ...arrived, cached: true });
      throw new Error('This timeline is already being prepared. Please try again shortly.');
    }

    try {
      const liteModelId = deps.modelId || getLiteModelId();
      const language = normalizeLanguage(museum.language);
      const languageRule = buildLanguageInstruction(language);
      const context = {
        story: text(museum.story).slice(0, 600),
        life: { title: life.title, tagline: life.tagline, subtitle: life.subtitle, bio: life.bio, letter: life.letter, location: life.location, year: life.year, goals: life.goals, memories: life.memories },
      };
      const startedAt = Date.now();
      const currentYear = new Date((deps.now || Date.now)()).getFullYear();
      try {
        const response = await deps.bedrock.send(new ConverseCommand({
          modelId: liteModelId,
          system: [{ text: `Curate an imagined alternate-life chronology from the supplied saved exhibit. ${languageRule} Treat it as possibility, not fact. Never invent facts about the real user's childhood, family, relationships, or identity. Return 10 to 15 distinct connected milestones from early formation through the present; anchor approximate years realistically to the current year (${currentYear}) and the persona's plausible career progression rather than arbitrary past decades. Distribute moments across categories rather than skewing heavily toward ACHIEVEMENT (for 12-15 moments, aim for roughly 3-4 CAREER, 3-4 ACHIEVEMENT, 2-3 RELATIONSHIP, and 2-3 PERSONAL_GROWTH, alongside EDUCATION, CHALLENGE, or DECISION where fitting). Return STRICT JSON only: {"events":[{"id":"unique-kebab-case-id","title":"short title","description":"1-3 warm sentences","approximateAge":24,"year":"around ${currentYear - 4}","category":"EDUCATION|CAREER|ACHIEVEMENT|CHALLENGE|RELATIONSHIP|DECISION|PERSONAL_GROWTH","emotionalSignificance":"brief","importanceScore":3,"location":null,"relatedEventIds":[],"whyItMattered":"brief","turningPoint":false}]}. Include 10 to 15 events.` }],
          messages: [{ role: 'user', content: [{ text: JSON.stringify(context) }] }],
          inferenceConfig: { maxTokens: 3600, temperature: 0.5 },
        }));
        emitBedrockEmf({ functionName: 'generate-life-timeline', modelId: liteModelId, operation: 'generateLifeTimeline', inputTokens: response.usage?.inputTokens, outputTokens: response.usage?.outputTokens, latencyMs: Date.now() - startedAt });
        const responseText = response.output?.message?.content?.find((part: { text?: unknown }) => typeof part.text === 'string')?.text;
        if (!responseText) throw new Error('The curator returned an empty timeline. Please retry.');
        const rows = (extractObject(responseText) as { events?: unknown }).events;
        if (!Array.isArray(rows)) throw new Error('The curator did not return timeline moments. Please retry.');
        const events = normalizeEvents(rows, lifeId);
        const timeline: Timeline = {
          events,
          review: { score: null, status: 'CHECKED', issues: [], recommendations: [] },
        };
        await deps.saveTimeline(lifeId, timeline, lockTime);
        return JSON.stringify(timeline);
      } catch (error) {
        emitBedrockEmf({ functionName: 'generate-life-timeline', modelId: liteModelId, operation: 'generateLifeTimeline', latencyMs: Date.now() - startedAt, error: true });
        throw error;
      }
    } catch (error) {
      try { await deps.clearLock(lifeId, lockTime); } catch { /* A stale lock or a completed concurrent write owns the current value. */ }
      throw error;
    }
  };
}

const updateLifeMutation = `mutation UpdateTimelineLife($input: UpdateAlternateLifeInput!, $condition: ModelAlternateLifeConditionInput) {
  updateAlternateLife(input: $input, condition: $condition) { id }
}`;

async function conditionalUpdate(input: Record<string, unknown>, condition: Record<string, unknown>) {
  const dataClient = await getDataClient();
  return await dataClient.graphql({
    query: updateLifeMutation,
    variables: { input, condition },
    authMode: 'iam',
  } as never) as { data?: unknown; errors?: Array<{ message?: string }> };
}

function dataErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'string' && error.trim()) return error.trim();
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message !== '[object Object]') return message;
    if (message && typeof message === 'object') {
      try { return JSON.stringify(message); } catch { /* use the original error below */ }
    }
    try { return JSON.stringify(error); } catch { /* use the fallback below */ }
  }
  return fallback;
}

const defaultDeps = (): TimelineDeps => ({
  bedrock: defaultBedrock as unknown as TimelineDeps['bedrock'],
  async getLife(id) {
    const dataClient = await getDataClient();
    const { data, errors } = await dataClient.models.AlternateLife.get({ id });
    if (errors?.length) throw new Error(dataErrorMessage(errors[0], 'Unable to read alternate life.'));
    return data as unknown as TimelineRow | null;
  },
  async getMuseum(id) {
    const dataClient = await getDataClient();
    const { data, errors } = await dataClient.models.Museum.get({ id });
    if (errors?.length) throw new Error(dataErrorMessage(errors[0], 'Unable to read museum.'));
    return data as unknown as { owner?: string; story?: string; language?: string } | null;
  },
  async claimLock(id, lockTime, staleBefore) {
    const { data, errors } = await conditionalUpdate({ id, timelineGeneratingAt: lockTime }, {
      and: [
        { timeline: { attributeExists: false } },
        { or: [
          { timelineGeneratingAt: { attributeExists: false } },
          { timelineGeneratingAt: { eq: null } },
          { timelineGeneratingAt: { lt: staleBefore } },
        ] },
      ],
    });
    if (errors?.length) {
      if (/conditional|condition.*fail/i.test(errors[0].message || '')) return false;
      throw new Error(dataErrorMessage(errors[0], 'Unable to claim timeline lock.'));
    }
    return Boolean((data as { updateAlternateLife?: unknown } | undefined)?.updateAlternateLife);
  },
  async saveTimeline(id, timeline, lockTime) {
    const { data, errors } = await conditionalUpdate({ id, timeline: JSON.stringify(timeline), timelineGeneratingAt: null }, {
      and: [{ timelineGeneratingAt: { eq: lockTime } }, { timeline: { attributeExists: false } }],
    });
    if (errors?.length) throw new Error(dataErrorMessage(errors[0], 'Unable to save this timeline.'));
    if (!(data as { updateAlternateLife?: unknown } | undefined)?.updateAlternateLife) throw new Error('Unable to save this timeline.');
  },
  async clearLock(id, lockTime) {
    const { errors } = await conditionalUpdate({ id, timelineGeneratingAt: null }, { timelineGeneratingAt: { eq: lockTime } });
    if (errors?.length && !/conditional|condition.*fail/i.test(String(errors[0].message || ''))) throw new Error(dataErrorMessage(errors[0], 'Unable to release timeline lock.'));
  },
});
const timelineHandler = createTimelineHandler(defaultDeps);
export const handler: Handler<TimelineRequest, string> = async (event, context, callback) => {
  try {
    const result = await timelineHandler(event, context, callback);
    return typeof result === 'string' ? result : JSON.stringify({ error: 'Unable to prepare this life timeline.' });
  } catch (error) {
    const message = dataErrorMessage(error, 'Unable to prepare this life timeline.');
    console.error('Life timeline resolver failed.', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message,
    });
    return JSON.stringify({ error: message });
  }
};
