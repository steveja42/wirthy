// Role: Background — message sender policy
// Description: Decides which pages may send which messages to the background.
//              Content scripts run inside arbitrary web pages, so a message's
//              type alone is not proof of where it came from.
// Access: none (pure)

import type { BackgroundMessage } from '@/shared/types';

export function isWirthyUrl(url: string | undefined): boolean {
  if (!url) return false;
  return url.startsWith('https://wirthy.app/') || url.startsWith('http://localhost:3000/');
}

// Carry a key, PIN or bunker link: our own extension pages only.
const SECRET_MESSAGE_TYPES = new Set<BackgroundMessage['type']>([
  'CONNECT_NIP46', 'CONNECT_NSEC', 'GENERATE_NSEC', 'UNLOCK_NSEC',
]);

// Sent by the web app through its bridge: they delete or rewrite stored data,
// or publish under the user's identity.
const WEB_APP_MESSAGE_TYPES = new Set<BackgroundMessage['type']>([
  'FOLLOW_PUBKEY', 'UNFOLLOW_PUBKEY', 'RESOLVE_PENDING_SIGN', 'REJECT_PENDING_SIGN',
  'IMPORT_CLIPS', 'DELETE_CLIPS', 'UPDATE_CLIP_NOTE', 'UPDATE_CATEGORIES', 'UPDATE_RELAY_LIST',
]);

/** `senderUrl` is the frame that sent the message; `extensionBase` is chrome.runtime.getURL(''). */
export function isSenderAllowed(message: BackgroundMessage, senderUrl: string | undefined, extensionBase: string): boolean {
  const fromExtension = !!senderUrl && senderUrl.startsWith(extensionBase);
  if (SECRET_MESSAGE_TYPES.has(message?.type)) return fromExtension;
  // A pubkey-bearing NIP07_DETECTED sets or switches the identity (web Sign In only).
  const webOnly = WEB_APP_MESSAGE_TYPES.has(message?.type)
    || (message?.type === 'NIP07_DETECTED' && message.pubkey !== undefined);
  return !webOnly || fromExtension || isWirthyUrl(senderUrl);
}
