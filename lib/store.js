/*!
 * SellerMargin Pro — chrome.storage.local helpers (shared by popup & content script)
 * Requires SellerMarginCore (core.js) and SellerMarginI18N (i18n.js) to be loaded first.
 */
(function (root) {
  'use strict';
  const T = root.SellerMarginCore;
  const I18N = root.SellerMarginI18N;

  const KEYS = ['settings', 'candidates', 'license', 'fxCache'];

  function mergeSettings(saved) {
    const def = T.createDefaultSettings();
    if (!saved || typeof saved !== 'object') return def;
    const out = Object.assign({}, def, saved);
    out.platformFees = Object.assign({}, def.platformFees, saved.platformFees || {});
    if (!I18N || I18N.LANGS.indexOf(out.lang) === -1) out.lang = 'en';
    out.cogs = Math.max(0, Number(out.cogs) || 0);
    out.shipping = Math.max(0, Number(out.shipping) || 0);
    out.adPct = Math.min(100, Math.max(0, Number(out.adPct) || 0));
    out.taxPct = Math.min(100, Math.max(0, Number(out.taxPct) || 0));
    if (T.PLATFORM_IDS.indexOf(out.lastPlatform) === -1) out.lastPlatform = 'shopee';
    if (T.CURRENCIES.indexOf(out.lastCurrency) === -1) out.lastCurrency = 'VND';
    if (T.DISPLAY_CURRENCIES.indexOf(out.displayCurrency) === -1) out.displayCurrency = 'USD';
    out.widgetCollapsed = out.widgetCollapsed === true;
    for (const id of T.PLATFORM_IDS) {
      const v = Number(out.platformFees[id]);
      out.platformFees[id] = Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : T.PLATFORMS[id].feePct;
    }
    return out;
  }

  async function loadState() {
    const raw = await chrome.storage.local.get(KEYS);
    return {
      settings: mergeSettings(raw.settings),
      candidates: Array.isArray(raw.candidates) ? raw.candidates : [],
      license: raw.license || null,
      fxCache: raw.fxCache || null
    };
  }

  function save(key, value) {
    const obj = {};
    obj[key] = value;
    return chrome.storage.local.set(obj);
  }

  /** Local FX view with friendly source: 'live' (fresh) · 'cache' (stale) · 'fallback' (built in). */
  function fxFromCache(cache, now) {
    if (cache && T.hasAllRates(cache.rates)) {
      const fresh = T.fxIsFresh(cache, now == null ? Date.now() : now);
      return {
        base: 'USD',
        rates: T.pickRates(cache.rates),
        updatedAt: cache.updatedAt || null,
        rateDate: cache.rateDate || null,
        source: fresh ? 'live' : 'cache',
        capturedAt: cache.capturedAt || T.FALLBACK_CAPTURED_AT
      };
    }
    const fb = T.defaultFx();
    return { base: 'USD', rates: fb.rates, updatedAt: null, rateDate: null, source: 'fallback', capturedAt: fb.capturedAt || T.FALLBACK_CAPTURED_AT };
  }

  async function getFxLocal() {
    const raw = await chrome.storage.local.get(['fxCache']);
    return fxFromCache(raw.fxCache);
  }

  /** Normalize a rate reply from the background worker; null when unusable. */
  function normalizeFxReply(reply) {
    if (!reply || !T.hasAllRates(reply.rates)) return null;
    const src = reply.source === 'live' ? 'live' : (reply.source === 'cache' ? 'cache' : 'fallback');
    return {
      base: 'USD',
      rates: T.pickRates(reply.rates),
      updatedAt: reply.updatedAt || null,
      rateDate: reply.rateDate || null,
      source: src,
      capturedAt: reply.capturedAt || T.FALLBACK_CAPTURED_AT
    };
  }

  function onChanged(cb) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const hit = Object.keys(changes).filter(k => KEYS.indexOf(k) !== -1);
      if (hit.length) cb(hit, changes);
    });
  }

  root.SellerMarginStore = {
    KEYS, mergeSettings, loadState, save, fxFromCache, getFxLocal, normalizeFxReply, onChanged
  };
  if (typeof module === 'object' && module.exports) module.exports = root.SellerMarginStore;
})(typeof globalThis !== 'undefined' ? globalThis : this);
