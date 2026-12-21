import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const T = require('../lib/core.js');
const I18N = require('../lib/i18n.js');

globalThis.SellerMarginCore = T;
globalThis.SellerMarginI18N = I18N;
const Store = require('../lib/store.js');
const CFG = require('../config.js');

const RATES = {
  USD: 1, KRW: 1342.236277, VND: 26056.814955, TWD: 33.112752,
  SGD: 1.302168, JPY: 161.649079, THB: 34.239261, MYR: 4.185931, PHP: 64.153012
};

/* ------------------------------------------------------------------ */
/* Site detection                                                      */
/* ------------------------------------------------------------------ */

test('detectSite recognizes all 10 supported marketplaces', () => {
  const cases = [
    ['https://shopee.vn/Tai-nghe-Sony-WH-1000XM5-i.123456.789012', 'shopee', 'VN', 'VND'],
    ['https://shopee.sg/product/123/456', 'shopee', 'SG', 'SGD'],
    ['https://shopee.tw/product/123/456', 'shopee', 'TW', 'TWD'],
    ['https://shopee.co.th/product/123/456', 'shopee', 'TH', 'THB'],
    ['https://shopee.com.my/product/123/456', 'shopee', 'MY', 'MYR'],
    ['https://shopee.ph/product/123/456', 'shopee', 'PH', 'PHP'],
    ['https://www.lazada.vn/products/abc-i123.html', 'lazada', 'VN', 'VND'],
    ['https://www.amazon.com/dp/B0TEST1234', 'amazon', 'US', 'USD'],
    ['https://www.amazon.co.jp/dp/B0TEST1234', 'amazon', 'JP', 'JPY'],
    ['https://www.coupang.com/vp/products/1234567890', 'coupang', 'KR', 'KRW']
  ];
  for (const [url, platform, market, currency] of cases) {
    const s = T.detectSite(url);
    assert.equal(s.supported, true, url);
    assert.equal(s.platform, platform, url);
    assert.equal(s.market, market, url);
    assert.equal(s.currency, currency, url);
  }
});

test('detectSite accepts subdomains and rejects lookalike domains / non-https', () => {
  assert.equal(T.detectSite('https://m.shopee.vn/product/1/2').supported, true);
  assert.equal(T.detectSite('https://www.shopee.co.th/product/1/2').supported, true);
  assert.equal(T.detectSite('https://smile.amazon.com/dp/B0X').supported, true);
  assert.equal(T.detectSite('https://shopee.com.br/product/1/2').supported, false);
  assert.equal(T.detectSite('https://amazon.com.evil.example/dp/B0X').supported, false);
  assert.equal(T.detectSite('https://notshopee.vn.evil.com/').supported, false);
  assert.equal(T.detectSite('chrome://extensions').supported, false);
  assert.equal(T.detectSite('').supported, false);
  assert.equal(T.detectSite(null).supported, false);
});

test('platform presets match spec (Shopee 9.5, Lazada 8.5, Amazon 15, Coupang 10.8)', () => {
  assert.equal(T.PLATFORMS.shopee.feePct, 9.5);
  assert.equal(T.PLATFORMS.lazada.feePct, 8.5);
  assert.equal(T.PLATFORMS.amazon.feePct, 15);
  assert.equal(T.PLATFORMS.coupang.feePct, 10.8);
  assert.equal(CFG.FREE_CANDIDATE_LIMIT, 5);
});

/* ------------------------------------------------------------------ */
/* Price parsing                                                       */
/* ------------------------------------------------------------------ */

