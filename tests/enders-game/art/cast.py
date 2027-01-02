"""Builds the human cast in Blender from MakeHuman CC0 bodies, clothes and hair,
adds modelled accessories, bakes occlusion and packs one skinned mesh per person.

  blender -b --python cast.py -- [names...] [--preview]
"""
import os, sys, glob, re, json, gzip, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import bpy, bmesh
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage, sparse
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
import fast_simplification
from mh import DATA, SYS, SRC, read_proxy, fit_proxy
from body import Body, NB, tris, normals, smooth, adjacency
from rig import BONES, PARENT, BI, norm
from pack import Pack, OUT, WORK, save_img, args
import geo
from geo import hexc

B = Body()
BT = tris(B.quads); BTUV = tris(B.quv)
KIND = dict(skin=0, cloth=1, hair=2, eye=3, gloss=4, glow=5, knit=6, metal=7, satin=8, card=9, lens=10, dye=15, trim=16, suit=17, plate=18, lamp=19)


def side(*n): return [x + s for x in n for s in 'LR']
def gw(*names): return sum(B.W[:, BI[n]] for n in names)
HANDS = side('hand', 'thumb', 'thumb2', 'index', 'index2', 'fingers', 'fingers2')
ARMS = side('upperArm', 'foreArm')
LEGS = side('thigh', 'shin')
FEET = side('foot', 'toe')
TORSO = ['hips', 'spine', 'chest', 'upperChest', 'shoulderL', 'shoulderR']


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def macro(sex='female', ages=None, race=(1, 0, 0), weight=0.0, muscle=0.0):
    ages = ages or {'young': 1.0}; s = {}; M = 'macrodetails/'
    wt = 'maxweight' if weight > 0 else 'minweight'; mu = 'maxmuscle' if muscle > 0 else 'minmuscle'
    a, b = abs(muscle), abs(weight)
    for age, k in ages.items():
        if k <= 0: continue
        for r, w in zip(('caucasian', 'asian', 'african'), race):
            if w > 0: s[f'{M}{r}-{sex}-{age}'] = w * k
        for m, w, q in ((mu, 'averageweight', a * (1 - b)), (mu, wt, a * b), ('averagemuscle', wt, (1 - a) * b), ('averagemuscle', 'averageweight', (1 - a) * (1 - b))):
            if q * k > 0.01: s[f'{M}universal-{sex}-{age}-{m}-{w}'] = q * k
    return s


def both(**kw):
    out = {}
    for k, v in kw.items():
        if k in ('browInnerUp', 'jawOpen', 'mouthClose', 'mouthPucker', 'mouthFunnel', 'cheekPuff', 'mouthShrugUpper', 'mouthShrugLower', 'mouthRollLower', 'mouthRollUpper'): out[k] = v
        else: out[k + 'Left'] = v; out[k + 'Right'] = v
    return out


EXPR = {
    'blink': both(eyeBlink=1.0),
    'talk': both(jawOpen=0.32, mouthLowerDown=0.25),
    'smile': both(mouthSmile=0.8, cheekSquint=0.4, eyeSquint=0.15),
    'worry': both(browInnerUp=1.0, mouthFrown=0.7, eyeWide=0.3),
    'frown': both(browDown=1.0, mouthFrown=0.5, eyeSquint=0.4),
}
EXPR_D = {k: B.b.shape(v) - B.b.v for k, v in EXPR.items()}


# ------------------------------------------------------------------ textures
_img = {}
def load(path, size=1024):
    k = (path, size)
    if k not in _img:
        im = Image.open(path).convert('RGBA')
        if im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
        _img[k] = np.asarray(im, np.float32) / 255
    return _img[k].copy()


def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


def tint(c, col, contrast=1.0, mask=None, keep=0.0):
    """Recolour keeping luminance detail."""
    L = lum(c[..., :3]); m = np.ones_like(L, bool) if mask is None else mask
    if not m.any(): return c
    mean = max(L[m].mean(), 0.03)
    d = np.clip(1 + (L / mean - 1) * contrast, 0.2, 2.2)
    col = np.asarray(col, float); col = (col * 0.85 + col.mean() * 0.15) * 0.85
    new = np.clip(col * d[..., None], 0, 1) * (1 - keep) + c[..., :3] * keep
    out = c.copy(); out[m, :3] = new[m]; return out


def dilate(img, cov):
    _, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True)
    return img[iy, ix]


def uvmask(uv, t, size):
    im = Image.new('L', (size, size)); d = ImageDraw.Draw(im)
    P = np.stack([uv[:, 0] * size, (1 - uv[:, 1]) * size], 1)
    for tri in P[t]: d.polygon([tuple(p) for p in tri], fill=255)
    return np.asarray(im) > 0


def raster(uv, t, vals, size):
    """Rasterise per-vertex values into uv space."""
    vals = np.asarray(vals, np.float32)
    if vals.ndim == 1: vals = vals[:, None]
    img = np.zeros((size, size, vals.shape[1]), np.float32); cov = np.zeros((size, size), bool)
    P = np.stack([uv[:, 0] * size, (1 - uv[:, 1]) * size], 1)
    for tri in t:
        a, b, c = P[tri]
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, size - 1)
        if x1 < x0 or y1 < y0: continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
        w2 = 1 - w0 - w1; m = (w0 >= -0.05) & (w1 >= -0.05) & (w2 >= -0.05)
        if not m.any(): continue
        w = np.stack([w0[m], w1[m], w2[m]], 1)
        yy, xx = ys[m].astype(int), xs[m].astype(int); img[yy, xx] = w @ vals[tri]; cov[yy, xx] = True
    return img, cov


def find(name):
    for pat in (f'{SYS}/*/{name}/*.mhclo', f'{SRC}/*/*/{name}/*.mhclo'):
        g = glob.glob(pat)
        if g: return g[0]
    raise FileNotFoundError(name)


