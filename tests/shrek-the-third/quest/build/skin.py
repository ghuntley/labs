"""Paints the buffers baked by hero.py and packs the result for the game.

  PYTHONPATH=/tmp/py python3 skin.py <pack> ...

Each texel takes its detail from a CC0 scanned surface laid along the grain of its part, then gathers wear on edges,
grime in hollows, dirt near the ground and moss on top. Output in assets/quest/hero/:
  <pack>.glb        one node per model (and <model>_lo for weaker devices)
  <pack>.webp       colour
  <pack>-n.webp     tangent normal x, y (OpenGL) and roughness
  <pack>-m.webp     occlusion, metalness, glow
"""
import sys, os, json, subprocess, importlib, glob
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../../games/shrek-the-third'))
OUT = os.path.join(GAME, 'assets/quest/hero')
WORK = os.environ.get('Q_WORK', '/tmp/qwork')

# ---------------------------------------------------------------- helpers
_rng = np.random.default_rng(11)
LAT = _rng.random((64, 64, 64)).astype(np.float32)


def vnoise(p):
    i = np.floor(p).astype(np.int32); f = (p - i).astype(np.float32); f = f * f * (3 - 2 * f)
    x, y, z = i[:, 0] & 63, i[:, 1] & 63, i[:, 2] & 63; X, Y, Z = (x + 1) & 63, (y + 1) & 63, (z + 1) & 63
    a, b, c = f[:, 0], f[:, 1], f[:, 2]
    l = lambda u, v, t: u + (v - u) * t
    return l(l(l(LAT[x, y, z], LAT[X, y, z], a), l(LAT[x, Y, z], LAT[X, Y, z], a), b), l(l(LAT[x, y, Z], LAT[X, y, Z], a), l(LAT[x, Y, Z], LAT[X, Y, Z], a), b), c)


def fbm(p, o=4):
    s, a, t = 0., .5, 0.
    for k in range(o): s = s + a * vnoise(p + k * 17.3); t += a; a *= .5; p = p * 2.03
    return (s / t).astype(np.float32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32) if isinstance(h, str) else np.asarray(h, np.float32)
def luma(c): return c[..., 0] * .2126 + c[..., 1] * .7152 + c[..., 2] * .0722
def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if (np.ndim(a) == 2 or np.ndim(b) == 2 or np.shape(a) == (3,) or np.shape(b) == (3,)) and t.ndim == 1: t = t[:, None]
    return a + (b - a) * t


def read(p, n=None, mode='RGB'):
    im = Image.open(p)
    if im.mode in ('I;16', 'I'): im = Image.fromarray((np.asarray(im, np.float32) / 257).astype(np.uint8))
    im = im.convert(mode)
    if n and im.size != (n, n): im = im.resize((n, n), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def resize(a, n, m=None):
    m = m or n
    if a.shape[0] == m and a.shape[1] == n: return a
    if a.ndim == 3: return np.dstack([resize(a[..., i], n, m) for i in range(a.shape[2])])
    return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, m), Image.BOX if n < a.shape[1] else Image.BICUBIC))


def save(a, path, q=80):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=q, method=5, exact=True)
    return os.path.getsize(path)


def recolour(c, target, keep=.3, contrast=1., mean=None):
    """Move a surface's average colour to `target`, keeping its detail."""
    t = hexc(target); mean = c.reshape(-1, 3).mean(0) if mean is None else mean
    l = luma(c)[..., None]; ml = max(float(luma(mean)), .02)
    o = t * (l / ml) * (1 - keep) + c * (t / np.maximum(mean, .02)) * keep
    return np.clip(t + (o - t) * contrast, 0, 1)


