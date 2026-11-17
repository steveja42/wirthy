// Role: Shared (runs in Content Script context) — Nostr authentication
// Description: Detects NIP-07 wallet availability and reads the wallet's relay list by messaging
//              the MAIN-world bridge. Signing never happens here: a wallet signs on wirthy.app.
//              Must NOT be imported in the background service worker (no DOM/postMessage there).
// Access: window.postMessage (→ nip07-bridge.ts), chrome.storage.local

import type { AuthState } from '@/shared/types';
import { STORAGE_KEYS } from '@/shared/types';

/**
 * Detect current authentication state
 */
export async function detectAuthState(): Promise<AuthState> {
  // Check for persisted auth state (nip46 / nsec / pro)
  const stored = await chrome.storage.local.get([STORAGE_KEYS.AUTH_STATE]);
  const saved = stored[STORAGE_KEYS.AUTH_STATE] as AuthState | undefined;

  if (saved?.type === 'nip46' || saved?.type === 'nsec') {
    return saved;
  }

  // Try to detect NIP-07 signing extension
  const hasNIP07 = await checkForNIP07();

  if (hasNIP07) {
    return { type: 'pro', hasNIP07: true };
  }

  // Default to guest mode
  return { type: 'guest' };
}

/**
 * Check if window.nostr exists (NIP-07).
 * Sends a postMessage to the MAIN-world bridge (nip07-bridge.ts)
 * which has direct access to window.nostr.
 */
async function checkForNIP07(): Promise<boolean> {
  const data = await askBridge('WIRTHY_NIP07_CHECK', 1000);
  return data?.hasNostr === true;
}

/**
 * Post `type` to the MAIN-world bridge and wait for its `<type>_RESPONSE`.
 * Resolves null when nothing answers within `timeoutMs`.
 */
function askBridge(type: string, timeoutMs: number): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    const handler = (event: MessageEvent) => {
      if (event.data?.type !== `${type}_RESPONSE`) return;
      window.removeEventListener('message', handler);
      clearTimeout(timer);
      resolve(event.data as Record<string, unknown>);
    };
    window.addEventListener('message', handler);
    window.postMessage({ type }, '*');
    const timer = setTimeout(() => {
      window.removeEventListener('message', handler);
      resolve(null);
    }, timeoutMs);
  });
}

/**
 * Wait until the MAIN-world bridge reports window.nostr is present.
 * Used on freshly opened signing tabs where the wallet's content script may
 * inject window.nostr after our content script attaches. Returns true if
 * window.nostr appears within the timeout, false otherwise.
 */
export async function waitForNIP07(timeoutMs = 5000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkForNIP07()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

/**
 * Get the user's preferred relays from their NIP-07 wallet (window.nostr.getRelays).
 *
 * Returns only the relays marked WRITE — those are where the user publishes, so
 * they're the ones worth adopting. Returns [] when the wallet doesn't implement
 * getRelays (it's optional in NIP-07), when it errors, or on timeout.
 *
 * This is the FALLBACK for relay discovery; the primary source is the user's
 * NIP-65 kind-10002 event, which works for every auth mode rather than nip07 only.
 * 5s timeout — unlike getPublicKey this never shows an approval prompt, so a
 * wallet that hasn't answered by then almost certainly won't.
 */
export async function getNIP07Relays(timeoutMs = 5000): Promise<string[]> {
  const data = await askBridge('WIRTHY_NIP07_GETRELAYS', timeoutMs);
  const map = data?.relays as Record<string, { read?: boolean; write?: boolean }> | undefined;
  if (!map || typeof map !== 'object') return [];
  return Object.entries(map).filter(([, policy]) => policy?.write).map(([url]) => url);
}
