/* SellerMargin Pro — popup UI script */
(function () {
  'use strict';

  const T = globalThis.SellerMarginCore;
  const I18N = globalThis.SellerMarginI18N;
  const Store = globalThis.SellerMarginStore;
  const CFG = globalThis.SMS_CONFIG || {};
  const FREE_LIMIT = CFG.FREE_CANDIDATE_LIMIT || 5;

  const PLATFORM_KEY = {
    shopee: 'platShopee', lazada: 'platLazada', amazon: 'platAmazon', coupang: 'platCoupang', custom: 'platCustom'
  };

  const state = {
    settings: T.createDefaultSettings(),
    candidates: [],
    license: null,
    pro: false,
    fx: T.defaultFx(),
    product: null,
    calc: null,
    lang: 'en',
    keywordTouched: false,
    saveTimer: null,
    fxTempTimer: null,
    fxTempText: null
  };

  const dom = {};
  const IDS = [
    'langSelect', 'detectedCard', 'detectedBadge', 'detectedNone', 'detectedBody', 'detTitle', 'detectedFrom', 'detPrice',
    'calcTitle', 'calcPrice', 'calcCurrency', 'calcPlatform', 'calcFee', 'resetFee', 'calcCogs', 'calcShipping', 'calcAd', 'calcTax',
    'resNet', 'resMargin', 'resRoi', 'resBeRoas', 'bdPlatform', 'bdAd', 'bdTax', 'bdMaxAd', 'bdTotal',
    'fxSrc', 'fxGrid', 'fxTime', 'refreshRates', 'planBadge',
    'savedCount', 'saveCurrent', 'exportCsv', 'csvLock', 'candToast', 'savedList', 'noCandidates',
    'keyword', 'kwReset', 'proPlanPill', 'proStatus', 'proStatusTitle', 'proStatusSub', 'proForm', 'licenseKey',
    'verifyLicense', 'licenseMsg', 'getPro', 'proActiveBox', 'proActiveMsg', 'deactivate', 'ver', 'proCard'
  ];

  function $(id) { return document.getElementById(id); }
  function t(key, vars) { return I18N.t(state.lang, key, vars); }
  function numOrZero(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

  function sendBg(msg, cb) {
    try {
      chrome.runtime.sendMessage(msg, (reply) => {
        const err = chrome.runtime.lastError;
        if (cb) cb(err ? null : reply);
      });
    } catch (e) {
      if (cb) cb(null);
    }
  }

  /* ------------------------------------------------------------------ */
  /* i18n + selects                                                      */
  /* ------------------------------------------------------------------ */

  function applyI18n() {
    document.documentElement.lang = I18N.HTML_LANG[state.lang] || 'en';
    document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-ph]').forEach(n => { n.setAttribute('placeholder', t(n.getAttribute('data-i18n-ph'))); });
    document.querySelectorAll('[data-i18n-title]').forEach(n => {
      const v = t(n.getAttribute('data-i18n-title'));
      n.setAttribute('title', v);
      n.setAttribute('aria-label', v);
    });
    dom.langSelect.setAttribute('aria-label', t('langLabel'));
    dom.langSelect.value = state.lang;
    // platform option labels
    for (const id of T.PLATFORM_IDS) {
      const opt = dom.calcPlatform.querySelector('option[value="' + id + '"]');
      if (opt) opt.textContent = t(PLATFORM_KEY[id]);
    }
    dom.ver.textContent = t('version', { version: (CFG.VERSION || '1.0.0') });
    dom.getPro.setAttribute('href', CFG.GUMROAD_URL || 'https://goodpicklab.gumroad.com/l/seller-margin-pro');
    renderDetectedView();
    renderFxSource();
    renderCalc();
    renderCandidates();
    renderPro();
  }

  function buildSelects() {
    dom.langSelect.innerHTML = '';
    for (const l of I18N.LANGS) {
      const o = document.createElement('option');
      o.value = l;
      o.textContent = I18N.LANG_LABELS[l];
      dom.langSelect.appendChild(o);
    }
    dom.calcCurrency.innerHTML = '';
    for (const c of T.CURRENCIES) {
      const o = document.createElement('option');
      o.value = c;
      o.textContent = c;
      dom.calcCurrency.appendChild(o);
    }
    dom.calcPlatform.innerHTML = '';
    for (const id of T.PLATFORM_IDS) {
      const o = document.createElement('option');
      o.value = id;
      o.textContent = id;
      dom.calcPlatform.appendChild(o);
    }
  }

  /* ------------------------------------------------------------------ */
  /* FX                                                                  */
  /* ------------------------------------------------------------------ */

  function fxSourceText() {
    const fx = state.fx;
    if (fx.source === 'live') return t('fxLive');
    if (fx.source === 'cache') return t('fxCache');
    return t('fxFallback');
  }

  function fxTimeText() {
    if (state.fxTempText) return state.fxTempText;
    const fx = state.fx;
    if (fx.source === 'fallback') return t('fxCaptured', { date: fx.capturedAt || T.FALLBACK_CAPTURED_AT });
    if (fx.updatedAt) return t('updated', { time: T.formatTime(fx.updatedAt, state.lang) });
    return '';
  }

  function renderFxSource() {
    dom.fxSrc.textContent = fxSourceText();
    dom.fxTime.textContent = fxTimeText();
  }

  function loadFx(force) {
    sendBg({ type: force ? 'REFRESH_RATES' : 'GET_RATES' }, (reply) => {
      const fx = Store.normalizeFxReply(reply);
      if (!fx) return;
      if (force && reply && reply.error === 'network') setFxTemp(t('fxError'));
      else if (force) setFxTemp(t('fxRefreshed'));
      state.fx = fx;
      renderFxSource();
      renderCalc();
      if (force) { clearTimeout(state.fxTempTimer); state.fxTempTimer = setTimeout(() => { state.fxTempText = null; renderFxSource(); }, 2600); }
    });
  }

  function setFxTemp(text) {
    state.fxTempText = text;
    dom.fxTime.textContent = text;
  }

  /* ------------------------------------------------------------------ */
  /* Detection                                                           */
  /* ------------------------------------------------------------------ */

  function renderDetectedView() {
    if (!dom.detectedBadge) return;
    const product = state.product;
    if (!product) {
      dom.detectedBadge.hidden = true;
      dom.detectedNone.hidden = false;
      dom.detectedBody.hidden = true;
      return;
    }
    const siteLabel = product.siteLabel || T.platformLabel(product.platform, product.market);
    dom.detectedBadge.hidden = false;
    dom.detectedBadge.textContent = siteLabel;
    dom.detectedNone.hidden = true;
    dom.detectedBody.hidden = false;
    dom.detTitle.textContent = product.title || t('noTitle');
    dom.detTitle.setAttribute('title', product.title || '');
    dom.detectedFrom.textContent = t('detectedOn', { site: siteLabel });
    dom.detPrice.textContent = product.price != null ? T.formatMoney(product.price, product.currency, state.lang) : '—';
  }

  function applyDetected(product) {
    state.product = product;
    renderDetectedView();

    dom.calcTitle.value = product.title || '';
    dom.calcPlatform.value = T.PLATFORMS[product.platform] ? product.platform : 'custom';
    dom.calcCurrency.value = product.currency;
    dom.calcFee.value = String(T.getFeePreset(state.settings, dom.calcPlatform.value));
    dom.calcPrice.value = product.price != null ? String(product.price) : '';
    if (!state.keywordTouched) dom.keyword.value = T.extractKeyword(product.title || '');
    renderCalc();
  }

  function showNoDetection() {
    state.product = null;
    renderDetectedView();
  }

  function askTab(tabId) {
    return new Promise((resolve) => {
      try {
        chrome.tabs.sendMessage(tabId, { type: 'GET_PRODUCT' }, (resp) => {
          void chrome.runtime.lastError;
          resolve(resp && resp.ok && resp.product ? resp.product : null);
        });
      } catch (e) { resolve(null); }
    });
  }

  async function detectFromTabs() {
    let tabs = [];
    try { tabs = await chrome.tabs.query({}); } catch (e) { tabs = []; }
    const active = tabs.filter(x => x.active);
    const ordered = active.concat(tabs.filter(x => !x.active));
    for (const tab of ordered) {
      if (tab.id == null) continue;
      const product = await askTab(tab.id);
      if (product) { applyDetected(product); return; }
    }
    showNoDetection();
  }

  /* ------------------------------------------------------------------ */
  /* Calculator                                                          */
  /* ------------------------------------------------------------------ */

  function readCalcInput() {
    return {
      price: Number(dom.calcPrice.value),
      currency: dom.calcCurrency.value,
      cogs: numOrZero(dom.calcCogs.value),
      shipping: numOrZero(dom.calcShipping.value),
      platformFeePct: Number(dom.calcFee.value),
      adPct: numOrZero(dom.calcAd.value),
      taxPct: numOrZero(dom.calcTax.value)
    };
  }

  function renderCalc() {
    if (!dom.resNet) return;
    const input = readCalcInput();
    const calc = T.calculateMargin(input);
    state.calc = calc;
    const currency = T.CURRENCIES.indexOf(input.currency) !== -1 ? input.currency : 'USD';
    const lang = state.lang;

    if (!calc) {
      dom.resNet.textContent = '—'; dom.resNet.className = '';
      dom.resMargin.textContent = '—'; dom.resMargin.className = '';
      dom.resRoi.textContent = '—'; dom.resRoi.className = '';
      dom.resBeRoas.textContent = '—';
      dom.bdPlatform.textContent = '—'; dom.bdAd.textContent = '—'; dom.bdTax.textContent = '—';
      dom.bdMaxAd.textContent = '—'; dom.bdTotal.textContent = '—';
      dom.fxGrid.querySelectorAll('.fx-chip b').forEach(b => { b.textContent = '—'; });
      return;
    }

    const cls = calc.profitable ? 'pos' : 'neg';
    dom.resNet.textContent = T.formatMoney(calc.netProfit, currency, lang);
    dom.resNet.className = cls;
    dom.resMargin.textContent = T.formatPercent(calc.netMarginPct);
    dom.resMargin.className = cls;
    dom.resRoi.textContent = T.formatPercent(calc.roiPct);
    dom.resRoi.className = calc.roiPct == null ? '' : cls;
    dom.resBeRoas.textContent = T.formatRoas(calc.breakEvenRoas);
    dom.bdPlatform.textContent = T.formatMoney(calc.platformFee, currency, lang);
    dom.bdAd.textContent = T.formatMoney(calc.adCost, currency, lang);
    dom.bdTax.textContent = T.formatMoney(calc.taxFee, currency, lang);
    dom.bdMaxAd.textContent = T.formatPercent(calc.maxAdPct);
    dom.bdTotal.textContent = T.formatMoney(calc.totalCosts, currency, lang);

    const conv = T.convertProfit(calc.netProfit, currency, state.fx.rates);
    for (const c of T.DISPLAY_CURRENCIES) {
      const b = dom.fxGrid.querySelector('.fx-chip[data-fx="' + c + '"] b');
      if (b) b.textContent = conv[c] == null ? '—' : T.formatMoney(conv[c], c, lang);
    }
  }

  function collectSettings() {
    const s = Object.assign({}, state.settings);
    s.lang = state.lang;
    s.cogs = Math.max(0, numOrZero(dom.calcCogs.value));
    s.shipping = Math.max(0, numOrZero(dom.calcShipping.value));
    s.adPct = Math.min(100, Math.max(0, numOrZero(dom.calcAd.value)));
    s.taxPct = Math.min(100, Math.max(0, numOrZero(dom.calcTax.value)));
    const platform = T.PLATFORMS[dom.calcPlatform.value] ? dom.calcPlatform.value : 'custom';
    const feeRaw = Number(dom.calcFee.value);
    s.platformFees = Object.assign({}, s.platformFees);
    s.platformFees[platform] = Number.isFinite(feeRaw) ? Math.min(100, Math.max(0, feeRaw)) : T.PLATFORMS[platform].feePct;
    s.lastPlatform = platform;
    s.lastCurrency = T.CURRENCIES.indexOf(dom.calcCurrency.value) !== -1 ? dom.calcCurrency.value : s.lastCurrency;
    return Store.mergeSettings(s);
  }

  function saveSettingsNow() {
    clearTimeout(state.saveTimer);
    state.settings = collectSettings();
    try { Store.save('settings', state.settings); } catch (e) { /* ignore */ }
  }

  function scheduleSaveSettings() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveSettingsNow, 300);
  }

  /* ------------------------------------------------------------------ */
  /* Candidates                                                          */
  /* ------------------------------------------------------------------ */

  function showCandToast(text, kind) {
    dom.candToast.textContent = text;
    dom.candToast.className = 'toast' + (kind === 'warn' ? ' warn' : ' ok');
    dom.candToast.hidden = false;
    clearTimeout(showCandToast._timer);
    showCandToast._timer = setTimeout(() => { dom.candToast.hidden = true; }, 3200);
  }

  function renderCandidates() {
    if (!dom.savedList) return;
    state.pro = T.isProLicense(state.license);
    const list = state.candidates;
    dom.savedCount.textContent = state.pro ? t('savedCountPro', { n: list.length }) : t('savedCount', { n: list.length, max: FREE_LIMIT });
    dom.csvLock.hidden = state.pro;
    dom.noCandidates.hidden = list.length > 0;
    dom.savedList.hidden = list.length === 0;
    dom.savedList.textContent = '';
    for (const c of list) {
      const item = document.createElement('div');
      item.className = 'saved-item';
      item.setAttribute('data-id', c.id || '');

      const top = document.createElement('div');
      top.className = 'saved-top';
      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'saved-title';
      titleBtn.textContent = c.title || t('noTitle');
      titleBtn.title = c.url || '';
      titleBtn.addEventListener('click', () => {
        if (c.url) sendBg({ type: 'OPEN_TAB', url: c.url });
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'saved-del';
      del.textContent = t('delete');
      del.setAttribute('aria-label', t('delete'));
      del.addEventListener('click', async () => {
        const next = T.removeCandidate(state.candidates, c.id);
        state.candidates = next;
        try { await chrome.storage.local.set({ candidates: next }); } catch (e) { /* ignore */ }
        renderCandidates();
      });
      top.appendChild(titleBtn);
      top.appendChild(del);
      item.appendChild(top);

      const meta = document.createElement('div');
      meta.className = 'saved-meta';
      const plat = T.PLATFORMS[c.platform] ? T.PLATFORMS[c.platform].name : c.platform;
      const s1 = document.createElement('span');
      s1.textContent = c.market ? plat + ' ' + c.market : plat;
      const s2 = document.createElement('span');
      s2.textContent = T.formatMoney(c.price, c.currency, state.lang);
      const s3 = document.createElement('b');
      s3.className = (c.netProfit != null && c.netProfit > 0) ? 'gain' : 'loss';
      s3.textContent = T.formatMoney(c.netProfit, c.currency, state.lang) + ' · ' + T.formatPercent(c.netMarginPct);
      const s4 = document.createElement('span');
      s4.textContent = T.formatTime(c.savedAt, state.lang);
      meta.appendChild(s1); meta.appendChild(s2); meta.appendChild(s3); meta.appendChild(s4);
      item.appendChild(meta);
      dom.savedList.appendChild(item);
    }
  }

  function handleSaveCandidate() {
    const price = Number(dom.calcPrice.value);
    if (!(price > 0)) { showCandToast(t('invalidPrice'), 'warn'); dom.calcPrice.focus(); return; }
    renderCalc();
    if (!state.calc) { showCandToast(t('invalidPrice'), 'warn'); return; }
    const platform = T.PLATFORMS[dom.calcPlatform.value] ? dom.calcPlatform.value : 'custom';
    const sameAsDetected = state.product && state.product.platform === platform;
    const product = {
      platform,
      market: sameAsDetected ? (state.product.market || '') : '',
      title: dom.calcTitle.value.trim() || t('noTitle'),
      url: sameAsDetected ? (state.product.url || '') : ''
    };
    const settingsForCand = Object.assign({}, state.settings, { fxRates: state.fx.rates });
    const cand = T.makeCandidate(product, state.calc, settingsForCand);
    const res = T.addCandidate(state.candidates, cand, state.pro, FREE_LIMIT);
    if (!res.ok) {
      showCandToast(t('saveFull'), 'warn');
      return;
    }
    state.candidates = res.candidates;
    chrome.storage.local.set({ candidates: res.candidates }).catch(() => {});
    renderCandidates();
    showCandToast(t(res.updated ? 'updatedToast' : 'savedToast'), res.updated ? 'ok' : 'ok');
  }

  function handleExportCsv() {
    if (!state.pro) {
      showCandToast(t('exportLocked'), 'warn');
      dom.proCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!state.candidates.length) {
      showCandToast(t('exportEmpty'), 'warn');
      return;
    }
    const csv = T.buildCsv(state.candidates);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'seller-margin-candidates-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showCandToast(t('exported'), 'ok');
  }

  /* ------------------------------------------------------------------ */
  /* Pro license                                                         */
  /* ------------------------------------------------------------------ */

  function showLicenseMsg(text, kind) {
    dom.licenseMsg.textContent = text;
    dom.licenseMsg.className = 'toast' + (kind === 'ok' ? ' ok' : ' warn');
    dom.licenseMsg.hidden = false;
  }

  function renderPro() {
    const pro = T.isProLicense(state.license);
    state.pro = pro;
    dom.proStatus.className = 'pro-status' + (pro ? ' active' : '');
    dom.proStatusTitle.textContent = pro ? t('proActive') : t('proInactive');
    dom.proStatusSub.textContent = pro ? t('proActiveSub') : t('proInactiveSub');
    dom.proPlanPill.textContent = pro ? t('proBadge') : t('freeBadge');
    dom.proPlanPill.className = 'pill ' + (pro ? 'pro' : 'soft');
    dom.planBadge.hidden = !pro;
    dom.proForm.hidden = pro;
    dom.proActiveBox.hidden = !pro;
    if (pro) {
      const email = state.license.buyerEmail ? ' · ' + state.license.buyerEmail : '';
      dom.proActiveMsg.textContent = t('proActive') + email;
    }
    dom.csvLock.hidden = pro;
  }

  function verifyLicense() {
    const key = dom.licenseKey.value.trim();
    if (key.length < 8) { showLicenseMsg(t('licenseShort'), 'warn'); return; }
    dom.verifyLicense.disabled = true;
    dom.verifyLicense.textContent = t('verifying');
    sendBg({ type: 'VERIFY_LICENSE', key }, (reply) => {
      dom.verifyLicense.disabled = false;
      dom.verifyLicense.textContent = t('verify');
      if (reply && reply.ok) {
        state.license = reply.record;
        dom.licenseKey.value = '';
        dom.licenseMsg.hidden = true;
        renderPro();
        renderCandidates();
        showCandToast(t('licenseActivated'), 'ok');
        return;
      }
      const err = reply && reply.error;
      let msg = t('licenseInvalid');
      if (err === 'too_short') msg = t('licenseShort');
      else if (err === 'network') msg = t('licenseNetwork');
      else if (err === 'refunded') msg = t('licenseRefunded');
      showLicenseMsg(msg, 'warn');
    });
  }

  function deactivateLicense() {
    chrome.storage.local.remove('license').catch(() => {});
    state.license = null;
    renderPro();
    renderCandidates();
    showLicenseMsg(t('licenseDeactivated'), 'ok');
  }

  /* ------------------------------------------------------------------ */
  /* Reverse search                                                      */
  /* ------------------------------------------------------------------ */

  function currentKeyword() {
    const kw = dom.keyword.value.trim();
    if (kw) return kw;
    const src = (state.product && state.product.title) || dom.calcTitle.value || '';
    const auto = T.extractKeyword(src);
    if (auto) dom.keyword.value = auto;
    return auto;
  }

  function shopeeDomainFor() {
    const url = state.product && state.product.url;
    if (url) {
      const m = String(url).toLowerCase().match(/(shopee\.[a-z.]+)\//);
      if (m && /^shopee\.(vn|sg|tw|co\.th|com\.my|ph)$/.test(m[1])) return m[1];
    }
    return 'shopee.vn';
  }

  function openReverseSearch(id) {
    const kw = currentKeyword();
    if (!kw) { showCandToast(t('widgetNeedKeyword'), 'warn'); dom.keyword.focus(); return; }
    const link = T.buildReverseSearchLinks(kw, { shopeeDomain: shopeeDomainFor() }).find(l => l.id === id);
    if (link) sendBg({ type: 'OPEN_TAB', url: link.url });
  }

  /* ------------------------------------------------------------------ */
  /* Events                                                              */
  /* ------------------------------------------------------------------ */

  function bindEvents() {
    dom.langSelect.addEventListener('change', () => {
      state.lang = I18N.normalizeLang(dom.langSelect.value);
      state.settings.lang = state.lang;
      applyI18n();
      saveSettingsNow();
    });

    dom.calcPlatform.addEventListener('change', () => {
      const p = dom.calcPlatform.value;
      dom.calcFee.value = String(T.getFeePreset(state.settings, p));
      renderCalc();
      saveSettingsNow();
    });
    dom.calcCurrency.addEventListener('change', () => { renderCalc(); saveSettingsNow(); });

    for (const node of [dom.calcPrice, dom.calcCogs, dom.calcShipping, dom.calcFee, dom.calcAd, dom.calcTax]) {
      node.addEventListener('input', () => {
        renderCalc();
        if (node !== dom.calcPrice) scheduleSaveSettings();
      });
    }
    dom.calcTitle.addEventListener('input', () => {
      if (!state.keywordTouched) dom.keyword.value = T.extractKeyword(dom.calcTitle.value);
    });
    dom.calcTitle.addEventListener('change', scheduleSaveSettings);

    dom.resetFee.addEventListener('click', () => {
      const p = dom.calcPlatform.value;
      dom.calcFee.value = String(T.PLATFORMS[p] ? T.PLATFORMS[p].feePct : 0);
      renderCalc();
      saveSettingsNow();
    });

    dom.refreshRates.addEventListener('click', () => {
      dom.refreshRates.disabled = true;
      loadFx(true);
      setTimeout(() => { dom.refreshRates.disabled = false; }, 400);
    });

    dom.saveCurrent.addEventListener('click', handleSaveCandidate);
    dom.exportCsv.addEventListener('click', handleExportCsv);

    dom.keyword.addEventListener('input', () => { state.keywordTouched = true; });
    dom.kwReset.addEventListener('click', () => {
      state.keywordTouched = false;
      const src = (state.product && state.product.title) || dom.calcTitle.value || '';
      dom.keyword.value = T.extractKeyword(src);
    });
    document.querySelectorAll('.cmp-btn').forEach(btn => {
      btn.addEventListener('click', () => openReverseSearch(btn.getAttribute('data-cmp')));
    });

    dom.verifyLicense.addEventListener('click', verifyLicense);
    dom.licenseKey.addEventListener('keydown', (e) => { if (e.key === 'Enter') verifyLicense(); });
    dom.deactivate.addEventListener('click', deactivateLicense);

    try {
      Store.onChanged((keys, changes) => {
        if (keys.indexOf('candidates') !== -1) {
          state.candidates = Array.isArray(changes.candidates.newValue) ? changes.candidates.newValue : [];
          renderCandidates();
        }
        if (keys.indexOf('license') !== -1) {
          state.license = changes.license.newValue || null;
          renderPro();
          renderCandidates();
        }
        if (keys.indexOf('fxCache') !== -1 && changes.fxCache) {
          state.fx = Store.fxFromCache(changes.fxCache.newValue);
          renderFxSource();
          renderCalc();
        }
        if (keys.indexOf('settings') !== -1 && changes.settings) {
          const next = Store.mergeSettings(changes.settings.newValue);
          const langChanged = next.lang !== state.lang;
          const feesSame = Math.abs((collectSettings().platformFees[dom.calcPlatform.value] || 0) - T.getFeePreset(next, dom.calcPlatform.value)) < 1e-9;
          const numsSame = Math.abs(numOrZero(dom.calcCogs.value) - next.cogs) < 1e-9 &&
            Math.abs(numOrZero(dom.calcShipping.value) - next.shipping) < 1e-9 &&
            Math.abs(numOrZero(dom.calcAd.value) - next.adPct) < 1e-9 &&
            Math.abs(numOrZero(dom.calcTax.value) - next.taxPct) < 1e-9;
          state.settings = next;
          if (langChanged) { state.lang = next.lang; applyI18n(); }
          // external edits (e.g. from the widget): sync only when fields differ and are not focused
          if (!feesSame && document.activeElement !== dom.calcFee) dom.calcFee.value = String(T.getFeePreset(next, dom.calcPlatform.value));
          if (!numsSame) {
            if (document.activeElement !== dom.calcCogs) dom.calcCogs.value = next.cogs ? String(next.cogs) : '';
            if (document.activeElement !== dom.calcShipping) dom.calcShipping.value = next.shipping ? String(next.shipping) : '';
            if (document.activeElement !== dom.calcAd) dom.calcAd.value = next.adPct ? String(next.adPct) : '';
            if (document.activeElement !== dom.calcTax) dom.calcTax.value = next.taxPct ? String(next.taxPct) : '';
          }
          if (!numsSame || !feesSame) renderCalc();
        }
      });
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ */
  /* Init                                                                */
  /* ------------------------------------------------------------------ */

  async function init() {
    for (const id of IDS) dom[id] = $(id);
    buildSelects();

    try {
      const raw = await chrome.storage.local.get(['settings', 'candidates', 'license']);
      let settings = raw.settings;
      if (!settings) {
        const def = T.createDefaultSettings();
        try { def.lang = I18N.resolveLang(navigator.language); } catch (e) { /* en */ }
        settings = def;
        chrome.storage.local.set({ settings }).catch(() => {});
      }
      state.settings = Store.mergeSettings(settings);
      state.candidates = Array.isArray(raw.candidates) ? raw.candidates : [];
      state.license = raw.license || null;
      state.lang = state.settings.lang;
    } catch (e) {
      state.lang = I18N.resolveLang(navigator.language);
    }
    state.pro = T.isProLicense(state.license);

    // initial field values from settings
    dom.calcPlatform.value = state.settings.lastPlatform;
    dom.calcCurrency.value = state.settings.lastCurrency;
    dom.calcFee.value = String(T.getFeePreset(state.settings, state.settings.lastPlatform));
    dom.calcCogs.value = state.settings.cogs ? String(state.settings.cogs) : '';
    dom.calcShipping.value = state.settings.shipping ? String(state.settings.shipping) : '';
    dom.calcAd.value = state.settings.adPct ? String(state.settings.adPct) : '';
    dom.calcTax.value = state.settings.taxPct ? String(state.settings.taxPct) : '';
    dom.calcPrice.value = '';

    try { state.fx = await Store.getFxLocal(); } catch (e) { state.fx = T.defaultFx(); }

    applyI18n();
    bindEvents();
    renderCalc();
    loadFx(false);
    detectFromTabs();

    // when opened as a full tab with #pro (from the widget's upgrade link), jump to the Pro card
    if (location.hash === '#pro') {
      setTimeout(() => { try { dom.proCard.scrollIntoView({ block: 'center' }); dom.licenseKey.focus(); } catch (e) { /* ignore */ } }, 300);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
