/**
 * End-to-end test of the pop-up poster (admin form and API, public pop-up) against a production
 * build running on the in-memory mock Supabase — never the real project.
 *
 *   1. MOCK_CONTENT=seed npx tsx tests/mock-supabase/server.ts, behind a local HTTPS proxy on :443
 *      (the site only loads uploaded images over https, from a host without a port)
 *   2. Build and start with NEXT_PUBLIC_SUPABASE_URL=https://127.0.0.1, the mock keys of
 *      tests/e2e/enquiries-admin.ts, CONTENT_SOURCE=supabase, NODE_TLS_REJECT_UNAUTHORIZED=0, on :3101
 *   3. NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx tests/e2e/popup-poster.ts
 *
 * Uploading through the form needs the IMAGES binding (`next dev` or Cloudflare): ONLY=upload runs
 * that part alone against `next dev`. Screenshots: SHOTS=<folder>.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from 'playwright';
import sharp from 'sharp';
import { adminLogin } from '../visual/enquiries-shots';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3101').replace(/\/$/, '');
const MOCK = process.env.MOCK_URL ?? 'http://127.0.0.1:54329';
const MEDIA = `${process.env.MOCK_HTTPS_URL ?? 'https://127.0.0.1'}/storage/v1/object/public/media/`;
const SHOTS = process.env.SHOTS ?? '';
const DIALOG = '#ketPopup';

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`);
}
async function step(name: string, fn: () => Promise<void>) {
  console.log(`\n${name}`);
  try {
    await fn();
  } catch (err) {
    check(`${name}: completed without error`, false, err instanceof Error ? err.message.split('\n')[0] : String(err));
  }
}

const HEADERS = { apikey: 'mock', 'Content-Type': 'application/json' };
/** A poster with a coloured edge on every side, so any cropping shows in the screenshots. */
async function poster(name: string, width: number, height: number): Promise<string> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#d62828"/><rect x="16" y="16" width="${width - 32}" height="${height - 32}" fill="#fff4d6"/><text x="50%" y="45%" font-size="${Math.min(width, height) / 9}" font-family="sans-serif" text-anchor="middle">NAVAGRAGAM TRIP</text><text x="50%" y="58%" font-size="${Math.min(width, height) / 16}" font-family="sans-serif" text-anchor="middle">${width} x ${height}</text></svg>`;
  const body = await sharp(Buffer.from(svg)).webp({ quality: 90 }).toBuffer();
  await fetch(`${MOCK}/storage/v1/object/media/uploads/${name}.webp`, { method: 'POST', headers: { 'Content-Type': 'image/webp' }, body: new Uint8Array(body) });
  return `${MEDIA}uploads/${name}.webp`;
}

const DEFAULTS = { enabled: true, image_url: '', mobile_image_url: null, link_url: null, show_on: 'home', frequency: 'every_visit', delay_seconds: 0, start_date: null, end_date: null };
const india = (days = 0) => new Date(Date.now() + 330 * 60000 + days * 86400000).toISOString().slice(0, 10);

