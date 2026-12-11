import { useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'

const actions = [
  {
    number: '01',
    title: 'Start creating short films',
    subtitle: '(this weekend!)',
    action: 'Get Started',
    icon: 'film',
    accent: 'warm',
  },
  {
    number: '02',
    title: 'Explore local filmmaking communities',
    action: 'Find Groups',
    icon: 'globe',
    accent: 'cyan',
  },
  {
    number: '03',
    title: 'Learn film editing with AWS Educate',
    action: 'Start Learning',
    icon: 'play',
    accent: 'blue',
  },
]

function PossibilitiesScreen({ onExploreAgain, onBack }) {
  const [savedAction, setSavedAction] = useState('')

  return (
    <section className="possibilities-screen">
      <div className="possibilities-screen__image" aria-hidden="true" />
      <div className="possibilities-screen__veil" aria-hidden="true" />

      <header className="possibilities-topbar">
        <BrandMark />
        <button
          className="circle-icon-btn"
          type="button"
          onClick={onBack}
          aria-label="Close possibilities"
        >
          <Icon name="close" size={16} />
        </button>
      </header>

      <div className="possibilities-content">
        <h1>Your Present Possibilities</h1>
        <p className="possibilities-content__lead">
          Even though you chose a different path, your dreams are still within reach!
        </p>

        <div className="possibility-cards">
          {actions.map((item) => (
            <article className={`possibility-card${savedAction === item.title ? ' is-saved' : ''}`} key={item.number}>
              <span className={`possibility-card__icon possibility-card__icon--${item.accent}`}>
                <Icon name={item.icon} size={22} />
              </span>
              <h2>{item.title}</h2>
              {item.subtitle && <p className="possibility-card__sub">{item.subtitle}</p>}
              <button type="button" onClick={() => setSavedAction(item.title)}>
                <span>{savedAction === item.title ? 'Saved' : item.action}</span>
                <Icon name={savedAction === item.title ? 'check' : 'arrow-right'} size={14} />
              </button>
            </article>
          ))}
        </div>

        {savedAction && (
          <p className="possibilities-feedback" role="status">
            Saved &ldquo;{savedAction}&rdquo; to your next chapter.
          </p>
        )}

        <button className="button possibilities-restart" type="button" onClick={onExploreAgain}>
          <span>Explore Again</span>
          <Icon name="refresh" size={15} />
        </button>
      </div>
    </section>
  )
}

export default PossibilitiesScreen
