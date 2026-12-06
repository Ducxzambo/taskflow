import { useEffect, useRef, useState } from 'react'
import { AuthIcon } from '../auth/AuthIcon'
import { useAuth } from '../auth/authContext'
import { adminProjectDeleteError, deleteAdminProject } from './adminProjectApi'
import type { AdminProjectSummary } from './adminProjectApi'

const numberFormat = new Intl.NumberFormat('vi-VN')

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
      <h2 id="project-delete-title">Xóa dự án?</h2>
      <div id="project-delete-details" className="tf-admin-dialog-details">
        <p><strong>{project.name}</strong></p>
        <p>Dự án và <strong>{numberFormat.format(project.taskCount)} công việc</strong> liên quan sẽ bị xóa.{' '}
          <strong>{numberFormat.format(project.memberCount)} thành viên</strong> sẽ mất quyền truy cập dự án. Tài khoản của họ vẫn được giữ.</p>
        <p><strong>Thao tác này không thể hoàn tác.</strong></p>
      </div>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      <div className="tf-account-actions">
        <button ref={cancelButton} type="button" className="tf-button tf-button-secondary" disabled={pending} onClick={onCancel}>Hủy</button>
        <button type="button" className="tf-button tf-project-delete" disabled={pending} onClick={() => void confirmDeletion()}>
          {pending ? 'Đang xóa…' : 'Xóa dự án'}
        </button>
      </div>
    </dialog>
  )
}
