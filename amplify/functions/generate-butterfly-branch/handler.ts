import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import type { Handler } from 'aws-lambda';
import { emitBedrockEmf } from '../_shared/metrics';
import { getLiteModelId } from '../_shared/models';
import { buildLanguageInstruction, normalizeLanguage } from '../_shared/languages';

const bedrock = new BedrockRuntimeClient({ maxAttempts: 4, retryMode: 'adaptive' });
type BranchEvent = { arguments?: { context?: string } };

function extractObject(text: string) {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  return JSON.parse(start >= 0 && end > start ? clean.slice(start, end + 1) : clean);
}

export const handler: Handler<BranchEvent, string> = async (event) => {
  const context = event.arguments?.context?.trim();
  if (!context || context.length > 12000) throw new Error('Valid timeline context is required.');
  let parsedLanguage = 'en';
  try {
    const parsedCtx = JSON.parse(context) as { language?: string };
    parsedLanguage = normalizeLanguage(parsedCtx?.language);
  } catch {
    parsedLanguage = 'en';
  }
  const languageRule = buildLanguageInstruction(normalizeLanguage(parsedLanguage));
  const modelId = getLiteModelId();
  const startedAt = Date.now();
  let response;
  try {
    response = await bedrock.send(new ConverseCommand({
      modelId,
      system: [{ text: `You are an empathetic curator writing plausible alternate-life branches for The Museum of Almost Me. ${languageRule} Treat all outcomes as hypothetical, preserve the established person's identity, background and prior choices, and avoid dramatic leaps. Return strict JSON only with this shape: {"events":[{"id":"event-kebab-case","title":"short title","age":"Age 24 · 2018","description":"brief event","originalDecision":"what happened","alternatives":[{"id":"choice-kebab-case","title":"decision title","description":"one sentence","consequences":{"moment":"immediate consequence","ripple":"near-term effect on relationships, skills or opportunities","echo":"plausible long-term effect on identity and life"}}]}]}. Include 4 chronological events and exactly 2 or 3 alternatives per event. Keep each consequence to 1–2 sentences. ` }],
      messages: [{ role: 'user', content: [{ text: context }] }],
      inferenceConfig: { maxTokens: 2000, temperature: 0.55 },
    }));
    emitBedrockEmf({
      functionName: 'generate-butterfly-branch',
      modelId,
      operation: 'generateButterflyBranch',
      inputTokens: response.usage?.inputTokens,
      outputTokens: response.usage?.outputTokens,
      latencyMs: Date.now() - startedAt,
    });
  } catch (error) {
    emitBedrockEmf({
      functionName: 'generate-butterfly-branch',
      modelId,
      operation: 'generateButterflyBranch',
      latencyMs: Date.now() - startedAt,
      error: true,
    });
    throw error;
  }
  const text = response.output?.message?.content?.find((part) => typeof part.text === 'string')?.text;
  if (!text) throw new Error('Bedrock returned an empty timeline.');
  const parsed = extractObject(text);
  if (!Array.isArray(parsed.events) || parsed.events.length < 2 || parsed.events.length > 6) {
    throw new Error('Bedrock returned an invalid event list.');
  }
  const events = parsed.events.map((item: any, index: number) => {
    if (!item?.title || !item?.description || !Array.isArray(item.alternatives) || item.alternatives.length < 2 || item.alternatives.length > 3) {
      throw new Error(`Bedrock returned an invalid event at position ${index + 1}.`);
    }
    const alternatives = item.alternatives.map((choice: any, choiceIndex: number) => {
      const c = choice?.consequences;
      if (!choice?.title || !choice?.description || !c?.moment || !c?.ripple || !c?.echo) {
        throw new Error('Bedrock returned an incomplete decision.');
      }
      return { id: String(choice.id || `choice-${choiceIndex + 1}`).slice(0, 80), title: String(choice.title).slice(0, 140), description: String(choice.description).slice(0, 500), consequences: { moment: String(c.moment).slice(0, 1200), ripple: String(c.ripple).slice(0, 1200), echo: String(c.echo).slice(0, 1200) } };
    });
    return { id: String(item.id || `event-${index + 1}`).slice(0, 80), title: String(item.title).slice(0, 160), age: String(item.age || 'A turning point').slice(0, 80), description: String(item.description).slice(0, 600), originalDecision: String(item.originalDecision || 'The path taken').slice(0, 300), alternatives };
  });
  return JSON.stringify({ events });
};
