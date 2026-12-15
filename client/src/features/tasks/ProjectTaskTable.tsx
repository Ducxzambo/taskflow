import { Link } from 'react-router-dom'
import { TaskDeadline, TaskPriority, TaskStatus } from './ProjectTaskFields'
import { projectTasksPath, type ProjectTask } from './projectTasksApi'

export function ProjectTaskTable({ projectId, tasks }: { projectId: string; tasks: ProjectTask[] }) {
  return (
    <>
      <div className="project-task-table-scroll" role="region" aria-label="Project task table" tabIndex={0}>
        <table className="project-task-table" aria-labelledby="project-tasks-heading">
          <colgroup>
            <col />
            <col className="project-task-table__priority" />
            <col className="project-task-table__status" />
            <col className="project-task-table__deadline" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Task title</th>
              <th scope="col">Priority</th>
              <th scope="col">Status</th>
              <th scope="col">Due date</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id}>
                <th scope="row">
                  <Link className="project-task-title-link" to={projectTasksPath(projectId, task.id)}>{task.title}</Link>
                </th>
                <td><TaskPriority priority={task.priority} /></td>
                <td><TaskStatus status={task.status} /></td>
                <td className="project-task-table__date"><TaskDeadline deadline={task.deadline} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="project-task-count" role="status">
        {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
      </p>
    </>
  )
}
