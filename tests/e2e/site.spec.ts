// End-to-end checks of the built site, served by `vite preview` with the production CSP. The API is
// mocked per test (page.route), so every state can be photographed without touching the network.
import { expect, type Page, type Route, test } from '@playwright/test';
import type { InspectResponse, LinkResult } from '../../src/model';

const hop = (n: number, host: string, domain: string, kind: LinkResult['hops'][number]['kind'], status: number | null, note = '') => ({
  n,
  host,
  domain,
  kind,
  status,
  note,
  flags: [],
});

const scam: LinkResult = {
  level: 'scam',
  summary: 'This link pretends to be Evri. It ends up on parcel-help.example.',
  reasons: [
    { severity: 'danger', text: 'The address uses the name Evri, but the website belongs to parcel-help.example.' },
    { severity: 'danger', text: 'The website was registered 5 days ago.' },
    { severity: 'warn', text: 'A link shortener hid where the link was going.' },
  ],
  hops: [hop(1, 'bit.ly', 'bit.ly', 'shortener', 301), hop(2, 'evri.com.parcel-help.example', 'parcel-help.example', 'final', 200)],
  finalUrl: 'https://evri.com.parcel-help.example/redeliver?id=88',
  domain: 'parcel-help.example',
  ageDays: 5,
  registered: '2026-11-26',
  stopped: null,
  next: ['Don’t open it, and don’t reply.', 'Expecting something from Evri? Use its app if you have it, or type evri.com yourself.', 'Forward a scam text to 7726. It’s free in the UK, and helps phone networks block the sender. Then delete it.', 'Already typed in card or bank details? Call your bank now: dial 159, or the number on your card.'],
  checks: [
    { label: 'Real website', result: 'parcel-help.example', source: 'Public Suffix List', state: 'info' },
    { label: 'Registered', result: '26 November 2026, 5 days ago, through Example Registrar Ltd', source: 'The registry’s record (RDAP)', state: 'warn' },
    { label: 'Malware list', result: 'Couldn’t check this time', source: 'URLhaus (abuse.ch), asked during this check', state: 'unknown' },
    { label: 'Brand names', result: 'Pretends to be Evri', source: 'LinkEye’s brand list', state: 'danger' },
    { label: 'Encryption', result: 'Uses https, with a certificate from Example CA, valid until 24 February 2027', source: 'The website’s own answer', state: 'info' },
  ],
};
const safe: LinkResult = {
  level: 'safe',
  summary: 'No red flags found. It ends up on www.gov.uk.',
  reasons: [],
  hops: [hop(1, 'www.gov.uk', 'www.gov.uk', 'final', 200)],
  finalUrl: 'https://www.gov.uk/check-mot-history',
  domain: 'www.gov.uk',
  ageDays: 9000,
  stopped: null,
};
const careful: LinkResult = {
  level: 'careful',
  summary: 'We couldn’t finish checking this link. It got as far as slow-site.example.',
  reasons: [{ severity: 'warn', text: 'We couldn’t follow this link to the end: didn’t answer in time.' }],
  hops: [hop(1, 'slow-site.example', 'slow-site.example', 'start', null, 'Didn’t answer in time.')],
  finalUrl: 'https://slow-site.example/',
  domain: 'slow-site.example',
  ageDays: null,
  stopped: 'timeout',
  partial: true,
};

type Mock = { status: number; body: InspectResponse | { error: string } };
const MOCKS: Record<string, Mock> = {
  scam: { status: 200, body: { results: [scam], more: 0, checkedAt: '2026-12-01T12:00:00.000Z', signs: ['It asks for a small payment (£1.45). A tiny fee is a common way to get your card details.'] } },
  safe: { status: 200, body: { results: [safe], more: 0 } },
  careful: { status: 200, body: { results: [careful], more: 0 } },
  multi: { status: 200, body: { results: [scam, safe], more: 2 } },
  message: {
    status: 200,
    body: {
      results: [],
      more: 0,
      checkedAt: '2026-12-01T12:00:00.000Z',
      signs: ['It says it’s family on a new number: “Hi mum, I dropped my phone”. Call them on the number you already have before you answer.'],
      next: ['Don’t reply, and don’t call a number from the message.', 'Call the person or company on a number you already have.'],
    },
  },
  rate: { status: 429, body: { error: 'rate' } },
  server: { status: 500, body: { error: 'server' } },
  'no-link': { status: 400, body: { error: 'no-link' } },
};

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    // The browser logs every non-2xx response; for the mocked error states that answer is the point.
    if (m.type() === 'error' && !/^Failed to load resource: the server responded with a status of (400|429|500)/.test(m.text())) problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

