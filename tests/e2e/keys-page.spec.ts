// The keys page is the only place a private key, PIN or bunker link is typed.
// It is an extension page on purpose: the overlay runs inside the page being
// captured, where a page script can watch keystrokes and paste. These drive the
// real page against the real background worker.

import { test, expect, type BrowserContext } from '@playwright/test';
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { nsecEncode } from 'nostr-tools/nip19';
import { launchWithExtension } from './helpers/launchExtension';

const PIN = 'correct horse';

async function keysUrl(ctx: BrowserContext, mode: string): Promise<string> {
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
  const id = new URL(sw.url()).host;
  return `chrome-extension://${id}/src/keys/keys.html?mode=${mode}`;
}

async function authState(ctx: BrowserContext): Promise<{ type?: string; pubkey?: string }> {
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
  return sw.evaluate(async () => (await chrome.storage.local.get('authState'))['authState'] ?? {});
}

test.describe('keys page', () => {
  test.setTimeout(90_000);

  test('stores a key, then reveals it only for the right PIN', async () => {
    const { ctx } = await launchWithExtension();
    try {
      const secret = generateSecretKey();
      const nsec = nsecEncode(secret);

      const store = await ctx.newPage();
      await store.goto(await keysUrl(ctx, 'store'));
      await store.locator('#nsec-input').fill(nsec);
      await store.locator('#pin-input').fill(PIN);
      await store.locator('#pin-confirm').fill('something else');
      await store.locator('#btn-store').click();
      await expect(store.locator('#status')).toContainText('don’t match');

      await store.locator('#pin-confirm').fill(PIN);
      // The page closes itself once stored, so assert on the background's state.
      await Promise.all([store.waitForEvent('close'), store.locator('#btn-store').click()]);
      await expect.poll(async () => (await authState(ctx)).type).toBe('nsec');
      expect((await authState(ctx)).pubkey).toBe(getPublicKey(secret));
      // Content scripts can read chrome.storage.local, so no key material lives there.
      const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
      expect(await sw.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)))).not.toMatch(/ncryptsec/i);

      const reveal = await ctx.newPage();
      await reveal.goto(await keysUrl(ctx, 'reveal'));
      await reveal.locator('#unlock-pin').fill('wrong pin');
      await reveal.locator('#btn-unlock').click();
      await expect(reveal.locator('#status')).toContainText('Incorrect PIN');
      await expect(reveal.locator('#reveal')).toBeHidden();

      await reveal.locator('#unlock-pin').fill(PIN);
      await reveal.locator('#btn-unlock').click();
      await expect(reveal.locator('#reveal-nsec')).toHaveText(nsec);
      await reveal.screenshot({ path: 'test-output/keys-page-reveal.png' });
    } finally {
      await ctx.close();
    }
  });
});
