# SellerMargin Pro — Chrome Web Store 등록 패키지

> 상품명: **SellerMargin Pro — Shopee · Amazon · Coupang · Lazada Margin Scanner**
> 버전: 1.0.0 · 카테고리: Productivity → Tools (보조: Shopping)
> 제출 ZIP: `downloads/seller-margin-scanner-v1.0.0.zip`
> 개인정보 처리방침: `privacy.html` — 공개 URL: **https://yunitop.github.io/seller-margin-scanner/privacy.html** (GitHub Pages, HTTP 200 확인), 확장프로그램 내 `chrome-extension://<id>/privacy.html`
> GitHub: https://github.com/yunitop/seller-margin-scanner (public)

---

## 1. Short description (132자 이내)

```
Real-time net profit, margin, ROI, break-even ROAS & FX for Shopee, Lazada, Amazon, Coupang sellers. 5 languages.
```
(116자)

## 2. Title (75자 이내)

```
SellerMargin Pro — Shopee · Amazon · Coupang · Lazada Margin Scanner
```
(67자)

## 3. Detailed description (Chrome Web Store 본문)

```
SellerMargin Pro is a zero-server Chrome extension that shows your real net profit on Shopee, Lazada, Amazon and
Coupang product pages — instantly, in a minimal white floating widget.

■ See true profit before you source or list
Open any product page on shopee.vn / .sg / .tw / .co.th / .com.my / .ph, lazada.vn, amazon.com, amazon.co.jp or
coupang.com. SellerMargin Pro automatically reads the sale price, currency and product title, then calculates:

• Net profit per unit
• Net margin (%)
• ROI (%) — net profit ÷ total cost
• Break-even ROAS — the ROAS needed to cover COGS, platform fee, shipping, VAT/payment fee
• Max ad spend (%) and full cost breakdown
• Net profit converted into USD · KRW · VND · TWD · SGD · JPY (free live FX rates + offline fallback cache)

■ Built for how sellers actually work
• Platform fee presets — Shopee 9.5%, Lazada 8.5%, Amazon 15%, Coupang 10.8% — all editable
• Inputs for COGS, shipping/packaging, ad spend (%) and VAT/payment fee (%)
• Settings are remembered between products and shared by the widget and popup
• Collapse or close the widget at any time; reopen with one click

■ One-click sourcing workflow
• Save any product as a sourcing candidate from the widget or popup (free plan: up to 5 saved candidates)
• Reverse-search jump: use the product name to compare on AliExpress, Amazon, Shopee and Coupang in a new tab
• Export your sourcing list to CSV (UTF-8 BOM — opens cleanly in Excel with Korean, Vietnamese, Chinese and Japanese)

■ 5 languages, full UI
English · 한국어 · Tiếng Việt · 繁體中文 (台灣/香港) · 日本語 — switch language anytime in the popup.

■ Free & Pro
• Free: full margin/ROAS calculator, live FX, widget, reverse search, up to 5 saved sourcing candidates
• Pro (Gumroad license key): unlimited saved candidates + CSV export. Activate in the popup with your license key.
  Pro is verified with Gumroad's official license API; you can deactivate on any device.

■ Privacy first — zero server cost, zero tracking
No account, no analytics, no ads, no developer server. Your inputs, saved candidates and settings stay in your
browser's local storage. The only network calls are exchange-rate lookups, a Gumroad license check when you
activate Pro, and the links you click. Read the full policy: privacy.html

■ Permissions used
• storage — save calculator defaults, sourcing candidates, FX cache and license state locally
• activeTab — read the current product page when you open the popup
• Content scripts on the 10 supported marketplaces — read the displayed product title & price to show the widget
• open.er-api.com / cdn.jsdelivr.net — free exchange rates; api.gumroad.com — optional Pro license verification
```

## 4. Single purpose statement

```
SellerMargin Pro calculates seller net profit, margin, ROI and break-even ROAS for products viewed on supported
marketplaces, converts the result into major currencies, and lets the seller save sourcing candidates and open
comparison searches.
```

## 5. Permission justifications (개인정보 보호 및 보안 탭)

