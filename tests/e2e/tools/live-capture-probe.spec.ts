// Generic LIVE capture probe: capture a URL, render the clip in /clips, click
// its first play card, build + render the cast, and dump what each produced.
// Compare two builds with EXT_PATH_OVERRIDE.
//
// Run:
//   LIVECAP=1 LIVECAP_URL=<url> [LIVECAP_NAME=name] [LIVECAP_FORMAT=article]
//   [LIVECAP_SCROLLS=0] [LIVECAP_WARM=1] pnpm exec playwright test \
//     -c tests/e2e/playwright.config.ts --project=live-capture-probe
// LIVECAP_CLICK=<selector> clicks a link first (SPA navigation, e.g. feed → reel).
// LIVECAP_SCROLL_TO=<selector> scrolls its first match into view before capture.
// LIVECAP_UNLOAD_VIDEO=1 releases the videos' media before capture (no frame to grab).
// LIVECAP_DUMP=<selector> / LIVECAP_STYLE=<selector> / LIVECAP_POINT=x,y write the live markup,
// the layout of a match and its ancestors, or the element stack at a point (-dump/-style/-point).
// LIVECAP_WARM=1 uses the warm logged-in Profile 3 (Chrome must be closed).
// LIVECAP_FULLPAGE=1 takes the source shot as the sweep does (full page), before capture.

import { test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchWithExtension } from '../helpers/launchExtension';
import { activateExtensionOnTab } from '../helpers/activateExtension';
import { buildCastTemplates } from '../helpers/castFromCapture';
import { castShotSafe } from '../helpers/castShot';
import { screenshotSourcePage } from '../helpers/clipShot';
import { grantAllSites, hasAllSites, revokeAllSites } from '../helpers/siteAccess';

const OUT = resolve(__dirname, '..', '..', '..', 'test-output');
const URL0 = process.env.LIVECAP_URL ?? '';
const NAME = process.env.LIVECAP_NAME ?? 'livecap';
const out = (s: string) => resolve(OUT, `${NAME}-${s}`);

