// Draws a LinkResult into the result section: the route tunnel, the verdict, the counters, the address
// under the lens, every stop and the reasons. Text only goes in as text nodes (src/dom.ts).
import { splitAddress } from './address';
import { h } from './dom';
import { reduce, setReel, spinReels, tilt } from './kinetic';
import type { CheckState, Hop, Level, LinkResult } from './model';

const $ = <T extends Element>(s: string) => document.querySelector<T>(s) as T;

export const LABEL: Record<Level, string> = { scam: 'Likely scam', careful: 'Be careful', safe: 'Looks safe' };
const SPOKEN: Record<Level, string> = { scam: 'Serious: Likely scam', careful: 'Warning: Be careful', safe: 'Looks safe' };
// Every state is written out, so it never rests on colour alone.
const STATE: Record<CheckState, string> = { ok: 'No problem found', info: 'Fact', warn: 'Warning', danger: 'Red flag', unknown: 'Not checked' };
const KIND: Record<Hop['kind'], string> = { start: 'Start', shortener: 'Link shortener', hides: 'Held another link', redirect: 'Redirect', final: 'Final page' };

const plural = (n: number, word: string) => `${word}${n === 1 ? '' : 's'}`;

/** The label part of a stop's host, and the part that says who runs it. */
function hostParts(hop: Hop): { sub: string; reg: string } {
  const sub = hop.host.endsWith(hop.domain) ? hop.host.slice(0, hop.host.length - hop.domain.length) : '';
  return { sub, reg: sub ? hop.domain : hop.host };
}

function hostLine(hop: Hop): HTMLElement {
  const { sub, reg } = hostParts(hop);
  return h('p', { class: 'host' }, sub && h('span', { class: 'sub' }, sub), h('b', {}, reg));
}

function stopLine(hop: Hop, last: boolean, stopped: boolean): string {
  if (last && stopped) return hop.note;
  const code = hop.status === null ? 'no answer' : String(hop.status);
  if (hop.kind === 'hides') return `Held another link inside its address (${code}). We followed that one too`;
  if (last) return `${KIND[hop.kind]}, answered (${code})`;
  return `${KIND[hop.kind]}, sent you on (${code})`;
}

function frame(hop: Hop): HTMLElement {
  const parts = hostParts(hop);
  return h(
    'div',
    { class: 'frame' },
    h('span', { class: 'tag' }, `Stop ${hop.n}`),
    h('p', { class: 'th' }, parts.sub && h('span', { class: 'sub' }, parts.sub), parts.reg),
    h('span', { class: 'code' }, `${hop.status ?? 'No answer'} ${KIND[hop.kind]}`),
  );
}

