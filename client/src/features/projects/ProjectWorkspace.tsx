import { useCallback, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/authContext'
import { messageFor, read, statuses, useProjectRequest, type Project, type ProjectInput, type ProjectStatus } from './projectApi'
import { useProjectData } from './useProjectData'
import { ProjectMembers } from './ProjectMembers'
import { ProjectDashboard, WorkspaceDashboard } from './ProjectDashboard'
import './projectWorkspace.css'

const labels: Record<ProjectStatus, string> = {
  ACTIVE: 'Active', COMPLETED: 'Completed', ARCHIVED: 'Archived',
}
const blank: ProjectInput = { name: '', description: '', status: 'ACTIVE' }

function Status({ value }: { value: ProjectStatus }) {
  return <span className={`project-status ${value.toLowerCase()}`}>{labels[value]}</span>
}

function WorkspaceShell({ current, children }: { current?: string; children: ReactNode }) {
  const { signOut } = useAuth()
  const isDashboard = useLocation().pathname.replace(/\/$/, '') === '/dashboard'
  return (
    <div className="project-workspace">
      <aside className="project-sidebar">
        <Link className="project-brand" to="/projects"><span aria-hidden="true">✓</span> TaskFlow</Link>
        <nav aria-label="Workspace">
          <Link to="/dashboard" aria-current={isDashboard ? 'page' : undefined}>Dashboard</Link>
          <Link to="/projects" aria-current={!isDashboard ? 'location' : undefined}>Projects</Link>
          <Link to="/account">Account</Link>
            <Link to="/tasks/me">My Tasks</Link>
        </nav>
      </aside>
      <div className="project-main">
        <header className="project-top">
          <nav aria-label="Breadcrumb">{isDashboard ? 'Dashboard' : <Link to="/projects">Projects</Link>}{current && <> <span aria-hidden="true"> › </span> {current}</>}</nav>
          <button type="button" className="project-secondary" onClick={() => void signOut()}>Sign out</button>
        </header>
        <main className="project-content">{children}</main>
      </div>
    </div>
  )
}

function ProjectForm({ project, onSave, onCancel }: {
  project?: Project
  onSave: (input: ProjectInput) => Promise<void>
  onCancel: () => void
}) {
  const [input, setInput] = useState<ProjectInput>(project
    ? { name: project.name, description: project.description ?? '', status: project.status }
    : blank)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    if (!input.name.trim()) {
      setError('Enter a project name.')
      return
    }
    setPending(true)
    setError('')
    try {
      await onSave({ ...input, name: input.name.trim() })
    } catch (failure) {
      setError(messageFor(failure))
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="project-panel project-form" onSubmit={submit}>
      <h2>{project ? 'Edit project' : 'New project'}</h2>
      {error && <p role="alert">{error}</p>}
      <label>Name<input required maxLength={100} value={input.name} onChange={(event) => setInput({ ...input, name: event.target.value })} /></label>
      <label>Description<textarea maxLength={2000} value={input.description} onChange={(event) => setInput({ ...input, description: event.target.value })} /></label>
      <label>Status<select value={input.status} onChange={(event) => setInput({ ...input, status: event.target.value as ProjectStatus })}>
        {statuses.map((status) => <option key={status} value={status}>{labels[status]}</option>)}
      </select></label>
      <div className="project-actions">
        <button className="project-primary" disabled={pending}>{pending ? 'Saving…' : 'Save project'}</button>
        <button type="button" className="project-secondary" onClick={onCancel} disabled={pending}>Cancel</button>
      </div>
    </form>
  )
}

export function ProjectListPage() {
  const request = useProjectRequest()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [order, setOrder] = useState('createdAt:desc')
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const navigationNotice: unknown = location.state?.notice
  const load = useCallback((signal: AbortSignal) => {
    const [sort, direction] = order.split(':')
    return read<Project[]>(request, '/projects', signal, { search: search || undefined, status: status || undefined, sort, direction })
  }, [request, order, search, status])
  const result = useProjectData(load)

  return (
    <WorkspaceShell>
      {typeof navigationNotice === 'string' && <p className="project-notice" role="status">{navigationNotice}</p>}
      <div className="project-heading"><h1>Projects</h1>
        {!creating && <button className="project-primary" onClick={() => setCreating(true)}>New project</button>}
      </div>
      {creating && <ProjectForm onCancel={() => setCreating(false)} onSave={async (input) => {
        const project = await request<Project>({ method: 'POST', url: '/projects', data: input })
        void navigate('/projects/' + project.id, { state: { notice: 'Project created.' } })
      }} />}
      <div className="project-filters">
        <label>Search<input type="search" maxLength={100} placeholder="Search by name" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select></label>
        <label>Sort by<select value={order} onChange={(event) => setOrder(event.target.value)}>
          <option value="createdAt:desc">Newest first</option><option value="createdAt:asc">Oldest first</option>
          <option value="name:asc">Name A–Z</option><option value="name:desc">Name Z–A</option>
        </select></label>
      </div>
      {result.pending && <p role="status">Loading projects…</p>}
      {result.error && <div role="alert" className="project-panel"><p>{result.error}</p><button className="project-secondary" onClick={result.refresh}>Retry</button></div>}
      {result.data?.length === 0 && <p className="project-panel">{search || status ? 'No projects match your filters.' : 'No projects yet.'}</p>}
      <ul className="project-list">{result.data?.map((project) => (
        <li className="project-panel" key={project.id}>
          <div className="project-heading"><h2><Link to={`/projects/${project.id}`}>{project.name}</Link></h2><Status value={project.status} /></div>
          {project.description && <p>{project.description}</p>}
          <p className="project-meta">{project.memberCount} {project.memberCount === 1 ? 'member' : 'members'} · {project.taskCount} {project.taskCount === 1 ? 'task' : 'tasks'}</p>
        </li>
      ))}</ul>
    </WorkspaceShell>
  )
}

export function ProjectDetailPage({ section = 'overview' }: { section?: 'overview' | 'members' }) {
  const { projectId } = useParams()
  return <ProjectDetail key={projectId} projectId={projectId ?? ''} section={section} />
}

function ProjectDetail({ projectId, section }: { projectId: string; section: 'overview' | 'members' }) {
  const request = useProjectRequest()
  const navigate = useNavigate()
  const location = useLocation()
  const navigationNotice: unknown = location.state?.notice
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  const load = useCallback((signal: AbortSignal) => read<Project>(request, '/projects/' + encodeURIComponent(projectId), signal), [request, projectId])
  const result = useProjectData(load)
  const project = result.data
  const tabs = project && <nav className="project-tabs" aria-label="Project sections">
    <Link to={'/projects/' + project.id} aria-current={section === 'overview' ? 'page' : undefined}>Overview</Link>
    <Link to={'/projects/' + project.id + '/members'} aria-current={section === 'members' ? 'page' : undefined}>Members</Link>
    <Link to={'/projects/' + project.id + '/tasks'}>Tasks</Link>
  </nav>

  async function removeProject() {
    if (!project || removing) return
    setRemoving(true)
    setError('')
    try {
      await request<void>({ method: 'DELETE', url: '/projects/' + project.id })
      void navigate('/projects', { replace: true, state: { notice: 'Project deleted.' } })
    } catch (failure) {
      setError(messageFor(failure))
      setRemoving(false)
    }
  }

  return (
    <WorkspaceShell current={project?.name}>
      {result.pending && <p role="status">Loading project…</p>}
      {result.error && <div role="alert" className="project-panel"><p>{result.error}</p><button className="project-secondary" onClick={result.refresh}>Retry</button></div>}
      {project && <>
        <div className="project-heading">
          <div><div className="project-title"><h1>{project.name}</h1><Status value={project.status} /></div>
            {project.description && <p className="project-description">{project.description}</p>}
          </div>
          {project.isOwner && mode === 'view' && <div className="project-actions">
            <button className="project-secondary" onClick={() => setMode('edit')}>Edit project</button>
            <button className="project-danger" onClick={() => setMode('delete')}>Delete project</button>
          </div>}
        </div>
        {(notice || typeof navigationNotice === 'string') &&
          <p className="project-notice" role="status">{notice || String(navigationNotice)}</p>}
        {mode === 'edit' && <ProjectForm project={project} onCancel={() => setMode('view')} onSave={async (input) => {
          await request<Project>({ method: 'PUT', url: '/projects/' + project.id, data: input })
          setMode('view')
          setNotice('Project updated.')
          result.refresh()
        }} />}
        {mode === 'delete' && <section className="project-panel project-form" aria-labelledby="delete-heading">
          <h2 id="delete-heading">Delete {project.name}?</h2>
          <p>This permanently removes the project, its tasks and memberships.</p>
          {error && <p role="alert">{error}</p>}
          <div className="project-actions">
            <button className="project-danger" disabled={removing} onClick={() => void removeProject()}>{removing ? 'Deleting…' : 'Confirm deletion'}</button>
            <button className="project-secondary" disabled={removing} onClick={() => setMode('view')}>Cancel</button>
          </div>
        </section>}
        {section === 'members'
          ? <>{tabs}<ProjectMembers request={request} project={project} /></>
          : <ProjectDashboard request={request} projectId={project.id} tabs={tabs} />}
      </>}
    </WorkspaceShell>
  )
}

export function WorkspaceDashboardPage() {
  const request = useProjectRequest()
  return <WorkspaceShell><WorkspaceDashboard request={request} /></WorkspaceShell>
}
