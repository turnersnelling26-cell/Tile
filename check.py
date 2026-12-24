"""Runs every check in the project, side by side. Exit code 0 means everything passed. Autopilot runs this after each session."""
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY = ROOT / ".venv" / "Scripts" / "python.exe"
NODE = shutil.which("node")

# Suites here must not depend on each other or write to the same files.
CHECKS = [
    ("fabrication (Python)", [str(PY), "-m", "pytest", "-q"], ROOT / "fabrication", PY.exists()),
    ("inlay engine (Node)", [NODE, "--test", "tests/engine.test.js"], ROOT / "inlay", NODE),
]


def run(check):
    name, cmd, cwd, available = check
    if not available:
        return name, False, "Not installed. See Setup in README.md.\n"
    r = subprocess.run(cmd, cwd=cwd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       text=True, encoding="utf-8", errors="replace")
    return name, r.returncode == 0, r.stdout


sys.stdout.reconfigure(encoding="utf-8", errors="replace")
with ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(run, CHECKS))
# Failures print last, because Autopilot only keeps the end of the output.
for name, ok, out in sorted(results, key=lambda r: not r[1]):
    print("== %s: %s\n%s" % (name, "passed" if ok else "FAILED", out))
failed = [name for name, ok, _ in results if not ok]
print("FAILED: " + ", ".join(failed) if failed else "All checks passed.")
sys.exit(bool(failed))
