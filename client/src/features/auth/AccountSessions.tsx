import { useEffect, useRef, useState } from 'react'
import { AuthIcon } from './AuthIcon'
import { authErrorMessage, listLoginSessions, sessionRevocationError, type LoginSession } from './authApi'
import { useAuth } from './authContext'

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short' })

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
        setNotice('Session revoked.')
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
        <h2 id="sessions-heading"><AuthIcon name="shield" size={18} />Sessions</h2>
        <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={!sessions && !loadError} onClick={reload}>Refresh</button>
      </div>
      {loadError ? <p role="alert" className="tf-profile-notice">{loadError}</p>
        : !sessions ? <p role="status" className="tf-profile-notice tf-inline-loading">Loading sessions...</p>
          : sessions.length === 0 ? <p className="tf-profile-notice">No active sessions.</p>
            : <>
              <ul className="tf-account-sessions">
                {sessions.map((session) => <li key={session.id}>
                  <div>
                    <strong>{session.current ? 'Current session' : 'Other session'}</strong>
                    <span>Signed in at <time dateTime={session.createdAt}>{dateTime.format(new Date(session.createdAt))}</time></span>
                    <span>Expires at <time dateTime={session.expiresAt}>{dateTime.format(new Date(session.expiresAt))}</time></span>
                  </div>
                  <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                    onClick={() => select(session)}>{session.current ? 'Sign out of this session' : 'Revoke session'}</button>
                </li>)}
              </ul>
              <button type="button" className="tf-button tf-button-secondary tf-account-compact"
                onClick={() => select('all')}>Sign out of all devices</button>
            </>}
      {notice && <p className="tf-notice tf-notice-success tf-profile-notice" role="status">{notice}</p>}
      {target && <dialog ref={dialog} className="tf-session-dialog" aria-labelledby="confirm-session-revocation"
        onCancel={(event) => { event.preventDefault(); if (!busy) setTarget(null) }}>
        <h2 id="confirm-session-revocation">{target === 'all' ? 'Sign out of all devices, including this browser?'
          : target.current ? 'Sign out of this session?' : 'Revoke this session?'}</h2>
        {actionError && <p className="tf-field-error" role="alert">{actionError}</p>}
        <div className="tf-account-actions">
          <button type="button" className="tf-button tf-button-secondary" disabled={busy} onClick={() => setTarget(null)}>Cancel</button>
          <button type="button" className="tf-button tf-button-primary" disabled={busy}
            onClick={() => void confirmRevocation()}>{busy ? 'Working...' : 'Confirm'}</button>
        </div>
      </dialog>}
    </section>
  )
}
