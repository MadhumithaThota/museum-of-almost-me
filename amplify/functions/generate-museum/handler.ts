import {
  BedrockRuntimeClient,
  ConverseCommand,
} from '@aws-sdk/client-bedrock-runtime';
import type { Handler } from 'aws-lambda';
import { evaluateAndImprove } from './evaluation';
import { emitBedrockEmf } from '../_shared/metrics';
import { getLiteModelId, getProModelId } from '../_shared/models';
import { buildLanguageInstruction, normalizeLanguage } from '../_shared/languages';

export const SCENE_THEME_MAP = {
  creator: '/backgrounds/05-creator.webp',
  explorer: '/backgrounds/05-explorer.webp',
  researcher: '/backgrounds/05-researcher.webp',
  director: '/backgrounds/05-director.webp',
  musician: '/backgrounds/05-musician.webp',
  community: '/backgrounds/05-community.webp',
  culinary: '/backgrounds/05-culinary.webp',
  gallery: '/backgrounds/05-default.webp',
} as const;

export type SceneTheme = keyof typeof SCENE_THEME_MAP;

const VALID_ICONS = new Set(['film', 'globe', 'play', 'sparkle', 'compass']);
const VALID_ACCENTS = new Set(['warm', 'cyan', 'blue']);

const bedrock = new BedrockRuntimeClient({
  maxAttempts: 5,
  retryMode: 'adaptive',
});

interface GenerateMuseumEvent {
  arguments?: {
    story?: string;
    gender?: string;
    language?: string;
  };
}

interface RawMemory {
  caption?: string;
  image?: string;
}

interface RawGoal {
  title?: string;
  year?: string;
  complete?: boolean;
}

interface RawAlternateLife {
  id?: string;
  title?: string;
  tagline?: string;
  subtitle?: string;
  sceneTheme?: string;
  image?: string;
  location?: string;
  year?: string;
  bio?: string;
  letter?: string;
  memories?: RawMemory[];
  goals?: RawGoal[];
  personaPrompt?: string;
}

interface RawButterflyStep {
  stage?: string;
  title?: string;
  description?: string;
}

interface RawActionItem {
  number?: string;
  title?: string;
  subtitle?: string;
  action?: string;
  icon?: string;
  accent?: string;
}

interface RawMuseumPayload {
  title?: string;
  alternateLives?: RawAlternateLife[];
  butterflyEffect?: RawButterflyStep[];
  possibilities?: {
    summary?: string;
    actions?: RawActionItem[];
  };
}

function extractJsonObject(rawText: string): string {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstBrace = stripped.indexOf('{');
  const lastBrace = stripped.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return stripped.slice(firstBrace, lastBrace + 1);
  }
  return stripped;
}

