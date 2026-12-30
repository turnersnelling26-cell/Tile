"""Runs every check in the project, side by side. Exit code 0 means everything passed. Run it once, when the work is done.

What passed is not run again until a file it depends on changes; --all runs everything, --list only says what would run. Designing a job changes no code, so
it needs no check at all.
"""
import hashlib
import json
import os
import re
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
BUILT = MODULES / ".app-tests" / ("shared-%d" % os.getpid())
PASSED = ROOT / "build" / "checked.json"
# What each suite reads. A test in app/ that opens the whole app reads all of it; the others only what they name (reads_of).
READS = {"inlay": ["inlay"], "fabrication": ["fabrication"], "scan": ["scan"], "app": ["app", "inlay", "fabrication/examples", "docs/DESIGNING.md", "docs/DECORATED.md"]}
INLAY_SHARDS = 4
# Nearly all cores, but at low priority: whoever uses the PC goes first.
WORKERS = max(2, (os.cpu_count() or 4) - 2)
CALM = getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0)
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


def project_files():
    """The content of every file that belongs to the project, as one number each."""
    names = subprocess.run(["git", "ls-files", "-z", "-co", "--exclude-standard"], cwd=ROOT, stdout=subprocess.PIPE,
                           check=True).stdout.decode("utf-8").split("\0")
    return {n: hashlib.sha256((ROOT / n).read_bytes()).hexdigest() for n in set(filter(None, names)) if (ROOT / n).is_file()}


FILES = project_files()
NAMED = re.compile(r"""['"`](\.\.?/[^'"`\n]*)['"`]""")
named_in = {}


def named(name):
    """The files that a script names by a path from where it stands. A folder, or a path put together while it runs, stands for all that is in there."""
    if name not in named_in:
        found = named_in[name] = set()
        for path in NAMED.findall((ROOT / name).read_text("utf-8", "replace")):
            whole = "${" not in path
            path = path.split("?")[0] if whole else path.split("${")[0].rpartition("/")[0]
            at = os.path.normpath(os.path.join(os.path.dirname(name), path)).replace("\\", "/")
            found.update([at] if at in FILES else [f for f in FILES if at == "." or f.startswith(at + "/")])
    return named_in[name]


def reads_of(check):
    """The files that decide how a check ends, or more of them."""
    suite, _, test = check[0].partition(" ")
    everything = {f for f in FILES if any(f == part or f.startswith(part + "/") for part in READS[suite])}
    if suite != "app" or not test.endswith(".test.ts"):
        return everything
    seen, open_ = set(), ["app/tests/" + test]
    while open_:
        f = open_.pop()
        if f in seen:
            continue
        seen.add(f)
        if f in ("app/tests/home.ts", "app/tests/browser.ts", "app/server/mcp.ts", "app/server/launch.ts", "app/server/server.ts"):
            return everything
        if f.endswith((".ts", ".tsx", ".js")):
            text = named(f)
            if f.startswith("app/tests/") and re.search(r"from 'vite'|playwright|child_process|process\.cwd", (ROOT / f).read_text("utf-8", "replace")):
                return everything
            open_.extend(text)
    return seen | {f for f in FILES if f.startswith("app/") and f.count("/") == 1}  # package.json, tsconfig.json and the like


def fingerprint(check):
    whole = hashlib.sha256((sys.version + FILES["check.py"]).encode())
    for f in sorted(reads_of(check)):
        whole.update((f + FILES[f]).encode())
    return whole.hexdigest()


def build_app():
    """The app is built once here instead of by each of the many tests that open it. Without it they build their own."""
    old = time.time() - 6 * 3600
    for left in (MODULES / ".app-tests").glob("*"):  # by tests that were cut short
        if left.stat().st_mtime < old:
            shutil.rmtree(left, ignore_errors=True)
    r = subprocess.run([NODE, str(MODULES / "vite" / "bin" / "vite.js"), "build", "--outDir", str(BUILT), "--emptyOutDir", "--logLevel", "error"],
                       cwd=APP, stdin=subprocess.DEVNULL)
    if r.returncode == 0:
        os.environ["TILE_TEST_DIST"] = str(BUILT)


def run(check):
    name, cmd, cwd, available, env = check
    if not available:
        return name, False, "Not installed. See Setup in README.md.\n", 0.0
    start = time.monotonic()
    r = subprocess.run(cmd, cwd=cwd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       text=True, encoding="utf-8", errors="replace", env={**os.environ, **env}, creationflags=CALM)
    if r.returncode:  # said at once too, so that a run that is cut short has not been for nothing
        print("failed so far: " + name, flush=True)
    return name, r.returncode == 0, r.stdout, time.monotonic() - start


sys.stdout.reconfigure(encoding="utf-8", errors="replace")
threading.Thread(target=keep_at_full_speed, daemon=True).start()
began = time.monotonic()
marks = {c[0]: fingerprint(c) for c in CHECKS}
try:
    passed = json.loads(PASSED.read_text("utf-8"))
except (OSError, ValueError):
    passed = {}
todo = [c for c in CHECKS if "--all" in sys.argv or passed.get(c[0]) != marks[c[0]]]
if "--list" in sys.argv:  # what would run, without running it
    print("\n".join(c[0] for c in todo) or "Nothing: all of it passed before.")
    sys.exit()
if len(todo) < len(CHECKS):
    print("%d of %d checks passed before and nothing they read has changed." % (len(CHECKS) - len(todo), len(CHECKS)), flush=True)
try:
    if NODE and MODULES.exists() and any(c[0].startswith("app ") for c in todo):
        build_app()
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        results = list(pool.map(run, todo))
    # Tests in a real browser can run out of time while everything runs at once. Alone, only what is truly broken fails again.
    if sum(not r[1] for r in results) <= 5:
        for i, (name, ok, out, secs) in enumerate(results):
            if not ok:
                again = run(todo[i])
                if again[1]:
                    print("Failed beside the others and passed alone: %s\n%s" % (name, out[-1500:]))
                results[i] = again
finally:
    shutil.rmtree(BUILT, ignore_errors=True)
for name, ok, _, _ in results:
    passed.pop(name, None)
    if ok:
        passed[name] = marks[name]
PASSED.parent.mkdir(exist_ok=True)
PASSED.write_text(json.dumps(passed, indent=1), "utf-8")
# Failures print last and in full, because Autopilot only keeps the end of the output.
for name, ok, out, secs in sorted(results, key=lambda r: not r[1]):
    if ok:
        counts = [ln.strip("ℹ ") for ln in out.splitlines() if " passed" in ln or ln.startswith("ℹ pass ")]
        print("passed  %-34s %5.1f s  %s" % (name, secs, counts[-1] if counts else ""))
    else:
        print("== %s: FAILED\n%s" % (name, out))
failed = [name for name, ok, _, _ in results if not ok]
print("FAILED: " + ", ".join(failed) if failed else "All checks passed.", "%.0f s" % (time.monotonic() - began))
sys.exit(bool(failed))
