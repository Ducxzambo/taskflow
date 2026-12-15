import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthIcon } from './AuthIcon'
import googleIcon from '../../assets/google-g.png'
import { authErrorMessage, beginGoogleSignIn, googleSignInError, register } from './authApi'
import { useAuth } from './authContext'
import type { AuthNotice } from './authContext'
import { currentPasswordFieldError, emailFieldError, newPasswordRules } from './authFormValidation'
import { rememberGoogleAttempt } from './googleNavigation'

type Fields = { email: string; password: string }

export function TaskFlowBrand() {
  return <div className="tf-brand"><span className="tf-brand-mark"><AuthIcon name="check" size={23} /></span><span>TaskFlow</span></div>
}

function WorkspaceArtwork() {
  return (
    <div className="tf-art" aria-hidden="true">
      <div className="tf-art-orbit tf-art-orbit-outer" />
      <div className="tf-art-orbit tf-art-orbit-inner" />
      <div className="tf-art-window">
        <div className="tf-art-top"><i /><i /><i /></div>
        <div className="tf-art-workspace">
          <div className="tf-art-sidebar"><i /><i /><i /><i /></div>
          <div className="tf-art-content">
            <i className="tf-art-heading" />
            <div className="tf-art-cards"><i /><i /><i /></div>
            <div className="tf-art-progress"><i /><i /><i /></div>
            <div className="tf-art-rows"><i /><i /><i /></div>
          </div>
        </div>
      </div>
      <span className="tf-art-shield"><AuthIcon name="shield" size={36} /></span>
      <span className="tf-art-check"><AuthIcon name="check" size={21} /></span>
    </div>
  )
}

export function PasswordRequirements({ value, currentPassword }: { value: string; currentPassword?: string }) {
  return <ul className="tf-password-rules">
    {newPasswordRules(value, currentPassword).map(({ label, met }) => {
      const complete = !!value && met
      return <li key={label} className={complete ? 'tf-rule-met' : undefined}>
        <span aria-hidden="true">{complete ? <AuthIcon name="check" size={14} /> : '○'}</span>
        <span className="tf-rule-status">{complete ? 'Met. ' : 'Pending. '}</span>{label}
      </li>
    })}
  </ul>
}

