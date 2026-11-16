// Nostr relay subscription for the public Cast feed.
// Subscribes to kind:1 notes AND kind:30023 long-form articles tagged #wirthy
// across the default relay set. Returns a cleanup function that closes the
// subscription and pool on unmount.

import { SimplePool, type Event, type Filter } from 'nostr-tools';
import { getActiveRelays, getShowTestCasts } from '@/lib/constants';
import { TEST_CAST_PUBKEY } from '@/lib/nostr/test-cast-author';
import { LL, log } from '@/lib/logger';
import type { RelayScope } from '@/lib/feed-url';

const FEED_LIMIT = 50;

// A companion kind-1 note (summary + link) and its kind-30023 long-form are two
// EVENTS but one CLIP — useCastFeed's dedupKey() collapses them once parsed.
// The backfill walk below must count in that same unit, or a page of 50 raw
// events (~25 note/long-form pairs) satisfies FEED_LIMIT while only ~25 clips
// actually reach the feed. Mirrors dedupKey() in hooks/useCastFeed.ts on raw
// tags instead of a parsed ClipData — kept in sync by rawDedupKey.test.ts.
export function rawDedupKey(e: Event): string {
  if (e.kind === 30023) {
    const d = e.tags.find((t) => t[0] === 'd')?.[1];
    return d ? `${e.pubkey}:${d}` : e.id;
  }
  const aTag = e.tags.find((t) => t[0] === 'a')?.[1];
  const longFormId = aTag?.startsWith('30023:') ? aTag.split(':')[2] : undefined;
  return longFormId ? `${e.pubkey}:${longFormId}` : e.id;
}

// A cast's kind-1 never carries an `e` tag, so one that does is a reply that copied the
// #wirthy hashtag (exported for tests).
export function isReplyNotCast(e: Event): boolean {
  return e.kind === 1 && e.tags.some((t) => t[0] === 'e');
}

// The base REQ every feed subscription shares, narrowed by an optional relay scope
// (see relayScope in lib/feed-url.ts) so "all posts by X" isn't capped at the newest 50.
function baseFilter(scope: RelayScope): Filter {
  return {
    kinds: [1, 30023],
    '#t': ['wirthy'],
    ...(scope.authors ? { authors: scope.authors } : {}),
    ...(scope.category ? { '#l': [scope.category] } : {}),
  };
}