async function mockApi(page: Page, name: string, seen?: unknown[]): Promise<void> {
  await page.route('**/api/inspect', (route: Route) => {
    seen?.push(route.request().postDataJSON());
    const mock = MOCKS[name] as Mock;
    return route.fulfill({ status: mock.status, contentType: 'application/json', body: JSON.stringify(mock.body) });
  });
}

async function check(page: Page, name: string, open = false): Promise<void> {
  await mockApi(page, name);
  if (open) await page.goto('/');
  await page.locator('#input').fill('Your parcel: https://bit.ly/x');
  await page.locator('#go').click();
  if (name === 'rate' || name === 'server') await expect(page.locator('#notice')).toBeVisible();
  else await expect(page.locator('#result')).toHaveClass(/is-in/);
}

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

const states = ['start', 'scam', 'safe', 'careful', 'multi', 'message', 'rate', 'server'];
for (const width of [320, 390, 768, 1440]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: width < 500 ? 800 : 900 }, reducedMotion: 'reduce' });
    for (const state of states) {
      test(state, async ({ page }) => {
        const problems = watch(page);
        await page.goto('/');
        await settle(page);
        if (state !== 'start') await check(page, state);
        await settle(page);
        const layout = await page.evaluate(() => {
          const wrapped: string[] = [];
          const small: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>('main .btn, main button, main a, header a, header button, footer a')) {
            if (el.getClientRects().length === 0 || el.closest('[hidden]') || el.classList.contains('skip')) continue;
            if (getComputedStyle(el).visibility === 'hidden') continue;
            const r = el.getBoundingClientRect();
            const label = (el.textContent ?? '').trim().slice(0, 30);
            if (el.getClientRects().length > 1) wrapped.push(label);
            if (r.height < 44 || r.width < 44) small.push(`${label} ${Math.round(r.width)}x${Math.round(r.height)}`);
          }
          return { sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, wrapped, small };
        });
        expect(layout.sideways, 'sideways scroll').toBeLessThanOrEqual(0);
        expect(layout.wrapped, 'clickable text that wraps').toEqual([]);
        expect(layout.small, 'touch targets under 44px').toEqual([]);
        expect(problems, 'console errors (the CSP is enforced)').toEqual([]);
        await page.screenshot({ path: `design/screenshots/kinetic/${width}-${state}.png`, fullPage: true });
      });
    }
  });
}

