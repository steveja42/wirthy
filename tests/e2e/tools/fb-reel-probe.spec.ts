// Live Facebook REEL structure probe: what does the Tier-0 builder see on a
// reel page, and which post does the capture end up describing?
//
// Run:
//   FBREEL=1 [FBREEL_URL=<reel url>] [FBREEL_FROM_FEED=1] [FBREEL_WARM=1]
//   pnpm exec playwright test -c tests/e2e/playwright.config.ts --project=fb-reel-probe
// FBREEL_FROM_FEED=1 opens facebook.com and clicks a /reel/ link, so the reel
// mounts over the feed. FBREEL_WARM=1 uses the logged-in Profile 3.

import { test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchWithExtension } from '../helpers/launchExtension';
import { activateExtensionOnTab } from '../helpers/activateExtension';

const OUT = resolve(__dirname, '..', '..', '..', 'test-output');
const URL0 = process.env.FBREEL_URL ?? 'https://www.facebook.com/reel/1064051003288496';
const NAME = process.env.FBREEL_NAME ?? 'fb-reel';
const out = (s: string) => resolve(OUT, `${NAME}-${s}`);

test('fb-reel-probe', async () => {
  test.skip(!process.env.FBREEL, 'set FBREEL=1');
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const { ctx } = process.env.FBREEL_WARM
    ? await launchWithExtension({
      rawUserDataDir: resolve(__dirname, '..', '..', '..', '.vscode', 'browser-test-profiles', 'chrome'),
      profileDirectory: process.env.PROFILE_DIR ?? 'Profile 3',
      channel: 'chrome', preinstalledExtension: true, headed: !!process.env.PWDEBUG_HEADED,
    })
    : await launchWithExtension({ headed: !!process.env.PWDEBUG_HEADED });
  const page = await ctx.newPage();
  const lines: string[] = [];
  const consoleLines: string[] = [];
  page.on('console', m => { const t = m.text(); if (/wirthy/i.test(t)) consoleLines.push(`[${m.type()}] ${t.slice(0, 400)}`); });
  try {
    if (process.env.FBREEL_FROM_FEED) {
      await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded', timeout: 90_000 });
      await page.waitForTimeout(8_000);
      let link = page.locator('a[href*="/reel/"]').first();
      for (let i = 0; i < 12 && !(await link.count()); i++) {
        await page.mouse.wheel(0, 1200);
        await page.waitForTimeout(2_500);
        link = page.locator('a[href*="/reel/"]').first();
      }
      lines.push(`feed reel link: ${await link.count() ? await link.getAttribute('href') : 'NONE'}`);
      if (await link.count()) { await link.scrollIntoViewIfNeeded(); await link.click(); }
    } else {
      await page.goto(URL0, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    }
    await page.waitForTimeout(9_000);
    lines.push(`url: ${page.url()}`);
    await page.screenshot({ path: out('source.png') });
    if (process.env.FBREEL_SAVE_HTML) writeFileSync(out('page.html'), await page.content(), 'utf8');

    lines.push(await page.evaluate(() => {
      const L: string[] = [];
      const MSG = '[data-ad-rendering-role="story_message"], [data-ad-comet-preview="message"]';
      const rect = (el: Element) => { const b = el.getBoundingClientRect(); return `${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}x${Math.round(b.height)}`; };
      const vw = innerWidth, vh = innerHeight;
      const vis = (el: Element) => { const r = el.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0))); };
      const chain = (el: Element) => { const c: string[] = []; for (let a: Element | null = el; a && a !== document.body && c.length < 40; a = a.parentElement) { const r = a.getAttribute('role'); if (r || a.getAttribute('aria-label')) c.push(`${a.tagName.toLowerCase()}[${r ?? ''}|${(a.getAttribute('aria-label') ?? '').slice(0, 30)}](${rect(a)})`); } return c.join(' < '); };
      L.push(`viewport ${vw}x${vh}`);
      const msgs = Array.from(document.querySelectorAll(MSG));
      L.push(`story_messages: ${msgs.length}`);
      msgs.slice(0, 8).forEach((m, i) => L.push(`  msg#${i} ${rect(m)} vis=${vis(m)} "${(m.textContent ?? '').trim().slice(0, 60)}"\n    ${chain(m)}`));
      const pns = Array.from(document.querySelectorAll('[data-ad-rendering-role="profile_name"]'));
      L.push(`profile_names: ${pns.length}`);
      pns.slice(0, 8).forEach((m, i) => L.push(`  pn#${i} ${rect(m)} vis=${vis(m)} "${(m.textContent ?? '').trim().slice(0, 40)}"`));
      const vids = Array.from(document.querySelectorAll('video'));
      L.push(`videos: ${vids.length}`);
      vids.forEach((v, i) => L.push(`  v#${i} ${rect(v)} vis=${vis(v)} poster=${!!v.getAttribute('poster')} src=${(v.getAttribute('src') ?? '').slice(0, 30)}\n    ${chain(v)}`));
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="main"], [aria-modal="true"]'));
      L.push(`dialog/main: ${dialogs.map(d => `${d.getAttribute('role')}${d.getAttribute('aria-modal') ? '(modal)' : ''}[${(d.getAttribute('aria-label') ?? '').slice(0, 30)}] ${rect(d)} msgs=${d.querySelectorAll(MSG).length} vids=${d.querySelectorAll('video').length}`).join('\n  ')}`);
      // Anchors near the most-visible video: candidate reel byline.
      const top = vids.slice().sort((a, b) => vis(b) - vis(a))[0];
      if (top) {
        let s: Element | null = top;
        for (let i = 0; i < 25 && s; i++, s = s.parentElement) {
          const links = Array.from(s.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(a => (a.textContent ?? '').trim().length > 1);
          const dirAuto = Array.from(s.querySelectorAll('[dir="auto"]')).map(d => (d.textContent ?? '').trim()).filter(t => t.length > 15);
          L.push(`  up${i} <${s.tagName.toLowerCase()} role=${s.getAttribute('role') ?? ''}> ${rect(s)} vids=${s.querySelectorAll('video').length} msgs=${s.querySelectorAll(MSG).length} links=${links.length} firstLinks=${JSON.stringify(links.slice(0, 4).map(a => `${(a.textContent ?? '').trim().slice(0, 25)}→${(a.getAttribute('href') ?? '').slice(0, 50)}`))} dirAuto=${JSON.stringify(dirAuto.slice(0, 2).map(t => t.slice(0, 50)))}`);
        }
        // The action rail: every labelled button and every count-shaped text, with its ancestry.
        const main = top.closest('[role="main"]') ?? document.body;
        L.push('buttons: ' + JSON.stringify(Array.from(main.querySelectorAll('[role="button"][aria-label], [data-ad-rendering-role]'))
          .filter(b => b.getBoundingClientRect().width > 0)
          .map(b => `${b.getAttribute('aria-label') ?? ''}|${b.getAttribute('data-ad-rendering-role') ?? ''} ${rect(b)} vidAnc=${(() => { let n = 0; for (let a: Element | null = b; a && !a.contains(top); a = a.parentElement) n++; return n; })()}`)));
        L.push('counts: ' + JSON.stringify(Array.from(main.querySelectorAll('span, div'))
          .filter(e => e.children.length === 0 && /^[\d,.]+[KMB]?$/i.test((e.textContent ?? '').trim()) && e.getBoundingClientRect().width > 0)
          .map(e => { const c: string[] = []; for (let a: Element | null = e; a && c.length < 6; a = a.parentElement) c.push(`${a.tagName.toLowerCase()}${a.getAttribute('role') ? '[' + a.getAttribute('role') + ']' : ''}${a.getAttribute('aria-label') ? '{' + a.getAttribute('aria-label') + '}' : ''}`); return `${(e.textContent ?? '').trim()} ${rect(e)} ${c.join('<')}`; })));
      }
      return L.join('\n');
    }));

    await activateExtensionOnTab(ctx, page.url());
    const cap = await page.evaluate(() => new Promise((res) => {
      const t = setTimeout(() => res({ error: 'capture timeout' }), 60_000);
      const on = (e: MessageEvent) => {
        if (e.data?.type !== '__WIRTHY_TEST_CAPTURE_RESULT') return;
        clearTimeout(t); removeEventListener('message', on);
        res(e.data.error ? { error: e.data.error } : e.data.capture);
      };
      addEventListener('message', on);
      postMessage({ type: '__WIRTHY_TEST_CAPTURE', format: 'article' }, location.origin);
    })) as Record<string, unknown>;
    writeFileSync(out('clip.html'), String(cap.bodyHtml ?? '').replace(/data:image\/[^"']+/g, 'data:…'), 'utf8');
    lines.push(`capture error: ${cap.error ?? ''}\nbodyText:\n${String(cap.bodyText ?? '').slice(0, 600)}`);
  } finally {
    writeFileSync(out('probe.txt'), lines.join('\n'), 'utf8');
    writeFileSync(out('console.txt'), consoleLines.join('\n'), 'utf8');
    // eslint-disable-next-line no-console
    console.log(lines.join('\n'));
    await ctx.close();
  }
});
