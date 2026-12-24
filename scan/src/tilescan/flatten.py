"""Small mistakes add up along a video, so a straight wall comes out a little bent and the room too narrow or too wide. Walls are flat: here the camera places, the points and the
walls are solved together once more, with the points of a wall held to one plane. Walls stay free to lean and to be out of square."""
from dataclasses import replace

import numpy as np

SPOT = 0.5  # px: how exactly a point is followed
FLAT = 0.0015  # of the usual distance to the walls: how flat a tiled wall is taken to be
MOST = 4500  # points, those seen longest


def _cross(v):
    z = np.zeros(len(v))
    return np.stack([z, -v[:, 2], v[:, 1], v[:, 2], z, -v[:, 0], -v[:, 1], v[:, 0], z], 1).reshape(-1, 3, 3)


def _turn(w):
    a = np.linalg.norm(w, axis=1)[:, None, None]
    k = _cross(w)
    a = np.maximum(a, 1e-12)
    return np.eye(3) + np.sin(a) / a * k + (1 - np.cos(a)) / a ** 2 * k @ k


def _soft(r):
    """Weight of a mistake r (in standard sizes): full up to 1.5, less beyond, so that slips do not pull."""
    return np.minimum(1, 1.5 / np.maximum(r, 1e-9))


def flatten(views, planes, reach, rounds=12):
    """`planes`: of room.py. Gives the views with better places and points."""
    use = np.argsort(-np.bincount(views.looks[1], minlength=len(views.points)), kind="stable")[:MOST]
    new = np.full(len(views.points), -1)
    new[use] = np.arange(len(use))
    keep = new[views.looks[1]] >= 0
    c, p, xy = views.looks[0][keep], new[views.looks[1][keep]], views.looks[2][keep]
    X, R, T = views.points[use].copy(), views.turns.copy(), views.moves.copy()
    f, cx, cy, k = views.camera[2]
    N, A = np.array([q.normal for q in planes]), np.array([q.at for q in planes])
    K, P, M = len(R), len(X), len(N)
    near = np.abs(X @ N.T - A)
    on = np.where(near.min(1) < 0.03 * reach, near.argmin(1), -1)
    size = 6 * K + 2 + 3 * M
    calm = 1e-3

    def miss(X, R, T, f, k, N, A):
        q = np.einsum("nij,nj->ni", R[c], X[p]) + T[c]
        z = np.maximum(q[:, 2], 1e-6)
        a, b = q[:, 0] / z, q[:, 1] / z
        s = a * a + b * b
        e = np.stack([f * a * (1 + k * s) + cx, f * b * (1 + k * s) + cy], 1) - xy
        g = np.where(on >= 0, np.einsum("ij,ij->i", X, N[on]) - A[on], 0) / (FLAT * reach)
        return q, a, b, s, e / SPOT, g

    def cost(e, g):
        r = np.concatenate([np.linalg.norm(e, axis=1), np.abs(g)])
        return np.where(r < 1.5, r * r / 2, 1.5 * r - 1.125).sum()

    now = miss(X, R, T, f, k, N, A)
    worth = cost(now[4], now[5])
    for _ in range(rounds):
        q, a, b, s, e, g = now
        w = _soft(np.linalg.norm(e, axis=1))
        z = np.maximum(q[:, 2], 1e-6)
        # How the picture place changes with a and b, then with the point in the camera's own directions.
        d = 1 + k * s
        ab = f / SPOT * np.stack([d + 2 * k * a * a, 2 * k * a * b, 2 * k * a * b, d + 2 * k * b * b], 1).reshape(-1, 2, 2)
        zero = np.zeros_like(a)
        by_q = ab @ np.stack([1 / z, zero, -a / z, zero, 1 / z, -b / z], 1).reshape(-1, 2, 3)
        by_cam = np.concatenate([by_q @ -_cross(q - T[c]), by_q], 2)
        by_x = by_q @ R[c]
        by_lens = np.stack([a * d, f * a * s, b * d, f * b * s], 1).reshape(-1, 2, 2) / SPOT
        H, grad = np.zeros((size, size)), np.zeros(size)
        E = np.zeros((size, P, 3))
        V, gx = np.zeros((P, 3, 3)), np.zeros((P, 3))
        W = w[:, None, None]
        cc = np.zeros((K, 6, 6))
        np.add.at(cc, c, np.swapaxes(by_cam, 1, 2) @ (W * by_cam))
        for i in range(K):
            H[6 * i:6 * i + 6, 6 * i:6 * i + 6] = cc[i]
        cl = np.zeros((K, 6, 2))
        np.add.at(cl, c, np.swapaxes(by_cam, 1, 2) @ (W * by_lens))
        L = slice(6 * K, 6 * K + 2)
        H[:6 * K, L] = cl.reshape(-1, 2)
        H[L, :6 * K] = H[:6 * K, L].T
        H[L, L] = np.einsum("nij,n,nik->jk", by_lens, w, by_lens)
        gc = np.zeros((K, 6))
        np.add.at(gc, c, np.einsum("nij,n,ni->nj", by_cam, w, e))
        grad[:6 * K] = gc.ravel()
        grad[L] = np.einsum("nij,n,ni->j", by_lens, w, e)
        np.add.at(V, p, np.swapaxes(by_x, 1, 2) @ (W * by_x))
        np.add.at(gx, p, np.einsum("nij,n,ni->nj", by_x, w, e))
        ex = np.swapaxes(by_cam, 1, 2) @ (W * by_x)
        for j in range(6):
            np.add.at(E, (6 * c + j, p), ex[:, j])
        el = np.swapaxes(by_lens, 1, 2) @ (W * by_x)
        for j in range(2):
            np.add.at(E, (np.full(len(p), 6 * K + j), p), el[:, j])
        # The walls: a point's distance from its own, by the point, by two tilts of the wall and by its place.
        sides = [np.linalg.svd(n[None])[2][1:] for n in N]
        for m in range(M):
            me = np.nonzero(on == m)[0]
            if not len(me):
                continue
            u = _soft(np.abs(g[me]))
            jx = np.tile(N[m], (len(me), 1)) / (FLAT * reach)
            jm = np.concatenate([X[me] @ sides[m].T, -np.ones((len(me), 1))], 1) / (FLAT * reach)
            at = slice(6 * K + 2 + 3 * m, 6 * K + 5 + 3 * m)
            H[at, at] += (jm * u[:, None]).T @ jm
            grad[at] += (jm * u[:, None]).T @ g[me]
            V[me] += u[:, None, None] * jx[:, :, None] * jx[:, None, :]
            gx[me] += (u * g[me])[:, None] * jx
            E[at, me] = np.moveaxis(u[:, None, None] * jm[:, :, None] * jx[:, None, :], 0, 1)
        for _ in range(6):
            Vi = np.linalg.inv(V + calm * np.einsum("nii->n", V)[:, None, None] * np.eye(3) + 1e-9 * np.eye(3))
            EV = np.einsum("apj,pjk->apk", E, Vi)
            S = H + calm * np.diag(np.diag(H) + 1e-9) - EV.reshape(size, -1) @ E.reshape(size, -1).T
            step = np.linalg.solve(S + 1e-9 * np.eye(size), -(grad - np.einsum("apj,pj->a", EV, gx)))
            dx = -np.einsum("pjk,pk->pj", Vi, gx + np.einsum("apj,a->pj", E, step))
            cam = step[:6 * K].reshape(K, 6)
            turn = _turn(cam[:, :3])
            tilt = step[6 * K + 2:].reshape(M, 3)
            N2 = np.array([n + t[:2] @ sd for n, t, sd in zip(N, tilt, sides)]).reshape(-1, 3)
            long = np.linalg.norm(N2, axis=1)
            try_ = (X + dx, turn @ R, T + cam[:, 3:], f + step[6 * K], k + step[6 * K + 1], N2 / long[:, None], (A + tilt[:, 2]) / long)
            then = miss(*try_)
            new_worth = cost(then[4], then[5])
            if new_worth < worth:
                break
            calm *= 8
        else:
            break
        gain = 1 - new_worth / worth
        (X, R, T, f, k, N, A), now, worth, calm = try_, then, new_worth, max(calm / 5, 1e-9)
        if gain < 1e-5:
            break
    # The points that were not used follow from nothing here, so only those that were are kept.
    good = np.bincount(p, np.linalg.norm(now[4], axis=1) * SPOT, P) / np.maximum(np.bincount(p, minlength=P), 1) < 2
    return replace(views, points=X[good], seen=views.seen[use][good], turns=R, moves=T, camera=(*views.camera[:2], (float(f), cx, cy, float(k))), looks=(), error=float(np.median(np.linalg.norm(now[4], axis=1)) * SPOT))
