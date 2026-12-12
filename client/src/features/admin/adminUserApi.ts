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
  | { kind: 'role'; value: 'ADMIN' }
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
  if (!axios.isAxiosError<{ code?: string }>(error)) return 'Có lỗi xảy ra. Vui lòng thử lại.'
  const response = error.response
  if (!response) return 'Không thể kết nối đến TaskFlow. Vui lòng thử lại.'
  switch (response.data?.code) {
    case 'self-lock': return 'Bạn không thể tự khóa tài khoản của mình.'
    case 'admin-lock': return 'Bạn không thể khóa tài khoản quản trị viên khác.'
    case 'self-demotion': return 'Bạn không thể tự hạ quyền tài khoản của mình.'
    case 'admin-demotion': return 'Bạn không thể hạ quyền tài khoản quản trị viên khác.'
    case 'locked-user-promotion': return 'Hãy mở khóa tài khoản trước khi cấp quyền quản trị.'
  }
  switch (response.status) {
    case 400: return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra và thử lại.'
    case 401: return 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.'
    case 403: return 'Bạn không có quyền thực hiện thao tác quản trị này.'
    case 404: return 'Không tìm thấy tài khoản này.'
    case 409: return 'Dữ liệu vừa thay đổi. Hãy đóng hộp thoại và thử lại.'
    default: return 'TaskFlow chưa thể xử lý yêu cầu. Vui lòng thử lại.'
  }
}
