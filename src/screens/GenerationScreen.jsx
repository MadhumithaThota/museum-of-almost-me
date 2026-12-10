import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'

function GenerationScreen() {
  return (
    <section className="generation-screen" role="status" aria-live="polite">
      <div className="generation-screen__stars" aria-hidden="true" />
      <header className="generation-header">
        <BrandMark />
        <span className="generation-header__label">A MUSEUM BETWEEN WORLDS</span>
      </header>
      <div className="generation-screen__light" aria-hidden="true" />
      <div className="portal-scene" aria-hidden="true">
        <div className="portal-scene__halo portal-scene__halo--outer" />
        <div className="portal-scene__halo portal-scene__halo--blue" />
        <div className="portal-scene__halo portal-scene__halo--inner" />
        <div className="portal-scene__opening" />
        <div className="portal-scene__silhouette">
          <span className="portal-scene__head" />
          <span className="portal-scene__body" />
        </div>
        <span className="portal-particle portal-particle--one" />
        <span className="portal-particle portal-particle--two" />
        <span className="portal-particle portal-particle--three" />
        <span className="portal-particle portal-particle--four" />
        <span className="memory-fragment memory-fragment--one">
          <img src="https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=180&q=75" alt="" />
        </span>
        <span className="memory-fragment memory-fragment--two">
          <img src="https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=180&q=75" alt="" />
        </span>
        <span className="memory-fragment memory-fragment--three">
          <img src="https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=180&q=75" alt="" />
        </span>
        <span className="memory-fragment memory-fragment--four">
          <Icon name="sparkle" size={21} />
        </span>
      </div>
      <div className="generation-copy">
        <span className="eyebrow"><Icon name="sparkle" size={14} /> AN ALTERNATE LIFE IS TAKING SHAPE</span>
        <h1>Creating your Museum of Almost Me<span className="ellipsis">...</span></h1>
        <p>Exploring alternate paths, one possibility at a time...</p>
        <div className="generation-progress" aria-label="Preparing your museum">
          <span />
        </div>
        <div className="generation-foot">
          <span>GATHERING YOUR WHAT-IFS</span>
          <span>PLEASE STAY A MOMENT</span>
        </div>
        <p className="demo-note">Preview mode — this collection uses sample exhibits; AI generation isn&apos;t connected yet.</p>
      </div>
    </section>
  )
}

export default GenerationScreen
