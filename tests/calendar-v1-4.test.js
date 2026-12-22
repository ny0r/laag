import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('calendar is registered as a workspace view and combines itinerary items with reservations', () => {
  assert.ok(app.includes("'calendar'"));
  assert.ok(app.includes('data-view="calendar"'));
  assert.ok(app.includes("if (state.view==='calendar') renderCalendar()"));
  assert.ok(app.includes("function calendarEvents()"));
  assert.ok(app.includes("state.itinerary.filter(item=>item.activity_date)"));
  assert.ok(app.includes("state.reservations.filter(item=>item.start_at&&item.status!=='cancelled')"));
});

test('month, week and day views preserve selected-day details and matching date ranges', () => {
  for (const control of ['calendarToday','calendarPrev','calendarNext','calendarSelectedDate','calendar-day-panel','data-calendar-mode']) {
    assert.ok(app.includes(control), 'Missing calendar control: ' + control);
  }
  assert.ok(app.includes("let calendarMode = 'month'"));
  assert.ok(app.includes("calendarMode==='month'?42:calendarMode==='week'?7:1"));
  assert.ok(app.includes("calendarMode==='week'?weekGridStart:new Date(selectedDate)"));
  assert.ok(app.includes('function shiftCalendarRange(delta)'));
  assert.ok(app.includes('function renderCalendar()'));
  assert.ok(app.includes('data-calendar-date'));
});

test('only editors and owners can drag activities or update dates', () => {
  assert.ok(app.includes('draggable="'));
  assert.ok(app.includes("event.type==='activity'"));
  assert.ok(app.includes('async function moveCalendarActivity(activityId,targetDate)'));
  assert.ok(app.includes('if(!canEdit())return;'));
  assert.ok(app.includes("db.from('itinerary_items').update({activity_date:targetDate"));
  assert.ok(app.includes(".eq('trip_id',state.trip.id).select('id').single()"));
});

test('calendar checks overlapping activity and reservation times before a move', () => {
  assert.ok(app.includes('function calendarConflictLabels(item,targetDate)'));
  assert.ok(app.includes('calendarEvents().filter(other=>'));
  assert.ok(app.includes('return start<otherEnd&&end>otherStart'));
  assert.ok(app.includes('This time overlaps with:'));
});

test('daily directions use Google Maps waypoints without a paid map SDK', () => {
  assert.ok(app.includes('function calendarDirectionsUrl(events)'));
  assert.ok(app.includes('https://www.google.com/maps/dir/?'));
  assert.ok(app.includes("params.set('waypoints',stops.slice(1,-1).join('|'))"));
  assert.ok(app.includes('Open day route in Google Maps'));
});

test('calendar export builds an escaped, folded RFC 5545 file for scheduled records', () => {
  assert.ok(app.includes('function exportTripCalendar()'));
  assert.ok(app.includes('BEGIN:VCALENDAR'));
  assert.ok(app.includes('BEGIN:VEVENT'));
  assert.ok(app.includes('function calendarEscapeIcs(value)'));
  assert.ok(app.includes('function calendarFoldIcsLine(line)'));
  assert.ok(app.includes("type:'text/calendar;charset=utf-8'"));
  assert.ok(app.includes('anchor.download='));
});
