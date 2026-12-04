// Guards htmlToMarkdown against the cast-rendering defects reported 2026-07-13:
// tweet + primal casts published a kind-30023 whose markdown was malformed —
// giant avatar images, "](https://…)" brace spills from block-content anchors,
// smashed stat digits ("852862"), and duplicate/misplaced media. The published
// markdown is what the PUBLIC feed renders (kind-30023 wins dedup over kind-1),
// and nothing rendered it through a test — so a substring assertion in
// long-form.test.ts passed while the real output was broken.
//
// These tests run the REAL converter over the exact card structures the tweet
// (extractTweet) and primal (tagPrimal) capture paths produce, asserting the
// markdown is well-formed and complete.

import { describe, it, expect } from 'vitest';
import { htmlToMarkdown } from '@/content/html-to-markdown';

// A native tweet-card with a video (poster via data-dx-src), a photo, and a
// full engagement footer — matches extractTweet's bodyHtml shape.
const TWEET_CARD = `<div class="tweet-card tweet-card--native">
  <div class="tweet-header">
    <img class="tweet-avatar" src="data:image/png;base64,AAAA" alt="CIA" width="48" height="48">
    <div class="tweet-author"><span class="tweet-name">CIA</span><span class="tweet-handle">@CIA</span></div>
  </div>
  <div class="tweet-text">Havana, Cuba</div>
  <a class="tweet-video" href="https://x.com/CIA/status/123" style="max-width:100%">
    <img src="data:image/jpeg;base64,BBBB" alt="Video thumbnail" class="tweet-video-poster" data-dx-src="https://pbs.twimg.com/poster.jpg">
    <div class="tweet-video-play" aria-label="Play video"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></div>
    <span class="tweet-video-duration">0:47</span>
  </a>
  <div class="tweet-photo"><img src="data:image/jpeg;base64,CCCC" alt="Image" data-dx-src="https://pbs.twimg.com/photo1.jpg"></div>
  <div class="tweet-footer"><a class="tweet-date" href="https://x.com/CIA/status/123">11:57 PM · May 14, 2026</a><span class="tweet-date">4.1M Views</span><span class="tweet-stats"><span class="tweet-stat" aria-label="Reply"><svg><path/></svg><span class="tweet-stat-count">1.3K</span></span><span class="tweet-stat" aria-label="Repost"><svg><path/></svg><span class="tweet-stat-count">7K</span></span><span class="tweet-stat" aria-label="Like"><svg><path/></svg><span class="tweet-stat-count">43K</span></span></span></div>
</div>`;

// A primal note-card with an avatar header, an embedded quote-note (one big
// <a class="dx-quote"> with block children), and a dx-stats row whose counts
// live in separate whitespace-less leaf nodes — matches tagPrimal's shape.
const PRIMAL_CARD = `<div class="dx-post">
  <div class="dx-header"><img alt="avatar" src="data:image/png;base64,AAAA" width="42" height="42" data-dx-src="https://r2.primal.net/avatar.jpg"><span>Gigi</span></div>
  <div>Terrible idea. Harmful concept. Users will get rekt.</div>
  <a class="dx-quote" href="https://primal.net/e/note1">
    <div class="dx-header"><img alt="avatar" src="data:image/png;base64,BBBB" width="26" height="26" data-dx-src="https://r2.primal.net/vitor.jpg"><span>Vitor Pamplona</span></div>
    <div>The concept of a public wallet is very interesting and we need to explore more.</div>
  </a>
  <div class="dx-stats"><div><div>8</div></div><div><div>528</div></div><div><div>62</div></div></div>
</div>`;

