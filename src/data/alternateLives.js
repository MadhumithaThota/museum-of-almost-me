export const THEME_BACKGROUNDS = {
  creator: '/backgrounds/05-creator.webp',
  explorer: '/backgrounds/05-explorer.webp',
  researcher: '/backgrounds/05-researcher.webp',
  director: '/backgrounds/05-director.webp',
  musician: '/backgrounds/05-musician.webp',
  community: '/backgrounds/05-community.webp',
  culinary: '/backgrounds/05-culinary.webp',
  gallery: '/backgrounds/05-default.webp',
}

export const SCENE_THEME_BACKGROUNDS = THEME_BACKGROUNDS

export const VALID_ROOM_PATHS = new Set(Object.values(THEME_BACKGROUNDS))

export const GENERIC_APP_BACKGROUNDS = new Set([
  '/backgrounds/01-landing.webp',
  '/backgrounds/02-story-input.webp',
  '/backgrounds/03-generation-portal.webp',
  '/backgrounds/04-gallery-hall.webp',
  '/backgrounds/06-possibilities.webp',
  '/backgrounds/07-life-timeline.webp',
])

const LEGACY_GALLERY_CAREER_PATTERN =
  /\b(batsm[ae]n|cricketer?|footballer|soccer|rac(?:er|ing)|motorsport|athlete|olympian|pilot|aviator|astronaut|cosmonaut|lawyer|attorney|barrister|judge|finance|banker|trader|accountant|police|officer|soldier|military)\b/

const PERSONA_BACKGROUND_RULES = [
  {
    patterns: [
      /\b(music|musical|musician|singer|songwriter|songsmith|lyricist|composer|instrumentalist|vocalist|(?:audio|music|record|sound)\s+producer|sound\s+(?:architect|designer)|pianist|guitarist|violinist|cellist|drummer|rapper|dj|band|bandleader|orchestra|conductor|choir|melodist|recording\s+artist)\b/,
    ],
    path: THEME_BACKGROUNDS.musician,
  },
  {
    patterns: [
      /\b(filmmaker|film\s*maker|film\s+director|movie\s+director|cinema\s*maker|cinema|cinematographer|screenwriter|film\s+editor|video\s+producer|documentary\s+maker)\b/,
      /\b(?=.*\bdirector\b)(?=.*\b(film|cinema|movie|screen(?:writ|play)?|video|documentary)\b).*/,
    ],
    path: THEME_BACKGROUNDS.director,
  },
  {
    patterns: [
      /\b(explorer|traveler|traveller|mountaineer|(?:adventure|field|wildlife)\s+photographer|wildlife\s+conservationist|sailor|expedition|cartographer|trekker|backpacker|nomadic)\b/,
    ],
    path: THEME_BACKGROUNDS.explorer,
  },
  {
    patterns: [
      /\b(researcher|scientist|astronomer|astrophysicist|biologist|chemist|physicist|data\s+scientist|doctor|physician|surgeon|medical\s+researcher|lab\s+engineer|historian|scholar|professor|academic|archaeologist)\b/,
    ],
    path: THEME_BACKGROUNDS.researcher,
  },
  {
    patterns: [
      /\b(chef|baker|pastry\s+chef|restaurateur|barista|culinary\s+artist|vintner|winemaker|sommelier|food\s+writer)\b/,
    ],
    path: THEME_BACKGROUNDS.culinary,
  },
  {
    patterns: [
      /\b(teacher|educator|mentor|social\s+worker|counselor|(?:civic|nonprofit|community)\s+(?:organizer|leader)|librarian|humanitarian)\b/,
    ],
    path: THEME_BACKGROUNDS.community,
  },
  {
    patterns: [
      /\b(architect|visual\s+artist|painter|illustrator|sculptor|(?:graphic|product|ux|ui|fashion)\s+designer|designer|software\s+builder|(?:indie|startup)\s+founder|founder|entrepreneur|writer|author|novelist|poet|journalist)\b/,
    ],
    path: THEME_BACKGROUNDS.creator,
  },
]

function matchPersonaRule(text) {
  if (!text) return null
  return PERSONA_BACKGROUND_RULES.find((rule) =>
    rule.patterns.some((pattern) => pattern.test(text)),
  )
}

