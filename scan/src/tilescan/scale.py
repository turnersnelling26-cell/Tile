"""Straight-on pictures of the walls put together from the video, and the tile grid in them as a ruler. A video alone has no size: a doll's house and a house look the same.
One known size sets it, and the size of the tile that is there is the easiest one to know."""
from dataclasses import dataclass

import cv2
import numpy as np

FINE = 900  # px over the usual distance to the walls


@dataclass
class Sheet:
    """A wall as if photographed straight on. Pixel (column, row) is at `start` + column * step * right - row * step * up."""
    image: np.ndarray
    seen: np.ndarray  # where the video showed it
    start: np.ndarray
    right: np.ndarray
    up: np.ndarray
    step: float


def project(views, i, x):
    """Room points to pixels of picture i, and how far they are in front of the camera."""
    f, cx, cy, k = views.camera[2]
    c = x @ views.turns[i].T.astype(x.dtype) + views.moves[i].astype(x.dtype)
    z = np.where(c[..., 2] > 1e-6, c[..., 2], np.nan)
    a, b = c[..., 0] / z, c[..., 1] / z
    wide = a * a + b * b
    bend = 1 + k * wide
    # The bend of the lens is only known inside the picture. Far outside it the formula folds back in.
    return f * a * bend + cx, f * b * bend + cy, np.where(wide < 2 * (cx * cx + cy * cy) / (f * f), c[..., 2], -1)


