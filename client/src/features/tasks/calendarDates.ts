export function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function calendarDays(anchor: Date, mode: 'month' | 'week'): Date[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), mode === 'month' ? 1 : anchor.getDate())
  first.setDate(first.getDate() - (first.getDay() + 6) % 7)
  return Array.from({ length: mode === 'month' ? 42 : 7 }, (_, offset) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + offset))
}

export function shiftCalendar(anchor: Date, mode: 'month' | 'week', direction: number): Date {
  return mode === 'month'
    ? new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1)
    : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + direction * 7)
}
