import axios, { AxiosHeaders } from 'axios'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/authContext'
import { ProjectTaskListPage } from './ProjectTaskListPage'
import { ProjectTaskDetailPage } from './ProjectTaskDetailPage'
import { isTaskRouteId, projectTasksPath } from './projectTasksApi'
import { MyTasksPage } from './MyTasksPage'

export function TaskWorkspace() {
  const { requestWithSession, signOut } = useAuth()
  const { projectId, taskId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [selection, setSelection] = useState('')
  const client = useMemo(() => {
    const adapter = axios.getAdapter(axios.defaults.adapter)
    return axios.create({
      baseURL: '/api',
      timeout: 8_000,
      adapter: (config) => requestWithSession((token) => adapter({
        ...config,
        headers: AxiosHeaders.from(config.headers).set('Authorization', `Bearer ${token}`),
      })),
    })
  }, [requestWithSession])

  function openProject(event: FormEvent) {
    event.preventDefault()
    if (isTaskRouteId(selection)) navigate(projectTasksPath(selection))
  }

  return <>
    <nav className="project-tasks-content" aria-label="Task navigation">
      <Link to="/account">Account</Link> · <Link to="/projects">Projects</Link> · <Link to="/dashboard">Dashboard</Link> · <Link to="/tasks/me">My Tasks</Link>
      {projectId && <> · <Link to={'/projects/' + projectId}>Project overview</Link> · <Link to={'/projects/' + projectId + '/members'}>Members</Link></>}
    </nav>
    {location.pathname === '/tasks/me' ? <MyTasksPage client={client} /> : projectId ? taskId
      ? <ProjectTaskDetailPage authenticatedClient={client} onSignOut={() => void signOut()} />
      : <ProjectTaskListPage authenticatedClient={client} onSignOut={() => void signOut()} />
      : <main className="project-tasks-content">
        <h1>Project tasks</h1>
        <form onSubmit={openProject}>
          <label htmlFor="project-selection">Project ID</label>
          <input id="project-selection" required inputMode="numeric" pattern="[1-9][0-9]*" value={selection} onChange={(event) => setSelection(event.target.value)} />
          <button type="submit" disabled={!isTaskRouteId(selection)}>Open tasks</button>
        </form>
      </main>}
  </>
}
