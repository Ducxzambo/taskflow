import { isAxiosError, type AxiosInstance } from 'axios'
import { useRef, useState, type FormEvent } from 'react'
import { projectTasksPath, type ProjectTask, type TaskCreationOptions } from './projectTasksApi'

export function CreateTaskForm({ client, projectId, options, onCreated, onCancel, task: currentTask, initial }: {
  client: AxiosInstance
  projectId: string
  options: TaskCreationOptions
  onCreated: (task: ProjectTask) => void
  onCancel: () => void
  task?: ProjectTask
  initial?: Partial<Pick<ProjectTask, 'title' | 'description' | 'priority'>>
}) {
  // Compare edits with the values shown when the form opened.
  const [task] = useState(currentTask)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const description = String(form.get('description') ?? '')
    const localDeadline = String(form.get('deadline') ?? '')
    const deadline = localDeadline ? new Date(localDeadline) : null
    if (!title || title.length > 150 || (deadline && !Number.isFinite(deadline.getTime()))) {
      setError('Enter a title and a valid deadline.')
      return
    }
    if (description.length > 2000) {
      setError('Shorten the description to 2,000 characters before saving.')
      return
    }
    const values = {
      title,
      description: description || null,
      priority: form.get('priority'),
      deadline: deadline?.toISOString() ?? null,
      assigneeId: form.get('assigneeId') ? Number(form.get('assigneeId')) : null,
      ...(task ? { status: form.get('status') } : {}),
    }
    let data: Partial<typeof values> = values
    if (task) {
      const baseline = { ...task, title: task.title.trim(), description: task.description || null, assigneeId: task.assigneeId ?? null }
      data = Object.fromEntries(Object.entries(values).filter(([field, value]) => {
        if (field === 'deadline' && task.deadline && localDeadline) {
          return Date.parse(localDeadline + 'Z') !== Date.parse(localDateTime(task.deadline) + 'Z')
        }
        return value !== baseline[field as keyof typeof baseline]
      }))
      if (Object.keys(data).length === 0) {
        setError('No changes to save.')
        return
      }
    }
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      const response = await client.request<{ success: true; data: ProjectTask }>({
        method: task ? 'PATCH' : 'POST', url: projectTasksPath(projectId, task?.id), data,
      })
      onCreated(response.data.data)
    } catch (cause) {
      const status = isAxiosError(cause) ? cause.response?.status : undefined
      setError(status === 403 ? 'Only the project owner can save these task fields.'
        : status === 404 ? 'This project is unavailable.'
        : status === 400 ? 'Check the task fields and select an active project participant.'
        : 'Could not confirm the save. Check the task before trying again.')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return <section aria-labelledby="create-task-heading" className="task-create">
    <h2 id="create-task-heading">{task ? 'Edit task' : 'Create task'}</h2>
    <form onSubmit={(event) => void submit(event)}>
      <fieldset disabled={saving}>
        <label htmlFor="task-title-input">Title</label>
        <input id="task-title-input" name="title" required maxLength={150} defaultValue={initial?.title ?? task?.title} autoFocus />
        <label htmlFor="task-description-input">Description</label>
        <textarea id="task-description-input" name="description" maxLength={2000} rows={4} defaultValue={initial?.description ?? task?.description ?? ''} />
        {(initial?.description?.length ?? 0) > 2000 && <p className="task-ai-help">Review the combined description. The limit is 2,000 characters.</p>}
        {task && <><label htmlFor="task-status-input">Status</label><select id="task-status-input" name="status" defaultValue={task.status}>
          <option value="TODO" disabled={task.status === 'IN_REVIEW'}>To do</option><option value="IN_PROGRESS" disabled={task.status === 'IN_REVIEW'}>In progress</option>
          {task.status === 'IN_REVIEW' && <option value="IN_REVIEW">Awaiting review</option>}
          {task.status === 'DONE' && <option value="DONE">Done</option>}
        </select></>}
        <label htmlFor="task-priority-input">Priority</label>
        <select id="task-priority-input" name="priority" defaultValue={initial?.priority ?? task?.priority ?? 'MEDIUM'}>
          <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
        </select>
        <label htmlFor="task-deadline-input">Deadline (your local time)</label>
        <input id="task-deadline-input" name="deadline" type="datetime-local" defaultValue={task?.deadline ? localDateTime(task.deadline) : ''} step="0.001" />
        <label htmlFor="task-assignee-input">Assignee</label>
        <select id="task-assignee-input" name="assigneeId" defaultValue={task?.assigneeId ?? ''}>
          <option value="">Unassigned</option>
          {task?.assigneeId && !options.assignees.some(person => person.id === task.assigneeId) && <option value={task.assigneeId}>Unavailable participant #{task.assigneeId}</option>}
          {options.assignees.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
        </select>
        {error && <p role="alert">{error}</p>}
        <div className="task-create-actions">
          <button className="project-primary" type="submit">{saving ? 'Saving…' : task ? 'Save changes' : 'Create task'}</button>
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
      {saving && <p role="status">Saving task…</p>}
    </form>
  </section>
}

function localDateTime(value: string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, -1)
}
