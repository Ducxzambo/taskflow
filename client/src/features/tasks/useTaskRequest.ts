import { isAxiosError, type AxiosInstance } from 'axios'
import { useCallback, useEffect, useState } from 'react'
import { getTaskData } from './projectTasksApi'

type TaskOutcome<T> = { data: T } | { errorStatus: number | undefined }

export function useTaskRequest<T>(client: AxiosInstance, path: string, revision = 0) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    client: AxiosInstance
    path: string
    attempt: number
    revision: number
    outcome: TaskOutcome<T>
  } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const request = { client, path, attempt, revision }

    async function load() {
      try {
        const data = await getTaskData<T>(client, path, controller.signal)
        if (!controller.signal.aborted) setResult({ ...request, outcome: { data } })
      } catch (error) {
        if (!controller.signal.aborted) {
          const errorStatus = isAxiosError(error) ? error.response?.status : undefined
          setResult({ ...request, outcome: { errorStatus } })
        }
      }
    }

    void load()
    return () => controller.abort()
  }, [client, path, attempt, revision])

  const outcome = result?.client === client && result.path === path && result.attempt === attempt && result.revision === revision
    ? result.outcome
    : null
  const retry = useCallback(() => setAttempt(current => current + 1), [])
  return { outcome, retry }
}
