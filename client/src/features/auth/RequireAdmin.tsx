import { useEffect, useState } from 'react'
import { Link, Navigate, Outlet } from 'react-router-dom'
import { AuthIcon } from './AuthIcon'
import { useAuth } from './authContext'

export function RequireAdmin() {
  const { session, refreshCurrentUser } = useAuth()
  const [verification, setVerification] = useState<'checking' | 'verified' | 'unavailable'>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (session.status !== 'signedIn') return

    const controller = new AbortController()
    void refreshCurrentUser(controller.signal).then(() => {
      if (!controller.signal.aborted) setVerification('verified')
    }).catch(() => {
      if (!controller.signal.aborted) setVerification('unavailable')
    })

    return () => controller.abort()
  }, [attempt, refreshCurrentUser, session.status])

  if (session.status === 'signedOut') return <Navigate to="/login" replace />
  if (session.status === 'signedIn' && verification === 'verified') {
    return session.user.role === 'ADMIN' ? <Outlet /> : <Navigate to="/account" replace />
  }

  return (
    <main className="tf-session-screen">
      <section className="tf-form-card tf-session-card" aria-labelledby="admin-check-title">
        {verification === 'unavailable' ? (
          <div className="tf-session-content">
            <h1 id="admin-check-title">Unable to verify administrator access</h1>
            <div role="alert" className="tf-notice tf-notice-error">
              <AuthIcon name="alert" size={18} /> Check your connection and try again.
            </div>
            <button type="button" className="tf-button tf-button-primary" onClick={() => {
              setVerification('checking')
              setAttempt((value) => value + 1)
            }}>Retry</button>
            <Link to="/account" className="tf-header-action">Back to profile</Link>
          </div>
        ) : (
          <div role="status" className="tf-session-content">
            <span className="tf-spinner" /><h1 id="admin-check-title">Checking administrator access...</h1>
          </div>
        )}
      </section>
    </main>
  )
}
