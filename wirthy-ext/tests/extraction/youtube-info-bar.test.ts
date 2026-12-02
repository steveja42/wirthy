// YouTube's views/date row (2026-11 markup): the aria-labels it was read from
// went empty, and an unrelated <g id="info"> icon matched the widget selector
// first, so the row was dropped from both the clip and the cast.
import { describe, it, expect } from 'vitest';
import { captureContext } from '@/content/capture';
import { htmlToMarkdown } from '@/content/html-to-markdown';
import { loadFixture } from '../helpers/loadFixture';

const statsText = async (fixture: string): Promise<string> => {
  loadFixture(fixture, 'https://www.youtube.com/watch?v=YE7VzlLtp-4');
  const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
  const body = new DOMParser().parseFromString(`<div>${cap.bodyHtml ?? ''}</div>`, 'text/html').body;
  return Array.from(body.querySelectorAll('.dx-stats')).map(e => (e.textContent ?? '').trim()).join(' | ');
};

describe('rebuildYoutubeInfoBar', () => {
  it('reads views and date from the #info spans when the aria-labels are empty', async () => {
    expect(await statsText('youtube-viewcount-2026-11.html')).toContain('399M views · 17y ago');
  });

  it('keeps the words in the cast, not just the count', async () => {
    loadFixture('youtube-viewcount-2026-11.html', 'https://www.youtube.com/watch?v=YE7VzlLtp-4');
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    expect(htmlToMarkdown(cap.bodyHtml ?? '')).toMatch(/^399M views · 17y ago$/m);
  });

  it('still reads the older aria-label shape', async () => {
    expect(await statsText('youtube-viewcount.html')).toContain('399,124,001 views · 17 years ago');
  });
});
