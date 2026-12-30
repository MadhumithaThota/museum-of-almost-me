import { useEffect, useRef, useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import {
  defaultPossibilities,
  formatPossibilityActions,
} from '../data/alternateLives.js'
import {
  createSavedAction,
  deleteSavedAction,
  listSavedActions,
  toggleSavedAction,
} from '../services/museumApi.js'

function PossibilitiesScreen({
  museumData,
  isAuthenticated,
  isSharedView = false,
  onExploreAgain,
  onBack,
  onSavedActionsChange,
}) {
  const possibilities = museumData?.possibilities || defaultPossibilities
  const actions = formatPossibilityActions(possibilities.actions)
  const rawSummary = String(possibilities.summary || '').trim()
  const leadSummary =
    !rawSummary ||
    rawSummary === 'Even though you chose a different path, your dreams are still within reach!' ||
    rawSummary === 'Remember, your dream of making a difference is still alive and well.'
      ? defaultPossibilities.summary
      : rawSummary
  const museumId = museumData?.museumId || null
  const alreadyLoaded = Boolean(museumData?.savedActionsLoaded)

  const [savedActions, setSavedActions] = useState(museumData?.savedActions || [])
  const [loadingActions, setLoadingActions] = useState(() => Boolean(museumId) && !alreadyLoaded && !isSharedView)
  const [savingTitle, setSavingTitle] = useState('')
  const [customTitle, setCustomTitle] = useState('')
  const [actionError, setActionError] = useState('')
  const onSavedActionsChangeRef = useRef(onSavedActionsChange)

  useEffect(() => {
    onSavedActionsChangeRef.current = onSavedActionsChange
  }, [onSavedActionsChange])

  useEffect(() => {
    let cancelled = false
    if (!museumId || alreadyLoaded || isSharedView) return undefined

    listSavedActions(museumId, { isAuthenticated })
      .then((items) => {
        if (!cancelled) {
          setActionError('')
          setSavedActions(items)
          onSavedActionsChangeRef.current(items)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setActionError(err?.message || 'Unable to load saved actions.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingActions(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [museumId, alreadyLoaded, isSharedView, isAuthenticated])

  const syncActions = (updater) => {
    setSavedActions((current) => {
      const next = typeof updater === 'function' ? updater(current) : updater
      onSavedActionsChange(next)
      return next
    })
  }

  const handleSaveSuggested = async (item) => {
    if (savedActions.some((saved) => saved.title === item.title)) return
    setActionError('')
    setSavingTitle(item.title)

    try {
      const created = await createSavedAction(
        {
          museumId,
          title: item.title,
          subtitle: item.description || item.subtitle || item.timeframe || '',
          actionLabel: '+ Save step',
        },
        { isAuthenticated },
      )
      syncActions((current) => [...current, created])
    } catch (err) {
      setActionError(err?.message || 'Could not save this step.')
    } finally {
      setSavingTitle('')
    }
  }

  const handleAddCustom = async (event) => {
    event.preventDefault()
    const trimmed = customTitle.trim()
    if (!trimmed) return

    setActionError('')
    setSavingTitle('__custom__')
    try {
      const created = await createSavedAction(
        {
          museumId,
          title: trimmed,
          subtitle: 'Personal step',
          actionLabel: 'Custom',
        },
        { isAuthenticated },
      )
      syncActions((current) => [...current, created])
      setCustomTitle('')
    } catch (err) {
      setActionError(err?.message || 'Could not add custom action.')
    } finally {
      setSavingTitle('')
    }
  }

  const handleToggle = async (actionItem) => {
    const nextCompleted = !actionItem.completed
    setActionError('')
    syncActions((current) =>
      current.map((item) =>
        item.id === actionItem.id ? { ...item, completed: nextCompleted } : item,
      ),
    )

    try {
      await toggleSavedAction(
        { id: actionItem.id, completed: nextCompleted },
        { isAuthenticated },
      )
    } catch (err) {
      syncActions((current) =>
        current.map((item) =>
          item.id === actionItem.id ? { ...item, completed: !nextCompleted } : item,
        ),
      )
      setActionError(err?.message || 'Could not update action status.')
    }
  }

  const handleDelete = async (actionId) => {
    setActionError('')
    const previous = savedActions
    syncActions((current) => current.filter((item) => item.id !== actionId))

    try {
      await deleteSavedAction(actionId, { isAuthenticated })
    } catch (err) {
      syncActions(previous)
      setActionError(err?.message || 'Could not delete saved action.')
    }
  }

  return (
    <section className="possibilities-screen">
      <div className="possibilities-screen__image" aria-hidden="true" />
      <div className="possibilities-screen__veil" aria-hidden="true" />

      <header className="possibilities-topbar">
        <button
          className="circle-icon-btn"
          type="button"
          onClick={onBack}
          aria-label="Go back"
        >
          <Icon name="arrow-left" size={16} />
        </button>
        <BrandMark />
      </header>

      <div className="possibilities-content">
        <p className="eyebrow">BACK IN THE PRESENT</p>
        <h1>Your Present Possibilities</h1>
        <p className="possibilities-content__lead">{leadSummary}</p>

        <div className="possibility-cards">
          {actions.map((item) => {
            const isSaved = savedActions.some((saved) => saved.title === item.title)
            const isSaving = savingTitle === item.title

            return (
              <article className={`possibility-card${isSaved ? ' is-saved' : ''}`} key={item.number || item.title}>
                <span className="possibility-card__timeframe">{item.timeframe}</span>
                <span className={`possibility-card__icon possibility-card__icon--${item.accent || 'warm'}`}>
                  <Icon name={item.icon || 'sparkle'} size={22} />
                </span>
                <h2>{item.title}</h2>
                {item.description && <p className="possibility-card__desc">{item.description}</p>}
                {!isSharedView && (
                  <button
                    type="button"
                    disabled={isSaved || isSaving}
                    aria-pressed={isSaved}
                    aria-label={isSaved ? `${item.title} saved` : `Save step: ${item.title}`}
                    onClick={() => handleSaveSuggested(item)}
                  >
                    <span>{isSaving ? 'Saving...' : isSaved ? '✓ Saved' : '+ Save step'}</span>
                  </button>
                )}
              </article>
            )
          })}
        </div>

        {!isSharedView && (
          <section className="saved-actions-panel" aria-label="Saved next steps">
          <div className="saved-actions-panel__header">
            <h2>Saved Next Steps</h2>
            <span>{savedActions.length} saved</span>
          </div>

          {actionError && (
            <p className="saved-actions-panel__error" role="alert">{actionError}</p>
          )}

          {loadingActions ? (
            <p className="saved-actions-panel__empty">Loading your saved steps...</p>
          ) : savedActions.length === 0 ? (
            <p className="saved-actions-panel__empty">
              Save any card above or add your own step below to keep it in your collection.
            </p>
          ) : (
            <ul className="saved-actions-list">
              {savedActions.map((item) => (
                <li className={`saved-action-row${item.completed ? ' is-complete' : ''}`} key={item.id}>
                  <button
                    type="button"
                    className="saved-action-row__toggle"
                    aria-pressed={Boolean(item.completed)}
                    onClick={() => handleToggle(item)}
                  >
                    <span className="saved-action-row__check">
                      <Icon name={item.completed ? 'check' : 'sparkle'} size={13} />
                    </span>
                    <span className="saved-action-row__text">
                      <strong>{item.title}</strong>
                      {item.subtitle && <small>{item.subtitle}</small>}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="saved-action-row__delete"
                    aria-label={`Remove ${item.title}`}
                    onClick={() => handleDelete(item.id)}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form className="saved-actions-form" onSubmit={handleAddCustom}>
            <input
              type="text"
              placeholder="Add your own step for this week..."
              value={customTitle}
              onChange={(event) => setCustomTitle(event.target.value)}
              disabled={savingTitle === '__custom__'}
            />
            <button type="submit" disabled={savingTitle === '__custom__' || !customTitle.trim()}>
              <Icon name="plus" size={14} />
              <span>Add</span>
            </button>
          </form>
        </section>
        )}

        <button className="button possibilities-restart" type="button" onClick={onExploreAgain}>
          <span>{isSharedView ? 'Create Your Own Museum' : 'Start a new story'}</span>
          <Icon name="compass" size={15} />
        </button>
      </div>
    </section>
  )
}

export default PossibilitiesScreen
