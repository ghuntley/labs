# Redresses Rocketbox avatars for Jumper. Added garments follow the rig, and facial shapes
# ride along for lip sync. Adapted from tests/left-hand-of-darkness/art/cast.py.
import sys, os, math
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy import sparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
from pack import Pack, GAME

AW, AH = 1024, 1536
REG = {'body': (0, 0, 768, 768), 'head': (0, 768, 768, 768), 'hair': (768, 0, 256, 256)}
for i in range(10): REG[f's{i}'] = (768 + (i % 2) * 128, 256 + (i // 2) * 128, 128, 128)
REG['g0'] = (768, 896, 256, 320); REG['g1'] = (768, 1216, 256, 320)
# Surface classes understood by js/gfx/actors.js
MAT = {'plain': 0, 'wool': 1, 'leather': 2, 'fur': 3, 'metal': 4, 'knit': 5, 'brocade': 6, 'skin': 7}
ROUGH = {'plain': .7, 'wool': .92, 'leather': .62, 'fur': .95, 'metal': .3, 'knit': .95, 'brocade': .6, 'skin': .5}
TORSO = ('hips', 'spine', 'chest', 'chest2', 'clavL', 'clavR')
ARMS = ('uaL', 'faL', 'uaR', 'faR')
LEGS = ('thL', 'shL', 'thR', 'shR')
FEET = ('ftL', 'toeL', 'ftR', 'toeR')
HANDS = ('handL', 'fingL', 'fing2L', 'handR', 'fingR', 'fing2R')


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def arr(im): return np.asarray(im, np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def wsum(W, bones): return sum(W[..., B[b]] for b in bones)


def noise(n, scale, seed=0, m=None):
    r = np.random.default_rng(seed).standard_normal((n, m or n))
    r = ndimage.gaussian_filter(r, scale, mode='wrap'); return r / (r.std() + 1e-9)


def remap(uv, reg, pad=0.0):
    x, y, w, h = REG[reg]
    u = pad + np.clip(uv[:, 0], 0, 1) * (1 - 2 * pad); v = pad + np.clip(uv[:, 1], 0, 1) * (1 - 2 * pad)
    return np.stack([(x + u * w) / AW, 1 - (y + (1 - v) * h) / AH], 1)


def weld(P):
    _, idx, inv = np.unique(np.round(P * 2000).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    return idx, inv.ravel()


def vnormals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], n)
    return norm(N)


def adjacency(n, F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    A.data[:] = 1
    return A


def relax(V, A, it=5, k=.5, fixed=None):
    deg = np.asarray(A.sum(1)).ravel() + 1e-9
    for _ in range(it):
        M = (A @ V) / deg[:, None]
        step = (M - V) * k
        if fixed is not None: step[fixed] = 0
        V = V + step
    return V


class Fig:
    def __init__(self, cache, body, head=None):
        self.raw = r = Raw(cache, body)
        self.hraw = h = Raw(cache, head) if head else r
        self.J = r.J.copy()
        self.parts = []  # dict(P,N,UV,W,rough,mat,alpha,S)
        self.col = np.zeros((AH, AW, 4), np.float32); self.col[..., 3] = 1
        self.nrm = np.zeros((AH, AW, 3), np.float32); self.nrm[..., :2] = .5
        self.sw = 0; self.gsw = 0
        self.bP, self.bN, self.bUV, self.bW = r.part('body')
        self.bimg = arr(r.image('body', size=768))
        n = r.image('body', 'normal', 768); self.bn = arr(n) if n else np.full((768, 768, 3), .5, np.float32)
        off = r.J[5] - h.J[5]
        self.hP, self.hN, self.hUV, self.hW = h.part('head'); self.hP += off
        self.hS = h.part_shapes('head')
        self.eye = h.eye + off
        self.himg = arr(h.image('head', size=768))
        n = h.image('head', 'normal', 768); self.hn = arr(n) if n else np.full((768, 768, 3), .5, np.float32)
        self.hair = h.part('hair'); self.hair[0][...] += off
        self.hairimg = h.image('hair', size=256)
        self.keep = np.ones(len(self.bP) // 3, bool)
        self.bmat = 'wool'
        self.dye = np.zeros((768, 768), np.float32)
        self.kind = {}
        self.regions()
        self.hy = self.J[0, 1]; self.nk = self.J[4, 1]

    # ------------------------------------------------------------ texture regions
    def regions(self):
        P = self.bP.reshape(-1, 3, 3).mean(1); W = self.bW.reshape(-1, 3, NB).mean(1)
        legs = wsum(W, LEGS); low = (P[:, 1] < .16 * self.J[0, 1] / .9) * legs
        feet = wsum(W, FEET) + low
        val = np.stack([legs - low, feet, wsum(W, HANDS)], 1)
        val2 = np.stack([wsum(W, ARMS), np.clip(P[:, 1] / 2, 0, 1), np.ones(len(P))], 1)
        val3 = np.stack([np.clip(P[:, 0] + .5, 0, 1), np.clip(P[:, 2] * 2 + .5, 0, 1), np.clip(np.abs(P[:, 0]), 0, 1)], 1)
        m = arr(raster(self.bUV, np.ones((len(P), 3)), 384))[..., 0] > .5
        ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
        def grow(v):
            a = arr(raster(self.bUV, v, 384))[ind[0], ind[1]]
            return np.repeat(np.repeat(a, 2, 0), 2, 1)
        a, b, c = grow(val), grow(val2), grow(val3)
        self.legs, self.feet, self.hands, self.arms, self.y = a[..., 0], a[..., 1], a[..., 2], b[..., 0], b[..., 1] * 2
        self.x, self.z, self.ax = c[..., 0] - .5, (c[..., 1] - .5) / 2, c[..., 2]
        self.torso = np.clip(1 - self.legs - self.feet - self.hands - self.arms, 0, 1)
        face = self.himg[250:300, 300:468].reshape(-1, 3); self.skin = np.median(face, 0)
        self.tP, self.tW = P, W

    @property
    def top(self): return np.clip(self.torso + self.arms, 0, 1)
    @property
    def all(self): return np.clip(self.top + self.legs, 0, 1)

    def paint(self, mask, color, k=1.0, contrast=.6, flat=.6, dye=0.0):
        m = np.clip(mask, 0, 1).astype(np.float32)
        L = lum(self.bimg); sel = m > .5
        if not sel.any(): return
        mean = np.median(L[sel]) + 1e-3
        if flat:
            Lb = ndimage.gaussian_filter(L, 5); L = L * (1 - flat) + (Lb * .5 + mean * .5) * flat
        rel = np.clip((L / mean) ** contrast, .4, 1.8)
        new = hexc(color) * rel[..., None]
        self.bimg = self.bimg * (1 - m[..., None] * k) + new * (m[..., None] * k)
        if flat: self.bn[..., :2] = self.bn[..., :2] * (1 - m[..., None] * flat * .7) + .5 * m[..., None] * flat * .7
        self.dye = self.dye * (1 - m) + dye * m

    def face(self, skin=None, hair='#17110e', grey=0.0, sat=1.0, k=1.0, weather=0.0):
        """Recolour skin toward a target tone and hair toward a dark thatch."""
        a = self.himg.copy(); S = 768
        yy, xx = np.mgrid[0:S, 0:S] / S
        L = lum(a)[..., None]; fl = lum(self.skin)
        ch = a / (a.sum(-1, keepdims=True) + 1e-3); fc = self.skin / self.skin.sum()
        d = np.linalg.norm(ch - fc, axis=-1)
        oval = ((xx - .5) / .17) ** 2 + ((yy - .33) / .2) ** 2
        outer = sstep(.8, 1.3, oval) * (1 - sstep(.5, .56, yy) * (1 - sstep(.2, .3, np.abs(xx - .5))))
        outer = np.maximum(outer, ((yy > .6) & (xx > .32)).astype(np.float32))
        outer *= 1 - ((yy > .6) & (xx < .32))
        for ex in (.25, .75): outer *= 1 - np.exp(-(((xx - ex) / .04) ** 2 + ((yy - .36) / .06) ** 2)) * (1 - sstep(.06, .12, d))
        like = np.maximum(sstep(.8, .6, L[..., 0] / fl), sstep(.03, .07, d))
        hm = outer * np.maximum(like, sstep(1.6, 2.4, oval) * (yy < .45))
        eyes = np.zeros_like(hm)
        for ex in (.43, .57): eyes = np.maximum(eyes, np.exp(-(((xx - ex) / .035) ** 2 + ((yy - .28) / .014) ** 2)))
        hm = ndimage.gaussian_filter(hm * (1 - eyes), 3)[..., None]
        if skin:
            mul = hexc(skin) / (self.skin + 1e-3)
            mul = 1 + (mul - 1) * k
            # leave the mouth and eye strip in the corner alone
            keep = ((yy > .6) & (xx < .32)).astype(np.float32)
            sk = (1 - np.maximum(eyes * .8, ndimage.gaussian_filter(keep, 4)))[..., None]
            a2 = a * mul
            l2 = lum(a2)[..., None]; a2 = l2 + (a2 - l2) * sat
            a = a * (1 - sk) + a2 * sk
            hm2 = self.hands[..., None]
            ref = np.median(self.bimg[self.hands > .8], 0)
            self.bimg = self.bimg * (1 - hm2) + self.bimg * (hexc(skin) / (ref + 1e-3)) * hm2
            self.skin = self.skin * mul
        if weather:
            n = noise(S, 6, 3)[..., None]
            cheek = sum(np.exp(-(((xx - ex) / .05) ** 2 + ((yy - .34) / .04) ** 2)) for ex in (.41, .59, .5))[..., None]
            a = a * (1 - weather * .25 * cheek * np.array([0, .6, .7])) * (1 + n * .05 * weather)
        if hair or grey:
            c = hexc(hair or '#aaaaaa')
            if grey: c = c * (1 - grey) + np.array([.72, .71, .7]) * grey
            mean = np.median(L[..., 0][hm[..., 0] > .5]) if (hm > .5).any() else .2
            a = a * (1 - hm) + c * np.clip((L / (mean + 1e-3)) ** .7, .45, 1.8) * hm
            if self.hairimg is not None:
                h = arr(self.hairimg); hl = lum(h)[..., None]
                h[..., :3] = c * np.clip(hl / (hl[h[..., 3] > .3].mean() + .05 if (h[..., 3] > .3).any() else .2), .5, 1.8)
                self.hairimg = img(h)
        self.himg = np.clip(a, 0, 1)

    # ------------------------------------------------------------ body shape
    def warp(self, f):
        self.bP = f(self.bP, self.bW)
        self.tP = self.bP.reshape(-1, 3, 3).mean(1)
        for p in self.parts: p['P'] = f(p['P'], p['W'])

    def build(self, chest=1.0, waist=1.0, hips=1.0, depth=1.0, belly=0.0, flat=0.0, limbs=1.0):
        """Reshape the torso."""
        J = self.J; hy, cy, nk = J[0, 1], J[3, 1], J[4, 1]
        cz = np.median(self.bP[wsum(self.bW, TORSO) > .8][:, 2])
        def f(P, W):
            w = np.clip(wsum(W, TORSO) + .5 * wsum(W, ('thL', 'thR')) * sstep(hy - .25, hy - .05, P[:, 1]), 0, 1)
            y = P[:, 1]
            wy = (y - hy) / (nk - hy)
            kx = np.interp(wy, [-.2, 0, .3, .65, 1], [hips, hips, waist, chest, 1])
            kz = np.interp(wy, [-.2, .1, .35, .7, 1], [1, depth, depth, depth, 1])
            Q = P.copy()
            Q[:, 0] = P[:, 0] * (1 + (kx - 1) * w)
            dz = P[:, 2] - cz
            Q[:, 2] = cz + dz * (1 + (kz - 1) * w)
            if belly: Q[:, 2] += belly * w * np.exp(-((wy - .28) / .2) ** 2) * sstep(0, .1, dz) * np.exp(-(P[:, 0] / .16) ** 2)
            if flat: Q[:, 2] -= flat * w * np.exp(-((wy - .6) / .13) ** 2) * sstep(.04, .12, dz)
            if limbs != 1:
                for a, b in (('uaL', 'faL'), ('faL', 'handL'), ('uaR', 'faR'), ('faR', 'handR'), ('thL', 'shL'), ('shL', 'ftL'), ('thR', 'shR'), ('shR', 'ftR')):
                    A, d = J[B[a]], J[B[b]] - J[B[a]]
                    t = np.clip((P - A) @ d / (d @ d), 0, 1)
                    c = A + t[:, None] * d
                    Q += (P - c) * (limbs - 1) * W[:, B[a]][:, None]
            return Q
        self.warp(f)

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

    def swatch(self, color, kind='wool', dye=0.0, trim=None, trimw=.035, big=False, pattern=None, edge=None):
        if big: reg = f'g{self.gsw}'; self.gsw += 1
        else: reg = f's{self.sw}'; self.sw += 1
        _, _, w, h = REG[reg]; c = hexc(color); sd = self.sw + self.gsw * 17
        yy, xx = np.mgrid[0:h, 0:w]; yy = yy / h; xx = xx / w
        n1 = noise(h, 1, sd, w); n2 = noise(h, 10, sd + 9, w)
        if kind == 'fur':
            hgt = noise(h, (6, 1.2), sd, w) + .5 * noise(h, (3, .8), sd + 1, w); v = 1 + hgt * .22; bump = 1.4
        elif kind == 'metal':
            hgt = noise(h, (1, 10), sd, w) * .4 + n2 * .5; v = 1 + hgt * .06; bump = .2
        elif kind == 'leather':
            hgt = n1 * .4 + n2 * .8; v = 1 + hgt * .08; bump = .5
        else:
            hgt = n1 * .3 + n2 * .8 + np.sin(xx * w * 1.6) * np.sin(yy * h * 1.6) * .3; v = 1 + hgt * .06; bump = .5
        if pattern == 'quilt':
            q = np.abs(np.sin(yy * math.pi * 9)); hgt = hgt + q * 2; v = v * (.86 + .16 * q ** .6)
        elif pattern == 'diamond':
            q = np.minimum(np.abs(np.sin((xx + yy) * 40)), np.abs(np.sin((xx - yy) * 40))); hgt = hgt + q * 2; v = v * (.8 + .25 * q)
        elif pattern == 'folds':
            q = np.sin(xx * math.pi * 2 * 5 + n2 * 1.2) * sstep(.1, .8, yy); hgt = hgt + q * 1.2; v = v * (.95 + .06 * q)
        col = c * v[..., None]; d = np.full((h, w), dye, np.float32)
        def band(t, cc, emb=True):
            e = (np.sin(xx * 220) * np.sin(yy * 220) > 0) if emb else 1
            col[t] = (hexc(cc) * (v * (.9 + .1 * e))[..., None])[t]; d[t] = 0
        if trim:
            band((yy > 1 - trimw - .07), trim)
            band((yy > 1 - trimw - .1) & (yy < 1 - trimw - .09), trim, False)
        if edge:
            band((xx < .06 + edge[1]) | (xx > .94 - edge[1]), edge[0], False)
        gy, gx = np.gradient(hgt)
        self.put(reg, col, np.stack([.5 - gx * bump * .3, .5 + gy * bump * .3, d], -1), d)
        self.kind[reg] = kind
        return reg

    def add(self, P, N, UV, W, kind='wool', alpha=False, S=None, rough=None):
        self.parts.append(dict(P=np.asarray(P, float), N=norm(np.asarray(N, float)), UV=np.asarray(UV, float), W=np.asarray(W, float),
                               rough=rough or ROUGH[kind], mat=MAT[kind], alpha=alpha, S=S))

    def grid(self, G, reg, W, closed=False, two=True, flip=False):
        G = np.asarray(G, float); R, C, _ = G.shape; kind = self.kind[reg]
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
        self.add(f(G), f(N), f(UV), f(W), kind)
        if two:
            t2 = tri.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2); g = lambda A: A[t2[:, 0], t2[:, 1]]
            self.add(g(G) - g(N) * .004, -g(N), g(UV), g(W), kind)

    def body_pts(self, *bones, thr=.5):
        return self.bP[wsum(self.bW, bones) > thr]

    def section(self, y, pts=None, band=.04):
        pts = self.body_pts('hips', 'spine', 'chest', 'chest2', *LEGS) if pts is None else pts
        s = pts[np.abs(pts[:, 1] - y) < band]
        if len(s) < 4: s = pts[np.argsort(np.abs(pts[:, 1] - y))[:40]]
        lo, hi = s.min(0), s.max(0)
        return (lo + hi) / 2, (hi - lo) / 2

    def nearest_w(self, G, bones=None, k=8):
        m = np.ones(len(self.bP), bool) if bones is None else wsum(self.bW, bones) > .5
        tree = cKDTree(self.bP[m]); _, i = tree.query(G.reshape(-1, 3), k=k)
        return self.bW[m][i].mean(1).reshape(G.shape[:-1] + (NB,))

    def tube(self, reg, pts, rad, bone='head', n=10, flat=1.0, up=(0, 1, 0), jit=0.0, cap=False):
        pts = np.asarray(pts, float); rad = np.broadcast_to(np.asarray(rad, float), (len(pts),)).copy()
        if cap: rad[0] = rad[-1] = .001
        d = norm(np.gradient(pts, axis=0)); G = np.zeros((len(pts), n + 1, 3))
        a = np.linspace(0, 2 * math.pi, n + 1)
        rng = np.random.default_rng(len(pts))
        for i, p in enumerate(pts):
            u = np.cross(d[i], up)
            if np.linalg.norm(u) < .1: u = np.cross(d[i], (1, 0, 0))
            u = norm(u); v = np.cross(d[i], u)
            j = 1 + jit * rng.uniform(-1, 1, n + 1); j[-1] = j[0]
            G[i] = p + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v * flat) * (rad[i] * j)[:, None]
        W = bone if isinstance(bone, str) else np.broadcast_to(np.asarray(bone)[:, None, :], G.shape[:2] + (NB,))
        self.grid(G, reg, W, closed=True, two=False)

    # ------------------------------------------------------------ outfits
    def head_box(self):
        P = self.hP[self.hP[:, 1] > self.eye[1] - .02]
        P = P[np.abs(P[:, 0]) < .11]
        return P.min(0), P.max(0)

    def dome(self, reg, c, rad, t0=0, t1=math.pi / 2, a0=0, a1=2 * math.pi, bone='head', rows=8, cols=24, shape=None, two=True):
        th = np.linspace(t0, t1, rows)[:, None]; ph = np.linspace(a0, a1, cols)[None, :]
        th, ph = np.broadcast_arrays(th, ph)
        k = shape(th, ph) if shape else 1
        G = np.stack([np.sin(th) * np.sin(ph) * rad[0] * k, np.cos(th) * rad[1] * k + 0 * ph, np.sin(th) * np.cos(ph) * rad[2] * k], -1) + c
        self.grid(G, reg, bone, closed=a1 - a0 > 6, two=two, flip=True)

    def hood(self, reg, fur=None, open_=.85, deep=0.0):
        lo, hi = self.head_box(); e = self.eye
        c = np.array([0, e[1] - .01, (lo[2] + hi[2]) / 2 - .01])
        rad = np.array([min(max(hi[0], .08), .09) + .035, hi[1] - c[1] + .035, (hi[2] - lo[2]) / 2 + .04])
        rows, cols = 16, 30; G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        for r in range(rows):
            t = r / (rows - 1); th = t * 2.6
            op = open_ * sstep(.5, 1.2, th) * (1 - .6 * sstep(2.0, 2.6, th))
            ang = np.linspace(op, 2 * math.pi - op, cols)
            drop = max(0, th - 1.6)
            y = c[1] + math.cos(min(th, 1.6)) * rad[1] - drop * .19
            s_ = math.sin(min(th, 1.6)) ** .8
            k = 1 - .12 * math.sin(min(drop / .7, 1) * math.pi) + max(0, drop - .6) * 1.0
            back = np.maximum(-np.cos(ang), 0); fr = np.maximum(np.cos(ang), 0)
            G[r] = np.stack([np.sin(ang) * rad[0] * s_ * k, y - .02 * back * (th < 1.6) * t, c[2] + np.cos(ang) * rad[2] * s_ * k - .03 * back * s_ - drop * .02 + deep * fr * sstep(.3, 1, th) * (1 - sstep(1.8, 2.4, th))], 1)
            w = sstep(1.9, 2.5, th)
            W[r, :, 5] = 1 - w; W[r, :, 3] = w
        self.grid(G, reg, W, flip=True)
        if fur:
            rr = [r for r in range(rows) if .75 < r / (rows - 1) * 2.6 < 2.5]
            P = np.concatenate([G[rr[::-1], 0], G[rr, -1]]); Wp = np.concatenate([W[rr[::-1], 0], W[rr, -1]])
            P = P + [0, 0, .01]
            self.tube(fur, P, np.full(len(P), .03), Wp, 8, up=(0, 0, 1), jit=.25, cap=True)
        self.hair = None

    def cape(self, reg, bot=.25, width=.42, spread=1.9, folds=7):
        sh = self.J[B['uaL']]; nk = self.J[4]
        rows, cols = 14, 28
        G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        c, e = self.section(self.J[3, 1])
        for r in range(rows):
            t = r / (rows - 1); y = nk[1] - .03 + (bot - nk[1]) * t
            sp = spread * (1 - .35 * t); ang = math.pi + np.linspace(-sp, sp, cols)
            grow = sstep(0, .18, t)
            rx = .09 + (sh[0] + .08 - .09) * grow + (width - sh[0] - .08) * t
            rz = .09 + (e[2] + .08 - .09) * grow + .12 * t
            f = 1 + .07 * t * np.sin(ang * folds)
            G[r] = np.stack([np.sin(ang) * rx * f, np.full(cols, y), c[2] - .02 * t + np.cos(ang) * rz * f], 1)
            low = sstep(.3, 1, t) * .8
            W[r, :, 3] = 1 - low; W[r, :, 0] = low
        self.grid(G, reg, W, flip=True)

    # ------------------------------------------------------------ output
    def save(self, name, scale=1.0, lo=False, legs=1.0, shapes=True):
        c = np.repeat(self.keep, 3)
        self.put('body', self.bimg, self.bn, self.dye)
        hand = np.repeat(wsum(self.tW, HANDS) > .5, 3)
        for sel, kind in ((c & ~hand, self.bmat), (c & hand, getattr(self, 'glove', 'skin'))):
            if sel.any(): self.add(self.bP[sel], self.bN[sel], remap(self.bUV[sel], 'body'), self.bW[sel], kind)
        self.put('head', self.himg, self.hn)
        self.add(self.hP, self.hN, remap(self.hUV, 'head'), self.hW, 'skin', S=self.hS if shapes else None)
        if self.hair is not None and self.hairimg is not None and len(self.hair[0]):
            h = arr(self.hairimg); m = h[..., 3] > .3
            if m.any():
                ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
                h[..., :3] = h[..., :3][ind[0], ind[1]]
            self.put('hair', h)
            P, N, UV, W = self.hair
            self.add(P, N, remap(UV, 'hair', .01), W, 'fur', True)
        J, eye = self.J.copy(), self.eye.copy()
        if legs != 1:  # shorten everything between ankle and hip
            a, b = J[B['ftL'], 1], J[0, 1]
            f = lambda y: np.where(y < a, y, np.where(y < b, a + (y - a) * legs, y - (b - a) * (1 - legs)))
            for p in self.parts: p['P'] = p['P'].copy(); p['P'][:, 1] = f(p['P'][:, 1])
            J[:, 1] = f(J[:, 1]); eye[1] = f(eye[1])
        write_fig(name, self.parts, J, eye, self.raw.female, scale, self.hraw.shapes)
        has_a = any(p['alpha'] for p in self.parts)
        out = f'{GAME}/assets/cast/{name}'
        c = img(self.col if has_a else self.col[..., :3])
        if lo: c = c.resize((640, 960), Image.LANCZOS)
        c.save(out + '.webp', quality=80, method=5)
        img(self.nrm).resize((512, 768) if not lo else (320, 480), Image.BILINEAR).save(out + '_n.webp', quality=70, method=5)


def delta(a):
    a = np.asarray(a).astype('<i4').T
    return np.diff(a, axis=1, prepend=0).astype('<i2')


def write_fig(name, parts, J, eye, female, scale, shapes):
    parts = sorted(parts, key=lambda p: p['alpha'])
    cat = lambda k: np.concatenate([p[k] for p in parts])
    P, N, UV, W = cat('P'), cat('N'), cat('UV'), cat('W')
    RM = np.concatenate([np.tile([p['rough'] * 255, p['mat']], (len(p['P']), 1)) for p in parts])
    K = len(shapes)
    S = np.concatenate([p['S'] if p['S'] is not None else np.zeros((len(p['P']), K, 3)) for p in parts])
    n_op = sum(len(p['P']) for p in parts if not p['alpha'])
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1, keepdims=True) + 1e-9
    w8 = (np.round(w * 51) * 5).astype(int); w8[:, 0] += 255 - w8.sum(1); idx[w8 == 0] = 0
    rec = np.zeros(len(P), [('p', '<i2', 3), ('n', 'i1', 3), ('r', 'u1'), ('m', 'u1'), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])
    rec['p'] = np.round(P / 2.5 * 8191) * 4; rec['n'] = np.round(N * 63) * 2
    rec['r'] = RM[:, 0]; rec['m'] = RM[:, 1]
    rec['uv'] = np.round(np.clip(UV, 0, 1) * 8191) * 8; rec['j'] = idx; rec['w'] = w8
    _, first, inv = np.unique(rec.view('V23'), return_index=True, return_inverse=True)
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
    src = first[order]; v = rec[src]; I = rank[inv.ravel()]
    assert len(v) < 65536, len(v)
    pk = Pack()
    meta = {'J': np.round(J, 4).ravel().tolist(), 'eye': np.round(eye, 3).tolist(), 'f': int(female), 'sc': 2.5, 's': scale, 'n': len(v),
            'p': pk.add(delta(v['p'])), 'nr': pk.add(v['n'].T), 'rm': pk.add(np.stack([v['r'], v['m']])), 'uv': pk.add(delta(v['uv'].astype('<i4') // 8)),
            'j': pk.add(v['j'].T), 'w': pk.add(v['w'].T), 'i': pk.add(delta(I[:, None].astype('<i4'))), 'op': n_op}
    Sv = S[src]
    q = np.clip(np.round(Sv / .04 * 127), -127, 127).astype('i1')
    moving = np.nonzero(np.abs(q).max((1, 2)) > 0)[0]
    if len(moving):
        meta['shapes'] = shapes; meta['si'] = pk.add(moving, '<u2')
        meta['sd'] = pk.add(q[moving].transpose(1, 2, 0))
    pk.save(f'{GAME}/assets/cast/{name}.bin', meta)
    print(name, len(v), 'verts', len(I) // 3, 'tris', len(moving), 'moving', flush=True)
