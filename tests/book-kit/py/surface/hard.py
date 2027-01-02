"""Toolkit for authoring tileable hard-surface textures in physical units.

A Sheet covers size x size metres. Shapes are signed distances in metres (negative inside),
evaluated only inside their bounding box and wrapped across the tile edges.
"""
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from . import sources
from .texlib import *


def lin(h):
    return to_lin(hexc(h)) if isinstance(h, str) else np.asarray(h, np.float32)


class Mat:
    def __init__(self, col, rough=0.5, metal=0.0, paint=None):
        self.c, self.r, self.m = lin(col), rough, metal
        self.paint = (1.0 if metal < 0.5 else 0.0) if paint is None else paint   # how readily edges chip to bare metal


def box(x, y, hw, hh, r=0.0, ch=0.0):
    """Rounded (r) or chamfered (ch) box."""
    ax, ay = np.abs(x), np.abs(y)
    qx, qy = ax - hw + r, ay - hh + r
    d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    if ch:
        d = np.maximum(d, (ax + ay - (hw + hh - ch)) * 0.7071)
    return d


def circ(x, y, r):
    return np.hypot(x, y) - r


def hexd(x, y, r):
    x, y = np.abs(x), np.abs(y)
    return np.maximum(x * 0.866 + y * 0.5, y) - r


