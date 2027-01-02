"""Builds the cast kit (people.bin) and its textures from MakeHuman CC0 assets.

  POG_SRC=/path/to/sources python3 build.py
Sources: github.com/makehumancommunity/mpfb2, makehuman_system_assets_cc0,
faceunits01, bodyparts05 (beards). Costumes are tailored here over the
MakeHuman helper meshes so every frame shares one topology.
"""
import sys, os, json, gzip, glob
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage, sparse
from scipy.spatial import cKDTree
import fast_simplification
from pack import Pack, OUT, SRC
from mh import DATA, SYS, read_proxy, fit_proxy
from body import Body, NB, tris, normals, smooth, adjacency
from rig import BONES, PARENT, BI, norm, rot

Image.MAX_IMAGE_PIXELS = None
B = Body()
M = 'macrodetails/'
KEEP = [b for b in BONES if not b.startswith(('thumb', 'index', 'fingers'))]
KI = {b: i for i, b in enumerate(KEEP)}


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def macro(sex=1.0, race=(0.5, 0.3, 0.2), muscle=0.0, weight=0.0, old=0.0, child=0.0, ideal=0.5):
    s = {}
    def add(k, w):
        if w > 0.01 and os.path.exists(f'{DATA}/targets/{k}.target.gz'): s[k] = s.get(k, 0) + w
    for g, gw in (('male', sex), ('female', 1 - sex)):
        for age, aw in (('young', 1 - old - child), ('old', old), ('child', child)):
            k0 = gw * aw
            if k0 < 0.01: continue
            for r, w in zip(('caucasian', 'asian', 'african'), race): add(f'{M}{r}-{g}-{age}', w * k0)
            wt = 'maxweight' if weight > 0 else 'minweight'; mu = 'maxmuscle' if muscle > 0 else 'minmuscle'
            a, b = abs(muscle), abs(weight)
            add(f'{M}universal-{g}-{age}-{mu}-averageweight', k0 * a * (1 - b))
            add(f'{M}universal-{g}-{age}-{mu}-{wt}', k0 * a * b)
            add(f'{M}universal-{g}-{age}-averagemuscle-{wt}', k0 * (1 - a) * b)
            add(f'{M}proportions/{g}-{age}-averagemuscle-averageweight-idealproportions', k0 * ideal)
    return s


AZAD = {'head/head-round': 0.6, 'head/head-scale-horiz-incr': 0.5, 'head/head-fat-incr': 0.3, 'head/head-scale-depth-decr': 0.3,
        'nose/nose-scale-depth-decr': 1.0, 'nose/nose-volume-decr': 0.9, 'nose/nose-scale-horiz-incr': 0.6, 'nose/nose-scale-vert-decr': 0.4,
        'nose/nose-trans-backward': 0.4, 'cheek/*-cheek-volume-incr': 0.5, 'cheek/*-cheek-inner-incr': 0.4, 'chin/chin-prominent-decr': 0.5,
        'chin/chin-width-incr': 0.6, 'eyes/*-eye-scale-incr': 0.5, 'eyes/*-eye-trans-out': 0.5, 'ears/*-ear-scale-decr': 0.8, 'ears/*-ear-wing-decr': 1,
        'eyebrows/eyebrows-trans-backward': 0.8, 'forehead/forehead-trans-backward': 0.3, 'mouth/mouth-scale-horiz-incr': 0.3,
        'legs/upperlegs-height-decr': 0.8, 'legs/lowerlegs-height-decr': 0.8, 'neck/measure-neck-height-decr': 0.4}

