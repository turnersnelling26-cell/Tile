# Tile

Tile and stonework design suite. README.md has the folder map; `docs/ARCHITECTURE.md` has the design once written.

- Run `python check.py` before finishing. It is the only check Autopilot runs, so add new test suites to it.
- `fabrication/` output is deterministic and compared byte for byte in tests. Keep LF line endings.
- `inlay/engine/*.js` are plain browser scripts sharing one scope, not modules. `inlay/tests/engine.test.js` shows how to load them.
- `inlay/` uses inches with y down; `fabrication/` uses millimetres with y up. Convert at the boundary, explicitly.
- `inlay/designs/*/ratings.json` and `FINDINGS.md` are the owner's judgments. Read them before generating designs; never edit them.
- Reorganizing or removing old code is allowed when the suite replaces it.
