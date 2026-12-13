import { useEffect, useRef, useState } from 'react'
import { AuthIcon } from './AuthIcon'
import { authErrorMessage, listLoginSessions, sessionRevocationError, type LoginSession } from './authApi'
import { useAuth } from './authContext'

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

export function AccountSessions() {
  const { requestWithSession, revokeSession } = useAuth()
  const [sessions, setSessions] = useState<LoginSession[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState(0)
  const [target, setTarget] = useState<LoginSession | 'all' | null>(null)
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!target) return
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [target])

  useEffect(() => {
    const controller = new AbortController()
    void requestWithSession((token) => listLoginSessions(token, controller.signal)).then((data) => {
      if (!controller.signal.aborted) setSessions(data)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setLoadError(authErrorMessage(error, 'restore'))
    })
    return () => controller.abort()
  }, [requestWithSession, retry])

  function reload() {
    setSessions(null)
    setLoadError('')
    setRetry((value) => value + 1)
  }

  function select(value: LoginSession | 'all') {
    setNotice('')
    setActionError('')
    setTarget(value)
  }

  async function confirmRevocation() {
    if (!target || busy) return
    setBusy(true)
    setActionError('')
    try {
      await revokeSession(target)
      if (target !== 'all' && !target.current) {
        setNotice('Đã thu hồi phiên đăng nhập.')
        setTarget(null)
        reload()
      }
    } catch (error) {
      setActionError(sessionRevocationError(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="tf-account-card" aria-labelledby="sessions-heading" aria-busy={busy}>
      <div className="tf-account-card-heading">
        <h2 id="sessions-heading"><AuthIcon name="shield" size={18} />Phiên đăng nhập</h2>
        <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={!sessions && !loadError} onClick={reload}>Làm mới</button>
      </div>
      {loadError ? <p role="alert" className="tf-profile-notice">{loadError}</p>
        : !sessions ? <p role="status" className="tf-profile-notice">Đang tải phiên đăng nhập...</p>
          : sessions.length === 0 ? <p className="tf-profile-notice">Không có phiên đăng nhập đang hoạt động.</p>
            : <>
              <ul className="tf-account-sessions">
                {sessions.map((session) => <li key={session.id}>
                  <div>
                    <strong>{session.current ? 'Phiên hiện tại' : 'Phiên khác'}</strong>
                    <span>Đăng nhập lúc <time dateTime={session.createdAt}>{dateTime.format(new Date(session.createdAt))}</time></span>
                    <span>Hết hạn lúc <time dateTime={session.expiresAt}>{dateTime.format(new Date(session.expiresAt))}</time></span>
                  </div>
                  <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                    onClick={() => select(session)}>{session.current ? 'Đăng xuất phiên này' : 'Thu hồi phiên'}</button>
                </li>)}
              </ul>
              <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                onClick={() => select('all')}>Đăng xuất khỏi tất cả thiết bị</button>
            </>}
      {notice && <p className="tf-notice tf-notice-success tf-profile-notice" role="status">{notice}</p>}
      {target && <dialog ref={dialog} className="tf-session-dialog" aria-labelledby="confirm-session-revocation"
        onCancel={(event) => { event.preventDefault(); if (!busy) setTarget(null) }}>
        <h2 id="confirm-session-revocation">{target === 'all' ? 'Đăng xuất khỏi tất cả thiết bị, kể cả trình duyệt này?'
          : target.current ? 'Đăng xuất khỏi phiên hiện tại?' : 'Thu hồi phiên đăng nhập này?'}</h2>
        {actionError && <p className="tf-field-error" role="alert">{actionError}</p>}
        <div className="tf-account-actions">
          <button type="button" className="tf-button tf-button-secondary" disabled={busy} onClick={() => setTarget(null)}>Hủy</button>
          <button type="button" className="tf-button tf-button-primary" disabled={busy}
            onClick={() => void confirmRevocation()}>{busy ? 'Đang xử lý...' : 'Xác nhận'}</button>
        </div>
      </dialog>}
    </section>
  )
}
