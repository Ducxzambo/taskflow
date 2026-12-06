import { createContext, useContext } from 'react'
import type { AuthUser } from './authApi'
import type { PasswordUpdate } from './userApi'

export type AuthNotice = { kind: 'error' | 'success'; message: string }

export type AuthSession =
  | { status: 'checking' }
  | { status: 'unavailable'; message: string }
  | { status: 'signedOut'; notice?: AuthNotice }
  | { status: 'signedIn'; user: AuthUser }

export type AuthContextValue = {
  session: AuthSession
  signIn: (input: { email: string; password: string }) => Promise<void>
  signOut: () => Promise<void>
  retryRestore: () => void
  refreshCurrentUser: (signal?: AbortSignal) => Promise<void>
  requestWithSession: <Result>(request: (token: string) => Promise<Result>) => Promise<Result>
  updateProfile: (fullName: string) => Promise<void>
  changePassword: (input: PasswordUpdate) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth requires AuthProvider')
  return context
}