/** Fills every part of the result section from one result. */
export function render(result: LinkResult): void {
  const last = result.hops.at(-1);
  const stopped = Boolean(result.stopped);
  const level = result.level;
  const domain = result.domain ?? last?.domain ?? null;
  const parts = splitAddress(result.finalUrl, domain);

  // Tunnel: one frame per stop before the last, then the last stop, which splits into label and real site.
  const tunnel = $<HTMLElement>('#tunnel');
  for (const old of tunnel.querySelectorAll('.frame')) old.remove();
  const final = $<HTMLElement>('#final');
  for (const hop of result.hops.slice(0, -1)) tunnel.insertBefore(frame(hop), final);
  $('#final-tag').textContent = last ? `Stop ${last.n}, ${stopped ? 'where we stopped' : 'the end'}` : '';
  $('#decoy').textContent = parts.sub;
  $('#real').textContent = parts.reg;
  $('#final-code').textContent = !last ? '' : stopped ? last.note : `${last.status ?? 'No answer'} ${KIND[last.kind]}`;
  const stamp = $<HTMLElement>('#stamp');
  stamp.textContent = LABEL[level];
  stamp.className = `stamp${level === 'scam' ? '' : ` stamp--${level}`}`;

  // Verdict
  const verdict = $<HTMLElement>('#verdict');
  verdict.className = `big${level === 'scam' ? '' : ` big--${level}`}`;
  verdict.setAttribute('aria-label', SPOKEN[level]);
  const letters = $<HTMLElement>('#big-letters');
  letters.replaceChildren(
    ...[...LABEL[level]].map((c, i) => {
      const s = h('span', { class: 'l' }, c === ' ' ? ' ' : c);
      s.style.setProperty('--i', String(i));
      return s;
    }),
  );
  $('#lead').textContent = result.summary;
  renderNext(result.next);

  // Counters
  const red = result.reasons.filter((r) => r.severity === 'danger').length;
  const age = result.ageDays ?? null;
  const ageStat: [string, string] =
    age === null ? ['?', 'website age unknown'] : age >= 365 ? [String(Math.floor(age / 365)), `${plural(Math.floor(age / 365), 'year')} since the website was registered`] : [String(age), `${plural(age, 'day')} since the website was registered`];
  const stats: [string, string][] = [
    [String(result.hops.length), `${plural(result.hops.length, 'stop')} ${stopped ? 'we could follow' : 'before the page'}`],
    ageStat,
    [String(red), `red ${plural(red, 'flag')}`],
  ];
  $('#stats').replaceChildren(
    ...stats.map(([value, label]) => {
      const reel = h('span', { class: 'reel' });
      setReel(reel, value);
      return h('div', { class: 'stat' }, reel, h('p', {}, label));
    }),
  );

  // The address under the lens
  $('#addr').replaceChildren(
    parts.sub && h('span', { class: 'sub' }, parts.sub),
    h('span', { class: 'reg' }, parts.reg),
    parts.path && h('span', { class: 'path' }, parts.path),
  );
  const note = $<HTMLElement>('#ends-note');
  if (result.domain) {
    note.replaceChildren('The real website is ', h('b', {}, result.domain), parts.sub ? '. Anything before it is only a label, and anyone can put a brand name there.' : '.');
  } else {
    note.textContent = 'This address is a bare number, not a named website.';
  }
  const open = $<HTMLAnchorElement>('#open');
  const canOpen = level === 'safe' && !stopped && /^https?:$/.test(new URL(result.finalUrl).protocol);
  open.hidden = !canOpen;
  if (canOpen) open.href = result.finalUrl;
  else open.removeAttribute('href');
  $('#open-note').textContent = canOpen ? 'Opens in a new tab. No red flags isn’t a promise.' : 'We don’t open it for you.';
  const copy = $<HTMLButtonElement>('#copy');
  copy.dataset.copy = result.finalUrl;

  // Every stop
  $('#train').replaceChildren(
    ...result.hops.map((hop, i) => {
      const isLast = i === result.hops.length - 1;
      const card = h(
        'li',
        { class: `car${isLast && level === 'scam' ? ' car--end' : ''}` },
        h('span', { class: 'n' }, `Stop ${hop.n}${isLast ? (stopped ? ', where we stopped' : ', the end') : ''}`),
        hostLine(hop),
        h('p', { class: 'kind' }, stopLine(hop, isLast, stopped)),
      );
      card.style.setProperty('--i', String(i));
      tilt(card);
      return card;
    }),
  );

  // Reasons
  $('#why').replaceChildren(
    ...(result.reasons.length
      ? result.reasons.map((r) => h('p', { class: r.severity === 'danger' ? 'danger' : undefined }, r.text))
      : [h('p', {}, 'No red flags found. That isn’t a promise, so stay careful with anything that asks for money, passwords or card details.')]),
  );

  // What we checked: each check, what it found, and where the fact came from
  const checks = result.checks ?? [];
  $<HTMLElement>('#checked').hidden = checks.length === 0;
  $('#checked-list').replaceChildren(
    ...checks.map((c) =>
      h('li', { class: `ck ck--${c.state}` }, h('p', { class: 'ck-k' }, c.label), h('p', { class: 'ck-v' }, c.result), h('p', { class: 'ck-s' }, h('b', {}, STATE[c.state]), ` · ${c.source}`)),
    ),
  );
}

function renderNext(steps: string[] = []): void {
  $<HTMLElement>('#next').hidden = steps.length === 0;
  $('#next-list').replaceChildren(...steps.map((s) => h('li', {}, s)));
}

/** A message with no link in it, but with signs of a scam. No verdict: there is no website to judge. */
export function renderMessage(signs: string[], next: string[] = []): void {
  $('#lead').textContent = 'There’s no link in this message, but it does what scam texts often do. Honest messages can use the same words, so check with the person or company before you act.';
  renderNext(next);
  renderSigns(signs);
}