_proxy = {}
def proxy(name):
    if name in _proxy: return _proxy[name]
    path = find(name); p = read_proxy(path); d = os.path.dirname(path)
    txt = open(path, errors='ignore').read()
    dele = set()
    if 'delete_verts' in txt:
        toks = txt.split('delete_verts')[1].split(); i = 0
        while i < len(toks):
            if i + 2 < len(toks) and toks[i + 1] == '-': dele.update(range(int(toks[i]), int(toks[i + 2]) + 1)); i += 3
            else:
                if toks[i].isdigit(): dele.add(int(toks[i]))
                i += 1
    p['delete'] = np.array(sorted(dele), int)
    m = re.search(r'^material\s+(.+?)\s*$', txt, re.M)
    mp = os.path.join(d, m.group(1)) if m else (glob.glob(d + '/*.mhmat') or [None])[0]
    p['tex'] = {}
    if mp and os.path.exists(mp):
        for k, v in re.findall(r'^(\w+Texture)\s+(.+?)\s*$', open(mp, errors='ignore').read(), re.M):
            f = os.path.join(os.path.dirname(mp), v)
            if os.path.exists(f): p['tex'][k] = f
    _, vt, faces, _ = p['obj']
    T, U = [], []
    for f in faces:
        for k in range(1, len(f) - 1):
            T.append([f[0][0], f[k][0], f[k + 1][0]]); U.append([f[0][1], f[k][1], f[k + 1][1]])
    p['T'] = np.array(T); p['U'] = np.array(U); p['vt'] = vt
    _proxy[name] = p
    return p


def split(T, U, vt):
    key = T.astype(np.int64) * 1000000 + U
    uk, inv = np.unique(key.ravel(), return_inverse=True)
    return (uk // 1000000).astype(int), vt[uk % 1000000].copy(), inv.reshape(-1, 3)


def decimate(v, t, target):
    """Simplify and snap back onto original vertices; returns new triangles over v."""
    if len(t) <= target: return t
    sv, st = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), 1 - target / len(t))
    used = np.unique(t); _, m = cKDTree(v[used]).query(sv); st = used[m][st]
    return st[(st[:, 0] != st[:, 1]) & (st[:, 1] != st[:, 2]) & (st[:, 0] != st[:, 2])]


def remap_uv(T, U, vt, st):
    opts = {}
    for tri, u in zip(T, U):
        for a, b in zip(tri, u): opts.setdefault(a, set()).add(b)
    opts = {a: list(b) for a, b in opts.items()}
    out = np.zeros_like(st)
    for i, tri in enumerate(st):
        c = [opts[a] for a in tri]
        if all(len(o) == 1 for o in c): out[i] = [o[0] for o in c]; continue
        best, bd = None, 1e9
        for a0 in min(c, key=len):
            pick = [min(o, key=lambda r: abs(vt[r][0] - vt[a0][0]) + abs(vt[r][1] - vt[a0][1])) for o in c]
            d = np.ptp(vt[pick], 0).sum()
            if d < bd: bd, best = d, pick
        out[i] = best
    return out


def reduce(p, budget, protect=None):
    if len(p.t) <= budget * 1.15: return p
    v, t, uv, n = bl.simplify(p.v, p.t, p.uv, budget, protect)
    d, i = cKDTree(p.v).query(v, k=3); w = 1 / (d + 1e-4); w /= w.sum(1, keepdims=True)
    f = lambda a: (a[i] * w[..., None]).sum(1)
    p.W = f(p.W); p.n = norm(f(p.n))
    if p.E: p.E = {k: f(e) for k, e in p.E.items()}
    if p.col is not None: p.col = f(p.col)
    p.v, p.t, p.uv = v, t, uv
    return p


def opaque_points(p, n=80000, seed=4):
    """Points scattered over the visible part of an alpha-tested mesh."""
    rng = np.random.default_rng(seed); A = p.v[p.t]
    area = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1)
    i = rng.choice(len(A), n, p=area / area.sum()); r = rng.random((n, 2)); r[r.sum(1) > 1] = 1 - r[r.sum(1) > 1]
    w = np.stack([1 - r.sum(1), r[:, 0], r[:, 1]], 1)[..., None]
    uv = (p.uv[p.t[i]] * w).sum(1); H = p.tex.shape[0]
    a = p.tex[np.clip(((1 - uv[:, 1]) * H).astype(int), 0, H - 1), np.clip((uv[:, 0] * H).astype(int), 0, H - 1), 3]
    return (A[i] * w).sum(1)[a > 0.4]


def around(c, q):
    """Elevation and azimuth cells around a point, and the distance from it."""
    d = q - c; r = np.linalg.norm(d, axis=-1) + 1e-9
    az = (np.arctan2(d[..., 0], d[..., 2]) / (2 * np.pi) + 0.5) * 256
    el = (np.arcsin(np.clip(d[..., 1] / r, -1, 1)) / np.pi + 0.5) * 128
    return np.clip(el.astype(int), 0, 127), az.astype(int) % 256, r


def cover(c, hairs):
    """Where hair really covers a head centred at c: coverage per cell and the nearest hair's distance."""
    el, az, r = around(c, np.concatenate([opaque_points(p) for p in hairs]))
    cnt = np.zeros((128, 256)); np.add.at(cnt, (el, az), 1)
    near = np.full((128, 256), 9.0); np.minimum.at(near, (el, az), r)
    near = ndimage.minimum_filter(near, 5, mode=('nearest', 'wrap'))
    return ndimage.gaussian_filter((cnt > 0).astype(float), 1.5, mode=('nearest', 'wrap')), near


