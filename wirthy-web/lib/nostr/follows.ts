// Nostr follow-list subscription for the signed-in user.
// Reads the user's NIP-02 contact list (kind:3), then fetches kind:0 profile
// metadata (name / picture) for each followed pubkey. Emits the follow list as
// profiles arrive. Returns a cleanup function mirroring subscribeFeed's teardown.

import { SimplePool, type Event, type Filter } from 'nostr-tools';
import { npubEncode } from 'nostr-tools/nip19';
import { getActiveRelays } from '@/lib/constants';
import { LL, log } from '@/lib/logger';
import { isNewestReplaceable } from './profiles';

export interface FollowProfile {
  pubkey: string;
  name?: string;
  picture?: string;
}

function parseProfileContent(content: string): { name?: string; picture?: string } {
  try {
    const meta = JSON.parse(content) as { name?: string; display_name?: string; picture?: string };
    return { name: meta.display_name || meta.name, picture: meta.picture };
  } catch {
    return {};
  }
}

export function subscribeFollowList(
  pubkey: string,
  onUpdate: (follows: FollowProfile[]) => void,
): () => void {
  const pool = new SimplePool();
  const relays = [...getActiveRelays()];
  log(LL.NORMAL, '[nostr] subscribeFollowList connecting to', relays, 'for', npubEncode(pubkey).slice(0, 12));
  let closed = false;

  // pubkey -> profile; `order` is the NEWEST contact list's order.
  const profiles = new Map<string, FollowProfile>();
  let order: string[] = [];
  const newestMeta = new Map<string, number>();
  const newestContacts = new Map<string, number>();
  let metaSub: { close: () => void } | undefined;

  const emit = () => {
    if (closed) return;
    onUpdate(order.map((pk) => profiles.get(pk) ?? { pubkey: pk }));
  };

  const contactFilter: Filter = { kinds: [3], authors: [pubkey], limit: 1 };
  const contactSub = pool.subscribeMany(relays, contactFilter, {
    onevent: (e: Event) => {
      // Kind 3 is replaceable: a relay holding a stale copy must not add back
      // accounts the newest list dropped, so only the newest event counts.
      if (closed || !isNewestReplaceable(newestContacts, e)) return;
      order = [...new Set(e.tags.filter((t) => t[0] === 'p' && t[1]).map((t) => t[1]))];
      emit();

      // One metadata subscription, replaced with the list (relays cap them per socket).
      metaSub?.close();
      metaSub = undefined;
      if (order.length > 0) {
        const metaFilter: Filter = { kinds: [0], authors: order };
        metaSub = pool.subscribeMany(relays, metaFilter, {
          onevent: (m: Event) => {
            if (closed || !isNewestReplaceable(newestMeta, m)) return;
            profiles.set(m.pubkey, { pubkey: m.pubkey, ...parseProfileContent(m.content) });
            emit();
          },
          oneose: () => { /* keep open for late profiles */ },
        });
      }
    },
    oneose: () => { /* keep open in case the contact list updates */ },
  });

  return () => {
    if (closed) return;
    closed = true;
    contactSub.close();
    metaSub?.close();
    pool.destroy();
  };
}
