import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { AccountLayout, UserAvatar } from '../auth/AccountLayout'
import { AuthIcon } from '../auth/AuthIcon'
import { useAuth } from '../auth/authContext'
import { adminProjectError, getAdminProject } from './adminProjectApi'
import type { AdminProjectDetail, AdminProjectTask } from './adminProjectApi'
import './adminUsers.css'
import './adminProjects.css'

type DetailState = { key: string } & ({ data: AdminProjectDetail } | { message: string })

const numberFormat = new Intl.NumberFormat('en-GB')
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit' })
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short' })
const statusLabels: Record<AdminProjectTask['status'], string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'Awaiting review',
  DONE: 'Done',
}
const priorityLabels: Record<AdminProjectTask['priority'], string> = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' }

function TaskProgress({ project }: { project: AdminProjectDetail }) {
  const segments = [
    { label: 'Done', value: project.taskStats.done, tone: 'done' },
    { label: 'In progress', value: project.taskStats.inProgress, tone: 'progress' },
    { label: 'Awaiting review', value: project.taskStats.inReview, tone: 'progress' },
    { label: 'To do', value: project.taskStats.todo, tone: 'todo' },
  ] as const

  return (
    <section className="tf-admin-table-card tf-project-panel" aria-labelledby="task-progress-title">
      <div className="tf-admin-heading-row">
        <h2 id="task-progress-title">Task progress</h2>
        <span className="tf-project-caption">{project.taskStats.done} / {project.taskCount} complete</span>
      </div>
      <div className="tf-project-progress" role="progressbar" aria-label="Project completion progress"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={project.progress}>
        {segments.map(({ label, tone, value }) => value > 0 &&
          <span className={`tf-project-tone-${tone}`} key={label} style={{ flexGrow: value }} />)}
      </div>
      <dl className="tf-project-legend">
        {segments.map(({ label, value, tone }) => <div key={label}>
          <dt><span className={`tf-project-tone-${tone}`} />{label}</dt>
          <dd>{numberFormat.format(value)}</dd>
        </div>)}
      </dl>
    </section>
  )
}

