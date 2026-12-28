import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the open tab is kept in the address', () => {
  assert.match(app, /function syncViewHistory\(\)/);
  assert.match(app, /addEventListener\('popstate'/);
});

test('closing a changed form asks first', () => {
  assert.match(app, /Discard your changes\?/);
});

test('field problems are shown inside the site', () => {
  assert.match(app, /addEventListener\('invalid'/);
});
