import axios, { type AxiosInstance } from 'axios'

export const statuses = ['ACTIVE', 'COMPLETED', 'ARCHIVED'] as const
export type ProjectStatus = (typeof statuses)[number]
export type ProjectInput = { name: string; description: string; status: ProjectStatus }
export type Project = Omit<ProjectInput, 'description'> & {
  id: number
  description: string | null
  createdAt: string
  updatedAt: string
  isOwner: boolean
  memberCount: number
  taskCount: number
}

export const apiBase = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api'

export async function read<T>(client: AxiosInstance, path: string, signal: AbortSignal, params?: object) {
  const response = await client.get<{ data: T }>(path, { signal, params })
  return response.data.data
}

export function messageFor(error: unknown) {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    if (error.response?.status === 401) return 'Your session has expired or is missing. Connect again to continue.'
    return error.response?.data.message ?? 'Could not reach TaskFlow. Try again.'
  }
  return 'Something went wrong. Try again.'
}
