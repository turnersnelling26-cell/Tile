"""Runs every check in the project. Exit code 0 means everything passed. Autopilot runs this after each session."""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY = ROOT / ".venv" / "Scripts" / "python.exe"
NODE = shutil.which("node")

CHECKS = [
    ("fabrication (Python)", [str(PY), "-m", "pytest", "-q"], ROOT / "fabrication", PY.exists()),
    ("inlay engine (Node)", [NODE, "--test", "tests/engine.test.js"], ROOT / "inlay", NODE),
]

failed = []
for name, cmd, cwd, available in CHECKS:
    print("== " + name, flush=True)
    if not available:
        print("Not installed. See Setup in README.md.")
        failed.append(name)
    elif subprocess.run(cmd, cwd=cwd).returncode:
        failed.append(name)
print("FAILED: " + ", ".join(failed) if failed else "All checks passed.")
sys.exit(bool(failed))
