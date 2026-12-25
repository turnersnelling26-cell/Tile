# Scanning a room

From a phone video of a shower to its walls, floor and corners, on this PC and without a paid service. Code in `scan/` (Python), used from **Scan a room** on the start page and the MCP tool `scan_space`. **Tried on made-up videos and made-up scan files only.** No video of a real room
has been through it, so every number below is a best case until one has.

## What was tried, and what it is good for

| Route | Result | Use |
|---|---|---|
| **Follow points through the video, work out where the camera was, fit flat walls** (`track.py`, `cameras.py`, `room.py`, `flatten.py`) | On tiled walls the width was 0.0 to 0.8% off with no glass in the way, see the table | The main route |
| **The old tile as a ruler** (`scale.py`) | Each wall is put together straight on from the video; the spacing of the joints is read off it, within 0.3% in proportion and the same on all walls within 0.5 to 2% | Sets the size: a video alone has none. The user only says which tile it is |
| **Room scans from phone apps** (`mesh.py`), OBJ and PLY | A made-up scan of a box with 8 mm of noise comes back within 10 mm | Has its own size. Best where the phone has a depth sensor. USDZ and DXF are not read yet |
| **A depth model that looks at single pictures** (`tools/try_depth.py`): Depth Anything V2 Small on this PC's graphics card, 0.2 s a picture | Depth 1 to 3% off (worst picture 10%), walls turned by 2 to 8 degrees (worst 66), and that with scale and shift set from the true room, which a real scan does not have | Not for sizes. Worth adding for **bare painted walls**, where the main route fails and this was at its best (1.1%, 2 degrees) |

`try_depth.py` needs `onnxruntime-directml` and the model file (99 MB, `onnx-community/depth-anything-v2-small` on Hugging Face), which are not part of the setup.

Licenses as stated by their publishers on 2026-12-24: COLMAP (`pycolmap`) BSD, OpenCV Apache 2.0, ONNX Runtime MIT. Depth Anything V2 Small, its small metric model for rooms, Depth Anything 3 Small and MapAnything's
Apache version are Apache 2.0. Depth Anything V2 Base and Large, MoGe 2 and VGGT-1B may not be used commercially, so they are out. The model is not installed or part of the app.

## How it was measured

`app/tools/film.ts` carries a camera through rooms of our own with odd sizes, 120 pictures a second, with the sway of a hand. `scan/tools/make_video.py` makes a phone's video of it: blur while the shutter is open, rows read one after another,
roll, noise, changing exposure, compression. `scan/tools/compare.py` scans it and compares. Three kinds: *easy* (bright, steady), *usual*, *hard* (dark, 1/40 s, very noisy, 5 Mbit/s). The rooms: *alcove*, white 3 x 6 in running bond with a niche; *tub*, 4 1/4 in square
tile behind a glass panel; *open*, the same without the glass; *plain*, painted walls over a tiled floor. All are 18 to 21 s long, 720 x 1280.

"Says" is how far off the scan itself says it may be.

| Video | Width found | True (between tile faces) | Off | Says | Everything, by the camera's path | Camera places, middle (worst) | Remarks |
|---|---|---|---|---|---|---|---|
| alcove easy | 1509 mm | 1509 mm | 0.0% | 2.2% | -0.5% | 1 (2) mm | tile read as 155.4 x 79.2, true 155.4 x 79.2 |
| alcove usual | 1505 | 1509 | 0.2% | 2.8% | -1.1% | 5 (9) mm | |
| alcove hard | refused | 1509 | - | - | - | - | about 40% of the video usable, one wall found |
| open usual | 1500 | 1513 | 0.8% | 3.1% | -2.8% | 5 (11) mm | no floor found |
| tub usual (glass) | 1487 | 1513 | 1.7% | 3.9% | -1.9% | 6 (24) mm | no floor found |
| tub hard (glass) | refused | 1513 | - | - | - | - | no walls found. Not run again since the first version |
| plain easy, plain usual | refused | 2417 | - | - | - | - | no walls found, after 4 minutes. Not run again since the first version |

"Everything" is how much too large or small the whole scan is, by how far the camera went. It is the harder test, and still within what the scan says of itself.
Every width that was given lies within what the scan said. But these are one run for each video, in rooms whose look was known while the program was being written.
One earlier version was up to 1.7% off while claiming 1.4%, which is why it now never claims better than 2%.

**Two faults of the first version, found on 2026-12-24.** (1) Whether a point was seen from far enough apart was judged against whichever sighting came first, and their order is a matter of chance. Up to half the points of
the side walls were lost that way, in some runs a whole wall. Now the widest angle between any two counts. Reading one short test video 14 times on a busy PC gave the same walls every time and the width within 0.1%;
only the upper corners moved, by up to 1.9% of the width. (2) A tile seen clearly in one direction only
(the dark alcove) could be miscounted: the scan was four times too large and said 5%. Now the tile has to be seen both ways to set the size, and a video of which less than half can be used and that shows one wall is refused.

## What this means for filming

