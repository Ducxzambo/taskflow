import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthIcon } from './AuthIcon'
import googleIcon from '../../assets/google-g.png'
import { authErrorMessage, beginGoogleSignIn, googleSignInError, register } from './authApi'
import { useAuth } from './authContext'
import type { AuthNotice } from './authContext'
import { emailFieldError } from './authFormValidation'
import { rememberGoogleAttempt } from './googleNavigation'

type Fields = { email: string; password: string }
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

export function PasswordField({ id, label, value, autoComplete, readOnly, error, hint, update }: {
  id: string
  label: string
  value: string
  autoComplete: 'current-password' | 'new-password'
  readOnly: boolean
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
          value={value} onChange={(event) => update(event.target.value)} readOnly={readOnly}
          aria-required="true" aria-invalid={!!error} aria-describedby={message ? `${id}-message` : undefined} />
        <button type="button" className="tf-password-toggle" onClick={() => setVisible(!visible)}
          aria-label={visible ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`} aria-controls={id}>
          <AuthIcon name={visible ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </div>
      {message && <p id={`${id}-message`} className={error ? 'tf-field-error' : 'tf-hint'} role={error ? 'alert' : undefined}>{message}</p>}
    </div>
  )
}

export function EmailField({ value, update, readOnly, error }: {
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
        aria-describedby={error ? 'email-error' : undefined} />
    </div>
    {error && <p className="tf-field-error" id="email-error" role="alert">{error}</p>}
  </div>
}

export function AuthPage({ mode, returnTo = '/account' }: { mode: 'login' | 'register'; returnTo?: string }) {
  const isRegister = mode === 'register'
  const { state } = useLocation()
  const googleNotice = state?.googleNotice
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const [fields, setFields] = useState<Fields>({ email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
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
      setFeedback({ kind: 'info', message: 'Bạn đã quay lại TaskFlow. Có thể thử đăng nhập bằng Google lần nữa.' })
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
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || googleStarting) return

    const form = event.currentTarget
    setShowSessionMessage(false)
    setFeedback(null)
    const nextErrors: FieldErrors = {}
    const emailError = emailFieldError(fields.email)
    if (emailError) nextErrors.email = emailError
    if (!isRegister) {
      if (!fields.password) nextErrors.password = 'Nhập mật khẩu.'
      else if (new TextEncoder().encode(fields.password).length > 72) nextErrors.password = 'Mật khẩu không được vượt quá 72 byte.'
    }
    setErrors(nextErrors)
    const firstError = Object.keys(nextErrors)[0]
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

  const title = isRegister ? 'Tạo tài khoản' : 'Đăng nhập'

  return (
    <div className="tf-public">
      <header className="tf-public-header">
        <div className="tf-public-header-inner">
          <Link to="/" className="tf-brand-link"><TaskFlowBrand /></Link>
          <Link className="tf-header-action" to={isRegister ? '/login' : '/register'}>{isRegister ? 'Đăng nhập' : 'Tạo tài khoản'}<AuthIcon name="arrow" size={15} /></Link>
        </div>
      </header>
      <main className="tf-public-main">
        <div className="tf-auth-layout">
          <section className="tf-form-card" aria-labelledby="auth-title">
            <span className="tf-section-icon"><AuthIcon name={isRegister ? 'user' : 'lock'} size={23} /></span>
            <div className="tf-form-intro">
              <h1 id="auth-title">{title}</h1>
              <p>{isRegister ? 'Nhập email để nhận liên kết xác minh và thiết lập tài khoản.' : 'Đăng nhập để tiếp tục vào không gian làm việc.'}</p>
            </div>
            {message && <div className={`tf-notice tf-notice-${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
              {message.kind !== 'info' && <AuthIcon name={message.kind === 'error' ? 'alert' : 'check'} size={18} />}{message.message}
            </div>}
            <form className="tf-auth-form" onSubmit={(event) => void submit(event)} noValidate aria-busy={submitting}>
              <EmailField value={fields.email} readOnly={submitting} error={errors.email} update={(value) => update('email', value)} />
              {!isRegister && <PasswordField id="password" label="Mật khẩu" autoComplete="current-password"
                value={fields.password} readOnly={submitting} error={errors.password} update={(value) => update('password', value)} />}
              <button type="submit" className="tf-button tf-button-primary" disabled={submitting || googleStarting}>
                {submitting ? <><span className="tf-spinner" />{isRegister ? 'Đang gửi yêu cầu...' : 'Đang đăng nhập...'}</> : <>{isRegister ? 'Gửi liên kết xác minh' : title}<AuthIcon name="arrow" size={18} /></>}
              </button>
              {!isRegister && <Link className="tf-verification-link" to="/verify-email">Gửi lại liên kết xác minh</Link>}
              {!isRegister && <Link className="tf-verification-link" to="/forgot-password" state={{ email: fields.email.trim() }}>Quên mật khẩu?</Link>}
            </form>
            <div className="tf-auth-divider"><span>hoặc</span></div>
            <button type="button" className="tf-button tf-google-button" disabled={submitting || googleStarting}
              aria-busy={googleStarting} onClick={() => void startGoogle()}>
              {googleStarting ? <span className="tf-spinner" /> : <img src={googleIcon} alt="" width="20" height="20" />}
              {googleStarting ? 'Đang chuyển đến Google...' : 'Đăng nhập bằng Google'}
            </button>
          </section>
          <WorkspaceArtwork />
        </div>
      </main>
    </div>
  )
}