test('parsePrice handles every marketplace currency format', () => {
  assert.deepEqual(T.parsePrice('₫1.250.000'), { amount: 1250000, currency: 'VND' });
  assert.deepEqual(T.parsePrice('1.250.000 ₫'), { amount: 1250000, currency: 'VND' });
  assert.deepEqual(T.parsePrice('1.250.000đ'), { amount: 1250000, currency: 'VND' });
  assert.deepEqual(T.parsePrice('250,000 đ'), { amount: 250000, currency: 'VND' });
  assert.deepEqual(T.parsePrice('260,000 VND'), { amount: 260000, currency: 'VND' });
  assert.deepEqual(T.parsePrice('S$25.90'), { amount: 25.9, currency: 'SGD' });
  assert.deepEqual(T.parsePrice('SGD 1,299.00'), { amount: 1299, currency: 'SGD' });
  assert.deepEqual(T.parsePrice('NT$1,280'), { amount: 1280, currency: 'TWD' });
  assert.deepEqual(T.parsePrice('1,500 TWD'), { amount: 1500, currency: 'TWD' });
  assert.deepEqual(T.parsePrice('฿1,290.00'), { amount: 1290, currency: 'THB' });
  assert.deepEqual(T.parsePrice('฿1,290'), { amount: 1290, currency: 'THB' });
  assert.deepEqual(T.parsePrice('RM 89.90'), { amount: 89.9, currency: 'MYR' });
  assert.deepEqual(T.parsePrice('RM89.90'), { amount: 89.9, currency: 'MYR' });
  assert.deepEqual(T.parsePrice('₱1,299.00'), { amount: 1299, currency: 'PHP' });
  assert.deepEqual(T.parsePrice('$59.99'), { amount: 59.99, currency: 'USD' });
  assert.deepEqual(T.parsePrice('US$1,234.56'), { amount: 1234.56, currency: 'USD' });
  assert.deepEqual(T.parsePrice('USD 1,000'), { amount: 1000, currency: 'USD' });
  assert.deepEqual(T.parsePrice('¥12,800'), { amount: 12800, currency: 'JPY' });
  assert.deepEqual(T.parsePrice('12,800円'), { amount: 12800, currency: 'JPY' });
  assert.deepEqual(T.parsePrice('JPY 9,800'), { amount: 9800, currency: 'JPY' });
  assert.deepEqual(T.parsePrice('₩29,900'), { amount: 29900, currency: 'KRW' });
  assert.deepEqual(T.parsePrice('29,900원'), { amount: 29900, currency: 'KRW' });
  assert.deepEqual(T.parsePrice('1,200,000원'), { amount: 1200000, currency: 'KRW' });
});

test('parsePrice uses hint currency when no symbol is present', () => {
  assert.deepEqual(T.parsePrice('1,299.00', 'THB'), { amount: 1299, currency: 'THB' });
  assert.deepEqual(T.parsePrice('29,900', 'KRW'), { amount: 29900, currency: 'KRW' });
  assert.deepEqual(T.parsePrice('1.250.000', 'VND'), { amount: 1250000, currency: 'VND' });
  assert.deepEqual(T.parsePrice('59.99', 'USD'), { amount: 59.99, currency: 'USD' });
  assert.deepEqual(T.parsePrice('1 250 000', 'VND'), { amount: 1250000, currency: 'VND' });
});

test('parsePrice edge cases: ranges take first amount, junk returns null', () => {
  assert.deepEqual(T.parsePrice('₫1.250.000 - ₫1.500.000', 'VND'), { amount: 1250000, currency: 'VND' });
  assert.deepEqual(T.parsePrice('1.234,56 €', 'USD'), { amount: 1234.56, currency: 'USD' });
  assert.deepEqual(T.parsePrice('1.234,56', null), { amount: 1234.56, currency: null });
  assert.equal(T.parsePrice('Free shipping'), null);
  assert.equal(T.parsePrice(''), null);
  assert.equal(T.parsePrice(null), null);
  assert.equal(T.parsePrice('—'), null);
  assert.equal(T.parsePrice('0'), null);
  assert.deepEqual(T.parsePrice('0.500', 'USD'), { amount: 0.5, currency: 'USD' });
  assert.deepEqual(T.parsePrice('$1,299', 'USD'), { amount: 1299, currency: 'USD' });
});

