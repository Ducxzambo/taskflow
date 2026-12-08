import type { AxiosInstance } from 'axios'
import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { ProjectTaskTable } from './ProjectTaskTable'
import { TaskReadError } from './TaskReadError'
import { isTaskRouteId, projectTasksPath, type ProjectTask, type TaskCreationOptions } from './projectTasksApi'
import { CreateTaskForm } from './CreateTaskForm'
import { useTaskRequest } from './useTaskRequest'
import './projectTaskList.css'
import { TaskFilters } from './TaskFilters'
import { TaskBoard } from './TaskBoard'
import { DeadlineCalendar } from './DeadlineCalendar'

function ProjectTaskResults({ client, projectId, view, canManage }: { client: AxiosInstance; projectId: string; view: 'table' | 'board' | 'calendar'; canManage: boolean }) {
  const [params] = useSearchParams()
  const { outcome, retry } = useTaskRequest<ProjectTask[]>(client, projectTasksPath(projectId) + '?' + params.toString())

  if (!outcome) {
    return <p className="project-task-message" role="status">Loading tasks…</p>
  }

  if ('errorStatus' in outcome) {
    return <TaskReadError status={outcome.errorStatus} resource="list" onRetry={retry} />
  }

  if (view === 'calendar') return <DeadlineCalendar tasks={outcome.data} projectId={projectId} />

  if (outcome.data.length === 0) {
    return <p className="project-task-message" role="status">No tasks in this project.</p>
  }

  return view === 'board' ? <TaskBoard tasks={outcome.data} projectId={projectId} client={client} canManage={canManage} onSaved={retry} />
    : <ProjectTaskTable projectId={projectId} tasks={outcome.data} />
}

function ProjectTasksContent({ client, projectId }: { client: AxiosInstance; projectId: string }) {
  const { outcome, retry } = useTaskRequest<TaskCreationOptions>(client, projectTasksPath(projectId) + '/options')
  const [creating, setCreating] = useState(false)
  const [revision, setRevision] = useState(0)
  const [created, setCreated] = useState<ProjectTask | null>(null)
  const [view, setView] = useState<'table' | 'board' | 'calendar'>('table')
  const options = outcome && 'data' in outcome ? outcome.data : null
  return <>
    <TaskFilters />
    <div className="task-create-actions task-list-actions">
      <div className="task-create-actions" role="group" aria-label="Task view">
        <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>Show table</button>
        <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')}>Show Kanban</button>
        <button type="button" aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>Show calendar</button>
      </div>
      {options?.canCreate && !creating && <button className="project-primary" type="button" onClick={() => { setCreated(null); setCreating(true) }}>Create task</button>}
    </div>
    {outcome && 'errorStatus' in outcome && <div>
      <p role="alert">Task creation permissions could not be loaded.</p>
      <button type="button" onClick={retry}>Retry permissions</button>
    </div>}
    {options?.canCreate && creating && <CreateTaskForm client={client} projectId={projectId} options={options}
          onCancel={() => setCreating(false)}
          onCreated={(task) => { setCreated(task); setCreating(false); setRevision((value) => value + 1) }} />}
    {created && <p role="status">Task “{created.title}” created.</p>}
    <ProjectTaskResults key={revision} client={client} projectId={projectId} view={view} canManage={options?.canCreate ?? false} />
  </>
}

type ProjectTaskListPageProps = {
  authenticatedClient?: AxiosInstance
  onSignOut?: () => void
}

export function ProjectTaskListPage({ authenticatedClient, onSignOut }: ProjectTaskListPageProps) {
  const { projectId } = useParams()
  const validProjectId = isTaskRouteId(projectId)

  let contents = <p className="project-task-message" role="alert">Invalid project ID.</p>
  if (validProjectId) {
    contents = authenticatedClient
      ? <ProjectTasksContent key={projectId} client={authenticatedClient} projectId={projectId} />
      : <p className="project-task-message" role="status">Sign in to view this project's tasks.</p>
  }

  return (
    <section className="project-tasks-page" aria-labelledby="project-tasks-heading">
      <div className="project-tasks-content">
        <header className="project-tasks-header project-tasks-header--with-actions">
          <div>
            {validProjectId && <p>Project #{projectId}</p>}
            <h1 id="project-tasks-heading">Tasks</h1>
          </div>
          {onSignOut && <button className="session-sign-out" type="button" onClick={onSignOut}>Sign out</button>}
        </header>
        <div className="project-tasks-panel">{contents}</div>
      </div>
    </section>
  )
}
