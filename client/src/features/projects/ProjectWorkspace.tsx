import { useCallback, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AuthIcon } from '../auth/AuthIcon'
import { useAuth } from '../auth/authContext'
import { messageFor, read, statuses, useProjectRequest, type Project, type ProjectInput, type ProjectStatus } from './projectApi'
import { useProjectData } from './useProjectData'
import { ProjectMembers } from './ProjectMembers'
import { ProjectDashboard, WorkspaceDashboard } from './ProjectDashboard'
import { ProjectAvatar } from './ProjectAvatar'
import overviewIcon from './assets/overview.svg'
import folderIcon from './assets/folder.svg'
import membersIcon from './assets/members.svg'
import settingsIcon from './assets/settings.svg'
import chevron from './assets/chevron.svg'
import chevronDown from './assets/chevron-down.svg'
import searchIcon from './assets/search.svg'
import plusIcon from './assets/plus-white.svg'
import editIcon from './assets/edit.svg'
import activeDot from './assets/dot-completed.svg'
import './projectWorkspace.css'

const labels: Record<ProjectStatus, string> = {
  ACTIVE: 'Active', COMPLETED: 'Completed', ARCHIVED: 'Archived',
}
const blank: ProjectInput = { name: '', description: '', status: 'ACTIVE' }

function Status({ value }: { value: ProjectStatus }) {
  return <span className={`project-status ${value.toLowerCase()}`}>
    {value === 'ACTIVE' && <img src={activeDot} alt="" />}{labels[value]}
  </span>
}

