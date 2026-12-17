import axios, { type AxiosRequestConfig } from 'axios'
import { useCallback } from 'react'
import { useAuth } from '../auth/authContext'
import { createApiClient } from '../auth/apiClient'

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

const api = createApiClient('/api')

export function useProjectRequest() {
  const { requestWithSession } = useAuth()
  return useCallback(
    <Result,>(config: AxiosRequestConfig) => requestWithSession(async () => {
      const response = await api.request<{ data: Result }>(config)
      return response.data?.data
    }),
    [requestWithSession],
  )
}

export type ProjectRequest = ReturnType<typeof useProjectRequest>

export function read<T>(request: ProjectRequest, url: string, signal: AbortSignal, params?: object) {
  return request<T>({ url, signal, params })
}

export function messageFor(error: unknown) {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    if (error.response?.status === 401) return 'Your session has expired or is missing. Connect again to continue.'
    return error.response?.data.message ?? 'Could not reach TaskFlow. Try again.'
  }
  return 'Something went wrong. Try again.'
}
