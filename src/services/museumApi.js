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
  VALID_ROOM_PATHS,
  alternateLives as fallbackAlternateLives,
  defaultButterflyEffect,
  defaultPossibilities,
  getLifeBackground,
  normalizeLanguage,
  resolveLifeBackground,
} from '../data/alternateLives.js'
import { addMuseumEditions, getMuseumDisplayTitle } from '../utils/museumHistory.js'

export { getLifeBackground }

const client = generateClient()

const HAS_SCENE_THEME_FIELD = Boolean(
  outputs?.data?.model_introspection?.models?.AlternateLife?.fields?.sceneTheme,
)
const HAS_MUSEUM_GENDER_FIELD = Boolean(
  outputs?.data?.model_introspection?.models?.Museum?.fields?.gender,
)
const HAS_MUSEUM_LANGUAGE_FIELD = Boolean(
  outputs?.data?.model_introspection?.models?.Museum?.fields?.language,
)
const HAS_MUSEUM_EVALUATION_FIELD = Boolean(
  outputs?.data?.model_introspection?.models?.Museum?.fields?.evaluation,
)
const HAS_MUSEUM_GENERATION_JOB_FIELD = Boolean(
  outputs?.data?.model_introspection?.models?.Museum?.fields?.generationJobId,
)
const HAS_GENERATE_GENDER_ARG = Boolean(
  outputs?.data?.model_introspection?.queries?.generateMuseum?.arguments?.gender,
)
const HAS_GENERATE_LANGUAGE_ARG = Boolean(
  outputs?.data?.model_introspection?.queries?.generateMuseum?.arguments?.language,
)
const HAS_CHAT_GENDER_ARG = Boolean(
  outputs?.data?.model_introspection?.queries?.chatAlternateSelf?.arguments?.gender,
)
const HAS_CHAT_LANGUAGE_ARG = Boolean(
  outputs?.data?.model_introspection?.queries?.chatAlternateSelf?.arguments?.language,
)
const HAS_JOB_LANGUAGE_ARG = Boolean(
  outputs?.data?.model_introspection?.queries?.museumGenerationJob?.arguments?.language,
)
const HAS_MEMORY_QUERY = Boolean(outputs?.data?.model_introspection?.queries?.alternateSelfMemoryCollection)
const HAS_MEMORY_SEARCH_QUERY_ARG = Boolean(
  outputs?.data?.model_introspection?.queries?.alternateSelfMemoryCollection?.arguments?.query,
)
const HAS_SHARED_MUSEUM_QUERY = Boolean(outputs?.data?.model_introspection?.queries?.getSharedMuseum)
const HAS_MANAGE_SHARED_QUERY = Boolean(outputs?.data?.model_introspection?.queries?.manageSharedMuseum)
const HAS_BUTTERFLY_QUERY = Boolean(outputs?.data?.model_introspection?.queries?.generateButterflyBranch)
const HAS_LIFE_TIMELINE_MUTATION = Boolean(outputs?.data?.model_introspection?.mutations?.generateLifeTimeline)
const HAS_LIFE_TIMELINE_FIELD = Boolean(outputs?.data?.model_introspection?.models?.AlternateLife?.fields?.timeline)
const HAS_WHAT_IF_QUERY = Boolean(outputs?.data?.model_introspection?.queries?.chatWhatIf)
const HAS_WHAT_IF_SCENARIO_MODEL = Boolean(outputs?.data?.model_introspection?.models?.WhatIfScenario?.fields)
const HAS_BUTTERFLY_MODEL = Boolean(outputs?.data?.model_introspection?.models?.ButterflyBranch?.fields)

function assertButterflyBackend() {
  if (!HAS_BUTTERFLY_MODEL) {
    throw new Error('The Butterfly timeline backend is not deployed in this environment yet. Deploy the updated Amplify backend, then reload this page.')
  }
}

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

function readableErrorMessage(value, seen = new WeakSet()) {
  if (typeof value === 'string') return value.trim()
  if (value instanceof Error) return value.message
  if (Array.isArray(value)) return value.map((item) => readableErrorMessage(item, seen)).filter(Boolean).join(' ')
  if (value && typeof value === 'object') {
    if (seen.has(value)) return ''
    seen.add(value)
    const error = value
    for (const key of ['message', 'error', 'errors', 'details', 'cause']) {
      const nested = readableErrorMessage(error[key], seen)
      if (nested) return nested
    }
    try { return JSON.stringify(error) } catch { return '' }
  }
  return ''
}

