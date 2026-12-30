const DOMAIN_CATALOG = [
  {
    domain: 'musician',
    label: 'Compose music',
    story: 'I always dreamed of composing music, recording late at night, and sharing my songs on stage.',
    keywords: /\b(music|musician|songsmith|songwriter|singer|composer|piano|guitar|studio|band|dj)\b/i,
  },
  {
    domain: 'director',
    label: 'Direct cinema',
    story: 'I once imagined directing independent films, framing visual stories that stay with audiences.',
    keywords: /\b(film|filmmaker|cinema|director|movie|screenwriter|cinematographer|documentary)\b/i,
  },
  {
    domain: 'explorer',
    label: 'Roam the wild',
    story: 'I dreamed of packing light, trekking distant ridges, and capturing stories from remote coastlines.',
    keywords: /\b(travel(?:ing|ling|ed|er|s)?|explorer|mountaineer|nomad|ocean|sailor|wildlife|expedition|horizon)\b/i,
  },
  {
    domain: 'researcher',
    label: 'Seek discoveries',
    story: 'I wondered what life would look like if I had dedicated myself to research and quiet scientific discovery.',
    keywords: /\b(research|science|scientist|astronomer|doctor|surgeon|observatory|lab|physics|biology)\b/i,
  },
  {
    domain: 'culinary',
    label: 'Open an artisan kitchen',
    story: 'I always imagined running a sunlit neighborhood bakery and café where mornings begin with warm bread.',
    keywords: /\b(chef|cook|culinary|baker|bakery|cafe|coffee|kitchen|pastry|restaurateur)\b/i,
  },
  {
    domain: 'community',
    label: 'Mentor & uplift others',
    story: 'I wanted to dedicate my days to teaching, mentoring, and building a close-knit community space.',
    keywords: /\b(teach|teacher|mentor|educator|community|nonprofit|help others|counselor|humanitarian)\b/i,
  },
  {
    domain: 'creator',
    label: 'Design & build ideas',
    story: 'I once dreamed of founding my own design studio and sketching original ideas into reality.',
    keywords: /\b(business|founder|startup|architect|design|designer|paint|artist|writer|author|build)\b/i,
  },
]

function detectExploredDomains(savedMuseums = [], savedActions = []) {
  const counts = new Map()
  const addText = (text) => {
    if (!text) return
    for (const entry of DOMAIN_CATALOG) {
      if (entry.keywords.test(text)) {
        counts.set(entry.domain, (counts.get(entry.domain) || 0) + 1)
      }
    }
  }

  for (const museum of savedMuseums) {
    addText([museum?.title, museum?.story].filter(Boolean).join(' '))
  }
  for (const action of savedActions) {
    addText([action?.title, action?.subtitle].filter(Boolean).join(' '))
  }
  return counts
}

function domainTitle(domain) {
  switch (domain) {
    case 'musician': return 'Musician'
    case 'director': return 'Filmmaker'
    case 'explorer': return 'Explorer'
    case 'researcher': return 'Researcher'
    case 'culinary': return 'Chef'
    case 'community': return 'Mentor'
    case 'creator': return 'Creator'
    default: return 'Alternate'
  }
}

export function buildPersonalizedRecommendations({ savedMuseums = [], savedActions = [], limit = 4 } = {}) {
  if (!Array.isArray(savedMuseums) || savedMuseums.length === 0) {
    return []
  }

  const explored = detectExploredDomains(savedMuseums, savedActions)
  const sortedExplored = [...explored.entries()].sort((a, b) => b[1] - a[1])
  const topExploredLabel = sortedExplored[0] ? domainTitle(sortedExplored[0][0]) : 'past'

  const unseen = DOMAIN_CATALOG.filter((entry) => !explored.has(entry.domain))
  const seen = DOMAIN_CATALOG.filter((entry) => explored.has(entry.domain))

  const ordered = [
    ...unseen.map((entry) => ({
      domain: entry.domain,
      label: entry.label,
      story: entry.story,
      reason: sortedExplored.length
        ? `${{
            musician: 'A new creative rhythm', director: 'A fresh point of view', explorer: 'An unexplored horizon',
            researcher: 'A curious new chapter', culinary: 'A different kind of craft', community: 'A more human center',
            creator: 'A new way to make',
          }[entry.domain]} beyond your ${topExploredLabel} exhibit`
        : `${entry.label} offers another chapter to explore`,
    })),
    ...seen.map((entry) => ({
      domain: entry.domain,
      label: entry.label,
      story: entry.story,
      reason: `Deepen your ${domainTitle(entry.domain)} perspective`,
    })),
  ]

  return ordered.slice(0, Math.max(1, limit))
}
