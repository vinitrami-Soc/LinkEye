// The hero loupe: an address set too small to read, and a magnifier that makes the real website readable.
// The range input drives it (keyboard), dragging the strip moves the same input.
import type { Parts } from './address';
import { h } from './dom';
import { reduce } from './kinetic';

export interface Loupe {
  show(parts: Parts): void;
  glideToReal(ms: number): void;
  glideTo(value: number, ms: number): void;
}

export function initLoupe(): Loupe | null {
  const strip = document.querySelector<HTMLElement>('#strip');
  const base = document.querySelector<HTMLElement>('#base');
  const zoom = document.querySelector<HTMLElement>('#zoom-line');
  const lens = document.querySelector<HTMLElement>('#lens');
  const range = document.querySelector<HTMLInputElement>('#lens-pos');
  if (!strip || !base || !zoom || !lens || !range) return null;
  let lastX = 0;
  let settle = 0;
  let realBox: [number, number] = [0, 0];

  const place = () => {
    const r = lens.offsetWidth / 2;
    const x = r + (Number(range.value) / 1000) * (strip.clientWidth - 2 * r);
    strip.style.setProperty('--lx', `${x.toFixed(1)}px`);
    strip.classList.toggle('found', x > realBox[0] + 6 && x < realBox[1] - 6);
    const dx = x - lastX;
    lastX = x;
    if (reduce) return;
    lens.style.setProperty('--rot', `${Math.max(-14, Math.min(14, dx * 0.8)).toFixed(1)}deg`);
    clearTimeout(settle);
    settle = window.setTimeout(() => lens.style.setProperty('--rot', '0deg'), 120);
  };
  const fitText = () => {
    base.style.fontSize = '100px';
    const w = strip.clientWidth - 32;
    const f = Math.max(7, Math.min(30, (100 * w) / Math.max(1, base.scrollWidth)));
    base.style.fontSize = `${f.toFixed(2)}px`;
    zoom.style.fontSize = base.style.fontSize;
    const real = base.querySelector<HTMLElement>('.reg');
    if (real) realBox = [16 + real.offsetLeft, 16 + real.offsetLeft + real.offsetWidth];
    place();
  };
  const realValue = () => {
    const lr = lens.offsetWidth / 2;
    const c = (realBox[0] + realBox[1]) / 2;
    return Math.round(Math.min(1, Math.max(0, (c - lr) / (strip.clientWidth - 2 * lr))) * 1000);
  };
  const glideTo = (to: number, ms: number) => {
    if (reduce) {
      range.value = String(to);
      place();
      return;
    }
    const from = Number(range.value);
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      range.value = String(Math.round(from + (to - from) * (1 - (1 - p) ** 3)));
      place();
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  range.addEventListener('input', place);
  let dragging = false;
  const fromPointer = (e: PointerEvent) => {
    const s = strip.getBoundingClientRect();
    const lr = lens.offsetWidth / 2;
    range.value = String(Math.round(Math.min(1, Math.max(0, (e.clientX - s.left - lr) / (s.width - 2 * lr))) * 1000));
    place();
  };
  strip.addEventListener('pointerdown', (e) => {
    dragging = true;
    strip.classList.add('dragging');
    strip.setPointerCapture(e.pointerId);
    fromPointer(e);
  });
  strip.addEventListener('pointermove', (e) => {
    if (dragging) fromPointer(e);
  });
  const stop = () => {
    dragging = false;
    strip.classList.remove('dragging');
  };
  strip.addEventListener('pointerup', stop);
  strip.addEventListener('pointercancel', stop);
  new ResizeObserver(fitText).observe(strip);
  document.fonts.ready.then(() => {
    fitText();
    strip.classList.add('fitted');
    window.setTimeout(() => glideTo(realValue(), 2200), 500);
  });

  return {
    show(parts) {
      const line = () => [h('span', { class: 'sub' }, parts.scheme + parts.sub), h('span', { class: 'reg' }, parts.reg), h('span', { class: 'sub' }, parts.path)];
      base.replaceChildren(...line());
      zoom.replaceChildren(...line());
      fitText();
    },
    glideToReal(ms) {
      glideTo(realValue(), ms);
    },
    glideTo,
  };
}