function extractErrorMessage(errors, fallbackMessage) {
  if (!Array.isArray(errors) || errors.length === 0) return fallbackMessage
  return errors.map((error) => readableErrorMessage(error)).filter(Boolean).join(' ') || fallbackMessage
}

export function formatMuseumError(error, fallbackMessage = 'Something went wrong. Please try again.') {
  const message = readableErrorMessage(error)
  return !message || message === '[object Object]' ? fallbackMessage : message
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

async function resolveMemoryUrls(memories, lifeBackground = '') {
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
      if (!memory?.image || !VALID_ROOM_PATHS.has(memory.image)) {
        return { ...memory, image: lifeBackground || '/backgrounds/05-default.webp' }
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
    timeline: parseJsonField(record.timeline, null),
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

export function buildFallbackMuseum(story, gender = '', language = 'en') {
  const cleanGender = normalizeUserGender(gender)
  const cleanLanguage = normalizeLanguage(language)
  return {
    museumId: null,
    story,
    gender: cleanGender,
    language: cleanLanguage,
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
    savedActionsLoaded: true,
    isFallback: true,
  }
}

export async function generateAndSaveMuseum(
  story,
  { gender = '', language = 'en', isAuthenticated = false } = {},
) {
  const options = assertAuthenticated(isAuthenticated)
  const cleanGender = normalizeUserGender(gender)
  const cleanLanguage = normalizeLanguage(language)
  const { data: rawJson, errors } = await client.queries.generateMuseum(
    {
      story,
      ...(HAS_GENERATE_GENDER_ARG && cleanGender ? { gender: cleanGender } : {}),
      ...(HAS_GENERATE_LANGUAGE_ARG ? { language: cleanLanguage } : {}),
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
    throw new Error('Received an unexpected exhibition format from the museum curator.')
  }

  return saveGeneratedMuseum(story, generated, {
    gender: cleanGender,
    language: cleanLanguage,
    isAuthenticated,
  })
}

export async function saveGeneratedMuseum(
  story,
  generated,
  { gender = '', language = 'en', generationJobId = '', isAuthenticated = false } = {},
) {
  const options = assertAuthenticated(isAuthenticated)
  const cleanGender = normalizeUserGender(gender)
  const cleanLanguage = normalizeLanguage(generated?.language || language)
  if (!generated || !Array.isArray(generated.alternateLives) || generated.alternateLives.length === 0) {
    throw new Error('Received an unexpected exhibition format from the museum curator.')
  }

  const butterflyEffect = Array.isArray(generated.butterflyEffect)
    ? generated.butterflyEffect
    : defaultButterflyEffect
  const possibilities = generated.possibilities?.actions
    ? generated.possibilities
    : defaultPossibilities

  const museumTitle = getMuseumDisplayTitle(generated?.title, story)

  let museumRecord = null
  if (generationJobId && HAS_MUSEUM_GENERATION_JOB_FIELD) {
    const { data, errors } = await client.models.Museum.list({
      ...options,
      filter: { generationJobId: { eq: generationJobId } },
    })
    if (errors?.length) throw new Error(extractErrorMessage(errors, 'Unable to check the saved museum generation.'))
    museumRecord = data?.[0] || null
  }
  if (!museumRecord) {
    const { data, errors: museumErrors } = await client.models.Museum.create(
      {
        ...(generationJobId && HAS_MUSEUM_GENERATION_JOB_FIELD ? { generationJobId } : {}),
        story: story.trim(),
        title: museumTitle,
        ...(HAS_MUSEUM_GENDER_FIELD && cleanGender ? { gender: cleanGender } : {}),
        ...(HAS_MUSEUM_LANGUAGE_FIELD ? { language: cleanLanguage } : {}),
        butterflyEffect: JSON.stringify(butterflyEffect),
        possibilities: JSON.stringify(possibilities),
        ...(HAS_MUSEUM_EVALUATION_FIELD && generated.evaluation
          ? { evaluation: JSON.stringify(generated.evaluation) }
          : {}),
      },
      options,
    )

    if ((museumErrors?.length || !data) && generationJobId && HAS_MUSEUM_GENERATION_JOB_FIELD) {
      const existing = await client.models.Museum.list({
        ...options,
        filter: { generationJobId: { eq: generationJobId } },
      })
      museumRecord = existing.data?.[0] || null
    }
    if (!museumRecord && (museumErrors?.length || !data)) {
      throw new Error(extractErrorMessage(museumErrors, 'Unable to save your generated museum.'))
    }
    if (!museumRecord) museumRecord = data
  }

  saveLocalMuseumGender(museumRecord.id, cleanGender)

  const qualityByLifeId = new Map(
    (generated.evaluation?.evaluations || []).map((item) => [item.lifeId, item]),
  )
  const existingLivesResult = await client.models.AlternateLife.list({
    ...options,
    filter: { museumId: { eq: museumRecord.id } },
  })
  if (existingLivesResult.errors?.length) throw new Error(extractErrorMessage(existingLivesResult.errors, 'Unable to check saved alternate lives.'))
  const existingLives = new Map((existingLivesResult.data || []).map((life) => [life.slug, life]))
  const createdLives = await Promise.all(
    generated.alternateLives.map(async (life, index) => {
      const lifeSlug = life.id || `life-${index + 1}`
      const existingLife = existingLives.get(lifeSlug)
      if (existingLife) {
        return normalizeLifeRecord({
          ...existingLife,
          qualityEvaluation: qualityByLifeId.get(life.id) || null,
        })
      }
      const resolvedBackground = getLifeBackground(life)
      const persistedImage = resolvedBackground.replace(/\?v=\d+$/, '')
      const sceneTheme = life.sceneTheme?.trim().toLowerCase() || 'gallery'
      const createPayload = {
        museumId: museumRecord.id,
        slug: lifeSlug,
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
        ...(HAS_LIFE_TIMELINE_FIELD && life.timeline ? { timeline: JSON.stringify(life.timeline) } : {}),
      }
      const { data: lifeRecord, errors: lifeErrors } = await client.models.AlternateLife.create(
        createPayload,
        options,
      )

      if (lifeErrors?.length || !lifeRecord) {
        const retryList = await client.models.AlternateLife.list({
          ...options,
          filter: { museumId: { eq: museumRecord.id } },
        })
        const existing = (retryList.data || []).find((item) => item.slug === lifeSlug)
        if (existing) {
          return normalizeLifeRecord({
            ...existing,
            qualityEvaluation: qualityByLifeId.get(life.id) || null,
          })
        }
        throw new Error(extractErrorMessage(lifeErrors, 'Unable to save alternate life exhibit.'))
      }

      return normalizeLifeRecord({
        ...lifeRecord,
        sceneTheme: lifeRecord.sceneTheme || sceneTheme,
        qualityEvaluation: qualityByLifeId.get(life.id) || null,
      })
    }),
  )

  const savedGender = normalizeUserGender(museumRecord.gender) || cleanGender

  return {
    museumId: museumRecord.id,
    story: museumRecord.story,
    gender: savedGender,
    language: normalizeLanguage(museumRecord.language || cleanLanguage),
    title: museumRecord.title,
    createdAt: museumRecord.createdAt,
    alternateLives: createdLives,
    butterflyEffect,
    possibilities,
    evaluation: generated.evaluation || null,
    savedActions: [],
    savedActionsLoaded: true,
    isFallback: false,
  }
}

function parseGenerationJob(value) {
  const job = parseJsonField(value, null)
  if (!job || typeof job !== 'object' || typeof job.jobId !== 'string' || typeof job.status !== 'string') {
    throw new Error('The generation service returned an unexpected job status.')
  }
  return job
}

export async function startMuseumGenerationJob(story, { gender = '', language = 'en', idempotencyKey, isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  if (!outputs?.data?.model_introspection?.queries?.museumGenerationJob) {
    throw new Error('Asynchronous generation is not deployed in this environment yet. Deploy the updated Amplify backend, then reload.')
  }
  const cleanLanguage = normalizeLanguage(language)
  const { data, errors } = await client.queries.museumGenerationJob({
    operation: 'start',
    story: String(story || '').trim(),
    gender: normalizeUserGender(gender),
    ...(HAS_JOB_LANGUAGE_ARG ? { language: cleanLanguage } : {}),
    idempotencyKey,
  }, options)
  if (errors?.length || !data) throw new Error(extractErrorMessage(errors, 'Unable to start museum generation.'))
  return parseGenerationJob(data)
}

export async function getMuseumGenerationJob(jobId, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  const { data, errors } = await client.queries.museumGenerationJob({ operation: 'status', jobId }, options)
  if (errors?.length || !data) throw new Error(extractErrorMessage(errors, 'Unable to check museum generation status.'))
  return parseGenerationJob(data)
}

export async function retryMuseumGenerationJob(jobId, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  const { data, errors } = await client.queries.museumGenerationJob({ operation: 'retry', jobId }, options)
  if (errors?.length || !data) throw new Error(extractErrorMessage(errors, 'Unable to retry museum generation.'))
  return parseGenerationJob(data)
}

export async function materializeMuseumGenerationJob(job, story, { gender = '', language = 'en', isAuthenticated = false } = {}) {
  if (job?.status !== 'COMPLETED' || !job.resultPayload) throw new Error('This museum generation is not ready yet.')
  const generated = parseJsonField(job.resultPayload, null)
  if (!generated) throw new Error('The completed museum could not be read. Please retry this generation.')
  return saveGeneratedMuseum(story, generated, {
    gender,
    language: job.language || language,
    generationJobId: job.jobId,
    isAuthenticated,
  })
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

  return addMuseumEditions([... (data || [])]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map((museum) => ({
      ...museum,
      title: getMuseumDisplayTitle(museum.title, museum.story),
      pathCount: countsByMuseum.get(museum.id) || 3,
    })))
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

  if (museumResult.errors?.length) {
    throw new Error(extractErrorMessage(museumResult.errors, 'Could not load this museum exhibition.'))
  }
  const museum = museumResult.data
  if (!museum) {
    throw new Error('Museum exhibition not found.')
  }
  if (livesResult.errors?.length) {
    throw new Error(extractErrorMessage(livesResult.errors, 'Unable to load alternate lives for this exhibition.'))
  }

  const alternateLives = await Promise.all(
    (livesResult.data || []).map(async (record) => {
      const normalized = normalizeLifeRecord(record)
      return {
        ...normalized,
        memories: await resolveMemoryUrls(normalized.memories, normalized.backgroundImage),
      }
    }),
  )

  const savedActions = [...(actionsResult.data || [])].sort((a, b) =>
    (a.createdAt || '').localeCompare(b.createdAt || ''),
  )

  const loadedGender =
    normalizeUserGender(museum.gender) || readLocalMuseumGender(museum.id)
  const loadedLanguage = normalizeLanguage(museum.language)

  return {
    museumId: museum.id,
    story: museum.story,
    gender: loadedGender,
    language: loadedLanguage,
    title: museum.title,
    createdAt: museum.createdAt,
    alternateLives:
      alternateLives.length > 0
        ? alternateLives.map((life) => ({
            ...life,
            qualityEvaluation:
              parseJsonField(museum.evaluation, null)?.evaluations?.find(
                (item) => item.lifeId === life.id || item.lifeId === life.slug,
              ) || null,
          }))
        : buildFallbackMuseum(museum.story, loadedGender, loadedLanguage).alternateLives,
    butterflyEffect: parseJsonField(museum.butterflyEffect, defaultButterflyEffect),
    possibilities: parseJsonField(museum.possibilities, defaultPossibilities),
    evaluation: parseJsonField(museum.evaluation, null),
    savedActions,
    savedActionsLoaded: true,
    isFallback: false,
  }
}

export async function generateAndSaveLifeTimeline({ life, isAuthenticated = false }) {
  if (!life?.dbId) throw new Error('Save this alternate life before creating its timeline.')
  if (Array.isArray(life.timeline?.events) && life.timeline.events.length > 0) return life.timeline
  const options = assertAuthenticated(isAuthenticated)
  if (!HAS_LIFE_TIMELINE_MUTATION || !HAS_LIFE_TIMELINE_FIELD) {
    throw new Error('Life Timeline is not deployed in this environment yet. Deploy the updated Amplify backend, then reload.');
  }
  const { data, errors } = await client.mutations.generateLifeTimeline({ alternateLifeId: life.dbId }, options)
  if (errors?.length) throw new Error(extractErrorMessage(errors, 'Could not generate this life timeline.'))
  const timeline = parseJsonField(data, null)
  if (typeof timeline?.error === 'string') throw new Error(timeline.error)
  if (!Array.isArray(timeline?.events) || timeline.events.length < 10 || timeline.events.length > 15) {
    throw new Error('The curator returned an invalid life timeline.')
  }
  if (timeline.events.some((event) => event.alternateLifeId !== life.dbId)) {
    throw new Error('The curator returned events for a different alternate life.')
  }
  return timeline
}

function normalizeWhatIfScenario(record) {
  const messages = parseJsonField(record.messages, [])
  const assumptions = parseJsonField(record.assumptions, { premise: record.alternativeDecision })
  const consequences = parseJsonField(record.consequences, { moment: '', ripple: '', echo: '' })
  return {
    ...record,
    assumptions: assumptions && typeof assumptions === 'object' && !Array.isArray(assumptions) ? assumptions : { premise: record.alternativeDecision },
    consequences: consequences && typeof consequences === 'object' && !Array.isArray(consequences) ? consequences : { moment: '', ripple: '', echo: '' },
    messages: Array.isArray(messages) ? messages : [],
  }
}

function assertWhatIfBackend() {
  if (!HAS_WHAT_IF_QUERY || !HAS_WHAT_IF_SCENARIO_MODEL) {
    throw new Error('What-If Mode is not deployed in this environment yet. Deploy the updated Amplify backend, then reload.');
  }
}

export async function listWhatIfScenarios({ museumId, alternateLifeId, isAuthenticated = false }) {
  const options = assertAuthenticated(isAuthenticated)
  assertWhatIfBackend()
  if (!museumId || !alternateLifeId) return []
  const { data, errors } = await client.models.WhatIfScenario.list({
    ...options,
    filter: { museumId: { eq: museumId }, alternateLifeId: { eq: alternateLifeId } },
  })
  if (errors?.length) throw new Error(extractErrorMessage(errors, 'Unable to load what-if scenarios.'))
  return [...(data || [])].sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')).map(normalizeWhatIfScenario)
}

export async function createWhatIfScenario({ museumId, alternateLifeId, originalEventId, originalDecision, alternativeDecision, title, isAuthenticated = false }) {
  const options = assertAuthenticated(isAuthenticated)
  assertWhatIfBackend()
  if (!museumId || !alternateLifeId) throw new Error('A saved museum and alternate life are required.')
  const cleanAlternative = String(alternativeDecision || '').trim().slice(0, 1200)
  if (!cleanAlternative) throw new Error('Describe the alternative decision to explore.')
  const { data, errors } = await client.models.WhatIfScenario.create({
    museumId,
    alternateLifeId,
    ...(originalEventId ? { originalEventId: String(originalEventId).slice(0, 160) } : {}),
    ...(originalDecision ? { originalDecision: String(originalDecision).trim().slice(0, 1200) } : {}),
    alternativeDecision: cleanAlternative,
    title: String(title || `What if: ${cleanAlternative}`).trim().slice(0, 120) || 'A different possibility',
    assumptions: JSON.stringify({ premise: cleanAlternative }),
    consequences: JSON.stringify({ moment: '', ripple: '', echo: '' }),
    messages: JSON.stringify([]),
  }, options)
  if (errors?.length || !data) throw new Error(extractErrorMessage(errors, 'Unable to start this what-if scenario.'))
  return normalizeWhatIfScenario(data)
}

export async function updateWhatIfScenario(scenario, updates = {}, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  assertWhatIfBackend()
  if (!scenario?.id) throw new Error('What-if scenario ID is required.')
  const payload = { id: scenario.id }
  if (updates.title !== undefined) payload.title = String(updates.title).trim().slice(0, 120)
  if (updates.originalEventId !== undefined) payload.originalEventId = updates.originalEventId ? String(updates.originalEventId).slice(0, 160) : null
  if (updates.originalDecision !== undefined) payload.originalDecision = String(updates.originalDecision).trim().slice(0, 1200)
  if (updates.alternativeDecision !== undefined) payload.alternativeDecision = String(updates.alternativeDecision).trim().slice(0, 1200)
  if (updates.assumptions !== undefined) payload.assumptions = JSON.stringify(updates.assumptions)
  if (updates.consequences !== undefined) payload.consequences = JSON.stringify(updates.consequences)
  if (updates.messages !== undefined) payload.messages = JSON.stringify(updates.messages)
  const { data, errors } = await client.models.WhatIfScenario.update(payload, options)
  if (errors?.length || !data) throw new Error(extractErrorMessage(errors, 'Unable to save this what-if scenario.'))
  return normalizeWhatIfScenario(data)
}

export async function resetWhatIfScenario(scenario, { isAuthenticated = false } = {}) {
  return updateWhatIfScenario(scenario, {
    alternativeDecision: scenario.alternativeDecision,
    assumptions: { premise: scenario.alternativeDecision },
    consequences: { moment: '', ripple: '', echo: '' },
    messages: [],
  }, { isAuthenticated })
}

export async function deleteWhatIfScenario(id, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  assertWhatIfBackend()
  const { errors } = await client.models.WhatIfScenario.delete({ id }, options)
  if (errors?.length) throw new Error(extractErrorMessage(errors, 'Unable to delete this what-if scenario.'))
}

export async function sendWhatIfMessage({ life, museumStory, language = 'en', scenario, history, message, isAuthenticated = false }) {
  const options = assertAuthenticated(isAuthenticated)
  assertWhatIfBackend()
  const cleanMessage = String(message || '').trim()
  if (!cleanMessage || cleanMessage.length > 1400) throw new Error('Enter a question under 1,400 characters.')
  const timeline = (life.timeline?.events || []).slice(0, 15).map((event) => ({
    id: event.id,
    title: event.title,
    description: String(event.description || '').slice(0, 320),
    approximateAge: event.approximateAge,
    year: event.year,
    category: event.category,
    turningPoint: event.turningPoint,
  }))
  const context = JSON.stringify({
    story: String(museumStory || '').slice(0, 600),
    language: normalizeLanguage(language),
    life: {
      title: life.title, subtitle: life.subtitle, location: life.location, year: life.year,
      bio: life.bio, letter: life.letter, personaPrompt: life.personaPrompt,
      memories: (life.memories || []).map((item) => item.caption), goals: life.goals || [],
    },
    timeline,
    scenario: {
      title: scenario.title,
      originalEventId: scenario.originalEventId,
      originalDecision: scenario.originalDecision,
      alternativeDecision: scenario.alternativeDecision,
      assumptions: scenario.assumptions,
      consequences: scenario.consequences,
    },
  })
  const recentHistory = (history || []).slice(-10).map((entry) => ({ from: entry.from, text: String(entry.text || '').slice(0, 1200) }))
  const { data, errors } = await client.queries.chatWhatIf({ context, history: JSON.stringify(recentHistory), message: cleanMessage }, options)
  if (errors?.length || !data) throw new Error(extractErrorMessage(errors, 'Your alternate self could not answer this what-if question.'))
  const result = parseJsonField(data, null)
  if (!result || typeof result.reply !== 'string' || typeof result.assumptions !== 'object') {
    throw new Error('The curator returned an invalid what-if response.')
  }
  return result
}

export async function generateBranchTimeline({ life, museumStory, language = 'en', currentEvent, currentDecision, priorEvents = [], isAuthenticated = false }) {
  const options = assertAuthenticated(isAuthenticated)
  if (!HAS_BUTTERFLY_QUERY) throw new Error('Butterfly timeline is not deployed yet. Deploy the updated Amplify backend first.')
  const context = JSON.stringify({
    museumStory: String(museumStory || '').slice(0, 600),
    language: normalizeLanguage(language),
    alternateLife: { title: life?.title, bio: life?.bio, year: life?.year, location: life?.location, personaPrompt: life?.personaPrompt },
    priorEvents: priorEvents.slice(-12),
    selectedEvent: currentEvent,
    changedDecision: currentDecision,
  })
  const { data, errors } = await client.queries.generateButterflyBranch({ context }, options)
  if (errors?.length) throw new Error(extractErrorMessage(errors, 'Could not generate this timeline branch.'))
  const result = parseJsonField(data, null)
  if (!Array.isArray(result?.events) || result.events.length < 2) throw new Error('The curator returned an invalid timeline.')
  return result.events
}

export async function listButterflyBranches(museumId, alternateLifeId, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  if (!museumId || !alternateLifeId) return []
  assertButterflyBackend()
  const { data, errors } = await client.models.ButterflyBranch.list({ ...options, filter: { museumId: { eq: museumId }, alternateLifeId: { eq: alternateLifeId } } })
  if (errors?.length) throw new Error(extractErrorMessage(errors, 'Unable to load saved timeline branches.'))
  return [...(data || [])].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '')).map((row) => ({
    ...row,
    event: parseJsonField(row.event, {}),
    consequences: parseJsonField(row.consequences, {}),
  }))
}

export async function saveButterflyBranch({ museumId, alternateLifeId, parentId, eventId, decision, event, consequences }, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  assertButterflyBackend()
  const { data, errors } = await client.models.ButterflyBranch.create({ museumId, alternateLifeId, parentId: parentId || undefined, eventId, decision, event: JSON.stringify(event), consequences: JSON.stringify(consequences) }, options)
  if (errors?.length || !data) throw new Error(extractErrorMessage(errors, 'Unable to save this timeline branch.'))
  return { ...data, event, consequences }
}

export async function deleteButterflyBranch(id, { isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  if (!id) return
  assertButterflyBackend()
  const { errors } = await client.models.ButterflyBranch.delete({ id }, options)
  if (errors?.length) throw new Error(extractErrorMessage(errors, 'Unable to remove this branch.'))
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
      createdAt: item.createdAt || '',
    }))
}

export async function listRecentChats({ isAuthenticated = false } = {}) {
  const options = assertAuthenticated(isAuthenticated)
  const [messagesResult, livesResult, museums] = await Promise.all([
    client.models.ChatMessage.list(options),
    client.models.AlternateLife.list({ ...options, selectionSet: ['id', 'museumId', 'title'] }),
    listUserMuseums({ isAuthenticated }),
  ])
  if (messagesResult.errors?.length) throw new Error(extractErrorMessage(messagesResult.errors, 'Unable to load previous chats.'))
  if (livesResult.errors?.length) throw new Error(extractErrorMessage(livesResult.errors, 'Unable to load previous chats.'))
  const lives = new Map((livesResult.data || []).map((life) => [life.id, life]))
  const museumById = new Map(museums.map((museum) => [museum.id, museum]))
  const grouped = new Map()
  for (const item of messagesResult.data || []) {
    const life = lives.get(item.alternateLifeId)
    const museum = life && museumById.get(life.museumId)
    if (!life || !museum) continue
    const chat = grouped.get(life.id) || {
      lifeId: life.id,
      museumId: museum.id,
      personaTitle: life.title || 'Alternate Self',
      museumTitle: museum.title,
      latestMessage: '',
      messageCount: 0,
      lastChattedAt: '',
    }
    chat.messageCount += 1
    if ((item.createdAt || '') >= chat.lastChattedAt) {
      chat.lastChattedAt = item.createdAt || ''
      chat.latestMessage = String(item.text || '').trim()
    }
    grouped.set(life.id, chat)
  }
  return [...grouped.values()].sort((a, b) => b.lastChattedAt.localeCompare(a.lastChattedAt))
}

export async function sendAlternateSelfMessage({
  life,
  museumId,
  history,
  message,
  gender = '',
  language = 'en',
  isAuthenticated = false,
}) {
  const options = assertAuthenticated(isAuthenticated)
  const cleanGender = normalizeUserGender(gender)
  const cleanLanguage = normalizeLanguage(language)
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

  let conversationReference
  if (life.dbId) {
    const { data: savedUserMessage } = await client.models.ChatMessage.create(
      {
        alternateLifeId: life.dbId,
        sender: 'you',
        text: message,
      },
      options,
    )
    conversationReference = savedUserMessage?.id
  }

  const { data: reply, errors } = await client.queries.chatAlternateSelf(
    {
      lifeProfile,
      history: serializedHistory,
      message,
      ...(life.dbId ? { alternateLifeId: life.dbId } : {}),
      ...(museumId ? { museumId } : {}),
      ...(conversationReference ? { conversationReference } : {}),
      ...(HAS_CHAT_GENDER_ARG && cleanGender ? { gender: cleanGender } : {}),
      ...(HAS_CHAT_LANGUAGE_ARG ? { language: cleanLanguage } : {}),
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

async function callMemoryCollection(operation, { lifeId, museumId, memoryId, query, isAuthenticated = false }) {
  const options = assertAuthenticated(isAuthenticated)
  if (!HAS_MEMORY_QUERY) {
    throw new Error('Memory Collection is not deployed in this environment yet. Deploy the updated Amplify backend, then reload.')
  }
  const { data, errors } = await client.queries.alternateSelfMemoryCollection({
    operation,
    alternateLifeId: lifeId,
    ...(museumId ? { museumId } : {}),
    ...(memoryId ? { memoryId } : {}),
    ...(query !== undefined && HAS_MEMORY_SEARCH_QUERY_ARG ? { query } : {}),
  }, options)
  if (errors?.length) throw new Error(extractErrorMessage(errors, 'Unable to access this memory collection.'))
  return parseJsonField(data, null)
}

export async function listPersonaMemories({ lifeId, museumId, isAuthenticated = false }) {
  if (!lifeId) return []
  const result = await callMemoryCollection('list', { lifeId, museumId, isAuthenticated })
  if (!Array.isArray(result)) throw new Error('The memory collection returned an unexpected response.')
  return result
}

export async function searchPersonaMemories({ lifeId, museumId, query = '', isAuthenticated = false }) {
  if (!lifeId) return []
  const cleanQuery = String(query || '').trim()
  if (!HAS_MEMORY_SEARCH_QUERY_ARG) {
    const all = await listPersonaMemories({ lifeId, museumId, isAuthenticated })
    if (!cleanQuery) return all
    const needle = cleanQuery.toLowerCase()
    return all.filter((item) => String(item.content || '').toLowerCase().includes(needle))
  }
  const result = await callMemoryCollection('search', {
    lifeId,
    museumId,
    query: cleanQuery,
    isAuthenticated,
  })
  if (!Array.isArray(result)) throw new Error('Memory search returned an unexpected response.')
  return result
}

export async function deletePersonaMemory({ lifeId, museumId, memoryId, isAuthenticated = false }) {
  return callMemoryCollection('delete', { lifeId, museumId, memoryId, isAuthenticated })
}

export async function clearPersonaMemories({ lifeId, museumId, isAuthenticated = false }) {
  return callMemoryCollection('clear', { lifeId, museumId, isAuthenticated })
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

async function compressImageForUpload(file) {
  if (!file || !file.type?.startsWith('image/') || file.size < 250 * 1024 || typeof document === 'undefined') {
    return file
  }
  try {
    const bitmapUrl = URL.createObjectURL(file)
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = reject
        el.src = bitmapUrl
      })
      const maxEdge = 1280
      const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1))
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return file
      ctx.drawImage(img, 0, 0, width, height)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82))
      if (!blob || blob.size >= file.size) return file
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'exhibit'
      return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
    } finally {
      URL.revokeObjectURL(bitmapUrl)
    }
  } catch {
    return file
  }
}

