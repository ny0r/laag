import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { darkTheme } from '../scripts/dark-theme.mjs';

const app = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the theme is chosen with the header switch only', () => {
  assert.doesNotMatch(app, /data-theme-option|class="theme-choice"/);
  assert.match(app, /saved\(\) === 'dark' \? 'dark' : 'light'/);
});

test('the profile photo can be moved and zoomed before saving', () => {
  assert.match(app, /id="photoCanvas"/);
  assert.match(app, /id="photoZoom" type="range"/);
});

test('the dark theme is built from the light styles', () => {
  const css = darkTheme('<style>.card{background:#fff;color:#1d1d1f}.pick{background:#fff url("a.svg") no-repeat}.on{color:#fff;background:#287a58}</style></head>');
  assert.match(css, /\.card\{background:hsla\(0,0%,11\.5%,1\);color:hsla\([^)]*91%,1\)\}/);
  assert.match(css, /\.pick\{background:hsla\(0,0%,11\.5%,1\) url\("a\.svg"\) no-repeat\}/);
  assert.match(css, /\.on\{color:#fff;background:#287a58\}/);
});

test('light mode tells the browser to draw its own controls light', () => {
  assert.match(app, /<meta name="color-scheme" content="light">/);
});

test('the header has a theme switch and the logo opens the Overview', () => {
  assert.match(app, /id="themeToggle"[^>]*role="switch"/);
  assert.match(app, /\$\('brandHome'\)\.addEventListener\('click',\(\)=>navigate\('overview'\)\)/);
});