test.describe('behaviour', () => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

  test('the first visit shows no sample result and no sample button: only the checker', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#result')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Try a sample text' })).toHaveCount(0);
    await expect(page.locator('#cap')).toContainText('A typical scam address');
    await expect(page.locator('#addr a, .train a, .tunnel a')).toHaveCount(0);
  });

  test('a check sends only the text, then shows the real verdict, route and address', async ({ page }) => {
    const seen: unknown[] = [];
    await mockApi(page, 'scam', seen);
    await page.goto('/');
    await page.locator('#input').fill('Evri: pay at https://bit.ly/x');
    await page.locator('#go').click();
    await expect(page.locator('#result-label')).toHaveText('Your result');
    expect(seen).toEqual([{ text: 'Evri: pay at https://bit.ly/x' }]);
    await expect(page.locator('#addr .reg')).toHaveText('parcel-help.example');
    await expect(page.locator('#train .car')).toHaveCount(2);
    await expect(page.locator('#why p')).toHaveCount(3);
    await expect(page.locator('#stamp')).toHaveText('Likely scam');
    await expect(page.locator('#progress')).toContainText('The real website is parcel-help.example');
    await expect(page.locator('#base .reg')).toHaveText('parcel-help.example');
  });

  test('the result shows what was checked, where each fact came from, and signs in the message', async ({ page }) => {
    await check(page, 'scam', true);
    await expect(page.locator('#result-note')).toContainText(/^Checked live at \d\d:\d\d on \d{1,2} December 2026\. Nothing you pasted was stored\.$/);
    const rows = page.locator('#checked-list li');
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(3)).toHaveClass(/ck--danger/);
    await expect(rows.nth(3)).toContainText('Pretends to be Evri');
    await expect(rows.nth(3)).toContainText('Red flag · LinkEye’s brand list');
    await expect(rows.nth(2)).toContainText('Not checked');
    await expect(page.locator('#signs-list li')).toHaveText(['It asks for a small payment (£1.45). A tiny fee is a common way to get your card details.']);
    await check(page, 'safe');
    await expect(page.locator('#signs')).toBeHidden();
    await expect(page.locator('#checked')).toBeHidden();
  });

  test('what to do now comes right after the verdict, in order', async ({ page }) => {
    await check(page, 'scam', true);
    await expect(page.getByRole('heading', { name: 'What to do now' })).toBeVisible();
    await expect(page.locator('#next-list li')).toHaveCount(4);
    await expect(page.locator('#next-list li').nth(1)).toContainText('type evri.com yourself');
    await expect(page.locator('#next a')).toHaveCount(0);
    await check(page, 'safe');
    await expect(page.locator('#next')).toBeHidden();
  });

  test('a scam message without a link shows its signs and what to do, and no verdict; the next link shows one again', async ({ page }) => {
    await check(page, 'message', true);
    await expect(page.locator('#result-label')).toHaveText('Your message');
    await expect(page.locator('#signs-list li')).toHaveCount(1);
    await expect(page.locator('#next-list li')).toHaveCount(2);
    for (const id of ['#verdict', '#tunnel', '#stats', '#addr', '#train', '#why', '#checked']) await expect(page.locator(id)).toBeHidden();
    await expect(page.locator('#result')).not.toContainText('verdict on the link', { useInnerText: true });
    await page.unroute('**/api/inspect');
    await check(page, 'scam');
    await expect(page.locator('#verdict')).toBeVisible();
    await expect(page.locator('#result-label')).toHaveText('Your result');
  });

  test('text with nothing to show puts the last answer away instead of leaving an empty one', async ({ page }) => {
    await check(page, 'message', true);
    await page.unroute('**/api/inspect');
    await mockApi(page, 'no-link');
    await page.locator('#input').fill('see you at 6');
    await page.locator('#go').click();
    await expect(page.locator('#help')).toContainText('We couldn’t find a link');
    await expect(page.locator('#result')).toBeHidden();
  });

  test('only a safe result offers Open anyway, in a new tab without a referrer', async ({ page }) => {
    await mockApi(page, 'safe');
    await page.goto('/');
    await page.locator('#input').fill('https://www.gov.uk/check-mot-history');
    await page.locator('#go').click();
    const open = page.getByRole('link', { name: 'Open anyway' });
    await expect(open).toHaveAttribute('href', 'https://www.gov.uk/check-mot-history');
    await expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(open).toHaveAttribute('target', '_blank');
    await expect(page.locator('#verdict')).toHaveAccessibleName('Looks safe');
  });

  test('Copy link puts the final address on the clipboard', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await check(page, 'scam', true);
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://evri.com.parcel-help.example/redeliver?id=88');
  });

  test('an empty submit explains itself and marks the field', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Check link' }).click();
    await expect(page.locator('#help')).toContainText('Nothing to check yet');
    await expect(page.locator('#input')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#input')).toBeFocused();
  });

  test('text without a link is explained under the box', async ({ page }) => {
    await mockApi(page, 'no-link');
    await page.goto('/');
    await page.locator('#input').fill('call us back about your parcel');
    await page.locator('#go').click();
    await expect(page.locator('#help')).toContainText('We couldn’t find a link');
    await expect(page.locator('#input')).toHaveAttribute('aria-invalid', 'true');
  });

  // Found on the live site: with the script blocked, the form sent itself and put the pasted text in the address.
  test('a tap before the script has loaded sends nothing and keeps the text', async ({ page }) => {
    await page.route('**/*.js', (route) => route.abort());
    await page.goto('/');
    const sent: string[] = [];
    page.on('request', (r) => sent.push(r.url()));
    await page.fill('#input', 'https://private.example/reset?token=SECRET');
    await page.click('#go');
    await page.waitForTimeout(300);
    expect(sent).toEqual([]);
    expect(page.url()).not.toContain('SECRET');
    await expect(page.locator('#input')).toHaveValue('https://private.example/reset?token=SECRET');
  });

  test('too many checks shows a plain notice with Try again', async ({ page }) => {
    await mockApi(page, 'rate');
    await page.goto('/');
    await page.locator('#input').fill('https://a.example/');
    await page.locator('#go').click();
    await expect(page.getByRole('heading', { name: 'Slow down a little' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
  });

  test('several links: the worst is shown first and the others can be opened', async ({ page }) => {
    await mockApi(page, 'multi');
    await page.goto('/');
    await page.locator('#input').fill('https://a.example/ https://b.example/');
    await page.locator('#go').click();
    await expect(page.locator('#others-list button')).toHaveCount(2);
    await expect(page.locator('#others-more')).toContainText('2 more');
    await page.locator('#others-list button').nth(1).click();
    await expect(page.locator('#verdict')).toHaveAccessibleName('Looks safe');
  });

  test('the phone menu opens, closes with Escape and returns focus', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.locator('#menu-btn')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'FAQ' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#menu-btn')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#menu-btn')).toBeFocused();
  });

  test('back to top appears after scrolling and returns to the headline', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.scrollTo(0, 2500));
    const toTop = page.getByRole('link', { name: 'Back to top' });
    await expect(toTop).toBeVisible();
    await toTop.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator('#hero-title')).toBeFocused();
  });

  test('the first Tab stop is the skip link, with a visible focus ring', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to the checker' });
    await expect(skip).toBeFocused();
    expect(await skip.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe('3px');
  });

  test('going offline shows the banner and coming back hides it', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.locator('#banner')).toBeHidden();
    await context.setOffline(true);
    await expect(page.locator('#banner')).toBeVisible();
    await context.setOffline(false);
    await expect(page.locator('#banner')).toBeHidden();
  });

  test('the questions open', async ({ page }) => {
    await page.goto('/');
    await page.locator('#faq summary').first().click();
    await expect(page.locator('#faq details').first()).toHaveAttribute('open', '');
  });
});

