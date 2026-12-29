# Amazon 注文履歴の品目レベル取得（家計・経費分析用）

クレカ明細は `AMAZON.CO.JP` / `Amazon Market Place` としか記録されず、品目がわからない。品目別に棚卸しするときの取得手順。前提（SKILL.md にも有）: 個人向け MCP・消費者の注文API・CSVエクスポートは無い（CSVは2023年3月廃止、法人Amazon Businessのみ残存）。

## 方針: 表示ウィンドウで本人ログイン → ヘッドレスで収集

Amazonはボット検知が強く、まっさらのヘッドレス Chromium は CAPTCHA/ブロックされやすい。**headless:false の表示ウィンドウを開いてユーザー本人にログイン画面だけ操作させ、以降はそのプロフィールを再利用して収集する**のが最も確実で、パスワードをエージェントに渡さずに済む。FDA（フルディスクアクセス）付与も不要。ユーザーの遮る声「ログイン時だけ俺にやらせる」に沿う。

## セットアップ（ユーザーのMac上）

1. `npm install puppeteer` — **npm 11以降は postinstall が allowScripts ポリシーでブロックされ Chromium が落ちない**。明示的に取得: `npx puppeteer browsers install chrome`（これが無いと `puppeteer.launch()` がブラウザを見つけられず失敗）。
2. 起動オプション: `headless:false`, `userDataDir: <固定パス>`（ログインが永続化され2回目以降ログイン不要）, `defaultViewport:null`, `args:['--window-size=1300,900']`。

## ログイン判定（罠あり）

- `amazon.co.jp` のトップページは**ログアウトでも `/ap/` にリダイレクトしない**。`!location.pathname.startsWith('/ap/')` は「ログイン済み」と誤判定する。
- 正しい判定: `#nav-link-accountList` の innerText が「ログイン／サインイン」を含まない＝ログイン済み。
- 手順: 注文履歴へ直接 goto → 未ログインなら `/ap/signin` へ行き、`#nav-link-accountList` が変わるまでポーリング（~25分タイムアウト）。ログイン後 Amazon は return_to へ自動リダイレクトする。

## 期間フィルタ（最重要の罠）

- `?orderFilter=year-2025` は**無視され直近〜3ヶ月しか返らない**。正しいパラメータは **`?timeFilter=year-YYYY`**。
- 年ごとに別々に取得し、`注文番号` で重複排除（orderFilter を間違えると 2025/2026 両方に同じ直近データが入る）。

## DOM セレクタとページネーション

- 注文カードは **`.order-card`**（過去の `.order` は現在ヒットしない）。1ページ約10件。
- ページ送り: `a, button` から `次へ` テキストで検索してクリック。`aria-disabled` / `disabled` は除外。最終ページは「次へ」が消えるか disabled になる。
- 停止条件: ページの注文番号が全て登場済みなら break（無限ループ防止）。

## 抽出・後処理

- 各 `.order-card` の innerText に `注文日` / `合計 ￥X,XXX` / `注文番号` / 商品名（複数可）が入る。商品名はボイラープレート行（`もう一度買う`、`返品期間`、`配送状況を確認`、`商品の返品`、`お届け済み`・`ご注文商品を…` 等の配送状況行）を除外した残り。
- **キャンセル・返品は除外**: `キャンセル済み` / `返品完了` を含む注文は合計が `None`/`￥0` になる。集計前に落とす。

## 検証

- `timeFilter=year-2026` の合計が、クレカ明細の Amazon 計上額（`AMAZON.CO.JP` + `Amazon Market Place` の合算）とほぼ一致することを確認する（数十〜数百円の差は返品・ポイント・ギフトカード分）。一致すれば棚卸しの網羅性が担保できる。
