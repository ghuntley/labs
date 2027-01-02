"""Bakes foliage atlases from scanned leaves arranged on modelled twigs.

  python -m nature.foliage [atlas...] [--preview dir]

Output tex/<atlas>_a.webp (albedo + coverage) and tex/<atlas>_n.webp (normal x, y, translucency).
Each cell holds one spray whose stem enters at the bottom centre.
"""
import argparse, math, os, json
from functools import lru_cache
import numpy as np
import cv2
from scipy import ndimage
from .common import load, save, srgb_to_lin, lin_to_srgb, lum, dilate, resize, out_path, OUT, WORK, smooth
from . import sources
from .raster import Scene, basis, downsample
from .meshkit import nrm, perp, rot, rand_unit, tube, card, grid_idx

UP = np.array([0, 1.0, 0]); FWD = np.array([0, 0, 1.0])


# ------------------------------------------------------------------ sprites
class Sprite:
    def __init__(self, tex):
        self.tex = tex; self.aspect = tex.shape[1] / tex.shape[0]


def _orient(img, mode):
    """Rotate so the long axis is vertical and the stem is at the bottom."""
    if mode == 'up': return img
    if mode == 'right': return np.rot90(img, -1).copy()   # stem on the right
    if mode == 'left': return np.rot90(img, 1).copy()
    if mode == 'down': return np.rot90(img, 2).copy()
    a = img[..., 3] > 0.5
    if a.shape[1] > a.shape[0] * 1.3: img = np.rot90(img, 1).copy(); a = img[..., 3] > 0.5
    w = a.sum(1).astype(float); n = len(w); k = max(1, n // 6)
    if w[:k].mean() < w[-k:].mean() * 0.8 and mode == 'auto': img = np.rot90(img, 2).copy()
    return img


@lru_cache(None)
def sprites(src, prefix='', color=None, keep=0.3, mode='up', min_px=1500, max_n=8, res=256, crop=None, pick=None, aspect=None, res_src='1k'):
    m = sources.maps(src, res_src, prefix)
    col = srgb_to_lin(load(m['color'])[..., :3]); H, W = col.shape[:2]
    a = load(m['alpha'], (W, H), True)
    n = load(m['normal'], (W, H))[..., :2] if 'normal' in m else np.full((H, W, 2), 0.5, np.float32)
    img = np.dstack([col, a, n]).astype(np.float32)
    if crop: img = img[int(crop[1] * H):int(crop[3] * H), int(crop[0] * W):int(crop[2] * W)]
    lab, k = ndimage.label(ndimage.binary_closing(img[..., 3] > 0.4, iterations=2))
    objs = ndimage.find_objects(lab)
    order = sorted(range(k), key=lambda i: -(lab[objs[i]] == i + 1).sum())
    out = []
    for i in order[:max_n * 2]:
        sl = objs[i]; msk = lab[sl] == i + 1
        if msk.sum() < min_px: continue
        s = img[sl].copy(); s[..., 3] *= ndimage.binary_dilation(msk, iterations=2)
        s = _orient(s, mode)
        if aspect and not (aspect[0] <= s.shape[1] / s.shape[0] <= aspect[1]): continue
        sc = res / max(s.shape[:2])
        if sc < 1: s = resize(s, (max(4, int(s.shape[1] * sc)), max(4, int(s.shape[0] * sc))))
        out.append(s)
        if len(out) >= max_n: break
    if pick: out = [out[i] for i in pick if i < len(out)]
    allc = np.concatenate([s[s[..., 3] > 0.5][:, :3] for s in out]); mean = allc.mean(0)
    res_ = []
    for s in out:
        c = s[..., :3]
        if color is not None:
            t = np.asarray(color, np.float32)
            own = c[s[..., 3] > 0.5].mean(0); ref = mean * 0.4 + own * 0.6
            c = (c * (t / ref)) * (1 - keep) + c * (lum(t) / lum(ref)) * keep
        res_.append(Sprite(np.dstack([np.clip(c, 0, 1), s[..., 3], s[..., 4:6] * 2 - 1, np.ones(s.shape[:2])]).astype(np.float32)))
    return res_


def solid(c, trans=0.0):
    return np.array([[[*c, 1, 0, 0, trans]]], np.float32)


def blade_tex(c0, c1, w=16, h=128, trans=0.8, tip=0.3):
    """Procedural tapered blade, base colour c0 to tip colour c1."""
    y = np.linspace(1, 0, h)[:, None]; x = np.linspace(-1, 1, w)[None]
    width = np.clip((1 - y) / tip, 0, 1) ** 0.7 * (0.75 + 0.25 * np.sin(np.minimum(y * 3, 1) * 1.57))
    a = (np.abs(x) < width).astype(np.float32)
    c = np.asarray(c0)[None, None] * (1 - y[..., None]) + np.asarray(c1)[None, None] * y[..., None]
    c = c * (0.85 + 0.3 * (1 - np.abs(x)))[..., None] * np.ones((h, w, 1))
    return np.dstack([c, a, x * 0.5 * np.ones((h, 1)), np.zeros((h, w)), np.full((h, w), trans)]).astype(np.float32)


def leaf_tex(c, w=48, h=128, shape=0.6, trans=0.8, vein=0.15):
    """Procedural ovate leaf."""
    y = np.linspace(1, 0, h)[:, None]; x = np.linspace(-1, 1, w)[None]
    width = np.sin(np.pi * np.clip(y, 0, 1) ** shape) ** 0.8
    a = (np.abs(x) < width * 0.95).astype(np.float32)
    mid = np.exp(-(x / 0.06) ** 2)
    side = (np.sin((y * 9 - np.abs(x) * 2.5) * np.pi * 2) > 0.85) * 0.5
    k = (1 + vein * (mid + side)) * (0.85 + 0.25 * y)
    col = np.asarray(c)[None, None] * k[..., None]
    return np.dstack([col, a, x * 0.45 * np.ones((h, 1)), np.zeros((h, w)) + 0.1, np.full((h, w), trans)]).astype(np.float32)


# ------------------------------------------------------------------ spray construction
class Spray:
    def __init__(self, seed, bark=(0.09, 0.07, 0.05)):
        self.r = np.random.default_rng(seed); self.S = Scene(); self.mats = {}
        self.bark = self.S.material(solid(bark, 0.0))

    def mat(self, tex):
        k = id(tex)
        if k not in self.mats: self.mats[k] = self.S.material(tex)
        return self.mats[k]

    def twig(self, P, r0, r1, col=(1, 1, 1), mat=None, sides=5):
        P = np.asarray(P, float); R = np.linspace(r0, r1, len(P))
        pos, n, uv, idx, t = tube(P, R, sides)
        self.S.add(pos, idx, np.zeros_like(uv), n, col, self.bark if mat is None else mat)

    def path(self, o, d, L, n=6, curl=(0, 0, 0), wob=0.08, flat=0.5):
        P = [np.asarray(o, float)]; d = nrm(d)
        for i in range(n):
            j = self.r.normal(size=3) * wob; j[2] *= flat
            d = nrm(d + np.asarray(curl) / n + j); P.append(P[-1] + d * L / n)
        return np.array(P)

    def leaf(self, spr, o, d, L, face=FWD, roll=0.5, bend=0.15, fold=0.15, col=(1, 1, 1), width=None, segs=3, across=2):
        tex = spr.tex if isinstance(spr, Sprite) else spr
        asp = tex.shape[1] / tex.shape[0]
        d = nrm(d); f = nrm(np.asarray(face, float) + self.r.normal(size=3) * roll)
        side = np.cross(d, f)
        if np.linalg.norm(side) < 1e-3: side = perp(d)
        pos, n, uv, idx, t = card(np.asarray(o, float), d, nrm(side), L, width or L * asp, (0, 0, 1, 1), bend=bend, fold=fold, segs=segs, across=across)
        self.S.add(pos, idx, uv, n, col, self.mat(tex))

    def tint(self, v=0.15, hue=0.08):
        r = self.r; k = 1 + r.normal() * v; h = r.normal() * hue
        return np.clip([k * (1 + h), k, k * (1 - h)], 0.4, 1.8)


def along(P, t):
    P = np.asarray(P); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s /= s[-1]
    i = min(len(P) - 2, max(0, np.searchsorted(s, t) - 1)); u = (t - s[i]) / max(1e-9, s[i + 1] - s[i])
    return P[i] * (1 - u) + P[i + 1] * u, nrm(P[i + 1] - P[i])


def branchy(seed, leaves, n_side=7, leaf_len=0.16, per=9, spread=0.9, depth=2, sub=3, droop=0.0, thick=0.012, start=0.08,
            opposite=False, roll=0.45, cluster=0.0, bark=(0.09, 0.07, 0.05), var=0.14, hue=0.07, wob=0.12, flat=0.35, main=0.85, fill=1.0, angle=(0.6, 1.1), reach=0.62, leafy=0.85):
    """A broadleaf spray: main twig, side twigs, leaves along the outer parts."""
    S = Spray(seed, bark); r = S.r

    def grow(o, d, L, lvl, th):
        P = S.path(o, d, L, 6, curl=(0, -droop, 0), wob=wob, flat=flat)
        S.twig(P, th, th * 0.3)
        if lvl < depth:
            k = n_side if lvl == 0 else sub
            for i in range(k):
                t = start + (0.85 - start) * (i + r.uniform(0.2, 0.8)) / k
                p, tg = along(P, t); sg = 1 if i % 2 else -1
                ang = r.uniform(*angle) * spread * (1.1 - 0.5 * t)
                cd = rot(tg, FWD, sg * ang); cd = nrm(cd + np.array([0, 0, r.normal() * flat]))
                cl = L * reach * (1.0 - 0.55 * t) * r.uniform(0.75, 1.2) * (1 if lvl == 0 else 0.8)
                grow(p, cd, cl, lvl + 1, th * 0.6)
        cnt = int(per * fill * (1.0 if lvl else 0.8) * r.uniform(0.8, 1.2))
        for i in range(cnt):
            t = 1 - (r.random() ** (1 + cluster)) * (leafy if lvl else 0.7)
            p, tg = along(P, min(t, 0.999)); sg = 1 if i % 2 else -1
            for s2 in ((1, -1) if opposite else (sg,)):
                ld = rot(tg, nrm(FWD + r.normal(size=3) * 0.4), s2 * r.uniform(0.4, 1.1) * (1.2 - 0.6 * t))
                ld = nrm(ld + np.array([0, -droop * 0.5, 0]))
                S.leaf(leaves[r.integers(len(leaves))], p, ld, leaf_len * r.uniform(0.75, 1.2), roll=roll, col=S.tint(var, hue), bend=r.uniform(0.0, 0.3))
    grow(np.array([0, -0.5, 0]), UP, main, 0, thick)
    return S


def conifer(seed, color=(0.035, 0.06, 0.025), n_side=11, needle=0.035, dens=1.0, droop=0.1, width=0.55, kind='spruce', tipc=None):
    """A flat conifer bough built from individual needles."""
    S = Spray(seed, (0.08, 0.055, 0.04)); r = S.r
    tipc = np.asarray(tipc or np.asarray(color) * [1.5, 1.45, 1.1])
    texs = [blade_tex(np.asarray(color) * k, tipc * k, 6, 24, 0.5, 0.4) for k in (0.8, 1.0, 1.25)]
    mats = [S.mat(t) for t in texs]
    buf = {m: ([], [], [], []) for m in mats}; cnt = {m: 0 for m in mats}

    def needles(P, L, k=1.0):
        seg = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
        N = int(seg / needle * 16 * dens)
        for i in range(N):
            t = r.random(); p, tg = along(P, min(t, 0.999))
            a = r.uniform(0, 2 * np.pi); s1 = perp(tg); s2 = np.cross(tg, s1)
            rad = math.cos(a) * s1 + math.sin(a) * s2
            if kind == 'spruce': rad = nrm(rad * [1, 1, 0.5])
            fw = 0.9 if kind == 'spruce' else 0.7
            d = nrm(tg * fw + rad * (0.8 if kind == 'spruce' else 1.0))
            l = needle * r.uniform(0.7, 1.2) * k * (1 - 0.4 * max(0, t - 0.8) * 5 * 0.5)
            sd = nrm(np.cross(d, FWD + r.normal(size=3) * 0.3)) * l * 0.13
            m = mats[2 if t > 0.75 and r.random() < 0.6 else r.integers(2)]
            q = np.array([p - sd, p + sd, p + d * l + sd, p + d * l - sd])
            b = buf[m]; b[0].append(q); b[1].append(np.array([[0, 1, 2], [0, 2, 3]]) + cnt[m]); cnt[m] += 4
            b[2].append(np.tile(nrm(rad + FWD * 0.6), (4, 1))); b[3].append(np.tile(S.tint(0.12, 0.04), (4, 1)))

    def grow(o, d, L, lvl):
        P = S.path(o, d, L, 5, curl=(0, -droop, 0), wob=0.06, flat=0.3)
        S.twig(P, 0.008 * (1 - lvl * 0.35), 0.002, sides=4)
        if lvl < 2:
            k = n_side if lvl == 0 else max(2, int(L / 0.05))
            for i in range(k):
                t = 0.08 + 0.85 * (i + r.random() * 0.6) / k
                for sg in ((1, -1) if lvl == 0 else ((1,) if i % 2 else (-1,))):
                    if r.random() < 0.12: continue
                    p, tg = along(P, t)
                    cd = nrm(rot(tg, FWD, sg * r.uniform(0.7, 1.05)) + [0, 0, r.normal() * 0.15])
                    cl = (L * width * (1 - t * 0.8) if lvl == 0 else L * 0.4 * (1 - t * 0.5)) * r.uniform(0.7, 1.15)
                    grow(p, cd, cl, lvl + 1)
        needles(P, L)
    grow(np.array([0, -0.5, 0]), UP, 0.95, 0)
    uv = np.array([[0, 1], [1, 1], [1, 0], [0, 0]], float)
    for m, (q, i, n, c) in buf.items():
        if q: S.S.add(np.concatenate(q), np.concatenate(i), np.tile(uv, (len(q), 1)), np.concatenate(n), np.concatenate(c), m)
    return S


def pine(seed, color=(0.04, 0.065, 0.025), tufts=7, needle=0.13):
    """Pine shoot: bare twigs ending in brushes of long needles."""
    S = Spray(seed, (0.1, 0.065, 0.045)); r = S.r
    texs = [blade_tex(np.asarray(color) * k, np.asarray(color) * k * [1.5, 1.4, 1.0], 6, 32, 0.5, 0.3) for k in (0.8, 1.0, 1.2)]

    def tuft(P):
        for i in range(340):
            t = r.uniform(0.4, 1.0); p, tg = along(P, min(t, 0.999))
            a = r.uniform(0, 6.283); s1 = perp(tg); s2 = np.cross(tg, s1); rad = math.cos(a) * s1 + math.sin(a) * s2
            d = nrm(tg * (0.4 + t) + rad)
            S.leaf(texs[r.integers(3)], p, d, needle * r.uniform(0.7, 1.2), roll=1, bend=0.1, fold=0, width=0.011, segs=2, across=1, col=S.tint(0.1, 0.03))
    M = S.path([0, -0.5, 0], UP, 0.8, 6, wob=0.1); S.twig(M, 0.014, 0.006); tuft(M)
    for i in range(tufts):
        t = 0.2 + 0.6 * i / tufts; p, tg = along(M, t)
        d = nrm(rot(tg, FWD, (1 if i % 2 else -1) * r.uniform(0.6, 1.1)) + [0, 0, r.normal() * 0.3])
        P = S.path(p, d, r.uniform(0.3, 0.5) * (1.2 - t * 0.6), 4, curl=(0, 0.5, 0)); S.twig(P, 0.008, 0.005); tuft(P)
    return S


def tuft(seed, c0=(0.04, 0.06, 0.015), c1=(0.11, 0.15, 0.04), n=90, h=0.9, spread=0.35, width=0.018, bend=0.35, dry=None, dry_k=0.2, base=0.12, heads=None):
    S = Spray(seed); r = S.r
    texs = [blade_tex(np.asarray(c0) * k, np.asarray(c1) * k) for k in (0.8, 1.0, 1.2)]
    dtex = blade_tex(np.asarray(dry) * 0.5, dry) if dry is not None else None
    for i in range(n):
        x = np.clip(r.normal(), -1.8, 1.8) * base * 0.8; o = np.array([x, -0.5, r.normal() * base * 0.5])
        lean = np.clip(x / base * spread * 0.3 + r.normal() * spread * 0.35, -0.5, 0.5)
        d = nrm([lean, 1, r.normal() * 0.2]); L = h * r.uniform(0.45, 1.0)
        t = dtex if dtex is not None and r.random() < dry_k else texs[r.integers(3)]
        side = nrm(np.cross(d, FWD + r.normal(size=3) * 0.5))
        out = np.array([np.sign(lean) * bend * r.uniform(0.1, 0.7), -bend * 0.4, 0])
        pos, nn, uv, idx, tt = card(o, d, side, L, width * r.uniform(0.7, 1.3), (0, 0, 1, 1), segs=5, across=1, droop=out)
        S.S.add(pos, idx, uv, np.tile(nrm(FWD + [lean, 0.5, 0]), (len(pos), 1)), S.tint(0.12, 0.05), S.mat(t))
    if heads: heads(S)
    return S


def flower_head(S, c, nrm_, rad, color, center=(0.5, 0.3, 0.02), petals=5, pw=0.5):
    r = S.r; key = ('fl', color, pw)
    if key not in S.mats: S.mats[key] = leaf_tex(color, 24, 48, 1.4, 0.7, 0.05)
    tex = S.mats[key]; ck = ('fc', center)
    if ck not in S.mats:
        y, x = np.mgrid[-1:1:16j, -1:1:16j]; a = (x * x + y * y < 1).astype(np.float32)
        S.mats[ck] = np.dstack([np.ones((16, 16, 3)) * center * (1.1 - 0.4 * (x * x + y * y))[..., None], a, x * 0.5, -y * 0.5, np.full((16, 16), 0.2)]).astype(np.float32)
    n_ = nrm(nrm_); s1 = perp(n_); col = S.tint(0.08, 0.03)
    for i in range(petals):
        d = rot(s1, n_, i / petals * 6.283 + r.uniform(-0.1, 0.1)); d = nrm(d + n_ * 0.25)
        S.leaf(tex, c, d, rad, face=n_, roll=0.1, bend=0.1, fold=0.1, width=rad * pw * 1.6 * 5 / max(5, petals) ** 0.8 * 1.3, segs=2, across=1, col=col)
    S.leaf(S.mats[ck], c - s1 * rad * 0.25 + n_ * rad * 0.12, s1, rad * 0.5, face=n_, roll=0, bend=0, fold=0, width=rad * 0.5, segs=1, across=1)


# ------------------------------------------------------------------ baking
def bake(S, W=512, H=512, ss=2, fit=True, ao=0.7, anchor=True, margin=0.03, frame=None):
    """Renders a spray seen from +z. Returns dict(albedo(lin), alpha, normal(xy), trans, extent)."""
    sc = S.S.freeze(); P = sc._P
    if frame is None:
        lo, hi = P.min(0), P.max(0)
        if anchor:   # keep the stem (x=0) centred
            hw = max(abs(lo[0]), abs(hi[0])); h = hi[1] - lo[1]
            asp = W / H; hw = max(hw, h * asp / 2) * (1 + margin * 2); hh = hw / asp
            c = np.array([0, lo[1] + hh * (1 - margin), 0])
        else:
            c = (lo + hi) / 2; hw = max((hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2 * W / H) * (1 + margin * 2); hh = hw * H / W
    else: c, hw, hh = frame
    R = basis((0, 0, -1))
    g = sc.render(R, c, (hw, hh), W * ss, H * ss)
    m = g['mask']; n = g['n'].copy()
    n[n[:, :, 2] < 0] *= -1
    # fold the leaf's own normal map in approximately
    n[..., 0] += g['tex'][..., 4] * 0.6; n[..., 1] += g['tex'][..., 5] * 0.6
    n = nrm(n + [0, 0, 0.15])
    alb = g['tex'][..., :3] * g['col']
    # occlusion from depth inside the spray
    z = np.where(m, g['z'], np.nan); zr = np.nanmax(z) - np.nanmin(z) if m.any() else 1
    zf = np.where(m, g['z'], np.nanmax(z) if m.any() else 0)
    depth = (zf - np.nanmin(z)) / max(zr, 1e-6)
    occ = np.zeros_like(zf)
    for s in (W * ss / 60, W * ss / 16):
        occ += np.clip((zf - ndimage.gaussian_filter(zf, s)) / max(zr, 1e-6) * 4, 0, 1) * 0.5
    dens = ndimage.gaussian_filter(m.astype(np.float32), W * ss / 20)
    shade = 1 - ao * np.clip(occ * 0.8 + depth * 0.45 + (dens - 0.5) * 0.3, 0, 1)
    img = np.dstack([alb * shade[..., None], n[..., :2], g['tex'][..., 6] * (1 - 0.5 * depth)])
    out, cov = downsample(img, m, ss)
    return dict(albedo=out[..., :3], alpha=cov, normal=out[..., 3:5], trans=out[..., 5], extent=(hw * 2, hh * 2), center=c)


# ------------------------------------------------------------------ recipes
G_OAK = (0.058, 0.088, 0.03); G_BEECH = (0.068, 0.105, 0.03); G_BIRCH = (0.085, 0.12, 0.036)


def cluster(seed, leaves, n=5, fan=0.8, scale=0.75, **kw):
    """Several sprays fanned from one point, so a single card carries a whole bough of small leaves."""
    S = None
    r = np.random.default_rng(seed * 7 + 1)
    for i in range(n):
        one = branchy(seed * 13 + i, leaves, **kw)
        u = i / max(1, n - 1); a = ((i * 0.618 + 0.5) % 1 * 2 - 1) * fan * (1 - 0.5 * u) + r.normal() * 0.1 if i else 0.0
        k = scale * r.uniform(0.85, 1.1) * (1 - 0.15 * abs(a))
        ca, sa = math.cos(a), math.sin(a); M = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1.0]])
        off = np.array([0, -0.5, 0]); dz = np.array([r.normal() * 0.01, u * 0.22, r.normal() * 0.1])
        dim = r.uniform(0.8, 1.1)
        if S is None: S = Spray(seed, kw.get('bark', (0.09, 0.07, 0.05))); S.twig(np.array([[0, -0.52, 0], [0, -0.4, 0], [0, -0.25, 0]]), 0.01, 0.006)
        S.S.extend(one.S, lambda P: ((P - off) * k) @ M.T + off + dz, lambda N: N @ M.T, dim)
    return S


