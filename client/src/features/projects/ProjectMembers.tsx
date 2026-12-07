import { useCallback, useState, type FormEvent } from 'react'
import { messageFor, read, type Project, type ProjectRequest } from './projectApi'
import { useProjectData } from './useProjectData'

type Member = { userId: number; fullName: string; email: string; isOwner: boolean }

export function ProjectMembers({ request, project }: { request: ProjectRequest; project: Project }) {
  const endpoint = '/projects/' + project.id + '/members'
  const load = useCallback((signal: AbortSignal) => read<Member[]>(request, endpoint, signal), [request, endpoint])
  const result = useProjectData(load)
  const [email, setEmail] = useState('')
  const [removing, setRemoving] = useState<Member | null>(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function save(action: () => Promise<unknown>, onSuccess: () => void, confirmation: string) {
    if (pending) return
    setPending(true)
    setError('')
    setNotice('')
    try {
      await action()
      onSuccess()
      result.refresh()
      setNotice(confirmation)
    } catch (failure) {
      setError(messageFor(failure))
    } finally {
      setPending(false)
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save(() => request({ method: 'POST', url: endpoint, data: { email: email.trim() } }), () => setEmail(''), 'Member added.')
  }

  return <section className="project-panel project-member-panel" aria-labelledby="project-members-title">
    <div className="project-heading">
      <h2 id="project-members-title">Members</h2>
      {result.data && <span className="project-meta">{result.data.length} {result.data.length === 1 ? 'member' : 'members'}</span>}
    </div>
    {project.isOwner && (
      <form className="project-member-form" onSubmit={add}>
        <label>Account email<input type="email" required maxLength={254} autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <button className="project-primary" disabled={pending}>Add member</button>
      </form>
    )}
    {notice && <p className="project-notice" role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {result.pending && <p role="status">Loading members…</p>}
    {result.error && <div role="alert"><p>{result.error}</p><button className="project-secondary" onClick={result.refresh}>Retry</button></div>}
    {result.data?.length === 0 && <p>No members to display.</p>}
    <ul className="project-member-list">
      {result.data?.map((member) => (
        <li key={member.userId}>
          <div><strong>{member.fullName}</strong><p className="project-meta">{member.email}</p></div>
          <span className="project-meta">{member.isOwner ? 'Owner' : 'Member'}</span>
          {project.isOwner && !member.isOwner && <button
            className="project-secondary" disabled={pending}
            aria-label={'Remove ' + member.fullName} onClick={() => setRemoving(member)}
          >Remove</button>}
        </li>
      ))}
    </ul>
    {removing && <div className="project-form" role="group" aria-label="Confirm member removal">
      <p>Remove {removing.fullName}? Their assignments in this project will be cleared.</p>
      <div className="project-actions">
        <button className="project-danger" disabled={pending} onClick={() => {
          void save(() => request({ method: 'DELETE', url: endpoint + '/' + removing.userId }), () => setRemoving(null), 'Member removed.')
        }}>Remove member</button>
        <button className="project-secondary" disabled={pending} onClick={() => setRemoving(null)}>Cancel</button>
      </div>
    </div>}
  </section>
}
