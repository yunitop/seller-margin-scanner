# SellerMargin Pro — Shopee · Amazon · Coupang · Lazada Margin Scanner

[![GitHub](https://img.shields.io/badge/GitHub-yunitop%2Fseller--margin--scanner-0f172a)](https://github.com/yunitop/seller-margin-scanner)
[![Privacy Policy](https://img.shields.io/badge/privacy-policy-059669)](https://yunitop.github.io/seller-margin-scanner/privacy.html)

A zero-server **Manifest V3 Chrome extension** that shows real seller profit on marketplace product pages.
Open a product on Shopee (VN/SG/TW/TH/MY/PH), Lazada VN, Amazon (US/JP) or Coupang KR — a minimal white floating
widget detects the price, currency and title, then calculates net profit, net margin, ROI, break-even ROAS,
max ad spend and 6-currency conversions in real time.

## Features

- **Auto-detect content script + floating widget** — Shadow DOM widget on the top-right (collapsible / closable),
  reads JSON-LD `Product` data first and falls back to per-site price/title selectors.
- **Margin & ROAS calculator** (widget + popup)
  - Inputs: sale price & currency, COGS, platform fee preset (Shopee 9.5%, Lazada 8.5%, Amazon 15%, Coupang 10.8%,
    editable), shipping/packaging, ad spend (%), VAT/payment fee (%).
  - Outputs: net profit / unit, net margin (%), ROI (%), break-even ROAS, break-even ad spend, max ad spend (%),
    full cost breakdown.
  - Multi-currency conversion: **USD · KRW · VND · TWD · SGD · JPY** using a free FX API (`open.er-api.com` with
    jsDelivr mirror) + 12-hour local cache + bundled offline fallback snapshot.
- **1-click sourcing candidates** — save a product from the widget or popup (free: up to 5, Pro: unlimited),
  remove items, click to revisit the product page.
- **CSV export (Pro)** — UTF-8 BOM, CRLF, Excel-friendly (Korean/Vietnamese/Chinese/Japanese safe) with all cost,
  margin, ROAS and converted-profit columns.
- **Reverse-search jump** — open a comparison search on AliExpress / Amazon / Shopee / Coupang using the product title
  (keyword auto-cleaned of promo noise in 5 languages, editable).
- **Pro license UI** — Gumroad license verification (`POST https://api.gumroad.com/v2/licenses/verify`), stored
  locally, deactivatable per device.
- **5-language UI** — English · 한국어 · Tiếng Việt · 繁體中文 (台灣/香港) · 日本語, switchable at any time.
- **Minimal permissions** — `storage`, `activeTab` + host permissions only for FX/Gumroad APIs and the content-script
  matches for the 10 marketplaces. No `tabs`, no `<all_urls>`, no remote code.

## Install (unpacked, for development)

1. Open `chrome://extensions` → enable **Developer mode**.
2. Click **Load unpacked** → select this `seller-margin-scanner/` folder.
3. Visit a product page on one of the supported marketplaces.
4. Click the toolbar icon to open the popup, or use the floating widget on the page.

## Project structure

```
seller-margin-scanner/
├── manifest.json          MV3 manifest (permissions: storage, activeTab)
├── config.js              Gumroad product id / URL, free candidate limit
├── background.js          MV3 service worker — FX fetch + cache, Gumroad verify, tab opening allowlist
├── content.js             Auto-detect + parse product + floating Shadow DOM widget
├── lib/
│   ├── core.js            Pure logic: site detect, price parse, margin/ROAS, FX, CSV, keyword, links (UMD)
│   ├── i18n.js            5-language UI strings (UMD)
│   └── store.js           chrome.storage.local helpers
├── popup/                 popup.html / popup.css / popup.js
├── icons/                 icon16.png · icon48.png · icon128.png
├── privacy.html           Chrome Web Store privacy policy
├── STORE_LISTING.md       Store listing copy, permission justifications, asset checklist
├── tools/make_icons.py    Regenerates the PNG icons (Pillow)
├── tests/
│   ├── unit.test.mjs      Node test runner — parsing, math, FX, CSV, i18n, manifest
│   ├── e2e.mjs            Playwright + Chrome for Testing --load-extension verification
│   └── fixtures/          Mock Shopee / Lazada / Amazon / Coupang product pages
└── package.json
```

## Formula reference (`lib/core.js → calculateMargin`)

```
platformFee = price × platformFeePct / 100
adCost      = price × adPct / 100
taxFee      = price × taxPct / 100
totalCosts  = cogs + shipping + platformFee + adCost + taxFee
netProfit   = price − totalCosts
netMargin%  = netProfit ÷ price × 100
ROI%        = netProfit ÷ totalCosts × 100
breakEvenAdSpend = price − cogs − shipping − platformFee − taxFee
breakEvenROAS    = price ÷ breakEvenAdSpend   (— when breakEvenAdSpend ≤ 0)
maxAdPct         = breakEvenAdSpend ÷ price × 100
```

Currency conversion uses USD-based rates: `amount ÷ rate[from] × rate[to]`.

## Testing

```bash
# unit tests (Node 20+)
node --test tests/unit.test.mjs

# E2E: loads the unpacked extension into Chrome for Testing with Playwright,
# verifies the popup, shopee/lazada/amazon/coupang mock DOM widgets,
# save limits, Pro unlock + CSV export, 5-language switch, console errors = 0.
node tests/e2e.mjs
```

In this workspace the Node binary lives at `/workspace/.tools/node-v20.18.1-linux-x64/bin/node` and Chrome for
Testing at `/workspace/.tools/chrome/chrome-linux64/chrome` (with `LD_LIBRARY_PATH=/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/usr/lib64`).

## Publishing checklist

1. Create the Gumroad product and set `GUMROAD_PRODUCT_ID` (or keep permalink `seller-margin-pro`) in `config.js`.
2. Privacy policy URL (already hosted via GitHub Pages): `https://yunitop.github.io/seller-margin-scanner/privacy.html` — paste it into the Chrome Web Store privacy tab.
3. Build the ZIP (`tools/build_zip.py` → `downloads/seller-margin-scanner-v1.0.0.zip`).
4. Upload the 1280×800 PNG screenshots from `downloads/seller-margin-scanner-*.png`.
5. Use the copy and permission justifications in `STORE_LISTING.md`.

## Privacy

See [privacy.html](privacy.html) (hosted: https://yunitop.github.io/seller-margin-scanner/privacy.html). All user data stays in `chrome.storage.local`; no developer server, no analytics,
no ads, no tracking. Network requests: FX rates (`open.er-api.com`, `cdn.jsdelivr.net`), optional Gumroad license
verification, and the links the user clicks.
