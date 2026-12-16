import {
  confirmSignUp,
  fetchUserAttributes,
  getCurrentUser,
  resendSignUpCode,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth'
import { generateClient } from 'aws-amplify/data'
import { getUrl, uploadData } from 'aws-amplify/storage'
import outputs from '../../amplify_outputs.json'
import {
  alternateLives as fallbackAlternateLives,
  defaultButterflyEffect,
  defaultPossibilities,
  getLifeBackground,
  resolveLifeBackground,
} from '../data/alternateLives.js'

export { getLifeBackground }

const client = generateClient()

const HAS_SCENE_THEME_FIELD = Boolean(
  outputs?.data?.model_introspection?.models?.AlternateLife?.fields?.sceneTheme,
)
const HAS_MUSEUM_GENDER_FIELD = Boolean(
  outputs?.data?.model_introspection?.models?.Museum?.fields?.gender,
)
const HAS_GENERATE_GENDER_ARG = Boolean(
  outputs?.data?.model_introspection?.queries?.generateMuseum?.arguments?.gender,
)
const HAS_CHAT_GENDER_ARG = Boolean(
  outputs?.data?.model_introspection?.queries?.chatAlternateSelf?.arguments?.gender,
)

const PROFILE_STORAGE_PREFIX = 'museum_user_profile:'
const MUSEUM_GENDER_PREFIX = 'museum_gender:'

export const GUEST_USER = {
  status: 'guest',
  email: '',
  userId: '',
  username: '',
  callName: '',
  gender: '',
}

function assertAuthenticated(isAuthenticated) {
  if (!isAuthenticated) {
    throw new Error('Please sign in to access this museum.')
  }
  return { authMode: 'userPool' }
}

export function normalizeUserGender(value) {
  const clean = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (clean === 'female') return 'Female'
  if (clean === 'male') return 'Male'
  return ''
}

function parseJsonField(value, fallback) {
  if (value == null) return fallback
  if (typeof value === 'string') {
    try {
      return JSON.parse(value)
    } catch {
      return fallback
    }
  }
  return value
}

function extractErrorMessage(errors, fallbackMessage) {
  if (!Array.isArray(errors) || errors.length === 0) return fallbackMessage
  return errors.map((err) => err?.message).filter(Boolean).join(' ') || fallbackMessage
}

function saveLocalMuseumGender(museumId, gender) {
  const clean = normalizeUserGender(gender)
  if (!museumId || !clean) return
  try {
    window.localStorage.setItem(`${MUSEUM_GENDER_PREFIX}${museumId}`, clean)
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function readLocalMuseumGender(museumId) {
  if (!museumId) return ''
  try {
    return normalizeUserGender(window.localStorage.getItem(`${MUSEUM_GENDER_PREFIX}${museumId}`))
  } catch {
    return ''
  }
}

async function resolveMemoryUrls(memories) {
  const list = Array.isArray(memories) ? memories : []
  return Promise.all(
    list.map(async (memory) => {
      if (memory?.imagePath) {
        try {
          const { url } = await getUrl({
            path: memory.imagePath,
            options: { expiresIn: 3600 },
          })
          return { ...memory, image: url.toString() }
        } catch {
          return memory
        }
      }
      if (memory?.image === '/backgrounds/05-exhibit-default.webp') {
        return { ...memory, image: '/backgrounds/05-director.webp' }
      }
      return memory
    }),
  )
}

function normalizeLifeRecord(record) {
  const memories = parseJsonField(record.memories, [])
  const goals = parseJsonField(record.goals, [])
  const backgroundImage = resolveLifeBackground(record)

  return {
    dbId: record.id,
    id: record.slug || record.id,
    museumId: record.museumId,
    title: record.title,
    tagline: record.tagline || 'A road less traveled.',
    subtitle: record.subtitle || 'An alternate chapter.',
    sceneTheme: record.sceneTheme || '',
    image: backgroundImage,
    backgroundImage,
    location: record.location || 'Somewhere familiar',
    year: record.year || '2015 — now',
    bio: record.bio || '',
    letter: record.letter || '',
    memories: Array.isArray(memories) ? memories : [],
    goals: Array.isArray(goals) ? goals : [],
    personaPrompt: record.personaPrompt || '',
  }
}

export function saveLocalUserProfile(
  email,
  { username = '', callName = '', gender = '' } = {},
) {
  if (!email) return
  try {
    const key = `${PROFILE_STORAGE_PREFIX}${email.trim().toLowerCase()}`
    const existing = readLocalUserProfile(email)
    window.localStorage.setItem(
      key,
      JSON.stringify({
        username: username.trim() || existing.username,
        callName: callName.trim() || existing.callName,
        gender: normalizeUserGender(gender) || existing.gender,
      }),
    )
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function readLocalUserProfile(email) {
  if (!email) return { username: '', callName: '', gender: '' }
  try {
    const key = `${PROFILE_STORAGE_PREFIX}${email.trim().toLowerCase()}`
    const raw = window.localStorage.getItem(key)
    if (!raw) return { username: '', callName: '', gender: '' }
    const parsed = JSON.parse(raw)
    return {
      username: typeof parsed?.username === 'string' ? parsed.username.trim() : '',
      callName: typeof parsed?.callName === 'string' ? parsed.callName.trim() : '',
      gender: normalizeUserGender(parsed?.gender),
    }
  } catch {
    return { username: '', callName: '', gender: '' }
  }
}

export async function loadAuthenticatedUser() {
  const currentUser = await getCurrentUser()
  const attributes = await fetchUserAttributes().catch(() => ({}))
  const email =
    attributes.email || currentUser.signInDetails?.loginId || currentUser.username || 'Curator'
  const localProfile = readLocalUserProfile(email)

  return {
    status: 'authenticated',
    email,
    userId: currentUser.userId,
    username: attributes.preferred_username || attributes.preferredUsername || localProfile.username || '',
    callName: attributes.nickname || attributes.name || localProfile.callName || '',
    gender: normalizeUserGender(attributes.gender || localProfile.gender),
  }
}

export async function signInWithAccount({ email, password }) {
  return signIn({
    username: email.trim(),
    password,
  })
}

export async function signUpWithProfile({ email, password, username, callName, gender }) {
  const cleanEmail = email.trim()
  const cleanUsername = username.trim()
  const cleanCallName = callName.trim()

  saveLocalUserProfile(cleanEmail, {
    username: cleanUsername,
    callName: cleanCallName,
    gender,
  })

  return signUp({
    username: cleanEmail,
    password,
    options: {
      userAttributes: {
        email: cleanEmail,
        preferred_username: cleanUsername,
        nickname: cleanCallName,
        gender,
      },
    },
  })
}

export async function confirmAccountCode({ email, code }) {
  return confirmSignUp({
    username: email.trim(),
    confirmationCode: code.trim(),
  })
}

export async function resendAccountCode({ email }) {
  return resendSignUpCode({ username: email.trim() })
}

export async function signOutAccount() {
  return signOut()
}

export function buildFallbackMuseum(story, gender = '') {
  const cleanGender = normalizeUserGender(gender)
  return {
    museumId: null,
    story,
    gender: cleanGender,
    title: 'Sample Exhibition',
    alternateLives: fallbackAlternateLives.map((life) => {
      const backgroundImage = getLifeBackground(life)
      return {
        ...life,
        image: backgroundImage,
        backgroundImage,
        dbId: null,
        personaPrompt: '',
      }
    }),
    butterflyEffect: defaultButterflyEffect,
    possibilities: defaultPossibilities,
    savedActions: [],
    isFallback: true,
  }
}

export async function generateAndSaveMuseum(
  story,
  { gender = '', isAuthenticated = false } = {},
) {
  const options = assertAuthenticated(isAuthenticated)
  const cleanGender = normalizeUserGender(gender)
  const { data: rawJson, errors } = await client.queries.generateMuseum(
    {
      story,
      ...(HAS_GENERATE_GENDER_ARG && cleanGender ? { gender: cleanGender } : {}),
    },
    options,
  )

  if (errors?.length) {
    throw new Error(extractErrorMessage(errors, 'Failed to generate your museum.'))
  }
  if (!rawJson) {
    throw new Error('The museum curator returned an empty exhibition.')
  }

  const generated = parseJsonField(rawJson, null)
  if (!generated || !Array.isArray(generated.alternateLives) || generated.alternateLives.length === 0) {
    throw new Error('Received an unexpected exhibition format from Bedrock.')
  }

  const butterflyEffect = Array.isArray(generated.butterflyEffect)
    ? generated.butterflyEffect
    : defaultButterflyEffect
  const possibilities = generated.possibilities?.actions
    ? generated.possibilities
    : defaultPossibilities

  const museumTitle =
    story.trim().length > 44 ? `${story.trim().slice(0, 44)}...` : story.trim()

  const { data: museumRecord, errors: museumErrors } = await client.models.Museum.create(
    {
      story: story.trim(),
      title: museumTitle,
      ...(HAS_MUSEUM_GENDER_FIELD && cleanGender ? { gender: cleanGender } : {}),
      butterflyEffect: JSON.stringify(butterflyEffect),
      possibilities: JSON.stringify(possibilities),
    },
    options,
  )

  if (museumErrors?.length || !museumRecord) {
    throw new Error(extractErrorMessage(museumErrors, 'Unable to save your generated museum.'))
  }

  saveLocalMuseumGender(museumRecord.id, cleanGender)

  const createdLives = await Promise.all(
    generated.alternateLives.map(async (life, index) => {
      const resolvedBackground = getLifeBackground(life)
      const persistedImage = resolvedBackground.replace(/\?v=\d+$/, '')
      const sceneTheme = life.sceneTheme?.trim().toLowerCase() || 'gallery'
      const createPayload = {
        museumId: museumRecord.id,
        slug: life.id || `life-${index + 1}`,
        title: life.title,
        tagline: life.tagline,
        subtitle: life.subtitle,
        ...(HAS_SCENE_THEME_FIELD ? { sceneTheme } : {}),
        image: persistedImage,
        location: life.location,
        year: life.year,
        bio: life.bio,
        letter: life.letter,
        memories: JSON.stringify(life.memories || []),
        goals: JSON.stringify(life.goals || []),
        personaPrompt: life.personaPrompt || '',
      }
      const { data: lifeRecord, errors: lifeErrors } = await client.models.AlternateLife.create(
        createPayload,
        options,
      )

      if (lifeErrors?.length || !lifeRecord) {
        throw new Error(extractErrorMessage(lifeErrors, 'Unable to save alternate life exhibit.'))
      }

      return normalizeLifeRecord({
        ...lifeRecord,
        sceneTheme: lifeRecord.sceneTheme || sceneTheme,
      })
    }),
  )

  const savedGender = normalizeUserGender(museumRecord.gender) || cleanGender

  return {
    museumId: museumRecord.id,
    story: museumRecord.story,
    gender: savedGender,
    title: museumRecord.title,
    createdAt: museumRecord.createdAt,
    alternateLives: createdLives,
    butterflyEffect,
    possibilities,
    savedActions: [],
    isFallback: false,
  }
}

export async function listUserMuseums({ isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  const [{ data, errors }, livesSummary] = await Promise.all([
    client.models.Museum.list(options),
    client.models.AlternateLife.list({
      ...options,
      selectionSet: ['id', 'museumId'],
    }).catch(() => ({ data: [] })),
  ])

  if (errors?.length) {
    throw new Error(extractErrorMessage(errors, 'Unable to load saved museums.'))
  }

  const countsByMuseum = new Map()
  for (const life of livesSummary?.data || []) {
    if (life?.museumId) {
      countsByMuseum.set(life.museumId, (countsByMuseum.get(life.museumId) || 0) + 1)
    }
  }

  return [...(data || [])]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map((museum) => ({
      ...museum,
      pathCount: countsByMuseum.get(museum.id) || 3,
    }))
}

export async function loadMuseumById(museumRecord, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  const museumId = typeof museumRecord === 'string' ? museumRecord : museumRecord.id
  if (!museumId) {
    throw new Error('Museum ID is required.')
  }

  const [museumResult, livesResult, actionsResult] = await Promise.all([
    typeof museumRecord === 'string'
      ? client.models.Museum.get({ id: museumId }, options)
      : Promise.resolve({ data: museumRecord, errors: null }),
    client.models.AlternateLife.list({
      ...options,
      filter: { museumId: { eq: museumId } },
    }),
    client.models.SavedAction.list({
      ...options,
      filter: { museumId: { eq: museumId } },
    }),
  ])

  const museum = museumResult.data
  if (!museum) {
    throw new Error('Museum exhibition not found.')
  }

  const alternateLives = await Promise.all(
    (livesResult.data || []).map(async (record) => {
      const normalized = normalizeLifeRecord(record)
      return {
        ...normalized,
        memories: await resolveMemoryUrls(normalized.memories),
      }
    }),
  )

  const savedActions = [...(actionsResult.data || [])].sort((a, b) =>
    (a.createdAt || '').localeCompare(b.createdAt || ''),
  )

  const loadedGender =
    normalizeUserGender(museum.gender) || readLocalMuseumGender(museum.id)

  return {
    museumId: museum.id,
    story: museum.story,
    gender: loadedGender,
    title: museum.title,
    createdAt: museum.createdAt,
    alternateLives:
      alternateLives.length > 0
        ? alternateLives
        : buildFallbackMuseum(museum.story, loadedGender).alternateLives,
    butterflyEffect: parseJsonField(museum.butterflyEffect, defaultButterflyEffect),
    possibilities: parseJsonField(museum.possibilities, defaultPossibilities),
    savedActions,
    isFallback: false,
  }
}

export async function fetchChatHistory(alternateLifeDbId, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  if (!alternateLifeDbId) return []

  const { data, errors } = await client.models.ChatMessage.list({
    ...options,
    filter: { alternateLifeId: { eq: alternateLifeDbId } },
  })

  if (errors?.length) {
    throw new Error(extractErrorMessage(errors, 'Unable to load conversation history.'))
  }

  return [...(data || [])]
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
    .map((item) => ({
      id: item.id,
      from: item.sender,
      text: item.text,
    }))
}

export async function sendAlternateSelfMessage({
  life,
  history,
  message,
  gender = '',
  isAuthenticated = false,
}) {
  const options = assertAuthenticated(isAuthenticated)
  const cleanGender = normalizeUserGender(gender)
  const lifeProfile = JSON.stringify({
    title: life.title,
    subtitle: life.subtitle,
    location: life.location,
    year: life.year,
    bio: life.bio,
    letter: life.letter,
    personaPrompt: life.personaPrompt,
    ...(cleanGender ? { gender: cleanGender } : {}),
    memories: (life.memories || []).map((item) => ({ caption: item.caption })),
    goals: life.goals || [],
  })

  const serializedHistory = JSON.stringify(
    (history || []).map((entry) => ({
      from: entry.from,
      text: entry.text,
    })),
  )

  if (life.dbId) {
    await client.models.ChatMessage.create(
      {
        alternateLifeId: life.dbId,
        sender: 'you',
        text: message,
      },
      options,
    )
  }

  const { data: reply, errors } = await client.queries.chatAlternateSelf(
    {
      lifeProfile,
      history: serializedHistory,
      message,
      ...(HAS_CHAT_GENDER_ARG && cleanGender ? { gender: cleanGender } : {}),
    },
    options,
  )

  if (errors?.length || !reply) {
    throw new Error(extractErrorMessage(errors, 'Your alternate self could not reply right now.'))
  }

  if (life.dbId) {
    await client.models.ChatMessage.create(
      {
        alternateLifeId: life.dbId,
        sender: 'other-you',
        text: reply,
      },
      options,
    )
  }

  return reply
}

export async function listSavedActions(museumId, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  if (!museumId) return []

  const { data, errors } = await client.models.SavedAction.list({
    ...options,
    filter: { museumId: { eq: museumId } },
  })

  if (errors?.length) {
    throw new Error(extractErrorMessage(errors, 'Unable to load saved actions.'))
  }

  return [...(data || [])].sort((a, b) =>
    (a.createdAt || '').localeCompare(b.createdAt || ''),
  )
}

export async function createSavedAction(
  { museumId, title, subtitle, actionLabel },
  { isAuthenticated = false } = {},
) {
  const options = assertAuthenticated(isAuthenticated)
  if (!museumId) {
    return {
      id: `local-${Date.now()}`,
      title,
      subtitle: subtitle || '',
      actionLabel: actionLabel || '',
      completed: false,
    }
  }

  const { data, errors } = await client.models.SavedAction.create(
    {
      museumId,
      title,
      subtitle: subtitle || '',
      actionLabel: actionLabel || '',
      completed: false,
    },
    options,
  )

  if (errors?.length || !data) {
    throw new Error(extractErrorMessage(errors, 'Unable to save action step.'))
  }

  return data
}

export async function toggleSavedAction(
  { id, completed },
  { isAuthenticated = false } = {},
) {
  const options = assertAuthenticated(isAuthenticated)
  if (!id || id.startsWith('local-')) {
    return { id, completed }
  }

  const { data, errors } = await client.models.SavedAction.update(
    { id, completed },
    options,
  )

  if (errors?.length || !data) {
    throw new Error(extractErrorMessage(errors, 'Unable to update saved action.'))
  }

  return data
}

export async function deleteSavedAction(id, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  if (!id || id.startsWith('local-')) return true

  const { errors } = await client.models.SavedAction.delete({ id }, options)
  if (errors?.length) {
    throw new Error(extractErrorMessage(errors, 'Unable to remove saved action.'))
  }

  return true
}

export async function uploadExhibitMemory({
  file,
  life,
  museumId,
  caption,
  isAuthenticated = false,
}) {
  const options = assertAuthenticated(isAuthenticated)
  const safeFileName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
  const lifeSegment = life.id || life.dbId || 'exhibit'
  const museumSegment = museumId || 'draft'

  const uploadTask = uploadData({
    path: ({ identityId }) => `museums/${identityId}/${museumSegment}/${lifeSegment}/${safeFileName}`,
    data: file,
    options: {
      contentType: file.type || 'application/octet-stream',
    },
  })

  const uploaded = await uploadTask.result
  const { url } = await getUrl({
    path: uploaded.path,
    options: { expiresIn: 3600 },
  })

  const newMemory = {
    caption: caption?.trim() || file.name.replace(/\.[^.]+$/, ''),
    image: url.toString(),
    imagePath: uploaded.path,
  }

  const updatedMemories = [...(life.memories || []), newMemory]

  if (life.dbId) {
    const persistedMemories = updatedMemories.map((item) => ({
      caption: item.caption,
      image: item.imagePath ? item.imagePath : item.image,
      ...(item.imagePath ? { imagePath: item.imagePath } : {}),
    }))

    const { errors } = await client.models.AlternateLife.update(
      {
        id: life.dbId,
        memories: JSON.stringify(persistedMemories),
      },
      options,
    )

    if (errors?.length) {
      throw new Error(extractErrorMessage(errors, 'Photo uploaded, but failed to link exhibit.'))
    }
  }

  return { newMemory, updatedMemories }
}
