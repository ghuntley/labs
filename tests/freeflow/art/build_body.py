"""Builds the shared body kit (body.ffk) and skin textures from MakeHuman CC0 assets.

  FF_SRC=/path/to/sources python3 build_body.py OUT_DIR
Sources: github.com/makehumancommunity/mpfb2, makehuman_system_assets_cc0, skins02_cc0, faceunits01.
"""
import sys, os, json, gzip
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
import fast_simplification
from mh import DATA, SYS, SRC, read_proxy, fit_proxy
from body import Body, NB, tris, normals, smooth, adjacency
from rig import BONES, PARENT, BI, norm
from pack import Pack

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/freeflow/engine/kit'
os.makedirs(OUT, exist_ok=True)
B = Body()
M = 'macrodetails/'


def macro(race=(0.5, 0.5, 0.0), muscle=1.0, weight=0.0, age='young', ideal=1.0, old=0.0):
    s = {}
    for r, w in zip(('caucasian', 'asian', 'african'), race):
        if w > 0:
            s[f'{M}{r}-male-{age}'] = w * (1 - old)
            if old: s[f'{M}{r}-male-old'] = w * old
    wt = 'maxweight' if weight > 0 else 'minweight'
    mu = 'maxmuscle' if muscle > 0 else 'minmuscle'
    a, b = abs(muscle), abs(weight)
    for (m, w, k) in ((mu, 'averageweight', a * (1 - b)), (mu, wt, a * b), ('averagemuscle', wt, (1 - a) * b)):
        if k > 0.01: s[f'{M}universal-male-{age}-{m}-{w}'] = k
    if ideal and a > 0.3:
        s[f'{M}proportions/male-{age}-{mu}-{wt if b > 0.5 else "averageweight"}-idealproportions'] = ideal
    return s


HERO_FACE = {'chin/chin-width-incr': 0.35, 'chin/chin-prominent-incr': 0.3, 'chin/chin-bones-incr': 0.4, 'head/head-square': 0.3, 'head/head-age-decr': 0.6,
             'eyebrows/eyebrows-trans-down': 0.3, 'eyebrows/eyebrows-angle-down': 0.4, 'eyebrows/eyebrows-trans-forward': 0.3,
             'cheek/*-cheek-bones-incr': 0.25, 'cheek/*-cheek-volume-incr': 0.2, 'eyes/*-eye-scale-incr': 0.35, 'eyes/*-eye-bag-decr': 0.6,
             'mouth/mouth-laugh-lines-out': 0.5, 'nose/nose-scale-horiz-decr': 0.25, 'nose/nose-scale-depth-decr': 0.15}
HERO_BODY = {'torso/torso-vshape-incr': 0.8, 'torso/torso-muscle-pectoral-incr': 0.8, 'torso/torso-muscle-dorsi-incr': 0.8,
             'torso/measure-shoulder-dist-incr': 0.6, 'stomach/stomach-tone-incr': 1, 'arms/*-upperarm-muscle-incr': 1,
             'arms/*-upperarm-shoulder-muscle-incr': 1, 'arms/*-lowerarm-muscle-incr': 0.8, 'neck/measure-neck-circ-incr': 0.6,
             'legs/*-upperleg-muscle-incr': 0.6, 'legs/*-lowerleg-muscle-incr': 0.6, 'arms/measure-upperarm-circ-incr': 0.5}

