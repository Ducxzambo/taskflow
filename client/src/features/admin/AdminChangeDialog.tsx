import { useEffect, useRef } from 'react'
import { AuthIcon } from '../auth/AuthIcon'
import type { AdminUserChange } from './adminUserApi'

export function AdminChangeDialog({ change, pending, error, onCancel, onConfirm }: {
  change: AdminUserChange
  pending: boolean
  error: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const action = change.kind === 'role' ? 'Đổi vai trò' : change.value === 'LOCKED' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'
  const roleName = change.value === 'ADMIN' ? 'Quản trị viên' : 'Người dùng'

  return (
    <dialog ref={dialog} className="tf-admin-dialog" aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-details"
      onCancel={(event) => { event.preventDefault(); if (!pending) onCancel() }}>
      <span className="tf-section-icon"><AuthIcon name={change.kind === 'role' ? 'shield' : 'lock'} size={22} /></span>
      <h2 id="admin-confirm-title">{action}?</h2>
      <div id="admin-confirm-details" className="tf-admin-dialog-details">
        <p><strong>{change.user.fullName}</strong><br />{change.user.email}</p>
        {change.kind === 'role' ? <p>Vai trò mới: <strong>{roleName}</strong>.</p> : change.value === 'LOCKED'
          ? <p>Tài khoản sẽ mất quyền truy cập cho đến khi được mở khóa.</p>
          : <p>Tài khoản sẽ có thể truy cập TaskFlow trở lại.</p>}
      </div>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      <div className="tf-account-actions">
        <button type="button" className="tf-button tf-button-secondary" disabled={pending} onClick={onCancel}>Hủy</button>
        <button type="button" className="tf-button tf-button-primary" disabled={pending} onClick={onConfirm}>
          {pending ? <><span className="tf-spinner" />Đang lưu...</> : 'Xác nhận'}
        </button>
      </div>
    </dialog>
  )
}
