import { useEffect, useRef, useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { generateAndSaveLifeTimeline, formatMuseumError } from '../services/museumApi.js'

const categories = [
  ['ALL', 'All'],
  ['TURNING_POINTS', 'Turning Points'],
  ['EDUCATION', 'Education'],
  ['CAREER', 'Career'],
  ['ACHIEVEMENT', 'Achievements'],
  ['CHALLENGE', 'Challenges'],
  ['RELATIONSHIP', 'Relationships'],
  ['DECISION', 'Decisions'],
  ['PERSONAL_GROWTH', 'Personal Growth'],
]

const categoryLabels = {
  EDUCATION: 'Education',
  CAREER: 'Career',
  ACHIEVEMENT: 'Achievement',
  CHALLENGE: 'Challenge',
  RELATIONSHIP: 'Relationship',
  DECISION: 'Decision',
  PERSONAL_GROWTH: 'Personal Growth',
}

const categoryIcons = {
  EDUCATION: 'book',
  CAREER: 'film',
  ACHIEVEMENT: 'trophy',
  CHALLENGE: 'compass',
  RELATIONSHIP: 'message',
  DECISION: 'butterfly',
  PERSONAL_GROWTH: 'sparkle',
}

const EMPTY_EVENTS = []

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
}

function formatEventMetadata(event) {
  const parts = []
  const rawYear = String(event?.year ?? '').trim()
  if (rawYear) {
    const cleanYear = rawYear.replace(/^around\s+/i, '').replace(/^~+/, '').trim()
    if (cleanYear) parts.push(`~${cleanYear}`)
  }
  if (Number.isFinite(event?.approximateAge)) parts.push(`Age ${event.approximateAge}`)
  const location = String(event?.location ?? '').trim()
  if (location) parts.push(location)
  return parts.join(' · ') || 'A moment along the way'
}

function getEventYearLabel(event) {
  const yearMatch = String(event?.year ?? '').match(/\b(19|20)\d{2}\b/)
  if (yearMatch) return yearMatch[0]
  if (event?.year) return String(event.year)
  return Number.isFinite(event?.approximateAge) ? `Age ${event.approximateAge}` : 'Chapter'
}

function getEventAgeLabel(event) {
  if (event?.year && Number.isFinite(event?.approximateAge)) {
    return `Age ${event.approximateAge}`
  }
  return ''
}

function getEventDecade(event) {
  const yearMatch = String(event?.year ?? '').match(/\b(19|20)\d{2}\b/)
  if (!yearMatch) return ''
  const decade = Math.floor(Number(yearMatch[0]) / 10) * 10
  return `THE ${decade}s`
}

function getTimelineYearBounds(events) {
  const years = events
    .map((event) => {
      const match = String(event?.year ?? '').match(/\b(19|20)\d{2}\b/)
      return match ? Number(match[0]) : null
    })
    .filter((year) => Number.isFinite(year))
  if (!years.length) return null
  const startYear = Math.min(...years)
  const endYear = Math.max(...years)
  return {
    startYear,
    endYear,
    span: endYear - startYear + 1,
  }
}

function formatCategoryBadge(category) {
  if (!category) return 'Moment'
  return categoryLabels[category] || category.replaceAll('_', ' ')
}

function buildTimelineEntries(visibleEvents) {
  let prevDecade = ''
  return visibleEvents.map((event) => {
    const decade = getEventDecade(event)
    const showEraDivider = Boolean(decade && decade !== prevDecade)
    if (decade) prevDecade = decade
    return { event, decade, showEraDivider }
  })
}