test.describe('laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('the headline, the box and the Check button fit above the fold', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const bottom = await page.locator('#go').evaluate((el) => el.getBoundingClientRect().bottom);
    expect(bottom).toBeLessThanOrEqual(800);
  });

  test('the production bundle carries no dev API code and no inline styles', async ({ page, request }) => {
    const html = await (await request.get('/')).text();
    expect(html).not.toMatch(/\sstyle="/);
    await page.goto('/');
    const scripts = await page.evaluate(() => [...document.scripts].map((s) => s.src));
    for (const src of scripts) expect(await (await request.get(src)).text()).not.toContain('linkeye-dev-api');
  });
});

for (const path of ['/about/', '/privacy/']) {
  for (const width of [320, 1440]) {
    test(`${path} at ${width}px fits, has big enough targets and no console errors`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const problems = watch(page);
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => ({
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: [...document.querySelectorAll<HTMLElement>('header a, footer a')]
          .filter((el) => el.getClientRects().length && !el.classList.contains('skip'))
          .filter((el) => el.getBoundingClientRect().height < 44)
          .map((el) => el.textContent),
      }));
      expect(layout.sideways).toBeLessThanOrEqual(0);
      expect(layout.small).toEqual([]);
      expect(problems).toEqual([]);
      await page.screenshot({ path: `design/screenshots/kinetic/${width}${path.replaceAll('/', '-')}page.png`, fullPage: true });
    });
  }
}

test.describe('QR code', () => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

  test('a QR picture is read on the device with the self-hosted decoder, then only its link is checked', async ({ page }) => {
    const problems = watch(page);
    const outside: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost:4173/')) outside.push(r.url());
    });
    const seen: unknown[] = [];
    await mockApi(page, 'scam', seen);
    await page.goto('/');
    await page.locator('#qr').setInputFiles(new URL('./fixtures/qr-bitly.png', import.meta.url).pathname);
    await expect(page.locator('#input')).toHaveValue('https://bit.ly/qr-test', { timeout: 15_000 });
    await expect(page.locator('#result-label')).toHaveText('Your result');
    expect(seen).toEqual([{ text: 'https://bit.ly/qr-test' }]);
    expect(outside, 'requests that left the site').toEqual([]);
    expect(problems, 'console errors (the CSP is enforced)').toEqual([]);
  });
});

