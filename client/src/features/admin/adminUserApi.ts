import axios from 'axios'
import { createApiClient } from '../auth/apiClient'
import type { AuthUser } from '../auth/authApi'

export type AdminUserQuery = {
  q: string
  role: AuthUser['role'] | ''
  status: AuthUser['status'] | ''
  page: number
}

export type AdminUserList = {
  users: AuthUser[]
  total: number
  page: number
  pageSize: number
  stats: { totalUsers: number; activeUsers: number; lockedUsers: number; adminUsers: number }
}

export type AdminUserChange = { user: AuthUser } & (
  | { kind: 'status'; value: AuthUser['status'] }
  | { kind: 'role'; value: 'ADMIN' }
)

const client = createApiClient('/api/admin/users')

export async function listAdminUsers(query: AdminUserQuery, signal: AbortSignal) {
  const { q, role, status, page } = query
  const response = await client.get<{ data: AdminUserList }>('', {
    params: { q: q.trim() || undefined, role: role || undefined, status: status || undefined, page },
    signal,
  })
  return response.data.data
}

export async function updateAdminUser(change: AdminUserChange) {
  await client.patch(`/${change.user.id}/${change.kind}`, { [change.kind]: change.value })
}

export function adminUserErrorMessage(error: unknown) {
  if (!axios.isAxiosError<{ code?: string }>(error)) return 'Something went wrong. Please try again.'
  const response = error.response
  if (!response) return 'Unable to connect to TaskFlow. Please try again.'
  switch (response.data?.code) {
    case 'self-lock': return 'You cannot lock your own account.'
    case 'admin-lock': return 'You cannot lock another administrator account.'
    case 'self-demotion': return 'You cannot demote your own account.'
    case 'admin-demotion': return 'You cannot demote another administrator account.'
    case 'locked-user-promotion': return 'Unlock the account before granting admin access.'
  }
  switch (response.status) {
    case 400: return 'Check the information and try again.'
    case 401: return 'Your session is no longer valid. Please sign in again.'
    case 403: return 'You do not have permission to perform this admin action.'
    case 404: return 'Account not found.'
    case 409: return 'The data just changed. Close the dialog and try again.'
    default: return 'TaskFlow could not process the request. Please try again.'
  }
}
