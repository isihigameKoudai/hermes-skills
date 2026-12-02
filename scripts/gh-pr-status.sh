#!/usr/bin/env bash
# gh の認証状態と PR のマージ可否を確認する。
# Usage: ./gh-pr-status.sh <PR番号> [--repo <owner>/<repo>]
set -euo pipefail

PR="${1:?usage: gh-pr-status.sh <PR番号> [--repo <owner>/<repo>]}"
shift || true
REPO_ARGS=("$@")

gh auth status

# 注意: --json に存在しないフィールド（例 conflictFiles）は不可。
# 有効: number,title,state,mergeable,mergeStateStatus,headRefName,baseRefName 等。
gh pr view "$PR" "${REPO_ARGS[@]}" \
  --json number,title,state,mergeable,mergeStateStatus,headRefName,baseRefName
