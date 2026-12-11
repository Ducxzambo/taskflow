import type { ProjectTask } from './projectTasksApi'

const priorityLabels = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' }
const statusLabels = { TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'Awaiting review', DONE: 'Done' }
const deadlineFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
})

export function TaskPriority({ priority }: { priority: ProjectTask['priority'] }) {
  return <span className="project-task-badge" data-priority={priority} lang="en">{priorityLabels[priority]}</span>
}

export function TaskStatus({ status }: { status: ProjectTask['status'] }) {
  return <span className="project-task-badge" data-status={status} lang="en">{statusLabels[status]}</span>
}

export function TaskDeadline({ deadline }: { deadline: ProjectTask['deadline'] }) {
  return deadline ? <time dateTime={deadline}>{deadlineFormat.format(new Date(deadline))}</time> : 'No date'
}
