import { useState } from 'react'
import BrandMark from './BrandMark.jsx'
import Icon from './Icon.jsx'
import {
  confirmAccountCode,
  resendAccountCode,
  signInWithAccount,
  signUpWithProfile,
} from '../services/museumApi.js'

function AuthModal({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState('signIn')
  const [username, setUsername] = useState('')
  const [callName, setCallName] = useState('')
  const [gender, setGender] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const handleSignIn = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)

    try {
      const result = await signInWithAccount({
        email,
        password,
      })

      if (result.nextStep?.signInStep === 'DONE') {
        await onAuthenticated()
        onClose()
      } else if (result.nextStep?.signInStep === 'CONFIRM_SIGN_UP') {
        setMode('confirm')
        setNotice('Check your email for the verification code to finish activating your account.')
      } else {
        setError(`Additional verification required: ${result.nextStep?.signInStep || 'unknown step'}`)
      }
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Check your email and password.')
    } finally {
      setBusy(false)
    }
  }

  const handleSignUp = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)

    const cleanEmail = email.trim()
    const cleanUsername = username.trim()
    const cleanCallName = callName.trim()

    if (!cleanUsername || !cleanCallName) {
      setError('Please choose both a username and what you want to be called.')
      setBusy(false)
      return
    }

    if (gender !== 'Female' && gender !== 'Male') {
      setError('Please select Female or Male to continue.')
      setBusy(false)
      return
    }

    try {
      const result = await signUpWithProfile({
        email: cleanEmail,
        password,
        username: cleanUsername,
        callName: cleanCallName,
        gender,
      })

      if (result.nextStep?.signUpStep === 'CONFIRM_SIGN_UP') {
        setMode('confirm')
        setNotice('A 6-digit verification code has been sent to your email.')
      } else if (result.isSignUpComplete) {
        const signInResult = await signInWithAccount({ email: cleanEmail, password })
        if (signInResult.nextStep?.signInStep === 'DONE') {
          await onAuthenticated()
          onClose()
        }
      }
    } catch (err) {
      setError(err?.message || 'Could not create account. Check password requirements.')
    } finally {
      setBusy(false)
    }
  }

  const handleConfirm = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)

    try {
      await confirmAccountCode({
        email,
        code,
      })

      if (password) {
        const signInResult = await signInWithAccount({
          email,
          password,
        })
        if (signInResult.nextStep?.signInStep === 'DONE') {
          await onAuthenticated()
          onClose()
          return
        }
      }

      setMode('signIn')
      setNotice('Email verified. You can now sign in.')
    } catch (err) {
      setError(err?.message || 'Invalid verification code.')
    } finally {
      setBusy(false)
    }
  }

  const handleResend = async () => {
    if (!email.trim()) return
    setError('')
    setNotice('')
    setBusy(true)

    try {
      await resendAccountCode({ email })
      setNotice('Sent a fresh verification code to your email.')
    } catch (err) {
      setError(err?.message || 'Unable to resend verification code.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-backdrop" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="auth-modal">
        <div className="auth-modal__header">
          <BrandMark />
          <button
            className="circle-icon-btn"
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
          >
            <Icon name="close" size={15} />
          </button>
        </div>

        <h2 id="auth-modal-title">
          {mode === 'signIn' && 'Return to your museum'}
          {mode === 'signUp' && 'Keep your exhibits forever'}
          {mode === 'confirm' && 'Verify your email'}
        </h2>
        <p className="auth-modal__subtitle">
          {mode === 'signIn' && 'Sign in to revisit your generated lives, letters, and saved steps.'}
          {mode === 'signUp' && 'Create a personal archive synced across sessions.'}
          {mode === 'confirm' && `Enter the verification code sent to ${email || 'your email'}.`}
        </p>

        {mode !== 'confirm' && (
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signIn'}
              className={mode === 'signIn' ? 'is-active' : ''}
              onClick={() => {
                setMode('signIn')
                setError('')
                setNotice('')
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signUp'}
              className={mode === 'signUp' ? 'is-active' : ''}
              onClick={() => {
                setMode('signUp')
                setError('')
                setNotice('')
              }}
            >
              Create Account
            </button>
          </div>
        )}

        {error && <p className="auth-feedback auth-feedback--error" role="alert">{error}</p>}
        {notice && <p className="auth-feedback auth-feedback--notice" role="status">{notice}</p>}

        {mode === 'signIn' && (
          <form className="auth-form" onSubmit={handleSignIn}>
            <label>
              <span>Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label>
              <span>Password</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>
            <button className="button auth-submit" type="submit" disabled={busy}>
              <span>{busy ? 'Signing in...' : 'Sign In'}</span>
              <Icon name="arrow-right" size={16} />
            </button>
          </form>
        )}

        {mode === 'signUp' && (
          <form className="auth-form" onSubmit={handleSignUp}>
            <div className="auth-form__row">
              <label>
                <span>Username</span>
                <input
                  type="text"
                  required
                  maxLength={30}
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="stargazer"
                />
              </label>
              <label>
                <span>What should we call you?</span>
                <input
                  type="text"
                  required
                  maxLength={40}
                  autoComplete="nickname"
                  value={callName}
                  onChange={(e) => setCallName(e.target.value)}
                  placeholder="Preferred name"
                />
              </label>
            </div>
            <div className="auth-gender-field">
              <span className="auth-gender-field__label">Gender</span>
              <div className="gender-pills" role="radiogroup" aria-label="Gender">
                {['Female', 'Male'].map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={gender === option}
                    className={`gender-pill${gender === option ? ' is-selected' : ''}`}
                    onClick={() => {
                      setGender(option)
                      if (error) setError('')
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
            <label>
              <span>Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label>
              <span>Password</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower, number, symbol"
              />
            </label>
            <button className="button auth-submit" type="submit" disabled={busy}>
              <span>{busy ? 'Creating account...' : 'Create Account'}</span>
              <Icon name="sparkle" size={16} />
            </button>
          </form>
        )}

        {mode === 'confirm' && (
          <form className="auth-form" onSubmit={handleConfirm}>
            <label>
              <span>Verification Code</span>
              <input
                type="text"
                inputMode="numeric"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
              />
            </label>
            <button className="button auth-submit" type="submit" disabled={busy}>
              <span>{busy ? 'Verifying...' : 'Verify & Continue'}</span>
              <Icon name="check" size={16} />
            </button>
            <div className="auth-secondary-actions">
              <button type="button" onClick={handleResend} disabled={busy}>
                Resend code
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signIn')
                  setError('')
                }}
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default AuthModal
