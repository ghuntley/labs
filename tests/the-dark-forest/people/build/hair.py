"""Procedural hair: layered strand cards grown over the scalp of the template head.
Adapted from tests/the-matrix/cast/build/hair.py."""
import functools, os
import numpy as np, cv2
from scipy.spatial import cKDTree
from scipy import ndimage
from geo import *
import model, faces
from skin import hairline

# Shared atlas of strand cards: (x, y, w, h) in pixels of a 1024 square, strands running downward.
ATLAS = [(i * 128, 0, 128, 256) for i in range(8)] + [(i * 128, 256, 128, 768) for i in range(6)] + [(768, 256, 256, 768)]
# 0,1 soft locks; 2,3 wispy; 4 flyaways; 5 dense; 6 wavy; 7 curly | 8,9 long dense; 10,11 long locks; 12 long wisps; 13 long wavy | 14 solid


def tiles():
    p = 4
    return [[(x + p) / 1024, 1 - (y + h - p) / 1024, (x + w - p) / 1024, 1 - (y + p) / 1024] for x, y, w, h in ATLAS]


def atlas():
    import groom
    rng = np.random.default_rng(11); S = 2; n = 1024
    out = np.zeros((n * S, n * S, 3), np.float32); out[..., 0] = 0.5; out[..., 1] = 0.5
    # count, width, spread, clump, clumps, wave, freq, shortest, alpha, root fade, root scatter
    spec = [(120, 1.2, 0.42, 0.45, 4, 0.02, 1.2, 0.55, 0.75, 0.3, 0.2), (100, 1.1, 0.42, 0.3, 4, 0.04, 1.2, 0.5, 0.75, 0.3, 0.2),
            (60, 1.2, 0.45, 0.2, 4, 0.05, 1.2, 0.4, 0.8, 0.3, 0.2), (40, 1.1, 0.45, 0.3, 4, 0.06, 1.2, 0.5, 0.8, 0.3, 0.2),
            (14, 1.0, 0.45, 0.0, 4, 0.12, 1.2, 0.6, 0.8, 0.3, 0.2), (240, 1.5, 0.46, 0.3, 5, 0.02, 1.2, 0.7, 0.95, 0.25, 0.15),
            (140, 1.5, 0.36, 0.5, 4, 0.12, 2.2, 0.7, 0.9, 0.25, 0.2), (130, 1.5, 0.34, 0.3, 5, 0.14, 9, 0.7, 0.9, 0.25, 0.2),
            (320, 1.5, 0.47, 0.35, 6, 0.015, 1.5, 0.78, 1.0, 0.08, 0.05), (300, 1.5, 0.47, 0.5, 4, 0.025, 2.0, 0.72, 1.0, 0.08, 0.05),
            (150, 1.3, 0.42, 0.6, 3, 0.03, 1.5, 0.65, 0.9, 0.12, 0.1), (120, 1.2, 0.42, 0.45, 4, 0.04, 2.2, 0.6, 0.85, 0.12, 0.1),
            (36, 1.1, 0.45, 0.2, 3, 0.07, 2.0, 0.55, 0.85, 0.15, 0.1), (200, 1.4, 0.36, 0.55, 4, 0.12, 3.0, 0.7, 0.95, 0.1, 0.08)]
    for k, (cnt, w, sp, cl, nc, wv, fr, l0, al, rf, rs) in enumerate(spec):
        x0, y0, tw, th = [v * S for v in ATLAS[k]]
        K = 48 if th > 600 else 24
        cen = rng.uniform(-0.7, 0.7, nc) * sp; cval = rng.normal(0, 0.05, nc); cph = rng.random(nc) * 6.28
        u = np.clip(rng.normal(0, sp * 0.55, cnt), -sp, sp); ci = np.abs(u[:, None] - cen[None]).argmin(1)
        L = rng.uniform(l0, 1.0, cnt) * (1 - 0.2 * np.abs(u) / sp); st = rng.random(cnt) ** 2 * rs
        t = np.linspace(0, 1, K)[None]; y = st[:, None] + t * (L - st)[:, None]
        ph = cph[ci][:, None] + rng.normal(0, 0.4 if k != 7 else 2.0, (cnt, 1))
        x = lerp(u[:, None], cen[ci][:, None], cl * t ** 1.2) + wv * np.sin(y * fr * 6.283 + ph) * (0.3 + t) + rng.normal(0, 0.012, (cnt, 1)) * t
        x = np.clip(x, -0.48, 0.48)
        paths = np.stack([(0.5 + x) * tw, 6 + y * (th - 12)], -1)
        dep = np.arange(cnt) / cnt
        v = np.clip(0.40 + 0.18 * dep + cval[ci] + rng.normal(0, 0.07, cnt), 0.15, 0.95)
        img = np.zeros((th, tw, 3)); img[..., 0] = 0.5; img[..., 2] = 0.5; acc = np.zeros((th, tw))
        _card(paths, np.stack([v * 0.9, v * 1.05], 1), rng.random(cnt), w * S * rng.uniform(0.7, 1.3, cnt), np.full(cnt, al), rf, img, acc)
        known = acc > 0.25
        if known.any():
            _, (iy, ix) = ndimage.distance_transform_edt(~known, return_indices=True); img = img[iy, ix]
        out[y0:y0 + th, x0:x0 + tw] = np.stack([img[..., 0], img[..., 2], np.clip(acc * 1.15, 0, 1)], -1)
    # solid underlayer with streaks and a ragged end
    x0, y0, tw, th = [v * S for v in ATLAS[14]]
    g = lambda a, b: (lambda q: (q - q.mean()) / q.std())(ndimage.gaussian_filter(rng.random((th, tw)), (a, b)))
    edge = ndimage.gaussian_filter1d(rng.random(tw), 3); edge = (edge - edge.min()) / np.ptp(edge)
    v = np.linspace(0, 1, th)[:, None]
    out[y0:y0 + th, x0:x0 + tw] = np.stack([np.clip(0.45 + 0.08 * g(80, 1.5) + 0.06 * g(160, 12), 0, 1), np.clip(0.5 + 0.3 * g(60, 2), 0, 1), ss(0.0, 0.04, 0.82 + 0.16 * edge[None] - v)], -1)
    out = cv2.resize(out, (n, n), interpolation=cv2.INTER_AREA)
    groom.save_hair(out, 'cards', 85)


