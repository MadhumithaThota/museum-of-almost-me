import { useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { deleteButterflyBranch, generateBranchTimeline, listButterflyBranches, saveButterflyBranch } from '../services/museumApi.js'

const stages = [['moment', 'The Moment'], ['ripple', 'The Ripple'], ['echo', 'The Echo']]

function ButterflyScreen({ life, museumId, museumStory, language = 'en', initialEvent = null, initialBranchId = '', isAuthenticated, onBack }) {
  const [events, setEvents] = useState([])
  const [branches, setBranches] = useState([])
  const [activeBranch, setActiveBranch] = useState(null)
  const [selectedEvent, setSelectedEvent] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [openEvent, setOpenEvent] = useState('')

  useEffect(() => {
    let cancelled = false
    if (!museumId) {
      return () => { cancelled = true }
    }
    listButterflyBranches(museumId, life.dbId || life.id, { isAuthenticated })
      .then(async (saved) => {
        if (cancelled) return
        setBranches(saved)
        const requestedBranch = initialBranchId ? saved.find((item) => item.id === initialBranchId) : null
        if (requestedBranch) {
          setActiveBranch(requestedBranch)
          setEvents(requestedBranch.event?.timeline || [])
        } else if (initialEvent) {
          const timeline = await generateBranchTimeline({
            life,
            museumStory,
            language,
            currentEvent: initialEvent,
            currentDecision: 'Explore a different choice from this moment',
            priorEvents: life.timeline?.events || [],
            isAuthenticated,
          })
          if (!cancelled) setEvents(timeline)
        } else if (!saved.length) {
          setBusy(true)
          const first = { id: 'origin', title: 'The path begins', age: life.year || 'The beginning', description: life.bio, originalDecision: 'The choice that shaped this alternate life' }
          const timeline = await generateBranchTimeline({ life, museumStory, language, currentEvent: first, currentDecision: 'Continue along the established path', isAuthenticated })
          if (!cancelled) setEvents(timeline)
        } else {
          setEvents(saved.find((item) => !item.parentId)?.event?.originalTimeline || [])
        }
      })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Unable to load this timeline.') })
      .finally(() => { if (!cancelled) setBusy(false) })
    return () => { cancelled = true }
  }, [life, museumStory, language, museumId, isAuthenticated, initialEvent, initialBranchId])

  const visibleEvents = useMemo(() => activeBranch?.event?.timeline || events, [activeBranch, events])
  const loading = Boolean(museumId) && busy
  const displayedError = error || (!museumId ? 'Save a generated exhibition to your account before creating timeline branches.' : '')

  const chooseDecision = async (event, choice) => {
    setBusy(true)
    setError('')
    setSelectedEvent(event.id)
    try {
      const timeline = await generateBranchTimeline({
        life,
        museumStory,
        language,
        currentEvent: event,
        currentDecision: choice,
        priorEvents: visibleEvents,
        isAuthenticated,
      })
      const saved = await saveButterflyBranch({
        museumId,
        alternateLifeId: life.dbId || life.id,
        parentId: activeBranch?.id,
        eventId: event.id,
        decision: choice.title,
        event: { ...event, timeline, originalTimeline: activeBranch ? undefined : visibleEvents },
        consequences: choice.consequences,
      }, { isAuthenticated })
      setBranches((items) => [...items, saved])
      setActiveBranch(saved)
      setEvents(timeline)
      setOpenEvent('')
    } catch (err) {
      setError(err?.message || 'Could not create this branch. Please try again.')
    } finally {
      setBusy(false)
      setSelectedEvent('')
    }
  }

  const removeBranch = async (branch) => {
    setError('')
    try {
      await deleteButterflyBranch(branch.id, { isAuthenticated })
      const nextBranches = branches.filter((item) => item.id !== branch.id)
      setBranches(nextBranches)
      if (activeBranch?.id === branch.id) {
        setActiveBranch(null)
        const restoredTimeline =
          nextBranches.find((item) => item.event?.originalTimeline?.length)?.event?.originalTimeline ||
          branch.event?.originalTimeline ||
          []
        setEvents(restoredTimeline)
      }
    } catch (err) { setError(err?.message || 'Could not delete this branch.') }
  }

  return (
    <section className="butterfly-screen">
      <img className="butterfly-backdrop" src="/backgrounds/04-gallery-hall.webp" alt="" aria-hidden="true" />
      <div className="butterfly-screen__scrim" aria-hidden="true" />
      <header className="butterfly-topbar">
        <button className="circle-icon-btn" type="button" onClick={onBack} aria-label="Go back"><Icon name="arrow-left" size={15} /></button>
        <span className="butterfly-mark">MUSEUM OF ALMOST ME <i>·</i> LIFE IN BRANCHES</span>
      </header>
      <main className="butterfly-content">
        <div className="butterfly-heading"><span className="butterfly-eyebrow">{initialEvent ? 'HYPOTHETICAL BRANCH' : 'AN ALTERNATE LIFE'} · {life.title}</span><div className="butterfly-heading__title"><span className="butterfly-heading__icon"><Icon name="butterfly" size={26} /></span><div><h1>The Butterfly Effect</h1><p className="butterfly-heading__tagline">One choice can open another world.</p></div></div><p>{initialEvent ? `Starting from “${initialEvent.title}.” This possible outcome is kept separate from the established life timeline.` : 'Explore this imagined life as a branching story. Every path is a possibility, never a prediction.'}</p></div>
        {initialEvent && <aside className="butterfly-origin"><span>BRANCHING FROM THE LIFE TIMELINE</span><strong>{initialEvent.title}</strong><p>{initialEvent.description}</p><small>The saved life journey remains unchanged while you explore this possibility.</small></aside>}
        <div className="butterfly-controls">
          <button type="button" className={!activeBranch ? 'is-active' : ''} onClick={() => { setActiveBranch(null); setEvents(branches.find((item) => item.event?.originalTimeline?.length)?.event?.originalTimeline || events) }}>Original timeline</button>
          {branches.map((branch) => <button type="button" className={activeBranch?.id === branch.id ? 'is-active' : ''} key={branch.id} onClick={() => { setActiveBranch(branch); setEvents(branch.event?.timeline || []) }}>{branch.decision}</button>)}
        </div>
        {loading && visibleEvents.length > 0 && <p className="butterfly-progress" aria-live="polite"><span className="butterfly-spinner" />The curator is tracing what might follow...</p>}
        {displayedError && <p className="butterfly-error" role="alert">{displayedError}</p>}
        {loading && !visibleEvents.length ? <div className="butterfly-loading"><span className="butterfly-spinner" />Tracing a possible timeline...</div> : null}
        {!loading && !visibleEvents.length && !displayedError && <p className="butterfly-loading">No events are available for this alternate life yet.</p>}
        <div className="butterfly-tree">
          {visibleEvents.map((event, index) => <article className={`butterfly-event${openEvent === event.id ? ' is-open' : ''}`} key={`${activeBranch?.id || 'root'}-${event.id}`}>
            <div className="butterfly-rail"><span>{String(index + 1).padStart(2, '0')}</span><i /></div>
            <button type="button" className="butterfly-event-card" onClick={() => { setOpenEvent(openEvent === event.id ? '' : event.id); setSelectedEvent(event.id) }} aria-expanded={openEvent === event.id}>
              <span className="butterfly-event-card__age">{event.age}</span><strong>{event.title}</strong><p>{event.description}</p><small>{openEvent === event.id ? 'Close event' : 'Explore this moment'} <Icon name="arrow-right" size={13} /></small>
            </button>
            {openEvent === event.id && <div className="butterfly-decisions"><div className="butterfly-original"><span>THE PATH TAKEN</span><strong>{event.originalDecision}</strong></div><p className="butterfly-prompt">What if you had made a different decision?</p>
              {(event.alternatives || []).map((choice) => <section className="butterfly-choice" key={choice.id}><button type="button" disabled={busy} onClick={() => chooseDecision(event, choice)}><span><strong>{choice.title}</strong><small>{choice.description}</small></span><Icon name={selectedEvent === event.id && busy ? 'sparkle' : 'arrow-right'} size={15} /></button><div className="butterfly-stages">{stages.map(([key, label]) => <p key={key}><span>{label}</span>{choice.consequences?.[key]}</p>)}</div></section>)}
            </div>}
          </article>)}
        </div>
        {branches.length > 0 && <aside className="butterfly-saved"><div><span className="butterfly-eyebrow">YOUR EXPLORATIONS</span><h2>Branches you’ve kept</h2></div>{branches.map((branch) => <div className="butterfly-saved-row" key={branch.id}><button type="button" onClick={() => { setActiveBranch(branch); setEvents(branch.event?.timeline || []); setOpenEvent('') }}><strong>{branch.decision}</strong><small>{branch.event?.title}</small></button><button type="button" aria-label={`Delete ${branch.decision}`} onClick={() => removeBranch(branch)}><Icon name="trash" size={14} /></button></div>)}</aside>}
      </main>
    </section>
  )
}

export default ButterflyScreen
