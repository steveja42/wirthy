// Public-event HTML is attacker-controlled: anyone can publish a #wirthy kind-1
// whose `quote` tag is rendered as the excerpt. These guard the sanitiser and the
// one sink that injects it (DetailPanel), driven from a real signed event.

import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { generateSecretKey, finalizeEvent } from 'nostr-tools/pure';
import { sanitizePublicHtml, sanitizeClipHtml, safeHttpUrl, scrubInlineStyle, sanitizeImportedClip } from '@/lib/sanitize-html';
import { parseEvent } from '@/lib/nostr/parse';
import DetailPanel from '@/components/feed/DetailPanel';

const parse = (html: string) => new DOMParser().parseFromString(`<body>${sanitizePublicHtml(html)}</body>`, 'text/html').body;

describe('sanitizePublicHtml', () => {
  it.each([
    ['<img src="x" onerror="alert(1)">', 'img[onerror]'],
    ['<script>alert(1)</script>', 'script'],
    ['<a href="javascript:alert(1)">x</a>', 'a[href^="javascript"]'],
    ['<iframe src="https://evil.example/"></iframe>', 'iframe'],
    ['<svg><script>alert(1)</script></svg>', 'script'],
    ['<svg onload="alert(1)"></svg>', '[onload]'],
    ['<style>body{display:none}</style>', 'style'],
    ['<div style="position:fixed;inset:0">x</div>', '[style]'],
    ['<form action="https://evil.example/"><input name="password"></form>', 'form, input'],
    ['<img id="currentScript" name="x" src="https://a.example/i.png">', '[id], [name]'],
    ['<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>', '[onerror]'],
  ])('neutralises %s', (html, banned) => {
    expect(parse(html).querySelector(banned)).toBeNull();
  });

  it('keeps the excerpt markup the extension produces', () => {
    const body = parse(
      '<div class="tweet-card tweet-card--native page-modal"><span class="tweet-name">CIA</span>'
      + '<svg class="tweet-badge-verified" viewBox="0 0 22 22"><path d="M1 1"></path></svg>'
      + '<p>Text <strong>bold</strong> <a href="https://example.com/a">link</a></p>'
      + '<img src="data:image/png;base64,iVBORw0KGgo=" alt="Image"></div>',
    );
    expect(body.querySelector('.tweet-card')?.getAttribute('class')).toBe('tweet-card tweet-card--native');
    expect(body.querySelector('svg path')).not.toBeNull();
    expect(body.querySelector('strong')?.textContent).toBe('bold');
    expect(body.querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/png/);
  });

  it('opens links safely in a new tab', () => {
    const a = parse('<a href="https://example.com/a" target="_self">x</a>').querySelector('a')!;
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener noreferrer nofollow ugc');
  });
});

// A private clip body can come from an imported file, which never passed the
// extension's sanitiser. Unlike public HTML it must keep style and data-*.
describe('sanitizeClipHtml', () => {
  const parseClip = (html: string) =>
    new DOMParser().parseFromString(`<body>${sanitizeClipHtml(html)}</body>`, 'text/html').body;

  it.each([
    ['<img src="x" onerror="alert(1)">', '[onerror]'],
    ['<script>alert(1)</script>', 'script'],
    ['<a href="javascript:alert(1)">x</a>', 'a[href^="javascript"]'],
    ['<iframe src="https://evil.example/"></iframe>', 'iframe'],
    ['<svg onload="alert(1)"></svg>', '[onload]'],
    ['<form action="https://evil.example/"><input name="password"></form>', 'form, input'],
  ])('neutralises %s', (html, banned) => {
    expect(parseClip(html).querySelector(banned)).toBeNull();
  });

  it('keeps what the clip layout depends on', () => {
    const body = parseClip(
      '<div class="dx-post page-x" style="flex-direction: row">'
      + '<img class="dx-avatar" src="data:image/png;base64,iVBORw0KGgo=" data-dx-src="https://a.example/i.png">'
      + '<a class="tweet-video" href="https://x.com/a/status/1">play</a></div>',
    );
    expect(body.querySelector('.dx-post')?.getAttribute('class')).toBe('dx-post');
    expect(body.querySelector('.dx-post')?.getAttribute('style')).toBe('flex-direction: row');
    expect(body.querySelector('img')?.getAttribute('data-dx-src')).toBe('https://a.example/i.png');
    expect(body.querySelector('a.tweet-video')?.getAttribute('href')).toBe('https://x.com/a/status/1');
  });
});

