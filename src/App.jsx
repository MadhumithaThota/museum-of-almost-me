import { useCallback, useEffect, useRef, useState } from 'react'
import AuthModal from './components/AuthModal.jsx'
import AccountBar from './components/AccountBar.jsx'
import ExhibitionHistoryDrawer from './components/ExhibitionHistoryDrawer.jsx'
import LandingScreen from './screens/LandingScreen.jsx'
import StoryScreen from './screens/StoryScreen.jsx'
import GenerationScreen from './screens/GenerationScreen.jsx'
import GalleryScreen from './screens/GalleryScreen.jsx'
import DetailScreen from './screens/DetailScreen.jsx'
import PossibilitiesScreen from './screens/PossibilitiesScreen.jsx'
import ButterflyScreen from './screens/ButterflyScreen.jsx'
import LifeTimelineScreen from './screens/LifeTimelineScreen.jsx'
import {
  GUEST_USER,
  buildFallbackMuseum,
  fetchSharedMuseum,
  generateBranchTimeline,
  listUserMuseums,
  listRecentChats,
  loadAuthenticatedUser,
  loadMuseumById,
  saveButterflyBranch,
  signOutAccount,
} from './services/museumApi.js'
import { normalizeLanguage } from './data/alternateLives.js'
import { createGenerationRequestKey, readHistoryMeta, writeChatRecency, writeMuseumOpenedAt } from './utils/museumHistory.js'
import './App.css'

const SESSION_STATE_KEY = 'museum_active_session_v1'
const PERSISTABLE_SCREENS = new Set(['landing', 'story', 'gallery', 'detail', 'possibilities', 'butterfly', 'timeline'])

function getRequestedMuseumId() {
  try {
    return new URLSearchParams(window.location.search).get('museumId')?.trim() || ''
  } catch {
    return ''
  }
}

function getRequestedShareToken() {
  try {
    return new URLSearchParams(window.location.search).get('share')?.trim() || ''
  } catch {
    return ''
  }
}

