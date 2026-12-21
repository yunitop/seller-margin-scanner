#!/usr/bin/env python3
"""Build the Chrome Web Store submission ZIP (runtime files only)."""
import os
import sys
import zipfile
import json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKSPACE = os.path.dirname(ROOT)

RUNTIME_FILES = [
    "manifest.json",
    "background.js",
    "config.js",
    "content.js",
    "privacy.html",
]
RUNTIME_DIRS = ["lib", "popup", "icons"]


def collect():
    files = []
    for f in RUNTIME_FILES:
        p = os.path.join(ROOT, f)
        if not os.path.isfile(p):
            raise SystemExit("missing runtime file: " + f)
        files.append(f)
    for d in RUNTIME_DIRS:
        base = os.path.join(ROOT, d)
        for dirpath, _dirs, names in os.walk(base):
            for n in sorted(names):
                if n.startswith("."):
                    continue
                full = os.path.join(dirpath, n)
                rel = os.path.relpath(full, ROOT).replace(os.sep, "/")
                files.append(rel)
    return sorted(set(files))


def main():
    with open(os.path.join(ROOT, "manifest.json"), "r", encoding="utf-8") as fh:
        mf = json.load(fh)
    version = mf["version"]
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(WORKSPACE, "downloads")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"seller-margin-scanner-v{version}.zip")
    files = collect()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in files:
            z.write(os.path.join(ROOT, rel), rel)
    print(f"wrote {out} ({os.path.getsize(out):,} bytes, {len(files)} files)")
    for rel in files:
        print("  ", rel)


if __name__ == "__main__":
    main()
