import { useState } from 'react'
import type { AxiosInstance } from 'axios'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/authContext'
import { CreateTaskForm } from './CreateTaskForm'
import { useTaskRequest } from './useTaskRequest'
import { projectTasksPath, type ProjectTask, type TaskCreationOptions } from './projectTasksApi'

export function TaskActions({ client, projectId, task, onSaved }: {
  client: AxiosInstance; projectId: string; task: ProjectTask; onSaved: () => void
}) {
  const { session } = useAuth()
  const { outcome, retry } = useTaskRequest<TaskCreationOptions>(client, projectTasksPath(projectId) + '/options')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  if (!outcome) return <p role="status">Loading task permissions…</p>
  if ('errorStatus' in outcome) return <div><p role="alert">Could not load task permissions.</p><button onClick={retry}>Retry permissions</button></div>
  const options = outcome.data
  const canChangeStatus = options.canCreate || (session.status === 'signedIn' && session.user.id === task.assigneeId)

  async function remove() {
    setBusy(true)
    setError('')
    try {
      await client.delete(projectTasksPath(projectId, task.id))
      navigate(projectTasksPath(projectId), { replace: true })
    } catch {
      setError('Could not confirm deletion. Reload the task to check its current state.')
    } finally { setBusy(false) }
  }
  return <section aria-label="Task actions" className="task-actions">
    {error && <p role="alert">{error}</p>}
    {options.canCreate && (editing
      ? <CreateTaskForm task={task} client={client} projectId={projectId} options={options} onCancel={() => setEditing(false)} onCreated={() => { setEditing(false); onSaved() }} />
      : <div className="task-create-actions"><button className="project-primary" onClick={() => setEditing(true)}>Edit task</button><button className="project-danger" onClick={() => setDeleting(true)}>Delete task</button></div>)}
    {!editing && canChangeStatus && <TaskStatusControl client={client} projectId={projectId} task={task} onSaved={onSaved} />}
    {deleting && <div role="group" aria-label="Confirm task deletion">
      <p>Delete “{task.title}”? This permanently removes the task.</p>
      <button className="project-danger" disabled={busy} onClick={() => void remove()}>{busy ? 'Deleting…' : 'Confirm delete'}</button>
      <button disabled={busy} onClick={() => setDeleting(false)}>Cancel</button>
    </div>}
  </section>
}

export function TaskStatusControl({ client, projectId, task, onSaved }: {
  client: AxiosInstance; projectId: string; task: ProjectTask; onSaved: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function change(status: string) {
    setBusy(true)
    setError('')
    try {
      await client.patch(projectTasksPath(projectId, task.id), { status })
      onSaved()
    } catch { setError('Status could not be saved. Reload to check the current task.') }
    finally { setBusy(false) }
  }
  return <div className="task-status-control">
    <label>Status for {task.title}
      <select value={task.status} disabled={busy || task.status === 'IN_REVIEW'} onChange={event => void change(event.target.value)}>
        <option value="TODO">To do</option><option value="IN_PROGRESS">In progress</option>
        {task.status === 'IN_REVIEW' && <option value="IN_REVIEW">Awaiting review</option>}
        {task.status === 'DONE' && <option value="DONE">Done</option>}
      </select>
    </label>
    <p>Completion requires an accepted submission.</p>
    {busy && <p role="status">Saving status…</p>}{error && <p role="alert">{error}</p>}
  </div>
}
