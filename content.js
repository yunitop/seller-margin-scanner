/* SellerMargin Pro — content script
 * - Detects product pages on Shopee (VN/SG/TW/TH/MY/PH), Lazada VN, Amazon US/JP, Coupang KR
 * - Parses price + title (+ currency) from JSON-LD or site DOM selectors
 * - Floating minimal white widget (Shadow DOM): live margin / ROI / break-even ROAS, 6-currency FX,
 *   1-click sourcing candidate save, reverse-search jump, Pro license state
 */
(function () {
  'use strict';
  if (window.top !== window) return;
  if (window.__sellerMarginContentLoaded) return;
  window.__sellerMarginContentLoaded = true;

  const T = globalThis.SellerMarginCore;
  const I18N = globalThis.SellerMarginI18N;
  const Store = globalThis.SellerMarginStore;
  const CFG = globalThis.SMS_CONFIG || {};
  if (!T || !I18N || !Store) return;

  const site = T.detectSite(location.href);
  if (!site.supported) return;

  const FREE_LIMIT = CFG.FREE_CANDIDATE_LIMIT || 5;

  const PLATFORM_LABEL_KEY = {
    shopee: 'platShopee', lazada: 'platLazada', amazon: 'platAmazon', coupang: 'platCoupang', custom: 'platCustom'
  };

  const state = {
    site,
    product: null,
    settings: T.createDefaultSettings(),
    fx: T.defaultFx(),
    candidates: [],
    license: null,
    pro: false,
    calc: null,
    priceTouched: false,
    keywordTouched: false,
    ui: { collapsed: false, closed: false, revOpen: false },
    lastHref: location.href,
    mounted: false,
    retryTimer: null,
    retryLeft: 0,
    toastTimer: null,
    saveTimer: null
  };

  let host = null;
  let shadow = null;
  const el = {};

  /* ------------------------------------------------------------------ */
  /* Site DOM adapters                                                   */
  /* ------------------------------------------------------------------ */

  const PRICE_SELECTORS = {
    shopee: ['.pqTWkA', '[class*="pqTWkA"]', '.IZPeQz', '[class*="product-price"]', '[class*="price-current"]'],
    lazada: ['.pdp-price', '.pdp-price_type_normal', '#module_product_price_1 .pdp-price', '[class*="pdp-price"]'],
    amazon: [
      '#corePrice_feature_div .a-price .a-offscreen',
      '#corePriceDisplay_desktop_feature_div .a-price .a-offscreen',
      '#priceblock_ourprice', '#priceblock_dealprice', '.a-price .a-offscreen',
      '#price_inside_buybox', '#tp_price_block_total_price_ww .a-offscreen'
    ],
    coupang: ['.price-value', '.total-price strong', '[class*="price-value"]', '.prod-price .price-value', '.price-amount']
  };

  const TITLE_SELECTORS = {
    shopee: ['h1', '[class*="product-briefing"] h1'],
    lazada: ['h1.pdp-mod-product-badge-title', '.pdp-mod-product-badge-title', 'h1'],
    amazon: ['#productTitle', '#title span'],
    coupang: ['h2.prod-buy-header__title', '.prod-buy-header__title', 'h1.product-title', 'h1']
  };

  function cleanText(s) {
    return String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function readJsonLdProduct() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    let name = '';
    let priceRaw = null;
    let cur = null;
    for (const sc of scripts) {
      let data;
      try { data = JSON.parse(sc.textContent || ''); } catch (e) { continue; }
      const nodes = [];
      (function push(n) {
        if (!n) return;
        if (Array.isArray(n)) { n.forEach(push); return; }
        if (typeof n !== 'object') return;
        if (n['@graph']) push(n['@graph']);
        nodes.push(n);
      })(data);
      for (const n of nodes) {
        const type = n['@type'];
        const isProd = type === 'Product' || (Array.isArray(type) && type.indexOf('Product') !== -1);
        if (!isProd) continue;
        if (!name && typeof n.name === 'string') name = n.name;
        const offers = Array.isArray(n.offers) ? n.offers[0] : n.offers;
        if (priceRaw == null && offers && typeof offers === 'object') {
          if (offers.price != null) priceRaw = offers.price;
          else if (offers.lowPrice != null) priceRaw = offers.lowPrice;
          if (offers.priceCurrency) cur = offers.priceCurrency;
        }
      }
    }
    if (priceRaw == null && !name) return null;
    return { name, priceRaw, cur };
  }

  function readPriceFromDom() {
    const sels = PRICE_SELECTORS[site.platform] || [];
    for (const sel of sels) {
      let nodes;
      try { nodes = document.querySelectorAll(sel); } catch (e) { continue; }
      for (let i = 0; i < nodes.length && i < 4; i++) {
        const node = nodes[i];
        const txt = cleanText(node.textContent || '') || cleanText(node.getAttribute('content') || '') || cleanText(node.getAttribute('data-price') || '');
        if (!txt) continue;
        const parsed = T.parsePrice(txt, site.currency);
        if (parsed && parsed.amount > 0) return parsed;
      }
    }
    const metaSels = ['meta[property="product:price:amount"]', 'meta[property="og:price:amount"]', 'meta[itemprop="price"]'];
    for (const sel of metaSels) {
      const m = document.querySelector(sel);
      if (!m) continue;
      const txt = cleanText(m.getAttribute('content') || '');
      const cur = m.getAttribute('content') ? null : null;
      const parsed = T.parsePrice(txt + ' ' + site.currency, (m.getAttribute('data-currency') || site.currency));
      if (parsed && parsed.amount > 0) { if (cur) parsed.currency = cur; return parsed; }
    }
    const ip = document.querySelector('[itemprop="price"]');
    if (ip) {
      const txt = cleanText(ip.getAttribute('content') || ip.textContent || '') + ' ' + (ip.getAttribute('content') ? '' : site.currency);
      const parsed = T.parsePrice(txt, site.currency);
      if (parsed && parsed.amount > 0) return parsed;
    }
    return null;
  }

  function readTitleFromDom() {
    const sels = TITLE_SELECTORS[site.platform] || [];
    for (const sel of sels) {
      let nodes;
      try { nodes = document.querySelectorAll(sel); } catch (e) { continue; }
      for (let i = 0; i < nodes.length && i < 3; i++) {
        const txt = cleanText(nodes[i].textContent || '');
        if (txt.length >= 2) return txt;
      }
    }
    const og = document.querySelector('meta[property="og:title"]');
    if (og) {
      const t = cleanText(og.getAttribute('content') || '');
      if (t.length >= 2) return t;
    }
    const dt = cleanText(document.title || '');
    if (dt) return dt.split(/\s+[|\-–:]\s+/)[0].trim();
    return '';
  }

  function isProductPage() {
    let path = '';
    try { path = new URL(location.href).pathname; } catch (e) { return false; }
    switch (site.platform) {
      case 'shopee':
        return /\/product\//.test(path) || /-i\.\d+\.\d+/.test(path);
      case 'lazada':
        return /\/products?\//.test(path) || /-i\d+\.(?:html|shtml)/i.test(path);
      case 'amazon':
        return /\/(?:dp|gp\/product)\//.test(path);
      case 'coupang':
        return /\/vp\/products\//.test(path) || /\/products\//.test(path);
      default:
        return false;
    }
  }

  function parseProduct() {
    const ld = readJsonLdProduct();
    let priceInfo = null;
    if (ld && ld.priceRaw != null) {
      priceInfo = T.parsePrice(String(ld.priceRaw) + ' ' + (ld.cur || site.currency), site.currency);
    }
    if (!priceInfo) priceInfo = readPriceFromDom();
    const domTitle = readTitleFromDom();
    const title = domTitle || (ld && ld.name) || '';
    let currency = site.currency;
    if (priceInfo && priceInfo.currency && T.CURRENCIES.indexOf(priceInfo.currency) !== -1) currency = priceInfo.currency;
    return {
      title: title.slice(0, 300),
      price: priceInfo && priceInfo.amount > 0 ? priceInfo.amount : null,
      currency,
      platform: site.platform,
      market: site.market,
      siteLabel: site.label,
      url: location.href
    };
  }

  /* ------------------------------------------------------------------ */
  /* Widget CSS (adopted constructable stylesheet, immune to page CSP)   */
  /* ------------------------------------------------------------------ */

  const WIDGET_CSS = `
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
.smp-root { position: relative; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Pretendard", "Noto Sans KR", "Noto Sans", "Hiragino Sans", "Microsoft JhengHei", Roboto, Arial, sans-serif; font-size: 12px; line-height: 1.4; color: #0f172a; text-align: left; }
.smp-card { width: 344px; max-width: calc(100vw - 24px); background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden; box-shadow: 0 14px 36px rgba(15,23,42,.18), 0 2px 6px rgba(15,23,42,.08); }
.smp-card[hidden] { display: none; }
.smp-card.collapsed .smp-body { display: none; }
.smp-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 10px 9px 12px; border-bottom: 1px solid #eef0f4; background: linear-gradient(180deg, #ffffff, #f8fafc); }
.smp-brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.smp-logo { flex: none; width: 26px; height: 26px; border-radius: 8px; background: linear-gradient(135deg, #059669, #0f172a); color: #fff; font: 800 10px/26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; text-align: center; letter-spacing: .02em; }
.smp-brand-txt { min-width: 0; }
.smp-brand-txt b { display: block; font-size: 12.5px; font-weight: 800; letter-spacing: -.01em; color: #0f172a; white-space: nowrap; }
.smp-brand-txt small { display: block; font-size: 10px; font-weight: 600; color: #059669; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 170px; }
.smp-head-actions { display: flex; align-items: center; gap: 2px; flex: none; }
.smp-pro-pill { background: linear-gradient(135deg, #f59e0b, #d97706); color: #fff; font-size: 8.5px; font-weight: 800; letter-spacing: .08em; padding: 2px 6px; border-radius: 999px; margin-right: 2px; }
.smp-ic { width: 24px; height: 24px; border: 0; background: transparent; border-radius: 7px; color: #64748b; cursor: pointer; font: 700 15px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
.smp-ic:hover { background: #eef2f7; color: #0f172a; }
.smp-body { padding: 10px 12px 12px; max-height: calc(100vh - 96px); overflow-y: auto; }
.smp-title { font-weight: 700; font-size: 12.5px; letter-spacing: -.01em; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 7px; }
.smp-price-row { display: grid; grid-template-columns: 78px 1fr; gap: 6px; }
.smp-price-row select { height: 32px; border: 1px solid #e5e7eb; border-radius: 9px; padding: 0 6px; font-family: inherit; font-size: 11.5px; font-weight: 700; color: #0f172a; background: #fff; outline: none; }
.smp-price-row input { width: 100%; height: 32px; border: 1px solid #e5e7eb; border-radius: 9px; padding: 0 8px; font-family: inherit; font-size: 15px; font-weight: 800; color: #0f172a; background: #fff; outline: none; font-variant-numeric: tabular-nums; }
.smp-price-row input:focus, .smp-price-row select:focus, .smp-field input:focus, .smp-rev input:focus { border-color: #059669; box-shadow: 0 0 0 2px rgba(5,150,105,.14); }
.smp-price-note { margin-top: 4px; font-size: 10px; font-weight: 600; color: #b45309; background: #fffbeb; border: 1px solid #fde68a; border-radius: 7px; padding: 3px 6px; }
.smp-grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 8px; }
.smp-grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-top: 6px; }
.smp-field { display: block; min-width: 0; }
.smp-field span { display: block; font-size: 9.5px; font-weight: 700; color: #6b7280; letter-spacing: .01em; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.smp-field input { width: 100%; height: 28px; border: 1px solid #e5e7eb; border-radius: 8px; padding: 0 6px; font-family: inherit; font-size: 12px; font-weight: 700; color: #0f172a; background: #fff; outline: none; font-variant-numeric: tabular-nums; }
.smp-result { background: #f8fafc; border: 1px solid #eef0f4; border-radius: 11px; padding: 8px 10px; margin-top: 9px; }
.smp-rline { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 1px 0; }
.smp-rline span { color: #64748b; font-size: 10.5px; font-weight: 600; }
.smp-rline b { font-size: 15px; font-weight: 800; letter-spacing: -.02em; color: #0f172a; white-space: nowrap; font-variant-numeric: tabular-nums; }
.smp-rline b.pos, .smp-rrow b.pos { color: #059669; }
.smp-rline b.neg, .smp-rrow b.neg { color: #dc2626; }
.smp-rrow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-top: 6px; padding-top: 6px; border-top: 1px dashed #e2e8f0; }
.smp-rrow > div { min-width: 0; }
.smp-rrow span { display: block; font-size: 9.5px; font-weight: 600; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.smp-rrow b { display: block; font-size: 12.5px; font-weight: 800; letter-spacing: -.01em; color: #0f172a; white-space: nowrap; font-variant-numeric: tabular-nums; }
.smp-fx-head { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; margin-top: 9px; }
.smp-fx-head > span:first-child { font-size: 10px; font-weight: 800; color: #374151; letter-spacing: .01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.smp-fx-src { font-size: 8.5px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 150px; }
.smp-fx-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-top: 5px; }
.smp-fx-chip { background: #f8fafc; border: 1px solid #eef0f4; border-radius: 8px; padding: 3px 6px; min-width: 0; }
.smp-fx-chip span { display: block; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 8.5px; font-weight: 600; letter-spacing: .06em; color: #94a3b8; }
.smp-fx-chip b { display: block; font-size: 10.5px; font-weight: 800; letter-spacing: -.02em; color: #1f2937; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.smp-actions { display: flex; gap: 6px; margin-top: 10px; }
.smp-btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 31px; padding: 0 10px; border-radius: 9px; border: 1px solid #e5e7eb; background: #fff; color: #111827; font-family: inherit; font-size: 11.5px; font-weight: 700; cursor: pointer; white-space: nowrap; flex: 1; }
.smp-btn:hover { background: #f8fafc; }
.smp-btn.primary { background: #059669; color: #fff; border-color: #059669; }
.smp-btn.primary:hover { background: #047857; }
.smp-actions2 { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 7px; }
.smp-link { border: 0; background: none; color: #059669; cursor: pointer; font-family: inherit; font-size: 10.5px; font-weight: 700; padding: 0; }
.smp-link:hover { text-decoration: underline; }
.smp-count { font-size: 10px; font-weight: 600; color: #94a3b8; white-space: nowrap; }
.smp-rev { margin-top: 8px; padding-top: 8px; border-top: 1px dashed #e5e7eb; }
.smp-rev input { width: 100%; height: 28px; border: 1px solid #e5e7eb; border-radius: 8px; padding: 0 7px; font-family: inherit; font-size: 11.5px; font-weight: 600; color: #0f172a; background: #fff; outline: none; margin-top: 3px; }
.smp-rev-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px; margin-top: 6px; }
.smp-revbtn { display: flex; align-items: center; justify-content: space-between; height: 28px; padding: 0 8px; border-radius: 8px; border: 1px solid #e5e7eb; background: #fff; color: #111827; font-family: inherit; font-size: 11px; font-weight: 700; cursor: pointer; }
.smp-revbtn:hover { background: #f0fdf4; border-color: #a7f3d0; color: #047857; }
.smp-upsell { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 8px; padding: 5px 8px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; font-size: 9.5px; font-weight: 600; color: #92400e; }
.smp-upsell[hidden] { display: none; }
.smp-upsell button { border: 0; background: none; color: #b45309; font-family: inherit; font-size: 9.5px; font-weight: 800; cursor: pointer; padding: 0; white-space: nowrap; text-decoration: underline; }
.smp-toast { margin-top: 8px; padding: 5px 8px; border-radius: 8px; font-size: 10.5px; font-weight: 700; text-align: center; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
.smp-toast[hidden] { display: none; }
.smp-toast.warn { background: #fffbeb; color: #92400e; border-color: #fde68a; }
.smp-reopen { display: flex; align-items: center; gap: 7px; border: 1px solid #e5e7eb; background: #fff; color: #0f172a; border-radius: 999px; padding: 7px 12px 7px 8px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans KR", "Hiragino Sans", Roboto, Arial, sans-serif; font-size: 11.5px; font-weight: 800; cursor: pointer; box-shadow: 0 8px 24px rgba(15,23,42,.16); }
.smp-reopen[hidden] { display: none; }
.smp-reopen .smp-logo { width: 22px; height: 22px; line-height: 22px; font-size: 9px; border-radius: 7px; }
`;

  /* ------------------------------------------------------------------ */
  /* Widget template + mount                                             */
  /* ------------------------------------------------------------------ */

  const TEMPLATE = `
<div class="smp-root">
  <div class="smp-card" data-el="card" role="dialog" aria-label="SellerMargin Pro">
    <div class="smp-head">
      <div class="smp-brand">
        <span class="smp-logo">SM</span>
        <div class="smp-brand-txt">
          <b>SellerMargin Pro</b>
          <small data-el="badge"></small>
        </div>
      </div>
      <div class="smp-head-actions">
        <span class="smp-pro-pill" data-el="pro-pill" hidden>PRO</span>
        <button class="smp-ic" data-el="collapse-btn" type="button" data-i18n-title="collapse">–</button>
        <button class="smp-ic" data-el="close-btn" type="button" data-i18n-title="close">×</button>
      </div>
    </div>
    <div class="smp-body" data-el="body">
      <div class="smp-title" data-el="product-title"></div>
      <div class="smp-price-row">
        <select data-el="currency" data-i18n-title="currency"></select>
        <input data-el="price" type="number" step="any" min="0" inputmode="decimal" placeholder="0" data-i18n-title="price">
      </div>
      <div class="smp-price-note" data-el="price-note" hidden></div>
      <div class="smp-grid3">
        <label class="smp-field"><span data-i18n="wCogs"></span><input data-el="cogs" type="number" step="any" min="0" inputmode="decimal" placeholder="0"></label>
        <label class="smp-field"><span data-i18n="wFee"></span><input data-el="fee" type="number" step="0.1" min="0" max="100" inputmode="decimal" placeholder="0"></label>
        <label class="smp-field"><span data-i18n="wShip"></span><input data-el="shipping" type="number" step="any" min="0" inputmode="decimal" placeholder="0"></label>
      </div>
      <div class="smp-grid2">
        <label class="smp-field"><span data-i18n="wAd"></span><input data-el="ad" type="number" step="0.1" min="0" max="100" inputmode="decimal" placeholder="0"></label>
        <label class="smp-field"><span data-i18n="wTax"></span><input data-el="tax" type="number" step="0.1" min="0" max="100" inputmode="decimal" placeholder="0"></label>
      </div>
      <div class="smp-result">
        <div class="smp-rline"><span data-i18n="netProfit"></span><b data-el="net-profit">—</b></div>
        <div class="smp-rrow">
          <div><span data-i18n="netMargin"></span><b data-el="net-margin">—</b></div>
          <div><span data-i18n="roi"></span><b data-el="roi">—</b></div>
          <div><span data-i18n="breakEvenRoas"></span><b data-el="be-roas">—</b></div>
        </div>
      </div>
      <div class="smp-fx-head">
        <span data-i18n="convertedTitle"></span>
        <span class="smp-fx-src" data-el="fx-src"></span>
      </div>
      <div class="smp-fx-grid">
        <div class="smp-fx-chip" data-el="fx-USD"><span>USD</span><b>—</b></div>
        <div class="smp-fx-chip" data-el="fx-KRW"><span>KRW</span><b>—</b></div>
        <div class="smp-fx-chip" data-el="fx-VND"><span>VND</span><b>—</b></div>
        <div class="smp-fx-chip" data-el="fx-TWD"><span>TWD</span><b>—</b></div>
        <div class="smp-fx-chip" data-el="fx-SGD"><span>SGD</span><b>—</b></div>
        <div class="smp-fx-chip" data-el="fx-JPY"><span>JPY</span><b>—</b></div>
      </div>
      <div class="smp-actions">
        <button class="smp-btn primary" data-el="save-btn" type="button" data-i18n="widgetSave"></button>
        <button class="smp-btn" data-el="reverse-btn" type="button" data-i18n="widgetReverse"></button>
      </div>
      <div class="smp-actions2">
        <button class="smp-link" data-el="open-calc" type="button"><span data-i18n="widgetOpenCalc"></span> ↗</button>
        <span class="smp-count" data-el="saved-count"></span>
      </div>
      <div class="smp-rev" data-el="rev-panel" hidden>
        <label class="smp-field"><span data-i18n="keyword"></span><input data-el="keyword" type="text" data-i18n-ph="keywordPh"></label>
        <div class="smp-rev-grid">
          <button class="smp-revbtn" type="button" data-cmp="aliexpress"><span data-i18n="revAliexpress"></span><span>↗</span></button>
          <button class="smp-revbtn" type="button" data-cmp="amazon"><span data-i18n="revAmazon"></span><span>↗</span></button>
          <button class="smp-revbtn" type="button" data-cmp="shopee"><span data-i18n="revShopee"></span><span>↗</span></button>
          <button class="smp-revbtn" type="button" data-cmp="coupang"><span data-i18n="revCoupang"></span><span>↗</span></button>
        </div>
      </div>
      <div class="smp-upsell" data-el="upsell" hidden>
        <span data-i18n="widgetLockedHint"></span>
        <button type="button" data-el="upsell-btn" data-i18n="widgetUpsellLink"></button>
      </div>
      <div class="smp-toast" data-el="toast" hidden></div>
    </div>
  </div>
  <button class="smp-reopen" data-el="reopen-btn" type="button" hidden><span class="smp-logo">SM</span><span data-i18n="reopen"></span></button>
</div>`;

  function mountWidget() {
    if (state.mounted) return;
    host = document.createElement('div');
    host.id = 'seller-margin-pro-root';
    host.style.cssText = 'all: initial; position: fixed; top: 16px; right: 16px; z-index: 2147483646;';
    shadow = host.attachShadow({ mode: 'open' });
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(WIDGET_CSS);
      shadow.adoptedStyleSheets = [sheet];
    } catch (e) {
      const style = document.createElement('style');
      style.textContent = WIDGET_CSS;
      shadow.appendChild(style);
    }
    const wrap = document.createElement('div');
    wrap.innerHTML = TEMPLATE;
    shadow.appendChild(wrap.firstElementChild);

    const ids = ['card', 'badge', 'pro-pill', 'collapse-btn', 'close-btn', 'product-title', 'currency', 'price', 'price-note',
      'cogs', 'fee', 'shipping', 'ad', 'tax', 'net-profit', 'net-margin', 'roi', 'be-roas', 'fx-src',
      'fx-USD', 'fx-KRW', 'fx-VND', 'fx-TWD', 'fx-SGD', 'fx-JPY',
      'save-btn', 'reverse-btn', 'open-calc', 'saved-count', 'rev-panel', 'keyword', 'upsell', 'upsell-btn', 'toast', 'reopen-btn'];
    for (const id of ids) el[id] = shadow.querySelector('[data-el="' + id + '"]');
    el.fxChips = {};
    for (const c of T.DISPLAY_CURRENCIES) el.fxChips[c] = shadow.querySelector('[data-el="fx-' + c + '"] b');

    // currency select
    el.currency.innerHTML = '';
    for (const c of T.CURRENCIES) {
      const o = document.createElement('option');
      o.value = c;
      o.textContent = c;
      el.currency.appendChild(o);
    }

    bindEvents();
    state.mounted = true;
    (document.body || document.documentElement).appendChild(host);
  }

  function bindEvents() {
    const on = (node, ev, fn) => { if (node) node.addEventListener(ev, fn); };

    on(el.price, 'input', () => {
      state.priceTouched = true;
      updateCalc();
    });
    on(el.currency, 'change', () => { state.priceTouched = true; updateCalc(); });
    for (const key of ['cogs', 'fee', 'shipping', 'ad', 'tax']) {
      on(el[key], 'input', () => {
        updateCalc();
        scheduleSaveSettings();
      });
    }
    on(el['collapse-btn'], 'click', () => {
      state.ui.collapsed = !state.ui.collapsed;
      applyCollapse();
      saveSettingsNow();
    });
    on(el['close-btn'], 'click', () => {
      state.ui.closed = true;
      el.card.hidden = true;
      el['reopen-btn'].hidden = false;
    });
    on(el['reopen-btn'], 'click', () => {
      state.ui.closed = false;
      el.card.hidden = false;
      el['reopen-btn'].hidden = true;
    });
    on(el['save-btn'], 'click', handleSave);
    on(el['reverse-btn'], 'click', () => {
      state.ui.revOpen = !state.ui.revOpen;
      el['rev-panel'].hidden = !state.ui.revOpen;
      if (state.ui.revOpen && !el.keyword.value.trim()) {
        fillKeyword(true);
      }
    });
    on(el.keyword, 'input', () => { state.keywordTouched = true; });
    shadow.querySelectorAll('.smp-revbtn').forEach(btn => {
      btn.addEventListener('click', () => {
        const kw = el.keyword.value.trim() || (state.product && T.extractKeyword(state.product.title)) || '';
        if (!kw) { showToast(t('widgetNeedKeyword'), 'warn'); return; }
        const links = T.buildReverseSearchLinks(kw, { shopeeDomain: shopeeDomain() });
        const found = links.find(l => l.id === btn.getAttribute('data-cmp'));
        if (found) sendBg({ type: 'OPEN_TAB', url: found.url });
      });
    });
    on(el['open-calc'], 'click', () => sendBg({ type: 'OPEN_EXT_PAGE', page: 'popup/popup.html' }));
    on(el['upsell-btn'], 'click', () => sendBg({ type: 'OPEN_EXT_PAGE', page: 'popup/popup.html#pro' }));
  }

  function shopeeDomain() {
    const h = location.hostname.toLowerCase();
    const m = h.match(/(shopee\.[a-z.]+)$/);
    return m ? m[1] : 'shopee.vn';
  }

  function t(key, vars) {
    return I18N.t(state.settings.lang, key, vars);
  }

  function sendBg(msg) {
    try {
      chrome.runtime.sendMessage(msg, () => { void chrome.runtime.lastError; });
    } catch (e) { /* extension context invalidated */ }
  }

  function applyI18n() {
    if (!shadow) return;
    shadow.querySelectorAll('[data-i18n]').forEach(n => {
      n.textContent = t(n.getAttribute('data-i18n'));
    });
    shadow.querySelectorAll('[data-i18n-title]').forEach(n => {
      const v = t(n.getAttribute('data-i18n-title'));
      n.setAttribute('title', v);
      n.setAttribute('aria-label', v);
    });
    shadow.querySelectorAll('[data-i18n-ph]').forEach(n => {
      n.setAttribute('placeholder', t(n.getAttribute('data-i18n-ph')));
    });
    el['collapse-btn'].textContent = state.ui.collapsed ? '+' : '–';
    el['collapse-btn'].setAttribute('title', state.ui.collapsed ? t('expand') : t('collapse'));
    el['collapse-btn'].setAttribute('aria-label', state.ui.collapsed ? t('expand') : t('collapse'));
  }

  function applyCollapse() {
    if (!el.card) return;
    el.card.classList.toggle('collapsed', state.ui.collapsed);
    el['collapse-btn'].textContent = state.ui.collapsed ? '+' : '–';
    el['collapse-btn'].setAttribute('title', state.ui.collapsed ? t('expand') : t('collapse'));
    el['collapse-btn'].setAttribute('aria-label', state.ui.collapsed ? t('expand') : t('collapse'));
  }

  /* ------------------------------------------------------------------ */
  /* Fill inputs / calc / render                                         */
  /* ------------------------------------------------------------------ */

  function fillProduct(product, force) {
    state.product = product;
    el.badge.textContent = product.siteLabel || T.platformLabel(product.platform, product.market);
    const titleEl = el['product-title'];
    titleEl.textContent = product.title || t('noTitle');
    titleEl.setAttribute('title', product.title || '');
    if (force || !state.priceTouched) {
      el.currency.value = product.currency;
      el.price.value = product.price != null ? String(product.price) : '';
    }
    if (product.price == null) {
      el['price-note'].textContent = t('widgetNoPrice');
      el['price-note'].hidden = false;
    } else {
      el['price-note'].hidden = true;
    }
    if (!state.keywordTouched) fillKeyword(true);
  }

  function fillKeyword(force) {
    if (!force && state.keywordTouched) return;
    const title = (state.product && state.product.title) || '';
    el.keyword.value = T.extractKeyword(title);
  }

  function fillSettingsInputs(force) {
    const s = state.settings;
    const setVal = (input, v) => {
      if (!input) return;
      if (!force && shadow.activeElement === input) return;
      input.value = (v == null || v === '' || Number(v) === 0) ? (Number(v) === 0 ? '0' : '') : String(v);
    };
    setVal(el.cogs, s.cogs);
    setVal(el.shipping, s.shipping);
    setVal(el.ad, s.adPct);
    setVal(el.tax, s.taxPct);
    const fee = T.getFeePreset(s, site.platform);
    setVal(el.fee, fee);
    if (el.currency && !state.priceTouched && state.product) el.currency.value = state.product.currency;
  }

  function readInputs() {
    return {
      price: Number(el.price.value),
      currency: el.currency.value,
      cogs: Number(el.cogs.value) || 0,
      shipping: Number(el.shipping.value) || 0,
      platformFeePct: Number(el.fee.value),
      adPct: Number(el.ad.value) || 0,
      taxPct: Number(el.tax.value) || 0
    };
  }

  function fxSourceText() {
    const fx = state.fx;
    const time = fx.updatedAt ? T.formatTime(fx.updatedAt, state.settings.lang) : '';
    if (fx.source === 'live') return t('fxLive') + (time ? ' · ' + t('updated', { time }) : '');
    if (fx.source === 'cache') return t('fxCache') + (time ? ' · ' + t('updated', { time }) : '');
    return t('fxFallback') + ' · ' + t('fxCaptured', { date: fx.capturedAt || T.FALLBACK_CAPTURED_AT });
  }

  function updateCalc() {
    if (!state.mounted) return;
    const input = readInputs();
    const calc = T.calculateMargin(input);
    state.calc = calc;
    const currency = T.CURRENCIES.indexOf(input.currency) !== -1 ? input.currency : 'USD';
    const lang = state.settings.lang;

    if (!calc) {
      el['net-profit'].textContent = '—';
      el['net-profit'].className = '';
      el['net-margin'].textContent = '—';
      el['net-margin'].className = '';
      el.roi.textContent = '—';
      el.roi.className = '';
      el['be-roas'].textContent = '—';
      el['be-roas'].className = '';
      for (const c of T.DISPLAY_CURRENCIES) el.fxChips[c].textContent = '—';
      el['fx-src'].textContent = fxSourceText();
      return;
    }

    const cls = calc.profitable ? 'pos' : 'neg';
    el['net-profit'].textContent = T.formatMoney(calc.netProfit, currency, lang);
    el['net-profit'].className = cls;
    el['net-margin'].textContent = T.formatPercent(calc.netMarginPct);
    el['net-margin'].className = cls;
    el.roi.textContent = T.formatPercent(calc.roiPct);
    el.roi.className = calc.roiPct == null ? '' : cls;
    el['be-roas'].textContent = T.formatRoas(calc.breakEvenRoas);
    el['be-roas'].className = '';

    const rates = state.fx.rates;
    const conv = T.convertProfit(calc.netProfit, currency, rates);
    for (const c of T.DISPLAY_CURRENCIES) {
      el.fxChips[c].textContent = conv[c] == null ? '—' : T.formatMoney(conv[c], c, lang);
    }
    el['fx-src'].textContent = fxSourceText();
  }

  function updateSavedUI() {
    if (!state.mounted) return;
    state.pro = T.isProLicense(state.license);
    el['pro-pill'].hidden = !state.pro;
    const n = state.candidates.length;
    el['saved-count'].textContent = state.pro
      ? t('savedCountPro', { n })
      : t('savedCount', { n, max: FREE_LIMIT });
    el.upsell.hidden = state.pro;
  }

  function showToast(text, kind) {
    if (!el.toast) return;
    el.toast.textContent = text;
    el.toast.className = 'smp-toast' + (kind === 'warn' ? ' warn' : '');
    el.toast.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { if (el.toast) el.toast.hidden = true; }, 2400);
  }

  /* ------------------------------------------------------------------ */
  /* Settings persistence                                                */
  /* ------------------------------------------------------------------ */

  function collectSettingsFromInputs() {
    const s = Object.assign({}, state.settings);
    s.cogs = Math.max(0, Number(el.cogs.value) || 0);
    s.shipping = Math.max(0, Number(el.shipping.value) || 0);
    s.adPct = Math.min(100, Math.max(0, Number(el.ad.value) || 0));
    s.taxPct = Math.min(100, Math.max(0, Number(el.tax.value) || 0));
    const feeRaw = Number(el.fee.value);
    s.platformFees = Object.assign({}, s.platformFees);
    s.platformFees[site.platform] = Number.isFinite(feeRaw) ? Math.min(100, Math.max(0, feeRaw)) : T.PLATFORMS[site.platform].feePct;
    s.lastPlatform = site.platform;
    s.lastCurrency = el.currency.value;
    return s;
  }

  function scheduleSaveSettings() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveSettingsNow, 350);
  }

  function saveSettingsNow() {
    clearTimeout(state.saveTimer);
    if (!state.mounted) return;
    const s = collectSettingsFromInputs();
    s.widgetCollapsed = state.ui.collapsed;
    state.settings = Store.mergeSettings(s);
    try { Store.save('settings', state.settings); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ */
  /* FX                                                                  */
  /* ------------------------------------------------------------------ */

  function requestFx(force) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (fx) => { if (done) return; done = true; resolve(fx); };
      try {
        chrome.runtime.sendMessage({ type: force ? 'REFRESH_RATES' : 'GET_RATES' }, (reply) => {
          void chrome.runtime.lastError;
          finish(Store.normalizeFxReply(reply) || null);
        });
      } catch (e) { finish(null); }
      setTimeout(async () => {
        if (done) return;
        try { finish(await Store.getFxLocal()); } catch (e) { finish(T.defaultFx()); }
      }, 2500);
    });
  }

  async function loadFx() {
    const fx = await requestFx(false);
    if (fx) state.fx = fx;
    updateCalc();
  }

  /* ------------------------------------------------------------------ */
  /* Save candidate                                                      */
  /* ------------------------------------------------------------------ */

  async function handleSave() {
    const price = Number(el.price.value);
    if (!(price > 0)) { showToast(t('widgetNeedPrice'), 'warn'); return; }
    updateCalc();
    if (!state.calc) { showToast(t('widgetNeedPrice'), 'warn'); return; }
    let raw;
    try { raw = await chrome.storage.local.get(['candidates', 'license']); } catch (e) { raw = {}; }
    const list = Array.isArray(raw.candidates) ? raw.candidates : [];
    const pro = T.isProLicense(raw.license);
    const product = {
      platform: site.platform,
      market: site.market,
      title: (state.product && state.product.title) || el['product-title'].textContent || '',
      url: location.href
    };
    const settingsForCand = Object.assign({}, state.settings, { fxRates: state.fx.rates });
    const cand = T.makeCandidate(product, state.calc, settingsForCand);
    const res = T.addCandidate(list, cand, pro, FREE_LIMIT);
    if (!res.ok) {
      showToast(t('widgetFullToast'), 'warn');
      return;
    }
    try { await chrome.storage.local.set({ candidates: res.candidates }); } catch (e) { /* ignore */ }
    state.candidates = res.candidates;
    state.license = raw.license || state.license;
    updateSavedUI();
    showToast(t(res.updated ? 'widgetUpdatedToast' : 'widgetSavedToast'), 'ok');
  }

  /* ------------------------------------------------------------------ */
  /* Lifecycle                                                           */
  /* ------------------------------------------------------------------ */

  function handleProductPage() {
    if (!isProductPage()) {
      if (host) host.style.display = 'none';
      return;
    }
    if (host) host.style.display = '';
    if (!state.mounted) mountWidget();
    applyI18n();
    applyCollapse();
    fillSettingsInputs(!state.product);
    state.ui.closed = false;
    el.card.hidden = false;
    el['reopen-btn'].hidden = true;

    const product = parseProduct();
    const priceChanged = !state.product || state.product.price == null || state.product.title !== product.title;
    if (priceChanged && (product.price != null || !state.priceTouched)) {
      // a newly detected price/title on this page resets manual edit state
      if (!state.product || product.price != null) state.priceTouched = false;
    }
    fillProduct(product, false);
    updateCalc();
    updateSavedUI();
    scheduleRetry(product.price == null || !product.title);
  }

  function scheduleRetry(needed) {
    clearTimeout(state.retryTimer);
    if (!needed) { state.retryLeft = 0; return; }
    state.retryLeft = 14;
    const tick = () => {
      if (state.retryLeft <= 0) return;
      state.retryLeft--;
      if (!isProductPage()) return;
      const product = parseProduct();
      if (product.price != null || product.title) {
        fillProduct(product, false);
        updateCalc();
        scheduleRetry(product.price == null);
      } else {
        state.retryTimer = setTimeout(tick, 900);
      }
    };
    state.retryTimer = setTimeout(tick, 900);
  }

  function watchUrl() {
    setInterval(() => {
      if (location.href === state.lastHref) return;
      state.lastHref = location.href;
      state.priceTouched = false;
      state.keywordTouched = false;
      state.ui.revOpen = false;
      state.product = null;
      if (el['rev-panel']) el['rev-panel'].hidden = true;
      handleProductPage();
    }, 1200);
  }

  function watchMutations() {
    if (typeof MutationObserver === 'undefined') return;
    let pending = false;
    const obs = new MutationObserver(() => {
      if (pending) return;
      pending = true;
      setTimeout(() => {
        pending = false;
        if (!isProductPage()) return;
        if (state.product && state.product.price != null && state.product.title) return;
        const product = parseProduct();
        if (product.price != null || (product.title && !state.product)) {
          fillProduct(product, false);
          updateCalc();
        }
      }, 700);
    });
    try { obs.observe(document.documentElement, { childList: true, subtree: true }); } catch (e) { /* ignore */ }
  }

  function watchStorage() {
    try {
      Store.onChanged((keys, changes) => {
        if (keys.indexOf('settings') !== -1 && changes.settings) {
          const next = Store.mergeSettings(changes.settings.newValue);
          const langChanged = next.lang !== state.settings.lang;
          // keep our own pending field values unless change came from elsewhere
          const local = state.mounted ? collectSettingsFromInputs() : null;
          const external = !local ||
            Math.abs(local.cogs - next.cogs) > 1e-9 || Math.abs(local.shipping - next.shipping) > 1e-9 ||
            Math.abs(local.adPct - next.adPct) > 1e-9 || Math.abs(local.taxPct - next.taxPct) > 1e-9 ||
            Math.abs((local.platformFees[site.platform] || 0) - T.getFeePreset(next, site.platform)) > 1e-9 ||
            next.lang !== state.settings.lang;
          state.settings = next;
          if (langChanged) { applyI18n(); fillKeyword(!state.keywordTouched); }
          if (external && state.mounted) {
            fillSettingsInputs(true);
            updateCalc();
            updateSavedUI();
          }
        }
        if (keys.indexOf('candidates') !== -1) {
          const v = changes.candidates.newValue;
          state.candidates = Array.isArray(v) ? v : [];
          updateSavedUI();
        }
        if (keys.indexOf('license') !== -1) {
          state.license = changes.license.newValue || null;
          updateSavedUI();
        }
        if (keys.indexOf('fxCache') !== -1 && changes.fxCache) {
          state.fx = Store.fxFromCache(changes.fxCache.newValue);
          updateCalc();
        }
      });
    } catch (e) { /* ignore */ }
  }

  function watchMessages() {
    try {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (!msg || msg.type !== 'GET_PRODUCT') return;
        try {
          if (!isProductPage()) { sendResponse({ ok: false }); return; }
          const fresh = parseProduct();
          const product = Object.assign({}, state.product || {}, fresh);
          if (fresh.price != null) product.price = fresh.price;
          if (fresh.title) product.title = fresh.title;
          product.siteLabel = site.label;
          sendResponse({ ok: true, product });
        } catch (e) {
          sendResponse({ ok: false });
        }
      });
    } catch (e) { /* ignore */ }
  }

  async function init() {
    try {
      const raw = await chrome.storage.local.get(['settings', 'candidates', 'license']);
      let settings = raw.settings;
      if (!settings) {
        const def = T.createDefaultSettings();
        try { def.lang = I18N.resolveLang(navigator.language); } catch (e) { /* en */ }
        settings = def;
        try { await chrome.storage.local.set({ settings }); } catch (e) { /* ignore */ }
      }
      state.settings = Store.mergeSettings(settings);
      state.candidates = Array.isArray(raw.candidates) ? raw.candidates : [];
      state.license = raw.license || null;
      state.ui.collapsed = state.settings.widgetCollapsed === true;
    } catch (e) {
      state.settings = T.createDefaultSettings();
    }
    try { state.fx = await Store.getFxLocal(); } catch (e) { state.fx = T.defaultFx(); }

    watchUrl();
    watchMutations();
    watchStorage();
    watchMessages();

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { handleProductPage(); loadFx(); }, { once: true });
    } else {
      handleProductPage();
      loadFx();
    }
  }

  init();
})();