def L(name):
    return {
        'oak': lambda: sprites('LeafSet016', color=G_OAK, keep=0.25),
        'beech': lambda: sprites('LeafSet024', color=G_BEECH, keep=0.25),
        'birch': lambda: sprites('LeafSet014', color=G_BIRCH, keep=0.25),
        'hazel': lambda: sprites('LeafSet024', color=(0.06, 0.095, 0.025), keep=0.3),
        'laurel': lambda: sprites('island_tree_01', 'leaves_', color=(0.045, 0.08, 0.022), keep=0.3, mode='auto'),
        'small': lambda: sprites('searsia_lucida', color=(0.06, 0.085, 0.03), keep=0.3, mode='auto', crop=(0, 0, 0.62, 0.42), min_px=3000),
        'sage': lambda: sprites('shrub_04', color=(0.085, 0.1, 0.065), keep=0.3, mode='auto', crop=(0, 0, 0.72, 1), min_px=3000),
        'fern': lambda: sprites('fern_02', color=(0.05, 0.095, 0.02), keep=0.4, mode='up', res=512, max_n=5),
        'narrow': lambda: sprites('LeafSet013', color=(0.06, 0.09, 0.025), keep=0.3),
    }[name]()


def flowers(seed, palette, kind='daisy'):
    def heads(S):
        r = S.r; stem = S.S.material(solid((0.05, 0.09, 0.02), 0.5))
        lf = leaf_tex((0.05, 0.09, 0.02), 24, 64)
        for i in range(22):
            x = r.uniform(-0.42, 0.42); h = r.uniform(0.45, 0.95)
            P = S.path([x * 0.4, -0.5, r.normal() * 0.05], nrm([x * 0.8, 1, 0]), h, 5, wob=0.06)
            S.twig(P, 0.007, 0.006, mat=stem, sides=3)
            for t in (0.2, 0.4): p, tg = along(P, t); S.leaf(lf, p, rot(tg, FWD, r.choice([-1, 1]) * 0.8), 0.12, width=0.03)
            c, k = palette[r.integers(len(palette))]
            f = nrm([r.normal() * 0.5, 1.0, 0.7])
            if k == 'daisy': flower_head(S, P[-1], f, 0.03, c, petals=11, pw=0.5)
            elif k == 'poppy': flower_head(S, P[-1], f, 0.04, c, center=(0.02, 0.02, 0.02), petals=5, pw=0.9)
            elif k == 'cup': flower_head(S, P[-1], f, 0.026, c, center=(0.4, 0.25, 0.02), petals=5, pw=0.7)
            elif k == 'spike':
                for j in range(14):
                    p, tg = along(P, 0.65 + 0.35 * j / 14); flower_head(S, p + [r.normal() * 0.012, 0, 0.01], nrm([r.normal(), 0.3, 1]), 0.022, c, center=c, petals=5, pw=0.7)
            elif k == 'umbel':
                for j in range(16): flower_head(S, P[-1] + [r.normal() * 0.035, r.normal() * 0.012, r.normal() * 0.02], nrm([0, 1, 0.6]), 0.016, c, center=c, petals=5, pw=0.8)
    return tuft(seed, n=90, h=0.7, heads=heads, base=0.18, spread=0.3, bend=0.25)


