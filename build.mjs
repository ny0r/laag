import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { darkTheme } from './scripts/dark-theme.mjs';

const sourcePath = new URL('./index.html', import.meta.url);
const outputPath = new URL('./dist/index.html', import.meta.url);
const html = await readFile(sourcePath, 'utf8');

if (!/^<!doctype html>/i.test(html.trimStart())) {
  throw new Error('index.html must be a complete HTML document.');
}

await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(outputPath, html.replace('</head>', () => `<style id="darkTheme">${darkTheme(html)}</style>\n</head>`));
await copyFile(new URL('./privacy.html', import.meta.url), new URL('./dist/privacy.html', import.meta.url));
await copyFile(new URL('./manifest.webmanifest', import.meta.url), new URL('./dist/manifest.webmanifest', import.meta.url));
await cp(new URL('./icons/', import.meta.url), new URL('./dist/icons/', import.meta.url), { recursive: true });
console.log(`Laag website built from readable source: ${Buffer.byteLength(html)} bytes`);
