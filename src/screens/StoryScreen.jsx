import { useState } from 'react'
import AccountBar from '../components/AccountBar.jsx'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { dreamPrompts } from '../data/alternateLives.js'

function formatExhibitionMeta(museum) {
  const pathsLabel = `${museum.pathCount ?? 3} paths`
  if (!museum.createdAt) return pathsLabel

  const parsed = new Date(museum.createdAt)
  if (Number.isNaN(parsed.getTime())) return pathsLabel

  const formattedDate = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed)

  return `${pathsLabel} · ${formattedDate}`
}

function StoryScreen({
  story,
  error,
  onStoryChange,
  onBack,
  onGenerate,
  user,
  onOpenAuth,
  onSignOut,
  savedMuseums,
  loadingMuseums,
  museumsError,
  openingMuseumId,
  onOpenSavedMuseum,
  generationJobId = '',
  onResumeGeneration,
}) {
  const [focused, setFocused] = useState(false)
  const showSavedMuseums =
    user?.status === 'authenticated' ||
    savedMuseums.length > 0 ||
    loadingMuseums ||
    Boolean(museumsError)

  return (
    <section className="story-screen">
      <header className="story-topbar">
        <div className="story-topbar__left">
          <button className="circle-icon-btn" type="button" onClick={onBack} aria-label="Back to landing">
            <Icon name="arrow-left" size={17} />
          </button>
          <BrandMark />
        </div>
        <div className="story-topbar__right">
          <div className="progress-steps" aria-label="Step 1 of 3">
            <span className="progress-steps__step is-current"><i>1</i></span>
            <span className="progress-steps__line" />
            <span className="progress-steps__step"><i>2</i></span>
            <span className="progress-steps__line" />
            <span className="progress-steps__step"><i>3</i></span>
          </div>
          <AccountBar user={user} onOpenAuth={onOpenAuth} onSignOut={onSignOut} />
        </div>
      </header>

      <div className="story-workspace">
        {generationJobId && <aside className="generation-resume-banner"><span>A museum is still being created in the background.</span><button type="button" onClick={onResumeGeneration}>Check its progress <Icon name="arrow-right" size={14} /></button></aside>}
        {showSavedMuseums && (
          <aside className="saved-museums" aria-label="Your past exhibitions">
            <div className="saved-museums__header">
              <span>Your Past Exhibitions</span>
              {user?.status !== 'authenticated' && (
                <button className="saved-museums__signin" type="button" onClick={onOpenAuth}>
                  Sign in to sync
                </button>
              )}
            </div>

            {museumsError && (
              <p className="saved-museums__status saved-museums__status--error" role="alert">
                {museumsError}
              </p>
            )}

            {loadingMuseums ? (
              <p className="saved-museums__status">Loading your saved museums...</p>
            ) : savedMuseums.length === 0 ? (
              <p className="saved-museums__status">
                No saved exhibitions yet — generate your first museum.
              </p>
            ) : (
              <div className="saved-museums__list">
                {savedMuseums.slice(0, 4).map((museum) => (
                  <button
                    key={museum.id}
                    className="saved-museum-chip"
                    type="button"
                    disabled={openingMuseumId === museum.id}
                    onClick={() => onOpenSavedMuseum(museum)}
                  >
                    <span className="saved-museum-chip__text">
                      <span className="saved-museum-chip__title">{museum.title || museum.story}</span>
                      <span className="saved-museum-chip__meta">{formatExhibitionMeta(museum)}</span>
                    </span>
                    <small>
                      {openingMuseumId === museum.id ? 'Opening...' : 'Revisit'}
                    </small>
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}

        <div className="story-center">
          <h1>
            Share a moment, dream,<br />
            or a decision in your life...
          </h1>

          <div className="story-input-block">
            <div className={`story-field${focused ? ' is-focused' : ''}${error ? ' has-error' : ''}`}>
              <textarea
                aria-label="Share a moment, dream or decision"
                maxLength={200}
                placeholder="I always wanted to become a filmmaker, but I chose computer science instead."
                value={story}
                onChange={(event) => onStoryChange(event.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
              />
            </div>
            <div className="story-field__meta">
              {error ? <p className="field-error" role="alert">{error}</p> : <span />}
              <span className={`story-field__counter${story.length === 200 ? ' is-limit' : ''}`}>
                {story.length}/200
              </span>
            </div>
          </div>

          <div className="dream-suggestions">
            <span className="dream-suggestions__label">Or choose a common dream:</span>
            <div className="dream-suggestions__list">
              {dreamPrompts.map((prompt) => (
                <button
                  className={`suggestion-chip${story === prompt.story ? ' is-selected' : ''}`}
                  key={prompt.label}
                  type="button"
                  onClick={() => onStoryChange(prompt.story)}
                >
                  {prompt.label}
                </button>
              ))}
            </div>
          </div>

          <button className="button story-form__submit" type="button" onClick={onGenerate}>
            <span>Generate My Museum</span>
            <Icon name="sparkle" size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}

export default StoryScreen
