import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { type ProjectTask, projectTasksPath } from './projectTasksApi'
import { TaskDeadline, TaskPriority, TaskStatus } from './ProjectTaskFields'
import { calendarDays, localDayKey, shiftCalendar } from './calendarDates'

type CalendarTask = ProjectTask & { projectId?: number; project?: { name: string } }
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' })
const monthDate = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long' })
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export function DeadlineCalendar({ tasks, projectId }: { tasks: CalendarTask[]; projectId?: string }) {
  const [selected, setSelected] = useState(() => new Date())
  const [mode, setMode] = useState<'month' | 'week'>('month')
  const headingId = useId()
  const dateId = useId()
  const days = calendarDays(selected, mode)
  const selectedKey = localDayKey(selected)
  const todayKey = localDayKey(new Date())
  const byDay = useMemo(() => {
    const grouped = new Map<string, CalendarTask[]>()
    for (const task of tasks) {
      if (!task.deadline) continue
      const key = localDayKey(new Date(task.deadline))
      const group = grouped.get(key) ?? []
      group.push(task)
      grouped.set(key, group)
    }
    for (const group of grouped.values()) group.sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime() || a.id - b.id)
    return grouped
  }, [tasks])
  const due = byDay.get(selectedKey) ?? []

  return <section className="deadline-calendar" aria-label="Deadline calendar">
    <div className="deadline-calendar-toolbar">
      <div className="task-create-actions" role="group" aria-label="Calendar period">
        <button type="button" aria-pressed={mode === 'month'} onClick={() => setMode('month')}>Month</button>
        <button type="button" aria-pressed={mode === 'week'} onClick={() => setMode('week')}>Week</button>
      </div>
      <div className="task-create-actions">
        <button type="button" aria-label={`Previous ${mode}`} onClick={() => setSelected(shiftCalendar(selected, mode, -1))}>Previous</button>
        <button type="button" onClick={() => setSelected(new Date())}>Today</button>
        <button type="button" aria-label={`Next ${mode}`} onClick={() => setSelected(shiftCalendar(selected, mode, 1))}>Next</button>
      </div>
      <label htmlFor={dateId}>Go to date <input id={dateId} type="date" value={selectedKey} onChange={event => {
        if (event.target.value) { const [year, month, day] = event.target.value.split('-').map(Number); setSelected(new Date(year, month - 1, day)) }
      }} /></label>
    </div>
    <h2 id={headingId} aria-live="polite">{mode === 'month' ? monthDate.format(selected) : `${shortDate.format(days[0])} – ${shortDate.format(days[6])}`}</h2>
    <p className="deadline-calendar-hint">Select a day to see tasks due. Times use your browser's time zone. Current filters apply.</p>
    <div className="deadline-calendar-grid" role="group" aria-labelledby={headingId}>
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span className="deadline-calendar-weekday" key={day}>{day}</span>)}
      {days.map(day => {
        const key = localDayKey(day)
        const count = byDay.get(key)?.length ?? 0
        return <button key={key} type="button" className={`deadline-calendar-day${mode === 'month' && day.getMonth() !== selected.getMonth() ? ' deadline-calendar-day--outside' : ''}`}
          data-day={key} aria-label={`${fullDate.format(day)}, ${count} ${count === 1 ? 'task' : 'tasks'} due`}
          aria-pressed={key === selectedKey} aria-current={key === todayKey ? 'date' : undefined} onClick={() => setSelected(day)}>
          <time dateTime={key}>{day.getDate()}</time>{count > 0 && <span className="deadline-calendar-count">{count}<span className="calendar-desktop-label"> due</span></span>}
        </button>
      })}
    </div>
    <section className="deadline-calendar-agenda" aria-label="Tasks due on selected date" aria-live="polite">
      <h3>{fullDate.format(selected)}</h3>
      {!due.length ? <p>No tasks due on this date.</p> : <ul className="my-tasks">{due.map(task => <li key={task.id}>
        <Link to={projectTasksPath(projectId ?? String(task.projectId), task.id)}>{task.title}</Link>
        {task.project && <p>{task.project.name}</p>}
        <TaskStatus status={task.status} /> <TaskPriority priority={task.priority} /> <TaskDeadline deadline={task.deadline} />
      </li>)}</ul>}
    </section>
    <p className="deadline-calendar-hint">{tasks.filter(task => !task.deadline).length} tasks without a deadline are not shown on the calendar.</p>
  </section>
}
