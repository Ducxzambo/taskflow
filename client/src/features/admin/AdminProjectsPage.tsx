import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { AccountLayout, UserAvatar } from '../auth/AccountLayout'
import { AuthIcon } from '../auth/AuthIcon'
import { useAuth } from '../auth/authContext'
import { adminProjectError, listAdminProjects } from './adminProjectApi'
import type { AdminProjectList } from './adminProjectApi'
import './adminUsers.css'
import './adminProjects.css'

const numberFormat = new Intl.NumberFormat('en-GB')
const cards = [
  { label: 'Total projects', field: 'totalProjects', icon: 'folder' },
  { label: 'Project memberships', field: 'totalMemberships', icon: 'user' },
  { label: 'Total tasks', field: 'totalTasks', icon: 'calendar' },
  { label: 'Completed', field: 'completedTasks', icon: 'check' },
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
    <AccountLayout area="Administration" page="Projects">
      <main className="tf-account-main tf-admin-main tf-project-main">
        <div className="tf-account-title">
          <h1>Project management</h1>
          <p>Monitor project owners, members and progress.</p>
        </div>
        {typeof navigationState?.deletedProjectName === 'string' && <div className="tf-notice tf-notice-success tf-project-feedback" role="status">
          <AuthIcon name="check" size={18} />Deleted project {navigationState.deletedProjectName}.
        </div>}
        <div className="tf-admin-stats" role="group" aria-label="Project statistics">
          {cards.map(({ label, field, icon }) => <div className="tf-admin-stat" key={field}>
            <div className="tf-admin-stat-heading"><span>{label}</span><AuthIcon name={icon} size={17} /></div>
            <strong>{latest ? numberFormat.format(latest.stats[field]) : '—'}</strong>
          </div>)}
        </div>
        <section className="tf-admin-table-card" aria-labelledby="admin-project-list" aria-busy={loading}>
          <header className="tf-admin-table-header">
            <div className="tf-admin-heading-row">
              <h2 id="admin-project-list">Projects</h2>
              {latest && !loading && !error && <span className="tf-badge">{numberFormat.format(latest.total)} results</span>}
            </div>
            <label className="tf-project-search">
              <span>Search</span>
              <span className="tf-input-wrap">
                <AuthIcon name="search" size={17} />
                <input type="search" maxLength={100} value={q} placeholder="Search by project name..."
                  onChange={(event) => changeQuery(event.target.value, 1, true)} />
              </span>
            </label>
          </header>
          {loading ? <div className="tf-admin-state" role="status"><span className="tf-spinner" />Loading projects...</div> : error ? (
            <div className="tf-admin-state tf-admin-empty">
              <p role="alert">{error}</p>
              <button type="button" className="tf-button tf-button-secondary" onClick={() => setRetry((value) => value + 1)}>Retry</button>
            </div>
          ) : !latest?.projects.length ? (
            <div className="tf-admin-state tf-admin-empty">
              <AuthIcon name="folder" size={24} /><strong>No projects found</strong>
              {q && <button type="button" className="tf-button tf-button-secondary" onClick={() => changeQuery('')}>Clear search</button>}
              {!q && page > 1 && <button type="button" className="tf-button tf-button-secondary" onClick={() => changeQuery('')}>First page</button>}
            </div>
          ) : (
            <div className="tf-admin-table-scroll">
              <table className="tf-admin-table tf-project-list-table">
                <thead><tr><th scope="col">Project</th><th scope="col">Owner</th><th scope="col">Members</th><th scope="col">Tasks</th><th scope="col">Progress</th><th scope="col"><span className="tf-project-sr-only">Details</span></th></tr></thead>
                <tbody>{latest.projects.map((project) => <tr key={project.id}>
                  <th scope="row"><div className="tf-admin-user"><span className="tf-project-row-icon"><AuthIcon name="folder" size={16} /></span><span>{project.name}</span></div></th>
                  <td className="tf-project-owner-cell"><div className="tf-admin-user"><UserAvatar fullName={project.owner.fullName} /><span>{project.owner.fullName}</span></div></td>
                  <td data-label="Members">{numberFormat.format(project.memberCount)}</td>
                  <td data-label="Tasks">{numberFormat.format(project.taskCount)}</td>
                  <td data-label="Progress"><div className="tf-project-row-progress"><progress aria-label={`Progress ${project.name}`} max={100} value={project.progress} /><span>{project.progress}%</span></div></td>
                  <td><Link to={{ pathname: `/admin/projects/${project.id}`, search: detailSearch }} className="tf-button tf-button-secondary tf-account-compact">View details<AuthIcon name="chevron" size={15} /></Link></td>
                </tr>)}</tbody>
              </table>
            </div>
          )}
          {latest && !loading && !error && latest.total > 0 && page <= pageCount && <nav className="tf-admin-pagination" aria-label="Project pagination">
            <span>Page {page} / {pageCount}</span>
            <div>
              <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={page === 1} onClick={() => changeQuery(q, page - 1)}>Previous page</button>
              <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={page >= pageCount} onClick={() => changeQuery(q, page + 1)}>Next page</button>
            </div>
          </nav>}
        </section>
      </main>
    </AccountLayout>
  )
}
