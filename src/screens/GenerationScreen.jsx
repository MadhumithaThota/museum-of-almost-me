import { useEffect, useRef, useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import { generateAndSaveMuseum } from '../services/museumApi.js'

function GenerationScreen({
  story,
  userGender = '',
  isAuthenticated,
  onComplete,
  onBack,
  onUseSample,
}) {
  const [error, setError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    let cancelled = false

    generateAndSaveMuseum(story, { gender: userGender, isAuthenticated })
      .then((museum) => {
        if (!cancelled) {
          onCompleteRef.current(museum)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err?.message || 'Unable to curate your museum right now. Please try again.',
          )
        }
      })

    return () => {
      cancelled = true
    }
  }, [story, userGender, isAuthenticated, retryCount])

  return (
    <section className="generation-screen" role="status" aria-live="polite">
      <header className="generation-header">
        <BrandMark />
      </header>
      <div className="generation-copy">
        {!error ? (
          <>
            <h1>
              Creating your<br />
              Museum of Almost Me...
            </h1>
            <p>
              Curating three alternate paths with Amazon Bedrock,<br />
              one possibility at a time...
            </p>
            <div className="generation-progress" aria-label="Preparing your museum">
              <span />
            </div>
          </>
        ) : (
          <div className="generation-error">
            <h1>The portal paused for a moment</h1>
            <p className="generation-error__message" role="alert">{error}</p>
            <div className="generation-error__actions">
              <button
                className="button story-form__submit"
                type="button"
                onClick={() => {
                  setError('')
                  setRetryCount((count) => count + 1)
                }}
              >
                <Icon name="refresh" size={15} />
                <span>Try Again</span>
              </button>
              <button className="pill-back-btn" type="button" onClick={onUseSample}>
                <span>Explore Sample Museum</span>
              </button>
              <button className="pill-back-btn" type="button" onClick={onBack}>
                <Icon name="arrow-left" size={14} />
                <span>Edit Story</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

export default GenerationScreen
