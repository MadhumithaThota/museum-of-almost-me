import { useEffect, useState } from 'react'
import AccountBar from '../components/AccountBar.jsx'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import {
  defaultButterflyEffect,
  formatLetterPreview,
  formatPersonalizedLetter,
} from '../data/alternateLives.js'
import { manageSharedMuseum } from '../services/museumApi.js'

const galleryTabs = [
  { id: 'lives', label: 'My Alternate Lives', icon: 'star' },
  { id: 'letters', label: 'My Letters', icon: 'mail' },
  { id: 'butterfly', label: 'Butterfly Effect', icon: 'butterfly' },
  { id: 'possibilities', label: 'My Possibilities', icon: 'sparkle' },
]

function GalleryScreen({
  museumData,
  activeTab,
  onTabChange,
  onSelectLife,
  onBack,
  onPossibilities,
  onExploreButterfly,
  isSharedView = false,
  user,
  onOpenAuth,
  onSignOut,
}) {
  const lives = museumData?.alternateLives || []
  const language = museumData?.language || 'en'
  const butterflySteps =
    Array.isArray(museumData?.butterflyEffect) && museumData.butterflyEffect.length > 0
      ? museumData.butterflyEffect
      : defaultButterflyEffect

  const [shareOpen, setShareOpen] = useState(false)
  const [curatorOpen, setCuratorOpen] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const [shareError, setShareError] = useState('')
  const [shareRecord, setShareRecord] = useState(null)
  const [includeStory, setIncludeStory] = useState(false)
  const [copied, setCopied] = useState(false)

  const curatorEvaluation = museumData?.evaluation
  const showCuratorReview = !isSharedView && curatorEvaluation?.overallScore != null

  useEffect(() => {
    if (!curatorOpen && !shareOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setCuratorOpen(false)
        setShareOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [curatorOpen, shareOpen])

  const getLifeEvaluation = (life) =>
    curatorEvaluation?.evaluations?.find(
      (item) => item.lifeId === life.id || item.lifeId === life.slug,
    ) ||
    life.qualityEvaluation ||
    null

  const canShare = !isSharedView && user?.status === 'authenticated' && Boolean(museumData?.museumId)
  const shareUrl = shareRecord?.token
    ? `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(shareRecord.token)}`
    : ''

  const openShareModal = async () => {
    setShareOpen(true)
    setShareError('')
    setCopied(false)
    if (!canShare || shareRecord) return
    setShareBusy(true)
    try {
      const existing = await manageSharedMuseum({
        operation: 'list',
        museumId: museumData.museumId,
        isAuthenticated: true,
      })
      if (Array.isArray(existing) && existing[0]) {
        setShareRecord(existing[0])
        setIncludeStory(Boolean(existing[0].includeStory))
      }
    } catch (err) {
      setShareError(err?.message || 'Could not inspect share settings.')
    } finally {
      setShareBusy(false)
    }
  }

  const handleCreateOrRefreshShare = async () => {
    if (!canShare || shareBusy) return
    setShareBusy(true)
    setShareError('')
    try {
      const created = await manageSharedMuseum({
        operation: 'create',
        museumId: museumData.museumId,
        includeStory,
        museumData,
        isAuthenticated: true,
      })
      setShareRecord(created)
    } catch (err) {
      setShareError(err?.message || 'Could not create a public share link.')
    } finally {
      setShareBusy(false)
    }
  }

  const handleToggleStory = async (nextValue) => {
    setIncludeStory(nextValue)
    if (!shareRecord?.token || shareBusy) return
    setShareBusy(true)
    setShareError('')
    try {
      const updated = await manageSharedMuseum({
        operation: 'toggleStory',
        token: shareRecord.token,
        includeStory: nextValue,
        isAuthenticated: true,
      })
      setShareRecord((cur) => (cur ? { ...cur, includeStory: updated.includeStory } : cur))
    } catch (err) {
      setShareError(err?.message || 'Could not update story visibility.')
    } finally {
      setShareBusy(false)
    }
  }

  const handleRevokeShare = async () => {
    if (!shareRecord?.token || shareBusy) return
    setShareBusy(true)
    setShareError('')
    try {
      await manageSharedMuseum({
        operation: 'revoke',
        token: shareRecord.token,
        isAuthenticated: true,
      })
      setShareRecord(null)
      setCopied(false)
    } catch (err) {
      setShareError(err?.message || 'Could not revoke this share link.')
    } finally {
      setShareBusy(false)
    }
  }

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      setShareError('Copy failed — please copy the link directly from the field.')
    }
  }

  return (
    <section className={`gallery-screen gallery-screen--${activeTab}`}>
      <header className="gallery-topbar">
        <div className="gallery-topbar__brand">
          <button className="circle-icon-btn" type="button" onClick={onBack} aria-label="Go back" title={isSharedView ? 'Create your own museum' : 'Back to your story'}>
            <Icon name="arrow-left" size={15} />
          </button>
          <BrandMark />
        </div>

        <nav className="gallery-tabs" aria-label="Museum collections">
          {galleryTabs.map((tab) => (
            <button
              aria-pressed={activeTab === tab.id}
              className={activeTab === tab.id ? 'is-active' : ''}
              key={tab.id}
              type="button"
              onClick={() => {
                setCuratorOpen(false)
                if (tab.id === 'possibilities') {
                  onPossibilities()
                } else {
                  onTabChange(tab.id)
                }
              }}
            >
              <Icon name={tab.icon} size={14} />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <div className="gallery-topbar__actions">
          {canShare && (
            <button
              className="share-pill-btn"
              type="button"
              onClick={openShareModal}
              title="Share a read-only exhibition link"
            >
              <Icon name="arrow-up-right" size={14} />
              <span>Share</span>
            </button>
          )}
          {!isSharedView && <AccountBar user={user} onOpenAuth={onOpenAuth} onSignOut={onSignOut} />}
        </div>
      </header>

      {isSharedView && (
        <div className="shared-banner" role="note">
          <span>Shared exhibition preview · Read-only gallery (private chats, photos & What-If scenarios stay private).</span>
          {museumData?.story && <small>Prompt: “{museumData.story}”</small>}
        </div>
      )}

      {activeTab === 'lives' && (
        <div className="gallery-stage">
          <div className="gallery-stage__hero">
            <span className="gallery-stage__eyebrow">EXHIBITION HALL</span>
            <h1 className="gallery-stage__title">Choose a life path to explore</h1>
          </div>
          {lives.length === 0 ? (
            <div className="gallery-empty">
              <p>No alternate life paths are loaded yet.</p>
              <button className="gallery-empty__btn" type="button" onClick={onBack}>
                <span>Create an Exhibition</span>
                <Icon name="arrow-right" size={14} />
              </button>
            </div>
          ) : (
            <div className="exhibit-floor">
              <div className="exhibit-grid">
                {lives.map((life) => (
                  <button
                    className="exhibit-plaque"
                    key={life.id}
                    type="button"
                    onClick={() => onSelectLife(life)}
                  >
                    <h2 className="exhibit-plaque__title">{life.title}</h2>
                    <p className="exhibit-plaque__tagline">{life.tagline}</p>
                    <span className="exhibit-plaque__prompt">
                      <span>Enter exhibit</span>
                      <Icon name="arrow-right" size={14} />
                    </span>
                  </button>
                ))}
              </div>
              {showCuratorReview && (
                <div className="curator-trigger-row">
                  <button
                    type="button"
                    className="curator-pill-btn"
                    aria-expanded={curatorOpen}
                    aria-controls="curator-review-dialog"
                    onClick={() => setCuratorOpen((open) => !open)}
                  >
                    <Icon name="sparkle" size={13} />
                    <span>Curator review · {curatorEvaluation.overallScore}/100</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'letters' && (
        <div className="letter-collection">
          <div className="letter-collection__intro">
            <span className="letter-collection__eyebrow">MY LETTERS</span>
            <h2>Letters from the lives you almost lived</h2>
          </div>
          {lives.length === 0 ? (
            <p className="gallery-empty">No letters available yet.</p>
          ) : (
            <div className="letter-preview-grid">
              {lives.map((life) => {
                const personalizedLetter = formatPersonalizedLetter(life, isSharedView ? null : user, language)
                const preview = formatLetterPreview(personalizedLetter, 112)
                return (
                  <button
                    className="letter-preview"
                    data-lang={language}
                    key={life.id}
                    type="button"
                    aria-label={`Open letter from ${life.title}`}
                    onClick={() => onSelectLife(life, 'letter')}
                  >
                    <span className="letter-preview__from">
                      <Icon name="mail" size={12} />
                      <span>A LETTER FROM</span>
                    </span>
                    <strong>{life.title}</strong>
                    <span className="letter-preview__divider" aria-hidden="true" />
                    <span className="letter-preview__body">
                      {preview.salutation && (
                        <span className="letter-preview__salutation">{preview.salutation}</span>
                      )}
                      {preview.excerpt && (
                        <span className="letter-preview__excerpt">{preview.excerpt}</span>
                      )}
                    </span>
                    <span className="letter-preview__open">
                      <span>Open letter</span>
                      <Icon name="arrow-right" size={15} />
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'butterfly' && (
        <div className="butterfly-collection">
          <div className="butterfly-collection__title">
            <span className="butterfly-collection__eyebrow">THE BUTTERFLY EFFECT</span>
            <h1>The Butterfly Effect</h1>
            <p className="butterfly-collection__tagline">One little choice. A thousand echoes.</p>
            <p>In every life, a small moment changes the shape of everything that follows.</p>
            {!isSharedView && (
              <button className="button butterfly-launch" type="button" onClick={onExploreButterfly}>
                <span>Explore the branching timeline</span><Icon name="arrow-right" size={15} />
              </button>
            )}
          </div>
          <div className="butterfly-timeline">
            {butterflySteps.map((step, index) => (
              <div className="butterfly-timeline__item" key={`${step.stage}-${index}`}>
                <article className="butterfly-step-card">
                  <span className="butterfly-step-card__stage">{step.stage}</span>
                  <strong className="butterfly-step-card__title">{step.title}</strong>
                  <p className="butterfly-step-card__desc">{step.description}</p>
                </article>
                {index < butterflySteps.length - 1 && (
                  <span className="butterfly-timeline__stem" aria-hidden="true" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {curatorOpen && showCuratorReview && activeTab === 'lives' && (
        <div
          className="curator-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setCuratorOpen(false)
          }}
        >
          <div
            id="curator-review-dialog"
            className="curator-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Curator quality review"
          >
            <header className="curator-modal__header">
              <div>
                <span className="curator-modal__eyebrow">CURATOR NOTES · AI CONSISTENCY CHECK</span>
                <h2>
                  Curator review · {curatorEvaluation.overallScore}/100
                  {curatorEvaluation.status && (
                    <span className="curator-modal__status">
                      {curatorEvaluation.status.replaceAll('_', ' ').toLowerCase()}
                    </span>
                  )}
                </h2>
                {(typeof curatorEvaluation.notes === 'string' && curatorEvaluation.notes.trim()) ||
                (Array.isArray(curatorEvaluation.notes) && curatorEvaluation.notes.length > 0) ? (
                  <p className="curator-modal__summary">
                    {Array.isArray(curatorEvaluation.notes)
                      ? curatorEvaluation.notes.join(' ')
                      : curatorEvaluation.notes}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                className="circle-icon-btn"
                onClick={() => setCuratorOpen(false)}
                aria-label="Close curator review"
              >
                <Icon name="close" size={15} />
              </button>
            </header>

            <div className="curator-modal__grid">
              {lives.map((life) => {
                const ev = getLifeEvaluation(life)
                return (
                  <article className="curator-life-card" key={life.id}>
                    <div className="curator-life-card__head">
                      <h3>{life.title}</h3>
                      {ev?.overallScore != null && (
                        <span className="curator-life-card__score">{ev.overallScore}/100</span>
                      )}
                    </div>
                    {ev ? (
                      <>
                        <dl className="curator-life-card__scores">
                          {[
                            ['Personality', 'personalityConsistency'],
                            ['Uniqueness', 'uniqueness'],
                            ['Story coherence', 'narrativeCoherence'],
                            ['Story connection', 'originalStoryRelevance'],
                          ].map(([label, key]) => (
                            <div key={key}>
                              <dt>{label}</dt>
                              <dd>{ev.scores?.[key] ?? '—'}/100</dd>
                            </div>
                          ))}
                        </dl>
                        {!!ev.strengths?.length && (
                          <p className="curator-life-card__note">
                            <strong>Strengths:</strong> {ev.strengths.join(' ')}
                          </p>
                        )}
                        {!!ev.issues?.length && (
                          <ul className="curator-life-card__issues">
                            {ev.issues.map((issue, index) => (
                              <li key={`${issue.category}-${index}`}>{issue.description}</li>
                            ))}
                          </ul>
                        )}
                        {!!ev.recommendations?.length && (
                          <p className="curator-life-card__note">
                            <strong>Curator suggestions:</strong> {ev.recommendations.join(' ')}
                          </p>
                        )}
                        {ev.overallScore < 70 && (
                          <p className="curator-life-card__note">
                            Marked for review after a targeted improvement attempt.
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="curator-life-card__note">No individual breakdown available.</p>
                    )}
                  </article>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {shareOpen && (
        <div className="share-modal-backdrop" role="dialog" aria-modal="true" aria-label="Share exhibition">
          <div className="share-modal">
            <header className="share-modal__header">
              <div>
                <span className="letter-panel__date">PUBLIC READ-ONLY LINK</span>
                <h2>Share Your Exhibition</h2>
              </div>
              <button
                type="button"
                className="circle-icon-btn"
                onClick={() => setShareOpen(false)}
                aria-label="Close share dialog"
              >
                <Icon name="close" size={15} />
              </button>
            </header>
            <p className="share-modal__note">
              Visitors can explore your 3 alternate lives, letters, and possibilities. Personal chats, saved memories, What-If scenarios, email, and uploaded photos are never included.
            </p>
            <label className="share-modal__toggle">
              <input
                type="checkbox"
                checked={includeStory}
                disabled={shareBusy}
                onChange={(event) => handleToggleStory(event.target.checked)}
              />
              <span>Include my original dream prompt</span>
            </label>
            {shareError && <p className="share-modal__error" role="alert">{shareError}</p>}
            {shareRecord?.token ? (
              <div className="share-modal__link-box">
                <input type="text" readOnly value={shareUrl} aria-label="Public share link" />
                <button type="button" className="share-modal__copy" onClick={handleCopyShareUrl}>
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            ) : null}
            <div className="share-modal__actions">
              {!shareRecord?.token ? (
                <button
                  type="button"
                  className="button"
                  disabled={shareBusy}
                  onClick={handleCreateOrRefreshShare}
                >
                  {shareBusy ? 'Creating link…' : 'Create Share Link'}
                </button>
              ) : (
                <button
                  type="button"
                  className="share-modal__revoke"
                  disabled={shareBusy}
                  onClick={handleRevokeShare}
                >
                  {shareBusy ? 'Revoking…' : 'Revoke Public Link'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default GalleryScreen
