import { useMemo, useState } from 'react'
import AccountBar from '../components/AccountBar.jsx'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { dreamPrompts } from '../data/alternateLives.js'
import { buildPersonalizedRecommendations } from '../utils/recommendations.js'

function StoryScreen({
  story,
  error,
  onStoryChange,
  onBack,
  onGenerate,
  user,
  savedMuseums = [],
  savedActions = [],
  onOpenAuth,
  onSignOut,
  generationJobId = '',
  onResumeGeneration,
  onOpenHistory,
}) {
  const [focused, setFocused] = useState(false)
  const recommendations = useMemo(
    () => buildPersonalizedRecommendations({ savedMuseums, savedActions, limit: 4 }),
    [savedMuseums, savedActions],
  )
  const prompts = recommendations.length > 0 ? recommendations : dreamPrompts

  return (
    <section className="story-screen">
      <header className="story-topbar">
        <div className="story-topbar__left">
          <button className="circle-icon-btn" type="button" onClick={onBack} aria-label="Go back">
            <Icon name="arrow-left" size={17} />
          </button>
          <button className="circle-icon-btn story-history-button" type="button" onClick={onOpenHistory} aria-label="Exhibition history" title="Exhibition history">
            <Icon name="clock" size={16} />
          </button>
          <BrandMark />
        </div>
        <div className="story-topbar__right">
          <AccountBar user={user} onOpenAuth={onOpenAuth} onSignOut={onSignOut} />
        </div>
      </header>

      <div className="story-workspace">
        {generationJobId && <aside className="generation-resume-banner"><span>A museum is still being created in the background.</span><button type="button" onClick={onResumeGeneration}>Check its progress <Icon name="arrow-right" size={14} /></button></aside>}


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
              <span className={`story-field__counter${story.length === 200 ? ' is-limit' : ''}`}>
                {story.length}/200
              </span>
            </div>
            <div className="story-field__meta">
              {error ? <p className="field-error" role="alert">{error}</p> : <span />}
            </div>
          </div>

          <div className="dream-suggestions">
            <span className="dream-suggestions__label">
              {recommendations.length > 0 ? 'Recommended next exhibitions:' : 'Or choose a common dream:'}
            </span>
            <div className="dream-suggestions__list">
              {prompts.map((prompt) => (
                <button
                  className={`suggestion-chip${prompt.reason ? ' suggestion-chip--recommended' : ''}${story === prompt.story ? ' is-selected' : ''}`}
                  key={prompt.domain || prompt.label}
                  type="button"
                  title={prompt.reason || undefined}
                  onClick={() => onStoryChange(prompt.story)}
                >
                  <span>{prompt.label}</span>
                  {prompt.reason && <small className="suggestion-chip__reason">{prompt.reason}</small>}
                </button>
              ))}
            </div>
          </div>

          <button className="button story-form__submit journey-primary" type="button" onClick={onGenerate}>
            <span>Generate My Museum</span>
            <Icon name="sparkle" size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}

export default StoryScreen
