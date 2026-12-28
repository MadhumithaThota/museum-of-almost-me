import AccountBar from '../components/AccountBar.jsx'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { defaultButterflyEffect, formatPersonalizedLetter } from '../data/alternateLives.js'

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
  onExploreTimeline,
  onBack,
  onPossibilities,
  onExploreButterfly,
  user,
  onOpenAuth,
  onSignOut,
}) {
  const lives = museumData?.alternateLives || []
  const butterflySteps =
    Array.isArray(museumData?.butterflyEffect) && museumData.butterflyEffect.length > 0
      ? museumData.butterflyEffect
      : defaultButterflyEffect

  return (
    <section className={`gallery-screen gallery-screen--${activeTab}`}>
      <header className="gallery-topbar">
        <BrandMark />

        <nav className="gallery-tabs" aria-label="Museum collections">
          {galleryTabs.map((tab) => (
            <button
              aria-pressed={activeTab === tab.id}
              className={activeTab === tab.id ? 'is-active' : ''}
              key={tab.id}
              type="button"
              onClick={() => (tab.id === 'possibilities' ? onPossibilities() : onTabChange(tab.id))}
            >
              <Icon name={tab.icon} size={14} />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <div className="gallery-topbar__actions">
          <button
            className="circle-icon-btn"
            type="button"
            onClick={onBack}
            aria-label="Back to your story"
            title="Back to your story"
          >
            <Icon name="arrow-left" size={15} />
          </button>
          <AccountBar user={user} onOpenAuth={onOpenAuth} onSignOut={onSignOut} />
        </div>
      </header>

      {activeTab === 'lives' && (
        <div className="gallery-stage">
          <h1 className="gallery-stage__title">Choose a life path to explore</h1>
          {museumData?.evaluation && (
            <p className="quality-summary" aria-live="polite">
              {museumData.evaluation.status === 'UNAVAILABLE'
                ? 'Quality review could not be completed for this exhibition.'
                : `Curator quality review · ${museumData.evaluation.overallScore}/100 · ${museumData.evaluation.status.replaceAll('_', ' ').toLowerCase()}`}
            </p>
          )}
          {lives.length === 0 ? (
            <div className="gallery-empty">
              <p>No alternate life paths are loaded yet.</p>
              <button className="exhibit-card__btn" type="button" onClick={onBack}>
                <span>Create an Exhibition</span>
                <Icon name="arrow-right" size={14} />
              </button>
            </div>
          ) : (
            <div className="exhibit-grid">
              {lives.map((life) => (
                <article className="exhibit-card" key={life.id}>
                  <h2>{life.title}</h2>
                  <p>{life.tagline}</p>
                  {life.qualityEvaluation && (
                    <details className="quality-card">
                      <summary>Quality · {life.qualityEvaluation.overallScore}/100</summary>
                      <dl>
                        {[
                          ['Personality', 'personalityConsistency'],
                          ['Uniqueness', 'uniqueness'],
                          ['Story coherence', 'narrativeCoherence'],
                          ['Story connection', 'originalStoryRelevance'],
                        ].map(([label, key]) => (
                          <div key={key}><dt>{label}</dt><dd>{life.qualityEvaluation.scores[key]}/100</dd></div>
                        ))}
                      </dl>
                      {!!life.qualityEvaluation.strengths?.length && (
                        <p><strong>Strengths:</strong> {life.qualityEvaluation.strengths.join(' ')}</p>
                      )}
                      {!!life.qualityEvaluation.issues?.length && (
                        <ul>{life.qualityEvaluation.issues.map((issue, index) => <li key={`${issue.category}-${index}`}>{issue.description}</li>)}</ul>
                      )}
                      {!!life.qualityEvaluation.recommendations?.length && (
                        <p><strong>Curator suggestions:</strong> {life.qualityEvaluation.recommendations.join(' ')}</p>
                      )}
                      {life.qualityEvaluation.overallScore < 70 && <p>Marked for review after a targeted improvement attempt.</p>}
                    </details>
                  )}
                  <button className="exhibit-card__btn" type="button" onClick={() => onExploreTimeline(life)}>
                    <span>Life Timeline</span>
                    <Icon name="arrow-right" size={14} />
                  </button>
                  <button className="exhibit-card__secondary" type="button" onClick={() => onSelectLife(life)}>
                    Explore this exhibit
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'letters' && (
        <div className="letter-collection">
          <div className="letter-collection__intro">
            <h2>Letters from the lives you almost lived.</h2>
            <p>Each one has something only you might need to hear.</p>
          </div>
          {lives.length === 0 ? (
            <p className="gallery-empty">No letters available yet.</p>
          ) : (
            <div className="letter-preview-grid">
              {lives.map((life) => {
                const previewLetter = formatPersonalizedLetter(life, user)
                return (
                  <button className="letter-preview" key={life.id} type="button" onClick={() => onSelectLife(life, 'letter')}>
                    <span className="letter-preview__from">A LETTER FROM</span>
                    <strong>{life.title}</strong>
                    <span className="letter-preview__excerpt">“{previewLetter.salutation} {previewLetter.body.slice(0, 88)}...”</span>
                    <span className="letter-preview__open">Open letter <Icon name="arrow-up-right" size={15} /></span>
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
            <h2>One little choice.<br /><em>A thousand echoes.</em></h2>
            <p>In every life, a small moment changes the shape of everything that follows.</p>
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
          <button className="button butterfly-launch" type="button" onClick={onExploreButterfly}>
            <span>Explore the branching timeline</span><Icon name="arrow-right" size={15} />
          </button>
        </div>
      )}
    </section>
  )
}

export default GalleryScreen
