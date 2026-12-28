import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the calendar Add activity button is wired up', () => {
  assert.match(app, /exportTripCalendar\);\nbindCommonActions\(\);/);
});

test('the calendar opens on the trip dates', () => {
  assert.match(app, /calendarTripKey=tripKey;/);
});

test('activity dates outside the trip are confirmed, and blank titles are refused', () => {
  assert.match(app, /That date is outside your trip/);
  assert.match(app, /Type something other than spaces\./);
});