test('parseNumericToken separator rules', () => {
  assert.equal(T.parseNumericToken('1.250.000', 'VND'), 1250000);
  assert.equal(T.parseNumericToken('29,900', 'KRW'), 29900);
  assert.equal(T.parseNumericToken('59.99', 'USD'), 59.99);
  assert.equal(T.parseNumericToken('1,299.00', 'USD'), 1299);
  assert.equal(T.parseNumericToken('1.234,56', 'USD'), 1234.56);
  assert.equal(T.parseNumericToken('1,234,567.89', 'USD'), 1234567.89);
  assert.equal(T.parseNumericToken('12.5', 'USD'), 12.5);
  assert.equal(T.parseNumericToken('', 'USD'), null);
});

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

test('formatAmount / formatMoney / percent / roas', () => {
  assert.equal(T.formatMoney(199.5, 'USD', 'en'), '$199.50');
  assert.equal(T.formatMoney(-12.3, 'USD', 'en'), '-$12.30');
  assert.equal(T.formatAmount(1234567, 'VND', 'en', false), '1,234,567');
  assert.equal(T.formatAmount(29900, 'KRW', 'en', false), '29,900');
  assert.equal(T.formatMoney(1280, 'TWD', 'en').includes('1,280'), true);
  assert.equal(T.formatAmount(null, 'USD', 'en'), '—');
  assert.equal(T.formatPercent(23.45), '23.5%');
  assert.equal(T.formatPercent(-5.12), '-5.1%');
  assert.equal(T.formatPercent(null), '—');
  assert.equal(T.formatRoas(2.456), '2.46x');
  assert.equal(T.formatRoas(null), '—');
});

/* ------------------------------------------------------------------ */
/* Margin / ROAS                                                       */
/* ------------------------------------------------------------------ */

test('calculateMargin full example (Shopee VN)', () => {
  const r = T.calculateMargin({
    price: 1250000, currency: 'VND', cogs: 520000, shipping: 30000,
    platformFeePct: 9.5, adPct: 10, taxPct: 1.5
  });
  // fees: 118750 + 125000 + 18750 = 262500 ; total = 520000+30000+262500 = 812500
  assert.equal(r.platformFee, 118750);
  assert.equal(r.adCost, 125000);
  assert.equal(r.taxFee, 18750);
  assert.equal(r.totalCosts, 812500);
  assert.equal(r.netProfit, 437500);
  assert.ok(Math.abs(r.netMarginPct - 35) < 1e-9);
  assert.ok(Math.abs(r.roiPct - (437500 / 812500 * 100)) < 1e-9);
  // break-even ad spend = 1250000 - 520000 - 30000 - 118750 - 18750 = 562500
  assert.equal(r.breakEvenAdSpend, 562500);
  assert.ok(Math.abs(r.breakEvenRoas - 1250000 / 562500) < 1e-9);
  assert.ok(Math.abs(r.maxAdPct - 45) < 1e-9);
  assert.equal(r.profitable, true);
});

test('calculateMargin Amazon USD example & zero ad spend', () => {
  const r = T.calculateMargin({ price: 59.99, currency: 'USD', cogs: 18, shipping: 5.5, platformFeePct: 15, adPct: 0, taxPct: 0 });
  assert.ok(Math.abs(r.platformFee - 8.9985) < 1e-9);
  assert.ok(Math.abs(r.totalCosts - 32.4985) < 1e-9);
  assert.ok(Math.abs(r.netProfit - 27.4915) < 1e-9);
  assert.ok(Math.abs(r.breakEvenRoas - (59.99 / (59.99 - 18 - 5.5 - 8.9985))) < 1e-9);
  assert.equal(r.profitable, true);
});

