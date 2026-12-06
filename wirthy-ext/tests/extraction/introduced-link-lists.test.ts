// The tag/category link-list pass took any list of 4+ short links, which also emptied
// wikipedia's infobox values ("Known for"), github's "several sections:" list and python
// docs' captioned reference lists. A list something introduces is content; tag strips go.

import { describe, it, expect } from 'vitest';
import { captureContext, convertMath, __setTestHostOverride, __setTestPathOverride } from '@/content/capture';
import { htmlToMarkdown } from '@/content/html-to-markdown';

const p = `<p>${'Turing was a mathematician and computer scientist who formalised computation. '.repeat(4)}</p>`;
const links = (pfx: string, n: number) =>
  `<ul>${Array.from({ length: n }, (_, i) => `<li><a href="/${pfx}${i}">${pfx} item ${i}</a></li>`).join('')}</ul>`;

describe('inline svg diagrams', () => {
  it('ships a large many-shape svg as one image each, keeping repeats, and leaves icons alone', async () => {
    const shapes = Array.from({ length: 9 }, (_, i) => `<rect x="${i * 20}" y="10" width="15" height="15"></rect>`).join('');
    const diagram = (label: string) => `<svg viewBox="0 0 554 499" width="1108" height="998">${shapes}<text x="10" y="40">${label}</text></svg>`;
    document.open();
    document.write(`<!doctype html><html><head><title>atproto</title></head><body><main><article>
      <h1>There Are No Instances</h1>${p}
      <div>${diagram('alice blog')}</div>${p}<div>${diagram('bob blog')}</div>${p}<div>${diagram('alice blog')}</div>
      <a href="/share"><svg viewBox="0 0 24 24"><path d="M1 1h4"></path></svg></a>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    expect((h.match(/alt="Diagram"/g) ?? []).length).toBe(3);
    expect(h).toContain('data:image/svg+xml;base64,');
    expect(cap.bodyText ?? '').not.toContain('alice blog');
  });
});

describe('a live CodeMirror editor', () => {
  it('becomes one <pre> block with its line breaks (react.dev Sandpack)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Thinking in React</title></head><body><main><article>
      <h1>Thinking in React</h1>${p}
      <div class="cm-editor"><div class="cm-scroller"><div class="cm-gutters"><div>1</div><div>2</div></div>
        <div class="cm-content" role="textbox"><div class="cm-line"><span>function</span> App() {</div><div class="cm-line">  return &lt;th colSpan="2"&gt;;</div><div class="cm-line">}</div></div></div></div>
      ${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    expect(h).toMatch(/<pre><code>function App\(\) \{\n {2}return &lt;th colSpan="2"&gt;;\n\}<\/code><\/pre>/);
  });
});

describe('a line-numbered code table', () => {
  it('becomes a <pre> of its code lines without the gutter (hackaday)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Linux Fu</title></head><body><main><article>
      <h1>Linux Fu</h1>${p}
      <table><tbody><tr><td><div>1</div><div>2</div><div>3</div></td><td><div><div><code>[Unit]</code></div><div><code>Description=Publish names</code></div><div><code>Requires=avahi-daemon.service</code></div></div></td></tr></tbody></table>
      ${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').toContain('<pre><code>[Unit]\nDescription=Publish names\nRequires=avahi-daemon.service</code></pre>');
  });
});

describe('heading permalinks', () => {
  it('drops a "¶" self-link from a heading and keeps a real heading link', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Effective Go</title></head><body><main><article>
      <h1>Effective Go</h1>${p}
      <h2 id="formatting">Formatting <a href="#formatting" class="anchor">¶</a></h2>${p}
      <h2><a href="https://go.dev/blog/">The Go Blog</a></h2>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    expect(h).not.toContain('¶');
    expect(h).toContain('The Go Blog');
  });
});

describe('canvas score rings', () => {
  it('writes an easy-pie-chart data-percent out as text (tmdb User Score)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>The Odyssey</title></head><body><main><article>
      <h1>The Odyssey</h1><div class="consensus"><div class="user_score_chart" data-percent="80"><div class="percent"><span class="icon icon-r80"></span></div><canvas width="60" height="60"></canvas></div></div>
      <div>User Score</div>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').toContain('80%');
  });
});

describe('sticky row labels', () => {
  it('keeps a sticky label repeated per row (wikidata), drops a lone sticky toolbar', async () => {
    const row = (label: string, value: string) =>
      `<div class="statement"><div class="prop-label" style="position: sticky; top: 0"><a href="/wiki/Property:${label}">${label} label</a></div><div>${value}</div></div>`;
    document.open();
    document.write(`<!doctype html><html><head><title>Douglas Adams</title></head><body><main><article>
      <h1>Douglas Adams</h1>${p}
      <div class="toolbar" style="position: sticky; top: 0">Edit this page toolbar</div>
      ${row('date-of-birth', '11 March 1952')}${row('place-of-birth', 'Cambridge')}${row('occupation', 'writer')}${row('employer', 'BBC')}
      ${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    for (const k of ['date-of-birth label', 'place-of-birth label', '11 March 1952']) expect(h).toContain(k);
    expect(h).not.toContain('Edit this page toolbar');
  });
});

describe('empty data-table cells', () => {
  it('keeps a blank cell so later values stay under their headers (musicbrainz)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Artist</title></head><body><main><article>
      <h1>Pink Floyd</h1>${p}
      <table><thead><tr><th>Year</th><th>Title</th><th>Rating</th><th>Releases</th></tr></thead>
        <tbody><tr><td>1973</td><td><a href="/r/1">Dark Side</a></td><td></td><td>412</td></tr>
        <tr><td>1975</td><td><a href="/r/2">Wish You Were Here</a></td><td>4.5</td><td>301</td></tr>
        <tr><td>1979</td><td><a href="/r/3">The Wall</a></td><td>4.4</td><td>388</td></tr></tbody></table>
      ${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect((cap.bodyHtml ?? '').replace(/\s+/g, '')).toContain('<td></td><td>412');
  });
});

describe('link lists something introduces', () => {
  it('keeps infobox, heading, caption and colon-introduced lists; drops tag strips', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Alan Turing</title></head><body><main><article>
      <h1>Alan Turing</h1>
      <table class="infobox"><tbody><tr><th>Known for</th><td><div>${links('Known', 5)}</div></td></tr></tbody></table>
      ${p}
      <p>The documentation is divided into several sections:</p>${links('Docs', 5)}
      <div><p role="heading"><span>High-level APIs</span></p>${links('Api', 6)}</div>
      <h3>Further reading</h3>${links('Read', 4)}
      ${p}${p}
      <div><span>Tags:</span>${links('Tag', 5)}</div>
      ${links('Strip', 6)}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    for (const k of ['Known item 4', 'Docs item 4', 'Api item 5', 'Read item 3']) expect(h).toContain(k);
    expect(h).not.toContain('Tag item');
    expect(h).not.toContain('Strip item');
  });
});

describe('a gallery thumbnail rail', () => {
  it('marks a list of text-free small-image items dx-thumb-row, not a list of photos', async () => {
    const li = (n: number, w: number) => `<li><img src="https://i.example.com/p${n}.jpg" alt="View ${n}" width="${w}" height="${w}"></li>`;
    document.open();
    document.write(`<!doctype html><html><head><title>Wallet</title></head><body><main><article>
      <h1>Leather Wallet</h1>${p}
      <ul id="rail">${li(1, 60)}${li(2, 60)}${li(3, 60)}${li(4, 60)}</ul>
      <ul id="photos">${li(5, 600)}${li(6, 600)}${li(7, 600)}</ul>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    expect((h.match(/dx-thumb-row/g) ?? []).length).toBe(1);
    expect(h).toMatch(/class="dx-thumb-row"[^>]*>\s*<li><img[^>]*p1\.jpg/);
  });
});

describe('table cell spans', () => {
  it('keeps a numeric colspan/rowspan and drops a junk one', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Kyoto</title></head><body><main><article>
      <h1>Kyoto</h1>${p}
      <table><tbody><tr><td>J</td><td>F</td><td>M</td></tr><tr><td>5</td><td>7</td><td>10</td></tr>
        <tr><td colspan="3">Average max. and min. temperatures</td></tr><tr><td colspan="x1">Source</td><td rowspan="1">a</td></tr></tbody></table>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    expect(h).toContain('<td colspan="3">Average max');
    expect(h).toContain('<td>Source</td>');
    expect(h).not.toContain('rowspan');
  });
});

describe('script-built table rows outside a <table>', () => {
  it('are gathered into a real table, header first, text-less rows dropped (kaggle CSV preview)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Iris</title></head><body><main><article>
      <h1>Iris Species</h1>${p}<div id="grid" role="table"></div>${p}
    </article></main></body></html>`);
    document.close();
    const grid = document.getElementById('grid')!;
    const row = (tag: string, vals: string[]) => {
      const wrap = document.createElement('span');
      const tr = document.createElement('tr');
      vals.forEach(v => { const c = document.createElement(tag); c.textContent = v; tr.appendChild(c); });
      wrap.appendChild(tr);
      return wrap;
    };
    grid.append(row('th', ['Id', 'Species']), row('td', ['', '']), row('td', ['1', 'Iris-setosa']), row('td', ['2', 'Iris-virginica']));
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const rows = Array.from(doc.querySelectorAll('table tr')).map(r => Array.from(r.children).map(c => c.textContent));
    expect(rows).toEqual([['Id', 'Species'], ['1', 'Iris-setosa'], ['2', 'Iris-virginica']]);
  });
});

describe('icon-font ligatures', () => {
  it('drops a ligature word set in an icon font, keeping the same word in body text', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Iris</title></head><body><main><article>
      <h1>Iris Species</h1>${p}
      <h2><span style="font-family: 'Google Symbols'">lightbulb</span> Activity</h2>
      <p>Use the <code>visibility</code> property. <span style="font-family: 'Material Icons'">expand_more</span></p>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect(html).not.toContain('lightbulb');
    expect(html).not.toContain('expand_more');
    expect(html).toContain('<code>visibility</code>');
    expect(html).toContain('Activity');
  });
});