SHAPES = {
    'hero': {**macro((0.45, 0.55, 0)), **HERO_BODY, **HERO_FACE},
    'lean': {**macro((0.4, 0.6, 0), 0.9, -0.6), **HERO_FACE, 'torso/torso-vshape-incr': 0.6, 'chin/chin-width-incr': 0, 'chin/chin-triangle': 0.6,
             'head/head-scale-horiz-decr': 0.3, 'forehead/forehead-scale-vert-incr': 0.8, 'eyes/*-eye-height2-decr': 0.6, 'eyebrows/eyebrows-angle-down': 1,
             'arms/*-upperarm-muscle-incr': 0.8, 'torso/torso-muscle-pectoral-incr': 0.6},
    'bulk': {**macro((0.6, 0.2, 0.2), 1, 0.7), **HERO_BODY, **HERO_FACE, 'torso/torso-scale-horiz-incr': 0.6, 'torso/torso-scale-depth-incr': 0.6,
             'torso/measure-shoulder-dist-incr': 1, 'arms/measure-upperarm-circ-incr': 1, 'arms/*-upperarm-scale-horiz-incr': 0.8, 'arms/*-upperarm-scale-depth-incr': 0.8,
             'arms/*-lowerarm-scale-horiz-incr': 0.8, 'arms/*-lowerarm-scale-depth-incr': 0.8, 'legs/measure-thigh-circ-incr': 1, 'legs/measure-calf-circ-incr': 1,
             'neck/measure-neck-circ-incr': 1, 'neck/neck-scale-horiz-incr': 0.8, 'chin/chin-width-incr': 1, 'head/head-scale-horiz-incr': 0.2},
    'lanky': {**macro((0.3, 0.2, 0.5), 0.8, -0.5), 'legs/upperlegs-height-incr': 0.6, 'legs/lowerlegs-height-incr': 0.6, 'arms/measure-upperarm-length-incr': 0.6,
              'arms/measure-lowerarm-length-incr': 0.6, 'head/head-scale-vert-incr': 0.6, 'head/head-scale-horiz-decr': 0.5, 'neck/measure-neck-height-incr': 0.6,
              'torso/torso-vshape-incr': 0.7, 'chin/chin-height-incr': 0.8, 'nose/nose-volume-decr': 1, 'nose/nose-scale-depth-decr': 1, 'ears/*-ear-scale-decr': 1},
    'stout': {**macro((0.5, 0.5, 0), 0.3, 1.0, ideal=0), f'{M}height/male-young-averagemuscle-maxweight-minheight': 1, 'stomach/stomach-pregnant-incr': 0.8,
              'head/head-round': 1, 'head/head-fat-incr': 1, 'head/head-scale-horiz-incr': 1, 'head/head-scale-vert-incr': 0.8, 'head/head-scale-depth-incr': 1,
              'neck/measure-neck-height-decr': 1, 'torso/torso-scale-horiz-incr': 0.8, 'torso/torso-scale-depth-incr': 0.8, 'legs/upperlegs-height-decr': 1, 'legs/lowerlegs-height-decr': 1,
              'nose/nose-volume-decr': 1, 'nose/nose-scale-depth-decr': 1, 'ears/*-ear-scale-decr': 1, 'mouth/mouth-scale-horiz-incr': 1},
    'alien': {**macro((0.5, 0.5, 0), 1, -0.3), 'torso/torso-vshape-incr': 1, 'torso/measure-waist-circ-decr': 1, 'torso/torso-muscle-pectoral-incr': 1,
              'arms/*-upperarm-muscle-incr': 1, 'arms/*-upperarm-shoulder-muscle-incr': 1, 'legs/*-upperleg-muscle-incr': 1, 'legs/measure-thigh-circ-incr': 0.6,
              'head/head-invertedtriangular': 1, 'head/head-scale-horiz-incr': 0.5, 'head/head-scale-vert-incr': 0.5, 'head/head-back-scale-depth-incr': 0.6,
              'forehead/forehead-scale-vert-incr': 1, 'chin/chin-triangle': 1, 'chin/chin-width-decr': 0.8, 'nose/nose-volume-decr': 1, 'nose/nose-scale-depth-decr': 1,
              'nose/nose-scale-vert-decr': 0.8, 'nose/nose-scale-horiz-decr': 0.6, 'ears/*-ear-scale-decr': 1, 'ears/*-ear-wing-decr': 1, 'ears/*-ear-lobe-decr': 1,
              'eyes/*-eye-scale-incr': 0.8, 'eyes/*-eye-height2-decr': 0.2, 'mouth/mouth-scale-horiz-decr': 0.4, 'mouth/mouth-upperlip-volume-decr': 1, 'mouth/mouth-lowerlip-volume-decr': 1,
              'eyebrows/eyebrows-trans-backward': 1, 'neck/measure-neck-circ-incr': 0.5},
    'imp': {**macro((0.5, 0.5, 0), 1, 0.0), f'{M}height/male-young-maxmuscle-averageweight-minheight': 1, 'head/head-scale-horiz-incr': 1, 'head/head-scale-vert-incr': 1,
            'head/head-scale-depth-incr': 1, 'head/head-round': 0.6, 'legs/upperlegs-height-decr': 0.8, 'legs/lowerlegs-height-decr': 0.8, 'torso/torso-vshape-incr': 0.8,
            'arms/*-upperarm-muscle-incr': 1, 'nose/nose-volume-decr': 1, 'nose/nose-scale-depth-decr': 1, 'ears/*-ear-scale-decr': 1, 'eyes/*-eye-scale-incr': 1,
            'chin/chin-triangle': 0.6, 'neck/measure-neck-height-decr': 0.6},
    'brute': {**macro((0.3, 0.2, 0.5), 1, 0.3, old=0.3), **HERO_BODY, 'chin/chin-width-incr': 1, 'chin/chin-prognathism-incr': 0.8, 'chin/chin-prominent-incr': 1,
              'eyebrows/eyebrows-trans-forward': 1, 'eyebrows/eyebrows-trans-down': 1, 'nose/nose-flaring-incr': 1, 'nose/nose-scale-horiz-incr': 0.8, 'nose/nose-scale-depth-decr': 0.6,
              'cheek/*-cheek-bones-incr': 1, 'head/head-rectangular': 0.6, 'ears/*-ear-shape-pointed': 1, 'mouth/mouth-scale-horiz-incr': 0.5},
    'plain': {**macro((0.4, 0.3, 0.3), 0.7, 0.1), 'torso/torso-vshape-incr': 0.4},
}

