import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDays, localDayKey, shiftCalendar } from '../../client/src/features/tasks/calendarDates.js';

test('calendar month covers leap day and adjacent weeks beginning on Monday', () => {
  const days = calendarDays(new Date(2028, 1, 29), 'month');
  assert.equal(days.length, 42);
  assert.equal(days[0].getDay(), 1);
  assert.equal(localDayKey(days[0]), '2028-01-31');
  assert(days.some(date => localDayKey(date) === '2028-02-29'));
  assert.equal(new Set(days.map(localDayKey)).size, 42);
});

test('week crosses year boundaries and month navigation avoids day 31 overflow', () => {
  const days = calendarDays(new Date(2027, 0, 3), 'week');
  assert.equal(localDayKey(days[0]), '2026-12-28');
  assert.equal(localDayKey(days[6]), '2027-01-03');
  assert.equal(localDayKey(shiftCalendar(new Date(2027, 0, 31), 'month', 1)), '2027-02-01');
  assert.equal(localDayKey(shiftCalendar(new Date(2027, 0, 3), 'week', -1)), '2026-12-27');
});

test('calendar groups dates using local components rather than UTC date strings', () => {
  const before = process.env.TZ;
  process.env.TZ = 'Asia/Ho_Chi_Minh';
  try {
    assert.equal(localDayKey(new Date('2030-01-01T18:30:00Z')), '2030-01-02');
  } finally { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; }
});