test('calculateMargin negative profit, CI at break-even, ROI null when no cost', () => {
  const neg = T.calculateMargin({ price: 100, currency: 'USD', cogs: 80, shipping: 5, platformFeePct: 15, adPct: 10, taxPct: 0 });
  assert.equal(neg.netProfit, -10);
  assert.equal(neg.netMarginPct, -10);
  assert.equal(neg.breakEvenAdSpend, 0);
  assert.equal(neg.breakEvenRoas, null);
  assert.equal(neg.maxAdPct, 0);
  assert.equal(neg.profitable, false);

  const noCost = T.calculateMargin({ price: 100, currency: 'USD' });
  assert.equal(noCost.netProfit, 100);
  assert.equal(noCost.roiPct, null);
  assert.equal(noCost.breakEvenRoas, 1);
  assert.equal(noCost.netMarginPct, 100);

  assert.equal(T.calculateMargin({ price: 0 }), null);
  assert.equal(T.calculateMargin({ price: -5 }), null);
  assert.equal(T.calculateMargin({}), null);
});

test('calculateMargin clamps fee percentages and negative costs', () => {
  const r = T.calculateMargin({ price: 100, currency: 'USD', cogs: -50, shipping: -3, platformFeePct: 150, adPct: -10, taxPct: 200 });
  assert.equal(r.cogs, 0);
  assert.equal(r.shipping, 0);
  assert.equal(r.platformFeePct, 100);
  assert.equal(r.adPct, 0);
  assert.equal(r.taxPct, 100);
  assert.equal(r.netProfit, -100);
});

/* ------------------------------------------------------------------ */
/* FX                                                                  */
/* ------------------------------------------------------------------ */

test('fallback FX table covers all currencies and converts correctly', () => {
  assert.equal(T.hasAllRates(T.FALLBACK_RATES), true);
  assert.equal(T.FALLBACK_RATES.USD, 1);
  const usd = T.convertCurrency(1250000, 'VND', 'USD', RATES);
  assert.ok(Math.abs(usd - 1250000 / 26056.814955) < 1e-9);
  const krw = T.convertCurrency(59.99, 'USD', 'KRW', RATES);
  assert.ok(Math.abs(krw - 59.99 * 1342.236277) < 1e-9);
  assert.equal(T.convertCurrency(100, 'USD', 'USD', RATES), 100);
  assert.equal(T.convertCurrency(100, 'USD', 'XXX', RATES), null);
  assert.equal(T.convertCurrency(null, 'USD', 'KRW', RATES), null);
});

test('convertProfit returns the 6 display currencies', () => {
  const conv = T.convertProfit(437500, 'VND', RATES);
  assert.deepEqual(Object.keys(conv), ['USD', 'KRW', 'VND', 'TWD', 'SGD', 'JPY']);
  assert.ok(Math.abs(conv.VND - 437500) < 1e-9);
  assert.ok(Math.abs(conv.USD - 437500 / 26056.814955) < 1e-9);
  assert.ok(Math.abs(conv.JPY - 437500 / 26056.814955 * 161.649079) < 1e-6);
});

test('parseErApi / parseCurrencyApi / fxIsFresh', () => {
  const er = T.parseErApi({ result: 'success', time_last_update_unix: 1797811351, time_last_update_utc: 'Mon, 21 Dec 2026', rates: RATES });
  assert.ok(er);
  assert.equal(T.hasAllRates(er.rates), true);
  assert.equal(er.base, 'USD');
  assert.equal(er.rateDate, 'Mon, 21 Dec 2026');
  assert.equal(T.parseErApi({ result: 'error' }), null);
  assert.equal(T.parseErApi(null), null);

  const lower = { date: '2026-12-21', usd: {} };
  for (const c of T.CURRENCIES) lower.usd[c.toLowerCase()] = RATES[c];
  const ca = T.parseCurrencyApi(lower);
  assert.ok(ca);
  assert.equal(T.hasAllRates(ca.rates), true);
  assert.equal(T.parseCurrencyApi({ usd: { krw: 1300 } }), null);

  const now = 1000000000;
  assert.equal(T.fxIsFresh({ rates: RATES, updatedAt: now - 1000 }, now), true);
  assert.equal(T.fxIsFresh({ rates: RATES, updatedAt: now - T.FX_TTL_MS - 1 }, now), false);
  assert.equal(T.fxIsFresh({ rates: { USD: 1 }, updatedAt: now }, now), false);
  assert.equal(T.fxIsFresh(null, now), false);
  assert.equal(T.defaultFx().source, 'fallback');
});

