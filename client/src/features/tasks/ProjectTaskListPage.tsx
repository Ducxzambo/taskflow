import { isAxiosError, type AxiosInstance } from 'axios'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ProjectTaskTable } from './ProjectTaskTable'
import { listProjectTasks, type ProjectTask } from './projectTasksApi'
import './projectTaskList.css'

type TaskListResult = {
  client: AxiosInstance
  projectId: string
  attempt: number
  outcome: { tasks: ProjectTask[] } | { errorStatus: number | undefined }
}

function ProjectTaskResults({ client, projectId }: { client: AxiosInstance; projectId: string }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<TaskListResult | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const request = { client, projectId, attempt }

    async function load() {
      try {
        const tasks = await listProjectTasks(client, projectId, controller.signal)
        if (!controller.signal.aborted) {
          setResult({ ...request, outcome: { tasks } })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const errorStatus = isAxiosError(error) ? error.response?.status : undefined
          setResult({ ...request, outcome: { errorStatus } })
        }
      }
    }

    void load()
    return () => controller.abort()
  }, [client, projectId, attempt])

  if (result?.client !== client || result.projectId !== projectId || result.attempt !== attempt) {
    return <p className="project-task-message" role="status">Loading tasks…</p>
  }

  if ('errorStatus' in result.outcome) {
    const { errorStatus } = result.outcome
    if (errorStatus === 401) {
      return <p className="project-task-message" role="alert">Sign in again to view tasks.</p>
    }
    if (errorStatus === 404) {
      return <p className="project-task-message" role="alert">This project is unavailable.</p>
    }

    return (
      <div className="project-task-message">
        <p role="alert">Could not load tasks.</p>
        <button className="project-task-retry" type="button" onClick={() => setAttempt(attempt + 1)}>
          Try again
        </button>
      </div>
    )
  }

  if (result.outcome.tasks.length === 0) {
    return <p className="project-task-message" role="status">No tasks in this project.</p>
  }

  return <ProjectTaskTable tasks={result.outcome.tasks} />
}

type ProjectTaskListPageProps = {
  authenticatedClient?: AxiosInstance
}

export function ProjectTaskListPage({ authenticatedClient }: ProjectTaskListPageProps) {
  const { projectId } = useParams()
  const validProjectId = projectId && /^[1-9][0-9]*$/.test(projectId) && Number(projectId) <= 2_147_483_647

  let contents = <p className="project-task-message" role="alert">Invalid project ID.</p>
  if (validProjectId) {
    contents = authenticatedClient
      ? <ProjectTaskResults client={authenticatedClient} projectId={projectId} />
      : <p className="project-task-message" role="status">Sign in to view this project's tasks.</p>
  }

  return (
    <main className="project-tasks-page">
      <div className="project-tasks-content">
        <header className="project-tasks-header">
          {validProjectId && <p>Project #{projectId}</p>}
          <h1 id="project-tasks-heading">Tasks</h1>
        </header>
        <div className="project-tasks-panel">{contents}</div>
      </div>
    </main>
  )
}
