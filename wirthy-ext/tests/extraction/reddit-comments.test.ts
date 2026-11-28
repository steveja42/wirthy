// Reddit's 2026-11 comment page: the logged-in composer toolbar leaked into the
// clip and cast, the ⊕/⊖ thread-toggle svgs made the clip CSS lay replies out
// sideways (div:has(> svg) is an inline-flex icon row), and the cast lost the
// reply nesting.
import { describe, it, expect } from 'vitest';
import { captureContext } from '@/content/capture';
import { htmlToMarkdown } from '@/content/html-to-markdown';
import { loadFixture } from '../helpers/loadFixture';

const URL_ = 'https://www.reddit.com/r/cybersecurity/comments/1vmccf6/knowledge_management_software/';

describe('tagReddit (reddit-comments-2026-11 fixture)', () => {
  const load = async () => {
    loadFixture('reddit-comments-2026-11.html', URL_);
    const cap = await captureContext('article', { smartArticleDetection: false, stripInlineStyles: false });
    const html = cap.bodyHtml ?? '';
    return { html, body: new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html').body };
  };

  it('drops the composer, thread toggles, Repost/Share and the comment overflow menu', async () => {
    const { body } = await load();
    const text = (body.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('Outline Docs.');
    expect(text).toContain('Same here');
    for (const chrome of ['Switch to Markdown', 'formatting options', 'Bold', 'Strikethrough', 'Join the conversation', 'Repost', 'Follow comment', 'Award']) {
      expect(text, chrome).not.toContain(chrome);
    }
    // No comment wrapper keeps a direct svg child (the inline-flex trigger).
    for (const card of Array.from(body.querySelectorAll('.dx-post'))) {
      expect(card.querySelector(':scope div > svg:not(.dx-stats svg)')).toBeNull();
    }
  });

  it('quotes a nested reply one level deep in the cast', async () => {
    const { html } = await load();
    const md = htmlToMarkdown(html);
    expect(md).toMatch(/^\*\*AdvancedDrink8920 · 4mo ago\*\*$/m);
    expect(md).toMatch(/^> \*\*RevolutionEasy5223 · 3mo ago\*\*$/m);
    expect(md).toMatch(/^> Same here/m);
    expect(md).not.toMatch(/^> .*Outline Docs/m);
  });
});