_tex = {}
def surface(asset, n=1024):
    """Tiling scan as stacked channels: r g b height rough. Grain runs down the image."""
    if asset in _tex: return _tex[asset]
    res = '1k' if os.path.exists(f'{fetch.CACHE}/{asset}/1k.ok') or not os.path.exists(f'{fetch.CACHE}/{asset}/2k.ok') else '2k'
    f = fetch.tex(asset, res)
    c = read(f['d'], n); ao = read(f['ao'], n, 'L') if 'ao' in f else np.ones((n, n), np.float32)
    r = read(f['r'], n, 'L') if 'r' in f else np.full((n, n), .7, np.float32)
    h = read(f['h'], n, 'L') if 'h' in f else luma(c)
    h = h - nd.gaussian_filter(h, n / 10, mode='wrap') * .7
    lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    lo, hi = np.percentile(r, [2, 98]); r = np.clip((r - lo) / max(hi - lo, .02), 0, 1)
    c = c * (.55 + .45 * ao[..., None])
    l = luma(c)
    if np.abs(np.diff(l, axis=0)).mean() > np.abs(np.diff(l, axis=1)).mean() * 1.15: c, h, r = (np.rot90(a) for a in (c, h, r))
    st = np.dstack([c, h, r]).astype(np.float32)
    dim = (fetch.info(asset).get('dimensions') or [1500])[0] / 1000
    _tex[asset] = dict(a=st, mean=c.reshape(-1, 3).mean(0), size=dim, mips=[st] + [resize(st, n >> k) for k in (1, 2, 3)])
    return _tex[asset]


def sample(asset, u, v, tile=None, texel=0.):
    """Bilinear lookup at (u, v) metres."""
    s = surface(asset); tile = tile or s['size']
    lvl = int(np.clip(np.floor(np.log2(max(texel / (tile / 1024), 1))), 0, 3)); a = s['mips'][lvl]; n = a.shape[0]
    x = (u / tile % 1) * n; y = (-v / tile % 1) * n
    x0 = x.astype(np.int32) % n; y0 = y.astype(np.int32) % n; x1 = (x0 + 1) % n; y1 = (y0 + 1) % n
    fx = (x - np.floor(x))[:, None]; fy = (y - np.floor(y))[:, None]
    return (a[y0, x0] * (1 - fx) + a[y0, x1] * fx) * (1 - fy) + (a[y1, x0] * (1 - fx) + a[y1, x1] * fx) * fy


