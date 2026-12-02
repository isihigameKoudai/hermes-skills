#!/usr/bin/env bash
# Hermes Docker sandbox 上で、ホスト側の実ファイルパス（例 default_ws_<hash>/workspace）を解決する。
# 用途: scp で恒久保存する際の正しいホストパス取得（hash は動的なので推測禁止）。
# Usage: ./sandbox-host-path.sh [workspace|home]
set -euo pipefail

TARGET="${1:-workspace}"

grep -E "${TARGET} /" /proc/self/mountinfo | awk '{print $4}' | head -1
# 例: /home/hermes/.hermes/profiles/<profile>/sandboxes/docker/profile_<p>_ws_<hash>/workspace
