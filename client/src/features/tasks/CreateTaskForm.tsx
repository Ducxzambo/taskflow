import { isAxiosError, type AxiosInstance } from 'axios'
import { useRef, useState, type FormEvent } from 'react'
import { projectTasksPath, type ProjectTask, type TaskCreationOptions } from './projectTasksApi'

export function CreateTaskForm({ client, projectId, options, onCreated, onCancel }: {
  client: AxiosInstance
  projectId: string
  options: TaskCreationOptions
  onCreated: (task: ProjectTask) => void
  onCancel: () => void
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const localDeadline = String(form.get('deadline') ?? '')
    const deadline = localDeadline ? new Date(localDeadline) : null
    if (!title || title.length > 150 || (deadline && !Number.isFinite(deadline.getTime()))) {
      setError('Enter a title and a valid deadline.')
      return
    }
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      const response = await client.post<{ success: true; data: ProjectTask }>(projectTasksPath(projectId), {
        title,
        description: String(form.get('description') ?? '') || null,
        priority: form.get('priority'),
        deadline: deadline?.toISOString() ?? null,
        assigneeId: form.get('assigneeId') ? Number(form.get('assigneeId')) : null,
      })
      onCreated(response.data.data)
    } catch (cause) {
      const status = isAxiosError(cause) ? cause.response?.status : undefined
      setError(status === 403 ? 'Only the project owner can create tasks.'
        : status === 404 ? 'This project is unavailable.'
        : status === 400 ? 'Check the task fields and select an active project participant.'
        : 'Could not confirm task creation. Check the task list before trying again.')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return <section aria-labelledby="create-task-heading" className="task-create">
    <h2 id="create-task-heading">Create task</h2>
    <form onSubmit={(event) => void submit(event)}>
      <fieldset disabled={saving}>
        <label htmlFor="task-title-input">Title</label>
        <input id="task-title-input" name="title" required maxLength={150} autoFocus />
        <label htmlFor="task-description-input">Description</label>
        <textarea id="task-description-input" name="description" maxLength={2000} rows={4} />
        <label htmlFor="task-priority-input">Priority</label>
        <select id="task-priority-input" name="priority" defaultValue="MEDIUM">
          <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
        </select>
        <label htmlFor="task-deadline-input">Deadline (your local time)</label>
        <input id="task-deadline-input" name="deadline" type="datetime-local" />
        <label htmlFor="task-assignee-input">Assignee</label>
        <select id="task-assignee-input" name="assigneeId" defaultValue="">
          <option value="">Unassigned</option>
          {options.assignees.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
        </select>
        {error && <p role="alert">{error}</p>}
        <div className="task-create-actions">
          <button type="submit">{saving ? 'Creating…' : 'Create task'}</button>
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
      {saving && <p role="status">Creating task…</p>}
    </form>
  </section>
}
