import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AccountLayout, UserAvatar } from '../auth/AccountLayout'
import { AuthIcon } from '../auth/AuthIcon'
import { useAuth } from '../auth/authContext'
import { adminProjectError, getAdminProject } from './adminProjectApi'
import type { AdminProjectDetail, AdminProjectTask } from './adminProjectApi'
import { AdminProjectDeleteDialog } from './AdminProjectDeleteDialog'
import './adminUsers.css'
import './adminProjects.css'

type DetailState = { key: string } & ({ data: AdminProjectDetail } | { message: string })

const numberFormat = new Intl.NumberFormat('vi-VN')
const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit' })
const monthFormat = new Intl.DateTimeFormat('vi-VN', { month: '2-digit' })
const statusLabels: Record<AdminProjectTask['status'], string> = {
  TODO: 'Chưa bắt đầu',
  IN_PROGRESS: 'Đang làm',
  IN_REVIEW: 'Chờ duyệt',
  DONE: 'Hoàn thành',
}
const priorityLabels: Record<AdminProjectTask['priority'], string> = { LOW: 'Thấp', MEDIUM: 'Vừa', HIGH: 'Cao' }

function TaskProgress({ project }: { project: AdminProjectDetail }) {
  const segments = [
    { label: 'Hoàn thành', value: project.taskStats.done, tone: 'done' },
    { label: 'Đang làm', value: project.taskStats.inProgress, tone: 'progress' },
    { label: 'Chờ duyệt', value: project.taskStats.inReview, tone: 'progress' },
    { label: 'Chưa bắt đầu', value: project.taskStats.todo, tone: 'todo' },
  ] as const

  return (
    <section className="tf-admin-table-card tf-project-panel" aria-labelledby="task-progress-title">
      <div className="tf-admin-heading-row">
        <h2 id="task-progress-title">Tiến độ công việc</h2>
        <span className="tf-project-caption">{project.taskStats.done} / {project.taskCount} hoàn thành</span>
      </div>
      <div className="tf-project-progress" role="progressbar" aria-label="Tiến độ hoàn thành dự án"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={project.progress}>
        {segments.map(({ tone, value }) => value > 0 &&
          <span className={`tf-project-tone-${tone}`} key={tone} style={{ flexGrow: value }} />)}
      </div>
      <dl className="tf-project-legend">
        {segments.map(({ label, value, tone }) => <div key={tone}>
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
      <header className="tf-admin-table-header tf-admin-heading-row"><h2 id="recent-tasks-title">Công việc gần đây</h2></header>
      {tasks.length ? <div className="tf-admin-table-scroll">
        <table className="tf-admin-table tf-project-task-table">
          <thead><tr><th scope="col">Công việc</th><th scope="col">Ưu tiên</th><th scope="col">Trạng thái</th><th scope="col">Hạn chót</th></tr></thead>
          <tbody>{tasks.map((task) => <tr key={task.id}>
            <th scope="row">{task.title}</th>
            <td data-label="Ưu tiên"><span className={`tf-badge ${task.priority === 'HIGH' ? '' : 'tf-admin-neutral'}`}>{priorityLabels[task.priority]}</span></td>
            <td data-label="Trạng thái"><span className={`tf-badge ${task.status === 'TODO' ? 'tf-admin-neutral' : ''}`}>{statusLabels[task.status]}</span></td>
            <td data-label="Hạn chót">{task.deadline ? <time dateTime={task.deadline}>{dateFormat.format(new Date(task.deadline))}</time> : 'Chưa đặt'}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="tf-admin-state tf-project-empty">Chưa có công việc trong dự án.</div>}
    </section>
  )
}

function UpcomingTasks({ tasks }: { tasks: AdminProjectTask[] }) {
  return (
    <section className="tf-admin-table-card tf-project-panel" aria-labelledby="upcoming-title">
      <div className="tf-admin-heading-row"><h2 id="upcoming-title">Hạn chót sắp tới</h2><AuthIcon name="calendar" size={18} /></div>
      {tasks.length ? <ul className="tf-project-deadlines">
        {tasks.map((task) => {
          if (!task.deadline) return null
          const date = new Date(task.deadline)
          return <li key={task.id}>
            <span className="tf-project-date" aria-hidden="true"><strong>{dayFormat.format(date)}</strong><span>TH{monthFormat.format(date)}</span></span>
            <div><strong>{task.title}</strong><time dateTime={task.deadline}>{dateFormat.format(date)}</time></div>
          </li>
        })}
      </ul> : <p className="tf-project-caption tf-project-side-empty">Không có công việc sắp đến hạn.</p>}
    </section>
  )
}

export function AdminProjectDetailPage() {
  const { id = '' } = useParams()
  const { search } = useLocation()
  const navigate = useNavigate()
  const { requestWithSession } = useAuth()
  const [state, setState] = useState<DetailState | null>(null)
  const [retry, setRetry] = useState(0)
  const [deleteTarget, setDeleteTarget] = useState<AdminProjectDetail | null>(null)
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
    { label: 'Tổng công việc', value: numberFormat.format(project.taskCount), icon: 'folder' },
    { label: 'Đã hoàn thành', value: numberFormat.format(project.taskStats.done), icon: 'check' },
    { label: 'Quá hạn', value: numberFormat.format(project.taskStats.overdue), icon: 'calendar' },
    { label: 'Tiến độ', value: `${project.progress}%`, icon: 'arrow' },
  ] as const : []

  return (
    <AccountLayout area="Quản trị" page="Chi tiết dự án">
      <main className="tf-account-main tf-admin-main tf-project-main" aria-busy={loading}>
        <Link className="tf-project-return" to={{ pathname: '/admin/projects', search }}><AuthIcon name="arrow" size={16} /> Danh sách dự án</Link>
        {loading ? <div className="tf-admin-table-card tf-admin-state" role="status"><span className="tf-spinner" />Đang tải chi tiết dự án...</div> : error ? (
          <div className="tf-admin-table-card tf-admin-state tf-admin-empty">
            <p role="alert">{error}</p>
            <button type="button" className="tf-button tf-button-secondary" onClick={() => setRetry((value) => value + 1)}>Thử lại</button>
          </div>
        ) : project && <>
          <div className="tf-account-title tf-project-detail-heading">
            <div><h1>{project.name}</h1><p>Chủ sở hữu: {project.owner.fullName}</p></div>
            <button type="button" className="tf-button tf-project-delete-trigger" onClick={() => setDeleteTarget(project)}>Xóa dự án</button>
          </div>
          <div className="tf-admin-stats" role="group" aria-label="Thống kê công việc">
            {summary.map(({ label, value, icon }) => <div className="tf-admin-stat" key={label}>
              <div className="tf-admin-stat-heading"><span>{label}</span><AuthIcon name={icon} size={17} /></div>
              <strong>{value}</strong>
            </div>)}
          </div>
          {deleteTarget?.id === project.id && <AdminProjectDeleteDialog project={deleteTarget}
            onCancel={() => setDeleteTarget(null)} onDeleted={() => {
              const listQuery = new URLSearchParams(search)
              listQuery.delete('page')
              void navigate({ pathname: '/admin/projects', search: listQuery.toString() }, {
                replace: true, state: { deletedProjectName: project.name },
              })
            }} />}
          <div className="tf-project-detail-grid">
            <div className="tf-project-stack">
              <TaskProgress project={project} />
              <RecentTasks tasks={project.recentTasks} />
            </div>
            <div className="tf-project-stack">
              <UpcomingTasks tasks={project.upcomingTasks} />
              <section className="tf-admin-table-card tf-project-panel" aria-labelledby="project-members-title">
                <div className="tf-admin-heading-row"><h2 id="project-members-title">Thông tin dự án</h2><AuthIcon name="user" size={18} /></div>
                <div className="tf-project-detail-owner">
                  <UserAvatar fullName={project.owner.fullName} />
                  <div><strong>{project.owner.fullName}</strong><p className="tf-project-caption">Chủ sở hữu</p></div>
                </div>
                <p className="tf-project-members-count">{project.memberCount > 0 ? `${numberFormat.format(project.memberCount)} thành viên` : 'Chưa có thành viên trong dự án.'}</p>
              </section>
            </div>
          </div>
        </>}
      </main>
    </AccountLayout>
  )
}