def fern_cell(seed):
    S = Spray(seed); sp = L('fern'); s = sp[seed % len(sp)]
    S.leaf(s, [0, -0.5, 0], UP, 1.0, roll=0, bend=0, fold=0.1, segs=4)
    return S


def dry_shrub(seed, color=(0.11, 0.12, 0.08), leafy=1.0):
    S = branchy(seed, L('sage'), n_side=9, leaf_len=0.06, per=int(22 * leafy), spread=1.0, depth=2, sub=4, thick=0.012, bark=(0.16, 0.13, 0.10), wob=0.2, start=0.05, angle=(0.4, 0.9), cluster=0.5)
    return S


def gorse(seed):
    S = conifer(seed, (0.04, 0.065, 0.02), n_side=9, needle=0.05, dens=0.7, width=0.6)
    r = S.r; P = np.concatenate(S.S.P)
    for i in range(40):
        p = P[r.integers(len(P))]
        if p[1] > -0.2: flower_head(S, p + [0, 0, 0.05], nrm([r.normal() * 0.5, 0.3, 1]), 0.022, (0.75, 0.5, 0.03), center=(0.6, 0.35, 0.02), petals=4, pw=0.8)
    return S


WHITE, YEL, RED, VIO, BLUE = (0.55, 0.55, 0.5), (0.58, 0.4, 0.05), (0.4, 0.06, 0.04), (0.22, 0.13, 0.34), (0.17, 0.18, 0.36)

