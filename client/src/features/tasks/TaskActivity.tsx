import { useState, type FormEvent } from 'react'
import type { AxiosInstance } from 'axios'
import { useTaskRequest } from './useTaskRequest'
import { localDayKey } from './calendarDates'

type Person = { id: number; fullName: string }
type Preview = { excerpt: string; length: number; truncated: boolean }
type Value = string | null | Person | Preview
type FileInfo = { id: number; filename: string; contentType: string; size: number }
type Details = { changes: { field: string; before: Value; after: Value }[]; reason?: string; commentId?: number; file?: FileInfo; submission?: { id: number; version: number; body?: Preview; note?: Preview; files?: FileInfo[] }; superseded?: { id: number; version: number }[] }
type Activity = { id: number; field: string; oldValue: string | null; newValue: string | null; createdAt: string; actor: Person | null; actorSnapshot: Person | null; eventType: string | null; details: Details | null }
type Page = { items: Activity[]; nextCursor: number | null; actors: Person[] }
type Filters = { category: string; actorId: string; from: string; to: string }
const blank: Filters = { category: '', actorId: '', from: '', to: '' }
const labels: Record<string, string> = { title: 'Title', description: 'Description', status: 'Status', priority: 'Priority', deadline: 'Deadline', assignee: 'Assignee', comment: 'Comment', TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'Awaiting review', DONE: 'Done', LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' }
const actions: Record<string, string> = { TASK_CREATED: 'Created task', TASK_UPDATED: 'Updated task', COMMENT_CREATED: 'Added comment', COMMENT_UPDATED: 'Edited comment', COMMENT_DELETED: 'Deleted comment', ATTACHMENT_ADDED: 'Added requirement file', ATTACHMENT_DELETED: 'Deleted requirement file', SUBMISSION_SUBMITTED: 'Submitted work', SUBMISSION_ACCEPTED: 'Accepted submission', SUBMISSION_CHANGES_REQUESTED: 'Requested changes', SUBMISSION_SUPERSEDED: 'Changed assignment and superseded pending submission' }
const timestamp = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'long' })
const dayFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' })
function displayTime(value: string) { const date = new Date(value); return Number.isFinite(date.getTime()) ? timestamp.format(date) : value }
function renderValue(value: Value, field = '') {
  if (value === null) return field === 'assignee' ? 'Unassigned' : field === 'deadline' ? 'No deadline' : 'None'
  if (typeof value === 'string') return field === 'deadline' ? displayTime(value) : field === 'assignee' ? `User #${value}` : field === 'status' || field === 'priority' ? labels[value] ?? value : value
  if ('fullName' in value) return `${value.fullName} (#${value.id})`
  return <><span className="task-comment-text">{value.excerpt}{value.truncated ? '…' : ''}</span><small>{value.truncated ? `First 200 of ${value.length}` : value.length} characters</small></>
}
function fileInfo(file: FileInfo) { return <span>{file.filename} · {file.contentType} · {file.size.toLocaleString('en-GB')} bytes</span> }
function dayLabel(value: string) {
  const date = new Date(value); const today = new Date(); const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  const key = localDayKey(date)
  return `${key === localDayKey(today) ? 'Today — ' : key === localDayKey(yesterday) ? 'Yesterday — ' : ''}${dayFormat.format(date)}`
}
function dayBound(value: string, nextDay = false) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(0); date.setFullYear(year, month - 1, day); date.setHours(0, 0, 0, 0)
  if (nextDay) date.setDate(date.getDate() + 1)
  const iso = date.toISOString()
  if (!/^\d{4}-/.test(iso)) throw new RangeError('Unsupported activity date')
  return iso
}

