import { useState } from 'react'
import type { AxiosInstance } from 'axios'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/authContext'
import { CreateTaskForm } from './CreateTaskForm'
import { TaskAiPanel } from './TaskAiPanel'
import { TaskPriority } from './ProjectTaskFields'
import { useTaskRequest } from './useTaskRequest'
import { projectTasksPath, type ProjectTask, type TaskAiSuggestion, type TaskCreationOptions } from './projectTasksApi'

const taskAiTools = [
  { kind: 'breakdown', label: 'Break down with AI' },
  { kind: 'description', label: 'Suggest description with AI' },
  { kind: 'priority', label: 'Suggest priority with AI' },
] as const

type TaskEditPrefill = Partial<Pick<ProjectTask, 'description' | 'priority'>>

export function TaskActions({ client, projectId, task, onSaved }: {
  client: AxiosInstance; projectId: string; task: ProjectTask; onSaved: () => void
}) {
  const { session } = useAuth()
  const { outcome, retry } = useTaskRequest<TaskCreationOptions>(client, projectTasksPath(projectId) + '/options')
  const [form, setForm] = useState<{ mode: 'edit'; initial?: TaskEditPrefill } | { mode: 'ai'; tool: typeof taskAiTools[number] } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  if (!outcome) return <p role="status">Loading task permissions…</p>
  if ('errorStatus' in outcome) return <div><p role="alert">Could not load task permissions.</p><button onClick={retry}>Retry permissions</button></div>
  const options = outcome.data
  const canChangeStatus = options.canCreate || (session.status === 'signedIn' && session.user.id === task.assigneeId)

  function reviewSuggestion(suggestion: TaskAiSuggestion) {
    if (suggestion.kind === 'breakdown') {
      const steps = suggestion.steps.map((step, index) => `${index + 1}. ${step}`).join('\n')
      const description = [task.description, `Suggested steps\n${steps}`].filter(Boolean).join('\n\n')
      setForm({ mode: 'edit', initial: { description } })
    } else {
      const initial = suggestion.kind === 'description' ? { description: suggestion.description } : { priority: suggestion.priority }
      setForm({ mode: 'edit', initial })
    }
  }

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
    {options.canCreate && !form && !deleting && <div className="task-create-actions">
      <button className="project-primary" type="button" onClick={() => setForm({ mode: 'edit' })}>Edit task</button>
      {taskAiTools.map(tool => <button key={tool.kind} type="button" onClick={() => setForm({ mode: 'ai', tool })}>{tool.label}</button>)}
      <button className="project-danger" type="button" onClick={() => setDeleting(true)}>Delete task</button>
    </div>}
    {options.canCreate && form?.mode === 'edit' && <CreateTaskForm task={task} client={client} projectId={projectId}
      options={options} initial={form.initial} onCancel={() => setForm(null)} onCreated={() => { setForm(null); onSaved() }} />}
    {options.canCreate && form?.mode === 'ai' && <TaskAiPanel<TaskAiSuggestion> client={client}
      path={projectTasksPath(projectId, task.id) + '/ai-suggestions'} title={form.tool.label} kind={form.tool.kind}
      onClose={() => setForm(null)} renderResult={(suggestion) => <>
        {suggestion.kind === 'breakdown' && <ol className="task-ai-steps">
          {suggestion.steps.map((step, index) => <li key={index}>{step}</li>)}
        </ol>}
        {suggestion.kind === 'description' && <p className="project-task-description">{suggestion.description}</p>}
        {suggestion.kind === 'priority' && <div><TaskPriority priority={suggestion.priority} />
          <p className="project-task-description">{suggestion.reason}</p></div>}
        <button type="button" onClick={() => reviewSuggestion(suggestion)}>
          {suggestion.kind === 'breakdown' ? 'Add steps to description' : 'Use suggestion'}
        </button>
      </>} />}
    {!form && !deleting && canChangeStatus && <TaskStatusControl client={client} projectId={projectId} task={task} onSaved={onSaved} />}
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