describe('a <div> CSS table', () => {
  it('becomes a real table, while a CSS-table page layout holding prose does not (Apple Music tracklist)', async () => {
    const cell = (t: string, role = '') => `<div style="display: table-cell"${role ? ` role="${role}"` : ''}>${t}</div>`;
    const row = (...c: string[]) => `<div style="display: table-row">${c.join('')}</div>`;
    document.open();
    document.write(`<!doctype html><html><head><title>Dark Side</title></head><body><main><article>
      <h1>The Dark Side of the Moon</h1>${p}
      <div role="grid" style="display: table">${row(cell('Song', 'columnheader'), cell('Time', 'columnheader'))}${row(cell('<a href="/s/1">Speak to Me</a>'), cell('1:04'))}${row(cell('<a href="/s/2">Breathe</a>'), cell('2:49'))}</div>
      <div style="display: table">${row(cell(p), cell('<a href="/nav">Nav</a>'))}</div>
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const doc = new DOMParser().parseFromString(cap.bodyHtml ?? '', 'text/html');
    const rows = Array.from(doc.querySelectorAll('table tr')).map(r => Array.from(r.children).map(c => `${c.tagName}:${c.textContent?.trim()}`));
    expect(rows).toEqual([['TH:Song', 'TH:Time'], ['TD:Speak to Me', 'TD:1:04'], ['TD:Breathe', 'TD:2:49']]);
  });
});

describe('a sticky table header and a code copy button', () => {
  it('keeps a sticky <th> row as content and drops the "Copy" label inside a <pre>', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Iris</title></head><body><main><article>
      <h1>Iris Species</h1>${p}
      <table><thead><tr style="position: sticky; top: 0"><th>Id</th><th>Species</th></tr></thead>
        <tbody><tr><td>1</td><td>Iris-setosa</td></tr><tr><td>2</td><td>Iris-virginica</td></tr></tbody></table>
      <pre><div><svg viewBox="0 0 17 18"><path d="M5 6h4"></path></svg>Copy </div><code>int main() {}</code></pre>
      <div><div><span>js</span> <button>Copy</button></div><pre><code>arr.length;</code></pre></div>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const doc = new DOMParser().parseFromString(cap.bodyHtml ?? '', 'text/html');
    expect(Array.from(doc.querySelectorAll('th')).map(t => t.textContent)).toEqual(['Id', 'Species']);
    expect(doc.querySelector('pre')?.textContent).toBe('int main() {}');
    expect(doc.body.textContent).not.toMatch(/\bjs\b|Copy/);
  });
});

describe('an inline dark background', () => {
  it('keeps its stylesheet text colour, so the text stays readable (last.fm header)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Radiohead</title><style>.hero { color: #ffffff }</style></head><body><main><article>
      <div class="hero" style="background: #35312E"><h1>Radiohead</h1><p>8.5M listeners</p></div>${p}
      <div style="background: #fafafa"><p>Light box</p></div>
      <div class="hero" style="--background-color: rgb(48,48,48)"><p>Spotify</p></div>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect(html).toMatch(/style="[^"]*background[^"]*color: rgb\(255, 255, 255\)/);
    expect(html).not.toMatch(/#fafafa[^"]*color:/i);
    expect(html).not.toMatch(/--background-color[^"]*; color:/);
    expect(document.querySelector('.hero')?.getAttribute('style')).toBe('background: #35312E');
  });
});

describe('a tagger-returned root', () => {
  it('keeps sticky and collapsed content but leaves sr-only copies and hidden microdata out (Stack Overflow)', async () => {
    __setTestHostOverride('stackoverflow.com');
    try {
      document.open();
      document.write(`<!doctype html><html><head><title>Why is processing a sorted array faster?</title></head><body>
        <div id="mainbar"><div id="question"><h1>Why is processing a sorted array faster?</h1>${p}
          <div class="user-info"><a href="/users/1">GManNickG</a>
            <span title="56 gold badges"><span>56</span></span><span style="position: absolute; width: 1px; height: 1px; overflow: hidden">56 gold badges</span>
            <div style="display: none" itemprop="author">GManNickG</div></div>
          <div style="display: none">Collapsed comment body</div>
          <div style="position: sticky; top: 0">Pinned note</div>${p}
        </div></div></body></html>`);
      document.close();
      const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
      const text = new DOMParser().parseFromString(cap.bodyHtml ?? '', 'text/html').body.textContent ?? '';
      expect(text).not.toContain('gold badges');
      expect(text.match(/GManNickG/g)?.length).toBe(1);
      expect(text).toContain('Pinned note');
      expect(text).toContain('Collapsed comment body');
    } finally { __setTestHostOverride(null); }
  });
});

describe('account and edit links', () => {
  it('drops whole-text Login / Sign Up / Edit links but keeps a prose link that mentions them', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Death Note</title></head><body><main><article>
      <h1>Death Note</h1><div><a href="/login.php">Login</a> <a href="/register.php">Sign Up</a> <a href="/membership">Hide Ads</a></div>
      <h2>History <span><a href="/w/index.php?action=edit&amp;section=1">edit</a></span></h2>${p}
      <div><span role="button" tabindex="0"><span>hide</span></span> <b>This article has multiple issues.</b></div>
      <p>Read <a href="/help">how to edit a page</a> first.</p>${p}
      <div><a href="/">Go to Homepage</a> <a href="#comments">View 144 Comments</a> <a href="/corrections">Suggest a correction</a></div>
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const text = new DOMParser().parseFromString(cap.bodyHtml ?? '', 'text/html').body.textContent ?? '';
    expect(text).not.toMatch(/Login|Sign Up|Hide Ads|\bhide\b|\bedit\b(?! a page)|Homepage|144 Comments|correction/);
    expect(text).toContain('how to edit a page');
    expect(text).toContain('This article has multiple issues');
  });
});

describe('a "Report Ad" button', () => {
  it('goes with its flag icon, leaving the prose around it (apnews)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Ukraine fires 400 drones</title></head><body><main><article>
      <h1>Ukraine fires 400 drones</h1>${p}
      <div><div style="position: relative"><div><span>Report Ad</span><img src="data:image/svg+xml,%3Csvg%3E%3C/svg%3E" width="16" height="16"></div></div></div>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const doc = new DOMParser().parseFromString(cap.bodyHtml ?? '', 'text/html');
    expect(doc.body.textContent).not.toContain('Report Ad');
    expect(doc.querySelectorAll('img').length).toBe(0);
    expect(doc.querySelectorAll('p').length).toBe(2);
  });
});

describe('an HTML label inside an svg icon', () => {
  it('is dropped, so it cannot escape the svg as text when the clip is re-parsed (lemmy)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Parody site</title></head><body><main><article>
      <h1>Parody site</h1>${p}<div class="row"><a href="/post/1?scrollToComments=true" id="c">85 comments</a></div>${p}
    </article></main></body></html>`);
    document.close();
    // Built with DOM calls: the HTML parser would itself move a <div> out of an <svg>.
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const label = document.createElement('div');
    label.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'title')).textContent = 'message-square';
    svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'use')).setAttribute('href', '#icon-message-square');
    svg.appendChild(label);
    document.getElementById('c')!.prepend(svg);
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const reparsed = new DOMParser().parseFromString(cap.bodyHtml ?? '', 'text/html');
    expect(reparsed.querySelector('svg div, svg + div')).toBeNull();
    expect(reparsed.body.textContent).not.toContain('message-square');
    expect(reparsed.body.textContent).toContain('85 comments');
  });
});

