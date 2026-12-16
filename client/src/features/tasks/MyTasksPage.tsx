import type { AxiosInstance } from 'axios'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTaskRequest } from './useTaskRequest'
import { projectTasksPath, type ProjectTask } from './projectTasksApi'
import { TaskFilters } from './TaskFilters'
import { TaskReadError } from './TaskReadError'
import { TaskStatus, TaskDeadline } from './ProjectTaskFields'
import './projectTaskList.css'
import { DeadlineCalendar } from './DeadlineCalendar'

type AssignedTask = ProjectTask & { projectId: number; project: { name: string } }

export function MyTasksPage({ client }: { client: AxiosInstance }) {
  const [params] = useSearchParams()
  const [calendar, setCalendar] = useState(false)
  const { outcome, retry } = useTaskRequest<AssignedTask[]>(client, '/tasks/me?' + params.toString())
  return <section className="project-tasks-page project-tasks-content">
    <h1>My Tasks</h1><div className="project-panel"><TaskFilters />
      <div className="task-create-actions" role="group" aria-label="Task view">
        <button type="button" aria-pressed={!calendar} onClick={() => setCalendar(false)}>Show list</button>
        <button type="button" aria-pressed={calendar} onClick={() => setCalendar(true)}>Show calendar</button>
      </div>
    </div>
    {!outcome ? <p role="status" className="project-task-message task-loading">Loading assigned tasks…</p>
      : 'errorStatus' in outcome ? <TaskReadError status={outcome.errorStatus} resource="list" onRetry={retry} />
      : calendar ? <DeadlineCalendar tasks={outcome.data} />
      : outcome.data.length === 0 ? <p role="status">No matching assigned tasks.</p>
      : <ul className="my-tasks">{outcome.data.map(task => <li key={task.id}>
          <Link to={projectTasksPath(String(task.projectId), task.id)}>{task.title}</Link>
          <p>{task.project.name}</p><TaskStatus status={task.status} /> <TaskDeadline deadline={task.deadline} />
        </li>)}</ul>}
  </section>
}
