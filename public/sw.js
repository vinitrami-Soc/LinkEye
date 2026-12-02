// LinkEye's service worker has one job: take text shared from another app (the Android share sheet sends it
// to the manifest's share_target as a POST) and hand it to the page, on the phone. The text is kept only until
// the page reads it, is never put in an address, and never leaves the phone from here. Nothing else is
// cached or intercepted (docs/THREAT-MODEL.md T4).
const STORE = 'linkeye-share';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || url.origin !== self.location.origin || url.pathname !== '/share/') return;
  event.respondWith(receive(event.request));
});

async function receive(request) {
  const parts = [];
  try {
    const form = await request.formData();
    // Android puts the link in "text" (its share sheet has no url field); other apps may use any of the three.
    for (const name of ['title', 'text', 'url']) {
      const value = form.get(name);
      const text = typeof value === 'string' ? value.trim() : '';
      if (text && !parts.some((p) => p.includes(text))) parts.push(text);
    }
  } catch {
    // An unreadable share is dropped; the page opens with an empty box.
  }
  try {
    const cache = await caches.open(STORE);
    await cache.put('/share/latest', new Response(parts.join('\n').slice(0, 2000)));
  } catch {
    // No room to hand it over (storage full): LinkEye still opens, with an empty box.
  }
  return Response.redirect('/#shared', 303);
}