describe('a tagger that opts in to headline recovery', () => {
  it('prepends a question title that sits outside its root (Stack Overflow)', async () => {
    __setTestHostOverride('stackoverflow.com');
    try {
      document.open();
      document.write(`<!doctype html><html><head><title>Why is processing a sorted array faster than an unsorted one? - Stack Overflow</title></head><body>
        <div class="signup"><h1>Join Stack Overflow</h1></div>
        <div id="question-header"><h1>Why is processing a sorted array faster than an unsorted one?</h1><a href="/questions/ask">Ask Question</a></div>
        <div id="mainbar"><div id="question">${p}<div class="user-info"><a href="/users/1">GManNickG</a></div>${p}</div></div>
        </body></html>`);
      document.close();
      const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
      expect(cap.bodyHtml ?? '').toMatch(/^\s*(<div[^>]*>\s*)*<h1>Why is processing a sorted array faster/);
      expect(cap.bodyHtml ?? '').not.toContain('Ask Question');
    } finally { __setTestHostOverride(null); }
  });
});

describe('an icon image with no source', () => {
  it('is dropped instead of printing its alt one letter per line (rateyourmusic)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>A Day in the Life</title></head><body><main><article>
      <h1>A Day in the Life</h1>${p}<div><img alt="rating bolded" width="16" height="16"> 4.73</div>
      <figure><img alt="Album cover" width="300" height="300"></figure>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').not.toContain('rating bolded');
    expect(cap.bodyHtml ?? '').toContain('4.73');
  });
});

