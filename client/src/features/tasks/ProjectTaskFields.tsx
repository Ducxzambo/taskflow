import type { ProjectTask } from './projectTasksApi'

const priorityLabels = { LOW: 'Thấp', MEDIUM: 'Vừa', HIGH: 'Cao' }
const statusLabels = { TODO: 'Cần làm', IN_PROGRESS: 'Đang làm', IN_REVIEW: 'Chờ duyệt', DONE: 'Hoàn thành' }
const deadlineFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
})

export function TaskPriority({ priority }: { priority: ProjectTask['priority'] }) {
  return <span className="project-task-badge" data-priority={priority} lang="vi">{priorityLabels[priority]}</span>
}

export function TaskStatus({ status }: { status: ProjectTask['status'] }) {
  return <span className="project-task-badge" data-status={status} lang="vi">{statusLabels[status]}</span>
}

export function TaskDeadline({ deadline }: { deadline: ProjectTask['deadline'] }) {
  return deadline ? <time dateTime={deadline}>{deadlineFormat.format(new Date(deadline))}</time> : 'No date'
}
