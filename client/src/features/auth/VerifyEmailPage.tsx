import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { EmailField, PasswordField, TaskFlowBrand } from './AuthPage'
import { authErrorMessage, confirmVerification, resendVerification, verificationLinkError } from './authApi'
import type { AuthNotice } from './authContext'
import { emailFieldError, newPasswordFieldError, passwordConfirmationError } from './authFormValidation'
import { useEmailActionLink } from './useEmailActionLink'

type LinkState = 'ready' | 'success' | 'expired' | 'used' | 'invalid' | 'resend'
const linkNotices: Partial<Record<LinkState, AuthNotice>> = {
  success: { kind: 'success', message: 'Your email is verified. Sign in with the password you just set.' },
  expired: { kind: 'error', message: 'The verification link has expired. Request a new email.' },
  used: { kind: 'info', message: 'This link has already been used. If you completed verification, sign in.' },
  invalid: { kind: 'error', message: 'The verification link is invalid. Request a new email.' },
}
const requestedNotice: AuthNotice = {
  kind: 'info',
  message: 'If the address is eligible, TaskFlow will send a verification email. Check your inbox and spam folder.',
}
type SetupErrors = Partial<Record<'fullName' | 'password' | 'confirmation', string>>

function SetupForm({ token, onResult }: {
  token: string
  onResult: (result: LinkState) => void
}) {
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errors, setErrors] = useState<SetupErrors>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    setFormError('')
    const nextErrors: SetupErrors = {}
    const name = fullName.trim()
    if (name.length < 2 || name.length > 100 || name.includes('\u0000')) nextErrors.fullName = 'Enter a full name between 2 and 100 characters.'
    const passwordError = newPasswordFieldError(password)
    const confirmationError = passwordConfirmationError(password, confirmation)
    if (passwordError) nextErrors.password = passwordError
    if (confirmationError) nextErrors.confirmation = confirmationError
    setErrors(nextErrors)
    const first = Object.keys(nextErrors)[0]
    if (first) {
      form.querySelector<HTMLInputElement>(`#${first}`)?.focus()
      return
    }

    setBusy(true)
    try {
      await confirmVerification({ token, fullName: name, password })
      onResult('success')
    } catch (error) {
      const outcome = verificationLinkError(error)
      if (outcome) onResult(outcome)
      else setFormError(authErrorMessage(error, 'register'))
    } finally {
      setBusy(false)
    }
  }

  return <form className="tf-auth-form" noValidate aria-busy={busy} onSubmit={(event) => void submit(event)}>
    {formError && <p className="tf-notice tf-notice-error" role="alert">{formError}</p>}
    <div className="tf-field">
      <label htmlFor="fullName">Full name</label>
      <div className="tf-input-wrap">
        <input id="fullName" autoComplete="name" value={fullName} readOnly={busy} aria-required="true"
          aria-invalid={!!errors.fullName} aria-describedby="verify-name-message"
          onChange={(event) => { setFullName(event.target.value); setErrors((current) => ({ ...current, fullName: undefined })) }} />
      </div>
      <p className={errors.fullName ? 'tf-field-error' : 'tf-hint'} id="verify-name-message"
        role={errors.fullName ? 'alert' : undefined}>{errors.fullName ?? 'Between 2 and 100 characters.'}</p>
    </div>
    <PasswordField id="password" label="New password" autoComplete="new-password" value={password}
      readOnly={busy} error={errors.password} hint="At least 8 characters and at most 72 bytes."
      update={(value) => { setPassword(value); setErrors((current) => ({ ...current, password: undefined, confirmation: undefined })) }} />
    <PasswordField id="confirmation" label="Confirm password" autoComplete="new-password" value={confirmation}
      readOnly={busy} error={errors.confirmation} hint="Enter the password again."
      update={(value) => { setConfirmation(value); setErrors((current) => ({ ...current, confirmation: undefined })) }} />
    <button type="submit" className="tf-button tf-button-primary" disabled={busy}>
      {busy ? 'Verifying...' : 'Verify and create account'}
    </button>
  </form>
}

function ResendForm({ initialEmail, onNotice }: {
  initialEmail: string
  onNotice: (notice: AuthNotice) => void
}) {
  const [email, setEmail] = useState(initialEmail)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const invalid = emailFieldError(email)
    setError(invalid)
    if (invalid) {
      event.currentTarget.querySelector<HTMLInputElement>('#email')?.focus()
      return
    }
    setBusy(true)
    try {
      await resendVerification(email.trim())
      onNotice(requestedNotice)
    } catch (failure) {
      onNotice({ kind: 'error', message: authErrorMessage(failure, 'register') })
    } finally {
      setBusy(false)
    }
  }

  return <form className="tf-auth-form" noValidate aria-busy={busy} onSubmit={(event) => void submit(event)}>
    <EmailField value={email} update={(value) => { setEmail(value); setError(undefined) }} readOnly={busy} error={error} />
    <button type="submit" className="tf-button tf-button-primary" disabled={busy}>
      {busy ? 'Sending request...' : 'Resend link'}
    </button>
  </form>
}

export function VerifyEmailPage() {
  const { state } = useLocation()
  const { token, hasFragment, revision } = useEmailActionLink()
  return <VerificationPanel key={revision} initialToken={token} hasFragment={hasFragment}
    initialEmail={typeof state?.email === 'string' ? state.email : ''} requested={!hasFragment && state?.requested === true} />
}

function VerificationPanel({ initialToken, hasFragment, initialEmail, requested }: {
  initialToken: string | null
  hasFragment: boolean
  initialEmail: string
  requested: boolean
}) {
  const [token, setToken] = useState(initialToken)
  const [status, setStatus] = useState<LinkState>(token ? 'ready' : hasFragment ? 'invalid' : 'resend')
  const [notice, setNotice] = useState<AuthNotice | null>(requested ? requestedNotice : null)

  const feedback = notice ?? linkNotices[status]
  const heading = status === 'success' ? 'Email verified' : requested ? 'Check your email' : 'Email verification'
  return <main className="tf-session-screen">
    <section className="tf-form-card tf-session-card" aria-labelledby="verification-heading">
      <TaskFlowBrand />
      <div className="tf-session-content">
        <h1 id="verification-heading">{heading}</h1>
        {feedback && <div className={`tf-notice tf-notice-${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.message}</div>}
        {status === 'ready' && token ? <>
          <p className="tf-hint">Enter your full name and choose a password to finish registration.</p>
          <SetupForm token={token} onResult={(result) => { setToken(null); setStatus(result) }} />
        </> : status !== 'success' && <>
          <p className="tf-hint">Enter the email you registered with to request a new link.</p>
          <ResendForm initialEmail={initialEmail} onNotice={setNotice} />
        </>}
        <Link className="tf-verification-link" to="/login">Back to sign in</Link>
      </div>
    </section>
  </main>
}