test.describe('review fixes', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a check that lands while a route is still replaying gets its own route, stop by stop', async ({ page }) => {
    let answer = 'safe';
    await page.route('**/api/inspect', (route) => {
      const mock = MOCKS[answer] as Mock;
      return route.fulfill({ status: mock.status, contentType: 'application/json', body: JSON.stringify(mock.body) });
    });
    await page.goto('/');
    await page.locator('#input').fill('https://www.gov.uk/');
    await page.locator('#go').click();
    await expect(page.locator('#result')).toHaveClass(/is-in/, { timeout: 15_000 });
    await page.evaluate(() => {
      const w = window as unknown as { progressSeen: string[] };
      w.progressSeen = [];
      const el = document.querySelector('#progress');
      if (el) new MutationObserver(() => w.progressSeen.push(el.textContent ?? '')).observe(el, { childList: true, characterData: true, subtree: true });
    });
    answer = 'scam';
    await page.locator('#replay').click();
    await page.locator('#input').fill('https://bit.ly/x');
    await page.locator('#go').click();
    await expect(page.locator('#progress')).toContainText('The real website is parcel-help.example', { timeout: 15_000 });
    const seen = await page.evaluate(() => (window as unknown as { progressSeen: string[] }).progressSeen);
    expect(seen).toContain('Stop 1 of 2: bit.ly');
  });

  test('a stop on an IPv6 address shows the address itself in the tunnel', async ({ page }) => {
    const ipv6: LinkResult = { ...safe, hops: [hop(1, '2606:4700::1111', '2606:4700::1111', 'start', 302), hop(2, 'www.gov.uk', 'www.gov.uk', 'final', 200)] };
    await page.route('**/api/inspect', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [ipv6], more: 0 }) }));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.locator('#input').fill('http://[2606:4700::1111]/');
    await page.locator('#go').click();
    await expect(page.locator('#result-label')).toHaveText('Your result');
    await expect(page.locator('#tunnel .frame')).toHaveCount(1);
    await expect(page.locator('#tunnel .frame .th')).toHaveText('2606:4700::1111');
  });
});

// The Android share sheet sends a POST to the manifest's share_target. The service worker keeps the text on the
// phone, opens the page, and the page checks it; nothing about it is left behind, and it never goes in an address.
test.describe('install and share', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the page offers a manifest with icons and a POST share target', async ({ page, request }) => {
    await page.goto('/');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    const manifest = await (await request.get(href ?? '')).json();
    expect(manifest).toMatchObject({ name: 'LinkEye', start_url: '/', display: 'standalone' });
    expect(manifest.share_target).toEqual({ action: '/share/', method: 'POST', enctype: 'application/x-www-form-urlencoded', params: { title: 'title', text: 'text', url: 'url' } });
    for (const icon of manifest.icons) expect((await request.get(icon.src)).headers()['content-type']).toBe('image/png');
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  });

  test('text shared from another app is checked, and is gone from the phone afterwards', async ({ page }) => {
    const seen: unknown[] = [];
    await mockApi(page, 'scam', seen);
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.evaluate(() => {
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = '/share/';
      for (const [name, value] of [['title', ''], ['text', 'Evri: your parcel is held, pay at https://bit.ly/x']]) {
        const field = document.createElement('input');
        field.name = name ?? '';
        field.value = value ?? '';
        form.append(field);
      }
      document.body.append(form);
      form.submit();
    });
    await expect(page.locator('#result')).toHaveClass(/is-in/);
    expect(seen).toEqual([{ text: 'Evri: your parcel is held, pay at https://bit.ly/x' }]);
    await expect(page.locator('#input')).toHaveValue('Evri: your parcel is held, pay at https://bit.ly/x');
    expect(page.url()).not.toContain('bit.ly');
    expect(page.url()).not.toContain('#shared');
    expect(await page.evaluate(async () => (await caches.open('linkeye-share')).keys().then((k) => k.length))).toBe(0);
  });
});
