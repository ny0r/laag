import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('the isolated Supabase browser mock is valid JavaScript', async () => {
  const journey = await readFile(new URL('./journey.mock.spec.js', import.meta.url), 'utf8');
  const startMarker = 'const mockSdk = [';
  const endMarker = '].join("\\n");';
  const start = journey.indexOf(startMarker);
  const end = journey.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, 'mockSdk array should be present');

  const sourceLines = journey.slice(start + startMarker.length, end).trim().split(/\\r?\\n/);
  const strings = sourceLines.map((line, index) => {
    const value = line.trim().replace(/,$/, '');
    assert.ok(value.startsWith('"') && value.endsWith('"'), `Mock SDK line ${index + 1} must be a quoted string`);
    return JSON.parse(value);
  });

  const source = strings.join('\\n');
  assert.match(source, /window\\.supabase = \\{ createClient/);
  assert.match(source, /create_expense_with_equal_splits|delete_trip/);
  assert.doesNotThrow(() => new Script(source), 'mock SDK must compile before Playwright injects it');
});
