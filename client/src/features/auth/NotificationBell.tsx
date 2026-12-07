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
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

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
    catch { setError('Không thể đánh dấu đã đọc. Vui lòng thử lại.') }
    finally { setBusyId(undefined) }
  }

  return <div ref={container} className="tf-notifications" onKeyDown={event => {
    if (event.key === 'Escape') { setOpen(false); button.current?.focus() }
  }}>
    <button ref={button} type="button" className="tf-button tf-button-secondary tf-notification-toggle"
      aria-label={`Thông báo${data ? `, ${data.unreadCount} chưa đọc` : ''}`} aria-expanded={open} aria-controls="notification-inbox"
      onClick={() => { if (!open) { setCursor(undefined); retry() }; setOpen(!open) }}>
      <AuthIcon name="bell" size={19} />
      {data && data.unreadCount > 0 && <span className="tf-notification-count">{data.unreadCount > 99 ? '99+' : data.unreadCount}</span>}
    </button>
    {open && <section id="notification-inbox" className="tf-notification-panel" aria-label="Thông báo">
      <div className="tf-notification-heading"><h2>Thông báo</h2><button type="button" className="tf-button tf-button-secondary" onClick={retry}>Làm mới</button></div>
      <label className="tf-notification-filter"><input type="checkbox" checked={unreadOnly} onChange={event => { setUnreadOnly(event.target.checked); setCursor(undefined) }} /> Chỉ chưa đọc</label>
      {error && <p role="alert">{error}</p>}
      {!outcome ? <p role="status">Đang tải thông báo…</p> : 'errorStatus' in outcome
        ? <div><p role="alert">Không thể tải thông báo.</p><button type="button" className="tf-button tf-button-secondary" onClick={retry}>Thử lại</button></div>
        : <>
          {outcome.data.items.length === 0 && <p>Chưa có thông báo.</p>}
          <ul>{outcome.data.items.map(item => <li key={item.id} data-unread={!item.readAt}>
            <p>{item.actor?.fullName ?? 'Một thành viên'} đã giao công việc cho bạn.</p>
            <Link to={`/projects/${item.task.projectId}/tasks/${item.task.id}`} onClick={() => { void markRead(item); setOpen(false) }}>{item.task.title}</Link>
            <time dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
            {!item.readAt && <button type="button" className="tf-button tf-button-secondary" disabled={busyId !== undefined} onClick={() => void markRead(item)}>Đánh dấu đã đọc</button>}
          </li>)}</ul>
          <div className="tf-notification-heading">
            {cursor && <button type="button" className="tf-button tf-button-secondary" onClick={() => setCursor(undefined)}>Mới nhất</button>}
            {outcome.data.nextCursor && <button type="button" className="tf-button tf-button-secondary" onClick={() => setCursor(outcome.data.nextCursor ?? undefined)}>Cũ hơn</button>}
          </div>
        </>}
    </section>}
  </div>
}
