// LinkEye page: wires the Kinetic Type design to POST /api/inspect.
import { splitAddress } from './address';
import { inspect } from './api';
import { h } from './dom';
import { initGiant, initHeader, initHeadline, initMagnet, initMarquee, reduce, setLabel } from './kinetic';
import { initLoupe } from './loupe';
import type { InspectResponse } from './model';
import { readQr } from './qr';
import { checkedLine, LABEL, type NoticeKind, playRoute, render, renderMessage, renderOthers, renderSigns, routeIdle, showNotice, spin } from './result';

function must<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`${selector} is missing from the page`);
  return el;
}

const form = must<HTMLFormElement>('#check');
const input = must<HTMLTextAreaElement>('#input');
const help = must<HTMLElement>('#help');
const go = must<HTMLButtonElement>('#go');
const goLabel = must<HTMLElement>('#go-label');
const section = must<HTMLElement>('#result');
const progress = must<HTMLElement>('#progress');
const title = must<HTMLElement>('#result-label');
const note = must<HTMLElement>('#result-note');
const tunnel = must<HTMLElement>('#tunnel');
const capDomain = must<HTMLElement>('#cap-domain');
const cap = must<HTMLElement>('#cap');
const banner = must<HTMLElement>('#banner');
const helpText = help.textContent ?? '';

initHeader();
initHeadline();
initMarquee();
initGiant();
for (const r of document.querySelectorAll('.roll')) setLabel(r, r.textContent ?? '');
const loupe = initLoupe();
const release = initMagnet(must('#go-row'), go);

must('#replay').addEventListener('click', () => void playRoute());

// ---------- The form ----------
const LINKS = /https?:\/\/\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\/\S*/gi;

function fieldError(message: string): void {
  help.textContent = message;
  help.className = 'help is-error';
  input.setAttribute('aria-invalid', 'true');
  input.classList.remove('shake');
  void input.offsetWidth;
  input.classList.add('shake');
  input.focus();
}

input.addEventListener('input', () => {
  input.removeAttribute('aria-invalid');
  const n = (input.value.match(LINKS) ?? []).length;
  help.className = n ? 'help is-found' : 'help';
  help.textContent = n ? (n === 1 ? 'Found 1 link in your text.' : `Found ${n} links in your text.`) : helpText;
});

must<HTMLInputElement>('#qr').addEventListener('change', async (event) => {
  const picker = event.target as HTMLInputElement;
  const file = picker.files?.[0];
  picker.value = '';
  if (!file) return;
  help.className = 'help';
  help.textContent = 'Reading the QR code on your phone…';
  let text: string | null = null;
  try {
    text = await readQr(file);
  } catch {
    text = null;
  }
  if (!text) {
    fieldError('We couldn’t find a QR code in that picture. Try a sharper, closer photo.');
    return;
  }
  input.value = text;
  help.className = 'help is-found';
  help.textContent = 'Read from your QR code. The picture never left your phone.';
  void run(text);
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) {
    fieldError('Nothing to check yet. Paste a link or the whole message first.');
    return;
  }
  void run(text);
});

// ---------- Checking ----------
let busy = false;
let lastText = '';
let current: InspectResponse | null = null;

function setBusy(on: boolean): void {
  busy = on;
  if (on) {
    go.setAttribute('aria-disabled', 'true');
    release();
  } else {
    go.removeAttribute('aria-disabled');
  }
  setLabel(goLabel, on ? 'Checking…' : 'Check link');
}

