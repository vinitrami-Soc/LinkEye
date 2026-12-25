// Measures the address rules on real lists (docs/ACCURACY.md). Strings only: nothing in the lists is requested,
// and domain age, URLhaus and redirects are left out, so the live site does better than these numbers.
// usage: npm run accuracy -- <phishing.txt, one address per line> <honest.csv.gz, CrUX "origin,rank">
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createServer } from 'vite';

const [phishing, honest] = process.argv.slice(2);
if (!phishing || !honest) throw new Error('usage: npm run accuracy -- <phishing.txt> <honest.csv.gz>');
const root = fileURLToPath(new URL('../', import.meta.url));
const vite = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false } });
const { inspectText, NoLinkError } = await vite.ssrLoadModule('/server/inspect.ts');

// The real engine on a pretend network: every page answers 200, and nothing is known about age or malware.
const deps = { fetcher: async () => ({ status: 200, location: null }), age: async () => null, listed: async () => ({ links: new Set(), reports: new Map() }), blocked: async () => new Map(), maxHops: 10, hopMs: 600_000, totalMs: 600_000 };

async function level(href) {
  try {
    return (await inspectText(href, deps)).results.find((r) => URL.canParse(href) && r.input === new URL(href).href)?.level ?? null;
  } catch (err) {
    if (err instanceof NoLinkError) return null;
    throw err;
  }
}

async function report(name, list) {
  const levels = [];
  for (const href of list) levels.push(await level(href));
  const read = levels.filter(Boolean);
  const share = (...wanted) => `${((100 * read.filter((l) => wanted.includes(l)).length) / read.length).toFixed(2)}%`;
  console.log(`${name.padEnd(28)} ${String(read.length).padStart(6)}   any warning ${share('careful', 'scam').padStart(6)}   likely scam ${share('scam').padStart(6)}`);
}

// Rules are written looking at the first half of the honest list only, and scored on the second.
const unseen = (origin) => createHash('sha1').update(origin).digest()[0] >= 128;
const rows = gunzipSync(readFileSync(honest)).toString('utf8').trim().split('\n').slice(1).map((l) => l.split(',')).filter(([o]) => unseen(o));
await report('phishing', readFileSync(phishing, 'utf8').split('\n').filter(Boolean));
await report('honest, top 100,000', rows.filter(([, rank]) => Number(rank) <= 100_000).map(([o]) => `${o}/`));
await report('honest, .uk in top million', rows.filter(([o]) => new URL(o).hostname.endsWith('.uk')).map(([o]) => `${o}/`));
await vite.close();
process.exit(0); // the engine's long timers are still waiting
