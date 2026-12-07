import { useEffect, useState } from 'react'
import { messageFor } from './projectApi'

type Resource<T> = { data: T | null; error: string; pending: boolean }

export function useProjectData<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<Resource<T>>({ data: null, error: '', pending: true })
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(async () => {
      if (controller.signal.aborted) return
      setResult({ data: null, error: '', pending: true })
      try {
        const data = await load(controller.signal)
        if (!controller.signal.aborted) setResult({ data, error: '', pending: false })
      } catch (error) {
        if (!controller.signal.aborted) setResult({ data: null, error: messageFor(error), pending: false })
      }
    })
    return () => controller.abort()
  }, [load, revision])

  return { ...result, refresh: () => setRevision((value) => value + 1) }
}