test('Store fxFromCache / normalizeFxReply / mergeSettings', () => {
  const now = Date.now();
  const fresh = Store.fxFromCache({ rates: RATES, updatedAt: now, rateDate: 'x' }, now);
  assert.equal(fresh.source, 'live');
  const stale = Store.fxFromCache({ rates: RATES, updatedAt: now - T.FX_TTL_MS - 5 }, now);
  assert.equal(stale.source, 'cache');
  const fb = Store.fxFromCache(null, now);
  assert.equal(fb.source, 'fallback');
  assert.equal(T.hasAllRates(fb.rates), true);

  const reply = Store.normalizeFxReply({ ok: true, rates: RATES, updatedAt: now, source: 'live' });
  assert.equal(reply.source, 'live');
  assert.equal(Store.normalizeFxReply({ ok: true, rates: {} }), null);
  assert.equal(Store.normalizeFxReply(null), null);

  const merged = Store.mergeSettings({
    lang: 'vi', platformFees: { shopee: 200, lazada: 'x' }, cogs: -5, shipping: 3.5, adPct: 8,
    taxPct: 150, lastPlatform: 'nope', lastCurrency: 'EUR'
  });
  assert.equal(merged.lang, 'vi');
  assert.equal(merged.platformFees.shopee, 100);
  assert.equal(merged.platformFees.lazada, 8.5);
  assert.equal(merged.platformFees.amazon, 15);
  assert.equal(merged.cogs, 0);
  assert.equal(merged.shipping, 3.5);
  assert.equal(merged.adPct, 8);
  assert.equal(merged.taxPct, 100);
  assert.equal(merged.lastPlatform, 'shopee');
  assert.equal(merged.lastCurrency, 'VND');
  assert.equal(Store.mergeSettings(null).lang, 'en');
});

/* ------------------------------------------------------------------ */
/* Gumroad                                                             */
/* ------------------------------------------------------------------ */

test('parseGumroadResponse handles valid / invalid / refunded / network', () => {
  const ok = T.parseGumroadResponse({ success: true, purchase: { email: 'buyer@example.com', product_name: 'SellerMargin Pro', refunded: false, chargebacked: false, order_number: 42 } }, ' ABCD-1234 ');
  assert.equal(ok.verified, true);
  assert.equal(ok.key, 'ABCD-1234');
  assert.equal(ok.buyerEmail, 'buyer@example.com');
  assert.equal(T.isProLicense(ok), true);

  assert.equal(T.parseGumroadResponse({ success: false, message: 'not found' }, 'k').error, 'invalid');
  assert.equal(T.parseGumroadResponse({ success: true, purchase: { refunded: true } }, 'k').error, 'refunded');
  assert.equal(T.parseGumroadResponse({ success: true, purchase: { chargebacked: true } }, 'k').error, 'chargebacked');
  assert.equal(T.parseGumroadResponse(null, 'k').error, 'network');
  assert.equal(T.isProLicense(null), false);
  assert.equal(T.isProLicense({ verified: false }), false);
});

/* ------------------------------------------------------------------ */
/* Candidates + CSV                                                    */
/* ------------------------------------------------------------------ */

