/*!
 * SellerMargin Pro — pure core logic (parsing, margin/ROAS math, FX conversion, CSV, search links)
 * UMD: globalThis.SellerMarginCore in the browser, module.exports in Node.
 * No DOM / chrome APIs here so everything is unit-testable.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SellerMarginCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Constants                                                           */
  /* ------------------------------------------------------------------ */

  const PLATFORMS = {
    shopee: { id: 'shopee', name: 'Shopee', feePct: 9.5 },
    lazada: { id: 'lazada', name: 'Lazada', feePct: 8.5 },
    amazon: { id: 'amazon', name: 'Amazon', feePct: 15 },
    coupang: { id: 'coupang', name: 'Coupang', feePct: 10.8 },
    custom: { id: 'custom', name: 'Custom', feePct: 0 }
  };
  const PLATFORM_IDS = ['shopee', 'lazada', 'amazon', 'coupang', 'custom'];

  const SITES = {
    'shopee.vn': { platform: 'shopee', market: 'VN', currency: 'VND', label: 'Shopee VN' },
    'shopee.sg': { platform: 'shopee', market: 'SG', currency: 'SGD', label: 'Shopee SG' },
    'shopee.tw': { platform: 'shopee', market: 'TW', currency: 'TWD', label: 'Shopee TW' },
    'shopee.co.th': { platform: 'shopee', market: 'TH', currency: 'THB', label: 'Shopee TH' },
    'shopee.com.my': { platform: 'shopee', market: 'MY', currency: 'MYR', label: 'Shopee MY' },
    'shopee.ph': { platform: 'shopee', market: 'PH', currency: 'PHP', label: 'Shopee PH' },
    'lazada.vn': { platform: 'lazada', market: 'VN', currency: 'VND', label: 'Lazada VN' },
    'amazon.com': { platform: 'amazon', market: 'US', currency: 'USD', label: 'Amazon US' },
    'amazon.co.jp': { platform: 'amazon', market: 'JP', currency: 'JPY', label: 'Amazon JP' },
    'coupang.com': { platform: 'coupang', market: 'KR', currency: 'KRW', label: 'Coupang KR' }
  };

  /* currencies used on the supported marketplaces (also accepted as calculator inputs) */
  const CURRENCIES = ['USD', 'KRW', 'VND', 'TWD', 'SGD', 'JPY', 'THB', 'MYR', 'PHP'];
  /* currencies the net profit is converted into */
  const DISPLAY_CURRENCIES = ['USD', 'KRW', 'VND', 'TWD', 'SGD', 'JPY'];
  const ZERO_DECIMAL = { KRW: true, VND: true, JPY: true };

  /* Offline fallback snapshot (open.er-api.com, USD base) — used only when live + cache fail */
  const FALLBACK_RATES = {
    USD: 1, KRW: 1342.236277, VND: 26056.814955, TWD: 33.112752,
    SGD: 1.302168, JPY: 161.649079, THB: 34.239261, MYR: 4.185931, PHP: 64.153012
  };
  const FALLBACK_CAPTURED_AT = '2026-12-21';
  const FX_TTL_MS = 12 * 60 * 60 * 1000;

  const LOCALES = { en: 'en-US', ko: 'ko-KR', vi: 'vi-VN', zh: 'zh-TW', ja: 'ja-JP' };

  const CSV_COLUMNS = [
    'Saved At', 'Platform', 'Market', 'Product', 'URL', 'Price', 'Currency',
    'COGS', 'Shipping/Packaging', 'Platform Fee %', 'Ad %', 'Tax/Payment %',
    'Net Profit', 'Net Margin %', 'ROI %', 'Break-even ROAS',
    'Net Profit USD', 'Net Profit KRW', 'Net Profit VND', 'Net Profit TWD', 'Net Profit SGD', 'Net Profit JPY'
  ];

  /* ------------------------------------------------------------------ */
  /* Site detection                                                      */
  /* ------------------------------------------------------------------ */

  function detectSite(url) {
    if (!url || typeof url !== 'string') return { supported: false };
    let u;
    try { u = new URL(url); } catch (e) { return { supported: false }; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { supported: false };
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    for (const domain of Object.keys(SITES)) {
      if (host === domain || host.endsWith('.' + domain)) {
        return Object.assign({ supported: true, domain, host }, SITES[domain]);
      }
    }
    return { supported: false };
  }

  function platformLabel(platform, market) {
    const p = PLATFORMS[platform];
    const name = p ? p.name : platform;
    return market ? name + ' ' + market : name;
  }

  /* ------------------------------------------------------------------ */
  /* Price parsing                                                       */
  /* ------------------------------------------------------------------ */

  function detectCurrency(text) {
    const t = String(text || '');
    if (/NT\s*\$/i.test(t) || /\bTWD\b/i.test(t)) return 'TWD';
    if (/US\s*\$/i.test(t) || /\bUSD\b/i.test(t)) return 'USD';
    if (/(^|[^A-Za-z])S\s*\$/i.test(t) || /\bSGD\b/i.test(t)) return 'SGD';
    if (/(^|[^A-Za-z])RM(?=\s*\d|\b)/i.test(t) || /\bMYR\b/i.test(t)) return 'MYR';
    if (/₱/.test(t) || /\bPHP\b/i.test(t)) return 'PHP';
    if (/฿/.test(t) || /\bTHB\b/i.test(t)) return 'THB';
    if (/[₫đĐ]/.test(t) || /\bVND\b/i.test(t)) return 'VND';
    if (/[₩원]/.test(t) || /\bKRW\b/i.test(t)) return 'KRW';
    if (/[¥￥円]/.test(t) || /\bJPY\b/i.test(t)) return 'JPY';
    if (/\$/.test(t)) return 'USD';
    return null;
  }

  function stripCurrency(text) {
    return String(text || '')
      .replace(/(US|NT|S|HK)\s*\$/gi, ' ')
      .replace(/(^|[^A-Za-z])RM(?=\s*\d|\b)/gi, '$1 ')
      .replace(/\b(VND|SGD|TWD|THB|MYR|PHP|KRW|JPY|USD)\b/gi, ' ')
      .replace(/[₫đĐ₩₱฿¥￥$원円]/g, ' ');
  }

  /**
   * Turn a numeric token such as "1.250.000", "29,900", "59.99" or "1.234,56"
   * into a number. Zero-decimal currencies treat "." / "," as thousands separators.
   */
  function parseNumericToken(token, currency) {
    if (!token) return null;
    const hasDot = token.indexOf('.') !== -1;
    const hasComma = token.indexOf(',') !== -1;
    let t;
    if (hasDot && hasComma) {
      const lastDot = token.lastIndexOf('.');
      const lastComma = token.lastIndexOf(',');
      if (lastDot > lastComma) t = token.replace(/,/g, '');           // 1,234,567.89
      else t = token.replace(/\./g, '').replace(/,/g, '.');            // 1.234.567,89
    } else if (hasDot || hasComma) {
      const sep = hasDot ? '.' : ',';
      const parts = token.split(sep);
      if (parts.length > 2) {
        t = parts.join('');                                            // 1.250.000
      } else {
        const a = parts[0];
        const b = parts[1];
        const looksThousands = b.length === 3 && a.length >= 1 && a.length <= 3 && a !== '0';
        if (looksThousands) t = a + b;                                 // 1,250 / 29.900
        else t = a + '.' + b;                                          // 19.99 / 12,50
      }
    } else {
      t = token;
    }
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  /**
   * Parse a price out of any marketplace price text.
   * Returns { amount, currency } or null. `hintCurrency` is used when no symbol is present.
   */
  function parsePrice(text, hintCurrency) {
    if (text == null) return null;
    const raw = String(text).replace(/\u00a0|\u202f/g, ' ').trim();
    if (!raw) return null;
    const detected = detectCurrency(raw);
    const currency = detected || (CURRENCIES.indexOf(hintCurrency) !== -1 ? hintCurrency : null);
    let s = stripCurrency(raw);
    s = s.replace(/(\d)\s+(?=\d)/g, '$1');                             // "1 250 000" -> "1250000"
    const m = s.match(/\d[\d.,]*/);
    if (!m) return null;
    let token = m[0].replace(/[.,]+$/, '');
    if (!token) return null;
    const amount = parseNumericToken(token, currency);
    if (amount == null || !(amount > 0)) return null;
    return { amount, currency: currency || null };
  }

  /* ------------------------------------------------------------------ */
  /* Formatting                                                          */
  /* ------------------------------------------------------------------ */

  function roundAmount(amount, currency) {
    if (amount == null || !Number.isFinite(amount)) return null;
    if (ZERO_DECIMAL[currency]) return Math.round(amount);
    return Math.round(amount * 100) / 100;
  }

  function formatAmount(amount, currency, lang, withSymbol) {
    if (amount == null || !Number.isFinite(amount)) return '—';
    const digits = ZERO_DECIMAL[currency] ? 0 : 2;
    const rounded = digits === 0 ? Math.round(amount) : Math.round(amount * 100) / 100;
    const locale = LOCALES[lang] || 'en-US';
    try {
      if (withSymbol === false) {
        return new Intl.NumberFormat(locale, {
          minimumFractionDigits: digits, maximumFractionDigits: digits
        }).format(rounded);
      }
      return new Intl.NumberFormat(locale, {
        style: 'currency', currency, currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: digits, maximumFractionDigits: digits
      }).format(rounded);
    } catch (e) {
      return (currency + ' ').concat(rounded.toFixed(digits));
    }
  }

  function formatMoney(amount, currency, lang) {
    return formatAmount(amount, currency, lang, true);
  }

  function fixed(value, d) {
    const f = Math.pow(10, d);
    const scaled = Number((value * f).toPrecision(12));
    return (Math.round(scaled) / f).toFixed(d);
  }

  function formatPercent(value, digits) {
    if (value == null || !Number.isFinite(value)) return '—';
    const d = digits == null ? 1 : digits;
    return fixed(value, d) + '%';
  }

  function formatRoas(value) {
    if (value == null || !Number.isFinite(value)) return '—';
    return fixed(value, 2) + 'x';
  }

  function formatTime(ts, lang) {
    if (!ts) return '';
    const locale = LOCALES[lang] || 'en-US';
    try {
      return new Intl.DateTimeFormat(locale, {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
      }).format(new Date(ts));
    } catch (e) {
      return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Margin / ROAS math                                                  */
  /* ------------------------------------------------------------------ */

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : (fallback == null ? 0 : fallback);
  }
  function clampPct(v) {
    const n = num(v, 0);
    return Math.min(100, Math.max(0, n));
  }

  /**
   * Seller margin calculator.
   * input: { price, currency, cogs, shipping, platformFeePct, adPct, taxPct }
   *
   *   platformFee = price × platformFeePct
   *   adCost      = price × adPct
   *   taxFee      = price × taxPct
   *   totalCosts  = cogs + shipping + platformFee + adCost + taxFee
   *   netProfit   = price − totalCosts
   *   netMargin%  = netProfit ÷ price × 100
   *   ROI%        = netProfit ÷ totalCosts × 100
   *   break-even ad spend = price − cogs − shipping − platformFee − taxFee  (contribution before ads)
   *   break-even ROAS     = price ÷ break-even ad spend   (null when contribution ≤ 0)
   *   max ad %            = break-even ad spend ÷ price × 100
   */
  function calculateMargin(input) {
    const src = input || {};
    const price = num(src.price, 0);
    if (!(price > 0)) return null;
    const currency = CURRENCIES.indexOf(src.currency) !== -1 ? src.currency : 'USD';
    const cogs = Math.max(0, num(src.cogs, 0));
    const shipping = Math.max(0, num(src.shipping, 0));
    const platformFeePct = clampPct(src.platformFeePct);
    const adPct = clampPct(src.adPct);
    const taxPct = clampPct(src.taxPct);

    const platformFee = price * platformFeePct / 100;
    const adCost = price * adPct / 100;
    const taxFee = price * taxPct / 100;
    const totalCosts = cogs + shipping + platformFee + adCost + taxFee;
    const netProfit = price - totalCosts;
    const netMarginPct = netProfit / price * 100;
    const roiPct = totalCosts > 0 ? netProfit / totalCosts * 100 : null;

    const breakEvenAdSpend = price - cogs - shipping - platformFee - taxFee;
    const breakEvenRoas = breakEvenAdSpend > 0 ? price / breakEvenAdSpend : null;
    const maxAdPct = breakEvenAdSpend > 0 ? breakEvenAdSpend / price * 100 : 0;

    return {
      price, currency, cogs, shipping,
      platformFeePct, adPct, taxPct,
      platformFee, adCost, taxFee,
      totalCosts, netProfit, netMarginPct,
      roiPct, breakEvenRoas,
      breakEvenAdSpend: breakEvenAdSpend > 0 ? breakEvenAdSpend : 0,
      maxAdPct: Math.max(0, maxAdPct),
      profitable: netProfit > 0
    };
  }

  /* ------------------------------------------------------------------ */
  /* FX                                                                  */
  /* ------------------------------------------------------------------ */

  function hasAllRates(rates) {
    if (!rates || typeof rates !== 'object') return false;
    for (const c of CURRENCIES) {
      const v = Number(rates[c]);
      if (!Number.isFinite(v) || v <= 0) return false;
    }
    return true;
  }

  function pickRates(rates) {
    const out = {};
    for (const c of CURRENCIES) out[c] = Number(rates[c]);
    out.USD = 1;
    return out;
  }

  function defaultFx() {
    return {
      base: 'USD', rates: Object.assign({}, FALLBACK_RATES),
      updatedAt: null, source: 'fallback', capturedAt: FALLBACK_CAPTURED_AT
    };
  }

  function fxIsFresh(cache, now) {
    return !!(cache && cache.updatedAt && hasAllRates(cache.rates) &&
      ((now == null ? Date.now() : now) - cache.updatedAt) < FX_TTL_MS);
  }

  function parseErApi(json) {
    if (!json || json.result !== 'success' || !json.rates || !hasAllRates(json.rates)) return null;
    const ts = Number(json.time_last_update_unix) ? Number(json.time_last_update_unix) * 1000 : Date.now();
    return {
      base: 'USD',
      rates: pickRates(json.rates),
      updatedAt: Date.now(),
      rateDate: json.time_last_update_utc || new Date(ts).toISOString(),
      capturedAt: FALLBACK_CAPTURED_AT,
      fetchedAt: Date.now()
    };
  }

  function parseCurrencyApi(json) {
    if (!json || !json.usd || typeof json.usd !== 'object') return null;
    const src = json.usd;
    const rates = {};
    for (const c of CURRENCIES) {
      rates[c] = c === 'USD' ? 1 : Number(src[c.toLowerCase()]);
    }
    if (!hasAllRates(rates)) return null;
    return {
      base: 'USD',
      rates: pickRates(rates),
      updatedAt: Date.now(),
      rateDate: json.date || null,
      capturedAt: FALLBACK_CAPTURED_AT,
      fetchedAt: Date.now()
    };
  }

  function convertCurrency(amount, from, to, rates) {
    if (amount == null || !Number.isFinite(amount)) return null;
    if (!from || !to) return null;
    if (from === to) return amount;
    if (!rates || !Number.isFinite(Number(rates[from])) || !Number.isFinite(Number(rates[to]))) return null;
    return amount / Number(rates[from]) * Number(rates[to]);
  }

  function convertProfit(netProfit, from, rates, targets) {
    const list = targets || DISPLAY_CURRENCIES;
    const out = {};
    for (const c of list) out[c] = convertCurrency(netProfit, from, c, rates);
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Gumroad license response                                            */
  /* ------------------------------------------------------------------ */

  function parseGumroadResponse(json, key) {
    if (json == null) return { verified: false, error: 'network' };
    if (json.success !== true) return { verified: false, error: 'invalid', message: json.message || '' };
    const p = json.purchase || {};
    if (p.refunded) return { verified: false, error: 'refunded' };
    if (p.chargebacked) return { verified: false, error: 'chargebacked' };
    if (p.disputed) return { verified: false, error: 'disputed' };
    return {
      key: String(key || '').trim(),
      verified: true,
      buyerEmail: p.email || '',
      productName: p.product_name || '',
      orderNumber: p.order_number != null ? String(p.order_number) : '',
      verifiedAt: Date.now()
    };
  }

  function isProLicense(license) {
    return !!(license && license.verified === true && license.key);
  }

  /* ------------------------------------------------------------------ */
  /* Sourcing candidates                                                 */
  /* ------------------------------------------------------------------ */

  function generateId() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function makeCandidate(product, calc, settings) {
    const p = product || {};
    const c = calc || {};
    const currency = c.currency || p.currency || 'USD';
    const candidate = {
      id: generateId(),
      savedAt: new Date().toISOString(),
      platform: p.platform || 'custom',
      market: p.market || '',
      title: String(p.title || '').slice(0, 300),
      url: String(p.url || ''),
      price: num(c.price, num(p.price, 0)),
      currency,
      cogs: num(c.cogs, 0),
      shipping: num(c.shipping, 0),
      platformFeePct: num(c.platformFeePct, 0),
      adPct: num(c.adPct, 0),
      taxPct: num(c.taxPct, 0),
      netProfit: c.netProfit == null ? null : c.netProfit,
      netMarginPct: c.netMarginPct == null ? null : c.netMarginPct,
      roiPct: c.roiPct == null ? null : c.roiPct,
      breakEvenRoas: c.breakEvenRoas == null ? null : c.breakEvenRoas,
      conversions: {}
    };
    candidate.conversions = convertProfit(candidate.netProfit, currency, (settings && settings.fxRates) || FALLBACK_RATES);
    return candidate;
  }

  /** Add or update a candidate. Free tier is capped at `limit` (default 5). */
  function addCandidate(list, candidate, isPro, limit) {
    const arr = Array.isArray(list) ? list.slice() : [];
    const max = limit == null ? 5 : limit;
    // de-dupe: same URL + price + currency updates the existing row instead of adding
    let existing = -1;
    if (candidate.url) {
      existing = arr.findIndex(c => c.url === candidate.url && c.currency === candidate.currency && Number(c.price) === Number(candidate.price));
    }
    if (existing >= 0) {
      const merged = Object.assign({}, candidate, { id: arr[existing].id, savedAt: arr[existing].savedAt || candidate.savedAt });
      arr[existing] = merged;
      return { ok: true, updated: true, candidates: arr, candidate: merged };
    }
    if (!isPro && arr.length >= max) return { ok: false, error: 'limit', candidates: arr };
    arr.unshift(candidate);
    return { ok: true, updated: false, candidates: arr, candidate };
  }

  function removeCandidate(list, id) {
    return (Array.isArray(list) ? list : []).filter(c => c.id !== id);
  }

  /* ------------------------------------------------------------------ */
  /* Reverse search keyword & links                                      */
  /* ------------------------------------------------------------------ */

  const PROMO_PATTERNS = [
    /\bfree\s*ship(?:ping)?\b/gi, /\bfreeship\b/gi, /\bflash\s*sale\b/gi, /\bhot\s*sale\b/gi,
    /\bbest\s*seller\b/gi, /\bofficial\s*(?:store|shop)?\b/gi, /\b100%\s*(?:authentic|genuine|original)\b/gi,
    /\bbrand\s*new\b/gi, /\blimited\s*time\b/gi, /\bmega\s*sale\b/gi, /\bvoucher\b/gi, /\bcoupon\b/gi,
    /\bin\s*stock\b/gi,
    /\bmiễn\s*phí\s*ship\b/gi, /\bchính\s*hãng\b/gi, /\bgiảm\s*giá\b/gi, /\bsale\s*sốc\b/gi, /\bbảo\s*hành\b/gi, /\bhàng\s*mới\b/gi,
    /送料無料/g, /公式(?:ショップ|ストア)?/g, /新品/g, /正規品/g, /セール/g, /ポイント(?:還元)?/g, /在庫あり/g,
    /免運(?:費)?/g, /官方(?:旗艦店|店舖)?/g, /現貨/g, /限時特賣/g, /全新/g, /公司貨/g, /快速出貨/g, /超取免運/g,
    /무료\s*배송/g, /공식\s*(?:몰|스토어|판매)?/g, /정품/g, /최저가/g, /특가/g, /당일\s*발송/g
  ];

  function extractKeyword(title) {
    let s = String(title || '');
    // strip bracket-only promo tags like 【Free Shipping】, [Hot Sale], (Freeship)
    s = s.replace(/[【\[]([^】\]]*)[】\]]/g, (m, inner) => {
      const test = inner.trim();
      if (!test) return ' ';
      for (const re of PROMO_PATTERNS) { re.lastIndex = 0; if (re.test(test)) return ' '; }
      return ' ' + test + ' ';
    });
    s = s.replace(/[（(]([^)）]*)[)）]/g, (m, inner) => {
      const test = inner.trim();
      for (const re of PROMO_PATTERNS) { re.lastIndex = 0; if (re.test(test)) return ' '; }
      return m;
    });
    for (const re of PROMO_PATTERNS) { re.lastIndex = 0; s = s.replace(re, ' '); }
    s = s.replace(/[|｜•·]+/g, ' ')
      .replace(/\s+[-–—]\s+(?=\s*$)/, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s\-–—,|]+|[\s\-–—,|]+$/g, '')
      .trim();
    if (s.length > 80) {
      s = s.slice(0, 80);
      const cut = s.lastIndexOf(' ');
      if (cut > 30) s = s.slice(0, cut);
      s = s.trim();
    }
    return s;
  }

  function buildReverseSearchLinks(keyword, opts) {
    const q = encodeURIComponent(String(keyword || '').trim());
    const shopeeDomain = (opts && opts.shopeeDomain) || 'shopee.vn';
    return [
      { id: 'aliexpress', label: 'AliExpress', url: 'https://www.aliexpress.com/wholesale?SearchText=' + q },
      { id: 'amazon', label: 'Amazon', url: 'https://www.amazon.com/s?k=' + q },
      { id: 'shopee', label: 'Shopee', url: 'https://' + shopeeDomain + '/search?keyword=' + q },
      { id: 'coupang', label: 'Coupang', url: 'https://www.coupang.com/np/search?q=' + q }
    ];
  }

  /* ------------------------------------------------------------------ */
  /* CSV (UTF-8 BOM, Excel-friendly)                                     */
  /* ------------------------------------------------------------------ */

  function csvEscape(value) {
    if (value == null) return '';
    let s = String(value);
    // guard against CSV formula injection, but leave plain numbers (e.g. negative profit) untouched
    if (/^[=+\-@]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s) || /^\s|\s$/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function candidateToCsvRow(c) {
    const conv = c.conversions || {};
    const field = (v, k) => (v != null && Number.isFinite(Number(v))) ? Math.round(Number(v) * 100) / 100 : '';
    return [
      c.savedAt || '', c.platform || '', c.market || '', c.title || '', c.url || '',
      field(c.price), c.currency || '',
      field(c.cogs), field(c.shipping), field(c.platformFeePct), field(c.adPct), field(c.taxPct),
      field(c.netProfit), field(c.netMarginPct), field(c.roiPct), field(c.breakEvenRoas),
      field(conv.USD), field(conv.KRW), field(conv.VND), field(conv.TWD), field(conv.SGD), field(conv.JPY)
    ];
  }

  /** Build a CSV string with a UTF-8 BOM so Excel opens Korean/Vietnamese/Chinese/Japanese correctly. */
  function buildCsv(candidates) {
    const rows = (Array.isArray(candidates) ? candidates : []).map(candidateToCsvRow);
    const lines = [CSV_COLUMNS.map(csvEscape).join(',')];
    for (const r of rows) lines.push(r.map(csvEscape).join(','));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  /* ------------------------------------------------------------------ */
  /* Settings                                                            */
  /* ------------------------------------------------------------------ */

  function createDefaultSettings() {
    return {
      lang: 'en',
      platformFees: { shopee: 9.5, lazada: 8.5, amazon: 15, coupang: 10.8, custom: 0 },
      cogs: 0,
      shipping: 0,
      adPct: 0,
      taxPct: 0,
      displayCurrency: 'USD',
      lastPlatform: 'shopee',
      lastCurrency: 'VND',
      widgetCollapsed: false
    };
  }

  function getFeePreset(settings, platformId) {
    const id = PLATFORMS[platformId] ? platformId : 'custom';
    const fees = (settings && settings.platformFees) || {};
    const v = Number(fees[id]);
    if (Number.isFinite(v)) return Math.min(100, Math.max(0, v));
    return PLATFORMS[id].feePct;
  }

  return {
    PLATFORMS, PLATFORM_IDS, SITES, CURRENCIES, DISPLAY_CURRENCIES, ZERO_DECIMAL,
    FALLBACK_RATES, FALLBACK_CAPTURED_AT, FX_TTL_MS, CSV_COLUMNS, LOCALES,
    detectSite, platformLabel,
    detectCurrency, stripCurrency, parseNumericToken, parsePrice,
    roundAmount, formatAmount, formatMoney, formatPercent, formatRoas, formatTime,
    calculateMargin,
    hasAllRates, pickRates, defaultFx, fxIsFresh, parseErApi, parseCurrencyApi,
    convertCurrency, convertProfit,
    parseGumroadResponse, isProLicense,
    generateId, makeCandidate, addCandidate, removeCandidate,
    extractKeyword, buildReverseSearchLinks,
    csvEscape, candidateToCsvRow, buildCsv,
    createDefaultSettings, getFeePreset
  };
});