function syncUrlMuseumId(museumId) {
  try {
    const url = new URL(window.location.href)
    if (museumId) {
      url.searchParams.set('museumId', museumId)
    } else {
      url.searchParams.delete('museumId')
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  } catch {
    // Ignore history errors
  }
}

function clearShareTokenFromUrl() {
  try {
    const url = new URL(window.location.href)
    url.searchParams.delete('share')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  } catch {
    // Ignore history errors
  }
}

function loadPersistedSessionState() {
  const fallback = buildFallbackMuseum('')
  const defaults = {
    screen: 'landing',
    story: '',
    language: 'en',
    museumData: fallback,
    selectedLifeIndex: 0,
    galleryTab: 'lives',
    detailTab: 'letter',
    possibilitiesFrom: 'detail',
    generationJobId: '',
    generationJobStory: '',
    generationRequestKey: '',
  }

  try {
    const raw = window.sessionStorage.getItem(SESSION_STATE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw)
    const museumData =
      parsed?.museumData &&
      Array.isArray(parsed.museumData.alternateLives) &&
      parsed.museumData.alternateLives.length > 0
        ? parsed.museumData
        : fallback

    let screen = PERSISTABLE_SCREENS.has(parsed?.screen) ? parsed.screen : 'landing'
    if (parsed?.screen === 'generation') {
      screen = 'story'
    }

    const rawIndex = Number.isInteger(parsed?.selectedLifeIndex) ? parsed.selectedLifeIndex : 0
    const selectedLifeIndex = Math.max(0, Math.min(rawIndex, museumData.alternateLives.length - 1))

    return {
      screen,
      story: typeof parsed?.story === 'string' ? parsed.story : '',
      language: normalizeLanguage(parsed?.language),
      museumData,
      selectedLifeIndex,
      galleryTab: typeof parsed?.galleryTab === 'string' ? parsed.galleryTab : 'lives',
      detailTab: typeof parsed?.detailTab === 'string' ? parsed.detailTab : 'letter',
      possibilitiesFrom: parsed?.possibilitiesFrom === 'gallery' ? 'gallery' : 'detail',
      generationJobId: typeof parsed?.generationJobId === 'string' ? parsed.generationJobId : '',
      generationJobStory: typeof parsed?.generationJobStory === 'string' ? parsed.generationJobStory : '',
      generationRequestKey: typeof parsed?.generationRequestKey === 'string' ? parsed.generationRequestKey : '',
    }
  } catch {
    return defaults
  }
}

function App() {
  const [initialState] = useState(() => loadPersistedSessionState())
  const [screen, setScreen] = useState(initialState.screen)
  const [story, setStory] = useState(initialState.story)
  const [language, setLanguage] = useState(initialState.language)
  const [storyError, setStoryError] = useState('')
  const [museumData, setMuseumData] = useState(initialState.museumData)
  const [isSharedView, setIsSharedView] = useState(() => Boolean(getRequestedShareToken()))
  const [sharedError, setSharedError] = useState('')
  const [selectedLifeIndex, setSelectedLifeIndex] = useState(initialState.selectedLifeIndex)
  const [galleryTab, setGalleryTab] = useState(initialState.galleryTab)
  const [detailTab, setDetailTab] = useState(initialState.detailTab)
  const [possibilitiesFrom, setPossibilitiesFrom] = useState(initialState.possibilitiesFrom)
  const [timelineFrom, setTimelineFrom] = useState('gallery')
  const timelineRequestsRef = useRef(new Map())
  const inFlightTimelineIdsRef = useRef(new Set())
  const [generationJobId, setGenerationJobId] = useState(initialState.generationJobId)
  const [generationJobStory, setGenerationJobStory] = useState(initialState.generationJobStory)
  const [generationRequestKey, setGenerationRequestKey] = useState(initialState.generationRequestKey)
  const [initialButterflyEvent, setInitialButterflyEvent] = useState(null)
  const [initialButterflyBranchId, setInitialButterflyBranchId] = useState('')
  const [initialWhatIfEvent, setInitialWhatIfEvent] = useState(null)

  useEffect(() => {
    if (isSharedView) return
    try {
      const safeScreen = screen === 'generation' ? 'story' : screen
      window.sessionStorage.setItem(
        SESSION_STATE_KEY,
        JSON.stringify({
          screen: safeScreen,
          story,
          language,
          museumData,
          selectedLifeIndex,
          galleryTab,
          detailTab,
          possibilitiesFrom,
          generationJobId,
          generationJobStory,
          generationRequestKey,
        }),
      )
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [isSharedView, screen, story, language, museumData, selectedLifeIndex, galleryTab, detailTab, possibilitiesFrom, generationJobId, generationJobStory, generationRequestKey])

  const [user, setUser] = useState({
    status: 'loading',
    email: '',
    userId: '',
    username: '',
    callName: '',
    gender: '',
  })
  const prevUserIdRef = useRef('')
  const pendingBeginRef = useRef(false)
  const pendingMuseumIdRef = useRef(getRequestedMuseumId())
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [savedMuseums, setSavedMuseums] = useState([])
  const [loadingMuseums, setLoadingMuseums] = useState(false)
  const [museumsError, setMuseumsError] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyMeta, setHistoryMeta] = useState({})
  const [recentChats, setRecentChats] = useState([])
  const [loadingRecentChats, setLoadingRecentChats] = useState(false)
  const [historyChatError, setHistoryChatError] = useState('')
  const chatsLoadedRef = useRef(false)

  const isAuthenticated = user.status === 'authenticated'
  const userGender = user.gender || ''

  const openHistory = async () => {
    setHistoryOpen(true)
    if (!isAuthenticated || chatsLoadedRef.current) return
    chatsLoadedRef.current = true
    setLoadingRecentChats(true)
    setHistoryChatError('')
    try {
      const nextChats = await listRecentChats({ isAuthenticated: true })
      let nextMeta = readHistoryMeta(user.userId)
      for (const chat of nextChats) nextMeta = writeChatRecency(user.userId, chat.lifeId, chat.lastChattedAt)
      setHistoryMeta(nextMeta)
      setRecentChats(nextChats.map((chat) => ({
        ...chat,
        lastChattedAt: nextMeta.chats?.[chat.lifeId] || chat.lastChattedAt,
      })))
    } catch (err) {
      chatsLoadedRef.current = false
      setHistoryChatError(err?.message || 'Unable to load previous chats.')
    } finally {
      setLoadingRecentChats(false)
    }
  }

  const refreshSavedMuseums = useCallback(async (authed) => {
    if (!authed) {
      setSavedMuseums([])
      setMuseumsError('')
      setLoadingMuseums(false)
      return
    }
    setLoadingMuseums(true)
    setMuseumsError('')
    try {
      const items = await listUserMuseums({ isAuthenticated: true })
      setSavedMuseums(items)
    } catch (err) {
      setMuseumsError(err?.message || 'Unable to load saved museums.')
    } finally {
      setLoadingMuseums(false)
    }
  }, [])

  const syncAuthSession = useCallback(async () => {
    try {
      const nextUser = await loadAuthenticatedUser()
      const prevUserId = prevUserIdRef.current
      const switchedAccount = Boolean(prevUserId) && prevUserId !== nextUser.userId
      prevUserIdRef.current = nextUser.userId

      setUser(nextUser)
      setHistoryMeta(readHistoryMeta(nextUser.userId))
      setRecentChats([])
      setHistoryChatError('')
      chatsLoadedRef.current = false

      const pendingMuseumId = pendingMuseumIdRef.current
      if (pendingMuseumId) {
        pendingMuseumIdRef.current = ''
        try {
          const loaded = await loadMuseumById(pendingMuseumId, { isAuthenticated: true })
          setStory(loaded.story || '')
          setMuseumData({
            ...loaded,
            gender: loaded.gender || nextUser.gender || '',
          })
          setSelectedLifeIndex(0)
          setGalleryTab('lives')
          syncUrlMuseumId(loaded.museumId)
          setScreen('gallery')
          await refreshSavedMuseums(true)
          return
        } catch (err) {
          syncUrlMuseumId('')
          setMuseumsError(err?.message || 'Could not open that museum exhibition.')
          setScreen('story')
        }
      }

      if (switchedAccount) {
        setGenerationJobId('')
        setGenerationJobStory('')
        setGenerationRequestKey('')
        setMuseumData(buildFallbackMuseum(''))
        setStory('')
        setSelectedLifeIndex(0)
        syncUrlMuseumId('')
        setScreen('story')
      } else if (pendingBeginRef.current) {
        pendingBeginRef.current = false
        setScreen('story')
      }
      await refreshSavedMuseums(true)
    } catch {
      prevUserIdRef.current = ''
      pendingBeginRef.current = false
      setGenerationJobId('')
      setGenerationJobStory('')
      setGenerationRequestKey('')
      setUser(GUEST_USER)
      setHistoryMeta({})
      setRecentChats([])
      chatsLoadedRef.current = false
      syncUrlMuseumId('')
      setScreen('landing')
      await refreshSavedMuseums(false)
    }
  }, [refreshSavedMuseums])

  useEffect(() => {
    let cancelled = false

    async function initSession() {
      let authed = false
      let nextUser = GUEST_USER

      try {
        nextUser = await loadAuthenticatedUser()
        authed = true
      } catch {
        authed = false
      }

      if (cancelled) return
      prevUserIdRef.current = nextUser.userId
      setUser(nextUser)
      setHistoryMeta(readHistoryMeta(nextUser.userId))
      setRecentChats([])
      setHistoryChatError('')
      chatsLoadedRef.current = false

      const requestedShareToken = getRequestedShareToken()
      if (requestedShareToken) {
        try {
          const shared = await fetchSharedMuseum(requestedShareToken, { isAuthenticated: authed })
          if (!cancelled) {
            setIsSharedView(true)
            setSharedError('')
            setStory(shared.museum.story || '')
            setLanguage(normalizeLanguage(shared.museum.language))
            setMuseumData(shared.museum)
            setSelectedLifeIndex(0)
            setGalleryTab('lives')
            setDetailTab('letter')
            setScreen('gallery')
          }
        } catch (err) {
          if (!cancelled) {
            setIsSharedView(true)
            setSharedError(err?.message || 'This shared exhibition could not be loaded.')
            setScreen('landing')
          }
        }
        return
      }

      if (!authed) {
        setScreen('landing')
        setSavedMuseums([])
        if (pendingMuseumIdRef.current) {
          setShowAuthModal(true)
        }
        return
      }

      const requestedMuseumId = pendingMuseumIdRef.current
      if (requestedMuseumId) {
        pendingMuseumIdRef.current = ''
        try {
          const loaded = await loadMuseumById(requestedMuseumId, { isAuthenticated: true })
          if (!cancelled) {
            setStory(loaded.story || '')
            setLanguage(normalizeLanguage(loaded.language))
            setMuseumData({
              ...loaded,
              gender: loaded.gender || nextUser.gender || '',
            })
            setSelectedLifeIndex(0)
            setGalleryTab('lives')
            setScreen('gallery')
          }
        } catch (err) {
          if (!cancelled) {
            syncUrlMuseumId('')
            setMuseumsError(err?.message || 'Could not open that museum exhibition.')
            setScreen('story')
          }
        }
      }

      setMuseumsError('')

      setLoadingMuseums(true)
      try {
        const items = await listUserMuseums({ isAuthenticated: true })
        if (!cancelled) setSavedMuseums(items)
      } catch (err) {
        if (!cancelled) setMuseumsError(err?.message || 'Unable to load saved museums.')
      } finally {
        if (!cancelled) setLoadingMuseums(false)
      }
    }

    initSession()
    return () => {
      cancelled = true
    }
  }, [])

  const handleSignOut = async () => {
    try {
      await signOutAccount()
    } finally {
      prevUserIdRef.current = ''
      pendingBeginRef.current = false
      pendingMuseumIdRef.current = ''
      setGenerationJobId('')
      setGenerationJobStory('')
      setGenerationRequestKey('')
      syncUrlMuseumId('')
      setUser(GUEST_USER)
      setHistoryMeta({})
      setRecentChats([])
      chatsLoadedRef.current = false
      setMuseumData(buildFallbackMuseum(''))
      setStory('')
      setSelectedLifeIndex(0)
      setSavedMuseums([])
      setScreen('landing')
    }
  }

  const beginJourney = () => {
    if (!isAuthenticated) {
      pendingBeginRef.current = true
      setShowAuthModal(true)
      return
    }
    setScreen('story')
  }

  const generateMuseum = () => {
    if (!isAuthenticated) {
      setShowAuthModal(true)
      return
    }
    if (!story.trim()) {
      setStoryError('Add a moment or dream to begin your collection.')
      return
    }

    setStoryError('')
    if (generationJobStory === story && generationRequestKey) {
      setScreen('generation')
      return
    }
    setGenerationJobId('')
    setGenerationJobStory(story)
    setGenerationRequestKey(createGenerationRequestKey())
    setScreen('generation')
  }

  const handleGenerationComplete = (generated) => {
    setGenerationJobId('')
    setGenerationJobStory('')
    setGenerationRequestKey('')
    setLanguage(normalizeLanguage(generated?.language || language))
    setMuseumData(generated)
    setSelectedLifeIndex(0)
    setGalleryTab('lives')
    syncUrlMuseumId(generated?.museumId || '')
    setScreen('gallery')
    refreshSavedMuseums(isAuthenticated)
  }

  const handleOpenSavedMuseum = async (museumRecord) => {
    if (!isAuthenticated) {
      pendingMuseumIdRef.current = museumRecord?.id || ''
      setShowAuthModal(true)
      return
    }
    setMuseumsError('')
    try {
      const loaded = await loadMuseumById(museumRecord, { isAuthenticated })
      setStory(loaded.story || '')
      setLanguage(normalizeLanguage(loaded.language))
      setMuseumData({
        ...loaded,
        gender: loaded.gender || userGender,
      })
      setSelectedLifeIndex(0)
      setGalleryTab('lives')
      setHistoryMeta(writeMuseumOpenedAt(user.userId, loaded.museumId))
      setHistoryOpen(false)
      syncUrlMuseumId(loaded.museumId)
      setScreen('gallery')
    } catch (err) {
      setMuseumsError(err?.message || 'Could not open that museum exhibition.')
    }
  }

  const handleOpenHistoryChat = async (chat) => {
    const museumRecord = savedMuseums.find((museum) => museum.id === chat.museumId)
    if (!museumRecord) return
    try {
      const loaded = await loadMuseumById(museumRecord, { isAuthenticated: true })
      const index = loaded.alternateLives.findIndex((life) => life.dbId === chat.lifeId)
      if (index < 0) return
      setStory(loaded.story || '')
      setLanguage(normalizeLanguage(loaded.language))
      setMuseumData({ ...loaded, gender: loaded.gender || userGender })
      setSelectedLifeIndex(index)
      setDetailTab('chat')
      setHistoryMeta(writeMuseumOpenedAt(user.userId, loaded.museumId))
      syncUrlMuseumId(loaded.museumId)
      setHistoryOpen(false)
      setScreen('detail')
    } catch (err) {
      setHistoryChatError(err?.message || 'Could not open that conversation.')
    }
  }

  const openLife = (life, tab = 'letter') => {
    const index = museumData.alternateLives.findIndex((item) => item.id === life.id)
    setSelectedLifeIndex(index >= 0 ? index : 0)
    setInitialWhatIfEvent(null)
    setDetailTab(tab)
    setScreen('detail')
  }

  const startWhatIfFromTimeline = (life, event) => {
    const index = museumData.alternateLives.findIndex((item) => item.id === life.id)
    setSelectedLifeIndex(index >= 0 ? index : 0)
    setInitialWhatIfEvent(event)
    setDetailTab('whatif')
    setScreen('detail')
  }

  const createWhatIfBranch = async (scenario) => {
    if (!museumData.museumId || !selectedLife?.dbId) throw new Error('Save this alternate life before creating a branch.')
    const origin = selectedLife.timeline?.events?.find((event) => event.id === scenario.originalEventId)
    const currentEvent = origin || {
      id: scenario.originalEventId || `what-if-${scenario.id}`,
      title: scenario.originalDecision || 'A decision reconsidered',
      description: scenario.originalDecision || selectedLife.bio,
      approximateAge: null,
      year: null,
    }
    const consequences = scenario.consequences?.moment
      ? scenario.consequences
      : {
          moment: scenario.assumptions?.immediateChange || scenario.alternativeDecision,
          ripple: scenario.assumptions?.nextYears || '',
          echo: scenario.assumptions?.longTerm || '',
        }
    const decision = {
      id: `what-if-${scenario.id}`,
      title: scenario.alternativeDecision,
      description: scenario.assumptions?.premise || scenario.alternativeDecision,
      consequences,
    }
    const timeline = await generateBranchTimeline({
      life: selectedLife,
      museumStory: museumData.story,
      language: museumData.language || language,
      currentEvent,
      currentDecision: decision,
      priorEvents: selectedLife.timeline?.events || [],
      isAuthenticated,
    })
    const saved = await saveButterflyBranch({
      museumId: museumData.museumId,
      alternateLifeId: selectedLife.dbId,
      eventId: currentEvent.id,
      decision: scenario.alternativeDecision,
      event: { ...currentEvent, timeline, originalTimeline: selectedLife.timeline?.events || [] },
      consequences,
    }, { isAuthenticated })
    setInitialButterflyEvent(null)
    setInitialButterflyBranchId(saved.id)
    setScreen('butterfly')
  }

  const handleMemoriesUpdated = (lifeId, updatedMemories) => {
    setMuseumData((current) => ({
      ...current,
      alternateLives: current.alternateLives.map((item) =>
        item.id === lifeId ? { ...item, memories: updatedMemories } : item,
      ),
    }))
  }

  const handleTimelineUpdated = useCallback((lifeId, timeline) => {
    setMuseumData((current) => ({
      ...current,
      alternateLives: current.alternateLives.map((life) => life.id === lifeId || life.dbId === lifeId ? { ...life, timeline } : life),
    }))
  }, [])

  const openLifeTimeline = (life, from = 'gallery') => {
    const index = museumData.alternateLives.findIndex((item) => item.id === life.id)
    setSelectedLifeIndex(index >= 0 ? index : 0)
    setTimelineFrom(from === 'detail' ? 'detail' : 'gallery')
    setScreen('timeline')
  }

  const exploreTimelineBranch = (life, event) => {
    const index = museumData.alternateLives.findIndex((item) => item.id === life.id)
    setSelectedLifeIndex(index >= 0 ? index : 0)
    setInitialButterflyBranchId('')
    setInitialButterflyEvent(event)
    setScreen('butterfly')
  }

  const handleSavedActionsChange = (nextActions) => {
    setMuseumData((current) => ({
      ...current,
      savedActions: nextActions,
    }))
  }

  const startAgain = () => {
    syncUrlMuseumId('')
    setStory('')
    setStoryError('')
    setSelectedLifeIndex(0)
    setGalleryTab('lives')
    setPossibilitiesFrom('detail')
    setInitialButterflyEvent(null)
    setInitialButterflyBranchId('')
    setInitialWhatIfEvent(null)
    setScreen('landing')
  }

  const exitSharedView = () => {
    clearShareTokenFromUrl()
    setIsSharedView(false)
    setSharedError('')
    setMuseumData(buildFallbackMuseum(''))
    setStory('')
    setScreen(isAuthenticated ? 'story' : 'landing')
  }

  const selectedLife =
    museumData.alternateLives[selectedLifeIndex] || museumData.alternateLives[0]

  const allowedSharedScreens = new Set(['gallery', 'detail', 'timeline', 'possibilities'])
  const activeScreen = isSharedView
    ? (sharedError ? 'landing' : allowedSharedScreens.has(screen) ? screen : 'gallery')
    : user.status === 'guest'
      ? 'landing'
      : user.status === 'loading' && screen !== 'landing'
        ? 'loading'
        : screen

  return (
    <main className="museum-app">
      {isSharedView && sharedError && (
        <div className="shared-banner shared-banner--error" role="alert">
          <span>{sharedError}</span>
          <button type="button" onClick={exitSharedView}>Explore the Museum</button>
        </div>
      )}
      {activeScreen === 'loading' && <section className="landing-screen" aria-busy="true" />}
      {activeScreen === 'landing' && (
        <LandingScreen
          onBegin={beginJourney}
          user={user}
          onOpenAuth={() => {
            pendingBeginRef.current = false
            setShowAuthModal(true)
          }}
          onSignOut={handleSignOut}
        />
      )}
      {activeScreen === 'story' && isAuthenticated && (
        <StoryScreen
          story={story}
          language={language}
          onLanguageChange={setLanguage}
          error={storyError}
          onStoryChange={(value) => {
            setStory(value)
            if (storyError) setStoryError('')
          }}
          onBack={() => setScreen('landing')}
          onGenerate={generateMuseum}
          user={user}
          onOpenAuth={() => setShowAuthModal(true)}
          onSignOut={handleSignOut}
          savedMuseums={savedMuseums}
          savedActions={museumData?.savedActions || []}
          onOpenHistory={openHistory}
          generationJobId={generationJobId}
          onResumeGeneration={() => {
            setStory(generationJobStory)
            setScreen('generation')
          }}
        />
      )}
      {activeScreen === 'generation' && isAuthenticated && (
        <GenerationScreen
          story={story}
          userGender={userGender}
          language={language}
          isAuthenticated={isAuthenticated}
          jobId={generationJobId}
          idempotencyKey={generationRequestKey}
          onJobCreated={(jobId, jobStory) => {
            setGenerationJobId(jobId)
            setGenerationJobStory(jobStory)
          }}
          onComplete={handleGenerationComplete}
          onBack={() => setScreen('story')}
        />
      )}
      {activeScreen === 'gallery' && (isAuthenticated || isSharedView) && (
        <GalleryScreen
          museumData={museumData}
          activeTab={galleryTab}
          onTabChange={setGalleryTab}
          onSelectLife={openLife}
          onBack={() => (isSharedView ? exitSharedView() : setScreen('story'))}
          onPossibilities={() => {
            setPossibilitiesFrom('gallery')
            setScreen('possibilities')
          }}
          onExploreButterfly={() => {
            setSelectedLifeIndex(0)
            setInitialButterflyEvent(null)
            setInitialButterflyBranchId('')
            setScreen('butterfly')
          }}
          isSharedView={isSharedView}
          user={user}
          onOpenAuth={() => setShowAuthModal(true)}
          onSignOut={handleSignOut}
        />
      )}
      {activeScreen === 'butterfly' && isAuthenticated && selectedLife && (
        <ButterflyScreen
          key={`${museumData.museumId || 'sample'}-${selectedLife.dbId || selectedLife.id}`}
          life={selectedLife}
          museumId={museumData.museumId}
          language={museumData.language || language}
          initialEvent={initialButterflyEvent}
          initialBranchId={initialButterflyBranchId}
          isAuthenticated={isAuthenticated}
          onBack={() => setScreen(initialButterflyEvent ? 'timeline' : 'gallery')}
        />
      )}
      {activeScreen === 'timeline' && (isAuthenticated || isSharedView) && (
        <LifeTimelineScreen
          lives={museumData.alternateLives}
          initialLifeId={selectedLife?.id}
          museumStory={museumData.story}
          isAuthenticated={isAuthenticated}
          isSharedView={isSharedView}
          onBack={() => setScreen(timelineFrom)}
          onTimelineUpdated={handleTimelineUpdated}
          timelineRequestsRef={timelineRequestsRef}
          inFlightTimelineIdsRef={inFlightTimelineIdsRef}
          onOpenLife={(life) => openLife(life, 'letter')}
          onExploreBranch={exploreTimelineBranch}
          onStartWhatIf={startWhatIfFromTimeline}
        />
      )}
      {activeScreen === 'detail' && (isAuthenticated || isSharedView) && selectedLife && (
        <DetailScreen
          key={`${selectedLife.dbId || selectedLife.id}-${user.userId || 'guest'}-${isSharedView ? 'shared' : 'own'}`}
          life={selectedLife}
          museumId={museumData.museumId}
          user={user}
          userGender={museumData.gender || userGender}
          language={museumData.language || language}
          isAuthenticated={isAuthenticated}
          isSharedView={isSharedView}
          activeTab={detailTab}
          museumStory={museumData.story}
          initialWhatIfEvent={initialWhatIfEvent}
          onCreateWhatIfBranch={createWhatIfBranch}
          onTimelineUpdated={handleTimelineUpdated}
          onTabChange={setDetailTab}
          onBack={() => setScreen('gallery')}
          onOpenLifeTimeline={() => openLifeTimeline(selectedLife, 'detail')}
          onContinue={() => {
            setPossibilitiesFrom('detail')
            setScreen('possibilities')
          }}
          onMemoriesUpdated={handleMemoriesUpdated}
        />
      )}
      {activeScreen === 'possibilities' && (isAuthenticated || isSharedView) && (
        <PossibilitiesScreen
          key={`${museumData.museumId || 'sample'}-${isSharedView ? 'shared' : 'own'}`}
          museumData={museumData}
          isAuthenticated={isAuthenticated}
          isSharedView={isSharedView}
          onExploreAgain={() => (isSharedView ? exitSharedView() : startAgain())}
          onBack={() => setScreen(possibilitiesFrom)}
          onSavedActionsChange={handleSavedActionsChange}
        />
      )}

      {isAuthenticated && !isSharedView && !['landing', 'story', 'gallery', 'loading', 'generation'].includes(activeScreen) && (
        <div className="account-global"><AccountBar user={user} onSignOut={handleSignOut} /></div>
      )}
      <ExhibitionHistoryDrawer
        open={historyOpen}
        museums={savedMuseums}
        loadingMuseums={loadingMuseums}
        chats={recentChats}
        loadingChats={loadingRecentChats}
        chatError={historyChatError}
        exhibitionError={museumsError}
        meta={historyMeta}
        onClose={() => setHistoryOpen(false)}
        onOpenMuseum={handleOpenSavedMuseum}
        onOpenChat={handleOpenHistoryChat}
      />

      {showAuthModal && (
        <AuthModal
          onClose={() => {
            pendingBeginRef.current = false
            pendingMuseumIdRef.current = ''
            setShowAuthModal(false)
          }}
          onAuthenticated={syncAuthSession}
        />
      )}
    </main>
  )
}

export default App