# ---------------------------------------------------------------- palette
# tex: scanned source. col: average colour. keep: share of the source's own hue. k: contrast. tile: metres.
# r: roughness range. m: metal. b: relief depth in metres. wear, grime, dirt, moss, rust: amounts.
def D(kind, tex, col, **o): return {'kind': kind, 'tex': tex, 'col': col, 'r': (.6, .9), 'b': .004, 'wear': .4, 'grime': .5, **o}
PAL = {
    'oak': D('wood', 'rough_wood', '#7a5a3c', tile=1.2, r=(.6, .9), b=.006, wear=.5),
    'oldwood': D('wood', 'rough_wood', '#7c6c58', tile=1.2, r=(.7, .95), b=.008, k=1.2),
    'fine': D('wood', 'wood_table_worn', '#6a4028', tile=1., r=(.3, .55), b=.001, wear=.6),
    'plank': D('wood', 'medieval_wood', '#7a5c40', tile=1.6, r=(.65, .9), b=.008),
    'bark': D('bark', 'bark_brown_01', '#8a6c50', tile=1.4, r=(.75, .95), b=.02, wear=.1),
    'oakbark': D('bark', 'jolcham_oak_bark_01', '#6a5a48', tile=1.4, r=(.8, .95), b=.02, wear=0, keep=.5),
    'stone': D('stone', 'rock_05', '#9a8e7c', tile=1.6, r=(.75, .95), b=.012, wear=.5),
    'rock': D('stone', 'rock_face_03', '#7e7468', tile=2.5, r=(.75, .95), b=.04, wear=.2, keep=.5),
    'granite': D('stone', 'rock_face_03', '#8a7e72', tile=2.2, r=(.72, .95), b=.03, wear=.3, keep=.4, tri=True),
    'mahogany': D('wood', 'wood_cabinet_worn_long', '#4a2418', tile=1.2, r=(.25, .45), b=.0008, wear=.5, keep=.4, k=.9),
    'castiron': D('metal', 'rusty_metal_04', '#3a3a3c', tile=1., r=(.45, .75), m=.8, b=.003, wear=.6, rust=.25, keep=.1),
    'bronze': D('metal', 'rust_coarse_01', '#8a6a3c', tile=.6, r=(.35, .6), m=1., b=.0015, wear=.8, k=.7, keep=.1),
    'hide': D('cloth', 'brown_leather', '#c8a878', tile=.6, r=(.55, .8), b=.0015, wear=.2, keep=.1),
    'paper': D('plain', None, '#d8c8a0', r=(.8, .9), b=.0004, wear=0, grime=.3),
    'ivory': D('plain', None, '#e8dcc0', r=(.25, .4), b=.0002, wear=0, grime=.3),
    'ember': D('stone', 'burned_ground_01', '#3a2a22', tile=.6, r=(.8, 1.), b=.012, wear=0, grime=0),
    'iron': D('metal', 'rusty_metal_04', '#4a4a4e', tile=.8, r=(.4, .7), m=.9, b=.0015, wear=.7, rust=.35, keep=.1),
    'steel': D('metal', 'rusty_metal_04', '#9a9ca0', tile=.8, r=(.25, .45), m=1., b=.0005, wear=.5, rust=.05, k=.5, keep=.1),
    'brass': D('metal', 'rust_coarse_01', '#b08a48', tile=.6, r=(.28, .5), m=1., b=.0008, wear=.7, k=.5, keep=.1),
    'gold': D('metal', 'rust_coarse_01', '#e0b050', tile=.5, r=(.22, .4), m=1., b=.0005, wear=.5, k=.3, keep=.1, grime=.3),
    'paint': D('paint', 'wood_table_worn', '#8a2a24', tile=1.2, r=(.45, .7), b=.002, wear=.6, k=.5, keep=0),
    'shell': D('paint', 'rock_05', '#e8dcc8', tile=1.5, r=(.3, .5), b=.002, wear=.2, k=.25, keep=0, grime=.3),
    'clay': D('stone', 'worn_rock_natural_01', '#a0603c', tile=.8, r=(.7, .9), b=.002, wear=.4, k=.6),
    'cloth': D('cloth', 'rough_linen', '#b8a888', tile=.5, r=(.85, 1.), b=.0015, wear=.1, keep=0),
    'sacking': D('cloth', 'hessian_230', '#9a8058', tile=.5, r=(.9, 1.), b=.003, wear=.1),
    'velvet': D('cloth', 'velour_velvet', '#7a1a28', tile=.6, r=(.7, .9), b=.001, wear=0, keep=0),
    'leather': D('cloth', 'brown_leather', '#5a3a24', tile=.6, r=(.45, .7), b=.0015, wear=.5),
    'rope': D('rope', None, '#a08860', r=(.85, 1.), b=.004, wear=0),
    'straw': D('straw', None, '#b89850', r=(.8, 1.), b=.006, wear=0),
    'wax': D('plain', None, '#e0d0b0', r=(.4, .55), b=.0005, wear=0, grime=.2),
    'plain': D('plain', None, '#808080', r=(.5, .7), b=.0005, wear=.2),
    'dark': D('plain', None, '#0e0b09', r=(.9, 1.), b=0, wear=0, grime=0),
    'glow': D('plain', None, '#ffb860', r=(.5, .6), b=0, wear=0, grime=0, glow=1.),
    'char': D('stone', 'burned_ground_01', '#2a2420', tile=.8, r=(.8, 1.), b=.01, wear=0),
    'leaf': D('plain', None, '#4a6a2a', r=(.5, .7), b=.002, wear=0, grime=.2),
}


