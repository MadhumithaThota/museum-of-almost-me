import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import ScreenHeader from '../components/ScreenHeader.jsx'
import { dreamPrompts } from '../data/alternateLives.js'

function StoryScreen({ story, error, onStoryChange, onBack, onGenerate }) {
  const [focused, setFocused] = useState(false)

  return (
    <section className="story-screen">
      <div className="story-screen__wash" aria-hidden="true" />
      <ScreenHeader onBack={onBack} eyebrow="YOUR STORY BEGINS HERE" />
      <div className="story-layout">
        <div className="story-form-wrap">
          <div className="progress-steps" aria-label="Step 1 of 3">
            <span className="progress-steps__step is-current"><i>01</i><b>Your story</b></span>
            <span className="progress-steps__line" />
            <span className="progress-steps__step"><i>02</i><b>Explore</b></span>
            <span className="progress-steps__line" />
            <span className="progress-steps__step"><i>03</i><b>Reflect</b></span>
          </div>

          <span className="eyebrow story-form__eyebrow">
            <Icon name="sparkle" size={15} />
            A DOORWAY TO ANOTHER YOU
          </span>
          <h1>Share a moment, dream or a decision in your life...</h1>
          <p className="story-form__intro">
            It can be a quiet what-if or a dream you still carry. Begin wherever
            feels right.
          </p>

          <div className={`story-field${focused ? ' is-focused' : ''}${error ? ' has-error' : ''}`}>
            <span className="story-field__artifact-mark" aria-hidden="true">✦ &nbsp; YOUR JOURNAL</span>
            <textarea
              aria-label="Share a moment, dream or decision"
              maxLength={200}
              placeholder="I always wanted to become a filmmaker, but I chose computer science instead."
              value={story}
              onChange={(event) => onStoryChange(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
            />
            <div className="story-field__footer">
              <span className="story-field__hint">
                <Icon name="clock" size={14} />
                Take your time. There&apos;s no wrong answer.
              </span>
              <span className={story.length === 200 ? 'is-limit' : ''}>{story.length} / 200</span>
            </div>
          </div>
          {error && <p className="field-error" role="alert">{error}</p>}

          <div className="dream-suggestions">
            <span className="dream-suggestions__label">OR BEGIN WITH A WHISPER</span>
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

          <button className="button button--gold story-form__submit" type="button" onClick={onGenerate}>
            <span>Generate My Museum</span>
            <Icon name="sparkle" size={16} />
            <Icon name="arrow-right" size={18} />
          </button>
          <p className="story-form__privacy">
            <span className="story-form__privacy-dot" />
            Your story stays yours. This preview uses imagined sample exhibits.
          </p>
        </div>

        <aside className="story-aside">
          <div className="story-aside__artifact" aria-hidden="true">
            <img
              className="story-aside__camera"
              src="https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1100&q=85"
              alt=""
            />
            <span className="story-aside__photograph story-aside__photograph--one">
              <img src="https://images.unsplash.com/photo-1564399579883-451a5d44ec08?auto=format&fit=crop&w=300&q=75" alt="" />
            </span>
            <span className="story-aside__photograph story-aside__photograph--two">
              <img src="https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=300&q=75" alt="" />
            </span>
          </div>
          <p className="story-aside__quote">
            “Every dream leaves a little light behind.”
          </p>
          <span className="story-aside__caption">AN ARTIFACT FROM A LIFE NOT YET LIVED</span>
        </aside>
      </div>
    </section>
  )
}

export default StoryScreen
