import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PORT = 8766;

function contentType(f) {
  if (f.endsWith('.html')) return 'text/html; charset=utf-8';
  if (f.endsWith('.css')) return 'text/css; charset=utf-8';
  if (f.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (f.endsWith('.webp')) return 'image/webp';
  if (f.endsWith('.png')) return 'image/png';
  if (f.endsWith('.jpg') || f.endsWith('.jpeg')) return 'image/jpeg';
  if (f.endsWith('.svg')) return 'image/svg+xml';
  if (f.endsWith('.txt')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

const server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath === '/') urlPath = '/projects.html';
    const file = path.join(ROOT, urlPath.replace(/^\//, ''));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('missing');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType(file), 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    res.writeHead(500);
    res.end(String(e));
  }
});

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 430, height: 932 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const page = await context.newPage();
const errors = [];

async function state(label) {
  return page.evaluate((lbl) => {
    const root = document.documentElement;
    const c = document.querySelector('.brainstorm-container');
    const cs = c ? getComputedStyle(c) : null;
    const nav = document.querySelector('.nav-toggle');
    const navCs = nav ? getComputedStyle(nav) : null;
    return {
      label: lbl,
      iw: innerWidth,
      ih: innerHeight,
      pending: root.classList.contains('msk-projects-phone-orient-pending'),
      phonePt: root.classList.contains('msk-projects-phone-portrait'),
      phoneLs: root.classList.contains('msk-projects-phone-landscape'),
      lsReady: root.classList.contains('msk-projects-phone-ls-ready'),
      ptReady: root.classList.contains('msk-projects-phone-pt-ready'),
      cOpacity: cs ? cs.opacity : null,
      navOpacity: navCs ? navCs.opacity : null,
      stamp: document.querySelector('.msk-build-stamp')?.textContent || '',
      assetV: window.mskAssetV || '',
    };
  }, label);
}

function check(cond, msg) {
  if (!cond) errors.push(msg);
}

await page.goto(`http://127.0.0.1:${PORT}/projects.html?v=20260924p863`, {
  waitUntil: 'domcontentloaded',
  timeout: 30000,
});
await page.waitForTimeout(1200);
let s = await state('cold-pt');
check(s.assetV === '20260924p863', `assetV=${s.assetV}`);
check(s.stamp.includes('01:25'), `stamp=${s.stamp}`);
check(s.phonePt && s.ptReady && !s.pending, `cold PT not ready: ${JSON.stringify(s)}`);
check(s.cOpacity === '1', `cold PT opacity=${s.cOpacity}`);
check(s.navOpacity === '1', `cold MENU opacity=${s.navOpacity}`);

/* Simulate Safari lag: LS media while html STILL has phone-portrait+pt-ready (same-turn CSS check). */
await page.setViewportSize({ width: 932, height: 430 });
const mismatchLs = await page.evaluate(() => {
  const root = document.documentElement;
  root.classList.add('msk-projects-phone-portrait', 'msk-projects-phone-pt-ready');
  root.classList.remove(
    'msk-projects-phone-orient-pending',
    'msk-projects-phone-landscape',
    'msk-projects-phone-ls-ready'
  );
  const c = document.querySelector('.brainstorm-container');
  const nav = document.querySelector('.nav-toggle');
  return {
    cOpacity: c ? getComputedStyle(c).opacity : null,
    navOpacity: nav ? getComputedStyle(nav).opacity : null,
    shortWide: matchMedia('(max-height: 520px) and (max-width: 1024px) and (min-aspect-ratio: 5/4)').matches,
  };
});
check(mismatchLs.shortWide, `LS media not matching: ${JSON.stringify(mismatchLs)}`);
check(mismatchLs.cOpacity === '0', `CSS LS gate failed vs lingering PT: ${JSON.stringify(mismatchLs)}`);
check(mismatchLs.navOpacity === '1', `MENU hidden under LS mismatch: ${JSON.stringify(mismatchLs)}`);

/* Sync hide must blank immediately (before settle). Capture opacity in same turn after hide. */
const hideSnap = await page.evaluate(() => {
  try {
    Object.defineProperty(screen.orientation, 'type', {
      configurable: true,
      get: () => 'landscape-primary',
    });
  } catch (_) {}
  if (typeof window.mskProjectsPhoneOrientSyncOnOrient === 'function') {
    window.mskProjectsPhoneOrientSyncOnOrient('orientation');
  }
  const root = document.documentElement;
  const c = document.querySelector('.brainstorm-container');
  const cs = c ? getComputedStyle(c) : null;
  return {
    pending: root.classList.contains('msk-projects-phone-orient-pending'),
    ptReady: root.classList.contains('msk-projects-phone-pt-ready'),
    lsReady: root.classList.contains('msk-projects-phone-ls-ready'),
    cOpacity: cs ? cs.opacity : null,
  };
});
check(hideSnap.pending, `pending not set sync after LS hide`);
check(hideSnap.cOpacity === '0', `not blank sync after LS hide: ${JSON.stringify(hideSnap)}`);
check(!hideSnap.ptReady && !hideSnap.lsReady, `ready markers not cleared sync: ${JSON.stringify(hideSnap)}`);

/* Wait for settle reveal LS */
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(150);
  s = await state('settle-ls-' + i);
  if (!s.pending && s.lsReady && s.cOpacity === '1') break;
}
check(!s.pending && s.lsReady && s.phoneLs && !s.phonePt, `LS settle fail: ${JSON.stringify(s)}`);
check(s.cOpacity === '1', `LS final opacity=${s.cOpacity}`);
check(!s.ptReady, `pt-ready stuck in LS`);
check(s.navOpacity === '1', `MENU hidden after LS`);