# name -> (cols, rows, builder(i)) ; cells are laid out on a grid of `grid` units
RECIPES = {
    'oak': lambda i: cluster(10 + i, L('oak'), n=5, n_side=7, leaf_len=0.09, per=13, cluster=1.1, wob=0.16, sub=3, reach=0.6, roll=0.65, var=0.2, thick=0.008, start=0.12),
    'beech': lambda i: cluster(20 + i, L('beech'), n=5, n_side=8, leaf_len=0.08, per=14, cluster=0.8, spread=1.1, wob=0.08, sub=3, bark=(0.1, 0.09, 0.08), reach=0.6, roll=0.7, var=0.2, thick=0.008, start=0.15),
    'birch': lambda i: cluster(30 + i, L('birch'), n=4, fan=0.55, n_side=8, leaf_len=0.07, per=13, spread=0.75, wob=0.1, sub=3, thick=0.007, bark=(0.07, 0.05, 0.04), angle=(0.4, 0.8), reach=0.55, roll=0.7, var=0.18),
    'spruce': lambda i: conifer(40 + i, (0.028, 0.05, 0.024), n_side=13, needle=0.045, dens=1.0, width=0.5),
    'pine': lambda i: pine(50 + i, tufts=16, needle=0.11),
    'bush': lambda i: cluster(60 + i, L('laurel'), n=4, fan=0.7, n_side=8, leaf_len=0.095, per=14, spread=1.1, sub=3, start=0.06, reach=0.65, roll=0.7, var=0.18),
    'hazel': lambda i: cluster(70 + i, L('hazel'), n=4, fan=0.6, n_side=7, leaf_len=0.115, per=11, spread=1.0, sub=3, roll=0.7, var=0.18),
    'fern': fern_cell,
    'grass': lambda i: tuft(80 + i, n=160, spread=0.3, bend=0.25, base=0.16, width=0.016, dry=(0.3, 0.25, 0.12), dry_k=0.15 + 0.2 * i),
    'flowers': lambda i: flowers(90 + i, [[(WHITE, 'daisy'), (WHITE, 'daisy'), (YEL, 'cup'), (WHITE, 'umbel')], [(RED, 'poppy'), (BLUE, 'cup'), (WHITE, 'daisy'), (YEL, 'cup')], [(VIO, 'spike'), (YEL, 'cup')]][i % 3]),
    'sage': lambda i: dry_shrub(100 + i),
    'juniper': lambda i: conifer(110 + i, (0.06, 0.075, 0.05), n_side=12, needle=0.04, dens=1.2, width=0.6, droop=-0.2),
    'drygrass': lambda i: tuft(120 + i, c0=(0.12, 0.09, 0.05), c1=(0.36, 0.29, 0.16), n=160, width=0.012, spread=0.4, bend=0.3),
    'scrub': lambda i: branchy(130 + i, L('small'), n_side=9, leaf_len=0.06, per=12, spread=1.1, sub=4, wob=0.25, bark=(0.14, 0.11, 0.09), start=0.05, fill=0.7),
    'gorse': lambda i: gorse(140 + i),
    'marram': lambda i: tuft(150 + i, c0=(0.08, 0.09, 0.05), c1=(0.2, 0.21, 0.11), n=130, width=0.014, spread=0.3, dry=(0.38, 0.32, 0.2), dry_k=0.35, bend=0.35),
}
SRC = {'oak': ['LeafSet016'], 'beech': ['LeafSet024'], 'birch': ['LeafSet014'], 'hazel': ['LeafSet024'], 'bush': ['island_tree_01'], 'fern': ['fern_02'], 'sage': ['shrub_04'], 'scrub': ['searsia_lucida']}