def paint(m, P, N, G, C, seed, ao, cav, edge, texel, S):
    """-> colour, roughness, metal, height (metres), glow for the texels of one skin."""
    n = len(P); kind = m['kind']; q = P / S
    big, mid, fine = fbm(q * 2.2 + 3), fbm(q * 9 + 7), fbm(q * 40 + 1, 3)
    u = G[:, 0] + seed * 7.3; v = G[:, 1] + seed * 3.1
    hollow = np.clip((1 - cav) * 1.8 + (1 - ao) * .5, 0, 1)
    if m.get('tex'):
        if m.get('tri'):  # laid on from three sides, for rock and other shapes without a grain
            w3 = np.abs(N) ** 4; w3 /= w3.sum(1, keepdims=True); q3 = P + seed[:, None] * 5.1; t = 0
            for ax, (i, j) in enumerate(((2, 1), (0, 2), (0, 1))): t = t + sample(m['tex'], q3[:, i], q3[:, j], m.get('tile'), texel) * w3[:, ax:ax + 1]
        else: t = sample(m['tex'], u, v, m.get('tile'), texel)
        src = surface(m['tex'])
        c = recolour(t[:, :3], m['col'], m.get('keep', .3), m.get('k', 1.), src['mean']) if m.get('col') else t[:, :3]
        h, rv = t[:, 3].copy(), t[:, 4]
        if kind == 'wood':  # end grain shows rings
            e = G[:, 2] > .5
            if e.any() and m.get('rings', True):
                rr = np.hypot(u[e] - seed[e] * 7.3 + .3, v[e] - seed[e] * 3.1 - .2) * 90 + fbm(P[e] * 20, 2) * 6
                ring = np.sin(rr) * .5 + .5; c[e] = c[e] * (.72 + .2 * ring[:, None]); h[e] = ring * .6 + .2
    else:
        c = np.tile(hexc(m['col']), (n, 1)); h = np.full(n, .5, np.float32); rv = fine
        if kind == 'rope':
            tw = np.sin((G[:, 0] + G[:, 1]) * 260) * .5 + .5; fib = fbm(np.stack([G[:, 0] * 900 + G[:, 1] * 900, G[:, 1] * 80, seed], 1), 2)
            h = tw * .7 + fib * .3; c = c * (.6 + .55 * h[:, None])
        elif kind == 'straw':
            st = fbm(np.stack([u * 220, v * 12, seed * 9], 1), 2); h = st; c = c * (.55 + .9 * st[:, None])
        else:
            c = c * (.92 + .16 * mid[:, None]); h = .5 + (fine - .5) * .5
    c = c * C
    c = c * (1 + (seed[:, None] - .5) * m.get('vary', .16)) * (.88 + .24 * big[:, None])
    r0, r1 = m['r']; r = r0 + (r1 - r0) * rv; r = r + (mid - .5) * .12
    met = np.full(n, m.get('m', 0.), np.float32); H = (h - .5) * m['b']
    wear, grime = m.get('wear', .4), m.get('grime', .5)
    w = np.clip(edge * (.4 + wear) * 1.6 + (fine - .5) * 1.2 + (mid - .5) * .8 - .35, 0, 1) * min(1, wear * 1.5) if wear else np.zeros(n, np.float32)
    w = ss(.15, .6, w)
    if kind == 'wood':
        c = mix(c, np.clip(c * 1.35 + .05, 0, 1), w * .7); r = r - w * .15
    elif kind == 'stone':
        c = mix(c, np.clip(c * 1.25 + .03, 0, 1), w * .6)
    elif kind == 'paint':
        under = sample('rough_wood', u, v, 1.2, texel)
        bare = recolour(under[:, :3], m.get('under', '#8a6a48'), .3, 1., surface('rough_wood')['mean'])
        c = mix(c, bare, w); r = mix(r, .8, w); H = H - w * .0015
    elif kind == 'metal':
        rust = m.get('rust', 0)
        if rust:
            t = sample('rust_coarse_01', u, v, .7, texel)
            k = ss(.62 - rust * .5, .8 - rust * .5, mid * .6 + fine * .4 + hollow * .35 - w * .4)
            c = mix(c, t[:, :3] * np.array([.95, .75, .65], np.float32), k); met = met * (1 - k * .9); r = mix(r, .9, k); H = H + k * (t[:, 3] - .3) * .002
        c = mix(c, np.clip(c * 1.6 + .12, 0, 1), w * .8); r = r - w * .15; met = np.maximum(met, w)
        c = c * (1 - hollow[:, None] * .45 * grime * 1.5); r = r + hollow * .2
    elif kind == 'cloth':
        c = mix(c, np.clip(c * 1.2 + .03, 0, 1), w * .5)
    # grime in hollows and creases, streaks down upright faces
    if grime:
        streak = fbm(q * np.array([14, 1.2, 14], np.float32) + 5, 3)
        g = np.clip(hollow * .9 + (1 - h) ** 2 * .5 + ss(.55, .8, streak) * .3 * (1 - np.abs(N[:, 1])) + ss(.55, .8, big) * .25, 0, 1) * grime
        c = c * (1 - g[:, None] * np.array([.5, .55, .62], np.float32)); r = mix(r, np.maximum(r, .85), g * .7); met = met * (1 - g * .5)
    dirt = m.get('dirt', 0)
    if dirt:
        k = ss(m.get('dirtH', .5), 0, P[:, 1] + (mid - .5) * .4) * dirt
        c = mix(c, hexc(m.get('dirtCol', '#4a3a2a')) * (.7 + .6 * fine[:, None]), k * .8); r = mix(r, .95, k); met = met * (1 - k)
    moss = m.get('moss', 0)
    if moss:
        t = sample('forest_leaves_02', P[:, 0] + P[:, 1] * .5, P[:, 2] + P[:, 1] * .7, 1.2, texel)
        k = ss(.55, .7, big * .5 + mid * .35 + np.maximum(N[:, 1], 0) * .3 + hollow * .2 + (moss - .5) * .5 - h * .1)
        mc = recolour(t[:, :3], m.get('mossCol', '#5a6a28'), .2, 1.2, surface('forest_leaves_02')['mean'])
        c = mix(c, mc, k); r = mix(r, .95, k); met = met * (1 - k); H = H + k * (.004 + t[:, 3] * .006)
    glow = np.full(n, m.get('glow', 0.), np.float32)
    return np.clip(c, 0, 1), np.clip(r, .05, 1), np.clip(met, 0, 1), H, glow


