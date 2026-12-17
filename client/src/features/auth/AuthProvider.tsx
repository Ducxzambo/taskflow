import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { authErrorMessage, completeGoogleSignIn, currentUser, isForbidden, isUnauthorized, login, logout, revokeLoginSession } from './authApi'
import type { LoginResult, LoginSession } from './authApi'
import { AuthContext } from './authContext'
import type { AuthNotice, AuthSession } from './authContext'
import { changeUserPassword, editUserProfile } from './userApi'
import type { PasswordUpdate, ProfileUpdate } from './userApi'

const sessionEvent = 'taskflow.auth.session-changed'
const expiredNotice = { kind: 'error', message: 'Your session is no longer valid. Please sign in again.' } as const

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession>({ status: 'checking' })
  const [attempt, setAttempt] = useState(0)
  const current = useRef<LoginResult | null>(null)
  const generation = useRef(0)
  const refreshCount = useRef(0)
  const profileRevision = useRef(0)
  const channel = useRef<BroadcastChannel | null>(null)

  const announceSessionChange = useCallback(() => {
    if (channel.current) {
      channel.current.postMessage(sessionEvent)
      return
    }
    try {
      // The storage event carries no session data, and removing the marker does not notify authentication.
      localStorage.setItem(sessionEvent, 'changed')
      localStorage.removeItem(sessionEvent)
    } catch {
      // Focus and API responses still revalidate the shared cookie.
    }
  }, [])

  const clearSession = useCallback((notice?: AuthNotice) => {
    generation.current++
    current.current = null
    setSession(previous => previous.status === 'signedOut' && !notice ? previous : { status: 'signedOut', notice })
  }, [])

  const refreshCurrentUser = useCallback(async (signal?: AbortSignal) => {
    if (signal?.aborted) return
    const startingGeneration = generation.current
    const refreshId = ++refreshCount.current
    const profileAtRequest = profileRevision.current
    const stillCurrent = () => !signal?.aborted && startingGeneration === generation.current && refreshId === refreshCount.current

    try {
      const restored = await currentUser(signal)
      if (!stillCurrent()) return
      const previous = current.current
      if (previous?.user.id !== restored.user.id || previous?.expiresAt !== restored.expiresAt) {
        generation.current++
      } else if (profileRevision.current !== profileAtRequest) {
        restored.user.fullName = previous.user.fullName
      }
      current.current = restored
      setSession({ status: 'signedIn', ...restored })
    } catch (error) {
      if (!stillCurrent()) return
      if (!isUnauthorized(error)) throw error
      const wasSignedIn = current.current !== null
      clearSession(wasSignedIn ? expiredNotice : undefined)
      if (wasSignedIn) announceSessionChange()
    }
  }, [announceSessionChange, clearSession])

  const requestWithSession = useCallback(async <Result,>(request: () => Promise<Result>) => {
    if (!current.current) throw new Error('Authentication required')
    const startingGeneration = generation.current
    try {
      return await request()
    } catch (error) {
      if (generation.current === startingGeneration && (isUnauthorized(error) || isForbidden(error))) {
        await refreshCurrentUser().catch(() => undefined)
      }
      throw error
    }
  }, [refreshCurrentUser])

  useEffect(() => {
    try {
      sessionStorage.removeItem('taskflow.auth.token')
    } catch {
      // The legacy storage key is optional.
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void Promise.resolve().then(() => refreshCurrentUser(controller.signal)).catch((error: unknown) => {
      if (!controller.signal.aborted) setSession({ status: 'unavailable', message: authErrorMessage(error, 'restore') })
    })
    return () => controller.abort()
  }, [attempt, refreshCurrentUser])

  useEffect(() => {
    const controller = new AbortController()
    const refresh = () => void refreshCurrentUser(controller.signal).catch((error: unknown) => {
      if (!controller.signal.aborted) setSession(previous => previous.status === 'checking'
        ? { status: 'unavailable', message: authErrorMessage(error, 'restore') }
        : previous)
    })
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) refresh()
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === sessionEvent && event.newValue === 'changed') refresh()
    }
    const onMessage = (event: MessageEvent) => {
      if (event.data === sessionEvent) refresh()
    }
    try {
      channel.current = new BroadcastChannel(sessionEvent)
      channel.current.addEventListener('message', onMessage)
    } catch {
      // Use storage events when BroadcastChannel is unavailable.
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      controller.abort()
      channel.current?.close()
      channel.current = null
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [refreshCurrentUser])

  const expiresAt = session.status === 'signedIn' ? session.expiresAt : null
  useEffect(() => {
    if (expiresAt === null) return
    const remaining = Date.parse(expiresAt) - Date.now()
    if (!Number.isFinite(remaining)) return
    const timer = window.setTimeout(() => {
      if (current.current?.expiresAt !== expiresAt) return
      clearSession(expiredNotice)
      announceSessionChange()
    }, Math.max(0, remaining))
    return () => window.clearTimeout(timer)
  }, [announceSessionChange, clearSession, expiresAt])

  const applyLogin = useCallback((result: LoginResult) => {
    generation.current++
    current.current = result
    setSession({ status: 'signedIn', ...result })
    announceSessionChange()
  }, [announceSessionChange])

  async function signIn(input: { email: string; password: string }) {
    applyLogin(await login(input))
  }

  const signInWithGoogle = useCallback(async (code: string, state: string) => {
    applyLogin(await completeGoogleSignIn(code, state))
  }, [applyLogin])

  async function signOut() {
    const startingGeneration = generation.current
    try {
      await logout()
    } catch (error) {
      if (!isUnauthorized(error)) {
        if (generation.current === startingGeneration) {
          generation.current++
          current.current = null
          setSession({ status: 'unavailable', message: 'TaskFlow could not confirm sign-out. Check your connection and try again.' })
        }
        return
      }
    }
    if (generation.current === startingGeneration) {
      clearSession({ kind: 'success', message: 'You have signed out.' })
    }
    announceSessionChange()
  }

  async function revokeSession(target: LoginSession | 'all') {
    const startingGeneration = generation.current
    await requestWithSession(() => revokeLoginSession(target === 'all' ? undefined : target.id))
    if (target === 'all' || target.current) {
      if (generation.current === startingGeneration) {
        clearSession({ kind: 'success', message: target === 'all' ? 'Signed out of all devices.' : 'The current session was revoked.' })
      }
      announceSessionChange()
    }
  }

  function retryRestore() {
    setSession({ status: 'checking' })
    setAttempt(value => value + 1)
  }

  async function updateProfile(input: ProfileUpdate) {
    const startingGeneration = generation.current
    const user = await requestWithSession(() => editUserProfile(input))
    if (startingGeneration === generation.current && current.current) {
      profileRevision.current++
      current.current = { ...current.current, user: { ...current.current.user, fullName: user.fullName } }
      setSession({ status: 'signedIn', ...current.current })
    }
    return user
  }

  async function changePassword(input: PasswordUpdate) {
    const startingGeneration = generation.current
    await requestWithSession(() => changeUserPassword(input))
    if (startingGeneration === generation.current) {
      clearSession({ kind: 'success', message: 'Password changed. Sign in with your new password.' })
    }
    announceSessionChange()
  }

  return (
    <AuthContext.Provider value={{ session, signIn, signInWithGoogle, signOut, revokeSession, retryRestore, refreshCurrentUser, requestWithSession, updateProfile, changePassword }}>
      {children}
    </AuthContext.Provider>
  )
}