# atlas layouts: list of (recipe, variant, col, row, w, h) on an 8x8 unit grid... here 4x4 cells
ATLASES = {
    'foliage_temperate': dict(theme='temperate', size=2048, grid=(4, 4), cells=[
        ('oak', 0, 0, 0), ('oak', 1, 1, 0), ('beech', 0, 2, 0), ('beech', 1, 3, 0),
        ('birch', 0, 0, 1), ('birch', 1, 1, 1), ('spruce', 0, 2, 1), ('spruce', 1, 3, 1),
        ('pine', 0, 0, 2), ('bush', 0, 1, 2), ('bush', 1, 2, 2), ('hazel', 0, 3, 2),
        ('fern', 0, 0, 3, 0.5, 1), ('fern', 1, 0.5, 3, 0.5, 1), ('grass', 0, 1, 3), ('flowers', 0, 2, 3), ('flowers', 1, 3, 3)]),
    'foliage_dry': dict(theme='desert', size=1024, grid=(2, 2), cells=[('sage', 0, 0, 0), ('juniper', 0, 1, 0), ('drygrass', 0, 0, 1), ('scrub', 0, 1, 1)]),
    'foliage_coast': dict(theme='coast', size=1024, grid=(2, 2), cells=[('gorse', 0, 0, 0), ('marram', 0, 1, 0), ('spruce', 0, 0, 1), ('pine', 0, 1, 1)]),
}


