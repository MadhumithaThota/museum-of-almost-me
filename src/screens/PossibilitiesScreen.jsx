import { useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import ScreenHeader from '../components/ScreenHeader.jsx'


const actions = [
  {
    number: '01',
    title: 'Start creating short films',
    action: 'Get Started',
    icon: 'film',
    image: '/images/FilmMaker.png?v=2',
    note: 'One scene is enough to begin.',
  },
  {
    number: '02',
    title: 'Explore local filmmaking communities',
    action: 'Find Groups',
    icon: 'compass',
    image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=780&q=82',
    note: 'Find your people, right where you are.',
  },
  {
    number: '03',
    title: 'Learn film editing',
    action: 'Start Learning',
    icon: 'sparkle',
    image: 'https://images.unsplash.com/photo-1492619375914-88005aa9e8fb?auto=format&fit=crop&w=780&q=82',
    note: 'A new skill can open an old door.',
  },
]

function PossibilitiesScreen({ onExploreAgain, onBack }) {
  const [savedAction, setSavedAction] = useState('')

  return (
    <section className="possibilities-screen">
      <div className="possibilities-screen__image" aria-hidden="true" />
      <div className="possibilities-screen__veil" aria-hidden="true" />
      <ScreenHeader onBack={onBack} backLabel="Back to your reflection" eyebrow="THE PRESENT · RIGHT NOW" />
      <div className="possibilities-content">
        <span className="eyebrow"><span className="eyebrow__line" /> THE MOST INTERESTING LIFE IS STILL YOURS</span>
        <h1>Your Present<br /><em>Possibilities.</em></h1>
        <p className="possibilities-content__lead">
          Even though you chose a different path, your dreams are still within reach!
        </p>
        <p className="possibilities-content__note">
          A dream doesn&apos;t have to become your whole life to become part of it.
        </p>

        <div className="possibility-cards">
          {actions.map((item) => (
            <article className={`possibility-card${savedAction === item.title ? ' is-saved' : ''}`} key={item.number}>
              <img className="possibility-card__image" src={item.image} alt="" />
              <span className="possibility-card__number">{item.number}</span>
              <span className="possibility-card__icon"><Icon name={item.icon} size={18} /></span>
              <h2>{item.title}</h2>
              <p>{item.note}</p>
              <button type="button" onClick={() => setSavedAction(item.title)}>
                {savedAction === item.title ? 'Saved for later' : item.action}
                <Icon name={savedAction === item.title ? 'check' : 'arrow-up-right'} size={15} />
              </button>
            </article>
          ))}
        </div>
        {savedAction && (
          <p className="possibilities-feedback" role="status">
            A small beginning is still a beginning. We&apos;ve saved this idea for your next chapter.
          </p>
        )}
        <button className="button button--outline possibilities-restart" type="button" onClick={onExploreAgain}>
          <BrandMark compact />
          <span>Explore Again</span>
          <Icon name="arrow-right" size={17} />
        </button>
      </div>
      <footer className="possibilities-footer">
        <span>THE MUSEUM OF ALMOST ME</span>
        <span>YOU ARE HERE. THAT IS A POSSIBILITY, TOO.</span>
      </footer>
    </section>
  )
}

export default PossibilitiesScreen
