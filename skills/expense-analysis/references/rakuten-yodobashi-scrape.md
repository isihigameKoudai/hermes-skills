# 楽天・ヨドバシ 購入履歴の品目別取得

クレカ明細の楽天系・ヨドバシ系を品目別に棚卸しする手順。共通の前提（headed ログイン窓・固定 userDataDir・`npx puppeteer browsers install chrome`・ログイン後に注文番号で検証）は `references/amazon-order-scrape.md` を参照。

## 一般則: Chrome for Testing は一部サイトに TLS/HTTP2 層でブロックされる

`puppeteer` が既定で落とす「Chrome for Testing」は自動化向けビルドで、厳しいサイトは HTTP/2 で弾く（ヨドバシ `order.yodobashi.com` は `ERR_HTTP2_PROTOCOL_ERROR`、`--disable-http2` を足すとタイムアウトに化ける）。**対処はインストール済みの通常ブラウザを `executablePath` で指定**する:

```js
await puppeteer.launch({
  executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', // Chrome/Edge/Brave いずれも可
  headless: false,
  userDataDir: '<別パス>',      // 常用プロフィールを指すと起動中ブラウザとプロフィールロックで衝突する
  args: ['--disable-blink-features=AutomationControlled'],
});
```

Amazon・楽天は Chrome for Testing でも通るが、ヨドバシ級のサイトでは最初から通常バイナリを使う。

## 楽天 `order.my.rakuten.co.jp`

- URL: `https://order.my.rakuten.co.jp/purchase-history/order-list?order_year=YYYY`（年パラメータは Amazon の `timeFilter` とは別名で `order_year=YYYY`）。
- ログイン判定: 未ログインだと SSO で `login.account.rakuten.com` へ飛ぶ → `location.hostname === 'order.my.rakuten.co.jp'` で判定。
- 抽出: ボディ innerText を `注文番号：` で分割し、各ブロックから「注文日：」「ショップ名（注文日：の直前の行）」「金額（`円` の直前の数字行）」「商品名（ボタン行を除いた最長行）」を拾う。
- **重複排除は注文番号単位**: ページ送り（`次へ`/`もっと見る`）は過去分を再 append し得る。`text += …` で「文字数が増えたか」を停止条件にすると常に増えて無限に近づくので、**注文番号の集合で既出判定**する。

## ヨドバシ `order.yodobashi.com`

- URL: `https://order.yodobashi.com/yc/orderhistory/index.html`（未ログインは `/yc/login/` へリダイレクト）。
- ログイン判定: `input[type="password"]` の有無（ログイン後は消える）＋本文に「注文/購入」が含まれるか。
- 上記の通り Chrome for Testing では開けない。通常ブラウザバイナリで起動する事。
- **全件取得には期間フィルタが必須**: ログイン直後は「最近のご注文（3件）」しか表示されない。`#selectedPeriod` の value を JS で「1（全てのご注文）」または年（値 `2026`/`2025`）にセットし、**`#js_i_search`（ご注文時期側の「検索」リンク）を `p.click`＋`waitForNavigation`** で送る。`dispatchEvent('change')` だけでは送信されず（「3件」のまま）、`form.submit()` 直接も「指定されたページが見つかりません」になる。送信後、本文の「X件中」カウントが増えた事を確認してから取出す。
- **「検索」ボタンの罠**: ページ上部の「ご注文番号から検索」ボタンは番号が未入力だとバリデーションエラー（「ご注文番号は必須入力項目です」）になる。期間フィルタは **`#js_i_search`（ご注文時期側の「検索」）** を押す（いずれも `<a href="javascript:void(0)">` の JS 駆動なので `p.click` が要る）。先頭の「検索」ボタンを掴んではいけない。
- **一覧には金額が出ない**: 注文日・注文番号・商品名は出るが単価・合計は「領収書/お買い上げ票」詳細側にしかない。金額はクレカ明細側と突き合わせる。
- **ページ送りは JS 駆動・URL 不変**:「次のページ」は `<a href="javascript:void(0)"><span id="js_i_page_next_action">次のページ</span></a>`。クリックは POST で同じ `action.html` へ再読込されるため URL は変わらない。進捗判定は URL でなく**先頭の注文番号が変わったか**で行う（`#js_i_page_next_action` を `p.click`→5秒待ち→先頭注文番号を比較、一致したら最終ページで停止）。
- **連打でセッション失効する**: ページ送り判定を `>` のような緩い正規表現にすると、パンくず「トップ > …」を「次へ」と誤認して数十リクエストを撃ち、ボット検知でログアウトさせられる。`^次へ|^次のページ` のような厳密マッチ＋5秒以上の間隔で送る。失効したらユーザーに再ログインを頼むしかない。

## 検証

- 収集後の合計をクレカ明細の各系統（楽天・ヨドバシ系の合算）と突き合わせる。楽天は付与ポイント・キャンペーンで数%のズレが出ることがあるので、完全一致より桁感の一致を確認する。