# ---------------------------------------------------------------- composing
def dilate(a, mask):
    idx = nd.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return a[idx[0], idx[1]]


def painted(info, g):
    cfg = info['cfg']; ids = np.round(g['id'][..., 0]).astype(int); sel = ids > 0; size = ids.shape[0]
    P, N, G, C = g['rp'][sel], g['rn'][sel], g['rf'][sel], g['rc'][sel]
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
    wmask = nd.gaussian_filter(sel.astype(np.float32), 1.2)
    soft = lambda a: (nd.gaussian_filter(np.where(sel, a, 0).astype(np.float32), 1.2) / np.maximum(wmask, 1e-3))[sel]
    ao, cav = soft(g['ao']), soft(g['cav'])
    edge = np.clip((1 - soft(g['edge'])) * 14, 0, 1) * ss(.55, .85, cav) if 'edge' in g else np.zeros_like(ao)
    V, UV = g['P'], g['UV']
    wa = np.linalg.norm(np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]), axis=1).sum()
    e1, e2 = UV[:, 1] - UV[:, 0], UV[:, 2] - UV[:, 0]; ua = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum()
    texel = float(np.sqrt(wa / ua) / size); print(f'  {1 / texel:.0f} texels per metre')
    mid, obj, seed = ids[sel] - 1, np.round(g['id'][..., 1][sel]).astype(int), g['id'][..., 2][sel]
    n = len(P); col = np.zeros((n, 3), np.float32); R, M, H, E = (np.zeros(n, np.float32) for _ in range(4))
    names = np.empty(n, object)
    for i, s in enumerate(info['skins']):
        k = mid == i
        if not k.any(): continue
        m = {**PAL[s['skin']], **cfg.get('all', {}), **s}
        col[k], R[k], M[k], H[k], E[k] = paint(m, P[k], N[k], G[k], C[k], seed[k], ao[k], cav[k], edge[k], texel, cfg.get('scale', 1.))
        names[k] = s.get('tag', s['skin'])
    ctx = dict(P=P, N=N, G=G, C=col, R=R, M=M, H=H, E=E, ao=ao, cav=cav, edge=edge, seed=seed, mat=names, obj=np.array([o['name'] for o in info['objs']])[obj], texel=texel)
    if cfg.get('deco'):
        mod, fn = cfg['deco'].split('.'); getattr(importlib.import_module(mod), fn)(ctx)
    col, R, M, H, E = ctx['C'], ctx['R'], ctx['M'], ctx['H'], ctx['E']
    def img(a):
        o = np.zeros((size, size) + a.shape[1:], np.float32); o[sel] = a; return dilate(o, sel)
    Hm = img(H / texel) * cfg.get('bump', 1.)
    dx = nd.sobel(Hm, 1) / 8; dy = nd.sobel(Hm, 0) / 8
    inner = nd.binary_erosion(sel, iterations=1)
    nx, ny = np.clip(-dx, -2, 2) * inner, np.clip(dy, -2, 2) * inner
    l = np.sqrt(nx * nx + ny * ny + 1)
    occ = np.clip(.25 + .75 * ao, 0, 1) * (.7 + .3 * cav)
    A = img(np.clip(col, 0, 1) * (.8 + .2 * ao[:, None]))
    NM = img(np.stack([nx[sel] / l[sel] * .5 + .5, ny[sel] / l[sel] * .5 + .5, np.clip(R, .05, 1)], 1))
    MM = img(np.stack([occ, np.clip(M, 0, 1), np.clip(E, 0, 1)], 1))
    return A, NM, MM


