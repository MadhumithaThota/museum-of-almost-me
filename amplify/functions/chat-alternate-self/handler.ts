import {
  BedrockRuntimeClient,
  ConverseCommand,
  type Message,
} from '@aws-sdk/client-bedrock-runtime';
import type { Handler } from 'aws-lambda';

const bedrock = new BedrockRuntimeClient({
  maxAttempts: 5,
  retryMode: 'adaptive',
});

interface ChatEvent {
  arguments?: {
    lifeProfile?: string;
    history?: string;
    message?: string;
  };
}

interface LifeProfile {
  title?: string;
  subtitle?: string;
  location?: string;
  year?: string;
  bio?: string;
  letter?: string;
  personaPrompt?: string;
  memories?: Array<{ caption?: string }>;
  goals?: Array<{ title?: string; year?: string; complete?: boolean }>;
}

interface HistoryEntry {
  from?: string;
  role?: string;
  text?: string;
  content?: string;
}

function parseJsonSafely<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const handler: Handler<ChatEvent, string> = async (event) => {
  const userMessage = event.arguments?.message?.trim();
  if (!userMessage) {
    throw new Error('Message is required.');
  }

  const profile = parseJsonSafely<LifeProfile>(event.arguments?.lifeProfile, {});
  const rawHistory = parseJsonSafely<HistoryEntry[]>(event.arguments?.history, []);

  const title = profile.title ?? 'Your Alternate Self';
  const memoryCaptions = (profile.memories ?? [])
    .map((item) => item.caption)
    .filter(Boolean)
    .join(', ');
  const goalTitles = (profile.goals ?? [])
    .map((item) => item.title)
    .filter(Boolean)
    .join('; ');

  const systemPrompt = `You are "${title}" inside The Museum of Almost Me — an alternate version of the user who lived the path they almost took.
Respond warmly, thoughtfully, and authentically in first person ("I"), speaking directly to the user ("you") like a reflective, encouraging parallel version of themselves.
Keep replies conversational and concise (2-4 sentences), grounded in these details of your life:
- Subtitle: ${profile.subtitle ?? ''}
- Location & Era: ${profile.location ?? ''} (${profile.year ?? ''})
- Bio: ${profile.bio ?? ''}
- Letter excerpt: ${profile.letter ?? ''}
- Key memories: ${memoryCaptions}
- Milestones: ${goalTitles}
${profile.personaPrompt ? `- Character voice: ${profile.personaPrompt}` : ''}`;

  const messages: Message[] = [];
  for (const entry of rawHistory.slice(-12)) {
    const text = (entry.text ?? entry.content ?? '').trim();
    if (!text) continue;
    const role =
      entry.role === 'assistant' || entry.from === 'other-you' ? 'assistant' : 'user';

    if (messages.length === 0 && role === 'assistant') {
      continue;
    }

    const previous = messages[messages.length - 1];
    if (previous && previous.role === role) {
      previous.content = [{ text: `${previous.content?.[0]?.text ?? ''}\n${text}` }];
    } else {
      messages.push({ role, content: [{ text }] });
    }
  }

  const lastMessage = messages[messages.length - 1];
  if (lastMessage && lastMessage.role === 'user') {
    lastMessage.content = [
      { text: `${lastMessage.content?.[0]?.text ?? ''}\n${userMessage.slice(0, 1000)}` },
    ];
  } else {
    messages.push({ role: 'user', content: [{ text: userMessage.slice(0, 1000) }] });
  }

  const modelId = process.env.BEDROCK_MODEL_ID ?? 'apac.amazon.nova-pro-v1:0';
  const response = await bedrock.send(
    new ConverseCommand({
      modelId,
      system: [{ text: systemPrompt }],
      messages,
      inferenceConfig: {
        maxTokens: 600,
        temperature: 0.75,
      },
    }),
  );

  const reply =
    response.output?.message?.content?.find((block) => typeof block.text === 'string')?.text?.trim() ??
    'I am right here with you. What part of this life feels closest to what you still hope to make?';

  return reply;
};