# ------------------------------------------------------------------ fabric swatches
def swatch(kind, col, col2=None, size=256, seed=0):
    rng = np.random.default_rng(seed); y, x = np.mgrid[0:size, 0:size] / size
    col = np.asarray(col, float); col2 = col * 0.6 if col2 is None else np.asarray(col2, float)
    nz = ndimage.gaussian_filter(rng.random((size, size)), 1.0, mode='wrap'); nz = (nz - nz.mean()) / nz.std()
    big = ndimage.gaussian_filter(rng.random((size, size)), size / 10, mode='wrap'); big = (big - big.mean()) / (big.std() + 1e-9)
    img = np.ones((size, size, 3)) * col
    mix = lambda m: col * (1 - m[..., None]) + col2 * m[..., None]
    if kind == 'plaid':
        a = ((x * 4) % 1 < 0.3) * 0.5 + ((y * 4) % 1 < 0.3) * 0.5; img = mix(a)
        img *= (1 - 0.25 * (((x * 4 + .5) % 1 < 0.05) | ((y * 4 + .5) % 1 < 0.05)))[..., None]
    elif kind == 'stripe': img = mix(sstep(0.45, 0.55, np.abs((y * 8) % 1 - 0.5) * 2))
    elif kind == 'vstripe': img = mix(sstep(0.45, 0.55, np.abs((x * 12) % 1 - 0.5) * 2))
    elif kind == 'dots':
        cx, cy = (x * 8 + (np.floor(y * 8) % 2) * 0.5) % 1 - .5, (y * 8) % 1 - .5; img = mix(sstep(0.24, 0.18, np.hypot(cx, cy)))
    elif kind == 'floral':
        cx, cy = (x * 5 + (np.floor(y * 5) % 2) * 0.5) % 1 - .5, (y * 5) % 1 - .5
        r = np.hypot(cx, cy); a = np.arctan2(cy, cx); img = mix(sstep(0.02, -0.02, r - (0.26 + 0.1 * np.cos(a * 5))))
        img = img * (1 - sstep(0.1, 0.07, r)[..., None]) + np.array([0.95, 0.8, 0.3]) * sstep(0.1, 0.07, r)[..., None]
    elif kind == 'paisley':
        w = np.sin(x * 25 + 3 * np.sin(y * 12)) * np.sin(y * 19 + 2 * np.sin(x * 15)); img = mix(sstep(-0.1, 0.2, w))
    elif kind == 'check': img = mix((((x * 16).astype(int) + (y * 16).astype(int)) % 2).astype(float))
    elif kind == 'knit': img = img * (0.85 + 0.15 * np.sin(x * 2 * np.pi * 32) + 0.06 * np.sin(y * 2 * np.pi * 48 + x * 100))[..., None]
    elif kind == 'cord': img = img * (0.82 + 0.18 * np.sin(x * 2 * np.pi * 48))[..., None]
    elif kind == 'tweed':
        img = mix(np.clip(0.3 + nz * 0.25, 0, 1)) * (0.9 + 0.1 * np.sin((x + y) * 2 * np.pi * 40))[..., None]
    elif kind == 'hair':
        s = ndimage.gaussian_filter(rng.random((size, size)), (24, 0.8), mode='wrap'); s = (s - s.mean()) / s.std()
        img = mix(np.clip(0.5 + s * 0.25, 0, 1))
    elif kind == 'strands':
        s = ndimage.gaussian_filter(rng.random((size, size)), (30, 1.0), mode='wrap'); s = (s - s.mean()) / s.std()
        img = mix(np.clip(0.5 + s * 0.35, 0, 1))
        edge = ndimage.gaussian_filter1d(rng.random(size), 2); edge = (edge - edge.min()) / np.ptp(edge)
        alpha = (y < 0.55 + 0.45 * edge[None]).astype(float)
        return np.concatenate([np.clip(img, 0, 1), alpha[..., None]], -1)
    img = img * (1 + 0.04 * nz + 0.05 * big)[..., None]
    return np.concatenate([np.clip(img, 0, 1), np.ones((size, size, 1))], -1)


# ------------------------------------------------------------------ person
class Part:
    def __init__(s, name, v, t, uv, W, tex, kind='cloth', px=256, n=None, E=None, col=None, occl=True):
        s.name, s.v, s.t, s.uv, s.W, s.tex, s.kind, s.px, s.E, s.col, s.occl = name, np.asarray(v, float), np.asarray(t), np.asarray(uv, float), W, tex, kind, px, E, col, occl
        s.n = geo.seam_normals(s.v, s.t) if n is None else n


