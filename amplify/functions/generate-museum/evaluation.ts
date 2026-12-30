import { ConverseCommand, type BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { emitBedrockEmf } from '../_shared/metrics';
import { buildLanguageInstruction, normalizeLanguage } from '../_shared/languages';

type Life = {
  id: string;
  title: string;
  tagline: string;
  subtitle: string;
  location: string;
  year: string;
  bio: string;
  letter: string;
  memories: Array<{ caption: string; image: string }>;
  goals: Array<{ title: string; year: string; complete: boolean }>;
  personaPrompt: string;
};

type Dimension = 'personalityConsistency' | 'uniqueness' | 'narrativeCoherence' | 'originalStoryRelevance';
type Issue = { category: string; severity: string; description: string };
type LifeEvaluation = {
  lifeId: string;
  scores: Record<Dimension, number>;
  overallScore: number;
  issues: Issue[];
  strengths: string[];
  recommendations: string[];
};

export type MuseumEvaluation = {
  status: 'EXCELLENT' | 'GOOD' | 'MINOR_IMPROVEMENTS' | 'REVIEW' | 'UNAVAILABLE';
  overallScore: number | null;
  evaluations: LifeEvaluation[];
  attempts: number;
};

const DIMENSIONS: Dimension[] = [
  'personalityConsistency', 'uniqueness', 'narrativeCoherence', 'originalStoryRelevance',
];
const categoryFor: Record<Dimension, string> = {
  personalityConsistency: 'PERSONALITY_CONSISTENCY', uniqueness: 'UNIQUENESS',
  narrativeCoherence: 'NARRATIVE_COHERENCE', originalStoryRelevance: 'ORIGINAL_STORY_RELEVANCE',
};

function jsonFrom(text: string): unknown {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Bedrock returned malformed evaluation JSON.');
  return JSON.parse(clean.slice(start, end + 1));
}

function validateEvaluation(value: unknown, lives: Life[]): LifeEvaluation[] {
  const rows = (value as { evaluations?: unknown })?.evaluations;
  if (!Array.isArray(rows) || rows.length !== lives.length) throw new Error('Evaluation life count was invalid.');
  const byId = new Map<string, LifeEvaluation>();
  for (const row of rows) {
    const item = row as Partial<LifeEvaluation>;
    if (typeof item.lifeId !== 'string' || byId.has(item.lifeId) || !item.scores) throw new Error('Evaluation schema was invalid.');
    const scores = {} as Record<Dimension, number>;
    for (const dimension of DIMENSIONS) {
      const score = item.scores[dimension];
      if (typeof score !== 'number' || !Number.isFinite(score)) throw new Error(`Missing ${dimension} score.`);
      scores[dimension] = Math.max(0, Math.min(100, Math.round(score)));
    }
    if (!lives.some((life) => life.id === item.lifeId)) throw new Error('Unknown evaluation life ID.');
    byId.set(item.lifeId, {
      lifeId: item.lifeId,
      scores,
      overallScore: Math.round(DIMENSIONS.reduce((sum, key) => sum + scores[key], 0) / 4),
      issues: Array.isArray(item.issues) ? item.issues.filter((issue): issue is Issue =>
        Boolean(issue && typeof issue.description === 'string' && typeof issue.category === 'string' && typeof issue.severity === 'string')) : [],
      strengths: Array.isArray(item.strengths) ? item.strengths.filter((v): v is string => typeof v === 'string').slice(0, 4) : [],
      recommendations: Array.isArray(item.recommendations) ? item.recommendations.filter((v): v is string => typeof v === 'string').slice(0, 4) : [],
    });
  }
  return lives.map((life) => {
    const result = byId.get(life.id);
    if (!result) throw new Error('Evaluation omitted a life.');
    return result;
  });
}

function statusFor(score: number, excellent: number, good: number, pass: number): MuseumEvaluation['status'] {
  if (score >= excellent) return 'EXCELLENT';
  if (score >= good) return 'GOOD';
  if (score >= pass) return 'MINOR_IMPROVEMENTS';
  return 'REVIEW';
}

function threshold(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : fallback;
}

async function evaluate(client: BedrockRuntimeClient, modelId: string, story: string, lives: Life[]) {
  const callStart = Date.now();
  try {
    const response = await client.send(new ConverseCommand({
      modelId,
      system: [{ text: `Evaluate the supplied three alternate lives as an editorial quality check. Compare uniqueness across all three. Assess personality consistency across bio, letter, memories, goals and personaPrompt; narrative coherence; and direct relevance to the original story. Be conservative about contradictions and do not infer personal facts absent from the story. Return STRICT JSON only: {"evaluations":[{"lifeId":"...","scores":{"personalityConsistency":0,"uniqueness":0,"narrativeCoherence":0,"originalStoryRelevance":0},"issues":[{"category":"PERSONALITY_CONSISTENCY|UNIQUENESS|NARRATIVE_COHERENCE|ORIGINAL_STORY_RELEVANCE","severity":"LOW|MEDIUM|HIGH","description":"brief user-safe finding"}],"strengths":["brief"],"recommendations":["specific edit"]}]}. Scores are integers 0-100. Do not include reasoning or hidden analysis. Uniqueness is comparative, and each life receives its own relative score.` }],
      messages: [{ role: 'user', content: [{ text: JSON.stringify({ story: story.slice(0, 600), alternateLives: lives }) }] }],
      inferenceConfig: { maxTokens: 1200, temperature: 0.1 },
    }));
    emitBedrockEmf({
      functionName: 'generate-museum',
      modelId,
      operation: 'evaluateMuseum',
      inputTokens: response.usage?.inputTokens,
      outputTokens: response.usage?.outputTokens,
      latencyMs: Date.now() - callStart,
    });
    const text = response.output?.message?.content?.find((block) => typeof block.text === 'string')?.text ?? '';
    if (!text) throw new Error('Bedrock returned an empty evaluation.');
    return validateEvaluation(jsonFrom(text), lives);
  } catch (error) {
    emitBedrockEmf({
      functionName: 'generate-museum',
      modelId,
      operation: 'evaluateMuseum',
      latencyMs: Date.now() - callStart,
      error: true,
    });
    throw error;
  }
}

export async function evaluateAndImprove(
  client: BedrockRuntimeClient,
  scoringModelId: string,
  story: string,
  initialLives: Life[],
  repairModelId = scoringModelId,
  language = 'en',
): Promise<{ lives: Life[]; evaluation: MuseumEvaluation }> {
  if (process.env.SKIP_EVALUATION === 'true') {
    return {
      lives: initialLives,
      evaluation: { overallScore: null, status: 'UNAVAILABLE', evaluations: [], attempts: 0 },
    };
  }
  const startedAt = Date.now();
  const excellent = threshold('EVALUATION_EXCELLENT_THRESHOLD', 90);
  const good = threshold('EVALUATION_GOOD_THRESHOLD', 80);
  const pass = threshold('EVALUATION_PASS_THRESHOLD', 70);
  const configuredRetries = Number(process.env.EVALUATION_RETRY_LIMIT ?? 1);
  const retryLimit = Number.isFinite(configuredRetries) ? Math.max(0, Math.min(1, configuredRetries)) : 1;
  const targetLang = normalizeLanguage(language);
  let lives = initialLives;
  try {
    let evaluations = await evaluate(client, scoringModelId, story, lives);
    let attempts = 0;
    const needsWork = evaluations.filter((row) => row.overallScore < pass);
    if (needsWork.length && retryLimit > 0) {
      const originalLives = lives;
      const repairStart = Date.now();
      try {
        const response = await client.send(new ConverseCommand({
          modelId: repairModelId,
          system: [{ text: `Make only targeted edits to the requested alternate lives and fields. Preserve strong writing and all unrelated content. Address the listed issues, keep chronology plausible, retain supplied user story facts only, and keep career/theme fields consistent. ${buildLanguageInstruction(targetLang)} Return STRICT JSON only as {"alternateLives":[{"id":"existing-id","bio":"updated full bio","letter":"updated full letter","memories":[{"caption":"...","image":"existing local image path"}],"goals":[{"title":"...","year":"...","complete":true}],"personaPrompt":"updated full prompt"}]}. Include exactly the requested IDs. Do not include analysis.` }],
          messages: [{ role: 'user', content: [{ text: JSON.stringify({ story: story.slice(0, 600), lives: lives.filter((life) => needsWork.some((row) => row.lifeId === life.id)), evaluations: needsWork }) }] }],
          inferenceConfig: { maxTokens: 1600, temperature: 0.25 },
        }));
        emitBedrockEmf({
          functionName: 'generate-museum',
          modelId: repairModelId,
          operation: 'repairMuseum',
          inputTokens: response.usage?.inputTokens,
          outputTokens: response.usage?.outputTokens,
          latencyMs: Date.now() - repairStart,
        });
        const responseText = response.output?.message?.content?.find((block) => typeof block.text === 'string')?.text ?? '';
        const edits = (jsonFrom(responseText) as { alternateLives?: Partial<Life>[] }).alternateLives;
        if (!Array.isArray(edits)) throw new Error('Repair response was malformed.');
        const editsById = new Map(edits.map((life) => [life.id, life]));
        const revisedLives = lives.map((life) => {
          if (!needsWork.some((row) => row.lifeId === life.id)) return life;
          const edit = editsById.get(life.id);
          if (!edit) return life;
          return {
            ...life,
            ...(typeof edit.bio === 'string' ? { bio: edit.bio } : {}),
            ...(typeof edit.letter === 'string' ? { letter: edit.letter } : {}),
            ...(Array.isArray(edit.memories) && edit.memories.length === life.memories.length
              ? { memories: life.memories.map((memory, index) => ({
                  ...memory,
                  ...(typeof edit.memories?.[index]?.caption === 'string'
                    ? { caption: edit.memories[index].caption.trim().slice(0, 180) }
                    : {}),
                })) }
              : {}),
            ...(Array.isArray(edit.goals) && edit.goals.length === life.goals.length
              ? { goals: life.goals.map((goal, index) => ({
                  title: typeof edit.goals?.[index]?.title === 'string' ? edit.goals[index].title.trim().slice(0, 180) : goal.title,
                  year: typeof edit.goals?.[index]?.year === 'string' ? edit.goals[index].year.trim().slice(0, 32) : goal.year,
                  complete: typeof edit.goals?.[index]?.complete === 'boolean' ? edit.goals[index].complete : goal.complete,
                })) }
              : {}),
            ...(typeof edit.personaPrompt === 'string' ? { personaPrompt: edit.personaPrompt } : {}),
          };
        });
        const revisedEvaluation = await evaluate(client, scoringModelId, story, revisedLives);
        lives = revisedLives;
        evaluations = revisedEvaluation;
        attempts = 1;
      } catch (error) {
        emitBedrockEmf({
          functionName: 'generate-museum',
          modelId: repairModelId,
          operation: 'repairMuseum',
          latencyMs: Date.now() - repairStart,
          error: true,
        });
        lives = originalLives;
        console.error('Museum targeted improvement failed; retaining original content.', error);
      }
    }
    const overallScore = Math.round(evaluations.reduce((sum, row) => sum + row.overallScore, 0) / evaluations.length);
    const evaluation: MuseumEvaluation = {
      overallScore,
      status: statusFor(overallScore, excellent, good, pass),
      evaluations,
      attempts,
    };
    console.info('Museum quality evaluation completed.', {
      status: evaluation.status,
      overallScore,
      attempts,
      latencyMs: Date.now() - startedAt,
    });
    return { lives, evaluation };
  } catch (error) {
    console.error('Museum quality evaluation failed.', { error, latencyMs: Date.now() - startedAt });
    return { lives: initialLives, evaluation: { overallScore: null, status: 'UNAVAILABLE', evaluations: [], attempts: 0 } };
  }
}

export function evaluationIssueCategory(dimension: Dimension): string {
  return categoryFor[dimension];
}
