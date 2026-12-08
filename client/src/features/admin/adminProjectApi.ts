import axios from 'axios'

export type AdminProjectSummary = {
  id: number
  name: string
  owner: { id: number; fullName: string }
  memberCount: number
  taskCount: number
  completedTasks: number
  progress: number
}

export type AdminProjectList = {
  projects: AdminProjectSummary[]
  total: number
  page: number
  pageSize: number
  stats: { totalProjects: number; totalMemberships: number; totalTasks: number; completedTasks: number }
}

export type AdminProjectTask = {
  id: number
  title: string
  status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
  deadline: string | null
}

export type AdminProjectDetail = AdminProjectSummary & {
  taskStats: { todo: number; inProgress: number; inReview: number; done: number; overdue: number }
  recentTasks: AdminProjectTask[]
  upcomingTasks: AdminProjectTask[]
}

const client = axios.create({ baseURL: '/api/admin/projects', timeout: 8_000 })

export async function listAdminProjects(token: string, q: string, page: number, signal: AbortSignal) {
  const response = await client.get<{ data: AdminProjectList }>('', {
    params: { q: q.trim() || undefined, page },
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  return response.data.data
}

export async function getAdminProject(token: string, id: string, signal: AbortSignal) {
  const response = await client.get<{ data: AdminProjectDetail }>(`/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  return response.data.data
}

export async function deleteAdminProject(token: string, id: number, signal: AbortSignal) {
  await client.delete(`/${id}`, { headers: { Authorization: `Bearer ${token}` }, signal })
}

export function adminProjectDeleteError(error: unknown) {
  if (axios.isAxiosError(error) && error.response?.status === 409) {
    return error.response.data?.message === 'Project deletion is blocked by database dependencies'
      ? 'Không thể xóa vì cấu hình liên kết dữ liệu chưa phù hợp. Vui lòng báo cho nhóm quản trị.'
      : 'Không thể xóa do xung đột dữ liệu. Vui lòng tải lại dự án rồi thử lại.'
  }

  if (axios.isAxiosError(error) && (!error.response || error.response.status >= 500)) {
    return 'Chưa xác nhận được kết quả xóa. Vui lòng tải lại danh sách để kiểm tra.'
  }
  return adminProjectError(error)
}

export function adminProjectError(error: unknown) {
  if (!axios.isAxiosError(error)) return 'Có lỗi xảy ra. Vui lòng thử lại.'
  if (!error.response) return 'Không thể kết nối đến TaskFlow. Vui lòng thử lại.'

  switch (error.response.status) {
    case 400: return 'Mã dự án hoặc thông tin tìm kiếm không hợp lệ.'
    case 401: return 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.'
    case 403: return 'Bạn không có quyền quản trị dự án.'
    case 404: return 'Không tìm thấy dự án.'
    default: return 'TaskFlow chưa thể tải dữ liệu dự án. Vui lòng thử lại.'
  }
}
