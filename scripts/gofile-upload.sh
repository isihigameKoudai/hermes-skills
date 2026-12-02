#!/usr/bin/env bash
# ファイルを gofile.io へアップロードし、download URL と md5 を出力する。
# Usage: ./gofile-upload.sh <file>
set -euo pipefail

FILE="${1:?usage: gofile-upload.sh <file>}"
[ -f "$FILE" ] || { echo "file not found: $FILE" >&2; exit 1; }

curl -s -F "file=@${FILE}" https://upload.gofile.io/uploadfile | python3 -c "
import sys, json
d = json.load(sys.stdin)
st = d.get('status')
data = d.get('data', {})
print('status:', st)
print('downloadPage:', data.get('downloadPage'))
print('md5:', data.get('md5'))
print('size:', data.get('size'))
print('mimetype:', data.get('mimetype'))
"

echo "local md5:"
md5sum "$FILE"