// Structural invariants every well-formed cast markdown must satisfy. These are
// the exact failure signatures from the bug report.
function assertNoMarkdownDefects(md: string): void {
  // 1. No literal link/image brace spill. A "](url)" is only valid when a "["
  //    opener sits on the SAME line before it (possibly another "]("  from a
  //    nested [![alt](img)](href) between them). If the nearest "[" before the
  //    "](" is on an earlier line, an anchor with block content broke
  //    turndown's link emission and the "](url)" spilled as literal text.
  const lines = md.split('\n');
  for (const line of lines) {
    let searchFrom = 0;
    let closeIdx: number;
    while ((closeIdx = line.indexOf('](', searchFrom)) !== -1) {
      const before = line.slice(0, closeIdx);
      const hasOpener = before.includes('[');
      expect(hasOpener, `brace spill in line "${line.trim()}" — "](" with no "[" opener on the same line`)
        .toBe(true);
      searchFrom = closeIdx + 2;
    }
  }
  // 2. No data: URIs (private + oversize for relays).
  expect(md).not.toContain('data:image');
}

describe('cast markdown — tweet card', () => {
  const md = htmlToMarkdown(TWEET_CARD);

  it('is free of markdown defects (brace spills, data URIs)', () => {
    assertNoMarkdownDefects(md);
  });

  it('separates the author name from the handle', () => {
    // "CIA@CIA" (glued) is the bug; "**CIA** @CIA" is correct.
    expect(md).not.toMatch(/CIA@CIA/);
    expect(md).toMatch(/CIA\*{0,2}\s+@CIA/);
  });

  it('renders the video poster as a nested linked image, no spill', () => {
    // A linked poster is valid nested markdown: [![alt](img)](href).
    expect(md).toContain('[![Video thumbnail](https://pbs.twimg.com/poster.jpg)](https://x.com/CIA/status/123)');
  });

  it('renders the photo inline after the tweet text', () => {
    expect(md).toContain('![Image](https://pbs.twimg.com/photo1.jpg)');
    expect(md.indexOf('Havana')).toBeLessThan(md.indexOf('photo1.jpg'));
  });

  it('keeps a stat row with separators, not smashed digits', () => {
    expect(md).toContain('💬 1.3K');
    expect(md).toContain('🔁 7K');
    expect(md).toContain('❤️ 43K');
    expect(md).toContain('4.1M Views');
    expect(md).toContain('11:57 PM · May 14, 2026');
    // The stats must not glue into "1.3K7K43K".
    expect(md).not.toMatch(/1\.3K7K/);
  });

  it('drops the avatar (never a full-width markdown image)', () => {
    // The only images are the poster + the photo, never the 48px avatar.
    const images = md.match(/!\[[^\]]*\]\([^)]+\)/g) ?? [];
    expect(images).toHaveLength(2);
  });
});

