import type { AxiosInstance } from 'axios'

export type ProjectTask = {
  id: number
  title: string
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
  status: 'TODO' | 'IN_PROGRESS' | 'DONE'
  deadline: string | null
}

export async function listProjectTasks(
  client: AxiosInstance,
  projectId: string,
  signal: AbortSignal,
): Promise<ProjectTask[]> {
  const response = await client.get<{ success: true; data: ProjectTask[] }>(
    `projects/${projectId}/tasks`,
    { signal },
  )
  return response.data.data
}
