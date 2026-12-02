#!/usr/bin/env python3
"""Python パッケージの import 可否とバージョンを確認する。

Usage: python3 pkg-version.py <package> [<package2> ...]
"""
import importlib
import sys

for name in sys.argv[1:]:
    try:
        mod = importlib.import_module(name)
        version = getattr(mod, "__version__", "(no __version__)")
        print(f"{name} OK {version}")
    except Exception as e:  # noqa: BLE001
        print(f"{name} FAIL {type(e).__name__}: {e}")