describe('typeset maths', () => {
  // The live page holds no MathML here: jsdom cannot compute styles for it (Chromium can).
  it('replaces MathJax 2 drawings with their MathML and keeps the TeX for the cast', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>False beliefs</title></head><body><main><article>
      <h1>False beliefs</h1>${p}
      <p>(ii) <span class="MathJax_Preview" style="display: none"></span><span class="MathJax" data-mathml='<math><mi>sin</mi><mi>z</mi></math>'><nobr><span style="position: absolute; top: -2.2em">sin</span><span>z</span></nobr></span><script type="math/tex">\\sin z</script> is bounded;</p>
      <div class="MathJax_Display"><span class="MathJax" data-mathml='<math><msup><mi>e</mi><mi>x</mi></msup></math>'><nobr><span>ex</span></nobr></span></div><script type="math/tex; mode=display">e^{x_1}</script>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const doc = new DOMParser().parseFromString(cap.bodyHtml ?? '', 'text/html');
    const spans = Array.from(doc.querySelectorAll('span.dx-math'));
    expect(spans.map(s => s.getAttribute('data-tex'))).toEqual(['\\sin z', 'e^{x_1}']);
    expect(spans.every(s => !!s.querySelector('math'))).toBe(true);
    expect(spans[1].classList.contains('dx-math--display')).toBe(true);
    expect(doc.body.textContent).not.toMatch(/sinz.*sin|\bex\b/);
    const md = htmlToMarkdown(cap.bodyHtml ?? '');
    expect(md).toContain('(ii) `$\\sin z$` is bounded;');
    expect(md).toContain('$$e^{x_1}$$');
  });

  it('reads KaTeX and MathJax 3 from their accessible MathML copy and drops the annotation', () => {
    const root = document.createElement('div');
    root.innerHTML = `<p>KaTeX: <span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow><annotation encoding="application/x-tex">a+b</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span>a</span><span>+</span><span>b</span></span></span> holds.</p>
      <mjx-container display="true"><mjx-math>drawn</mjx-math><mjx-assistive-mml><math><mi>y</mi></math></mjx-assistive-mml></mjx-container>`;
    convertMath(root);
    const spans = Array.from(root.querySelectorAll('span.dx-math'));
    expect(spans.map(s => s.getAttribute('data-tex'))).toEqual(['a+b', null]);
    expect(spans[1].classList.contains('dx-math--display')).toBe(true);
    expect(root.querySelector('annotation, .katex-html, mjx-math')).toBeNull();
    expect(htmlToMarkdown(root.innerHTML)).toContain('KaTeX: `$a+b$` holds.');
  });

  it('converts Wikipedia\'s hidden MathML and drops the MathJax drawing beside it', () => {
    const root = document.createElement('div');
    root.innerHTML = `<p>on the right, as <span class="mwe-math-mathml-a11y" style="display: none;"><math class="mwe-math-element mwe-math-element-inline" data-mw='{"name":"math","attrs":{},"body":{"extsrc":"xW"}}'><mrow><mi>x</mi><mi>W</mi></mrow></math></span><mjx-container><svg viewBox="0 0 10 10"><defs><path id="g1" d="M0 0"></path></defs><use href="#g1"></use></svg></mjx-container>.</p>`;
    convertMath(root);
    const span = root.querySelector('span.dx-math');
    expect(span?.getAttribute('data-tex')).toBe('xW');
    expect(span?.querySelector('math mi')?.textContent).toBe('x');
    expect(root.querySelector('mjx-container, svg, .mwe-math-mathml-a11y')).toBeNull();
    expect(htmlToMarkdown(root.innerHTML)).toContain('on the right, as `$xW$`.');
  });
});

