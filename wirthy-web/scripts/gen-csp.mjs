// Writes out/_headers with the site's Content-Security-Policy. Runs after
// `next build`: the static export carries inline bootstrap scripts whose
// contents change per build, so the policy lists the SHA-256 of each one
// instead of allowing every inline script. See CLAUDE.md → Content-Security-Policy.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return htmlFiles(path);
    return e.name.endsWith('.html') ? [path] : [];
  });
}

// Inline scripts the browser would EXECUTE: no src, and a JavaScript type.
const INLINE_SCRIPT_RE = /<script(?![^>]*\ssrc\s*=)([^>]*)>([\s\S]*?)<\/script>/gi;
const DATA_TYPE_RE = /\stype\s*=\s*["']?(?!text\/javascript|module)[^"'\s>]+/i;

const hashes = new Set();
const files = htmlFiles(OUT);
for (const file of files) {
  for (const [, attrs, body] of readFileSync(file, 'utf8').matchAll(INLINE_SCRIPT_RE)) {
    if (DATA_TYPE_RE.test(attrs) || !body) continue;
    hashes.add(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`);
  }
}

const policy = [
  "default-src 'self'",
  // Turnstile is the feedback form's bot check; PayPal draws the donate button.
  `script-src 'self' ${[...hashes].sort().join(' ')} https://challenges.cloudflare.com https://www.paypalobjects.com`,
  // Clip bodies and React both use inline style attributes.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  // Clips and casts show images and media from any site.
  "img-src * data: blob:",
  "media-src * data: blob:",
  // Click-to-play video embeds, and Turnstile's frame.
  "frame-src https:",
  // Relays (any the user adds), NIP-05 lookups, and the local dev relay.
  "connect-src 'self' https: wss: ws://localhost:* ws://127.0.0.1:*",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://www.paypal.com",
  "frame-ancestors 'self'",
].join('; ');

writeFileSync(join(OUT, '_headers'), `/*\n  Content-Security-Policy: ${policy}\n  X-Content-Type-Options: nosniff\n`);
console.log(`[gen-csp] ${hashes.size} inline script hash(es) from ${files.length} page(s); policy is ${policy.length} bytes`);