describe('cast markdown — primal note card', () => {
  const md = htmlToMarkdown(PRIMAL_CARD);

  it('is free of markdown defects (brace spills, data URIs)', () => {
    assertNoMarkdownDefects(md);
  });

  it('drops avatars — no images at all in a text-only note', () => {
    expect(md).not.toMatch(/!\[/);
    expect(md).not.toContain('r2.primal.net');
  });

  it('renders the embedded quote-note as a blockquote, not a broken link', () => {
    expect(md).toContain('Vitor Pamplona');
    expect(md).toContain('public wallet');
    // The quote's paragraphs are blockquoted.
    expect(md).toMatch(/^>\s*.*public wallet/m);
    // No "](https://primal.net/e/note1)" spill from the card anchor.
    expect(md).not.toContain('](https://primal.net/e/note1)');
  });

  it('emits the engagement counts separated, not glued ("852862")', () => {
    expect(md).not.toContain('852862');
    expect(md).toContain('8 · 528 · 62');
  });

  it('keeps the primary note body text', () => {
    expect(md).toContain('Terrible idea. Harmful concept.');
  });
});

// ── Finding 2: byline glue — name/handle/time run together ─────────────────
// The name/handle/time (and YouTube channel/subscriber) leaves have NO
// whitespace between them, so flattening textContent glues them.
describe('cast markdown — byline leaf separation', () => {
  it('separates a primal name + handle + time byline with " · "', () => {
    const card = `<div class="dx-post">
      <div class="dx-header"><img class="dx-avatar" alt="avatar" src="data:image/png;base64,AAAA" data-dx-src="https://r2.primal.net/a.jpg"><span>Gigi</span><span>dergigi.com</span><span>1 mo.</span></div>
      <div>Body text here.</div>
    </div>`;
    const md = htmlToMarkdown(card);
    expect(md).not.toContain('Gigidergigi.com');
    expect(md).toContain('**Gigi · dergigi.com · 1 mo.**');
  });

  it('separates a YouTube channel + subscriber byline column', () => {
    const card = `<div class="dx-post">
      <div class="dx-byline-col"><div class="dx-byline-row dx-byline-row--sub"><a href="https://youtube.com/@jawed">jawed</a></div><div class="dx-byline-row dx-byline-row--author">6.3M subscribers</div></div>
      <div>Me at the zoo.</div>
    </div>`;
    const md = htmlToMarkdown(card);
    expect(md).not.toContain('jawed6.3M subscribers');
    expect(md).toContain('**jawed · 6.3M subscribers**');
  });
});

// ── Finding 4: large avatars / logos must not survive as full-width images ──
describe('cast markdown — avatar/logo image drop', () => {
  it('drops a >72px avatar inside a dx-header (no image emitted)', () => {
    const card = `<div class="dx-post">
      <div class="dx-header"><img alt="Profile photo" width="100" height="100" src="data:image/png;base64,AAAA" data-dx-src="https://cdn.example.com/user-avatar-big.jpg"><span>Jane</span></div>
      <div>Some text.</div>
    </div>`;
    const md = htmlToMarkdown(card);
    expect(md).not.toMatch(/!\[/);
    expect(md).not.toContain('user-avatar-big.jpg');
  });

  it('drops an infobox logo by filename even when large (no top logo image)', () => {
    // Wikipedia-infobox-style logo: large, no size attrs, filename says "logo".
    const html = `<div>
      <img src="https://upload.wikimedia.org/Bitcoin_logo.svg" alt="Bitcoin logo">
      <p>Bitcoin is a decentralized digital currency.</p>
    </div>`;
    const md = htmlToMarkdown(html);
    expect(md).not.toContain('Bitcoin_logo.svg');
    expect(md).toContain('decentralized digital currency');
  });

  it('keeps a genuine content image', () => {
    const html = `<figure><img src="https://cdn.example.com/chart-2026.png" alt="revenue chart"></figure>`;
    const md = htmlToMarkdown(html);
    expect(md).toContain('![revenue chart](https://cdn.example.com/chart-2026.png)');
  });
});

// ── Finding 5: tables convert to GFM (base turndown drops them) ─────────────
describe('cast markdown — GFM tables', () => {
  it('renders a key/value infobox table as a GFM table (synth header)', () => {
    const html = `<table>
      <tr><td>Symbol</td><td>₿</td></tr>
      <tr><td>Plural</td><td>bitcoins</td></tr>
    </table>`;
    const md = htmlToMarkdown(html);
    // GFM delimiter row proves it's a table, not a flattened column of terms.
    expect(md).toMatch(/\|\s*---\s*\|\s*---\s*\|/);
    expect(md).toMatch(/\|\s*Symbol\s*\|\s*₿\s*\|/);
    expect(md).toMatch(/\|\s*Plural\s*\|\s*bitcoins\s*\|/);
    // Never a bare single-column list of terms.
    expect(md).not.toMatch(/^\s*Symbol\s*$/m);
  });

  it('renders a <th> heading-row table with that header', () => {
    const html = `<table>
      <tr><th>Year</th><th>Price</th></tr>
      <tr><td>2020</td><td>$7k</td></tr>
    </table>`;
    const md = htmlToMarkdown(html);
    expect(md).toMatch(/\|\s*Year\s*\|\s*Price\s*\|/);
    expect(md).toMatch(/\|\s*2020\s*\|\s*\$7k\s*\|/);
  });

  // paulgraham.com holds each whole essay in one <td>, paragraphs split by <br><br>.
  it('unwraps a single-cell LAYOUT table, keeping its paragraph breaks', () => {
    const html = `<table><tr><td><font>First paragraph ends by making it.<br><br>Partly my goal was a guide.<br><br>Third.</font></td></tr></table>`;
    const md = htmlToMarkdown(html);
    expect(md).not.toMatch(/\|/);
    expect(md).not.toMatch(/it\.Partly/);
    expect(md).toMatch(/making it\.\n\nPartly my goal/);
  });

  it('unwraps a multi-cell table whose cell holds multi-paragraph prose', () => {
    const para = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(6);
    const html = `<table><tr><td><img src="https://example.com/nav.gif" width="69" height="357"></td><td>${para}<br><br>${para}</td></tr></table>`;
    const md = htmlToMarkdown(html);
    expect(md).not.toMatch(/\|\s*---/);
    expect(md).toMatch(/elit\.\n\nLorem/);
  });

  it('keeps a data table whose cells carry single <br>s as GFM', () => {
    const html = `<table>
      <tr><td>Address</td><td>1 Main St<br>Springfield</td></tr>
      <tr><td>Phone</td><td>555-0100</td></tr>
    </table>`;
    const md = htmlToMarkdown(html);
    expect(md).toMatch(/\|\s*---\s*\|\s*---\s*\|/);
    expect(md).toMatch(/\|\s*Phone\s*\|\s*555-0100\s*\|/);
  });
});

// ── Finding 1: Bluesky facet wall — glued hashtags/mentions ─────────────────
describe('cast markdown — bsky facet separation', () => {
  // Bluesky body: hashtags/mentions are separate inline <a>s with no whitespace
  // between them (and the same tag can repeat back-to-back).
  const BSKY_CARD = `<div class="dx-post">
    <div class="dx-header"><img class="dx-avatar" alt="avatar" src="data:image/png;base64,AAAA"><span>News</span></div>
    <div class="dx-body"><span>Breaking:</span><a href="https://bsky.app/hashtag/TRCMP">#TRCMP</a><a href="https://bsky.app/hashtag/TRCMP">#TRCMP</a><a href="https://bsky.app/hashtag/RCMP">#RCMP</a></div>
  </div>`;
  const md = htmlToMarkdown(BSKY_CARD);

  it('is free of markdown defects', () => {
    assertNoMarkdownDefects(md);
  });

  it('separates adjacent facets instead of gluing them into a wall', () => {
    expect(md).not.toContain('#TRCMP#TRCMP');
    expect(md).not.toContain('#TRCMP#RCMP');
    expect(md).not.toContain('Breaking:#TRCMP');
  });

  it('collapses a consecutive duplicate hashtag facet', () => {
    // "#TRCMP" appears twice back-to-back in the source; only one survives.
    const occurrences = (md.match(/#TRCMP\b/g) ?? []).length;
    expect(occurrences).toBe(1);
    expect(md).toContain('#RCMP');
  });
});

// A blob-backed video card: the poster is a canvas grab off an MSE stream, so
// it exists ONLY as a data: URI and carries no data-dx-src. Snapchat /web and
// Instagram reels both produce this shape.
describe('blob-backed video card (no http poster)', () => {
  const BLOB_VIDEO_CARD = `<div class="dx-post">
    <a class="tweet-video" href="https://www.snapchat.com/@mkido">
      <img src="data:image/jpeg;base64,AAAA" alt="Video thumbnail" class="tweet-video-poster">
      <div class="tweet-video-play" aria-label="Play video"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></div>
    </a>
    <div class="dx-stats"><span>2.4M</span><span>32K</span></div>
  </div>`;
  const md = htmlToMarkdown(BLOB_VIDEO_CARD);

  it('is free of markdown defects', () => {
    assertNoMarkdownDefects(md);
  });

  // The whole card used to vanish: the poster rule required an http(s) URL and
  // returned '' otherwise, so a Snapchat /web cast rendered as bare counts
  // ("2.4M / M'kido / 32K") with no video while the CLIP showed it correctly.
  it('keeps a playable link instead of dropping the card', () => {
    expect(md).toContain('https://www.snapchat.com/@mkido');
  });

  // A cast must never carry base64 art — far too large for a relay.
  it('never embeds the data: poster', () => {
    expect(md).not.toContain('data:image');
    expect(md).not.toContain('base64');
  });
});

// ── Phase 2: whitespace corruption at inline-element boundaries ─────────────
// separateInlineFacets inserted a space between ANY two adjacent inline
// elements. A syntax highlighter emits one <span> per token with no whitespace
// between them, so every token boundary was padded across ~14 sweep domains
// ("apiVersion : v1", "r . json ( )", "type Trim < S extends string > ="). The
// same happened in PROSE wherever a punctuation span sat flush against a word
// (wiktionary's "( nonstandard )"). Two guards now rule those boundaries out:
// a <pre>/<code> ancestor, and a punctuation-only element on either side.
describe('cast markdown — inline-boundary whitespace (Phase 2)', () => {
  // One <span> per token, no whitespace between them: what Prism/Rouge/
  // highlight.js emit, and the shape that broke kubernetes-docs/pypi/crates-io.
  const tok = (t: string) => `<span class="tok">${t}</span>`;

  it('leaves highlighted YAML token boundaries alone', () => {
    const md = htmlToMarkdown(
      `<pre class="highlight"><code class="language-yaml">${tok('apiVersion')}${tok(':')} ${tok('v1')}
${tok('kind')}${tok(':')} ${tok('Pod')}</code></pre>`,
    );
    expect(md).toContain('apiVersion: v1');
    expect(md).toContain('kind: Pod');
    expect(md).not.toContain('apiVersion :');
  });

  it('leaves highlighted Python call syntax alone', () => {
    const md = htmlToMarkdown(
      `<pre><code>${tok('data')} ${tok('=')} ${tok('r')}${tok('.')}${tok('json')}${tok('(')}${tok(')')}</code></pre>`,
    );
    expect(md).toContain('data = r.json()');
    expect(md).not.toContain('r . json');
  });

  it('leaves highlighted TypeScript generics alone', () => {
    const md = htmlToMarkdown(
      `<pre><code>${tok('type')} ${tok('Trim')}${tok('<')}${tok('S')} ${tok('extends')} ${tok('string')}${tok('>')}</code></pre>`,
    );
    expect(md).toContain('Trim<S extends string>');
    expect(md).not.toContain('< S extends');
  });

  it('leaves an INLINE <code> span alone', () => {
    const md = htmlToMarkdown(
      `<p>Call <code>${tok('r')}${tok('.')}${tok('json')}${tok('(')}${tok(')')}</code> to decode.</p>`,
    );
    expect(md).toContain('`r.json()`');
  });

  // The prose half — no preformatted ancestor, so the punctuation-only guard
  // is what rules it out (wiktionary: "( nonstandard )", "Audio ( US ) :").
  it('leaves punctuation flush against prose words', () => {
    const md = htmlToMarkdown(
      `<p>required ${tok('(')}${tok('nonstandard')}${tok(')')} on older clusters.</p>`,
    );
    expect(md).toContain('required (nonstandard) on older clusters.');
  });

  // Counter-guards: the separations the pass exists for must SURVIVE. A
  // blanket "stop inserting spaces" fix would reglue these.
  it('still separates a BBC-style two-span byline', () => {
    const md = htmlToMarkdown('<div><span>Imran Rahman-Jones</span><span>Technology reporter</span></div>');
    expect(md).toContain('Imran Rahman-Jones Technology reporter');
  });

  it('still separates adjacent prose anchors', () => {
    const md = htmlToMarkdown('<p>See <a href="/a">the docs</a><a href="/b">and the guide</a> now.</p>');
    expect(md).not.toContain('the docsand the guide');
  });

  // A plain (unhighlighted) block is a single text node — it was always
  // correct, and is the on-page counter-example that proved the cause was
  // element boundaries rather than "code".
  it('leaves a plain shell block untouched', () => {
    const md = htmlToMarkdown('<pre><code>kubectl apply -f pod.yaml\nkubectl get pods --namespace default</code></pre>');
    expect(md).toContain('kubectl apply -f pod.yaml');
    expect(md).toContain('kubectl get pods --namespace default');
  });
});

// A <pre> whose line breaks are STRUCTURAL, not textual: each line is a block
// wrapper ending in <br> (react.dev's shape, and any Shiki/Sandpack-style
// renderer). Both the bare-<pre> rule and turndown's own fenced-code rule read
// textContent, which ignores both — so the whole block collapsed onto one line.
describe('cast markdown — structural line breaks inside <pre>', () => {
  it('restores one line per <div>…<br> wrapper', () => {
    const md = htmlToMarkdown(
      '<pre><code>' +
      '<div><span>[</span><br></div>' +
      '<div>  <span>{</span> <span>name</span><span>:</span> <span>"Apple"</span> <span>}</span><span>,</span><br></div>' +
      '<div><span>]</span><br></div>' +
      '</code></pre>',
    );
    expect(md).toContain('[\n');
    expect(md).toContain('{ name: "Apple" },');
    expect(md).not.toContain('[  { name');
  });

  // Only <pre> is touched — elsewhere turndown's own block handling emits the
  // breaks, and appending newlines would disturb ordinary prose.
  it('leaves a <br> in prose to turndown', () => {
    const md = htmlToMarkdown('<p>First line<br>Second line</p>');
    expect(md).toContain('First line');
    expect(md).toContain('Second line');
  });
});

// A direct-file video card (primal): the poster is a canvas grab whose only
// http URL, in data-dx-src, is the .mp4 itself — never publish that as an image.
describe('direct-file video card (poster url is the video)', () => {
  const MP4 = 'https://r2a.primal.net/uploads2/1/76/d9/abc.mp4';
  const md = htmlToMarkdown(`<div class="dx-post">
    <a class="tweet-video" href="${MP4}">
      <img src="data:image/jpeg;base64,AAAA" alt="Video" class="tweet-video-poster" data-dx-src="${MP4}">
      <div class="tweet-video-play">▶</div>
    </a>
  </div>`);

  it('emits a watch link, not a broken ![](…mp4) image', () => {
    assertNoMarkdownDefects(md);
    expect(md).toContain(`[▶ Watch video](${MP4})`);
    expect(md).not.toContain('![');
  });

  it('drops emphasis markers around punctuation alone', () => {
    const out = htmlToMarkdown('<p>Kimon de Greef<strong>,</strong> a writer<em>,</em> lives in <strong>Cape Town</strong>.</p>');
    expect(out).toContain('Kimon de Greef, a writer, lives in **Cape Town**.');
  });

  it('escapes a literal tilde and encodes a space in a link address', () => {
    const out = htmlToMarkdown('<p>Highs 21~28도 / 31~38도, and <a href="https://www.britannica.com/dictionary/vice versa">vice versa</a>.</p><p><del>gone</del></p>');
    expect(out).toContain('21\\~28도 / 31\\~38도');
    expect(out).toContain('(https://www.britannica.com/dictionary/vice%20versa)');
    expect(out).toMatch(/~+gone~+/); // real strikethrough still works
  });

  it('writes an exponent as ^n and leaves a footnote marker alone', () => {
    const out = htmlToMarkdown('<p>A = P(1 + i)<sup>n</sup> and x<sup>2k</sup>, as shown.<sup><a href="https://e.org/#cite-3">[3]</a></sup></p>');
    expect(out).toContain('(1 + i)^n');
    expect(out).toContain('x^(2k)');
    expect(out).toMatch(/\[\\?\[3\\?\]\]\(https:\/\/e\.org\/#cite-3\)/);
  });

  // An alt is a chrome label only when short: a photo described as showing a logo is content.
  it('keeps a photo whose description mentions a logo, drops a "Company logo" image', () => {
    const out = htmlToMarkdown(`<p>Show</p>
      <img src="https://i.example.com/runway.jpg" alt="A model carrying a surfboard with the LV logo" width="445" height="297">
      <img src="https://i.example.com/brand.png" alt="Company logo" width="200" height="60">`);
    expect(out).toContain('runway.jpg');
    expect(out).not.toContain('brand.png');
  });

  // engadget's Pros/Cons are icon-bulleted lists the tagger marks dx-stats.
  it('keeps a dx-stats list of phrases as a list', () => {
    const out = htmlToMarkdown(`<p>Verdict</p><figure><figcaption>Cons</figcaption><ul class="dx-stats">
      <li><svg></svg>Bulky</li><li><svg></svg>Not the most powerful hardware</li>
      <li><svg></svg>Doesn't officially support every Steam game</li></ul></figure>`);
    expect(out).toMatch(/-\s+Not the most powerful hardware/);
    expect(out).toMatch(/-\s+Bulky/);
  });

  // businessinsider names the video by a query, not an extension.
  it('treats a ?format=mp4 still the same way', () => {
    const url = 'https://i.example.com/6a4d277a965805a2c542da41?width=400&format=mp4';
    const out = htmlToMarkdown(`<p>Series</p><img src="data:image/jpeg;base64,AAAA" alt="Video" data-dx-src="${url}">`);
    expect(out).toContain(`[▶ Video](${url})`);
    expect(out).not.toContain('![');
  });
});

describe('cast markdown — image-only list items', () => {
  // etsy's gallery thumbnail rail: each 60px thumbnail is chrome-sized, so each item printed a bare bullet.
  it('drops items left holding only chrome-sized images, keeps real items', () => {
    const thumb = (n: number) => `<li><img src="https://i.example.com/t${n}.jpg" alt="Wallet view ${n}" width="60" height="60"></li>`;
    const out = htmlToMarkdown(`<p>Listing</p><ul>${thumb(1)}${thumb(2)}${thumb(3)}</ul>
      <ul><li>Handmade</li><li><img src="https://i.example.com/i.png" width="16" height="16"></li><li>Ships in 2 days</li></ul>`);
    expect(out).not.toMatch(/^\s*-\s*$/m);
    expect(out).toMatch(/-\s+Handmade/);
    expect(out).toMatch(/-\s+Ships in 2 days/);
  });
});

describe('cast markdown — nested tables', () => {
  it('unwraps a frame table and converts the table inside it (wikivoyage climate chart)', () => {
    const cell = (a: string, b: string) => `<td><div><div><span>${a}</span></div> <div><span>${b}</span></div></div></td>`;
    const out = htmlToMarkdown(`<p>Climate</p><table><tbody><tr><th>Kyoto</th></tr><tr><th>Climate chart</th></tr>
      <tr><td><table><tbody><tr><td>J</td><td>F</td><td>M</td></tr><tr>${cell('50', '9')}${cell('70', '10')}${cell('10', '14')}</tr></tbody></table></td></tr></tbody></table>`);
    expect(out).not.toMatch(/JFM/);
    expect(out).toContain('| J | F | M |');
    expect(out).toContain('| 50 9 | 70 10 | 10 14 |');
  });
});

describe('cast markdown — links inside inline code', () => {
  it('turns a code-wrapped link into a link around code, and unwraps mixed code (github commit titles)', () => {
    const out = htmlToMarkdown(`<p>Commits</p><div><code>
      <a href="https://github.com/o/r/commit/093f76a">Add tests</a>
    </code></div><p>See <code>run <a href="https://x.example/a">a</a> then <a href="https://x.example/b">b</a></code> now.</p>`);
    expect(out).toContain('[`Add tests`](https://github.com/o/r/commit/093f76a)');
    expect(out).toContain('[a](https://x.example/a)');
    expect(out).not.toMatch(/`\[[^\]]*\]\(/);
  });
});

describe('cast markdown — links in data-table cells', () => {
  it('keeps a cell link as a markdown link, escaping brackets and pipes', () => {
    const out = htmlToMarkdown(`<p>Tracks</p><table><tbody>
      <tr><th><span>Song</span><p>title of the track</p></th><th>Time</th></tr>
      <tr><td>1 <a href="https://music.example/s/1">Speak to Me</a>.</td><td>1:04</td></tr>
      <tr><td>2 <a href="https://music.example/s/2">Breathe [In | Air]</a></td><td>2:49</td></tr>
    </tbody></table>`);
    expect(out).toContain('| Song title of the track | Time |');
    expect(out).toContain('| 1 [Speak to Me](https://music.example/s/1). | 1:04 |');
    expect(out).toContain('[Breathe \\[In \\| Air\\]](https://music.example/s/2)');
  });
});

describe('cast markdown — repeated flex rows', () => {
  it('writes each dx-row as one line, nested rows included (YouTube Music track rows)', () => {
    const row = (n: number, t: string, d: string) =>
      `<div class="dx-row"><div>${n}</div><div class="dx-row"><div><a href="https://music.example/${n}">${t}</a></div><div>6.2M plays</div></div><div>${d}</div></div>`;
    const out = htmlToMarkdown(`<p>Tracks</p>${row(1, 'Speak to Me', '1:06')}${row(2, 'Breathe', '2:50')}`);
    expect(out).toContain('1 · [Speak to Me](https://music.example/1) · 6.2M plays · 1:06');
    expect(out).toContain('2 · [Breathe](https://music.example/2) · 6.2M plays · 2:50');
  });
});

describe('cast markdown — images in data-table cells', () => {
  it('keeps a content image in its cell and drops a chrome icon', () => {
    const out = htmlToMarkdown(`<p>Bio</p><table><tbody>
      <tr><th colspan="2">Alan Turing</th></tr>
      <tr><td colspan="2"><img src="data:image/jpeg;base64,AAAA" data-dx-src="https://upload.example.org/Alan_Turing_(1951).jpg" alt="Turing | 1951" width="220" height="300"><div>Turing in 1951</div></td></tr>
      <tr><th>Born</th><td><img src="https://upload.example.org/flag.png" width="16" height="11">23 June 1912</td></tr>
      <tr><th>Died</th><td>7 June 1954</td></tr></tbody></table>`);
    expect(out).toContain('![Turing 1951](https://upload.example.org/Alan_Turing_(1951).jpg) Turing in 1951');
    expect(out).not.toContain('flag.png');
    expect(out).toContain('| Born | 23 June 1912 |');
  });
});

describe('cast markdown — stats rows with dates and labels', () => {
  it('keeps a date and a labelled count whole, and still reduces a bare icon count', () => {
    const out = htmlToMarkdown(`<p>Lyrics</p><div class="dx-stats"><span><svg></svg><span>Jul. 27, 1987</span></span>
      <span><svg></svg><span>1 viewer</span></span><span><svg></svg><span>3.2M views</span></span><span><span>❤ 12</span></span></div>`);
    expect(out).toContain('Jul. 27, 1987 · 1 viewer · 3.2M views · 12');
  });
});

describe('cast markdown — stats rows of label/value pairs', () => {
  it('keeps each label with its value and drops a pair with no number (imdb)', () => {
    const out = htmlToMarkdown(`<p>The Shawshank Redemption</p><div class="dx-stats">
      <div class="dx-kv"><div class="dx-kv-label">IMDb RATING</div><a class="dx-kv-value" href="https://imdb.example/ratings"><span><span>9.3</span> <span>/10</span></span><div>3.3M</div></a></div>
      <div class="dx-kv"><div class="dx-kv-label">YOUR RATING</div><div class="dx-kv-value">Rate</div></div>
      <div class="dx-kv"><div class="dx-kv-label">POPULARITY</div><div class="dx-kv-value">64</div></div></div>`);
    expect(out).toContain('IMDb RATING 9.3/10 3.3M · POPULARITY 64');
    expect(out).not.toContain('Rate');
  });
});
