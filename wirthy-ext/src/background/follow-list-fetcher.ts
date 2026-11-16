// Role: Background Service Worker — NIP-02 follow-list fetcher
// Description: Fetches the signed-in identity's CURRENT kind-3 contact list immediately
//              before a follow/unfollow mutation. Deliberately UNCACHED (unlike
//              relay-list-fetcher.ts's 24h TTL) — kind:3 is fully-replaceable, so
//              publishing from anything but the live tag set risks silently erasing
//              the user's real contacts. A fetch failure returns null (distinct from
//              "no list yet", which is a legitimate {tags:[],content:''}) so the
//              caller can abort the whole mutation instead of publishing from nothing.
//              Each relay is queried on its own so a timeout or a dead socket is
//              never mistaken for "this relay holds no list".
// Access: WebSocket via nostr-tools/relay.

import { Relay } from 'nostr-tools/relay';
import { LOCAL_RELAY } from '@/shared/types';
import { getEffectiveRelays } from '@/shared/relays';
import { LL, log } from '@/shared/logger';

const FETCH_TIMEOUT_MS = 5000;

// Read-only lookups: relays that index kind-3 for most of the network, so a list
// kept on relays outside the user's Wirthy set is still found. Never published to.
const FOLLOW_LIST_INDEXERS = ['wss://purplepag.es', 'wss://relay.primal.net', 'wss://nos.lol'];

export interface CurrentFollowList {
  tags: string[][];
  content: string;
}

interface ContactEvent {
  created_at: number;
  tags: string[][];
  content: string;
}

// An event, `null` for a definite "none here" (EOSE), or 'failed' for no answer.
type RelayAnswer = ContactEvent | null | 'failed';

async function queryRelay(url: string, pubkey: string): Promise<RelayAnswer> {
  let relay: Relay | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = new Promise<RelayAnswer>((resolve) => {
      void (async () => {
        try {
          relay = await Relay.connect(url);
          let newest: ContactEvent | null = null;
          relay.subscribe([{ kinds: [3], authors: [pubkey], limit: 1 }], {
            onevent: (event) => {
              if (!newest || event.created_at > newest.created_at) newest = event;
            },
            oneose: () => resolve(newest),
            onclose: () => resolve('failed'),
          });
        } catch {
          resolve('failed');
        }
      })();
    });
    const timeout = new Promise<RelayAnswer>((resolve) => {
      timer = setTimeout(() => resolve('failed'), FETCH_TIMEOUT_MS);
    });
    return await Promise.race([answer, timeout]);
  } finally {
    clearTimeout(timer);
    try { (relay as Relay | null)?.close(); } catch { /* teardown best-effort */ }
  }
}

/**
 * Fetch `pubkey`'s current kind-3 contact list, fresh, no cache. Returns
 * `{tags:[],content:''}` only when a MAJORITY of relays positively answered
 * that they hold none (first follow ever), or `null` when too few answered —
 * callers MUST treat `null` as "abort", never as license to publish from a
 * reconstructed-from-nothing list.
 */
export async function fetchCurrentFollowList(pubkey: string): Promise<CurrentFollowList | null> {
  const effective = await getEffectiveRelays();
  // Local mode is exclusive: dev/test never touches the public network.
  const isLocal = effective.length === 1 && effective[0] === LOCAL_RELAY;
  const relays = isLocal ? effective : [...new Set([...effective, ...FOLLOW_LIST_INDEXERS])];

  const answers = await Promise.all(relays.map((url) => queryRelay(url, pubkey)));

  let newest: ContactEvent | null = null;
  let answered = 0;
  for (const answer of answers) {
    if (answer === 'failed') continue;
    answered++;
    if (answer && (!newest || answer.created_at > newest.created_at)) newest = answer;
  }

  if (newest) return { tags: newest.tags ?? [], content: newest.content ?? '' };

  if (answered * 2 <= relays.length) {
    log(LL.WARN, `[follows] only ${answered}/${relays.length} relays answered — refusing to assume an empty list`);
    return null;
  }
  log(LL.NORMAL, '[follows] no kind-3 found for', pubkey.slice(0, 8));
  return { tags: [], content: '' };
}