async function run(text: string): Promise<void> {
  if (busy) return;
  lastText = text;
  setBusy(true);
  showNotice(null);
  section.hidden = false;
  section.classList.remove('no-link');
  title.textContent = 'Checking your link';
  note.textContent = '';
  progress.textContent = 'Following the link, one stop at a time…';
  section.classList.remove('is-in');
  section.classList.add('scanning');
  tunnel.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });

  const outcome = await inspect(text);
  section.classList.remove('scanning');
  if (!outcome.ok) {
    setBusy(false);
    if (outcome.error === 'no-link') {
      section.hidden = true;
      fieldError('We couldn’t find a link in that text, or a scam sign we know. That isn’t a promise: be wary if it asks for money or a code.');
      return;
    }
    if (outcome.error === 'invalid' || outcome.error === 'too-large' || outcome.error === 'type') {
      section.hidden = true;
      fieldError('That text couldn’t be read. Paste just the message, up to 2,000 characters.');
      return;
    }
    const kind: NoticeKind = outcome.error === 'rate' || outcome.error === 'offline' || outcome.error === 'timeout' ? outcome.error : 'server';
    title.textContent = 'Your result';
    showNotice(kind);
    progress.textContent = must('#notice-title').textContent ?? '';
    must<HTMLElement>('#notice-retry').focus();
    return;
  }
  current = outcome.data;
  if (current.results.length) await show(0);
  else showMessage(current);
  setBusy(false);
}

function showMessage({ signs = [], next, checkedAt }: InspectResponse): void {
  renderMessage(signs, next);
  title.textContent = 'Your message';
  note.textContent = `${checkedLine(checkedAt)} Nothing you pasted was stored.`;
  progress.textContent = `No link to follow. We found ${signs.length === 1 ? '1 sign' : `${signs.length} signs`} of a scam in the words.`;
  section.classList.add('no-link', 'is-in');
  section.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

async function show(index: number): Promise<void> {
  if (!current) return;
  const result = current.results[index];
  if (!result) return;
  await routeIdle();
  section.classList.remove('is-in');
  render(result);
  renderOthers(current.results, index, current.more, (i) => void show(i));
  renderSigns(current.signs);
  title.textContent = 'Your result';
  note.textContent = `${checkedLine(current.checkedAt)} Nothing you pasted was stored.`;
  const parts = splitAddress(result.finalUrl, result.domain);
  loupe?.show(parts);
  cap.replaceChildren('Your link’s address, too small to read. Under the magnifier the real website shows up: ', capDomain, '.');
  capDomain.textContent = parts.reg;
  await playRoute((i, total) => {
    progress.textContent = `Stop ${i + 1} of ${total}: ${result.hops[i]?.host ?? ''}`;
  });
  void section.offsetWidth;
  section.classList.add('is-in');
  spin();
  progress.replaceChildren(`${LABEL[result.level]}. The real website is `, h('span', { class: 'nw' }, parts.reg), '.');
  loupe?.glideToReal(1400);
}

must('#notice-retry').addEventListener('click', () => {
  if (lastText) void run(lastText);
  else input.focus();
});

// ---------- Copy link ----------
const copy = must<HTMLButtonElement>('#copy');
const copyLabel = must<HTMLElement>('#copy-label');
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(copy.dataset.copy ?? '');
    setLabel(copyLabel, 'Copied');
  } catch {
    setLabel(copyLabel, 'Select and copy by hand');
  }
  window.setTimeout(() => setLabel(copyLabel, 'Copy link'), 2200);
});

// ---------- Shared from another app ----------
// On Android, an installed LinkEye appears in the share sheet. public/sw.js keeps the shared text on the phone
// and opens /#shared; the page reads it once, deletes it and checks it, as if it had been pasted.
async function takeShared(): Promise<string | null> {
  if (location.hash !== '#shared' || !('caches' in window)) return null;
  history.replaceState(null, '', location.pathname);
  try {
    const cache = await caches.open('linkeye-share');
    const shared = await cache.match('/share/latest');
    await cache.delete('/share/latest');
    return (await shared?.text())?.trim() || null;
  } catch {
    return null;
  }
}

void takeShared().then((text) => {
  if (!text) return;
  input.value = text;
  help.className = 'help is-found';
  help.textContent = 'Shared from another app. It stayed on your phone until this check.';
  void run(text);
});

if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {});

// ---------- Offline banner ----------
const syncOnline = () => {
  banner.hidden = navigator.onLine;
};
addEventListener('online', syncOnline);
addEventListener('offline', syncOnline);
syncOnline();