FRAMES = {
    'man': (1.84, {**macro(1, (0.35, 0.25, 0.4), 0.3, -0.1), 'nose/nose-scale-depth-incr': 0.4, 'nose/nose-hump-incr': 0.3, 'cheek/*-cheek-bones-incr': 0.5,
                   'cheek/*-cheek-volume-decr': 0.4, 'head/head-scale-horiz-decr': 0.2, 'chin/chin-prominent-incr': 0.3, 'eyebrows/eyebrows-angle-down': 0.3}),
    'man2': (1.86, {**macro(1, (0.5, 0.2, 0.3), 0.5, 0.1), 'head/head-square': 0.6, 'chin/chin-width-incr': 0.6, 'nose/nose-scale-horiz-incr': 0.4,
                    'mouth/mouth-scale-horiz-incr': 0.4, 'eyes/*-eye-scale-incr': 0.3, 'torso/measure-shoulder-dist-incr': 0.4}),
    'woman': (1.72, {**macro(0, (0.4, 0.3, 0.3), 0.3, -0.1, ideal=1), 'eyes/*-eye-scale-incr': 0.3, 'cheek/*-cheek-bones-incr': 0.3}),
    'woman2': (1.78, {**macro(0, (0.8, 0.2, 0), 0.1, -0.3, old=0.35), 'cheek/*-cheek-bones-incr': 0.7, 'cheek/*-cheek-volume-decr': 0.5, 'nose/nose-scale-vert-incr': 0.4,
                      'head/head-oval': 0.6, 'chin/chin-prominent-incr': 0.3}),
    'girl': (1.52, {**macro(0, (0.8, 0.2, 0), 0, -0.1, child=0.45, ideal=0), 'eyes/*-eye-scale-incr': 0.3}),
    'apex': (1.64, {**macro(0.55, (0.6, 0.4, 0), 0.2, 0.2, ideal=0), **AZAD}),
    'elder': (1.60, {**macro(0.6, (0.6, 0.4, 0), -0.3, -0.2, old=0.9, ideal=0), **AZAD, 'head/head-age-incr': 1, 'eyes/*-eye-bag-incr': 1, 'cheek/*-cheek-volume-incr': 0,
                     'head/head-fat-incr': 0, 'mouth/mouth-laugh-lines-in': 1}),
    'stout': (1.58, {**macro(0.7, (0.6, 0.4, 0), 0.5, 0.9, old=0.2, ideal=0), **AZAD, 'head/head-fat-incr': 1, 'chin/chin-width-incr': 1, 'stomach/stomach-pregnant-incr': 0.4,
                     'eyebrows/eyebrows-trans-down': 0.6}),
    'guard': (1.74, {**macro(1, (0.6, 0.4, 0), 1, 0.4, ideal=0), **AZAD, 'torso/measure-shoulder-dist-incr': 0.7, 'neck/measure-neck-circ-incr': 0.8,
                     'arms/measure-upperarm-circ-incr': 0.7, 'chin/chin-width-incr': 1, 'head/head-square': 0.5}),
    'lady': (1.58, {**macro(0, (0.6, 0.4, 0), 0, -0.2, ideal=0.6), **AZAD, 'head/head-fat-incr': 0.1, 'head/head-scale-horiz-incr': 0.4, 'chin/chin-width-incr': 0,
                    'chin/chin-triangle': 0.5, 'cheek/*-cheek-volume-incr': 0.4, 'eyes/*-eye-scale-incr': 0.7, 'mouth/mouth-scale-horiz-incr': 0.1}),
}
clean = lambda s: {k: v for k, v in s.items() if v > 0}

# ------------------------------------------------------------------ frames
def gw(*names): return sum(B.W[:, BI[n]] for n in names)
def side(*n): return [x + s for x in n for s in 'LR']
HANDS = side('hand', 'thumb', 'thumb2', 'index', 'index2', 'fingers', 'fingers2')

# collapse finger weights into the hand
WC = np.zeros((len(B.W), len(KEEP)))
for b in BONES:
    WC[:, KI[b] if b in KI else KI['hand' + b[-1]]] += B.W[:, BI[b]]
missing = ~B.has_w
if missing.any():
    _, nn = cKDTree(B.b.v[:NB]).query(B.b.v[missing]); WC[missing] = WC[nn]; B.W[missing] = B.W[nn]


