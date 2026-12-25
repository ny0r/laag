import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const sourcePath = new URL('./index.html', import.meta.url);
const outputPath = new URL('./dist/index.html', import.meta.url);
const html = await readFile(sourcePath, 'utf8');

if (!/^<!doctype html>/i.test(html.trimStart())) {
  throw new Error('index.html must be a complete HTML document.');
}

await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(outputPath, html);
await copyFile(new URL('./privacy.html', import.meta.url), new URL('./dist/privacy.html', import.meta.url));
console.log(`Laag website built from readable source: ${Buffer.byteLength(html)} bytes`);
