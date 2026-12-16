import type { AxiosInstance } from 'axios'
import { Link, useParams } from 'react-router-dom'
import { TaskDeadline, TaskPriority, TaskStatus } from './ProjectTaskFields'
import { TaskReadError } from './TaskReadError'
import { isTaskRouteId, projectTasksPath, type ProjectTask } from './projectTasksApi'
import { useTaskRequest } from './useTaskRequest'
import './projectTaskList.css'
import { TaskActions } from './TaskActions'
import { TaskDiscussion } from './TaskDiscussion'
import { TaskAttachments } from './TaskAttachments'
import { TaskSubmissions } from './TaskSubmissions'
import { useCallback, useState } from 'react'
import { TaskActivity } from './TaskActivity'

function TaskDetails({ client, path }: { client: AxiosInstance; path: string }) {
  const [taskRevision, setTaskRevision] = useState(0)
  const [activityRevision, setActivityRevision] = useState(0)
  const activityChanged = useCallback(() => setActivityRevision(value => value + 1), [])
  const taskChanged = useCallback(() => {
    setTaskRevision(value => value + 1)
    activityChanged()
  }, [activityChanged])
  const { outcome, retry } = useTaskRequest<ProjectTask>(client, path, taskRevision, { retainData: true })

  if (!outcome) {
    return <p className="project-task-message task-loading" role="status">Loading task details…</p>
  }
  if ('errorStatus' in outcome) {
    return <TaskReadError status={outcome.errorStatus} resource="detail" onRetry={retry} />
  }

  const task = outcome.data
  return (
    <article className="project-task-detail" aria-labelledby="task-title">
      <h2 id="task-title">{task.title}</h2>
      <p>Assignee {task.assigneeId ? `#${task.assigneeId}` : 'unassigned'}</p>
      <dl className="project-task-detail__fields">
        <div><dt>Priority</dt><dd><TaskPriority priority={task.priority} /></dd></div>
        <div><dt>Status</dt><dd><TaskStatus status={task.status} /></dd></div>
        <div><dt>Due date</dt><dd><TaskDeadline deadline={task.deadline} /></dd></div>
      </dl>
      <section className="task-requirements" aria-labelledby="task-requirements-heading">
        <h2 id="task-requirements-heading">Task requirements</h2>
        <p className="project-task-description">{task.description || 'No written requirements yet.'}</p>
        <TaskActions client={client} projectId={path.split('/')[2]} task={task} onSaved={taskChanged} />
        <TaskAttachments key={path + '/attachments'} client={client} path={path} title="Requirement files" onChanged={activityChanged} />
      </section>
      <TaskSubmissions key={path + '/submissions'} client={client} path={path} revision={taskRevision} onTaskChanged={taskChanged} />
      <TaskDiscussion key={path} client={client} path={path} onChanged={activityChanged} />
      <TaskActivity client={client} path={path} revision={activityRevision} />
    </article>
  )
}

type ProjectTaskDetailPageProps = {
  authenticatedClient?: AxiosInstance
  onSignOut?: () => void
}

export function ProjectTaskDetailPage({ authenticatedClient, onSignOut }: ProjectTaskDetailPageProps) {
  const { projectId, taskId } = useParams()
  const validProject = isTaskRouteId(projectId)
  let contents = <p className="project-task-message" role="alert">Invalid project or task ID.</p>
  if (validProject && isTaskRouteId(taskId)) {
    contents = authenticatedClient
      ? <TaskDetails client={authenticatedClient} path={projectTasksPath(projectId, taskId)} />
      : <p className="project-task-message" role="status">Sign in to view this task.</p>
  }

  return (
    <section className="project-tasks-page">
      <div className="project-tasks-content">
        <header className="project-tasks-header project-tasks-header--with-actions">
          <div>
            {validProject && <Link className="project-tasks-back" to={projectTasksPath(projectId)}>Back to tasks</Link>}
            <h1>Task details</h1>
          </div>
          {onSignOut && <button className="session-sign-out" type="button" onClick={onSignOut}>Sign out</button>}
        </header>
        <div className="project-tasks-panel">{contents}</div>
      </div>
    </section>
  )
}
