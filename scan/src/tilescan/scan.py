"""From a video to a room: walls, floor, corners, sizes, how far off they may be, and what to film again."""
import json
from pathlib import Path

import cv2
import numpy as np

from . import cameras, flatten, room, scale, track

HELD = 1500.0  # mm: about how high a phone is held. Our own guess, only used until a size is known.
LEAST = 0.02  # no scan is said to be better than this: made-up videos were up to 1.7% off without any sign of it (docs/SCAN.md)
WALLS = ("back", "left", "right", "front")
ENDS = {"width": ("left", "right"), "depth": ("back", "front"), "height": ("floor", "ceiling")}


def outline(found: room.Room):
    """The room in its own directions: x right along the back wall, y away from the camera, z up, from the back left corner on the floor (as `app/` has it)."""
    axes, have = found.axes, found.walls
    spots = np.concatenate([p.points for p in have.values()])
    low = np.percentile(spots @ axes.T, 0.5, axis=0)
    high = np.percentile(spots @ axes.T, 99.5, axis=0)

    def plane(name, normal, at):
        return (have[name].normal, have[name].at) if name in have else (normal, at)

    # A side that was not found ends where the last points were seen.
    side = {"left": plane("left", axes[0], low[0]), "right": plane("right", -axes[0], -high[0]), "back": plane("back", -axes[1], -high[1]),
            "front": plane("front", axes[1], low[1]), "floor": plane("floor", axes[2], low[2]), "ceiling": plane("ceiling", -axes[2], -high[2])}

    def meet(*names):
        return np.linalg.solve(np.array([side[n][0] for n in names]), np.array([side[n][1] for n in names]))

    zero = meet("back", "left", "floor")
    corners = {f"{a} {b} {c}": meet(a, b, c) for a in ("back", "front") for b in ("left", "right") for c in ("floor", "ceiling")}
    return zero, {k: (v - zero) @ axes.T for k, v in corners.items()}


def size_of(c):
    """Width, depth and height, each between the middles of opposite sides."""
    def gap(axis, one, other):
        return float(np.mean([v[axis] for k, v in c.items() if one in k.split()]) - np.mean([v[axis] for k, v in c.items() if other in k.split()]))
    return {"width": gap(0, "right", "left"), "depth": gap(1, "back", "front"), "height": gap(2, "ceiling", "floor")}


def drawn_over(views, picture, i, corners):
    """The edges of the room drawn over a picture of the video, to see at a glance whether they fit. `corners` in the scan's own directions."""
    out = picture.copy()
    for a in corners:
        for b in corners:
            if a < b and len(set(a.split()) & set(b.split())) == 2:
                line = corners[a] + np.linspace(0, 1, 60)[:, None] * (corners[b] - corners[a])
                u, v, z = scale.project(views, i, line)
                for k in range(59):
                    if z[k] > 0 and z[k + 1] > 0 and max(abs(u[k]), abs(v[k]), abs(u[k + 1]), abs(v[k + 1])) < 5000:
                        cv2.line(out, (int(u[k]), int(v[k])), (int(u[k + 1]), int(v[k + 1])), (60, 60, 255), 3, cv2.LINE_AA)
    return out