test('live-capture-probe', async () => {
  test.skip(!process.env.LIVECAP || !URL0, 'set LIVECAP=1 and LIVECAP_URL');
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });

  const { ctx } = process.env.LIVECAP_WARM
    ? await launchWithExtension({
      rawUserDataDir: resolve(__dirname, '..', '..', '..', '.vscode', 'browser-test-profiles', 'chrome'),
      profileDirectory: process.env.PROFILE_DIR ?? 'Profile 3',
      channel: 'chrome', preinstalledExtension: true, headed: !!process.env.PWDEBUG_HEADED,
    })
    : await launchWithExtension({ headed: !!process.env.PWDEBUG_HEADED });
  if (process.env.LIVECAP_GRANT === '1') await grantAllSites(ctx);
  if (process.env.LIVECAP_GRANT === '0') await revokeAllSites(ctx);
  const granted = await hasAllSites(ctx);
  const page = await ctx.newPage();
  const lines: string[] = [];
  const consoleLines: string[] = [];
  page.on('console', m => { const t = m.text(); if (/wirthy/i.test(t)) consoleLines.push(`[${m.type()}] ${t.slice(0, 400)}`); });
  try {
    await page.goto(URL0, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await page.waitForTimeout(Number(process.env.LIVECAP_WAIT ?? 9_000));
    // LIVECAP_CLICK: click this selector first, to reach a page by SPA navigation.
    if (process.env.LIVECAP_CLICK) {
      await page.locator(process.env.LIVECAP_CLICK).first().click();
      await page.waitForTimeout(Number(process.env.LIVECAP_WAIT ?? 9_000));
    }
    for (let i = 0; i < Number(process.env.LIVECAP_SCROLLS ?? 0); i++) {
      await page.mouse.move(640, 360);
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(5_000);
    }
    // LIVECAP_SCROLL_TO=<selector>: wheel down until it matches (a feed loads lazily), then centre it.
    if (process.env.LIVECAP_SCROLL_TO) {
      const target = page.locator(process.env.LIVECAP_SCROLL_TO).first();
      for (let i = 0; i < 30 && await target.count() === 0; i++) {
        await page.mouse.wheel(0, 1400);
        await page.waitForTimeout(2_500);
      }
      await target.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(4_000);
    }
    lines.push(`url: ${page.url()}  all-sites grant: ${granted}`);
    lines.push('head: ' + JSON.stringify(await page.evaluate(() => ({
      canonical: document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href,
      ogUrl: document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content,
      ogImage: document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content?.slice(0, 100),
    }))));
    if (process.env.LIVECAP_FULLPAGE) await screenshotSourcePage(page, out('source.png'));
    else await page.screenshot({ path: out('source.png') });

    // LIVECAP_DUMP=<selector>: the live outerHTML of its first match, before capture.
    if (process.env.LIVECAP_DUMP) {
      const live = await page.evaluate((sel) => document.querySelector(sel)?.outerHTML ?? '(no match)', process.env.LIVECAP_DUMP);
      writeFileSync(out('dump.html'), live.replace(/data:image\/[^"']+/g, 'data:…'), 'utf8');
    }
    // LIVECAP_STYLE=<selector>: layout of its first match and 6 ancestors (why was it excluded?).
    if (process.env.LIVECAP_STYLE) {
      const chain = await page.evaluate((sel) => {
        const out: string[] = [];
        for (let e: Element | null = document.querySelector(sel), i = 0; e && i < 7; e = e.parentElement, i++) {
          const s = getComputedStyle(e), r = e.getBoundingClientRect();
          out.push(`${e.tagName.toLowerCase()}#${e.id}.${String(e.getAttribute('class') ?? '').slice(0, 50)} pos=${s.position} disp=${s.display} `
            + `vis=${s.visibility} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} aria-hidden=${e.getAttribute('aria-hidden')}`);
        }
        return out;
      }, process.env.LIVECAP_STYLE);
      writeFileSync(out('style.txt'), chain.join('\n'), 'utf8');
    }
    // LIVECAP_POINT=x,y: the element stack drawn at that viewport point (what paints the hero?).
    if (process.env.LIVECAP_POINT) {
      const [x, y] = process.env.LIVECAP_POINT.split(',').map(Number);
      const stack = await page.evaluate(([px, py]) => document.elementsFromPoint(px, py).map(e => {
        const r = e.getBoundingClientRect();
        return `${e.tagName.toLowerCase()}#${e.id} .${String(e.getAttribute('class') ?? '').slice(0, 60)} ${Math.round(r.width)}x${Math.round(r.height)} `
          + `src=${(e.getAttribute('src') ?? e.getAttribute('poster') ?? '').slice(0, 90)} shadow=${!!e.shadowRoot}`;
      }), [x, y]);
      writeFileSync(out('point.txt'), stack.join('\n'), 'utf8');
    }
    await activateExtensionOnTab(ctx, page.url());
    // LIVECAP_UNLOAD_VIDEO=1: release every <video>'s media, so no frame can be grabbed.
    if (process.env.LIVECAP_UNLOAD_VIDEO) {
      await page.evaluate(() => document.querySelectorAll('video').forEach(v => {
        v.removeAttribute('src'); v.load();
      }));
    }
    const cap = await page.evaluate((fmt) => new Promise((res) => {
      const t = setTimeout(() => res({ error: 'capture timeout' }), 60_000);
      const on = (e: MessageEvent) => {
        if (e.data?.type !== '__WIRTHY_TEST_CAPTURE_RESULT') return;
        clearTimeout(t); removeEventListener('message', on);
        res(e.data.error ? { error: e.data.error } : e.data.capture);
      };
      addEventListener('message', on);
      postMessage({ type: '__WIRTHY_TEST_CAPTURE', format: fmt }, location.origin);
    }), process.env.LIVECAP_FORMAT ?? 'article') as Record<string, unknown>;
    // LIVECAP_TEXT: every element whose OWN text holds this string, with its style.
    if (process.env.LIVECAP_TEXT) {
      lines.push('text hosts: ' + JSON.stringify(await page.evaluate((needle) =>
        Array.from(document.querySelectorAll('body *'))
          .filter(el => Array.from(el.childNodes).some(n => n.nodeType === 3 && (n.textContent ?? '').includes(needle)))
          .map(el => {
            const b = el.getBoundingClientRect();
            const chain: string[] = [];
            for (let a: Element | null = el; a && chain.length < 8; a = a.parentElement) {
              const cs = getComputedStyle(a);
              chain.push(`${a.tagName.toLowerCase()}${a.getAttribute('role') ? '[' + a.getAttribute('role') + ']' : ''}(${Math.round(a.getBoundingClientRect().width)}x${Math.round(a.getBoundingClientRect().height)} ${cs.visibility} op${cs.opacity} ${cs.position} clamp${cs.webkitLineClamp} ovf${cs.overflow})`);
            }
            return { rect: `${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}x${Math.round(b.height)}`, dx: (el.closest('[class*="dx-"]')?.className ?? '').toString().match(/dx-[\w-]+/g), chain };
          }), process.env.LIVECAP_TEXT), null, 1));
    }
    // Largest elements the tagger excluded on the LIVE page (classes persist there).
    lines.push('largest dx-excl: ' + JSON.stringify(await page.evaluate(() =>
      Array.from(document.querySelectorAll('.dx-excl')).map(el => {
        const b = el.getBoundingClientRect();
        return {
          tag: el.tagName.toLowerCase(), role: el.getAttribute('role'), aria: el.getAttribute('aria-label'),
          cls: Array.from(el.classList).filter(c => c.startsWith('dx-')).join(' '),
          rect: `${Math.round(b.width)}x${Math.round(b.height)}`, text: (el.textContent ?? '').length,
          imgs: el.querySelectorAll('img').length, videos: el.querySelectorAll('video').length,
          anchors: el.querySelectorAll('a').length, start: (el.textContent ?? '').trim().slice(0, 50),
        };
      }).sort((a, b) => b.text - a.text).slice(0, 6)), null, 1));
    const html = String(cap.bodyHtml ?? '');
    writeFileSync(out('clip.html'), html.replace(/data:image\/[^"']+/g, 'data:…'), 'utf8');
    // LIVECAP_RAW=1 also keeps the data: URIs, to render inlined images and diagrams.
    if (process.env.LIVECAP_RAW) writeFileSync(out('clip-raw.html'), html, 'utf8');
    const short = (s: unknown) => String(s ?? '').slice(0, 110);
    lines.push(`error: ${cap.error ?? ''}  title: ${cap.title}  format: ${cap.format}  keys: ${Object.keys(cap).join(',')}`);
    lines.push(`thumbnail: ${short(cap.thumbnail)}`);
    lines.push(`thumbnailUrl: ${short(cap.thumbnailUrl)}`);
    lines.push(`imageUrls: ${JSON.stringify((cap.imageUrls as string[] | undefined)?.map(u => u.slice(0, 80)))}`);
    lines.push(`bodyHtml len ${html.length}`);
    for (const m of html.matchAll(/<img[^>]*>/g)) {
      const tag = m[0];
      const attr = (a: string) => tag.match(new RegExp(`\\s${a}="([^"]*)"`))?.[1] ?? '';
      lines.push(`  img class="${attr('class')}" ${attr('width')}x${attr('height')} src=${attr('src').slice(0, 40)} dx-src=${attr('data-dx-src').slice(0, 60)}`);
    }
    lines.push(`play cards: ${JSON.stringify([...html.matchAll(/<a[^>]*class="(?:tweet-video|dx-video-link)[^"]*"[^>]*>/g)].map(m => m[0].match(/href="([^"]*)"/)?.[1]))}`);

    try {
      const t = await buildCastTemplates(page, cap);
      writeFileSync(out('cast.md'), `# kind-1\n${t.noteTemplate.content}\n\n# tags\n${JSON.stringify(t.noteTemplate.tags)}\n\n# kind-30023\n${t.longFormTemplate?.content ?? '(none)'}\n\n# tags\n${JSON.stringify(t.longFormTemplate?.tags ?? [])}`, 'utf8');
      const imgs = [...(t.longFormTemplate?.content ?? '').matchAll(/!\[[^\]]*\]\(([^)]*)\)/g)].map(m => m[1].slice(0, 80));
      lines.push(`cast long-form images: ${JSON.stringify(imgs)}`);
      lines.push(`cast image tag: ${JSON.stringify((t.longFormTemplate?.tags ?? t.noteTemplate.tags).find(x => x[0] === 'image'))}`);
    } catch (e) { lines.push(`cast build failed: ${(e as Error).message}`); }

    const lib = await ctx.newPage();
    await lib.goto('http://localhost:3000/clips', { waitUntil: 'networkidle' });
    await lib.evaluate((capture) => {
      const clip = { capture, evaluation: { signal: 'Worthwhile', qualifiers: [], category: 'General' }, encrypted: '' };
      window.postMessage({ type: 'WIRTHY_BRIDGE_HELLO', pubkey: 'a'.repeat(64), authMethod: 'nip07' }, window.location.origin);
      window.postMessage({ type: 'WIRTHY_BRIDGE_CLIPS', clips: [clip] }, window.location.origin);
    }, cap);
    await lib.locator('article.clip').first().click();
    const body = lib.locator('.clip-body');
    await body.waitFor({ state: 'visible', timeout: 10_000 });
    await lib.waitForTimeout(2_000);
    lines.push('rendered imgs: ' + JSON.stringify(await body.evaluate(el => Array.from(el.querySelectorAll('img')).map(i => {
      const b = i.getBoundingClientRect();
      return `${i.className || '-'} ${Math.round(b.width)}x${Math.round(b.height)} natural ${i.naturalWidth}x${i.naturalHeight}`;
    }))));
    await body.screenshot({ path: out('rendered.png') });
    const card = body.locator('a.tweet-video, a.dx-video-link').first();
    if (await card.count()) {
      await card.click();
      const frame = body.locator('.clip-video-frame');
      await frame.waitFor({ state: 'attached', timeout: 10_000 }).catch(() => undefined);
      lines.push(`player: ${await frame.count() ? await frame.getAttribute('src') : 'NONE (did not play in place)'}`);
      await lib.waitForTimeout(3_000);
      await body.screenshot({ path: out('playing.png') });
    } else {
      lines.push('player: no play card in clip');
    }
    await castShotSafe(page, cap as { title?: string }, out('cast.png'));
  } finally {
    writeFileSync(out('probe.txt'), lines.join('\n'), 'utf8');
    writeFileSync(out('console.txt'), consoleLines.join('\n'), 'utf8');
    // eslint-disable-next-line no-console
    console.log(lines.join('\n'));
    await page.close().catch(() => undefined);
    await ctx.close();
  }
});
