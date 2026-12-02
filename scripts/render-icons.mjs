// Renders the app icons from public/favicon.svg, so the home-screen icon is the same mark as the favicon:
// public/icons/icon-192.png and icon-512.png (rounded, as the favicon), maskable-512.png and
// apple-touch-icon.png (full bleed: Android and iOS cut their own shape; the ring stays inside the safe zone).
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const svg = readFileSync(at('public/favicon.svg'), 'utf8');
const square = svg.replace(/ rx="[\d.]+"/, '');
mkdirSync(at('public/icons'), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, source] of [
  ['icon-192.png', 192, svg],
  ['icon-512.png', 512, svg],
  ['maskable-512.png', 512, square],
  ['apple-touch-icon.png', 180, square],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  await page.screenshot({ path: at(`public/icons/${file}`), omitBackground: true });
}
await browser.close();
console.log('wrote public/icons/{icon-192,icon-512,maskable-512,apple-touch-icon}.png');
