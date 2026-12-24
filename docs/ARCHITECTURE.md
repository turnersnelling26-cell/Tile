# Architecture

One app in `app/` takes a job from the measured room to the installed work. Everything it knows about a job is in one
file. This page says what goes in that file, which module does each step, and how the two older projects connect.

## The job file

**It holds decisions, not results.** A surface's corners, a tile's size and a pattern's starting point are in the file.
Tile pieces, takeoffs, cut lists, drawings and pictures are worked out from it each time, so they cannot disagree with
it. The same job always gives the same pieces.

The exception is approval. When a client or installer signs something off, the job will store what was approved and a
fingerprint of the pieces at that moment, so a later change shows up as "changed since approval".

| Part | Holds | State |
|---|---|---|
| `surfaces` | Outline, openings (outlets, windows, niches, drains), position in the room, tilt | Built |
| `materials` | Tile, stone, glass, grout: real size, thickness, color, finish, suitability, source | Basic version built |
| `layers` | What is laid on each surface, bottom to top | Field tile built; `mosaic`, `inlay` and `mural` are new layer types |
| `rules` | The user's own limits: narrowest cut, waste allowance | Built |
| `views`, `lights` | Saved cameras and room lighting | Planned |
| `prices`, `stock` | Prices the user enters, slabs and boxes on hand | Planned |
| `approvals`, `asBuilt` | Sign-offs, punch list, measured results | Planned |

`app/src/core/job.ts` is the definition. It refuses fields it does not know instead of dropping them, so a job is never
saved back with something missing. To change the format, raise `SCHEMA_VERSION` and convert older files when they are read.

### Units and directions

- Every length in the file is millimetres. Inches exist only in what the user types and reads (`core/units.ts`).
  1/64 in is exactly 0.396875 mm, so inch sizes are stored without rounding.
- On a surface, x runs right and y runs up, seen from the tiled side. That is the same as `fabrication/`.
- In the room, z is up. `toRoom` in `core/surface.ts` is the only place that turns surface points into room points. Tilt
  is 0 for a floor and 90 for a plumb wall, so an out-of-plumb wall is simply 89.4. An out-of-square one has its real corners.
- `inlay/` uses inches with y down. Its converter must be one function, at the boundary, with its own test.

### Layers

All kinds of work share one rule: **a layer covers a region, and later layers are cut into earlier ones, one joint
apart.** Field tile around a medallion, a border around a field and an accent panel behind a range are the same operation
(`layerAreas` in `core/layout.ts`). Every layer type produces the same thing, a list of pieces with an outline, area,
material and the tile it is cut from. Checks, 3D, takeoff and cut files read pieces and do not care what made them.

## The ten steps

| Step | Module (`app/src/`) | State |
|---|---|---|
| 1. Site | `core/surface.ts`, `ui/SurfaceView.tsx`. Shower pans, niches and benches will be builders that produce ordinary surfaces | Flat surfaces built |
| 2. Materials | `core/starter.ts` now; `core/library.ts` for the editable library | Placeholders only |
| 3. Design | `core/patterns.ts` and `core/layout.ts` for field tile; `core/inlay.ts`, `core/mosaic.ts`, `core/mural.ts` | Field tile built |
| 4. See it | `view/scene.ts` builds one three.js scene from pieces and `toRoom` | Planned |
| 5. Render it | `view/render.ts` path-traces that same scene, so tile positions cannot differ | Planned |
| 6. Check it | `core/checks.ts` works on pieces, whatever made them | Narrow cuts and starting points built |
| 7. Buy it | `core/takeoff.ts` | Tile count and grout volume built |
| 8. Make it | `make/` for cut lists, DXF, nesting and labels; `fabrication/` for ceramic tooling | Python side built, not connected |
| 9. Install it | `install/` for elevations, layout lines, templates, maps and sequence | Planned |
| 10. Share it | `share/` for the presentation and the job package | Planned |

`core/` is plain TypeScript with no browser or React code, so Node runs its tests directly.

## Stack

TypeScript, React and Vite, with three.js to come for steps 4 and 5. Clipper does the polygon work; it is the same library
the inlay engine uses. No accounts, no paid services, nothing loaded from the internet while running.

**Saving.** The app opens and saves job files through the browser's own file picker, straight to the file the user chose.
It refuses to overwrite a file that something else has changed. This needs Edge or Chrome; other browsers download a copy
instead. There is no server, so there is also no job list and no automatic history yet.

**Calling Python.** A web page cannot start a Python program, so step 8 needs a small server on this PC. It is not built:
Autopilot's safety guard stopped the first attempt, and the owner has to decide (see the questions list). Until then
`fabrication/` works from its command line, on files the app exports.

## Connecting the older projects

- **`fabrication/`** keeps its own formats. An exporter writes a layer's region as a design SVG and a project file, both
  in millimetres, and its piece file comes back as pieces of that layer. Its output is compared byte for byte in its tests;
  the app does not change it.
- **`inlay/engine`** is plain browser script sharing one scope. `inlay/tools/load.js` shows how to load it. An inlay layer
  will store the design in the inlay part format plus its position, and run `compose` to get pieces, so the shop rules stay
  in one place. Inlay designs keep their inches; only the resulting pieces are converted.
- **`inlay/apps`** stay usable until the app covers what they do, then they are removed.

## Honesty rules in the code

- Every starter material is marked `verified: false` with its source. The app must keep showing that until a person checks it.
- Building-code or standards values are never built in without a cited source, and stay editable.
- Anything that leads to cutting says that it is unproven until a physical piece has been made and measured.
