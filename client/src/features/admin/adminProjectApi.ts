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
      ? 'The project cannot be deleted because its data relationships need attention. Please contact an administrator.'
      : 'The project could not be deleted due to a data conflict. Reload the project and try again.'
  }

  if (axios.isAxiosError(error) && (!error.response || error.response.status >= 500)) {
    return 'Deletion could not be confirmed. Reload the list to check the result.'
  }
  return adminProjectError(error)
}

export function adminProjectError(error: unknown) {
  if (!axios.isAxiosError(error)) return 'Something went wrong. Please try again.'
  if (!error.response) return 'Unable to connect to TaskFlow. Please try again.'

  switch (error.response.status) {
    case 400: return 'Invalid project ID or search information.'
    case 401: return 'Your session is no longer valid. Please sign in again.'
    case 403: return 'You do not have permission to administer projects.'
    case 404: return 'Project not found.'
    default: return 'TaskFlow could not load project data. Please try again.'
  }
}
