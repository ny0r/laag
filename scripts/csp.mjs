// Content Security Policy built from the finished page: only these scripts and hosts may run or be contacted.
import { createHash } from 'node:crypto';

export function contentSecurityPolicy(html) {
  const supabase = html.match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0];
  // Scripts written into the page are allowed by fingerprint, so injected ones are refused.
  const hashes = [...html.split('</head>')[0].matchAll(/<script>([\s\S]*?)<\/script>/g),
    ...html.slice(html.indexOf('<body')).matchAll(/<script>([\s\S]*)<\/script>/g)]
    .map(match => `'sha256-${createHash('sha256').update(match[1]).digest('base64')}'`);
  return [
    "default-src 'self'",
    `script-src https://cdn.jsdelivr.net/npm/@supabase/ ${hashes.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    `img-src 'self' data: blob: ${supabase} https://images.unsplash.com`,
    `connect-src 'self' blob: ${supabase} ${supabase.replace('https:', 'wss:')}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'"
  ].join('; ');
}
