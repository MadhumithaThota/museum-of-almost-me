import { useEffect, useMemo, useState } from 'react'
import Icon from './Icon.jsx'
import {
  createWhatIfScenario,
  deleteWhatIfScenario,
  listWhatIfScenarios,
  resetWhatIfScenario,
  sendWhatIfMessage,
  updateWhatIfScenario,
  generateAndSaveLifeTimeline,
} from '../services/museumApi.js'

const suggestions = [
  'What if you had chosen a different career?',
  'Would your relationships have changed?',
  'Do you regret the decision you made?',
]

function WhatIfPanel({ life, museumId, museumStory, isAuthenticated, initialEvent, onCreateBranch, onTimelineUpdated }) {
  const [scenarios, setScenarios] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [loadedScope, setLoadedScope] = useState('')
  const [creating, setCreating] = useState(Boolean(initialEvent))
  const [draftTitle, setDraftTitle] = useState(initialEvent ? `What if: ${initialEvent.title}` : '')
  const [draftDecision, setDraftDecision] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [error, setError] = useState('')
  const selectedScenario = scenarios.find((item) => item.id === selectedId) || null
  const scenarioScope = `${museumId || ''}:${life.dbId || ''}`
  const isLoadingScenarios = Boolean(museumId && life.dbId && loadedScope !== scenarioScope)

  useEffect(() => {
    let cancelled = false
    if (!museumId || !life.dbId) return undefined
    listWhatIfScenarios({ museumId, alternateLifeId: life.dbId, isAuthenticated })
      .then((items) => {
        if (cancelled) return
        setScenarios(items)
        if (!initialEvent) setSelectedId((current) => items.some((item) => item.id === current) ? current : items[0]?.id || '')
      })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Could not load what-if conversations.') })
      .finally(() => { if (!cancelled) setLoadedScope(scenarioScope) })
    return () => { cancelled = true }
  }, [life.dbId, museumId, isAuthenticated, initialEvent, scenarioScope])

  const currentMessages = Array.isArray(selectedScenario?.messages) ? selectedScenario.messages : []
  const newestFirst = useMemo(() => [...scenarios].sort((left, right) => (right.updatedAt || right.createdAt || '').localeCompare(left.updatedAt || left.createdAt || '')), [scenarios])

  const startNew = () => {
    setSelectedId('')
    setCreating(true)
    setDraftTitle(initialEvent ? `What if: ${initialEvent.title}` : '')
    setDraftDecision('')
    setError('')
  }

  const submitMessage = async (event) => {
    event.preventDefault()
    const text = message.trim()
    if (!text || sending) return
    setSending(true)
    setError('')
    try {
      let contextLife = life
      if ((!Array.isArray(life.timeline?.events) || life.timeline.events.length < 10) && life.dbId) {
        try {
          const timeline = await generateAndSaveLifeTimeline({ life, museumStory, isAuthenticated })
          contextLife = { ...life, timeline }
          onTimelineUpdated(life.id, timeline)
        } catch (timelineError) {
          console.warn('What-if chat is continuing without timeline context.', timelineError?.message)
        }
      }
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
        life: contextLife,
        museumStory,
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
      setCreating(false)
      setMessage('')
    } catch (err) {
      setError(err?.message || 'Could not continue this what-if conversation.')
    } finally {
      setSending(false)
    }
  }

  const saveTitle = async () => {
    if (!selectedScenario || !draftTitle.trim() || draftTitle.trim() === selectedScenario.title) return
    setBusyAction('title')
    try {
      const updated = await updateWhatIfScenario(selectedScenario, { title: draftTitle.trim() }, { isAuthenticated })
      setScenarios((items) => items.map((item) => item.id === updated.id ? updated : item))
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
        <div><span className="what-if-eyebrow">HYPOTHETICAL · {life.title}</span><h2>What if?</h2><p>Explore another choice with the version of you who lived this path.</p></div>
        <button type="button" className="what-if-new" onClick={startNew}><Icon name="plus" size={14} /> New scenario</button>
      </header>
      <div className="what-if-layout">
        <aside className="what-if-history" aria-label="Previous what-if scenarios">
          <span className="what-if-section-label">YOUR SCENARIOS</span>
          {isLoadingScenarios ? <p className="what-if-empty">Loading scenarios…</p> : newestFirst.length ? newestFirst.map((item) => <button type="button" key={item.id} className={`what-if-history-item${item.id === selectedId ? ' is-active' : ''}`} onClick={() => { setSelectedId(item.id); setCreating(false); setDraftTitle(item.title); setError('') }}><strong>{item.title}</strong><small>{item.alternativeDecision}</small></button>) : <p className="what-if-empty">Your hypothetical conversations will be kept here.</p>}
        </aside>
        <div className="what-if-conversation">
          {creating || !selectedScenario ? (
            <div className="what-if-new-form">
              <span className="what-if-section-label">START A POSSIBILITY</span>
              {initialEvent && <div className="what-if-origin"><small>ORIGINAL TIMELINE DECISION</small><strong>{initialEvent.title}</strong><p>{initialEvent.description}</p></div>}
              <label>Scenario title<input maxLength={120} value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder="A different road" /></label>
              <label>Alternative decision<input maxLength={1200} value={draftDecision} onChange={(event) => setDraftDecision(event.target.value)} placeholder="What choice are you imagining?" /></label>
              <p className="what-if-hint">You can also start with a free-form question below. Speculative events stay separate from the original timeline.</p>
            </div>
          ) : (
            <>
              <div className="what-if-scenario-heading">
                <div><span className="what-if-section-label">CURRENT SCENARIO</span><input aria-label="Scenario title" value={draftTitle || selectedScenario.title} onChange={(event) => setDraftTitle(event.target.value)} onBlur={saveTitle} maxLength={120} /></div>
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
          {!selectedScenario && suggestions.map((suggestion) => <button className="what-if-suggestion" type="button" key={suggestion} onClick={() => setMessage(suggestion)}>{suggestion}<Icon name="arrow-right" size={13} /></button>)}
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
