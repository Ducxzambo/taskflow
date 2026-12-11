import axios from 'axios'
import { authErrorMessage } from './authApi'
import type { AuthUser } from './authApi'

export type PasswordUpdate = { currentPassword: string; newPassword: string }

const client = axios.create({ baseURL: '/api/users', timeout: 8_000 })

export async function editUserProfile(token: string, fullName: string) {
  const response = await client.patch<{ data: AuthUser }>('/me', { fullName }, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return response.data.data
}

export async function changeUserPassword(token: string, input: PasswordUpdate) {
  await client.patch('/me/password', input, { headers: { Authorization: `Bearer ${token}` } })
}

export function userErrorMessage(error: unknown) {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    const response = error.response
    if (response?.status === 409) return 'The password has changed. Please check and try again.'
    if (response?.status === 400) {
      if (response.data?.message === 'Current password is incorrect') return 'Current password is incorrect.'
      if (response.data?.message === 'New password must be different') return 'New password must be different from the current password.'
    }
  }
  return authErrorMessage(error, 'restore')
}
