#!/usr/bin/env python3
"""大きくなった文書を見て、整理のきっかけを出す。

    python3 tools/check_doc_size.py

games/*/SPEC.md・games/*/spec/**/*.md・docs/**/*.md・AGENTS.md を見て、
MAX_LINES を超えるファイルを警告で出す。終了コードは常に 0（CI を落とさない）。
"""
import sys
from pathlib import Path

MAX_LINES = 400
ROOT = Path(__file__).resolve().parent.parent
PATTERNS = (
    'games/*/SPEC.md',
    'games/*/spec/**/*.md',
    'docs/**/*.md',
    'AGENTS.md',
)


def find_files(root=ROOT):
    paths = set()
    for pattern in PATTERNS:
        for path in root.glob(pattern):
            if path.is_file():
                paths.add(path)
    return sorted(paths)


def line_count(path):
    with open(path, encoding='utf-8') as fh:
        return sum(1 for _ in fh)


def main(root=ROOT):
    for path in find_files(root):
        try:
            lines = line_count(path)
        except OSError:
            continue
        if lines > MAX_LINES:
            rel = path.relative_to(root).as_posix()
            print(f'[doc-size] {rel}: {lines}行（{MAX_LINES}行を超えた。分けるか整理する）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