EXPR = {
    'shout': {'jawOpen': 0.75, 'mouthUpperUpLeft': 0.6, 'mouthUpperUpRight': 0.6, 'mouthLowerDownLeft': 0.5, 'mouthLowerDownRight': 0.5, 'browDownLeft': 1, 'browDownRight': 1, 'noseSneerLeft': 0.6, 'noseSneerRight': 0.6},
    'grit': {'browDownLeft': 1, 'browDownRight': 1, 'eyeSquintLeft': 0.7, 'eyeSquintRight': 0.7, 'mouthFrownLeft': 0.6, 'mouthFrownRight': 0.6, 'noseSneerLeft': 0.5, 'noseSneerRight': 0.5, 'mouthStretchLeft': 0.4, 'mouthStretchRight': 0.4},
    'pain': {'jawOpen': 0.4, 'eyeBlinkLeft': 0.7, 'eyeBlinkRight': 0.7, 'browInnerUp': 1, 'mouthStretchLeft': 0.8, 'mouthStretchRight': 0.8},
    'blink': {'eyeBlinkLeft': 1, 'eyeBlinkRight': 1},
}

T = tris(B.quads)
TUV = tris(B.quv)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def group_w(*names):
    return sum(B.W[:NB, BI[n]] for n in names)


def post(name, P):
    """Hand sculpting on top of the MakeHuman targets."""
    v = P['v'][:NB].copy(); J = P['J']
    head = group_w('head')
    hc = J['head'] + np.array([0, 0.07, 0.03])
    eye = P['f'](P['xf'][2]['head'] + (B.b.joint(P['raw'], 'joint-l-eye') - P['xf'][1]['head']))
    if name in ('alien', 'imp', 'stout', 'lanky'):
        # Flatten ears into the skull and swell the cranium.
        rel = v - hc
        ear = sstep(0.062, 0.085, np.abs(rel[:, 0])) * sstep(0.07, 0.03, np.abs(rel[:, 1] + 0.03)) * sstep(0.06, 0.02, np.abs(rel[:, 2] + 0.035)) * (head > 0.5)
        sm = smooth(v, B.adj, 30, 0.6)
        k = 0.9 if name != 'lanky' else 0.6
        v = v + (sm - v) * (ear * k)[:, None]
        v[:, 0] -= np.sign(v[:, 0]) * ear * 0.008
        if name in ('alien', 'imp', 'stout'):
            up = sstep(-0.01, 0.08, v[:, 1] - eye[1]) * head
            amt = {'alien': 0.16, 'imp': 0.14, 'stout': 0.1}[name]
            c = np.array([0, eye[1], hc[2] - 0.01])
            v = v + (v - c) * (up * amt)[:, None] * np.array([1.0, 0.8, 1.0])
    # Smooth away anatomy at the groin on every body.
    g = np.exp(-(((v - (J['hips'] + [0, -0.07, 0.1])) / [0.07, 0.08, 0.09]) ** 2).sum(1))
    g = np.clip(g * 1.8, 0, 1)
    v = v + (smooth(v, B.adj, 40, 0.6) - v) * g[:, None]
    if name in ('hero', 'bulk', 'brute', 'lean', 'alien'):
        # A little extra heroic mass on deltoids, traps and chest.
        n = normals(v, T)
        amt = {'hero': 1.0, 'bulk': 1.8, 'brute': 1.3, 'lean': 0.6, 'alien': 0.9}[name]
        d = np.zeros(NB)
        for s, sg in (('L', 1), ('R', -1)):
            sh = J['upperArm' + s]
            d += 0.010 * np.exp(-((np.linalg.norm(v - (sh + [sg * 0.03, 0.02, 0]), axis=1)) / 0.07) ** 2)
            d += 0.008 * np.exp(-((np.linalg.norm(v - (sh + [sg * 0.14, 0.01, 0.02]), axis=1)) / 0.07) ** 2)
            d += 0.006 * np.exp(-((np.linalg.norm(v - (J['neck'] + [sg * 0.10, -0.07, -0.04]), axis=1)) / 0.08) ** 2)
            d += 0.008 * np.exp(-((np.linalg.norm(v - (J['upperChest'] + [sg * 0.09, 0.0, 0.14]), axis=1)) / 0.07) ** 2)
        d = smooth(d[:, None], B.adj, 6)[:, 0]
        v = v + n * (d * amt)[:, None]
    return v


