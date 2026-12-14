import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { TaskFlowBrand } from './AuthPage'
import { googleSignInError } from './authApi'
import { useAuth } from './authContext'
import { readGoogleAttempt } from './googleNavigation'

export function GoogleCallbackPage() {
  const navigate = useNavigate()
  const { session, signInWithGoogle } = useAuth()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const query = new URLSearchParams(window.location.search)
    window.history.replaceState(window.history.state, '', window.location.pathname)
    const { page, returnTo } = readGoogleAttempt()
    if (session.status === 'signedIn') {
      navigate(returnTo, { replace: true })
      return
    }

    function returnToForm(kind: 'error' | 'info', message: string) {
      navigate(page, { replace: true, state: { googleNotice: { kind, message }, returnTo } })
    }

    if (query.get('error') === 'access_denied') {
      returnToForm('info', 'You cancelled Google sign-in.')
      return
    }
    const code = query.get('code')
    const state = query.get('state')
    if (!code || !state || query.has('error')) {
      returnToForm('error', 'Unable to sign in with Google. Start again.')
      return
    }
    void signInWithGoogle(code, state).then(() => navigate(returnTo, { replace: true }))
      .catch((error: unknown) => returnToForm('error', googleSignInError(error)))
  }, [navigate, session.status, signInWithGoogle])

  return <main className="tf-session-screen">
    <section className="tf-form-card tf-session-card" aria-labelledby="google-title">
      <TaskFlowBrand />
      <div role="status" className="tf-session-content">
        <span className="tf-spinner" /><h1 id="google-title">Signing in with Google...</h1>
      </div>
    </section>
  </main>
}
