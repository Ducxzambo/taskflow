import axios from 'axios'
import { authErrorMessage } from './authApi'
import type { AuthUser } from './authApi'

export type PasswordUpdate = { currentPassword: string; newPassword: string }
export type UserProfile = AuthUser & {
  phoneNumber: string | null
  jobTitle: string | null
  bio: string | null
  canChangePassword: boolean
  emailVerifiedAt: string | null
}
export type ProfileUpdate = Partial<Pick<UserProfile, 'fullName' | 'phoneNumber' | 'jobTitle' | 'bio'>>

const client = axios.create({ baseURL: '/api/users', timeout: 8_000 })

export async function getUserProfile(token: string, signal: AbortSignal) {
  const response = await client.get<{ data: UserProfile }>('/me', {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  return response.data.data
}

export async function editUserProfile(token: string, input: ProfileUpdate) {
  const response = await client.patch<{ data: UserProfile }>('/me', input, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return response.data.data
}

export async function changeUserPassword(token: string, input: PasswordUpdate) {
  await client.patch('/me/password', input, { headers: { Authorization: `Bearer ${token}` } })
}

export function rejectedProfileFields(error: unknown): string[] {
  if (!axios.isAxiosError<{ fields?: unknown }>(error) || error.response?.status !== 400) return []
  const fields = error.response.data?.fields
  return Array.isArray(fields) ? fields.filter((field): field is string => typeof field === 'string') : []
}

export function passwordFieldError(error: unknown): { field: keyof PasswordUpdate; message: string } | undefined {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    const response = error.response
    if (response?.status === 400) {
      if (response.data?.message === 'Current password is incorrect') {
        return { field: 'currentPassword', message: 'Your current password is incorrect.' }
      }
      if (response.data?.message === 'New password must be different') {
        return { field: 'newPassword', message: 'Choose a password different from the current password.' }
      }
    }
  }
}

export function userErrorMessage(error: unknown) {
  if (axios.isAxiosError<{ code?: string }>(error) && error.response?.status === 409) {
    if (error.response.data?.code === 'password-unavailable') return 'This account does not have a TaskFlow password.'
    return 'Your password was just changed. Check it and try again.'
  }
  return authErrorMessage(error, 'restore')
}