def curl(xf):
    """Relax the fingers in the rest pose."""
    R, src, dst = xf
    R = dict(R); dst = dict(dst)
    for s, sg in (('L', 1), ('R', -1)):
        for f, a1, a2 in (('index', 18, 28), ('fingers', 28, 38)):
            b1, b2 = f + s, f + '2' + s
            c1 = rot([0, 0, 1], -sg * a1); c2 = rot([0, 0, 1], -sg * (a1 + a2))
            dst[b2] = dst[b1] + c1 @ (xf[2][b2] - xf[2][b1])
            R[b1] = c1 @ xf[0][b1]; R[b2] = c2 @ xf[0][b2]
    return R, src, dst


frames = {}
for name, (h, spec) in FRAMES.items():
    raw = B.b.shape(clean(spec))
    xf = curl(B.tpose(raw))
    p = B.apply(raw, xf)
    lo, hi = p[:NB, 1].min(), p[:NB, 1].max(); k = h / (hi - lo)
    off = np.array([0, lo, xf[2]['hips'][2]])
    f = (lambda off, k: lambda q: (q - off) * k)(off, k)
    frames[name] = dict(raw=raw, xf=xf, v=f(p), f=f, k=k, J={b: f(q) for b, q in xf[2].items()}, h=h)
    print('frame', name, flush=True)
REF = frames['man']

# ------------------------------------------------------------------ body
T = tris(B.quads); TUV = tris(B.quv)
reg_head = (gw('head') + gw('neck'))[:NB]
reg_hand = (gw(*HANDS))[:NB]
reg_fore = gw(*side('foreArm'))[:NB]


def decimate(sel, frac):
    """Simplify a subset of body triangles; returns (tri vertex ids, tri uv ids)."""
    t, tu = T[sel], TUV[sel]
    used, inv = np.unique(t, return_inverse=True)
    lt = inv.reshape(-1, 3)
    if frac >= 0.99: return t, tu
    sv, st = fast_simplification.simplify(REF['v'][used].astype(np.float32), lt.astype(np.int32), 1 - frac)
    _, m = cKDTree(REF['v'][used]).query(sv)
    st = used[m[st]]
    ok = (st[:, 0] != st[:, 1]) & (st[:, 1] != st[:, 2]) & (st[:, 0] != st[:, 2]); st = st[ok]
    opts = {}
    for a, b in zip(t.ravel(), tu.ravel()): opts.setdefault(a, set()).add(b)
    opts = {a: np.array(sorted(b)) for a, b in opts.items()}
    out = np.zeros_like(st)
    for i, tri in enumerate(st):
        c = [opts[a] for a in tri]
        if all(len(o) == 1 for o in c): out[i] = [o[0] for o in c]; continue
        best, bd = None, 9
        for a0 in min(c, key=len):
            pick = [o[np.abs(B.b.vt[o] - B.b.vt[a0]).sum(1).argmin()] for o in c]
            d = np.ptp(B.b.vt[pick], 0).sum()
            if d < bd: bd, best = d, pick
        out[i] = best
    return st, out


cen = REF['v'][T].mean(1)
headsel = (reg_head[T].mean(1) > 0.2) | ((cen[:, 1] > REF['J']['neck'][1] - 0.09) & (np.abs(cen[:, 0]) < 0.13))
handsel = (reg_hand[T].mean(1) + reg_fore[T].mean(1) * (np.abs(REF['v'][T][:, :, 0].mean(1)) > 0.6)) > 0.5
print('head tris', headsel.sum(), 'hand tris', handsel.sum())


