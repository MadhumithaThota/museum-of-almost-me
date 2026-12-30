import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import {
  createWhatIfScenario,
  deleteWhatIfScenario,
  listWhatIfScenarios,
  resetWhatIfScenario,
  sendWhatIfMessage,
  updateWhatIfScenario,
} from '../services/museumApi.js'

const suggestionsByTheme = {
  culinary: ['Open a second café or stay neighborhood-sized?', 'Grow the menu or perfect a few favorites?', 'Hire a team or keep the bakery hands-on?', 'Take on wholesale orders or keep mornings calm?'],
  musician: ['Tour more or stay close to home?', 'Sign with a label or keep creative control?', 'Teach music or focus on performing?', 'Record an album or play more live shows?'],
  director: ['Join a major studio or stay independent?', 'Take a bigger film or keep creative control?', 'Move to a film hub or build locally?', 'Make more films or develop one story deeply?'],
  explorer: ['Travel farther or learn one place deeply?', 'Cross now or wait for fair weather?', 'Go alone or build a trusted crew?', 'Map the route or follow an unexpected trail?'],
  researcher: ['Lead the lab or return to fieldwork?', 'Publish now or follow one deeper question?', 'Build a team or work independently?', 'Study one problem or broaden the research?'],
  community: ['Reach more neighborhoods or deepen local roots?', 'Build a larger team or keep it personal?', 'Open a new center or strengthen this one?', 'Work with city leaders or organize locally?'],
  creator: ['Scale the studio or keep it hands-on?', 'Take the commission or protect your own work?', 'Build a team or stay a solo maker?', 'Sell the idea now or develop it further?'],
  default: ['Take the safer path or try the bold idea?', 'Choose more freedom or a steadier routine?', 'Move somewhere new or grow roots here?', 'Lead the change or support from within?'],
}

const titlePlaceholdersByTheme = {
  culinary: 'The corner shop',
  musician: 'Staying indie',
  director: 'The first script',
  explorer: 'Turning north',
  researcher: 'The first discovery',
  community: 'A neighborhood home',
  creator: 'A quieter path',
  default: 'A quieter path',
}

