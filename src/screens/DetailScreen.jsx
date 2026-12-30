import { useEffect, useRef, useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import WhatIfPanel from '../components/WhatIfPanel.jsx'
import {
  VALID_ROOM_PATHS,
  formatPersonalizedLetter,
  getChatStarterPrompts,
  getMemoryIcon,
  resolveLifeBackground,
} from '../data/alternateLives.js'
import {
  clearPersonaMemories,
  deletePersonaMemory,
  fetchChatHistory,
  listPersonaMemories,
  searchPersonaMemories,
  sendAlternateSelfMessage,
  uploadExhibitMemory,
} from '../services/museumApi.js'

const allTabs = [
  { id: 'letter', label: 'Letter' },
  { id: 'chat', label: 'Chat' },
  { id: 'whatif', label: 'What If?' },
  { id: 'goals', label: 'Goals' },
  { id: 'memory', label: 'Memories' },
]

function DetailScreen({
  life,
  museumId,
  museumStory,
  user,
  userGender = '',
  language = 'en',
  isAuthenticated,
  isSharedView = false,
  activeTab,
  onTabChange,
  onBack,
  onOpenLifeTimeline,
  onContinue,
  onMemoriesUpdated,
  initialWhatIfEvent = null,
  onCreateWhatIfBranch,
  onTimelineUpdated,
}) {
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [loadingChat, setLoadingChat] = useState(() => !isSharedView && Boolean(life?.dbId))
  const [sendingChat, setSendingChat] = useState(false)
  const [chatError, setChatError] = useState('')
  const [failedPrompt, setFailedPrompt] = useState('')
  const [copiedKey, setCopiedKey] = useState('')
  const chatEndRef = useRef(null)
  const composerRef = useRef(null)
  const copyTimerRef = useRef(null)

  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [uploadError, setUploadError] = useState('')

  const [personaMemories, setPersonaMemories] = useState([])
  const [memoryFilter, setMemoryFilter] = useState('all')
  const [memoryQuery, setMemoryQuery] = useState('')
  const [searchingMemories, setSearchingMemories] = useState(false)
  const [loadingMemories, setLoadingMemories] = useState(
    () => !isSharedView && activeTab === 'memory' && Boolean(life?.dbId),
  )
  const [memoryError, setMemoryError] = useState('')
  const [memoryAction, setMemoryAction] = useState('')
  const fileInputRef = useRef(null)

  const visibleTabs = isSharedView
    ? allTabs.filter((tab) => tab.id === 'letter' || tab.id === 'goals')
    : allTabs
  const effectiveTab = isSharedView && !visibleTabs.some((t) => t.id === activeTab) ? 'letter' : activeTab

  useEffect(() => {
    let cancelled = false
    if (isSharedView || !life?.dbId) return undefined

    fetchChatHistory(life.dbId, { isAuthenticated })
      .then((history) => {
        if (!cancelled) {
          setChatError('')
          setMessages(history)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setChatError(err?.message || 'Unable to load previous messages.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingChat(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [life?.dbId, isAuthenticated, isSharedView])

  useEffect(() => {
    let cancelled = false
    if (isSharedView || activeTab !== 'memory' || !life?.dbId) return undefined
    listPersonaMemories({ lifeId: life.dbId, museumId, isAuthenticated })
      .then((items) => {
        if (!cancelled) setPersonaMemories(items)
      })
      .catch((err) => {
        if (!cancelled) setMemoryError(err?.message || 'Could not load this memory collection.')
      })
      .finally(() => {
        if (!cancelled) setLoadingMemories(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeTab, life?.dbId, museumId, isAuthenticated, isSharedView])

  useEffect(() => {
    if (effectiveTab !== 'chat') return
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    chatEndRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'end',
    })
  }, [messages.length, sendingChat, effectiveTab])

  useEffect(() => {
    const el = composerRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`
  }, [message, effectiveTab])

  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
  }, [])

  const submitChatMessage = async (rawText) => {
    const trimmed = String(rawText || '').trim()
    if (!trimmed || sendingChat || isSharedView) return

    const nowIso = new Date().toISOString()
    const optimisticMessage = {
      id: `local-user-${Date.now()}`,
      from: 'you',
      text: trimmed,
      createdAt: nowIso,
    }
    const priorHistory = messages

    setChatError('')
    setFailedPrompt('')
    setMessage('')
    setSendingChat(true)
    setMessages((current) => [...current, optimisticMessage])

    try {
      const reply = await sendAlternateSelfMessage({
        life,
        museumId,
        history: priorHistory,
        message: trimmed,
        gender: userGender,
        language,
        isAuthenticated,
      })

      setMessages((current) => [
        ...current,
        {
          id: `local-other-${Date.now()}`,
          from: 'other-you',
          text: reply,
          createdAt: new Date().toISOString(),
        },
      ])
      if (activeTab === 'memory' && life.dbId) {
        listPersonaMemories({ lifeId: life.dbId, museumId, isAuthenticated })
          .then(setPersonaMemories)
          .catch(() => {})
      }
    } catch {
      setMessages(priorHistory)
      setMessage(trimmed)
      setFailedPrompt(trimmed)
      setChatError("Couldn't reach this version of you just now.")
    } finally {
      setSendingChat(false)
    }
  }

  const sendMessage = (event) => {
    event?.preventDefault?.()
    submitChatMessage(message)
  }

  const handleComposerKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitChatMessage(message)
    }
  }

  const handleCopyMessage = async (text, key) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(''), 1800)
    } catch {
      // Ignore clipboard permission errors
    }
  }

  const formatMessageTime = (iso) => {
    if (!iso) return ''
    const parsed = new Date(iso)
    if (Number.isNaN(parsed.getTime())) return ''
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(parsed)
  }

  const handleSearchMemories = async (event) => {
    event?.preventDefault?.()
    if (!life?.dbId) return
    setMemoryError('')
    setSearchingMemories(true)
    try {
      const results = await searchPersonaMemories({
        lifeId: life.dbId,
        museumId,
        query: memoryQuery,
        isAuthenticated,
      })
      setPersonaMemories(results)
    } catch (err) {
      setMemoryError(err?.message || 'Could not search memories right now.')
    } finally {
      setSearchingMemories(false)
    }
  }

  const handleClearMemorySearch = async () => {
    setMemoryQuery('')
    if (!life?.dbId) return
    setMemoryError('')
    setSearchingMemories(true)
    try {
      const all = await listPersonaMemories({ lifeId: life.dbId, museumId, isAuthenticated })
      setPersonaMemories(all)
    } catch (err) {
      setMemoryError(err?.message || 'Could not reload memories.')
    } finally {
      setSearchingMemories(false)
    }
  }

  const handleDeleteMemory = async (memoryId) => {
    setMemoryAction(memoryId)
    setMemoryError('')
    try {
      await deletePersonaMemory({ lifeId: life.dbId, museumId, memoryId, isAuthenticated })
      setPersonaMemories((items) => items.filter((item) => item.memoryId !== memoryId))
    } catch (err) {
      setMemoryError(err?.message || 'Could not delete this memory.')
    } finally {
      setMemoryAction('')
    }
  }

  const handleClearMemories = async () => {
    if (!window.confirm(`Clear every memory held by ${life.title}? This cannot be undone.`)) return
    setMemoryAction('__clear__')
    setMemoryError('')
    try {
      await clearPersonaMemories({ lifeId: life.dbId, museumId, isAuthenticated })
      setPersonaMemories([])
    } catch (err) {
      setMemoryError(err?.message || 'Could not clear this memory collection.')
    } finally {
      setMemoryAction('')
    }
  }

  const memoryCategories = [...new Set(personaMemories.map((item) => item.category).filter(Boolean))]
  const visibleMemories =
    memoryFilter === 'all'
      ? personaMemories
      : personaMemories.filter((item) => item.category === memoryFilter)

  const handlePhotoSelected = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || isSharedView) return

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select an image file.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Image must be 5 MB or smaller.')
      return
    }

    setUploadError('')
    setUploadingPhoto(true)

    try {
      const { updatedMemories } = await uploadExhibitMemory({
        file,
        life,
        museumId,
        isAuthenticated,
      })
      onMemoriesUpdated(life.id, updatedMemories)
    } catch (err) {
      setUploadError(err?.message || 'Could not upload artifact image.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const detailBackground = resolveLifeBackground(life)
  const isBrightRoom =
    detailBackground.includes('05-explorer') || detailBackground.includes('05-director')
  const personalizedLetter = formatPersonalizedLetter(life, isSharedView ? null : user, language)
  const chatStarter = getChatStarterPrompts(life)

  return (
    <section className="detail-screen">
      <div
        className={`detail-backdrop${isBrightRoom ? ' detail-backdrop--luminous' : ''}`}
        style={{ backgroundImage: `url("${detailBackground}")` }}
        aria-hidden="true"
      />
      <header className="detail-topbar">
        <button className="circle-icon-btn" type="button" onClick={onBack} aria-label="Go back">
          <Icon name="arrow-left" size={15} />
        </button>
      </header>

      <div className="detail-layout">
        <div className="detail-story">
          <h1>{life.title}</h1>
          <p className="detail-story__subtitle">{life.subtitle}</p>
          <p className="detail-story__bio">{life.bio}</p>

          {onOpenLifeTimeline && (
            <div className="detail-story__actions">
              <button
                className="detail-timeline-btn"
                type="button"
                onClick={onOpenLifeTimeline}
              >
                <Icon name="clock" size={14} />
                <span>Life Timeline</span>
                <Icon name="arrow-right" size={14} />
              </button>
            </div>
          )}

          <div className="memory-gallery">
            <div className="memory-gallery__header">
              <span className="memory-gallery__label">Key Memories</span>
              {!isSharedView && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={handlePhotoSelected}
                  />
                  <button
                    type="button"
                    className="memory-upload-btn"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Icon name="upload" size={13} />
                    <span>{uploadingPhoto ? 'Uploading...' : 'Add Artifact'}</span>
                  </button>
                </>
              )}
            </div>
            {uploadError && (
              <p className="memory-upload-error" role="alert">{uploadError}</p>
            )}
            <div className="memory-gallery__grid">
              {(life.memories || []).map((memory, index) => {
                const isUploaded = Boolean(memory.imagePath)
                const memorySrc =
                  !isUploaded && (!memory.image || !VALID_ROOM_PATHS.has(memory.image))
                    ? detailBackground
                    : memory.image || detailBackground
                const iconName = getMemoryIcon(memory.caption, life.sceneTheme)

                return (
                  <figure
                    className={`memory-thumb${isUploaded ? '' : ` memory-thumb--themed memory-thumb--focal-${index % 4}`}`}
                    key={`${memory.caption}-${index}`}
                  >
                    <img src={memorySrc} alt={memory.caption} loading="lazy" />
                    {!isUploaded && (
                      <span className="memory-thumb__badge" aria-hidden="true">
                        <Icon name={iconName} size={12} />
                        <small>0{index + 1}</small>
                      </span>
                    )}
                    <figcaption>{memory.caption}</figcaption>
                  </figure>
                )
              })}
            </div>
          </div>

          <button className="detail-continue" type="button" onClick={onContinue}>
            <span>Present Possibilities</span>
            <Icon name="arrow-right" size={15} />
          </button>
        </div>

        <aside className={`reflection-panel reflection-panel--${effectiveTab}`}>
          <div className="reflection-tabs" role="tablist" aria-label="Alternate life reflections">
            {visibleTabs.map((tab) => (
              <button
                aria-label={tab.id === 'memory' ? 'Memory Collection' : undefined}
                aria-selected={effectiveTab === tab.id}
                className={effectiveTab === tab.id ? 'is-active' : ''}
                key={tab.id}
                role="tab"
                type="button"
                onClick={() => {
                  if (tab.id === 'memory' && life?.dbId) {
                    setLoadingMemories(true)
                    setMemoryError('')
                  }
                  onTabChange(tab.id)
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {effectiveTab === 'letter' && (
            <div className="letter-panel" role="tabpanel">
              {personalizedLetter.salutation && (
                <p className="letter-panel__salutation">{personalizedLetter.salutation}</p>
              )}
              <p className="letter-panel__body">{personalizedLetter.body}</p>
              {personalizedLetter.closing && (
                <p className="letter-panel__closing">{personalizedLetter.closing}</p>
              )}
              <span className="letter-panel__signature">
                {personalizedLetter.signature}
              </span>
            </div>
          )}

          {effectiveTab === 'chat' && !isSharedView && (
            <div className="chat-panel" role="tabpanel">
              <header className="chat-panel__intro">
                <span className="chat-panel__avatar" aria-hidden="true"><BrandMark compact /></span>
                <strong className="chat-panel__title">Conversation with {life.title}</strong>
                <span className="chat-panel__status" aria-live="polite">
                  <i className={sendingChat ? 'is-saving' : ''} aria-hidden="true" />
                  <span>{sendingChat ? 'Saving…' : life.dbId ? 'Saved' : 'Live'}</span>
                </span>
              </header>

              <div className="chat-messages" role="log" aria-live="polite" aria-label={`Messages with ${life.title}`}>
                {loadingChat && messages.length === 0 ? (
                  <p className="chat-status">Loading conversation...</p>
                ) : messages.length === 0 && !sendingChat ? (
                  <div className="chat-empty">
                    <div className="chat-empty__halo" aria-hidden="true">
                      <BrandMark compact />
                    </div>
                    <p className="chat-empty__greeting">{chatStarter.greeting}</p>
                    <div className="chat-starter-grid">
                      {chatStarter.prompts.map((starter) => (
                        <button
                          key={starter.text}
                          type="button"
                          className="chat-starter-card"
                          onClick={() => submitChatMessage(starter.text)}
                        >
                          <Icon name={starter.icon} size={14} />
                          <span>{starter.text}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((item, index) => {
                    const prev = messages[index - 1]
                    const isSamePrev = prev?.from === item.from
                    const isOther = item.from !== 'you'
                    const msgKey = item.id || `${item.from}-${index}`
                    const timeLabel = formatMessageTime(item.createdAt)
                    const showAvatar = isOther && !isSamePrev

                    return (
                      <div
                        className={`chat-msg-row chat-msg-row--${item.from}${isSamePrev ? ' is-grouped' : ' is-turn-start'}`}
                        key={msgKey}
                      >
                        {isOther && (
                          showAvatar ? (
                            <span className="chat-msg-badge" aria-hidden="true"><BrandMark compact /></span>
                          ) : (
                            <span className="chat-msg-badge-spacer" aria-hidden="true" />
                          )
                        )}
                        <div className={`chat-bubble chat-bubble--${item.from}`}>
                          <p className="chat-bubble__text">{item.text}</p>
                          {(timeLabel || isOther) && (
                            <div className="chat-bubble__meta">
                              {timeLabel ? <time className="chat-bubble__time">{timeLabel}</time> : <span />}
                              {isOther && (
                                <button
                                  type="button"
                                  className={`chat-copy-btn${copiedKey === msgKey ? ' is-copied' : ''}`}
                                  aria-label={copiedKey === msgKey ? 'Copied reply' : 'Copy reply'}
                                  onClick={() => handleCopyMessage(item.text, msgKey)}
                                >
                                  <Icon name={copiedKey === msgKey ? 'check' : 'copy'} size={12} />
                                  {copiedKey === msgKey && <span>Copied</span>}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}

                {sendingChat && (
                  <div className="chat-msg-row chat-msg-row--other-you is-turn-start">
                    <span className="chat-msg-badge" aria-hidden="true"><BrandMark compact /></span>
                    <div className="chat-bubble chat-bubble--other-you chat-bubble--thinking">
                      <span className="chat-thinking-dots" role="status" aria-label={`${life.title} is reflecting`}>
                        <i aria-hidden="true" />
                        <i aria-hidden="true" />
                        <i aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                )}
                <span ref={chatEndRef} aria-hidden="true" />
              </div>

              {chatError && (
                <div className="chat-error-bar" role="alert">
                  <span>{chatError}</span>
                  {failedPrompt && (
                    <button
                      type="button"
                      className="chat-retry-btn"
                      onClick={() => submitChatMessage(failedPrompt)}
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              <form className="chat-compose" onSubmit={sendMessage}>
                <textarea
                  ref={composerRef}
                  rows={1}
                  aria-label={`Message ${life.title}`}
                  onChange={(event) => {
                    setMessage(event.target.value)
                    if (chatError) setChatError('')
                  }}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={`Ask ${life.title} anything...`}
                  value={message}
                  disabled={sendingChat}
                />
                <button
                  aria-label="Send message"
                  type="submit"
                  className="chat-send-btn"
                  disabled={sendingChat || !message.trim()}
                >
                  <Icon name="arrow-up" size={16} />
                </button>
              </form>
            </div>
          )}

          {effectiveTab === 'whatif' && !isSharedView && (
            <WhatIfPanel
              key={`${life.dbId || life.id}-${initialWhatIfEvent?.id || 'default'}`}
              life={life}
              museumId={museumId}
              museumStory={museumStory}
              language={language}
              isAuthenticated={isAuthenticated}
              initialEvent={initialWhatIfEvent}
              onCreateBranch={onCreateWhatIfBranch}
              onTimelineUpdated={onTimelineUpdated}
            />
          )}

          {effectiveTab === 'goals' && (
            <div className="goals-panel" role="tabpanel">
              <span className="letter-panel__date">MILESTONES ALONG THE WAY</span>
              <p className="goals-panel__intro">Not a checklist. Just a few moments this life held close.</p>
              <div className="goal-list">
                {(life.goals || []).map((goal) => (
                  <div className={`goal-item${goal.complete ? ' is-complete' : ''}`} key={goal.title}>
                    <span className="goal-item__check"><Icon name={goal.complete ? 'check' : 'sparkle'} size={14} /></span>
                    <span className="goal-item__text"><strong>{goal.title}</strong><small>{goal.year}</small></span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {effectiveTab === 'memory' && !isSharedView && (
            <div className="memory-collection-panel" role="tabpanel">
              <div className="memory-collection-heading">
                <div>
                  <span className="letter-panel__date">KEPT BETWEEN CONVERSATIONS</span>
                  <h2>Memory Collection</h2>
                  <p>Things you’ve shared that {life.title} can recall when they’re relevant.</p>
                </div>
                {personaMemories.length > 0 && (
                  <button
                    type="button"
                    className="memory-clear-btn"
                    disabled={Boolean(memoryAction)}
                    onClick={handleClearMemories}
                  >
                    {memoryAction === '__clear__' ? 'Clearing…' : 'Clear all'}
                  </button>
                )}
              </div>

              {life.dbId && (
                <form className="memory-search-form" onSubmit={handleSearchMemories}>
                  <input
                    type="search"
                    aria-label="Search memories semantically"
                    placeholder="Search memories by topic or phrase…"
                    value={memoryQuery}
                    onChange={(event) => setMemoryQuery(event.target.value)}
                  />
                  <button type="submit" disabled={searchingMemories}>
                    {searchingMemories ? 'Searching…' : 'Search'}
                  </button>
                  {memoryQuery && (
                    <button
                      type="button"
                      className="memory-search-clear"
                      onClick={handleClearMemorySearch}
                    >
                      Clear
                    </button>
                  )}
                </form>
              )}

              {memoryError && <p className="memory-collection-error" role="alert">{memoryError}</p>}
              {!life.dbId ? (
                <p className="memory-collection-empty">Memory Collection is available for saved alternate lives.</p>
              ) : loadingMemories || searchingMemories ? (
                <p className="memory-collection-empty">
                  {searchingMemories ? 'Searching memories…' : 'Loading memories…'}
                </p>
              ) : personaMemories.length === 0 ? (
                <p className="memory-collection-empty">
                  {memoryQuery
                    ? 'No matching memories found for that query.'
                    : 'As you talk, important preferences, goals, and experiences can be remembered here. Small talk is left in the conversation.'}
                </p>
              ) : (
                <>
                  <label className="memory-filter">
                    Browse category
                    <select value={memoryFilter} onChange={(event) => setMemoryFilter(event.target.value)}>
                      <option value="all">All memories</option>
                      {memoryCategories.map((category) => (
                        <option value={category} key={category}>
                          {category.replaceAll('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="memory-collection-list">
                    {visibleMemories.map((item) => {
                      const wasRecalled =
                        item.lastAccessedAt && item.createdAt && item.lastAccessedAt !== item.createdAt
                      return (
                        <article className="memory-entry" key={item.memoryId}>
                          <div className="memory-entry__top">
                            <span>{item.category?.replaceAll('_', ' ') || 'memory'}</span>
                            <time>{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ''}</time>
                          </div>
                          <p>{item.content}</p>
                          {wasRecalled && (
                            <small className="memory-entry__recalled">
                              Recalled in a conversation · {new Date(item.lastAccessedAt).toLocaleDateString()}
                            </small>
                          )}
                          <button
                            type="button"
                            className="memory-entry__delete"
                            disabled={Boolean(memoryAction)}
                            onClick={() => handleDeleteMemory(item.memoryId)}
                          >
                            {memoryAction === item.memoryId ? 'Removing…' : 'Forget this'}
                          </button>
                        </article>
                      )
                    })}
                    {visibleMemories.length === 0 && (
                      <p className="memory-collection-empty">No memories in this category.</p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}

export default DetailScreen
