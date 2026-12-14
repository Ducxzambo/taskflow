import { isAxiosError, type AxiosInstance } from 'axios'
import { useId, useRef, useState, type FormEvent } from 'react'
import { useTaskRequest } from './useTaskRequest'

type Attachment = { id: number; filename: string; contentType: string; size: number; createdAt: string; uploader: { fullName: string } | null; canDelete: boolean }
const maxBytes = 5 * 1024 * 1024
const types: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' }
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

async function attachmentError(error: unknown): Promise<string> {
  if (isAxiosError(error)) {
    if (error.response?.status === 413) return 'The file is too large. Maximum size is 5 MB.'
    if (error.response?.status === 401) return 'Sign in again to access attachments.'
    if (error.response?.status === 403 || error.response?.status === 404) return 'This attachment is unavailable or your project access has changed.'
    const data = error.response?.data
    if (data instanceof Blob) {
      try { const body = JSON.parse(await data.text()); if (typeof body.message === 'string') return body.message } catch { /* Use the generic error below. */ }
    } else if (typeof data?.message === 'string') return data.message
  }
  return 'Could not complete the attachment request. Check your connection and try again.'
}

export function TaskAttachments({ client, path, title = 'Attachments', onChanged, mutationsDisabled = false, onMutationPending }: {
  client: AxiosInstance; path: string; title?: string; onChanged?: () => void;
  mutationsDisabled?: boolean; onMutationPending?: (pending: boolean) => void;
}) {
  const headingId = useId()
  const inputId = useId()
  const { outcome, retry } = useTaskRequest<{ items: Attachment[]; canUpload: boolean }>(client, path + '/attachments')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [deleting, setDeleting] = useState<number>()
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef(false)

  async function act(work: () => Promise<void>, message: string, mutatesFiles = false) {
    if (pending.current || (mutatesFiles && mutationsDisabled)) return
    pending.current = true; setBusy(true); setError(''); setSuccess('')
    if (mutatesFiles) onMutationPending?.(true)
    try { await work(); setSuccess(message) }
    catch (caught) { setError(await attachmentError(caught)) }
    finally {
      pending.current = false; setBusy(false)
      if (mutatesFiles) onMutationPending?.(false)
    }
  }

  async function upload(event: FormEvent) {
    event.preventDefault()
    if (!file) return
    const contentType = types[file.name.split('.').pop()!.toLowerCase()]
    if (!contentType || !file.size || file.size > maxBytes) { setError('Choose a non-empty PNG, JPEG, WebP or PDF file up to 5 MB.'); return }
    await act(async () => {
      await client.post(path + '/attachments', file, { params: { filename: file.name }, headers: { 'Content-Type': contentType }, timeout: 60_000 })
      setFile(null); if (input.current) input.current.value = ''; retry()
      onChanged?.()
    }, 'Attachment uploaded.', true)
  }

  async function download(item: Attachment) {
    await act(async () => {
      const response = await client.get<Blob>(`${path}/attachments/${item.id}`, { responseType: 'blob', timeout: 60_000 })
      const url = URL.createObjectURL(response.data)
      const anchor = document.createElement('a')
      anchor.href = url; anchor.download = item.filename; document.body.append(anchor); anchor.click(); anchor.remove()
      // Allow the browser to start reading the object URL before releasing it.
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    }, `Download started: ${item.filename}`)
  }

  return <section className="task-attachments" aria-labelledby={headingId}>
    <div className="project-heading"><h3 id={headingId}>{title}</h3><button type="button" disabled={busy} onClick={retry}>Refresh attachments</button></div>
    <p>PNG, JPEG, WebP or PDF · up to 5 MB each · 10 files per section</p>
    {outcome && 'data' in outcome && outcome.data.canUpload && <form className="task-attachment-form" onSubmit={event => void upload(event)}>
      <label htmlFor={inputId}>Attach a document or image</label>
      <input id={inputId} data-attachment-file ref={input} type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" disabled={busy || mutationsDisabled} onChange={event => { setFile(event.target.files?.[0] ?? null); setError(''); setSuccess('') }} />
      <button className="project-primary" disabled={busy || mutationsDisabled || !file || !outcome || 'errorStatus' in outcome || outcome.data.items.length >= 10}>{busy ? 'Working…' : 'Upload attachment'}</button>
    </form>}
    {error && <p role="alert">{error}</p>}{success && <p role="status">{success}</p>}
    {!outcome ? <p role="status">Loading attachments…</p> : 'errorStatus' in outcome
      ? <div><p role="alert">Attachments are unavailable.</p><button type="button" onClick={retry}>Retry attachments</button></div>
      : <>
        {!outcome.data.items.length && <p>No attachments yet.</p>}
        {outcome.data.items.length >= 10 && <p role="status">Attachment limit reached. Delete a file to upload another.</p>}
        <ul className="task-feed">{outcome.data.items.map(item => <li key={item.id}>
          <strong className="task-attachment-name">{item.filename}</strong>
          <div className="task-feed-meta"><span>{(item.size / 1024).toFixed(1)} KB</span><span>{item.uploader?.fullName ?? 'Former user'}</span><time dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time></div>
          <div className="task-create-actions">
            <button type="button" disabled={busy} onClick={() => void download(item)}>Download {item.filename}</button>
            {item.canDelete && <button type="button" className="project-danger" disabled={busy || mutationsDisabled} onClick={() => setDeleting(item.id)}>Delete attachment</button>}
          </div>
          {deleting === item.id && <div role="group" aria-label="Confirm attachment deletion"><p>Delete “{item.filename}”?</p>
            <button type="button" className="project-danger" disabled={busy || mutationsDisabled} onClick={() => void act(async () => { await client.delete(`${path}/attachments/${item.id}`); setDeleting(undefined); retry(); onChanged?.() }, 'Attachment deleted.', true)}>Confirm delete attachment</button>
            <button type="button" disabled={busy} onClick={() => setDeleting(undefined)}>Cancel</button>
          </div>}
        </li>)}</ul>
      </>}
  </section>
}