function WhatIfPanel({ life, museumId, museumStory, language = 'en', isAuthenticated, initialEvent, onCreateBranch }) {
  const [scenarios, setScenarios] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [creating, setCreating] = useState(Boolean(initialEvent))
  const [draftTitle, setDraftTitle] = useState(initialEvent ? `What if: ${initialEvent.title}` : '')
  const [draftDecision, setDraftDecision] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [error, setError] = useState('')
  const selectedIdRef = useRef(selectedId)
  useEffect(() => {
    selectedIdRef.current = selectedId
  }, [selectedId])
  const selectedScenario = scenarios.find((item) => item.id === selectedId) || null
  const scenarioScope = `${museumId || ''}:${life.dbId || ''}`

  useEffect(() => {
    let cancelled = false
    if (!museumId || !life.dbId) return undefined
    listWhatIfScenarios({ museumId, alternateLifeId: life.dbId, isAuthenticated })
      .then((items) => {
        if (cancelled) return
        setScenarios(items)
        if (!initialEvent) {
          const resolved = items.find((item) => item.id === selectedIdRef.current) || items[0] || null
          setSelectedId(resolved?.id || '')
          if (resolved) setDraftTitle(resolved.title)
        }
      })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Could not load what-if conversations.') })
    return () => { cancelled = true }
  }, [life.dbId, museumId, isAuthenticated, initialEvent, scenarioScope])

  const currentMessages = Array.isArray(selectedScenario?.messages) ? selectedScenario.messages : []
  const newestFirst = useMemo(() => [...scenarios].sort((left, right) => (right.updatedAt || right.createdAt || '').localeCompare(left.updatedAt || left.createdAt || '')), [scenarios])
  const sceneTheme = String(life.sceneTheme || 'default').trim().toLowerCase()
  const suggestions = suggestionsByTheme[sceneTheme] || suggestionsByTheme.default
  const titlePlaceholder = titlePlaceholdersByTheme[sceneTheme] || titlePlaceholdersByTheme.default

  const startNew = () => {
    setSelectedId('')
    setCreating(true)
    setDraftTitle(initialEvent ? `What if: ${initialEvent.title}` : '')
    setDraftDecision('')
    setError('')
  }

  const submitMessage = async (event, rawMessage = message) => {
    event?.preventDefault?.()
    const text = rawMessage.trim()
    if (!text || sending) return
    setSending(true)
    setError('')
    try {
      let scenario = selectedScenario
      if (!scenario) {
        const alternativeDecision = draftDecision.trim() || text
        scenario = await createWhatIfScenario({
          museumId,
          alternateLifeId: life.dbId,
          originalEventId: initialEvent?.id,
          originalDecision: initialEvent ? `${initialEvent.title}: ${initialEvent.description}` : '',
          alternativeDecision,
          title: draftTitle.trim() || `What if: ${alternativeDecision}`,
          isAuthenticated,
        })
      }
      const response = await sendWhatIfMessage({
        life,
        museumStory,
        language,
        scenario,
        history: scenario.messages || [],
        message: text,
        isAuthenticated,
      })
      const timestamp = new Date().toISOString()
      const createMessageId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
      const nextMessages = [
        ...(scenario.messages || []),
        { id: createMessageId(), from: 'you', text, createdAt: timestamp },
        { id: createMessageId(), from: 'other-you', text: response.reply, createdAt: timestamp },
      ].slice(-30)
      const saved = await updateWhatIfScenario(scenario, {
        alternativeDecision: response.alternativeDecision || scenario.alternativeDecision,
        assumptions: response.assumptions,
        consequences: response.consequences,
        messages: nextMessages,
      }, { isAuthenticated })
      setScenarios((items) => [saved, ...items.filter((item) => item.id !== saved.id)])
      setSelectedId(saved.id)
      setDraftTitle(saved.title)
      setCreating(false)
      setMessage('')
    } catch (err) {
      setError(err?.message || 'Could not continue this what-if conversation.')
    } finally {
      setSending(false)
    }
  }

  const saveTitle = async () => {
    if (!selectedScenario) return
    const nextTitle = draftTitle.trim()
    if (!nextTitle) {
      setDraftTitle(selectedScenario.title)
      return
    }
    if (nextTitle === selectedScenario.title) return
    setBusyAction('title')
    try {
      const updated = await updateWhatIfScenario(selectedScenario, { title: nextTitle }, { isAuthenticated })
      setScenarios((items) => items.map((item) => item.id === updated.id ? updated : item))
      setDraftTitle(updated.title)
    } catch (err) { setError(err?.message || 'Could not rename this scenario.') }
    finally { setBusyAction('') }
  }

  const linkTimelineDecision = async (eventId) => {
    if (!selectedScenario || !eventId) return
    const event = life.timeline?.events?.find((item) => item.id === eventId)
    if (!event) return
    setBusyAction('link')
    setError('')
    try {
      const updated = await updateWhatIfScenario(selectedScenario, {
        originalEventId: event.id,
        originalDecision: `${event.title}: ${event.description}`,
      }, { isAuthenticated })
      setScenarios((items) => items.map((item) => item.id === updated.id ? updated : item))
    } catch (err) { setError(err?.message || 'Could not link this scenario to the timeline decision.') }
    finally { setBusyAction('') }
  }

  const resetScenario = async () => {
    if (!selectedScenario || !window.confirm('Reset this hypothetical conversation and its assumptions?')) return
    setBusyAction('reset')
    setError('')
    try {
      const updated = await resetWhatIfScenario(selectedScenario, { isAuthenticated })
      setScenarios((items) => items.map((item) => item.id === updated.id ? updated : item))
    } catch (err) { setError(err?.message || 'Could not reset this scenario.') }
    finally { setBusyAction('') }
  }

  const removeScenario = async () => {
    if (!selectedScenario || !window.confirm(`Delete “${selectedScenario.title}” and its messages?`)) return
    setBusyAction('delete')
    setError('')
    try {
      await deleteWhatIfScenario(selectedScenario.id, { isAuthenticated })
      setScenarios((items) => items.filter((item) => item.id !== selectedScenario.id))
      setSelectedId('')
      setCreating(false)
    } catch (err) { setError(err?.message || 'Could not delete this scenario.') }
    finally { setBusyAction('') }
  }

  const createBranch = async () => {
    if (!selectedScenario) return
    setBusyAction('branch')
    setError('')
    try { await onCreateBranch(selectedScenario) }
    catch (err) { setError(err?.message || 'Could not create a Butterfly Effect branch.') }
    finally { setBusyAction('') }
  }

  return (
    <section className="what-if-panel" aria-label="What-If Conversation Mode">
      <header className="what-if-header">
        <div><span className="what-if-eyebrow">ANOTHER TURN &#183; {life.title}</span><h2>What if?</h2><p>Change one turning point and see where it leads.</p></div>
        {selectedScenario && !creating && <button type="button" className="what-if-new" onClick={startNew}><Icon name="plus" size={14} /> New scenario</button>}
      </header>
      <div className={`what-if-layout${newestFirst.length ? "" : " what-if-layout--without-history"}`}>
        {newestFirst.length > 0 && <aside className="what-if-history" aria-label="Saved branches">
          <span className="what-if-section-label">SAVED BRANCHES</span>
          {newestFirst.map((item) => <button type="button" key={item.id} className={`what-if-history-item${item.id === selectedId ? " is-active" : ""}`} onClick={() => { setSelectedId(item.id); setCreating(false); setDraftTitle(item.title); setError("") }}><strong>{item.title}</strong><small>{item.alternativeDecision}</small></button>)}
        </aside>}
        <div className="what-if-conversation">
          {creating || !selectedScenario ? (
            <div className="what-if-new-form">

              {initialEvent && <div className="what-if-origin"><small>ORIGINAL TIMELINE DECISION</small><strong>{initialEvent.title}</strong><p>{initialEvent.description}</p></div>}
              <label>Name this turn<input maxLength={120} value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder={titlePlaceholder} /></label>
              <label>What would change?<input maxLength={1200} value={draftDecision} onChange={(event) => setDraftDecision(event.target.value)} placeholder="Describe the choice you're imagining&hellip;" /></label>
              <p className="what-if-hint">Just exploring&mdash;this won't alter the main timeline.</p>
              <button className="what-if-explore" type="button" disabled={sending || !draftDecision.trim()} onClick={(event) => submitMessage(event, draftDecision)}>
                <span>{sending ? 'Exploring this turn...' : 'Explore this turn'}</span><Icon name="arrow-right" size={15} />
              </button>
            </div>
          ) : (
            <>
              <div className="what-if-scenario-heading">
                <div><span className="what-if-section-label">CURRENT SCENARIO</span><input aria-label="Scenario title" value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} onBlur={saveTitle} maxLength={120} /></div>
                <div className="what-if-scenario-actions"><button type="button" title="Reset this scenario" disabled={Boolean(busyAction)} onClick={resetScenario}><Icon name="refresh" size={14} /></button><button type="button" title="Delete this scenario" disabled={Boolean(busyAction)} onClick={removeScenario}><Icon name="trash" size={14} /></button></div>
              </div>
              {selectedScenario.originalDecision && <div className="what-if-origin"><small>ESTABLISHED DECISION</small><p>{selectedScenario.originalDecision}</p></div>}
              {!selectedScenario.originalEventId && life.timeline?.events?.length > 0 && <label className="what-if-link-event">Connect to a timeline decision<select defaultValue="" disabled={busyAction === 'link'} onChange={(event) => linkTimelineDecision(event.target.value)}><option value="" disabled>Choose an established event…</option>{life.timeline.events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label>}
              <div className="what-if-premise"><small>ALTERNATIVE CHOICE</small><p>{selectedScenario.alternativeDecision}</p></div>
              <div className="what-if-messages" aria-live="polite">
                {!currentMessages.length && <p className="what-if-empty">Ask how this choice could reshape the next chapter. Your alternate self will keep the scenario assumptions in view.</p>}
                {currentMessages.map((item) => <article className={`what-if-bubble what-if-bubble--${item.from}`} key={item.id}><span>{item.from === 'you' ? 'YOU' : life.title.toUpperCase()}</span><p>{item.text}</p></article>)}
                {sending && <p className="what-if-typing" role="status">{life.title} is considering another possibility…</p>}
              </div>
              {!!selectedScenario.assumptions?.premise && <div className="what-if-assumptions"><span>SCENARIO SO FAR</span><p>{selectedScenario.assumptions.premise}</p>{selectedScenario.consequences?.moment && <small>{selectedScenario.consequences.moment}</small>}</div>}
              {!!currentMessages.length && <button className="what-if-branch" type="button" disabled={Boolean(busyAction) || sending} onClick={createBranch}><Icon name="butterfly" size={15} /><span>{busyAction === 'branch' ? 'Creating branch…' : 'Turn this discussion into a Butterfly Effect branch'}</span><Icon name="arrow-right" size={14} /></button>}
            </>
          )}
          {!selectedScenario && <div className="what-if-suggestions" aria-label="Ways to explore this choice">{suggestions.map((suggestion) => <button className="what-if-suggestion" type="button" key={suggestion} onClick={() => setMessage(suggestion)}>{suggestion}<Icon name="arrow-right" size={13} /></button>)}</div>}
          {error && <p className="what-if-error" role="alert">{error}</p>}
          <form className="what-if-compose" onSubmit={submitMessage}>
            <textarea aria-label="Ask a what-if question" value={message} maxLength={1400} onChange={(event) => setMessage(event.target.value)} placeholder="Ask about another choice, its tradeoffs, and where it might lead…" disabled={sending} />
            <button type="submit" disabled={sending || !message.trim()} aria-label="Send what-if message"><Icon name="send" size={16} /></button>
          </form>
          {!museumId && <p className="what-if-error">Save this exhibition to keep What-If scenarios across sessions.</p>}
        </div>
      </div>
    </section>
  )
}

export default WhatIfPanel
