const HISTORY_PREFIX = 'museum_history_meta_v1:'

export function createGenerationRequestKey() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function cleanText(value) {
  return String(value || '').trim().replace(/\s+/g, ' ')
}

function fallbackTitle(story = '') {
  const words = cleanText(story).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
  const seeds = ['The Open Chapter', 'A Different Horizon', 'The Unchosen Road', 'A Life Reimagined']
  const hash = words.join('').split('').reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 0)
  return seeds[hash % seeds.length]
}

export function getMuseumDisplayTitle(title, story) {
  const cleanTitle = cleanText(title)
  const cleanStory = cleanText(story)
  const truncatedPrompt = cleanTitle.endsWith('...') && cleanStory.toLocaleLowerCase().startsWith(cleanTitle.slice(0, -3).toLocaleLowerCase())
  if (!cleanTitle || cleanTitle.toLocaleLowerCase() === cleanStory.toLocaleLowerCase() || truncatedPrompt) {
    return fallbackTitle(cleanStory)
  }
  return cleanTitle
}

export function addMuseumEditions(museums) {
  const counts = new Map()
  for (const museum of museums || []) {
    const prompt = cleanText(museum.story).toLocaleLowerCase()
    if (!prompt) continue
    counts.set(prompt, (counts.get(prompt) || 0) + 1)
  }
  const seen = new Map()
  return (museums || []).map((museum) => {
    const prompt = cleanText(museum.story).toLocaleLowerCase()
    const edition = (seen.get(prompt) || 0) + 1
    seen.set(prompt, edition)
    return { ...museum, edition: prompt && counts.get(prompt) > 1 ? edition : null }
  })
}

export function readHistoryMeta(userId) {
  if (!userId || typeof window === 'undefined') return {}
  try {
    const parsed = JSON.parse(window.localStorage.getItem(`${HISTORY_PREFIX}${userId}`) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function writeMuseumOpenedAt(userId, museumId, at = new Date().toISOString()) {
  if (!userId || !museumId || typeof window === 'undefined') return {}
  const current = readHistoryMeta(userId)
  const next = { ...current, [museumId]: { ...(current[museumId] || {}), lastOpenedAt: at } }
  try {
    window.localStorage.setItem(`${HISTORY_PREFIX}${userId}`, JSON.stringify(next))
  } catch {
    // Keep history usable if browser storage is disabled.
  }
  return next
}

export function writeChatRecency(userId, lifeId, at) {
  if (!userId || !lifeId || !at || typeof window === 'undefined') return readHistoryMeta(userId)
  const current = readHistoryMeta(userId)
  const savedAt = current.chats?.[lifeId]
  const nextAt = savedAt && savedAt > at ? savedAt : at
  const next = { ...current, chats: { ...(current.chats || {}), [lifeId]: nextAt } }
  try {
    window.localStorage.setItem(`${HISTORY_PREFIX}${userId}`, JSON.stringify(next))
  } catch {
    // Keep history usable if browser storage is disabled.
  }
  return next
}

export function formatHistoryDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date)
}