const sampleProduct = {
  platform: 'shopee', market: 'VN',
  title: 'Tai nghe Bluetooth Sony WH-1000XM5 Chính hãng - Miễn phí ship',
  url: 'https://shopee.vn/Tai-nghe-Sony-i.123.456'
};
const sampleCalc = T.calculateMargin({ price: 1250000, currency: 'VND', cogs: 520000, shipping: 30000, platformFeePct: 9.5, adPct: 10, taxPct: 1.5 });

test('makeCandidate computes conversions and addCandidate enforces the free limit of 5', () => {
  const cand = T.makeCandidate(sampleProduct, sampleCalc, { fxRates: RATES });
  assert.equal(cand.currency, 'VND');
  assert.equal(cand.netProfit, 437500);
  assert.equal(cand.platform, 'shopee');
  assert.ok(Math.abs(cand.conversions.USD - 437500 / 26056.814955) < 1e-9);
  assert.ok(cand.id.startsWith('c'));

  let list = [];
  for (let i = 0; i < 5; i++) {
    const c = T.makeCandidate(Object.assign({}, sampleProduct, { url: 'https://shopee.vn/p' + i }), sampleCalc, { fxRates: RATES });
    const res = T.addCandidate(list, c, false, 5);
    assert.equal(res.ok, true);
    list = res.candidates;
  }
  assert.equal(list.length, 5);
  const over = T.addCandidate(list, T.makeCandidate(Object.assign({}, sampleProduct, { url: 'https://shopee.vn/p9' }), sampleCalc, { fxRates: RATES }), false, 5);
  assert.equal(over.ok, false);
  assert.equal(over.error, 'limit');
  assert.equal(over.candidates.length, 5);

  // Pro: unlimited
  const proRes = T.addCandidate(list, T.makeCandidate(Object.assign({}, sampleProduct, { url: 'https://shopee.vn/p9' }), sampleCalc, { fxRates: RATES }), true, 5);
  assert.equal(proRes.ok, true);
  assert.equal(proRes.candidates.length, 6);

  // de-dupe: same URL + price + currency updates instead of adding
  const existing = list[0];
  const dup = T.makeCandidate(Object.assign({}, sampleProduct, { url: existing.url }), sampleCalc, { fxRates: RATES });
  const upd = T.addCandidate(list, dup, false, 5);
  assert.equal(upd.ok, true);
  assert.equal(upd.updated, true);
  assert.equal(upd.candidates.length, 5);
  assert.equal(upd.candidate.id, existing.id);

  const removed = T.removeCandidate(list, list[0].id);
  assert.equal(removed.length, 4);
});

test('buildCsv emits UTF-8 BOM, header, escapes quotes/commas and keeps negative numbers numeric', () => {
  const c1 = T.makeCandidate(sampleProduct, sampleCalc, { fxRates: RATES });
  const c2 = T.makeCandidate(
    Object.assign({}, sampleProduct, { title: 'Product, with "quotes"\nand newline', url: 'https://shopee.vn/x' }),
    T.calculateMargin({ price: 10, currency: 'USD', cogs: 12, platformFeePct: 15 }),
    { fxRates: RATES }
  );
  c2.savedAt = '2026-12-21T10:00:00.000Z';
  const csv = T.buildCsv([c1, c2]);
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  assert.equal(csv.startsWith('\uFEFFSaved At,Platform,Market,Product,URL,Price,Currency'), true);
  assert.equal(csv.includes('\r\n'), true);
  const lines = csv.slice(1).trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].split(',').length, T.CSV_COLUMNS.length);
  assert.ok(lines[1].includes('"Tai nghe Bluetooth Sony WH-1000XM5 Chính hãng - Miễn phí ship"') === false, 'plain title needs no quotes');
  assert.ok(lines[2].includes('"Product, with ""quotes""\nand newline"'));
  // negative net profit (-5) must NOT get an apostrophe guard
  assert.ok(lines[2].includes(',-3.5,'));
  // formula injection guard
  assert.equal(T.csvEscape('=HYPERLINK("http://x")'), '"\'=HYPERLINK(""http://x"")"');
  assert.equal(T.csvEscape('+84900000'), '\'+84900000');
  assert.equal(T.csvEscape('-5.5'), '-5.5');
  assert.equal(T.csvEscape(null), '');
  assert.equal(T.buildCsv([]).slice(1).trim().split('\r\n').length, 1);
});

