import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { authErrorMessage, currentUser, isUnauthorized, login, logout } from './authApi'
import { AuthContext } from './authContext'
import type { AuthNotice, AuthSession } from './authContext'
import { changeUserPassword, editUserProfile } from './userApi'
import type { PasswordUpdate } from './userApi'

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
  const tokenRef = useRef(initialToken)
  const [session, setSession] = useState<AuthSession>({ status: initialToken ? 'checking' : 'signedOut' })
  const [attempt, setAttempt] = useState(0)

  const clearSession = useCallback((notice?: AuthNotice) => {
    tokenRef.current = null
    saveToken(null)
    setSession({ status: 'signedOut', notice })
  }, [])

  useEffect(() => {
    const token = tokenRef.current
    if (!token) return

    const controller = new AbortController()
    const stillCurrent = () => !controller.signal.aborted && tokenRef.current === token

    void currentUser(token, controller.signal).then((user) => {
      if (stillCurrent()) setSession({ status: 'signedIn', user })
    }).catch((error: unknown) => {
      if (!stillCurrent()) return
      if (isUnauthorized(error)) clearSession(expiredNotice)
      else setSession({ status: 'unavailable', message: authErrorMessage(error, 'restore') })
    })

    return () => controller.abort()
  }, [attempt, clearSession])

  useEffect(() => {
    const token = tokenRef.current
    if (session.status !== 'signedIn' || !token) return
    const expiresAt = expirationTime(token)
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

  async function signIn(input: { email: string; password: string }) {
    const { token, user } = await login(input)
    tokenRef.current = token
    saveToken(token)
    setSession({ status: 'signedIn', user })
  }

  async function signOut() {
    const token = tokenRef.current
    clearSession({ kind: 'success', message: 'Bạn đã đăng xuất.' })
    if (!token) return
    try {
      await logout(token)
    } catch {
      // Stateless logout already cleared the local session.
    }
  }

  function retryRestore() {
    setSession({ status: 'checking' })
    setAttempt((value) => value + 1)
  }

  async function updateProfile(fullName: string) {
    const token = tokenRef.current
    if (!token) throw new Error('Authentication required')

    try {
      const user = await editUserProfile(token, fullName)
      if (tokenRef.current === token) setSession({ status: 'signedIn', user })
    } catch (error) {
      if (tokenRef.current === token && isUnauthorized(error)) clearSession(expiredNotice)
      throw error
    }
  }

  async function changePassword(input: PasswordUpdate) {
    const token = tokenRef.current
    if (!token) throw new Error('Authentication required')

    try {
      await changeUserPassword(token, input)
      if (tokenRef.current === token) {
        clearSession({ kind: 'success', message: 'Đổi mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.' })
      }
    } catch (error) {
      if (tokenRef.current === token && isUnauthorized(error)) clearSession(expiredNotice)
      throw error
    }
  }

  return (
    <AuthContext.Provider value={{ session, signIn, signOut, retryRestore, updateProfile, changePassword }}>
      {children}
    </AuthContext.Provider>
  )
}
