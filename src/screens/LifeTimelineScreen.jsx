import { useEffect, useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { generateAndSaveLifeTimeline } from '../services/museumApi.js'

const categories = [
  ['ALL', 'All moments'], ['EDUCATION', 'Education'], ['CAREER', 'Career'],
  ['ACHIEVEMENT', 'Achievements'], ['CHALLENGE', 'Challenges'],
  ['RELATIONSHIP', 'Relationships'], ['DECISION', 'Turning points'],
  ['PERSONAL_GROWTH', 'Personal growth'],
]
const categoryIcons = {
  EDUCATION: 'book', CAREER: 'film', ACHIEVEMENT: 'trophy', CHALLENGE: 'compass',
  RELATIONSHIP: 'message', DECISION: 'butterfly', PERSONAL_GROWTH: 'sparkle',
}
const EMPTY_EVENTS = []

function eventTime(event) {
  const parts = []
  if (Number.isFinite(event.approximateAge)) parts.push(`about age ${event.approximateAge}`)
  if (event.year) parts.push(event.year)
  return parts.join(' · ') || 'A moment along the way'
}

function LifeTimelineScreen({ lives, initialLifeId, museumStory, isAuthenticated, onBack, onTimelineUpdated, onOpenLife, onExploreBranch, onStartWhatIf }) {
  const [lifeId, setLifeId] = useState(initialLifeId || lives[0]?.id || '')
  const [cachedTimeline, setCachedTimeline] = useState(null)
  const [filter, setFilter] = useState('ALL')
  const [selectedEventId, setSelectedEventId] = useState('')
  const [loadingLifeId, setLoadingLifeId] = useState('')
  const [errorState, setErrorState] = useState(null)
  const [retryToken, setRetryToken] = useState(0)
  const life = lives.find((item) => item.id === lifeId) || lives[0]

  useEffect(() => {
    let cancelled = false
    if (!life) return undefined
    if (Array.isArray(life.timeline?.events) && life.timeline.events.length >= 10) return undefined
    if (cachedTimeline?.lifeId === life.id) return undefined
    Promise.resolve().then(() => {
      if (cancelled) return null
      setLoadingLifeId(life.id)
      setErrorState(null)
      return generateAndSaveLifeTimeline({ life, museumStory, isAuthenticated })
    })
      .then((result) => {
        if (cancelled || !result) return
        setCachedTimeline({ lifeId: life.id, data: result })
        onTimelineUpdated(life.id, result)
      })
      .catch((err) => { if (!cancelled) setErrorState({ lifeId: life.id, message: err?.message || 'Unable to build this life timeline.' }) })
      .finally(() => { if (!cancelled) setLoadingLifeId((current) => current === life.id ? '' : current) })
    return () => { cancelled = true }
  }, [life, museumStory, isAuthenticated, onTimelineUpdated, retryToken, cachedTimeline])

  const timeline = life?.timeline?.events?.length >= 10
    ? life.timeline
    : cachedTimeline?.lifeId === life?.id ? cachedTimeline.data : null
  const events = timeline?.events || EMPTY_EVENTS
  const visibleEvents = filter === 'ALL' ? events : events.filter((event) => event.category === filter)
  const selectedEvent = events.find((event) => event.id === selectedEventId) || visibleEvents[0]
  const counts = {
    milestones: events.length,
    achievements: events.filter((event) => event.category === 'ACHIEVEMENT').length,
    challenges: events.filter((event) => event.category === 'CHALLENGE').length,
    decisions: events.filter((event) => event.turningPoint || event.category === 'DECISION').length,
  }
  const loading = loadingLifeId === life?.id
  const error = errorState?.lifeId === life?.id ? errorState.message : ''

  const jumpToTurningPoint = () => {
    const moment = events.find((event) => event.turningPoint || event.category === 'DECISION')
    if (!moment) return
    setFilter('ALL')
    setSelectedEventId(moment.id)
    window.setTimeout(() => document.getElementById(`life-event-${moment.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30)
  }

  const selectedMemory = selectedEvent?.memoryId?.match(/^memory-(\d+)$/)
  const memoryCaption = selectedMemory ? life?.memories?.[Number(selectedMemory[1]) - 1]?.caption : ''

  return (
    <section className="life-timeline-screen">
      <header className="life-timeline-topbar">
        <button className="pill-back-btn" type="button" onClick={onBack}><Icon name="arrow-left" size={15} /><span>Back to the museum</span></button>
        <BrandMark />
        <span className="life-timeline-topbar__note">A LIFE, IN MOMENTS</span>
      </header>
      <main className="life-timeline-main">
        <div className="life-timeline-intro">
          <span className="life-timeline-eyebrow">THE LONG VIEW · ALTERNATE LIVES</span>
          <h1>Every life takes<br /><em>a thousand turns.</em></h1>
          <p>Follow the small beginnings, hard choices, and bright moments that shaped this imagined path.</p>
        </div>
        <nav className="life-timeline-lives" aria-label="Choose an alternate life">
          {lives.map((item) => <button type="button" key={item.id} className={item.id === life?.id ? 'is-active' : ''} aria-pressed={item.id === life?.id} onClick={() => { setLifeId(item.id); setFilter('ALL') }}><span>{item.title}</span><small>{item.tagline}</small></button>)}
        </nav>
        <div className="life-timeline-overview" aria-label="Timeline overview">
          <div><strong>{counts.milestones}</strong><span>Moments</span></div>
          <div><strong>{counts.achievements}</strong><span>Achievements</span></div>
          <div><strong>{counts.challenges}</strong><span>Challenges</span></div>
          <div><strong>{counts.decisions}</strong><span>Turning points</span></div>
        </div>
        {timeline?.review && <p className={`life-timeline-review life-timeline-review--${timeline.review.status.toLowerCase()}`}>
          {timeline.review.status === 'UNAVAILABLE' ? 'Chronology review unavailable.' : `Chronology review · ${timeline.review.score}/100 · ${timeline.review.status.toLowerCase()}`}
          {!!timeline.review.issues?.length && <span> {timeline.review.issues.join(' ')}</span>}
        </p>}
        <div className="life-timeline-tools">
          <label>Browse by category<select value={filter} onChange={(event) => setFilter(event.target.value)}>{categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <button type="button" onClick={jumpToTurningPoint}><Icon name="sparkle" size={15} /> Jump to a turning point</button>
        </div>
        {error && <div className="life-timeline-error" role="alert"><p>{error}</p><button type="button" onClick={() => setRetryToken((current) => current + 1)}>Try again</button></div>}
        {loading && <div className="life-timeline-loading" aria-live="polite"><span className="butterfly-spinner" />The curator is tracing this life from its first chapters…</div>}
        {!loading && !error && events.length > 0 && <div className="life-timeline-layout">
          <div className="life-timeline-list" aria-label="Chronological life events">
            {visibleEvents.map((event) => <button id={`life-event-${event.id}`} className={`life-event${selectedEvent?.id === event.id ? ' is-selected' : ''}${event.turningPoint ? ' is-turning-point' : ''}`} type="button" key={event.id} aria-pressed={selectedEvent?.id === event.id} onClick={() => setSelectedEventId(event.id)}>
              <span className="life-event__rail"><span className="life-event__dot"><Icon name={categoryIcons[event.category] || 'sparkle'} size={15} /></span><i /></span>
              <span className="life-event__card"><small>{eventTime(event)}</small><strong>{event.title}</strong><span className="life-event__meta">{event.category.replaceAll('_', ' ')}{event.turningPoint ? ' · TURNING POINT' : ''}</span><span className="life-event__preview">{event.description}</span></span>
            </button>)}
            {!visibleEvents.length && <p className="life-timeline-empty">No moments in this category yet.</p>}
          </div>
          {selectedEvent && <aside className="life-event-detail" aria-live="polite">
            <span className="life-timeline-eyebrow">{selectedEvent.category.replaceAll('_', ' ')}{selectedEvent.turningPoint ? ' · TURNING POINT' : ''}</span>
            <h2>{selectedEvent.title}</h2>
            <p className="life-event-detail__time">{eventTime(selectedEvent)}{selectedEvent.location ? ` · ${selectedEvent.location}` : ''}</p>
            <p>{selectedEvent.description}</p>
            <span className="life-event-detail__importance">Curator importance · {selectedEvent.importanceScore}/5</span>
            <div><span>WHY IT MATTERED</span><p>{selectedEvent.whyItMattered || 'This moment became part of the path that followed.'}</p></div>
            {selectedEvent.emotionalSignificance && <div><span>WHAT IT FELT LIKE</span><p>{selectedEvent.emotionalSignificance}</p></div>}
            {memoryCaption && <button className="life-event-memory" type="button" onClick={() => onOpenLife(life)}><Icon name="film" size={15} /><span>Related exhibit: <strong>{memoryCaption}</strong></span><Icon name="arrow-right" size={14} /></button>}
            <button className="life-event-whatif" type="button" onClick={() => onStartWhatIf(life, selectedEvent)}><Icon name="message" size={15} /><span>Talk through another choice</span><Icon name="arrow-right" size={14} /></button>
            {!!selectedEvent.relatedEventIds?.length && <div className="life-event-related"><span>CONNECTED MOMENTS</span>{selectedEvent.relatedEventIds.map((relatedId) => { const related = events.find((item) => item.id === relatedId); return related ? <button key={relatedId} type="button" onClick={() => { setFilter('ALL'); setSelectedEventId(relatedId); document.getElementById(`life-event-${relatedId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }}>{related.title}<Icon name="arrow-right" size={13} /></button> : null })}</div>}
            <button className="life-event-branch" type="button" onClick={() => onExploreBranch(life, selectedEvent)}><Icon name="butterfly" size={16} /><span>Explore another choice from this moment</span><Icon name="arrow-right" size={14} /></button>
          </aside>}
        </div>}
      </main>
    </section>
  )
}

export default LifeTimelineScreen