def scanned(s):
    n, src, gr = s['px'], s['src'], s['grade']
    c = read(src['d'], n)
    nm = read(src['n'], n) if src['n'] else np.tile(np.float32([.5, .5, 1]), (n, n, 1))
    if src['arm']:
        arm = read(src['arm'], n)
        if '_arm' not in os.path.basename(src['arm']): arm = np.dstack([np.ones((n, n), np.float32), arm[..., 1], np.zeros((n, n), np.float32)])
    else: arm = np.tile(np.float32([1, .7, 0]), (n, n, 1))
    ao, r, met = arm[..., 0], arm[..., 1], arm[..., 2] * src['metal']
    if gr.get('col'): c = recolour(c, gr['col'], gr.get('keep', .5), gr.get('k', 1.))
    elif 'k' in gr: mean = c.reshape(-1, 3).mean(0); c = mean + (c - mean) * gr['k']
    if 'sat' in gr: l = luma(c)[..., None]; c = l + (c - l) * gr['sat']
    c = np.clip(c * gr.get('gain', 1.) * np.array(gr.get('mul', [1, 1, 1]), np.float32), 0, 1)
    if 'rough' in gr: lo, hi = gr['rough']; a, b = np.percentile(r, [2, 98]); r = lo + (hi - lo) * np.clip((r - a) / max(b - a, .02), 0, 1)
    met = met * gr.get('metal', 1.)
    A = c * (.8 + .2 * ao[..., None])
    if src['alpha']:
        f = fetch.files(s['asset']); key = next((k for k in f if k.lower() == 'alpha'), None)
        if key:
            p = f'{fetch.CACHE}/{s["asset"]}/alpha.png'
            if not os.path.exists(p): e = f[key]['1k']; fetch.get((e.get('png') or e['jpg'])['url'], p)
            A = np.dstack([A, read(p, n, 'L')])
    return A, np.dstack([nm[..., 0], nm[..., 1], np.clip(r, .08, 1)]), np.dstack([.3 + .7 * ao, met, np.zeros_like(ao)])


