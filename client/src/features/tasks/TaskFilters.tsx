import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'

export function TaskFilters() {
  const [params, setParams] = useSearchParams()
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = new URLSearchParams()
    new FormData(event.currentTarget).forEach((value, key) => { if (value) next.set(key, String(value)) })
    setParams(next)
  }
  return <form key={params.toString()} className="task-filters" onSubmit={apply} aria-label="Task filters">
    <label>Search title<input name="search" maxLength={150} defaultValue={params.get('search') ?? ''} /></label>
    <label>Status<select name="status" defaultValue={params.get('status') ?? ''}>
      <option value="">All statuses</option><option value="TODO">To do</option><option value="IN_PROGRESS">In progress</option><option value="IN_REVIEW">Awaiting review</option><option value="DONE">Done</option>
    </select></label>
    <label>Priority<select name="priority" defaultValue={params.get('priority') ?? ''}>
      <option value="">All priorities</option><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
    </select></label>
    <label>Assignee ID or unassigned<input name="assigneeId" pattern="[1-9][0-9]*|unassigned" defaultValue={params.get('assigneeId') ?? ''} /></label>
    <label>Sort<select name="sort" defaultValue={params.get('sort') ?? 'id'}>
      <option value="id">Task ID</option><option value="deadline">Deadline</option><option value="createdAt">Created date</option>
    </select></label>
    <label>Order<select name="direction" defaultValue={params.get('direction') ?? 'asc'}><option value="asc">Ascending</option><option value="desc">Descending</option></select></label>
    <button type="submit">Apply filters</button><button type="button" onClick={() => setParams({})}>Clear filters</button>
  </form>
}
