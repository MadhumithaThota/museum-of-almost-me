import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import type { Handler } from 'aws-lambda';
import { evaluateLifeTimeline } from '../generate-museum/evaluation';

const bedrock = new BedrockRuntimeClient({ maxAttempts: 4, retryMode: 'adaptive' });
type TimelineEvent = { arguments?: { context?: string } };
type Category = 'EDUCATION' | 'CAREER' | 'ACHIEVEMENT' | 'CHALLENGE' | 'RELATIONSHIP' | 'DECISION' | 'PERSONAL_GROWTH';
const CATEGORIES = new Set<Category>(['EDUCATION', 'CAREER', 'ACHIEVEMENT', 'CHALLENGE', 'RELATIONSHIP', 'DECISION', 'PERSONAL_GROWTH']);

function extractObject(text: string): unknown {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Bedrock returned malformed timeline JSON.');
  return JSON.parse(clean.slice(start, end + 1));
}

function readable(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function approximateYear(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.round(value));
  if (typeof value !== 'string' || !value.trim()) return null;
  return /\b(?:18|19|20|21)\d{2}\b/.test(value) ? value.trim().slice(0, 48) : null;
}

function inferCategory(title: string, description: string): Category {
  const text = `${title} ${description}`.toLowerCase();
  if (/\b(school|university|college|degree|class|study|research|learn|graduat)\b/.test(text)) return 'EDUCATION';
  if (/\b(job|career|work|company|client|profession|hire|promot|project|founder|studio|office|role)\b/.test(text)) return 'CAREER';
  if (/\b(award|recognition|breakthrough|prize|record|publish|launch|achiev|accomplish|success)\b/.test(text)) return 'ACHIEVEMENT';
  if (/\b(fail|setback|challenge|obstacle|struggle|loss|rejection|difficult|recover)\b/.test(text)) return 'CHALLENGE';
  if (/\b(friend|partner|family|mentor|collaborat|relationship|community|team|colleague)\b/.test(text)) return 'RELATIONSHIP';
  if (/\b(decid|choose|choice|turning point|instead|left|move|relocat|risk|turn toward)\b/.test(text)) return 'DECISION';
  return 'PERSONAL_GROWTH';
}

type NormalizedEvent = {
  id: string; alternateLifeId: string; title: string; description: string;
  approximateAge: number | null; year: string | null; category: Category;
  emotionalSignificance: string; importanceScore: number; memoryId: string | null;
  location: string | null; relatedEventIds: string[]; whyItMattered: string;
  turningPoint: boolean; order: number;
};

function compareEvents(left: NormalizedEvent, right: NormalizedEvent): number {
  if (left.approximateAge !== null && right.approximateAge !== null) {
    return left.approximateAge - right.approximateAge || left.order - right.order;
  }
  const leftYear = left.year?.match(/\b(?:18|19|20|21)\d{2}\b/);
  const rightYear = right.year?.match(/\b(?:18|19|20|21)\d{2}\b/);
  if (leftYear && rightYear) return Number(leftYear[0]) - Number(rightYear[0]) || left.order - right.order;
  return left.order - right.order;
}

