// An event handed back by an outside signer must be the one we asked for.

import { describe, it, expect } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { checkSignedEvent } from '@/shared/nostr/verify-signed';

const sk = generateSecretKey();
const pubkey = getPublicKey(sk);
const template = { kind: 1, created_at: 1_760_000_000, tags: [['t', 'wirthy']], content: 'hello' };
// Through JSON, as it arrives over the bridge (and without nostr-tools' verified marker).
const signedCopy = (t = template, key = sk) => JSON.parse(JSON.stringify(finalizeEvent({ ...t }, key))) as Record<string, unknown>;

describe('checkSignedEvent', () => {
  it('accepts the event it asked for', () => {
    const out = checkSignedEvent(template, signedCopy(), pubkey);
    expect(out.pubkey).toBe(pubkey);
    expect(out.content).toBe('hello');
  });

  it('rejects a different event with a valid signature', () => {
    expect(() => checkSignedEvent(template, signedCopy({ ...template, content: 'something else' }), pubkey)).toThrow(/different event/);
    expect(() => checkSignedEvent(template, signedCopy({ ...template, kind: 3 }), pubkey)).toThrow(/different event/);
    expect(() => checkSignedEvent(template, signedCopy({ ...template, tags: [] }), pubkey)).toThrow(/different event/);
  });

  it('rejects another identity', () => {
    expect(() => checkSignedEvent(template, signedCopy(template, generateSecretKey()), pubkey)).toThrow(/different identity/);
  });

  it('rejects a forged signature, even on an object marked verified', () => {
    const forged = finalizeEvent({ ...template }, sk) as unknown as Record<string, unknown>;
    forged.sig = 'f'.repeat(128);
    expect(() => checkSignedEvent(template, forged, pubkey)).toThrow(/invalid signature/);
  });

  it('rejects junk', () => {
    expect(() => checkSignedEvent(template, null)).toThrow(/malformed/);
    expect(() => checkSignedEvent(template, { id: 'x' })).toThrow(/malformed/);
  });
});
