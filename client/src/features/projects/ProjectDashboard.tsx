import { useCallback, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AuthIcon } from '../auth/AuthIcon'
import { read, type Project, type ProjectRequest } from './projectApi'
import { useProjectData } from './useProjectData'
import type { ProjectMember } from './ProjectMembers'
import { ProjectAvatar } from './ProjectAvatar'
import metricIcon from './assets/metric.svg'
import completedDot from './assets/dot-completed.svg'
import openDot from './assets/dot-open.svg'
import overdueDot from './assets/dot-overdue.svg'
import calendarIcon from './assets/calendar.svg'
import addMemberIcon from './assets/plus-accent.svg'
import taskCheck from './assets/task-check.svg'

type Stats = {
  totalTasks: number
  completedTasks: number
  incompleteTasks: number
  overdueTasks: number
  progress: number
}

type TaskPreview = {
  id: number
  title: string
  status: 'TODO' | 'IN_PROGRESS' | 'DONE'
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
  deadline: string | null
  assignee: { fullName: string } | null
}

type ProjectStats = Stats & { recentTasks: TaskPreview[]; upcomingTasks: TaskPreview[] }
type WorkspaceStats = Stats & { projectCount: number }

const taskStatuses = { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done' }
const priorities = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' }
const dateFormat = new Intl.DateTimeFormat('vi', { day: '2-digit', month: '2-digit', year: '2-digit' })

function StatsCards({ data }: { data: Stats }) {
  const cards = [
    { label: 'Total tasks', value: data.totalTasks, note: 'công việc' },
    { label: 'Completed', value: data.completedTasks, note: 'đã hoàn thành' },
    { label: 'Overdue', value: data.overdueTasks, note: 'cần xử lý' },
    { label: 'Progress', value: data.progress + '%', note: 'tiến độ' },
  ]
  return <dl className="project-stat-cards">{cards.map(({ label, value, note }) => (
    <div className="project-panel project-stat" key={label}>
      <dt>{label}<img src={metricIcon} alt="" /></dt>
      <dd>{value}<small>{note}</small></dd>
    </div>
  ))}</dl>
}

function Progress({ data }: { data: Stats }) {
  const breakdown = [
    { label: 'Hoàn thành', value: data.completedTasks, icon: completedDot },
    { label: 'Chưa quá hạn', value: data.incompleteTasks - data.overdueTasks, icon: openDot },
    { label: 'Quá hạn', value: data.overdueTasks, icon: overdueDot },
  ]
  return <section className="project-panel project-progress" aria-labelledby="project-progress-title">
    <div className="project-heading">
      <h2 id="project-progress-title">Task progress</h2>
      <span className="project-meta">{data.completedTasks} / {data.totalTasks} công việc hoàn thành</span>
    </div>
    <div className="project-progress-track" role="progressbar" aria-labelledby="project-progress-title"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.progress}>
      {breakdown.map(({ label, value }) => <span key={label} style={{ flexGrow: value }} aria-hidden="true" />)}
    </div>
    <dl className="project-progress-key">
      {breakdown.map(({ label, value, icon }) => <div key={label}>
        <dt><img src={icon} alt="" />{label}</dt>
        <dd>{value}</dd>
      </div>)}
    </dl>
  </section>
}