# ---------- shapes ----------
shapes = {}
for name, spec in SHAPES.items():
    P = B.posed({k: w for k, w in spec.items() if w}, 1.78)
    v = post(name, P)
    shapes[name] = dict(P=P, v=v)
    print('shape', name)
base = shapes['hero']; V0 = base['v']; J0 = base['P']['J']


def landmarks(P):
    raw = P['raw']; f = P['f']
    g = lambda n: f(B.b.joint(raw, n))
    el = f(raw[B.b.groups['helper-l-eye']]); er = f(raw[B.b.groups['helper-r-eye']])
    return dict(eyeL=el.mean(0), eyeR=er.mean(0), eyeR_=float(np.ptp(el[:, 1]) / 2), mouth=g('joint-mouth'), jaw=g('joint-jaw'), top=g('joint-head-2'))


# ---------- render vertices (split on uv seams) ----------
key = T.astype(np.int64) * 100000 + TUV
uk, inv = np.unique(key.ravel(), return_inverse=True)
src = (uk // 100000).astype(int); uvi = (uk % 100000).astype(int)
RT = inv.reshape(-1, 3)
UV = B.b.vt[uvi].copy(); UV[:, 1] = 1 - UV[:, 1]
print('render verts', len(src), 'tris', len(RT))

# ---------- weights ----------
W = B.W[:NB]
top = np.argsort(-W, 1)[:, :4]
tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True)
wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)

# ---------- anatomy ----------
# region weights per vertex: head, torso, arm, hand, leg, foot packed for the assembler
def side(*n): return [x + s for x in n for s in 'LR']
REG = {
    'head': group_w('head'), 'neck': group_w('neck'), 'torso': group_w('hips', 'spine', 'chest', 'upperChest', *side('shoulder')),
    'arm': group_w(*side('upperArm', 'foreArm')), 'hand': group_w(*side('hand', 'thumb', 'thumb2', 'index', 'index2', 'fingers', 'fingers2')),
    'leg': group_w(*side('thigh', 'shin')), 'foot': group_w(*side('foot', 'toe')),
}

