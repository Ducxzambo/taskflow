import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { authErrorMessage, completeGoogleSignIn, currentUser, isForbidden, isUnauthorized, login, logout, revokeLoginSession } from './authApi'
import type { LoginResult, LoginSession } from './authApi'
import { AuthContext } from './authContext'
import type { AuthNotice, AuthSession } from './authContext'
import { changeUserPassword, editUserProfile } from './userApi'
import type { PasswordUpdate, ProfileUpdate } from './userApi'

const sessionKey = 'taskflow.auth.token'
const expiredNotice = { kind: 'error', message: 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.' } as const

function readToken() {
  try {
    return sessionStorage.getItem(sessionKey)
  } catch {
    return null
  }
}

function saveToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(sessionKey, token)
    else sessionStorage.removeItem(sessionKey)
  } catch {
    // The current tab still works when browser storage is unavailable.
  }
}

function expirationTime(token: string): number | null {
  const encoded = token.split('.')[1]
  if (!encoded) return null

  try {
    const payload = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')))
    return Number.isSafeInteger(payload?.exp) ? payload.exp * 1_000 : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initialToken] = useState(readToken)
  const tokenRef = useRef(initialToken ? { value: initialToken } : null)
  const [session, setSession] = useState<AuthSession>({ status: initialToken ? 'checking' : 'signedOut' })
  const [attempt, setAttempt] = useState(0)
  const refreshCount = useRef(0)
  const latestAppliedRefresh = useRef(0)
  const profileRevision = useRef(0)

  const clearSession = useCallback((notice?: AuthNotice) => {
    tokenRef.current = null
    saveToken(null)
    setSession({ status: 'signedOut', notice })
  }, [])

  const refreshCurrentUser = useCallback(async (signal?: AbortSignal) => {
    const token = tokenRef.current
    if (!token || signal?.aborted) return

    const refreshId = ++refreshCount.current
    const profileAtRequest = profileRevision.current
    const stillCurrent = () => !signal?.aborted && tokenRef.current === token && refreshId >= latestAppliedRefresh.current

    try {
      const user = await currentUser(token.value, signal)
      if (stillCurrent()) {
        latestAppliedRefresh.current = refreshId
        const nameUpdatedWhileWaiting = profileRevision.current !== profileAtRequest
        setSession((current) => ({
          status: 'signedIn',
          user: nameUpdatedWhileWaiting && current.status === 'signedIn'
            ? { ...user, fullName: current.user.fullName }
            : user,
        }))
      }
    } catch (error) {
      if (!stillCurrent()) return
      if (!isUnauthorized(error)) throw error
      clearSession(expiredNotice)
    }
  }, [clearSession])

  const requestWithSession = useCallback(async <Result,>(request: (token: string) => Promise<Result>) => {
    const token = tokenRef.current
    if (!token) throw new Error('Authentication required')

    try {
      return await request(token.value)
    } catch (error) {
      if (tokenRef.current === token) {
        if (isUnauthorized(error)) clearSession(expiredNotice)
        else if (isForbidden(error)) void refreshCurrentUser().catch(() => undefined)
      }
      throw error
    }
  }, [clearSession, refreshCurrentUser])

  useEffect(() => {
    const controller = new AbortController()
    void refreshCurrentUser(controller.signal).catch((error: unknown) => {
      if (!controller.signal.aborted) setSession({ status: 'unavailable', message: authErrorMessage(error, 'restore') })
    })

    return () => controller.abort()
  }, [attempt, refreshCurrentUser])

  useEffect(() => {
    if (session.status !== 'signedIn') return

    const controller = new AbortController()
    const refreshOnFocus = () => {
      // A temporary network failure during background refresh can be retried on the next focus.
      void refreshCurrentUser(controller.signal).catch(() => undefined)
    }
    window.addEventListener('focus', refreshOnFocus)
    return () => {
      controller.abort()
      window.removeEventListener('focus', refreshOnFocus)
    }
  }, [session.status, refreshCurrentUser])

  useEffect(() => {
    const token = tokenRef.current
    if (session.status !== 'signedIn' || !token) return
    const expiresAt = expirationTime(token.value)
    if (expiresAt === null) return

    // The server validates the JWT. This timer only controls the local UI.
    const checkExpiry = () => {
      if (tokenRef.current === token && Date.now() >= expiresAt) clearSession(expiredNotice)
    }
    const timer = window.setTimeout(checkExpiry, Math.max(0, expiresAt - Date.now()))
    window.addEventListener('focus', checkExpiry)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', checkExpiry)
    }
  }, [session, clearSession])

  const applyLogin = useCallback(({ token, user }: LoginResult) => {
    tokenRef.current = { value: token }
    saveToken(token)
    setSession({ status: 'signedIn', user })
  }, [])

  async function signIn(input: { email: string; password: string }) {
    applyLogin(await login(input))
  }

  const signInWithGoogle = useCallback(async (code: string, state: string) => {
    const attempt = tokenRef.current
    const result = await completeGoogleSignIn(code, state)
    if (tokenRef.current === attempt) applyLogin(result)
  }, [applyLogin])

  async function signOut() {
    const token = tokenRef.current
    let notice: AuthNotice = { kind: 'success', message: 'Bạn đã đăng xuất.' }
    if (token) {
      try {
        await logout(token.value)
      } catch (error) {
        if (!isUnauthorized(error)) notice = { kind: 'error', message: 'Đã thoát trên trình duyệt này. Chưa thể xác nhận thu hồi phiên trên máy chủ.' }
      }
    }
    if (tokenRef.current === token) clearSession(notice)
  }

  async function revokeSession(target: LoginSession | 'all') {
    const token = tokenRef.current
    await requestWithSession((value) => revokeLoginSession(value, target === 'all' ? undefined : target.id))
    if (tokenRef.current === token && (target === 'all' || target.current)) {
      clearSession({ kind: 'success', message: target === 'all' ? 'Đã đăng xuất khỏi tất cả thiết bị.' : 'Đã thu hồi phiên đăng nhập hiện tại.' })
    }
  }

  function retryRestore() {
    setSession({ status: 'checking' })
    setAttempt((value) => value + 1)
  }

  async function updateProfile(input: ProfileUpdate) {
    const token = tokenRef.current
    if (!token) throw new Error('Authentication required')

    try {
      const user = await editUserProfile(token.value, input)
      if (tokenRef.current === token) {
        profileRevision.current++
        setSession((current) => current.status === 'signedIn'
          ? { status: 'signedIn', user: { ...current.user, fullName: user.fullName } }
          : current)
      }
      return user
    } catch (error) {
      if (tokenRef.current === token && isUnauthorized(error)) clearSession(expiredNotice)
      throw error
    }
  }

  async function changePassword(input: PasswordUpdate) {
    const token = tokenRef.current
    if (!token) throw new Error('Authentication required')

    try {
      await changeUserPassword(token.value, input)
      if (tokenRef.current === token) {
        clearSession({ kind: 'success', message: 'Đổi mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.' })
      }
    } catch (error) {
      if (tokenRef.current === token && isUnauthorized(error)) clearSession(expiredNotice)
      throw error
    }
  }

  return (
    <AuthContext.Provider value={{ session, signIn, signInWithGoogle, signOut, revokeSession, retryRestore, refreshCurrentUser, requestWithSession, updateProfile, changePassword }}>
      {children}
    </AuthContext.Provider>
  )
}
