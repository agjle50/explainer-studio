"""Every es Python tool loads its sibling modules under `python -I` (how es.mjs runs them).

-I leaves the script's own folder off sys.path, so `import subs` in audio/tts.py failed for every `es voice` until the
script added its folder itself. This runs each tool's top level the same way and fails on a missing sibling module.
"""

import os
import re
import subprocess
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIRS = [ROOT / "audio", ROOT / "addons" / "motion-ad" / "scripts"]
# run the module body (imports) without its main(): run_name is not "__main__", and -I keeps the folder off the path
PROBE = "import runpy, sys; runpy.run_path(sys.argv[1], run_name='probe')"


class IsolatedImports(unittest.TestCase):
    def test_tools_find_their_siblings_under_dash_I(self):
        jobs = []  # (tool, its siblings)
        for d in DIRS:
            sibs = {p.stem for p in d.glob("*.py")}
            for f in sorted(d.glob("*.py")):
                # only tools that import a sibling can hit this; skipping the rest keeps the test fast
                if set(re.findall(r"^\s*(?:from|import)\s+(\w+)", f.read_text("utf8"), re.M)) & (sibs - {f.stem}):
                    jobs.append((f, sibs))

        def probe(job):
            f, _ = job
            return subprocess.run([sys.executable, "-I", "-c", PROBE, str(f)], capture_output=True, text=True, cwd=ROOT, timeout=120)

        # each probe is its own interpreter importing numpy/librosa (about 1 s): run them side by side, check in order
        with ThreadPoolExecutor(max_workers=min(8, os.cpu_count() or 2)) as pool:
            results = list(pool.map(probe, jobs))
        for (f, sibs), r in zip(jobs, results):
            with self.subTest(tool=f.name):
                missing = [s for s in sibs if f"No module named '{s}'" in r.stderr]
                self.assertEqual(missing, [], f"{f.name} can't import {missing} under python -I:\n{r.stderr[-600:]}")
        self.assertGreater(len(jobs), 5)


if __name__ == "__main__":
    unittest.main()
