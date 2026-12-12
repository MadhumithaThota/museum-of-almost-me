import { useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { dreamPrompts } from '../data/alternateLives.js'

function StoryScreen({ story, error, onStoryChange, onBack, onGenerate }) {
  const [focused, setFocused] = useState(false)

  return (
    <section className="story-screen">
      <header className="story-topbar">
        <div className="story-topbar__left">
          <button className="circle-icon-btn" type="button" onClick={onBack} aria-label="Back to landing">
            <Icon name="arrow-left" size={17} />
          </button>
          <BrandMark />
        </div>
        <div className="progress-steps" aria-label="Step 1 of 3">
          <span className="progress-steps__step is-current"><i>1</i></span>
          <span className="progress-steps__line" />
          <span className="progress-steps__step"><i>2</i></span>
          <span className="progress-steps__line" />
          <span className="progress-steps__step"><i>3</i></span>
        </div>
      </header>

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
    </section>
  )
}

export default StoryScreen
