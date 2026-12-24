"""Turns the sharp 120-a-second film of `app/tools/film.ts` into what a phone would have recorded: 30 pictures a second, each blurred while the shutter is open and read out
row by row, turned a little by the hand, with noise, changing exposure and the phone's compression.  python scan/tools/make_video.py <folder> <name> <easy|usual|hard>"""
import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

# shutter s, read-out s, noise (of 255), brightness, how much the exposure wanders, roll of the hand in degrees, bits a second
KINDS = {
    "easy": (1 / 240, 0.004, 1.5, 1.0, 0.02, 0.5, "20M"),
    "usual": (1 / 100, 0.012, 4.0, 0.9, 0.10, 1.5, "12M"),
    "hard": (1 / 40, 0.020, 11.0, 0.45, 0.25, 3.0, "5M"),
}


def main(folder, name, kind):
    shutter, readout, noise, level, wander, roll, bits = KINDS[kind]
    truth = json.loads((folder / f"{name}.json").read_text())
    (w, h), rate = truth["size"], truth["rate"]
    rng = np.random.default_rng(7)
    cap = cv2.VideoCapture(str(folder / f"{name}-120.mp4"))
    sharp = []
    out = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", "30", "-i", "-", "-c:v", "libx264",
                            "-b:v", bits, "-pix_fmt", "yuv420p", str(folder / f"{name}-{kind}.mp4")], stdin=subprocess.PIPE)
    # What share of each sharp picture every row sees.
    start = readout * np.arange(h) / h
    n = int(np.ceil((readout + shutter) * rate)) + 1
    share = np.stack([np.clip(np.minimum(start + shutter, (i + 1) / rate) - np.maximum(start, i / rate), 0, None) for i in range(n)], 1) / shutter
    t = 0
    while True:
        while len(sharp) < max(n, 4):
            ok, f = cap.read()
            if not ok:
                out.stdin.close()
                return out.wait()
            sharp.append(f)
        img = sum(sharp[i].astype(np.float32) * share[:, i, None, None].astype(np.float32) for i in range(n))
        s = t / 30
        turn = roll * (np.sin(s * 1.9) + 0.4 * np.sin(s * 7.1 + 1))
        m = cv2.getRotationMatrix2D((w / 2 - 0.5, h / 2 - 0.5), turn, 1)
        img = cv2.warpAffine(img, m, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        img = img * level * (1 + wander * np.sin(s * 1.3)) + rng.normal(0, noise, img.shape[:2] + (1,)).astype(np.float32) + rng.normal(0, noise / 2, img.shape).astype(np.float32)
        out.stdin.write(np.clip(img, 0, 255).astype(np.uint8).tobytes())
        del sharp[:4]
        t += 1


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), sys.argv[2], sys.argv[3]))
