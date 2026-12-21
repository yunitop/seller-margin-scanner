/* SellerMargin Pro — MV3 service worker
 * Responsibilities: FX fetching + offline cache (zero server cost), Gumroad license verification,
 * opening reverse-search / extension tabs. All user data stays in chrome.storage.local.
 */
importScripts('config.js', 'lib/core.js', 'lib/i18n.js', 'lib/store.js');

const T = self.SellerMarginCore;
const I18N = self.SellerMarginI18N;
const Store = self.SellerMarginStore;
const CFG = self.SMS_CONFIG || {};

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const raw = await chrome.storage.local.get(['settings']);
    if (!raw.settings) {
      const def = T.createDefaultSettings();
      try { def.lang = I18N.resolveLang(chrome.i18n.getUILanguage()); } catch (e) { /* keep en */ }
      await chrome.storage.local.set({ settings: Store.mergeSettings(def) });
    }
  } catch (e) { /* ignore */ }
});

async function fetchJson(url, opts) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, Object.assign({ cache: 'no-store', signal: ctrl.signal }, opts || {}));
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return json;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLiveRates() {
  // 1) open.er-api.com — free, no key
  const a = await fetchJson('https://open.er-api.com/v6/latest/USD');
  const pa = T.parseErApi(a);
  if (pa) return { base: 'USD', rates: pa.rates, updatedAt: pa.updatedAt, rateDate: pa.rateDate, capturedAt: pa.capturedAt, fetchedAt: pa.fetchedAt };
  // 2) currency-api CDN mirror (jsDelivr)
  const b = await fetchJson('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json');
  const pb = T.parseCurrencyApi(b);
  if (pb) return { base: 'USD', rates: pb.rates, updatedAt: pb.updatedAt, rateDate: pb.rateDate, capturedAt: pb.capturedAt, fetchedAt: pb.fetchedAt };
  return null;
}

async function getRates(force) {
  const raw = await chrome.storage.local.get(['fxCache']);
  const cache = raw.fxCache;
  if (!force && T.fxIsFresh(cache, Date.now())) {
    return {
      ok: true, rates: T.pickRates(cache.rates), updatedAt: cache.updatedAt,
      rateDate: cache.rateDate || null, source: 'live',
      capturedAt: cache.capturedAt || T.FALLBACK_CAPTURED_AT, error: null
    };
  }
  const live = await fetchLiveRates();
  if (live) {
    await chrome.storage.local.set({ fxCache: live });
    return {
      ok: true, rates: live.rates, updatedAt: live.updatedAt, rateDate: live.rateDate || null,
      source: 'live', capturedAt: live.capturedAt || T.FALLBACK_CAPTURED_AT, error: null
    };
  }
  if (cache && T.hasAllRates(cache.rates)) {
    return {
      ok: true, rates: T.pickRates(cache.rates), updatedAt: cache.updatedAt || null,
      rateDate: cache.rateDate || null, source: cache.updatedAt ? 'cache' : 'fallback',
      capturedAt: cache.capturedAt || T.FALLBACK_CAPTURED_AT, error: 'network'
    };
  }
  const fb = T.defaultFx();
  return {
    ok: true, rates: fb.rates, updatedAt: null, rateDate: null,
    source: 'fallback', capturedAt: fb.capturedAt, error: 'network'
  };
}

async function verifyLicense(key) {
  const clean = String(key || '').trim();
  if (clean.length < 8) return { ok: false, error: 'too_short' };
  const body = new URLSearchParams();
  if (CFG.GUMROAD_PRODUCT_ID) body.set('product_id', CFG.GUMROAD_PRODUCT_ID);
  else body.set('product_permalink', CFG.GUMROAD_PRODUCT_PERMALINK || 'seller-margin-pro');
  body.set('license_key', clean);
  body.set('increment_uses_count', 'false');
  const json = await fetchJson('https://api.gumroad.com/v2/licenses/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  if (json == null) return { ok: false, error: 'network' };
  const record = T.parseGumroadResponse(json, clean);
  if (!record.verified) {
    const err = (record.error === 'refunded' || record.error === 'chargebacked' || record.error === 'disputed') ? 'refunded' : record.error;
    return { ok: false, error: err };
  }
  await chrome.storage.local.set({ license: record });
  return { ok: true, record };
}

/* only these destinations may be opened from extension messages */
const TAB_HOST_ALLOWLIST = [
  'aliexpress.com', 'amazon.com', 'coupang.com', 'gumroad.com',
  'shopee.vn', 'shopee.sg', 'shopee.tw', 'shopee.co.th', 'shopee.com.my', 'shopee.ph'
];

function hostAllowed(host) {
  const h = String(host || '').toLowerCase();
  return TAB_HOST_ALLOWLIST.some(d => h === d || h.endsWith('.' + d));
}

async function openTab(url) {
  if (typeof url !== 'string') return { ok: false, error: 'blocked' };
  let u;
  try { u = new URL(url); } catch (e) { return { ok: false, error: 'blocked' }; }
  if (u.protocol !== 'https:') return { ok: false, error: 'blocked' };
  if (!hostAllowed(u.hostname)) return { ok: false, error: 'blocked' };
  try {
    const tab = await chrome.tabs.create({ url: u.toString(), active: true });
    return { ok: true, tabId: tab ? tab.id : null };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

const ALLOWED_EXT_PAGES = ['popup/popup.html', 'privacy.html'];

async function openExtensionPage(page) {
  const clean = String(page || '').replace(/^\/+/, '');
  const parts = clean.split('#');
  const file = parts[0];
  const hash = parts[1];
  if (ALLOWED_EXT_PAGES.indexOf(file) === -1) return { ok: false, error: 'blocked' };
  const url = chrome.runtime.getURL(file) + (hash ? '#' + hash : '');
  try {
    const tab = await chrome.tabs.create({ url, active: true });
    return { ok: true, tabId: tab ? tab.id : null };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      const type = msg && msg.type;
      if (type === 'GET_RATES') sendResponse(await getRates(false));
      else if (type === 'REFRESH_RATES') sendResponse(await getRates(true));
      else if (type === 'VERIFY_LICENSE') sendResponse(await verifyLicense(msg.key));
      else if (type === 'OPEN_TAB') sendResponse(await openTab(msg.url));
      else if (type === 'OPEN_EXT_PAGE') sendResponse(await openExtensionPage(msg.page));
      else sendResponse({ ok: false, error: 'unknown_message' });
    } catch (e) {
      sendResponse({ ok: false, error: String((e && e.message) || e) });
    }
  })();
  return true; // keep the channel open for the async response
});
