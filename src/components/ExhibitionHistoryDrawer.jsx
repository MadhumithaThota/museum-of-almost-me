import { useEffect } from 'react'
import Icon from './Icon.jsx'
import { formatHistoryDate } from '../utils/museumHistory.js'

function ExhibitionHistoryDrawer({ open, museums = [], loadingMuseums, chats = [], loadingChats, chatError, exhibitionError, meta = {}, onClose, onOpenMuseum, onOpenChat }) {
  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="history-drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <aside className="history-drawer" role="dialog" aria-modal="true" aria-labelledby="history-drawer-title">
        <header className="history-drawer__header">
          <div><span className="history-drawer__eyebrow">YOUR COLLECTION</span><h2 id="history-drawer-title">Exhibition &amp; chat history</h2></div>
          <button className="circle-icon-btn" type="button" onClick={onClose} aria-label="Close history"><Icon name="close" size={16} /></button>
        </header>
        <div className="history-drawer__section">
          <h3>Exhibitions</h3>
          {exhibitionError && <p className="history-drawer__empty" role="alert">{exhibitionError}</p>}
          {loadingMuseums ? <p className="history-drawer__empty">Loading your exhibitions…</p> : museums.length === 0 ? <p className="history-drawer__empty">Your saved exhibitions will appear here.</p> : museums.map((museum) => {
            const lastOpened = meta[museum.id]?.lastOpenedAt
            const dateLabel = lastOpened ? `Last opened: ${formatHistoryDate(lastOpened)}` : `Created: ${formatHistoryDate(museum.createdAt)}`
            return <button className="history-exhibition" type="button" key={museum.id} onClick={() => onOpenMuseum(museum)}>
              <span className="history-exhibition__top"><strong>{museum.title}</strong>{museum.edition && <small>Edition {museum.edition}</small>}</span>
              <span className="history-exhibition__story">{museum.story}</span>
              <span className="history-exhibition__meta">{museum.pathCount} paths{museum.language && museum.language !== 'en' ? ` · ${museum.language.toUpperCase()}` : ''} · {dateLabel}</span>
            </button>
          })}
        </div>
        <div className="history-drawer__section">
          <h3>Previous Chats</h3>
          {loadingChats ? <p className="history-drawer__empty">Finding your conversations…</p> : chatError ? <p className="history-drawer__empty" role="alert">{chatError}</p> : chats.length === 0 ? <p className="history-drawer__empty">Chats with alternate selves will appear here.</p> : chats.map((chat) => (
            <button className="history-chat" type="button" key={chat.lifeId} onClick={() => onOpenChat(chat)}>
              <strong>{chat.personaTitle}</strong><span>{chat.museumTitle}</span><small>{chat.latestMessage} · {chat.messageCount} messages · Last chatted: {formatHistoryDate(chat.lastChattedAt)}</small>
            </button>
          ))}
        </div>
      </aside>
    </div>
  )
}

export default ExhibitionHistoryDrawer
