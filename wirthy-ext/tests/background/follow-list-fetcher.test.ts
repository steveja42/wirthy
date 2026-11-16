// kind:3 is fully replaceable, so a follow published from a list we merely FAILED
// to fetch erases the user's real contacts. These pin the one rule that prevents
// it: "no list" is only believed when relays positively said so.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { STORAGE_KEYS } from '@/shared/types';

type Behaviour =
  | { kind: 'event'; created_at: number; tags: string[][] }
  | { kind: 'empty' }
  | { kind: 'refuse' }
  | { kind: 'silent' };

let behaviour: (url: string) => Behaviour = () => ({ kind: 'empty' });
const connected: string[] = [];

vi.mock('nostr-tools/relay', () => ({
  Relay: {
    connect: async (url: string) => {
      connected.push(url);
      const b = behaviour(url);
      if (b.kind === 'refuse') throw new Error('connection failed');
      return {
        subscribe: (_filters: unknown, params: { onevent: (e: unknown) => void; oneose: () => void }) => {
          if (b.kind === 'silent') return;
          if (b.kind === 'event') params.onevent({ created_at: b.created_at, tags: b.tags, content: '' });
          params.oneose();
        },
        close: () => {},
      };
    },
  },
}));

import { fetchCurrentFollowList } from '@/background/follow-list-fetcher';

const PUBKEY = 'a'.repeat(64);

beforeEach(() => {
  connected.length = 0;
  behaviour = () => ({ kind: 'empty' });
  const local = chrome.storage.local as unknown as { get: ReturnType<typeof vi.fn> };
  local.get.mockImplementation(async () => ({ [STORAGE_KEYS.RELAYS]: 'production' }));
});

describe('fetchCurrentFollowList', () => {
  it('returns the NEWEST list when relays disagree', async () => {
    let n = 0;
    behaviour = () => {
      n++;
      return n === 1
        ? { kind: 'event', created_at: 100, tags: [['p', 'old']] }
        : n === 2 ? { kind: 'event', created_at: 200, tags: [['p', 'new']] } : { kind: 'refuse' };
    };
    expect(await fetchCurrentFollowList(PUBKEY)).toEqual({ tags: [['p', 'new']], content: '' });
  });

  it('returns an empty list when relays positively answer that none exists', async () => {
    expect(await fetchCurrentFollowList(PUBKEY)).toEqual({ tags: [], content: '' });
  });

  it('ABORTS (null) when no relay can be reached', async () => {
    behaviour = () => ({ kind: 'refuse' });
    expect(await fetchCurrentFollowList(PUBKEY)).toBeNull();
  });

  it('ABORTS (null) when relays connect but never answer', async () => {
    vi.useFakeTimers();
    try {
      behaviour = () => ({ kind: 'silent' });
      const pending = fetchCurrentFollowList(PUBKEY);
      await vi.advanceTimersByTimeAsync(6000);
      expect(await pending).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('never queries a public relay in local mode', async () => {
    const local = chrome.storage.local as unknown as { get: ReturnType<typeof vi.fn> };
    local.get.mockImplementation(async () => ({ [STORAGE_KEYS.RELAYS]: 'local' }));
    await fetchCurrentFollowList(PUBKEY);
    expect(connected).toEqual(['ws://localhost:7777']);
  });
});