/** Signs in the message itself (the whole text, whichever link is shown). */
export function renderSigns(signs: string[] = []): void {
  $<HTMLElement>('#signs').hidden = signs.length === 0;
  $('#signs-list').replaceChildren(...signs.map((s) => h('li', {}, s)));
}

/** "Checked live at 18:16 on 1 December 2026", in the visitor's own time zone. */
export function checkedLine(iso: string | undefined): string {
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime())) return 'Checked just now.';
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(at);
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(at);
  return `Checked live at ${time} on ${date}.`;
}

/** Replays the route: each stop flies in from the distance, then the label part falls away. */
let running: Promise<void> | null = null;

/** Resolves once no route is playing, so a new result is never drawn under an old animation. */
export function routeIdle(): Promise<void> {
  return running ?? Promise.resolve();
}
export function playRoute(onStop?: (i: number, total: number) => void): Promise<void> {
  if (running) return running;
  const tunnel = $<HTMLElement>('#tunnel');
  const final = $<HTMLElement>('#final');
  const frames = [...tunnel.querySelectorAll<HTMLElement>('.frame')];
  const total = frames.length + 1;
  running = (async () => {
    if (reduce) {
      for (let i = 0; i < total; i++) onStop?.(i, total);
      final.classList.add('settled');
      return;
    }
    final.classList.remove('settled');
    final.style.opacity = '0';
    for (const [i, f] of frames.entries()) {
      onStop?.(i, total);
      await f.animate(
        [
          { transform: 'translateZ(-1600px)', opacity: 0 },
          { transform: 'translateZ(0)', opacity: 1, offset: 0.42 },
          { transform: 'translateZ(0)', opacity: 1, offset: 0.7 },
          { transform: 'translateZ(700px)', opacity: 0 },
        ],
        { duration: 1000, easing: 'cubic-bezier(.2,.7,.2,1)' },
      ).finished;
    }
    onStop?.(total - 1, total);
    final.style.removeProperty('opacity');
    await final.animate([{ transform: 'translateZ(-1600px)', opacity: 0 }, { transform: 'translateZ(0)', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' }).finished;
    final.classList.add('settled');
    await new Promise((r) => setTimeout(r, 900));
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Shows which links were checked when a text had more than one. */
export function renderOthers(results: LinkResult[], current: number, more: number, pick: (i: number) => void): void {
  const box = $<HTMLElement>('#others');
  box.hidden = results.length < 2 && more === 0;
  $('#others-list').replaceChildren(
    ...(results.length > 1
      ? results.map((r, i) => {
          const b = h('button', { type: 'button', 'aria-pressed': String(i === current) }, h('span', {}, LABEL[r.level]), h('span', { class: 'o-host' }, r.domain ?? r.hops.at(-1)?.host ?? r.finalUrl));
          b.addEventListener('click', () => pick(i));
          return h('li', {}, b);
        })
      : []),
  );
  const moreNote = $<HTMLElement>('#others-more');
  moreNote.hidden = more === 0;
  moreNote.textContent = more ? `We checked the first ${results.length} ${plural(results.length, 'link')}. Your text has ${more} more.` : '';
}

const NOTICES = {
  server: ['Something went wrong', 'LinkEye couldn’t finish the check. This is on our side, so please try again in a moment.'],
  timeout: ['That took too long', 'The check didn’t finish in time. Please try again.'],
  rate: ['Slow down a little', 'You’ve checked a lot of links in a few minutes. Please try again in 10 minutes.'],
  offline: ['You’re offline', 'Connect to the internet and try again. Nothing was sent.'],
} as const;

export type NoticeKind = keyof typeof NOTICES;

export function showNotice(kind: NoticeKind | null): void {
  const notice = $<HTMLElement>('#notice');
  $<HTMLElement>('#result-body').hidden = kind !== null;
  notice.hidden = kind === null;
  if (!kind) return;
  const [title, text] = NOTICES[kind];
  $('#notice-title').textContent = title;
  $('#notice-text').textContent = text;
}

export function spin(): void {
  spinReels($('#stats'));
}