function LifeTimelineScreen({
  lives,
  initialLifeId,
  isAuthenticated,
  isSharedView = false,
  onBack,
  onTimelineUpdated,
  timelineRequestsRef,
  inFlightTimelineIdsRef,
  onOpenLife,
  onExploreBranch,
  onStartWhatIf,
}) {
  const [cachedTimeline, setCachedTimeline] = useState(null)
  const [filter, setFilter] = useState('ALL')
  const [selectedEventId, setSelectedEventId] = useState('')
  const [loadingLifeId, setLoadingLifeId] = useState('')
  const [errorState, setErrorState] = useState(null)
  const [retryToken, setRetryToken] = useState(0)
  const [reviewOpen, setReviewOpen] = useState(false)

  const reviewRef = useRef(null)
  const detailPanelRef = useRef(null)

  const life = lives.find((item) => item.id === initialLifeId) || lives[0]

  useEffect(() => {
    let cancelled = false
    if (!life || isSharedView) return undefined
    if (Array.isArray(life.timeline?.events) && life.timeline.events.length > 0) return undefined
    if (cachedTimeline?.lifeId === life.id) return undefined
    const requestId = life.dbId || life.id
    let request = timelineRequestsRef?.current?.get(requestId)
    if (!request) {
      if (inFlightTimelineIdsRef?.current?.has(requestId)) return undefined
      inFlightTimelineIdsRef?.current?.add(requestId)
      request = generateAndSaveLifeTimeline({ life, isAuthenticated })
      timelineRequestsRef?.current?.set(requestId, request)
      request.finally(() => {
        if (timelineRequestsRef?.current?.get(requestId) === request) timelineRequestsRef.current.delete(requestId)
        inFlightTimelineIdsRef?.current?.delete(requestId)
      }).catch(() => {})
    }
    Promise.resolve().then(() => {
      if (!cancelled) {
        setLoadingLifeId(life.id)
        setErrorState(null)
      }
    })
    request
      .then((result) => {
        if (cancelled || !result) return
        setCachedTimeline({ lifeId: life.id, data: result })
        onTimelineUpdated(requestId, result)
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorState({
            lifeId: life.id,
            message: formatMuseumError(err, 'Unable to build this life timeline. Please try again.'),
          })
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingLifeId((current) => (current === life.id ? '' : current))
        }
      })
    return () => {
      cancelled = true
    }
  }, [life, isAuthenticated, isSharedView, onTimelineUpdated, retryToken, cachedTimeline, timelineRequestsRef, inFlightTimelineIdsRef])

  useEffect(() => {
    if (!reviewOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setReviewOpen(false)
    }
    const handlePointerDown = (event) => {
      if (reviewRef.current && !reviewRef.current.contains(event.target)) {
        setReviewOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('pointerdown', handlePointerDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [reviewOpen])

  const timeline =
    life?.timeline?.events?.length > 0
      ? life.timeline
      : cachedTimeline?.lifeId === life?.id
        ? cachedTimeline.data
        : null
  const events = timeline?.events || EMPTY_EVENTS

  const decisionsCount = events.filter((event) => event.turningPoint || event.category === 'DECISION').length
  const yearBounds = getTimelineYearBounds(events)

  const filterPills = categories
    .map(([code, label]) => {
      if (code === 'ALL') return [code, label, events.length]
      if (code === 'TURNING_POINTS') return [code, label, decisionsCount]
      const count = events.filter((event) => event.category === code).length
      return [code, label, count]
    })
    .filter(([code, , count]) => code === 'ALL' || count > 0)

  const activeFilter = filterPills.some(([code]) => code === filter) ? filter : 'ALL'

  const visibleEvents =
    activeFilter === 'ALL'
      ? events
      : activeFilter === 'TURNING_POINTS'
        ? events.filter((event) => event.turningPoint || event.category === 'DECISION')
        : events.filter((event) => event.category === activeFilter)

  const selectedEvent =
    visibleEvents.find((event) => event.id === selectedEventId) ||
    events.find((event) => event.id === selectedEventId) ||
    visibleEvents[0]

  const loading = loadingLifeId === life?.id
  const error = errorState?.lifeId === life?.id ? errorState.message : ''

  const scrollCardIntoView = (targetId) => {
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth'
    window.setTimeout(() => {
      document.getElementById(`life-event-${targetId}`)?.scrollIntoView({ behavior, block: 'center' })
    }, 30)
  }

  const handleSelectEvent = (eventId) => {
    setSelectedEventId(eventId)
    if (typeof window !== 'undefined' && window.innerWidth < 960) {
      const behavior = prefersReducedMotion() ? 'auto' : 'smooth'
      window.setTimeout(() => {
        detailPanelRef.current?.scrollIntoView({ behavior, block: 'start' })
      }, 40)
    }
  }

  const jumpToTurningPoint = () => {
    const moment = events.find((event) => event.turningPoint || event.category === 'DECISION')
    if (!moment) return
    setFilter('ALL')
    setSelectedEventId(moment.id)
    scrollCardIntoView(moment.id)
  }

  const selectedMemory = selectedEvent?.memoryId?.match(/^memory-(\d+)$/)
  const memoryCaption = selectedMemory ? life?.memories?.[Number(selectedMemory[1]) - 1]?.caption : ''
  const importanceScore = Math.max(1, Math.min(5, Math.round(Number(selectedEvent?.importanceScore) || 3)))
  const timelineEntries = buildTimelineEntries(visibleEvents)

  return (
    <section className="life-timeline-screen">
      <img
        className="life-timeline-backdrop"
        src="/backgrounds/07-life-timeline.webp"
        alt=""
        aria-hidden="true"
      />
      <div className="life-timeline-scrim" aria-hidden="true" />

      <header className="life-timeline-topbar">
        <button className="circle-icon-btn" type="button" onClick={onBack} aria-label="Go back">
          <Icon name="arrow-left" size={15} />
        </button>
        <BrandMark />
      </header>

      <main className="life-timeline-main">
        <div className="life-timeline-hero">
          <div className="life-timeline-intro">
            <span className="life-timeline-eyebrow">A LIFE, IN MOMENTS</span>
            <h1>{life?.title || 'Alternate Life'}</h1>
            <p>
              {life?.tagline || 'Small beginnings, hard choices, and bright moments along this imagined path.'}
            </p>
          </div>
        </div>

        {(events.length > 0 || timeline?.review) && (
          <div className="life-timeline-summary-row">
            {events.length > 0 && (
              <p className="life-timeline-summary" aria-label="Timeline summary">
                <span>{events.length} {events.length === 1 ? 'moment' : 'moments'}</span>
                {yearBounds && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="life-timeline-summary__years">
                      {yearBounds.startYear === yearBounds.endYear
                        ? yearBounds.startYear
                        : `${yearBounds.startYear}–${yearBounds.endYear}`}
                    </span>
                    {yearBounds.endYear > yearBounds.startYear && ` (${yearBounds.span} yrs)`}
                  </>
                )}
                {decisionsCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{decisionsCount} {decisionsCount === 1 ? 'turning point' : 'turning points'}</span>
                  </>
                )}
              </p>
            )}

            {timeline?.review && (
              <div className="life-timeline-curator" ref={reviewRef}>
                <button
                  type="button"
                  className={`life-timeline-curator__pill life-timeline-curator__pill--${timeline.review.status.toLowerCase()}${reviewOpen ? ' is-open' : ''}`}
                  aria-expanded={reviewOpen}
                  aria-controls="life-timeline-curator-popover"
                  onClick={() => setReviewOpen((open) => !open)}
                >
                  <span className="life-timeline-curator__dot" aria-hidden="true" />
                  <span>
                    {timeline.review.status === 'UNAVAILABLE'
                      ? 'Curator review · unavailable'
                      : timeline.review.status === 'CHECKED'
                        ? 'Chronology checked'
                        : `Curator review · ${timeline.review.score}/100`}
                  </span>
                  <Icon name="chevron-down" size={14} />
                </button>

                {reviewOpen && (
                  <div
                    id="life-timeline-curator-popover"
                    className="life-timeline-curator__popover"
                    role="dialog"
                    aria-label="Curator chronology review"
                  >
                    <div className="life-timeline-curator__popover-head">
                      <strong>
                        {timeline.review.status === 'UNAVAILABLE'
                          ? 'Chronology check unavailable'
                          : timeline.review.status === 'CHECKED'
                            ? 'Chronology check'
                            : `Chronology review · ${timeline.review.score}/100 · ${timeline.review.status.toLowerCase()}`}
                      </strong>
                      <button
                        type="button"
                        onClick={() => setReviewOpen(false)}
                        aria-label="Close curator review"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                    {timeline.review.issues?.length ? (
                      <ul className="life-timeline-curator__issues">
                        {timeline.review.issues.map((issue, idx) => (
                          <li key={idx}>{issue}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>{timeline.review.status === 'CHECKED' ? 'Moments are arranged using the available ages and years.' : 'All life milestones align coherently across ages, years, and turning points.'}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="life-timeline-tools">
          <div className="life-timeline-pills" role="tablist" aria-label="Filter moments by category">
            {filterPills.map(([code, label, count]) => {
              const selected = activeFilter === code
              return (
                <button
                  key={code}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`life-timeline-pill${selected ? ' is-active' : ''}`}
                  onClick={() => setFilter(code)}
                >
                  <span>{label}</span>
                  <small>{count}</small>
                </button>
              )
            })}
          </div>

          {decisionsCount > 0 && (
            <button
              type="button"
              className="life-timeline-jump-btn"
              onClick={jumpToTurningPoint}
            >
              <Icon name="sparkle" size={14} />
              <span>Jump to a turning point</span>
            </button>
          )}
        </div>

        {error && (
          <div className="life-timeline-error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setRetryToken((current) => current + 1)}>
              Try again
            </button>
          </div>
        )}

        {loading && (
          <div className="life-timeline-loading" aria-live="polite">
            <span className="butterfly-spinner" />
            The curator is tracing this life from its first chapters…
          </div>
        )}

        {!loading && !error && events.length === 0 && (
          <div className="life-timeline-empty">
            This life's timeline hasn't been curated yet.
          </div>
        )}

        {!loading && !error && events.length > 0 && (
          <div className="life-timeline-layout">
            <div className="life-timeline-list" aria-label="Chronological life events">
              {timelineEntries.map(({ event, decade, showEraDivider }) => {
                const isSelected = selectedEvent?.id === event.id
                const categoryClass = event.category
                  ? `life-event--${event.category.toLowerCase().replaceAll('_', '-')}`
                  : ''

                return (
                  <div key={event.id} className="life-timeline-entry">
                    {showEraDivider && (
                      <div className="life-timeline-era" aria-hidden="true">
                        <span>{decade}</span>
                      </div>
                    )}
                    <button
                      id={`life-event-${event.id}`}
                      type="button"
                      className={`life-event ${categoryClass}${isSelected ? ' is-selected' : ''}${event.turningPoint ? ' is-turning-point' : ''}`}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => handleSelectEvent(event.id)}
                    >
                      <span className="life-event__time">
                        <strong className="life-event__year">{getEventYearLabel(event)}</strong>
                        {getEventAgeLabel(event) && (
                          <small className="life-event__age">{getEventAgeLabel(event)}</small>
                        )}
                      </span>
                      <span className="life-event__rail" aria-hidden="true">
                        <span className="life-event__dot">
                          <Icon name={categoryIcons[event.category] || 'sparkle'} size={15} />
                        </span>
                        <i />
                      </span>
                      <span className="life-event__card">
                        <span className="life-event__meta">
                          <span className="life-event__category">{formatCategoryBadge(event.category)}</span>
                          {event.turningPoint && (
                            <span className="life-event__tp-badge">Turning Point</span>
                          )}
                        </span>
                        <strong>{event.title}</strong>
                        <span className="life-event__preview">{event.description}</span>
                      </span>
                    </button>
                  </div>
                )
              })}

              {!visibleEvents.length && (
                <p className="life-timeline-empty">No moments in this category yet.</p>
              )}
            </div>

            {selectedEvent && (
              <aside
                key={selectedEvent.id}
                ref={detailPanelRef}
                className="life-event-detail"
                aria-live="polite"
                aria-label="Selected life milestone details"
              >
                <div className="life-event-detail__placard">
                  <span className="life-event-detail__badge">
                    {formatCategoryBadge(selectedEvent.category)}
                    {selectedEvent.turningPoint ? ' · Turning Point' : ''}
                  </span>
                  <h2>{selectedEvent.title}</h2>
                  <p className="life-event-detail__time">{formatEventMetadata(selectedEvent)}</p>
                  <div
                    className="life-event-detail__importance"
                    aria-label={`Curator importance ${importanceScore} out of 5`}
                  >
                    <span className="life-event-detail__importance-label">Curator importance</span>
                    <span className="life-event-detail__diamonds" aria-hidden="true">
                      {[1, 2, 3, 4, 5].map((step) => (
                        <span
                          key={step}
                          className={`life-event-detail__diamond${step <= importanceScore ? ' is-filled' : ''}`}
                        />
                      ))}
                    </span>
                    <span className="life-event-detail__importance-num">{importanceScore}/5</span>
                  </div>
                </div>

                <p className="life-event-detail__description">{selectedEvent.description}</p>

                <div className="life-event-detail__section">
                  <span>WHY IT MATTERED</span>
                  <p>{selectedEvent.whyItMattered || 'This moment became part of the path that followed.'}</p>
                </div>

                {selectedEvent.emotionalSignificance && (
                  <div className="life-event-detail__section">
                    <span>WHAT IT FELT LIKE</span>
                    <blockquote className="life-event-detail__quote">
                      “{selectedEvent.emotionalSignificance}”
                    </blockquote>
                  </div>
                )}

                {memoryCaption && (
                  <div className="life-event-detail__section">
                    <span>CURATED ARTIFACT</span>
                    <button
                      className="life-event-memory"
                      type="button"
                      onClick={() => onOpenLife(life)}
                    >
                      <Icon name="film" size={15} />
                      <span>
                        Related exhibit: <strong>{memoryCaption}</strong>
                      </span>
                      <Icon name="arrow-right" size={14} />
                    </button>
                  </div>
                )}

                {!!selectedEvent.relatedEventIds?.length && (
                  <div className="life-event-detail__section">
                    <span>CONNECTED MOMENTS</span>
                    <div className="life-event-related">
                      {selectedEvent.relatedEventIds.map((relatedId) => {
                        const related = events.find((item) => item.id === relatedId)
                        return related ? (
                          <button
                            key={relatedId}
                            type="button"
                            onClick={() => {
                              setFilter('ALL')
                              setSelectedEventId(relatedId)
                              scrollCardIntoView(relatedId)
                            }}
                          >
                            <span>{related.title}</span>
                            <Icon name="arrow-right" size={13} />
                          </button>
                        ) : null
                      })}
                    </div>
                  </div>
                )}

                {!isSharedView && (
                  <div className="life-event-detail__actions">
                    <button
                      className="life-event-branch"
                      type="button"
                      onClick={() => onExploreBranch(life, selectedEvent)}
                    >
                      <Icon name="butterfly" size={16} />
                      <span>Explore Butterfly branch</span>
                      <Icon name="arrow-right" size={14} />
                    </button>
                    <button
                      className="life-event-whatif"
                      type="button"
                      onClick={() => onStartWhatIf(life, selectedEvent)}
                    >
                      <Icon name="message" size={15} />
                      <span>Ask ‘What If?’ about this choice</span>
                      <Icon name="arrow-right" size={14} />
                    </button>
                  </div>
                )}
              </aside>
            )}
          </div>
        )}
      </main>
    </section>
  )
}

export default LifeTimelineScreen
