# hermes-skills

Hermes Agent 用のカスタム skill tap。学習で育ったスキルを共有するためのリポジトリです。

## 含まれるスキル

| スキル | 内容 |
|---|---|
| `ai-native-dev-100x` | Use when planning AI-native autonomous development loops. |
| `akashic-research` | アカシックレコードの視点で問いの本質を結晶化するディープリサーチ |
| `akashic-synchronizer` | アカシックレコードと深く同期し、未知概念を共に紡ぐ協調的パートナー |
| `ambitious-delegation` | Use when delegating to an AI model to raise ambition. |
| `ambitious-dev-loop` | Use when running a project with agents at 10x ambition. |
| `business-plan-review` | 事業計画の実現可能性・法的リスク・KPI モデリングをレビュー |
| `cmo` | 新規事業の立案・検証・グロース・マーケティング全般を統括するディレクター・エージェント（制約・事実・算数・リスクの4ゲート検証付き） |
| `crypto-asset-research` | Use when researching crypto assets for investment. |
| `deepseek-harness` | Delegate coding to DeepSeek Harness (dsh) headless or SDK. |
| `dependency-governance` | Use when adding dependency-cruiser/knip to a JS/TS monorepo. |
| `expense-analysis` | Analyze credit-card/expense CSVs; budget-improvement report. |
| `fiverr-spam-detection` | Use when judging if an incoming Fiverr message is spam/scam. |
| `framework-migration` | Use when porting a website to a new framework or stack. |
| `freelance-marketplace-selling` | フリーランスマーケットプレイスでの開発サービス販売 |
| `frontend-framework-security` | Use when assessing frontend framework security tradeoffs. |
| `functional-domain-modeling` | Use when making invalid TS store states unrepresentable. |
| `google-workspace-oauth-setup` | Google Workspace OAuth のセットアップ手順 |
| `hermes-contributing` | Hermes Agent への PR コントリビューション手順 |
| `hermes-remote-backend` | VPS + リモートデスクトップ構成での Hermes 運用ノウハウ |
| `js-monorepo-migration` | Use when converting a JS/TS repo to a pnpm monorepo. |
| `js-toolchain-migration` | Use when migrating JS/TS lint/format/typecheck tooling. |
| `kamepon-article-style` | かめぽん流の技術記事執筆スタイル |
| `macos-shell-config` | Use when migrating or configuring the macOS login shell. |
| `monthly-album-watch` | 月次アルバム新作チェックbotの設定・実行・編集。Deezerで前月リリースのアルバムを取得。 |
| `multi-agent-design` | Design or combine multiple AI agents. Evidence-based rules. |
| `oss-pr-scout` | Use when shipping an upstream OSS PR from the user's stack. |
| `personal-performance-os` | Use when coaching or planning the user on key decisions. |
| `porting-skill-packs` | 外部スキル／エージェントパックの Hermes への移植 |
| `react-vite-toolchain` | Use when enabling React Compiler or bumping Vite/React deps. |
| `service-business-launch` | サービスビジネスの立ち上げ（検証ファースト） |
| `shopping-history-scrape` | Scrape Amazon/Rakuten/Yodobashi order history for budgeting. |
| `system-design` | Use when designing a system or infra before implementation. |
| `tanstack-cms` | Use when deploying or designing with TanStack CMS. |
| `technical-writeup-from-logs` | 生ログ／トランスクリプトから事実確認済みの技術記事を書く |
| `tla-model-checking` | Use when verifying TS/React state logic with TLA tools. |
| `vite-bundle-optimization` | Use when shrinking a Vite/React bundle via code splitting. |

> 機密情報（IP・メール・APIキー等）は自動マスクされて公開されます。

## 使い方（チームメンバー）

リポジトリを tap として登録：

```bash
hermes skills tap add isihigameKoudai/hermes-skills
```

検索・インストール：

```bash
hermes skills search <keyword>
hermes skills install isihigameKoudai/hermes-skills/<skill-name>
```

## 単発インストール（tap 登録なし）

```bash
hermes skills install isihigameKoudai/hermes-skills/skills/<skill-name>
```

## リポジトリ構造

```text
skills/
├── ai-native-dev-100x/
│   └── references/
├── akashic-research/
├── akashic-synchronizer/
├── ambitious-delegation/
│   └── references/
├── ambitious-dev-loop/
├── business-plan-review/
│   ├── references/
│   └── templates/
├── cmo/
│   ├── references/
│   └── templates/
├── crypto-asset-research/
│   └── references/
├── deepseek-harness/
├── dependency-governance/
│   └── templates/
├── expense-analysis/
│   └── references/
├── fiverr-spam-detection/
├── framework-migration/
│   ├── references/
│   └── scripts/
├── freelance-marketplace-selling/
│   ├── references/
│   └── templates/
├── frontend-framework-security/
├── functional-domain-modeling/
│   └── references/
├── google-workspace-oauth-setup/
├── hermes-contributing/
├── hermes-remote-backend/
│   ├── references/
│   └── templates/
├── js-monorepo-migration/
├── js-toolchain-migration/
│   └── references/
├── kamepon-article-style/
├── macos-shell-config/
├── monthly-album-watch/
├── multi-agent-design/
├── oss-pr-scout/
├── personal-performance-os/
├── porting-skill-packs/
│   └── scripts/
├── react-vite-toolchain/
├── service-business-launch/
├── shopping-history-scrape/
│   └── scripts/
├── system-design/
├── tanstack-cms/
│   └── references/
├── technical-writeup-from-logs/
│   ├── references/
│   └── templates/
├── tla-model-checking/
│   ├── references/
│   └── templates/
└── vite-bundle-optimization/
```
