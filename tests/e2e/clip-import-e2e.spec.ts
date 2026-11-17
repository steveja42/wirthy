// Import through the REAL bridge and background. A JSON export made from the
// library list carries no clip bodies; re-importing it used to overwrite the
// stored rows by id and erase every body. This pins that the body survives, and
// that the bridge reports the import's outcome.

import { test, expect, type Page } from '@playwright/test';
import { launchWithExtension } from './helpers/launchExtension';

const CLIPS_URL = 'http://localhost:3000/clips';
const ID = 'import-e2e-clip';

function clip(bodyHtml?: string) {
  return {
    capture: {
      id: ID, format: 'article', url: 'https://example.com/a', title: 'Import e2e',
      timestamp: 1_760_000_000_000, ...(bodyHtml === undefined ? {} : { bodyHtml }),
    },
    evaluation: { qualifiers: [], category: 'Philosophy' },
    encrypted: '',
  };
}

/** Post one bridge request and wait for the reply that `replyType` names. */
function bridgeCall(page: Page, message: Record<string, unknown>, replyType: string): Promise<Record<string, unknown> | null> {
  return page.evaluate(({ message, replyType }) => new Promise<Record<string, unknown> | null>((resolve) => {
    const timer = setTimeout(() => { window.removeEventListener('message', onMessage); resolve(null); }, 3_000);
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== replyType) return;
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      resolve(e.data);
    };
    window.addEventListener('message', onMessage);
    window.postMessage(message, window.location.origin);
  }), { message, replyType });
}

test.describe('clip import — extension round-trip', () => {
  test.setTimeout(90_000);

  test('a body-less re-import keeps the stored body', async () => {
    const { ctx } = await launchWithExtension();
    try {
      const page = await ctx.newPage();
      await page.goto(CLIPS_URL, { waitUntil: 'load' });

      // The bridge content script attaches a moment after load: retry the first call.
      let first: Record<string, unknown> | null = null;
      await expect.poll(async () => {
        first = await bridgeCall(page,
          { type: 'WIRTHY_IMPORT_CLIPS', clips: [clip('<p>the body</p>')], requestId: 'r1' },
          'WIRTHY_BRIDGE_IMPORT_RESULT');
        return first?.ok;
      }, { timeout: 30_000 }).toBe(true);

      const second = await bridgeCall(page,
        { type: 'WIRTHY_IMPORT_CLIPS', clips: [clip(), { capture: {}, evaluation: {} }], requestId: 'r2' },
        'WIRTHY_BRIDGE_IMPORT_RESULT');
      expect(second).toMatchObject({ requestId: 'r2', ok: true });

      const body = await bridgeCall(page, { type: 'WIRTHY_REQUEST_CLIP_BODY', id: ID }, 'WIRTHY_BRIDGE_CLIP_BODY');
      expect(body).toMatchObject({ id: ID, bodyHtml: '<p>the body</p>' });

      // The stored list, as the bridge reports it (clipCount -1 forces a full send).
      const stored = async () => {
        const reply = await bridgeCall(page, { type: 'WIRTHY_WEB_READY', clipCount: -1 }, 'WIRTHY_BRIDGE_CLIPS');
        const clips = (reply?.clips ?? []) as { capture: { id: string; note?: string; bodyHtml?: string } }[];
        return clips.find((c) => c.capture.id === ID) ?? null;
      };

      // The list never carries bodies; they are fetched one at a time.
      expect(await stored()).toMatchObject({ capture: { id: ID } });
      expect((await stored())?.capture.bodyHtml).toBeUndefined();

      // A note edit is stored, and leaves the body alone.
      await page.evaluate((id) => window.postMessage({ type: 'WIRTHY_UPDATE_NOTE', id, note: 'a note' }, window.location.origin), ID);
      await expect.poll(async () => (await stored())?.capture.note, { timeout: 15_000 }).toBe('a note');
      const afterNote = await bridgeCall(page, { type: 'WIRTHY_REQUEST_CLIP_BODY', id: ID }, 'WIRTHY_BRIDGE_CLIP_BODY');
      expect(afterNote).toMatchObject({ id: ID, bodyHtml: '<p>the body</p>' });

      // A delete removes the row.
      await page.evaluate((id) => window.postMessage({ type: 'WIRTHY_DELETE_CLIPS', ids: [id] }, window.location.origin), ID);
      await expect.poll(async () => await stored(), { timeout: 15_000 }).toBeNull();
    } finally {
      await ctx.close();
    }
  });
});
