// Role: Keys page — every place a secret is typed or shown
// Description: Hosts remote-signer connect, key import, PIN unlock and key reveal.
//              These used to live in the overlay, which runs INSIDE the page being
//              captured: a page script's capture-phase key/paste listener sees what
//              is typed there. An extension page has its own origin, so nothing on
//              the web can observe it. The background accepts the secret-bearing
//              messages (CONNECT_*, UNLOCK_NSEC) from extension pages only.
// Access: chrome.runtime messaging, chrome.storage.local (theme).

import { initPageTheme } from '@/shared/theme';
import type { BackgroundMessage, BackgroundResponse, KeysPageMode } from '@/shared/types';

initPageTheme();

// For NEW keys only; an existing shorter PIN still unlocks.
const MIN_PIN_LENGTH = 8;
const CLOSE_DELAY_MS = 900;

const param = new URLSearchParams(window.location.search).get('mode');
const mode: KeysPageMode =
  param === 'store' || param === 'unlock' || param === 'reveal' ? param : 'bunker';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
const statusEl = el('status');

function setStatus(text: string, kind: '' | 'ok' | 'error' = ''): void {
  if (!statusEl) return;
  statusEl.className = kind ? `status ${kind}` : 'status';
  statusEl.textContent = text;
}

async function send(message: BackgroundMessage): Promise<BackgroundResponse> {
  try {
    return (await chrome.runtime.sendMessage(message)) as BackgroundResponse;
  } catch {
    return { success: false, error: 'Wirthy is not responding. Please try again.' };
  }
}

// Done: the overlay picks the change up itself, so this window has nothing left to show.
function finish(text: string): void {
  setStatus(text, 'ok');
  setTimeout(() => window.close(), CLOSE_DELAY_MS);
}

function onEnter(input: HTMLElement | null, run: () => void): void {
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); }
  });
}

function initBunker(): void {
  const input = el<HTMLTextAreaElement>('bunker-input');
  const btn = el<HTMLButtonElement>('btn-connect-bunker');
  const run = async () => {
    const bunkerUri = input?.value.trim() ?? '';
    if (!bunkerUri) { setStatus('Paste your bunker:// link first.', 'error'); return; }
    setStatus('Connecting…');
    if (btn) btn.disabled = true;
    const res = await send({ type: 'CONNECT_NIP46', bunkerUri });
    if (btn) btn.disabled = false;
    if (res.success) finish('Connected. You can go back to your page.');
    else setStatus(res.error ?? 'Connection failed. Check the link and try again.', 'error');
  };
  btn?.addEventListener('click', () => void run());
  onEnter(input, () => void run());
  input?.focus();
}

function initStore(): void {
  const nsecEl = el<HTMLTextAreaElement>('nsec-input');
  const pinEl = el<HTMLInputElement>('pin-input');
  const confirmEl = el<HTMLInputElement>('pin-confirm');
  const btn = el<HTMLButtonElement>('btn-store');
  const run = async () => {
    const rawNsec = nsecEl?.value.trim() ?? '';
    const pin = pinEl?.value ?? '';
    if (!rawNsec.startsWith('nsec1')) { setStatus('Invalid key — must start with nsec1…', 'error'); return; }
    if (pin.length < MIN_PIN_LENGTH) { setStatus(`PIN must be at least ${MIN_PIN_LENGTH} characters.`, 'error'); return; }
    if (pin !== (confirmEl?.value ?? '')) { setStatus('PINs don’t match.', 'error'); return; }
    setStatus('Encrypting…');
    if (btn) btn.disabled = true;
    const res = await send({ type: 'CONNECT_NSEC', rawNsec, pin });
    if (btn) btn.disabled = false;
    if (res.success) {
      if (nsecEl) nsecEl.value = '';
      finish('Stored. You can go back to your page.');
    } else {
      setStatus(res.error ?? 'Failed to store key. Please try again.', 'error');
    }
  };
  btn?.addEventListener('click', () => void run());
  onEnter(confirmEl, () => void run());
  nsecEl?.focus();
}

function initUnlock(reveal: boolean): void {
  const pinEl = el<HTMLInputElement>('unlock-pin');
  const btn = el<HTMLButtonElement>('btn-unlock');
  const desc = el('unlock-desc');
  if (reveal && desc) desc.textContent = 'Enter your PIN to view your stored key.';
  if (reveal && btn) btn.textContent = 'Show my key';
  const run = async () => {
    const pin = pinEl?.value ?? '';
    if (!pin) return;
    setStatus('');
    if (btn) btn.disabled = true;
    const res = await send({ type: 'UNLOCK_NSEC', pin, reveal });
    if (btn) btn.disabled = false;
    if (!res.success) {
      setStatus(res.error ?? 'Incorrect PIN. Please try again.', 'error');
      if (pinEl) { pinEl.value = ''; pinEl.focus(); }
      return;
    }
    if (!reveal) { finish('Unlocked. You can go back to your page.'); return; }
    const data = (res.data ?? {}) as { npub?: string; nsec?: string };
    const npubBox = el('reveal-npub');
    const nsecBox = el('reveal-nsec');
    if (npubBox) npubBox.textContent = data.npub ?? '';
    if (nsecBox) nsecBox.textContent = data.nsec ?? '';
    const revealEl = el('reveal');
    if (revealEl) revealEl.hidden = false;
    if (pinEl) pinEl.hidden = true;
    if (btn) btn.hidden = true;
    if (desc) desc.hidden = true;
  };
  btn?.addEventListener('click', () => void run());
  onEnter(pinEl, () => void run());
  pinEl?.focus();
}

const TITLES: Record<KeysPageMode, string> = {
  bunker: 'Connect a remote signer',
  store: 'Store your key',
  unlock: 'Unlock your key',
  reveal: 'View your key',
};

const title = el('title');
if (title) title.textContent = TITLES[mode];
document.title = `Wirthy — ${TITLES[mode]}`;

const card = el(mode === 'reveal' ? 'mode-unlock' : `mode-${mode}`);
if (card) card.hidden = false;

if (mode === 'bunker') initBunker();
else if (mode === 'store') initStore();
else initUnlock(mode === 'reveal');
