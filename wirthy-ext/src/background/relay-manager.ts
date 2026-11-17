// Role: Background Service Worker — relay publisher
// Description: Wraps nostr-tools SimplePool to broadcast signed Nostr events to the effective
//              relay set. Requires minAcksFor(relays) successful ACKs within a 10-second timeout;
//              exposes health metrics so the background can surface publish failures.
// Access: WebSocket via nostr-tools/pool (the user's effective relay set — defaults ∪ their own
//         relays in production, a single ws://localhost relay in local mode; see
//         getEffectiveRelays in shared/relays.ts). chrome.storage.local via that helper. No DOM.

import { SimplePool } from 'nostr-tools/pool';
import type { NostrEvent } from 'nostr-tools/core';
import { minAcksFor } from '@/shared/types';
import { getEffectiveRelays } from '@/shared/relays';
import { LL, log } from '@/shared/logger';

export interface PublishResult {
  relay: string;
  success: boolean;
  error?: string;
}

const PUBLISH_TIMEOUT_MS = 10_000;
// nostr-tools RESOLVES (not rejects) a publish that never reached the relay, with
// one of these strings. A real ACK resolves with the relay's OK reason.
const NOT_ACKED_RE = /^(connection failure|connection skipped|duplicate url)/i;

const pool = new SimplePool();

/** Publish to one relay; resolves to the failure message, or null once it ACKs. */
async function publishToRelay(url: string, event: NostrEvent): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // SimplePool.publish returns one promise PER relay; awaiting the array itself
    // would resolve before the relay answers.
    const [acked] = pool.publish([url], event);
    const reason = await Promise.race([
      acked,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Publish timeout: ${url}`)), PUBLISH_TIMEOUT_MS);
      }),
    ]);
    if (typeof reason === 'string' && NOT_ACKED_RE.test(reason)) throw new Error(reason);
    log(LL.NORMAL, `Published to ${url}:`, event.id);
    return null;
  } catch (error) {
    log(LL.ERROR, `Failed to publish to ${url}:`, error);
    return (error instanceof Error && error.message) || 'Unknown error';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Publish to the effective relay set, read per call (never cached) so a relay
 * the user adds or removes takes effect on the very next publish.
 */
async function publishToAll(event: NostrEvent): Promise<PublishResult[]> {
  const relayUrls = await getEffectiveRelays();
  log(LL.NORMAL, `Publishing to ${relayUrls.length} relay(s):`, relayUrls);
  const errors = await Promise.all(relayUrls.map((url) => publishToRelay(url, event)));
  return relayUrls.map((relay, i) => {
    const error = errors[i];
    return error === null ? { relay, success: true } : { relay, success: false, error };
  });
}

/**
 * Helper: Publish and wait for minimum successful publishes
 */
export async function publishWithMinimum(
  event: NostrEvent,
  minimumSuccess?: number
): Promise<{ success: boolean; results: PublishResult[] }> {
  const results = await publishToAll(event);
  const successCount = results.filter(r => r.success).length;
  // Derive the threshold from the relays actually attempted (1 for the lone
  // local relay, 2 for production) so a mid-publish mode toggle can't cause a
  // stale count mismatch. An explicit caller override still wins.
  const minimum = minimumSuccess ?? minAcksFor(results.map(r => r.relay));

  return {
    success: successCount >= minimum,
    results,
  };
}

/**
 * Helper: Get relay health status
 */
export function getRelayHealth(results: PublishResult[]): {
  healthy: number;
  total: number;
  percentage: number;
} {
  const healthy = results.filter(r => r.success).length;
  const total = results.length;
  const percentage = total > 0 ? (healthy / total) * 100 : 0;
  
  return { healthy, total, percentage };
}