function RecentTasks({ tasks, total }: { tasks: TaskPreview[]; total: number }) {
  return <section className="project-panel project-recent" aria-labelledby="project-recent-title">
    <h2 id="project-recent-title">Recent tasks</h2>
    {tasks.length > 0 ? <>
      <div className="project-table-overflow" role="region" aria-labelledby="project-recent-title" tabIndex={0}>
        <table className="project-table" aria-labelledby="project-recent-title">
          <thead><tr>{['Task title', 'Assignee', 'Priority', 'Status', 'Due date'].map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
          <tbody>{tasks.map((task) => <tr key={task.id}>
            <th scope="row">
              <span className="project-task-name">
                <span className="project-task-check" data-completed={task.status === 'DONE'} aria-hidden="true">
                  {task.status === 'DONE' && <img src={taskCheck} alt="" />}
                </span>
                {task.title}
              </span>
            </th>
            <td>{task.assignee
              ? <span className="project-task-assignee"><ProjectAvatar name={task.assignee.fullName} />{task.assignee.fullName}</span>
              : 'Unassigned'}</td>
            <td><span className="project-task-badge" data-priority={task.priority}>{priorities[task.priority]}</span></td>
            <td><span className="project-task-badge" data-status={task.status}>{taskStatuses[task.status]}</span></td>
            <td>{task.deadline ? <time dateTime={task.deadline}>{dateFormat.format(new Date(task.deadline))}</time> : '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="project-table-caption">Hiển thị {tasks.length} trên {total} công việc</p>
    </> : <p className="project-panel-message">No tasks yet.</p>}
  </section>
}

function UpcomingDeadlines({ tasks }: { tasks: TaskPreview[] }) {
  return <section className="project-panel project-upcoming" aria-labelledby="project-upcoming-title">
    <div className="project-heading">
      <h2 id="project-upcoming-title">Upcoming deadlines</h2><img src={calendarIcon} alt="" />
    </div>
    {tasks.length ? <ul className="project-deadline-list">{tasks.map((task) => {
      const deadline = task.deadline ? new Date(task.deadline) : null
      return <li key={task.id}>
        {deadline && <time dateTime={task.deadline ?? undefined} aria-label={dateFormat.format(deadline)}>
          <strong>{String(deadline.getDate()).padStart(2, '0')}</strong><small>TH{deadline.getMonth() + 1}</small>
        </time>}
        <div><strong>{task.title}</strong><p className="project-meta">{task.assignee?.fullName ?? 'Unassigned'}</p></div>
      </li>
    })}</ul> : <p className="project-panel-message">No upcoming deadlines.</p>}
  </section>
}

function MemberSummary({ request, project }: { request: ProjectRequest; project: Project }) {
  const destination = '/projects/' + project.id + '/members'
  const load = useCallback((signal: AbortSignal) => read<ProjectMember[]>(request, destination, signal), [request, destination])
  const result = useProjectData(load)
  const owner = result.data?.find((member) => member.isOwner)

  return <section className="project-panel project-member-summary" aria-labelledby="project-roster-title">
    <div className="project-heading">
      <h2 id="project-roster-title">Project members</h2>
      <span className="project-meta">{String(project.memberCount).padStart(2, '0')}</span>
    </div>
    {result.pending && <p className="project-meta" role="status">Loading members…</p>}
    {result.error && <p className="project-meta" role="status">{result.error}</p>}
    {!!result.data?.length && <div className="project-member-preview">
      {result.data.slice(0, 4).map((member) => <span key={member.userId} title={member.fullName}>
        <ProjectAvatar name={member.fullName} owner={member.isOwner} />
      </span>)}
      {result.data.length > 4 && <span className="project-avatar">+{result.data.length - 4}</span>}
    </div>}
    {owner && <div><strong>{owner.fullName}</strong><p className="project-meta">Chủ dự án</p></div>}
    <Link className="project-summary-link" to={destination}>
      {project.isOwner && <img src={addMemberIcon} alt="" />}
      {project.isOwner ? 'Mời thành viên' : 'Xem thành viên'}
    </Link>
  </section>
}

export function ProjectDashboard({ request, project, tabs }: { request: ProjectRequest; project: Project; tabs: ReactNode }) {
  const load = useCallback((signal: AbortSignal) => read<ProjectStats>(request, '/projects/' + project.id + '/dashboard', signal), [request, project.id])
  const result = useProjectData(load)
  if (result.pending) return <>{tabs}<p role="status">Loading progress…</p></>
  if (!result.data) return <>{tabs}<div role="alert" className="project-panel">{result.error} <button className="project-secondary" onClick={result.refresh}>Retry</button></div></>
  const data = result.data

  return <>
    <StatsCards data={data} />
    {tabs}
    <div className="project-dashboard-grid">
      <div className="project-dashboard-column">
        <Progress data={data} />
        <RecentTasks tasks={data.recentTasks} total={data.totalTasks} />
      </div>
      <div className="project-dashboard-column">
        <UpcomingDeadlines tasks={data.upcomingTasks} />
        <MemberSummary request={request} project={project} />
      </div>
    </div>
  </>
}

export function WorkspaceDashboard({ request }: { request: ProjectRequest }) {
  const load = useCallback((signal: AbortSignal) => read<WorkspaceStats>(request, '/dashboard', signal), [request])
  const result = useProjectData(load)
  return <>
    <div className="project-heading project-page-heading">
      <div>
        <h1>Dashboard</h1>
        {result.data && <p className="project-meta">Across {result.data.projectCount} {result.data.projectCount === 1 ? 'project' : 'projects'}</p>}
      </div>
      <Link className="project-secondary project-button" to="/projects">
        View projects<AuthIcon name="arrow" size={16} />
      </Link>
    </div>
    {result.pending && <p role="status">Loading dashboard…</p>}
    {result.error && <div className="project-panel" role="alert">{result.error} <button className="project-secondary" onClick={result.refresh}>Retry</button></div>}
    {result.data && <>
      <StatsCards data={result.data} />
      <Progress data={result.data} />
    </>}
  </>
}
