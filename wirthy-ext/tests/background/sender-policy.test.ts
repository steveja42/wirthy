// Which page may send which message to the background.

import { describe, it, expect } from 'vitest';
import { isSenderAllowed } from '@/background/sender-policy';
import type { BackgroundMessage } from '@/shared/types';

const EXT = 'chrome-extension://abcdefghijklmnop/';
const KEYS_PAGE = `${EXT}src/keys/keys.html?mode=store`;
const WEB_APP = 'https://wirthy.app/clips';
const OTHER = 'https://example.com/article';

const follow = { type: 'FOLLOW_PUBKEY', pubkey: 'a'.repeat(64) } as BackgroundMessage;
const unlock = { type: 'UNLOCK_NSEC', pin: 'x' } as BackgroundMessage;

describe('isSenderAllowed', () => {
  it('takes key and PIN messages from extension pages only', () => {
    expect(isSenderAllowed(unlock, KEYS_PAGE, EXT)).toBe(true);
    expect(isSenderAllowed(unlock, WEB_APP, EXT)).toBe(false);
    expect(isSenderAllowed(unlock, OTHER, EXT)).toBe(false);
    expect(isSenderAllowed(unlock, undefined, EXT)).toBe(false);
  });

  it('takes web-app messages from the web app, not from an ordinary page', () => {
    for (const type of ['FOLLOW_PUBKEY', 'UNFOLLOW_PUBKEY', 'RESOLVE_PENDING_SIGN', 'IMPORT_CLIPS',
      'DELETE_CLIPS', 'UPDATE_CLIP_NOTE', 'UPDATE_CATEGORIES', 'UPDATE_RELAY_LIST'] as const) {
      const message = { ...follow, type } as BackgroundMessage;
      expect(isSenderAllowed(message, WEB_APP, EXT), type).toBe(true);
      expect(isSenderAllowed(message, 'http://localhost:3000/clips', EXT), type).toBe(true);
      expect(isSenderAllowed(message, OTHER, EXT), type).toBe(false);
    }
  });

  it('does not accept a look-alike host', () => {
    expect(isSenderAllowed(follow, 'https://wirthy.app.evil.example/clips', EXT)).toBe(false);
    expect(isSenderAllowed(follow, 'https://evil.example/https://wirthy.app/', EXT)).toBe(false);
  });

  it('lets any page report a wallet, but only the web app name its pubkey', () => {
    const seen = { type: 'NIP07_DETECTED', hasNIP07: true } as BackgroundMessage;
    const named = { type: 'NIP07_DETECTED', hasNIP07: true, pubkey: 'b'.repeat(64) } as BackgroundMessage;
    expect(isSenderAllowed(seen, OTHER, EXT)).toBe(true);
    expect(isSenderAllowed(named, OTHER, EXT)).toBe(false);
    expect(isSenderAllowed(named, WEB_APP, EXT)).toBe(true);
  });

  it('leaves the capture messages open to every page', () => {
    expect(isSenderAllowed({ type: 'GET_AUTH_STATE' } as BackgroundMessage, OTHER, EXT)).toBe(true);
    expect(isSenderAllowed({ type: 'INLINE_IMAGE', src: 'https://a/b.png' } as BackgroundMessage, OTHER, EXT)).toBe(true);
  });
});