class Person:
    def __init__(s, name, shape, height, skin, hero=True, expr=True):
        s.name, s.hero, s.h = name, hero, height
        P = B.posed({k: w for k, w in shape.items() if w}, height)
        s.P, s.raw, s.J, s.k = P, P['raw'], P['J'], P['k']
        s.v = P['v'].copy(); s.u = height / 1.7
        s.parts = []; s.hidden = np.zeros(len(s.v), bool); s.skin = skin; s.expr = expr
        s.E = {k: d * s.k for k, d in EXPR_D.items()} if expr else {}
        g = lambda n: P['f'](B.b.joint(s.raw, n))
        el = P['f'](s.raw[B.b.groups['helper-l-eye']]); er = P['f'](s.raw[B.b.groups['helper-r-eye']])
        s.eyeL, s.eyeR, s.eyeRad = el.mean(0), er.mean(0), np.ptp(el[:, 1]) / 2
        s.mouth = g('joint-mouth'); s.top = s.v[:NB, 1].max()
        hv = s.v[:NB][gw('head')[:NB] > 0.6]
        s.headc = np.array([0, s.eyeL[1] + 0.01 * s.u, (hv[:, 2].min() + hv[:, 2].max()) / 2 - 0.005])
        band = hv[np.abs(hv[:, 1] - (s.eyeL[1] + 0.05 * (s.top - s.eyeL[1]) / 0.12)) < 0.01]
        s.headr = np.array([np.abs(band[:, 0]).max(), s.top - s.headc[1], np.ptp(band[:, 2]) / 2])
        s.headc[2] = (band[:, 2].min() + band[:, 2].max()) / 2
        s.hs = s.headr[0] / 0.075  # head scale
        s.paint = []
        s.marks = {}

    def rigid(s, n, bone):
        W = np.zeros((n, len(BONES))); W[:, BI[bone]] = 1; return W

    def near_w(s, v, allow=None, k=6):
        idx = np.where(B.has_w)[0]
        idx = idx[(idx < NB) | np.isin(idx, B.b.groups['helper-tights'])]
        if allow is not None: idx = idx[gw(*allow)[idx] > 0.5]
        d, i = cKDTree(s.v[idx]).query(v, k=k); w = 1 / (d + 0.01)
        return (B.W[idx[i]] * w[..., None]).sum(1) / w.sum(1)[:, None]

    def add(s, name, g, tex, bone=None, kind='cloth', px=128, W=None, allow=None, occl=True, col=None, outward=None):
        v, t, uv = g
        if outward is not None: t = geo.outward(v, t, outward)
        if isinstance(tex, str): tex = swatch('plain', hexc(tex), size=64); px = 32
        if W is None: W = s.rigid(len(v), bone) if bone else s.near_w(v, allow)
        p = Part(name, v, t, uv, W, tex, kind, px, col=col, occl=occl); s.parts.append(p); return p

    # ---- MakeHuman proxy
    def wear(s, name, col=None, top=None, bottom=None, kind='cloth', px=None, budget=None, contrast=1.0, keep=0.0, recolor=None, inflate=0.0, cut=None, hide=True, tex=None, warp=None, alpha=1.0, hair=False, W=None, expr=False, scale=None):
        p = proxy(name); raw = fit_proxy(p, s.raw)
        Wp = (B.W[p['refs']] * p['w'][..., None]).sum(1); Wp = np.maximum(Wp, 0); Wp /= np.maximum(Wp.sum(1, keepdims=True), 1e-9)
        if hair:
            # hair hangs from the head, blending to the chest for long styles
            Wp = s.rigid(len(raw), 'head')
        v = s.P['f'](B.apply(raw, s.P['xf'], Wp))
        T, U = p['T'], p['U']
        if hair:
            low = sstep(s.J['head'][1], s.J['neck'][1] - 0.12 * s.u, v[:, 1])
            Wp = Wp * (1 - low[:, None]); Wp[:, BI['upperChest']] += low
        if W is not None: Wp = W(v, Wp)
        if cut is not None:
            keep_t = cut(v[T].mean(1)); T, U = T[keep_t], U[keep_t]
        if warp is not None: v = warp(v)
        n = normals(v, p['T'])
        if inflate: v = v + n * inflate * s.u
        if hide and len(p['delete']):
            d = p['delete']
            if cut is not None: d = d[cut(s.v[d])]
            s.hidden[d] = True
        px = px or (512 if s.hero else 256)
        if tex is None:
            img = load(p['tex']['diffuseTexture'], 1024 if px > 256 else 512)
            if 'aomapTexture' in p['tex']: img[..., :3] *= 0.45 + 0.55 * load(p['tex']['aomapTexture'], img.shape[0])[..., :1]
        else: img = tex.copy()
        if not (hair or kind == 'card'): img[..., 3] = 1
        else: img[..., 3] = np.clip(img[..., 3] * alpha, 0, 1)
        size = img.shape[0]
        if top is not None or bottom is not None:
            # each panel of cloth in the texture belongs to the top or the bottom
            nv = len(p['vt']); A = sparse.coo_matrix((np.ones(U.size), (U.ravel(), np.roll(U, 1, 1).ravel())), shape=(nv, nv))
            _, lab = connected_components(A, directed=False)
            tl = lab[U[:, 0]]; istop = np.zeros(len(T), bool)
            for l in np.unique(tl):
                m = tl == l; cy = v[T[m]].mean((0, 1))[1]; istop[m] = cy > s.J['hips'][1] + 0.02 * s.u
            mt = uvmask(p['vt'], U[istop], size); mb = uvmask(p['vt'], U[~istop], size)
            cov = mt | mb; lab_img = dilate(mt.astype(np.uint8), cov) > 0
            if top is not None: img = tint(img, hexc(top), contrast, lab_img, keep)
            if bottom is not None: img = tint(img, hexc(bottom), contrast, ~lab_img, keep)
        if col is not None: img = tint(img, hexc(col), contrast, img[..., 3] > 0.3, keep)
        if recolor is not None: img = recolor(img)
        if hair or kind == 'card':
            cov = img[..., 3] > 0.25
            if cov.any() and not cov.all(): img[..., :3] = dilate(img[..., :3], cov)
        budget = budget or (3000 if s.hero else 1800)
        src, uv, rt = split(T, U, p['vt'])
        E = {k: (d[p['refs']] * p['w'][..., None]).sum(1)[src] for k, d in s.E.items()} if expr else None
        part = reduce(Part(name, v[src], rt, uv, Wp[src], img, 'hair' if hair else kind, px, n=n[src], E=E, occl=not (hair or kind == 'card')), budget)
        s.parts.append(part); return part

    # ---- garments grown from the body helpers
    def shell(s, name, region, tex, off=0.012, group='helper-tights', kind='cloth', px=256, loose=6, scale=3.0, flare=None, hide=True, col=None, drape=0.0):
        idx = B.b.groups[group] if group != 'body' else np.arange(NB)
        faces = np.array([[c[0] for c in f] for f in B.b.faces_of(group)])
        T = tris(faces); keep = region(s.v[T].mean(1), T)
        T = T[keep]; used, inv = np.unique(T, return_inverse=True); t = inv.reshape(-1, 3)
        v = s.v[used].copy(); A = adjacency(t, len(v))
        n = normals(v, t)
        o = off(v) if callable(off) else np.full(len(v), off * s.u)
        w = v + n * o[:, None]
        w = smooth(w, A, loose, 0.5)
        if drape:
            # cloth falls from the chest instead of hugging the waist
            tor = (gw(*TORSO)[used] > 0.6)
            cz = s.J['chest'][2]; ang = np.arctan2(w[:, 0], w[:, 2] - cz); rad = np.hypot(w[:, 0], w[:, 2] - cz)
            bins = ((ang + np.pi) / (2 * np.pi) * 24).astype(int) % 24
            for b in range(24):
                ii = np.where(tor & (bins == b))[0]; ii = ii[np.argsort(-w[ii, 1])]; mx = 0
                for q in ii:
                    if w[q, 1] > s.J['upperChest'][1]: continue
                    mx = max(mx * 0.995, rad[q]); r2 = rad[q] + (mx - rad[q]) * drape
                    w[q, 0] = np.sin(ang[q]) * r2; w[q, 2] = cz + np.cos(ang[q]) * r2
            w = smooth(w, A, 6, 0.5)
        if flare is not None: w = flare(w)
        if off != 0 and not callable(off) and off > 0.008:
            w = w + n * (geo.noise3(w * [14, 30, 14], len(s.parts)) * 0.004 * s.u)[:, None]
        # never sink into the body
        d = ((w - v) * n).sum(1); w += n * np.maximum(o * 0.6 - d, 0)[:, None]
        w = smooth(w, A, 2, 0.4)
        if hide:
            dist, _ = cKDTree(v).query(s.v[:NB])
            # hide body under the shell except near its rim
            e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); ue, cnt = np.unique(e, axis=0, return_counts=True)
            rim = np.unique(ue[cnt == 1]); rd, _ = cKDTree(v[rim]).query(s.v[:NB]) if len(rim) else (np.full(NB, 9), 0)
            s.hidden[:NB] |= (dist < 0.03 * s.u) & (rd > 0.07 * s.u) & (gw('head', 'neck')[:NB] < 0.05) & (s.v[:NB, 1] < s.J['neck'][1] - 0.08 * s.u)
        W = B.W[used].copy()
        return s.clothe(name, w, t, W, tex, kind, px, scale, col)

    def clothe(s, name, v, t, W, tex, kind='cloth', px=256, scale=3.0, col=None, E=None):
        """Garment with per-vertex colour and a tiled fabric detail resolved in the shader."""
        if isinstance(tex, str): tex = hexc(tex)
        if callable(tex): c = tex(v)
        else: c = np.tile(np.asarray(tex, float)[:3], (len(v), 1))
        sw = np.ones((8, 8, 4))
        p = Part(name, v, t, np.full((len(v), 2), 0.5), W, sw, kind, 8, col=c, E=E); p.woven = True; s.parts.append(p); return p

    def skirt(s, name, tex, length=1.0, flare=0.0, folds=10, amp=0.012, off=0.015, kind='cloth', top=0.0, seg=40, rows=14, stiff=0.5, open_front=0.0):
        """A skirt or coat tail hung from the waist, measured from the body."""
        J = s.J; y0 = J['spine'][1] + (top + 0.03) * s.u; y1 = y0 + (J['footL'][1] + 0.02 - y0) * length
        for q in s.parts:  # tuck in whatever hangs beneath it
            if getattr(q, 'woven', False) and q.v[:, 1].max() > y0 + 0.1 and not open_front:
                c = q.v[q.t].mean(1); q.t = q.t[~((c[:, 1] < y0 - 0.06 * s.u) & (np.abs(c[:, 0]) < J['upperArmL'][0] + 0.08 * s.u))]
        body = s.v[B.b.groups['helper-tights']]; body = body[gw(*ARMS, *HANDS)[B.b.groups['helper-tights']] < 0.3]
        a = np.linspace(open_front, 2 * np.pi - open_front, seg + 1)
        ys = np.linspace(y0, y1, rows)
        cz = J['hips'][2]
        R = np.zeros((seg + 1, rows))
        ang = np.arctan2(body[:, 0], body[:, 2] - cz) % (2 * np.pi); rad = np.hypot(body[:, 0], body[:, 2] - cz)
        prev = np.zeros(seg + 1)
        for j, y in enumerate(ys):
            m = np.abs(body[:, 1] - y) < 0.03 * s.u
            r = np.zeros(seg + 1)
            if m.any():
                for i, aa in enumerate(a):
                    da = np.abs((ang[m] - aa + np.pi) % (2 * np.pi) - np.pi); q = rad[m][da < 0.35]
                    r[i] = q.max() if len(q) else 0
            f = j / (rows - 1)
            r = np.maximum(r + off * s.u, prev * 0.995 + flare * s.u / rows)
            if j == 0: r = r - off * s.u * 1.2
            elif j == 1: r = r - off * s.u * 0.4
            R[:, j] = r; prev = r
        R = ndimage.gaussian_filter1d(R, 1.5, axis=0, mode='wrap' if not open_front else 'nearest')
        f = np.linspace(0, 1, rows)[None]
        R = R + amp * s.u * f ** 1.2 * np.sin(a[:, None] * folds + 0.7) * (1 + 0.5 * np.sin(a[:, None] * 3))
        P = np.stack([np.sin(a)[:, None] * R, np.broadcast_to(ys, R.shape), cz + np.cos(a)[:, None] * R], -1)
        v, t, uv = geo.grid(P, flip=True)
        # weights: hips at the top, shared between the legs lower down
        ff = np.clip((y0 - v[:, 1]) / max(y0 - y1, 1e-3), 0, 1)
        W = np.zeros((len(v), len(BONES)))
        legk = sstep(0.0, 0.5, ff) * (1 - stiff * 0.5)
        left = sstep(-0.12 * s.u, 0.12 * s.u, v[:, 0])
        low = sstep(J['shinL'][1] + 0.1, J['shinL'][1] - 0.15, v[:, 1]) * 0.5
        W[:, BI['hips']] = 1 - legk
        W[:, BI['thighL']] = legk * left * (1 - low); W[:, BI['thighR']] = legk * (1 - left) * (1 - low)
        W[:, BI['shinL']] = legk * left * low; W[:, BI['shinR']] = legk * (1 - left) * low
        if isinstance(tex, np.ndarray) and tex.ndim == 3:
            return s.add(name, (v, t, uv), tex, W=W, kind=kind, px=256)
        return s.clothe(name, v, t, W, tex, kind)

    # ---- accessories
    def glasses(s, col='#2a1c14', r=0.024, thick=0.0022, shape=2.0, aspect=0.8, kind='gloss'):
        k = s.hs; parts = []; zf = max(s.eyeL[2] + s.eyeRad + 0.012 * k, 0)
        # sit just in front of the brow
        face = s.v[:NB]; m = (np.abs(face[:, 0] - s.eyeL[0]) < 0.02 * k) & (np.abs(face[:, 1] - s.eyeL[1]) < 0.025 * k)
        zf = max(zf, face[m][:, 2].max() + 0.004 * k)
        R = r * k
        for sg, e in ((1, s.eyeL), (-1, s.eyeR)):
            a = np.linspace(0, 2 * np.pi, 28, endpoint=False); c, sn = np.cos(a), np.sin(a)
            x = np.sign(c) * np.abs(c) ** (2 / shape) * R; y = np.sign(sn) * np.abs(sn) ** (2 / shape) * R * aspect
            cx = e[0] + sg * 0.002 * k
            ring = np.stack([cx + x, e[1] + y - 0.002 * k, zf - 0.006 * k * np.maximum(0, sg * x / R)], 1)
            parts.append(geo.tube(ring, thick * k, 6, closed=True, up=(0, 0, 1)))
            ear = np.array([sg * (s.headr[0] + 0.004 * k), e[1] + 0.004 * k, s.headc[2] - 0.01 * k])
            parts.append(geo.tube(geo.spline([[cx + sg * R, e[1] + 0.004 * k, zf - 0.006 * k], [sg * (s.headr[0] * 0.93), e[1] + 0.008 * k, zf - 0.03 * k], ear, ear + [0, -0.02 * k, -0.02 * k]], 10), thick * k * 0.8, 5))
        xi = s.eyeL[0] + 0.002 * k - R
        parts.append(geo.tube(geo.spline([[-xi, s.eyeL[1] + 0.003 * k, zf], [0, s.eyeL[1] + 0.008 * k, zf + 0.004 * k], [xi, s.eyeL[1] + 0.003 * k, zf]], 6), thick * k, 5))
        s.marks['glasses'] = [0, float(s.eyeL[1]), float(zf)]
        return s.add('glasses', geo.merge(parts), col, bone='head', kind=kind, occl=False)

    def lenses(s, r=0.03, col='#dfe8f0', kind='glow'):
        k = s.hs; zf = s.marks['glasses'][2]; ps = []
        for sg, e in ((1, s.eyeL), (-1, s.eyeR)): ps.append(geo.ellipsoid([e[0] + sg * 0.002 * k, e[1] - 0.002 * k, zf], [r * k, r * k, 0.006 * k], 16, 6))
        return s.add('lenses', geo.merge(ps), col, bone='head', kind=kind, occl=False)

    def hat(s, profile, col, lift=0.0, tilt=0.0, tex=None, kind='cloth', mod=None, sz=1.15):
        """profile in units of head radius, y measured from the brow line."""
        r = s.headr[0]; base = np.array([0, s.eyeL[1] + (0.045 + lift) * s.hs, s.headc[2]])
        v, t, uv = geo.lathe([(a * r, b * r) for a, b in profile], 32, sz=sz, mod=mod)
        c, sn = math.cos(tilt), math.sin(tilt)
        v = v @ np.array([[1, 0, 0], [0, c, -sn], [0, sn, c]]).T + base
        return s.add('hat', (v, t, uv), tex if tex is not None else col, bone='head', kind=kind, px=128)

    def scarf(s, tex, y=0.0, r=0.085, thick=0.03, tails=True, tilt=0.15, name='scarf', flat=0.7):
        u = s.u; c = s.J['neck'] + np.array([0, y * u - 0.01 * u, 0.01 * u])
        a = np.linspace(0, 2 * np.pi, 28, endpoint=False)
        ring = np.stack([np.sin(a) * r * u, -np.cos(a) * tilt * r * u * 2 + 0.006 * u * np.sin(a * 5), np.cos(a) * r * u * 1.05], 1) + c
        ps = [geo.tube(ring, thick * u * (1 + 0.15 * np.sin(a * 7)), 10, closed=True, flat=flat)]
        if tails:
            ch = s.v[B.b.groups['helper-tights']]
            def front(x, yy):
                m = (np.abs(ch[:, 0] - x) < 0.03) & (np.abs(ch[:, 1] - yy) < 0.03); return ch[m][:, 2].max() if m.any() else c[2] + 0.1
            for sg, L in ((1, 0.3), (-1, 0.22)):
                pts = [[sg * 0.02 * u, c[1] - 0.03 * u, c[2] + r * u]]
                for f in (0.3, 0.6, 1.0):
                    yy = c[1] - L * u * f; x = sg * (0.04 + 0.03 * f) * u; pts.append([x, yy, front(x, yy) + 0.05 * u])
                ps.append(geo.tube(geo.spline(pts, 10), 0.035 * u, 8, caps=True, up=(0, 0, 1), flat=0.25))
        g = geo.merge(ps)
        W = np.zeros((len(g[0]), len(BONES))); W[:, BI['upperChest']] = 0.75; W[:, BI['neck']] = 0.25
        low = sstep(s.J['upperChest'][1], s.J['chest'][1], g[0][:, 1]); W *= (1 - low)[:, None]; W[:, BI['chest']] += low
        return s.add(name, g, tex, W=W, px=128)

    def beard(s, col, col2, length=0.05):
        k = s.hs; v = s.v[:NB]; m0 = s.mouth
        face = (gw('head')[:NB] > 0.5)
        lips = B.b.groups['helper-upper-teeth']; lipz = s.v[lips][:, 2].max()
        my = s.v[lips][:, 1].min()
        def region(c, T):
            x, y, z = np.abs(c[:, 0]), c[:, 1] - my, c[:, 2] - s.headc[2]
            lim = -0.016 * k + sstep(0.035 * k, 0.07 * k, x) * 0.05 * k
            mouth = (x < 0.03 * k) & (y > -0.016 * k)
            inside = (x < 0.03 * k) & (np.abs(y) < 0.02 * k) & (c[:, 2] < lipz - 0.004 * k)
            return face[T].all(1) & (y < lim) & (z > 0.01 * k) & ~mouth & ~inside & (y > -0.075 * k)
        keep = region(v[BT].mean(1), BT); T = BT[keep]
        used, inv = np.unique(T, return_inverse=True); t = inv.reshape(-1, 3)
        n = normals(v, BT)[used]; p = v[used]
        drop = sstep(-0.01 * k, -0.05 * k, p[:, 1] - my) * sstep(0.03 * k, 0.08 * k, p[:, 2] - s.headc[2])
        A = adjacency(t, len(p))
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); ue, cnt = np.unique(e, axis=0, return_counts=True)
        inner = np.ones(len(p)); inner[np.unique(ue[cnt == 1])] = 0; inner = smooth(inner[:, None], A, 4)[:, 0]
        nz = geo.noise3(p * 50, 3)
        w = p + n * (0.0005 + (0.006 + 0.003 * nz) * k * inner)[:, None] + np.array([0, -1, 0.2]) * (drop * length * k * (0.5 + 0.5 * inner))[:, None]
        w = smooth(w, A, 4)
        tex = swatch('hair', hexc(col), hexc(col2), 128, 5)
        uv = np.stack([(np.arctan2(w[:, 0], w[:, 2] - s.headc[2]) / 3.2 + 0.5), (w[:, 1] - w[:, 1].min()) / np.ptp(w[:, 1])], 1)
        E = {kk: d[used] for kk, d in s.E.items()}
        part = Part('beard', w, t, uv, B.W[used], tex, 'hair', 128, E=E); s.parts.append(part); return part

    def bun(s, col, col2, at=(0, 1, -0.3), r=0.035):
        d = norm(np.array(at, float)); c = s.headc + d * s.headr * 1.02
        v, t, uv = geo.ellipsoid([0, 0, 0], [r * s.hs, r * s.hs * 0.8, r * s.hs], 14, 8)
        v = v * (1 + 0.08 * geo.noise3(v * 80, 2))[:, None] + c
        return s.add('bun', (v, t, uv), swatch('hair', hexc(col), hexc(col2), 128, 1), bone='head', kind='hair')

    def boots(s, col='#151515', top=0.6, kind='gloss'):
        J = s.J; ytop = J['footL'][1] + (J['shinL'][1] - J['footL'][1]) * top
        return s.shell('boots', lambda c, T: c[:, 1] < ytop, col, off=0.014, kind=kind, loose=10)

    # ---- face and skin
    def finish_skin(s, brow='eyebrow001', browcol='#3a2a20', eye='brown', scalp=None, eyetint=None, lash=True, fitted=False):
        R = 1024
        img = load(glob.glob(f'{SYS}/skins/{s.skin}/*.png')[0], R); img[..., 3] = 1
        hv = gw('head', 'neck')[:NB]
        ishead = (hv[BT] > 0.3).all(1)
        # position map for painting on the face
        src, uv, rt = split(BT[ishead], BTUV[ishead], B.b.vt)
        pm, cov = raster(uv, rt, s.v[src], R)
        pmd = dilate(pm, cov)
        for fn in s.paint: img = fn(s, img, pmd, cov)
        hairs = [p for p in s.parts if p.kind == 'hair' and p.name not in ('beard', 'bun')]
        if scalp is not None and hairs:
            sc = json.load(gzip.open(f'{DATA}/uv_layers/scalp_solid.json.gz'))
            im = Image.new('L', (R, R)); d = ImageDraw.Draw(im)
            for fi in sc: d.polygon([(B.b.vt[j][0] * R, (1 - B.b.vt[j][1]) * R) for _, j in B.b.faces[int(fi)]], fill=255)
            near = np.zeros(cov.shape)
            if fitted:  # only under the visible hair, so pale hair leaves no band across the forehead
                hc, hn = cover(s.headc, hairs); el, az, r = around(s.headc, pmd[cov])
                near[cov] = sstep(0.2, 0.8, hc[el, az]) * sstep(0.06 * s.hs, 0.035 * s.hs, hn[el, az] - r)
            else:
                hv_ = np.concatenate([p.v for p in hairs]); dist, _ = cKDTree(hv_).query(pmd[cov])
                near[cov] = sstep(0.03 * s.hs, 0.012 * s.hs, dist)
            m = ndimage.gaussian_filter((np.asarray(im, float) / 255) * near, 4)[..., None] * 0.85
            img[..., :3] = img[..., :3] * (1 - m) + hexc(scalp) * m
        # brows painted into the skin so they follow expressions
        if brow:
            p = proxy(brow); bv = s.P['f'](fit_proxy(p, s.raw)); a = load(p['tex']['diffuseTexture'], 512)[..., 3]
            k = s.hs; x0, x1, y0, y1 = -0.08 * k, 0.08 * k, s.eyeL[1] - 0.01 * k, s.eyeL[1] + 0.06 * k
            G = 512; acc = np.zeros((G // 2, G))
            bs, buv, bt = split(p['T'], p['U'], p['vt'])
            fuv = np.stack([(bv[bs, 0] - x0) / (x1 - x0), (bv[bs, 1] - y0) / (y1 - y0)], 1)
            m2, c2 = raster(fuv, bt, buv, G)
            val = a[np.clip(((1 - m2[..., 1]) * 512).astype(int), 0, 511), np.clip((m2[..., 0] * 512).astype(int), 0, 511)] * c2
            val = np.clip(ndimage.gaussian_filter(ndimage.maximum_filter(val, 5), 2.5) * 2.4, 0, 1)
            gx = (pmd[..., 0] - x0) / (x1 - x0) * G; gy = (1 - (pmd[..., 1] - y0) / (y1 - y0)) * G
            bm = ndimage.map_coordinates(val, [gy, gx], order=1, cval=0) * (pmd[..., 2] > s.eyeL[2] - 0.01 * k) * 0.85
            img[..., :3] = img[..., :3] * (1 - bm[..., None]) + hexc(browcol) * bm[..., None]
        collar0 = (s.v[:NB, 1] > s.J['neck'][1] - 0.16 * s.u) & (np.abs(s.v[:NB, 0]) < 0.1 * s.u)
        if any(p.name in ('female_elegantsuit01', 'male_casualsuit01', 'male_casualsuit03', 'toigo_female_suit') for p in s.parts): s.hidden[:NB] &= ~collar0
        # whatever the garment, a gap at the neckline shows skin
        s.hidden[:NB] &= ~((s.v[:NB, 1] > s.J['neck'][1] - 0.1 * s.u) & (np.abs(s.v[:NB, 0]) < 0.07 * s.u))
        vis = ~s.hidden[BT].all(1)
        # Only head, neck, hands and any deliberately bare skin survive; covered anatomy is never exported.
        collar = (s.v[:NB, 1] > s.J['neck'][1] - 0.16 * s.u) & (np.abs(s.v[:NB, 0]) < 0.1 * s.u)
        allowed = (gw('head', 'neck', *HANDS)[:NB] > 0.2) | collar | getattr(s, 'bare', np.zeros(NB, bool))
        vis &= allowed[BT].any(1)
        n = normals(s.v[:NB], BT)
        budget = getattr(s, 'face_budget', 3600 if s.hero else 1100)
        for sel, px in ((vis & ishead, 512 if s.hero else 256), (vis & ~ishead, 128)):
            T, U = BT[sel], BTUV[sel]
            if not len(T): continue
            b = budget if px > 128 else (900 if s.hero else 300)
            src, uv, rt = split(T, U, B.b.vt)
            E = {k: d[src] for k, d in s.E.items()}
            q = s.v[src]; c = (s.eyeL + s.eyeR) / 2 + [0, -0.03 * s.hs, 0.02 * s.hs]
            prot = np.clip(1.3 - np.linalg.norm((q - c) / (np.array([0.06, 0.07, 0.06]) * s.hs), axis=1), 0, 1) if px > 128 else None
            s.parts.insert(0, reduce(Part('skin', q, rt, uv, B.W[src], img, 'skin', px, n=n[src], E=E), b, prot))
        et = load(f'{SYS}/eyes/materials/{eye}_eye.png', 256); et[..., 3] = 1
        if eyetint is not None: et = eyetint(et)
        e = s.wear('low-poly', tex=et, kind='eye', px=128 if s.hero else 64, hide=False)
        e.occl = False
        if lash and s.hero:
            s.wear('eyelashes01', col='#1a1210', kind='card', px=64, hide=False, expr=True)

    # ---- pack
    def build(s, preview=False):
        parts = [p for p in s.parts if len(p.t)]
        # crop each part's texture to its used uv range
        tiles = []
        for p in parts:
            uv = np.clip(p.uv, 0, 1); H = p.tex.shape[0]
            lo, hi = uv.min(0), uv.max(0)
            if p.tex.shape[0] <= 8 or (hi - lo).max() > 0.9 or p.kind in ('hair', 'card') or p.name in ('hat', 'scarf', 'beard', 'bun') or getattr(p, 'nocrop', False):
                lo, hi = np.zeros(2), np.ones(2)
            x0, x1 = int(lo[0] * H), max(int(math.ceil(hi[0] * H)), int(lo[0] * H) + 2); y0, y1 = int((1 - hi[1]) * H), max(int(math.ceil((1 - lo[1]) * H)), int((1 - hi[1]) * H) + 2)
            x1, y1 = min(x1, H), min(y1, H); x0, y0 = min(x0, x1 - 2), min(y0, y1 - 2)
            crop = p.tex[y0:y1, x0:x1]
            p.uv2 = np.stack([(uv[:, 0] * H - x0) / (x1 - x0), ((1 - uv[:, 1]) * H - y0) / (y1 - y0)], 1)
            sc = p.px / max(crop.shape[:2]); tiles.append([crop, max(8, int(crop.shape[1] * sc)), max(8, int(crop.shape[0] * sc))])
        # shelf pack, shrinking until it fits
        A = getattr(s, 'atlas', 1024 if s.hero else 512); f = 1.3
        while True:
            order = sorted(range(len(tiles)), key=lambda i: -tiles[i][2]); x = y = rowh = 0; rect = {}; ok = True
            for i in order:
                w, h = max(8, int(tiles[i][1] * f)), max(8, int(tiles[i][2] * f))
                if x + w + 4 > A: x = 0; y += rowh; rowh = 0
                if y + h + 4 > A or w + 4 > A: ok = False; break
                rect[i] = (x + 2, y + 2, w, h); x += w + 4; rowh = max(rowh, h + 4)
            if ok: break
            f *= 0.93
        atlas = np.zeros((A, A, 4), np.float32); atlas[..., :3] = 0.5; atlas[..., 3] = 1
        for i, p in enumerate(parts):
            x, y, w, h = rect[i]
            im = np.asarray(Image.fromarray((np.clip(tiles[i][0], 0, 1) * 255).astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS), np.float32) / 255
            atlas[y - 2:y + h + 2, x - 2:x + w + 2] = np.pad(im, ((2, 2), (2, 2), (0, 0)), mode='edge')
            p.auv = np.stack([(x + p.uv2[:, 0] * w) / A, (y + p.uv2[:, 1] * h) / A], 1)
        # merge
        off = np.cumsum([0] + [len(p.v) for p in parts])
        V = np.concatenate([p.v for p in parts]); N = np.concatenate([p.n for p in parts]); UV = np.concatenate([p.auv for p in parts])
        T = np.concatenate([p.t + o for p, o in zip(parts, off)]); W = np.concatenate([p.W for p in parts])
        C = np.concatenate([p.col if p.col is not None else np.ones((len(p.v), 3)) for p in parts])
        K = np.concatenate([np.broadcast_to(np.asarray(getattr(p, 'kinds', KIND[p.kind])) + (32 if getattr(p, 'woven', False) and p.kind in ('cloth', 'knit', 'satin', 'dye', 'trim', 'suit') else 0), len(p.v)) for p in parts])  # +32: weave drawn by the shader
        occ_t = np.concatenate([p.t + o for p, o in zip(parts, off) if p.occl])
        # Blender: assemble the mesh and armature, trace occlusion
        bl.reset()
        ob = bl.mesh_obj(s.name, V, T, uv=np.stack([UV[:, 0], 1 - UV[:, 1]], 1), nrm=N)
        ao = bl.ao_rays(V, N, T, rays=20 if s.hero else 12, dist=0.18 * s.u, occluders=(V, occ_t), bias=0.003)
        ao = np.where(K == KIND['skin'], 0.4 + 0.6 * ao, 0.25 + 0.75 * ao); ao = np.where(K == KIND['eye'], 0.8 + 0.2 * ao, ao); ao = np.where((K == KIND['hair']) | (K == KIND['card']), 0.55 + 0.45 * ao, ao)
        ao = np.where(K == KIND['glow'], 1, ao)
        top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
        wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
        arm = bpy.data.armatures.new(s.name + '_rig'); ao_ob = bpy.data.objects.new(s.name + '_rig', arm); bpy.context.scene.collection.objects.link(ao_ob)
        bl.select(ao_ob); bpy.ops.object.mode_set(mode='EDIT')
        for b in BONES:
            eb = arm.edit_bones.new(b); eb.head = bl.B(*s.J[b]); eb.tail = eb.head + bl.Vector((0, 0, 0.05))
            if PARENT[b]: eb.parent = arm.edit_bones[PARENT[b]]
        bpy.ops.object.mode_set(mode='OBJECT')
        for i, b in enumerate(BONES):
            g = ob.vertex_groups.new(name=b)
            if preview:
                rows, cols = np.where((top == i) & (wq > 0))
                for r, c in zip(rows.tolist(), cols.tolist()): g.add([r], wq[r, c] / 255, 'REPLACE')
        ob.parent = ao_ob; mod = ob.modifiers.new('rig', 'ARMATURE'); mod.object = ao_ob

        os.makedirs(f'{OUT}/cast', exist_ok=True)
        save_img(atlas, f'cast/{s.name}.webp', q=80)
        pk = Pack(kind='char', bones=BONES, parents=[BI[PARENT[b]] if PARENT[b] else -1 for b in BONES], height=s.h,
                  eye=[round(float(x), 4) for x in (s.eyeL + s.eyeR) / 2], marks={k: [round(float(x), 4) for x in v] for k, v in s.marks.items()}, expr=[])
        pk.add('joints', np.array([s.J[b] for b in BONES]), 'f4')
        pk.quant('pos', V); pk.nrm('nrm', N); pk.add('uv', np.round(UV * 65535), 'u2')
        pk.add('si', top, 'u1'); pk.add('sw', wq, 'u1')
        pk.add('col', np.concatenate([np.round(np.clip(C, 0, 1) * 255), np.round(ao * 255)[:, None]], 1), 'u1'); pk.add('kind', K, 'u1')
        pk.idx('tri', T)
        if s.E:
            D = {k: np.concatenate([p.E[k] if p.E else np.zeros_like(p.v) for p in parts]) for k in s.E}
            mask = np.where(np.max([np.linalg.norm(d, axis=1) for d in D.values()], 0) > 1.5e-4)[0]
            pk.add('emask', mask, 'u2' if len(V) < 65535 else 'u4'); pk.meta['expr'] = list(D)
            for k, d in D.items(): pk.quant('e.' + k, d[mask], 1 / 400000)
        pk.save(f'cast/{s.name}.bin')
        print(s.name, len(V), 'verts', len(T), 'tris', flush=True)
        if preview:
            png = f'{WORK}/{s.name}.png'; save_img(atlas, png)
            ca = ob.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
            ca.data.foreach_set('color', np.concatenate([(C ** 2.2) * ao[:, None], np.ones((len(V), 1))], 1).astype(np.float32).ravel())
            m = bl.material('m_' + s.name, tex=png, alpha=True, rough=0.6); nt = m.node_tree
            tx = [n for n in nt.nodes if n.type == 'TEX_IMAGE'][0]; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'c'
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            nt.links.new(tx.outputs[0], mx.inputs[6]); nt.links.new(vc.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], nt.nodes['Principled BSDF'].inputs['Base Color'])
            ob.data.materials.append(m)
            # drop the arms for the preview
            for sd, sg in (('L', 1), ('R', -1)):
                pb = ao_ob.pose.bones['upperArm' + sd]; pb.rotation_mode = 'XYZ'
                M = pb.bone.matrix_local.to_3x3(); R = bl.Matrix.Rotation(math.radians(70 * sg), 3, 'Y')
                pb.rotation_euler = (M.inverted() @ R @ M).to_euler()
            h = s.h
            bl.preview(f'{WORK}/pv_{s.name}.png', (h * 0.5, h * 0.6, h * 1.9), (0, h * 0.52, 0), 50, (400, 600), 16)
            e = s.eyeL[1]
            bl.preview(f'{WORK}/pf_{s.name}.png', (0.25 * s.hs, e + 0.02, 0.75 * s.hs), (0, e - 0.02, 0), 70, (400, 400), 16)
