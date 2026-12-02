#!/usr/bin/env bash
# GitHub PR を作成（gh + heredoc body）。all-observer 収集の再利用スクリプト。
# Usage: ./gh-pr-create.sh "<title>" "<branch>" ["<body>"]
set -euo pipefail

TITLE="${1:?usage: gh-pr-create.sh \"<title>\" \"<branch>\" [\"<body>\"]}"
BRANCH="${2:?usage: gh-pr-create.sh \"<title>\" \"<branch>\" [\"<body>\"]}"
BODY="${3:-## Summary

<!-- describe the change -->}"

# 必須: gh が git 認証を配線しておくこと（gh auth setup-git）
if ! gh auth status &>/dev/null; then
  echo "gh not authenticated — run: gh auth login --web && gh auth setup-git" >&2
  exit 1
fi

git add -A
git status --short
git commit -m "$TITLE"
git push -u origin "$BRANCH"

gh pr create --title "$TITLE" --body "$(cat <<EOF
$BODY
EOF
)"
