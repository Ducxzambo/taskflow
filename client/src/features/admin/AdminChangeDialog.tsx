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

  const action = change.kind === 'role' ? 'Change role' : change.value === 'LOCKED' ? 'Lock account' : 'Unlock account'
  const roleName = change.value === 'ADMIN' ? 'Administrator' : 'User'

  return (
    <dialog ref={dialog} className="tf-admin-dialog" aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-details"
      onCancel={(event) => { event.preventDefault(); if (!pending) onCancel() }}>
      <span className="tf-section-icon"><AuthIcon name={change.kind === 'role' ? 'shield' : 'lock'} size={22} /></span>
      <h2 id="admin-confirm-title">{action}?</h2>
      <div id="admin-confirm-details" className="tf-admin-dialog-details">
        <p><strong>{change.user.fullName}</strong><br />{change.user.email}</p>
        {change.kind === 'role' ? <p>New role: <strong>{roleName}</strong>.</p> : change.value === 'LOCKED'
          ? <p>The account will lose access until it is unlocked.</p>
          : <p>The account will be able to access TaskFlow again.</p>}
      </div>
      {error && <div className="tf-notice tf-notice-error" role="alert"><AuthIcon name="alert" size={18} />{error}</div>}
      <div className="tf-account-actions">
        <button type="button" className="tf-button tf-button-secondary" disabled={pending} onClick={onCancel}>Cancel</button>
        <button type="button" className="tf-button tf-button-primary" disabled={pending} onClick={onConfirm}>
          {pending ? <><span className="tf-spinner" />Saving...</> : 'Confirm'}
        </button>
      </div>
    </dialog>
  )
}
