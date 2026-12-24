"""Flat walls, floor and ceiling through the points, and the corners where they meet. Rooms are taken to be boxes with corners near 90 degrees (up to 8 off); each wall keeps the
direction it was found in, so a corner that is out of square stays so."""
from dataclasses import dataclass, field

import numpy as np

TRUE_TO = np.cos(np.radians(8))
NEAR = 0.015  # of the usual distance to the walls: how far from a plane its points may lie
SHARE = 0.012  # of all points, for a plane to count


@dataclass
class Plane:
    normal: np.ndarray  # into the room
    at: float  # normal . x = at
    count: int
    rough: float  # how far points lie from it, middle value
    points: np.ndarray
    name: str = ""


@dataclass
class Room:
    axes: np.ndarray  # rows: right, away, up, as seen from where the camera mostly looked
    walls: dict  # back, left, right, front, floor, ceiling: those that were found
    steps: list = field(default_factory=list)  # flat faces in front of or behind a wall: a niche, bench, curb, tub or cabinet, perhaps

    def corner(self, *names):
        """Where three of them meet."""
        p = [self.walls[n] for n in names]
        return np.linalg.solve(np.array([q.normal for q in p]), np.array([q.at for q in p]))


def _fit(p):
    """The plane nearest to the points, without letting a few far ones pull it."""
    for _ in range(4):
        mid = p.mean(0)
        n = np.linalg.svd(p - mid, full_matrices=False)[2][2]
        far = np.abs((p - mid) @ n)
        keep = far < max(3 * np.median(far), 1e-9)
        if keep.all() or keep.sum() < 10:
            break
        p = p[keep]
    return n, float(n @ mid)


def planes(points, near, rng, most=14):
    """The largest flat groups of points, one after another. `near` is how close a point has to lie."""
    left, found, least, tries = points, [], max(12, int(SHARE * len(points))), 1500
    while len(left) > least and len(found) < most:
        # Three points from the same part of the room: far apart ones are seldom on one wall.
        first = left[rng.integers(len(left), size=tries)]
        a = left[rng.integers(len(left), size=(tries, 40))]
        d = np.linalg.norm(a - first[:, None], axis=2)
        d[d < 5 * near] = np.inf
        order = np.argsort(d, axis=1)
        b, c = a[np.arange(tries), order[:, 0]], a[np.arange(tries), order[:, 4]]
        n = np.cross(b - first, c - first)
        size = np.linalg.norm(n, axis=1)
        good = size > 1e-12
        if not good.any():
            break
        n = n[good] / size[good, None]
        at = np.einsum("ij,ij->i", n, first[good])
        some = left if len(left) < 2500 else left[rng.choice(len(left), 2500, replace=False)]
        best = np.argmax((np.abs(some @ n.T - at) < near).sum(0))
        n, at = n[best], at[best]
        for _ in range(3):
            on = np.abs(left @ n - at) < near
            if on.sum() < 10:
                break
            n, at = _fit(left[on])
        on = np.abs(left @ n - at) < near
        if on.sum() < least:
            break
        found.append(Plane(n, at, int(on.sum()), float(np.median(np.abs(left[on] @ n - at))), left[on]))
        left = left[np.abs(left @ n - at) >= 1.6 * near]
    return found


def find(points, turns, places) -> Room:
    rng = np.random.default_rng(1)
    middle = np.median(places, 0)
    reach = np.median(np.linalg.norm(points - middle, axis=1))
    points = points[np.linalg.norm(points - middle, axis=1) < 5 * reach]
    flat = planes(points, NEAR * reach, rng)
    up = -turns[:, 1].mean(0)
    up /= np.linalg.norm(up)
    # The three directions of the room: one upright, two level, that suit the planes best.
    level = [p for p in flat if abs(p.normal @ up) > np.cos(np.radians(35))]
    upright = [p for p in flat if abs(p.normal @ up) < np.sin(np.radians(35))]
    if not upright:
        raise ValueError("No upright walls were found. Bare painted walls give too little to follow, and so does a dark or shaky video. Switch on every light, film slowly, and put a few strips of painter's tape on bare walls.")
    main = max(upright, key=lambda p: p.count).normal
    others = [p for p in upright if abs(p.normal @ main) < 0.3]
    z = np.cross(main, max(others, key=lambda p: p.count).normal) if others else (max(level, key=lambda p: p.count).normal if level else up)
    z = z * np.sign(z @ up)
    axes = np.stack([np.cross(main, z), main, z])
    for _ in range(5):
        u, _, v = np.linalg.svd(axes)
        axes = u @ v
        sums = np.zeros((3, 3))
        for p in flat:
            dots = axes @ p.normal
            i = np.argmax(np.abs(dots))
            if abs(dots[i]) > TRUE_TO:
                sums[i] += p.normal * np.sign(dots[i]) * p.count
        size = np.linalg.norm(sums, axis=1, keepdims=True)
        axes = np.where(size > 0, sums / np.maximum(size, 1e-12), axes)
    u, _, v = np.linalg.svd(axes)
    axes = u @ v
    # "Away" is the way the camera looked on the whole, so the wall there is the back wall.
    looks = turns[:, 2].mean(0)
    i = int(np.argmax(np.abs(axes[:2] @ looks)))
    away = axes[i] * np.sign(axes[i] @ looks)
    axes = np.stack([np.cross(away, axes[2]), away, axes[2]])
    by_side = {}
    for p in flat:
        dots = axes @ p.normal
        i = int(np.argmax(np.abs(dots)))
        if abs(dots[i]) < TRUE_TO:
            continue
        n, at = p.normal * np.sign(dots[i]), p.at * np.sign(dots[i])
        side = 1 if at > middle @ n else -1  # which side of the camera it is on
        p.normal, p.at = -side * n, -side * at  # every normal points to the camera
        by_side.setdefault({0: ("left", "right"), 1: ("front", "back"), 2: ("floor", "ceiling")}[i][side > 0], []).append(p)
    walls, steps = {}, []
    for name, some in by_side.items():
        # The one with most points is the wall. One further out takes its place only when it has nearly as many: the back of a niche has few.
        # A floor is the lowest large one, because the top of a tub or curb lies above it.
        some.sort(key=lambda p: p.at - p.normal @ middle)  # normals point in, so the furthest out comes first
        enough = (0.25 if name in ("floor", "ceiling") else 0.4) * max(p.count for p in some)
        wall = next(p for p in some if p.count >= enough)
        walls[name] = wall
        for p in some:
            p.name = name
            if p is not wall:
                steps.append(p)
    if not {"back", "left", "right", "front"} & set(walls):
        raise ValueError("No upright walls were found. Bare painted walls give too little to follow, and so does a dark or shaky video. Switch on every light, film slowly, and put a few strips of painter's tape on bare walls.")
    return Room(axes, walls, steps)
