import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import axios, { type AxiosInstance } from 'axios'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { apiBase, messageFor, read, statuses, type Project, type ProjectInput, type ProjectStatus } from './projectApi'
import { useProjectData } from './useProjectData'
import { ProjectMembers } from './ProjectMembers'
import { ProjectDashboard, WorkspaceDashboard } from './ProjectDashboard'
import './projectWorkspace.css'

const labels: Record<ProjectStatus, string> = {
  ACTIVE: 'Active', COMPLETED: 'Completed', ARCHIVED: 'Archived',
}
const blank: ProjectInput = { name: '', description: '', status: 'ACTIVE' }

export function handlesProjectPath(path: string) {
  return /^(?:\/|\/dashboard\/?|\/projects\/?|\/projects\/[^/]+(?:\/members)?\/?)$/.test(path)
}

function Status({ value }: { value: ProjectStatus }) {
  return <span className={`project-status ${value.toLowerCase()}`}>{labels[value]}</span>
}

function WorkspaceShell({ current, children, disconnect }: { current?: string; children: ReactNode; disconnect?: () => void }) {
  const isDashboard = useLocation().pathname.replace(/\/$/, '') === '/dashboard'
  return (
    <div className="project-workspace">
      <aside className="project-sidebar">
        <Link className="project-brand" to="/projects"><span aria-hidden="true">✓</span> TaskFlow</Link>
        <nav aria-label="Workspace">
          <Link to="/dashboard" aria-current={isDashboard ? 'page' : undefined}>Dashboard</Link>
          <Link to="/projects" aria-current={!isDashboard ? 'location' : undefined}>Projects</Link>
        </nav>
      </aside>
      <div className="project-main">
        <header className="project-top">
          <nav aria-label="Breadcrumb">{isDashboard ? 'Dashboard' : <Link to="/projects">Projects</Link>}{current && <> <span aria-hidden="true"> › </span> {current}</>}</nav>
          {disconnect && <button className="project-secondary" onClick={disconnect}>Disconnect</button>}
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

function ProjectList({ client, disconnect }: { client: AxiosInstance; disconnect?: () => void }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [order, setOrder] = useState('createdAt:desc')
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const navigationNotice: unknown = location.state?.notice
  const load = useCallback((signal: AbortSignal) => {
    const [sort, direction] = order.split(':')
    return read<Project[]>(client, '/projects', signal, { search: search || undefined, status: status || undefined, sort, direction })
  }, [client, order, search, status])
  const result = useProjectData(load)

  return (
    <WorkspaceShell disconnect={disconnect}>
      {typeof navigationNotice === 'string' && <p className="project-notice" role="status">{navigationNotice}</p>}
      <div className="project-heading"><h1>Projects</h1>
        {!creating && <button className="project-primary" onClick={() => setCreating(true)}>New project</button>}
      </div>
      {creating && <ProjectForm onCancel={() => setCreating(false)} onSave={async (input) => {
        const response = await client.post<{ data: Project }>('/projects', input)
        void navigate(`/projects/${response.data.data.id}`, { state: { notice: 'Project created.' } })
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
      {result.data?.length === 0 && <p className="project-panel">No projects match your filters.</p>}
      <ul className="project-list">{result.data?.map((project) => (
        <li className="project-panel" key={project.id}>
          <div className="project-heading"><h2><Link to={`/projects/${project.id}`}>{project.name}</Link></h2><Status value={project.status} /></div>
          {project.description && <p>{project.description}</p>}
          <p className="project-meta">{project.memberCount} members · {project.taskCount} tasks</p>
        </li>
      ))}</ul>
    </WorkspaceShell>
  )
}

function ProjectDetail({ client, disconnect, section = 'overview' }: {
  client: AxiosInstance
  disconnect?: () => void
  section?: 'overview' | 'members'
}) {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const navigationNotice: unknown = location.state?.notice
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  const load = useCallback((signal: AbortSignal) => read<Project>(client, `/projects/${projectId}`, signal), [client, projectId])
  const result = useProjectData(load)
  const project = result.data
  const tabs = project && <nav className="project-tabs" aria-label="Project sections">
    <Link to={'/projects/' + project.id} aria-current={section === 'overview' ? 'page' : undefined}>Overview</Link>
    <Link to={'/projects/' + project.id + '/members'} aria-current={section === 'members' ? 'page' : undefined}>Members</Link>
  </nav>

  async function removeProject() {
    if (!project || removing) return
    setRemoving(true)
    setError('')
    try {
      await client.delete(`/projects/${project.id}`)
      void navigate('/projects', { replace: true, state: { notice: 'Project deleted.' } })
    } catch (failure) {
      setError(messageFor(failure))
      setRemoving(false)
    }
  }

  return (
    <WorkspaceShell current={project?.name} disconnect={disconnect}>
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
          await client.put(`/projects/${project.id}`, input)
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
          ? <>{tabs}<ProjectMembers client={client} project={project} /></>
          : <ProjectDashboard client={client} projectId={project.id} tabs={tabs} />}
      </>}
    </WorkspaceShell>
  )
}

function ConnectionForm({ connect }: { connect: (token: string) => void }) {
  const [value, setValue] = useState('')
  return <WorkspaceShell>
    <h1>Projects</h1>
    {import.meta.env.DEV
      ? <form className="project-panel project-form" onSubmit={(event) => { event.preventDefault(); if (value.trim()) connect(value.trim()) }}>
          <h2>Connect a development session</h2>
          <label>Bearer token<input type="password" required autoComplete="off" value={value} onChange={(event) => setValue(event.target.value)} /></label>
          <div><button className="project-primary">Connect</button></div>
        </form>
      : <p className="project-panel">Sign in to view your projects.</p>}
  </WorkspaceShell>
}

export function ProjectWorkspace({ authenticatedClient }: { authenticatedClient?: AxiosInstance }) {
  const [token, setToken] = useState('')
  const client = useMemo(() => authenticatedClient ?? (token ? axios.create({
    baseURL: apiBase, headers: { Authorization: `Bearer ${token}` },
  }) : null), [authenticatedClient, token])
  const disconnect = token ? () => setToken('') : undefined
  return <BrowserRouter>
    {client ? <Routes>
      <Route path="/" element={<Navigate to="/projects" replace />} />
      <Route path="/dashboard" element={<WorkspaceShell disconnect={disconnect}><WorkspaceDashboard client={client} /></WorkspaceShell>} />
      <Route path="/projects" element={<ProjectList client={client} disconnect={disconnect} />} />
      <Route path="/projects/:projectId" element={<ProjectDetail client={client} disconnect={disconnect} />} />
      <Route path="/projects/:projectId/members" element={<ProjectDetail client={client} disconnect={disconnect} section="members" />} />
    </Routes> : <ConnectionForm connect={setToken} />}
  </BrowserRouter>
}
