// The tag/category link-list pass took any list of 4+ short links, which also emptied
// wikipedia's infobox values ("Known for"), github's "several sections:" list and python
// docs' captioned reference lists. A list something introduces is content; tag strips go.

import { describe, it, expect } from 'vitest';
import { captureContext } from '@/content/capture';

const p = `<p>${'Turing was a mathematician and computer scientist who formalised computation. '.repeat(4)}</p>`;
const links = (pfx: string, n: number) =>
  `<ul>${Array.from({ length: n }, (_, i) => `<li><a href="/${pfx}${i}">${pfx} item ${i}</a></li>`).join('')}</ul>`;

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