# ---------- ambient occlusion per vertex (ray-free horizon estimate against a point cloud) ----------
N0 = normals(V0, T)
def vertex_ao(v, n):
    rng = np.random.default_rng(1)
    # sample hemisphere occlusion using nearby geometry as occluders
    tree = cKDTree(v[::2]); pts = v[::2]
    occ = np.zeros(len(v))
    dirs = norm(rng.normal(size=(24, 3)))
    for d in dirs:
        facing = n @ d
        hit = np.zeros(len(v))
        for dist in (0.012, 0.025, 0.045, 0.08):
            q = v + n * 0.004 + d * dist
            dd, _ = tree.query(q, distance_upper_bound=dist * 0.45)
            hit = np.maximum(hit, (dd < 1e9) * (1.0 - dist * 6))
        occ += hit * np.maximum(facing, 0)
    tot = sum(np.maximum(n @ d, 0) for d in dirs)
    return np.clip(1 - occ / tot * 1.3, 0, 1)
AO = smooth(vertex_ao(V0, N0)[:, None], B.adj, 2)[:, 0]

# ---------- LODs over the same vertices ----------
def lod(frac):
    # Simplify in position space, then snap back to original render vertices.
    sv, st, = fast_simplification.simplify(V0.astype(np.float32), T.astype(np.int32), 1 - frac)
    _, m = cKDTree(V0).query(sv)
    st = m[st]; st = st[(st[:, 0] != st[:, 1]) & (st[:, 1] != st[:, 2]) & (st[:, 0] != st[:, 2])]
    # choose uv-consistent render vertices: for each tri pick, per corner, the split closest in uv to the others
    opts = [[] for _ in range(NB)]
    for r, s in enumerate(src): opts[s].append(r)
    out = np.zeros_like(st)
    for i, t in enumerate(st):
        c = [opts[a] for a in t]
        if all(len(o) == 1 for o in c): out[i] = [o[0] for o in c]; continue
        best, bd = None, 9
        anchor = min(c, key=len)
        for a0 in anchor:
            pick = [min(o, key=lambda r: np.abs(UV[r] - UV[a0]).sum()) for o in c]
            d = np.ptp(UV[pick], 0).sum()
            if d < bd: bd, best = d, pick
        out[i] = best
    return out
L1 = lod(0.4); L2 = lod(0.14)
print('lods', len(L1), len(L2))

# ---------- expressions ----------
expr = {}
for name, spec in EXPR.items():
    d = (B.b.shape(spec) - B.b.v)[:NB] * base['P']['k']
    expr[name] = d
emask = np.where(np.max([np.linalg.norm(d, axis=1) for d in expr.values()], 0) > 2e-4)[0]

# ---------- teeth (simple arches following the jaw) ----------
def teeth():
    P = base['P']; raw = P['raw']
    out = []
    for g, lower in (('helper-upper-teeth', 0), ('helper-lower-teeth', 1)):
        idx = B.b.groups[g]; remap = {a: i for i, a in enumerate(idx)}
        q = np.array([[remap[c[0]] for c in f] for f in B.b.faces_of(g)])
        out.append((idx, tris(q), lower))
    return out
TE = teeth()

pk = Pack(kind='body', bones=BONES, parents=[BI[PARENT[b]] if PARENT[b] else -1 for b in BONES], shapes=list(SHAPES), expressions=list(EXPR),
          regions=list(REG), nverts=NB, landmarks={})
pk.add('src', src, 'u2'); pk.add('uv', np.round(UV * 65535), 'u2')
pk.add('tri0', RT, 'u2'); pk.add('tri1', L1, 'u2'); pk.add('tri2', L2, 'u2')
pk.add('wtri', T, 'u2')
pk.add('joints', top, 'u1'); pk.add('weights', wq, 'u1')
pk.add('ao', np.round(AO * 255), 'u1')
pk.add('region', np.round(np.stack([REG[k] for k in REG], 1) * 255), 'u1')
S = 1 / 16000
pk.quant('pos.hero', V0, S)
for name, sh in shapes.items():
    if name != 'hero': pk.quant('d.' + name, sh['v'] - V0, S)
    lm = landmarks(sh['P'])
    pk.meta['landmarks'][name] = {k: (np.round(v, 4).tolist() if hasattr(v, 'tolist') else round(v, 4)) for k, v in lm.items()}
    pk.add('j.' + name, np.array([sh['P']['J'][b] for b in BONES]), 'f4')
    tv = np.concatenate([sh['P']['f'](sh['P']['raw'][idx]) for idx, _, _ in TE])
    pk.add('teeth.' + name, tv, 'f4')
