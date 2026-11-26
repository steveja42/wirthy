// Which audio track does Facebook's video embed plugin serve for a Meta AI
// dubbed reel, and does a URL parameter change it?
//
// Run: FBEMBED=1 [FBEMBED_URL=<reel url>] pnpm exec playwright test \
//        -c tests/e2e/playwright.config.ts --project=fb-embed-audio-probe

import { test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const OUT = resolve(__dirname, '..', '..', '..', 'test-output');
const REEL = process.env.FBEMBED_URL ?? 'https://www.facebook.com/reel/1064051003288496';
const VARIANTS: Array<[string, string]> = [
  ['plain', ''],
  ['locale', '&locale=en_US'],
];

test('fb-embed-audio-probe', async ({ browser }) => {
  test.skip(!process.env.FBEMBED, 'set FBEMBED=1');
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const lines: string[] = [];
  for (const [name, extra] of VARIANTS) {
    const ctx = await browser.newContext({ locale: 'en-US' });
    const page = await ctx.newPage();
    const media: string[] = [];
    page.on('request', r => { if (/\.mp4|bytestart|video/.test(r.url()) && /fbcdn/.test(r.url())) media.push(r.url()); });
    const url = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(REEL)}&show_text=false${extra}`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForTimeout(4_000);
    await page.mouse.click(200, 200);
    await page.waitForTimeout(6_000);
    const html = await page.content();
    writeFileSync(resolve(OUT, `fb-embed-${name}.html`), html, 'utf8');
    // Language hints in the page data and the DASH manifest it carries.
    const hints = [...new Set([...html.matchAll(/[^"\\]{0,60}(?:lang(?:uage)?|dub|audio_track|translat)[^"\\]{0,60}/gi)].map(m => m[0]))].slice(0, 40);
    lines.push(`== ${name}: ${url}`);
    lines.push(`media requests: ${media.length}`);
    media.slice(0, 8).forEach(m => lines.push(`  ${m.slice(0, 160)}`));
    lines.push('hints:');
    hints.forEach(h => lines.push(`  ${h}`));
    await ctx.close();
  }
  writeFileSync(resolve(OUT, 'fb-embed-audio-probe.txt'), lines.join('\n'), 'utf8');
  // eslint-disable-next-line no-console
  console.log(lines.join('\n'));
});