def split(t, tu, vt):
    key = t.astype(np.int64) * 1000000 + tu
    uk, inv = np.unique(key.ravel(), return_inverse=True)
    src = (uk // 1000000).astype(int); uv = vt[uk % 1000000].copy(); uv[:, 1] = 1 - uv[:, 1]
    return src, uv, inv.reshape(-1, 3)


parts = {}   # name -> dict(kind, uv, tri, W, pos{frame}, ...)


def top4(W):
    W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
    top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True)
    q = np.round(tw * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    return top, q


EXPR = {
    'talk': {'jawOpen': 0.22, 'mouthLowerDownLeft': 0.2, 'mouthLowerDownRight': 0.2},
    'blink': {'eyeBlinkLeft': 1, 'eyeBlinkRight': 1},
    'smile': {'mouthSmileLeft': 0.8, 'mouthSmileRight': 0.8, 'cheekSquintLeft': 0.4, 'cheekSquintRight': 0.4},
    'frown': {'browDownLeft': 1, 'browDownRight': 1, 'mouthFrownLeft': 0.7, 'mouthFrownRight': 0.7, 'eyeSquintLeft': 0.4, 'eyeSquintRight': 0.4},
}
ED = {n: (B.b.shape(s) - B.b.v) * REF['k'] for n, s in EXPR.items()}


def vertex_ao(v, n):
    rng = np.random.default_rng(1); tree = cKDTree(v)
    occ = np.zeros(len(v)); tot = np.zeros(len(v))
    for d in norm(rng.normal(size=(20, 3))):
        facing = np.maximum(n @ d, 0); hit = np.zeros(len(v))
        for dist in (0.012, 0.025, 0.045, 0.08):
            dd, _ = tree.query(v + n * 0.006 + d * dist, distance_upper_bound=dist * 0.45)
            hit = np.maximum(hit, (dd < 1e9) * (1.0 - dist * 6))
        occ += hit * facing; tot += facing
    return np.clip(1 - occ / np.maximum(tot, 1e-6) * 1.2, 0.25, 1)


N0 = normals(REF['v'][:NB], T)
AO = smooth(vertex_ao(REF['v'][:NB], N0)[:, None], B.adj, 2)[:, 0]

for lod, (fh, fa) in (('', (0.55, 0.16)), ('_lo', (0.16, 0.05))):
    t1, u1 = decimate(headsel, fh); t2, u2 = decimate(handsel, fa)
    src, uv, tri = split(np.concatenate([t1, t2]), np.concatenate([u1, u2]), B.b.vt)
    parts['body' + lod] = dict(kind='skin', uv=uv, tri=tri, W=WC[src], ao=AO[src], pos={n: F['v'][src] for n, F in frames.items()},
                               nrm={n: normals(F['v'][:NB], T)[src] for n, F in frames.items()},
                               expr={e: d[src] for e, d in ED.items()} if not lod else None)
    print('body' + lod, len(tri))

# ------------------------------------------------------------------ atlas for hair, brows, eyes
AT = 2048
atlas = Image.new('RGBA', (AT, AT), (128, 128, 128, 0))
cells = {}
cursor = [0, 0, 0]


def place(name, img, size):
    if cursor[0] + size > AT: cursor[0] = 0; cursor[1] += cursor[2]; cursor[2] = 0
    x, y = cursor[0], cursor[1]; cursor[0] += size; cursor[2] = max(cursor[2], size)
    assert y + size <= AT, name
    atlas.paste(img.resize((size, size), Image.LANCZOS), (x, y)); cells[name] = (x, y, size)
    return cells[name]


def to_atlas(uv, cell):
    x, y, s = cell; pad = 2
    return np.stack([(x + pad + uv[:, 0] * (s - 2 * pad)) / AT, (y + pad + uv[:, 1] * (s - 2 * pad)) / AT], 1)


def grey(img, gain=1.0):
    a = np.asarray(img.convert('RGBA'), float) / 255
    l = a[..., :3] @ [0.3, 0.59, 0.11]; m = a[..., 3] > 0.3
    mean = l[m].mean() if m.any() else 0.5
    l = np.clip(0.62 + (l - mean) / max(mean, 0.05) * 0.3 * gain, 0.1, 1)
    # bleed colour into transparent texels
    if m.any():
        idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); l = l[tuple(idx)]
    return Image.fromarray((np.dstack([l, l, l, a[..., 3]]) * 255).astype(np.uint8))


