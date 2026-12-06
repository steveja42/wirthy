// Two cast defects on bsky.app/profile/bsky.app: the profile header's avatar was published
// as a full-width image (its URL is /img/avatar/plain/<did>/<cid>, no "avatar" in the
// filename), and a verified badge in its own <div> split every own-post byline over lines.

import { describe, it, expect } from 'vitest';
import { htmlToMarkdown } from '@/content/html-to-markdown';

const BADGE = '<div><svg viewBox="0 0 24 24" width="12" height="12"><path d="M1 1h2"></path></svg></div>';

describe('cast bylines and avatars', () => {
  it('keeps a byline on one line across an icon-only badge block', () => {
    const md = htmlToMarkdown(`<div><div><a href="https://bsky.app/profile/bsky.app">Bluesky</a>${BADGE}<a href="https://bsky.app/profile/bsky.app">@bsky.app</a></div></div><p>Post body.</p>`);
    expect(md).toMatch(/\[Bluesky\]\([^)]*\)\s+\[@bsky\.app\]/);
    expect(md).not.toMatch(/\[Bluesky\]\([^)]*\)\n/);
  });

  it('still separates long rows that an icon block divides', () => {
    const long = 'x'.repeat(130);
    const md = htmlToMarkdown(`<div><a href="https://a.example/1">${long}</a>${BADGE}<a href="https://a.example/2">second item</a></div>`);
    expect(md).toMatch(/\)\n\n\[second item\]/);
  });

  it('joins an absolute-date permalink to the byline', () => {
    const md = htmlToMarkdown(`<div class="dx-post"><div><div><a href="https://bsky.app/profile/bsky.app">Bluesky</a></div></div> <a href="https://bsky.app/profile/bsky.app/post/3l6o"><span>· </span>Oct 17, 2024</a><div>Body text here.</div></div>`);
    expect(md).toMatch(/\[Bluesky\]\([^)]*\) \[· Oct 17, 2024\]/);
  });

  it('keeps a div-wrapped @mention inside its sentence', () => {
    const md = htmlToMarkdown('<div>Illustrations I did for <div><div><a href="https://bsky.app/profile/did:plc:x">@bsky.app</a></div></div> earlier this year!</div>');
    expect(md).toContain('Illustrations I did for [@bsky.app](https://bsky.app/profile/did:plc:x) earlier this year!');
  });

  it('leaves a text-only div between text runs as its own line', () => {
    const md = htmlToMarkdown('<div>Great film. <a href="https://x.example/r">Go to Full Review</a><div>tomatometer approved publication</div> Read all reviews</div>');
    expect(md).toMatch(/Review\]\([^)]*\)\n\ntomatometer/);
  });

  it("keeps a profile's own picture when it heads the capture", () => {
    const md = htmlToMarkdown('<div><img src="https://cdn.bsky.app/img/banner/plain/did:plc:abc/b1" width="600" height="150"></div><img src="https://cdn.bsky.app/img/avatar/plain/did:plc:abc/bafkrei123" width="90" height="90"><p>Bluesky</p><p>Bio text.</p>');
    expect(md).toContain('img/avatar/plain/did:plc:abc/bafkrei123');
  });

  it('keeps only the first avatar, and none inside a post card', () => {
    const avatar = (id: string) => `<img src="https://cdn.bsky.app/img/avatar/plain/did:plc:${id}/c" width="90" height="90">`;
    const md = htmlToMarkdown(`${avatar('one')}<p>Name</p>${avatar('two')}<div class="dx-post">${avatar('three')}<p>Post.</p></div>`);
    expect(md).toContain('did:plc:one');
    expect(md).not.toContain('did:plc:two');
    expect(md).not.toContain('did:plc:three');
  });

  it('drops an avatar that follows the article (an author bio card)', () => {
    const md = htmlToMarkdown(`<p>${'Story text. '.repeat(40)}</p><img alt="Jojo" src="https://secure.gravatar.com/avatar/b040?s=100" width="200" height="200"><p>Jojo writes about Guam.</p>`);
    expect(md).not.toContain('gravatar.com');
  });

  it('keeps a content image whose path merely mentions a profile', () => {
    const md = htmlToMarkdown('<img src="https://example.com/news/profiles-of-founders/hero.jpg" width="800" height="450" alt="Founders at work">');
    expect(md).toContain('hero.jpg');
  });
});
