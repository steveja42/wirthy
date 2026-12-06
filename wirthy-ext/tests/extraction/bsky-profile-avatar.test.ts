// bsky.app/profile/<handle>: the profile's own picture comes AFTER the name and bio in the markup
// (CSS lifts it over the banner), and shares its content-hash filename with the account's post avatars.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { captureContext, __setTestHostOverride } from '@/content/capture';
import { htmlToMarkdown } from '@/content/html-to-markdown';

const DID = 'did:plc:z72i7hdynmk6r22z27h6tvur';
const CID = 'bafkreihwihm6kpd6zuwhhlro75p5qks5qtrcu55jp3gddbfjsieiv7wuka';

function resetDocument(url: string): void {
  document.open();
  document.write('<!doctype html><html><head><title>Bluesky (@bsky.app) — Bluesky</title></head><body></body></html>');
  document.close();
  const u = new URL(url);
  Object.defineProperty(window, 'location', {
    value: {
      href: u.href, origin: u.origin, protocol: u.protocol, host: u.host,
      hostname: u.hostname, port: u.port, pathname: u.pathname,
      search: u.search, hash: u.hash, toString() { return u.href; },
    },
    writable: true, configurable: true,
  });
}

const post = (n: number) => `
  <div data-testid="feedItem-by-bsky.app"><div>
    <div><a href="/profile/bsky.app" data-testid="userAvatarImage"><img src="https://cdn.bsky.app/img/avatar_thumbnail/plain/${DID}/${CID}@jpeg" width="42" height="42"></a></div>
    <div><div><a href="/profile/bsky.app">Bluesky</a> <a href="/profile/bsky.app">@bsky.app</a></div>
      <div data-testid="postText">Post number ${n} says something worth reading about the network.</div>
      <div><button data-testid="replyBtn">12</button><button data-testid="repostBtn">34</button><button data-testid="likeBtn">56</button></div>
    </div></div></div>`;

describe('bsky profile picture', () => {
  beforeEach(() => {
    resetDocument('https://bsky.app/profile/bsky.app');
    __setTestHostOverride('bsky.app');
    document.body.innerHTML = `<main><div data-testid="profileScreen">
      <div><img src="https://cdn.bsky.app/img/banner/plain/${DID}/bafkreibanner0000000@jpeg" width="600" height="150"></div>
      <div><div><button type="button"><span>Follow</span></button><button aria-label="More options"><svg viewBox="0 0 24 24"><path d="M1 1h2"></path></svg></button></div>
        <div><div>Bluesky</div><div>@bsky.app</div></div>
        <div>official Bluesky account (check username) Bugs, feature requests, feedback: support@bsky.app</div></div>
      <div><div><div><img src="https://cdn.bsky.app/img/avatar/plain/${DID}/${CID}@jpeg" width="90" height="90"></div></div></div>
      ${post(1)}${post(2)}${post(3)}
    </div></main>`;
  });
  afterEach(() => { __setTestHostOverride(null); });

  it('leads the clip and the cast with the profile picture', async () => {
    const html = (await captureContext('article')).bodyHtml ?? '';
    const avatarAt = html.indexOf('dx-profile-avatar');
    expect(avatarAt).toBeGreaterThan(-1);
    expect(avatarAt).toBeLessThan(html.indexOf('>Bluesky<'));
    const md = htmlToMarkdown(html);
    expect(md).toContain(`img/avatar/plain/${DID}/${CID}`);
    expect(md.indexOf(`img/avatar/plain/${DID}`)).toBeLessThan(md.indexOf('Bluesky'));
    // The posts' own avatars stay out of the cast.
    expect(md).not.toContain('avatar_thumbnail');
  });
});
