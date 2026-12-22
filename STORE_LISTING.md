# SellerMargin Pro — Chrome Web Store 등록 패키지

> 상품명: **SellerMargin Pro — Shopee · Amazon · Coupang · Lazada Margin Scanner**
> 버전: 1.0.2 · 카테고리: Productivity → Tools (보조: Shopping)
> 제출 ZIP: `downloads/seller-margin-scanner-v1.0.2.zip` (CWS 심사 중 제출본은 1.0.1 — 승인 후 1.0.2로 재제출 예정)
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
Open any product page on a supported marketplace. SellerMargin Pro automatically reads the sale price, currency
and product title, then calculates:

• Net profit per unit
• Net margin (%)
• ROI (%) — net profit ÷ total cost
• Break-even ROAS — the ROAS needed to cover COGS, platform fee, shipping, VAT/payment fee
• Max ad spend (%) and full cost breakdown
• Net profit converted into six major currencies (USD, KRW, VND, TWD, SGD and JPY), with free live exchange
  rates and an offline fallback cache

■ Built for how sellers actually work
• Platform fee presets for each supported marketplace — all editable
• Inputs for COGS, shipping/packaging, ad spend (%) and VAT/payment fee (%)
• Settings are remembered between products and shared by the widget and popup
• Collapse or close the widget at any time; reopen with one click

■ One-click sourcing workflow
• Save any product as a sourcing candidate from the widget or popup (free plan: up to 5 saved candidates)
• Reverse-search jump: open a comparison search for the product name on AliExpress and other marketplaces in
  a new tab
• Export your sourcing list to CSV (UTF-8 BOM — opens cleanly in Excel with non-English text)

■ 5 languages, full UI
The interface is available in English, Korean, Vietnamese, Traditional Chinese and Japanese. Switch language
anytime in the popup.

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
• Content scripts on the supported marketplaces — read the displayed product title and price to show the widget
• Host permissions for the free exchange-rate API and its fallback mirror, plus Gumroad's license API — used only
  to fetch exchange rates and to verify a Pro license when you activate one
```

> Chrome Web Store 게시본과 같은 문구입니다(2,643자). 2026-12-22 키워드 스팸(`Yellow Argon`) 거부 대응으로 도메인·통화·언어·권한
> 도메인을 슬래시/가운뎃점으로 나열하던 부분을 모두 자연스러운 영문 문장으로 바꿨습니다. 제목·요약은 매니페스트(패키지)에서
> 오므로 이번에는 변경하지 않았고, ZIP/코드 변경도 없습니다(버전 1.0.1 그대로).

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
| Submission ZIP | `downloads/seller-margin-scanner-v1.0.2.zip` | ✅ |

> Chrome Web Store 스크린샷 규격: 1280×800 또는 640×400 PNG/JPEG. 스토어에는 최대 5장 등록 가능.

## 8. Pricing & license setup

- **Free**: everything except CSV export; sourcing candidates capped at 5.
- **Pro**: unlimited candidates + CSV export. Sold via **Gumroad** (`GUMROAD_URL` in `config.js`).
- Gumroad product is live at `https://goodpicklab.gumroad.com/l/seller-margin-pro`; `config.js → GUMROAD_PRODUCT_ID` holds its `product_id` (`kq3eA2ori8Fgt7uRmJxEEQ==`). Verification endpoint: `POST https://api.gumroad.com/v2/licenses/verify`.
- Chrome Web Store 개인정보 처리방침 URL: `https://yunitop.github.io/seller-margin-scanner/privacy.html`

## 9. Review notes (심사 참고)

- The extension does not require login or an account.
- FX API (`open.er-api.com`) is free and keyless; offline fallback rates are bundled in `lib/core.js`.
- Pro verification can be tested with any Gumroad license key for the configured product; deactivation removes the local record.
- No remote code, no eval, no inline scripts.

## 10. Search keywords / tags

Chrome 웹 스토어에는 별도 키워드·태그 입력란이 없으며, 스토어 메타데이터에 키워드를 나열하는 것은 키워드 스팸 정책 위반입니다.
(2026-12-22 `Yellow Argon` 거부 사유.) 검색에 쓰일 용어는 제목·요약과 설명문 안의 자연스러운 영문 문장으로만 표현합니다.

## 11. Version history

- **1.0.2 (2026-12-22)** — Gumroad live product `product_id` filled in `config.js` and version bumped for the Gumroad Content ZIP (v1.0.2). No permission or feature change (`activeTab` still removed). CWS submission stays at 1.0.1 while in review; resubmit 1.0.2 after approval.
- **1.0.1 (2026-12-22)** — Removed the unused `activeTab` permission (Chrome Web Store policy: Purple Potassium).
  Store description rewritten to remove keyword/domain lists and use natural sentences (Chrome Web Store policy:
  Yellow Argon — keyword spam). No code or ZIP change (listing text only).

- **1.0.0 (2026-12-21)** — Initial release: auto-detect widget on 10 marketplaces, margin/ROI/break-even ROAS
  calculator, 6-currency conversion with live FX + offline cache, 1-click sourcing candidates (free 5, Pro unlimited +
  CSV), reverse-search jump, Gumroad Pro license UI, 5-language UI (EN/KO/VI/ZH-TW/JA).
