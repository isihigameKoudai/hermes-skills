# 外部 I/O の実行時境界検証（valibot レシピ）

原則3・柱A（型とスキーマで正しい状態だけを書ける）の実行時側の具体化。生成・手書きを問わず、型が**実行時に不定な値**（外部 API レスポンス・URL/検索パラメータ・localStorage）は、静的な型アサーションでは守れない。境界で valibot スキーマにより検証してから使う。

## 核心ルール

外部境界から入る値は `as T`（型アサーション）で信用しない。`unknown` として受け、`v.parse` / `v.safeParse` で検証してから内部の型付き世界へ渡す。これにより「AI が新規 API を追加しても検証漏れしにくい」土台になる。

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
```

呼び出し側（API レイヤ）で `api.get<unknown>` → `v.parse(klineListSchema, response)` とし、検証失敗は `ValiError` を throw して不正値が store へ流れるのを防ぐ。

## パターン2：URL パラメータ（正規化＋許可集合）

大文字小文字を吸収して正規化しつつ許可集合に絞る場合は `v.pipe(v.string(), v.toUpperCase(), v.picklist(...))`。許容しない値は `notFound` 等で拒否する。

```ts
// domains/models/token/scheme.ts
import { SYMBOLS } from '../../constants';
export const tokenSymbolSchema = v.pipe(
  v.string(),
  v.toUpperCase(),
  v.picklist(SYMBOLS),
);
```

ルートの `beforeLoad` で `v.safeParse` して `!result.success` なら拒否。正規化後の値は `v.parse` の戻り値として取り出し、別途 `as TokenSymbol` キャストを書かない。

## 配置と SSOT

スキーマは `features/<Feature>/domains/models/<name>/scheme.ts` に置き、`InferOutput<typeof schema>` を**型の唯一の真実（SSOT）**とする。既存の手書き型定義がある場合はそこへ scheama からの導出へ置き換えるか、API レイヤでの検証用にスキーマを足す。既存パターンのあるリポジトリなら最も近い `scheme.ts` に倣う。

## テストの書き方

必ず公開 API を使う。valibot の内部 API（`schema._run(...)`）は型シグネチャが安定せず hacky なので使わない。

```ts
const result = v.safeParse(klineListSchema, /* value */);
expect(result.success).toBe(true); // false のケースも同様に検証
```

正常系・要素数不一致・型不一致・空配列（0 件ヒットは正常応答）をそれぞれ確認する。

## Pitfalls

- `v.picklist` に配列を渡すとき、スプレッド `[...SYMBOLS]` でなく `SYMBOLS` を直接渡す。スプレッドはタプルのリテラル型を可変長配列に広げ、推論した union が薄れる。
- 相対 import の深さは `domains/models/<pkg>/scheme.ts` から `domains/constants` へは `../../constants`（2 段上）になる。ディレクトリ新設直後はこの深さを間違いやすい。
- 共通 fetch ラッパー（`core/api`）が既に `json as T` している場合、ラッパーを直す前に「feature の API レイヤで parse する」最小変更を選ぶ。ラッパーに schema 引数を足すのは次の段階で、無理に一度にやらない。

## 境界宣言の埋め込み

実装したルールは AGENTS.md と `.cursor/rules` に「AI 駆動開発のための境界」として書き、AI が破る前提で宣言する。書くべき4点：(1) 外部値は valibot で検証、(2) store 変更は TLA モデルと対で、(3) 生成物は手編集しない、(4) 生 I/O は api/services に集約。
