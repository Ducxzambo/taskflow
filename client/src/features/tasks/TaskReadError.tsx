type TaskReadErrorProps = {
  status: number | undefined
  resource: 'list' | 'detail'
  onRetry: () => void
}

export function TaskReadError({ status, resource, onRetry }: TaskReadErrorProps) {
  if (status === 401) {
    return <p className="project-task-message" role="alert">Sign in again to view tasks.</p>
  }
  if (status === 404) {
    return <p className="project-task-message" role="alert">
      {resource === 'list' ? 'This project is unavailable.' : 'This task is unavailable.'}
    </p>
  }

  return (
    <div className="project-task-message">
      <p role="alert">{resource === 'list' ? 'Could not load tasks.' : 'Could not load task details.'}</p>
      <button className="project-task-retry" type="button" onClick={onRetry}>Try again</button>
    </div>
  )
}
