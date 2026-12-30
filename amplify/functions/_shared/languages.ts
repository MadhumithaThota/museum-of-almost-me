export const LANGUAGE_LABELS = {
  en: 'English',
  te: 'Telugu',
  hi: 'Hindi',
  es: 'Spanish',
  fr: 'French',
} as const;

export type SupportedLanguage = keyof typeof LANGUAGE_LABELS;

export function normalizeLanguage(value: unknown): SupportedLanguage {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (raw in LANGUAGE_LABELS) {
    return raw as SupportedLanguage;
  }
  return 'en';
}

export function buildLanguageInstruction(language: SupportedLanguage): string {
  if (language === 'en') {
    return 'Write all user-facing prose in natural English.';
  }
  const label = LANGUAGE_LABELS[language];
  return `Write ALL user-facing prose (titles, taglines, subtitles, biographies, letters, memory captions, milestones, goals, timeline event titles/descriptions/significance, Butterfly steps/decisions, Possibilities summary/actions, What-If replies/assumptions, and chat replies) naturally in ${label}. CRITICAL: NEVER translate JSON property keys or canonical English enum values — "sceneTheme" MUST strictly remain one of "creator", "explorer", "researcher", "director", "musician", "community", "culinary", "gallery"; timeline "category" MUST strictly remain one of EDUCATION, CAREER, ACHIEVEMENT, CHALLENGE, RELATIONSHIP, DECISION, PERSONAL_GROWTH; "icon" MUST remain in English ("film", "globe", "play", "sparkle", "compass"); and "accent" MUST remain "warm", "cyan", or "blue".`;
}
