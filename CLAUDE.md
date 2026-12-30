# Ceramic Studio

Tile and stonework design suite. README.md has the folder map; `docs/ARCHITECTURE.md` has the design.

- **Name (owner, 2026-12-28): Ceramic Studio.** What people read says so. In code, folders, headers (`X-Tile-By`), saved files, the folder `Tile copies` and the MCP server key it stays `tile`: jobs, copies and connections that exist depend on it.

- **Partner makers (owner, 2026-12-28).** The tile makers in the catalog are partners of the contracting company this project is made for. Their website catalogs are there for the company and its customers to browse and choose tile from, and they want this tile sold, so by the owner's word there is no legal obstacle to cataloging it. What matters is to do it safely and never overload their sites: one request at a time, with pauses, keep what was read instead of asking again, keep to robots.txt, and stop when a site refuses (`app/server/readers/polite.ts`; `docs/CATALOG.md`).
- **Designing is fast (owner, 2026-12-30).** Work on a job (tiles, layout, renders, papers) changes no code: do not run `check.py` or any tests for it. `check_job` and a look at the picture are enough.
- After a change to code, run `python check.py` once, at the very end, not in between; while working, run only the test files of what you changed (`node --test tests/<name>.test.ts` in `app/`). It is the only check Autopilot runs, so add new test suites to it. It skips what passed before while nothing it reads has changed (`READS` in it says what that is); `--all` runs everything.
- `check.py` picks up new `app/tests/*.test.ts`, `fabrication/tests/test_*.py` and `scan/tests/test_*.py` by itself. Each file runs alone and at the same time as the others, so split a slow one.
- `app/` stores millimetres with y up; `app/src/core/` has no browser code. Do not join (union) many shapes that share edges: Clipper hangs.
- `app/server/` is the local server, launcher and MCP tools. A new feature is not done until an MCP tool can use it (`docs/MCP.md`). For trials set `TILE_JOBS` and `TILE_PORT` in the same command, so the owner's `jobs/` stays untouched, and stop what you start with `node server/launch.ts --stop`.
- `fabrication/` output is deterministic and compared byte for byte in tests. Keep LF line endings.
- `scan/` (Python) finds a room in a video. After changing it, compare with known rooms (`docs/SCAN.md`): tests alone do not show how far off it is. `docs/STATUS.md` says what works; update it.
- `inlay/engine/*.js` are plain browser scripts sharing one scope, not modules. `inlay/tools/load.js` loads them in Node. After changing them, run `node tools/build-inlay-engine.ts` in `app/`.
- `inlay/` uses inches with y down; `fabrication/` uses millimetres with y up. Convert at the boundary, explicitly.
- `inlay/designs/*/ratings.json` and `FINDINGS.md` are the owner's judgments. Read them before generating designs; never edit them.
- Reorganizing or removing old code is allowed when the suite replaces it.
