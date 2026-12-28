import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { contentSecurityPolicy } from '../scripts/csp.mjs';

const app = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const hosting = fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8');

test('only known scripts may run', () => {
  const policy = contentSecurityPolicy(app);
  const scripts = policy.split('; ').find(rule => rule.startsWith('script-src'));
  assert.doesNotMatch(scripts, /unsafe-inline|unsafe-eval/);
  assert.equal(scripts.match(/'sha256-/g).length, 2);
  assert.match(policy, /object-src 'none'/);
});

test('other sites cannot frame the app', () => {
  assert.match(hosting, /frame-ancestors 'none'/);
});

test('reservation status is escaped before it reaches the page', () => {
  assert.match(app, /class="status \$\{esc\(r\.status\)\}"/);
});