def _row(y, *names):
    """One atlas row of equal cells: 'oak' or 'oak:1'."""
    w = 4 / len(names)
    return [(n.split(':')[0], int(n.split(':')[1]) if ':' in n else 0, k * w, y, w, 1) for k, n in enumerate(names)]


ATLASES['canopy_temperate'] = dict(theme='temperate', size=2048, grid=(4, 4), v2=True, cells=[
    *_row(0, 'oak', 'oak:1', 'oak_b', 'oak_b:1'), *_row(1, 'beech', 'beech:1', 'beech_b', 'beech_b:1'),
    *_row(2, 'birch', 'birch:1', 'birch_b', 'pine_b'), *_row(3, 'spruce', 'spruce:1', 'spruce_b', 'pine')])

ATLASES['canopy_under'] = dict(theme='temperate', size=2048, grid=(4, 4), v2=True, cells=[
    *_row(0, 'bush', 'bush:1', 'bush_b', 'bush_b:1'), *_row(1, 'hazel', 'hazel:1', 'hazel_b', 'herb'),
    *_row(2, 'sward', 'sward:1', 'sward2', 'weeds'),
    ('fern', 0, 0, 3, 0.5, 1), ('fern', 1, 0.5, 3, 0.5, 1), ('fern', 2, 1, 3, 0.5, 1), ('fern', 3, 1.5, 3, 0.5, 1), ('flowers', 0, 2, 3), ('flowers', 1, 3, 3)])
