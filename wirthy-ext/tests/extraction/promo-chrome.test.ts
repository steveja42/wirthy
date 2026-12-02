// Mid-article promos whose wording the generic chrome passes did not know:
// gizmodo's "Subscribe to our daily AI newsletter" card, venturebeat's
// "Add to Preferred Sources" button, and 9to5mac's promoted "Top comment by X".

import { describe, it, expect } from 'vitest';
import { captureContext } from '@/content/capture';

const para = (s: string) => `<p>${s} ${'Engineers tested the new model against last year\'s benchmark suite. '.repeat(3)}</p>`;

function load(): void {
  document.open();
  document.write(`<!doctype html><html><head><title>Model test</title></head><body>
    <article>
      <h1>Model test results</h1>
      <figure><img src="https://example.com/hero.jpg" alt="Hero" width="1000" height="500"></figure>
      <div><div><img src="https://example.com/g.png" alt="" width="22" height="22"><span>Add to Preferred Sources</span></div></div>
      ${para('FIRST-PARA')}
      <div><a href="https://newsletter.example.com/ai"><div>
        <div>Subscribe to our daily AI newsletter</div>
        <div><span>The 5-minute AI newsletter.</span> The stories that matter.</div>
        <div>Subscribe Now</div>
      </div></a></div>
      ${para('SECOND-PARA')}
      <div>
        <h2>Top comment by <a href="#comments">PurpleBucket</a></h2>
        <span>Liked by 7 people</span>
        <div>${para('READER-COMMENT')}</div>
      </div>
      ${para('LAST-PARA')}
      <p>We tested which plans to subscribe to our readers asked about, and the newsletter they cited most.</p>
      <h2>Top comments are not always right</h2>
      ${para('AFTER-HEADING')}
      <div><div><span>Gift</span></div><div><p>Article gifting is here</p><p>Give anyone free access to stories.</p> Got it </div></div>
      ${para('AFTER-COACHMARK')}
      <div><div><img src="https://example.com/nl.jpg" width="300" height="300"></div>
        <div><div><h2>The Bulletin</h2><div>Want the morning news straight to your inbox?</div></div><div>Sign up</div></div></div>
      ${para('AFTER-NEWSLETTER')}
      <div><div><div><span>Moneyline - UTA vs GSW</span><span>+164</span><a href="https://sportsbook.example.com/">Odds provided by</a><span>82% bets for GSW</span></div>
        <div><span>Spread - UTA vs GSW</span><span>-108</span><a href="https://sportsbook.example.com/">Odds provided by</a></div></div>
        <a href="https://sportsbook.example.com/">Eligibility restrictions apply.</a></div>
      ${para('AFTER-ODDS')}
      <p>He said the club's own featured stories rarely mention the odds provided by bookmakers to fans.</p>
      <div><div><div style="font-weight: bold">ADVERTISING</div></div></div>
      <ul><li><span>Data used: </span><span>Advertising</span></li></ul>
      <div><div> <span>to see more of our trusted coverage when you search.</span></div></div>
      <div><div><h2><span>From our partners</span></h2></div><div>${para('AFTER-PARTNERS')}</div></div>
      <div> <a href="https://example.com/pro/">Remove Ads<svg width="7" height="7"><path d="m.5.5 6 6"></path></svg></a></div>
      <div><span>Genres:</span> <ul><li><a href="/g/a">Adventure</a></li><li><a href="/g/d">Drama</a></li>
        <li><a href="/g/f">Fantasy</a></li><li><a href="/g/h">History</a></li></ul></div>
    </article>
  </body></html>`);
  document.close();
}

