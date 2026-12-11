import { useEffect, useRef, useState } from 'react'
import { AuthIcon } from '../auth/AuthIcon'
import { useAuth } from '../auth/authContext'
import { adminProjectDeleteError, deleteAdminProject } from './adminProjectApi'
import type { AdminProjectSummary } from './adminProjectApi'

const numberFormat = new Intl.NumberFormat('en-GB')

export function AdminProjectDeleteDialog({ project, onCancel, onDeleted }: {
  project: AdminProjectSummary
  onCancel: () => void
  onDeleted: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    cancelButton.current?.focus()
    return () => {
      request.current?.abort()
      element?.close()
    }
  }, [])

  const { requestWithSession } = useAuth()

  async function confirmDeletion() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setError('')
    setPending(true)
    try {
      await requestWithSession((token) => deleteAdminProject(token, project.id, controller.signal))
      if (!controller.signal.aborted) onDeleted()
    } catch (error) {
      if (!controller.signal.aborted) setError(adminProjectDeleteError(error))
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <dialog ref={dialog} className="tf-admin-dialog" aria-labelledby="project-delete-title" aria-describedby="project-delete-details"
      onCancel={(event) => { event.preventDefault(); if (!request.current) onCancel() }}>
      <span className="tf-section-icon tf-project-delete-icon"><AuthIcon name="alert" size={22} /></span>
      <h2 id="project-delete-title">Delete project?</h2>
      <div id="project-delete-details" className="tf-admin-dialog-details">
        <p><strong>{project.name}</strong></p>
        <p>The project and <strong>{numberFormat.format(project.taskCount)} related {project.taskCount === 1 ? 'task' : 'tasks'}</strong> will be deleted.{' '}
          <strong>{numberFormat.format(project.memberCount)} {project.memberCount === 1 ? 'member' : 'members'}</strong> will lose access to the project. Their accounts will be kept.</p>
        <p><strong>This action cannot be undone.</strong></p>
      </div>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      <div className="tf-account-actions">
        <button ref={cancelButton} type="button" className="tf-button tf-button-secondary" disabled={pending} onClick={onCancel}>Cancel</button>
        <button type="button" className="tf-button tf-project-delete" disabled={pending} onClick={() => void confirmDeletion()}>
          {pending ? 'Deleting…' : 'Delete project'}
        </button>
      </div>
    </dialog>
  )
}
