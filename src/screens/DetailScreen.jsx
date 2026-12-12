import { useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'

const tabs = [
  { id: 'letter', label: 'Letter' },
  { id: 'chat', label: 'Chat' },
  { id: 'goals', label: 'Goals' },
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
      <div
        className="detail-backdrop"
        style={{ backgroundImage: `url("${life.image || '/backgrounds/05-exhibit-default.webp'}")` }}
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
            <span className="memory-gallery__label">Key Memories</span>
            <div className="memory-gallery__grid">
              {life.memories.map((memory) => (
                <figure className="memory-thumb" key={memory.caption}>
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
              <p className="letter-panel__salutation">Hey, it&apos;s you.</p>
              <p className="letter-panel__body">{life.letter}</p>
              <p className="letter-panel__closing">Dream bigger. Always.</p>
              <span className="letter-panel__signature">
                — Your {life.title.replace('The ', '')} Self ❤️
              </span>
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
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}

export default DetailScreen