/* ------------------------------------------------------------------ */
/* Keyword + reverse search                                            */
/* ------------------------------------------------------------------ */

test('extractKeyword strips promo noise in 5 languages', () => {
  assert.equal(T.extractKeyword('Tai nghe Bluetooth Sony WH-1000XM5 Chính hãng - Miễn phí ship'), 'Tai nghe Bluetooth Sony WH-1000XM5');
  assert.equal(T.extractKeyword('【送料無料】Sony WH-1000XM5 ワイヤレスヘッドホン 新品'), 'Sony WH-1000XM5 ワイヤレスヘッドホン');
  assert.equal(T.extractKeyword('【免運】Apple AirPods Pro 2 現貨 官方'), 'Apple AirPods Pro 2');
  assert.equal(T.extractKeyword('Apple AirPods Pro 2 무료배송 공식 정품'), 'Apple AirPods Pro 2');
  assert.equal(T.extractKeyword('Apple AirPods Pro 2 (2nd generation) Free Shipping'), 'Apple AirPods Pro 2 (2nd generation)');
  assert.equal(T.extractKeyword(''), '');
  assert.equal(T.extractKeyword(null), '');
  const long = 'A'.repeat(50) + ' ' + 'B'.repeat(50) + ' ' + 'C'.repeat(30);
  assert.ok(T.extractKeyword(long).length <= 80);
});

test('buildReverseSearchLinks encodes keyword for all 4 platforms', () => {
  const links = T.buildReverseSearchLinks('Sony WH-1000XM5 tai nghe', { shopeeDomain: 'shopee.vn' });
  assert.deepEqual(links.map(l => l.id), ['aliexpress', 'amazon', 'shopee', 'coupang']);
  const q = 'Sony%20WH-1000XM5%20tai%20nghe';
  assert.equal(links[0].url, 'https://www.aliexpress.com/wholesale?SearchText=' + q);
  assert.equal(links[1].url, 'https://www.amazon.com/s?k=' + q);
  assert.equal(links[2].url, 'https://shopee.vn/search?keyword=' + q);
  assert.equal(links[3].url, 'https://www.coupang.com/np/search?q=' + q);
  const linksSG = T.buildReverseSearchLinks('x', { shopeeDomain: 'shopee.sg' });
  assert.equal(linksSG[2].url, 'https://shopee.sg/search?keyword=x');
  assert.ok(T.buildReverseSearchLinks('a&b=c').every(l => l.url.includes('a%26b%3Dc')));
});

/* ------------------------------------------------------------------ */
/* i18n                                                                */
/* ------------------------------------------------------------------ */

test('i18n: 5 languages with identical, non-empty key sets and placeholder parity', () => {
  assert.deepEqual(I18N.LANGS, ['en', 'ko', 'vi', 'zh', 'ja']);
  const base = I18N.keysOf('en');
  assert.ok(base.length >= 95, 'expected at least 95 UI strings, got ' + base.length);
  for (const lang of I18N.LANGS) {
    const keys = I18N.keysOf(lang);
    assert.deepEqual(keys.sort(), base.slice().sort(), lang + ' key set differs');
    for (const k of keys) {
      const val = I18N.STRINGS[lang][k];
      assert.equal(typeof val, 'string', lang + '.' + k);
      assert.ok(val.trim().length > 0, lang + '.' + k + ' is empty');
      const baseVars = (I18N.STRINGS.en[k].match(/\{\w+\}/g) || []).sort();
      const vars = (val.match(/\{\w+\}/g) || []).sort();
      assert.deepEqual(vars, baseVars, lang + '.' + k + ' placeholder mismatch');
    }
  }
  // every data-i18n attribute used in UI files exists in the dictionary
  const files = ['popup/popup.html', 'content.js'];
  for (const f of files) {
    const src = readFileSync(path.join(rootDir, f), 'utf8');
    const re = /data-i18n(?:-ph|-title)?="([A-Za-z0-9_]+)"/g;
    let m;
    while ((m = re.exec(src))) {
      assert.ok(base.includes(m[1]), f + ' uses unknown i18n key: ' + m[1]);
    }
  }
});

