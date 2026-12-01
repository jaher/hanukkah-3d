#!/usr/bin/env python3
"""Verify every local file referenced by the site actually exists AND is committed.

Guards against the 31b1d52 breakage (Nov 30, 2026): js/main.js imported
'./wax-drips.js?v=20261129-17', but js/wax-drips.js was never committed, so the
deployed site 404'd on it and the loader stuck at 0/0 assets. The file existed
on the author's disk, so a plain existence check would have PASSED — this test
also requires every referenced file to be tracked by git, because GitHub Pages
only ships committed files.

What it scans: *.html, *.js and *.json under the repo root (skipping .git,
node_modules, blender/ and __pycache__).
What it extracts: ES imports (static + dynamic), HTML src/href, .load() /
.loadAsync() / fetch() arguments, and any quoted string ending in a known
asset extension (.js .mjs .css .json .glb .gltf .bin .png .jpg .jpeg .webp
.mp3 .wav .ogg .svg .ico .woff .woff2 .ttf).
What it skips: http(s) URLs, data: URIs, fragments, and bare module
specifiers ('three', 'three/addons/...') that resolve via the import map.

Exit 0 when every reference resolves to a git-tracked file; exit 1 listing
MISSING (not on disk) and UNTRACKED (on disk, not committed) references.
"""
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SKIP_DIRS = {".git", "node_modules", "blender", "__pycache__", ".github"}
SCAN_EXTS = {".html", ".js", ".json"}
ASSET_EXTS = (
    ".js", ".mjs", ".css", ".json", ".glb", ".gltf", ".bin",
    ".png", ".jpg", ".jpeg", ".webp", ".mp3", ".wav", ".ogg",
    ".svg", ".ico", ".woff", ".woff2", ".ttf",
)

PATTERNS = [
    # ES static import: from './x.js' / from "./x.js"
    re.compile(r"""\bfrom\s+['"]([^'"]+)['"]"""),
    # dynamic import('./x.js')
    re.compile(r"""\bimport\s*\(\s*['"]([^'"]+)['"]"""),
    # HTML src="..." / href="..."
    re.compile(r"""\b(?:src|href)\s*=\s*['"]([^'"]+)['"]"""),
    # loader.load('...') / loadAsync('...') / fetch('...')
    re.compile(r"""\b(?:load|loadAsync|fetch)\s*\(\s*['"]([^'"]+)['"]"""),
    # any quoted string ending in a known asset extension
    re.compile(
        r"""['"]([^'"]+?(?:%s))['"]"""
        % "|".join(re.escape(e) for e in ASSET_EXTS)
    ),
]


def is_external(ref):
    return (
        ref.startswith(("http://", "https://", "data:", "#", "blob:"))
        or ref.startswith("mailto:")
    )


def is_bare_specifier(ref):
    # 'three', 'three/addons/...' — resolved by the import map, not a file.
    return not ref.startswith((".", "/"))


def clean(ref):
    # strip cache-buster query (?v=...) and fragment (#...)
    return ref.split("?", 1)[0].split("#", 1)[0]


def collect_refs():
    refs = {}  # resolved abs path -> set of (source file, raw ref)
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            if os.path.splitext(name)[1] not in SCAN_EXTS:
                continue
            src = os.path.join(dirpath, name)
            try:
                text = open(src, encoding="utf-8", errors="ignore").read()
            except OSError:
                continue
            for pat in PATTERNS:
                for m in pat.finditer(text):
                    raw = m.group(1)
                    if not raw or is_external(raw) or is_bare_specifier(raw):
                        continue
                    path = clean(raw)
                    if not path:
                        continue
                    if path.startswith("/"):
                        resolved = os.path.join(ROOT, path.lstrip("/"))
                    else:
                        resolved = os.path.normpath(
                            os.path.join(os.path.dirname(src), path)
                        )
                    refs.setdefault(resolved, set()).add(
                        (os.path.relpath(src, ROOT), raw)
                    )
    return refs


def main():
    tracked = set(
        subprocess.run(
            ["git", "-C", ROOT, "ls-files"],
            capture_output=True, text=True, check=True,
        ).stdout.splitlines()
    )
    refs = collect_refs()
    missing, untracked = [], []
    for resolved, usages in sorted(refs.items()):
        rel = os.path.relpath(resolved, ROOT)
        if not os.path.isfile(resolved):
            missing.append((rel, usages))
        elif rel not in tracked:
            untracked.append((rel, usages))
    if not missing and not untracked:
        print(f"verify_imports: OK — {len(refs)} local references, all committed.")
        return 0
    for rel, usages in missing:
        for src, raw in sorted(usages):
            print(f"MISSING: {rel} (referenced as {raw!r} in {src})")
    for rel, usages in untracked:
        for src, raw in sorted(usages):
            print(f"UNTRACKED: {rel} (referenced as {raw!r} in {src}) "
                  f"— exists on disk but is NOT committed; Pages will 404.")
    print(f"verify_imports: FAIL — {len(missing)} missing, "
          f"{len(untracked)} untracked.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
