// Known malware links from URLhaus (abuse.ch, https://urlhaus.abuse.ch/api/). Only each stop's host name is
// sent, never the link (THREAT-MODEL T4); the exact link is matched here. Only entries URLhaus marks "online"
// count: its list also keeps old and test entries (on 2026-12-01 https://example.com/ was listed, offline,
// tagged "test"). Any failure means "not checked", never a guess.
// shortcut: a host answer holds at most the 100 newest links (github.com had 65,836 on 2026-12-01), so an
// older link on a very busy host can be missed. Asking about the full link would catch it, but would send it.
const API = 'https://urlhaus-api.abuse.ch/v1/host/';
const MAX_BYTES = 524_288;

type Entry = { url?: unknown; url_status?: unknown };

function key(url: URL): string {
  const clean = new URL(url.href);
  clean.hash = '';
  return clean.href;
}

/**
 * Returns the `href`s of the given links that URLhaus lists as spreading malware right now, or null when the
 * list couldn't be checked (no key, or a host went unanswered and nothing was found on the others).
 */
// A slow URLhaus must not hold up every check, so it gets its own short limit inside the request's 8 s.
export function makeUrlhausLookup(authKey: string | undefined, fetchImpl: typeof fetch = fetch, timeoutMs = 3000) {
  async function online(host: string, apiKey: string, signal: AbortSignal): Promise<Set<string> | null> {
    const found = new Set<string>();
    try {
      const res = await fetchImpl(API, { method: 'POST', body: new URLSearchParams({ host }), headers: { 'Auth-Key': apiKey }, signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]), redirect: 'error' });
      if (!res.ok) return null;
      const text = await res.text();
      if (text.length > MAX_BYTES) return null;
      for (const e of (JSON.parse(text) as { urls?: Entry[] }).urls ?? []) {
        if (e.url_status === 'online' && typeof e.url === 'string' && URL.canParse(e.url)) found.add(key(new URL(e.url)));
      }
      return found;
    } catch {
      return null;
    }
  }

  return async function listed(urls: URL[], signal: AbortSignal): Promise<Set<string> | null> {
    if (!authKey) return null;
    const hosts = [...new Set(urls.map((u) => u.hostname))];
    const lists = new Map(await Promise.all(hosts.map(async (h) => [h, await online(h, authKey, signal)] as const)));
    const found = new Set(urls.filter((u) => lists.get(u.hostname)?.has(key(u))).map((u) => u.href));
    // A listing found is a fact; "not on the list" holds only when every host answered.
    return found.size || [...lists.values()].every(Boolean) ? found : null;
  };
}
