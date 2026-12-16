import { useCallback, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { read, type ProjectRequest } from './projectApi'
import { useProjectData } from './useProjectData'

type Stats = {
  totalTasks: number
  completedTasks: number
  incompleteTasks: number
  reviewTasks: number
  overdueTasks: number
  progress: number
}

type TaskPreview = {
  id: number
  title: string
  status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
  deadline: string | null
  assignee: { fullName: string } | null
}

type ProjectStats = Stats & { recentTasks: TaskPreview[]; upcomingTasks: TaskPreview[] }
type WorkspaceStats = Stats & { projectCount: number }

const taskStatuses = { TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'Awaiting review', DONE: 'Done' }
const dateFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric', year: 'numeric' })

function StatsCards({ data }: { data: Stats }) {
  const cards = [
    { label: 'Total tasks', value: data.totalTasks },
    { label: 'Completed', value: data.completedTasks },
    { label: 'Awaiting review', value: data.reviewTasks },
    { label: 'Overdue', value: data.overdueTasks },
    { label: 'Progress', value: data.progress + '%' },
  ]
  return <dl className="project-stat-cards">{cards.map(({ label, value }) => (
    <div className="project-panel project-stat" key={label}><dt>{label}</dt><dd>{value}</dd></div>
  ))}</dl>
}

function Progress({ data }: { data: Stats }) {
  return <section className="project-panel project-progress" aria-labelledby="project-progress-title">
    <div className="project-heading">
      <h2 id="project-progress-title">Task progress</h2>
      <span className="project-meta">{data.completedTasks} of {data.totalTasks} complete</span>
    </div>
    <progress aria-label="Percentage of completed tasks" value={data.progress} max={100} />
    {data.totalTasks === 0 ? <p>No tasks to measure yet.</p> : <div className="project-progress-key">
      <span><strong>{data.completedTasks}</strong> Completed</span>
      <span><strong>{data.incompleteTasks}</strong> Incomplete</span>
      <span><strong>{data.overdueTasks}</strong> Overdue</span>
    </div>}
  </section>
}

export function ProjectDashboard({ request, projectId, tabs }: { request: ProjectRequest; projectId: number; tabs: ReactNode }) {
  const load = useCallback((signal: AbortSignal) => read<ProjectStats>(request, '/projects/' + projectId + '/dashboard', signal), [request, projectId])
  const result = useProjectData(load)
  if (result.pending) return <>{tabs}<p role="status" className="project-state">Loading progress…</p></>
  if (!result.data) return <>{tabs}<div role="alert" className="project-state">{result.error} <button className="project-secondary" onClick={result.refresh}>Retry</button></div></>
  const data = result.data

  return <>
    {tabs}
    <StatsCards data={data} />
    <div className="project-dashboard-grid">
      <div className="project-dashboard-column">
        <Progress data={data} />
        <section className="project-panel" aria-labelledby="project-recent-title">
          <h2 id="project-recent-title">Recent tasks</h2>
          {data.recentTasks.length ? <div className="project-table-overflow">
            <table className="project-table" aria-labelledby="project-recent-title">
              <thead><tr>{['Task title', 'Assignee', 'Priority', 'Status', 'Due date'].map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
              <tbody>{data.recentTasks.map((task) => <tr key={task.id}>
                <th scope="row"><Link to={`/projects/${projectId}/tasks/${task.id}`}>{task.title}</Link></th><td>{task.assignee?.fullName ?? 'Unassigned'}</td>
                <td>{task.priority.toLowerCase()}</td><td>{taskStatuses[task.status]}</td>
                <td>{task.deadline ? dateFormat.format(new Date(task.deadline)) : '—'}</td>
              </tr>)}</tbody>
            </table>
          </div> : <p className="project-meta">No tasks yet.</p>}
        </section>
      </div>
      <section className="project-panel" aria-labelledby="project-upcoming-title">
        <h2 id="project-upcoming-title">Upcoming deadlines</h2>
        {data.upcomingTasks.length === 0 && <p className="project-meta">No upcoming deadlines.</p>}
        <ul className="project-deadline-list">{data.upcomingTasks.map((task) => <li key={task.id}>
          <time dateTime={task.deadline ?? undefined}>{task.deadline && dateFormat.format(new Date(task.deadline))}</time>
          <div><strong><Link to={`/projects/${projectId}/tasks/${task.id}`}>{task.title}</Link></strong><p className="project-meta">{task.assignee?.fullName ?? 'Unassigned'}</p></div>
        </li>)}</ul>
      </section>
    </div>
  </>
}

export function WorkspaceDashboard({ request }: { request: ProjectRequest }) {
  const load = useCallback((signal: AbortSignal) => read<WorkspaceStats>(request, '/dashboard', signal), [request])
  const result = useProjectData(load)
  return <>
    <div className="project-dashboard-hero">
      <div>
        <p className="project-eyebrow">Workspace overview</p>
        <h1>Dashboard</h1>
        <p>Keep track of delivery, review and upcoming work across your projects.</p>
      </div>
      <div className="project-dashboard-hero-actions">
        {result.data && <span className="project-dashboard-project-count"><strong>{result.data.projectCount}</strong> {result.data.projectCount === 1 ? 'project' : 'projects'}</span>}
        <Link className="project-primary" to="/projects">View projects</Link>
      </div>
    </div>
    {result.pending && <p role="status" className="project-state">Loading dashboard…</p>}
    {result.error && <div className="project-state" role="alert">{result.error} <button className="project-secondary" onClick={result.refresh}>Retry</button></div>}
    {result.data && <>
      <StatsCards data={result.data} />
      <Progress data={result.data} />
    </>}
  </>
}