function RecentTasks({ tasks }: { tasks: AdminProjectTask[] }) {
  return (
    <section className="tf-admin-table-card" aria-labelledby="recent-tasks-title">
      <header className="tf-admin-table-header tf-admin-heading-row"><h2 id="recent-tasks-title">Recent tasks</h2></header>
      {tasks.length ? <div className="tf-admin-table-scroll">
        <table className="tf-admin-table tf-project-task-table">
          <thead><tr><th scope="col">Tasks</th><th scope="col">Priority</th><th scope="col">Status</th><th scope="col">Due date</th></tr></thead>
          <tbody>{tasks.map((task) => <tr key={task.id}>
            <th scope="row">{task.title}</th>
            <td data-label="Priority"><span className={`tf-badge ${task.priority === 'HIGH' ? '' : 'tf-admin-neutral'}`}>{priorityLabels[task.priority]}</span></td>
            <td data-label="Status"><span className={`tf-badge ${task.status === 'TODO' ? 'tf-admin-neutral' : ''}`}>{statusLabels[task.status]}</span></td>
            <td data-label="Due date">{task.deadline ? <time dateTime={task.deadline}>{dateFormat.format(new Date(task.deadline))}</time> : 'No date'}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="tf-admin-state tf-project-empty">No tasks in this project.</div>}
    </section>
  )
}

function UpcomingTasks({ tasks }: { tasks: AdminProjectTask[] }) {
  return (
    <section className="tf-admin-table-card tf-project-panel" aria-labelledby="upcoming-title">
      <div className="tf-admin-heading-row"><h2 id="upcoming-title">Upcoming deadlines</h2><AuthIcon name="calendar" size={18} /></div>
      {tasks.length ? <ul className="tf-project-deadlines">
        {tasks.map((task) => {
          if (!task.deadline) return null
          const date = new Date(task.deadline)
          return <li key={task.id}>
            <span className="tf-project-date" aria-hidden="true"><strong>{dayFormat.format(date)}</strong><span>TH{monthFormat.format(date)}</span></span>
            <div><strong>{task.title}</strong><time dateTime={task.deadline}>{dateFormat.format(date)}</time></div>
          </li>
        })}
      </ul> : <p className="tf-project-caption tf-project-side-empty">No upcoming tasks.</p>}
    </section>
  )
}

export function AdminProjectDetailPage() {
  const { id = '' } = useParams()
  const { search } = useLocation()
  const { requestWithSession } = useAuth()
  const [state, setState] = useState<DetailState | null>(null)
  const [retry, setRetry] = useState(0)
  const key = `${id}:${retry}`

  useEffect(() => {
    const controller = new AbortController()
    void requestWithSession((token) => getAdminProject(token, id, controller.signal)).then((data) => {
      if (!controller.signal.aborted) setState({ key, data })
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setState({ key, message: adminProjectError(error) })
    })
    return () => controller.abort()
  }, [id, key, requestWithSession])

  const loading = state?.key !== key
  const project = !loading && state && 'data' in state ? state.data : null
  const error = !loading && state && 'message' in state ? state.message : null
  const summary = project ? [
    { label: 'Total tasks', value: numberFormat.format(project.taskCount), icon: 'folder' },
    { label: 'Completed', value: numberFormat.format(project.taskStats.done), icon: 'check' },
    { label: 'Overdue', value: numberFormat.format(project.taskStats.overdue), icon: 'calendar' },
    { label: 'Progress', value: `${project.progress}%`, icon: 'arrow' },
  ] as const : []

  return (
    <AccountLayout area="Administration" page="Project details">
      <main className="tf-account-main tf-admin-main tf-project-main" aria-busy={loading}>
        <Link className="tf-project-return" to={{ pathname: '/admin/projects', search }}><AuthIcon name="arrow" size={16} /> Project list</Link>
        {loading ? <div className="tf-admin-table-card tf-admin-state" role="status"><span className="tf-spinner" />Loading project details...</div> : error ? (
          <div className="tf-admin-table-card tf-admin-state tf-admin-empty">
            <p role="alert">{error}</p>
            <button type="button" className="tf-button tf-button-secondary" onClick={() => setRetry((value) => value + 1)}>Retry</button>
          </div>
        ) : project && <>
          <div className="tf-account-title">
            <h1>{project.name}</h1>
            <p>Owner: {project.owner.fullName}</p>
          </div>
          <div className="tf-admin-stats" role="group" aria-label="Task statistics">
            {summary.map(({ label, value, icon }) => <div className="tf-admin-stat" key={label}>
              <div className="tf-admin-stat-heading"><span>{label}</span><AuthIcon name={icon} size={17} /></div>
              <strong>{value}</strong>
            </div>)}
          </div>
          <div className="tf-project-detail-grid">
            <div className="tf-project-stack">
              <TaskProgress project={project} />
              <RecentTasks tasks={project.recentTasks} />
            </div>
            <div className="tf-project-stack">
              <UpcomingTasks tasks={project.upcomingTasks} />
              <section className="tf-admin-table-card tf-project-panel" aria-labelledby="project-members-title">
                <div className="tf-admin-heading-row"><h2 id="project-members-title">Project information</h2><AuthIcon name="user" size={18} /></div>
                <div className="tf-project-detail-owner">
                  <UserAvatar fullName={project.owner.fullName} />
                  <div><strong>{project.owner.fullName}</strong><p className="tf-project-caption">Owner</p></div>
                </div>
                <p className="tf-project-members-count">{project.memberCount > 0 ? `${numberFormat.format(project.memberCount)} members` : 'No members in this project.'}</p>
              </section>
            </div>
          </div>
        </>}
      </main>
    </AccountLayout>
  )
}
