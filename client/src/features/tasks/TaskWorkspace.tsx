import axios, { AxiosHeaders } from 'axios'
import { useMemo } from 'react'
import { Link, Navigate, useParams, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/authContext'
import { ProjectTaskListPage } from './ProjectTaskListPage'
import { ProjectTaskDetailPage } from './ProjectTaskDetailPage'
import { MyTasksPage } from './MyTasksPage'
import { WorkspaceShell } from '../../components/WorkspaceShell'

export function TaskWorkspace() {
  const { requestWithSession } = useAuth()
  const { projectId, taskId } = useParams()
  const location = useLocation()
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

  if (location.pathname === '/tasks/me') return <WorkspaceShell current="My Tasks"><MyTasksPage client={client} /></WorkspaceShell>
  if (!projectId) return <Navigate to="/projects" replace />
  return <WorkspaceShell current={`Project #${projectId}`}>
    <nav className="project-tabs" aria-label="Project sections">
      <Link to={'/projects/' + projectId}>Project overview</Link>
      <Link to={'/projects/' + projectId + '/members'}>Members</Link>
      <Link to={'/projects/' + projectId + '/tasks'} aria-current="page">Tasks</Link>
    </nav>
    {taskId ? <ProjectTaskDetailPage authenticatedClient={client} /> : <ProjectTaskListPage authenticatedClient={client} />}
  </WorkspaceShell>
}
