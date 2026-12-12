import { taskReturnPath } from '../tasks/projectTasksApi'

const attemptKey = 'taskflow.auth.google-attempt'

export function rememberGoogleAttempt(mode: 'login' | 'register', returnTo: string) {
  try {
    sessionStorage.setItem(attemptKey, JSON.stringify({ mode, returnTo }))
  } catch {
    // The browser can still finish the flow and use the account page as its destination.
  }
}

export function readGoogleAttempt() {
  try {
    const saved = sessionStorage.getItem(attemptKey)
    sessionStorage.removeItem(attemptKey)
    const attempt = saved ? JSON.parse(saved) : null
    return { page: attempt?.mode === 'register' ? '/register' : '/login', returnTo: taskReturnPath(attempt?.returnTo) }
  } catch {
    return { page: '/login', returnTo: '/account' }
  }
}
