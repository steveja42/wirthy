// Role: Background — limits on the privileged cross-origin fetch
// Description: The background fetches URLs a page names (image inlining, video
//              frames) with the user's host permission. These checks stop a public
//              page from pointing that fetch at the user's own machine or network,
//              and from getting non-image bytes back.
// Access: fetch Response streams

/** A loopback, link-local or private-network host, judged from the name alone. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')
    || host.endsWith('.internal') || host.endsWith('.lan') || host.endsWith('.home.arpa')) return true;
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (host.includes(':')) {
    // IPv6 literal: loopback, unspecified, unique-local, link-local, or v4-mapped.
    if (host === '::1' || host === '::') return true;
    if (/^f[cd]/.test(host) || /^fe[89ab]/.test(host)) return true;
    const mapped = host.match(/^::ffff:(.+)$/);
    if (mapped) return mapped[1].includes('.') ? isPrivateHost(mapped[1]) : true;
  }
  return false;
}

function hostOf(url: string | undefined): string | null {
  try { return url ? new URL(url).hostname : null; } catch { return null; }
}

/**
 * May a page at `pageUrl` have the background fetch `targetUrl`? Only http(s),
 * and a private address only for a page that is itself on one (local dev, tests).
 */
export function isFetchAllowed(targetUrl: string, pageUrl: string | undefined): boolean {
  if (!/^https?:\/\//i.test(targetUrl)) return false;
  const target = hostOf(targetUrl);
  if (!target) return false;
  if (!isPrivateHost(target)) return true;
  const page = hostOf(pageUrl);
  return page !== null && isPrivateHost(page);
}

/** Image type from the leading bytes, for servers that mislabel their images. */
export function sniffImageType(bytes: Uint8Array): string | null {
  const at = (i: number, ...sig: number[]) => sig.every((v, k) => bytes[i + k] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  if (at(4, 0x66, 0x74, 0x79, 0x70) && at(8, 0x61, 0x76, 0x69)) return 'image/avif';
  if (at(0, 0x42, 0x4d)) return 'image/bmp';
  if (at(0, 0x00, 0x00, 0x01, 0x00)) return 'image/x-icon';
  return null;
}

/** Read a response body, giving up as soon as it passes `maxBytes`. Null = too large. */
export async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array | null> {
  const reader = res.body?.getReader();
  if (!reader) {
    const all = new Uint8Array(await res.arrayBuffer());
    return all.byteLength > maxBytes ? null : all;
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => { /* already closed */ });
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; }
  return out;
}