export function PasswordField({ id, label, value, autoComplete, readOnly, error, hint, update }: {
  id: string
  label: string
  value: string
  autoComplete: 'current-password' | 'new-password'
  readOnly: boolean
  error?: string
  hint: ReactNode
  update: (value: string) => void
}) {
  const [visible, setVisible] = useState(false)
  const message = error ?? hint

  return (
    <div className="tf-field">
      <label htmlFor={id}>{label}</label>
      <div className="tf-input-wrap">
        <AuthIcon name="lock" size={17} />
        <input id={id} type={visible ? 'text' : 'password'} autoComplete={autoComplete}
          value={value} onChange={(event) => update(event.target.value)} readOnly={readOnly}
          aria-required="true" aria-invalid={!!error} aria-describedby={`${id}-message`} />
        <button type="button" className="tf-password-toggle" onClick={() => setVisible(!visible)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-controls={id}>
          <AuthIcon name={visible ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </div>
      <div id={`${id}-message`} className={error ? 'tf-field-error' : 'tf-hint'} role={error ? 'alert' : undefined}>{message}</div>
    </div>
  )
}

export function EmailField({ value, update, readOnly, error, hint }: {
  hint: string
  value: string
  update: (value: string) => void
  readOnly: boolean
  error?: string
}) {
  return <div className="tf-field">
    <label htmlFor="email">Email</label>
    <div className="tf-input-wrap"><AuthIcon name="mail" size={17} />
      <input id="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
        placeholder="you@example.com" value={value} readOnly={readOnly} aria-required="true"
        onChange={(event) => update(event.target.value)} aria-invalid={!!error}
        aria-describedby={error ? 'email-error' : 'email-hint'} />
    </div>
    {error ? <p className="tf-field-error" id="email-error" role="alert">{error}</p>
      : <p className="tf-hint" id="email-hint">{hint}</p>}
  </div>
}

export function AuthPage({ mode, returnTo = '/account' }: { mode: 'login' | 'register'; returnTo?: string }) {
  const isRegister = mode === 'register'
  const { state } = useLocation()
  const googleNotice = state?.googleNotice
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const [fields, setFields] = useState<Fields>({ email: '', password: '' })
  const [attempted, setAttempted] = useState(false)
  const emailError = emailFieldError(fields.email, mode)
  const passwordError = isRegister ? undefined : currentPasswordFieldError(fields.password)
  const [feedback, setFeedback] = useState<AuthNotice | null>(
    typeof googleNotice?.message === 'string' && (googleNotice.kind === 'error' || googleNotice.kind === 'info')
      ? { kind: googleNotice.kind, message: googleNotice.message }
      : null,
  )
  const [submitting, setSubmitting] = useState(false)
  const [googleStarting, setGoogleStarting] = useState(false)
  const [showSessionMessage, setShowSessionMessage] = useState(true)

  const message = feedback ?? (showSessionMessage && !isRegister && session.status === 'signedOut' ? session.notice : undefined)

  useEffect(() => {
    if (!googleStarting) return
    function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return
      setGoogleStarting(false)
      setFeedback({ kind: 'info', message: 'You are back in TaskFlow. You can try signing in with Google again.' })
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [googleStarting])

  async function startGoogle() {
    if (submitting || googleStarting) return
    setGoogleStarting(true)
    setShowSessionMessage(false)
    setFeedback(null)
    try {
      const url = new URL(await beginGoogleSignIn())
      if (url.origin !== 'https://accounts.google.com') throw new Error('Unexpected Google authorization origin')
      rememberGoogleAttempt(mode, returnTo)
      window.location.assign(url.href)
    } catch (error) {
      setGoogleStarting(false)
      setFeedback({ kind: 'error', message: googleSignInError(error) })
    }
  }

  function update(key: keyof Fields, value: string) {
    setFields((current) => ({ ...current, [key]: value }))
    if (feedback?.kind === 'error') setFeedback(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || googleStarting) return

    const form = event.currentTarget
    setShowSessionMessage(false)
    setFeedback(null)
    setAttempted(true)
    const firstError = emailError ? 'email' : passwordError ? 'password' : undefined
    if (firstError) {
      form.querySelector<HTMLInputElement>(`#${firstError}`)?.focus()
      return
    }

    const email = fields.email.trim()
    setSubmitting(true)
    try {
      if (isRegister) {
        await register(email)
        navigate('/verify-email', { replace: true, state: { requested: true, email } })
      } else {
        await signIn({ email, password: fields.password })
        navigate(returnTo, { replace: true })
      }
    } catch (error) {
      setFeedback({ kind: 'error', message: authErrorMessage(error, mode) })
    } finally {
      setSubmitting(false)
    }
  }

  const title = isRegister ? 'Create account' : 'Sign in'

  return (
    <div className="tf-public">
      <header className="tf-public-header">
        <div className="tf-public-header-inner">
          <Link to="/" className="tf-brand-link"><TaskFlowBrand /></Link>
          <Link className="tf-header-action" to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create account'}<AuthIcon name="arrow" size={15} /></Link>
        </div>
      </header>
      <main className="tf-public-main">
        <div className="tf-auth-layout">
          <section className="tf-form-card" aria-labelledby="auth-title">
            <span className="tf-section-icon"><AuthIcon name={isRegister ? 'user' : 'lock'} size={23} /></span>
            <div className="tf-form-intro">
              <h1 id="auth-title">{title}</h1>
              <p>{isRegister ? 'Enter your email to get a verification link and set up your account.' : 'Sign in to continue to your workspace.'}</p>
            </div>
            {message && <div className={`tf-notice tf-notice-${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
              {message.kind !== 'info' && <AuthIcon name={message.kind === 'error' ? 'alert' : 'check'} size={18} />}{message.message}
            </div>}
            <form className="tf-auth-form" onSubmit={(event) => void submit(event)} noValidate aria-busy={submitting}>
              <EmailField value={fields.email} readOnly={submitting} error={attempted ? emailError : undefined}
                hint={isRegister ? 'Use a valid email address you can access to open the verification link.' : 'Enter the email address you registered with.'}
                update={(value) => update('email', value)} />
              {!isRegister && <PasswordField id="password" label="Password" autoComplete="current-password"
                hint="Enter your TaskFlow account password."
                value={fields.password} readOnly={submitting} error={attempted ? passwordError : undefined} update={(value) => update('password', value)} />}
              <button type="submit" className="tf-button tf-button-primary" disabled={submitting || googleStarting}>
                {submitting ? <><span className="tf-spinner" />{isRegister ? 'Sending request...' : 'Signing in...'}</> : <>{isRegister ? 'Send verification link' : title}<AuthIcon name="arrow" size={18} /></>}
              </button>
              {!isRegister && <Link className="tf-verification-link" to="/verify-email">Resend verification link</Link>}
              {!isRegister && <Link className="tf-verification-link" to="/forgot-password" state={{ email: fields.email.trim() }}>Forgot password?</Link>}
            </form>
            <div className="tf-auth-divider"><span>or</span></div>
            <button type="button" className="tf-button tf-google-button" disabled={submitting || googleStarting}
              aria-busy={googleStarting} onClick={() => void startGoogle()}>
              {googleStarting ? <span className="tf-spinner" /> : <img src={googleIcon} alt="" width="20" height="20" />}
              {googleStarting ? 'Redirecting to Google...' : 'Sign in with Google'}
            </button>
          </section>
          <WorkspaceArtwork />
        </div>
      </main>
    </div>
  )
}
