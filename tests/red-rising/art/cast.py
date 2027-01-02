# Dresses Rocketbox avatars as the people of Mars. Garments are grown from the body surface,
# smoothed and inflated, so they follow the rig. Facial shapes ride along for lip sync.
# Grew out of the cast tools in tests/left-hand-of-darkness/art.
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

    def dress(self, top, legs, boots='#2a211b', gloves=None, dye=0, flat=.7, cuff=None):
        self.paint(self.top, top, flat=flat, dye=dye)
        self.paint(self.legs, legs, flat=flat)
        self.paint(np.clip(self.feet + (self.y < .3 * self.hy / .9) * self.legs, 0, 1), boots, flat=.5)
        if cuff: self.paint(self.arms * sstep(self.J[B['handL'], 0] - .09, self.J[B['handL'], 0] - .08, self.ax), cuff)
        if gloves: self.paint(self.hands, gloves, contrast=.5, flat=.6)

    def face(self, skin=None, hair='#17110e', grey=0.0, sat=1.0, k=1.0, weather=0.0):
        """Recolour skin toward a target tone and dye the hair."""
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
            hgt = noise(h, (8, 1.0), sd, w) + .5 * noise(h, (4, .7), sd + 1, w); v = 1 + hgt * .1 + n2 * .08; bump = .8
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
        elif pattern == 'plate':
            q = np.abs(np.sin(yy * math.pi * 5)); seam = np.where(yy > .5, sstep(.0, .1, q), 1.); hgt = hgt + seam * 3 + np.exp(-((xx - .5) / .08) ** 2) * 2; v = v * (.6 + .4 * seam) * (.8 + .25 * np.sin(xx * math.pi))
            r_ = np.minimum(np.abs(np.sin(xx * math.pi * 4)), 1); v = v * (.85 + .15 * sstep(0, .05, r_))
        elif pattern == 'scale':
            row = np.floor(yy * 18); u = (xx * 22 + (row % 2) * .5) % 1 - .5; w_ = (yy * 18) % 1
            q = np.clip(1 - np.hypot(u * 1.6, w_ * .9), 0, 1); hgt = hgt + q * 3; v = v * (.65 + .5 * q)
        elif pattern == 'stripe':
            q = sstep(.0, .03, np.abs((xx * 6) % 1 - .5) - .4); hgt = hgt + q; v = v * (1 - .3 * q)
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

    def skirt(self, reg, top=1.06, bot=.5, flare=.07, pad=.025, gap=0.0, folds=7, amp=.007, follow=.7, rows=10, cols=48, a=None, back=0.0):
        """Hanging cloth from the waist. top and bot are heights for a 0.9 m hip."""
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
            leg = sstep(.0, .5, (hy + .05 - y) / hy) * follow
            side = sstep(-.7, .7, sx)
            kn = self.J[B['shL'], 1]
            shin = sstep(kn + .1, kn - .25, y) * .6
            W[r, :, 0] = 1 - leg
            W[r, :, B['thL']] = leg * side * (1 - shin); W[r, :, B['thR']] = leg * (1 - side) * (1 - shin)
            W[r, :, B['shL']] = leg * side * shin; W[r, :, B['shR']] = leg * (1 - side) * shin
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
    def hieb(self, reg, bot=.52, flare=.045, pad=.018, sleeves=False, gap=.02, trim=None, belt=None, split=False):
        """A long overtunic."""
        sh = self.J[B['uaL'], 0]
        if sleeves:
            wr = self.J[B['handL'], 0]
            sel = lambda P, W: (wsum(W, TORSO + ARMS) > .5) & (np.abs(P[:, 0]) < wr - .03) & (P[:, 1] > self.hy - .02)
        else:
            sel = lambda P, W: (wsum(W, TORSO) > .6) & (np.abs(P[:, 0]) < sh + .01) & (P[:, 1] > self.hy - .02)
        self.grow(reg, sel, pad, hide=True)
        g = self.kind[reg]
        sk = trim or reg
        if split:
            self.skirt(sk, 1.02, bot, flare, pad + .012, a=(gap, math.pi - .04), cols=26)
            self.skirt(sk, 1.02, bot, flare, pad + .012, a=(math.pi + .04, 2 * math.pi - gap), cols=26)
        else:
            self.skirt(sk, 1.02, bot, flare, pad + .012, gap=gap)
        if belt: self.belt(belt, 1.005, .045, pad + .03, sag=.02)

    def parka(self, reg, fur, bot=.62, pad=.04, hood=True):
        wr = self.J[B['handL'], 0]
        sel = lambda P, W: (wsum(W, TORSO + ARMS) > .5) & (np.abs(P[:, 0]) < wr - .02) & (P[:, 1] > self.hy - .04)
        self.grow(reg, sel, pad, smooth=20, puff=lambda V: .012 * np.sin(V[:, 1] * 55) * .4 + .01)
        self.skirt(reg, 1.0, bot, .05, pad + .01, gap=.03, amp=.008, follow=.6)
        self.limb(fur, 'faL', 'handL', .78, .98, pad + .012, rows=4, jit=.15)
        if hood: self.hood(reg, fur)
        else: self.ruff(fur)

    def ruff(self, reg, r=.045, drop=.0):
        nk = self.J[4]; c, e = self.section(self.J[3, 1])
        ang = np.linspace(0, 2 * math.pi, 33)
        pts = np.stack([np.sin(ang) * .1, nk[1] - .02 - drop - .03 * np.maximum(np.cos(ang), 0), nk[2] + .005 + np.cos(ang) * .1], 1)
        self.tube(reg, pts, r, 'chest2', 10, jit=.18)

    def chain(self, reg, drop=.2, w=.022):
        """A broad chain of office lying on the chest."""
        nk = self.J[4]; sh = self.J[B['uaL']]
        pts = np.concatenate([self.body_pts('chest', 'chest2', 'clavL', 'clavR', thr=.3)] + [p['P'][wsum(p['W'], ('chest', 'chest2')) > .3] for p in self.parts])
        front = pts[pts[:, 2] > nk[2]]
        tree = cKDTree(front[:, :2])
        n = 41; t = np.linspace(-1, 1, n)
        x = np.sin(t * 1.5708) * sh[0] * .82
        y = nk[1] - .04 - drop * np.maximum(np.cos(t * 1.5708), 0) ** .8
        def surf(x, y):
            z = np.array([front[tree.query_ball_point([a, b], .04) or [tree.query([a, b])[1]], 2].max() for a, b in zip(x, y)])
            return ndimage.gaussian_filter1d(z, 2, mode='nearest') + .012
        P = np.stack([x, y, surf(x, y)], 1)
        d = norm(np.gradient(P, axis=0)); side = norm(np.cross(d, [0, 0, 1.]))
        W = self.nearest_w(P, ('chest', 'chest2'))
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        step = max(w * 1.5, .018)
        for u in np.arange(step / 2, L[-1], step):
            i = min(np.searchsorted(L, u), n - 1); c = P[i] + [0, 0, .004]
            ring = [c + d[i] * np.cos(a) * step * .62 + side[i] * np.sin(a) * w for a in np.linspace(0, 2 * math.pi, 9)]
            self.tube(reg, ring, max(w * .32, .005), np.repeat(W[i:i + 1], 9, 0), 5, up=(0, 0, 1))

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

    def mantle(self, reg, drop=.26):
        nk = self.J[4]; sh = self.J[B['uaL']]
        c, e = self.section(self.J[3, 1])
        rows, cols = 8, 40; ang = np.linspace(0, 2 * math.pi, cols); G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        for r in range(rows):
            t = r / (rows - 1); y = nk[1] - drop * t
            g = math.sin(min(1, t * 1.8) * math.pi / 2)
            rx = .09 + (sh[0] + .05 - .09) * g + .02 * t; rz = .09 + (e[2] + .05 - .09) * g + .02 * t
            f = 1 + .03 * t * np.sin(ang * 11)
            G[r] = np.stack([np.sin(ang) * rx * f, np.full(cols, y), c[2] + np.cos(ang) * rz * f], 1)
            side = sstep(.3, 1, np.abs(np.sin(ang))) * t * .45
            W[r, :, 3] = 1 - side; W[r, :, B['uaL']] = side * (np.sin(ang) > 0); W[r, :, B['uaR']] = side * (np.sin(ang) <= 0)
        self.grid(G, reg, W, closed=True, flip=True)

    def cape(self, reg, bot=.25, width=.42, spread=1.9, folds=7):
        sh = self.J[B['uaL']]; nk = self.J[4]
        rows, cols = 18, 28
        G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        c, e = self.section(self.J[3, 1])
        # everything worn on the torso, so the cloth hangs clear of it
        under = np.concatenate([self.body_pts(*TORSO, thr=.4)] + [p['P'][wsum(p['W'], TORSO) > .7] for p in self.parts if p['mat'] != MAT['fur']])
        ua = np.arctan2(under[:, 0], -(under[:, 2] - c[2])); ur = np.hypot(under[:, 0], under[:, 2] - c[2])
        A = np.zeros((rows, cols)); Rr = np.zeros((rows, cols)); need = np.zeros((rows, cols)); Y = np.zeros(rows); F = np.zeros((rows, cols))
        for r in range(rows):
            t = (r / (rows - 1)) ** 1.25; y = Y[r] = nk[1] - .03 + (bot - nk[1]) * t
            sp = spread * (1 - .35 * t); a = np.linspace(-sp, sp, cols); A[r] = a
            grow = sstep(0, .18, t)
            rx = .09 + (sh[0] + .08 - .09) * grow + (width - sh[0] - .08) * t
            rz = .09 + (e[2] + .08 - .09) * grow + .12 * t
            F[r] = 1 + .07 * t * np.sin((math.pi + a) * folds)
            Rr[r] = 1 / np.sqrt((np.sin(a) / rx) ** 2 + (np.cos(a) / rz) ** 2)
            band = np.abs(under[:, 1] - y) < .035
            for k in range(cols):
                m = band & (np.abs(ua - a[k]) < .14)
                if m.any(): need[r, k] = ur[m].max() + .012 + .025 * sstep(0, .12, t)
            low = sstep(.3, 1, t) * .8
            W[r, :, 3] = 1 - low; W[r, :, 0] = low
        need = ndimage.maximum_filter(need, (1, 3), mode='nearest')
        # cloth falls straight down from whatever it rests on
        need = np.maximum.accumulate(need, axis=0)
        push = np.maximum(need - Rr * F, 0)
        push = np.maximum(ndimage.gaussian_filter(push, (1.2, 2), mode='nearest'), push * .85)
        rad = Rr * F + push
        G = np.stack([np.sin(A) * rad, np.repeat(Y[:, None], cols, 1), c[2] - np.cos(A) * rad], -1)
        self.grid(G, reg, W, flip=True)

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

    def thatch(self, reg):
        """A heavy, low-growing cap of hair."""
        lo, hi = self.head_box(); e = self.eye
        cz = (lo[2] + hi[2]) / 2 - .008; rx = min(max(hi[0], .075), .09); rz = (hi[2] - lo[2]) / 2
        c = np.array([0, e[1] + .0, cz])
        rows, cols = 10, 32; ang = np.linspace(0, 2 * math.pi, cols)
        G = np.zeros((rows, cols, 3))
        end = 1.25 + .75 * sstep(.6, -.4, np.cos(ang))
        for r in range(rows):
            th = end * r / (rows - 1)
            k = 1.0 + .025 * np.sin(ang * 17) - .08 * (r / (rows - 1)) ** 6
            G[r] = np.stack([np.sin(th) * np.sin(ang) * (rx + .012) * k, c[1] + np.cos(th) * (hi[1] - c[1] + .018), cz + np.sin(th) * np.cos(ang) * (rz + .008) * k], 1)
        self.grid(G, reg, 'head', closed=True, flip=True, two=False)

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
        self.dome(reg, np.array([0, y, z]), (.17, .26, .11), 0, math.pi, bone='chest', rows=10, cols=16, two=False,
                  shape=lambda th, ph: 1 + .12 * np.abs(np.sin(2 * ph)))
        self.tube(strap, [(-.2, y + .27, z), (-.19, y + .27, z), (.19, y + .27, z), (.2, y + .27, z)], [.01, .07, .07, .01], 'chest', 10)


    # ------------------------------------------------------------ Mars
    def iris(self, color):
        S = 768; yy, xx = np.mgrid[0:S, 0:S] / S
        r = np.hypot(xx - .265, yy - .935)
        m = (sstep(.024, .019, r) * sstep(.004, .008, r))[..., None]
        L = lum(self.himg)[..., None]
        self.himg = self.himg * (1 - m) + hexc(color) * np.clip(L * 2.2 + .25, 0, 1.4) * m

    def mark(self, kind):
        S = 768; yy, xx = np.mgrid[0:S, 0:S] / S
        def line(x0, y0, x1, y1, w=.004):
            dx, dy = x1 - x0, y1 - y0; t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / (dx * dx + dy * dy), 0, 1)
            return sstep(w, w * .4, np.hypot(xx - x0 - t * dx, yy - y0 - t * dy))
        if kind == 'scar':  # the Peerless scar on the right cheek
            m = line(.415, .315, .44, .40, .0045)[..., None]; self.himg = self.himg * (1 - m * .5) + np.array([.75, .5, .45]) * m * .5
        elif kind == 'burn':
            n = noise(S, 8, 5); m = (sstep(.5, .46, xx + n * .012) * sstep(.2, .26, yy) * sstep(.5, .44, yy) * sstep(.33, .38, xx))[..., None]
            self.himg = self.himg * (1 - m * .55) + np.array([.62, .3, .27]) * (1 + noise(S, 2, 6)[..., None] * .15) * m * .55
        elif kind == 'paint':
            m = sum(line(.40, .33 + k * .018, .45, .345 + k * .018, .005) + line(.60, .33 + k * .018, .55, .345 + k * .018, .005) for k in range(3))
            m = np.clip(m, 0, 1)[..., None] * .8; self.himg = self.himg * (1 - m) + np.array([.15, .2, .5]) * m
        elif kind == 'soot':
            m = (sstep(.2, 1.6, noise(S, 14, 8)) * (yy < .58))[..., None]; self.himg = self.himg * (1 - m * .35)
        elif kind == 'war':
            m = np.clip(sum(line(x, .3, x, .42, .006) for x in (.42, .44, .56, .58)), 0, 1)[..., None] * .8
            self.himg = self.himg * (1 - m) + np.array([.08, .06, .06]) * m

    def sigil(self, color):
        """The Color's mark on the backs of the hands."""
        for sg in (1, -1):
            h = self.J[B['handL' if sg > 0 else 'handR']]
            d = np.hypot(self.x - (h[0] + sg * .05), (self.z - h[2]) * 1.5)
            m = ((sstep(.03, .022, d) * sstep(.008, .014, d)) * (self.y > h[1] - .005) * (self.hands > .5))[..., None]
            self.bimg = self.bimg * (1 - m) + hexc(color) * m

    def cuirass(self, reg, pad=.022, lo=.06, hi=None, puff=.012):
        sh = self.J[B['uaL'], 0]; y0 = self.hy + lo; y1 = hi or self.nk - .03
        cy = self.J[3, 1]
        self.grow(reg, lambda P, W: (wsum(W, TORSO) > .6) & (np.abs(P[:, 0]) < sh - .01) & (P[:, 1] > y0) & (P[:, 1] < y1), pad, smooth=25,
                  puff=lambda V: puff * np.exp(-((V[:, 1] - cy) / .12) ** 2))

    def jacket(self, reg, pad=.015, lo=-.03, pattern_puff=None):
        wr = self.J[B['handL'], 0]
        self.grow(reg, lambda P, W: (wsum(W, TORSO + ARMS) > .5) & (np.abs(P[:, 0]) < wr - .03) & (P[:, 1] > self.hy + lo), pad, smooth=14, puff=pattern_puff)

    def pauldrons(self, reg, size=.1, layers=2, trim=None):
        for s, sg in (('L', 1), ('R', -1)):
            j = self.J[B['ua' + s]]
            pts = self.body_pts('ua' + s, thr=.4); near = pts[np.abs(pts[:, 0] - j[0]) < .06]
            top = near[:, 1].max() if len(near) else j[1] + .06
            for k in range(layers):
                c = np.array([j[0] + sg * (.02 + k * .045), top - .045 - k * .012, j[2]])
                R = size * (1 - k * .12)
                w = np.zeros(NB); w[B['ua' + s]] = .7; w[B['clav' + s]] = .3
                rows, cols = 6, 18
                th = np.linspace(0, 1.75, rows)[:, None]; ph = np.linspace(0, 2 * math.pi, cols)[None, :]
                x = np.sin(th) * np.cos(ph) * R * 1.05; y = np.cos(th) * R * .75 + 0 * ph; z = np.sin(th) * np.sin(ph) * R * 1.05
                tilt = .5; X = x * math.cos(tilt) + sg * y * math.sin(tilt); Y = y * math.cos(tilt) - sg * x * math.sin(tilt)
                G = np.stack([X, Y, z], -1) + c
                W = np.broadcast_to(w, G.shape[:2] + (NB,))
                self.grid(G, reg, W, closed=True, flip=False)
                if trim and k == layers - 1: self.tube(trim, G[-1], .007, np.repeat(w[None], cols, 0), 5)

    def bracers(self, reg, pad=.012): self.limb(reg, 'faL', 'handL', .3, .92, pad, taper=(1.05, 1))
    def greaves(self, reg, pad=.014): self.limb(reg, 'shL', 'ftL', .08, .95, pad, taper=(1.08, 1))
    def boots(self, reg, pad=.012): self.limb(reg, 'shL', 'ftL', .35, 1.0, pad, taper=(1.1, 1))

    def tassets(self, reg, bot=.72):
        for k in range(10):
            a = .12 + k * (2 * math.pi - .1) / 10
            self.skirt(reg, 1.0, bot, .04, .03, a=(a, a + .5), cols=4, rows=4, amp=.001, follow=.85)
        self.lastskirt = None

    def sash(self, reg, w=.05, pad=.03):
        sh = self.J[B['uaL']]; nk = self.J[4]
        pts = np.concatenate([self.body_pts(*TORSO, thr=.3)] + [p['P'][wsum(p['W'], TORSO) > .3] for p in self.parts])
        cz = np.median(pts[:, 2])
        for side in (1, -1):
            S_ = pts[(pts[:, 2] - cz) * side > 0]; tree = cKDTree(S_[:, :2])
            t = np.linspace(0, 1, 14)
            x = (sh[0] * .75) * (1 - t) - sh[0] * .8 * t; y = (nk[1] - .06) * (1 - t) + (self.hy + .12) * t
            z = np.array([(S_[tree.query_ball_point([a, b], .045) or [tree.query([a, b])[1]], 2] * side).max() for a, b in zip(x, y)])
            z = (ndimage.gaussian_filter1d(z, 1.5, mode='nearest') + pad * .4) * side
            P = np.stack([x, y, z], 1); d = norm(np.gradient(P, axis=0)); n = norm(np.cross(d, [0, 0, 1.]))
            G = np.stack([P - n * w / 2, P + n * w / 2], 1)
            self.grid(G, reg, self.nearest_w(G, TORSO))

    def emblem(self, reg, r=.045):
        pts = np.concatenate([self.body_pts('chest2', 'chest', thr=.3)] + [p['P'][wsum(p['W'], ('chest', 'chest2')) > .3] for p in self.parts])
        y = self.J[3, 1] + .02; s = pts[(np.abs(pts[:, 0]) < .05) & (np.abs(pts[:, 1] - y) < .05)]
        z = s[:, 2].max() + .004
        self.tube(reg, [(0, y, z - .01), (0, y, z + .008), (0, y, z + .014)], [r, r, r * .6], 'chest2', 12)
        self.tube(reg, [(0, y, z + .013), (0, y, z + .016)], [r * .6, .001], 'chest2', 12)

    def headband(self, reg, h=.022, o=.006):
        lo, hi = self.head_box(); e = self.eye
        cz = (lo[2] + hi[2]) / 2; rx = min(max(hi[0], .075), .09) + o; rz = (hi[2] - lo[2]) / 2 + o
        ang = np.linspace(0, 2 * math.pi, 33)
        G = np.array([np.stack([np.sin(ang) * rx, e[1] + .065 - k * h - .02 * np.maximum(-np.cos(ang), 0), cz + np.cos(ang) * rz], 1) for k in (0, 1)])
        self.grid(G, reg, 'head', closed=True, flip=True)

    def laurel(self, reg):
        lo, hi = self.head_box(); e = self.eye
        cz = (lo[2] + hi[2]) / 2; rx = min(max(hi[0], .075), .09) + .014; rz = (hi[2] - lo[2]) / 2 + .012
        for sg in (1, -1):
            for k in range(9):
                a = sg * (2.8 - k * .28); p = np.array([math.sin(a) * rx, e[1] + .06, cz + math.cos(a) * rz])
                a2 = a - sg * .4; q = np.array([math.sin(a2) * (rx + .006), e[1] + .075 + (k % 2) * .015, cz + math.cos(a2) * (rz + .006)])
                self.tube(reg, [p, (p + q) / 2, q], [.003, .012, .001], 'head', 5, flat=.4)

    def helm(self, reg, dark, crest=None, open_=False):
        lo, hi = self.head_box(); e = self.eye
        cz = (lo[2] + hi[2]) / 2; rx = min(max(hi[0], .08), .095); rz = (hi[2] - lo[2]) / 2
        c = np.array([0, e[1], cz + .005]); R = np.array((rx + .028, hi[1] - c[1] + .04, rz + .035))
        shp = lambda th, ph: 1 + .05 * np.exp(-(np.sin(ph) / .15) ** 2) * (th < 1.5) + .2 * np.maximum(th - 2.1, 0) + .1 * np.exp(-((th - 1.9) / .3) ** 2) * np.maximum(np.cos(ph), 0) ** 6
        if open_:
            self.dome(reg, c, R, 0, 1.3, rows=7, cols=28, shape=shp)
            self.dome(reg, c, R, 1.3, 2.35, .75, 2 * math.pi - .75, rows=6, cols=22, shape=shp)
        else:
            self.dome(reg, c, R, 0, 2.5, rows=14, cols=28, shape=shp, two=False)
            self.dome(dark, c, R * 1.015, 1.45, 1.68, -1.0, 1.0, rows=3, cols=14, shape=shp, two=False)
        if crest:
            t = np.linspace(-.9, 1.3, 10)
            pts = np.stack([np.zeros(10), c[1] + np.cos(t) * (R[1] + .03), c[2] - np.sin(t) * (R[2] + .03)], 1)
            self.tube(crest, pts, .035, 'head', 8, flat=1.4, up=(1, 0, 0), cap=True, jit=.1)
        self.hair = None

    def facemask(self, reg, dark, horns=True):
        lo, hi = self.head_box(); e = self.eye
        cz = (lo[2] + hi[2]) / 2; rx = min(max(hi[0], .08), .095); rz = (hi[2] - lo[2]) / 2
        c = np.array([0, e[1] - .01, cz]); R = np.array((rx + .02, hi[1] - c[1] + .02, rz + .03))
        shp = lambda th, ph: 1 + .25 * np.exp(-((th - 1.75) / .2) ** 2) * np.exp(-(np.sin(ph) / .2) ** 2) + .1 * np.exp(-((th - 1.35) / .1) ** 2)
        self.dome(reg, c, R, .5, 2.5, -1.3, 1.3, rows=14, cols=20, shape=shp)
        for sg in (1, -1): self.dome(dark, c, R * 1.02, 1.47, 1.6, sg * .4 - .2, sg * .4 + .2, rows=2, cols=6, shape=shp, two=False)
        self.dome(dark, c, R * 1.02, 2.02, 2.1, -.3, .3, rows=2, cols=8, two=False)
        if horns:
            for sg in (1, -1):
                b = c + [sg * .06, .09, .05]; t = np.linspace(0, 1, 8)[:, None]
                self.tube(reg, b + np.concatenate([sg * .07 * t, .13 * t - .03 * t * t, -.08 * t * t], 1), .025 * (1 - t[:, 0]) + .002, 'head', 8)

    def eyepatch(self, reg):
        e = self.eye; lo, hi = self.head_box(); cz = (lo[2] + hi[2]) / 2
        fr = self.hP[(np.abs(self.hP[:, 1] - e[1]) < .015) & (np.abs(self.hP[:, 0] + abs(e[0])) < .015)][:, 2].max()
        x = -abs(e[0])
        self.dome(reg, np.array([x, e[1], fr - .004]), (.024, .02, .014), 0, math.pi, rows=6, cols=10, two=False)
        rx = min(max(hi[0], .075), .085) + .004; rz = (hi[2] - lo[2]) / 2 + .004
        ang = np.linspace(-.4, 2 * math.pi - .4, 33)
        pts = np.stack([np.sin(ang) * rx, e[1] + .03 * (1 - np.cos(ang + .4)), cz + np.cos(ang) * rz * .97], 1)
        self.tube(reg, pts, .003, 'head', 4)

    def wolfhood(self, reg, dark):
        self.hood(reg, reg, open_=.95, deep=.02)
        lo, hi = self.head_box(); e = self.eye; cz = (lo[2] + hi[2]) / 2
        b = np.array([0, hi[1] + .01, hi[2] - .03])
        self.tube(reg, [b - [0, 0, .08], b, b + [0, -.015, .07], b + [0, -.03, .13], b + [0, -.035, .15]], [.06, .055, .035, .024, .012], 'head', 10, flat=.8)
        self.tube(dark, [b + [0, -.03, .14], b + [0, -.033, .16], b + [0, -.035, .168]], [.018, .016, .002], 'head', 8)
        for sg in (1, -1):
            q = np.array([sg * .07, hi[1] + .01, cz - .01])
            self.tube(reg, [q, q + [sg * .015, .05, -.01], q + [sg * .025, .1, -.02]], [.035, .022, .002], 'head', 6, flat=.5, up=(0, 0, 1))
            self.tube(dark, [b + [sg * .03, .035, .0], b + [sg * .036, .04, .015], b + [sg * .04, .042, .02]], [.01, .01, .002], 'head', 6)

    def wings(self, reg):
        c, e = self.section(self.J[3, 1]); z0 = c[2] - e[2]; y0 = self.J[3, 1]
        for sg in (1, -1):
            root = np.array([sg * .07, y0, z0]); top = np.array([sg * .32, y0 + .32, z0 - .16]); tip = np.array([sg * .42, y0 - .75, z0 - .2])
            self.tube(reg, [root, (root + top) / 2 + [0, .06, 0], top, (top + tip) / 2 + [sg * .05, 0, 0], tip], [.03, .04, .04, .025, .005], 'chest2', 8)
            for layer in range(3):
                for k in range(9):
                    t = k / 8; a = root + (top - root) * min(1, t * 1.6) if t < .62 else top + (tip - top) * (t - .62) * .8
                    L = (.45 + .6 * t) * (1 - layer * .3)
                    b = a + [sg * (.05 + .08 * t), -L, -.02 - layer * .012]
                    m_ = (a + b) / 2
                    self.tube(reg, [a, a + (b - a) * .2, m_, a + (b - a) * .85, b], [.01, .04, .045, .03, .004], 'chest2', 6, flat=.2, up=(0, 0, 1))

    def longhair(self, reg, L=.3):
        lo, hi = self.head_box(); e = self.eye; cz = (lo[2] + hi[2]) / 2
        rx = min(max(hi[0], .075), .09) + .015; rz = (hi[2] - lo[2]) / 2 + .012
        rows, cols = 10, 20; ang = np.linspace(1.2, 2 * math.pi - 1.2, cols); G = np.zeros((rows, cols, 3)); W = np.zeros((rows, cols, NB))
        for r in range(rows):
            t = r / (rows - 1); y = e[1] + .07 - t * (L + .07)
            k = .8 + .25 * math.sin(min(1, t * 2.5) * 1.57) + .1 * t - .25 * max(0, t - .7)
            f = 1 + .05 * np.sin(ang * 13)
            G[r] = np.stack([np.sin(ang) * rx * k * f * (1 + .3 * t), np.full(cols, y), cz + np.cos(ang) * rz * k * f - .05 * t], 1)
            w = sstep(.4, 1, t) * .7; W[r, :, 5] = 1 - w; W[r, :, 3] = w
        self.grid(G, reg, W, flip=True)

    def braid(self, reg, L=.35):
        lo, hi = self.head_box(); b = np.array([0, self.eye[1] - .02, lo[2] + .01])
        t = np.linspace(0, 1, 14)
        pts = np.stack([np.zeros(14), b[1] - t * L, b[2] - .04 * np.sin(t * 2) - .03 * t], 1)
        W = np.zeros((14, NB)); W[:, 5] = 1 - sstep(.2, .8, t); W[:, 3] = 1 - W[:, 5]
        self.tube(reg, pts, (.03 - .015 * t) * (1 + .2 * np.sin(t * 40)) * np.where(t > .95, .2, 1), W, 8)

    def pack_small(self, reg):
        c, e = self.section(self.J[3, 1]); z = c[2] - e[2] - .05
        for sg in (1, -1): self.tube(reg, [(sg * .07, self.J[2, 1] - .05, z), (sg * .07, self.J[2, 1], z), (sg * .07, self.J[3, 1] + .08, z), (sg * .07, self.J[3, 1] + .13, z)], [.01, .055, .055, .01], 'chest2', 10)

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
