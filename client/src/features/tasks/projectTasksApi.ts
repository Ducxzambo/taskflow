import type { AxiosInstance } from 'axios'

export type ProjectTask = {
  id: number
  title: string
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
  status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'
  deadline: string | null
  description?: string | null
  assigneeId?: number | null
}

export type TaskCreationOptions = {
  canCreate: boolean
  assignees: { id: number; fullName: string }[]
}

export type TaskSuggestion = { title: string; description: string; priority: ProjectTask['priority'] }
export type TaskAiSuggestion =
  | { kind: 'breakdown'; steps: string[] }
  | { kind: 'description'; description: string }
  | { kind: 'priority'; priority: ProjectTask['priority']; reason: string }

export function isTaskRouteId(value: string | undefined): value is string {
  return value !== undefined && /^[1-9][0-9]*$/.test(value) && Number(value) <= 2_147_483_647
}

export function taskReturnPath(value: unknown): string {
  if (value === '/tasks' || value === '/tasks/me') return value
  if (value === '/projects' || value === '/dashboard') return value
  if (typeof value !== 'string') return '/account'
  const project = /^\/projects\/([1-9][0-9]*)(?:\/members)?$/.exec(value)
  if (project && isTaskRouteId(project[1])) return value
  const match = /^\/projects\/([1-9][0-9]*)\/tasks(?:\/([1-9][0-9]*))?$/.exec(value)
  return match && isTaskRouteId(match[1]) && (match[2] === undefined || isTaskRouteId(match[2]))
    ? value : '/account'
}

export function projectTasksPath(projectId: string, taskId?: string | number): string {
  const path = `/projects/${projectId}/tasks`
  return taskId === undefined ? path : `${path}/${taskId}`
}

export async function getTaskData<T>(client: AxiosInstance, path: string, signal: AbortSignal): Promise<T> {
  const { data } = await client.get<{ success: true; data: T }>(path, { signal })
  return data.data
}
