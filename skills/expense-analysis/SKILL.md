---
name: expense-analysis
description: Analyze credit-card/expense CSVs; budget-improvement report.
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [finance, csv, budgeting, japan, data-analysis]
    related_skills: []
---

# Expense & Household Budget Analysis

## When to Use

When the user hands a credit-card / expense / 家計 CSV (楽天カード, クレカ明細 etc.) and asks to review spending or improve the household budget. Produces a Japanese report with grounded numbers and ¥-impact-ranked recommendations.

The user is a freelancer (photographer + frontend engineer) whose card mixes household AND business spend. Always treat business/personal separation as an explicit output, not an assumption.

## Procedure (do it with Python via execute_code)

1. Read the CSV with `open(path, encoding='utf-8-sig')` — Japanese financial exports carry a UTF-8 BOM; `utf-8` alone raises `KeyError: 'date'` on the first header cell.
2. Parse rows with `csv.reader`. Skip repeated literal header rows (`row[0]=='date'`) and malformed rows; the `amount` column may be quoted with commas — the csv module already handles it.
3. Normalize store names before grouping: half-width katakana → full-width (a `str.translate` table over ｱｲｳ…→アイウ…), collapse whitespace. The same chain appears as half-width, full-width, and space-variant spellings; without normalization the top stores are under-counted and split into many near-duplicate keys.
4. **Detect duplicates first.** Group by `(date, store, amount)`; any count >1 is an export artifact (e.g. one car-dealer charge repeated 7× ≈ ¥100k phantom). Remove the extras, compute the inflation, and report it — otherwise every downstream total is wrong.
5. Categorize with ORDERED keyword rules (specific keyword before general; first match wins — see references/japanese-expense-categories.md for the table). Aggregate by category and by calendar month.
6. Extract recurring subscriptions: group the SaaS/サブスク bucket by store and read the amount distribution; a stable ~monthly amount = 月額. Flag OVERLAP (e.g. Claude + ChatGPT + Hermes + Cursor + Anoma.ly all at once) — that is the single fastest household win.
7. Separate investment/savings (積立・投資: MoneySail, MRCR Mobile Pay, Mercuryo) — these are NOT spending; exclude from the 支出 total and report as savings side. **楽天キャッシュチャージ is NOT investment — it is 税金 (tax paid via Rakuten Cash); add it to the tax total, never the savings side.**
8. Write the report:
   - baseline: gross total, clean total (deduped, investment excluded), full-month monthly average.
   - data-quality caveats FIRST (duplicates, partial months).
   - improvements ranked by ¥/year impact, each with a concrete monthly figure.
   - a 3-bullet すぐできる action list.
   - end by offering one specific follow-up dig (e.g. period-bucketed Amazon breakdown), not just stopping.

The category table for step 5 lives in `references/japanese-expense-categories.md`.

## Pitfalls (domain facts for Japanese household data)

- **Fuel vs utility**: 出光 / ＥＮＥＯＳ / シムラス / アポロステーション are GAS STATIONS (燃料), not 光熱費. 大東ガス = city gas, エネックス = electricity, 水道料金 = water. Mixing them corrupts both the fuel total and the utility total.
- **交通**: 東武鉄道オートチャージ / オートチャージ (¥3000 単位) is a commuter-pass top-up, not a single ride; スマートＥＸ = shinkansen. Count these as recurring commute / travel, not one-off trips.
- **駐車場**: PARK DIRECT / ユアーパーキング = monthly parking RENTAL (固定, recurring); タイムズ駅前 and bare パーキング labels = hourly (時間貸). Keep the two buckets separate or the ¥11,880/月 fixed rent is buried among ¥200 meters. ¥11,880/月 for a 月極 is market rate — do NOT flag it as a cut target.
- **請求書払い** (large, ~1–2 month cyclical, e.g. ¥116,000 / ¥75,800) and **楽天キャッシュ　チャージ** (¥153,120) are BOTH TAX for this user — the former is 地方税 paid by card, the latter is 国民年金-top-up via Rakuten Cash. Classify both under 税金, never 住居費 or 投資・積立; do not propose either as a line to cut. Watch for double-count: 楽天キャッシュ 17,910×2 ≈ 国民年金月払.
- **税金クレカ決済手数料**: paying 地方税/年金 by card adds 決済手数料 (¥275–1,375 each). Recommend 口座振替, or verify the card points exceed the fee, before calling the tax itself an expense.
- **国民年金** (自営: ~¥18,320/月) is national pension — the improvement is 前納 (2-year prepay discount), never "cut it".
- **Freelance mix**: camera gear (ヨドバシ), AI/IDE subscriptions, エックスサーバー/ドメイン, クリプタクト (crypto-tax tool) are likely deductible business costs. Surface the split; the recommendations change if they are.

## Amazon follow-up (棚卸し)

No Amazon MCP or consumer order API exists, and there is no Amazon connector. The user's Amazon notification emails go to **Yahoo** (not their connected Gmail), so Gmail search will not recover order detail. The personal-account **注文履歴レポート CSV export was removed in March 2023** (only Amazon Business keeps it) — do NOT tell the user to look for that menu; it is gone for personal accounts. To itemize Amazon card spend:
- **データのリクエスト（個人情報の開示・データの請求）** under アカウントサービス is the official full archive, but delivery takes days→weeks.
- **Browser scraping** of 注文履歴 gives item-level rows immediately. The full working procedure (headed Puppeteer + a one-time manual login, so the password never reaches the agent) is in `references/amazon-order-scrape.md`. Key trap: the year filter param is `timeFilter=year-YYYY` — `orderFilter=year-YYYY` is silently IGNORED and returns only the last ~3 months, so a two-year scrape silently yields the recent window twice instead of 2025/2026.
- 楽天・ヨドバシも同様に品目別取得できる。手順は `references/rakuten-yodobashi-scrape.md`（楽天は `order_year=YYYY`＋注文番号単位の重複排除、ヨドバシは Chrome for Testing が HTTP/2 でブロックされるため通常ブラウザを `executablePath` で起動）。
- The user has **no Subscribe & Save 定期購入**; their recurring "periodic" purchases (e.g. 玄米定期便) run through BASE, not Amazon, so 定期購入確認 is a dead end.

## User-specific facts

- 請求書払い and 楽天キャッシュチャージ are both 税金. Once reclassified, taxes become the largest category (≈¥1.33M/yr) — do not present them as discretionary spend to cut; only 前納 (pension) and 口座振替 (決済手数料) apply.
- The user's AI-tool consolidation target is **Google AI Plus + Nous Portal** (+ opencode go if needed). When flagging subscription overlap, recommend keeping these and cancelling the others (Claude/Anthropic, ChatGPT, Cursor, Anoma.ly) rather than a blind 'cut to 2'.