def scan(path, tile=None, known=None, folder=None):
    """`tile`: (width, height) in mm of a tile on the walls with one joint. `known`: ("width", 1524.0), a size that was measured. `folder`: where to put pictures of the walls."""
    tracks = track.follow(path)
    views = cameras.solve(tracks)
    found = room.find(views.points, views.turns, views.places)
    reach = np.median(np.linalg.norm(views.points - np.median(views.places, 0), axis=1))
    views = flatten.flatten(views, list(found.walls.values()), reach)
    found = room.find(views.points, views.turns, views.places)
    sheets = {n: scale.straighten(views, tracks.pictures, found, n) for n in found.walls}
    grid = scale.grid([sheets[n] for n in found.walls if n in WALLS])
    zero, corners = outline(found)
    sizes = size_of(corners)
    unsure, warn = LEAST, []
    low = found.walls.get("floor")
    held = float(np.median(views.places @ low.normal - low.at)) if low is not None else float(np.median(views.places @ found.axes[2]) - zero @ found.axes[2])
    by, how = HELD / held, "guess"
    if known:
        name, mm = known
        if any(e not in found.walls for e in ENDS[name]):
            raise ValueError(f"The {name} cannot set the size, because the video does not show both sides of it.")
        by, how = mm / sizes[name], "known size"
    elif tile and (grid.across or grid.up):
        (by, apart), how = scale.by_tile(grid, tile, by), "tile"
        unsure = max(unsure, LEAST + apart)
        if apart > 0.04:
            warn.append("The tile in the video does not have the proportions of the tile given. Check its size, and which way it is laid.")
    else:
        unsure = 0.2
        if tile:
            warn.append("No regular tile was found on the walls, so the tile could not set the size.")
    unsure = max(unsure, LEAST + grid.apart)
    solved = len(views.which) / len(tracks.pictures)
    if solved < 0.9:
        warn.append(f"Only {solved:.0%} of the video could be used. Film again, slower, and keep something other than bare wall in view.")
        unsure = max(unsure, 0.05)
    if len(views.points) < 700:
        warn.append("There is little to follow in this video. Put a few strips of painter's tape on bare walls and film again.")
        unsure = max(unsure, 0.05)
    if np.median(tracks.light) < 50:
        warn.append("The video is dark. Switch on every light and film again.")
    if tracks.lost:
        warn.append("The camera moved too fast at " + ", ".join(f"{s} s" for s in sorted({round(s) for s in tracks.lost})) + ".")
    for name in ("back", "left", "right", "floor"):
        if name not in found.walls:
            warn.append(f"No {'floor' if name == 'floor' else name + ' wall'} was found.")
    if folder:
        Path(folder).mkdir(parents=True, exist_ok=True)
        for n, s in sheets.items():
            cv2.imwrite(str(Path(folder) / f"{n}.jpg"), s.image)
        own = {k: zero + c @ found.axes for k, c in corners.items()}
        for n, i in enumerate(np.linspace(0, len(views.which) - 1, 6).round().astype(int)):
            cv2.imwrite(str(Path(folder) / f"over-{n + 1}.jpg"), drawn_over(views, tracks.pictures[views.which[i]], i, own))
    return {
        "mm": by, "sizedBy": how, "about": round(unsure, 3), "warnings": warn,
        "sizes": {k: {"mm": round(v * by, 1), "between": "walls" if all(e in found.walls for e in ENDS[k]) else "seen to here"} for k, v in sizes.items()},
        "corners": {k: np.round(v * by, 1).tolist() for k, v in corners.items()},
        "walls": sorted(found.walls),
        "steps": [{"wall": p.name, "in": round(float(np.median(p.points @ found.walls[p.name].normal) - found.walls[p.name].at) * by, 1),
                   "low": np.round((np.percentile((p.points - zero) @ found.axes.T, 3, axis=0)) * by, 1).tolist(), "high": np.round((np.percentile((p.points - zero) @ found.axes.T, 97, axis=0)) * by, 1).tolist()}
                  for p in found.steps],
        "tile": {"across": grid.across and round(grid.across * by, 2), "up": grid.up and round(grid.up * by, 2), "clear": grid.clear, "apart": round(grid.apart, 4)},
        "camera": {"width": views.camera[0], "height": views.camera[1], "lens": [round(float(p), 5) for p in views.camera[2]]},
        "pictures": [{"at": round(tracks.times[k], 3), "from": np.round((p - zero) @ found.axes.T * by, 1).tolist(), "turn": np.round(r @ found.axes.T, 6).tolist()}
                     for k, p, r in zip(views.which, views.places, views.turns)],
    }


def save(result, path):
    Path(path).write_text(json.dumps(result, indent=1), encoding="utf-8", newline="\n")
