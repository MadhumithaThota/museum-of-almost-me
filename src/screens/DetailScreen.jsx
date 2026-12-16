import { useEffect, useRef, useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { formatPersonalizedLetter, resolveLifeBackground } from '../data/alternateLives.js'
import {
  fetchChatHistory,
  sendAlternateSelfMessage,
  uploadExhibitMemory,
} from '../services/museumApi.js'

const tabs = [
  { id: 'letter', label: 'Letter' },
  { id: 'chat', label: 'Chat' },
  { id: 'goals', label: 'Goals' },
]

function DetailScreen({
  life,
  museumId,
  user,
  userGender = '',
  isAuthenticated,
  activeTab,
  onTabChange,
  onBack,
  onContinue,
  onMemoriesUpdated,
}) {
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [loadingChat, setLoadingChat] = useState(() => Boolean(life?.dbId))
  const [sendingChat, setSendingChat] = useState(false)
  const [chatError, setChatError] = useState('')

  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    if (!life?.dbId) return undefined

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
  }, [life?.dbId, isAuthenticated])

  const sendMessage = async (event) => {
    event.preventDefault()
    const trimmed = message.trim()
    if (!trimmed || sendingChat) return

    const optimisticMessage = { from: 'you', text: trimmed }
    const priorHistory = messages

    setChatError('')
    setMessage('')
    setSendingChat(true)
    setMessages((current) => [...current, optimisticMessage])

    try {
      const reply = await sendAlternateSelfMessage({
        life,
        history: priorHistory,
        message: trimmed,
        gender: userGender,
        isAuthenticated,
      })

      setMessages((current) => [...current, { from: 'other-you', text: reply }])
    } catch (err) {
      setChatError(err?.message || 'Could not reach your alternate self right now.')
    } finally {
      setSendingChat(false)
    }
  }

  const handlePhotoSelected = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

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
  const personalizedLetter = formatPersonalizedLetter(life, user)

  return (
    <section className="detail-screen">
      <div
        className="detail-backdrop"
        style={{ backgroundImage: `url("${detailBackground}")` }}
        aria-hidden="true"
      />
      <header className="detail-topbar">
        <button className="pill-back-btn" type="button" onClick={onBack}>
          <Icon name="arrow-left" size={15} />
          <span>Back</span>
        </button>
      </header>

      <div className="detail-layout">
        <div className="detail-story">
          <h1>{life.title}</h1>
          <p className="detail-story__subtitle">{life.subtitle}</p>
          <p className="detail-story__bio">{life.bio}</p>

          <div className="memory-gallery">
            <div className="memory-gallery__header">
              <span className="memory-gallery__label">Key Memories</span>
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
            </div>
            {uploadError && (
              <p className="memory-upload-error" role="alert">{uploadError}</p>
            )}
            <div className="memory-gallery__grid">
              {(life.memories || []).map((memory, index) => (
                <figure className="memory-thumb" key={`${memory.caption}-${index}`}>
                  <img src={memory.image} alt={memory.caption} loading="lazy" />
                  <figcaption>{memory.caption}</figcaption>
                </figure>
              ))}
            </div>
          </div>

          <button className="detail-continue" type="button" onClick={onContinue}>
            <span>Present Possibilities</span>
            <Icon name="arrow-right" size={15} />
          </button>
        </div>

        <aside className={`reflection-panel reflection-panel--${activeTab}`}>
          <div className="reflection-tabs" role="tablist" aria-label="Alternate life reflections">
            {tabs.map((tab) => (
              <button
                aria-selected={activeTab === tab.id}
                className={activeTab === tab.id ? 'is-active' : ''}
                key={tab.id}
                role="tab"
                type="button"
                onClick={() => onTabChange(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'letter' && (
            <div className="letter-panel" role="tabpanel">
              <p className="letter-panel__salutation">{personalizedLetter.salutation}</p>
              <p className="letter-panel__body">{personalizedLetter.body}</p>
              <p className="letter-panel__closing">{personalizedLetter.closing}</p>
              <span className="letter-panel__signature">
                {personalizedLetter.signature}
              </span>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="chat-panel" role="tabpanel">
              <div className="chat-panel__intro">
                <span className="chat-panel__avatar"><BrandMark compact /></span>
                <div>
                  <strong>Conversation with {life.title}</strong>
                  <span>{life.dbId ? 'Powered by Amazon Bedrock · Saved' : 'Live reflection'}</span>
                </div>
              </div>
              <div className="chat-messages" aria-live="polite">
                <p className="chat-bubble chat-bubble--other">
                  What would you like to ask the version of you who took this road?
                </p>
                {loadingChat && (
                  <p className="chat-status">Loading conversation...</p>
                )}
                {messages.map((item, index) => (
                  <p className={`chat-bubble chat-bubble--${item.from}`} key={item.id || `${item.from}-${index}`}>
                    {item.text}
                  </p>
                ))}
                {sendingChat && (
                  <p className="chat-bubble chat-bubble--other chat-bubble--typing">
                    Reflecting...
                  </p>
                )}
              </div>
              {chatError && <p className="chat-error" role="alert">{chatError}</p>}
              <form className="chat-compose" onSubmit={sendMessage}>
                <input
                  aria-label="Write a question"
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Ask your alternate self..."
                  value={message}
                  disabled={sendingChat}
                />
                <button aria-label="Send message" type="submit" disabled={sendingChat || !message.trim()}>
                  <Icon name="send" size={17} />
                </button>
              </form>
            </div>
          )}

          {activeTab === 'goals' && (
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
        </aside>
      </div>
    </section>
  )
}

export default DetailScreen
