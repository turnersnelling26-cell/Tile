# Opus Sectile

Turns an approved opus sectile design into ceramic tooling files. The full
design is in [docs/spec-rev2.html](docs/spec-rev2.html) (revision 2.6 of the
handoff spec; PDF of revision 2.5 at [docs/spec-rev2.5.pdf](docs/spec-rev2.5.pdf)).

**Status: build steps 1–7 of 9 done** — config files and schemas; design SVG to
planar map; manufacturability check and risk scoring; outer shape and border;
printed cookie cutters (STL) on print plates; 1:1 assembly map, glaze map and
bill of materials; CNC plaster pocket molds and direct clay cutting (DXF/SVG for CAM). Pieces come from designs drawn piece by piece until AI
segmentation (step 8).

## Setup

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -e ".[dev]"
.venv\Scripts\python.exe -m pytest
```

## Commands

```powershell
# Check files; cross-checks use ./config unless --config is given
.venv\Scripts\opus.exe validate config\*.json examples\project.json examples\pieces.json

# Measure a fired test tile (gray card and tile boxes as x,y,width,height in pixels)
.venv\Scripts\opus.exe measure-glaze tiles\po20.jpg --card 120,80,400,400 --tile 700,80,500,500 --library config\glazes.json --glaze glaze:amaco-po-20 --clay-body stoneware-casting-slip-a

# Stage 5: design SVG -> planar map with the project's outer shape and border (+ 1:1 preview)
.venv\Scripts\opus.exe planar examples\design-test.svg --project examples\project.json -o examples\panel-test.json --preview examples\panel-test.svg

# The same without the border: the design is the whole canvas
.venv\Scripts\opus.exe planar examples\design-test.svg --project examples\project.json --no-border -o examples\planar-test.json --preview examples\planar-test.svg

# A design drawn piece by piece -> one piece per shape
.venv\Scripts\opus.exe planar examples\layout-test.svg --project examples\project.json --no-border --pieces-from-shapes -o examples\layout-test.planar.json
.venv\Scripts\opus.exe pieces examples\layout-test.planar.json -o examples\layout-test.pieces.json

# Stage 7: check a layout; write risk + spares into a copy; preview colored by risk
.venv\Scripts\opus.exe check examples\layout-test.pieces.json --project examples\project.json --report examples\layout-test.check.json --write examples\layout-test.checked.json --preview examples\layout-test.check.svg

# The first physical validation test, end to end: design -> pieces -> check -> cutters
.venv\Scripts\opus.exe planar examples\validation-tile.svg --project examples\project-validation.json --no-border --pieces-from-shapes -o examples\validation.planar.json --preview examples\validation.planar.svg
.venv\Scripts\opus.exe pieces examples\validation.planar.json -o examples\validation.pieces.json
.venv\Scripts\opus.exe check examples\validation.pieces.json --project examples\project-validation.json
.venv\Scripts\opus.exe cutters examples\validation.pieces.json --project examples\project-validation.json -o examples\validation-cutters
.venv\Scripts\opus.exe check examples\validation.pieces.json --project examples\project-validation.json --write examples\validation.checked.json
.venv\Scripts\opus.exe outputs examples\validation.checked.json --project examples\project-validation.json --cutters examples\validation-cutters -o examples\validation-outputs

# The same piece file on the CNC: cut straight from a leather-hard slab (DXF/SVG per slab for CAM)
.venv\Scripts\opus.exe cnc examples\validation.checked.json --project examples\project-validation.json --backend cnc_direct_clay --machine shapeoko-3-xxl -o examples\validation-cnc-direct
# ...or as plaster pocket molds: stops with the list of junction corners the 1/8" bit can't reach
.venv\Scripts\opus.exe cnc examples\validation.checked.json --project examples\project-validation.json --backend cnc_plaster_mold --machine shapeoko-3-xxl --clay-body stoneware-casting-slip-a -o out\plaster

# Rewrite a file in canonical form (fixed order and number format)
.venv\Scripts\opus.exe normalize layout\pieces.json -o layout\pieces.json

