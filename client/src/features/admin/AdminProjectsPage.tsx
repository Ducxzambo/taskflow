import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { AccountLayout, UserAvatar } from '../auth/AccountLayout'
import { AuthIcon } from '../auth/AuthIcon'
import { useAuth } from '../auth/authContext'
import { adminProjectError, listAdminProjects } from './adminProjectApi'
import type { AdminProjectList } from './adminProjectApi'
import './adminUsers.css'
import './adminProjects.css'

const numberFormat = new Intl.NumberFormat('vi-VN')
const cards = [
  { label: 'Tổng dự án', field: 'totalProjects', icon: 'folder' },
  { label: 'Lượt thành viên', field: 'totalMemberships', icon: 'user' },
  { label: 'Tổng công việc', field: 'totalTasks', icon: 'calendar' },
  { label: 'Đã hoàn thành', field: 'completedTasks', icon: 'check' },
] as const

type ListState = { key: string } & ({ data: AdminProjectList } | { message: string })

export function AdminProjectsPage() {
  const { requestWithSession } = useAuth()
  const { state: navigationState } = useLocation()
  const [params, setParams] = useSearchParams()
  const [state, setState] = useState<ListState | null>(null)
  const [retry, setRetry] = useState(0)
  const q = params.get('q') ?? ''
  const requestedPage = Number(params.get('page') ?? '1')
  const page = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 100_000 ? requestedPage : 1
  const key = JSON.stringify([q, page, retry])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void requestWithSession((token) => listAdminProjects(token, q, page, controller.signal)).then((data) => {
        if (!controller.signal.aborted) setState({ key, data })
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ key, message: adminProjectError(error) })
      })
    }, 200)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [key, page, q, requestWithSession])

  function changeQuery(nextSearch: string, nextPage = 1, replace = false) {
    const next = new URLSearchParams()
    if (nextSearch) next.set('q', nextSearch)
    if (nextPage > 1) next.set('page', String(nextPage))
    setParams(next, { replace })
  }

  const loading = state?.key !== key
  const latest = state && 'data' in state ? state.data : null
  const error = !loading && state && 'message' in state ? state.message : null
  const pageCount = latest ? Math.max(1, Math.ceil(latest.total / latest.pageSize)) : 1
  const detailSearch = params.toString()

  return (
    <AccountLayout area="Quản trị" page="Dự án">
      <main className="tf-account-main tf-admin-main tf-project-main">
        <div className="tf-account-title">
          <h1>Quản lý dự án</h1>
          <p>Theo dõi chủ sở hữu, thành viên và tiến độ của các dự án.</p>
        </div>
        {typeof navigationState?.deletedProjectName === 'string' && <div className="tf-notice tf-notice-success tf-project-feedback" role="status">
          <AuthIcon name="check" size={18} />Đã xóa dự án {navigationState.deletedProjectName}.
        </div>}
        <div className="tf-admin-stats" role="group" aria-label="Thống kê dự án">
          {cards.map(({ label, field, icon }) => <div className="tf-admin-stat" key={field}>
            <div className="tf-admin-stat-heading"><span>{label}</span><AuthIcon name={icon} size={17} /></div>
            <strong>{latest ? numberFormat.format(latest.stats[field]) : '—'}</strong>
          </div>)}
        </div>
        <section className="tf-admin-table-card" aria-labelledby="admin-project-list" aria-busy={loading}>
          <header className="tf-admin-table-header">
            <div className="tf-admin-heading-row">
              <h2 id="admin-project-list">Danh sách dự án</h2>
              {latest && !loading && !error && <span className="tf-badge">{numberFormat.format(latest.total)} kết quả</span>}
            </div>
            <label className="tf-project-search">
              <span>Tìm kiếm</span>
              <span className="tf-input-wrap">
                <AuthIcon name="search" size={17} />
                <input type="search" maxLength={100} value={q} placeholder="Tìm theo tên dự án..."
                  onChange={(event) => changeQuery(event.target.value, 1, true)} />
              </span>
            </label>
          </header>
          {loading ? <div className="tf-admin-state" role="status"><span className="tf-spinner" />Đang tải dự án...</div> : error ? (
            <div className="tf-admin-state tf-admin-empty">
              <p role="alert">{error}</p>
              <button type="button" className="tf-button tf-button-secondary" onClick={() => setRetry((value) => value + 1)}>Thử lại</button>
            </div>
          ) : !latest?.projects.length ? (
            <div className="tf-admin-state tf-admin-empty">
              <AuthIcon name="folder" size={24} /><strong>Không tìm thấy dự án</strong>
              {q && <button type="button" className="tf-button tf-button-secondary" onClick={() => changeQuery('')}>Xóa tìm kiếm</button>}
              {!q && page > 1 && <button type="button" className="tf-button tf-button-secondary" onClick={() => changeQuery('')}>Về trang đầu</button>}
            </div>
          ) : (
            <div className="tf-admin-table-scroll">
              <table className="tf-admin-table tf-project-list-table">
                <thead><tr><th scope="col">Dự án</th><th scope="col">Chủ sở hữu</th><th scope="col">Thành viên</th><th scope="col">Công việc</th><th scope="col">Tiến độ</th><th scope="col"><span className="tf-project-sr-only">Chi tiết</span></th></tr></thead>
                <tbody>{latest.projects.map((project) => <tr key={project.id}>
                  <th scope="row"><div className="tf-admin-user"><span className="tf-project-row-icon"><AuthIcon name="folder" size={16} /></span><span>{project.name}</span></div></th>
                  <td className="tf-project-owner-cell"><div className="tf-admin-user"><UserAvatar fullName={project.owner.fullName} /><span>{project.owner.fullName}</span></div></td>
                  <td data-label="Thành viên">{numberFormat.format(project.memberCount)}</td>
                  <td data-label="Công việc">{numberFormat.format(project.taskCount)}</td>
                  <td data-label="Tiến độ"><div className="tf-project-row-progress"><progress aria-label={`Tiến độ ${project.name}`} max={100} value={project.progress} /><span>{project.progress}%</span></div></td>
                  <td><Link to={{ pathname: `/admin/projects/${project.id}`, search: detailSearch }} className="tf-button tf-button-secondary tf-account-compact">Xem chi tiết<AuthIcon name="chevron" size={15} /></Link></td>
                </tr>)}</tbody>
              </table>
            </div>
          )}
          {latest && !loading && !error && latest.total > 0 && page <= pageCount && <nav className="tf-admin-pagination" aria-label="Phân trang dự án">
            <span>Trang {page} / {pageCount}</span>
            <div>
              <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={page === 1} onClick={() => changeQuery(q, page - 1)}>Trang trước</button>
              <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={page >= pageCount} onClick={() => changeQuery(q, page + 1)}>Trang sau</button>
            </div>
          </nav>}
        </section>
      </main>
    </AccountLayout>
  )
}
