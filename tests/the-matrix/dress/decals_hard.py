"""Hard-surface decals built from signed distance fields: vents, grates, drains, hatches, seams."""
import numpy as np
from decalkit import *


class Plate:
    """A height field in pixel units with per-pixel material."""

    def __init__(self, w, h, col='#6d6f6c', rough=0.5):
        self.w, self.h = w, h
        self.y, self.x = np.mgrid[0:h, 0:w].astype(np.float32) + 0.5
        self.z = np.zeros((h, w), np.float32)
        self.a = np.zeros((h, w), np.float32)
        self.c = solid(h, w, col)
        self.r = np.full((h, w), rough, np.float32)
        self.void = np.zeros((h, w), np.float32)

    # signed distances, negative inside
    def box(self, x0, y0, x1, y1, r=0):
        cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - r, (y1 - y0) / 2 - r
        qx, qy = np.abs(self.x - cx) - hx, np.abs(self.y - cy) - hy
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

    def circ(self, cx, cy, r):
        return np.hypot(self.x - cx, self.y - cy) - r

    def seg(self, x0, y0, x1, y1, r):
        px, py, dx, dy = self.x - x0, self.y - y0, x1 - x0, y1 - y0
        t = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1)
        return np.hypot(px - dx * t, py - dy * t) - r

    @staticmethod
    def m(d):
        return np.clip(0.5 - d, 0, 1)

    def set(self, d, z, bev=3, col=None, rough=None):
        m = self.m(d); prof = sstep(0, max(bev, 0.01), -d)
        self.z = self.z + (z - self.z) * prof
        self.paint(m, col, rough); self.a = np.maximum(self.a, m)
        return m

    def paint(self, m, col=None, rough=None):
        if col is not None:
            self.c = mix(self.c, hexc(col) if isinstance(col, str) else col, m)
        if rough is not None:
            self.r = mix(self.r, rough, m)

    def hole(self, d, depth=8, col='#0b0b0b'):
        m = self.m(d)
        self.z = self.z - depth * sstep(-0.5, 1.5, -d)
        self.paint(m, col, 0.9); self.void = np.maximum(self.void, m); self.a = np.maximum(self.a, m)
        return m

    def groove(self, d, depth=2, dark=0.5):
        m = self.m(d); self.z = self.z - depth * m; self.c = self.c * (1 - dark * m[..., None]); return m

    def screw(self, cx, cy, r=4, z=None, col='#8a8a86', kind=0):
        z0 = self.z[int(cy), int(cx)] if z is None else z
        d = self.circ(cx, cy, r)
        dome = np.sqrt(np.clip(1 - ((d + r) / r) ** 2, 0, 1))
        m = self.m(d)
        self.z = np.where(m > 0, np.maximum(self.z, z0 + dome * r * 0.5), self.z)
        self.paint(m, col, 0.4)
        if kind == 0:
            self.groove(np.maximum(self.box(cx - r, cy - r * 0.18, cx + r, cy + r * 0.18), d + 0.5), r * 0.3, 0.6)
        elif kind == 1:
            self.groove(np.maximum(np.minimum(self.box(cx - r * 0.7, cy - r * 0.16, cx + r * 0.7, cy + r * 0.16), self.box(cx - r * 0.16, cy - r * 0.7, cx + r * 0.16, cy + r * 0.7)), d), r * 0.3, 0.6)
        self.groove(np.abs(d - 0.8) - 0.7, 1, 0.4)

    def finish(self, seed=0, grime=0.5, wear=0.5, k=1.0, tex='lib:metal_dark', rust=0.0, shadow=0.5):
        h, w = self.h, self.w
        t = src(tex); tc = tile(t['c'], h, w, 1.0, (seed * 37, seed * 91)); tn = tile(t['n'], h, w, 1.0, (seed * 37, seed * 91))
        det = norm01(luma(tc))
        g = fbm(h, w, seed + 7, 4, 6, 0.6); g2 = fbm(h, w, seed + 8, 24, 3)
        solid_ = 1 - self.void
        ao = cavity(self.z / 6, 3, 1.6)
        c = self.c * ((0.82 + 0.36 * det) * (0.85 + 0.3 * g))[..., None]
        c = mix(self.c, c, solid_)
        # worn convex edges
        conv = np.clip((self.z - blur(self.z, 2.5)) / 1.5, 0, 1)
        wm = sstep(0.35, 0.7, conv * wear * 1.4 + (g2 - 0.5) * 0.8) * solid_
        c = mix(c, hexc('#9a9890'), wm * 0.7)
        r = mix(self.r + (det - 0.5) * 0.2, 0.35, wm)
        gm = np.clip(((1 - ao) * 1.5 + sstep(0.45, 0.9, g) * 0.6) * grime, 0, 0.85) * solid_
        c = mix(c, c * np.array([0.45, 0.42, 0.37], np.float32), gm); r = mix(r, 0.85, gm)
        if rust:
            rs = acg('Rust007'); rc = tile(rs['c'], h, w, 1.5)
            rm = sstep(0.6, 0.85, fbm(h, w, seed + 9, 4, 6, 0.6) + (1 - ao) * 0.5 + (rust - 0.5) * 0.4) * solid_
            c = mix(c, desat(rc, 0.45) * 0.7, rm * 0.75); r = mix(r, 0.9, rm)
        c = c * (0.35 + 0.65 * ao)[..., None]
        n = nblend(nrm(blur(self.z, 0.7), k), nscale(tn, 0.8))
        d = D(c, self.a, n, np.clip(r, 0.05, 1))
        if shadow:
            sh = np.clip(blur(self.a, 3) * 1.2, 0, 1) * shadow
            d = D('#0c0b0a', sh, None, 0.9).over(d)
        return d