export function TaskActivity({ client, path, revision }: { client: AxiosInstance; path: string; revision: number }) {
  const [draft, setDraft] = useState<Filters>(blank)
  const [filters, setFilters] = useState<Filters>(blank)
  const [pagination, setPagination] = useState<{ cursor?: number; revision: number }>({ revision })
  const cursor = pagination.revision === revision ? pagination.cursor : undefined
  const setCursor = (value: number | undefined) => setPagination({ cursor: value, revision })
  const [error, setError] = useState('')
  const query = new URLSearchParams({ limit: '20' })
  for (const key of ['category', 'actorId'] as const) if (filters[key]) query.set(key, filters[key])
  if (filters.from) query.set('from', dayBound(filters.from))
  if (filters.to) query.set('to', dayBound(filters.to, true))
  if (cursor) query.set('cursor', String(cursor))
  const { outcome, retry } = useTaskRequest<Page>(client, `${path}/activity?${query}`, revision)
  function apply(event: FormEvent) {
    event.preventDefault()
    if (draft.from && draft.to && draft.from > draft.to) { setError('The end date must be on or after the start date.'); return }
    try { if (draft.from) dayBound(draft.from); if (draft.to) dayBound(draft.to, true) }
    catch { setError('Enter a valid date range.'); return }
    setError(''); setCursor(undefined); setFilters({ ...draft })
  }
  const data = outcome && 'data' in outcome ? outcome.data : null
  const grouped = new Map<string, Activity[]>()
  for (const item of data?.items ?? []) { const key = dayLabel(item.createdAt); grouped.set(key, [...grouped.get(key) ?? [], item]) }
  return <section className="task-activity" aria-labelledby="task-activity-heading">
    <div className="project-heading"><h2 id="task-activity-heading">Activity</h2><button type="button" onClick={() => { setCursor(undefined); retry() }}>Refresh activity</button></div>
    <form className="task-filters activity-filters" aria-label="Activity filters" onSubmit={apply}>
      <label>Action type<select name="activityCategory" value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value })}>
        <option value="">All actions</option><option value="task">Task changes</option><option value="comments">Comments</option><option value="files">Requirement files</option><option value="submissions">Submissions and reviews</option>
      </select></label>
      <label>Performed by<select name="activityActor" value={draft.actorId} onChange={event => setDraft({ ...draft, actorId: event.target.value })}>
        <option value="">All people</option>{data?.actors?.map(actor => <option key={actor.id} value={actor.id}>{actor.fullName} (#{actor.id})</option>)}
      </select></label>
      <label>From date<input name="activityFrom" type="date" value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
      <label>To date<input name="activityTo" type="date" value={draft.to} onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
      <button type="submit">Apply activity filters</button><button type="button" onClick={() => { setDraft(blank); setFilters(blank); setCursor(undefined); setError('') }}>Clear activity filters</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {!outcome ? <p role="status">Loading activity…</p> : 'errorStatus' in outcome ? <div><p role="alert">Activity is unavailable.</p><button type="button" onClick={retry}>Retry activity</button></div> : <>
      {!data?.items.length && <p role="status">No matching activity.</p>}
      {[...grouped].map(([day, items]) => <div className="activity-day" key={day}><h3>{day}</h3><ol className="task-feed activity-timeline">
        {items.map(item => {
          const actor = item.actorSnapshot ?? item.actor
          const details = item.details
          const legacy = !item.eventType && ['status', 'priority', 'deadline', 'assignee'].includes(item.field)
          return <li key={item.id} data-activity-id={item.id}>
            <div className="task-feed-meta"><strong>{actor ? `${actor.fullName} (#${actor.id})` : 'Former user'}</strong><time dateTime={item.createdAt} title={item.createdAt}>{displayTime(item.createdAt)}</time></div>
            <p className="activity-summary">{legacy ? <>{labels[item.field]} changed from <strong>{renderValue(item.oldValue, item.field)}</strong> to <strong>{renderValue(item.newValue, item.field)}</strong>.</> : actions[item.eventType ?? ''] ?? 'Task activity'}{details?.submission && ` · Submission #${details.submission.version}`}</p>
            {!!details?.changes.length && <p>{details.changes.map(change => labels[change.field] ?? change.field).join(', ')}</p>}
            {details?.file && <p>{fileInfo(details.file)}</p>}
            {details && <details><summary>View activity details</summary>
              {!!details.changes.length && <div className="activity-change-scroll"><table className="activity-changes"><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>
                {details.changes.map(change => <tr key={change.field}><th scope="row">{labels[change.field] ?? change.field}</th><td>{renderValue(change.before, change.field)}</td><td>{renderValue(change.after, change.field)}</td></tr>)}
              </tbody></table></div>}
              {details.commentId && <p>Comment #{details.commentId}</p>}
              {details.reason && <p>{details.reason === 'MEMBERSHIP_REMOVED' ? 'Assignee was removed from the project.' : 'Task assignment changed.'}</p>}
              {details.superseded?.map(submission => <p key={submission.id}>Submission #{submission.version} is no longer awaiting review.</p>)}
              {details.submission?.body && <div><h4>Submitted text</h4>{renderValue(details.submission.body)}</div>}
              {details.submission?.note && <div><h4>Review note</h4>{renderValue(details.submission.note)}</div>}
              {details.submission?.files && <div><h4>Submitted files ({details.submission.files.length})</h4><ul>{details.submission.files.map(file => <li key={file.id}>{fileInfo(file)}</li>)}</ul></div>}
            </details>}
          </li>
        })}
      </ol></div>)}
      <div className="task-create-actions">{cursor && <button type="button" onClick={() => setCursor(undefined)}>Latest activity</button>}{data?.nextCursor && <button type="button" onClick={() => setCursor(data.nextCursor ?? undefined)}>Older activity</button>}</div>
    </>}
  </section>
}
