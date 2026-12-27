"""Runs every check in the project, side by side. Exit code 0 means everything passed. Autopilot runs this after each session."""
import os
import shutil
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from tools.full_speed import keep_at_full_speed

ROOT = Path(__file__).resolve().parent
PY = ROOT / ".venv" / "Scripts" / "python.exe"
NODE = shutil.which("node")
APP = ROOT / "app"
MODULES = APP / "node_modules"
INLAY_SHARDS = 4
# Half the cores, so the PC stays usable while this runs.
WORKERS = max(2, (os.cpu_count() or 4) // 2)
# The slowest parts start first, so none of them is left running alone at the end. Only affects speed.
SLOW = ("test_segment", "test_video", "test_cutters", "test_drawing", "test_cnc", "inlay")

# Checks must not depend on each other or write to the same files: the long suites are split into parts that run at the
# same time. Parts are found by listing the folder, so a new test file is picked up without editing this.
# (name, command, folder, available, extra environment)
CHECKS = [
    ("inlay engine %d/%d" % (i, INLAY_SHARDS), [NODE, "--test", "tests/engine.test.js"], ROOT / "inlay", NODE,
     {"INLAY_SHARD": "%d/%d" % (i, INLAY_SHARDS)})
    for i in range(1, INLAY_SHARDS + 1)
] + [
    ("inlay tools", [NODE, "--test", "tests/tools.test.js"], ROOT / "inlay", NODE, {}),
    ("app types", [NODE, str(MODULES / "typescript" / "bin" / "tsc"), "--noEmit"], APP, NODE and MODULES.exists(), {}),
] + [
    ("app " + f.name, [NODE, "--test", "tests/" + f.name], APP, NODE and MODULES.exists(), {})
    for f in sorted((APP / "tests").glob("*.test.ts"))
] + [
    # No cache folder: the parts would all write to it.
    ("fabrication " + f.name, [str(PY), "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests/" + f.name],
     ROOT / "fabrication", PY.exists(), {})
    for f in sorted((ROOT / "fabrication" / "tests").glob("test_*.py"))
] + [
    ("scan " + f.name, [str(PY), "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests/" + f.name], ROOT / "scan", PY.exists(), {})
    for f in sorted((ROOT / "scan" / "tests").glob("test_*.py"))
]
CHECKS.sort(key=lambda c: next((i for i, s in enumerate(SLOW) if s in c[0]), len(SLOW)))


def run(check):
    name, cmd, cwd, available, env = check
    if not available:
        return name, False, "Not installed. See Setup in README.md.\n", 0.0
    start = time.monotonic()
    r = subprocess.run(cmd, cwd=cwd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       text=True, encoding="utf-8", errors="replace", env={**os.environ, **env})
    if r.returncode:  # said at once too, so that a run that is cut short has not been for nothing
        print("failed so far: " + name, flush=True)
    return name, r.returncode == 0, r.stdout, time.monotonic() - start


sys.stdout.reconfigure(encoding="utf-8", errors="replace")
threading.Thread(target=keep_at_full_speed, daemon=True).start()
with ThreadPoolExecutor(max_workers=WORKERS) as pool:
    results = list(pool.map(run, CHECKS))
# Failures print last and in full, because Autopilot only keeps the end of the output.
for name, ok, out, secs in sorted(results, key=lambda r: not r[1]):
    if ok:
        counts = [ln.strip("ℹ ") for ln in out.splitlines() if " passed" in ln or ln.startswith("ℹ pass ")]
        print("passed  %-34s %5.1f s  %s" % (name, secs, counts[-1] if counts else ""))
    else:
        print("== %s: FAILED\n%s" % (name, out))
failed = [name for name, ok, _, _ in results if not ok]
print("FAILED: " + ", ".join(failed) if failed else "All checks passed.")
sys.exit(bool(failed))
