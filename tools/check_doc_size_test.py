#!/usr/bin/env python3
"""tools/check_doc_size.py のテスト: python3 tools/check_doc_size_test.py"""
import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

import check_doc_size


class CheckDocSizeTest(unittest.TestCase):
    def run_check(self, files):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for rel, lines in files.items():
                path = root / rel
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text('x\n' * lines, encoding='utf-8')
            out = io.StringIO()
            with redirect_stdout(out):
                code = check_doc_size.main(root)
        return code, out.getvalue()

    def test_over_limit_warns_and_exits_zero(self):
        lines = check_doc_size.MAX_LINES + 1
        code, out = self.run_check({'games/foo/SPEC.md': lines})
        self.assertEqual(code, 0)
        self.assertEqual(out, f'[doc-size] games/foo/SPEC.md: {lines}行（{check_doc_size.MAX_LINES}行を超えた。分けるか整理する）\n')

    def test_at_limit_does_not_warn(self):
        code, out = self.run_check({'games/foo/SPEC.md': check_doc_size.MAX_LINES})
        self.assertEqual(code, 0)
        self.assertEqual(out, '')

    def test_checks_spec_docs_and_agents(self):
        over = check_doc_size.MAX_LINES + 1
        code, out = self.run_check(
            {
                'AGENTS.md': over,
                'docs/guide.md': over,
                'games/foo/spec/01-a.md': over,
                'games/foo/spec/01-a/02-b.md': over,
                'games/foo/other.md': over,
            }
        )
        self.assertEqual(code, 0)
        warned = sorted(line.split(': ', 1)[0].removeprefix('[doc-size] ') for line in out.splitlines())
        self.assertEqual(warned, ['AGENTS.md', 'docs/guide.md', 'games/foo/spec/01-a.md', 'games/foo/spec/01-a/02-b.md'])


if __name__ == '__main__':
    unittest.main()
