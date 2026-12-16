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

const LEGACY_GALLERY_CAREER_PATTERN =
  /\b(batsm[ae]n|cricketer?|footballer|soccer|rac(?:er|ing)|motorsport|athlete|olympian|pilot|aviator|astronaut|cosmonaut|lawyer|attorney|barrister|judge|finance|banker|trader)\b/

const PERSONA_BACKGROUND_RULES = [
  {
    patterns: [
      /\b(filmmaker|cinema maker|cinematographer|screenwriter|video producer)\b/,
      /\b(?=.*\bdirector\b)(?=.*\b(film|cinema|movie|screenwrit|video|documentary)\b).*/,
    ],
    path: THEME_BACKGROUNDS.director,
  },
  {
    patterns: [/\b(musician|singer|composer|instrumentalist|vocalist|audio producer|sound architect|dj)\b/],
    path: THEME_BACKGROUNDS.musician,
  },
  {
    patterns: [/\b(chef|baker|restaurateur|barista|culinary artist|vintner|winemaker|sommelier)\b/],
    path: THEME_BACKGROUNDS.culinary,
  },
  {
    patterns: [
      /\b(teacher|educator|mentor|social worker|civic organizer|civic leader|nonprofit organizer|community organizer|community leader)\b/,
    ],
    path: THEME_BACKGROUNDS.community,
  },
  {
    patterns: [
      /\b(scientist|researcher|astronomer|doctor|physician|surgeon|medical researcher|lab engineer|historian|scholar|professor|academic)\b/,
    ],
    path: THEME_BACKGROUNDS.researcher,
  },
  {
    patterns: [
      /\b(architect|visual artist|painter|illustrator|sculptor|designer|software builder|indie founder|founder|writer|author|novelist)\b/,
    ],
    path: THEME_BACKGROUNDS.creator,
  },
  {
    patterns: [
      /\b(traveler|traveller|mountaineer|adventure photographer|field photographer|wildlife conservationist|sailor|field explorer|explorer)\b/,
    ],
    path: THEME_BACKGROUNDS.explorer,
  },
]

function matchPersonaRule(text) {
  if (!text) return null
  return PERSONA_BACKGROUND_RULES.find((rule) =>
    rule.patterns.some((pattern) => pattern.test(text)),
  )
}

function getPersonaTexts(life) {
  const primaryText = [life?.title, life?.tagline, life?.subtitle]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  const secondaryText = [life?.description, life?.bio]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return { primaryText, secondaryText }
}

export function getLifeBackground(life) {
  const themeKey = life?.sceneTheme?.trim().toLowerCase()
  if (themeKey && THEME_BACKGROUNDS[themeKey]) {
    return THEME_BACKGROUNDS[themeKey]
  }

  const { primaryText, secondaryText } = getPersonaTexts(life)
  if (LEGACY_GALLERY_CAREER_PATTERN.test(primaryText)) {
    return THEME_BACKGROUNDS.gallery
  }

  const match = matchPersonaRule(primaryText) || matchPersonaRule(secondaryText)
  return match ? match.path : THEME_BACKGROUNDS.gallery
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

export function formatPersonalizedLetter(life, user) {
  const baseBody = (life?.letter || '').trim()
  const isAuthed = user?.status === 'authenticated'
  const name = getLoginDisplayName(user)
  const roleLabel = (life?.title || 'Alternate').replace(/^The\s+/i, '').trim()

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

export function resolveLifeBackground(life) {
  const themeKey = life?.sceneTheme?.trim().toLowerCase()
  if (themeKey && THEME_BACKGROUNDS[themeKey]) {
    return THEME_BACKGROUNDS[themeKey]
  }

  const rawBackground = life?.backgroundImage || life?.image
  if (rawBackground && !rawBackground.startsWith('/backgrounds/')) {
    return rawBackground
  }
  if (
    rawBackground &&
    rawBackground.startsWith('/backgrounds/05-') &&
    rawBackground !== '/backgrounds/05-exhibit-default.webp'
  ) {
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
        image: '/backgrounds/02-story-input.webp',
      },
      {
        caption: 'A city of stories',
        image: '/backgrounds/06-possibilities.webp',
      },
      {
        caption: 'Between takes',
        image: '/backgrounds/03-generation-portal.webp',
      },
      {
        caption: 'Opening night',
        image: '/backgrounds/01-landing.webp',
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
      { caption: 'First light', image: '/backgrounds/01-landing.webp' },
      { caption: 'Open road', image: '/backgrounds/06-possibilities.webp' },
      { caption: 'Far from ordinary', image: '/backgrounds/03-generation-portal.webp' },
      { caption: 'A place to pause', image: '/backgrounds/05-director.webp' },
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
      { caption: 'A first discovery', image: '/backgrounds/03-generation-portal.webp' },
      { caption: 'The notebook', image: '/backgrounds/04-gallery-hall.webp' },
      { caption: 'Working together', image: '/backgrounds/01-landing.webp' },
      { caption: 'A new question', image: '/backgrounds/06-possibilities.webp' },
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
  summary: 'Even though you chose a different path, your dreams are still within reach!',
  actions: [
    {
      number: '01',
      title: 'Start creating short films',
      subtitle: '(this weekend!)',
      action: 'Get Started',
      icon: 'film',
      accent: 'warm',
    },
    {
      number: '02',
      title: 'Explore local filmmaking communities',
      action: 'Find Groups',
      icon: 'globe',
      accent: 'cyan',
    },
    {
      number: '03',
      title: 'Learn film editing with AWS Educate',
      action: 'Start Learning',
      icon: 'play',
      accent: 'blue',
    },
  ],
}
