import axios from 'axios'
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
  | { kind: 'role'; value: AuthUser['role'] }
)

const client = axios.create({ baseURL: '/api/admin/users', timeout: 8_000 })

export async function listAdminUsers(token: string, query: AdminUserQuery, signal: AbortSignal) {
  const { q, role, status, page } = query
  const response = await client.get<{ data: AdminUserList }>('', {
    params: { q: q.trim() || undefined, role: role || undefined, status: status || undefined, page },
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  return response.data.data
}

export async function updateAdminUser(token: string, change: AdminUserChange) {
  await client.patch(`/${change.user.id}/${change.kind}`, { [change.kind]: change.value }, {
    headers: { Authorization: `Bearer ${token}` },
  })
}

export function adminUserErrorMessage(error: unknown) {
  if (!axios.isAxiosError<{ message?: string }>(error)) return 'Something went wrong. Please try again.'
  const response = error.response
  if (!response) return 'Unable to connect to TaskFlow. Please try again.'
  switch (response.status) {
    case 400: return 'Invalid information. Please check and try again.'
    case 401: return 'Your session is no longer valid. Please sign in again.'
    case 403: return response.data?.message === 'Cannot lock or demote your own administrator account'
      ? 'You cannot lock your own account or remove your own administrator role.'
      : 'You do not have permission to perform this administrative action.'
    case 404: return 'Account not found.'
    case 409: return response.data?.message === 'At least one active administrator is required'
      ? 'At least one active administrator must remain.'
      : 'The data has changed. Reload the list and try again.'
    default: return 'TaskFlow could not process the request. Please try again.'
  }
}
