# Builds the cast: Rocketbox avatars refitted to the shared rig, recoloured and dressed.
#   python3 tests/hyperion/art/cast.py <cache dir> [names...]
import sys, os, math, json
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
from pack import Pack, GAME

AW, AH = 1024, 1536
REG = {'body': (0, 0, 1024, 1024), 'head': (0, 1024, 512, 512), 'hair': (512, 1024, 256, 256), 'extra': (768, 1024, 256, 256)}
for i in range(8): REG[f's{i}'] = (512 + (i % 4) * 128, 1280 + (i // 4) * 128, 128, 128)


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def arr(im): return np.asarray(im, np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def noise(n, scale, seed=0):
    r = np.random.default_rng(seed).standard_normal((n, n))
    r = ndimage.gaussian_filter(r, scale, mode='wrap'); return r / (r.std() + 1e-9)


def remap(uv, reg, pad=0.0):
    x, y, w, h = REG[reg]
    u = pad + np.clip(uv[:, 0], 0, 1) * (1 - 2 * pad); v = pad + np.clip(uv[:, 1], 0, 1) * (1 - 2 * pad)
    return np.stack([(x + u * w) / AW, 1 - (y + (1 - v) * h) / AH], 1)


class Fig:
    def __init__(self, cache, body, head=None):
        self.cache = cache
        self.raw = r = Raw(cache, body)
        self.hraw = h = Raw(cache, head) if head else r
        self.J = r.J.copy()
        self.parts = []  # (P,N,UV,W,rough,metal,alpha)
        self.col = np.zeros((AH, AW, 4), np.float32); self.col[..., 3] = 1
        self.nrm = np.zeros((AH, AW, 3), np.float32); self.nrm[..., :2] = .5
        self.sw = 0
        self.bP, self.bN, self.bUV, self.bW = r.part('body')
        self.bimg = arr(r.image('body'))
        n = r.image('body', 'normal'); self.bn = arr(n) if n else np.full((1024, 1024, 3), .5, np.float32)
        off = r.J[5] - h.J[5]
        self.off = off
        self.hP, self.hN, self.hUV, self.hW = h.part('head'); self.hP += off
        self.eye = h.eye + off
        self.himg = arr(h.image('head', size=512))
        n = h.image('head', 'normal', 512); self.hn = arr(n) if n else np.full((512, 512, 3), .5, np.float32)
        self.hair = h.part('hair'); self.hair[0][...] += off
        self.hairimg = h.image('hair', size=256)
        self.keep = np.ones(len(self.bP) // 3, bool)
        self.brough, self.bmetal = .75, 0.
        self.dye = np.zeros((1024, 1024), np.float32)
        self.regions()

    # ------------------------------------------------------------ texture regions
    def regions(self):
        P = self.bP.reshape(-1, 3, 3).mean(1); W = self.bW.reshape(-1, 3, NB).mean(1)
        g = lambda *ks: sum(W[:, B[k]] for k in ks)
        legs = g('thL', 'shL', 'thR', 'shR'); feet = g('ftL', 'toeL', 'ftR', 'toeR') + (P[:, 1] < .16) * legs
        hands = g('handL', 'fingL', 'fing2L', 'handR', 'fingR', 'fing2R')
        arms = g('uaL', 'faL', 'uaR', 'faR')
        val = np.stack([legs - (P[:, 1] < .16) * legs, feet, hands], 1)
        val2 = np.stack([arms, np.clip(P[:, 1] / 2, 0, 1), np.ones(len(P))], 1)
        val3 = np.stack([np.clip(P[:, 0] + .5, 0, 1), np.clip(P[:, 2] * 2 + .5, 0, 1), np.clip(np.abs(P[:, 0]), 0, 1)], 1)
        def grow(v):
            a = arr(raster(self.bUV, v, 512)); m = arr(raster(self.bUV, np.ones((len(v), 3)), 512))[..., 0] > .5
            ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
            a = a[ind[0], ind[1]]
            return np.repeat(np.repeat(a, 2, 0), 2, 1)
        a, b, c = grow(val), grow(val2), grow(val3)
        self.legs, self.feet, self.hands, self.arms, self.y = a[..., 0], a[..., 1], a[..., 2], b[..., 0], b[..., 1] * 2
        self.x, self.z = c[..., 0] - .5, (c[..., 1] - .5) / 2
        self.torso = np.clip(1 - self.legs - self.feet - self.hands - self.arms, 0, 1)
        # skin: compare with the cheek colour
        face = self.himg[165:200, 200:312].reshape(-1, 3); self.skin = np.median(face, 0)
        mil = self.raw.name.startswith('Military') or self.raw.name.startswith('Medical_Male')
        hm = self.hands > .8
        ref = np.median(self.bimg[hm], 0) if hm.any() and not mil else self.skin
        def chroma(q): s = q.sum(-1, keepdims=True) + 1e-3; return q / s
        dist = np.linalg.norm(chroma(self.bimg) - chroma(ref), axis=-1)
        ratio = lum(self.bimg) / (lum(ref) + 1e-3)
        zone = (self.arms > .3) | ((self.y > self.J[3, 1]) & (np.abs(self.x) < .12)) | ((self.legs > .5) & self.raw.female)
        sk = (dist < .045) & (ratio > .55) & (ratio < 1.5) & zone
        self.skinm = ndimage.gaussian_filter(ndimage.binary_opening(sk, iterations=2).astype(np.float32), 1.5)
        self.skinm = np.zeros_like(self.skinm) if mil else np.maximum(self.skinm, (self.hands > .6).astype(np.float32))

    def paint(self, mask, color, k=1.0, contrast=1.0, flat=0.0, dye=0.0, keep_skin=True):
        m = np.clip(mask, 0, 1) * ((1 - self.skinm) if keep_skin else 1)
        L = lum(self.bimg)
        sel = m > .5
        if not sel.any(): return
        mean = np.median(L[sel]) + 1e-3
        if flat:  # suppress printed patterns
            Lb = ndimage.gaussian_filter(L, 6); L = L * (1 - flat) + (Lb * .5 + mean * .5) * flat
        rel = np.clip((L / mean) ** contrast, .25, 2.2)
        rel = 1 + (rel - 1) * .8
        new = hexc(color) * rel[..., None]
        self.bimg = self.bimg * (1 - m[..., None] * k) + new * (m[..., None] * k)
        if dye: self.dye = np.maximum(self.dye, m * dye)

    @property
    def top(self): return np.clip(self.torso + self.arms, 0, 1)
    @property
    def all(self): return np.clip(self.top + self.legs, 0, 1)

    def tint_head(self, mul=(1, 1, 1), hair=None, sat=1.0, grey=0.0, beard=False):
        a = self.himg
        L = lum(a)[..., None]
        a = L + (a - L) * sat
        a = a * np.array(mul)
        if hair or grey:
            yy, xx = np.mgrid[0:512, 0:512] / 512
            fl = lum(self.skin)
            ch = self.himg / (self.himg.sum(-1, keepdims=True) + 1e-3); fc = self.skin / self.skin.sum()
            d = np.linalg.norm(ch - fc, axis=-1)
            # everything outside the face oval and above the neck, plus the lower hair strip
            oval = ((xx - .5) / .17) ** 2 + ((yy - .33) / .2) ** 2
            outer = sstep(.8, 1.3, oval) * (1 - sstep(.5, .56, yy) * (1 - sstep(.2, .3, np.abs(xx - .5))))
            outer = np.maximum(outer, ((yy > .6) & (xx > .32)).astype(np.float32))
            outer *= 1 - ((yy > .6) & (xx < .32))
            for ex in (.25, .75): outer *= 1 - np.exp(-(((xx - ex) / .04) ** 2 + ((yy - .36) / .06) ** 2)) * (1 - sstep(.06, .12, d))
            like = np.maximum(sstep(.8, .6, L[..., 0] / fl), sstep(.03, .07, d))
            m = outer * np.maximum(like, sstep(1.6, 2.4, oval) * (yy < .45))
            if beard: m = np.maximum(m, sstep(.75, .55, L[..., 0] / fl) * (yy > .36) * (yy < .6) * (np.abs(xx - .5) < .2))
            for ex in (.43, .57): m *= 1 - np.exp(-(((xx - ex) / .04) ** 2 + ((yy - .28) / .02) ** 2))
            m = ndimage.gaussian_filter(m, 2)[..., None]
            c = hexc(hair) if hair else np.array([.66, .66, .66])
            mean = np.median(L[..., 0][m[..., 0] > .5]) if (m > .5).any() else .2
            new = c * np.clip((L / (mean + 1e-3)) ** .7, .45, 1.6)
            k = m * (grey or 1)
            a = a * (1 - k) + new * k
            if self.hairimg is not None:
                h = arr(self.hairimg); hl = lum(h)[..., None]
                h[..., :3] = h[..., :3] * (1 - (grey or 1)) + c * np.clip(hl / (hl.mean() + .05), .5, 1.6) * (grey or 1)
                self.hairimg = img(h)
        self.himg = np.clip(a, 0, 1)

    def boots(self, color='#2a221c'): self.paint(np.clip(self.feet + (self.y < .14), 0, 1), color, contrast=.6, flat=.5, keep_skin=False)

    def tint_skin(self, mul):
        m = self.skinm[..., None]; self.bimg = self.bimg * (1 - m) + self.bimg * np.array(mul) * m

    # ------------------------------------------------------------ geometry
    def put(self, reg, col, nrm=None, dye=0):
        x, y, w, h = REG[reg]
        if col.shape[2] == 3: col = np.concatenate([col, np.ones(col.shape[:2] + (1,), np.float32)], 2)
        if col.shape[:2] != (h, w): col = arr(img(col).resize((w, h), Image.LANCZOS))
        self.col[y:y + h, x:x + w] = col
        if nrm is not None:
            if nrm.shape[:2] != (h, w): nrm = arr(img(nrm).resize((w, h)))
            self.nrm[y:y + h, x:x + w, :2] = nrm[..., :2]
        self.nrm[y:y + h, x:x + w, 2] = dye

    def swatch(self, color, kind='cloth', dye=0.0, trim=None, trimw=.08):
        reg = f's{self.sw}'; self.sw += 1
        n = 128; c = hexc(color)
        yy, xx = np.mgrid[0:n, 0:n] / n
        if kind == 'cloth':
            h = noise(n, 1, self.sw) * .3 + noise(n, 8, self.sw + 9) * .7 + np.sin(xx * 200) * np.sin(yy * 200) * .3
            v = 1 + h * .06; bump = .5
        elif kind == 'metal':
            h = noise(n, (1, 12), self.sw) * .5 + noise(n, 10, 3) * .5; v = 1 + h * .05; bump = .15
        elif kind == 'fur':
            h = noise(n, (5, 1), self.sw); v = 1 + h * .18; bump = 1.5
        elif kind == 'mail':
            h = np.sin(xx * 160) * np.sin(yy * 160); v = .8 + .3 * h; bump = 1.2
        elif kind == 'quilt':
            h = np.abs(np.sin(xx * 40)); v = .75 + .3 * h; bump = 2
        else:
            h = noise(n, 6, self.sw); v = 1 + h * .04; bump = .3
        col = c * v[..., None]
        d = np.full((n, n), dye, np.float32)
        if trim:
            t = (yy > 1 - trimw - .04)
            col[t] = hexc(trim) * v[t][:, None]; d[t] = 0
        gy, gx = np.gradient(h)
        nr = np.stack([.5 - gx * bump * .3, .5 + gy * bump * .3, d], -1)
        self.put(reg, col, nr, d)
        return reg

    def add(self, P, N, UV, W, rough=.8, metal=0., alpha=False):
        self.parts.append((np.asarray(P, float), norm(np.asarray(N, float)), np.asarray(UV, float), np.asarray(W, float), rough, metal, alpha))

    def grid(self, G, reg, W, rough=.85, metal=0., closed=False, two=True, flip=False):
        """G: rows x cols x 3. W: rows x cols x NB or a bone name."""
        G = np.asarray(G, float); R, C, _ = G.shape
        if isinstance(W, str):
            w = np.zeros((R, C, NB)); w[..., B[W]] = 1; W = w
        du = np.gradient(G, axis=1); dv = np.gradient(G, axis=0)
        if closed:
            du = np.roll(G, -1, 1) - np.roll(G, 1, 1); du[:, 0] = du[:, -1] = G[:, 1] - G[:, -2]
        N = norm(np.cross(du, dv)) * (-1 if flip else 1)
        v, u = np.mgrid[0:R, 0:C]; UV = remap(np.stack([u.ravel() / (C - 1), 1 - v.ravel() / (R - 1)], 1), reg, .06).reshape(R, C, 2)
        i, j = np.mgrid[0:R - 1, 0:C - 1]; i, j = i.ravel(), j.ravel()
        tri = np.stack([np.stack([i, j], 1), np.stack([i, j + 1], 1), np.stack([i + 1, j + 1], 1),
                        np.stack([i, j], 1), np.stack([i + 1, j + 1], 1), np.stack([i + 1, j], 1)], 1).reshape(-1, 2)
        if flip: tri = tri.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2)
        f = lambda A: A[tri[:, 0], tri[:, 1]]
        self.add(f(G), f(N), f(UV), f(W), rough, metal)
        if two:
            t2 = tri.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2); g = lambda A: A[t2[:, 0], t2[:, 1]]
            self.add(g(G) - g(N) * .004, -g(N), g(UV), g(W), rough, metal)

    def body_pts(self, *bones, thr=.5):
        m = sum(self.bW[:, B[b]] for b in bones) > thr
        return self.bP[m]

    def section(self, y, pts=None, band=.04):
        pts = self.body_pts('hips', 'spine', 'chest', 'chest2', 'thL', 'thR', 'shL', 'shR') if pts is None else pts
        s = pts[np.abs(pts[:, 1] - y) < band]
        if len(s) < 4: s = pts[np.argsort(np.abs(pts[:, 1] - y))[:40]]
        lo, hi = s.min(0), s.max(0)
        return (lo + hi) / 2, (hi - lo) / 2

    def skirt(self, reg, top=1.08, bot=.08, flare=.12, pad=.02, gap=0.0, folds=9, amp=.012, follow=.75, back_only=False, rough=.85, metal=0., rows=12, cols=40):
        """A robe or coat skirt hanging from the waist. gap opens the front (radians)."""
        hy = self.J[0, 1]; top = top * hy / .9 if top > .5 else top
        a0, a1 = (gap, 2 * math.pi - gap)
        ang = np.linspace(a0, a1, cols)
        G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        rx = rz = 0; cz = None
        for r in range(rows):
            t = r / (rows - 1); y = top + (bot - top) * t
            c, e = self.section(max(y, .2))
            if cz is None: cz = c[2]
            rx = max(rx, e[0] + pad); rz = max(rz, e[2] + pad)
            k = flare * t ** 1.2
            f = 1 + amp * t * np.sin(ang * folds) / .2 + amp * .5 * t * np.sin(ang * folds * 2.3 + 1) / .2
            sx, sz = np.sin(ang), np.cos(ang)
            G[r] = np.stack([sx * (rx + k) * f, np.full(cols, y), cz + sz * (rz + k * .9) * f], 1)
            leg = sstep(.0, .45, (hy + .05 - y) / hy) * follow
            side = sstep(-.6, .6, sx)
            shin = sstep(self.J[B['shL'], 1] + .1, self.J[B['shL'], 1] - .25, y) * .6
            W[r, :, 0] = 1 - leg
            W[r, :, B['thL']] = leg * side * (1 - shin); W[r, :, B['thR']] = leg * (1 - side) * (1 - shin)
            W[r, :, B['shL']] = leg * side * shin; W[r, :, B['shR']] = leg * (1 - side) * shin
        self.grid(G, reg, W, rough, metal, closed=gap == 0, flip=True)
        return G

    def hide_legs(self, above=.2, below=None):
        P = self.bP.reshape(-1, 3, 3).mean(1); W = self.bW.reshape(-1, 3, NB).mean(1)
        below = below or self.J[0, 1]
        leg = sum(W[:, B[b]] for b in ('thL', 'thR', 'shL', 'shR', 'hips')) > .5
        self.keep &= ~(leg & (P[:, 1] > above) & (P[:, 1] < below))

    def nearest_w(self, G, bones=None):
        m = np.ones(len(self.bP), bool) if bones is None else sum(self.bW[:, B[b]] for b in bones) > .5
        tree = cKDTree(self.bP[m]); _, i = tree.query(G.reshape(-1, 3), k=6)
        return self.bW[m][i].mean(1).reshape(G.shape[:2] + (NB,))

    def shell(self, reg, y0, y1, pad=.015, a0=0, a1=2 * math.pi, rows=8, cols=32, rough=.8, metal=0., bulge=0., bones=None, flare=0.):
        """A fitted band around the torso between heights y0 (top) and y1."""
        pts = self.body_pts(*(bones or ('hips', 'spine', 'chest', 'chest2', 'clavL', 'clavR')))
        ang = np.linspace(a0, a1, cols); G = np.zeros((rows, cols, 3))
        for r in range(rows):
            t = r / (rows - 1); y = y0 + (y1 - y0) * t
            s = pts[np.abs(pts[:, 1] - y) < .035]
            if len(s) < 8: s = pts[np.argsort(np.abs(pts[:, 1] - y))[:60]]
            cz = (s[:, 2].min() + s[:, 2].max()) / 2
            sa = np.arctan2(s[:, 0], s[:, 2] - cz); sr = np.hypot(s[:, 0], s[:, 2] - cz)
            rad = np.array([sr[np.abs(np.angle(np.exp(1j * (sa - a)))) < .3].max(initial=.05) for a in ang])
            rad = ndimage.uniform_filter1d(rad, 3, mode='wrap' if a1 - a0 > 6 else 'nearest')
            rad = rad + pad + bulge * math.sin(t * math.pi) + flare * t
            G[r] = np.stack([np.sin(ang) * rad, np.full(cols, y), cz + np.cos(ang) * rad], 1)
        G[1:-1, :, [0, 2]] = ndimage.uniform_filter1d(G[..., [0, 2]], 3, axis=0)[1:-1]
        self.grid(G, reg, self.nearest_w(G, bones or ('hips', 'spine', 'chest', 'chest2')), rough, metal, closed=a1 - a0 > 6, flip=True)
        return G

    def cape(self, reg, bot=.25, width=.42, spread=1.9, folds=7, rough=.9):
        sh = self.J[B['uaL']]; nk = self.J[4]
        rows, cols = 14, 28
        G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        c, e = self.section(self.J[3, 1])
        for r in range(rows):
            t = r / (rows - 1)
            y = nk[1] - .03 + (bot - nk[1]) * t
            sp = spread * (1 - .35 * t)
            ang = math.pi + np.linspace(-sp, sp, cols)
            grow = sstep(0, .18, t)
            rx = .09 + (sh[0] + .07 - .09) * grow + (width - sh[0] - .07) * t
            rz = .09 + (e[2] + .07 - .09) * grow + .12 * t
            f = 1 + .07 * t * np.sin(ang * folds)
            G[r] = np.stack([np.sin(ang) * rx * f, np.full(cols, y), c[2] - .02 * t + np.cos(ang) * rz * f], 1)
            low = sstep(.3, 1, t) * .8
            W[r, :, 3] = 1 - low; W[r, :, 0] = low
        self.grid(G, reg, W, rough, flip=True)

    def head_box(self):
        P = self.hP[self.hP[:, 1] > self.eye[1] - .02]
        P = P[np.abs(P[:, 0]) < .11]
        return P.min(0), P.max(0)

    def dome(self, reg, c, rad, t0=0, t1=math.pi / 2, a0=0, a1=2 * math.pi, bone='head', rows=8, cols=24, rough=.7, metal=0., shape=None, two=True):
        th = np.linspace(t0, t1, rows)[:, None]; ph = np.linspace(a0, a1, cols)[None, :]
        th, ph = np.broadcast_arrays(th, ph)
        k = shape(th, ph) if shape else 1
        G = np.stack([np.sin(th) * np.sin(ph) * rad[0] * k, np.cos(th) * rad[1] * k + 0 * ph, np.sin(th) * np.cos(ph) * rad[2] * k], -1) + c
        self.grid(G, reg, bone, rough, metal, closed=a1 - a0 > 6, two=two, flip=True)

    def tube(self, reg, pts, rad, bone='head', n=10, rough=.7, metal=0., flat=1.0, up=(0, 1, 0)):
        pts = np.asarray(pts, float); rad = np.broadcast_to(np.asarray(rad, float), (len(pts),))
        d = norm(np.gradient(pts, axis=0)); G = np.zeros((len(pts), n + 1, 3))
        a = np.linspace(0, 2 * math.pi, n + 1)
        for i, p in enumerate(pts):
            u = np.cross(d[i], up)
            if np.linalg.norm(u) < .1: u = np.cross(d[i], (1, 0, 0))
            u = norm(u); v = np.cross(d[i], u)
            G[i] = p + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v * flat) * rad[i]
        W = bone if isinstance(bone, str) else np.broadcast_to(np.asarray(bone)[:, None, :], G.shape[:2] + (NB,))
        self.grid(G, reg, W, rough, metal, closed=True, two=False)

    def hood(self, reg, open_=.8):
        lo, hi = self.head_box(); e = self.eye
        c = np.array([0, e[1] - .01, (lo[2] + hi[2]) / 2 - .015])
        rad = np.array([min(max(hi[0], .08), .09) + .03, hi[1] - c[1] + .03, (hi[2] - lo[2]) / 2 + .035])
        rows, cols = 14, 28; G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        for r in range(rows):
            t = r / (rows - 1)
            th = t * 2.6
            op = open_ * sstep(.55, 1.25, th) * (1 - .5 * sstep(2.0, 2.6, th))
            ang = np.linspace(op, 2 * math.pi - op, cols)
            drop = max(0, th - 1.6)
            y = c[1] + math.cos(min(th, 1.6)) * rad[1] - drop * .2
            s_ = math.sin(min(th, 1.6)) ** .8
            k = 1 - .15 * math.sin(min(drop / .7, 1) * math.pi) + max(0, drop - .6) * .9
            back = np.maximum(-np.cos(ang), 0)
            G[r] = np.stack([np.sin(ang) * rad[0] * s_ * k, y - .02 * back * (th < 1.6) * t, c[2] + np.cos(ang) * rad[2] * s_ * k - .03 * back * s_ - drop * .02], 1)
            w = sstep(1.9, 2.5, th)
            W[r, :, 5] = 1 - w; W[r, :, 3] = w
        self.grid(G, reg, W, .9, flip=True)
        self.hair = None

    def mantle(self, reg, drop=.28, rough=.9):
        """Short shoulder cape."""
        nk = self.J[4]; sh = self.J[B['uaL']]
        c, e = self.section(self.J[3, 1])
        rows, cols = 8, 36; ang = np.linspace(0, 2 * math.pi, cols); G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        for r in range(rows):
            t = r / (rows - 1); y = nk[1] + .0 - drop * t
            g = math.sin(min(1, t * 1.8) * math.pi / 2)
            rx = .085 + (sh[0] + .03 - .085) * g + .02 * t; rz = .085 + (e[2] + .03 - .085) * g + .02 * t
            f = 1 + .03 * t * np.sin(ang * 11)
            G[r] = np.stack([np.sin(ang) * rx * f, np.full(cols, y), c[2] + np.cos(ang) * rz * f], 1)
            side = sstep(.3, 1, np.abs(np.sin(ang))) * t * .45
            W[r, :, 3] = 1 - side; W[r, :, B['uaL']] = side * (np.sin(ang) > 0); W[r, :, B['uaR']] = side * (np.sin(ang) <= 0)
        self.grid(G, reg, W, rough, closed=True, flip=True)

    def sleeves(self, reg, flare=.03, rough=.9):
        for s in 'LR':
            a, b = self.J[B['fa' + s]], self.J[B['hand' + s]]
            ts = np.linspace(.2, .92, 6); pts = a + (b - a) * ts[:, None]
            pts[:, 1] -= .02 * ts ** 2
            self.tube(reg, pts, .045 + flare * ts ** 2, 'fa' + s, 14, rough)

    def hat(self, kind, reg, reg2=None):
        lo, hi = self.head_box(); e = self.eye
        cz = (lo[2] + hi[2]) / 2; rx = min(max(hi[0], .075), .095); rz = (hi[2] - lo[2]) / 2
        top = hi[1]; c = np.array([0, e[1] + .055, cz])
        if kind == 'tricorne':
            self.dome(reg, c, (rx + .012, top - c[1] + .03, rz + .012), 0, 1.6, rough=.6, metal=.3)
            ang = np.linspace(0, 2 * math.pi, 49); G = np.zeros((5, 49, 3))
            tri = .5 + .5 * np.cos(3 * ang)
            for r in range(5):
                t = r / 4; k = 1 + t * (.25 + .75 * tri)
                G[r] = np.stack([np.sin(ang) * (rx + .01) * k, c[1] + t * (.075 - .06 * tri), cz + np.cos(ang) * (rz + .01) * k], 1)
            self.grid(G, reg, 'head', .6, .3, closed=True)
            if reg2: self.tube(reg2, G[-1], .006, 'head', 5, .4, .6)
        elif kind == 'beret':
            self.dome(reg, np.array([.025, top - .035, cz - .01]), (rx + .045, .06, rz + .035), 0, 2.1, rough=.95)
        elif kind == 'fedora':
            self.dome(reg, c, (rx + .012, top - c[1] + .05, rz + .012), 0, 1.6, rough=.9)
            self.brim(reg, c, rx + .01, rz + .01, .07, -.012)
            self.dome(reg2 or reg, c, (rx + .016, top - c[1] + .05, rz + .016), 1.3, 1.55, rows=2)
        elif kind == 'stetson':
            self.dome(reg, c, (rx + .012, top - c[1] + .08, rz + .012), 0, 1.6, rough=.9)
            self.brim(reg, c, rx + .01, rz + .01, .11, .0, curl=.05)
        elif kind == 'helm':
            cc = np.array([0, e[1], cz + .005]); R = np.array((rx + .025, top - cc[1] + .05, rz + .03))
            def shp(th, ph):
                snout = .28 * np.exp(-((th - 1.85) / .3) ** 2) * np.maximum(np.cos(ph), 0) ** 8
                crest = .06 * np.exp(-(np.sin(ph) / .15) ** 2) * (th < 1.5)
                return 1 + snout + crest + .25 * np.maximum(th - 2.1, 0)
            self.dome(reg, cc, R, 0, 2.6, rough=.35, metal=1, shape=shp, rows=16, cols=32)
            self.dome(reg2, cc, R * 1.015, 1.5, 1.6, -1.0, 1.0, rows=2, cols=16, rough=.5, shape=shp)
            self.hair = None
        elif kind == 'kettle':
            self.dome(reg, c - [0, .01, 0], (rx + .02, top - c[1] + .04, rz + .02), 0, 1.6, rough=.4, metal=1)
            self.brim(reg, c - [0, .01, 0], rx + .02, rz + .02, .06, -.025, metal=1)
        elif kind == 'crown':
            ang = np.linspace(0, 2 * math.pi, 49); G = np.zeros((3, 49, 3))
            for r in range(3):
                h = (.05 + .035 * np.maximum(np.cos(ang * 8), 0)) if r == 0 else .03 if r == 1 else 0
                G[r] = np.stack([np.sin(ang) * (rx + .008), c[1] - .015 + h * .8 + 0 * ang, cz + np.cos(ang) * (rz + .012)], 1)
            self.grid(G, reg, 'head', .3, 1, closed=True, flip=True)
        elif kind == 'mitre':
            self.dome(reg, c, (rx + .01, .22, rz * .8), 0, 1.57, rough=.7, cols=4, a0=0, shape=lambda th, ph: 1 + .5 * np.sin(th * 2) * np.abs(np.sin(ph)))
        elif kind == 'visor':
            cc = np.array([0, e[1], cz]); R = (rx + .02, top - cc[1] + .02, rz + .025)
            self.dome(reg, cc, R, 0, 2.4, rough=.3, metal=.8)
            self.dome(reg2, cc, np.array(R) * 1.02, 1.3, 1.85, -1.1, 1.1, rows=4, cols=14, rough=.1, metal=1)
            self.hair = None

    def brim(self, reg, c, rx, rz, w, droop, curl=0, metal=0.):
        ang = np.linspace(0, 2 * math.pi, 33); G = np.zeros((3, 33, 3))
        for r in range(3):
            t = r / 2
            G[r] = np.stack([np.sin(ang) * (rx + w * t), c[1] + droop * t + curl * t * t * np.abs(np.sin(ang)), c[2] + np.cos(ang) * (rz + w * t)], 1)
        self.grid(G, reg, 'head', .4 if metal else .9, metal, closed=True, flip=True)

    def pads(self, reg, size=.1, metal=0., rough=.6, lift=.03, flat=.6, on='ua', inset=.02):
        for s, sg in (('L', 1), ('R', -1)):
            c = self.J[B['ua' + s]] + [sg * inset, lift, 0]
            self.dome(reg, c, (size * 1.1, size * flat, size), 0, 1.7, bone=on + s, rough=rough, metal=metal, rows=5, cols=16)

    def limb(self, reg, a, b, t0, t1, pad=.012, metal=1., rough=.35, n=12):
        A, Bp = self.J[B[a]], self.J[B[b]]
        pts = self.body_pts(a)
        d = Bp - A; L = np.linalg.norm(d); d = d / L
        ts = np.linspace(t0, t1, 5); cs, rs = [], []
        for t in ts:
            p = A + d * L * t; q = pts - p; al = q @ d; s = q[np.abs(al) < .03]
            if len(s) < 4: s = q[np.argsort(np.abs(al))[:20]]
            s = s - (s @ d)[:, None] * d; m = (s.min(0) + s.max(0)) / 2
            cs.append(p + m); rs.append(np.percentile(np.linalg.norm(s - m, axis=1), 90) + pad)
        self.tube(reg, cs, rs, a, n, rough, metal, up=(0, 0, 1))

    def horns(self, reg):
        lo, hi = self.head_box()
        for sg in (1, -1):
            b = np.array([sg * .05, hi[1] - .04, self.eye[2] - .02])
            t = np.linspace(0, 1, 7)[:, None]
            pts = b + np.concatenate([sg * .05 * t, .09 * t - .03 * t * t, -.1 * t * t + .02 * t], 1)
            self.tube(reg, pts, .022 * (1 - t[:, 0]) + .002, 'head', 8, .5)

    def ears(self, reg):
        lo, hi = self.head_box()
        for sg in (1, -1):
            b = np.array([sg * (min(hi[0], .085) - .005), self.eye[1] - .02, self.eye[2] - .09])
            self.tube(reg, [b, b + [sg * .02, .03, -.015], b + [sg * .035, .07, -.035]], [.022, .014, .001], 'head', 6, .6, flat=.4, up=(0, 0, 1))

    def collar(self, reg, h=.05, r=.068):
        nk = self.J[4]; c = np.array([0, nk[1] - .01, nk[2] + .01])
        self.tube(reg, [c, c + [0, h, .005]], [r + .008, r], 'neck', 16, .8, up=(0, 0, 1))

    def tab(self, reg):
        nk = self.J[4]
        pts = self.body_pts('chest2', 'neck', 'clavL', 'clavR', thr=.3)
        s = pts[(np.abs(pts[:, 0]) < .03) & (np.abs(pts[:, 1] - (nk[1] - .04)) < .03)]
        z = (s[:, 2].max() if len(s) else nk[2] + .08) + .006
        y = nk[1] - .035
        G = np.array([[[-.018, y + .012, z], [.018, y + .012, z]], [[-.018, y - .012, z + .006], [.018, y - .012, z + .006]]])
        self.grid(G, reg, 'chest2', .6)

    def gear(self, which, color=None, rough=.6, metal=0.):
        P, N, UV, W = self.raw.extra(which)
        if not len(P): return
        im = arr(self.raw.image('extra', size=256, which=which))
        if color:
            L = lum(im); im = hexc(color) * np.clip(L / (np.median(L) + 1e-3), .4, 1.8)[..., None]
        self.put('extra', im); self.add(P, N, remap(UV, 'extra', .01), W, rough, metal)

    def widen(self, k=1.1, kz=None):
        """Broaden the torso (applied to everything built so far)."""
        kz = kz or k
        def f(P, W):
            w = sum(W[:, B[b]] for b in ('spine', 'chest', 'chest2', 'hips'))[:, None]
            s = 1 + (np.array([k, 1, kz]) - 1) * w
            return P * s
        self.bP = f(self.bP, self.bW)
        self.parts = [(f(p[0], p[3]),) + p[1:] for p in self.parts]

    # ------------------------------------------------------------ output
    def save(self, name, scale=1.0, lo=False):
        c = np.repeat(self.keep, 3)
        self.put('body', self.bimg, self.bn, self.dye)
        self.add(self.bP[c], self.bN[c], remap(self.bUV[c], 'body'), self.bW[c], self.brough, self.bmetal)
        self.put('head', self.himg, self.hn)
        self.add(self.hP, self.hN, remap(self.hUV, 'head'), self.hW, .55, 0)
        if self.hair is not None and self.hairimg is not None and len(self.hair[0]):
            h = arr(self.hairimg)
            # bleed colour into transparent texels
            m = h[..., 3] > .3
            if m.any():
                ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
                h[..., :3] = h[..., :3][ind[0], ind[1]]
            self.put('hair', h)
            P, N, UV, W = self.hair
            self.add(P, N, remap(UV, 'hair', .01), W, .6, 0, True)
        write_fig(name, self.parts, self.J, self.eye, self.raw.female, scale)
        has_a = any(p[6] for p in self.parts)
        out = f'{GAME}/assets/cast/{name}'
        c = img(self.col if has_a else self.col[..., :3])
        if lo: c = c.resize((768, 1152), Image.LANCZOS)
        c.save(out + '.webp', quality=78, method=5)
        img(self.nrm).resize((AW // 2, AH // 2) if not lo else (384, 576), Image.BILINEAR).save(out + '_n.webp', quality=72, method=5)


def delta(a):
    a = np.asarray(a).astype('<i4').T
    return np.diff(a, axis=1, prepend=0).astype('<i2')


def write_fig(name, parts, J, eye, female, scale=1.0, **extra):
    parts = sorted(parts, key=lambda p: p[6])
    P = np.concatenate([p[0] for p in parts]); N = np.concatenate([p[1] for p in parts])
    UV = np.concatenate([p[2] for p in parts]); W = np.concatenate([p[3] for p in parts])
    RM = np.concatenate([np.tile([p[4], p[5]], (len(p[0]), 1)) for p in parts])
    n_op = sum(len(p[0]) for p in parts if not p[6])
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1, keepdims=True) + 1e-9
    w8 = (np.round(w * 51) * 5).astype(int); w8[:, 0] += 255 - w8.sum(1); idx[w8 == 0] = 0
    rec = np.zeros(len(P), [('p', '<i2', 3), ('n', 'i1', 3), ('r', 'u1'), ('m', 'u1'), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])
    rec['p'] = np.round(P / 2.5 * 8191) * 4; rec['n'] = np.round(N * 63) * 2
    rec['r'] = RM[:, 0] * 255; rec['m'] = RM[:, 1] * 255
    rec['uv'] = np.round(np.clip(UV, 0, 1) * 8191) * 8; rec['j'] = idx; rec['w'] = w8
    _, first, inv = np.unique(rec.view('V23'), return_index=True, return_inverse=True)
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
    v = rec[first[order]]; I = rank[inv.ravel()]
    assert len(v) < 65536, len(v)
    pk = Pack()
    meta = {'J': np.round(J, 4).ravel().tolist(), 'eye': np.round(eye, 3).tolist(), 'f': int(female), 'sc': 2.5, 's': scale, 'n': len(v),
            'p': pk.add(delta(v['p'])), 'nr': pk.add(v['n'].T), 'rm': pk.add(np.stack([v['r'], v['m']])), 'uv': pk.add(delta(v['uv'].astype('<i4') // 8)),
            'j': pk.add(v['j'].T), 'w': pk.add(v['w'].T), 'i': pk.add(delta(I[:, None].astype('<i4'))), 'op': n_op, **extra}
    pk.save(f'{GAME}/assets/cast/{name}.bin', meta)
    print(name, len(v), 'verts', len(I) // 3, 'tris')