describe('mid-article promo chrome', () => {
  for (const format of ['article', 'full-page'] as const) {
    it(`drops the newsletter card, preferred-sources button and top comment (${format})`, async () => {
      load();
      const cap = await captureContext(format, { smartArticleDetection: false, stripInlineStyles: false });
      const text = cap.bodyText ?? '';
      const html = cap.bodyHtml ?? '';
      expect(text).toContain('FIRST-PARA');
      expect(text).toContain('SECOND-PARA');
      expect(text).toContain('LAST-PARA');
      expect(html).not.toContain('daily AI newsletter');
      expect(html).not.toContain('Preferred Sources');
      expect(html).not.toContain('READER-COMMENT');
      expect(html).not.toContain('Liked by 7');
      // Counter-cases: prose and an ordinary heading that merely share the words.
      expect(html).toContain('Top comments are not always right');
      expect(text).toContain('AFTER-HEADING');
      expect(html).not.toContain('Article gifting');
      expect(html).not.toContain('straight to your inbox');
      expect(html).not.toContain('nl.jpg');
      expect(html).not.toContain('Moneyline');
      expect(html).not.toContain('Eligibility restrictions');
      for (const p of ['AFTER-COACHMARK', 'AFTER-NEWSLETTER', 'AFTER-ODDS']) expect(text).toContain(p);
      expect(html).toContain('odds provided by bookmakers');
      // bbc's emptied ad slot goes; a privacy-label list item reading "Advertising" stays.
      expect(html).not.toContain('ADVERTISING');
      expect(html).toContain('>Advertising<');
      expect(html).not.toContain('trusted coverage');
      expect(html).not.toContain('From our partners');
      expect(text).toContain('AFTER-PARTNERS');
      expect(html).not.toContain('Remove Ads');
      // A labelled field's link list is the field's value, not a tag cloud.
      for (const g of ['Adventure', 'Drama', 'Fantasy', 'History']) expect(html).toContain(g);
    });
  }
});

describe('one image at two sizes', () => {
  it('keeps a single cover when the page shows the -M and -L files together', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Book</title></head><body><article>
      <h1>El Superzorro</h1>
      <div><div><a href="https://covers.example.org/b/id/12997000-L.jpg">
        <img src="https://covers.example.org/b/id/12997000-M.jpg" alt="Cover of: El Superzorro" width="180" height="321"></a></div>
        <img src="https://covers.example.org/b/id/12997000-L.jpg" alt="El Superzorro"></div>
      ${para('BODY')}
    </article></body></html>`);
    document.close();
    const cap = await captureContext('full-page', { smartArticleDetection: false, stripInlineStyles: false });
    expect((cap.bodyHtml?.match(/<img/g) ?? []).length).toBe(1);
  });
});

describe('a hero repeated inline', () => {
  it('keeps the hero at the top, not the larger inline copy', async () => {
    const alt = 'Stock image: Hand holding a bag of fresh mixed salad in a supermarket.';
    document.open();
    document.write(`<!doctype html><html><head><title>Outbreak</title></head><body><article>
      <h1>Is the outbreak the largest?</h1>
      <figure><img src="https://cdn.example.com/u/GettyImages-2221454943.jpg?w=640" alt="${alt}" width="680" height="383"></figure>
      ${para('LEAD')}<img src="https://cdn.example.com/a.jpg" alt="A different photo of a farm" width="800" height="500">
      <h2>What is it?</h2>${para('MIDDLE')}
      <figure><img src="https://cdn.example.com/u/GettyImages-2221454943.jpg?w=1600" alt="${alt}" width="2121" height="1414"></figure>
      ${para('AFTER')}<img src="https://cdn.example.com/b.jpg" alt="A third photo of a sign" width="800" height="500">
    </article></body></html>`);
    document.close();
    const cap = await captureContext('full-page', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect((html.match(/GettyImages-2221454943/g) ?? []).length).toBe(1);
    expect(html.indexOf('GettyImages-2221454943')).toBeLessThan(html.indexOf('MIDDLE'));
  });
});

describe('a video player drawn twice', () => {
  it('keeps one still when the player also paints a background poster', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Podcast</title></head><body><article>
      <h1>Podcast episode</h1>${para('BODY')}
      <div><div><div><video poster="https://example.com/frame.jpg" width="640" height="360"></video></div>
        <div style="background-image: url(https://cdn.jwplayer.com/v2/media/abc/poster.jpg)"></div>
        <div>Why the data center might never be built</div></div></div>
      ${para('AFTER')}
    </article></body></html>`);
    document.close();
    const cap = await captureContext('full-page', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect((html.match(/<img/g) ?? []).length).toBe(1);
    expect(html).not.toContain('jwplayer.com/v2/media/abc/poster.jpg"><');
  });
});
