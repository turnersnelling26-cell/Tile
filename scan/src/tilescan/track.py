"""Follows points through a video. Two pictures of a tiled wall match equally well one tile further, so pictures far apart are never compared: each point is followed from one
picture to the next, where it moves by much less than a tile."""
from dataclasses import dataclass, field

import cv2
import numpy as np

LONG = 1280  # px: longer side of the pictures that are worked on
POINTS = 1800
STEP = 0.055  # how far points move, as a share of the longer side, before the next picture is kept
CELLS = 24  # points are spread over this many squares along the longer side


@dataclass
class Tracks:
    pictures: list = field(default_factory=list)  # BGR, one for each picture that was kept
    seen: list = field(default_factory=list)  # for each of them: (ids, points n x 2 in px)
    times: list = field(default_factory=list)  # s
    sharp: list = field(default_factory=list)  # how sharp each is, compared with the others
    light: list = field(default_factory=list)  # middle brightness, 0 to 255
    lost: list = field(default_factory=list)  # times at which nearly everything was lost between two pictures


def _more(gray, have):
    """New points where there are none yet, spread over the picture."""
    h, w = gray.shape
    size = max(h, w) / CELLS
    mask = np.full((h, w), 255, np.uint8)
    for x, y in have:
        cv2.circle(mask, (int(x), int(y)), 9, 0, -1)
    want = POINTS - len(have)
    if want <= 0:
        return np.zeros((0, 2), np.float32)
    found = cv2.goodFeaturesToTrack(gray, POINTS * 3, 0.002, 9, mask=mask, blockSize=7)
    if found is None:
        return np.zeros((0, 2), np.float32)
    count, keep, most = {}, [], max(3, int(2 * POINTS / (CELLS * CELLS * min(h, w) / max(h, w))))
    for x, y in np.concatenate([have, found[:, 0]]) if len(have) else found[:, 0]:
        cell = (int(x / size), int(y / size))
        count[cell] = count.get(cell, 0) + 1
        keep.append(count[cell] <= most)
    return found[:, 0][np.array(keep[len(have):], bool)][:want]


def follow(path, tell=lambda part: None) -> Tracks:
    cap = cv2.VideoCapture(str(path))  # turns the picture upright by itself where the phone noted how it was held
    if not cap.isOpened():
        raise ValueError("This file could not be opened as a video.")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    skip, count = max(1, round(fps / 30)), max(1, cap.get(cv2.CAP_PROP_FRAME_COUNT))
    out, before, ids, pts, was, kept, next_id, i = Tracks(), None, np.zeros(0, int), np.zeros((0, 2), np.float32), np.zeros((0, 2), np.float32), {}, 0, -1
    lk = dict(winSize=(21, 21), maxLevel=4, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01))
    while True:
        ok, img = cap.read()
        if not ok:
            break
        i += 1
        if i % skip:
            continue
        if i % 30 == 0:
            tell(min(1, i / count))
        s = LONG / max(img.shape[:2])
        if s < 1:
            img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        clear = cv2.createCLAHE(3.0, (8, 8)).apply(gray)  # changing exposure and dark corners matter less then
        if before is not None and len(pts):
            to, ok1, _ = cv2.calcOpticalFlowPyrLK(before, clear, pts[:, None], None, **lk)
            back, ok2, _ = cv2.calcOpticalFlowPyrLK(clear, before, to, None, **lk)
            h, w = gray.shape
            to, back = to[:, 0], back[:, 0]
            good = (ok1[:, 0] > 0) & (ok2[:, 0] > 0) & (np.linalg.norm(back - pts, axis=1) < 0.6) & (to > 4).all(1) & (to[:, 0] < w - 4) & (to[:, 1] < h - 4)
            if len(pts) > 100 and good.mean() < 0.25:
                out.lost.append(i / fps)
            ids, pts, was = ids[good], to[good], was[good]
            if len(pts):
                # Small mistakes would add up from picture to picture, so each point is set right against the last picture that was kept.
                fine, ok3, _ = cv2.calcOpticalFlowPyrLK(anchor, clear, was[:, None], pts[:, None].copy(), flags=cv2.OPTFLOW_USE_INITIAL_FLOW, **{**lk, "maxLevel": 1})
                fine = fine[:, 0]
                good = (ok3[:, 0] > 0) & (np.linalg.norm(fine - pts, axis=1) < 3) & (fine > 4).all(1) & (fine[:, 0] < w - 4) & (fine[:, 1] < h - 4)
                ids, pts, was = ids[good], fine[good], was[good]
        before = clear
        moved = [np.hypot(*(p - kept[k])) for k, p in zip(ids, pts) if k in kept]
        if not out.pictures or len(moved) < 0.5 * len(kept) or np.median(moved) > STEP * max(gray.shape):
            new = _more(clear, pts)
            pts = np.concatenate([pts, new]).astype(np.float32)
            ids = np.concatenate([ids, np.arange(next_id, next_id + len(new))])
            next_id += len(new)
            kept = dict(zip(ids.tolist(), pts.copy()))
            anchor, was = clear, pts.copy()
            out.pictures.append(img)
            out.seen.append((ids.copy(), pts.copy()))
            out.times.append(i / fps)
            out.sharp.append(float(cv2.Laplacian(cv2.GaussianBlur(gray, (0, 0), 1.2), cv2.CV_32F).var()))
            out.light.append(float(np.median(gray)))
    if len(out.pictures) < 5:
        raise ValueError("The camera hardly moves in this video. Walk slowly from one side to the other while filming.")
    return out
