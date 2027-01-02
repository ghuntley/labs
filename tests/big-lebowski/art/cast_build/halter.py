"""The woman in red's dress: a fitted satin sheath with a square cowl neckline hung from two halter straps."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree, ConvexHull
from outfits import *
from office import Neck, collar_weights

ZC = 0.02


class Torso:
    """Radius of the torso by height and angle, bridging hollows as stretched cloth does."""
    def __init__(self, F, y0, y1, n=72, m=96):
        b = F.b; C = F.coords(F.V, F.W)
        keep = b.skin & (C['arm'] < 0.35) & (C['ax'] < 0.2)
        T = F.T[keep[F.T].all(1)]
        self.S = Surface(F.V, T)
        self.idx = np.where(keep)[0]; self.tree = cKDTree(F.V[self.idx]); self.F = F
        A, B, Cc = (F.V[T[:, i]] for i in range(3))
        P = np.concatenate([A, (A + B) / 2, (B + Cc) / 2, (Cc + A) / 2, (A + B + Cc) / 3])
        self.ys = np.linspace(y0, y1, n); self.th = np.linspace(-np.pi, np.pi, m, endpoint=False)
        d = np.stack([np.sin(self.th), np.cos(self.th)], 1); R = np.zeros((n, m))
        for i, y in enumerate(self.ys):
            Q = P[np.abs(P[:, 1] - y) < 0.008][:, [0, 2]] - [0, ZC]
            Q = np.concatenate([Q, Q * [-1, 1]])
            a = Q[ConvexHull(Q).vertices]; e = np.roll(a, -1, 0) - a
            den = d[:, None, 0] * e[None, :, 1] - d[:, None, 1] * e[None, :, 0]
            t = (a[None, :, 0] * e[None, :, 1] - a[None, :, 1] * e[None, :, 0]) / np.where(np.abs(den) < 1e-9, 1e-9, den)
            u = (a[None, :, 0] * d[:, None, 1] - a[None, :, 1] * d[:, None, 0]) / np.where(np.abs(den) < 1e-9, 1e-9, den)
            R[i] = np.where((u >= -1e-6) & (u <= 1 + 1e-6) & (t > 0), t, 0).max(1)
        # the hull takes in the folds of the armpit; the bodice keeps to the ribcage there
        lim = np.interp(F.y(1.25), self.ys, np.abs(R * np.sin(self.th)).max(1))
        wide = np.abs(np.sin(self.th))[None] * R
        cap = lim + 0.014 * ss(F.y(1.25), F.y(1.32), self.ys)[:, None]
        R = np.where((self.ys[:, None] > F.y(1.25)) & (wide > cap), R * cap / np.maximum(wide, 1e-6), R)
        self.R = ndimage.gaussian_filter(R, (1.2, 1.5), mode=('nearest', 'wrap'))

    def r(self, y, th, R=None):
        R = self.R if R is None else R
        y, th = np.broadcast_arrays(y, th); m = len(self.th)
        fi = (y - self.ys[0]) / (self.ys[1] - self.ys[0]); fj = ((th + np.pi) / (2 * np.pi) % 1) * m
        return ndimage.map_coordinates(np.concatenate([R, R[:, :1]], 1), [np.clip(fi, 0, len(self.ys) - 1), fj], order=1, mode='nearest')

    def at(self, y, th, off=0.0, R=None):
        y, th = np.broadcast_arrays(y, th); r = self.r(y, th, R) + off
        return np.stack([r * np.sin(th), y, ZC + r * np.cos(th)], -1)

    def weights(self, P):
        d, i = self.tree.query(P, k=8); w = 1 / (d + 0.006) ** 2; w /= w.sum(1, keepdims=True)
        return (self.F.Wh[self.idx[i]] * w[..., None]).sum(1)


def red_dress(F, name, corner=1.39, sag=0.016, half=0.82, side=1.32, back=1.20, strap_w=0.026, cowl=1.0, ease=0.006):
    s = F.s; waist, bot = 1.08, 0.50
    y0 = F.y(waist); yc = F.y(corner)
    T = Torso(F, y0 - 0.02, yc + 0.04)
    # cloth falls a little from the bust before it closes in at the waist
    H = T.R.copy(); dy = T.ys[1] - T.ys[0]
    for i in range(len(H) - 2, -1, -1): H[i] = np.maximum(T.R[i], H[i + 1] - 0.22 * dy)
    for i in range(1, len(H)): H[i] = np.maximum(H[i], H[i - 1] - 0.5 * dy)
    room = 0.006 + 0.014 * ss(2.4, 1.2, np.abs(T.th))[None]
    H = ndimage.gaussian_filter(np.minimum(H, T.R + room), (2.5, 2.0), mode=('nearest', 'wrap'))
    H = np.maximum(H, T.R)

    def edge(th):
        a = np.abs((th + np.pi) % (2 * np.pi) - np.pi)
        q = np.clip(a / half, 0, 1)
        front = yc - sag * (1 - q ** 2.4) ** 0.8
        # down the outside of the bust, under the arm and into the open back
        t = np.clip((a - half) / (1.75 - half), 0, 1)
        arm = lerp(yc, F.y(side), 1 - (1 - t) ** 1.5)
        bk = lerp(F.y(side), F.y(back), np.sin(np.clip((a - 1.75) / (np.pi - 1.75), 0, 1) * np.pi / 2) ** 1.3)
        return np.where(a <= half, front, np.where(a < 1.75, arm, bk))

    def drape(th, y):
        """Outward swell of the cowl: nested folds hanging between the two straps."""
        a = (th + np.pi) % (2 * np.pi) - np.pi
        q = np.clip(np.abs(a) / half, 0, 1.5); inside = ss(1.12, 0.85, q)
        below = edge(a) - y
        # each fold sags more than the one above it
        out = 0.004 * np.exp(-((below - 0.006) / 0.007) ** 2)  # rolled top edge
        for k, (d0, amp, w) in enumerate(((0.020, 0.006, 0.009), (0.042, 0.0055, 0.011), (0.070, 0.0035, 0.015), (0.110, 0.0018, 0.022))):
            skew = 0.003 * np.sin(a * 3 + k * 1.7)
            line = yc - (sag + d0) * (1 - np.minimum(q, 1) ** 2.4) ** 0.8 - 0.006 * (k + 1) + skew
            v = (line - y) / w
            out = out + amp * (np.exp(-v * v) - 0.45 * np.exp(-((v - 1.6) / 0.8) ** 2)) * ss(1.08, 0.6, q)
        return out * inside * cowl

    cols, rows = 80, 34
    th = np.linspace(-np.pi, np.pi, cols, endpoint=False)
    v = np.linspace(0, 1, rows) ** 1.5  # denser toward the neckline
    TH, VV = np.meshgrid(th, v)
    Y = lerp(edge(TH), y0, VV)
    off = ease * (0.6 + 0.4 * ss(0.0, 0.08, VV)) + np.maximum(drape(TH, Y), -0.003)
    P = T.at(Y, TH, off, H)
    g = orient(grid(P, True), np.stack([0 * P[..., 0].ravel(), P[..., 1].ravel(), np.full(rows * cols, ZC)], 1))
    # keep clear of the skin everywhere
    C = F.coords(F.V, F.W); keep = F.b.skin & (C['arm'] < 0.6) & (C['ax'] < 0.22)
    skin = Surface(F.V, F.T[keep[F.T].all(1)])
    for _ in range(4):
        D = (skin.push_out(g.V, 0.006) - g.V).reshape(P.shape)
        m = np.linalg.norm(D, axis=-1); Dm = ndimage.maximum_filter(m, 3, mode=('nearest', 'wrap'))
        rad = norm((g.V.reshape(P.shape) - [0, 0, ZC]) * [1, 0, 1])
        g.V = g.V + (rad * ndimage.gaussian_filter(Dm, 1.2, mode=('nearest', 'wrap'))[..., None] * 1.2).reshape(-1, 3)
    g.W = smooth(T.weights(g.V), g.A, 6)
    g.meta.update(fold=0.0)

    # halter straps: from each corner of the neckline up and around the back of the neck
    N = Neck(F); st = []
    for sg in (1, -1):
        a0 = sg * (half - 0.05)
        start = T.at(np.array([yc - 0.03, yc - 0.002]), np.array([a0, a0]), 0.005, H)
        ang = sg * np.array([1.25, 1.6, 2.0, 2.5, np.pi - 0.001])
        nk = N.at(np.array([-0.012, -0.002, 0.006, 0.010, 0.011]) * s, ang, 0.007)
        S = F.S
        mid = S.push_out(lerp(start[1], nk[0], np.array([[0.25], [0.5], [0.75]])), 0.012)
        path = spline(np.vstack([start, mid, nk]), 32)
        t = np.linspace(0, 1, len(path))
        for _ in range(20):
            path = S.push_out(path, 0.008)
            path[1:-1] = 0.5 * path[1:-1] + 0.25 * (path[:-2] + path[2:])
        path = S.push_out(path, 0.007)
        w = strap_w * (1 + 0.6 * ss(0.35, 0.0, t)) * (1 - 0.3 * ss(0.5, 0.95, t))
        # the band faces forward over the chest and turns outward around the neck
        rad = norm((path - N.c) * [1, 0, 1])
        nrm = lerp(norm(np.array([sg * 0.35, 0.45, 1.0])), rad, ss(0.35, 0.7, t)[:, None])
        nrm = norm(ndimage.gaussian_filter1d(nrm, 3, axis=0, mode='nearest'))
        tg = norm(np.gradient(path, axis=0)); sd = norm(np.cross(tg, nrm)); nrm = norm(np.cross(sd, tg))
        u = np.linspace(-1, 1, 5)
        # a softly gathered band
        G3 = path[:, None] + sd[:, None] * (u[None, :, None] * w[:, None, None] / 2) + nrm[:, None] * (0.003 * (1 - u ** 2) + 0.001 * np.cos(u * 6))[None, :, None]
        push = (S.push_out(G3.reshape(-1, 3), 0.004) - G3.reshape(-1, 3)).reshape(G3.shape)
        G3 = G3 + ndimage.gaussian_filter(push, (2, 1, 0), mode='nearest') * 1.3
        G3[:4] -= nrm[:4, None] * np.array([0.010, 0.007, 0.004, 0.001])[:, None, None]  # tucked in behind the neckline
        b = grid(G3)
        if (b.N * np.repeat(nrm, 5, 0)).sum() < 0: b.flip()
        b = solidify(b, 0.003)
        W = lerp(g.W[cKDTree(g.V).query(b.V)[1]], collar_weights(F.weights(b.V, 8), 0.5), ss(0.1, 0.6, np.tile(np.repeat(t, 5), 2))[:, None])
        b.W = smooth(W, b.A, 4)
        st.append(b)

    sk, _ = hang_skirt(F, waist, bot, g, False, 0.012, 0.0, folds=9, famp=0.002, seed=56, fall=0.3, follow=0.75)
    isk = 3

    def paint(B):
        x, y, z = B.P.T; a = np.arctan2(x, z - ZC); w = max(0.0012, B.texel * 0.8)
        skirt_paint(B, F, B.pid == isk, np.ptp(sk.V[:, 1]), 56, 0.3, False, (-1.6, 1.6, np.pi))
        # fine gathers where the cowl runs into the straps
        q = np.abs(a) / half; below = edge(a) - y
        gat = B.main * ss(0.45, 0.95, q) * ss(1.2, 1.0, q) * ss(0.09, 0.0, below)
        B.h += gat * 0.0008 * np.sin(below * 420 + 2 * np.sin(a * 9))
        # soft gathers at the waist sides
        k = np.exp(-((y - F.y(1.10)) / 0.07) ** 2) * ss(0.05, 0.13, np.abs(x))
        B.h += (B.main | B.issk) * k * 0.0012 * np.sin(y * 150 + (fbm3(B.P, 10, 2, 3) - 0.5) * 12)
        B.seam(np.where(B.main, (np.abs(a) - 1.7) * 0.13, 1.0), w, 0.0007, 0.0)
        B.seam(np.where(B.main & (np.abs(a) > 2), x, 1.0), w, 0.0007, 0.0)
        B.seam(np.where(B.main & (q > 1.05), below - 0.008, 1.0), w, 0.0005, 0.0)
        # length of the straps
        m = (B.pid == 1) | (B.pid == 2)
        B.h += m * 0.0007 * np.sin(B.gu * 16 + B.gv * 5)
        # shade in the hollows of the cowl
        B.shade *= 1 - B.main * 0.18 * ss(0.0, -0.0025, drape(a, y))
    return finish(F, name, [g, *st, sk], paint, 56, 0.3, 1024, 0.004, 'none')