export function subscribeFeed(
  onEvent: (e: Event) => void,
  onEose: () => void,
  scope: RelayScope = {},
): () => void {
  const relays = [...getActiveRelays()];
  const showTestCasts = getShowTestCasts();
  log(LL.NORMAL, `[nostr] subscribeFeed connecting to ${relays.length} relay(s) (test casts ${showTestCasts ? 'shown' : 'hidden'}, scope ${JSON.stringify(scope)}):`, relays);
  const pool = new SimplePool();

  let closed = false;
  let sub: { close: () => void } | undefined;

  // A NIP-01 filter has no "author != X" — only allowlists — so hiding test casts
  // can't be done relay-side. Applying the filter AFTER a `limit: 50` REQ instead
  // (the first cut of this) undercounts: the local relay's newest 50 events can be
  // almost entirely a corpus-sweep burst (measured 2026-09-21: 242 test casts vs 258
  // real ones in the newest 500), leaving as few as 7 real casts in view. So when
  // test casts are hidden, page backwards with `until` — each REQ still asks for
  // FEED_LIMIT, but a round that comes back all-test doesn't stop the walk; it
  // continues until FEED_LIMIT real events are collected or a round returns empty
  // (genuinely nothing older left). MAX_PAGES bounds how far back a pathological
  // backlog (e.g. a much bigger future sweep) can make this walk.
  if (!showTestCasts) {
    const MAX_PAGES = 20;
    // Each relay pages on its OWN `until`. One shared cursor (the oldest event
    // any relay returned) skipped whatever a denser relay still held between its
    // own oldest event and that value.
    const cursors = relays.map((url) => ({ url, until: undefined as number | undefined, exhausted: false }));
    const delivered = new Set<string>();           // event ids already passed on
    const clipTimes = new Map<string, number>();   // dedup key -> newest created_at
    let page = 0;

    const nextPage = () => {
      page += 1;
      const active = cursors.filter((c) => !c.exhausted);
      let pending = active.length;
      const pageSubs: { close: () => void }[] = [];
      sub = { close: () => pageSubs.forEach((s) => s.close()) };

      const roundDone = () => {
        if (closed) return;
        sub?.close();
        // The feed is gap-free only down to the newest point any still-paging
        // relay has reached, so only clips at or above it count toward the quota.
        const open = cursors.filter((c) => !c.exhausted);
        const watermark = Math.max(-Infinity, ...open.map((c) => (c.until ?? -Infinity) + 1));
        let complete = 0;
        for (const t of clipTimes.values()) if (t >= watermark) complete++;
        if (complete >= FEED_LIMIT || open.length === 0 || page >= MAX_PAGES) {
          log(LL.NORMAL, `[nostr] subscribeFeed backfill done from ${relays.join(',')} (${clipTimes.size} real clip(s) after filtering test casts, ${page} page(s))`);
          onEose();
          startLiveTail();
          return;
        }
        nextPage();
      };

      for (const cursor of active) {
        const filter: Filter = {
          ...baseFilter(scope),
          limit: FEED_LIMIT,
          ...(cursor.until !== undefined ? { until: cursor.until } : {}),
        };
        let oldest: number | undefined;
        let settled = false;
        const settle = () => {
          if (settled) return;
          settled = true;
          // Nothing came back: this relay holds nothing older.
          if (oldest === undefined) cursor.exhausted = true;
          else cursor.until = oldest - 1;
          if (--pending === 0) roundDone();
        };
        pageSubs.push(pool.subscribeMany([cursor.url], filter, {
          onevent: (e) => {
            if (closed) return;
            oldest = oldest === undefined ? e.created_at : Math.min(oldest, e.created_at);
            if (delivered.has(e.id)) return;
            delivered.add(e.id);
            if (e.pubkey === TEST_CAST_PUBKEY || isReplyNotCast(e)) return;
            const key = rawDedupKey(e);
            clipTimes.set(key, Math.max(clipTimes.get(key) ?? 0, e.created_at));
            onEvent(e);
          },
          // A relay that cannot be reached also ends here, with nothing returned.
          oneose: settle,
        }));
      }
      if (active.length === 0) roundDone();
    };

    // Once the backfill walk satisfies FEED_LIMIT (or runs out of history), leave
    // one open-ended subscription running so new casts published after this point
    // still stream in live — mirrors the single always-open subscribeMany below.
    const startLiveTail = () => {
      if (closed) return;
      // No `since`: a cast's created_at is its CAPTURE time, minutes before it is
      // published, and a relay drops a live event older than `since`. limit:1
      // keeps the replay to one duplicate, which the feed's dedup discards.
      const filter: Filter = { ...baseFilter(scope), limit: 1 };
      sub = pool.subscribeMany(relays, filter, {
        onevent: (e) => {
          if (closed) return;
          if (e.pubkey === TEST_CAST_PUBKEY || isReplyNotCast(e)) return;
          onEvent(e);
        },
        oneose: () => {},
      });
    };

    nextPage();
  } else {
    const filter: Filter = { ...baseFilter(scope), limit: FEED_LIMIT };
    sub = pool.subscribeMany(relays, filter, {
      onevent: (e) => { if (!isReplyNotCast(e)) onEvent(e); },
      oneose: () => {
        log(LL.NORMAL, '[nostr] subscribeFeed EOSE from', relays);
        onEose();
      },
    });
  }

  return () => {
    if (closed) return;
    closed = true;
    sub?.close();
    // destroy() tears down all relay connections cleanly regardless of their
    // current WebSocket readyState, avoiding "already CLOSING or CLOSED"
    // warnings from React Strict Mode's double effect invocation in dev.
    pool.destroy();
  };
}