def louvre(w, h, n, col, seed, frame=14, vertical=False, **kw):
    P = Plate(w, h, col, 0.5); e = 8
    P.set(P.box(e, e, w - e, h - e, 5), 5, 4)
    inner = P.box(e + frame, e + frame, w - e - frame, h - e - frame, 2)
    P.hole(inner, 10)
    span = (w if vertical else h) - 2 * (e + frame); pitch = span / n
    u = ((P.x if vertical else P.y) - e - frame) / pitch
    f = u - np.floor(u)
    slat = sstep(0.0, 0.08, f) * (1 - sstep(0.72, 0.8, f)) * P.m(inner + 1)
    P.z = P.z + slat * (4 + 8 * f)
    shade = (0.55 + 0.5 * f)[..., None] * hexc(col)
    P.c = mix(P.c, shade, slat); P.r = mix(P.r, 0.5, slat); P.void *= 1 - slat
    for cx, cy in [(e + 7, e + 7), (w - e - 7, e + 7), (e + 7, h - e - 7), (w - e - 7, h - e - 7)]:
        P.screw(cx, cy, 3.2, kind=1)
    return P.finish(seed, **kw)


def grate(w, h, nx, ny, col, seed, frame=12, bar=5, round_=False, **kw):
    P = Plate(w, h, col, 0.6); e = 8
    outer = P.circ(w / 2, h / 2, w / 2 - e) if round_ else P.box(e, e, w - e, h - e, 4)
    P.set(outer, 4, 3)
    inner = outer + frame
    P.groove(np.abs(inner - 3) - 0.8, 2, 0.6)
    x0, y0, x1, y1 = e + frame + 6, e + frame + 6, w - e - frame - 6, h - e - frame - 6
    cw, ch = (x1 - x0) / nx, (y1 - y0) / ny
    lx = (P.x - x0) % cw; ly = (P.y - y0) % ch
    qx = np.abs(lx - cw / 2) - (cw / 2 - bar / 2 - 2); qy = np.abs(ly - ch / 2) - (ch / 2 - bar / 2 - 2)
    d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - 2
    d = np.maximum(d, P.box(x0, y0, x1, y1) if not round_ else inner + 6)
    P.hole(d, 10)
    return P.finish(seed, **kw)