def straighten(views, pictures, room, name, beyond=0.0) -> Sheet:
    """`beyond`: how much more to show, as a share, at each end that has no corner. The top of the tile may lie higher than the last point that was followed."""
    wall, (across, away, up) = room.walls[name], room.axes
    right, high = {"back": (across, up), "front": (-across, up), "left": (away, up), "right": (-away, up), "floor": (across, away), "ceiling": (across, -away)}[name]
    n = wall.normal
    high = high - n * (high @ n)
    high /= np.linalg.norm(high)
    right = np.cross(high, n)
    # As far as points were found on it, and on to the corners it has.
    a, b = wall.points @ right, wall.points @ high
    (a0, a1), (b0, b1) = np.percentile(a, [0.5, 99.5]), np.percentile(b, [0.5, 99.5])
    foot, ends = n * wall.at, set()
    for other in room.walls.values():
        for d, low, top in ((right, a0, a1), (high, b0, b1)):
            slope = other.normal @ d
            if abs(slope) < 0.9:
                continue
            at = (other.at - other.normal @ foot) / slope
            if d is right:
                a0, a1 = (at, a1) if slope > 0 else (a0, at)
            else:
                b0, b1 = (at, b1) if slope > 0 else (b0, at)
            ends.add((d is right, bool(slope > 0)))
    more_a, more_b = beyond * (a1 - a0), beyond * (b1 - b0)
    a0, a1 = a0 - more_a * ((True, True) not in ends), a1 + more_a * ((True, False) not in ends)
    b0, b1 = b0 - more_b * ((False, True) not in ends), b1 + more_b * ((False, False) not in ends)
    middle = np.median(views.places, 0)
    step = np.median(np.linalg.norm(np.concatenate([p.points for p in room.walls.values()]) - middle, axis=1)) / FINE
    w, h = int(min(4000, (a1 - a0) / step)), int(min(4000, (b1 - b0) / step))
    start = foot + right * a0 + high * b1
    x = (start + np.arange(w)[None, :, None] * step * right - np.arange(h)[:, None, None] * step * high).astype(np.float32)
    image, best = np.zeros((h, w, 3), np.uint8), np.zeros((h, w), np.float32)
    for j in range(0, len(views.which), max(1, len(views.which) // 45)):
        u, v, z = project(views, j, x)
        W, H = views.camera[:2]
        ok = (z > 0) & (u > 8) & (v > 8) & (u < W - 8) & (v < H - 8)
        if not ok.any():
            continue
        to = views.places[j] - x
        far = np.linalg.norm(to, axis=2)
        score = np.where(ok, np.abs(to @ n.astype(np.float32)) / far ** 3, 0).astype(np.float32)  # near and square on is best
        take = score > best
        if take.any():
            got = cv2.remap(pictures[views.which[j]], np.nan_to_num(u, nan=-1).astype(np.float32) - 0.5, np.nan_to_num(v, nan=-1).astype(np.float32) - 0.5, cv2.INTER_LINEAR)
            image[take], best[take] = got[take], score[take]
    return Sheet(image, best > 0, start, right, high, step)


def _alike(gray, seen, axis):
    """How alike the wall is to itself when moved along this direction by 0, 1, 2 ... px: it peaks at every whole tile."""
    if axis == 0:
        gray, seen = gray.T, seen.T
    # Joints across the direction stay; those along it, shading and glare go. Faint joints count as much as strong ones.
    edge = cv2.Sobel(cv2.GaussianBlur(gray, (0, 0), sigmaX=1.6, sigmaY=2.5), cv2.CV_32F, 2, 0, ksize=3)
    inside = cv2.erode(seen.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(np.float32)
    near = np.sqrt(cv2.blur(edge * edge, (61, 61))) + 0.3
    edge = np.clip(edge / near, -2.5, 2.5) * inside
    n = edge.shape[1]
    f, m = np.fft.rfft(edge, 2 * n), np.fft.rfft(inside, 2 * n)
    top = np.fft.irfft((np.abs(f) ** 2).sum(0), 2 * n)[:n]
    count = np.fft.irfft((np.abs(m) ** 2).sum(0), 2 * n)[:n]
    if count[0] < 20000:
        return None
    like = top / np.maximum(count, 1)
    last = int(np.argmax(np.append(count, 0) <= 0.1 * count[0]))
    return like[:last] / like[0], float(count[0])


def _comb(like, p):
    """Alike at every multiple of p, and not halfway between."""
    k = np.arange(1, min(8, int((len(like) - 1) / p)) + 1)
    if not len(k):
        return np.nan
    lag = np.arange(len(like))
    return np.interp(k * p, lag, like).mean() - max(0, np.interp((k - 0.5) * p, lag, like).mean())


def _shared(curves):
    """The spacing that suits all these walls, how clear it is, and the spacing each wall has by itself."""
    curves = [c for c in curves if c is not None]
    if not curves:
        return None
    weight = np.array([c[1] for c in curves])
    tries = np.arange(0.035 * FINE, max(len(c[0]) for c in curves) / 2.2, 0.25)

    def score(p):
        got = np.array([_comb(c[0], p) for c in curves])
        ok = ~np.isnan(got)
        return (got[ok] * weight[ok]).sum() / weight.sum() if ok.any() else -1

    all_ = np.array([score(p) for p in tries])
    i = int(np.argmax(all_))
    # Two or three tiles together repeat as well as one does. Half a tile, as in running bond, repeats only half as well.
    for part in (3, 3, 2, 2, 2):
        j = int(np.argmin(np.abs(tries - tries[i] / part)))
        around = slice(max(0, j - 4), j + 5)
        if tries[i] / part >= tries[0] and all_[around].max() > 0.8 * all_[i]:
            i = around.start + int(np.argmax(all_[around]))
    p, own = tries[i], []
    # In running bond the ends of the joints of the next row show halfway. Then every second place is much more alike than those between, and the tile is twice as long.
    odd, even = (sum(w * np.interp(np.arange(first, 9, 2) * p, np.arange(len(c)), c, right=0).sum() for c, w in curves) for first in (1, 2))
    if odd < 0.75 * even:
        p *= 2
    fine = np.arange(p * 0.97, p * 1.03, 0.05)
    p = fine[int(np.argmax([score(q) for q in fine]))]
    for c in curves:
        got = [_comb(c[0], q) for q in fine]
        if len(c[0]) > 2.2 * p and max(got) > 0.5 * all_[i]:
            own.append(float(fine[int(np.argmax(got))]))
    return float(p), float(all_[i]), own


@dataclass
class Grid:
    """One tile and one joint, in the scan's own units; None where nothing repeats clearly."""
    across: float | None
    up: float | None
    clear: tuple  # how clearly it repeats, 0 to 1
    apart: float  # how much the walls disagree about it, as a share


CLEAR = 0.08


def grid(sheets) -> Grid:
    """Of walls that have the same tile."""
    got = [_shared([_alike(cv2.cvtColor(s.image, cv2.COLOR_BGR2GRAY), s.seen, axis) for s in sheets]) for axis in (1, 0)]
    step = sheets[0].step
    good = [g if g and g[1] > CLEAR else None for g in got]
    apart = max([max(g[2]) / min(g[2]) - 1 for g in good if g and len(g[2]) > 1], default=0.0)
    return Grid(*(g and g[0] * step for g in good), tuple(round(g[1], 2) if g else 0.0 for g in got), apart)


def by_tile(g: Grid, tile, guess):
    """mm for one unit of the scan, from the size of a tile, and how far its two directions disagree. Where a third (rows moved by a third), a half, two or three tiles were taken for one, the proportions of the tile
    and a rough guess of the size (mm for one unit) tell."""
    ways = [(1.0, 1.0), (0.5, 1), (2, 1), (1, 0.5), (1, 2), (0.5, 0.5), (2, 2), (1 / 3, 1), (1, 1 / 3), (3, 1), (1, 3)]
    best = None
    for a, b in ways:
        each = [t / (n * f) for t, n, f in zip(tile, (g.across, g.up), (a, b)) if n]
        apart = max(each) / min(each) - 1
        by = float(np.mean(each))
        cost = 5 * apart + abs(np.log(by / guess)) + (0 if (a, b) == (1, 1) else 0.1 if 1 / 3 not in (a, b) and 3 not in (a, b) else 0.2)
        if best is None or cost < best[0]:
            best = (cost, by, apart)
    return best[1:]
