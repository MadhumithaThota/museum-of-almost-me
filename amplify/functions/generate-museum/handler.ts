import {
  BedrockRuntimeClient,
  ConverseCommand,
} from '@aws-sdk/client-bedrock-runtime';
import type { Handler } from 'aws-lambda';

const EXHIBIT_IMAGES = [
  '/backgrounds/05-exhibit-default.webp',
  '/backgrounds/04-gallery-hall.webp',
  '/backgrounds/02-story-input.webp',
] as const;

const MEMORY_THUMBNAIL_SETS = [
  [
    '/backgrounds/02-story-input.webp',
    '/backgrounds/06-possibilities.webp',
    '/backgrounds/03-generation-portal.webp',
    '/backgrounds/01-landing.webp',
  ],
  [
    '/backgrounds/01-landing.webp',
    '/backgrounds/06-possibilities.webp',
    '/backgrounds/03-generation-portal.webp',
    '/backgrounds/05-exhibit-default.webp',
  ],
  [
    '/backgrounds/03-generation-portal.webp',
    '/backgrounds/04-gallery-hall.webp',
    '/backgrounds/01-landing.webp',
    '/backgrounds/06-possibilities.webp',
  ],
] as const;

const VALID_ICONS = new Set(['film', 'globe', 'play', 'sparkle', 'compass']);
const VALID_ACCENTS = new Set(['warm', 'cyan', 'blue']);

const bedrock = new BedrockRuntimeClient({
  maxAttempts: 5,
  retryMode: 'adaptive',
});

interface GenerateMuseumEvent {
  arguments?: {
    story?: string;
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

function normalizePayload(raw: RawMuseumPayload) {
  const rawLives = Array.isArray(raw.alternateLives) ? raw.alternateLives.slice(0, 3) : [];
  if (rawLives.length < 3) {
    throw new Error('Model returned fewer than 3 alternate lives.');
  }

  const alternateLives = rawLives.map((life, index) => {
    const title = (life.title ?? `Path ${index + 1}`).trim();
    const thumbnails = MEMORY_THUMBNAIL_SETS[index % MEMORY_THUMBNAIL_SETS.length];
    const rawMemories = Array.isArray(life.memories) ? life.memories.slice(0, 4) : [];
    const memories = Array.from({ length: 4 }, (_, memoryIndex) => {
      const item = rawMemories[memoryIndex];
      return {
        caption: item?.caption?.trim() || `Memory 0${memoryIndex + 1}`,
        image: thumbnails[memoryIndex],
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
      image: EXHIBIT_IMAGES[index],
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

  const modelId = process.env.BEDROCK_MODEL_ID ?? 'apac.amazon.nova-pro-v1:0';

  const systemPrompt = `You are the curator of "The Museum of Almost Me", an empathetic interactive virtual museum.
Given a user's personal dream, crossroads, or "what-if" story, create a deeply personal museum response as STRICT RAW JSON ONLY (no markdown fences, no commentary).

The JSON object MUST have this exact structure:
{
  "alternateLives": [
    {
      "id": "kebab-case-id",
      "title": "The ...",
      "tagline": "3-5 word poetic motto.",
      "subtitle": "Short italic subtitle.",
      "image": "/backgrounds/05-exhibit-default.webp",
      "location": "City, Country",
      "year": "YYYY — now",
      "bio": "2-3 evocative sentences in second person ('you').",
      "letter": "3-4 heartfelt sentences from this alternate self to the user.",
      "memories": [
        { "caption": "2-4 word caption", "image": "/backgrounds/02-story-input.webp" },
        { "caption": "2-4 word caption", "image": "/backgrounds/06-possibilities.webp" },
        { "caption": "2-4 word caption", "image": "/backgrounds/03-generation-portal.webp" },
        { "caption": "2-4 word caption", "image": "/backgrounds/01-landing.webp" }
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
- alternateLives MUST have exactly 3 distinct, creative paths inspired by the user's story (one directly pursuing the dream, one unexpected adjacent creative/adventurous path, and one blending their actual path with the dream).
- For alternateLives[0].image use "/backgrounds/05-exhibit-default.webp", for [1] use "/backgrounds/04-gallery-hall.webp", for [2] use "/backgrounds/02-story-input.webp".
- Use only local /backgrounds/*.webp paths for images.
- icons must be one of: "film", "globe", "play", "sparkle", "compass".
- accents must be one of: "warm", "cyan", "blue".`;

  const response = await bedrock.send(
    new ConverseCommand({
      modelId,
      system: [{ text: systemPrompt }],
      messages: [
        {
          role: 'user',
          content: [{ text: `User story:\n${story.slice(0, 600)}` }],
        },
      ],
      inferenceConfig: {
        maxTokens: 2800,
        temperature: 0.7,
      },
    }),
  );

  const responseText =
    response.output?.message?.content?.find((block) => typeof block.text === 'string')?.text ?? '';

  if (!responseText) {
    throw new Error('Bedrock returned an empty response.');
  }

  const parsed = JSON.parse(extractJsonObject(responseText)) as RawMuseumPayload;
  return JSON.stringify(normalizePayload(parsed));
};