pk.add('teethTri', np.concatenate([TE[0][1], TE[1][1] + len(TE[0][0])]), 'u2')
pk.add('emask', emask, 'u2')
for name, spec in EXPR.items():
    pk.quant('e.' + name, expr[name][emask], 1 / 200000)
    full = (B.b.shape(spec) - B.b.v) * base['P']['k']
    pk.add('et.' + name, np.concatenate([full[TE[0][0]].mean(0), full[TE[1][0]].mean(0)]), 'f4')
pk.meta['teethSplit'] = len(TE[0][0])

# ---------- textures ----------
R = 2048
def load(p, mode='RGB', size=R): return np.asarray(Image.open(p).convert(mode).resize((size, size), Image.LANCZOS), float) / 255

def raster_pos(size):
    """Canonical position and coverage for every texel."""
    img = np.zeros((size, size, 3)); cov = np.zeros((size, size), bool); nrm = np.zeros((size, size, 3)); ao = np.ones((size, size))
    P = UV * size
    for t in RT:
        a, b, c = P[t]
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, size - 1)
        if x1 < x0 or y1 < y0: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if not m.any(): continue
        w = np.stack([w0[m], w1[m], w2[m]], 1); s3 = src[t]
        yy, xx = (ys[m]).astype(int), (xs[m]).astype(int)
        img[yy, xx] = w @ V0[s3]; nrm[yy, xx] = w @ N0[s3]; ao[yy, xx] = w @ AO[s3]; cov[yy, xx] = True
    return img, nrm, ao, cov

def dilate(img, cov):
    _, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True)
    return img[iy, ix]

cache = os.environ.get('FF_CACHE', os.path.join(SRC, 'posmap.npz'))
if os.path.exists(cache) and not os.environ.get('FRESH'):
    z = np.load(cache); PM, NM, AM, COV = z['p'], z['n'], z['a'], z['c']
else:
    PM, NM, AM, COV = raster_pos(1024); np.savez(cache, p=PM, n=NM, a=AM, c=COV)

skin = load(f'{SYS}/skins/young_asian_male/young_lightskinned_male_diffuse3.png')
skin2 = load(f'{SRC}/skins02_cc0/skins/mindfront_aksel_skin/Aksel_Skin_diffuse.png')
nrm = load(f'{SRC}/skins02_cc0/skins/mindfront_aksel_skin/Aksel_Skin_NRM.png')
spec = load(f'{SRC}/skins02_cc0/skins/mindfront_aksel_skin/Aksel_Skin_SPEC.png', 'L')
mask = lambda n: load(f'{DATA}/textures/mpfb_{n}.jpg', 'L')

up = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((R, R), Image.BILINEAR))
PMd = dilate(PM, COV); NMd = dilate(NM, COV)
P2 = np.stack([up(PMd[..., i]) for i in range(3)], -1); N2 = np.stack([up(NMd[..., i]) for i in range(3)], -1)

# Hide anything anatomical that clothing would cover anyway.
crotch = np.maximum(mask('crotch'), mask('genitals'))
crotch = ndimage.gaussian_filter(ndimage.maximum_filter(crotch, 25), 12)
avg = skin[700:900, 600:900].reshape(-1, 3).mean(0)
col = skin * 0.75 + skin2 * 0.25
col = col * (1 - crotch[..., None]) + avg * crotch[..., None]

