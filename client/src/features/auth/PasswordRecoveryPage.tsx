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
  message: 'Nếu địa chỉ đủ điều kiện, TaskFlow sẽ gửi liên kết đặt lại mật khẩu. Hãy kiểm tra hộp thư đến và thư rác.',
}
const resetNotices = {
  invalid: { kind: 'error', message: 'Liên kết đặt lại mật khẩu không hợp lệ. Hãy yêu cầu một liên kết mới.' },
  expired: { kind: 'error', message: 'Liên kết đặt lại mật khẩu đã hết hạn. Hãy yêu cầu một liên kết mới.' },
  used: { kind: 'info', message: 'Liên kết đã được sử dụng. Nếu đã đặt lại mật khẩu, bạn có thể đăng nhập.' },
  success: { kind: 'success', message: 'Đã đặt lại mật khẩu và thu hồi các phiên cũ. Hãy đăng nhập bằng mật khẩu mới.' },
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
        <Link className="tf-verification-link" to="/login">Về trang đăng nhập</Link>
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

  return <RecoveryScreen title="Quên mật khẩu" notice={notice}>
    <p className="tf-hint">Nhập địa chỉ email dùng để đăng nhập TaskFlow. Liên kết được gửi có hiệu lực trong 15 phút.</p>
    <form className="tf-auth-form" noValidate aria-busy={busy} onSubmit={(event) => void submit(event)}>
      <EmailField value={email} error={fieldError} readOnly={busy} update={(value) => { setEmail(value); setFieldError(undefined) }} />
      <button type="submit" className="tf-button tf-button-primary" disabled={busy}>
        {busy ? 'Đang gửi yêu cầu...' : requested ? 'Gửi lại liên kết' : 'Gửi liên kết đặt lại mật khẩu'}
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
  return <RecoveryScreen title={state === 'success' ? 'Đặt lại mật khẩu thành công' : 'Đặt lại mật khẩu'} notice={notice}>
    {!state && <>
      <p className="tf-hint">Chọn mật khẩu mới cho tài khoản TaskFlow.</p>
      <form className="tf-auth-form" noValidate aria-busy={busy} onSubmit={(event) => void submit(event)}>
        <PasswordField id="new-password" label="Mật khẩu mới" autoComplete="new-password" value={password}
          readOnly={busy} error={passwordError} hint="Ít nhất 8 ký tự, tối đa 72 byte."
          update={(value) => { setPassword(value); setPasswordError(undefined); setConfirmationError(undefined) }} />
        <PasswordField id="confirm-password" label="Nhập lại mật khẩu mới" autoComplete="new-password" value={confirmation}
          readOnly={busy} error={confirmationError} hint="Nhập lại mật khẩu vừa đặt."
          update={(value) => { setConfirmation(value); setConfirmationError(undefined) }} />
        <button type="submit" className="tf-button tf-button-primary" disabled={busy}>
          {busy ? 'Đang đặt lại mật khẩu...' : 'Lưu mật khẩu mới'}
        </button>
      </form>
    </>}
    {state !== 'success' && <Link className="tf-verification-link" to="/forgot-password">Yêu cầu liên kết mới</Link>}
  </RecoveryScreen>
}