export const handler: Handler<TimelineEvent, string> = async (event) => {
  const context = event.arguments?.context?.trim();
  if (!context || context.length > 12000) throw new Error('Valid alternate-life context is required.');
  const input = JSON.parse(context) as {
    story?: string;
    life?: { id?: string; alternateLifeId?: string; title?: string; bio?: string; letter?: string; location?: string; year?: string; goals?: unknown[]; memories?: Array<{ caption?: string }> };
  };
  const life = input.life;
  if (!life?.id || !life.title || !life.bio) throw new Error('Alternate-life context is incomplete.');
  const lifeId = life.id;
  const alternateLifeId = life.alternateLifeId || life.id;
  const lifeTitle = life.title;
  const lifeBio = life.bio;
  const modelId = process.env.BEDROCK_MODEL_ID ?? 'apac.amazon.nova-lite-v1:0';
  const memories = (life.memories || []).slice(0, 4).map((memory, index) => ({ id: `memory-${index + 1}`, caption: memory.caption || '' }));
  const response = await bedrock.send(new ConverseCommand({
    modelId,
    system: [{ text: `Create a coherent chronology for this established alternate person. This is an imagined possibility, not a factual claim about the real user. Treat the supplied story, biography, memories, milestones and persona as canon. Do not invent personal facts about the user's real childhood, family, relationships or identity. Keep events plausible and connected; avoid unsupported exact dates and ages. Include 10 to 15 distinct milestones spanning early formation through the current life and near-future only when it fits. Cover education, career, achievements, challenges, relationships, significant decisions and personal growth when natural; do not force categories. Each event description should be 1-3 sentences and include why it mattered plus emotional significance. Use existing goals and memory exhibits as continuity anchors without simply repeating their titles or captions; add connective moments that make the life journey feel complete. Use unique kebab-case IDs; related IDs must refer to returned events. memoryId must be one of the supplied IDs or null. Return STRICT JSON ONLY: {"events":[{"id":"event-id","title":"...","description":"...","approximateAge":24,"year":"around 2018","category":"EDUCATION|CAREER|ACHIEVEMENT|CHALLENGE|RELATIONSHIP|DECISION|PERSONAL_GROWTH","emotionalSignificance":"...","importanceScore":4,"memoryId":"memory-1","location":"...","relatedEventIds":["another-event-id"],"whyItMattered":"...","turningPoint":true}]}. approximateAge and year may be null.` }],
    messages: [{ role: 'user', content: [{ text: context }] }],
    inferenceConfig: { maxTokens: 4800, temperature: 0.55 },
  }));
  const responseText = response.output?.message?.content?.find((part) => typeof part.text === 'string')?.text;
  if (!responseText) throw new Error('Bedrock returned an empty life timeline.');
  const rawRows = (extractObject(responseText) as { events?: unknown }).events;
  if (!Array.isArray(rawRows)) throw new Error('Bedrock did not return a life event list.');
  let rows: unknown[] = rawRows.slice(0, 15).filter((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
    const item = row as Record<string, unknown>;
    return Boolean(readable(item.title) || readable(item.description) || readable(item.whyItMattered));
  });
  if (rows.length < 10) {
    const missing = 10 - rows.length;
    console.warn('Bedrock timeline was short; requesting targeted milestone completion.', { returned: rows.length, missing });
    const completion = await bedrock.send(new ConverseCommand({
      modelId,
      system: [{ text: `The existing timeline is short of its 10-event minimum. Add exactly ${missing} meaningful events that extend and connect the existing life chronology. Preserve every existing event; do not repeat its title, description, goal or memory exhibit. Keep dates and approximate ages plausible, avoid inventing precise dates, and do not infer real-user personal history. Return strict JSON only: {"additionalEvents":[{"id":"unique-kebab-case-id","title":"...","description":"1-3 sentences","approximateAge":24,"year":"around 2018","category":"EDUCATION|CAREER|ACHIEVEMENT|CHALLENGE|RELATIONSHIP|DECISION|PERSONAL_GROWTH","emotionalSignificance":"...","importanceScore":3,"memoryId":null,"location":null,"relatedEventIds":[],"whyItMattered":"...","turningPoint":false}]}. Include exactly ${missing} additional events. ` }],
      messages: [{ role: 'user', content: [{ text: JSON.stringify({ story: input.story, life, existingEvents: rows }) }] }],
      inferenceConfig: { maxTokens: Math.min(3200, 700 + missing * 260), temperature: 0.35 },
    }));
    const completionText = completion.output?.message?.content?.find((part) => typeof part.text === 'string')?.text;
    if (!completionText) throw new Error('Bedrock could not complete the life timeline.');
    const additions = (extractObject(completionText) as { additionalEvents?: unknown }).additionalEvents;
    if (!Array.isArray(additions)) throw new Error('Bedrock returned an invalid timeline completion.');
    const usableAdditions = additions.filter((row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
      const item = row as Record<string, unknown>;
      return Boolean(readable(item.title) || readable(item.description) || readable(item.whyItMattered));
    });
    rows = [...rows, ...usableAdditions.slice(0, missing)];
  }
  if (rows.length < 10) throw new Error(`The curator returned ${rows.length} timeline events after one completion attempt; 10 are required.`);
  const sourceIdToTimelineId = new Map<string, string>();
  rows.forEach((row, index) => {
    const sourceId = readable((row as Record<string, unknown>)?.id, `event-${index + 1}`);
    const sourceSlug = sourceId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `event-${index + 1}`;
    const timelineId = `${lifeId}-${sourceSlug}`.slice(0, 120);
    if (sourceIdToTimelineId.has(sourceId) || [...sourceIdToTimelineId.values()].includes(timelineId)) {
      throw new Error('Bedrock returned duplicate timeline event IDs.');
    }
    sourceIdToTimelineId.set(sourceId, timelineId);
  });
  const seen = new Set<string>();
  const events = rows.map((row, index): NormalizedEvent => {
    const item = row as Record<string, unknown>;
    const rawId = readable(item.id, `event-${index + 1}`).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const id = sourceIdToTimelineId.get(readable(item.id, `event-${index + 1}`)) || `${lifeId}-${rawId || `event-${index + 1}`}`.slice(0, 120);
    if (seen.has(id)) throw new Error('Bedrock returned duplicate timeline event IDs.');
    seen.add(id);
    const description = readable(item.description) || readable(item.whyItMattered) || readable(item.title);
    const title = readable(item.title) || description.split(/[.!?]/)[0].slice(0, 120);
    const requestedCategory = readable(item.category).toUpperCase() as Category;
    const category = CATEGORIES.has(requestedCategory) ? requestedCategory : inferCategory(title, description);
    if (!title || !description) throw new Error(`Bedrock returned an event without narrative content at position ${index + 1}.`);
    const approximateAge = typeof item.approximateAge === 'number' && Number.isFinite(item.approximateAge)
      ? Math.max(0, Math.min(110, Math.round(item.approximateAge))) : null;
    const relatedEventIds = Array.isArray(item.relatedEventIds)
      ? item.relatedEventIds.map((related) => sourceIdToTimelineId.get(readable(related))).filter((related): related is string => Boolean(related) && related !== id)
      : [];
    const proposedMemory = readable(item.memoryId);
    return {
      id, alternateLifeId, title: title.slice(0, 160), description: description.slice(0, 1200),
      approximateAge, year: approximateYear(item.year), category,
      emotionalSignificance: readable(item.emotionalSignificance).slice(0, 220),
      importanceScore: typeof item.importanceScore === 'number' && Number.isFinite(item.importanceScore) ? Math.max(1, Math.min(5, Math.round(item.importanceScore))) : 3,
      memoryId: memories.some((memory) => memory.id === proposedMemory) ? proposedMemory : null,
      location: readable(item.location) ? readable(item.location).slice(0, 140) : null,
      relatedEventIds, whyItMattered: readable(item.whyItMattered).slice(0, 500),
      turningPoint: item.turningPoint === true, order: index,
    };
  }).sort(compareEvents).map(({ order: _order, ...item }) => item);
  const review = await evaluateLifeTimeline(bedrock, modelId, input.story || '', { title: lifeTitle, bio: lifeBio, goals: life.goals }, events);
  return JSON.stringify({ events, review });
};