ATLASES['canopy_dry'] = dict(theme='desert', size=2048, grid=(4, 4), v2=True, cells=[
    *_row(0, 'juniper', 'juniper:1', 'juniper_b', 'juniper_b:1'), *_row(1, 'sage', 'sage:1', 'sage_b', 'drygrass'),
    *_row(2, 'scrub', 'scrub:1', 'scrub_b', 'drygrass:1'), *_row(3, 'pine', 'pine_b', 'pine:1', 'pine_b:1')])
ATLASES['canopy_coast'] = dict(theme='coast', size=1024, grid=(2, 2), v2=True, cells=[
    ('cypress', 0, 0, 0), ('cypress_b', 0, 1, 0), ('gorse', 0, 0, 1), ('marram', 0, 1, 1)])


def _cell(job):
    name, i, w, h = job[:4]; v2 = len(job) > 4
    cache = os.path.join(WORK, 'cells', f"{'v2_' if v2 else ''}{name}{i}_{w}x{h}.npz")
    if os.path.exists(cache) and not os.environ.get('REBAKE'):
        d = np.load(cache); return {k: d[k] for k in d}
    if v2:
        from . import sprays
        b = bake(sprays.RECIPES[name](i), w, h, ao=0.6, margin=0.015)
    else: b = bake(RECIPES[name](i), w, h)
    os.makedirs(os.path.dirname(cache), exist_ok=True)
    np.savez(cache, **{k: np.asarray(v, np.float32) for k, v in b.items()})
    return b