# Eyebrows projected from the MakeHuman brow cards onto the face.
lm = landmarks(base['P'])
def brow_layer(which='eyebrow009'):
    pr = read_proxy(f'{SYS}/eyebrows/{which}/{which}.mhclo')
    pv = base['P']['f'](fit_proxy(pr, base['P']['raw']))
    _, vt, faces, _ = pr['obj']
    tex = np.asarray(Image.open(f'{SYS}/eyebrows/{which}/{which}.png').convert('RGBA'), float)[..., 3] / 255
    # rasterize brows in a frontal (x,y) plane
    G = 1024; x0, x1, y0, y1 = -0.08, 0.08, lm['eyeL'][1] - 0.02, lm['eyeL'][1] + 0.06

    acc = np.zeros((G // 2, G))
    to = lambda p: np.array([(p[0] - x0) / (x1 - x0) * G, (p[1] - y0) / (y1 - y0) * G / 2])
    for f in faces:
        for k in range(1, len(f) - 1):
            tri = [f[0], f[k], f[k + 1]]
            a, b, c = [to(pv[i]) for i, _ in tri]; ta, tb, tc = [vt[j] for _, j in tri]
            lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int), [G - 1, G // 2 - 1])
            if (hi < lo).any(): continue
            ys, xs = np.mgrid[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1] + 0.5
            den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(den) < 1e-9: continue
            w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den; w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den; w2 = 1 - w0 - w1
            m = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
            uv = w0[m, None] * ta + w1[m, None] * tb + w2[m, None] * tc
            val = tex[np.clip(((1 - uv[:, 1]) * tex.shape[0]).astype(int), 0, tex.shape[0] - 1), np.clip((uv[:, 0] * tex.shape[1]).astype(int), 0, tex.shape[1] - 1)]
            acc[ys[m].astype(int), xs[m].astype(int)] = np.maximum(acc[ys[m].astype(int), xs[m].astype(int)], val)
    acc = np.clip(ndimage.gaussian_filter(ndimage.maximum_filter(acc, 5), 2.0) * 2.2, 0, 1)
    gx = (P2[..., 0] - x0) / (x1 - x0) * G; gy = (P2[..., 1] - y0) / (y1 - y0) * G / 2
    front = (P2[..., 2] > lm['eyeL'][2] - 0.005) & (N2[..., 2] > 0.2) & (np.abs(P2[..., 0]) < 0.075)
    return ndimage.map_coordinates(acc, [gy, gx], order=1, cval=0) * front
brow = brow_layer()

# Scalp mask from the MakeHuman scalp layout.
sc = json.load(gzip.open(f'{DATA}/uv_layers/scalp_solid.json.gz'))
allf = B.b.faces
simg = Image.new('L', (R, R)); dr = ImageDraw.Draw(simg)
for fi in sc:
    f = allf[int(fi)]
    dr.polygon([(B.b.vt[j][0] * R, (1 - B.b.vt[j][1]) * R) for _, j in f], fill=255)
scalp = ndimage.gaussian_filter(np.asarray(simg, float) / 255, 6)

lips = mask('lips'); nails = np.maximum(mask('fingernails'), mask('toenails')); mouth = mask('inside-mouth')
aoT = up(dilate(AM, COV))

def save(a, name, size=None, q=88):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size: im = im.resize((size, size), Image.LANCZOS)
    im.save(f'{OUT}/{name}', quality=q) if name.endswith(('jpg', 'webp')) else im.save(f'{OUT}/{name}', optimize=True)

# skin albedo with mild cavity shading
save(col * (0.85 + 0.15 * aoT[..., None]), 'skin.jpg', 2048, 86)
# Flatten the normal map over the crotch and soften it slightly.
flat = np.array([0.5, 0.5, 1.0])
faceM = ndimage.gaussian_filter(mask('face'), 10)[..., None]
nrm2 = nrm * (1 - crotch[..., None]) + flat * crotch[..., None]
nrm2 = nrm2 * (1 - faceM * 0.55) + flat * faceM * 0.55
save(nrm2, 'skin_n.jpg', 2048, 90)
# masks: m1 = brows, scalp, lips ; m2 = occlusion, specularity, nails and mouth interior
save(np.stack([brow, scalp, lips], -1), 'skin_m1.png', 1024)
save(np.stack([aoT, spec, np.maximum(nails, mouth)], -1), 'skin_m2.jpg', 1024, 90)
pk.meta['skinAvg'] = [round(float(c), 3) for c in avg]
pk.save(f'{OUT}/body.ffk')
