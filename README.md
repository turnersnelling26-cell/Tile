# Tile

A tile and stonework design suite: from a designer's idea to the installed work, for showers, backsplashes, entryways,
floors and murals.

| Folder | What it is |
|---|---|
| `fabrication/` | Python. Turns an opus sectile drawing into ceramic tooling: checks, printed cutters, CNC files, assembly maps, bill of materials. Was `OpusSectile`; its Git history is kept here. |
| `inlay/` | JavaScript. Designs waterjet stone inlay in cuttable parts, with shop rules, four browser tools, and rated design batches. Was `TileAI`. |
| `docs/` | Decisions for the suite as a whole. |
| `app/` | The suite itself. Not started yet. |

## Setup

Needs Python 3.11+ and Node.js.

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -e "fabrication[dev]"
python check.py
```

`check.py` runs every test. Work is done by Autopilot on the `autopilot/work` branch; its goal and task list are in
`.autopilot/`, which is not in Git.
