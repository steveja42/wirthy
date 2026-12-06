// X's Dec-2026 post markup, measured live with tests/e2e/tools/x-thread-probe.spec.ts:
// photos sit BESIDE their "/photo/N" View-media link, the date is a bare <time>
// inside an edit-history link, views are a "4.1M / Views" status link, counts sit
// in [data-engagement-action] buttons whose icons are sprite <use> references.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { captureContext, __setTestHostOverride } from '@/content/capture';

const URL_ = 'https://x.com/CIA/status/2055074954375254084';
const photo = (id: string) => `https://pbs.twimg.com/media/${id}?format=jpg&name=large`;

function resetDocument(url: string): void {
  document.open();
  document.write('<!doctype html><html><head><title>CIA on X</title></head><body></body></html>');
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

const mediaBox = (n: number, id: string) => `
  <div><div inert=""><div><img alt="Image" src="${photo(id)}"></div></div>
  <a href="/CIA/status/2055074954375254084/photo/${n}"><span>View media</span></a></div>`;

const stat = (action: string, label: string, count: string, icon: string) => `
  <div data-engagement-action="${action}"><button aria-label="${label}" type="button"><span>
    <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${icon}"></use></svg>
    <span><span><span dir="ltr">${count}</span></span></span></span></button></div>`;

function buildPost(): void {
  document.body.innerHTML = `
    <svg style="display:none"><symbol id="icon-reply" viewBox="0 0 24 24"><path d="M1 1h2"></path></symbol></svg>
    <ul><li><div><article class="flex flex-col gap-1">
      <div><a href="/CIA"><img alt="@CIA" src="https://pbs.twimg.com/profile_images/1/a_normal.jpg"></a></div>
      <span><a href="/CIA"><div dir="auto"><span>CIA</span></div></a>
        <div><span aria-label="Verified account"><svg aria-label="Verified account"><use href="#icon-verified-government-color"></use></svg></span></div></span>
      <span><a href="/CIA"><span dir="ltr">@CIA</span></a></span>
      <div dir="auto" lang="es"><span>Havana, Cuba</span></div>
      ${mediaBox(1, 'AAA')}${mediaBox(2, 'BBB')}${mediaBox(3, 'CCC')}
      <div>
        <a href="/CIA/status/2055074954375254084/history">Last edited <time>4:57 PM · May 14, 2026</time><span hidden="">Opens edit history</span></a>
        <a href="/CIA/status/2055074954375254084"><div>4.1M</div><div>Views</div></a>
      </div>
      <div role="group">
        ${stat('reply', '1363 Replies. Reply', '1.3K', 'icon-reply')}
        ${stat('retweet', '8249 reposts. Repost', '8.2K', 'icon-repost')}
        ${stat('like', '42816 Likes. Like', '42K', 'icon-heart')}
      </div>
    </article></div></li></ul>`;
}

describe('x.com Dec-2026 post shape', () => {
  beforeEach(() => { resetDocument(URL_); __setTestHostOverride('x.com'); buildPost(); });
  afterEach(() => { __setTestHostOverride(null); });

  it('captures every carousel photo', async () => {
    const cap = await captureContext('article');
    expect(cap.imageUrls).toEqual(expect.arrayContaining([photo('AAA'), photo('BBB'), photo('CCC')]));
    expect(cap.bodyHtml).toContain('tweet-photo-grid-3');
  });

  it('reads the date from <time> and links the post, not its edit history', async () => {
    const html = (await captureContext('article')).bodyHtml ?? '';
    expect(html).toContain(`<a class="tweet-date" href="${URL_}">4:57 PM · May 14, 2026</a>`);
    expect(html).not.toContain('Opens edit history');
    expect(html).not.toContain('/history');
  });

  it('captures views, engagement counts and the verified badge', async () => {
    const cap = await captureContext('article');
    const html = cap.bodyHtml ?? '';
    expect(html).toContain('4.1M Views');
    for (const n of ['1.3K', '8.2K', '42K']) expect(html).toContain(`<span class="tweet-stat-count">${n}</span>`);
    expect(html).toContain('tweet-badge-verified--gov');
    // The sprite symbol is inlined, so the icon draws without X's sprite sheet.
    expect(html).toContain('M1 1h2');
    expect(cap.bodyText ?? '').toContain('4.1M Views');
  });
});

describe('x.com logged-in reply shape', () => {
  beforeEach(() => {
    resetDocument('https://x.com/JeromehartlF/status/2055088356631904310');
    __setTestHostOverride('x.com');
    document.body.innerHTML = `<ul><li><div><article>
      <a href="/JeromehartlF" role="link"><div dir="ltr"><span><span>Zombies</span></span></div>
        <div dir="ltr"><span><svg viewBox="0 0 22 22" aria-label="Verified account" data-testid="icon-verified"><g><path fill="#829aab" d="M0 0"></path></g></svg></span></div></a>
      <a href="/JeromehartlF" role="link"><span>@JeromehartlF</span></a>
      <a href="/JeromehartlF/status/2055088356631904310"><time datetime="2026-05-14T23:57:05.000Z">May 14</time></a>
      <div dir="auto">Soon…</div>
      <a href="/JeromehartlF/status/2055088356631904310/analytics" aria-label="89421 views. View post analytics" role="link"><svg viewBox="0 0 24 24"><path d="M1 1"></path></svg><span>89K</span></a>
    </article></div></li></ul>`;
  });
  afterEach(() => { __setTestHostOverride(null); });

  it('reads the views from the analytics link and the badge tier from its fill', async () => {
    const html = (await captureContext('article')).bodyHtml ?? '';
    expect(html).toContain('89K Views');
    expect(html).toContain('tweet-badge-verified--gov');
  });
});
