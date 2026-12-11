import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthIcon } from './AuthIcon'
import { authErrorMessage, register } from './authApi'
import { useAuth } from './authContext'
import type { AuthNotice } from './authContext'

type Fields = { fullName: string; email: string; password: string; confirmPassword: string }
type FieldErrors = Partial<Record<keyof Fields, string>>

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

export function PasswordField({ id, label, value, autoComplete, error, hint, update }: {
  id: string
  label: string
  value: string
  autoComplete: 'current-password' | 'new-password'
  error?: string
  hint?: string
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
          value={value} onChange={(event) => update(event.target.value)} required
          aria-invalid={!!error} aria-describedby={message ? `${id}-message` : undefined} />
        <button type="button" className="tf-password-toggle" onClick={() => setVisible(!visible)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-controls={id}>
          <AuthIcon name={visible ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </div>
      {message && <p id={`${id}-message`} className={error ? 'tf-field-error' : 'tf-hint'}>{message}</p>}
    </div>
  )
}

function validate(fields: Fields, isRegister: boolean) {
  const errors: FieldErrors = {}
  const name = fields.fullName.trim()

  if (isRegister && (name.length < 2 || name.length > 100)) errors.fullName = 'Enter a full name between 2 and 100 characters.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = 'Enter a valid email address.'
  if (!fields.password) errors.password = 'Enter your password.'
  else if (isRegister && fields.password.length < 8) errors.password = 'Password must contain at least 8 characters.'
  else if (new TextEncoder().encode(fields.password).length > 72) errors.password = 'Password must not exceed 72 bytes.'
  if (isRegister && !fields.confirmPassword) errors.confirmPassword = 'Confirm your password.'
  else if (isRegister && fields.confirmPassword !== fields.password) errors.confirmPassword = 'Passwords do not match.'

  return errors
}

export function AuthPage({ mode, returnTo = '/account' }: { mode: 'login' | 'register'; returnTo?: string }) {
  const isRegister = mode === 'register'
  const { state } = useLocation()
  const registeredEmail = !isRegister && typeof state?.registeredEmail === 'string' ? state.registeredEmail : ''
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const [fields, setFields] = useState<Fields>({ fullName: '', email: registeredEmail, password: '', confirmPassword: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [feedback, setFeedback] = useState<AuthNotice | null>(
    registeredEmail ? { kind: 'success', message: 'Account created. You can now sign in.' } : null,
  )
  const [submitting, setSubmitting] = useState(false)
  const [showSessionMessage, setShowSessionMessage] = useState(true)

  const message = feedback ?? (showSessionMessage && !isRegister && session.status === 'signedOut' ? session.notice : undefined)

  function update(key: keyof Fields, value: string) {
    setFields((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    setShowSessionMessage(false)
    setFeedback(null)
    const nextErrors = validate(fields, isRegister)
    setErrors(nextErrors)
    const firstError = Object.keys(nextErrors)[0]
    if (firstError) {
      event.currentTarget.querySelector<HTMLElement>(`#${firstError}`)?.focus()
      return
    }

    const email = fields.email.trim()
    setSubmitting(true)
    try {
      if (isRegister) {
        await register({ fullName: fields.fullName.trim(), email, password: fields.password })
        navigate('/login', { replace: true, state: { registeredEmail: email } })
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
              <p>{isRegister ? 'Create a TaskFlow account to get started.' : 'Sign in to continue to your workspace.'}</p>
            </div>
            {message && <div className={`tf-notice tf-notice-${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
              <AuthIcon name={message.kind === 'error' ? 'alert' : 'check'} size={18} />{message.message}
            </div>}
            <form className="tf-auth-form" onSubmit={(event) => void submit(event)} noValidate aria-busy={submitting}>
              {isRegister && <div className="tf-field">
                <label htmlFor="fullName">Full name</label>
                <div className="tf-input-wrap"><AuthIcon name="user" size={17} />
                  <input id="fullName" autoComplete="name" value={fields.fullName} required
                    onChange={(event) => update('fullName', event.target.value)} aria-invalid={!!errors.fullName}
                    aria-describedby={errors.fullName ? 'full-name-error' : undefined} />
                </div>
                {errors.fullName && <p className="tf-field-error" id="full-name-error">{errors.fullName}</p>}
              </div>}
              <div className="tf-field">
                <label htmlFor="email">Email</label>
                <div className="tf-input-wrap"><AuthIcon name="mail" size={17} />
                  <input id="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={fields.email} required
                    onChange={(event) => update('email', event.target.value)} aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'email-error' : undefined} />
                </div>
                {errors.email && <p className="tf-field-error" id="email-error">{errors.email}</p>}
              </div>
              <PasswordField id="password" label="Password" autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={fields.password} error={errors.password} hint={isRegister ? 'At least 8 characters, up to 72 bytes.' : undefined}
                update={(value) => update('password', value)} />
              {isRegister && <PasswordField id="confirmPassword" label="Confirm password" autoComplete="new-password"
                value={fields.confirmPassword} error={errors.confirmPassword} update={(value) => update('confirmPassword', value)} />}
              <button type="submit" className="tf-button tf-button-primary" disabled={submitting}>
                {submitting ? <><span className="tf-spinner" />{isRegister ? 'Creating account...' : 'Signing in...'}</> : <>{title}<AuthIcon name="arrow" size={18} /></>}
              </button>
            </form>
          </section>
          <WorkspaceArtwork />
        </div>
      </main>
    </div>
  )
}
