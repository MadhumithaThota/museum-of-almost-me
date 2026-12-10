import { lazy, Suspense, useRef } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { alternateLives } from '../data/alternateLives.js'

const MuseumScene = lazy(() => import('../components/3d/MuseumScene.jsx'))

function LandingScreen({ onBegin }) {
  const screenRef = useRef(null)

  return (
    <section className="landing-screen" id="top" ref={screenRef}>
      <div className="landing-screen__image" aria-hidden="true" />
      <Suspense fallback={null}>
        <MuseumScene eventSource={screenRef} />
      </Suspense>
      <div className="landing-screen__grain" aria-hidden="true" />
      <header className="landing-header">
        <BrandMark compact />
        <div className="landing-header__identity">
          <h1>The Museum <em>of Almost Me</em></h1>
          <p>A museum of all the lives you could have lived.</p>
        </div>
      </header>

      <div className="landing-content">
        <p className="landing-content__description">
          Explore the different versions of yourself — the dreams you followed,
          the paths you didn&apos;t, and the possibilities that still exist.
        </p>
        <button className="button button--gold landing-content__button" type="button" onClick={onBegin}>
          <Icon name="sparkle" size={16} />
          <span>Begin Your Journey</span>
          <Icon name="arrow-right" size={18} />
        </button>
        <span className="landing-content__footnote">
          STEP INSIDE · THE FIRST ROOM IS YOURS
        </span>
      </div>

      <aside className="landing-preview" aria-label="A glimpse of alternate lives">
        <span className="landing-preview__label">A GLIMPSE OF OTHER LIVES</span>
        <div className="landing-preview__lives">
          {alternateLives.map((life, index) => (
            <figure className="landing-preview__life" key={life.id}>
              <img src={life.image} alt="" />
              <figcaption><i>0{index + 1}</i>{life.title.replace('The ', '')}</figcaption>
            </figure>
          ))}
        </div>
      </aside>
      <div className="landing-bottom" aria-hidden="true">
        <span>A PLACE FOR THE PERSON YOU MIGHT HAVE BEEN</span>
        <span className="landing-bottom__coordinates">40°43&apos; N &nbsp; 73°59&apos; W</span>
      </div>
    </section>
  )
}

export default LandingScreen