describe('a job-board widget', () => {
  it('goes with its logo heading, after the article (nature)', async () => {
    const job = (n: number) => `<li><div><h4><a href="https://www.nature.com/naturecareers/job/${n}/?utm_source=widget">Faculty Position ${n} in Neuroscience</a></h4>
      <div><p>A premier research institution.</p><p>Beijing (CN)</p><p>Institute ${n}</p></div></div></li>`;
    document.open();
    document.write(`<!doctype html><html><head><title>Genetic clues for borderline personality</title></head><body><main><article>
      <h1>Genetic clues for borderline personality</h1>${p}${p}
      <div><div><h2><a href="https://www.nature.com/naturecareers/"><img alt="Nature Careers" width="195" height="23" src="https://www.nature.com/logo.svg"></a></h2></div>
        <h3><a href="https://www.nature.com/naturecareers/">Jobs</a></h3><ul>${[1, 2, 3, 4, 5].map(job).join('')}</ul></div>
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').not.toMatch(/Faculty Position|Nature Careers|>Jobs</);
    expect(cap.bodyHtml ?? '').toContain('Turing was a mathematician');
  });
});

describe('a news page tail', () => {
  it('drops report links, an empty follow box and a promo module, keeping the tickers table (globeandmail)', async () => {
    const card = (h: string, a: string) => `<li><div><div><img alt="promo" width="550" height="220" src="https://www.theglobeandmail.com/promo.png"></div>
      <div><div>Globe Events</div><h2>${h}</h2><div>Join The Globe for a webcast.</div></div><div><a href="https://www.theglobeandmail.com/${a}"><span>Register Now</span></a></div></div></li>`;
    document.open();
    document.write(`<!doctype html><html><head><title>Brookfield commits up to $9-billion</title></head><body><main><article>
      <h1>Brookfield commits up to $9-billion</h1>${p}${p}
      <div><p><a href="https://help.example/report-an-error">Report an editorial error</a></p><p><a href="https://help.example/contactsupport">Report a technical issue</a></p></div>
      <div><h5>Tickers mentioned in this story</h5><table><thead><tr><th>Symbol</th><th>Last</th></tr></thead><tbody><tr><td><a href="/BAM-T/">BAM-T</a></td><td>78.8</td></tr></tbody></table></div>
      <div><div><h2>Follow related authors and topics</h2></div><div><p>Authors and topics you follow will be added to your personal news feed in .</p></div></div>
      <div><div><h3>Interact with The Globe</h3></div><ul>${card('Make confident decisions', 'tools')}${card('Be captivated', 'watch')}</ul></div>
      <div><h5>More on this topic</h5><p><a href="/a1">Three NUS students build AI tool</a></p><p><a href="/a2">Futuristic pop-up library</a></p></div>
      <div><a href="/reprints">Request Reprint &amp; Licensing</a> <a href="/guidelines">View Editorial &amp; AI Guidelines</a> <a href="/reuse">Reuse this content</a></div>
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    expect(html).not.toMatch(/Report an editorial|technical issue|Follow related|personal news feed|Interact with|Make confident|Register Now/);
    expect(html).not.toMatch(/More on this topic|NUS students|Reprint|Editorial &amp; AI|Reuse this/);
    expect(html).toContain('BAM-T');
    expect(html).toContain('Turing was a mathematician');
  });
});

describe('a drawer status label', () => {
  it('is dropped, while a sentence using the words survives (rottentomatoes)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Reviews</title></head><body><main><article>
      <h1>Reviews</h1>${p}<div><p>A sharp, funny film.</p><div style="--webkitLineClamp: 2">Content collapsed.</div></div>
      <p>The content collapsed under its own weight in the third act.</p>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').not.toContain('Content collapsed.');
    expect(cap.bodyHtml ?? '').toContain('content collapsed under its own weight');
  });
});

