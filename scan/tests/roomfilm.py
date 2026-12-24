"""A small tiled shower of known size, filmed by a camera that walks from side to side. Drawn here, so the tests need nothing from the app."""
import cv2
import numpy as np

W, D, H = 1500, 900, 2100  # mm between the faces of the tile
TILE = (155, 79)  # tile and joint
SIZE = (540, 960)
LENS = 800.0


def _wall(w, h, rng, plain):
    img = np.full((h // 2, w // 2, 3), 215, np.uint8)
    if plain:
        return img
    for r, y in enumerate(range(0, h, TILE[1])):
        for x in range(-TILE[0] + (r % 2) * TILE[0] // 2, w, TILE[0]):
            shade = int(rng.integers(205, 235))
            cv2.rectangle(img, (int(x / 2 + 1), int(y / 2 + 1)), (int((x + TILE[0]) / 2 - 1), int((y + TILE[1]) / 2 - 1)), (shade, shade, shade - 6), -1)
            cv2.rectangle(img, (int(x / 2), int(y / 2)), (int((x + TILE[0]) / 2), int((y + TILE[1]) / 2)), (110, 112, 115), 2)
    return img


def film(path, seconds=5.0, plain=False, still=False):
    rng = np.random.default_rng(3)
    # Each face: its picture, and the room points of its top left, top right and bottom left corner.
    faces = [(_wall(W, H, rng, plain), [0, 0, H], [W, 0, H], [0, 0, 0]), (_wall(D, H, rng, plain), [0, -D, H], [0, 0, H], [0, -D, 0]), (_wall(D, H, rng, plain), [W, 0, H], [W, -D, H], [W, 0, 0]),
             (_wall(W, D, rng, plain), [0, 0, 0], [W, 0, 0], [0, -D, 0])]
    out = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), 30, SIZE)
    n = int(seconds * 30)
    k = np.array([[LENS, 0, SIZE[0] / 2], [0, LENS, SIZE[1] / 2], [0, 0, 1]])
    for i in range(n):
        s = 0 if still else i / (n - 1)
        eye = np.array([1150 - 750 * s, -1650 + 150 * np.sin(3 * s), 1400 + 60 * np.sin(6 * s)])
        to = np.array([50 + 1400 * s, -100 - 350 * (2 * s - 1) ** 2, 850 + 250 * np.sin(5 * s)])
        z = (to - eye) / np.linalg.norm(to - eye)
        x = np.cross(z, [0, 0, 1.0])
        x /= np.linalg.norm(x)
        turn = np.stack([x, np.cross(z, x), z])
        img = np.full((SIZE[1], SIZE[0], 3), 90, np.uint8)
        for pic, a, b, c in faces:
            a, b, c = (np.array(p, float) for p in (a, b, c))
            h, w = pic.shape[:2]
            m = k @ np.stack([turn @ (b - a) / w, turn @ (c - a) / h, turn @ (a - eye)], 1)
            v, u = np.mgrid[0:SIZE[1], 0:SIZE[0]]
            back = np.linalg.inv(m)
            q = np.stack([u, v, np.ones_like(u)], -1) @ back.T
            front = q[..., 2] > 0
            px, py = np.where(front, q[..., 0] / q[..., 2], -9), np.where(front, q[..., 1] / q[..., 2], -9)
            on = (px >= 0) & (py >= 0) & (px <= w - 1) & (py <= h - 1)
            got = cv2.remap(pic, px.astype(np.float32), py.astype(np.float32), cv2.INTER_LINEAR)
            img[on] = got[on]
        img = np.clip(img + rng.normal(0, 3, img.shape), 0, 255).astype(np.uint8)
        out.write(img)
    out.release()
