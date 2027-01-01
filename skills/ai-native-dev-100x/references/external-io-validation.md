# 外部 I/O の実行時境界検証（valibot レシピ）

原則3・柱A（型とスキーマで正しい状態だけを書ける）の実行時側の具体化。生成・手書きを問わず、型が**実行時に不定な値**（外部 API レスポンス・URL/検索パラメータ・localStorage）は、静的な型アサーションでは守れない。境界で valibot スキーマにより検証してから使う。

## 核心ルール

外部境界から入る値は `as T`（型アサーション）で信用しない。`unknown` として受け、`v.parse` / `v.safeParse` で検証してから内部の型付き世界へ渡す。これにより「AI が新規 API を追加しても検証漏れしにくい」土台になる。

## 定義と実行の分離（どこに置くか）

- **定義（スキーマそのもの）** は `features/<Feature>/domains/models/<name>/scheme.ts` に置く。最下層寄りに置けば上位の全レイヤ（api / stores / services / routes / テスト）から依存逆転なしに import できる。
- **実行（`v.parse`）** は境界で行う。API なら api レイヤ、URL パラメータなら route の `beforeLoad`、localStorage 復元なら store。
- 同じスキーマを複数の境界（api・URL・復元）で共有するからこそ低層に置く。テストで import するのは副次効果にすぎない。

## パターン1：外部 API レスポンス（固定長タプル）

配列の中身が位置で意味を持つタプル応答（例: Binance klines の 12 要素配列）は `v.tuple([...])` で各要素を位置検証する。

```ts
// domains/models/trade/scheme.ts
export const klineSchema = v.tuple([
  v.number(), // 0: open time (ms)
  v.string(), // 1: open price
  v.string(), // 2: high
  v.string(), // 3: low
  v.string(), // 4: close
  v.string(), // 5: volume
  v.number(), // 6: close time
  v.string(), // 7: base asset volume
  v.number(), // 8: number of trades
  v.string(), // 9: taker buy volume
  v.string(), // 10: taker buy base asset volume
  v.string(), // 11: ignore
]);
export const klineListSchema = v.array(klineSchema);

// SSOT：手書きのタプル型を消して InferOutput に一本化する
export type Trade = v.InferOutput<typeof klineSchema>;
```

## パターン2：URL パラメータ（正規化＋許可集合、1 回だけ parse する）

大文字小文字を吸収して正規化しつつ許可集合に絞る場合は `v.pipe(v.string(), v.toUpperCase(), v.picklist(...))`。

```ts
// domains/models/token/scheme.ts
import { SYMBOLS } from '../../constants';
export const tokenSymbolSchema = v.pipe(
  v.string(),
  v.toUpperCase(),
  v.picklist(SYMBOLS),
);
```

**`safeParse` も正規化する。** 戻り値は `{ success: false }` or `{ success: true, output }` で、`output` はパイプ適用済みの正規化済みの値。`parse` との差は「失敗時に throw するか `{ success: false }` を返すか」だけで、正規化の有無ではない。

よって `beforeLoad` で「検証＋正規化」を 1 回だけ行い、`.success` を見て拒否しつつ `result.output` を route context に載せ、コンポーネント側では再 parse しない：

```ts
beforeLoad: ({ params: { token } }) => {
  const result = v.safeParse(tokenSymbolSchema, token);
  if (!result.success) throw notFound();
  return { token: result.output }; // 正規化済みを context へ（二度手間を避ける）
},
// コンポーネント側: Route.useRouteContext().token をそのまま使う
```

`.success` だけ見て `output` を捨て、使い側で `v.parse` をもう一度呼ぶのは二度手間で、正規化済みの値を使い回せていない。

## パターン3：共通 fetch ラッパーを schema 対応にする（最終形）

特徴ごとの API レイヤで `v.parse` する最小変更で始め、その後ラッパー自体に schema を渡せるよう拡張すると、全境界が構造で強制される。TypeScript の**オーバーロード**で「スキーマ版」と「従来の `get<T>` 型アサーション版」を共存させる：

```ts
type AnySchema = v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>;
// valibot スキーマは `~standard` キーを持つ。実行時判定に使う
const isSchema = (x: unknown): x is AnySchema =>
  typeof x === 'object' && x !== null && '~standard' in x;

async function get<T = unknown>(url, options?): Promise<T>;
async function get<S extends AnySchema>(schema: S, url, options?): Promise<v.InferOutput<S>>;
async function get(arg0, arg1?, arg2?) {
  if (isSchema(arg0)) {
    return request(arg0, arg1, { ...arg2, method: 'GET' });
  }
  return request(arg0, { ...(arg1 as RequestInit | undefined), method: 'GET' });
}
```

呼び出し側は `api.get(klineListSchema, url)` だけで型安全に `InferOutput` が返り、キャスト不要。既存の `api.get<GetKLinesResponse>(url)` 呼び出しはそのまま動く（後方互換）。

## SSOT：InferOutput で手書き型を置き換え、`as` キャストを消す

`v.tuple` の出力は **readonly タプル**。手書きの mutable タプル型とスキーマが共存すると型が合わず `v.parse(...) as CryptoList` のような強引なキャストを挟む羽目になる。キャストは SSOT が崩れている兆候。`export type Trade = v.InferOutput<typeof klineSchema>` に一本化し、手書きの型定義を消す。消費者は `readonly Trade[]` として受ける（`toCandlestickData(trades: readonly Trade[])`）。

## テストの書き方

必ず公開 API を使う。valibot の内部 API（`schema._run(...)`）は型シグネチャが安定せず hacky なので使わない。

```ts
const result = v.safeParse(klineListSchema, /* value */);
expect(result.success).toBe(true); // false のケースも同様に検証
if (result.success) expect(result.output).toBe('BTC'); // 正規化の検証
```

正常系・要素数不一致・型不一致・空配列（0 件ヒットは正常応答）をそれぞれ確認する。スキーマ対応レーサーのテストでは「検証成功」「不正値 throw」「output 変換」「既存 `get<T>` 後方互換」「HTTP エラー」を押さえる。

## Pitfalls

- `safeParse` も正規化する。`.success` を見て `output` を捨て、別途 `v.parse` を呼ぶのは二度手間。1 回 parse して `result.output` を route context / 戻り値で運ぶ。
- `v.picklist` に配列を渡すとき、スプレッド `[...SYMBOLS]` でなく `SYMBOLS` を直接渡す。スプレッドはタプルのリテラル型を可変長配列に広げ、推論した union が薄れる。
- 相対 import の深さは `domains/models/<pkg>/scheme.ts` から `domains/constants` へは `../../constants`（2 段上）。ディレクトリ新設直後はこの深さを間違いやすい。
- `v.tuple` の出力は readonly。手書き mutable 型と共存させるとキャストが必要になるので、InferOutput に一本化する。
- oxlint の `no-useless-fallback-in-spread` は `{ ...(x ?? {}) }` を警告する。`{ ...x }` で十分（`undefined` のスプレッドは no-op）。`?? {}` は書かない。
- スキーマ／URL の実行時判定は「`~standard` キーの有無」で行う（第一引数が string/URL なら URL、`~standard` を持つオブジェクトならスキーマ）。valibot スキーマは常にこのキーを持つ。

## 境界宣言の埋め込み

実装したルールは AGENTS.md と `.cursor/rules` に「AI 駆動開発のための境界」として書き、AI が破る前提で宣言する。書くべき4点：(1) 外部値は valibot で検証、(2) store 変更は TLA モデルと対で、(3) 生成物は手編集しない、(4) 生 I/O は api/services に集約。
