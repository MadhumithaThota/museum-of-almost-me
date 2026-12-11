import BrandMark from '../components/BrandMark.jsx'

function GenerationScreen() {
  return (
    <section className="generation-screen" role="status" aria-live="polite">
      <header className="generation-header">
        <BrandMark />
      </header>
      <div className="generation-copy">
        <h1>
          Creating your<br />
          Museum of Almost Me...
        </h1>
        <p>
          Exploring alternate paths,<br />
          one possibility at a time...
        </p>
        <div className="generation-progress" aria-label="Preparing your museum">
          <span />
        </div>
      </div>
    </section>
  )
}

export default GenerationScreen
