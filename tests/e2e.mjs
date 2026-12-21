/* SellerMargin Pro — E2E verification
 * Loads the unpacked MV3 extension into Chrome for Testing (Playwright, persistent context),
 * verifies: popup calculator / FX / candidates / CSV / Pro license / 5 languages,
 * floating widget on routed Shopee VN, Coupang KR, Amazon US and Lazada VN mock product pages,
 * save limits, reverse-search tabs, collapse/close/reopen, console errors = 0,
 * and saves store screenshots to ../downloads/.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WORKSPACE = path.resolve(ROOT, '..');
const DOWNLOADS = process.env.SMS_DOWNLOADS_DIR || path.join(WORKSPACE, 'downloads');
const TMP = process.env.SMS_TMP_DIR || path.join(WORKSPACE, 'tmp');

const T = require('../lib/core.js');
const I18N = require('../lib/i18n.js');
let pw;
try { pw = require('playwright-core'); } catch (e) { pw = require(process.env.PLAYWRIGHT_PATH || '/workspace/.tools/pw/node_modules/playwright-core'); }
const { chromium } = pw;

const CHROME = process.env.CHROME_PATH || '/workspace/.tools/chrome/chrome-linux64/chrome';
const SYSROOT = process.env.CHROME_SYSROOT || '/workspace/.tools/sysroot';
const LD_PATH = [SYSROOT + '/usr/lib/x86_64-linux-gnu', SYSROOT + '/usr/lib/x86_64-linux-gnu', SYSROOT + '/usr/lib64'].join(':');

const RATES = {
  USD: 1, KRW: 1342.236277, VND: 26056.814955, TWD: 33.112752,
  SGD: 1.302168, JPY: 161.649079, THB: 34.239261, MYR: 4.185931, PHP: 64.153012
};
const FREE_LIMIT = 5;

const fixtures = {
  shopee: fs.readFileSync(path.join(__dirname, 'fixtures/shopee-vn-product.html'), 'utf8'),
  coupang: fs.readFileSync(path.join(__dirname, 'fixtures/coupang-kr-product.html'), 'utf8'),
  amazon: fs.readFileSync(path.join(__dirname, 'fixtures/amazon-us-product.html'), 'utf8'),
  lazada: fs.readFileSync(path.join(__dirname, 'fixtures/lazada-vn-product.html'), 'utf8')
};
const SEARCH_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Comparison search</title></head>
<body style="font-family:-apple-system,Segoe UI,Arial,sans-serif;padding:40px;color:#0f172a">
<h1 style="font-size:22px">Comparison search (mock)</h1><p id="q" style="color:#475569"></p>
<script>document.getElementById('q').textContent = location.href;</script></body></html>`;
const HOME_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Shopee home</title></head>
<body style="font-family:-apple-system,Segoe UI,Arial,sans-serif;padding:40px"><h1>Shopee — home (not a product page)</h1></body></html>`;

let failures = 0;
let passed = 0;
const pageErrors = [];
const results = [];

async function step(name, fn) {
  try {
    await fn();
    passed++;
    results.push('PASS  ' + name);
    console.log('PASS  ' + name);
  } catch (e) {
    failures++;
    results.push('FAIL  ' + name + ' — ' + (e && e.message ? e.message : e));
    console.log('FAIL  ' + name + ' — ' + (e && e.message ? e.message : e));
  }
}

function check(cond, msg) {
  if (!cond) throw new Error(msg || 'check failed');
}
function eq(actual, expected, msg) {
  if (actual !== expected) throw new Error((msg || 'value mismatch') + ' — expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
}
function numFromText(s) {
  if (s == null) return null;
  const cleaned = String(s).replace(/[^\d.-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
function approx(actual, expected, tol, msg) {
  if (actual == null || !Number.isFinite(actual)) throw new Error((msg || 'not a number') + ': ' + actual);
  if (Math.abs(actual - expected) > tol) throw new Error((msg || 'out of tolerance') + ': expected ~' + expected + ', got ' + actual);
}

async function main() {
  fs.mkdirSync(TMP, { recursive: true });
  fs.mkdirSync(DOWNLOADS, { recursive: true });
  const userDataDir = path.join(TMP, 'sms-e2e-profile');
  fs.rmSync(userDataDir, { recursive: true, force: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    executablePath: CHROME,
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1280, height: 800 },
    env: Object.assign({}, process.env, { LD_LIBRARY_PATH: LD_PATH }),
    args: [
      '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run',
      '--disable-extensions-except=' + ROOT,
      '--load-extension=' + ROOT,
      '--disable-features=DisableLoadExtensionCommandLineSwitch',
      '--force-device-scale-factor=1'
    ]
  });

  function track(page, label) {
    page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(label + ': console.error: ' + m.text()); });
    page.on('pageerror', (e) => pageErrors.push(label + ': pageerror: ' + e.message));
    return page;
  }

  /* ---------- routes: mock marketplaces + FX/Gumroad blocked ---------- */
  await context.route(/^https?:\/\//, async (route) => {
    const req = route.request();
    let u;
    try { u = new URL(req.url()); } catch (e) { return route.abort(); }
    const host = u.hostname.toLowerCase();
    const isDoc = req.resourceType() === 'document';
    const serve = (body) => isDoc
      ? route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body })
      : route.fulfill({ status: 204, body: '' });

    if (host === 'shopee.vn' || host.endsWith('.shopee.vn')) {
      if (u.pathname.startsWith('/search')) return serve(SEARCH_HTML);
      if (u.pathname === '/' || u.pathname === '') return serve(HOME_HTML);
      return serve(fixtures.shopee);
    }
    if (host === 'lazada.vn' || host === 'www.lazada.vn') return serve(fixtures.lazada);
    if (host === 'amazon.com' || host === 'www.amazon.com') {
      if (u.pathname.startsWith('/s')) return serve(SEARCH_HTML);
      return serve(fixtures.amazon);
    }
    if (host === 'coupang.com' || host === 'www.coupang.com') {
      if (u.pathname.startsWith('/np/search')) return serve(SEARCH_HTML);
      return serve(fixtures.coupang);
    }
    if (host === 'aliexpress.com' || host.endsWith('.aliexpress.com')) return serve(SEARCH_HTML);
    if (host === 'open.er-api.com' || host === 'cdn.jsdelivr.net' || host === 'api.gumroad.com') return route.abort();
    return route.abort();
  });

  /* ---------- extension id ---------- */
  const browser = context.browser();
  const cdp = await browser.newBrowserCDPSession();
  // Tabs opened by the background service worker bypass Playwright's context.route for their very first
  // document request, so we capture the exact requested URL from CDP Target.targetCreated instead.
  const cdpCreatedPages = [];
  cdp.on('Target.targetCreated', (e) => { if (e.targetInfo && e.targetInfo.type === 'page') cdpCreatedPages.push(e.targetInfo.url); });
  await cdp.send('Target.setDiscoverTargets', { discover: true });

  async function expectNewTab(trigger, expectedUrl, label) {
    const before = cdpCreatedPages.length;
    const pagePromise = context.waitForEvent('page', { timeout: 10000 });
    await trigger();
    const np = await pagePromise;
    let ok = false;
    for (let i = 0; i < 60 && !ok; i++) {
      ok = cdpCreatedPages.slice(before).includes(expectedUrl);
      if (!ok) await new Promise(r => setTimeout(r, 50));
    }
    await np.close().catch(() => {});
    check(ok, label + ' URL — expected ' + expectedUrl + ', created ' + JSON.stringify(cdpCreatedPages.slice(before)));
  }

  let extId = null;
  for (let i = 0; i < 40 && !extId; i++) {
    const { targetInfos } = await cdp.send('Target.getTargets');
    const t = targetInfos.find(x => x.type === 'service_worker' && x.url.startsWith('chrome-extension://'));
    if (t) extId = t.url.split('/')[2];
    else await new Promise(r => setTimeout(r, 250));
  }
  check(extId, 'extension service worker did not start — extension failed to load');
  console.log('extension id:', extId);

  /* ---------- popup page + seeded storage ---------- */
  const popup = track(await context.newPage(), 'popup');
  await popup.goto(`chrome-extension://${extId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });

  const baseSettings = {
    lang: 'en', cogs: 0, shipping: 0, adPct: 0, taxPct: 0,
    platformFees: { shopee: 9.5, lazada: 8.5, amazon: 15, coupang: 10.8, custom: 0 },
    lastPlatform: 'shopee', lastCurrency: 'VND', widgetCollapsed: false, displayCurrency: 'USD'
  };
  await popup.evaluate(async ({ settings, fxCache }) => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ settings, fxCache, candidates: [], license: null });
  }, { settings: baseSettings, fxCache: { rates: RATES, updatedAt: Date.now(), rateDate: 'e2e', capturedAt: '2026-12-21' } });
  await popup.reload({ waitUntil: 'domcontentloaded' });
  await popup.waitForFunction(() => document.getElementById('fxSrc') && document.getElementById('fxSrc').textContent.length > 0);
  await popup.waitForTimeout(250);

  await step('popup initializes with 5 languages, currencies, platforms and FX chips', async () => {
    eq(await popup.locator('#langSelect option').count(), 5, 'language options');
    eq(await popup.locator('#calcCurrency option').count(), T.CURRENCIES.length, 'currency options');
    eq(await popup.locator('#calcPlatform option').count(), 5, 'platform options');
    eq(await popup.locator('#fxGrid .fx-chip').count(), 6, 'FX chips');
    eq(await popup.locator('#fxSrc').textContent(), 'Live rates', 'FX source label');
    eq(await popup.locator('#proPlanPill').textContent(), 'FREE', 'free plan pill');
    eq(await popup.locator('#savedCount').textContent(), '0 / 5 saved', 'saved count');
  });

  await step('popup 5-language UI switch (en → ko → vi → zh → ja → en), no empty labels', async () => {
    const expectTitle = {
      en: 'Margin & ROAS calculator', ko: '마진·ROAS 계산기', vi: 'Máy tính lợi nhuận & ROAS',
      zh: '利潤與 ROAS 計算機', ja: '利益・ROAS 計算機'
    };
    const expectNet = { en: 'Net profit / unit', ko: '개당 순수익', vi: 'Lợi nhuận ròng / đơn vị', zh: '單件淨利', ja: '1個あたり純利益' };
    for (const lang of ['ko', 'vi', 'zh', 'ja', 'en']) {
      await popup.selectOption('#langSelect', lang);
      await popup.waitForTimeout(120);
      const info = await popup.evaluate(() => {
        const nodes = Array.from(document.querySelectorAll('[data-i18n]'));
        const empties = nodes.filter(n => !n.textContent.trim()).map(n => n.getAttribute('data-i18n'));
        return {
          htmlLang: document.documentElement.lang,
          calcTitle: document.querySelector('[data-i18n="calcTitle"]').textContent.trim(),
          netLabel: document.querySelector('[data-i18n="netProfit"]').textContent.trim(),
          empties,
          platformOpts: Array.from(document.querySelectorAll('#calcPlatform option')).map(o => o.textContent),
          langLabel: document.getElementById('langSelect').getAttribute('aria-label'),
          privacy: document.querySelector('.foot a').textContent.trim()
        };
      });
      eq(info.htmlLang, I18N.HTML_LANG[lang], lang + ' html lang');
      eq(info.calcTitle, expectTitle[lang], lang + ' calcTitle');
      eq(info.netLabel, expectNet[lang], lang + ' netProfit label');
      check(info.empties.length === 0, lang + ' has empty i18n nodes: ' + info.empties.join(','));
      check(info.platformOpts.join(',') === 'Shopee,Lazada,Amazon,Coupang,' + (lang === 'ko' ? '직접 입력' : lang === 'vi' ? 'Tùy chỉnh' : lang === 'zh' ? '自訂' : lang === 'ja' ? 'カスタム' : 'Custom'), lang + ' platform options: ' + info.platformOpts.join(','));
      eq(info.langLabel, I18N.t(lang, 'langLabel'), lang + ' language aria-label');
      eq(info.privacy, I18N.t(lang, 'privacy'), lang + ' privacy link');
    }
  });

  /* ---------- popup calculator: Shopee VN example ---------- */
  const sampleInput = { price: 1250000, currency: 'VND', cogs: 520000, shipping: 30000, platformFeePct: 9.5, adPct: 10, taxPct: 1.5 };
  const sampleCalc = T.calculateMargin(sampleInput);

  await step('popup calculator: Shopee VN example → net profit, margin, ROI, break-even ROAS, breakdown', async () => {
    await popup.selectOption('#calcPlatform', 'shopee');
    await popup.selectOption('#calcCurrency', 'VND');
    await popup.fill('#calcFee', '9.5');
    await popup.fill('#calcPrice', '1250000');
    await popup.fill('#calcCogs', '520000');
    await popup.fill('#calcShipping', '30000');
    await popup.fill('#calcAd', '10');
    await popup.fill('#calcTax', '1.5');
    await popup.waitForTimeout(120);
    eq(await popup.locator('#resNet').textContent(), T.formatMoney(sampleCalc.netProfit, 'VND', 'en'), 'net profit');
    eq(await popup.locator('#resMargin').textContent(), '35.0%', 'net margin');
    eq(await popup.locator('#resRoi').textContent(), '53.8%', 'ROI');
    eq(await popup.locator('#resBeRoas').textContent(), '2.22x', 'break-even ROAS');
    eq(await popup.locator('#bdPlatform').textContent(), T.formatMoney(sampleCalc.platformFee, 'VND', 'en'), 'platform fee');
    eq(await popup.locator('#bdMaxAd').textContent(), '45.0%', 'max ad %');
    eq(await popup.locator('#bdTotal').textContent(), T.formatMoney(sampleCalc.totalCosts, 'VND', 'en'), 'total costs');
    const cls = await popup.locator('#resNet').getAttribute('class');
    eq(cls, 'pos', 'profit positive color class');
  });

  await step('popup FX chips show net profit converted to USD/KRW/VND/TWD/SGD/JPY', async () => {
    const conv = T.convertProfit(sampleCalc.netProfit, 'VND', RATES);
    for (const c of T.DISPLAY_CURRENCIES) {
      const txt = await popup.locator(`#fxGrid .fx-chip[data-fx="${c}"] b`).textContent();
      const expected = T.formatMoney(conv[c], c, 'en');
      eq(txt, expected, c + ' chip');
    }
    eq(await popup.locator('#fxGrid .fx-chip[data-fx="USD"] b').textContent(), '$16.79', 'USD converted');
    eq(await popup.locator('#fxTime').textContent().then(t => t.includes('Updated')), true, 'fx updated time shown');
  });

  await step('refresh rates button keeps usable rates (live or saved fallback)', async () => {
    await popup.click('#refreshRates');
    await popup.waitForTimeout(700);
    const src = await popup.locator('#fxSrc').textContent();
    check(['Live rates', 'Cached rates', 'Offline fallback'].includes(src), 'unexpected fx source: ' + src);
    const usd = await popup.locator('#fxGrid .fx-chip[data-fx="USD"] b').textContent();
    check(usd.startsWith('$') && numFromText(usd) > 0, 'USD chip after refresh: ' + usd);
  });

  /* ---------- candidates, free limit, CSV lock ---------- */
  await step('free tier: save 5 candidates, 6th blocked, CSV export locked', async () => {
    await popup.fill('#calcTitle', 'Sony WH-1000XM5 sample');
    await popup.click('#saveCurrent');
    await popup.waitForTimeout(150);
    eq(await popup.locator('#savedCount').textContent(), '1 / 5 saved', 'after first save');
    eq(await popup.locator('#savedList .saved-item').count(), 1, 'saved list rows');
    eq(await popup.locator('#candToast').textContent(), 'Saved to sourcing candidates', 'save toast');

    for (let i = 1; i < FREE_LIMIT; i++) {
      await popup.fill('#calcPrice', String(1250000 + i * 1000));
      await popup.click('#saveCurrent');
      await popup.waitForTimeout(80);
    }
    eq(await popup.locator('#savedCount').textContent(), '5 / 5 saved', 'after 5 saves');
    eq(await popup.locator('#savedList .saved-item').count(), 5, 'saved list rows 5');

    await popup.fill('#calcPrice', '1300000');
    await popup.click('#saveCurrent');
    await popup.waitForTimeout(100);
    eq(await popup.locator('#candToast').textContent(), 'Free limit reached (5) — upgrade to Pro for unlimited saves & CSV export', 'limit toast');
    eq(await popup.locator('#savedCount').textContent(), '5 / 5 saved', 'still 5 after blocked save');
    const stored = await popup.evaluate(() => chrome.storage.local.get('candidates').then(r => r.candidates.length));
    eq(stored, 5, 'storage candidates length');

    check(await popup.locator('#csvLock').isVisible(), 'CSV PRO lock pill visible for free tier');
    await popup.click('#exportCsv');
    await popup.waitForTimeout(100);
    eq(await popup.locator('#candToast').textContent(), 'CSV export is a Pro feature', 'CSV locked toast');
    check(!fs.existsSync(path.join(DOWNLOADS, 'seller-margin-candidates-locked.csv')), 'no csv for free');
  });

  await step('keyword auto-extraction + reset, reverse search opens new tab per platform', async () => {
    await popup.fill('#calcTitle', 'Tai nghe Bluetooth Sony WH-1000XM5 Chính hãng - Miễn phí ship');
    await popup.waitForTimeout(80);
    eq(await popup.inputValue('#keyword'), 'Tai nghe Bluetooth Sony WH-1000XM5', 'auto keyword');
    await popup.fill('#keyword', 'custom keyword');
    await popup.click('#kwReset');
    eq(await popup.inputValue('#keyword'), 'Tai nghe Bluetooth Sony WH-1000XM5', 'reset keyword');
    const kwEnc = encodeURIComponent('Tai nghe Bluetooth Sony WH-1000XM5');
    for (const [cmp, prefix] of [
      ['aliexpress', 'https://www.aliexpress.com/wholesale?SearchText='],
      ['amazon', 'https://www.amazon.com/s?k='],
      ['shopee', 'https://shopee.vn/search?keyword='],
      ['coupang', 'https://www.coupang.com/np/search?q=']
    ]) {
      await expectNewTab(() => popup.click(`.cmp-btn[data-cmp="${cmp}"]`), prefix + kwEnc, cmp + ' reverse search');
    }
  });

  /* ---------- Pro license UI ---------- */
  await step('license form: short key & invalid/network key show localized error', async () => {
    await popup.fill('#licenseKey', 'abc');
    await popup.click('#verifyLicense');
    await popup.waitForTimeout(80);
    eq(await popup.locator('#licenseMsg').textContent(), 'License key looks too short', 'short key message');
    await popup.fill('#licenseKey', 'ZZZZ-0000-BOGUS-KEY');
    await popup.click('#verifyLicense');
    await popup.waitForFunction(() => {
      const m = document.getElementById('licenseMsg');
      return !m.hidden && document.getElementById('verifyLicense').textContent === 'Activate Pro' &&
        /Invalid license key|Could not reach Gumroad/.test(m.textContent);
    }, null, { timeout: 12000 });
    const msg = await popup.locator('#licenseMsg').textContent();
    check(/Invalid license key|Could not reach Gumroad/.test(msg), 'error message: ' + msg);
  });

  await step('Pro unlock: unlimited saves, CSV PRO lock removed', async () => {
    await popup.evaluate(() => chrome.storage.local.set({
      license: { key: 'E2E-PRO-KEY-1234', verified: true, buyerEmail: 'e2e@example.com', productName: 'SellerMargin Pro', verifiedAt: Date.now() }
    }));
    await popup.waitForFunction(() => document.getElementById('proPlanPill').textContent === 'PRO');
    eq(await popup.locator('#proStatusTitle').textContent(), 'Pro active', 'pro status title');
    check(!(await popup.locator('#csvLock').isVisible()), 'CSV lock hidden for Pro');
    eq(await popup.locator('#savedCount').textContent(), '5 saved · Pro', 'saved count pro format');
    check(await popup.locator('#proActiveBox').isVisible(), 'pro active box visible');
    check(!(await popup.locator('#proForm').isVisible()), 'pro form hidden');

    await popup.fill('#calcPrice', '1300000');
    await popup.click('#saveCurrent');
    await popup.waitForTimeout(150);
    eq(await popup.locator('#savedCount').textContent(), '6 saved · Pro', 'Pro allows 6th save');
    eq(await popup.locator('#savedList .saved-item').count(), 6, '6 saved rows');
  });

  await step('CSV export (Pro): download is UTF-8 BOM with header + 6 rows', async () => {
    const [download] = await Promise.all([
      popup.waitForEvent('download', { timeout: 8000 }),
      popup.click('#exportCsv')
    ]);
    const dpath = await download.path();
    check(dpath && fs.existsSync(dpath), 'download path missing');
    const buf = fs.readFileSync(dpath);
    check(buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF, 'CSV must start with UTF-8 BOM');
    const text = buf.slice(3).toString('utf8');
    const lines = text.trim().split('\r\n');
    eq(lines.length, 7, 'CSV header + 6 candidate rows');
    check(lines[0] === T.CSV_COLUMNS.join(','), 'CSV header: ' + lines[0]);
    check(text.includes('Sony WH-1000XM5 sample'), 'CSV should contain the typed product title');
    check(lines[1].includes('1300000'), 'CSV newest row price: ' + lines[1].slice(0, 160));
    check(lines[1].includes('Tai nghe Bluetooth Sony WH-1000XM5'), 'CSV newest row title: ' + lines[1].slice(0, 160));
    check(/\.csv$/.test(download.suggestedFilename()), 'filename ends .csv: ' + download.suggestedFilename());
    fs.writeFileSync(path.join(TMP, 'seller-margin-e2e-export.csv'), buf);
    await popup.waitForTimeout(100);
    eq(await popup.locator('#candToast').textContent(), 'CSV exported', 'export toast');
  });

  await step('deactivate Pro on this device → back to free plan with limit banner', async () => {
    await popup.click('#deactivate');
    await popup.waitForFunction(() => document.getElementById('proPlanPill').textContent === 'FREE');
    eq(await popup.locator('#proStatusTitle').textContent(), 'Free plan', 'free plan title');
    check(await popup.locator('#proForm').isVisible(), 'license form visible again');
    check(await popup.locator('#csvLock').isVisible(), 'CSV lock visible again');
    // remove extra candidate to keep the list at 5 for clean screenshots
    await popup.locator('#savedList .saved-del').first().click();
    await popup.waitForTimeout(150);
    eq(await popup.locator('#savedList .saved-item').count(), 5, 'removed 1 candidate');
    // restore Pro for the rest of the run
    await popup.evaluate(() => chrome.storage.local.set({
      license: { key: 'E2E-PRO-KEY-1234', verified: true, buyerEmail: 'e2e@example.com', productName: 'SellerMargin Pro', verifiedAt: Date.now() }
    }));
    await popup.waitForFunction(() => document.getElementById('proPlanPill').textContent === 'PRO');
  });

  /* ---------- widgets on mock product pages ---------- */
  const seedSettings = async (page, patch) => {
    await page.evaluate(async (patch) => {
      const cur = (await chrome.storage.local.get('settings')).settings || {};
      await chrome.storage.local.set({ settings: Object.assign({}, cur, patch) });
    }, patch);
  };

  const widgetState = (page) => page.evaluate(() => {
    const host = document.getElementById('seller-margin-pro-root');
    if (!host || !host.shadowRoot) return { mounted: false };
    const sr = host.shadowRoot;
    const q = (s) => sr.querySelector(s);
    const rect = host.getBoundingClientRect();
    const chips = {};
    for (const c of ['USD', 'KRW', 'VND', 'TWD', 'SGD', 'JPY']) chips[c] = q(`[data-el="fx-${c}"] b`).textContent;
    return {
      mounted: true,
      display: host.style.display,
      rect: { left: rect.left, top: rect.top, right: rect.right, width: rect.width },
      cardWidth: q('[data-el="card"]').getBoundingClientRect().width,
      title: q('[data-el="product-title"]').textContent,
      badge: q('[data-el="badge"]').textContent,
      price: q('[data-el="price"]').value,
      currency: q('[data-el="currency"]').value,
      fee: q('[data-el="fee"]').value,
      cogs: q('[data-el="cogs"]').value,
      net: q('[data-el="net-profit"]').textContent,
      netClass: q('[data-el="net-profit"]').className,
      margin: q('[data-el="net-margin"]').textContent,
      roi: q('[data-el="roi"]').textContent,
      be: q('[data-el="be-roas"]').textContent,
      chips,
      fxsrc: q('[data-el="fx-src"]').textContent,
      savedCount: q('[data-el="saved-count"]').textContent,
      toast: q('[data-el="toast"]').hidden ? '' : q('[data-el="toast"]').textContent,
      collapsed: q('[data-el="card"]').classList.contains('collapsed'),
      cardHidden: q('[data-el="card"]').hidden,
      reopenHidden: q('[data-el="reopen-btn"]').hidden,
      revHidden: q('[data-el="rev-panel"]').hidden,
      keyword: q('[data-el="keyword"]').value,
      labels: {
        net: sr.querySelector('[data-i18n="netProfit"]').textContent,
        save: sr.querySelector('[data-el="save-btn"]').textContent,
        fee: sr.querySelector('[data-i18n="wFee"]').textContent
      }
    };
  });

  const fillWidget = async (page, vals) => {
    for (const [k, v] of Object.entries(vals)) {
      await page.locator(`[data-el="${k}"]`).fill(String(v));
    }
    // let the 350ms settings debounce flush so storage stays in sync with the UI
    await page.waitForTimeout(450);
  };

  let shopeePage;
  await step('Shopee VN mock product page: widget auto-detects JSON-LD price/title/currency, top-right position', async () => {
    shopeePage = track(await context.newPage(), 'shopee');
    await shopeePage.goto('https://shopee.vn/Tai-nghe-Bluetooth-Sony-WH-1000XM5-i.123456.789012', { waitUntil: 'domcontentloaded' });
    await shopeePage.waitForFunction(() => {
      const host = document.getElementById('seller-margin-pro-root');
      const inp = host && host.shadowRoot && host.shadowRoot.querySelector('[data-el="price"]');
      return inp && inp.value === '1250000';
    }, null, { timeout: 10000 });
    await shopeePage.waitForTimeout(250);
    const s = await widgetState(shopeePage);
    check(s.mounted, 'widget not mounted');
    eq(s.title, 'Tai nghe Bluetooth chống ồn Sony WH-1000XM5 Chính hãng - Miễn phí ship', 'product title');
    eq(s.badge, 'Shopee VN', 'badge');
    eq(s.currency, 'VND', 'currency');
    eq(s.fee, '9.5', 'Shopee fee preset');
    eq(s.price, '1250000', 'price');
    check(s.rect.top === 16 && s.rect.right >= 1260 && s.rect.right <= 1280, 'widget position top-right: ' + JSON.stringify(s.rect));
    check(s.cardWidth >= 340 && s.cardWidth <= 348, 'card width: ' + s.cardWidth);
    check(s.fxsrc.startsWith('Live rates'), 'fx source: ' + s.fxsrc);
    eq(s.savedCount, '5 saved · Pro', 'initial saved count on shopee (Pro active, 5 saved from popup tests)');
  });

  await step('Shopee widget live margin/ROAS/FX matches core math after inputs (COGS, shipping, ad %, tax %)', async () => {
    await fillWidget(shopeePage, { cogs: 520000, shipping: 30000, ad: 10, tax: 1.5 });
    const s = await widgetState(shopeePage);
    eq(s.fee, '9.5', 'fee stays preset');
    eq(s.net, T.formatMoney(sampleCalc.netProfit, 'VND', 'en'), 'net profit');
    eq(s.netClass, 'pos', 'positive class');
    eq(s.margin, '35.0%', 'net margin');
    eq(s.roi, '53.8%', 'ROI');
    eq(s.be, '2.22x', 'break-even ROAS');
    const conv = T.convertProfit(sampleCalc.netProfit, 'VND', RATES);
    for (const c of T.DISPLAY_CURRENCIES) {
      approx(numFromText(s.chips[c]), numFromText(T.formatMoney(conv[c], c, 'en')), c === 'VND' || c === 'KRW' || c === 'JPY' ? 1 : 0.02, 'FX chip ' + c + ' (' + s.chips[c] + ')');
    }
    // settings persisted to storage (shared with popup)
    const stored = await popup.evaluate(() => chrome.storage.local.get('settings').then(r => r.settings));
    eq(stored.cogs, 520000, 'settings.cogs persisted');
    eq(stored.adPct, 10, 'settings.adPct persisted');
    eq(stored.taxPct, 1.5, 'settings.taxPct persisted');
  });

  await step('Shopee widget: collapse / expand / close / reopen', async () => {
    await shopeePage.locator('[data-el="collapse-btn"]').click();
    let s = await widgetState(shopeePage);
    eq(s.collapsed, true, 'collapsed class');
    check(!(await shopeePage.locator('[data-el="body"]').isVisible()), 'body hidden when collapsed');
    await shopeePage.locator('[data-el="collapse-btn"]').click();
    s = await widgetState(shopeePage);
    eq(s.collapsed, false, 'expanded again');
    check(await shopeePage.locator('[data-el="body"]').isVisible(), 'body visible after expand');
    await shopeePage.locator('[data-el="close-btn"]').click();
    s = await widgetState(shopeePage);
    eq(s.cardHidden, true, 'card hidden after close');
    eq(s.reopenHidden, false, 'reopen pill visible');
    await shopeePage.locator('[data-el="reopen-btn"]').click();
    s = await widgetState(shopeePage);
    eq(s.cardHidden, false, 'card visible after reopen');
    eq(s.reopenHidden, true, 'reopen pill hidden');
  });

  await step('Shopee widget: 1-click save candidate (dedupe update), counter & storage, reverse-search panel', async () => {
    const before = await popup.evaluate(() => chrome.storage.local.get('candidates').then(r => r.candidates.length));
    await shopeePage.locator('[data-el="save-btn"]').click();
    await shopeePage.waitForFunction(() => {
      const host = document.getElementById('seller-margin-pro-root');
      const t = host && host.shadowRoot.querySelector('[data-el="toast"]');
      return t && !t.hidden;
    });
    let s = await widgetState(shopeePage);
    eq(s.toast, 'Saved ✓', 'saved toast');
    const saved = await popup.evaluate(() => chrome.storage.local.get('candidates').then(r => r.candidates));
    eq(saved.length, before + 1, 'candidate added to storage');
    const cand = saved[0];
    eq(cand.title, 'Tai nghe Bluetooth chống ồn Sony WH-1000XM5 Chính hãng - Miễn phí ship', 'saved candidate title');
    eq(cand.currency, 'VND', 'saved currency');
    eq(cand.netProfit, sampleCalc.netProfit, 'saved netProfit');
    eq(cand.platform, 'shopee', 'saved platform');
    check(cand.url.includes('shopee.vn/Tai-nghe-Bluetooth-Sony-WH-1000XM5'), 'saved url');
    approx(cand.conversions.USD, sampleCalc.netProfit / RATES.VND, 1e-6, 'saved USD conversion');
    await shopeePage.waitForTimeout(150);
    s = await widgetState(shopeePage);
    eq(s.savedCount, `${saved.length} saved · Pro`, 'saved count text (Pro)');
    // second click → dedupe update, not a new row
    await shopeePage.locator('[data-el="save-btn"]').click();
    await shopeePage.waitForTimeout(250);
    const saved2 = await popup.evaluate(() => chrome.storage.local.get('candidates').then(r => r.candidates));
    eq(saved2.length, saved.length, 'dedupe did not add another row');
    s = await widgetState(shopeePage);
    eq(s.toast, 'Updated ✓', 'updated toast');
  });

  await step('Shopee widget: reverse-search jump opens new tab with cleaned keyword', async () => {
    await shopeePage.locator('[data-el="reverse-btn"]').click();
    await shopeePage.waitForTimeout(100);
    let s = await widgetState(shopeePage);
    eq(s.revHidden, false, 'reverse panel opened');
    eq(s.keyword, 'Tai nghe Bluetooth chống ồn Sony WH-1000XM5', 'auto keyword from product title');
    await expectNewTab(
      () => shopeePage.locator('.smp-revbtn[data-cmp="coupang"]').click(),
      'https://www.coupang.com/np/search?q=' + encodeURIComponent('Tai nghe Bluetooth chống ồn Sony WH-1000XM5'),
      'widget coupang reverse search'
    );
    await expectNewTab(
      () => shopeePage.locator('[data-el="open-calc"]').click(),
      `chrome-extension://${extId}/popup/popup.html`,
      'widget open full calculator'
    );
  });

  await step('Shopee widget switches language live via storage (en → ko → en)', async () => {
    await seedSettings(popup, { lang: 'ko' });
    await shopeePage.waitForFunction(() => {
      const host = document.getElementById('seller-margin-pro-root');
      const sr = host && host.shadowRoot;
      return sr && sr.querySelector('[data-i18n="netProfit"]').textContent === '개당 순수익';
    }, null, { timeout: 5000 });
    let s = await widgetState(shopeePage);
    eq(s.labels.save, '후보 저장', 'ko save button');
    eq(s.labels.fee, '수수료 %', 'ko fee label');
    eq(s.net, T.formatMoney(sampleCalc.netProfit, 'VND', 'ko'), 'ko formatted net profit');
    await seedSettings(popup, { lang: 'en' });
    await shopeePage.waitForFunction(() => {
      const host = document.getElementById('seller-margin-pro-root');
      const sr = host && host.shadowRoot;
      return sr && sr.querySelector('[data-i18n="netProfit"]').textContent === 'Net profit / unit';
    }, null, { timeout: 5000 });
    await shopeePage.waitForTimeout(200);
    const shot = path.join(DOWNLOADS, 'seller-margin-scanner-widget-shopee.png');
    await shopeePage.screenshot({ path: shot });
    check(fs.statSync(shot).size > 20000, 'shopee screenshot saved: ' + shot);
  });

  /* ---------- Coupang KR ---------- */
  let coupangPage;
  await step('Coupang KR mock product page: DOM selector price (KRW), title, 10.8% preset, calc + screenshot', async () => {
    coupangPage = track(await context.newPage(), 'coupang');
    await coupangPage.goto('https://www.coupang.com/vp/products/7912345678', { waitUntil: 'domcontentloaded' });
    await coupangPage.waitForFunction(() => {
      const host = document.getElementById('seller-margin-pro-root');
      const inp = host && host.shadowRoot && host.shadowRoot.querySelector('[data-el="price"]');
      return inp && inp.value === '279300';
    }, null, { timeout: 10000 });
    await coupangPage.waitForTimeout(200);
    await fillWidget(coupangPage, { cogs: 150000, shipping: 3500, ad: 8, tax: 10 });
    const s = await widgetState(coupangPage);
    eq(s.badge, 'Coupang KR', 'badge');
    eq(s.currency, 'KRW', 'currency');
    eq(s.fee, '10.8', 'Coupang fee preset');
    eq(s.price, '279300', 'price parsed from .price-value');
    eq(s.title, '삼성 갤럭시 버즈3 프로 무선 이어폰 (정품) UC-2026', 'Coupang title');
    const calc = T.calculateMargin({ price: 279300, currency: 'KRW', cogs: 150000, shipping: 3500, platformFeePct: 10.8, adPct: 8, taxPct: 10 });
    eq(s.net, T.formatMoney(calc.netProfit, 'KRW', 'en'), 'net profit KRW');
    eq(s.netClass, 'pos', 'positive net profit styling');
    eq(s.margin, T.formatPercent(calc.netMarginPct), 'margin');
    eq(s.be, T.formatRoas(calc.breakEvenRoas), 'break-even ROAS');
    await coupangPage.waitForTimeout(200);
    // loss styling check: high COGS turns the same widget red and BE ROAS to N/A
    await fillWidget(coupangPage, { cogs: 230000 });
    let neg = await widgetState(coupangPage);
    eq(neg.netClass, 'neg', 'negative net profit styling');
    eq(neg.be, '—', 'break-even ROAS N/A when contribution ≤ 0');
    await fillWidget(coupangPage, { cogs: 150000 });
    const shot = path.join(DOWNLOADS, 'seller-margin-scanner-widget-coupang.png');
    await coupangPage.screenshot({ path: shot });
    check(fs.statSync(shot).size > 20000, 'coupang screenshot saved');
  });

  /* ---------- Amazon US ---------- */
  let amazonPage;
  await step('Amazon US mock product page: #productTitle + .a-offscreen price (USD), 15% preset, calc + screenshot', async () => {
    amazonPage = track(await context.newPage(), 'amazon');
    await amazonPage.goto('https://www.amazon.com/dp/B09XS7JWHH', { waitUntil: 'domcontentloaded' });
    await amazonPage.waitForFunction(() => {
      const host = document.getElementById('seller-margin-pro-root');
      const inp = host && host.shadowRoot && host.shadowRoot.querySelector('[data-el="price"]');
      return inp && inp.value === '348';
    }, null, { timeout: 10000 });
    await amazonPage.waitForTimeout(200);
    await fillWidget(amazonPage, { cogs: 210, shipping: 12, ad: 10, tax: 0 });
    const s = await widgetState(amazonPage);
    eq(s.badge, 'Amazon US', 'badge');
    eq(s.currency, 'USD', 'currency');
    eq(s.fee, '15', 'Amazon fee preset');
    eq(s.price, '348', 'price parsed from .a-offscreen');
    eq(s.title, 'Sony WH-1000XM5 Wireless Noise Canceling Headphones (Black)', 'Amazon title');
    const calc = T.calculateMargin({ price: 348, currency: 'USD', cogs: 210, shipping: 12, platformFeePct: 15, adPct: 10, taxPct: 0 });
    eq(s.net, T.formatMoney(calc.netProfit, 'USD', 'en'), 'net profit USD');
    eq(s.netClass, 'pos', 'profit positive');
    eq(s.margin, T.formatPercent(calc.netMarginPct), 'margin');
    eq(s.be, T.formatRoas(calc.breakEvenRoas), 'break-even ROAS');
    const conv = T.convertProfit(calc.netProfit, 'USD', RATES);
    eq(s.chips.KRW, T.formatMoney(conv.KRW, 'KRW', 'en'), 'KRW chip');
    eq(s.chips.JPY, T.formatMoney(conv.JPY, 'JPY', 'en'), 'JPY chip');
    await amazonPage.waitForTimeout(450);
    const shot = path.join(DOWNLOADS, 'seller-margin-scanner-widget-amazon.png');
    await amazonPage.screenshot({ path: shot });
    check(fs.statSync(shot).size > 20000, 'amazon screenshot saved');
  });

  /* ---------- Lazada VN ---------- */
  await step('Lazada VN mock product page: .pdp-price 2.990.000₫ (VND), 8.5% preset, title selector', async () => {
    const page = track(await context.newPage(), 'lazada');
    await page.goto('https://www.lazada.vn/products/loa-bluetooth-jbl-charge-5-i123456.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const host = document.getElementById('seller-margin-pro-root');
      const inp = host && host.shadowRoot && host.shadowRoot.querySelector('[data-el="price"]');
      return inp && inp.value === '2990000';
    }, null, { timeout: 10000 });
    await fillWidget(page, { cogs: 1900000, shipping: 0, ad: 5, tax: 1 });
    const s = await widgetState(page);
    eq(s.badge, 'Lazada VN', 'badge');
    eq(s.currency, 'VND', 'currency');
    eq(s.fee, '8.5', 'Lazada fee preset');
    eq(s.title, 'Loa Bluetooth JBL Charge 5 Chính hãng - Chống nước IP67', 'Lazada title');
    const calc = T.calculateMargin({ price: 2990000, currency: 'VND', cogs: 1900000, shipping: 0, platformFeePct: 8.5, adPct: 5, taxPct: 1 });
    eq(s.net, T.formatMoney(calc.netProfit, 'VND', 'en'), 'net profit VND');
    await page.close();
  });

  await step('non-product Shopee page: no widget shown', async () => {
    const page = track(await context.newPage(), 'shopee-home');
    await page.goto('https://shopee.vn/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    const res = await page.evaluate(() => {
      const host = document.getElementById('seller-margin-pro-root');
      return !host || host.style.display === 'none' || !host.shadowRoot;
    });
    eq(res, true, 'widget must stay hidden on a non-product page');
    await page.close();
  });

  /* ---------- popup detection from Shopee tab + screenshot ---------- */
  await step('popup detects the open Shopee product tab (title, price, platform, keyword) when reloaded', async () => {
    await popup.bringToFront();
    await popup.reload({ waitUntil: 'domcontentloaded' });
    await popup.waitForSelector('#detectedBody:not([hidden])', { timeout: 8000 });
    eq(await popup.locator('#detectedBadge').textContent(), 'Shopee VN', 'detected badge');
    eq(await popup.locator('#detTitle').textContent(), 'Tai nghe Bluetooth chống ồn Sony WH-1000XM5 Chính hãng - Miễn phí ship', 'detected title');
    eq(await popup.locator('#detPrice').textContent(), T.formatMoney(1250000, 'VND', 'en'), 'detected price');
    eq(await popup.inputValue('#calcPrice'), '1250000', 'price prefilled');
    eq(await popup.inputValue('#calcCurrency'), 'VND', 'currency prefilled');
    eq(await popup.inputValue('#calcPlatform'), 'shopee', 'platform prefilled');
    eq(await popup.inputValue('#calcFee'), '9.5', 'fee prefilled');
    eq(await popup.inputValue('#keyword'), 'Tai nghe Bluetooth chống ồn Sony WH-1000XM5', 'keyword prefilled');
  });

  await step('popup screenshot (store-ready 1280×800) with detected Shopee product and live results', async () => {
    // clear per-page settings left by other mock pages and fill a nice Shopee example
    await popup.fill('#calcCogs', '520000');
    await popup.fill('#calcShipping', '30000');
    await popup.fill('#calcFee', '9.5');
    await popup.fill('#calcAd', '10');
    await popup.fill('#calcTax', '1.5');
    await popup.waitForTimeout(500);
    await popup.evaluate(() => window.scrollTo(0, 0));
    await popup.setViewportSize({ width: 420, height: 900 });
    await popup.waitForTimeout(200);
    const raw = path.join(TMP, 'seller-margin-popup-raw.png');
    await popup.screenshot({ path: raw });
    const out = path.join(DOWNLOADS, 'seller-margin-scanner-popup.png');
    const compose = path.join(ROOT, 'tools', 'compose_popup_shot.py');
    execFileSync('python3', [compose, raw, out], { stdio: 'pipe' });
    check(fs.existsSync(out) && fs.statSync(out).size > 20000, 'popup composite screenshot missing');
    await popup.setViewportSize({ width: 1280, height: 800 });
  });

  await step('privacy policy page loads from inside the extension', async () => {
    const p = track(await context.newPage(), 'privacy');
    await p.goto(`chrome-extension://${extId}/privacy.html`, { waitUntil: 'domcontentloaded' });
    eq(await p.title(), 'Privacy Policy — SellerMargin Pro', 'privacy page title');
    const txt = await p.locator('body').innerText();
    check(txt.includes('We do not collect, transmit, sell or share any personal information'), 'privacy policy body');
    check(txt.includes('open.er-api.com') && txt.includes('api.gumroad.com'), 'privacy policy lists network endpoints');
    check(txt.includes('한국어 요약'), 'privacy policy Korean summary');
    await p.close();
  });

  /* ---------- console errors ---------- */
  await step('zero console errors / page errors across all pages', async () => {
    if (pageErrors.length) throw new Error(pageErrors.join('\n'));
  });

  /* ---------- summary ---------- */
  console.log('\n=== SUMMARY ===');
  for (const r of results) console.log(r);
  console.log(`\n${passed} passed, ${failures} failed, console/page errors: ${pageErrors.length}`);

  await context.close();
  if (failures > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error('E2E fatal:', e);
  process.exitCode = 1;
});