class Sheet:
    def __init__(self, n, size, depth, base, seed=1):
        self.n, self.size, self.depth = n, size, depth
        self.px = size / n
        self.rng = np.random.default_rng(seed)
        self.seed = seed
        self.h = np.zeros((n, n), np.float32)            # metres, 0 = deepest
        self.c = np.empty((n, n, 3), np.float32); self.c[:] = base.c
        self.r = np.full((n, n), base.r, np.float32)
        self.m = np.full((n, n), base.m, np.float32)
        self.p = np.full((n, n), base.paint, np.float32)
        self.e = None
        self.bump = None                                 # extra slope for shading only, where relief is shallower than the form
        self.wear = np.ones((n, n), np.float32)          # how exposed each place is to knocks
        self.soil = np.zeros((n, n), np.float32)         # extra grime painted in by the author

    # ---- local windows
    def win(self, cx, cy, hw, hh):
        k = self.n / self.size
        x0, x1 = int(np.floor((cx - hw) * k)) - 2, int(np.ceil((cx + hw) * k)) + 2
        y0, y1 = int(np.floor((cy - hh) * k)) - 2, int(np.ceil((cy + hh) * k)) + 2
        if x1 - x0 > self.n: x1 = x0 + self.n
        if y1 - y0 > self.n: y1 = y0 + self.n
        ix, iy = np.arange(x0, x1), np.arange(y0, y1)
        X, Y = np.meshgrid(((ix + 0.5) / k - cx).astype(np.float32), ((iy + 0.5) / k - cy).astype(np.float32))
        return np.ix_(iy % self.n, ix % self.n), X, Y

    def cover(self, d):
        return np.clip(0.5 - d / self.px, 0, 1)

    def fill(self, I, a, mat, var=0.0):
        if mat is None:
            return
        c = mat.c * (1 + var)
        self.c[I] = self.c[I] * (1 - a[..., None]) + c * a[..., None]
        self.r[I] = self.r[I] * (1 - a) + mat.r * a
        self.m[I] = self.m[I] * (1 - a) + mat.m * a
        self.p[I] = self.p[I] * (1 - a) + mat.paint * a

    def prof(self, d, bev, soft=0.5):
        """0 outside .. 1 inside, ramping over bev metres with a rounded shoulder."""
        t = np.clip(-d / max(bev, self.px), 0, 1)
        return t * (1 - soft) + (1 - (1 - t) ** 2) * soft

    # ---- operations. shape(X, Y) -> distance
    def add(self, cx, cy, hw, hh, shape, top, bev=0.004, mat=None, var=0.0, mode='max', soft=0.5):
        """Raise a plate to height `top` (or by `top` with mode='rel')."""
        I, X, Y = self.win(cx, cy, hw, hh)
        d = shape(X, Y)
        t = self.prof(d, bev, soft)
        h = self.h[I]
        if mode == 'rel':
            self.h[I] = h + top * t
        elif mode == 'set':
            self.h[I] = h + (top - h) * t
        else:
            self.h[I] = np.maximum(h, h + (top - h) * t)
        self.fill(I, self.cover(d), mat, var)
        return I, X, Y, d

    def cut(self, cx, cy, hw, hh, shape, depth, bev=0.003, mat=None, floor=None, soft=0.3):
        """Sink a recess by depth, or down to an absolute floor."""
        I, X, Y = self.win(cx, cy, hw, hh)
        d = shape(X, Y)
        t = self.prof(d, bev, soft)
        h = self.h[I]
        self.h[I] = h - depth * t if floor is None else h + (np.minimum(h, floor) - h) * t
        self.fill(I, self.cover(d + bev * 0.5), mat)
        return I, X, Y, d

    def paint(self, cx, cy, hw, hh, shape, mat, a=1.0):
        I, X, Y = self.win(cx, cy, hw, hh)
        self.fill(I, self.cover(shape(X, Y)) * a, mat)

    def glow(self, cx, cy, hw, hh, shape, col):
        if self.e is None:
            self.e = np.zeros((self.n, self.n, 3), np.float32)
        I, X, Y = self.win(cx, cy, hw, hh)
        a = self.cover(shape(X, Y))[..., None]
        self.e[I] = self.e[I] * (1 - a) + np.asarray(col, np.float32) * a

    # ---- parts
    def plate(self, x0, y0, x1, y1, top, mat, gap=0.004, bev=0.005, r=0.004, ch=0.0, var=0.04):
        cx, cy, hw, hh = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - gap, (y1 - y0) / 2 - gap
        v = self.rng.uniform(-var, var)
        I, X, Y, d = self.add(cx, cy, hw, hh, lambda x, y: box(x, y, hw, hh, r, ch), top, bev, mat, v)
        self.r[I] = self.r[I] + self.cover(d) * self.rng.uniform(-0.04, 0.04)
        return cx, cy, hw, hh

    def inset(self, cx, cy, hw, hh, depth, bev=0.006, r=0.006, ch=0.0, mat=None):
        self.cut(cx, cy, hw, hh, lambda x, y: box(x, y, hw, hh, r, ch), depth, bev, mat)

    def groove(self, cx, cy, hw, hh, w=0.003, depth=0.003, r=0.006, ch=0.0):
        self.cut(cx, cy, hw + w, hh + w, lambda x, y: np.abs(box(x, y, hw, hh, r, ch)) - w, depth, w)

    def bolt(self, cx, cy, r, mat, kind='hex'):
        I, X, Y = self.win(cx, cy, r * 1.6, r * 1.6)
        d = circ(X, Y, r)
        h = self.h[I]
        seat = self.prof(circ(X, Y, r * 1.45), r * 0.3)
        h = h - r * 0.25 * seat
        a = self.rng.uniform(0, 3.14)
        u, v = X * np.cos(a) + Y * np.sin(a), -X * np.sin(a) + Y * np.cos(a)
        if kind == 'hex':
            hd = hexd(u, v, r * 0.85)
            head = self.prof(hd, r * 0.35) * r * 0.7
            head -= self.prof(hexd(u, v, r * 0.35), r * 0.1) * r * 0.3
        elif kind == 'rivet':
            hd = d
            head = np.sqrt(np.clip(1 - (X * X + Y * Y) / (r * r), 0, 1)) * r * 0.6
        else:
            hd = d
            head = self.prof(d, r * 0.4) * r * 0.35 - self.prof(box(u, v, r * 0.8, r * 0.14), r * 0.1) * r * 0.3
        self.h[I] = h + head
        self.fill(I, self.cover(hd), mat)

    def bolts(self, cx, cy, hw, hh, inset, r, mat, kind='hex', every=0):
        xs, ys = [cx - hw + inset, cx + hw - inset], [cy - hh + inset, cy + hh - inset]
        if every:
            nx, ny = max(1, round((xs[1] - xs[0]) / every)), max(1, round((ys[1] - ys[0]) / every))
            for i in range(nx + 1):
                for j in range(ny + 1):
                    if 0 < i < nx and 0 < j < ny:
                        continue
                    self.bolt(xs[0] + (xs[1] - xs[0]) * i / nx, ys[0] + (ys[1] - ys[0]) * j / ny, r, mat, kind)
        else:
            for x in xs:
                for y in ys:
                    self.bolt(x, y, r, mat, kind)

    def louvres(self, cx, cy, hw, hh, pitch, depth, mat, dark, vertical=False, ch=0.01):
        I, X, Y = self.win(cx, cy, hw, hh)
        d = box(X, Y, hw, hh, 0.004, ch)
        t = self.prof(d, 0.006)
        s = ((X if vertical else Y) / pitch) % 1.0
        slat = np.clip(s * 1.25, 0, 1) ** 1.2 * sstep(1.0, 0.86, s)
        inner = self.prof(d + 0.008, 0.004)
        h = self.h[I]
        self.h[I] = h - depth * t + depth * 0.75 * slat * inner
        self.fill(I, self.cover(d), dark)
        self.fill(I, inner * sstep(0.15, 0.5, slat), mat)

    def slots(self, cx, cy, count, pitch, length, w, depth, dark, vertical=False):
        for i in range(count):
            o = (i - (count - 1) / 2) * pitch
            if vertical:
                self.cut(cx + o, cy, w, length, lambda x, y: box(x, y, w, length, w), depth, w * 0.6, dark)
            else:
                self.cut(cx, cy + o, length, w, lambda x, y: box(x, y, length, w, w), depth, w * 0.6, dark)

    def ribs(self, cx, cy, hw, hh, pitch, height, mat=None, vertical=True):
        I, X, Y = self.win(cx, cy, hw, hh)
        d = box(X, Y, hw, hh, 0.004)
        s = np.abs((((X if vertical else Y) / pitch) % 1.0) - 0.5) * pitch
        rib = self.prof(s - pitch * 0.28, pitch * 0.14)
        t = self.prof(d, 0.004)
        self.h[I] = self.h[I] + height * rib * t
        self.fill(I, self.cover(d), mat)

    def perf(self, cx, cy, hw, hh, pitch, depth, dark):
        I, X, Y = self.win(cx, cy, hw, hh)
        d = box(X, Y, hw, hh, 0.006)
        row = np.floor(Y / pitch)
        u = ((X / pitch + 0.5 * (row % 2)) % 1 - 0.5) * pitch
        v = ((Y / pitch) % 1 - 0.5) * pitch
        hole = np.maximum(circ(u, v, pitch * 0.3), d + pitch * 0.5)
        self.h[I] = self.h[I] - depth * self.prof(hole, pitch * 0.15)
        self.fill(I, self.cover(hole), dark)

    def pipe(self, x0, y0, x1, y1, r, lift, mat, clamp=None, every=0.4):
        """Straight axis-aligned pipe lying on the surface."""
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        horiz = abs(x1 - x0) > abs(y1 - y0)
        L = (abs(x1 - x0) if horiz else abs(y1 - y0)) / 2
        hw, hh = (L, r * 1.5) if horiz else (r * 1.5, L)
        I, X, Y = self.win(cx, cy, hw, hh)
        a, b = (X, Y) if horiz else (Y, X)
        rr = np.full_like(a, r)
        band = np.zeros_like(a)
        if clamp is not None:
            q = np.abs(((a + L) % every) - every / 2)
            band = self.cover(q - r * 0.6)
            rr = r * (1 + 0.25 * self.prof(q - r * 0.6, r * 0.2))
        # Parallax cannot show an undercut, so the pipe is a half round rising from the floor, and the
        # roundness it loses in height is given back in the shading normal.
        h = self.h[I]
        floor = float(np.median(h))
        rise = max(min(lift + r, self.depth - 0.004) - floor, 0.002)
        q = np.clip(b / rr, -1, 1)
        z = (1 - q * q) ** 0.75 * rise * (rr / r) ** 0.5
        inside = (np.abs(b) < rr) & (np.abs(a) <= L)
        self.h[I] = np.where(inside, np.maximum(h, floor + z), h)
        if self.bump is None:
            self.bump = np.zeros((self.n, self.n, 2), np.float32)
        true = q / np.sqrt(np.maximum(1 - q * q, 0.12))
        have = 1.5 * q * np.maximum(1 - q * q, 0.05) ** -0.25 * rise / rr
        extra = np.clip(true - have, -2.5, 2.5) * inside
        bb = self.bump[I]
        bb[..., 1 if horiz else 0] = np.where(inside, -extra if horiz else extra, bb[..., 1 if horiz else 0])
        self.bump[I] = bb
        cov = self.cover(np.maximum(np.abs(b) - rr, np.abs(a) - L))
        self.fill(I, cov, mat)
        if clamp is not None:
            self.fill(I, cov * band, clamp)

    def text(self, cx, cy, s, height, mat, a=0.85, rot=0):
        k = self.n / self.size
        fpx = max(8, int(height * k))
        try:
            f = ImageFont.truetype('DejaVuSans-Bold.ttf', fpx)
        except OSError:
            f = ImageFont.load_default(fpx)
        bb = f.getbbox(s)
        im = Image.new('L', (bb[2] + 4, bb[3] + 4))
        ImageDraw.Draw(im).text((2, 2), s, 255, font=f)
        if rot:
            im = im.rotate(rot, expand=True)
        g = np.asarray(im, np.float32) / 255
        x0, y0 = int(cx * k - g.shape[1] / 2), int(cy * k - g.shape[0] / 2)
        I = np.ix_(np.arange(y0, y0 + g.shape[0]) % self.n, np.arange(x0, x0 + g.shape[1]) % self.n)
        self.fill(I, g * a, mat)

    def hazard(self, cx, cy, hw, hh, pitch, mat, a=0.9):
        self.paint(cx, cy, hw, hh, lambda x, y: np.maximum(box(x, y, hw, hh), (np.abs(((x + y) / pitch) % 1 - 0.5) - 0.25) * pitch), mat, a)

    # ---- finishing
    def finish(self, wear=0.4, grime=0.4, streak=0.3, bare=None, micro=1.0, grain=None):
        n, px, s = self.n, self.px, self.seed
        bare = bare or Mat('#9a9c9e', 0.4, 1.0)
        h = np.clip(self.h, 0, self.depth)
        hn = h / self.depth
        dpx = self.depth / px
        ao = ao_from_height(hn, dpx, n / 28, 16)
        ao2 = ao_from_height(hn, dpx, n / 160, 8)
        ao = np.clip(ao * (0.4 + 0.6 * ao2), 0, 1)
        # convexity at two scales
        mm = lambda v: max(v / px, 0.7)
        e1 = h - blur(h, mm(0.004))
        e2 = h - blur(h, mm(0.015))
        edge = np.clip(e1 / 0.0012, 0, 1) * 0.6 + np.clip(e2 / 0.004, 0, 1) * 0.6
        cav = np.clip(-e2 / 0.004, 0, 1)

        big, mid, fine = fbm(n, s + 1, 3, 5), fbm(n, s + 2, 12, 6, 0.6), fbm(n, s + 3, 64, 4, 0.7)
        f1, f2, _ = worley(min(n, 1024), 48, s + 4)
        chipn = resize(norm01(f2 - f1), n)
        c, r, m = self.c.copy(), self.r.copy(), self.m.copy()

        # scanned micro surface
        g = grain or scan_grain(n, self.size)
        c *= (1 + (g['c'] - 0.5) * 0.16 * micro + (big - 0.5) * 0.08)[..., None]
        r += (g['r'] - 0.5) * 0.22 * micro + (mid - 0.5) * 0.08

        # chipped paint along convex edges, gathered in stretches
        gate = sstep(0.5, 0.85, fbm(n, s + 5, 5, 4)) * self.wear
        flake = fbm(n, s + 7, 24, 5, 0.65)
        w = np.minimum(edge, 1.0) * (0.25 + 0.85 * gate) + (flake - 0.5) * 0.8 + (chipn - 0.5) * 0.25 + (mid - 0.5) * 0.3
        th = 1.1 - wear * 0.75
        on = np.minimum(self.p * 1.5, 1) * (wear > 0)
        w = w - (1 - self.p) * 0.4
        chip = sstep(th, th + 0.05, w) * on
        halo = sstep(th - 0.2, th, w) * on
        c = c * (1 - 0.15 * halo[..., None])
        c = c * (1 - chip[..., None]) + bare.c * (0.75 + 0.3 * fine[..., None]) * chip[..., None]
        r = r * (1 - chip) + (bare.r + (fine - 0.5) * 0.15) * chip
        m = m * (1 - chip) + bare.m * chip

        # grime in recesses and running down from them
        dirt = np.clip((1 - ao) * 1.6 + cav * 0.4, 0, 1) * (0.5 + mid)
        if streak > 0:
            src = np.clip(cav + (1 - ao2), 0, 1)
            small = resize(src, 512)
            run = np.zeros_like(small)
            acc = small.copy()
            for i in range(1, 60):
                acc = np.maximum(np.roll(acc, 1, 0) * 0.95, small)
                run = np.maximum(run, acc)
            lines = fbm(n, s + 6, 6, 6, 0.6, aniso=(0.12, 3.0))
            run = resize(run, n) * sstep(0.55, 0.85, lines) * sstep(0.45, 0.8, big)
            dirt = dirt + run * streak * 1.5
        dirt = dirt + self.soil * (0.5 + mid)
        dirt = np.clip(dirt * grime * 1.6 + sstep(0.55, 0.9, big) * grime * 0.25, 0, 0.85)[..., None]
        dc = np.array([0.045, 0.038, 0.03], np.float32)
        c = c * (1 - dirt * 0.75) + dc * dirt * 0.75
        r = r + (0.8 - r) * dirt[..., 0] * 0.7
        m = m * (1 - dirt[..., 0] * 0.8)

        hs = blur(hn, 0.6 * n / 2048 + 0.3)
        nrm = normal_from_height(hs - chip * (0.0003 / self.depth), dpx)
        gn = g['n'].copy(); gn[..., :2] *= micro
        nrm = blend_normals(nrm, gn)
        if self.bump is not None:
            nrm = unit(nrm + np.dstack([self.bump * nrm[..., 2:], np.zeros_like(hn)]))
        out = dict(c=np.clip(c, 0, 1).astype(np.float32), n=nrm.astype(np.float32), r=np.clip(r, 0.05, 1).astype(np.float32),
                   m=np.clip(m, 0, 1).astype(np.float32), ao=(0.15 + 0.85 * ao).astype(np.float32), h=hs.astype(np.float32))
        if self.e is not None:
            out['e'] = self.e
        return out


