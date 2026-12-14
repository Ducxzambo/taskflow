import { isAxiosError, type AxiosInstance } from 'axios'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { TaskAiSuggestion } from './projectTasksApi'

// Allow for the provider's 15-second deadline and API overhead.
const previewTimeoutMs = 20_000

export function TaskAiPanel<Result>({ client, path, title, kind, onClose, renderResult }: {
  client: AxiosInstance
  path: string
  title: string
  kind?: TaskAiSuggestion['kind']
  onClose: () => void
  renderResult: (result: Result) => ReactNode
}) {
  const heading = useId()
  const briefId = useId()
  const helpId = useId()
  const pending = useRef<AbortController | null>(null)
  const [brief, setBrief] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const Heading = kind ? 'h3' : 'h2'

  useEffect(() => () => pending.current?.abort(), [])

  async function suggest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const input = brief.trim()
    if (!input || input.length > 2000) {
      setError('Enter a task brief of 1 to 2,000 characters.')
      return
    }

    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const body = kind ? { brief: input, kind } : { brief: input }
      const response = await client.post<{ success: true; data: Result }>(path, body, {
        signal: controller.signal,
        timeout: previewTimeoutMs,
      })
      if (!controller.signal.aborted) setResult(response.data.data)
    } catch (cause) {
      if (controller.signal.aborted) return
      const message = isAxiosError<{ message?: unknown }>(cause) ? cause.response?.data?.message : undefined
      setError(typeof message === 'string' ? message : 'Could not get AI suggestions. Try again.')
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return <section className="task-create task-ai-panel" aria-labelledby={heading}>
    <Heading id={heading}>{title}</Heading>
    <form onSubmit={(event) => void suggest(event)}>
      <fieldset disabled={loading}>
        <label htmlFor={briefId}>{kind ? 'Task context' : 'Task brief'}</label>
        <p className="task-ai-help" id={helpId}>Use non-sensitive details. Gemini receives the brief you submit.</p>
        <textarea id={briefId} aria-describedby={helpId} value={brief} onChange={(event) => {
          setBrief(event.target.value)
          setResult(null)
          setError('')
        }} rows={4} maxLength={2000} required autoFocus />
      </fieldset>
      {error && <p className="project-task-message" role="alert">{error}</p>}
      <div className="task-create-actions">
        <button className="project-primary" type="submit" disabled={loading}>{loading ? 'Generating…' : 'Generate preview'}</button>
        <button type="button" onClick={onClose}>Close AI tools</button>
      </div>
    </form>
    {loading && <p role="status">Generating an AI preview…</p>}
    {result && <>
      <p className="task-ai-help" role="status">Preview ready. Review the result before using it.</p>
      {renderResult(result)}
    </>}
  </section>
}
