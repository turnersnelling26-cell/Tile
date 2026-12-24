# Scanning a room

From a phone video of a shower to its walls, floor and corners, on this PC and without a paid service. Code in `scan/` (Python). **Tried on made-up videos and made-up scan files only.** No video of a real room
has been through it, so every number below is a best case until one has.

## What was tried, and what it is good for

| Route | Result | Use |
|---|---|---|
| **Follow points through the video, work out where the camera was, fit flat walls** (`track.py`, `cameras.py`, `room.py`, `flatten.py`) | On tiled walls the width was 0.1 to 1.1% off with no glass in the way, see the table | The main route |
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

| Video | Width found | True (between tile faces) | Off | Says | Camera places, middle (worst) | Remarks |
|---|---|---|---|---|---|---|
| alcove easy | 1507 mm | 1509 mm | 0.1% | 2.6% | 1 (3) mm | tile read as 155.5 x 79.2, true 155.4 x 79.2 |
| alcove usual | 1502 | 1509 | 0.5% | 3.0% | 5 (9) mm | |
| alcove hard | no side walls | 1509 | - | 5% | 14 (104) mm | 39% of the video usable; it says to film again |
| open easy | 1508 | 1513 | 0.3% | 2.7% | 2 (9) mm | |
| open usual | 1496 | 1513 | 1.1% | 3.1% | 5 (11) mm | |
| tub easy (glass) | 1486 | 1513 | 1.7% | 4.4% | 12 (34) mm | |
| tub usual (glass) | 1468 | 1513 | 2.9% | 4.1% | 7 (25) mm | |
| tub hard (glass) | refused | 1513 | - | - | - | no walls found |
| plain easy, plain usual | refused | 2417 | - | - | - | no walls found, after 4 minutes; plain hard was not run to the end |

The width is the only size compared so far. Every width that was given lies within what the scan said. But these are one run for each video, in rooms whose look was known while the program was being written.
One earlier version was up to 1.7% off while claiming 1.4%, which is why it now never claims better than 2%.

## What this means for filming

1. **Tile, even plain white tile, is easy; bare walls are not.** A few strips of painter's tape on a painted wall would give it something to follow (our advice, not tried).
2. **Film past glass, not through it.** The same tub is measured clearly worse through a glass panel. Open the door or stand inside it.
3. **Walk, do not only turn.** From one spot nothing can be measured, and the scan refuses.
4. **Light and slow.** In the dark video whole walls were lost. The scan says so, with the second at which it lost its way.
5. A shaky or rolling phone, changing exposure and the rolling shutter did little harm.

## How it works, and its limits

- Two pictures of a tiled wall match just as well one tile further, which ruins the usual way of matching pictures. So points are followed from each picture to the next, where they move much less than a tile, and set right against the last picture kept.
- Small mistakes add up along the way and bend a straight wall. `flatten.py` solves cameras, points and walls once more with the points of each wall held to one plane.
- Rooms are taken to be boxes with corners within 8 degrees of square. A neo-angle shower, a curved wall or a sloped ceiling is not understood yet. The walls are taken where the *tile face* is, not the board behind it.
- "between walls" means both sides were seen. "Seen to here" is only as far as points were found: the top of the tile and the front edge of the side walls are too short that way (alcove: 2058 mm of 2143, 958 of 958), so they have to be confirmed on the picture.
- Without a tile or a known size, it guesses from a phone held at 1.5 m and says 20%.
- `steps` in the result are flat faces in front of or behind a wall: hints for a niche, bench or tub, not yet sorted out from noise.
- It never claims better than 2% (`LEAST` in `scan.py`). A width of 60 in is then right within about 1 1/4 in: enough to design and estimate, **not to cut or order**.
- It takes 1 to 3 minutes on this PC, on the processor.

## Trying it

```powershell
.venv\Scripts\python.exe -m tilescan room.mp4 --tile 155.4x79.2 --out room.json --pictures folder
```

`--tile` is a wall tile with one joint, in mm; `--width` a measured width instead. The folder gets each wall straight on, and the room drawn over six pictures of the video. The result has the corners as `app/` has them (x right along the back wall, the room between
y = -depth and 0, z up, mm) and where the camera was for each picture, for the before and after view.

To repeat the comparison: `node tools/film.ts ../scan/runs` in `app/`, then `scan/tools/make_video.py scan/runs alcove usual` and so on, then `scan/tools/compare.py scan/runs`.
