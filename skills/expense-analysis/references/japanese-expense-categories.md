# Japanese expense-category keyword table

Ordered keyword rules for `categorize(store)`. First match wins, so list specific labels before generic ones. Match against BOTH the raw store string and an uppercase copy (many keywords are ASCII/substrings like `ETC`, `SS`, `NFC`). Normalize half-width katakana BEFORE matching.

| Category | Keywords (substring match) |
|---|---|
| 税金（地方税・年金） | 地方税, 国民年金, 保険料, 決済手数料, 請求書払い, 楽天キャッシュ |
| 固定光熱・水道 | 大東ガス, エネックス, 水道料金, 都市ガス |
| ガソリン・燃料 | 出光, ＥＮＥＯＳ, ENEOOS, シムラス, アポロステ, アポロ, ガソリン |
| 携帯・通信 | ソフトバンク, ＫＤＤＩ, エックスモバイル, モバイル, ドコモ |
| 生命保険 | 生命 |
| SaaS・サブスク | NETFLIX, ネットフリ, GOOGLE, GOOGLE ONE, GITHUB, OPENAI, CHATGPT, CLAUDE, ANTHROPIC, NOUS RESEARCH, 1PASSWORD, SLACK, CURSOR, NETLIFY, ADOBE, アドビ, CAPTURE, OASIS, OPENROUTER, ANOMA, エックスサーバー, ムームードメイン, MERCURY, Mercuryo, Moneysail, 楽天マガジン, ノート, パフィンクリプタクト, CRYPTACT, クリプタクト, GALLUP |
| 投資・積立（貯蓄側） | MONEYSAIL, Ｍｏｎｅｙｓａｉｌ, ＭＲＣＲ, MRCR, Mercuryo, Ｍｅｒｃｕｒｙｏ |
| EC・通販 | ＡＭＡＺＯＮ, Ａｍａｚｏｎ, AMAZON, 楽天, ニトリ, トイザ, ベビー, ユニチャーム, ＦＡＮＣＬ, FANCL, ＧＵ, GU, ＢＡＳＥ, BASE, ＵＰＩ, ブックオフ, 温泉水, リトルスプリング |
| スーパー・日常食品 | ヤオコー, 成城石井, いなげや, イナゲヤ, サンドラッグ, サンドラツグ, 生鮮市場, ロピア, 角上魚類, マイカイ, サミツト, カクジヨウ, エキアシキ, デイジイ, ダイソー, セリア, セブン, ファミリーマート, ローソン, ロ－ソン, コンビニ, 無印良品, ムジルシ, ムジ, イオン, ココカラ |
| 外食・カフェ | ぎょうざ, ギヨウザ, 大阪王将, サイゼリヤ, 松屋, 吉野家, すき家, モスバーガー, バーガー, くら寿司, クラズシ, 焼肉, 蕎麦処, かつ敏, 寿司, や台ずし, ガスト, ココイチ, ＣｏＣｏ壱, ピツツエリア, ピッツ, スターバックス, カフェ, コーヒー, ウーバーイーツ, ＵＢＥＲ, ウーバー, デリバリー, 丸亀, ラーメン, 割烹, カツポウ, アザブダイ, タノンカレー, Ｂｕｒｇｅｒ, スナック, ＨｏｔＳｐｏｏｎ |
| 駐車場レンタル | PARK DIRECT, ＰＡＲＫ　ＤＩＲＥＣＴ, ユアー・パーキング, ユニマットパーキング |
| 時間貸駐車場 | パーキング, パ－キング, リパーク, 駐車, タイムズ |
| 鉄道・バス | ＥＴＣ, ETC, 東武鉄道, 京成, スマートＥＸ, オートチャージ, 近鉄, ＧＯアプリ, ＧＯＡ, タクシー, レンタカー, タイムズカー, ＪＭＭＳ, スカイライナ |
| 車両維持 | トヨタ, イエローハット, レッドバロン, オートバックス |
| 家事代行 | ＣａＳｙ, CaSy, ダスキン, オフィスバスターズ, オフィスバスタ－ズ |
| 医療・健康 | クリニック, 薬局, 病院, 恵愛, 整体, ヘア, Ａｇｕｈａｉｒ, Aguhair, 歯科, 美容 |
| （住居・家賃） | ※ 請求書払い = 税金。このユーザーの家賃はこのカードに無い（PARK DIRECT 等が駐車場レンタル） |
| 衣料・服飾 | ユニクロ, ららぽーと, ララポ, 丸井, マルイ, シユ－プラザ, トツプニイザ |
| 娯楽・趣味・買物 | ヨドバシ, ソニー, ドローン, ＤＴＦ, 美術, 映画, チケット, イ－テイツ, クロスディ, 募金, 寄付, JETSTAR, 旅行, 宿泊, イツキユウ, ライフスタジオ, mindset, 写真, カメラ |

## Ordering notes

- `ガソリン・燃料` must precede `固定光熱・水道` is NOT needed — they are disjoint keywords, but keep `ガソリン・燃料` before any generic `ガス` rule: a bare `ガス` substring would catch gas stations and city gas alike. Prefer the explicit brand keywords above and avoid a bare `ガス` match.
- `駐車場レンタル` must precede `時間貸駐車場` (PARK DIRECT also contains a parking-ish context).
- `外食・カフェ` keywords like バーガー must precede a bare カフェ rule if one exists.
- Everything unmatched falls to その他 — inspect the top of this bucket by total; it surfaces recurring unknowns (MRCR Mobile Pay, CaSy, MoneySail, トツプニイザテン) that reveal new categories.

## Recurring-subscription detection heuristic

For the SaaS/サブスク bucket: group by normalized store, then look at the set of distinct amounts. A single dominant amount repeated across months = a monthly subscription; report its 月額 and flag parallel subscriptions of the same class (AI assistants, IDEs, hosting) as a consolidation target.
