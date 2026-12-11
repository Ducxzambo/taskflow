import { useRef, useState, type FormEvent } from 'react'
import type { AxiosInstance } from 'axios'
import { useAuth } from '../auth/authContext'
import { useTaskRequest } from './useTaskRequest'

type Comment = { id: number; body: string; authorId: number | null; author: { fullName: string } | null; createdAt: string; editedAt: string | null }
type Feed<Item> = { items: Item[]; nextCursor: number | null }
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

export function TaskDiscussion({ client, path, onChanged }: { client: AxiosInstance; path: string; onChanged?: () => void }) {
  const { session } = useAuth()
  const [cursor, setCursor] = useState<number>()
  const comments = useTaskRequest<Feed<Comment>>(client, `${path}/comments?limit=10${cursor ? `&cursor=${cursor}` : ''}`)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<number>()
  const [deleting, setDeleting] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const textarea = useRef<HTMLTextAreaElement>(null)
  const pending = useRef(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (pending.current || !draft.trim()) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await client.request({ url: `${path}/comments${editing ? `/${editing}` : ''}`, method: editing ? 'PATCH' : 'POST', data: { body: draft.trim() } })
      setDraft('')
      setEditing(undefined)
      setCursor(undefined)
      comments.retry()
      onChanged?.()
    } catch { setError('Could not save the comment. Check your project access and try again.') }
    finally { pending.current = false; setBusy(false) }
  }

  async function remove(id: number) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await client.delete(`${path}/comments/${id}`)
      setDeleting(undefined)
      if (editing === id) { setEditing(undefined); setDraft('') }
      comments.retry()
      onChanged?.()
    } catch { setError('Could not delete the comment. Check your project access and try again.') }
    finally { pending.current = false; setBusy(false) }
  }

  return <div className="task-collaboration">
    <section aria-labelledby="task-comments-heading">
      <h2 id="task-comments-heading">Comments</h2>
      <form onSubmit={event => void save(event)} className="task-comment-form">
        <label htmlFor="task-comment-body">{editing ? 'Edit your comment' : 'Write a comment'}</label>
        <textarea id="task-comment-body" ref={textarea} required maxLength={2000} rows={3} value={draft} disabled={busy} onChange={event => setDraft(event.target.value)} />
        <div className="task-create-actions">
          <button className="project-primary" disabled={busy || !draft.trim()}>{busy ? 'Saving…' : editing ? 'Save comment' : 'Post comment'}</button>
          {editing && <button type="button" disabled={busy} onClick={() => { setEditing(undefined); setDraft('') }}>Cancel edit</button>}
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      {!comments.outcome ? <p role="status">Loading comments…</p> : 'errorStatus' in comments.outcome
        ? <div><p role="alert">Comments are unavailable.</p><button onClick={comments.retry}>Retry comments</button></div>
        : <>
          {!comments.outcome.data.items.length && <p>No comments yet.</p>}
          <ul className="task-feed">{comments.outcome.data.items.map(comment => <li key={comment.id}>
            <div className="task-feed-meta"><strong>{comment.author?.fullName ?? 'Former user'}</strong><time dateTime={comment.createdAt}>{dateFormat.format(new Date(comment.createdAt))}</time>{comment.editedAt && <span>Edited</span>}</div>
            <p className="task-comment-text">{comment.body}</p>
            {session.status === 'signedIn' && comment.authorId === session.user.id && <div className="task-create-actions">
              <button disabled={busy} onClick={() => { setEditing(comment.id); setDraft(comment.body); textarea.current?.focus() }}>Edit comment</button>
              <button disabled={busy} className="project-danger" onClick={() => setDeleting(comment.id)}>Delete comment</button>
            </div>}
            {deleting === comment.id && <div role="group" aria-label="Confirm comment deletion"><p>Delete this comment?</p><button className="project-danger" disabled={busy} onClick={() => void remove(comment.id)}>Confirm delete comment</button><button disabled={busy} onClick={() => setDeleting(undefined)}>Cancel</button></div>}
          </li>)}</ul>
          <div className="task-create-actions">{cursor && <button onClick={() => setCursor(undefined)}>Latest comments</button>}{comments.outcome.data.nextCursor && <button onClick={() => setCursor(comments.outcome && 'data' in comments.outcome ? comments.outcome.data.nextCursor ?? undefined : undefined)}>Older comments</button>}</div>
        </>}
    </section>
  </div>
}
