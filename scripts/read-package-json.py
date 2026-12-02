#!/usr/bin/env python3
"""package.json の scripts / lint-staged / devDependencies を整形表示する。

Usage: python3 read-package-json.py [path/to/package.json]
"""
import json
import sys

path = sys.argv[1] if len(sys.argv) > 1 else "package.json"

with open(path) as f:
    d = json.load(f)

print("scripts:", json.dumps(d.get("scripts", {}), indent=2, ensure_ascii=False))
if d.get("lint-staged"):
    print("lint-staged:", json.dumps(d["lint-staged"], indent=2, ensure_ascii=False))
print("devDeps:", json.dumps(d.get("devDependencies", {}), indent=2, ensure_ascii=False))