test('i18n t() interpolation, fallback and resolveLang', () => {
  assert.equal(I18N.t('ko', 'savedCount', { n: 2, max: 5 }), '저장 2/5');
  assert.equal(I18N.t('vi', 'savedCount', { n: 2, max: 5 }), 'Đã lưu 2/5');
  assert.equal(I18N.t('zh', 'savedCount', { n: 2, max: 5 }), '已儲存 2/5');
  assert.equal(I18N.t('ja', 'savedCount', { n: 2, max: 5 }), '保存 2/5');
  assert.equal(I18N.t('en', 'savedCount', { n: 2, max: 5 }), '2 / 5 saved');
  assert.equal(I18N.t('xx', 'brand'), 'SellerMargin Pro');
  assert.equal(I18N.t('en', 'nope_key'), 'nope_key');
  assert.equal(I18N.t('ko', 'updated', {}), '{time} 갱신');
  assert.equal(I18N.resolveLang('ko-KR'), 'ko');
  assert.equal(I18N.resolveLang('vi-VN'), 'vi');
  assert.equal(I18N.resolveLang('zh-TW'), 'zh');
  assert.equal(I18N.resolveLang('zh-HK'), 'zh');
  assert.equal(I18N.resolveLang('ja-JP'), 'ja');
  assert.equal(I18N.resolveLang('fr-FR'), 'en');
  assert.equal(I18N.resolveLang(''), 'en');
});

/* ------------------------------------------------------------------ */
/* Manifest & package sanity                                           */
/* ------------------------------------------------------------------ */

test('manifest is valid MV3 with minimal permissions and all 10 sites', () => {
  const mf = JSON.parse(readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
  assert.equal(mf.manifest_version, 3);
  assert.deepEqual(mf.permissions.slice().sort(), ['activeTab', 'storage']);
  assert.equal(mf.host_permissions.includes('https://open.er-api.com/*'), true);
  assert.equal(mf.host_permissions.includes('https://api.gumroad.com/*'), true);
  assert.equal(mf.background.service_worker, 'background.js');
  assert.equal(mf.action.default_popup, 'popup/popup.html');
  const matches = mf.content_scripts[0].matches.join('\n');
  for (const d of Object.keys(T.SITES)) {
    assert.ok(matches.includes('*.' + d + '/*') || matches.includes('https://' + d + '/*'), 'missing match for ' + d);
  }
  for (const size of [16, 48, 128]) {
    const p = path.join(rootDir, mf.icons[String(size)]);
    assert.ok(existsSync(p), 'missing icon ' + p);
    assert.ok(statSync(p).size > 100);
    const png = readFileSync(p);
    assert.equal(png[0], 0x89); assert.equal(png[1], 0x50);
    const w = png.readUInt32BE(16); const h = png.readUInt32BE(20);
    assert.equal(w, size); assert.equal(h, size);
  }
  for (const js of mf.content_scripts[0].js) {
    assert.ok(existsSync(path.join(rootDir, js)), 'missing content script ' + js);
  }
  assert.equal(mf.content_scripts[0].js.includes('content.js'), true);
  assert.ok(existsSync(path.join(rootDir, 'privacy.html')));
  assert.ok(existsSync(path.join(rootDir, 'STORE_LISTING.md')));
});
