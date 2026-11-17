// Role: Shared — signed-event check
// Description: Confirms that an event handed back by an outside signer (the web
//              app's wallet, a remote bunker) is the event we asked it to sign.
// Access: none (pure)

import { verifyEvent, type Event, type EventTemplate } from 'nostr-tools/pure';

/**
 * Returns a clean copy of `signed`, or throws. The copy matters: verifyEvent
 * trusts a cached "verified" marker riding on the object it is given.
 */
export function checkSignedEvent(template: EventTemplate, signed: unknown, expectedPubkey?: string): Event {
  const s = signed as Partial<Event> | null | undefined;
  if (!s || typeof s.id !== 'string' || typeof s.pubkey !== 'string' || typeof s.sig !== 'string'
    || typeof s.content !== 'string' || typeof s.kind !== 'number' || typeof s.created_at !== 'number'
    || !Array.isArray(s.tags)) {
    throw new Error('The signer returned a malformed event.');
  }
  const event: Event = {
    id: s.id, pubkey: s.pubkey, created_at: s.created_at, kind: s.kind, tags: s.tags, content: s.content, sig: s.sig,
  };
  if (event.kind !== template.kind || event.content !== template.content
    || event.created_at !== template.created_at
    || JSON.stringify(event.tags) !== JSON.stringify(template.tags)) {
    throw new Error('The signer returned a different event from the one it was asked to sign.');
  }
  if (expectedPubkey && event.pubkey !== expectedPubkey) {
    throw new Error('The signer signed as a different identity. Switch identity in your wallet, or sign in again.');
  }
  if (!verifyEvent(event)) throw new Error('The signer returned an invalid signature.');
  return event;
}
