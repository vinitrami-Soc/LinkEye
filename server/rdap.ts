// Domain age from RDAP (RFC 9224 bootstrap). Only the registrable domain is sent, never the link
// (THREAT-MODEL T4). Any failure means "unknown", never a guess.
const BOOTSTRAP = 'https://data.iana.org/rdap/dns.json';
const DAY = 86_400_000;
const MAX_BYTES = 262_144;

type Services = [string[], string[]][];

/** When the registry says a domain was registered: the day (YYYY-MM-DD, UTC) and the whole days since. */
export interface Registration {
  days: number;
  date: string;
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error('RDAP answer too large');
  return JSON.parse(text);
}

export function makeAgeLookup(fetchImpl: typeof fetch = fetch, now: () => Date = () => new Date()) {
  // The download itself is kept, so lookups that start together share one; a failed one is not kept.
  let services: { at: number; list: Promise<Services> } | null = null;

  function bootstrap(signal: AbortSignal): Promise<Services> {
    if (services && now().getTime() - services.at < DAY) return services.list;
    const list = fetchImpl(BOOTSTRAP, { signal, redirect: 'error' }).then(async (res) => {
      if (!res.ok) throw new Error(`bootstrap ${res.status}`);
      return ((await readJson(res)) as { services?: Services }).services ?? [];
    });
    const entry = { at: now().getTime(), list };
    services = entry;
    list.catch(() => {
      if (services === entry) services = null;
    });
    return list;
  }

  return async function registration(domain: string, signal: AbortSignal): Promise<Registration | null> {
    try {
      const tld = domain.split('.').at(-1)?.toLowerCase() ?? '';
      const list = await bootstrap(signal);
      const base = list.find(([tlds]) => tlds.includes(tld))?.[1].find((u) => u.startsWith('https://'));
      if (!base) return null;
      const url = new URL(`domain/${encodeURIComponent(domain)}`, base.endsWith('/') ? base : `${base}/`);
      const res = await fetchImpl(url.href, { signal, redirect: 'error', headers: { accept: 'application/rdap+json' } });
      if (!res.ok) return null;
      const events = ((await readJson(res)) as { events?: { eventAction?: string; eventDate?: string }[] }).events ?? [];
      const registered = events.find((e) => e.eventAction === 'registration')?.eventDate;
      const when = registered ? Date.parse(registered) : Number.NaN;
      if (Number.isNaN(when)) return null;
      return { days: Math.max(0, Math.floor((now().getTime() - when) / DAY)), date: new Date(when).toISOString().slice(0, 10) };
    } catch {
      return null;
    }
  };
}