describe('a sound toggle label', () => {
  it('is dropped when it is a bare text label (metacritic trailer)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>The Odyssey</title></head><body><main><article>
      <h1>The Odyssey</h1>${p}<div><div><span>Play Sound</span></div></div><p>Summary: after the Trojan War, Odysseus sails home.</p>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').not.toContain('Play Sound');
    expect(cap.bodyHtml ?? '').toContain('Odysseus sails home');
  });
});

describe('a title written only as sr-only text inside the <h1>', () => {
  it('is kept as the heading, while other sr-only copies still go (rottentomatoes)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>The Odyssey | Rotten Tomatoes</title>
      <style>sr-text { position: absolute; width: 1px; height: 1px; overflow: hidden; }</style></head><body><main><article>
      <h1><sr-text>The Odyssey</sr-text></h1>${p}<p>94% <sr-text>Tomatometer score 94%</sr-text></p>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').toMatch(/<h1>\s*The Odyssey\s*<\/h1>/);
    expect(cap.bodyHtml ?? '').not.toContain('Tomatometer score');
  });
});

describe('a Goodreads author page', () => {
  it('keeps the photo beside the main column and drops the rail and widgets', async () => {
    __setTestHostOverride('www.goodreads.com');
    __setTestPathOverride('/author/show/3389.Stephen_King');
    try {
      document.open();
      document.write(`<!doctype html><html><head><title>Stephen King (Author of It) | Goodreads</title></head><body>
        <div class="mainContentContainer"><div class="mainContent"><div class="mainContentFloat">
        <div id="connectPrompt"><div class="title">Discover new books on Goodreads</div><a href="/user/sign_up">Join Goodreads</a></div>
        <div class="reverseColumnSizes" itemscope itemtype="http://schema.org/Person">
          <div class="leftContainer authorLeftContainer">
            <a href="/photo/author/3389.Stephen_King"><img alt="Stephen King" itemprop="image" src="https://images.gr-assets.com/authors/3389.jpg" width="150" height="225"></a>
            <div class="smallText"><a href="/review/list/1">0 ratings</a></div>
            <div class="clearFloats bigBox"><h2><a href="/author/3389/followers">Stephen King's Followers (903,454)</a></h2></div>
            <div class="clearFloats bigBox"><h2><a href="/friend/user/1">Stephen's Friends (2,400)</a></h2><div class="friendName"><a href="/user/show/2">Tabitha Turner</a></div></div>
          </div>
          <div class="rightContainer">
            <div><h1 class="authorName"><span itemprop="name">Stephen King</span></h1></div>
            <div class="dataTitle">Born</div> in Portland, Maine
            <div class="dataItem"><span id="freeTextContainer77"><a href="/author/show/9494">H.P. Lov</a></span>
              <span id="freeText77" style="display:none"><a href="/author/show/9494">H.P. Lovecraft</a>, <a href="/author/show/656983">J.R.R. Tolkien</a></span>
              <a data-text-id="77" href="#">...more</a></div>
            <div class="aboutAuthorInfo"><div><a href="/author/edit/3389.Stephen_King">edit data</a></div><span>${'Stephen Edwin King was born the second son of Donald and Nellie Ruth Pillsbury King. '.repeat(4)}</span></div>
            <span class="expandableContainer"><span class="truncatedContent">Benjamin Percy (RED MOO<a class="jsShow showAction" href="#">…more</a></span><span class="fullContent">Benjamin Percy (RED MOON) is terrific.<br><a class="jsHide hideAction" href="#">(less)</a></span></span>
            <div class="clearFloats bigBox"><h2><div class="extraHeader"><a href="/book/combine/3389">Combine Editions</a></div><a href="/author/list/3389">Stephen King's books</a></h2>
              <table class="tableList"><tr><td><a href="/book/show/11588">The Shining</a> 4.28 avg rating</td><td><div class="wtrButtonContainer">Want to Read <div class="ratingStars">Rate this book</div></div></td></tr></table>
            </div>
          </div>
        </div></div></div></div></body></html>`);
      document.close();
      const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
      const h = cap.bodyHtml ?? '';
      expect(h).toContain('dx-book-grid');
      expect(h).toMatch(/class="dx-book-cover"/);
      expect(h).toContain('Stephen King');
      expect(h).toContain('The Shining');
      for (const gone of ['Followers', 'Tabitha Turner', 'Join Goodreads', '0 ratings', 'edit data', 'Combine Editions', 'Want to Read', 'Rate this book']) {
        expect(h).not.toContain(gone);
      }
      expect(h.indexOf('dx-book-cover')).toBeLessThan(h.indexOf('Stephen Edwin King'));
      expect(h).toContain('J.R.R. Tolkien');
      expect(h).not.toContain('H.P. Lov<');
      expect(h).not.toContain('...more');
      expect(h).not.toContain('display:none');
      expect(h).toContain('(RED MOON) is terrific');
      expect(h).not.toContain('RED MOO<');
      expect(h).not.toContain('(less)');
    } finally { __setTestHostOverride(null); __setTestPathOverride(null); }
  });
});

