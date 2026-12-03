import type { ProjectTask } from './projectTasksApi'

const priorityLabels = { LOW: 'Thấp', MEDIUM: 'Vừa', HIGH: 'Cao' }
const statusLabels = { TODO: 'Cần làm', IN_PROGRESS: 'Đang làm', DONE: 'Hoàn thành' }
const deadlineFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
})

export function ProjectTaskTable({ tasks }: { tasks: ProjectTask[] }) {
  return (
    <>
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
              <th scope="row">{task.title}</th>
              <td>
                <span className="project-task-badge" data-priority={task.priority} lang="vi">
                  {priorityLabels[task.priority]}
                </span>
              </td>
              <td>
                <span className="project-task-badge" data-status={task.status} lang="vi">
                  {statusLabels[task.status]}
                </span>
              </td>
              <td className="project-task-table__date">
                {task.deadline ? (
                  <time dateTime={task.deadline}>{deadlineFormat.format(new Date(task.deadline))}</time>
                ) : (
                  'No date'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="project-task-count" role="status">
        {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
      </p>
    </>
  )
}
