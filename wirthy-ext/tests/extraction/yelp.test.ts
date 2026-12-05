// tagYelp on a business page opened directly (no search overlay). The header and
// <main> share a page wrapper with the logo, footer and "Browse nearby" link lists,
// which all shipped in the clip. Selector-only, so it runs under jsdom.
import { describe, it, expect, afterEach } from 'vitest';
import { captureContext, __setTestHostOverride } from '@/content/capture';

const review = (who: string) => `<li><p>${who}</p><p>${`${who} loved the injera and the lamb tibs, and the service was friendly. `.repeat(4)}</p>
  <div data-testid="reactions-wrapper--${who}"><div role="button" aria-label="Helpful (0 reactions)"><span>Helpful</span> <span>0</span>
  <div aria-hidden="true"><span>Helpful</span> <span>1</span></div></div></div></li>`;
const photo = (n: number) => `<div><img src="https://s3-media0.fl.yelpcdn.com/bphoto/p${n}/l.jpg" alt="Photo ${n}" width="300" height="400"></div>`;

describe('tagYelp on a directly opened business page', () => {
  afterEach(() => __setTestHostOverride(null));

  it('keeps the header, main column and business box, and drops the page chrome', async () => {
    __setTestHostOverride('www.yelp.com');
    document.open();
    document.write(`<!doctype html><html><head><title>Lalibela Ethiopian Restaurant - Portland - Yelp</title></head><body>
      <yelp-react-root><div><div>
        <div><div data-testid="logo"><a href="/">YELP-LOGO</a></div></div>
        <div data-testid="photoHeader"><h1>Lalibela Ethiopian Restaurant</h1><p>4.7 (80 reviews) Claimed Ethiopian Open 11:00 AM - 9:00 PM</p>
          <div><div>${photo(1)}${photo(2)}${photo(3)}${photo(4)}</div></div></div>
        <div><div><div data-testid="main-content"><main id="main-content">
          <section aria-label="Menu"><h3>Menu</h3><p>Family Combo $50.00</p></section>
          <div><p>Do you recommend this business?</p><button>Yes</button><button>No</button><button>Maybe</button></div>
          <section><div data-testid="AdBizDetailsMainPassport"><p>You might also consider</p><p>SPONSORED-THAI 3.9 (316 reviews)</p></div></section>
          <section aria-label="Recommended reviews"><h2>Recommended reviews</h2><ul>${review('Mahogani')}${review('Robert')}</ul></section>
        </main></div>
        <div data-testid="sidebar-content"><aside><div data-testid="cookbook-island"><p>Phone number (503) 660-9327</p></div></aside></div></div>
        <section><h3>Browse nearby</h3><a href="/a">Ramen near Lalibela</a> <a href="/b">Soup near Lalibela</a></section></div>
        <div><footer><p>FOOTER-COPYRIGHT 2004-2026 Yelp Inc.</p></footer></div>
      </div></div></yelp-react-root></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    const text = new DOMParser().parseFromString(html, 'text/html').body.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Lalibela Ethiopian Restaurant');
    expect(text).toContain('Family Combo');
    expect(text).toContain('Robert loved the injera');
    expect(text).toContain('Phone number');
    expect(html, 'the first header photo is the hero').toContain('p1/l.jpg');
    expect(html, 'the rest of the strip').not.toContain('p2/l.jpg');
    for (const gone of ['YELP-LOGO', 'Browse nearby', 'FOOTER-COPYRIGHT', 'SPONSORED-THAI', 'recommend this business', 'Helpful 1']) {
      expect(text, gone).not.toContain(gone);
    }
  });
});
