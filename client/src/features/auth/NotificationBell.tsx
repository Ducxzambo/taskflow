import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthIcon } from './AuthIcon'
import { useSessionClient } from './useSessionClient'
import { useTaskRequest } from '../tasks/useTaskRequest'

type Notification = {
  id: number; createdAt: string; readAt: string | null
  actor: { fullName: string } | null
  task: { id: number; title: string; projectId: number }
}
type Inbox = { items: Notification[]; nextCursor: number | null; unreadCount: number }
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

export function NotificationBell() {
  const client = useSessionClient()
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState<number>()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [busyId, setBusyId] = useState<number>()
  const [error, setError] = useState('')
  const container = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const { outcome, retry } = useTaskRequest<Inbox>(client, `/notifications?limit=10&unread=${unreadOnly}${cursor ? `&cursor=${cursor}` : ''}`)
  const data = outcome && 'data' in outcome ? outcome.data : undefined

  useEffect(() => {
    if (open) return
    const interval = window.setInterval(retry, 30_000)
    return () => window.clearInterval(interval)
  }, [open, retry])

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  async function markRead(item: Notification) {
    if (item.readAt || busyId !== undefined) return
    setBusyId(item.id)
    setError('')
    try { await client.patch(`/notifications/${item.id}/read`); retry() }
    catch { setError('Unable to mark the notification as read. Please try again.') }
    finally { setBusyId(undefined) }
  }

  return <div ref={container} className="tf-notifications" onKeyDown={event => {
    if (event.key === 'Escape') { setOpen(false); button.current?.focus() }
  }}>
    <button ref={button} type="button" className="tf-button tf-button-secondary tf-notification-toggle"
      aria-label={`Notifications${data ? `, ${data.unreadCount} unread` : ''}`} aria-expanded={open} aria-controls="notification-inbox"
      onClick={() => { if (!open) { setCursor(undefined); retry() }; setOpen(!open) }}>
      <AuthIcon name="bell" size={19} />
      {data && data.unreadCount > 0 && <span className="tf-notification-count">{data.unreadCount > 99 ? '99+' : data.unreadCount}</span>}
    </button>
    {open && <section id="notification-inbox" className="tf-notification-panel" aria-label="Notifications">
      <div className="tf-notification-heading"><h2>Notifications</h2><button type="button" className="tf-button tf-button-secondary" onClick={retry}>Refresh</button></div>
      <label className="tf-notification-filter"><input type="checkbox" checked={unreadOnly} onChange={event => { setUnreadOnly(event.target.checked); setCursor(undefined) }} /> Unread only</label>
      {error && <p role="alert">{error}</p>}
      {!outcome ? <p role="status">Loading notifications…</p> : 'errorStatus' in outcome
        ? <div><p role="alert">Unable to load notifications.</p><button type="button" className="tf-button tf-button-secondary" onClick={retry}>Retry</button></div>
        : <>
          {outcome.data.items.length === 0 && <p>No notifications yet.</p>}
          <ul>{outcome.data.items.map(item => <li key={item.id} data-unread={!item.readAt}>
            <p>{item.actor?.fullName ?? 'A project member'} assigned a task to you.</p>
            <Link to={`/projects/${item.task.projectId}/tasks/${item.task.id}`} onClick={() => { void markRead(item); setOpen(false) }}>{item.task.title}</Link>
            <time dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
            {!item.readAt && <button type="button" className="tf-button tf-button-secondary" disabled={busyId !== undefined} onClick={() => void markRead(item)}>Mark as read</button>}
          </li>)}</ul>
          <div className="tf-notification-heading">
            {cursor && <button type="button" className="tf-button tf-button-secondary" onClick={() => setCursor(undefined)}>Latest</button>}
            {outcome.data.nextCursor && <button type="button" className="tf-button tf-button-secondary" onClick={() => setCursor(outcome.data.nextCursor ?? undefined)}>Older</button>}
          </div>
        </>}
    </section>}
  </div>
}
