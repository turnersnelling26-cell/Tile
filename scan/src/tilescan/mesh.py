"""Room scans exported by phone apps: OBJ, and PLY as text or binary. Those made with a depth sensor carry their own size, so no known length is needed.
The files do not say which way is up or in which unit they are; both are worked out here, and said."""
from pathlib import Path

import numpy as np

from . import room

KINDS = {"char": "i1", "int8": "i1", "uchar": "u1", "uint8": "u1", "short": "i2", "int16": "i2", "ushort": "u2", "uint16": "u2", "int": "i4", "int32": "i4", "uint": "u4", "uint32": "u4",
         "float": "f4", "float32": "f4", "double": "f8", "float64": "f8"}
UNITS = {"m": 1000.0, "cm": 10.0, "mm": 1.0, "ft": 304.8, "in": 25.4}


def read_obj(text):
    v, f = [], []
    for line in text.splitlines():
        w = line.split()
        if not w:
            continue
        if w[0] == "v":
            v.append([float(c) for c in w[1:4]])
        elif w[0] == "f":
            i = [int(c.split("/")[0]) for c in w[1:]]
            i = [k - 1 if k > 0 else len(v) + k for k in i]
            f += [(i[0], i[k], i[k + 1]) for k in range(1, len(i) - 1)]
    return np.array(v, float).reshape(-1, 3), np.array(f, int).reshape(-1, 3)


def read_ply(data):
    end = data.find(b"end_header")
    if not data.startswith(b"ply") or end < 0:
        raise ValueError("This is not a PLY file.")
    body = data.index(b"\n", end) + 1
    form, parts = "", []
    for line in data[:end].decode("ascii", "replace").splitlines():
        w = line.split()
        if w[:1] == ["format"]:
            form = w[1]
        elif w[:1] == ["element"]:
            parts.append((w[1], int(w[2]), []))
        elif w[:1] == ["property"]:
            parts[-1][2].append(w[1:])
    v, f = np.zeros((0, 3)), []
    text = form == "ascii"
    order = ">" if form == "binary_big_endian" else "<"
    rows = iter(data[body:].decode("ascii", "replace").splitlines()) if text else None
    for name, count, props in parts:
        lists = any(p[0] == "list" for p in props)
        if text:
            got = [next(rows).split() for _ in range(count)]
        elif not lists:
            kind = np.dtype([(p[1], order + KINDS[p[0]]) for p in props])
            got = np.frombuffer(data, kind, count, body)
            body += kind.itemsize * count
        else:
            got = []
            for _ in range(count):
                row = []
                for p in props:
                    many = 1
                    if p[0] == "list":
                        t = np.dtype(order + KINDS[p[1]])
                        many = int(np.frombuffer(data, t, 1, body)[0])
                        body += t.itemsize
                        row.append(many)
                    t = np.dtype(order + KINDS[p[2] if p[0] == "list" else p[0]])
                    row += np.frombuffer(data, t, many, body).tolist()
                    body += t.itemsize * many
                got.append(row)
        if name == "vertex":
            names = [p[-1] for p in props]
            v = np.array([[float(r[names.index(c)]) for c in "xyz"] for r in got]) if text else np.stack([got[c].astype(float) for c in "xyz"], 1)
        elif name == "face" and len(props) == 1:
            for r in got:
                i = [int(c) for c in r[1:]]
                f += [(i[0], i[k], i[k + 1]) for k in range(1, len(i) - 1)]
    return v, np.array(f, int).reshape(-1, 3)


def _spread(v, f, count, rng):
    """Points spread evenly over the triangles: a scan has few corners on a large flat wall."""
    if not len(f):
        return v if len(v) <= count else v[rng.choice(len(v), count, replace=False)]
    a, b, c = (v[f[:, i]] for i in range(3))
    size = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    k = rng.choice(len(f), count, p=size / size.sum())
    s, t = np.sqrt(rng.random(count)), rng.random(count)
    return a[k] * (1 - s)[:, None] + b[k] * (s * (1 - t))[:, None] + c[k] * (s * t)[:, None]


def scan(path, unit=None):
    """`unit`: m, cm, mm, ft or in, when the user knows it. Otherwise the one that gives a room of ordinary height."""
    from .scan import ENDS, outline, size_of
    path = Path(path)
    kind = path.suffix.lower()
    if kind == ".obj":
        v, f = read_obj(path.read_text(encoding="utf-8", errors="replace"))
    elif kind == ".ply":
        v, f = read_ply(path.read_bytes())
    else:
        raise ValueError("Room scans can be read as OBJ or PLY. Export the scan again in one of those from the phone app.")
    if len(v) < 8:
        raise ValueError("There is hardly anything in this file.")
    points = _spread(v, f, 20000, np.random.default_rng(1))
    # Phone apps write y up or z up. At the bottom there is a large flat face, the floor; but where the front was left open the back wall looks the same from its side, and can be larger.
    # So it also counts how close to an ordinary height the room would be, and that y up is written more often. The weights are our own.
    ways = []
    for up in ([0, 1, 0], [0, 0, 1]):
        up = np.array(up, float)
        level = points @ up
        size = np.ptp(np.percentile(level, [1, 99]))
        by = UNITS[unit] if unit else min(UNITS.values(), key=lambda m: abs(np.log(size * m / 2200)) + (0 if m == 1000 else 0.4))
        ways.append((up, by, np.mean(np.abs(level - np.percentile(level, 1)) < 0.02 * np.ptp(level)), abs(np.log(size * by / 2300))))
    most = max(w[2] for w in ways)
    up, by, _, _ = max(ways, key=lambda w: w[2] / most - w[3] + 0.15 * w[0][1])
    middle = np.median(points, 0)
    # As if somebody stood in the middle and looked at the longest wall.
    side = np.linalg.svd(np.cov(((points - middle) - np.outer((points - middle) @ up, up)).T))[0]
    away = side[:, 1] / np.linalg.norm(side[:, 1])
    turn = np.stack([np.cross(-up, away), -up, away])[None]
    found = room.find(points, turn, middle[None])
    if "back" not in found.walls or ("front" in found.walls and found.walls["front"].count > 1.3 * found.walls["back"].count):
        found = room.find(points, turn * np.array([-1, 1, -1])[None, :, None], middle[None])
    zero, corners = outline(found)
    return {"mm": by, "sizedBy": "the file" if unit else "the file, unit guessed", "about": 0.02, "warnings": [f"No {n} was found." for n in ("floor",) if n not in found.walls],
            "sizes": {k: {"mm": round(s * by, 1), "between": "walls" if all(e in found.walls for e in ENDS[k]) else "seen to here"} for k, s in size_of(corners).items()},
            "corners": {k: np.round(c * by, 1).tolist() for k, c in corners.items()}, "walls": sorted(found.walls)}
