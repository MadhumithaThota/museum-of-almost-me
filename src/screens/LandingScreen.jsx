import { lazy, Suspense, useRef } from 'react'
import AccountBar from '../components/AccountBar.jsx'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'

const MuseumScene = lazy(() => import('../components/3d/MuseumScene.jsx'))

function LandingScreen({ onBegin, user, onOpenAuth, onSignOut }) {
  const screenRef = useRef(null)

  return (
    <section className="landing-screen" id="top" ref={screenRef}>
      <div className="landing-screen__image" aria-hidden="true" />
      <Suspense fallback={null}>
        <MuseumScene eventSource={screenRef} />
      </Suspense>
      <div className="landing-screen__grain" aria-hidden="true" />

      <div className="landing-account-corner">
        <AccountBar user={user} onOpenAuth={onOpenAuth} onSignOut={onSignOut} />
      </div>

      <header className="landing-header">
        <div className="landing-header__brand">
          <BrandMark compact />
          <h1>The Museum<br /><em>of Almost Me</em></h1>
        </div>
        <p className="landing-header__subtitle">
          A museum of all the lives you could have lived.
        </p>
      </header>

      <div className="landing-content">
        <p className="landing-content__description">
          Explore the different versions of yourself —<br />
          the dreams you followed, the paths you didn&apos;t,<br />
          and the possibilities that still exist.
        </p>
        <button className="button landing-content__button journey-primary" type="button" onClick={onBegin}>
          <span>Begin Your Journey</span>
          <Icon name="arrow-right" size={17} />
        </button>
      </div>
    </section>
  )
}

export default LandingScreen
