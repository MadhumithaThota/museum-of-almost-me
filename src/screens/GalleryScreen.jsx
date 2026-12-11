import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { alternateLives } from '../data/alternateLives.js'

const galleryTabs = [
  { id: 'lives', label: 'My Alternate Lives', icon: 'star' },
  { id: 'letters', label: 'My Letters', icon: 'mail' },
  { id: 'butterfly', label: 'Butterfly Effect', icon: 'butterfly' },
  { id: 'possibilities', label: 'My Possibilities', icon: 'sparkle' },
]

function GalleryScreen({ activeTab, onTabChange, onSelectLife, onBack, onPossibilities }) {
  return (
    <section className="gallery-screen">
      <header className="gallery-topbar">
        <BrandMark />

        <nav className="gallery-tabs" aria-label="Museum collections">
          {galleryTabs.map((tab) => (
            <button
              aria-pressed={activeTab === tab.id}
              className={activeTab === tab.id ? 'is-active' : ''}
              key={tab.id}
              type="button"
              onClick={() => (tab.id === 'possibilities' ? onPossibilities() : onTabChange(tab.id))}
            >
              <Icon name={tab.icon} size={14} />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <div className="gallery-topbar__actions">
          <button
            className="circle-icon-btn"
            type="button"
            onClick={onBack}
            aria-label="Back to your story"
            title="Back to your story"
          >
            <Icon name="arrow-left" size={15} />
          </button>
          <span className="gallery-avatar" aria-hidden="true">Y</span>
        </div>
      </header>

      {activeTab === 'lives' && (
        <div className="gallery-stage">
          <h1 className="gallery-stage__title">Choose a life path to explore</h1>
          <div className="exhibit-grid">
            {alternateLives.map((life) => (
              <article className="exhibit-card" key={life.id}>
                <h2>{life.title}</h2>
                <p>{life.tagline}</p>
                <button className="exhibit-card__btn" type="button" onClick={() => onSelectLife(life)}>
                  <span>Explore</span>
                  <Icon name="arrow-right" size={14} />
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'letters' && (
        <div className="letter-collection">
          <div className="letter-collection__intro">
            <h2>Letters from the lives you almost lived.</h2>
            <p>Each one has something only you might need to hear.</p>
          </div>
          <div className="letter-preview-grid">
            {alternateLives.map((life) => (
              <button className="letter-preview" key={life.id} type="button" onClick={() => onSelectLife(life, 'letter')}>
                <span className="letter-preview__from">A LETTER FROM</span>
                <strong>{life.title}</strong>
                <span className="letter-preview__excerpt">“{life.letter.slice(0, 96)}...”</span>
                <span className="letter-preview__open">Open letter <Icon name="arrow-up-right" size={15} /></span>
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'butterfly' && (
        <div className="butterfly-collection">
          <div className="butterfly-collection__title">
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
    </section>
  )
}

export default GalleryScreen
