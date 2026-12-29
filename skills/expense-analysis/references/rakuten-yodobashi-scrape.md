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

## 検証

- 収集後の合計をクレカ明細の各系統（楽天・ヨドバシ系の合算）と突き合わせる。楽天は付与ポイント・キャンペーンで数%のズレが出ることがあるので、完全一致より桁感の一致を確認する。
