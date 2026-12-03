"""Every es Python tool loads its sibling modules under `python -I` (how es.mjs runs them).

-I leaves the script's own folder off sys.path, so `import subs` in audio/tts.py failed for every `es voice` until the
script added its folder itself. This runs each tool's top level the same way and fails on a missing sibling module.
"""

import re
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIRS = [ROOT / "audio", ROOT / "addons" / "motion-ad" / "scripts"]
# run the module body (imports) without its main(): run_name is not "__main__", and -I keeps the folder off the path
PROBE = "import runpy, sys; runpy.run_path(sys.argv[1], run_name='probe')"


class IsolatedImports(unittest.TestCase):
    def test_tools_find_their_siblings_under_dash_I(self):
        checked = 0
        for d in DIRS:
            sibs = {p.stem for p in d.glob("*.py")}
            for f in sorted(d.glob("*.py")):
                # only tools that import a sibling can hit this; skipping the rest keeps the test fast
                if not set(re.findall(r"^\s*(?:from|import)\s+(\w+)", f.read_text("utf8"), re.M)) & (sibs - {f.stem}):
                    continue
                with self.subTest(tool=f.name):
                    r = subprocess.run([sys.executable, "-I", "-c", PROBE, str(f)], capture_output=True, text=True, cwd=ROOT, timeout=120)
                    missing = [s for s in sibs if f"No module named '{s}'" in r.stderr]
                    self.assertEqual(missing, [], f"{f.name} can't import {missing} under python -I:\n{r.stderr[-600:]}")
                    checked += 1
        self.assertGreater(checked, 5)


if __name__ == "__main__":
    unittest.main()