@njit(cache=True)
def _card(paths, val, rnd, wid, alpha, rf, img, acc):
    H, W = acc.shape; K = paths.shape[1]
    for s in range(paths.shape[0]):
        for i in range(K - 1):
            x0, y0 = paths[s, i, 0], paths[s, i, 1]; x1, y1 = paths[s, i + 1, 0], paths[s, i + 1, 1]
            steps = int(np.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) / 0.8) + 1
            for k in range(steps):
                f = k / steps; x = x0 + (x1 - x0) * f; y = y0 + (y1 - y0) * f; t = (i + f) / (K - 1)
                ww = wid[s] * (1 - 0.5 * t * t); v = val[s, 0] + (val[s, 1] - val[s, 0]) * t
                al = alpha[s] * (0.1 + 0.9 * min(1.0, t / rf)) * (1 - 0.8 * t ** 3)
                R = int(ww + 1)
                for yy in range(max(int(y) - R, 0), min(int(y) + R + 1, H)):
                    for xx in range(max(int(x) - R, 0), min(int(x) + R + 1, W)):
                        c = ww + 0.5 - np.sqrt((xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2)
                        if c <= 0: continue
                        c = min(c, 1.0) * al * 0.7
                        m = c if acc[yy, xx] > 0.05 else 1.0
                        img[yy, xx, 0] += (v - img[yy, xx, 0]) * m; img[yy, xx, 2] += (rnd[s] - img[yy, xx, 2]) * m
                        acc[yy, xx] += (1 - acc[yy, xx]) * c


# ------------------------------------------------------------------ scalp
class Scalp:
    def __init__(self):
        H = self.H = model.head(); self.V = H.V
        k = H.g('skin_exterior') & ~H.g('ears')
        T = H.T[k[H.T].all(1)]
        # collision proxy without ears, extended by a crude neck and shoulders
        self.T = T; self.N = vnormals(H.V, H.T[H.faces(H.g('skin'))])
        Vs = H.V.copy(); ear = H.g('ears')
        A = faces.head_adj(); Vs = Vs + (smooth(Vs, A, 60, 0.7) - Vs) * ear[:, None]
        self.S = Surface(Vs, H.T[H.faces(H.g('skin_exterior'))])
        self.c = np.array([0, 0.30, 0.015])
        # dense samples
        rng = np.random.default_rng(1); a, b, c = (H.V[T[:, i]] for i in range(3))
        area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
        ti = rng.choice(len(T), 60000, p=area / area.sum()); r1, r2 = np.sqrt(rng.random(60000)), rng.random(60000)
        bw = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
        self.P = (H.V[T[ti]] * bw[..., None]).sum(1); self.PN = norm((self.N[T[ti]] * bw[..., None]).sum(1))

    def roots(self, n, rng, recede=0.0, low=0.0, inset=0.0, where=None):
        f = hairline(self.P, recede, low) - inset
        ok = f > 0
        if where is not None: ok &= where(self.P)
        idx = np.where(ok)[0]
        # blue-noise-ish selection
        pick = rng.choice(idx, min(len(idx), n * 3), replace=False)
        return self.P[pick[:n]], self.PN[pick[:n]], f[pick[:n]]

    def push(self, P, gap):
        return self.S.push_out(P, gap)


@functools.lru_cache(None)
def scalp(): return Scalp()


class HairMesh:
    """Cards are kept as centre lines; cast/wardrobe.js expands them into ribbons."""
    def __init__(self): self.cards = []; self.shells = []; self.lods = None; self.scalp = None

    def add(self, path, width, nrm, tile=0, rnd=0.0, tint=0.0, fade=0.0, cols=2, bend=0.0, along0=0.0, layer=0):
        """path [K,3], width scalar or [K], nrm [K,3] outward. fade: how transparent the root is."""
        K = len(path); f = lambda v: np.broadcast_to(np.asarray(v, float), (K,)).copy()
        self.cards.append(dict(p=np.asarray(path, float), w=f(width), n=np.asarray(nrm, float), tile=tile, rnd=float(rnd), t=f(tint), fade=float(fade),
                               cols=cols, bend=bend, a0=along0, layer=layer))

    def shell(self, V, T, UV, tan, nrm, along=0.1, alpha=1.0, tint=0.0):
        m = len(V); b = lambda v: np.broadcast_to(v, (m,))
        self.shells.append((V, T, UV, tan, nrm, np.stack([b(along), np.full(m, 0.3), b(tint), b(alpha)], 1)))

    def done(self):
        import types
        sh = None
        if self.shells:
            off = np.cumsum([0] + [len(s[0]) for s in self.shells])
            sh = tuple(np.concatenate([s[i] + (off[j] if i == 1 else 0) for j, s in enumerate(self.shells)]) for i in range(6))
        return types.SimpleNamespace(cards=self.cards, shells=sh, lods=self.lods, scalp=self.scalp)


def grow(S, P, N, flow, length, K=6, lift=0.004, vol=None, grav=0.0, stiff=0.5, rng=None, jitter=0.1, gap=0.003, collide=None, curl=0.0, hug=0.0):
    """Trace strands. flow(P, N, s)->dir. vol(s, P)->min distance from scalp. Returns [n,K,3]."""
    n = len(P); L = np.broadcast_to(np.asarray(length, float), (n,)); step = L / (K - 1)
    out = np.zeros((n, K, 3)); p = P + N * 0.0005; out[:, 0] = p
    jit = rng.normal(0, jitter, (n, 3)) if rng is not None else 0
    d = norm(flow(p, N, 0.0) + jit)
    d = norm(d + N * lift * 60)
    ph = rng.uniform(0, 6.28, n) if rng is not None else np.zeros(n)
    for k in range(1, K):
        s = k / (K - 1)
        ti, bw, dist = S.S.closest(p); q = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw))
        want = norm(flow(p, nn, s) + jit) + np.array([0, -1, 0]) * grav * s
        if curl:
            side = norm(np.cross(nn, d)); want = want + side * (np.sin(ph + s * 12) * curl)[:, None] + nn * (np.cos(ph + s * 12) * curl * 0.5)[:, None]
        d = norm(d * stiff + norm(want) * (1 - stiff))
        p = p + d * step[:, None]
        g = gap + (vol(s, p) if vol is not None else 0)
        ti, bw, dist = S.S.closest(p); q = S.S.point(ti, bw); nn = norm(S.S.interp(S.S.N, ti, bw))
        sd = ((p - q) * nn).sum(1)
        g = np.broadcast_to(g, (n,))
        near = dist < 0.08
        p = p + nn * (np.maximum(g - sd, 0) * near)[:, None]
        if hug: p = p - nn * (np.maximum(sd - g, 0) * hug * near)[:, None]
        if collide is not None: p = collide(p)
        d = norm(p - out[:, k - 1]); out[:, k] = p
    return out


def outward(S, paths):
    c = S.c; r = paths - c
    flat = paths.reshape(-1, 3); ti, bw, d = S.S.closest(flat); nn = norm(S.S.interp(S.S.N, ti, bw)).reshape(paths.shape)
    r = r.copy(); r[..., 1] = np.maximum(r[..., 1], 0) * 0.8 + 0.01
    rad = norm(r)
    w = ss(0.02, 0.06, d).reshape(paths.shape[:2] + (1,))
    return norm(lerp(nn, rad, w) * 0.6 + rad * 0.4)


