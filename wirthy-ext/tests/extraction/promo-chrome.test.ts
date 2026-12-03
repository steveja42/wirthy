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

describe('membership appeals and newsletter skip labels', () => {
  it('drops a donation tier box and the guardian/straitstimes labels, keeps a pricing table', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Funeral</title></head><body><article>
      <h1>Trump at Graham's funeral</h1>
      <div><div><svg></svg><span>Set as preferred source</span></div></div>
      ${para('FIRST')}
      <figure><a href="#EmailSignup-skip-link-23">skip past newsletter promotion</a><div><hr></div><p>after newsletter promotion</p></figure>
      ${para('SECOND')}
      <h2>Plans</h2>
      <table><tr><td>Basic</td><td>$10 monthly</td></tr><tr><td>Pro</td><td>$20 monthly</td></tr></table>
      ${para('THIRD')}
      <div style="display:contents"><div><div><span>Help Us</span> <span>Hold The Line</span></div>
        <p><span>HuffPost needs your backing to cover the stories that demand attention in 2027. As part of our year-end fundraiser, buy a membership for yourself or gift one to someone else, because independent reporting needs you.</span></p>
        <div><strong>8,963</strong> <span>of 31,000 supporters</span></div>
        <div><span><span>Support $5</span> <span>monthly</span></span><span><span>Support $10</span> <span>monthly</span></span>
          <span><span>Support $20</span> <span>monthly</span></span><span>Make a One Time Contribution</span></div>
        <a href="https://www.huffpost.com/payment-recurring">Fuel the Fight</a></div></div>
    </article></body></html>`);
    document.close();
    for (const format of ['article', 'full-page'] as const) {
      const cap = await captureContext(format, { smartArticleDetection: false, stripInlineStyles: false });
      const html = cap.bodyHtml ?? '';
      for (const k of ['FIRST', 'SECOND', 'THIRD']) expect(cap.bodyText ?? '').toContain(k);
      expect(html).not.toContain('Set as preferred source');
      expect(html).not.toContain('newsletter promotion');
      expect(html).not.toContain('Support $5');
      expect(html).not.toContain('year-end fundraiser');
      expect(html).toContain('$20 monthly');
    }
  });
});

describe('a promo line beside the headline', () => {
  it('removes the newsletter line but keeps the <h1> (straitstimes)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>NUS rare collections will be searchable | ST</title></head><body><article>
      <div><div><h1>NUS rare collections, research papers will be searchable through new AI chatbot</h1></div>
        <div><p><a href="/newsletter-signup">Sign up now:</a> Get ST's newsletters delivered to your inbox</p></div></div>
      ${para('BODY')}${para('MORE')}
    </article></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect(html).toContain('NUS rare collections, research papers');
    expect(html).not.toContain('delivered to your inbox');
  });
});

describe('recirculation rails beside their heading', () => {
  const card = (t: string) => `<a href="https://news.example.com/${t}"><div><img src="https://i.example.com/${t}.jpg" alt="${t} photo" width="768" height="512"></div><h3>${t} headline here</h3><p>A short teaser.</p></a>`;
  it('drops a Latest Stories rail container and a Top stories rail with a dek', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Story</title></head><body><article>
      <h1>The story</h1>${para('BODY')}${para('MORE')}
      <div><div><div><h6>Top stories</h6></div> <p>Explore top stories from all sections in one place</p></div>
        <div><div><div><div><img src="https://i.example.com/a.jpg" alt="Card A photo" width="180" height="320"></div><div><p>Singapore</p><h5>Card A</h5></div></div>
        <div><div><img src="https://i.example.com/b.jpg" alt="Card B photo" width="180" height="320"></div><div><p>Life</p><h5>Card B</h5></div></div></div></div></div>
      <h2> Latest Stories </h2><div>${card('alpha')}${card('beta')}${card('gamma')}</div>
    </article></body></html>`);
    document.close();
    const cap = await captureContext('full-page', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect(cap.bodyText ?? '').toContain('MORE');
    for (const k of ['Top stories', 'Card A', 'Latest Stories', 'alpha headline']) expect(html).not.toContain(k);
  });

  it('drops a rail whose teasers never loaded (axios placeholder tiles)', async () => {
    const tile = `<li><div><div><img src="https://i.example.com/placeholder.png" alt="" width="92" height="54"></div></div></li>`;
    document.open();
    document.write(`<!doctype html><html><head><title>Story</title></head><body><article>
      <h1>The story</h1>${para('BODY')}${para('MORE')}
      <div><h5>What to read next</h5><div><ul>${tile.repeat(5)}</ul></div></div>
    </article></body></html>`);
    document.close();
    const cap = await captureContext('full-page', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect(cap.bodyText ?? '').toContain('MORE');
    expect(html).not.toContain('What to read next');
    expect(html).not.toContain('placeholder.png');
  });
});

describe('a sentence around an icon link', () => {
  it('marks the div as prose so the icon-row flex does not split it into columns', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Air taxis</title></head><body><article>
      <h1>Air taxis</h1>${para('LEAD')}
      <div>Archer Aviation <a href="https://www.reuters.com/markets/companies/ACHR.N">(ACHR.N)<svg viewBox="0 0 32 32"><path d="M1 1h4"></path></svg></a> CEO Adam Goldstein compared the rollout of eVTOLs to Waymo.</div>
      <div><a href="/share"><svg viewBox="0 0 32 32"><path d="M1 1h4"></path></svg></a> 12 comments</div>
      ${para('TAIL')}
    </article></body></html>`);
    document.close();
    const cap = await captureContext('full-page', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect(html).toMatch(/<div class="dx-prose-wrap">Archer Aviation/);
    expect(html).not.toMatch(/<div class="dx-prose-wrap">\s*<a href="[^"]*share/);
  });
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
