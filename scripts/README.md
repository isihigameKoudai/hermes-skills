# Scripts

Hermes の全プロファイル・セッションを横断スキャンし、**実際に実行された tool call（terminal / gh / curl / python3 -c）**のうち 2 回以上再出したものを、再利用可能なスクリプトとして抽出・集約したコード集です。

収集・更新: `all-observer` エージェント（週次スキャン `all-observer-weekly-scan`）。

## スクリプト一覧

| スクリプト | 用途 | 出現元 |
|---|---|---|
| `gh-pr-create.sh` | gh + heredoc で PR を作成 | oxlint 移行 / モノレポ化 / perf チューニング / hermes PR |
| `gh-pr-status.sh` | gh 認証状態と PR マージ可否を確認 | モノレポ化 / hermes PR 解消 |
| `gofile-upload.sh` | ファイルを gofile.io へアップロードし URL+md5 を出力 | ツールチェーン要約 |
| `sandbox-host-path.sh` | Docker sandbox のホスト実パス解決（mountinfo） | 複数セッション |
| `probe-hermes-env.sh` | Hermes sandbox の環境・OAuth トークン状態を一括確認 | weekly-crypto-alert cron |
| `read-package-json.py` | package.json の scripts/devDeps を整形表示 | oxlint 移行 |
| `pkg-version.py` | Python パッケージの import 可否とバージョン確認 | weekly-crypto-alert |
| `benchmark-hyperfine.sh` | hyperfine で2コマンドを実測比較 | oxlint 移行 / perf |

## 注意

- GitHub 操作スクリプトは事前に `gh auth setup-git` が必要（無いと `git push` が「could not read Username」で失敗）。
- 機密情報（スプレッドシート ID・OAuth シークレット・メールアドレス等）は含めていません。必要に応じて環境変数や引数で渡してください。