const CAREER_PIVOT_PATTERN =
  /\b(?:turned(?:\s+into)?|becomes?|became|switched\s+to|pivot(?:ed|ing)?\s+to|now(?:\s+a|\s+an)?|instead\s+became)\s+(.+)$/i

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
]

export function normalizeLanguage(language) {
  const code = String(language || '').trim().toLowerCase()
  return SUPPORTED_LANGUAGES.some((item) => item.code === code) ? code : 'en'
}

function extractActivePivotText(text) {
  const match = String(text || '').match(CAREER_PIVOT_PATTERN)
  return match && match[1] ? match[1].trim() : ''
}

function getPersonaTexts(life) {
  const primaryText = [life?.title, life?.tagline, life?.subtitle]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  const activePivotText = [
    extractActivePivotText(life?.title),
    extractActivePivotText(life?.tagline),
    extractActivePivotText(life?.subtitle),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  const secondaryText = [life?.description, life?.bio]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return { primaryText, activePivotText, secondaryText }
}

export function getLifeBackground(life) {
  const { primaryText, activePivotText, secondaryText } = getPersonaTexts(life)

  // Step 0: Career-pivot phrases ("The Banker Turned Baker", "Former Pilot, Now Filmmaker")
  // classify the destination role first before out-of-list checks run on the former role.
  if (activePivotText) {
    const pivotRule = matchPersonaRule(activePivotText)
    if (pivotRule) return pivotRule.path
    if (LEGACY_GALLERY_CAREER_PATTERN.test(activePivotText)) {
      return THEME_BACKGROUNDS.gallery
    }
  }

  // Step 1: Explicit out-of-list career in primaryText always maps to universal gallery.
  if (LEGACY_GALLERY_CAREER_PATTERN.test(primaryText)) {
    return THEME_BACKGROUNDS.gallery
  }

  // Step 2: Domain match in primaryText overrides generic/incorrect saved sceneTheme.
  const primaryMatch = matchPersonaRule(primaryText)
  if (primaryMatch) {
    return primaryMatch.path
  }

  // Step 3: Valid explicit sceneTheme when not contradicted by Steps 1–2.
  const themeKey = life?.sceneTheme?.trim().toLowerCase()
  if (themeKey && THEME_BACKGROUNDS[themeKey]) {
    return THEME_BACKGROUNDS[themeKey]
  }

  // Step 4: Inspect bio/description only if no out-of-list career is declared there.
  if (LEGACY_GALLERY_CAREER_PATTERN.test(secondaryText)) {
    return THEME_BACKGROUNDS.gallery
  }

  const bioMatch = matchPersonaRule(secondaryText)
  // Step 5: Fallback for anything outside the 7 specialized domains.
  return bioMatch ? bioMatch.path : THEME_BACKGROUNDS.gallery
}

export function getMemoryIcon(caption = '', sceneTheme = '') {
  const text = String(caption || '').toLowerCase()
  if (/\b(vocal|sing|mic|stage|concert|gig|crowd|encore|audience)\b/.test(text)) return 'mic'
  if (/\b(song|music|studio|record|melod|album|guitar|piano|note|track|rehears|acoustic|compose)\b/.test(text)) return 'music'
  if (/\b(film|cinema|shoot|camera|set|screen|scene|premiere|reel|edit|direct)\b/.test(text)) return 'film'
  if (/\b(award|trophy|prize|grammy|oscar|first place|recognition|honor)\b/.test(text)) return 'award'
  if (/\b(mountain|summit|travel|journey|expedition|coast|sea|compass|trail|camp)\b/.test(text)) return 'compass'
  if (/\b(lab|telescope|star|book|research|paper|library|study|write|draft|sketch)\b/.test(text)) return 'book'
  if (/\b(crowd|community|mentor|teach|class|table|kitchen|cafe|bake|roast|friend)\b/.test(text)) return 'globe'

  const theme = String(sceneTheme || '').trim().toLowerCase()
  if (theme === 'musician') return 'music'
  if (theme === 'director') return 'film'
  if (theme === 'explorer') return 'compass'
  if (theme === 'researcher' || theme === 'creator') return 'book'
  if (theme === 'community' || theme === 'culinary') return 'globe'
  return 'sparkle'
}

function hashSeed(input) {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function getLoginDisplayName(user) {
  if (user?.status !== 'authenticated') return ''
  if (user.callName?.trim()) return user.callName.trim()
  if (user.username?.trim()) return user.username.trim()
  const raw = (user.email || '').split('@')[0].trim()
  if (!raw) return 'Curator'
  const token = raw.split(/[._\-\d]+/).find(Boolean) || raw
  return token.charAt(0).toUpperCase() + token.slice(1)
}

export function formatPersonalizedLetter(life, user, language = 'en') {
  const baseBody = (life?.letter || '')
    .trim()
    .replace(/^(?:hey there|hi there|dear\s+[^,\n]+|to\s+[^,\n]+\s+from\s+the\s+life\s+you\s+wondered\s+about\s*[—-])\s*[,.:—-]?\s*/i, '')
    .trim()
  const normalizedLang = normalizeLanguage(language)
  const isAuthed = user?.status === 'authenticated'
  const name = getLoginDisplayName(user)
  const roleLabel = (life?.title || 'Alternate').replace(/^The\s+/i, '').trim()

  if (normalizedLang !== 'en' && baseBody) {
    return {
      salutation: isAuthed && name ? `${name},` : '',
      body: baseBody,
      closing: '',
      signature: `— ${roleLabel}`,
    }
  }

  if (!isAuthed || !name) {
    return {
      salutation: "Hey, it's you.",
      body: baseBody,
      closing: 'Dream bigger. Always.',
      signature: `— Your ${roleLabel} Self ❤️`,
    }
  }

  const identitySeed = user.userId || user.username || user.email || name
  const seed = hashSeed(`${identitySeed}|${life?.dbId || life?.id || roleLabel}`)

  const salutations = [
    `Hey ${name},`,
    `Dear ${name},`,
    `Hey ${name} — it's you.`,
    `To ${name}, from the life you wondered about —`,
  ]

  const closings = [
    `Dream bigger, ${name}. Always.`,
    `Keep leaving room for what still moves you, ${name}.`,
    `That spark is still yours whenever you reach for it, ${name}.`,
    `Our paths split, ${name}, not our curiosity.`,
  ]

  const sampleAdditions = [
    `Seeing this chapter open before you reminds me how much of this courage was already yours, ${name}.`,
    `Even from a different timeline, ${name}, the quiet patience that brought me here is the same steadiness you carry right now.`,
    `If you ever wonder whether it is too late to begin again, ${name}, remember how much began the day we simply said yes once.`,
    `Wherever you are opening this today, ${name}, hold onto the part of you that never stopped imagining.`,
  ]

  let body = baseBody
  if (!life?.dbId) {
    const addition = sampleAdditions[seed % sampleAdditions.length]
    body = baseBody ? `${baseBody} ${addition}` : addition
  }

  return {
    salutation: salutations[seed % salutations.length],
    body,
    closing: closings[(seed >>> 2) % closings.length],
    signature: `— Your ${roleLabel} Self ❤️`,
  }
}

const LEADING_GREETING_PATTERN =
  /^(?:hey there|hi there|hey\s+[^,\n—]+(?:\s*—\s*it's you\.)?|dear\s+[^,\n]+|to\s+[^,\n]+\s+from\s+the\s+life\s+you\s+wondered\s+about\s*[—-]|hey,\s*it's you\.)\s*[,.:—-]?\s*/i

function truncateAtWordBoundary(text, maxChars = 112) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim()
  if (!normalized) return ''
  if (normalized.length <= maxChars) return normalized

  const slice = normalized.slice(0, maxChars + 1)
  const lastSpace = slice.lastIndexOf(' ')
  const cut = lastSpace > Math.floor(maxChars * 0.45)
    ? slice.slice(0, lastSpace)
    : normalized.slice(0, maxChars)

  const cleaned = cut.replace(/[,;:\-—–.\s]+$/u, '').trim()
  return `${cleaned || cut.trim()}…`
}

export function formatLetterPreview(letter, maxChars = 112) {
  let salutation = String(letter?.salutation || '').trim()
  let body = String(letter?.body || '').replace(/\s+/g, ' ').trim()

  if (!salutation && body) {
    const match = body.match(LEADING_GREETING_PATTERN)
    if (match?.[0]) {
      salutation = match[0].trim()
      body = body.slice(match[0].length).trim()
    }
  }

  if (body) {
    body = body.replace(LEADING_GREETING_PATTERN, '').trim()
  }

  const truncated = truncateAtWordBoundary(body, maxChars)
  return {
    salutation,
    excerpt: truncated ? `“${truncated}”` : '',
  }
}

export function resolveLifeBackground(life) {
  const rawBackground = life?.backgroundImage || life?.image
  if (rawBackground && !rawBackground.startsWith('/backgrounds/')) {
    return rawBackground
  }

  return getLifeBackground(life)
}

export const alternateLives = [
  {
    id: 'filmmaker',
    title: 'The Filmmaker',
    tagline: 'Lights. Camera. Dreams.',
    subtitle: 'A life behind the lens.',
    sceneTheme: 'director',
    image: '/backgrounds/05-director.webp',
    backgroundImage: '/backgrounds/05-director.webp',
    location: 'Brooklyn, New York',
    year: '2014 — now',
    bio: "In this alternate life, you followed your passion for storytelling. You've directed award-winning films, traveled the world, and inspired millions.",
    letter:
      "The version who chose filmmaking. I just wanted to say — you made the right choice. The stories we've told, the people we've reached... it's been an incredible journey.",
    memories: [
      {
        caption: 'The first set',
        image: '/backgrounds/05-director.webp',
      },
      {
        caption: 'A city of stories',
        image: '/backgrounds/05-director.webp',
      },
      {
        caption: 'Between takes',
        image: '/backgrounds/05-director.webp',
      },
      {
        caption: 'Opening night',
        image: '/backgrounds/05-director.webp',
      },
    ],
    goals: [
      { title: 'Screened your first short film', year: '2016', complete: true },
      { title: 'Told a story that traveled', year: '2019', complete: true },
      { title: 'Made a film with your own name on it', year: '2022', complete: true },
      { title: 'Bring one more story into the world', year: 'Next', complete: false },
    ],
  },
  {
    id: 'explorer',
    title: 'The Explorer',
    tagline: 'See more. Live more.',
    subtitle: 'A life measured in horizons.',
    sceneTheme: 'explorer',
    image: '/backgrounds/05-explorer.webp',
    backgroundImage: '/backgrounds/05-explorer.webp',
    location: 'Somewhere new',
    year: '2013 — now',
    bio: 'You learned to pack light and let curiosity choose the next turn. There were mountain mornings, train windows, and conversations with people whose names you still remember. The distance did not make you a different person so much as reveal the parts of you that had been waiting for a wider sky.',
    letter:
      'I am writing from a small table near a window, somewhere neither of us has been before. I thought travel would make me feel far away from home. Instead, it taught me how many ways there are to find one. Keep your sense of wonder close. You can follow it on a grand adventure or all the way down the street.',
    memories: [
      { caption: 'First light', image: '/backgrounds/05-explorer.webp' },
      { caption: 'Open road', image: '/backgrounds/05-explorer.webp' },
      { caption: 'Far from ordinary', image: '/backgrounds/05-explorer.webp' },
      { caption: 'A place to pause', image: '/backgrounds/05-explorer.webp' },
    ],
    goals: [
      { title: 'Take the long way somewhere', year: '2015', complete: true },
      { title: 'Learn a new language on the road', year: '2018', complete: true },
      { title: 'Watch sunrise from a different coast', year: '2021', complete: true },
      { title: 'Plan the next unplanned day', year: 'Next', complete: false },
    ],
  },
  {
    id: 'researcher',
    title: 'The Researcher',
    tagline: 'Discover. Innovate. Inspire.',
    subtitle: 'A life spent asking better questions.',
    sceneTheme: 'researcher',
    image: '/backgrounds/05-researcher.webp',
    backgroundImage: '/backgrounds/05-researcher.webp',
    location: 'Cambridge, Massachusetts',
    year: '2012 — now',
    bio: 'You followed the questions that would not leave you alone. Long days in the lab gave way to surprising breakthroughs, generous collaborators, and a deep respect for all the things you did not yet know. The work was never only about answers; it was about making room for the next person to wonder.',
    letter:
      'The best part is still the moment just before an answer: all that possibility held in a single question. I hope you have kept asking yours, wherever you ended up. There are so many ways to make a difference, and not all of them happen under fluorescent lights. Stay curious about the world, and especially about yourself.',
    memories: [
      { caption: 'A first discovery', image: '/backgrounds/05-researcher.webp' },
      { caption: 'The notebook', image: '/backgrounds/05-researcher.webp' },
      { caption: 'Working together', image: '/backgrounds/05-researcher.webp' },
      { caption: 'A new question', image: '/backgrounds/05-researcher.webp' },
    ],
    goals: [
      { title: 'Ask a question no one had asked', year: '2015', complete: true },
      { title: 'Share your work with the world', year: '2018', complete: true },
      { title: 'Help a new mind find its spark', year: '2022', complete: true },
      { title: 'Follow the next curious thought', year: 'Next', complete: false },
    ],
  },
]

export const dreamPrompts = [
  {
    label: 'Travel the world',
    story: 'I always dreamed of traveling the world and discovering places beyond the familiar.',
  },
  {
    label: 'Be a musician',
    story: 'I always wanted to make music and share my songs with the world.',
  },
  {
    label: 'Start a business',
    story: 'I once dreamed of starting a business built around an idea I believed in.',
  },
  {
    label: 'Help others',
    story: 'I wanted to dedicate my life to helping people and making a difference.',
  },
]

export const defaultButterflyEffect = [
  {
    stage: 'THE MOMENT',
    title: 'You said yes to the unfamiliar.',
    description: 'A new city, a borrowed camera, a question you could not stop asking.',
  },
  {
    stage: 'THE RIPPLE',
    title: 'Someone else saw a door open.',
    description: 'A stranger became a collaborator. An idea became a story worth sharing.',
  },
  {
    stage: 'THE ECHO',
    title: 'The world grew by one possibility.',
    description: 'Not every beginning is loud. Some change everything quietly.',
  },
]

export const defaultPossibilities = {
  summary: 'Small ways to carry this part of you forward.',
  actions: [
    {
      number: '01',
      timeframe: 'THIS WEEKEND',
      title: 'Film a one-minute scene on your phone',
      description: 'Pick one quiet moment and frame three simple shots without overthinking gear.',
      action: '+ Save step',
      icon: 'film',
      accent: 'warm',
    },
    {
      number: '02',
      timeframe: 'THIS MONTH',
      title: 'Meet fellow storytellers nearby',
      description: 'Visit a local screening, workshop, or creative circle to trade notes in person.',
      action: '+ Save step',
      icon: 'globe',
      accent: 'cyan',
    },
    {
      number: '03',
      timeframe: 'ONGOING',
      title: 'Sharpen your editing rhythm',
      description: 'Practice pacing short clips each week and notice how sound shapes emotion.',
      action: '+ Save step',
      icon: 'play',
      accent: 'blue',
    },
  ],
}

export const POSSIBILITY_TIMEFRAMES = ['THIS WEEKEND', 'THIS MONTH', 'ONGOING']

const POSSIBILITY_SLOT_DESCRIPTIONS = [
  'Set aside thirty quiet minutes to test a small, low-stakes version of this idea.',
  'Find one local gathering, workshop, or peer group where people share this craft.',
  'Keep a light weekly rhythm so curiosity turns into steady, visible progress.',
]

const REPETITIVE_TEMPLATE_RULES = [
  { pattern: /^explore a new (.+?) method$/i, build: (noun) => `Try a fresh ${noun} approach` },
  { pattern: /^join a (.+?) community$/i, build: (noun) => `Meet fellow ${noun} practitioners` },
  { pattern: /^enhance your (.+?) skills$/i, build: (noun) => `Sharpen your ${noun} craft` },
]

function cleanPossibilitySubtitle(subtitle) {
  const value = String(subtitle || '').trim()
  if (!value) return ''
  if (/^\(?\s*this weekend!?\s*\)?$/i.test(value)) return ''
  return value
}

export function formatPossibilityActions(rawActions = []) {
  const source = Array.isArray(rawActions) && rawActions.length > 0
    ? rawActions
    : defaultPossibilities.actions

  const titles = source.map((item) => String(item?.title || '').trim())
  const hasRepetitiveTemplate =
    titles.length >= 3 &&
    REPETITIVE_TEMPLATE_RULES.every((rule, idx) => rule.pattern.test(titles[idx] || ''))

  return source.map((item, index) => {
    const fallback = defaultPossibilities.actions[index] || defaultPossibilities.actions[0]
    let title = String(item?.title || '').trim() || fallback.title
    if (hasRepetitiveTemplate && REPETITIVE_TEMPLATE_RULES[index]) {
      const match = title.match(REPETITIVE_TEMPLATE_RULES[index].pattern)
      if (match?.[1]) {
        title = REPETITIVE_TEMPLATE_RULES[index].build(match[1].trim())
      }
    }

    const rawDescription =
      String(item?.description || item?.detail || '').trim() ||
      cleanPossibilitySubtitle(item?.subtitle)

    return {
      ...item,
      timeframe: POSSIBILITY_TIMEFRAMES[index] || item?.timeframe || 'ONGOING',
      title,
      description: rawDescription || POSSIBILITY_SLOT_DESCRIPTIONS[index] || fallback.description,
    }
  })
}


const CHAT_STARTERS_BY_THEME = {
  musician: [
    { text: 'What first song changed your life?', icon: 'music' },
    { text: 'What did you give up to stay in music?', icon: 'compass' },
    { text: 'Walk me through a quiet evening here.', icon: 'clock' },
    { text: 'What advice would you give me today?', icon: 'sparkle' },
  ],
  director: [
    { text: 'What scene still gives you chills?', icon: 'film' },
    { text: 'What did you risk for your first film?', icon: 'compass' },
    { text: 'Walk me through a late night on set.', icon: 'clock' },
    { text: 'What story do I still need to tell?', icon: 'sparkle' },
  ],
  explorer: [
    { text: 'Which horizon changed how you see home?', icon: 'globe' },
    { text: 'What did leaving certainty behind cost you?', icon: 'compass' },
    { text: 'Describe a quiet morning out on the trail.', icon: 'clock' },
    { text: 'What would you tell me before I hesitate?', icon: 'sparkle' },
  ],
  researcher: [
    { text: 'What question pulled you into this life?', icon: 'book' },
    { text: 'How did you keep going after dead ends?', icon: 'compass' },
    { text: 'Walk me through a late night in the lab.', icon: 'clock' },
    { text: 'What curiosity should I trust right now?', icon: 'sparkle' },
  ],
  culinary: [
    { text: 'What dish still reminds you of home?', icon: 'award' },
    { text: 'What was hardest about opening the doors?', icon: 'compass' },
    { text: 'Walk me through an early morning prep.', icon: 'clock' },
    { text: 'What small joy should I savor today?', icon: 'sparkle' },
  ],
  community: [
    { text: 'Who showed you this work was worth it?', icon: 'message' },
    { text: 'How did you stay steady carrying others?', icon: 'compass' },
    { text: 'Walk me through an ordinary afternoon here.', icon: 'clock' },
    { text: 'Where could I make room for someone today?', icon: 'sparkle' },
  ],
  creator: [
    { text: 'What creation finally felt unmistakably yours?', icon: 'star' },
    { text: 'What doubt nearly stopped you at the start?', icon: 'compass' },
    { text: 'Walk me through a slow morning sketching.', icon: 'clock' },
    { text: 'What small thing should I start building now?', icon: 'sparkle' },
  ],
  gallery: [
    { text: 'What single turn defined this whole life?', icon: 'butterfly' },
    { text: 'What did choosing this road cost you?', icon: 'compass' },
    { text: 'Walk me through a quiet day in your world.', icon: 'clock' },
    { text: 'What part of you is still waiting in me?', icon: 'sparkle' },
  ],
}

export function getChatStarterPrompts(life) {
  const bgPath = resolveLifeBackground(life)
  const matchedTheme = Object.entries(THEME_BACKGROUNDS).find(([, path]) => path === bgPath)?.[0] || 'gallery'
  const prompts = CHAT_STARTERS_BY_THEME[matchedTheme] || CHAT_STARTERS_BY_THEME.gallery
  return {
    greeting: 'Ask me about the turns I took, what it cost, or the quiet days in between.',
    prompts,
  }
}
