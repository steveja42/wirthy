// tagBoardGameGeek: Tier 1 took the description's <article>, losing the game header
// (rating, rank, players, time, weight, credits) in a sibling branch. The page also
// renders a loading-skeleton .game-header with its own <h1> inside an .ng-hide wrapper.
import { describe, it, expect, afterEach } from 'vitest';
import { captureContext, __setTestHostOverride } from '@/content/capture';
import { htmlToMarkdown } from '@/content/html-to-markdown';

const desc = '<p>' + 'Gloomhaven is a game of Euro-inspired tactical combat in a persistent world of shifting motives. '.repeat(5) + '</p>';

describe('tagBoardGameGeek', () => {
  afterEach(() => __setTestHostOverride(null));

  it('keeps the game header with the description, title first, and drops the rest of the page', async () => {
    __setTestHostOverride('boardgamegeek.com');
    document.open();
    document.write(`<!doctype html><html><head><title>Gloomhaven | Board Game | BoardGameGeek</title></head><body>
      <header><nav><a href="/">SITE-NAV</a></nav></header>
      <main id="mainbody"><div><div class="content">
        <div class="ng-hide"><div class="game-header"><div class="game-header-body"><h1>SKELETON-TITLE</h1></div></div></div>
        <div class="game-header"><div class="game-header-image"><a href="/image/1"><img src="https://cf.geekdo-images.com/box.jpg" alt="Gloomhaven Cover Artwork" width="246" height="300"></a></div>
          <div class="game-header-body">
            <div class="game-header-ranks"><div>Rank: <ul class="ranks"><li class="rank"><span class="rank-title">Overall</span> <a class="rank-value" href="/r">4</a></li></ul>
              <ul class="ranks"><li class="rank"><span class="rank-title">Thematic</span> <a class="rank-value" href="/t">2</a></li></ul></div></div>
            <div class="game-header-title"><div class="game-header-title-rating"><div class="rating-overall"><a href="/ratings"><span>8.5</span><span class="ng-hide">--</span></a></div></div>
              <div class="game-header-title-info"><hgroup><h1><a href="/boardgame/174430/gloomhaven"><span>Gloomhaven</span></a> <span class="game-year">(2017)</span></h1><p>Vanquish monsters with strategic cardplay.</p></hgroup></div></div>
            <div class="game-header-gameplay"><ul class="gameplay"><li class="gameplay-item"><p class="gameplay-item-primary">1–4 Players</p>
              <div class="gameplay-item-secondary"><button class="btn">Community: 1–4</button></div></li>
              <li class="gameplay-item"><p class="gameplay-item-primary">Weight: 3.92 / 5</p></li></ul></div>
            <div class="game-header-credits"><ul><li><h4><strong>Designer</strong></h4> <a href="/designer/1">Isaac Childres</a></li></ul></div>
            <div class="game-header-primary-actions"><button>Add to Collection</button><a href="#buy">BUY-BUTTON</a></div>
          </div></div>
        <nav id="primary_tabs"><a href="/x">TABS-NAV</a></nav>
        <div><overview-module><div class="promoted-row"><a href="/v">PROMOTED-VIDEO</a></div>
          <div class="game-description"><article class="game-description-body"><div>${desc}</div></article></div>
          <div><classifications-module><h3>Classification</h3><p>Type Strategy</p></classifications-module></div>
          <div class="game-marketplace"><p>MARKETPLACE-LISTINGS from $4.97</p></div></overview-module></div>
      </div></div></main><footer><p>FOOTER-LINKS</p></footer></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    const text = new DOMParser().parseFromString(html, 'text/html').body.textContent?.replace(/\s+/g, ' ') ?? '';
    for (const kept of ['Gloomhaven (2017)', 'Rating: 8.5 / 10', 'Rank: Overall 4 · Thematic 2', '1–4 Players', 'Weight: 3.92 / 5', 'Isaac Childres', 'Euro-inspired tactical combat', 'Type Strategy']) {
      expect(text, kept).toContain(kept);
    }
    expect(text.indexOf('Gloomhaven (2017)'), 'title leads the header text').toBeLessThan(text.indexOf('Rank:'));
    for (const gone of ['SKELETON-TITLE', 'SITE-NAV', 'TABS-NAV', 'PROMOTED-VIDEO', 'MARKETPLACE-LISTINGS', 'FOOTER-LINKS', 'BUY-BUTTON', 'Community:', '--']) {
      expect(text, gone).not.toContain(gone);
    }
    expect(htmlToMarkdown(html)).toMatch(/# \[Gloomhaven\]\([^)]+\) \(2017\)/);
  });
});
