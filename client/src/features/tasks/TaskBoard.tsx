import { Link } from 'react-router-dom'
import type { AxiosInstance } from 'axios'
import { useAuth } from '../auth/authContext'
import { TaskStatusControl } from './TaskActions'
import { projectTasksPath, type ProjectTask } from './projectTasksApi'
import { TaskDeadline, TaskPriority } from './ProjectTaskFields'

export function TaskBoard({ tasks, projectId, client, canManage, onSaved }: {
  tasks: ProjectTask[]; projectId: string; client: AxiosInstance; canManage: boolean; onSaved: () => void
}) {
  const { session } = useAuth()
  return <div className="task-board">
    {(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] as const).map(status => {
      const columnTasks = tasks.filter(task => task.status === status)
      const label = status === 'TODO' ? 'To do' : status === 'IN_PROGRESS' ? 'In progress' : status === 'IN_REVIEW' ? 'Awaiting review' : 'Done'
      return <section key={status} aria-label={label} data-status={status}>
      <div className="task-board-heading"><h2>{label}</h2><span aria-label={`${columnTasks.length} tasks`}>{columnTasks.length}</span></div>
      {columnTasks.map(task => <article className="task-board-card" key={task.id}>
        <h3><Link to={projectTasksPath(projectId, task.id)}>{task.title}</Link></h3>
        <p><TaskPriority priority={task.priority} /></p><TaskDeadline deadline={task.deadline} />
        {(canManage || (session.status === 'signedIn' && task.assigneeId === session.user.id)) && <TaskStatusControl client={client} projectId={projectId} task={task} onSaved={onSaved} />}
      </article>)}
      {columnTasks.length === 0 && <p className="task-board-empty">No tasks in this stage.</p>}
    </section>})}
  </div>
}
