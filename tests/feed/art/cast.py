# Dresses Rocketbox avatars as the people of Feed. Clothes are recoloured in place, or grown from the
# body surface so they follow the rig. Facial shapes ride along for lip sync.
# Grew out of the cast builders in tests/hyperion/art and tests/left-hand-of-darkness/art.
import sys, os, math
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy import sparse
from scipy.sparse import csgraph
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
from pack import Pack, GAME

AW, AH = 1024, 1536
REG = {'body': (0, 0, 768, 768), 'head': (0, 768, 768, 768), 'hair': (768, 0, 256, 256)}
for i in range(10): REG[f's{i}'] = (768 + (i % 2) * 128, 256 + (i // 2) * 128, 128, 128)
REG['g0'] = (768, 896, 256, 320); REG['g1'] = (768, 1216, 256, 320)
# Surface classes understood by js/gfx/actors.js
MAT = {'plain': 0, 'wool': 1, 'leather': 2, 'fur': 3, 'metal': 4, 'knit': 5, 'brocade': 6, 'skin': 7, 'vinyl': 8, 'glow': 9}
ROUGH = {'plain': .7, 'wool': .92, 'leather': .62, 'fur': .95, 'metal': .3, 'knit': .95, 'brocade': .6, 'skin': .5, 'vinyl': .32, 'glow': .4}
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


def texels(UV, A, size=768):
    """Interpolate per-corner attributes (n x k) across every texel the triangles cover."""
    T = (np.stack([UV[:, 0], 1 - UV[:, 1]], 1) * size - .5).reshape(-1, 3, 2); A = np.asarray(A, np.float32).reshape(-1, 3, A.shape[1])
    out = np.zeros((size, size, A.shape[2]), np.float32); hit = np.zeros((size, size), bool)
    for (a, b, c), v in zip(T, A):
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int), size - 1)
        if x1 < x0 or y1 < y0: continue
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        w0 = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / d; w1 = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / d; w2 = 1 - w0 - w1
        m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
        if not m.any(): continue
        out[yy[m], xx[m]] = w0[m, None] * v[0] + w1[m, None] * v[1] + w2[m, None] * v[2]; hit[yy[m], xx[m]] = True
    ind = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True)
    return out[ind[0], ind[1]], hit


