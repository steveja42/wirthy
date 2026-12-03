// The tag/category link-list pass took any list of 4+ short links, which also emptied
// wikipedia's infobox values ("Known for"), github's "several sections:" list and python
// docs' captioned reference lists. A list something introduces is content; tag strips go.

import { describe, it, expect } from 'vitest';
import { captureContext } from '@/content/capture';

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
