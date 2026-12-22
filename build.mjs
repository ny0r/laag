import { brotliDecompressSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const compressed = await readFile(new URL('./index.html.br', import.meta.url));
const html = brotliDecompressSync(compressed);
await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/index.html', import.meta.url), html);
console.log(`Laag website built: ${html.length.toLocaleString()} bytes`);
