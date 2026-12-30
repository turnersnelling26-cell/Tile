# Ceramic Studio

A tile and stonework design suite: from a designer's idea to the installed work, for showers, backsplashes, entryways,
floors and murals.

| Folder | What it is |
|---|---|
| `fabrication/` | Python. Turns an opus sectile drawing into ceramic tooling: checks, printed cutters, CNC files, assembly maps, bill of materials. Was `OpusSectile`; its Git history is kept here. |
| `inlay/` | JavaScript. Designs waterjet stone inlay in cuttable parts, with shop rules, four browser tools, rated design batches from small panels to murals of 12 ft, and border drawings (`borders/`). Was `TileAI`. |
| `docs/` | Decisions for the suite as a whole. Start with `ARCHITECTURE.md`. `MCP.md` says how to let an LLM drive the app, `TRY-IT.md` how to begin, `CATALOG.md` where the real products come from. |
| `hosting/` | What makes a rented Linux server run the app for the whole company: setup, update, and the settings of the programs around it. See `docs/HOSTING.md`. |
| `scan/` | Python. Finds walls, floor, corners and the old tile's size in a phone video of a room, or in a room scan (OBJ, PLY). Runs on this PC; used by **Scan a room** on the start page; tried on made-up videos only. See `docs/SCAN.md`. |
| `jobs/` | Your jobs. Made the first time the app runs; not in Git. The start page can keep copies of them in another folder. |
| `app/` | The suite itself. So far: a start page with recent jobs and picture cards, job files, rooms taken off a floor plan (PDF or picture), surfaces with openings, builders for showers, backsplashes, rooms, fireplaces, tub surrounds, steps and panels, unsaved work kept after a crash, field tile in twenty-one patterns, also of several sizes and of shapes such as pickets, diamonds, fish scales, lanterns, triangles, and stars with crosses, with colors mixed in by a rule or tile by tile, round holes for pipes and valves, floor warming with the cable drawn and a real one chosen, stone inlay, three stone shower floors drawn to fit a pan with a linear drain, mosaic in one or several shades of each stone, borders and accent strips set into it, a page to rate the inlay designs, a drawing editor for inlay, mosaic and border designs that snaps to steps and shows the cut pieces while drawing, small tile laid and bought by the sheet, rows that meet round corners, surfaces corrected from sizes measured on site, also walls out of plumb, one level line for a room, checks for narrow cuts, level tile edges, suitability and floor slope, a material library, mortar, waterproofing, sealant, trim and movement joints, cuts that allow for the tile round inside and outside corners, a whole-job buying list with cost, less what you have on hand, inlay pieces fitted together on the slabs you have and those to buy, with cut files and numbered maps (DXF and SVG), cutters to print and clay outlines for tile you make yourself, a cut list for field tile with mitered edges marked, an estimate with labor, options and tax and a printable proposal, tile dragged into place with the cut at every edge in sight, a printable job package with layout lines for the installer, a site record with punch list, a client presentation, an approval page after which the finished book is made as a PDF by itself, change history, real fixtures and glass chosen in one metal with the valve behind each trim and the holes in the tile, a live 3D view with cabinets, sinks, tubs, shower fittings, doors and glass that can be dragged into place, and realistic pictures up to 4K and beyond. |

## Setup

Needs Python 3.11+, Node.js 24+, and Edge or Chrome.

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -e "fabrication[dev]" -e "scan[dev]"
npm install --prefix app
python check.py
```

## Running the app

Double-click `Ceramic Studio.cmd`. It sets the app up the first time, starts it, and opens it in your browser at http://127.0.0.1:8317. Double-click it again to open it again.
It runs only on this PC, and stops by itself an hour after its last window is closed. `"Ceramic Studio.cmd" --stop` stops it at once.

Every change is saved by itself, in the `jobs` folder: one folder for each job, with its earlier versions. That folder is not in Git, so back it up yourself.

An LLM can drive the app too: see `docs/MCP.md`.

To run it in a terminal instead, use `npm start --prefix app`.

`check.py` runs every test whose files changed since it last passed (`--all`: every one). Work is done by Autopilot on the `autopilot/work` branch; its goal and task list are in
`.autopilot/`, which is not in Git.