export async function uploadExhibitMemory({
  file,
  life,
  museumId,
  caption,
  isAuthenticated = false,
}) {
  const options = assertAuthenticated(isAuthenticated)
  const optimizedFile = await compressImageForUpload(file)
  const safeFileName = `${Date.now()}-${optimizedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
  const lifeSegment = life.id || life.dbId || 'exhibit'
  const museumSegment = museumId || 'draft'

  const uploadTask = uploadData({
    path: ({ identityId }) => `museums/${identityId}/${museumSegment}/${lifeSegment}/${safeFileName}`,
    data: optimizedFile,
    options: {
      contentType: optimizedFile.type || 'application/octet-stream',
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

export async function manageSharedMuseum({
  operation,
  token,
  museumId,
  includeStory,
  museumData,
  isAuthenticated = false,
}) {
  const options = assertAuthenticated(isAuthenticated)
  if (!HAS_MANAGE_SHARED_QUERY) {
    throw new Error('Museum sharing is not deployed in this environment yet.')
  }
  const { data, errors } = await client.queries.manageSharedMuseum(
    {
      operation,
      ...(token ? { token } : {}),
      ...(museumId ? { museumId } : {}),
      ...(typeof includeStory === 'boolean' ? { includeStory } : {}),
      ...(museumData ? { museumPayload: JSON.stringify(museumData) } : {}),
    },
    options,
  )
  if (errors?.length || !data) {
    throw new Error(extractErrorMessage(errors, 'Unable to update museum share link.'))
  }
  return parseJsonField(data, null)
}

export async function fetchSharedMuseum(token, { isAuthenticated = false } = {}) {
  if (!HAS_SHARED_MUSEUM_QUERY) {
    throw new Error('Public museum sharing is not deployed in this environment yet.')
  }
  const authMode = isAuthenticated ? 'userPool' : 'identityPool'
  const { data, errors } = await client.queries.getSharedMuseum({ token }, { authMode })
  if (errors?.length || !data) {
    throw new Error(extractErrorMessage(errors, 'This shared exhibition is unavailable or has been revoked.'))
  }
  const parsed = parseJsonField(data, null)
  if (!parsed?.museum) {
    throw new Error('The shared exhibition returned an unexpected response.')
  }
  const rawMuseum = parsed.museum
  return {
    token: parsed.token,
    includeStory: Boolean(parsed.includeStory),
    createdAt: parsed.createdAt,
    updatedAt: parsed.updatedAt,
    museum: {
      museumId: rawMuseum.id || null,
      story: parsed.includeStory ? rawMuseum.story || '' : '',
      language: normalizeLanguage(rawMuseum.language),
      gender: '',
      title: 'Shared Exhibition',
      alternateLives: (rawMuseum.alternateLives || []).map((life, index) => {
        const backgroundImage = resolveLifeBackground(life)
        return {
          ...life,
          id: life.id || `shared-life-${index}`,
          dbId: null,
          image: backgroundImage,
          backgroundImage,
        }
      }),
      butterflyEffect: Array.isArray(rawMuseum.butterflyEffect)
        ? rawMuseum.butterflyEffect
        : defaultButterflyEffect,
      possibilities: rawMuseum.possibilities?.actions || rawMuseum.possibilities?.steps
        ? {
            summary: rawMuseum.possibilities.summary || '',
            actions: rawMuseum.possibilities.actions || rawMuseum.possibilities.steps,
          }
        : defaultPossibilities,
      savedActions: [],
      savedActionsLoaded: true,
      isFallback: false,
      isShared: true,
    },
  }
}
