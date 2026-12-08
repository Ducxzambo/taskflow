import { isAxiosError, type AxiosInstance } from 'axios'
import { useId, useRef, useState } from 'react'
import { useTaskRequest } from './useTaskRequest'
import { TaskAttachments } from './TaskAttachments'

type Submission = {
  id: number; version: number; body: string; status: 'DRAFT' | 'SUBMITTED' | 'ACCEPTED' | 'CHANGES_REQUESTED' | 'SUPERSEDED';
  author: { fullName: string } | null; reviewer: { fullName: string } | null;
  createdAt: string; updatedAt: string; submittedAt: string | null; reviewedAt: string | null; reviewNote: string | null; canEdit: boolean;
}
type SubmissionPage = { items: Submission[]; nextCursor: number | null; canCreateDraft: boolean; canReview: boolean }
const statusLabels = { DRAFT: 'Draft', SUBMITTED: 'Awaiting review', ACCEPTED: 'Accepted', CHANGES_REQUESTED: 'Changes requested', SUPERSEDED: 'Assignment changed' }
const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
function message(error: unknown) {
  return isAxiosError(error) && typeof error.response?.data?.message === 'string' ? error.response.data.message : 'Could not save. Check your project access and try again.'
}

function DraftSubmission({ item, client, path, onSaved, onSubmitted }: { item: Submission; client: AxiosInstance; path: string; onSaved: () => void; onSubmitted: () => void }) {
  const id = useId()
  const [body, setBody] = useState(item.body)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  async function save(submit: boolean) {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    try {
      await client.patch(path, { body })
      if (submit) { await client.post(path + '/submit'); onSubmitted() } else onSaved()
    } catch (caught) { setError(message(caught)) }
    finally { pending.current = false; setBusy(false) }
  }
  return <div className="task-submission-draft">
    <label htmlFor={id}>Work results</label>
    <textarea id={id} data-submission-body rows={5} maxLength={2000} value={body} disabled={busy} onChange={event => setBody(event.target.value)} />
    <p>Your draft is private. Submit text, files, or both. Submitted results cannot be edited.</p>
    <TaskAttachments client={client} path={path} title="Result files" />
    <div className="task-create-actions">
      <button type="button" disabled={busy} onClick={() => void save(false)}>Save draft</button>
      <button type="button" className="project-primary" disabled={busy} onClick={() => void save(true)}>{busy ? 'Saving…' : 'Submit work'}</button>
    </div>{error && <p role="alert">{error}</p>}
  </div>
}

function SubmissionReview({ client, path, onReviewed }: { client: AxiosInstance; path: string; onReviewed: () => void }) {
  const id = useId()
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  async function review(decision: 'ACCEPTED' | 'CHANGES_REQUESTED') {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    try { await client.post(path + '/review', { decision, note }); onReviewed() }
    catch (caught) { setError(message(caught)) }
    finally { pending.current = false; setBusy(false) }
  }
  return <div className="task-submission-review">
    <label htmlFor={id}>Review note (required when requesting changes)</label>
    <textarea id={id} data-review-note rows={3} maxLength={2000} value={note} disabled={busy} onChange={event => setNote(event.target.value)} />
    <div className="task-create-actions">
      <button className="project-primary" type="button" disabled={busy} onClick={() => void review('ACCEPTED')}>Accept submission</button>
      <button type="button" disabled={busy || !note.trim()} onClick={() => void review('CHANGES_REQUESTED')}>Request changes</button>
    </div>{error && <p role="alert">{error}</p>}
  </div>
}

export function TaskSubmissions({ client, path, onTaskChanged }: { client: AxiosInstance; path: string; onTaskChanged: () => void }) {
  const [cursor, setCursor] = useState<number>()
  const { outcome, retry } = useTaskRequest<SubmissionPage>(client, `${path}/submissions?limit=10${cursor ? '&cursor=' + cursor : ''}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const pending = useRef(false)
  async function create() {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    try { await client.post(path + '/submissions', { body: '' }); setNotice('Draft created.'); setCursor(undefined); retry() }
    catch (caught) { setError(message(caught)) }
    finally { pending.current = false; setBusy(false) }
  }
  return <section className="task-submissions" aria-labelledby="task-submissions-heading">
    <div className="project-heading"><h2 id="task-submissions-heading">Work submissions</h2><button type="button" onClick={retry}>Refresh submissions</button></div>
    <p>The current assignee submits results. The project owner reviews them before the task is completed.</p>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!outcome ? <p role="status">Loading submissions…</p> : 'errorStatus' in outcome ? <div><p role="alert">Submissions are unavailable.</p><button type="button" onClick={retry}>Retry submissions</button></div> : <>
      {outcome.data.canCreateDraft && <button type="button" className="project-primary" disabled={busy} onClick={() => void create()}>{busy ? 'Creating…' : 'New submission'}</button>}
      {!outcome.data.items.length && <p>No submissions yet.</p>}
      <ol className="task-submission-list">{outcome.data.items.map(item => <li key={item.id} data-submission-id={item.id}>
        <h3>Submission #{item.version} <span className="project-task-badge">{item.status === 'DRAFT' && !item.canEdit ? 'Read-only private draft' : statusLabels[item.status]}</span></h3>
        <p>{item.author?.fullName ?? 'Former user'} · <time dateTime={item.submittedAt ?? item.createdAt}>{dates.format(new Date(item.submittedAt ?? item.createdAt))}</time></p>
        {item.canEdit ? <DraftSubmission key={item.updatedAt} item={item} client={client} path={`${path}/submissions/${item.id}`} onSaved={() => { setNotice('Draft saved.'); retry() }} onSubmitted={onTaskChanged} /> : <>
          <p className="task-comment-text">{item.body || 'No text provided.'}</p>
          <TaskAttachments client={client} path={`${path}/submissions/${item.id}`} title={`Files for submission #${item.version}`} />
        </>}
        {item.reviewNote && <p className="task-comment-text"><strong>{item.reviewer?.fullName ?? 'Review'}:</strong> {item.reviewNote}</p>}
        {item.reviewedAt && <p>Reviewed <time dateTime={item.reviewedAt}>{dates.format(new Date(item.reviewedAt))}</time></p>}
        {outcome.data.canReview && item.status === 'SUBMITTED' && <SubmissionReview client={client} path={`${path}/submissions/${item.id}`} onReviewed={onTaskChanged} />}
      </li>)}</ol>
      <div className="task-create-actions">
        {cursor && <button type="button" onClick={() => setCursor(undefined)}>Latest submissions</button>}
        {outcome.data.nextCursor && <button type="button" onClick={() => setCursor(outcome.data.nextCursor ?? undefined)}>Older submissions</button>}
      </div>
    </>}
  </section>
}