async function main() {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  const browser: Browser = await chromium.launch();
  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
  const admin = await adminCtx.newPage();
  // `next start` can hang on resizing a local file (see scripts/build-assets.ts): not under test here.
  const pixel = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#fff' } }).png().toBuffer();
  await adminCtx.route(/_next\/image\?url=%2Fassets/, (r) => r.fulfill({ body: pixel, contentType: 'image/png' }));
  const problems: string[] = [];
  const watch = (p: Page) => {
    // /admin/home: its live preview (a sandboxed frame) already logs a blocked icon, without this feature.
    p.on('console', (m) => m.type() === 'error' && !p.url().endsWith('/admin/home') && problems.push(`${p.url()}: ${m.text().slice(0, 200)}`));
    p.on('pageerror', (e) => problems.push(`${p.url()}: ${e.message}`));
  };
  const put = (data: object, headers: Record<string, string> = {}) => admin.request.put(`${BASE}/api/admin/popup-poster`, { headers: { Origin: BASE, ...headers }, data });
  /** Saves through the real API, then waits until the public page has been renewed. */
  async function save(patch: object) {
    // The database trigger sets updated_at; the mock has no triggers.
    await fetch(`${MOCK}/rest/v1/popup_poster?id=eq.1`, { method: 'PATCH', headers: HEADERS, body: JSON.stringify({ updated_at: new Date().toISOString() }) });
    const res = await put({ ...DEFAULTS, ...patch });
    if (!res.ok()) throw new Error(`save failed: ${await res.text()}`);
    // The first request after a save may still be answered with the page being renewed.
    for (const p of ['/', '/packages']) for (let i = 0; i < 2; i++) await fetch(BASE + p);
    await new Promise((r) => setTimeout(r, 300));
  }
  const visitor = async (o: BrowserContextOptions = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, ...o });
    await ctx.addInitScript('globalThis.__name = (f) => f;'); // tsx helper used inside evaluated functions
    await ctx.route(/google|gstatic/, (r) => r.abort());
    return ctx;
  };
  const visit = async (ctx: BrowserContext, p = '/') => {
    const page = await ctx.newPage();
    watch(page);
    await page.goto(BASE + p, { waitUntil: 'load' });
    return page;
  };
  const shows = (page: Page, ms = 4000) => page.waitForSelector(`${DIALOG}.is-on`, { timeout: ms }).then(() => true, () => false);

  if (process.env.ONLY === 'upload') {
    await adminLogin(admin);
    await uploadFlow(admin);
    await browser.close();
    return finish();
  }

  await fetch(`${MOCK}/__mock/reset`, { method: 'POST', body: '{}' });
  await fetch(`${MOCK}/__mock/insert/popup_poster`, { method: 'POST', body: JSON.stringify({ id: 1, enabled: false, updated_at: new Date().toISOString() }) });
  const portrait = await poster('portrait', 1080, 1620);
  const story = await poster('story', 1080, 1920);
  const landscape = await poster('landscape', 1920, 1080);
  const square = await poster('square', 1200, 1200);
  const small = await poster('small', 300, 400);

  await step('API protection', async () => {
    const res = await fetch(`${BASE}/api/admin/popup-poster`, { method: 'PUT', headers: { Origin: BASE, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...DEFAULTS, image_url: square }) });
    check('without a session → 401', res.status === 401, res.status);
    const page = await fetch(`${BASE}/admin/popup-poster`, { redirect: 'manual' });
    check('the admin page sends signed-out visitors to the login', page.status === 307 && /\/admin\/login/.test(page.headers.get('location') ?? ''), page.status);
  });

  await adminLogin(admin);
  watch(admin);

  await step('Admin form: badges, validation, save on and off', async () => {
    await admin.goto(`${BASE}/admin/popup-poster`, { waitUntil: 'networkidle' });
    check('menu link is current', (await admin.locator('.adm-nav a[aria-current=page]').textContent())?.trim() === 'Pop-up poster');
    const badges = await admin.locator('.adm-need').allTextContents();
    check('every field has a badge (4 Required, 5 Optional)', badges.filter((b) => b === 'Required').length === 4 && badges.filter((b) => b === 'Optional').length === 5, badges);
    const submit = () => admin.click('button[type=submit]:has-text("Save pop-up")');
    await admin.getByRole('switch').check();
    await admin.getByLabel('Link when the poster is clicked').fill('packages page');
    await admin.getByLabel('Start date').fill('2026-12-25');
    await admin.getByLabel('End date').fill('2026-12-24');
    await submit();
    const text = (await admin.locator('.adm-error').allTextContents()).join(' | ');
    check('missing image message', /upload a poster image/i.test(text), text);
    check('bad link message', /starting with \//i.test(text), text);
    check('end before start message', /cannot be before the start date/i.test(text), text);
    if (SHOTS) await admin.screenshot({ path: path.join(SHOTS, 'admin-errors.png'), fullPage: true });
    const bad = await put({ ...DEFAULTS, link_url: 'javascript:alert(1)', start_date: '2026-12-25', end_date: '2026-12-24' });
    const body = await bad.json();
    check('the server refuses the same mistakes (400)', bad.status() === 400 && Boolean(body.errors.image_url && body.errors.link_url && body.errors.end_date), body);
    const csrf = await put({ ...DEFAULTS, image_url: square }, { Origin: 'https://evil.example' });
    check('another site → 403', csrf.status() === 403, csrf.status());

    // Switch it on through the form, starting from a stored image.
    await save({ enabled: false, image_url: small, frequency: 'once_per_session' });
    await admin.goto(`${BASE}/admin/popup-poster`, { waitUntil: 'networkidle' });
    check('image size and the "too narrow" warning are shown', /300 × 400 px/.test((await admin.locator('[data-size]').textContent()) ?? '') && (await admin.getByText('only 300 px wide').count()) === 1);
    await admin.getByRole('switch').check();
    await submit();
    check('success message', /Saved/.test((await admin.locator('.adm-toast--ok').textContent({ timeout: 8000 })) ?? ''));
    const ctx = await visitor();
    await ctx.request.get(BASE); // the first visit after a save starts the renewal
    await new Promise((r) => setTimeout(r, 500));
    check('switched on in the admin → shown on the website, no rebuild', await shows(await visit(ctx), 6000));
    await ctx.close();
    await admin.getByRole('switch').uncheck();
    await submit();
    await admin.getByText('switched off', { exact: false }).last().waitFor();
    const off = await visitor();
    await off.request.get(BASE);
    await new Promise((r) => setTimeout(r, 500));
    const page = await visit(off);
    check('switched off → gone, and no trace in the HTML', !(await shows(page, 3500)) && !(await page.content()).includes('popupPosterData'));
    await off.close();
  });

  await step('Poster fully visible at every size', async () => {
    const shapes: [string, string, number, number][] = [
      ['portrait', portrait, 1080, 1620],
      ['story', story, 1080, 1920],
      ['landscape', landscape, 1920, 1080],
      ['square', square, 1200, 1200],
      ['small', small, 300, 400],
    ];
    const screens = [[375, 667], [375, 812], [414, 896], [768, 1024], [1024, 768], [1440, 900], [812, 375]];
    for (const [name, url, nw, nh] of shapes) {
      await save({ image_url: url });
      for (const [width, height] of screens) {
        const ctx = await visitor({ viewport: { width, height }, deviceScaleFactor: width < 1000 ? 2 : 1 });
        const page = await visit(ctx);
        const label = `${name} ${width}×${height}`;
        if (!(await shows(page, 8000))) {
          check(`${label}: opens`, false);
          await ctx.close();
          continue;
        }
        await page.waitForTimeout(260);
        const m = await page.evaluate(() => {
          const el = document.querySelector('#ketPopup img') as HTMLImageElement;
          const r = el.getBoundingClientRect();
          const b = document.querySelector('.ket-popup-close')!.getBoundingClientRect();
          const on = (x: number, y: number) => document.elementFromPoint(x, y);
          return {
            img: { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height },
            btn: { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height },
            hit: [on(r.left + 2, r.top + r.height / 2), on(r.left + 2, r.bottom - 2), on(r.right - 2, r.bottom - 2), on(r.left + r.width / 2, r.top + 2)].every((e) => e === el),
            src: el.currentSrc,
            natural: document.documentElement.clientWidth,
          };
        });
        const { img, btn } = m;
        const inside = img.x >= 0 && img.y >= 0 && img.r <= width && img.b <= height;
        const ratio = Math.abs(img.w / img.h - nw / nh) < 0.01;
        // Room for the button row (44px) and 12px above and below.
        const maxH = Math.min(0.85 * height, height - 68);
        const limits = img.w <= Math.min(0.92 * width, 900, nw) + 1 && img.h <= maxH + 1;
        const biggest = Math.abs(img.w - Math.min(0.92 * width, 900, nw, (maxH * nw) / nh)) < 1.5;
        const btnOk = Math.abs(btn.w - 36) < 0.1 && Math.abs(btn.h - 36) < 0.1 && btn.x >= 0 && btn.y >= 8 && btn.r <= width - 8;
        const sharpCopy = !m.src.includes('/_next/image') || m.src.includes('q=90');
        check(`${label}: whole, right shape, as large as fits; close button in the screen`, inside && ratio && limits && biggest && btnOk && m.hit && sharpCopy, m);
        check(`${label}: close button 8px above the poster, at its right edge`, Math.abs(img.y - btn.b - 8) < 0.5 && Math.abs(img.r - btn.r) < 0.5, { img, btn });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-${width}x${height}.png`) });
        await ctx.close();
      }
    }
  });

  await step('Mobile version below 640 px', async () => {
    await save({ image_url: landscape, mobile_image_url: story });
    for (const [width, want] of [[375, 'story'], [768, 'landscape']] as const) {
      const ctx = await visitor({ viewport: { width, height: 812 } });
      const page = await visit(ctx);
      await shows(page);
      const src = decodeURIComponent(await page.locator(`${DIALOG} img`).evaluate((i: HTMLImageElement) => i.currentSrc));
      check(`${width} px shows the ${want} poster`, src.includes(`${want}.webp`), src);
      await ctx.close();
    }
  });

  await step('How often, and where', async () => {
    await save({ image_url: square, frequency: 'once_per_session', show_on: 'all' });
    let ctx = await visitor();
    let page = await visit(ctx);
    check('once per visit: first page shows it', await shows(page));
    await page.click('.ket-popup-close');
    await page.goto(`${BASE}/packages`);
    check('once per visit: not again on the next page', !(await shows(page, 2500)));
    await ctx.close();
    ctx = await visitor();
    page = await visit(ctx, '/packages');
    check('all pages: a new visit shows it on /packages', await shows(page));
    await page.keyboard.press('Escape');
    await save({ image_url: landscape, frequency: 'once_per_session', show_on: 'all' });
    await page.reload();
    check('a changed poster shows again to the same visitor', await shows(page));
    await ctx.close();

    await save({ image_url: square, frequency: 'once_per_day' });
    ctx = await visitor();
    page = await visit(ctx);
    check('once per day: shown', await shows(page));
    const again = await visit(ctx);
    check('once per day: not in a second tab the same day', !(await shows(again, 2500)));
    await again.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ket-popup:')).forEach((k) => localStorage.setItem(k, String(Date.now() - 86400000))));
    await again.reload();
    check('once per day: shown again the next day', await shows(again));
    await ctx.close();

    await save({ image_url: square });
    ctx = await visitor();
    page = await visit(ctx);
    check('every load: shown', await shows(page));
    await page.click('.ket-popup-close');
    check('not twice in the same page load', !(await shows(page, 2500)));
    await page.reload();
    check('every load: shown after a reload', await shows(page));
    await page.goto(`${BASE}/packages`);
    check('Home page only: not on /packages', !(await shows(page, 2500)));
    await ctx.close();

    ctx = await visitor();
    await ctx.addInitScript(() => {
      for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new Error('blocked'); } });
    });
    await save({ image_url: square, frequency: 'once_per_session' });
    page = await ctx.newPage(); // the site's own scripts are not under test here
    await page.goto(BASE);
    check('blocked storage: still opens', await shows(page));
    await ctx.close();
  });

  await step('Dates (India time) and delay', async () => {
    const seen = async () => {
      const ctx = await visitor();
      const ok = await shows(await visit(ctx), 2500);
      await ctx.close();
      return ok;
    };
    await save({ image_url: square, start_date: india(1) });
    check('before the start date: not shown', !(await seen()));
    await save({ image_url: square, end_date: india(-1) });
    check('after the end date: not shown', !(await seen()));
    await save({ image_url: square, start_date: india(), end_date: india() });
    check('on the start = end date: shown', await seen());
    // A page cached before midnight: the visitor's clock is a day later.
    const ctx = await visitor();
    const late = await ctx.newPage();
    await late.addInitScript(() => {
      const now = Date.now;
      Date.now = () => now() + 86400000;
    });
    await late.goto(BASE);
    check('a cached page does not show it after the end date', !(await shows(late, 2500)));
    await ctx.close();
    await save({ image_url: square, delay_seconds: 3 });
    const c2 = await visitor();
    const p2 = await visit(c2);
    const t = Date.now();
    await shows(p2, 8000);
    check('delay of 3 s after load', Date.now() - t > 2700 && Date.now() - t < 5000, Date.now() - t);
    await c2.close();
  });

  await step('Keyboard, focus, scrolling, layering', async () => {
    await save({ image_url: square, link_url: '/packages', delay_seconds: 1 });
    const ctx = await visitor({ viewport: { width: 1440, height: 900 } });
    const page = await visit(ctx);
    await page.locator('.nav-logo').focus();
    await page.evaluate(() => window.scrollTo({ top: 300, behavior: 'instant' }));
    const headerX = () => page.evaluate(() => [document.querySelector('.home-nav')!.getBoundingClientRect().width, scrollY]);
    const beforeX = await headerX();
    await shows(page);
    check('focus moves into the dialog', await page.evaluate(() => document.querySelector('#ketPopup')!.contains(document.activeElement)));
    const attrs = await page.locator(DIALOG).evaluate((e) => [e.getAttribute('role'), e.getAttribute('aria-modal'), e.getAttribute('aria-label')]);
    check('role, aria-modal and label', attrs.join() === 'dialog,true,Special offer from Kumaran Elite Travels', attrs);
    let stays = true;
    for (const k of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(k);
      stays &&= await page.evaluate(() => document.activeElement !== document.querySelector('#ketPopup') && document.querySelector('#ketPopup')!.contains(document.activeElement));
    }
    check('Tab stays inside', stays);
    await page.mouse.move(20, 450);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(300);
    check('the page behind neither scrolls nor moves', (await headerX()).join() === beforeX.join(), [beforeX, await headerX()]);
    const covered = await page.evaluate(() =>
      ['.home-nav', '.ket-utility', '.whatsapp-fab', '#backToTop'].filter((s) => {
        const e = document.querySelector(s)!;
        const r = e.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return top && !top.closest('#ketPopup');
      }),
    );
    check('above the header, top bar, WhatsApp and back-to-top buttons', covered.length === 0, covered);
    await page.keyboard.press('Escape');
    check('Escape closes it', (await page.locator(DIALOG).count()) === 0);
    check('focus returns', await page.evaluate(() => Boolean(document.activeElement?.classList.contains('nav-logo'))));
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(600);
    check('scrolling works again', (await headerX())[1] > beforeX[1]);
    await page.reload();
    await shows(page);
    await page.mouse.click(15, 450);
    check('a click on the dark area closes it', (await page.locator(DIALOG).count()) === 0);
    await ctx.close();

    const calm = await visitor({ reducedMotion: 'reduce' });
    const p2 = await visit(calm);
    await shows(p2);
    check('reduced motion: no fade', (await p2.locator(DIALOG).evaluate((e) => parseFloat(getComputedStyle(e).transitionDuration))) < 0.001);
    await calm.close();

    const busy = await visitor();
    const p3 = await visit(busy);
    await p3.click('.nav-enquire-btn');
    check('waits while the enquiry popup is open', !(await shows(p3, 3000)));
    await p3.keyboard.press('Escape');
    check('opens after it is closed', await shows(p3, 3000));
    await busy.close();
  });

  await step('Close button', async () => {
    await save({ image_url: square, link_url: '/packages' });
    const ctx = await visitor({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await visit(ctx);
    const btn = page.getByRole('button', { name: 'Close pop-up', exact: true });
    const ring = () => btn.evaluate((e) => e.matches(':focus-visible') && getComputedStyle(e).outlineStyle === 'solid' && getComputedStyle(e).outlineWidth === '2px');
    const gone = async () => (await page.locator(DIALOG).count()) === 0 && page.url() === `${BASE}/`;
    await shows(page);
    check('has the focus when the pop-up opens, without a ring', (await btn.evaluate((e) => e === document.activeElement)) && !(await ring()));
    const r = (await btn.boundingBox())!;
    const area = await btn.evaluate((e) => {
      const b = e.getBoundingClientRect();
      const mid = [b.left + b.width / 2, b.top + b.height / 2];
      return [[-21.5, 0], [21.5, 0], [0, -21.5], [0, 21.5]].every(([x, y]) => document.elementFromPoint(mid[0] + x, mid[1] + y) === e);
    });
    check('tap area of at least 44px', area);
    await page.touchscreen.tap(r.x + r.width + 3, r.y + r.height / 2);
    await page.waitForTimeout(400);
    check('a tap at the edge of the tap area closes it, the link is not opened', await gone());
    await page.reload();
    await shows(page);
    await page.mouse.click(60, r.y + r.height / 2);
    check('a click on the dark area beside the button closes it', await gone());
    await page.reload();
    await shows(page);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    check('keyboard: visible focus ring', await ring());
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'close-focus.png') });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    check('keyboard: Enter closes it, the link is not opened', await gone());
    await save({ image_url: square });
    await page.reload();
    await shows(page);
    await page.keyboard.press('Tab');
    check('keyboard, poster without a link: the ring shows with the first Tab', await ring());
    await ctx.close();
  });

  await step('Link', async () => {
    const open = async (link: string | null) => {
      await save({ image_url: square, link_url: link });
      const ctx = await visitor();
      await ctx.route(/wa\.me|example\.com/, (r) => r.fulfill({ body: 'ok', contentType: 'text/html' }));
      const page = await visit(ctx);
      await shows(page);
      return { ctx, page };
    };
    let { ctx, page } = await open('/packages');
    await page.click(`${DIALOG} img`);
    await page.waitForURL('**/packages');
    check('internal link: same tab', ctx.pages().length === 1);
    await ctx.close();
    for (const link of ['https://wa.me/918940262025?text=Navagragam', 'https://example.com/offer']) {
      ({ ctx, page } = await open(link));
      const rel = await page.locator(`${DIALOG} a`).getAttribute('rel');
      const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click(`${DIALOG} img`)]);
      await tab.waitForURL(/wa\.me|example/);
      await page.waitForTimeout(100);
      check(`${new URL(link).host}: new tab, noopener noreferrer, pop-up closed`, rel === 'noopener noreferrer' && tab.url() === link && page.url() === `${BASE}/` && (await page.locator(DIALOG).count()) === 0);
      await ctx.close();
    }
    ({ ctx, page } = await open(null));
    await page.click(`${DIALOG} img`);
    check('no link: a click on the poster does nothing', page.url() === `${BASE}/` && (await page.locator(DIALOG).count()) === 1 && (await page.locator(`${DIALOG} a`).count()) === 0);
    await ctx.close();
  });

  await step('Broken images, admin pages, LCP and layout shift', async () => {
    await save({ image_url: square, show_on: 'all' });
    let ctx = await visitor();
    await ctx.route('**/_next/image*square*', (r) => r.abort());
    let page = await ctx.newPage();
    await page.goto(BASE);
    check('a failed resized copy falls back to the uploaded file', (await shows(page)) && !(await page.locator(`${DIALOG} img`).evaluate((i: HTMLImageElement) => i.currentSrc)).includes('_next'));
    await ctx.close();
    ctx = await visitor();
    await ctx.route(/square/, (r) => r.abort());
    page = await ctx.newPage();
    await page.goto(BASE);
    check('an image that cannot load → no pop-up', !(await shows(page, 3000)));
    await ctx.close();
    for (const p of ['/admin', '/admin/popup-poster', '/admin/home']) {
      await admin.goto(BASE + p, { waitUntil: 'load' });
      await admin.waitForTimeout(1500);
      check(`${p}: never shows it`, (await admin.locator(DIALOG).count()) === 0 && !(await admin.content()).includes('popupPosterData'));
    }
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
      ctx = await visitor({ viewport: { width: 375, height: 812 }, reducedMotion });
      await ctx.addInitScript(() => {
        const w = window as unknown as { __m: { lcp: string; cls: number } };
        w.__m = { lcp: '', cls: 0 };
        new PerformanceObserver((l) => l.getEntries().forEach((e) => (w.__m.lcp = (e as unknown as { url: string }).url || 'text'))).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => l.getEntries().forEach((e) => (w.__m.cls += (e as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
      });
      page = await visit(ctx);
      await shows(page);
      await page.waitForTimeout(1200);
      const m = await page.evaluate(() => (window as unknown as { __m: { lcp: string; cls: number } }).__m);
      check(`motion ${reducedMotion}: the poster is not the LCP element, no layout shift`, !m.lcp.includes('square') && m.cls < 0.01, m);
      await ctx.close();
    }
  });

  check('no console errors', problems.length === 0, problems.slice(0, 5));
  if (process.env.KEEP !== '1') await save({ enabled: false, image_url: null });
  await browser.close();
  finish();
}

/** The upload button, on `next dev`. */
async function uploadFlow(admin: Page) {
  await step('Upload through the form', async () => {
    await admin.goto(`${BASE}/admin/popup-poster`, { waitUntil: 'networkidle' });
    const file = await sharp({ create: { width: 700, height: 1050, channels: 3, background: '#c58a16' } }).png().toBuffer();
    await admin.setInputFiles('input[type=file] >> nth=0', { name: 'poster.png', mimeType: 'image/png', buffer: file });
    await admin.getByText('700 × 1050 px').waitFor({ timeout: 30_000 });
    check('size shown', /700 × 1050 px/.test((await admin.locator('[data-size]').textContent()) ?? ''), await admin.locator('[data-size]').textContent());
    check('narrow image warning', (await admin.getByText('only 700 px wide').count()) === 1);
    await admin.setInputFiles('input[type=file] >> nth=0', { name: 'x.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
    check('other file types are refused', (await admin.getByText('Use a JPG, PNG or WebP image.').count()) === 1);
    await admin.getByRole('switch').check();
    await admin.click('button[type=submit]:has-text("Save pop-up")');
    check('saved', /Saved/.test((await admin.locator('.adm-toast--ok').textContent({ timeout: 15_000 })) ?? ''));
    await admin.reload({ waitUntil: 'networkidle' });
    check('still there after a reload', (await admin.getByRole('switch').isChecked()) && /700/.test((await admin.locator('[data-size]').textContent()) ?? ''));
    if (SHOTS) for (const w of [1280, 375]) {
      await admin.setViewportSize({ width: w, height: 900 });
      await admin.screenshot({ path: path.join(SHOTS, `admin-${w}.png`), fullPage: true });
    }
  });
}

function finish() {
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