function WorkspaceShell({ project, children }: { project?: Project; children: ReactNode }) {
  const { session, signOut } = useAuth()
  const navigate = useNavigate()
  const pathname = useLocation().pathname.replace(/\/$/, '')
  const isDashboard = pathname === '/dashboard'
  const isMembers = pathname.endsWith('/members')

  function searchProjects(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = String(new FormData(event.currentTarget).get('search') ?? '').trim()
    void navigate('/projects' + (query ? '?search=' + encodeURIComponent(query) : ''))
  }

  return (
    <div className="project-workspace">
      <aside className="project-sidebar">
        <Link className="project-brand" to="/projects">
          <span className="project-brand-mark" aria-hidden="true" />TaskFlow
        </Link>
        <p className="project-nav-label">Workspace</p>
        <nav aria-label="Workspace">
          <Link to="/dashboard" aria-current={isDashboard ? 'page' : undefined}>
            <img src={overviewIcon} alt="" />Dashboard
          </Link>
          <Link to="/projects" aria-current={pathname === '/projects' ? 'page' : !isDashboard ? 'location' : undefined}>
            <img src={folderIcon} alt="" />Projects
          </Link>
          {project && <Link to={`/projects/${project.id}/members`} aria-current={isMembers ? 'page' : undefined}>
            <img src={membersIcon} alt="" />Members
          </Link>}
          <Link to="/account"><img src={settingsIcon} alt="" />Account</Link>
        </nav>
        {session.status === 'signedIn' && <Link className="project-sidebar-profile" to="/account">
          <ProjectAvatar name={session.user.fullName} />
          <span className="project-profile-text"><strong>{session.user.fullName}</strong><small>Account</small></span>
          <img src={chevronDown} alt="" />
        </Link>}
      </aside>
      <div className="project-main">
        <header className="project-top">
          <nav aria-label="Breadcrumb">
            {project ? <><Link to="/projects">Projects</Link><img src={chevron} alt="" /><span>{project.name}</span></>
              : <span>{isDashboard ? 'Dashboard' : 'Projects'}</span>}
          </nav>
          <div className="project-session">
            {project && <form className="project-header-search" role="search" onSubmit={searchProjects}>
              <img src={searchIcon} alt="" />
              <input name="search" type="search" maxLength={100} placeholder="Tìm dự án..." aria-label="Tìm dự án" />
            </form>}
            <button type="button" className="project-secondary" onClick={() => void signOut()}>
              <AuthIcon name="logout" size={16} />Sign out
            </button>
            {session.status === 'signedIn' && <Link className="project-header-profile" to="/account" aria-label="Account">
              <ProjectAvatar name={session.user.fullName} />
            </Link>}
          </div>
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
  const location = useLocation()
  const [search, setSearch] = useState(() => new URLSearchParams(location.search).get('search')?.slice(0, 100) ?? '')
  const [status, setStatus] = useState('')
  const [order, setOrder] = useState('createdAt:desc')
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const navigationNotice: unknown = location.state?.notice
  const load = useCallback((signal: AbortSignal) => {
    const [sort, direction] = order.split(':')
    return read<Project[]>(request, '/projects', signal, { search: search || undefined, status: status || undefined, sort, direction })
  }, [request, order, search, status])
  const result = useProjectData(load)

  return (
    <WorkspaceShell>
      {typeof navigationNotice === 'string' && <p className="project-notice" role="status">{navigationNotice}</p>}
      <div className="project-heading project-page-heading">
        <div>
          <h1>Projects</h1>
          {result.data && <p className="project-meta" role="status">
            {result.data.length} {result.data.length === 1 ? 'project' : 'projects'}{search || status ? ' found' : ''}
          </p>}
        </div>
        {!creating && <button className="project-primary" onClick={() => setCreating(true)}>
          <img src={plusIcon} alt="" />New project
        </button>}
      </div>
      {creating && <ProjectForm onCancel={() => setCreating(false)} onSave={async (input) => {
        const project = await request<Project>({ method: 'POST', url: '/projects', data: input })
        void navigate('/projects/' + project.id, { state: { notice: 'Project created.' } })
      }} />}
      <div className="project-filters">
        <label>Search
          <span className="project-search">
            <img src={searchIcon} alt="" />
            <input type="search" maxLength={100} placeholder="Search by name" value={search} onChange={(event) => setSearch(event.target.value)} />
          </span>
        </label>
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select></label>
        <label>Sort by<select value={order} onChange={(event) => setOrder(event.target.value)}>
          <option value="createdAt:desc">Newest first</option><option value="createdAt:asc">Oldest first</option>
          <option value="name:asc">Name A–Z</option><option value="name:desc">Name Z–A</option>
        </select></label>
      </div>
      {result.pending && <p className="project-empty" role="status">Loading projects…</p>}
      {result.error && <div role="alert" className="project-panel"><p>{result.error}</p><button className="project-secondary" onClick={result.refresh}>Retry</button></div>}
      {result.data?.length === 0 && <div className="project-panel project-empty">
        <AuthIcon name={search || status ? 'search' : 'folder'} size={20} />
        <p>{search || status ? 'No projects match your filters.' : 'No projects yet.'}</p>
      </div>}
      {!!result.data?.length && <ul className="project-list">{result.data.map((project) => (
        <li className="project-row" key={project.id}>
          <span className={`project-folder ${project.status.toLowerCase()}`}><img src={folderIcon} alt="" /></span>
          <div className="project-row-text">
            <h2><Link to={`/projects/${project.id}`}>{project.name}</Link></h2>
            {project.description && <p className="project-meta">{project.description}</p>}
          </div>
          <div className="project-row-counts project-meta">
            <span><strong>{project.memberCount}</strong> {project.memberCount === 1 ? 'member' : 'members'}</span>
            <span><strong>{project.taskCount}</strong> {project.taskCount === 1 ? 'task' : 'tasks'}</span>
          </div>
          <Status value={project.status} />
          <span className="project-row-arrow"><img src={chevron} alt="" /></span>
        </li>
      ))}</ul>}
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
    <Link to={'/projects/' + project.id + '/members'} aria-current={section === 'members' ? 'page' : undefined}>
      Members <span aria-label={project.memberCount + ' members'}>{project.memberCount}</span>
    </Link>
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
    <WorkspaceShell project={project ?? undefined}>
      {result.pending && <p role="status">Loading project…</p>}
      {result.error && <div role="alert" className="project-panel"><p>{result.error}</p><button className="project-secondary" onClick={result.refresh}>Retry</button></div>}
      {project && <>
        <div className="project-heading project-detail-heading">
          <div><div className="project-title"><h1>{project.name}</h1><Status value={project.status} /></div>
            {project.description && <p className="project-description">{project.description}</p>}
          </div>
          {project.isOwner && mode === 'view' && <div className="project-actions">
            <button className="project-secondary" onClick={() => setMode('edit')}><img src={editIcon} alt="" />Edit project</button>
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
          : <ProjectDashboard request={request} project={project} tabs={tabs} />}
      </>}
    </WorkspaceShell>
  )
}

export function WorkspaceDashboardPage() {
  const request = useProjectRequest()
  return <WorkspaceShell><WorkspaceDashboard request={request} /></WorkspaceShell>
}