def mat_of(path):
    d = os.path.dirname(path); mat = None
    for line in open(path, errors='ignore'):
        if line.startswith('material'): mat = os.path.join(d, line.split()[1])
    if not mat or not os.path.exists(mat): mat = glob.glob(d + '/*.mhmat')[0]
    out = {}
    for line in open(mat, errors='ignore'):
        t = line.split()
        if len(t) >= 2 and t[0].endswith('Texture'): out[t[0]] = os.path.join(os.path.dirname(mat), t[1])
    return out


def proxy_part(name, path, kind, fr, size, tex=None, rigid=False, expr=False, push=0.0):
    pr = read_proxy(path)
    v0, vt, faces, _ = pr['obj']
    t, tu = [], []
    for f in faces:
        for k in range(1, len(f) - 1):
            c = [f[0], f[k], f[k + 1]]; t.append([i for i, _ in c]); tu.append([j for _, j in c])
    t, tu = np.array(t), np.array(tu)
    src, uv, tri = split(t, tu, vt)
    img = tex if tex is not None else grey(Image.open(mat_of(path)['diffuseTexture']))
    cell = place(name, img, size)
    W = (WC[pr['refs']] * pr['w'][:, :, None]).sum(1)
    if rigid: W = np.zeros_like(W); W[:, KI['head']] = 1
    pos, nrm = {}, {}
    for n in fr:
        F = frames[n]; p = F['f'](B.apply(fit_proxy(pr, F['raw']), F['xf'], W=(B.W[pr['refs']] * pr['w'][:, :, None]).sum(1)))
        nn = normals(p, t)
        if push: p = p + nn * push
        pos[n] = p[src]; nrm[n] = nn[src]
    parts[name] = dict(kind=kind, uv=to_atlas(uv, cell), tri=tri, W=W[src], ao=np.ones(len(src)), pos=pos, nrm=nrm,
                       expr={e: (d[pr['refs']] * pr['w'][:, :, None]).sum(1)[src] for e, d in ED.items()} if expr else None)
    print(name, len(tri))


ALL = list(FRAMES)
HUM = ['man', 'man2', 'woman', 'woman2', 'girl']
eye = Image.open(f'{SYS}/eyes/materials/brown_eye.png').convert('RGBA')
ea = np.asarray(eye).copy(); ea[..., 3] = 255
proxy_part('eyes', f'{SYS}/eyes/low-poly/low-poly.mhclo', 'eye', ALL, 256, Image.fromarray(ea), rigid=True)
proxy_part('brow', f'{SYS}/eyebrows/eyebrow001/eyebrow001.mhclo', 'hair', HUM, 256, expr=True, push=0.001)
HAIR = {'short': ('short02', ['man', 'man2', 'apex', 'elder', 'stout']), 'short2': ('short04', ['man2', 'woman', 'woman2', 'apex', 'elder', 'stout']),
        'crop': ('short01', ['man', 'man2', 'woman']), 'bob': ('bob02', ['woman', 'girl', 'lady']), 'long': ('long01', ['man2', 'woman', 'lady']),
        'tail': ('ponytail01', ['woman2', 'lady'])}
for n, (h, fr) in HAIR.items():
    proxy_part('hair_' + n, f'{SYS}/hair/{h}/{h}.mhclo', 'hair', fr, 512)
bp = f'{SRC}/bodyparts05/clothes/'
proxy_part('beard', bp + 'wdg_scruffy_beard/wdg_scruffy_beard.mhclo', 'hair', ['man', 'man2'], 256, expr=True)
proxy_part('beard2', bp + 'rehmanpolanski_beard_viking/rehmanpolanski_beard_viking.mhclo', 'hair', ['man2'], 256, expr=True)
proxy_part('tache', bp + 'rehmanpolanski_moustache_viking/rehmanpolanski_moustache_viking.mhclo', 'hair', ['man', 'man2'], 256, expr=True)