describe('safeHttpUrl', () => {
  it('passes http(s) and drops every other scheme', () => {
    expect(safeHttpUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHttpUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeHttpUrl('data:text/html,x')).toBeUndefined();
    expect(safeHttpUrl(undefined)).toBeUndefined();
  });
});

describe('scrubInlineStyle', () => {
  it('keeps ordinary layout declarations', () => {
    expect(scrubInlineStyle('display: flex; width: 40px')).toBe('display: flex; width: 40px');
  });

  it('drops anything that covers the page, loads a resource or hides behind an escape', () => {
    expect(scrubInlineStyle('position: fixed; inset: 0; color: red')).toBe('inset: 0; color: red');
    expect(scrubInlineStyle('position:sticky;top:0')).toBe('top:0');
    expect(scrubInlineStyle('color: red; background: url(https://evil.example/t.gif)')).toBe('color: red');
    expect(scrubInlineStyle('background: u\\72l(https://evil.example/t.gif)')).toBe('');
    expect(scrubInlineStyle('pos/**/ition: fixed')).toBe('');
  });

  it('is applied to a clip body', () => {
    const out = sanitizeClipHtml('<div style="position:fixed;inset:0;z-index:9999">overlay</div>');
    expect(out).not.toMatch(/position/i);
    expect(out).toContain('overlay');
  });
});

describe('sanitizeImportedClip', () => {
  it('cleans the HTML fields and refuses a non-web link', () => {
    const clip = sanitizeImportedClip({
      capture: { id: 'a', url: 'javascript:alert(1)', bodyHtml: '<p>ok</p><img src=x onerror="alert(1)">', selectionText: '<b onclick="x()">hi</b>' },
    });
    expect(clip.capture.url).toBe('');
    expect(clip.capture.bodyHtml).toContain('<p>ok</p>');
    expect(clip.capture.bodyHtml).not.toMatch(/onerror/i);
    expect(clip.capture.selectionText).not.toMatch(/onclick/i);
  });

  it('leaves an absent body absent, so the stored one is kept', () => {
    const clip = sanitizeImportedClip({ capture: { id: 'a', url: 'https://example.com/a' } });
    expect('bodyHtml' in clip.capture).toBe(false);
    expect(clip.capture.url).toBe('https://example.com/a');
  });
});

describe('DetailPanel renders a hostile quote tag inert', () => {
  it('sanitises the excerpt of a public kind-1', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const quote = '<p>hello</p><img src="x" onerror="alert(1)"><a href="javascript:alert(2)">click</a>';
    // Control: unsanitised, the payload carries the handler these selectors look for.
    expect(new DOMParser().parseFromString(quote, 'text/html').querySelector('[onerror]')).not.toBeNull();
    const event = finalizeEvent({
      kind: 1,
      created_at: 1_740_000_000,
      tags: [
        ['t', 'wirthy'],
        ['r', 'https://example.com/a'],
        ['quote', quote],
      ],
      content: 'hello',
    }, generateSecretKey());
    const clip = parseEvent(event);
    const { container } = render(
      <DetailPanel clip={clip} onDelete={() => {}} onUpdateNote={() => {}} bodies={new Map()} onBodyFetched={() => {}} readOnly />,
    );
    const excerpt = container.querySelector('.detail-excerpt')!;
    expect(excerpt.textContent).toContain('hello');
    expect(excerpt.querySelector('[onerror]')).toBeNull();
    expect(excerpt.querySelector('a')?.getAttribute('href') ?? '').not.toMatch(/javascript/i);
    expect(alert).not.toHaveBeenCalled();
  });
});