/* Rotate back to PT with class lag simulation first (same-turn CSS check). */
await page.setViewportSize({ width: 430, height: 932 });
const mismatchPt = await page.evaluate(() => {
  const root = document.documentElement;
  root.classList.add('msk-projects-phone-landscape', 'msk-projects-phone-ls-ready');
  root.classList.remove(
    'msk-projects-phone-orient-pending',
    'msk-projects-phone-portrait',
    'msk-projects-phone-pt-ready'
  );
  const c = document.querySelector('.brainstorm-container');
  return {
    cOpacity: c ? getComputedStyle(c).opacity : null,
    ptMedia: matchMedia('(max-width: 640px) and (orientation: portrait)').matches ||
      matchMedia('(max-width: 640px) and (max-aspect-ratio: 1/1)').matches,
  };
});
check(mismatchPt.ptMedia, `PT media not matching: ${JSON.stringify(mismatchPt)}`);
check(mismatchPt.cOpacity === '0', `CSS PT gate failed vs lingering LS: ${JSON.stringify(mismatchPt)}`);

await page.evaluate(() => {
  try {
    Object.defineProperty(screen.orientation, 'type', {
      configurable: true,
      get: () => 'portrait-primary',
    });
  } catch (_) {}
  if (typeof window.mskProjectsPhoneOrientSyncOnOrient === 'function') {
    window.mskProjectsPhoneOrientSyncOnOrient('orientation');
  }
});
for (let i = 0; i < 50; i++) {
  await page.waitForTimeout(150);
  s = await state('settle-pt-' + i);
  if (!s.pending && s.ptReady && s.cOpacity === '1') break;
}
check(!s.pending && s.ptReady && s.phonePt && !s.phoneLs, `PT settle fail: ${JSON.stringify(s)}`);
check(!s.lsReady, `ls-ready stuck in PT`);
check(s.cOpacity === '1', `PT final opacity=${s.cOpacity}`);
check(s.navOpacity === '1', `MENU hidden after PT`);

await browser.close();
server.close();

if (errors.length) {
  console.error('FAIL p863');
  errors.forEach((e) => console.error(' -', e));
  process.exit(1);
}
console.log('PASS p863 CSS orientation gates + settle');
console.log(JSON.stringify(s, null, 2));