atlas.save(f'{OUT}/hair.webp', quality=85, exact=True)

import tailor
tailor.build(sys.modules[__name__])

# ------------------------------------------------------------------ write
pk = Pack(bones=KEEP, parents=[KI[PARENT[b]] if PARENT[b] else -1 for b in KEEP], frames={}, parts={}, expr=list(EXPR))
S = 1 / 6000
for n, F in frames.items():
    g = lambda j: F['f'](B.b.joint(F['raw'], j))
    el = F['f'](F['raw'][B.b.groups['helper-l-eye']]).mean(0)
    pk.meta['frames'][n] = dict(h=F['h'], eye=np.round(el, 4).tolist(), top=round(float(F['v'][:NB, 1].max()), 4))
    pk.add('j.' + n, np.array([F['J'][b] for b in KEEP]), 'f4')
for n, p in parts.items():
    fr = list(p['pos'])
    meta = dict(kind=p['kind'], frames=fr, nv=len(p['uv']), **p.get('meta', {}))
    pk.add(n + '.uv', np.round(np.clip(p['uv'], -8, 8) * (65535 if p['kind'] != 'cloth' else 2000)), 'u2' if p['kind'] != 'cloth' else 'i2')
    pk.add(n + '.i', p['tri'], 'u2')
    j, w = top4(p['W']); pk.add(n + '.j', j, 'u1'); pk.add(n + '.w', w, 'u1')
    pk.add(n + '.ao', np.round(p['ao'] * 255), 'u1')
    if 'zone' in p: pk.add(n + '.z', p['zone'], 'u1')
    base = np.round(p['pos'][fr[0]] / S).astype(int)
    for f in fr:
        q = np.round(p['pos'][f] / S).astype(int)
        pk.add(f'{n}.p.{f}', (q - base) if f != fr[0] else q, 'i2')
    if p.get('expr'):
        m = np.where(np.max([np.linalg.norm(d, axis=1) for d in p['expr'].values()], 0) > 3e-4)[0]
        if len(m):
            pk.add(n + '.em', m, 'u2')
            for e, d in p['expr'].items(): pk.add(f'{n}.e.{e}', np.round(np.clip(d[m] / 0.00025, -127, 127)), 'i1')
    pk.meta['parts'][n] = meta
pk.save('people.bin')

# ------------------------------------------------------------------ skins
mouth = np.asarray(Image.open(f'{DATA}/textures/mpfb_inside-mouth.jpg').convert('L').resize((1024, 1024)), float)[..., None] / 255
def skin(src, name, tint=None, desat=0.0, size=1024):
    f = glob.glob(f'{SYS}/skins/{src}/*.png')[0]
    a = np.asarray(Image.open(f).convert('RGB').resize((size, size), Image.LANCZOS), float) / 255
    l = a @ [0.3, 0.59, 0.11]
    a = a * (1 - desat) + l[..., None] * desat
    if tint is not None: a = a * np.array(tint)
    a = a * (1 - mouth) + np.array([0.12, 0.04, 0.04]) * mouth
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/skin_{name}.webp', quality=82)

skin('middleage_african_male', 'dark')
skin('young_asian_male', 'tan', (0.92, 0.84, 0.78))
skin('young_african_female', 'brown', (1.25, 1.2, 1.15))
skin('middleage_caucasian_female', 'fair')
skin('young_caucasian_female', 'young')
skin('young_caucasian_male', 'pale', (1.06, 1.05, 1.08), 0.6)
skin('old_caucasian_male', 'old', (1.04, 1.02, 1.02), 0.55)
skin('young_caucasian_female2', 'pale2', (1.04, 1.03, 1.06), 0.45)
tailor.fabric(OUT)