describe('a preroll ad playing in the page player', () => {
  it('is dropped, while the page\'s own video still becomes a link (metacritic)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>The Odyssey</title></head><body><main><article>
      <h1>The Odyssey</h1>${p}
      <div><video src="https://cdn.flashtalking.com/231643/Samsung_TV_Holiday_16x9.mp4?cb=1"></video></div>
      <div><video src="https://redirector.gvt1.com/videoplayback/id/8f5a/source/dclk_video_ads/itag/37/file/file.mp4"></video></div>
      <div><video src="https://media.example.com/clips/odyssey-featurette.mp4"></video></div>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').not.toContain('flashtalking');
    expect(cap.bodyHtml ?? '').not.toContain('dclk_video_ads');
    expect(cap.bodyHtml ?? '').toContain('odyssey-featurette.mp4');
  });
});

describe('a sticky hero holding the page\'s only title', () => {
  it('keeps the <h1> but drops the rest of the bar and its reserved margin (rottentomatoes)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>The Odyssey (2026) | Rotten Tomatoes</title></head><body><main>
      <div style="position: sticky; top: 0"><div style="margin-bottom: 480px"><h1>The Odyssey</h1><div>Play trailer 2:24</div></div></div>
      ${p}<div style="position: sticky; top: 0"><span>Menu</span><a href="/login">Account</a></div>${p}
    </main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    expect(h).toMatch(/<h1>\s*The Odyssey\s*<\/h1>/);
    expect(h).not.toContain('Play trailer');
    expect(h).not.toContain('480px');
    expect(h).not.toContain('Account');
  });
});