def hatch(w, h, col, seed, kind=0, **kw):
    P = Plate(w, h, col, 0.5); e = 8
    P.set(P.box(e, e, w - e, h - e, 8), 4, 3)
    door = P.box(e + 14, e + 14, w - e - 14, h - e - 14, 5)
    P.groove(np.abs(door) - 1.5, 5, 0.8)
    P.set(door + 2, 6, 3)
    if kind == 0:  # pressed panel, hinges, latch
        P.set(P.box(e + 40, e + 40, w - e - 40, h - e - 40, 10), 9, 8)
        for yy in (0.25, 0.75):
            P.set(P.box(e + 6, h * yy - 16, e + 22, h * yy + 16, 3), 11, 3, '#55585a')
        P.set(P.box(w - e - 44, h / 2 - 22, w - e - 28, h / 2 + 22, 4), 3, 2, '#2a2a2a')
        P.set(P.box(w - e - 40, h / 2 - 16, w - e - 32, h / 2 + 4, 3), 10, 2, '#8d8d88')
    elif kind == 1:  # bolted
        k = 5
        for i in range(k):
            t = (i + 0.5) / k
            for cx, cy in [(e + 14 + (w - 2 * e - 28) * t, e + 26), (e + 14 + (w - 2 * e - 28) * t, h - e - 26), (e + 26, e + 14 + (h - 2 * e - 28) * t), (w - e - 26, e + 14 + (h - 2 * e - 28) * t)]:
                P.screw(cx, cy, 5, kind=2)
        P.set(P.circ(w / 2, h / 2, min(w, h) * 0.22), 10, 8)
        P.set(P.circ(w / 2, h / 2, min(w, h) * 0.15), 7, 4)
    elif kind == 2:  # tread plate with lift holes
        t = lib('metal_diamond')
        for cx in (w * 0.25, w * 0.75):
            P.hole(P.box(cx - 14, h / 2 - 5, cx + 14, h / 2 + 5, 5), 8)
        d = P.finish(seed, **kw)
        m = P.m(door + 4) * (1 - P.void)
        tn = tile(t['n'], h, w, 2.0)
        d.n = nblend(d.n, nscale(tn, 1.5) * np.dstack([m, m, np.ones_like(m)]))
        return d
    elif kind == 3:  # small slots and quarter turns
        for i in range(6):
            yy = h * 0.55 + i * 11
            P.hole(P.box(w * 0.25, yy, w * 0.75, yy + 5, 2.5), 6)
        for cx in (e + 34, w - e - 34):
            P.screw(cx, e + 34, 7, kind=0)
        P.set(P.box(w * 0.3, h * 0.25, w * 0.7, h * 0.4, 2), 7, 1, '#b5a56a', 0.6)
    return P.finish(seed, **kw)


def round_hatch(S, col, seed, **kw):
    P = Plate(S, S, col, 0.5); c = S / 2
    P.set(P.circ(c, c, c - 8), 5, 4)
    P.groove(np.abs(P.circ(c, c, c - 34)) - 1.5, 5, 0.8)
    P.set(P.circ(c, c, c - 36), 8, 6)
    for i in range(12):
        a = i / 12 * 6.2832
        P.screw(c + np.cos(a) * (c - 21), c + np.sin(a) * (c - 21), 5, kind=2)
    for i in range(4):
        a = i / 4 * 6.2832 + 0.785
        P.set(P.seg(c + np.cos(a) * 20, c + np.sin(a) * 20, c + np.cos(a) * (c - 50), c + np.sin(a) * (c - 50), 6), 12, 4)
    P.set(P.circ(c, c, 26), 14, 5, '#7a3a2a')
    return P.finish(seed, **kw)
