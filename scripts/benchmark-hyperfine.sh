#!/usr/bin/env bash
# hyperfine で2コマンドを実測比較するテンプレート。
# Usage: ./benchmark-hyperfine.sh '<cmd_before>' '<cmd_after>'
set -euo pipefail

BEFORE="${1:?usage: benchmark-hyperfine.sh '<cmd_before>' '<cmd_after>'}"
AFTER="${2:?usage: benchmark-hyperfine.sh '<cmd_before>' '<cmd_after>'}"

command -v hyperfine >/dev/null || { echo "hyperfine not installed" >&2; exit 1; }

hyperfine "$BEFORE" "$AFTER"
