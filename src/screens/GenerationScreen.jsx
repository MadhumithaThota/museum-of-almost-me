import { useEffect, useRef, useState } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import Icon from '../components/Icon.jsx'
import {
  getMuseumGenerationJob,
  materializeMuseumGenerationJob,
  retryMuseumGenerationJob,
  startMuseumGenerationJob,
} from '../services/museumApi.js'

const POLL_INTERVAL_MS = 5000

function GenerationScreen({
  story,
  userGender = '',
  language = 'en',
  isAuthenticated,
  jobId: initialJobId = '',
  idempotencyKey = '',
  onJobCreated,
  onComplete,
  onBack,
}) {
  const [jobId, setJobId] = useState(initialJobId)
  const [job, setJob] = useState(null)
  const [error, setError] = useState('')
  const [networkIssue, setNetworkIssue] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [retrying, setRetrying] = useState(false)
  const onCompleteRef = useRef(onComplete)
  const onJobCreatedRef = useRef(onJobCreated)

  useEffect(() => { onCompleteRef.current = onComplete }, [onComplete])
  useEffect(() => { onJobCreatedRef.current = onJobCreated }, [onJobCreated])

  useEffect(() => {
    let cancelled = false
    let timer
    let consecutiveNetworkFailures = 0

    const publishStatus = async (nextJob) => {
      if (cancelled) return false
      setJob(nextJob)
      setError('')
      setNetworkIssue(false)
      consecutiveNetworkFailures = 0
      if (nextJob.status === 'COMPLETED') {
        try {
          const museum = await materializeMuseumGenerationJob(nextJob, story, {
            gender: userGender,
            language: nextJob.language || language,
            isAuthenticated,
          })
          if (!cancelled) onCompleteRef.current(museum)
        } catch (err) {
          if (!cancelled) setError(err?.message || 'Your museum is ready, but could not be saved yet.')
        }
        return true
      }
      if (nextJob.status === 'FAILED') {
        setError(nextJob.errorMessage || 'Generation paused. You can retry this museum safely.')
        return true
      }
      if (nextJob.status === 'CANCELLED') {
        setError('This museum generation was cancelled.')
        return true
      }
      return false
    }

    const poll = async (activeJobId) => {
      if (cancelled) return
      try {
        const nextJob = await getMuseumGenerationJob(activeJobId, { isAuthenticated })
        const stopped = await publishStatus(nextJob)
        if (!cancelled && !stopped) timer = window.setTimeout(() => poll(activeJobId), POLL_INTERVAL_MS)
      } catch {
        if (cancelled) return
        consecutiveNetworkFailures += 1
        if (consecutiveNetworkFailures >= 2) setNetworkIssue(true)
        const delay = Math.min(POLL_INTERVAL_MS * consecutiveNetworkFailures, 15000)
        timer = window.setTimeout(() => poll(activeJobId), delay)
      }
    }

    const begin = async () => {
      try {
        let activeJobId = jobId
        if (!activeJobId) {
          const key = idempotencyKey || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
          const started = await startMuseumGenerationJob(story, {
            gender: userGender,
            language,
            idempotencyKey: key,
            isAuthenticated,
          })
          if (cancelled) return
          activeJobId = started.jobId
          setJobId(activeJobId)
          onJobCreatedRef.current?.(activeJobId, story)
          await publishStatus(started)
        }
        if (!cancelled) await poll(activeJobId)
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Unable to start museum generation.')
      }
    }

    begin()
    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
    }
  }, [story, userGender, language, isAuthenticated, jobId, idempotencyKey, attempt])

  const retry = async () => {
    if (!jobId || retrying) return
    setRetrying(true)
    setError('')
    try {
      const nextJob = await retryMuseumGenerationJob(jobId, { isAuthenticated })
      setJob(nextJob)
      setAttempt((value) => value + 1)
    } catch (err) {
      setError(err?.message || 'Unable to retry museum generation.')
    } finally {
      setRetrying(false)
    }
  }

  const progress = Math.max(0, Math.min(100, Number(job?.progressPercentage) || 0))
  const failed = job?.status === 'FAILED' || Boolean(error)
  const activeStageLabel = progress >= 94
    ? 'Finishing your museum…'
    : progress >= 60
      ? 'Bringing your exhibits together…'
      : progress >= 18
        ? 'Crafting stories…'
        : 'Creating paths…'

  return (
    <section className="generation-screen" aria-live="polite">
      <header className="generation-header">
        <button className="circle-icon-btn" type="button" onClick={onBack} aria-label="Go back"><Icon name="arrow-left" size={16} /></button>
        <BrandMark />
      </header>
      <div className="generation-copy">
        {failed ? (
          <div className="generation-error">
            <h1>{job?.status === 'FAILED' ? 'The portal paused for a moment' : 'Your museum is ready to recover'}</h1>
            <p className="generation-error__message" role="alert">{error}</p>
            <div className="generation-error__actions">
              {job?.status === 'FAILED' && <button className="button story-form__submit" type="button" disabled={retrying} onClick={retry}><Icon name="refresh" size={15} /><span>{retrying ? 'Retrying…' : 'Retry generation'}</span></button>}
              {job?.status === 'COMPLETED' && <button className="button story-form__submit" type="button" onClick={() => setAttempt((value) => value + 1)}><Icon name="refresh" size={15} /><span>Retry saving museum</span></button>}
              <button className="pill-back-btn" type="button" onClick={onBack}><span>Return to your story</span></button>
            </div>
          </div>
        ) : (
          <>
            <h1>Creating your Museum of Almost Me...</h1>
            {networkIssue && <p className="generation-network-note" role="status">Connection interrupted. We’ll reconnect automatically.</p>}
            <div className="generation-loader" role="progressbar" aria-label="Museum generation progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
              <span className="generation-runner" aria-hidden="true" />
            </div>
            <p className="generation-stage-label" key={activeStageLabel}>{activeStageLabel}</p>
            <p className="generation-percentage">{progress}%</p>
            <button className="generation-continue" type="button" onClick={onBack}>Continue in the background</button>
          </>
        )}
      </div>
    </section>
  )
}

export default GenerationScreen
