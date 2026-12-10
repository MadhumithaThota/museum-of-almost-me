import { useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import ScreenHeader from '../components/ScreenHeader.jsx'

const tabs = [
  { id: 'letter', label: 'Letter', icon: 'mail' },
  { id: 'chat', label: 'Chat', icon: 'message' },
  { id: 'goals', label: 'Goals', icon: 'trophy' },
]

function DetailScreen({ life, activeTab, onTabChange, onBack, onContinue }) {
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])

  const sendMessage = (event) => {
    event.preventDefault()
    const trimmed = message.trim()
    if (!trimmed) return

    setMessages((current) => [
      ...current,
      { from: 'you', text: trimmed },
      {
        from: 'other-you',
        text: 'I’m glad you asked. This is a little imagined conversation, not an AI chat — but maybe it can help you hear your own answer.',
      },
    ])
    setMessage('')
  }

  return (
    <section className="detail-screen">
      <div className="detail-backdrop" style={{ backgroundImage: `url("${life.image}")` }} aria-hidden="true" />
      <ScreenHeader onBack={onBack} backLabel="All alternate lives" eyebrow="EXHIBIT 01 · AN ALMOST YOU" />
      <div className="detail-layout">
        <div className="detail-story">
          <span className="eyebrow detail-story__eyebrow">
            <span className="eyebrow__line" /> A LIFE IN ANOTHER LIGHT
          </span>
          <h1>{life.title}</h1>
          <p className="detail-story__subtitle">{life.subtitle}</p>
          <p className="detail-story__bio">{life.bio}</p>
          <div className="detail-story__meta">
            <span><Icon name="compass" size={15} /> {life.location}</span>
            <span><Icon name="clock" size={15} /> {life.year}</span>
          </div>

          <div className="memory-gallery">
            <div className="memory-gallery__heading">
              <span className="eyebrow">FRAGMENTS FROM THIS LIFE</span>
              <span>01 — 04</span>
            </div>
            <div className="memory-gallery__grid">
              {life.memories.map((memory, index) => (
                <figure className="memory-thumb" key={memory.caption}>
                  <img src={memory.image} alt={memory.caption} loading="lazy" />
                  <figcaption><span>0{index + 1}</span> {memory.caption}</figcaption>
                </figure>
              ))}
            </div>
          </div>
          <button className="detail-continue" type="button" onClick={onContinue}>
            Carry a little of this with you <Icon name="arrow-right" size={17} />
          </button>
        </div>

        <aside className={`reflection-panel reflection-panel--${activeTab}`}>
          <div className="reflection-panel__heading">
            <BrandMark compact />
            <span>AN ENCOUNTER WITH YOU</span>
          </div>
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
                <Icon name={tab.icon} size={15} />
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'letter' && (
            <div className="letter-panel" role="tabpanel">
              <span className="letter-panel__date">A LETTER, FROM ANOTHER LIFE</span>
              <p className="letter-panel__salutation">Dear you,</p>
              <p>{life.letter}</p>
              <span className="letter-panel__signature">With all the lives I could have lived,<br /><em>you</em></span>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="chat-panel" role="tabpanel">
              <div className="chat-panel__intro">
                <span className="chat-panel__avatar"><BrandMark compact /></span>
                <div><strong>A quieter kind of conversation</strong><span>Imagined, just for this visit</span></div>
              </div>
              <div className="chat-messages" aria-live="polite">
                <p className="chat-bubble chat-bubble--other">What would you like to ask the version of you who took this road?</p>
                {messages.map((item, index) => (
                  <p className={`chat-bubble chat-bubble--${item.from}`} key={`${item.from}-${index}`}>{item.text}</p>
                ))}
              </div>
              <form className="chat-compose" onSubmit={sendMessage}>
                <input
                  aria-label="Write a question"
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Ask a gentle what-if..."
                  value={message}
                />
                <button aria-label="Send message" type="submit"><Icon name="send" size={17} /></button>
              </form>
              <span className="chat-panel__disclaimer">A reflection prompt — no AI is connected.</span>
            </div>
          )}

          {activeTab === 'goals' && (
            <div className="goals-panel" role="tabpanel">
              <span className="letter-panel__date">MILESTONES ALONG THE WAY</span>
              <p className="goals-panel__intro">Not a checklist. Just a few moments this life held close.</p>
              <div className="goal-list">
                {life.goals.map((goal) => (
                  <div className={`goal-item${goal.complete ? ' is-complete' : ''}`} key={goal.title}>
                    <span className="goal-item__check"><Icon name={goal.complete ? 'check' : 'sparkle'} size={14} /></span>
                    <span className="goal-item__text"><strong>{goal.title}</strong><small>{goal.year}</small></span>
                  </div>
                ))}
              </div>
              <p className="goals-panel__note">Some dreams wait patiently for their moment.</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}

export default DetailScreen
