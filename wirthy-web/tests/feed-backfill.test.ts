// The backfill walk pages each relay on its own cursor. With one shared cursor
// (the oldest event ANY relay returned) a sparse relay dragged the cursor far
// back and everything a denser relay held above it was never requested.

import { describe, it, expect, vi } from 'vitest';
import type { Event, Filter } from 'nostr-tools';
import { TEST_CAST_PUBKEY } from '@/lib/nostr/test-cast-author';

const REAL = 'b'.repeat(64);
const store: Record<string, Event[]> = {};
const requests: { url: string; until?: number }[] = [];

function ev(id: string, created_at: number, pubkey = REAL): Event {
  return { id, pubkey, created_at, kind: 1, tags: [['t', 'wirthy']], content: '', sig: '' };
}

vi.mock('nostr-tools', async (original) => ({
  ...(await original<typeof import('nostr-tools')>()),
  SimplePool: class {
    subscribeMany(urls: string[], filter: Filter, params: { onevent: (e: Event) => void; oneose: () => void }) {
      const url = urls[0];
      requests.push({ url, until: filter.until });
      const page = (store[url] ?? [])
        .filter((e) => filter.until === undefined || e.created_at <= filter.until)
        .sort((a, b) => b.created_at - a.created_at)
        .slice(0, filter.limit ?? Infinity);
      queueMicrotask(() => { page.forEach(params.onevent); params.oneose(); });
      return { close: () => {} };
    }
    destroy() {}
  },
}));

vi.mock('@/lib/constants', async (original) => ({
  ...(await original<typeof import('@/lib/constants')>()),
  getActiveRelays: () => ['wss://sparse', 'wss://dense', 'wss://dead'],
  getShowTestCasts: () => false,
}));

import { subscribeFeed } from '@/lib/nostr/feed';

describe('subscribeFeed backfill', () => {
  it('keeps paging a dense relay from its own position', async () => {
    // Sparse: 10 real casts spread far back in time.
    store['wss://sparse'] = Array.from({ length: 10 }, (_, i) => ev(`s${i}`, 2000 - i * 200));
    // Dense: its newest 50 are all test casts, with real casts just below them.
    store['wss://dense'] = [
      ...Array.from({ length: 50 }, (_, i) => ev(`t${i}`, 2000 - i, TEST_CAST_PUBKEY)),
      ...Array.from({ length: 5 }, (_, i) => ev(`d${i}`, 1900 - i)),
    ];

    const seen: string[] = [];
    const done = new Promise<void>((resolve) => {
      subscribeFeed((e) => seen.push(e.id), resolve);
    });
    await done;

    // The shared cursor would have jumped to the sparse relay's oldest (200) and
    // never asked the dense relay for 1900..1896.
    expect(seen).toEqual(expect.arrayContaining(['d0', 'd1', 'd2', 'd3', 'd4']));
    expect(seen).toEqual(expect.arrayContaining(['s0', 's9']));
    expect(seen.some((id) => id.startsWith('t'))).toBe(false);
    // The dense relay's second page starts just below ITS first page.
    expect(requests.filter((r) => r.url === 'wss://dense')[1]?.until).toBe(1950);
    // An unreachable relay answers nothing and is not asked again.
    expect(requests.filter((r) => r.url === 'wss://dead')).toHaveLength(1);
  });
});
