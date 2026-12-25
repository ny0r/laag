import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [app, sql] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261225064252_v2_5_expense_receipts.sql', import.meta.url), 'utf8')
]);

test('a receipt path must stay inside its own trip folder', () => {
  assert.match(sql, /starts_with\(receipt_path, trip_id::text \|\| '\/receipts\/'\)/);
  assert.ok(app.includes("tripId+'/receipts/'"));
});

test('a failed receipt upload does not invite a duplicate expense', () => {
  assert.ok(app.includes('Expense saved, but the receipt did not upload.'));
});