def palette(X, k=4, seed=0):
    r = np.random.default_rng(seed); X = X[r.choice(len(X), min(len(X), 6000), replace=False)]
    C = X[np.argsort(X[:, 0])[np.linspace(len(X) * .1, len(X) * .9, k).astype(int)]].copy()
    for _ in range(10):
        l = ((X[:, None] - C[None]) ** 2).sum(-1).argmin(1)
        for i in range(k):
            if (l == i).any(): C[i] = X[l == i].mean(0)
    n = np.bincount(l, minlength=k)
    return C[n > len(X) * .06]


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
        self.bmat = 'plain'
        self.dye = np.zeros((768, 768), np.float32)
        self.kind = {}
        self.regions()
        self.hy = self.J[0, 1]; self.nk = self.J[4, 1]

    # ------------------------------------------------------------ texture regions
    def regions(self):
        P, W = self.bP, self.bW; hy = self.J[0, 1]; s = hy / .9
        # each island of the texture is usually one piece of clothing
        _, vid = weld(np.concatenate([self.bUV, np.zeros((len(P), 1))], 1)); F = vid.reshape(-1, 3)
        _, isl = sparse.csgraph.connected_components(adjacency(vid.max() + 1, F), directed=False)
        A, hit = texels(self.bUV, np.concatenate([P, np.stack([wsum(W, LEGS), wsum(W, FEET), wsum(W, HANDS), wsum(W, ARMS), isl[F].ravel()], 1)], 1))
        isl = np.round(A[..., 7]).astype(int)
        self.x, self.y, self.z = A[..., 0], A[..., 1], A[..., 2]; self.ax = np.abs(self.x)
        legs, feet, hands, arms = (A[..., i] for i in range(3, 7))
        soft = lambda m, r=1.2: ndimage.gaussian_filter(m.astype(np.float32), r)
        im = self.bimg; sm = np.stack([ndimage.gaussian_filter(im[..., i], 1.5) for i in range(3)], -1)
        ch = sm / (sm.sum(-1, keepdims=True) + .02); L = lum(sm)
        feat = np.concatenate([ch * 3, np.sqrt(L)[..., None] * .9], -1)

        # bare skin on the body, judged against the hands and kept only in broad patches
        ref = np.median(im[hands > .8], 0) if (hands > .8).any() else np.array([.7, .5, .4])
        rc = ref / (ref.sum() + 1e-3); rel = L / (lum(ref) + 1e-3)
        bare = (np.linalg.norm(ch - rc, axis=-1) < .04) & (rel > .5) & (rel < 1.6) & (hands < .5) & (ch[..., 0] > ch[..., 1] + .07) & (ch[..., 1] > ch[..., 2])
        # skin shows on forearms, shins and at the neck
        bare &= (arms > .5) | (self.y < hy - .3 * s) | (self.y > self.J[4, 1] - .16 * s)
        bare = ndimage.binary_closing(ndimage.binary_opening(bare, iterations=4), iterations=3)
        lab, n = ndimage.label(bare)
        if n: bare = np.isin(lab, 1 + np.nonzero(ndimage.sum(bare, lab, range(1, n + 1)) > 900)[0])
        self.bare = soft(bare, 1.2)

        # hands and shoes end where the cloth changes colour
        dist = lambda C: np.sqrt(((feat[..., None, :] - C) ** 2).sum(-1)).min(-1)
        def split(a_seed, b_seed, prior, zone, bias=.12):
            if a_seed.sum() < 200 or b_seed.sum() < 200: return prior > .5
            da, db = dist(palette(feat[a_seed])), dist(palette(feat[b_seed]))
            return np.where(zone, (db - da) + (prior - .5) * 2 * bias > 0, prior > .5)
        ok = hit & ~bare
        hand = hands > .5
        if (hands > .9).sum() > 200:
            like = np.linalg.norm(ch - rc, axis=-1) < .06
            hand = np.where((hands > .1) & (hands < .9), like | (hands > .75) & ~like & (np.linalg.norm(ch - rc, axis=-1) < .1), hand)
        def islands(mask, lo, hi):
            """Islands lying wholly within a band of heights take the verdict of their majority."""
            out = mask.astype(np.float32).copy()
            for k, box in enumerate(ndimage.find_objects(isl + 1)):
                if box is None: continue
                q = isl[box] == k; c = q & hit[box]
                if c.sum() < 30: continue
                y = self.y[box][c]
                if y.min() > lo and y.max() < hi: out[box][q] = float(mask[box][c].mean() > .5)
            return out
        shoe = np.clip(feet + (self.y < .1 * s) * legs, 0, 1)
        shoe = split(ok & (self.y < .07 * s), ok & (self.y > .25 * s) & (self.y < .4 * s), shoe, (self.y > .07 * s) & (self.y < .16 * s), .15)
        shoe = islands(ndimage.binary_opening(shoe, iterations=2) | (self.y < .07 * s), -1, .2 * s) > .5
        # the hem of the top follows the garments in the picture
        prior = np.clip(legs * 1.0, 0, 1) * (1 - arms)
        low = split(ok & (self.y > .35 * s) & (self.y < hy - .25 * s), ok & (self.y > hy + .2 * s) & (self.y < hy + .4 * s) & (arms < .2), prior,
                    (self.y > hy - .3 * s) & (self.y < hy + .2 * s) & (arms < .3), .1)
        # one clean hem line around the body
        turn = (np.arctan2(self.x, self.z) / (2 * np.pi) + .5) * 24; ang = turn.astype(int) % 24
        zone = ok & (np.abs(self.y - hy) < .25 * s) & (arms < .3); hem = np.full(24, np.nan); cuts = np.arange(hy - .22 * s, hy + .18 * s, .005)
        for k in range(24):
            q = zone & (ang == k)
            if q.sum() < 50: continue
            yy, ll = self.y[q], low[q]
            hem[k] = cuts[int(np.argmin([((yy < c) != ll).sum() for c in cuts]))]
        hem = np.where(np.isnan(hem), np.nanmedian(hem) if (~np.isnan(hem)).any() else hy, hem)
        hem = ndimage.uniform_filter1d(ndimage.median_filter(hem, 5, mode='wrap'), 3, mode='wrap')
        line = np.interp(turn - .5, np.arange(24), hem, period=24)
        low = (np.clip((line - self.y) / .006 + .5, 0, 1) * (arms < .5)).astype(np.float32)
        for k, box in enumerate(ndimage.find_objects(isl + 1)):
            if box is None: continue
            q = isl[box] == k; c = q & hit[box]
            if c.sum() < 30: continue
            y = self.y[box][c]; v = low[box][c].mean()
            if (y.max() < hy + .25 * s and v > .6) or (y.min() > hy - .3 * s and v < .4): low[box][q] = float(v > .5)
        self.hands, self.feet = soft(hand), soft(shoe & ~hand)
        self.legs = (low * (1 - self.feet) * (1 - self.hands)).astype(np.float32); self.arms = np.clip(arms, 0, 1) * (1 - self.hands)
        self.torso = np.clip(1 - self.legs - self.feet - self.hands - self.arms, 0, 1)
        face = self.himg[250:300, 300:468].reshape(-1, 3); self.skin = np.median(face, 0)
        self.tP, self.tW = P.reshape(-1, 3, 3).mean(1), W.reshape(-1, 3, NB).mean(1)
        # where each texel of the head sits, relative to the eyes
        self.hpos, _ = texels(self.hUV, self.hP - self.eye * [0, 1, 1], 384)
        self.hpos = np.repeat(np.repeat(self.hpos, 2, 0), 2, 1)

    @property
    def top(self): return np.clip(self.torso + self.arms, 0, 1)
    @property
    def all(self): return np.clip(self.top + self.legs, 0, 1)

    def paint(self, mask, color, k=1.0, contrast=.6, flat=.6, dye=0.0):
        m = np.clip(mask, 0, 1).astype(np.float32)
        L = lum(self.bimg); sel = m > .5
        if not sel.any(): return
        mean = np.median(L[sel]) + 1e-3
        # keep folds and seams, but even out prints and panels of another colour
        wgt = ndimage.gaussian_filter(m, 8) + 1e-3; Lb = ndimage.gaussian_filter(L * m, 8) / wgt
        Lb = np.where(wgt > .05, Lb, mean) + 1e-3
        L = L / Lb * mean * (Lb / mean) ** (.3 * (1 - flat))
        if flat > .3: L = L * (1 - flat * .6) + mean * flat * .6
        rel = np.clip((L / mean) ** contrast, .5, 1.6)
        new = hexc(color) * rel[..., None]
        self.bimg = self.bimg * (1 - m[..., None] * k) + new * (m[..., None] * k)
        if flat: self.bn[..., :2] = self.bn[..., :2] * (1 - m[..., None] * flat * .7) + .5 * m[..., None] * flat * .7
        self.dye = self.dye * (1 - m) + dye * m

    def wear(self, top=None, legs=None, shoes=None, dye=0.0, flat=.15, contrast=.85, cover=False):
        """Recolour the clothes the avatar already wears, keeping their folds and seams."""
        keep = 1 if cover else 1 - self.bare
        if cover: self.covered = True
        if top and legs:  # paint the top under the hem so no seam of the old cloth shows
            self.paint(np.maximum(self.top, (self.legs > .02) * 1.) * keep, top, contrast=contrast, flat=flat, dye=dye)
        elif top: self.paint(self.top * keep, top, contrast=contrast, flat=flat, dye=dye)
        if legs: self.paint(self.legs * keep, legs, contrast=contrast, flat=flat)
        if shoes: self.paint(self.feet, shoes, contrast=.8, flat=.2)

    def stripe(self, mask, color, k=1.0):
        self.paint(mask * (1 - self.bare), color, k=k, contrast=.6, flat=.3)

    def sore(self, x, y, z=None, r=.014, k=.8, seed=0, body=False):
        """A small, restrained red patch. Head coordinates are relative to the point between the eyes."""
        if body:
            d = np.sqrt((self.x - x) ** 2 + (self.y - y) ** 2 + ((self.z - z) ** 2 if z is not None else 0)); im = self.bimg
        else:
            P = self.hpos; d = np.sqrt((P[..., 0] - x) ** 2 + (P[..., 1] - y) ** 2 + ((P[..., 2] - z) ** 2 if z is not None else 0)); im = self.himg
        n = noise(768, 3, seed)
        m = (sstep(r, r * .45, d + n * r * .25) * k)[..., None]
        if not body: m = m * (np.arange(768)[:, None, None] < 768 * .62)
        new = im * np.array([.95, .52, .52]) * (1 - .12 * sstep(r * .5, 0, d)[..., None])
        im[...] = im * (1 - m) + new * m

    def shave(self):
        """Take the hair off, leaving a faint shadow on the scalp."""
        P = self.hpos
        line = np.interp(P[..., 2], [-.2, -.13, -.08, -.03, .02], [-.11, -.07, .025, .05, .058])
        m = sstep(line - .012, line + .012, P[..., 1])
        m = ndimage.gaussian_filter(m.astype(np.float32), 4)[..., None]
        n = noise(768, 2, 5)[..., None]
        scalp = self.skin * np.array([.92, .9, .93]) * (1 + n * .03)
        self.himg = self.himg * (1 - m) + scalp * m
        self.hn[..., :2] = self.hn[..., :2] * (1 - m) + .5 * m
        self.hair = None

    def extra(self, which, reg='g0', kind='plain'):
        P, N, UV, W = self.raw.extra(which)
        im = self.raw.image('extra', size=256, which=which)
        if im is None or not len(P): return
        n = self.raw.image('extra', 'normal', 256, which)
        self.put(reg, arr(im), arr(n) if n else None)
        self.add(P, N, remap(UV, reg), W, kind)

    def dress(self, top, legs, boots='#2a211b', gloves=None, dye=0, flat=.7, cuff=None):
        self.paint(self.top, top, flat=flat, dye=dye)
        self.paint(self.legs, legs, flat=flat)
        self.paint(np.clip(self.feet + (self.y < .3 * self.hy / .9) * self.legs, 0, 1), boots, flat=.5)
        if cuff: self.paint(self.arms * sstep(self.J[B['handL'], 0] - .09, self.J[B['handL'], 0] - .08, self.ax), cuff)
        if gloves: self.paint(self.hands, gloves, contrast=.5, flat=.6)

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
        """Reshape the torso. flat presses the bust in for an androgynous line."""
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
        elif kind in ('vinyl', 'glow', 'plain'):
            hgt = n2 * .5; v = 1 + hgt * .03; bump = .15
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

    def grow(self, reg, sel, pad=.015, smooth=12, hide=True, puff=None, uvs=None):
        """Grow a garment from the body triangles where sel(P, W) holds."""
        m = sel(self.tP, self.tW)
        c = np.repeat(m, 3)
        P, W = self.bP[c], self.bW[c]
        idx, inv = weld(P); V, VW = P[idx].copy(), W[idx]
        F = inv.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        A = adjacency(len(V), F)
        e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
        ue, cnt = np.unique(e, axis=0, return_counts=True)
        bnd = np.zeros(len(V), bool); bnd[ue[cnt == 1].ravel()] = True
        V0 = V.copy()
        V = relax(V, A, smooth, .6, bnd)
        # smooth the ragged boundary along itself
        be = ue[cnt == 1]; be2 = np.concatenate([be, be[:, ::-1]])
        Ab = sparse.coo_matrix((np.ones(len(be2)), (be2[:, 0], be2[:, 1])), A.shape).tocsr()
        Vb = relax(V, Ab, 8, .5, ~bnd); V[bnd] = Vb[bnd]
        N = vnormals(V, F)
        # never sink inside the body
        inside = ((V0 - V) * N).sum(1)
        V = V + N * np.maximum(inside, 0)[:, None]
        V = relax(V, A, 3, .4, bnd); N = vnormals(V, F)
        off = np.full(len(V), pad) if puff is None else pad + puff(V)
        off = np.where(bnd, off * .6, off)
        V = V + N * off[:, None]
        V = relax(V, A, 2, .3, bnd); N = vnormals(V, F)
        VW = relax(VW, A, 4, .5)
        if uvs is None:
            lo, hi = V.min(0), V.max(0)
            uvs = np.stack([(np.arctan2(V[:, 0], V[:, 2] - (lo[2] + hi[2]) / 2) / math.pi * .5 + .5), (V[:, 1] - lo[1]) / (hi[1] - lo[1] + 1e-6)], 1)
            uvs[:, 0] = 1 - np.abs(uvs[:, 0] * 2 - 1)
        else: uvs = uvs(V)
        # a lip back to the body closes the edge
        E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
        key = set(map(tuple, ue[cnt == 1].tolist()))
        E = np.array([q for q in E.tolist() if (min(q), max(q)) in key]).reshape(-1, 2)
        inner = V - N * (off[:, None] + .01)
        T = F.ravel()
        uv = remap(uvs, reg, .07)
        self.add(V[T], N[T], uv[T], VW[T], self.kind[reg])
        if len(E):
            a, b = E[:, 0], E[:, 1]
            LP = np.stack([V[b], V[a], inner[a], V[b], inner[a], inner[b]], 1).reshape(-1, 3)
            LI = np.stack([b, a, a, b, a, b], 1).ravel()
            self.add(LP, N[LI], uv[LI], VW[LI], self.kind[reg])
        if hide: self.keep &= ~m
        return V

    def outline(self, y, ang, cz, band=.03):
        """Distance from the body's axis to its surface in each direction at height y."""
        T = self.bP.reshape(-1, 3, 3)[self.keep & (wsum(self.tW, ARMS + HANDS) < .3)]
        T = T[(T[:, :, 1].min(1) < y + band) & (T[:, :, 1].max(1) > y - band)]
        # sample the faces, since the mesh is sparse around the waist
        u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 7)); ok = u + v <= 1; u, v = u[ok], v[ok]
        S = (T[:, None, 0] + (T[:, None, 1] - T[:, None, 0]) * u[:, None] + (T[:, None, 2] - T[:, None, 0]) * v[:, None]).reshape(-1, 3)
        S = S[np.abs(S[:, 1] - y) < band]
        sa = np.arctan2(S[:, 0], S[:, 2] - cz); sr = np.hypot(S[:, 0], S[:, 2] - cz)
        rad = np.array([sr[np.abs(np.angle(np.exp(1j * (sa - q)))) < .16].max(initial=.05) for q in ang])
        return np.maximum(rad, ndimage.uniform_filter1d(rad, 5, mode='wrap'))

    def skirt(self, reg, top=1.06, bot=.5, flare=.07, pad=.025, gap=0.0, folds=7, amp=.007, follow=.7, rows=10, cols=48, a=None, back=0.0, fit=False):
        """Hanging cloth from the waist. top and bot are heights for a 0.9 m hip. fit hugs the body's own outline."""
        hy = self.hy; s = hy / .9; top *= s; bot *= s
        a0, a1 = a or (gap, 2 * math.pi - gap)
        ang = np.linspace(a0, a1, cols)
        G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        rx = rz = 0; cz = None
        rng = np.random.default_rng(folds)
        ph = rng.uniform(0, 6, 3)
        for r in range(rows):
            t = r / (rows - 1); y = top + (bot - top) * t
            c, e = self.section(max(y, .2 * s))
            if cz is None: cz = c[2]
            rx = max(rx, e[0] + pad); rz = max(rz, e[2] + pad)
            if r == 0: rx0, rz0 = rx - pad * .8, rz - pad * .8
            tuck = sstep(0, .25, t)
            ax, az = rx0 + (rx - rx0) * tuck, rz0 + (rz - rz0) * tuck
            k = flare * t ** 1.1
            f = 1 + amp * 5 * t * (np.sin(ang * folds + ph[0]) * .6 + np.sin(ang * folds * 1.7 + ph[1]) * .3 + np.sin(ang * 3 + ph[2]) * .4)
            sx, sz = np.sin(ang), np.cos(ang)
            # a slightly squared section reads as heavy cloth
            qx = np.sign(sx) * np.abs(sx) ** .85; qz = np.sign(sz) * np.abs(sz) ** .85
            G[r] = np.stack([qx * (ax + k) * f, np.full(cols, y) - back * t * np.maximum(-sz, 0), cz + qz * (az + k * .9) * f], 1)
            if fit:
                own = self.outline(y, ang[:-1], cz)
                held = own if r == 0 else np.maximum(own, held)
                soft_ = ndimage.uniform_filter1d(held, 9, mode='wrap')
                rad = np.where(r == 0, own - .006, np.maximum(held, soft_) + pad * sstep(0, .2, t)) + k
                rad = np.append(rad, rad[0]) * f
                G[r] = np.stack([sx * rad, np.full(cols, y), cz + sz * rad], 1)
            leg = sstep(.0, .5, (hy + .05 - y) / hy) * follow
            side = sstep(-.7, .7, sx)
            kn = self.J[B['shL'], 1]
            shin = sstep(kn + .1, kn - .25, y) * .6
            W[r, :, 0] = 1 - leg
            W[r, :, B['thL']] = leg * side * (1 - shin); W[r, :, B['thR']] = leg * (1 - side) * (1 - shin)
            W[r, :, B['shL']] = leg * side * shin; W[r, :, B['shR']] = leg * (1 - side) * shin
        if fit:  # the waist moves with the body under it
            near = self.nearest_w(G, TORSO + ('thL', 'thR')); w = sstep(.3, 0, np.linspace(0, 1, rows))[:, None, None]
            W = W * (1 - w) + near * w
        self.grid(G, reg, W, closed=a1 - a0 > 6.2, flip=True)
        self.lastskirt = G
        return G

    def hide_legs(self, above=.2, below=None):
        below = below or self.hy
        leg = wsum(self.tW, LEGS + ('hips',)) > .5
        self.keep &= ~(leg & (self.tP[:, 1] > above) & (self.tP[:, 1] < below))

    def ring(self, y, pad, cols=40, a0=0, a1=2 * math.pi, bones=TORSO):
        pts = self.body_pts(*bones)
        ang = np.linspace(a0, a1, cols)
        s = pts[np.abs(pts[:, 1] - y) < .035]
        if len(s) < 8: s = pts[np.argsort(np.abs(pts[:, 1] - y))[:60]]
        cz = (s[:, 2].min() + s[:, 2].max()) / 2
        sa = np.arctan2(s[:, 0], s[:, 2] - cz); sr = np.hypot(s[:, 0], s[:, 2] - cz)
        rad = np.array([sr[np.abs(np.angle(np.exp(1j * (sa - a)))) < .3].max(initial=.05) for a in ang])
        rad = ndimage.uniform_filter1d(rad, 5, mode='wrap' if a1 - a0 > 6 else 'nearest') + pad
        return np.stack([np.sin(ang) * rad, np.full(cols, y), cz + np.cos(ang) * rad], 1)

    def belt(self, reg, y=1.03, h=.05, pad=.04, sag=.0):
        y = y * self.hy / .9
        S = getattr(self, 'lastskirt', None)
        if S is not None and S[0, 0, 1] > y - .05:
            ang = np.linspace(0, 2 * math.pi, 40); cz = (S[..., 2].min() + S[..., 2].max()) / 2
            def fit(yy, o):
                r = np.interp(-yy, -S[:, 0, 1], np.arange(len(S))); i = min(int(r), len(S) - 2); row = S[i] + (S[i + 1] - S[i]) * (r - i)
                ex = np.abs(row[:, 0]).max() + o; ez = (row[:, 2].max() - row[:, 2].min()) / 2 + o; c = (row[:, 2].max() + row[:, 2].min()) / 2
                sx, sz = np.sin(ang), np.cos(ang)
                return np.stack([np.sign(sx) * np.abs(sx) ** .85 * ex, np.full(40, yy), c + np.sign(sz) * np.abs(sz) ** .85 * ez], 1)
            G = np.stack([fit(y + h / 2, -.03), fit(y + h / 2, .008), fit(y - h / 2, .008), fit(y - h / 2, -.01)])
            self.lastskirt = None; sag = 0
        else:
            G = np.stack([self.ring(y + h / 2, pad - .01), self.ring(y + h / 2, pad), self.ring(y - h / 2, pad), self.ring(y - h / 2, pad - .01)])
        G[..., 1] -= sag * np.clip(G[..., 2] / .12, 0, 1)
        self.grid(G, reg, self.nearest_w(G, TORSO), closed=True, flip=True, two=False)
        return G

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

    def limb(self, reg, a, b, t0, t1, pad=.015, n=14, rows=6, taper=(1, 1), both=True, jit=0.):
        for s in ('LR' if both else a[-1]):
            A_, B_ = a[:-1] + s if both else a, b[:-1] + s if both else b
            A, Bp = self.J[B[A_]], self.J[B[B_]]
            pts = self.body_pts(A_)
            d = Bp - A; L = np.linalg.norm(d); d = d / L
            cs, rs = [], []
            for t in np.linspace(t0, t1, rows):
                p = A + d * L * t; q = pts - p; al = q @ d; sl = q[np.abs(al) < .03]
                if len(sl) < 6: sl = q[np.argsort(np.abs(al))[:30]]
                sl = sl - (sl @ d)[:, None] * d; m = (sl.min(0) + sl.max(0)) / 2
                cs.append(p + m); rs.append(np.percentile(np.linalg.norm(sl - m, axis=1), 92) + pad)
            rs = ndimage.uniform_filter1d(np.array(rs), 3, mode='nearest') * np.linspace(*taper, rows)
            cs = np.array(cs); cs[:, :] = ndimage.uniform_filter1d(cs, 3, axis=0, mode='nearest')
            self.tube(reg, cs, rs, A_, n, up=(0, 0, 1), jit=jit)

    # ------------------------------------------------------------ outfits
    def untrim(self):
        """Drop knots and ties modelled loose on the old clothes."""
        idx, inv = weld(self.bP); F = inv.reshape(-1, 3)
        n, isl = csgraph.connected_components(adjacency(len(idx), F), directed=False); isl = isl[F[:, 0]]
        size = np.bincount(isl, minlength=n); on = wsum(self.tW, TORSO)
        loose = np.array([size[k] < size.max() * .1 and on[isl == k].mean() > .5 for k in range(n)])[isl]
        self.keep &= ~loose
        return loose

    def coat(self, reg, bot=.5, flare=.06, pad=.016, sleeves=True, gap=0.0, sk=None, sleeve=None, follow=.7, amp=.007):
        """A one-piece garment: dress, gown, coat or suit."""
        loose = self.untrim()
        sh = self.J[B['uaL'], 0]; wr = self.J[B['handL'], 0] - .03 if sleeve is None else sh + (self.J[B['handL'], 0] - sh) * sleeve
        if sleeves: sel = lambda P, W: (wsum(W, TORSO + ARMS) > .5) & (np.abs(P[:, 0]) < wr) & (P[:, 1] > self.hy - .02)
        else: sel = lambda P, W: (wsum(W, TORSO) > .6) & (np.abs(P[:, 0]) < sh + .01) & (P[:, 1] > self.hy - .02)
        self.grow(reg, lambda P, W: sel(P, W) & ~loose, pad, hide=True)
        if bot: self.skirt(sk or reg, 1.02, bot, flare, pad + .012, gap=gap, follow=follow, amp=amp)

    def suit(self, reg, pad=.03, puff=0.0, freq=40):
        """A padded one-piece suit over the whole body."""
        wr = self.J[B['handL'], 0]; ank = self.J[B['ftL'], 1]
        sel = lambda P, W: (wsum(W, TORSO + ARMS + LEGS) > .5) & (np.abs(P[:, 0]) < wr - .02) & (P[:, 1] > ank + .04)
        self.grow(reg, sel, pad, smooth=16, puff=(lambda V: puff * (.6 + .4 * np.sin(V[:, 1] * freq + np.abs(V[:, 0]) * freq))) if puff else None)

    def bowtie(self, reg):
        nk = self.J[4]
        pts = self.body_pts('chest2', 'clavL', 'clavR', 'neck', thr=.3)
        y = nk[1] - .035; s = pts[(np.abs(pts[:, 0]) < .03) & (np.abs(pts[:, 1] - y) < .03)]
        z = (s[:, 2].max() if len(s) else nk[2] + .08) + .015
        for sg in (-1, 1): self.tube(reg, [(0, y, z), (sg * .01, y, z), (sg * .05, y, z - .008), (sg * .055, y, z - .01)], [.008, .008, .024, .002], 'chest2', 8, flat=.35, up=(0, 0, 1))

    def headset(self, reg, scr):
        """An old wearable feed: a band over the crown and little screens beside the eyes."""
        lo, hi = self.head_box(); e = self.eye
        rx = min(max(hi[0], .075), .095) + .012; cz = e[2] - .07
        a = np.linspace(-1.75, 1.75, 15)
        self.tube(reg, np.stack([np.sin(a) * rx, e[1] + np.cos(a) * (hi[1] - e[1] + .012), np.full(15, cz)], 1), .008, 'head', 6, up=(0, 0, 1))
        for sg in (-1, 1):
            self.tube(reg, [(sg * rx, e[1] - .01, cz), (sg * (rx + .008), e[1], cz + .01), (sg * (rx - .005), e[1] + .005, e[2] + .03)], [.02, .012, .006], 'head', 8)
            G = np.array([[[sg * (rx - .004), e[1] + .02, e[2] + .025], [sg * (rx - .04), e[1] + .02, e[2] + .05]], [[sg * (rx - .004), e[1] - .012, e[2] + .025], [sg * (rx - .04), e[1] - .012, e[2] + .05]]])
            self.grid(G, scr, 'head', flip=sg < 0)

    def sensors(self, reg, n=7):
        lo, hi = self.head_box(); e = self.eye
        c = np.array([0, e[1] + .01, (lo[2] + hi[2]) / 2]); rad = np.array([min(hi[0], .085), hi[1] - c[1], (hi[2] - lo[2]) / 2])
        tree = cKDTree(self.hP)
        for i in range(n):
            th, ph = .5 + (i % 3) * .35, i * 2.4
            d = np.array([math.sin(th) * math.sin(ph), math.cos(th), math.sin(th) * math.cos(ph)])
            _, k = tree.query(c + d * rad * 1.1); p = self.hP[k]; nn = self.hN[k]
            self.tube(reg, [p - nn * .002, p + nn * .004, p + nn * .006], [.011, .011, .001], 'head', 10, up=(0, 0, 1))

    def straps(self, reg):
        nk = self.J[4]; c, e = self.section(self.J[2, 1] + .05)
        pts = self.body_pts(*TORSO, thr=.3)
        for sg in (-1, 1):
            x = sg * .1; P = []
            for a in np.linspace(-1.9, 1.6, 14):
                d = np.array([0, math.cos(a), math.sin(a)]); o = np.array([x, nk[1] - .16, c[2]])
                q = pts[np.abs(pts[:, 0] - x) < .03] - o; al = q @ d; off = np.linalg.norm(q - al[:, None] * d, axis=1)
                r = al[(off < .04) & (al > 0)].max(initial=.1)
                P.append(o + d * (r + .012))
            self.tube(reg, P, .018, 'chest2', 6, flat=.3, up=(1, 0, 0))

    def ruff(self, reg, r=.045, drop=.0):
        nk = self.J[4]; c, e = self.section(self.J[3, 1])
        ang = np.linspace(0, 2 * math.pi, 33)
        pts = np.stack([np.sin(ang) * .1, nk[1] - .02 - drop - .03 * np.maximum(np.cos(ang), 0), nk[2] + .005 + np.cos(ang) * .1], 1)
        self.tube(reg, pts, r, 'chest2', 10, jit=.18)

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

    def cap(self, reg, kind='peak', band=None):
        lo, hi = self.head_box(); e = self.eye
        cz = (lo[2] + hi[2]) / 2; rx = min(max(hi[0], .075), .092); rz = (hi[2] - lo[2]) / 2
        top = hi[1]; c = np.array([0, e[1] + .045, cz])
        if kind == 'peak':
            self.dome(reg, c, (rx + .014, top - c[1] + .09, rz + .014), 0, 1.6, shape=lambda th, ph: 1 - .35 * (1 - th / 1.6) ** 1.5 + .1 * np.maximum(np.cos(ph), 0) * (th > 1.2))
        elif kind == 'fur':
            self.dome(reg, c - [0, .01, 0], (rx + .025, top - c[1] + .05, rz + .025), 0, 1.7, shape=lambda th, ph: 1 + .05 * np.sin(ph * 13 + th * 9))
        elif kind == 'round':
            self.dome(reg, c, (rx + .012, top - c[1] + .03, rz + .012), 0, 1.65)
        if band: self.dome(band, c, (rx + .02, top - c[1] + .05, rz + .02), 1.3, 1.65, rows=3)
        self.hair = None

    def mane(self, reg, drop=.22):
        """Long, thin hair hanging behind the ears."""
        lo, hi = self.head_box(); e = self.eye
        cz = (lo[2] + hi[2]) / 2; rx = min(max(hi[0], .075), .09) + .012; rz = (hi[2] - lo[2]) / 2 + .01
        rows, cols = 10, 25; ang = np.linspace(1.35, 2 * math.pi - 1.35, cols); G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        for r in range(rows):
            t = r / (rows - 1); y = e[1] + .06 - drop * t
            k = .92 + .2 * t + .04 * np.sin(ang * 19)
            G[r] = np.stack([np.sin(ang) * rx * k, y - .03 * np.sin(ang * 23) * t, cz + np.cos(ang) * rz * k - .03 * t], 1)
            W[r, :, 5] = 1 - .5 * t; W[r, :, 3] = .5 * t
        self.grid(G, reg, W, flip=True)

    def goggles(self, reg, dark):
        e = self.eye; lo, hi = self.head_box()
        fr = self.hP[(np.abs(self.hP[:, 1] - e[1]) < .015) & (np.abs(self.hP[:, 0]) < .02)][:, 2].max()
        ang = np.linspace(-1.25, 1.25, 17)
        def band(y0, y1, o):
            return np.array([np.stack([np.sin(ang) * (.085 + o), np.full(17, y), fr - .085 + np.cos(ang) * (.085 + o)], 1) for y in (y0, y1)])
        self.grid(band(e[1] + .022, e[1] - .02, .012), reg, 'head', flip=True)
        self.grid(band(e[1] + .004, e[1] - .004, .014)[:, 3:14], dark, 'head', flip=True, two=False)

    def mask(self, reg):
        e = self.eye
        sel = lambda P: (P[:, 1] < e[1] - .025) & (P[:, 1] > e[1] - .15) & (P[:, 2] > e[2] - .07)
        T = self.hP.reshape(-1, 3, 3); m = sel(T.mean(1)); c = np.repeat(m, 3)
        P = self.hP[c]; idx, inv = weld(P); V = P[idx]; F = inv.reshape(-1, 3)
        A = adjacency(len(V), F); N = vnormals(V, F)
        V2 = relax(V, A, 10, .6); V2 = V2 + N * (np.maximum(((V - V2) * N).sum(1), 0) + .012)[:, None]
        V2 = relax(V2, A, 3, .4); N2 = vnormals(V2, F)
        uv = remap(np.stack([V2[:, 0] * 4 + .5, (V2[:, 1] - e[1]) * 4 + .7], 1), reg, .07)
        t = F.ravel(); self.add(V2[t], N2[t], uv[t], self.hW[c][idx][t], self.kind[reg])

    def collar(self, reg, h=.05, r=.07):
        nk = self.J[4]; c = np.array([0, nk[1] - .03, nk[2] + .012])
        s = self.hP[(np.abs(self.hP[:, 1] - (nk[1] + .02)) < .015) & (np.abs(self.hP[:, 0]) < .1)]
        if len(s) > 8:
            c[2] = (s[:, 2].min() + s[:, 2].max()) / 2; r = min(r, np.abs(s[:, 0]).max() + .006)
        self.tube(reg, [c, c + [0, h * .5, .003], c + [0, h, .006]], [r + .02, r + .006, r], 'neck', 18, up=(0, 0, 1))

    def pack(self, reg, strap):
        c, e = self.section(self.J[2, 1] + .05)
        z = c[2] - e[2] - .13; y = self.J[2, 1] + .02
        z += .05
        self.dome(reg, np.array([0, y, z]), (.15, .2, .08), 0, math.pi, bone='chest', rows=10, cols=20, two=False,
                  shape=lambda th, ph: 1 / np.maximum(np.maximum(np.abs(np.sin(th) * np.sin(ph)), np.abs(np.cos(th))), np.abs(np.sin(th) * np.cos(ph))) ** .7)
        self.tube(strap, [(.08, y + .18, z), (.08, y + .4, z)], .006, 'chest', 6)
        self.tube(strap, [(-.1, y + .05, z - .08), (.1, y + .05, z - .08)], .012, 'chest', 6)

    # ------------------------------------------------------------ output
    def save(self, name, scale=1.0, lo=False, legs=1.0, shapes=True):
        c = np.repeat(self.keep, 3)
        self.put('body', self.bimg, self.bn, self.dye)
        hand = np.repeat(wsum(self.tW, HANDS) > .5, 3)
        # triangles of bare skin are shaded as skin
        tuv = self.bUV.reshape(-1, 3, 2).mean(1); ti = np.clip(((1 - tuv[:, 1]) * 768).astype(int), 0, 767); tj = np.clip((tuv[:, 0] * 768).astype(int), 0, 767)
        bare = np.repeat(self.bare[ti, tj] > .5, 3) & ~hand & (not getattr(self, 'covered', False))
        for sel, kind in ((c & ~hand & ~bare, self.bmat), (c & (hand | bare), getattr(self, 'glove', 'skin'))):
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
        if lo: c = c.resize((512, 768) if lo == 2 else (768, 1152), Image.LANCZOS)
        c.save(out + '.webp', quality=80, method=5)
        img(self.nrm).resize((512, 768) if not lo else (256, 384) if lo == 2 else (384, 576), Image.BILINEAR).save(out + '_n.webp', quality=70, method=5)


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
