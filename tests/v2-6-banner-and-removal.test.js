import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [app, sql] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261226110450_v2_6_trip_cover.sql', import.meta.url), 'utf8')
]);

test('a trip banner is a built-in scene or a file in that trip folder', () => {
  assert.match(sql, /\^preset:\[a-z\]\{1,20\}\$/);
  assert.match(sql, /starts_with\(cover, id::text \|\| '\/cover\/'\)/);
});

test('the app asks inside the page and offers removal for expenses and polls', () => {
  assert.doesNotMatch(app, /\b(?:window\.)?(?:confirm|alert|prompt)\(/);
  assert.ok(app.includes('data-delete-expense'));
  assert.ok(app.includes('data-delete-poll'));
});
