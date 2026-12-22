import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../dist/index.html', import.meta.url));
const host = '127.0.0.1';
const port = Number(process.env.PORT || 4173);

const server = createServer((request, response) => {
  if (request.method !== 'GET' || !['/', '/index.html'].includes(new URL(request.url || '/', `http://${host}:${port}`).pathname)) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }

  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
  });
  response.end(html);
});

server.listen(port, host, () => {
  console.log(`Laag test server listening on http://${host}:${port}`);
});
