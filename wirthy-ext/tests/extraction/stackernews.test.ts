// stacker.news item page (2026-11): the "related posts" accordion heading,
// left behind when only its rail was excluded, seeded removeGenericChrome's
// related-box climb, which deleted the post body sharing its wrapper. Comments
// also lost their nesting, since only each flat row was a card.
import { describe, it, expect } from 'vitest';
import { captureContext } from '@/content/capture';
import { htmlToMarkdown } from '@/content/html-to-markdown';
import { loadFixture } from '../helpers/loadFixture';

const load = async () => {
  loadFixture('stackernews-item-2026-11.html', 'https://stacker.news/items/1551074');
  const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
  const html = cap.bodyHtml ?? '';
  return { html, body: new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html').body };
};

describe('tagStackerNews (stackernews-item-2026-11 fixture)', () => {
  it('keeps the post body and drops the related rail with its heading', async () => {
    const text = ((await load()).body.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain("I have been building a bitcoin block explorer");
    expect(text).toContain('Node census');
    for (const chrome of ['related posts', 'SN Saturday Newsletter', 'view all related items', 'reply 100 sats']) {
      expect(text, chrome).not.toContain(chrome);
    }
  });

  it('keeps the space between the handle and the date', async () => {
    // The site separates them with a whitespace-only <span>, which the
    // empty-element pass deleted ("@SkyLords21 Aug").
    const text = ((await load()).body.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('@SkyLords 21 Aug');
    expect(text).toContain('@openbitcoin 19 Aug');
  });

  it('drops the fade-in opacity:0 from a post image', async () => {
    // Captured before its load handler ran, the image would stay invisible.
    const img = (await load()).body.querySelector('img[src*="157089"], img[data-dx-src*="157089"]');
    expect(img).not.toBeNull();
    expect(img!.getAttribute('style') ?? '').not.toMatch(/opacity/);
  });

  it('nests each reply in its parent card', async () => {
    const { body } = await load();
    expect(body.querySelectorAll('.dx-reply')).toHaveLength(4);
    expect(body.querySelectorAll('.dx-reply .dx-reply .dx-reply')).toHaveLength(1);
  });

  it('quotes replies per depth in the cast, without the "\\" separators', async () => {
    const md = htmlToMarkdown((await load()).html);
    expect(md).toMatch(/^\*\*1201 sats · 2 replies · @SkyLords · 21 Aug\*\*$/m);
    expect(md).toMatch(/^> \*\*11 sats · 1 reply · @openbitcoin · 21 Aug\*\*$/m);
    expect(md).toMatch(/^> > \*\*101 sats · 0 replies · @SkyLords · 21 Aug\*\*$/m);
    expect(md).toMatch(/^\*\*2301 sats · 0 replies · @Signal312 · 21 Aug\*\*$/m);
  });
});
