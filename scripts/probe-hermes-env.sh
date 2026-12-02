#!/usr/bin/env bash
# Hermes sandbox 内の環境・OAuth トークン状態を一括で確認する。
# Usage: ./probe-hermes-env.sh
set -uo pipefail

echo "=== whoami / pwd / HOME ==="
whoami && pwd && echo "HOME=$HOME"

echo "=== google token ==="
ls -la "$HOME/.hermes/google_token.json" 2>&1 || true
find / -name google_token.json 2>/dev/null | head -5 || true

echo "=== google client_secret / oauth_pending ==="
ls -la "$HOME/.hermes/google_client_secret.json" "$HOME/.hermes/google_oauth_pending.json" 2>&1 || true

echo "=== python google libs ==="
python3 -c "import googleapiclient, google.auth; print('google-api-client + google-auth OK')" 2>&1 || true

echo "=== mountinfo (host path) ==="
grep -E "workspace /" /proc/self/mountinfo | awk '{print $4}' | head -1