describe('a sticky site header whose logo is the only <h1>', () => {
  it('still goes whole', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Why tides happen - Harbor Notes</title></head><body>
      <main><div style="position: sticky; top: 0"><h1>Harbor Notes</h1><a href="/about">About</a></div>
      <h2>Why tides happen</h2>${p}${p}</main>
    </body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyHtml ?? '').not.toContain('Harbor Notes');
  });
});

describe('a review\'s emoji reaction strip', () => {
  it('is dropped, while prose that mentions an emoji survives (rottentomatoes)', async () => {
    const ico = '<svg viewBox="0 0 24 24"><path d="M1 1h4"></path></svg>';
    document.open();
    document.write(`<!doctype html><html><head><title>Reviews</title></head><body><main><article>
      <h1>Critics Reviews</h1>${p}<span>One of the most memorable movies I have seen.</span>
      <div><span><span><span>${ico} grinning emoji </span></span><span><span>${ico} smiling hearts emoji </span></span> 16 </span></div>
      <div><span><span>${ico} add emoji </span></span></div>
      <p>The director sent a single grinning emoji in reply to the critics.</p>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const h = cap.bodyHtml ?? '';
    expect(h).not.toContain('hearts emoji');
    expect(h).not.toContain('add emoji');
    expect(h).toContain('single grinning emoji in reply');
    expect(h).toContain('most memorable movies');
  });
});

describe('the page\'s own tab bar', () => {
  it('is dropped, while an in-page contents list and a list of other titles stay (myanimelist)', async () => {
    __setTestPathOverride('/anime/1535/Death_Note');
    try {
      const tab = (s: string, label: string) => `<li><a href="/anime/1535/Death_Note${s}">${label}</a></li>`;
      document.open();
      document.write(`<!doctype html><html><head><title>Death Note - MyAnimeList.net</title></head><body><main><article>
        <h1>Death Note</h1>
        <p>Sections of this entry:</p>
        <ul>${tab('', 'Details')}${tab('/characters', 'Characters &amp; Staff')}${tab('/episode', 'Episodes')}${tab('/video', 'Videos')}${tab('/stats', 'Stats')}</ul>
        ${p}
        <p>On this page:</p>
        <ul><li><a href="#synopsis">Synopsis</a></li><li><a href="#background">Background</a></li><li><a href="#staff">Staff</a></li><li><a href="#themes">Themes</a></li></ul>
        <p>The studio also made these series:</p>
        <ul><li><a href="/anime/2994/Death_Note_Rewrite">Death Note Rewrite</a></li><li><a href="/manga/21/Death_Note">Death Note (manga)</a></li><li><a href="/anime/1/Cowboy_Bebop">Cowboy Bebop</a></li><li><a href="/anime/5114/FMA">Fullmetal Alchemist</a></li></ul>
        ${p}
      </article></main></body></html>`);
      document.close();
      const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
      const h = cap.bodyHtml ?? '';
      expect(h).not.toContain('Characters &amp; Staff');
      expect(h).toContain('Background');
      expect(h).toContain('Cowboy Bebop');
    } finally { __setTestPathOverride(null); }
  });
});

describe('inline spans spaced by margin alone', () => {
  it('keep a space between them (myanimelist score box)', async () => {
    document.open();
    document.write(`<!doctype html><html><head><title>Death Note</title>
      <style>.n { margin-right: 20px; }</style></head><body><main><article>
      <h1>Death Note score</h1>${p}
      <div><span class="n">Ranked <strong>#103</strong></span><span class="n">Popularity <strong>#2</strong></span><span class="n">Members <strong>4,397,791</strong></span></div>${p}
    </article></main></body></html>`);
    document.close();
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(cap.bodyText ?? cap.bodyHtml ?? '').not.toMatch(/#103\s*<\/strong><\/span><span>Popularity|#103Popularity/);
    expect((cap.bodyHtml ?? '').replace(/<[^>]+>/g, '')).toMatch(/#103\s+Popularity/);
  });
});