_grain = {}


def scan_grain(n, size, src='acg:Metal032', tile=1.0):
    """Neutral micro variation borrowed from a scan, repeated to keep its scale."""
    key = (n, size, src)
    if key in _grain:
        return _grain[key]
    f = sources.fetch(src, '1k')
    reps = max(1, round(size / tile))
    reps = 2 ** int(round(np.log2(reps)))
    k = n // reps
    rep = lambda a: np.tile(a, (reps, reps) + ((1,) if a.ndim == 3 else ()))
    c = luma(load(f['c'], k)); c = np.clip(0.5 + (c - c.mean()) / (c.std() + 1e-4) * 0.18, 0, 1)
    r = load(f['r'], k, True) if 'r' in f else load(f['arm'], k)[..., 1]
    r = np.clip(0.5 + (r - r.mean()) / (r.std() + 1e-4) * 0.18, 0, 1)
    nm = unit(load(f['n'], k) * 2 - 1)
    _grain[key] = dict(c=rep(c).astype(np.float32), r=rep(r).astype(np.float32), n=rep(nm).astype(np.float32))
    return _grain[key]


def split(rng, x0, y0, x1, y1, lo, hi, snap=0.05, out=None, bias=1.0):
    """Recursive subdivision into rectangles whose sides lie between lo and hi."""
    out = [] if out is None else out
    w, h = x1 - x0, y1 - y0
    cw, chh = w >= 2 * lo, h >= 2 * lo
    if (w <= hi and h <= hi and rng.random() < 0.55) or not (cw or chh):
        out.append((x0, y0, x1, y1)); return out
    horiz = cw if not chh else (False if not cw else (w * bias * rng.uniform(0.7, 1.4) > h))
    L = w if horiz else h
    t = np.clip(round(L * rng.uniform(0.3, 0.7) / snap) * snap, lo, L - lo)
    if horiz:
        split(rng, x0, y0, x0 + t, y1, lo, hi, snap, out, bias); split(rng, x0 + t, y0, x1, y1, lo, hi, snap, out, bias)
    else:
        split(rng, x0, y0, x1, y0 + t, lo, hi, snap, out, bias); split(rng, x0, y0 + t, x1, y1, lo, hi, snap, out, bias)
    return out
