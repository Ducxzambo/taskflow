import type { AxiosInstance } from 'axios'

export type ProjectTask = {
  id: number
  title: string
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
  status: 'TODO' | 'IN_PROGRESS' | 'DONE'
  deadline: string | null
}

export function isTaskRouteId(value: string | undefined): value is string {
  return value !== undefined && /^[1-9][0-9]*$/.test(value) && Number(value) <= 2_147_483_647
}

export function projectTasksPath(projectId: string, taskId?: string | number): string {
  const path = `/projects/${projectId}/tasks`
  return taskId === undefined ? path : `${path}/${taskId}`
}

export async function getTaskData<T>(client: AxiosInstance, path: string, signal: AbortSignal): Promise<T> {
  const { data } = await client.get<{ success: true; data: T }>(path, { signal })
  return data.data
}
