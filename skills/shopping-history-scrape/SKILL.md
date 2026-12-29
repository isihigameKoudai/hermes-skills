---
name: shopping-history-scrape
description: Scrape Amazon/Rakuten/Yodobashi order history for budgeting.
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [finance, scraping, puppeteer, amazon, rakuten, yodobashi, japan]
    related_skills: [expense-analysis]
---

# Shopping Order-History Scraper (Amazon / Rakuten / Yodobashi)

## When to Use
When the user wants item-level shopping history ("何を買ったか" category breakdown) for a household-budget review. Complements `expense-analysis` (which analyzes the credit-card CSV) by supplying the per-item data the card statement cannot.

All three sites require login and have NO official personal CSV export (Amazon removed it 2023-03). So the pattern is always: **launch a visible browser on the user's Mac, let the USER log in manually (we never see credentials), then scrape with the persisted session.**

## Prerequisites (run on user's Mac, device="user")

```bash
mkdir ~/amazon-scrape && cd ~/amazon-scrape && npm init -y && npm i puppeteer
npx puppeteer browsers install chrome   # npm 11 blocks the postinstall download
```

Use a persistent `userDataDir` (e.g. `~/amazon-scrape/profile`) so logins survive across launches. Run in background with `notify=true`; the user logs in while we poll.

## Core login-window pattern

1. Launch headed (`headless:false`) with a `userDataDir`.
2. `goto` the order-history URL; logged-out users get bounced to the site's login page.
3. Poll ~every 4s: logged in = NOT on `/login` path AND no `input[type="password"]`.
4. On login, scrape and **write to a file immediately** (a crash mid-session can lose the cookies).

## Per-store facts (the hard-won bits)

| | Amazon.co.jp | Rakuten | Yodobashi |
|---|---|---|---|
| Order-history URL | `gp/your-account/order-history` | `order.my.rakuten.co.jp/purchase-history/order-list` | `order.yodobashi.com/yc/orderhistory/index.html` |
| Year filter | `?timeFilter=year-2026` (NOT `orderFilter` — silently ignored) | `?order_year=2026` | set `#selectedPeriod`=1 then click `#js_i_search` |
| Order card selector | `.order-card` (NOT `.order`) | text; parse by `注文番号：` | text; parse by `注文番号：` |
| Pagination | link with text `次へ` | `もっと見る` / `次へ` | click `#js_i_page_next_action`, wait 4-5s |
| Browser | bundled Chrome OK | bundled Chrome OK | **must use Brave binary** (Chrome-for-Testing → `ERR_HTTP2_PROTOCOL_ERROR`) |
| Prices in list? | yes (`合計` ¥) | yes (`N 円`) | **no** — cross-ref the credit-card CSV for amounts |

## Pitfalls

- **npm 11 `allowScripts`** blocks puppeteer's postinstall (Chromium download). Run `npx puppeteer browsers install chrome`.
- **Yodobashi anti-bot**: bundled Chrome-for-Testing is refused at HTTP/2. Use `executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'` + `--disable-blink-features=AutomationControlled`.
- **Yodobashi filter**: clicking the wrong `検索` (the order-number search) throws a validation error and reloads the form. The period search is `<a id="js_i_search">` which POSTs `form#js_i_search_form`; wrap the click in `waitForNavigation`.
- **Yodobashi pagination**: `次のページ` is `<a href="javascript:void(0)">` wrapping `<span id="js_i_page_next_action">`. Click the span, wait 4-5s, and detect progression by the FIRST order number changing. Do NOT hammer (a runaway loop that re-clicks the same page gets the session invalidated → user must re-login).
- **Amazon login detection**: do NOT test "homepage loads" — Amazon.jp's homepage loads logged-out without redirecting to `/ap/`. Test the `/ap/` path + account-menu text instead.
- **Half-width katakana**: merchant/item names come half-width (`ｻﾝｽﾏｲﾙ`), full-width, and space variants — normalize before grouping (see `expense-analysis`).
- **Privacy**: login cookies persist in the `userDataDir`. Always offer `rm -rf ~/amazon-scrape` afterward.

Full working scrapers live in `scripts/` (amazon.js, rakuten.js, yodobashi.js). Copy to the Mac, adjust `userDataDir`, run.