def layout(sizes):
    """Pack squares into the smallest power-of-two sheet. -> (W, H, [(x, y)])"""
    unit = min(sizes); order = sorted(range(len(sizes)), key=lambda i: -sizes[i])
    for W, H in ((512, 512), (1024, 512), (1024, 1024), (2048, 1024), (2048, 2048), (4096, 2048), (4096, 4096)):
        if max(sizes) > H: continue
        grid = np.zeros((H // unit, W // unit), bool); at = {}
        for i in order:
            k = sizes[i] // unit
            spot = next(((x, y) for y in range(0, grid.shape[0] - k + 1, k) for x in range(0, grid.shape[1] - k + 1, k) if not grid[y:y + k, x:x + k].any()), None)
            if not spot: break
            grid[spot[1]:spot[1] + k, spot[0]:spot[0] + k] = True; at[i] = (spot[0] * unit, spot[1] * unit)
        else: return W, H, [at[i] for i in range(len(sizes))]
    raise RuntimeError('atlas too large')


def run(name):
    info = json.load(open(f'{WORK}/{name}.json')); g = np.load(f'{WORK}/{name}.npz'); cfg = info['cfg']
    print(name)
    tiles, keys, meshes = [], {}, {}
    def add(nm, P, N, UV, tile, meta):
        e = meshes.setdefault(nm, dict(parts=[], meta=meta)); e['parts'].append((P, N, UV, tile))
    if info['objs']:
        A, NM, MM = painted(info, g); o = cfg['out']
        tiles.append(tuple(resize(a, o) for a in (A, NM, MM)))
        for i, ob in enumerate(info['objs']):
            k = g['O'] == i; add(ob['name'], g['P'][k], g['N'][k], g['UV'][k], 0, ob['meta'])
    for s in info['scans']:
        key = s['key'] + json.dumps(s['grade'], sort_keys=True)
        if key not in keys: keys[key] = len(tiles); tiles.append(scanned(s))
        i = s['i']; add(s['name'], g[f's{i}P'], g[f's{i}N'], g[f's{i}UV'], keys[key], s['meta'])
    sizes = [t[0].shape[0] for t in tiles]
    W, H, at = (sizes[0], sizes[0], [(0, 0)]) if len(tiles) == 1 else layout(sizes)
    ch = max(t[0].shape[2] for t in tiles)
    A = np.zeros((H, W, ch), np.float32); A[..., :] = .4
    if ch == 4: A[..., 3] = 1
    NM = np.tile(np.float32([.5, .5, .8]), (H, W, 1)); MM = np.tile(np.float32([1, 0, 0]), (H, W, 1))
    for (a, n, m), (x, y), s in zip(tiles, at, sizes):
        A[y:y + s, x:x + s, :a.shape[2]] = a; NM[y:y + s, x:x + s] = n; MM[y:y + s, x:x + s] = m
    ns = cfg.get('nscale', 1.)
    total = save(A, f'{OUT}/{name}.webp', cfg.get('q', 80))
    total += save(resize(NM, int(W * ns), int(H * ns)), f'{OUT}/{name}-n.webp', cfg.get('nq', 78))
    total += save(resize(MM, W // 2, H // 2), f'{OUT}/{name}-m.webp', 80)
    # geometry for heropack.mjs
    head = dict(name=name, lod=cfg.get('lod', .35), glow=bool(MM[..., 2].max() > .02), alpha=ch == 4, objs=[], extra=cfg.get('extra', {}))
    blob = bytearray()
    for nm, e in meshes.items():
        P = np.concatenate([p[0] for p in e['parts']]).reshape(-1, 3); N = np.concatenate([p[1] for p in e['parts']]).reshape(-1, 3); U = []
        for _, _, uv, t in e['parts']:
            (x, y), s = at[t], sizes[t]; uv = uv.reshape(-1, 2)
            if len(tiles) > 1: uv = np.clip(uv, .5 / s, 1 - .5 / s)
            U.append(np.stack([(x + uv[:, 0] * s) / W, (y + uv[:, 1] * s) / H], 1))
        U = np.concatenate(U)
        d = np.hstack([P, N, U]).astype(np.float32)
        key = np.round(d * [20000, 20000, 20000, 200, 200, 200, 30000, 30000]).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        v = d[first]; idx = inv.reshape(-1).astype(np.uint32)
        head['objs'].append(dict(name=nm, nv=len(v), ni=len(idx), off=len(blob), meta=e['meta']))
        blob += v.tobytes() + idx.tobytes()
    json.dump(head, open(f'{WORK}/{name}.mesh.json', 'w')); open(f'{WORK}/{name}.mesh.bin', 'wb').write(blob)
    subprocess.run(['node', os.path.join(HERE, 'heropack.mjs'), f'{WORK}/{name}', f'{OUT}/{name}.glb'], check=True)
    total += os.path.getsize(f'{OUT}/{name}.glb')
    manifest(name, dict(glow=head['glow'], alpha=head['alpha'], models=list(meshes), src=sorted({s['asset'] for s in info['scans']} | {({**PAL[s['skin']], **s}).get('tex') for s in info['skins']} - {None}), **head['extra']))
    print(f'HERO {name}: {W}x{H}, {sum(o["ni"] for o in head["objs"]) // 3} tris, {total // 1024} KB')


def manifest(name, entry, table='PACKS'):
    p = os.path.join(GAME, 'story/quest/kit/heromap.js'); cur = {'PACKS': {}, 'SURF': {}}
    if os.path.exists(p):
        import re
        for k, body in re.findall(r'export const (\w+) = (\{.*?\});\n', open(p).read(), re.S): cur[k] = json.loads(body)
    cur[table][name] = entry
    txt = '// Written by tests/shrek-the-third/quest/build/skin.py and surf.py.\n'
    for k, v in cur.items(): txt += f'export const {k} = {{\n' + ',\n'.join(f'"{n}": {json.dumps(e)}' for n, e in sorted(v.items())) + '\n};\n'
    open(p, 'w').write(txt)


if __name__ == '__main__':
    for n in sys.argv[1:]: run(n)
