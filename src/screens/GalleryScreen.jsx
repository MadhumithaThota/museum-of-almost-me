import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import ScreenHeader from '../components/ScreenHeader.jsx'
import { alternateLives } from '../data/alternateLives.js'

const galleryTabs = [
  { id: 'lives', label: 'My Alternate Lives' },
  { id: 'letters', label: 'My Letters' },
  { id: 'butterfly', label: 'Butterfly Effect' },
  { id: 'possibilities', label: 'My Possibilities' },
]

function GalleryScreen({ activeTab, onTabChange, onSelectLife, onBack, onPossibilities }) {
  return (
    <section className="gallery-screen">
      <div className="gallery-atmosphere" aria-hidden="true" />
      <ScreenHeader onBack={onBack} backLabel="Your story" eyebrow="THE WEST WING · LEVEL 01" />
      <div className="gallery-heading">
        <span className="eyebrow">A COLLECTION OF WHAT-IFS</span>
        <h1>Somewhere, <em>you began.</em></h1>
        <p>Three lives. A thousand little moments. Each one, unmistakably you.</p>
      </div>

      <nav className="gallery-tabs" aria-label="Museum collections">
        {galleryTabs.map((tab) => (
          <button
            aria-pressed={activeTab === tab.id}
            className={activeTab === tab.id ? 'is-active' : ''}
            key={tab.id}
            type="button"
            onClick={() => tab.id === 'possibilities' ? onPossibilities() : onTabChange(tab.id)}
          >
            {tab.label}
            {activeTab === tab.id && <span className="gallery-tabs__indicator" />}
          </button>
        ))}
      </nav>

      {activeTab === 'lives' && (
        <div className="exhibit-grid">
          {alternateLives.map((life, index) => (
            <article
              className="exhibit-card"
              key={life.id}
              style={{ '--exhibit-image': `url("${life.image}")` }}
            >
              <span className="exhibit-card__number">0{index + 1} <i>—</i> THE LIFE THAT MIGHT HAVE BEEN</span>
              <div className="exhibit-card__content">
                <span className="exhibit-card__ornament"><span /></span>
                <h2>{life.title}</h2>
                <p>{life.tagline}</p>
                <button className="text-button" type="button" onClick={() => onSelectLife(life)}>
                  Explore this life <Icon name="arrow-right" size={16} />
                </button>
              </div>
              <span className="exhibit-card__glow" aria-hidden="true" />
            </article>
          ))}
        </div>
      )}

      {activeTab === 'letters' && (
        <div className="letter-collection">
          <div className="letter-collection__intro">
            <span className="eyebrow"><Icon name="mail" size={15} /> POSTMARKS FROM ELSEWHERE</span>
            <h2>Letters from the lives you almost lived.</h2>
            <p>Each one has something only you might need to hear.</p>
          </div>
          <div className="letter-preview-grid">
            {alternateLives.map((life) => (
              <button className="letter-preview" key={life.id} type="button" onClick={() => onSelectLife(life, 'letter')}>
                <span className="letter-preview__mark"><BrandMark compact /></span>
                <span className="letter-preview__from">A LETTER FROM</span>
                <strong>{life.title}</strong>
                <span className="letter-preview__line" />
                <span className="letter-preview__excerpt">“{life.letter.slice(0, 94)}...”</span>
                <span className="letter-preview__open">Open letter <Icon name="arrow-up-right" size={15} /></span>
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'butterfly' && (
        <div className="butterfly-collection">
          <div className="butterfly-collection__title">
            <span className="eyebrow"><Icon name="sparkle" size={15} /> SMALL MOMENTS, OTHER WORLDS</span>
            <h2>One little choice.<br /><em>A thousand echoes.</em></h2>
            <p>In every life, a small moment changes the shape of everything that follows.</p>
          </div>
          <div className="butterfly-timeline">
            <article><span>THE MOMENT</span><strong>You said yes to the unfamiliar.</strong><p>A new city, a borrowed camera, a question you couldn&apos;t stop asking.</p></article>
            <span className="butterfly-timeline__stem" aria-hidden="true" />
            <article><span>THE RIPPLE</span><strong>Someone else saw a door open.</strong><p>A stranger became a collaborator. An idea became a story worth sharing.</p></article>
            <span className="butterfly-timeline__stem" aria-hidden="true" />
            <article><span>THE ECHO</span><strong>The world grew by one possibility.</strong><p>Not every beginning is loud. Some change everything quietly.</p></article>
          </div>
        </div>
      )}

      <footer className="gallery-footer">
        <span><span className="gallery-footer__dot" /> A QUIET PLACE TO WONDER</span>
        <span>YOUR ALTERNATE LIVES ARE IMAGINED, NOT PREDICTIONS</span>
      </footer>
    </section>
  )
}

export default GalleryScreen