function slugify(value: string, fallback: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

const OUT_OF_LIST_CAREER_PATTERN =
  /\b(batsm[ae]n|cricketer?|footballer|soccer|rac(?:er|ing)|motorsport|athlete|olympian|pilot|aviator|astronaut|cosmonaut|lawyer|attorney|barrister|judge|finance|banker|trader|accountant|police|officer|soldier|military)\b/;

export function extractActivePivotText(text: string): string | null {
  if (!text) return null;
  const pivotClause = text.match(
    /(?:\bturned\b|\bbecame\b|\bbecoming\b|\bnow(?:\s+(?:a|an))?\b|\bto\s+become\b|\binto\b)\s+(.+)$/i,
  );
  if (pivotClause?.[1]) {
    return pivotClause[1].trim();
  }
  const fromToClause = text.match(/\bfrom\s+.+?\s+\bto\s+([^.,;!?]+)$/i);
  if (fromToClause?.[1]) {
    return fromToClause[1].trim();
  }
  return null;
}

export function inferSceneTheme(life: RawAlternateLife): SceneTheme {
  const primaryText = [life.title, life.tagline, life.subtitle]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const fullText = [primaryText, life.bio]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const matchTheme = (text: string): SceneTheme | null => {
    if (
      /\b(music|musical|musician|singer|songwriter|songsmith|lyricist|composer|vocalist|instrumentalist|(?:audio|music|record|sound)\s+producer|sound\s+(?:architect|designer)|pianist|guitarist|violinist|cellist|drummer|rapper|dj|band|bandleader|orchestra|conductor|choir|melodist|recording\s+artist)\b/.test(
        text,
      )
    ) {
      return 'musician';
    }
    if (
      /\b(filmmaker|film\s*maker|film\s+director|movie\s+director|cinema\s*maker|cinema|cinematographer|screenwriter|film\s+editor|video\s+producer|documentary\s+maker)\b/.test(
        text,
      ) ||
      (/\bdirector\b/.test(text) && /\b(film|cinema|movie|screen(?:writ|play)?|video|documentary)\b/.test(text))
    ) {
      return 'director';
    }
    if (
      /\b(explorer|traveler|traveller|mountaineer|(?:adventure|field|wildlife)\s+photographer|wildlife\s+conservationist|sailor|expedition|cartographer|trekker|backpacker|nomadic)\b/.test(
        text,
      )
    ) {
      return 'explorer';
    }
    if (
      /\b(researcher|scientist|astronomer|astrophysicist|biologist|chemist|physicist|data\s+scientist|doctor|physician|surgeon|medical\s+researcher|lab\s+engineer|historian|scholar|professor|academic|archaeologist)\b/.test(
        text,
      )
    ) {
      return 'researcher';
    }
    if (
      /\b(chef|baker|pastry\s+chef|restaurateur|barista|culinary\s+artist|vintner|winemaker|sommelier|food\s+writer)\b/.test(
        text,
      )
    ) {
      return 'culinary';
    }
    if (
      /\b(teacher|educator|mentor|social\s+worker|counselor|(?:civic|nonprofit|community)\s+(?:organizer|leader)|librarian|humanitarian)\b/.test(
        text,
      )
    ) {
      return 'community';
    }
    if (
      /\b(architect|visual\s+artist|painter|illustrator|sculptor|(?:graphic|product|ux|ui|fashion)\s+designer|designer|software\s+builder|(?:indie|startup)\s+founder|founder|entrepreneur|writer|author|novelist|poet|journalist)\b/.test(
        text,
      )
    ) {
      return 'creator';
    }
    return null;
  };

  // Evaluate career pivots first ("Banker Turned Baker", "Former Pilot, Now Filmmaker") on destination role.
  const activePivot = extractActivePivotText(primaryText);
  if (activePivot) {
    if (OUT_OF_LIST_CAREER_PATTERN.test(activePivot)) {
      return 'gallery';
    }
    const pivotMatch = matchTheme(activePivot);
    if (pivotMatch) {
      return pivotMatch;
    }
  }

  // Step 1: Out-of-list professions in primaryText always use the multi-path gallery hall.
  if (OUT_OF_LIST_CAREER_PATTERN.test(primaryText)) {
    return 'gallery';
  }

  // Step 2: Explicit primaryText domain match takes precedence over a generic/wrong sceneTheme.
  const primaryMatch = matchTheme(primaryText);
  if (primaryMatch) {
    return primaryMatch;
  }

  // Step 3: Valid explicit sceneTheme when not contradicted by Steps 1–2 (essential for non-English titles).
  const explicit = life.sceneTheme?.trim().toLowerCase() as SceneTheme | undefined;
  if (explicit && explicit in SCENE_THEME_MAP) {
    return explicit;
  }

  // Step 4: Match fullText (bio) only if no out-of-list career is named there either.
  if (OUT_OF_LIST_CAREER_PATTERN.test(fullText)) {
    return 'gallery';
  }

  // Step 5: Fallback to universal multi-path gallery hall.
  return matchTheme(fullText) ?? 'gallery';
}

function normalizePayload(raw: RawMuseumPayload) {
  const rawLives = Array.isArray(raw.alternateLives) ? raw.alternateLives.slice(0, 3) : [];
  if (rawLives.length < 3) {
    throw new Error('Model returned fewer than 3 alternate lives.');
  }

  const alternateLives = rawLives.map((life, index) => {
    const title = (life.title ?? `Path ${index + 1}`).trim();
    const sceneTheme = inferSceneTheme(life);
    const themeBackground = SCENE_THEME_MAP[sceneTheme];
    const rawMemories = Array.isArray(life.memories) ? life.memories.slice(0, 4) : [];
    const memories = Array.from({ length: 4 }, (_, memoryIndex) => {
      const item = rawMemories[memoryIndex];
      return {
        caption: item?.caption?.trim() || `Memory 0${memoryIndex + 1}`,
        image: themeBackground,
      };
    });

    const rawGoals = Array.isArray(life.goals) ? life.goals.slice(0, 4) : [];
    const goals = Array.from({ length: 4 }, (_, goalIndex) => {
      const item = rawGoals[goalIndex];
      return {
        title: item?.title?.trim() || `Milestone ${goalIndex + 1}`,
        year: item?.year?.trim() || (goalIndex === 3 ? 'Next' : `${2016 + goalIndex * 3}`),
        complete: typeof item?.complete === 'boolean' ? item.complete : goalIndex < 3,
      };
    });

    return {
      id: slugify(life.id ?? title, `life-${index + 1}`),
      title,
      tagline: life.tagline?.trim() || 'A road less traveled.',
      subtitle: life.subtitle?.trim() || 'An alternate chapter.',
      sceneTheme,
      image: SCENE_THEME_MAP[sceneTheme],
      location: life.location?.trim() || 'Somewhere familiar',
      year: life.year?.trim() || '2015 — now',
      bio: life.bio?.trim() || 'A life shaped by a single brave turning point.',
      letter: life.letter?.trim() || 'I still think about the moment our paths diverged.',
      memories,
      goals,
      personaPrompt:
        life.personaPrompt?.trim() ||
        `You are the version of the user living as "${title}". Speak warmly in first person, grounded in this life's memories and choices.`,
    };
  });

  const rawButterfly = Array.isArray(raw.butterflyEffect)
    ? raw.butterflyEffect.slice(0, 3)
    : [];
  const defaultStages = ['THE MOMENT', 'THE RIPPLE', 'THE ECHO'];
  const butterflyEffect = Array.from({ length: 3 }, (_, index) => {
    const step = rawButterfly[index];
    return {
      stage: step?.stage?.trim() || defaultStages[index],
      title: step?.title?.trim() || 'A small turning point.',
      description:
        step?.description?.trim() ||
        'One decision opened a different set of rooms, people, and possibilities.',
    };
  });

  const rawActions = Array.isArray(raw.possibilities?.actions)
    ? raw.possibilities.actions.slice(0, 3)
    : [];
  const defaultIcons = ['film', 'globe', 'play'] as const;
  const defaultAccents = ['warm', 'cyan', 'blue'] as const;
  const actions = Array.from({ length: 3 }, (_, index) => {
    const item = rawActions[index];
    const icon = item?.icon && VALID_ICONS.has(item.icon) ? item.icon : defaultIcons[index];
    const accent =
      item?.accent && VALID_ACCENTS.has(item.accent) ? item.accent : defaultAccents[index];

    return {
      number: item?.number?.trim() || `0${index + 1}`,
      title: item?.title?.trim() || 'Take one small step this week',
      subtitle: item?.subtitle?.trim() || undefined,
      action: item?.action?.trim() || 'Get Started',
      icon,
      accent,
    };
  });

  return {
    title: raw.title?.trim() || '',
    alternateLives,
    butterflyEffect,
    possibilities: {
      summary:
        raw.possibilities?.summary?.trim() ||
        'Even though you chose a different path, your dreams are still within reach!',
      actions,
    },
  };
}

export const handler: Handler<GenerateMuseumEvent, string> = async (event) => {
  const story = event.arguments?.story?.trim();
  if (!story) {
    throw new Error('Story is required.');
  }

  const rawGender = event.arguments?.gender?.trim().toLowerCase();
  const userGender = rawGender === 'female' ? 'Female' : rawGender === 'male' ? 'Male' : '';
  const perspectiveRule =
    userGender
      ? `The user's own gender is "${userGender}". Because each alternate self is another version of the user, write the first-person letter, biography ("bio"), key "memories", and "personaPrompt" using natural ${userGender === 'Female' ? 'female (she/her)' : 'male (he/him)'} voice, pronouns, and lived perspective. NEVER steer career choices, ambitions, or "sceneTheme" room backgrounds based on gender—keep all careers and "sceneTheme" selections driven strictly by the user's dream text.`
      : `No user gender is specified (guest user): keep the alternate self's first-person letter, biography ("bio"), key "memories", and "personaPrompt" gender-neutral without assuming he or she.`;

  const targetLanguage = normalizeLanguage(event.arguments?.language);
  const languageRule = buildLanguageInstruction(targetLanguage);
  const proModelId = getProModelId();
  const liteModelId = getLiteModelId();

  const systemPrompt = `You are the curator of "The Museum of Almost Me", an empathetic interactive virtual museum.
Given a user's personal dream, crossroads, or "what-if" story, create a deeply personal museum response as STRICT RAW JSON ONLY (no markdown fences, no commentary).

Language requirement: ${languageRule}

The JSON object MUST have this exact structure:
{
  "title": "A distinct 3-6 word poetic exhibition title",
  "alternateLives": [
    {
      "id": "kebab-case-id",
      "title": "The ...",
      "tagline": "3-5 word poetic motto.",
      "subtitle": "Short italic subtitle.",
      "sceneTheme": "gallery",
      "location": "City, Country",
      "year": "YYYY — now",
      "bio": "2-3 evocative sentences in second person ('you').",
      "letter": "3-4 heartfelt sentences from this alternate self to the user.",
      "memories": [
        { "caption": "2-4 word caption", "image": "/backgrounds/05-default.webp" },
        { "caption": "2-4 word caption", "image": "/backgrounds/05-default.webp" },
        { "caption": "2-4 word caption", "image": "/backgrounds/05-default.webp" },
        { "caption": "2-4 word caption", "image": "/backgrounds/05-default.webp" }
      ],
      "goals": [
        { "title": "Milestone 1", "year": "2016", "complete": true },
        { "title": "Milestone 2", "year": "2019", "complete": true },
        { "title": "Milestone 3", "year": "2022", "complete": true },
        { "title": "Future aspiration", "year": "Next", "complete": false }
      ],
      "personaPrompt": "First-person character voice & background guidance for live chat."
    }
  ],
  "butterflyEffect": [
    { "stage": "THE MOMENT", "title": "...", "description": "..." },
    { "stage": "THE RIPPLE", "title": "...", "description": "..." },
    { "stage": "THE ECHO", "title": "...", "description": "..." }
  ],
  "possibilities": {
    "summary": "1 empathetic sentence reminding the user their dream is still alive.",
    "actions": [
      { "number": "01", "title": "Concrete first step", "subtitle": "(this weekend!)", "action": "Get Started", "icon": "film", "accent": "warm" },
      { "number": "02", "title": "Community/peer step", "action": "Find Groups", "icon": "globe", "accent": "cyan" },
      { "number": "03", "title": "Skill-building step", "action": "Start Learning", "icon": "play", "accent": "blue" }
    ]
  }
}

Rules:
- Give the exhibition a distinctive, poetic 3-6 word title. Never repeat the user's prompt verbatim or use a truncated sentence as the title. Vary title phrasing on each generation of the same prompt.
- alternateLives MUST have exactly 3 distinct, creative paths inspired by the user's story (one directly pursuing the dream, one unexpected adjacent creative/adventurous path, and one blending their actual path with the dream).
- Classify "sceneTheme" strictly by the persona's ACTUAL profession or lifestyle—ignore poetic metaphors (for example, "a new canvas", "stroke of brilliance", or "on the pitch" for a cricketer must NEVER map to "creator" or "musician"):
  - "director": Filmmakers, cinema makers, film/movie directors, cinematographers, screenwriters, film editors, video producers, documentary makers.
  - "creator": Architects, visual artists, painters, illustrators, sculptors, designers, software builders, indie/startup founders, entrepreneurs, writers, authors, poets, journalists.
  - "musician": Musicians, musical artists, songsmiths, songwriters, lyricists, singers, composers, vocalists, instrumentalists, audio/music/record/sound producers, pianists, guitarists, violinists, cellists, drummers, rappers, DJs, bandleaders, conductors.
  - "explorer": Travelers, mountaineers, adventure/field/wildlife photographers, wildlife conservationists, sailors, expeditions, cartographers, trekkers, backpackers, field explorers.
  - "researcher": Scientists, researchers, astronomers, physicists, biologists, chemists, data scientists, doctors, surgeons, medical researchers, lab engineers, historians, scholars, professors, archaeologists.
  - "culinary": Chefs, bakers, pastry chefs, restaurateurs, baristas, culinary artists, vintners, sommeliers, food writers.
  - "community": Teachers, educators, mentors, social workers, counselors, civic/nonprofit/community organizers, librarians, humanitarians.
  - "gallery": Default for every other path not listed above—including sports and athletes (cricketers, batsmen, footballers, racers), pilots, astronauts, lawyers, finance, accountants, police/military, and general or mixed lives.
- ${perspectiveRule}
- Use distinct "sceneTheme" values across the 3 rooms when the paths belong to different domains above; otherwise use "gallery" whenever a path falls outside those 7 domains.
- Use only local /backgrounds/05-*.webp room paths matching each life's sceneTheme for memory images.
- icons must be one of: "film", "globe", "play", "sparkle", "compass".
- accents must be one of: "warm", "cyan", "blue".`;

  const startedAt = Date.now();
  let response;
  try {
    response = await bedrock.send(
      new ConverseCommand({
        modelId: proModelId,
        system: [{ text: systemPrompt }],
        messages: [
          {
            role: 'user',
            content: [
              {
                text: `${userGender ? `User gender: ${userGender}\n` : ''}Language: ${targetLanguage}\nUser story:\n${story.slice(0, 600)}`,
              },
            ],
          },
        ],
        inferenceConfig: {
          maxTokens: 2600,
          temperature: 0.7,
        },
      }),
    );
    emitBedrockEmf({
      functionName: 'generate-museum',
      modelId: proModelId,
      operation: 'generateMuseum',
      inputTokens: response.usage?.inputTokens,
      outputTokens: response.usage?.outputTokens,
      latencyMs: Date.now() - startedAt,
    });
  } catch (error) {
    emitBedrockEmf({
      functionName: 'generate-museum',
      modelId: proModelId,
      operation: 'generateMuseum',
      latencyMs: Date.now() - startedAt,
      error: true,
    });
    throw error;
  }

  const responseText =
    response.output?.message?.content?.find((block) => typeof block.text === 'string')?.text ?? '';

  if (!responseText) {
    throw new Error('Bedrock returned an empty response.');
  }

  const parsed = JSON.parse(extractJsonObject(responseText)) as RawMuseumPayload;
  const normalized = normalizePayload(parsed);
  const evaluationResult = await evaluateAndImprove(
    bedrock,
    liteModelId,
    story,
    normalized.alternateLives,
    proModelId,
    targetLanguage,
  );
  return JSON.stringify({ ...normalized, alternateLives: evaluationResult.lives, evaluation: evaluationResult.evaluation });
};