1. **Tile, even plain white tile, is easy; bare walls are not.** A few strips of painter's tape on a painted wall would give it something to follow (our advice, not tried).
2. **Film past glass, not through it.** The same tub is measured clearly worse through a glass panel. Open the door or stand inside it.
3. **Walk, do not only turn.** From one spot nothing can be measured, and the scan refuses.
4. **Light and slow.** In the dark video whole walls were lost. The scan says so, with the second at which it lost its way and what to film again (`film_again` in `scan.py`).
5. A shaky or rolling phone, changing exposure and the rolling shutter did little harm.

## How it works, and its limits

- Two pictures of a tiled wall match just as well one tile further, which ruins the usual way of matching pictures. So points are followed from each picture to the next, where they move much less than a tile, and set right against the last picture kept.
- Small mistakes add up along the way and bend a straight wall. `flatten.py` solves cameras, points and walls once more with the points of each wall held to one plane.
- Rooms are taken to be boxes with corners within 8 degrees of square. A neo-angle shower, a curved wall or a sloped ceiling is not understood yet. The walls are taken where the *tile face* is, not the board behind it.
- "between walls" means both sides were seen. "Seen to here" is only as far as points were found: the top of the tile and the front edge of the side walls are too short that way (alcove: 2058 mm of 2143, 958 of 958), so they have to be confirmed on the picture.
- Without a tile or a known size, it guesses from a phone held at 1.5 m and says 20%.
- `steps` in the result are flat faces in front of or behind a wall. `scanHints` in the app makes suggestions of them: a niche (alcove usual: 13 1/4 x 10 3/4 in, 3 1/2 in deep; true 14 x 12 x 3 1/2), a curb, the rim of a tub. Benches, windows, doors,
  drains, valves and shower heads are not found: the user, or an LLM looking at the pictures, marks them.
- It never claims better than 2% (`LEAST` in `scan.py`). A width of 60 in is then right within about 1 1/4 in: enough to design and estimate, **not to cut or order**.
- It takes 1 to 3 minutes on this PC, on the processor. Only one is read at a time.
- Photos cannot be used in place of a video: following points needs the pictures between.

## In the app

- **Send it from your phone** (`app/server/phone.ts`): the screen shows a code, the phone opens a page that shows how to film and sends the video, and the scan starts by itself. The width between the walls can be typed on the phone; it then sets the size
  (`width` in `scan.json`), here and in `scan_space`. Tried with a browser made to act as an iPhone on this PC. **Not tried: a real phone, real Wi-Fi, and the question the Windows firewall asks the first time.**
- An iPhone's kind of file is read: the made-up test film as HEVC, 10 bit, stored sideways with a note to turn it, gave a width of 1506 mm; the plain one gave 1509, true is 1500 (2026-12-24, one run, made with ffmpeg).
- `app/server/scans.ts` keeps each video in `jobs/_scans/<id>/`, runs `python -m tilescan --progress` on it and tells the windows how far it is. Deleting a scan deletes its video. A video of several GB goes straight to the disk.
- `app/src/core/scanned.ts` makes the job. The scan stays in its own measure; a **ruler** (the tile on the wall, or one measured size) turns it into mm, and can be changed at any time. **Nothing is built on a guessed size.**
- The room is a box with square corners there: a video cannot tell a wall that leans from its own error. Its sides are dragged on the straight-on pictures of the walls (which show 20% more than was found, for the top and the front), its corners on the video.
- Sizes from the video are rounded to 1/4 in or 5 mm. A typed one stays as typed.
- The notes of the job say the sizes are from a video, how far off they may be, and to measure before cutting; the installer's package prints that first.
- The job gets up to two saved views, **As in the video**, from where the phone was. In the alcove the new design seen from there matched the video in corners, drain, niche and valve.
- **Before and after** (`core/before.ts`, job file version 33): each of those views keeps its frame of the video (`before`). In the 3D view a slider passes from the old room to the new design; in the client's presentation a picture made of that view stands beside the frame;
  `look` with `before` gives both side by side. The roll of the hand and a lens that is off its middle are left out, so lines can miss each other by a few pixels, and by more where sizes were corrected after the scan. Jobs made from a scan before this have no frame. An approval does not keep the frame again.
- **Until they are taped**, width, depth and height are marked as "from the scan" with how far off they may be, wherever something is cut or ordered (`core/taped.ts`). Typing the taped size there stretches the drawing to it.
- Sizes are to the face of the tile that is there now. **List what comes out** (Setting) shows how much each size gains when old tile and board come out and new board goes in; **Redraw to the new board** there takes the drawing along (`toBoard` in `install/tape.ts`), and those sizes wait for the tape again.

## Trying it without the app

```powershell
.venv\Scripts\python.exe -m tilescan room.mp4 --tile 155.4x79.2 --out room.json --pictures folder
```

`--tile` is a wall tile with one joint, in mm; `--width` a measured width instead. The folder gets each wall straight on, and the room drawn over six pictures of the video. The result has the corners as `app/` has them (x right along the back wall, the room between
y = -depth and 0, z up, mm) and where the camera was for each picture, for the before and after view.

To repeat the comparison: `node tools/film.ts ../scan/runs` in `app/`, then `scan/tools/make_video.py scan/runs alcove usual` and so on, then `scan/tools/compare.py scan/runs`.