# Regenerate JSON Schemas after changing a model (a test fails if they are stale)
.venv\Scripts\opus.exe schemas
```

`validate` exits 1 on any error. Warnings (mostly placeholders) don't fail it
unless you pass `--strict`.

## Files

| Path | Contents |
| --- | --- |
| `config/glazes.json` | Glaze library. A glaze is offered to designs only once it has a `fired_colors` entry for the project's clay body. |
| `config/clay.json` | Clay calibration per clay body **and** forming method (cast, rolled, cnc_cut). Shrinkage comes from a `test` block (100 mm wet mark, fired X and Y lengths); for `cnc_cut`, mark the slab at the leather-hard stage you cut at. |
| `config/fabrication.json` | Fabrication rules, plus `tooling` (shell/mold rules: still open, placeholders). |
| `config/machines.json` | P1P, Voron 2.4 350 and Shapeoko 3 XXL. Sizes are approximate; CNC cut settings are empty until measured. |
| `examples/project.json` | The heron project from the spec. |
| `examples/pieces.json` | A two-piece layout in piece-file v2 format (shared arc edge). |
| `examples/design-test.svg` | Hand-made test design (heron, reeds, moon and halo, a speck, thin legs). |
| `examples/planar-test.json` / `.svg` | Its planar map without a border, and preview; a test checks the map is reproduced byte for byte. |
| `examples/panel-test.json` / `.svg` | The full 600×400 mm panel: the design inside the generated 40 mm border. |
| `examples/layout-test.*` | A layout drawn piece by piece with deliberate problems, and its check report, annotated piece file and preview. |
| `examples/validation-tile.svg`, `project-validation.json` | The spec's first physical test: 160×120 mm, 7 pieces with a curve, two T-junctions and a 40° point; cutters for the P1P. |
| `examples/validation-outputs/` | Its 1:1 assembly map (PDF + SVG), glaze map (CSV + SVG) and bill of materials (JSON + Markdown). |
| `examples/validation-cutters/` | Its cutters: one STL per piece, print plates (STL + SVG layout), and `cutters.json`. |
| `examples/validation-cnc-direct/` | The same tile for direct CNC cutting: `slabs/slab-01.dxf` and `.svg`, and `cnc.json`; a test checks it is reproduced byte for byte. |
| `schemas/` | JSON Schemas generated from the models. |
| `src/opus_sectile/` | Models (`models/`), cross-file checks (`validate.py`), exact areas and curve flattening (`geometry.py`), color measurement and CIEDE2000 (`color.py`), SVG import (`svg_import.py`), outer shapes and border (`frame.py`), planar map builder (`planar_map.py`), stage-7 check (`check.py`), cookie cutters (`cutters.py`, `mesh.py`, `font.py`), CNC slabs (`cnc.py`), arc fitting and DXF (`dxf.py`), shelf packing (`nesting.py`), assembly/glaze maps and BOM (`outputs.py`), pieces from regions (`layout.py`), previews (`preview.py`), canonical JSON (`canonical.py`), seeded randomness (`determinism.py`). |

## Rules the code enforces

- Unknown keys in any file are errors, so a typo can't be silently ignored.
- Values not yet measured carry `"status": "placeholder"` and are reported as warnings.
- Tooling scale = fired size / (1 − shrinkage), per axis.
- `min_corner_radius_mm` must be at least the CNC bit radius + joint clearance / 2.
- Piece files store each edge once. Every boundary loop must close and run counter-clockwise, holes clockwise. A shared edge is walked once each way by two different pieces. Neighbors and areas must match the geometry; areas are computed exactly for arcs and cubics.
- Output is canonical: same input, same bytes (checked across processes with different hash seeds).

## Design SVGs (stage 5 input)

- Width and height in physical units (`width="520mm"`), or pass `--width-mm`.
- Only fills are used; later shapes paint over earlier ones; strokes are ignored.
- Give each shape a `data-glaze="glaze:…"` attribute, or let it match the nearest measured palette color.
- Every part of the canvas must be covered (or pass `--background glaze:…`).
- Regions under `min_piece_area_mm2` are merged into a neighbor; regions narrower than `min_feature_width_mm` are only reported.
- Corners between exactly two regions are rounded to `min_corner_radius_mm` on the shared edge. Junctions (3+ regions) stay sharp.
- Output coordinates: mm, origin bottom-left, y up.

## Outer shape and border

Set in the project's `border` block; `opus planar` builds it unless `--no-border` is given.

- Outer shapes: rectangle, square, circle, oval, arch (semicircular top), hexagon (flat top), or a custom SVG outline scaled to the finished width.
- Inner area = outer shape inset by the border width. The design SVG is fitted to the inner area's bounding box (scaled if needed, but its proportions must match within 1%) and clipped to the inner shape.
- Corners (turns over 15°): `square_blocks` gives each convex corner its own block; `mitred` (the default) cuts along the bisector. Concave corners are always mitred.
- Each run between corners is cut into equal segments so every piece fits the maximum size and aspect ratio (and the band width, for banded borders).
- `repeating` cycles the border glazes along each run, with the count adjusted so a run starts and ends on the first glaze (closed runs, like a circle, get a whole number of repeats); corner blocks take the last glaze. `banded` lists glazes outermost first. `solid` uses one glaze. `custom` is not generated: draw the border in the design and set the width to 0.
- Border pieces are regions with `"part": "border"`; they never merge with design regions, even of the same glaze, and specks merge into design neighbors first.
- Curved borders are stored as fine polylines for now (no true arcs yet).

## Printed cookie cutters (stage 10, print backend)

`opus cutters PIECES --project P -o FOLDER` (printer from the project, or `--machine`; the rolled-slab shrinkage of the project's clay body, or `--clay-body`):

1. Each piece is inset by half the joint clearance, then scaled by 1 / (1 − shrinkage) per axis, in the piece's own frame (X = layout X).
2. Cutter (sizes from `tooling` in `fabrication.json`, still placeholders): a press plate on the print bed and walls up to the wet tile thickness, so pressing until the plate meets the clay cuts through and sets the thickness. The piece ID stands up inside and stamps the back of the tile; the plate's outer face carries the ID and a ↔ arrow — lay the arrow along the slab's rolling direction. Text shrinks to fit (down to 2.5 mm) or is left off with a warning. Vent holes through the plate (`vent_hole_mm`, default 5 mm; one per `vent_area_mm2`, up to `vent_holes_max`) let air in so the tile releases and take a dowel to push it out; they keep 2 mm from the wall, 1.5 mm from the ID and 3 mm from each other, spread as far apart as the piece allows (set `vent_hole_mm` to 0 for none). With `press_plate: false` you get open cutters with a flange and no ID.
3. Cutters are printed plate-down; seen from above on the bed they match the front of the mosaic, and both text marks are mirrored so they read correctly where used.
4. Footprints are turned to their narrowest orientation and shelf-packed onto plates, glaze by glaze. One cutter per piece: spares are cut with the same cutter.

Output: `cutters/P-xxx.stl`, `plates/plate-NN.stl` and `.svg`, `cutters.json`. Meshes are closed (watertight) and byte-identical from run to run; files from an earlier run that are no longer produced are removed.

## CNC backends (stage 10: plaster pocket molds, direct clay cutting)

`opus cnc PIECES --project P -o FOLDER [--backend cnc_plaster_mold|cnc_direct_clay] [--machine M] [--clay-body B]` (backend, machine and clay body default to the project's; shrinkage comes from the clay body's `cast` calibration for plaster molds, `cnc_cut` for direct cutting). Run `opus check --write` first so spares are cut.

1. **Re-check, then stop or go.** The stage-7 corner check runs against the backend's smallest bit (the smallest with cut settings for plaster or leather-hard clay, else the smallest owned), plus the corner-radius rule, slab size against the work area, depth against Z travel and the gap between clay cuts against the bit. Any failure stops with the list and writes nothing.
2. Each piece is inset by half the joint clearance, **mirrored**, turned to its narrowest orientation, scaled by 1 / (1 − shrinkage) along the slab axes, and shelf-packed onto slabs glaze by glaze (sizes in `tooling`: `plaster_slab_mm` and `pocket_gap_mm`, `clay_slab_mm` and `clay_cut_gap_mm`, all placeholders).
3. Seen from above, every slab shows tile backs. **Plaster:** the pocket floor forms the tile's face; one pocket per piece, depth = wet tile thickness + `pocket_depth_extra_mm`; spares are cast again from the same pocket; the ID is engraved in the plaster beside the pocket (mark the cast tile by hand). Draft is not cut by a flat bit. **Direct cut:** the slab lies face down; one outline per tile including spares, cut outside the line through the slab (holes in a tile go on `CUT_INSIDE`: cut inside the line); the ID is engraved on the tile back. Lay the slab's rolling direction along X (the arrow under the slab).
4. Outlines are fitted back to lines and true arcs within the chord tolerance, so CAM gets a few clean segments.

Output: `slabs/slab-NN.dxf` (R12, mm; layers `SLAB`, `POCKET` or `CUT` + `CUT_INSIDE`, `ID` as single-stroke paths for engrave-on-path at `id_emboss_depth_mm`, `NOTE` not to be cut) and `.svg`, and `cnc.json` (every outline's slab, angle and offset; depth; bit; the placeholders in use, which the DXF and SVG also carry). Machine time is estimated only once cut settings exist for the bit. Engraving IDs with a flat 1/8" bit is barely readable: add a V-bit (`"style": "vbit"`, taken as 90°) to the machine profile and it is used for IDs. V-bits and ball bits never count as the bit that cuts pockets or outlines. Plaster walls between pockets must be at least 10 mm.

`opus outputs ... --cnc FOLDER` adds the slabs, cut length, casts and plaster removed to the bill of materials.

## Assembly map, glaze map, bill of materials

`opus outputs PIECES --project P -o FOLDER [--cutters CUTTER_FOLDER | --cnc CNC_FOLDER] [--paper letter|a4] [--face-up]`. Run `opus check --write` first so spares are counted.

- `assembly-map.pdf`: page 1 is an overview with the page grid and glaze legend; then the map at 1:1, tiled across sheets with 10 mm overlap, grey alignment crosses every 50 mm and a 100 mm bar on each page to confirm the printer kept 100% scale. Mirrored by default, because tiles are laid glazed side down on it (`--face-up` for a front view). Each piece shows its ID and glaze code; labels shrink to fit small pieces. `assembly-map.svg` is the same map as one sheet.
- `glaze-map.csv` (piece, glaze, name, code, fired color, area, spares, risk, panel, region) and `glaze-map.svg` (front view in fired colors where measured).
- `bom.json` / `bom.md`: pieces, spares and tiles per glaze, with the area to glaze (spares included); wet slab area and clay volume; and with `--cutters`, the cutter and plate count, plastic volume and weight, and a rough print time (plastic ÷ the printer's `volumetric_speed_mm3_s` × 1.3).

## Manufacturability check (stage 7)

`opus check` takes a piece file or a planar map and reports:

- **Violations** (exit code 1): area under the minimum, longest side over the maximum, aspect ratio over the maximum, parts narrower than the minimum feature width, corner gaps or interference from the CNC bit over the joint clearance, and pieces too big for the machine (wet size, plus cutter or mold walls).
- **Risk** per piece: factors (acute points, small or large area, high aspect, deep notch, corner gap, outer edge, panel corner, glaze flags) combined as 1 − Π(1 − weight) with the weights in `fabrication.json`, then a level and spare count from the rules.

The backend comes from the project (`--backend` overrides it). Corner checks use the smallest bit with cut settings for the material (else the smallest bit owned), scaled to fired size by the clay's shrinkage. With the 1/8" bit every 90° junction fails a 0.5 mm clearance; a 1/16" cleanup bit clears corners down to about 72°.
