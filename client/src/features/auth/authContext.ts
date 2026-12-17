import { createContext, useContext } from 'react'
import type { AuthUser, LoginSession } from './authApi'
import type { PasswordUpdate, ProfileUpdate, UserProfile } from './userApi'

export type AuthNotice = { kind: 'error' | 'success' | 'info'; message: string }

export type AuthSession =
  | { status: 'checking' }
  | { status: 'unavailable'; message: string }
  | { status: 'signedOut'; notice?: AuthNotice }
  | { status: 'signedIn'; user: AuthUser; expiresAt: string }

export type AuthContextValue = {
  session: AuthSession
  signIn: (input: { email: string; password: string }) => Promise<void>
  signInWithGoogle: (code: string, state: string) => Promise<void>
  signOut: () => Promise<void>
  revokeSession: (target: LoginSession | 'all') => Promise<void>
  retryRestore: () => void
  refreshCurrentUser: (signal?: AbortSignal) => Promise<void>
  requestWithSession: <Result>(request: () => Promise<Result>) => Promise<Result>
  updateProfile: (input: ProfileUpdate) => Promise<UserProfile>
  changePassword: (input: PasswordUpdate) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth requires AuthProvider')
  return context
}
