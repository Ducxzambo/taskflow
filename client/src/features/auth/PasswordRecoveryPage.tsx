import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { EmailField, PasswordField, TaskFlowBrand } from './AuthPage'
import { authErrorMessage, requestPasswordReset, resetLinkError, resetPassword } from './authApi'
import { useAuth, type AuthNotice } from './authContext'
import { emailFieldError, newPasswordFieldError, passwordConfirmationError } from './authFormValidation'
import { useEmailActionLink } from './useEmailActionLink'

const requestAccepted: AuthNotice = {
  kind: 'info',
  message: 'If the address is eligible, TaskFlow will send a password reset link. Check your inbox and spam folder.',
}
const resetNotices = {
  invalid: { kind: 'error', message: 'The reset link is invalid. Request a new link.' },
  expired: { kind: 'error', message: 'The reset link has expired. Request a new link.' },
  used: { kind: 'info', message: 'This link has already been used. If you reset your password, you can sign in.' },
  success: { kind: 'success', message: 'Your password was reset and previous sessions were revoked. Sign in with your new password.' },
} satisfies Record<string, AuthNotice>

function RecoveryScreen({ title, notice, children }: { title: string; notice?: AuthNotice; children?: ReactNode }) {
  return <main className="tf-session-screen">
    <section className="tf-form-card tf-session-card" aria-labelledby="recovery-heading">
      <TaskFlowBrand />
      <div className="tf-session-content">
        <h1 id="recovery-heading">{title}</h1>
        {notice && <div className={`tf-notice tf-notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          {notice.message}
        </div>}
        {children}
        <Link className="tf-verification-link" to="/login">Back to sign in</Link>
      </div>
    </section>
  </main>
}

export function ForgotPasswordPage() {
  const { state } = useLocation()
  const [email, setEmail] = useState(typeof state?.email === 'string' ? state.email : '')
  const [fieldError, setFieldError] = useState<string>()
  const [notice, setNotice] = useState<AuthNotice>()
  const [requested, setRequested] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setNotice(undefined)
    const error = emailFieldError(email)
    setFieldError(error)
    if (error) {
      event.currentTarget.querySelector<HTMLInputElement>('#email')?.focus()
      return
    }

    setBusy(true)
    try {
      await requestPasswordReset(email.trim())
      setRequested(true)
      setNotice(requestAccepted)
    } catch (failure) {
      setNotice({ kind: 'error', message: authErrorMessage(failure, 'register') })
    } finally {
      setBusy(false)
    }
  }

  return <RecoveryScreen title="Forgot password" notice={notice}>
    <p className="tf-hint">Enter the email you use to sign in to TaskFlow. The link is valid for 15 minutes.</p>
    <form className="tf-auth-form" noValidate aria-busy={busy} onSubmit={(event) => void submit(event)}>
      <EmailField value={email} error={fieldError} readOnly={busy} update={(value) => { setEmail(value); setFieldError(undefined) }} />
      <button type="submit" className="tf-button tf-button-primary" disabled={busy}>
        {busy ? 'Sending request...' : requested ? 'Resend link' : 'Send password reset link'}
      </button>
    </form>
  </RecoveryScreen>
}

export function ResetPasswordPage() {
  const { token, revision } = useEmailActionLink()
  return <ResetPasswordForm key={revision} token={token} />
}

function ResetPasswordForm({ token }: { token: string | null }) {
  const { refreshCurrentUser } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [passwordError, setPasswordError] = useState<string>()
  const [confirmationError, setConfirmationError] = useState<string>()
  const [outcome, setOutcome] = useState<keyof typeof resetNotices>()
  const [formError, setFormError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || busy) return
    setFormError(undefined)
    const invalidPassword = newPasswordFieldError(password)
    const invalidConfirmation = passwordConfirmationError(password, confirmation)
    setPasswordError(invalidPassword)
    setConfirmationError(invalidConfirmation)
    if (invalidPassword || invalidConfirmation) {
      event.currentTarget.querySelector<HTMLInputElement>(invalidPassword ? '#new-password' : '#confirm-password')?.focus()
      return
    }

    setBusy(true)
    try {
      await resetPassword({ token, newPassword: password })
      setOutcome('success')
      void refreshCurrentUser().catch(() => undefined)
    } catch (failure) {
      const linkState = resetLinkError(failure)
      if (linkState) setOutcome(linkState)
      else setFormError(authErrorMessage(failure, 'register'))
    } finally {
      setBusy(false)
    }
  }

  const state = outcome ?? (token ? undefined : 'invalid')
  const notice = state ? resetNotices[state] : formError ? { kind: 'error' as const, message: formError } : undefined
  return <RecoveryScreen title={state === 'success' ? 'Password reset complete' : 'Reset password'} notice={notice}>
    {!state && <>
      <p className="tf-hint">Choose a new password for your TaskFlow account.</p>
      <form className="tf-auth-form" noValidate aria-busy={busy} onSubmit={(event) => void submit(event)}>
        <PasswordField id="new-password" label="New password" autoComplete="new-password" value={password}
          readOnly={busy} error={passwordError} hint="At least 8 characters and at most 72 bytes."
          update={(value) => { setPassword(value); setPasswordError(undefined); setConfirmationError(undefined) }} />
        <PasswordField id="confirm-password" label="Confirm new password" autoComplete="new-password" value={confirmation}
          readOnly={busy} error={confirmationError} hint="Enter the password again."
          update={(value) => { setConfirmation(value); setConfirmationError(undefined) }} />
        <button type="submit" className="tf-button tf-button-primary" disabled={busy}>
          {busy ? 'Resetting password...' : 'Save new password'}
        </button>
      </form>
    </>}
    {state !== 'success' && <Link className="tf-verification-link" to="/forgot-password">Request a new link</Link>}
  </RecoveryScreen>
}