| Permission | Justification to paste |
| --- | --- |
| `storage` | Stores the user's calculator defaults, saved sourcing candidates, cached exchange rates and optional Pro license record locally in chrome.storage.local. No data leaves the browser. |
| `activeTab` | When the user clicks the extension popup, it reads the active tab so it can show the detected product from the product page. |
| Host permission `https://open.er-api.com/*` | Fetches free public USD exchange rates to convert net profit into USD, KRW, VND, TWD, SGD and JPY. |
| Host permission `https://cdn.jsdelivr.net/*` | Fallback exchange-rate mirror (currency-api) when the primary rate endpoint is unreachable. |
| Host permission `https://api.gumroad.com/*` | Verifies the user's Gumroad license key when they choose to activate Pro. |
| Content scripts (10 marketplaces) | Reads the product title and displayed price on the product page the user is viewing and displays the floating margin widget. Data is processed locally and never transmitted. |

## 6. Privacy practices answers (개인정보 보호 탭)

- **Does the extension collect or use personal or sensitive user data?** No (only local storage of user-entered data; license key + buyer email are transmitted to Gumroad only when the user activates Pro — declare “Authentication information” only if the console requires it; the license key is not stored on any developer server).
- **Data usage / sale**: No sale to third parties; no use for creditworthiness or lending; no use unrelated to single purpose.
- **Remote code**: **No** — all JavaScript is bundled in the package; no eval, no remote scripts.
- **Privacy policy URL**: `https://yunitop.github.io/seller-margin-scanner/privacy.html` (live, HTTP 200).

## 7. Assets checklist

| Asset | Path | Status |
| --- | --- | --- |
| Icon 16×16 | `seller-margin-scanner/icons/icon16.png` | ✅ |
| Icon 48×48 | `seller-margin-scanner/icons/icon48.png` | ✅ |
| Icon 128×128 | `seller-margin-scanner/icons/icon128.png` | ✅ |
| Store icon / listing image 128×128 | 위 icon128 사용 | ✅ |
| Screenshot 1 — Popup (margin calculator + FX + candidates) | `downloads/seller-margin-scanner-popup.png` | ✅ 1280×800 업로드 |
| Screenshot 2 — Shopee VN product page with floating widget | `downloads/seller-margin-scanner-widget-shopee.png` | ✅ 1280×800 |
| Screenshot 3 — Coupang KR product page with floating widget | `downloads/seller-margin-scanner-widget-coupang.png` | ✅ 1280×800 |
| Screenshot 4 — Amazon US product page with floating widget | `downloads/seller-margin-scanner-widget-amazon.png` | ✅ 1280×800 |
| Privacy policy | `seller-margin-scanner/privacy.html` | ✅ |
| Submission ZIP | `downloads/seller-margin-scanner-v1.0.0.zip` | ✅ |

> Chrome Web Store 스크린샷 규격: 1280×800 또는 640×400 PNG/JPEG. 스토어에는 최대 5장 등록 가능.

## 8. Pricing & license setup

- **Free**: everything except CSV export; sourcing candidates capped at 5.
- **Pro**: unlimited candidates + CSV export. Sold via **Gumroad** (`GUMROAD_URL` in `config.js`).
- Before publishing: create the Gumroad product and paste its `product_id` into `config.js → GUMROAD_PRODUCT_ID`
  (or confirm the permalink `seller-margin-pro`). Verification endpoint: `POST https://api.gumroad.com/v2/licenses/verify`.
- Chrome Web Store 개인정보 처리방침 URL: `https://yunitop.github.io/seller-margin-scanner/privacy.html`

## 9. Review notes (심사 참고)

- The extension does not require login or an account.
- FX API (`open.er-api.com`) is free and keyless; offline fallback rates are bundled in `lib/core.js`.
- Pro verification can be tested with any Gumroad license key for the configured product; deactivation removes the local record.
- No remote code, no eval, no inline scripts.

## 10. Search keywords / tags

`Shopee, Lazada, Amazon, Coupang, seller, margin calculator, profit calculator, ROAS, break-even ROAS, dropship,
sourcing, e-commerce, Vietnam seller, Indonesia seller, Taiwan seller, Japan seller, 쇼피, 쿠팡, 아마존, 마진 계산기,
lợi nhuận Shopee, 蝦皮 利潤計算, せどり 利益計算, 利益率 計算`

## 11. Version history

- **1.0.0 (2026-12-21)** — Initial release: auto-detect widget on 10 marketplaces, margin/ROI/break-even ROAS
  calculator, 6-currency conversion with live FX + offline cache, 1-click sourcing candidates (free 5, Pro unlimited +
  CSV), reverse-search jump, Gumroad Pro license UI, 5-language UI (EN/KO/VI/ZH-TW/JA).
