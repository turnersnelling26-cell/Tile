"""How well a depth model that sees one picture at a time knows our made-up rooms, with its scale and shift set in the best way from the true room (which a real scan does not have).
python scan/tools/try_depth.py <folder> <model.onnx>   Model tried: Depth Anything V2 Small, Apache 2.0 (its larger sizes may not be used commercially)."""
import json
import sys
import time
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

folder, model = Path(sys.argv[1]), sys.argv[2]
run = ort.InferenceSession(model, providers=["DmlExecutionProvider", "CPUExecutionProvider"])
for name in ("alcove", "tub", "plain"):
    truth = json.loads((folder / f"{name}.json").read_text())
    walls = [np.array(s["corners"]) for s in truth["surfaces"] if s["type"] == "wall"]
    floor = [0.0] if name != "tub" else []
    cap = cv2.VideoCapture(str(folder / f"{name}-120.mp4"))
    offs, turns, secs = [], [], []
    for k in range(60, len(truth["looks"]) - 60, 240):
        cap.set(cv2.CAP_PROP_POS_FRAMES, k)
        ok, img = cap.read()
        h, w = img.shape[:2]
        x = cv2.resize(img, (392, 700), interpolation=cv2.INTER_AREA)[:, :, ::-1].astype(np.float32) / 255
        x = ((x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).astype(np.float32).transpose(2, 0, 1)[None]
        t = time.time()
        near = np.squeeze(run.run(None, {run.get_inputs()[0].name: x})[0])
        secs.append(time.time() - t)
        look = truth["looks"][k]
        a, b = (np.array([look[e][c] for c in "xyz"]) for e in ("from", "to"))
        z = (b - a) / np.linalg.norm(b - a)
        r = np.cross(z, [0, 0, 1.0])
        r /= np.linalg.norm(r)
        f = h / 2 / np.tan(np.radians(truth["fovDeg"] / 2))
        v, u = np.mgrid[0:near.shape[0], 0:near.shape[1]]
        ray = z + ((u + 0.5) * w / near.shape[1] - w / 2)[..., None] / f * r + ((v + 0.5) * h / near.shape[0] - h / 2)[..., None] / f * np.cross(z, r)
        true, which = np.full(near.shape, np.inf), np.full(near.shape, -1)
        for i, c in enumerate(walls):  # each lies along x or y; only the part inside its corners
            ax = int(np.ptp(c[:, 1]) < 1)
            with np.errstate(divide="ignore", invalid="ignore"):
                d = (c[0, ax] - a[ax]) / ray[..., ax]
            p = a + d[..., None] * ray
            on = (d > 0) & (p[..., 1 - ax] > c[:, 1 - ax].min()) & (p[..., 1 - ax] < c[:, 1 - ax].max()) & (p[..., 2] > c[:, 2].min() + 20) & (p[..., 2] < c[:, 2].max()) & (d < true)
            true[on], which[on] = d[on], i
        on = which >= 0
        if on.mean() < 0.2:
            continue
        for _ in range(3):  # best scale and shift, leaving out fixtures in front of the wall
            m = np.stack([near[on], np.ones(on.sum())], 1)
            s = np.linalg.lstsq(m, 1 / true[on], rcond=None)[0]
            guess = 1 / np.maximum(near * s[0] + s[1], 1e-6)
            off = np.abs(guess / true - 1)
            on = (which >= 0) & (off < max(0.02, 3 * np.median(off[which >= 0])))
        offs.append(np.median(off[which >= 0]))
        for i in range(len(walls)):
            me = on & (which == i)
            if me.mean() > 0.08:
                p = guess[me][:, None] * ray[me]
                n = np.linalg.svd(p - p.mean(0), full_matrices=False)[2][2]
                ax = int(np.ptp(walls[i][:, 1]) < 1)
                turns.append(np.degrees(np.arccos(min(1, abs(n[ax])))))
    print(f"{name:7} {len(offs)} pictures: depth off by {np.median(offs):.1%} (worst {max(offs):.1%}); walls turned by {np.median(turns):.0f} degrees (worst {max(turns):.0f}); {np.median(secs):.2f} s each on {run.get_providers()[0]}")