def build(atlas, root=None, preview=None):
    A = ATLASES[atlas]; N = A['size']; gx, gy = A['grid']; cw, ch = N // gx, N // gy
    jobs, rects = [], []
    for c in A['cells']:
        name, i, x, y = c[:4]; w, h = (c[4], c[5]) if len(c) > 4 else (1, 1)
        px = (int(x * cw), int(y * ch), int(w * cw), int(h * ch)); rects.append(px); jobs.append((name, i, px[2], px[3]) + ((2,) if A.get('v2') else ()))
    from multiprocessing import Pool
    with Pool(4) as p: res = p.map(_cell, jobs)
    alb = np.zeros((N, N, 3), np.float32); al = np.zeros((N, N), np.float32); nn = np.zeros((N, N, 3), np.float32)
    cells = {}
    for (name, i, w, h, *_), (x, y, _, _), b in zip(jobs, rects, res):
        a = b['alpha'].copy(); a[:2] = a[-2:] = 0; a[:, :2] = a[:, -2:] = 0
        m = a > 0.3
        alb[y:y + h, x:x + w] = dilate(b['albedo'], m)
        al[y:y + h, x:x + w] = a
        nn[y:y + h, x:x + w] = dilate(np.dstack([b['normal'] * 0.5 + 0.5, b['trans']]), m)
        avg = b['albedo'][m].mean(0)
        # tight outline in cell space for trimmed cards
        cells.setdefault(name, []).append(dict(rect=[x / N, y / N, (x + w) / N, (y + h) / N], aspect=w / h, avg=[round(float(v), 4) for v in avg], cover=round(float(a.mean()), 3), hull=hull(a)))
    fa, fn = f'tex/{atlas}_a.webp', f'tex/{atlas}_n.webp'
    # keep colour under transparent texels
    nb = save(out_path(fa, root), np.dstack([lin_to_srgb(alb), al]), 88)
    nb += save(out_path(fn, root), resize(nn, N // 2), 85)
    if preview:
        os.makedirs(preview, exist_ok=True)
        save(os.path.join(preview, atlas + '.jpg'), lin_to_srgb(alb * 2.2) * al[..., None] + np.array([0.35, 0.4, 0.5]) * (1 - al[..., None]))
    table = SRC
    if A.get('v2'):
        from . import sprays
        table = {k: [v] for k, v in sprays.SOURCES.items()}
    srcs = sorted({s for c in A['cells'] for s in table.get(c[0].removesuffix('_b'), [])})
    meta = dict(id=atlas, kind='atlas', theme=A['theme'], res=N, bytes=nb, files=[fa, fn], cells=cells, credits=[sources.credit(s) for s in srcs])
    json.dump(meta, open(out_path(f'tex/{atlas}.json', root), 'w'))
    return meta


def hull(a, rows=4):
    """Per-row horizontal extent [l, r] in 0..1 from bottom to top, for trimming cards."""
    H, W = a.shape; out = []
    for k in range(rows + 1):
        y0 = int(H * (1 - min(1, (k + 0.5) / rows))); y1 = int(H * (1 - max(0, (k - 0.5) / rows)))
        cols = np.nonzero((a[y0:max(y1, y0 + 1)] > 0.3).any(0))[0]
        out.append([round(max(0, cols[0] / W - 0.02), 3), round(min(1, cols[-1] / W + 0.02), 3)] if len(cols) else [0.45, 0.55])
    return out


def load_atlas(atlas, root=None):
    root = root or OUT
    meta = json.load(open(os.path.join(root, f'tex/{atlas}.json')))
    return meta


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--preview'); ap.add_argument('--cell', nargs='*')
    a = ap.parse_args()
    if a.cell:
        from multiprocessing import Pool
        os.environ['REBAKE'] = '1'
        with Pool(4) as p: res = p.map(_cell, [(c, 0, 512, 512) for c in a.cell])
        ims = [lin_to_srgb(b['albedo'] * 2.2) * b['alpha'][..., None] + np.array([0.35, 0.4, 0.5]) * (1 - b['alpha'][..., None]) for b in res]
        while len(ims) % 4: ims.append(np.zeros_like(ims[0]))
        save(a.preview or '/tmp/cells.jpg', np.vstack([np.hstack(ims[i:i + 4]) for i in range(0, len(ims), 4)]))
    else:
        for i in a.ids or ATLASES: m = build(i, preview=a.preview); print(i, m['bytes'] // 1024, 'KB')
