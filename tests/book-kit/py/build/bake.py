"""Turns an authored model into a game-ready prop.

    model = bake.finish(g, 'chest_oak', res=1024)

Unique UVs, high-to-low transfer of normals and materials, occlusion, curvature, edge wear, cavity dirt,
dust and scratches, all composed into one PBR texture set. Then LODs, colliders and placement surfaces.
"""
import math, os, functools
import numpy as np, cv2
import kitgeo
from . import geo, trace, uvmap, texlib
from .geo import norm, A
from .common import lin, srgb2lin, lin2srgb, load_img, r3, seed_of
from .asset import Model, TexSet, prop_params, make_lods
from .texlib import sstep, sample, LUM

SEPARATE = ('glass', 'unlit', 'cutout', 'decal', 'foliage', 'flame')
DEFAULT_TEX = dict(paint='paintmetal', wood='wood', metal='metal', stone='stone', cloth='fabric', leather='leather', plastic='plastic',
                   ceramic='ceramic', paper='paper', wax='wax', flat=None, glow=None)
SURF_FINISH = dict(brick='stone', stone='stone', concrete='stone', plaster='stone', marble='stone', tile='ceramic', wood='wood', fabric='cloth',
                   leather='leather', metal='metal', painted='paint', rust='metal', panel='paint', rubber='plastic', plastic='plastic',
                   ceramic='ceramic', paper='paper', rock='stone', ground='stone', bark='wood')


# ------------------------------------------------------------------ flattening
class Soup:
    """All parts in one indexed mesh with per-triangle part ids."""
    def __init__(s, parts):
        s.parts = parts; s.mats = []; mk = {}
        P, N, UV, C, I, T = [], [], [], [], [], []; off = 0; s.pmat = []
        s.hasc = any(p.mesh.C is not None for p in parts)
        for i, p in enumerate(parts):
            m = p.mesh
            if p.mat.key not in mk: mk[p.mat.key] = len(s.mats); s.mats.append(p.mat)
            s.pmat.append(mk[p.mat.key])
            P.append(m.P); N.append(m.N); UV.append(m.UV); I.append(m.I + off); T.append(np.full(len(m.I), i))
            C.append(m.C[:, :3] if m.C is not None else np.ones((len(m.P), 3))); off += len(m.P)
        s.P, s.N, s.UV, s.C = (np.concatenate(a).astype(np.float64) for a in (P, N, UV, C))
        s.I = np.concatenate(I).astype(np.int64); s.T = np.concatenate(T); s.pmat = np.array(s.pmat)
        a, b, c = s.P[s.I[:, 0]], s.P[s.I[:, 1]], s.P[s.I[:, 2]]
        ok = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-11
        s.I, s.T = s.I[ok], s.T[ok]
        # per-part frame for projection: rotation into the part and its extents
        s.F, s.ext, s.cen = [], [], []
        for p in parts:
            F = p.F if p.F is not None else np.eye(4)
            R = F[:3, :3] / np.maximum(np.linalg.norm(F[:3, :3], axis=0), 1e-9)
            L = (p.mesh.P - F[:3, 3]) @ R
            lo, hi = L.min(0), L.max(0)
            s.F.append(np.c_[R, F[:3, 3]]); s.ext.append(hi - lo); s.cen.append((lo + hi) / 2)
        s.F, s.ext, s.cen = np.array(s.F), np.array(s.ext), np.array(s.cen)

    def fn(s):
        a, b, c = s.P[s.I[:, 0]], s.P[s.I[:, 1]], s.P[s.I[:, 2]]; return norm(np.cross(b - a, c - a))


@functools.lru_cache(maxsize=64)
def _image(path):
    if path.startswith('art:'):
        from . import art
        return art.get(path[4:])
    from PIL import Image
    im = Image.open(path); a = load_img(path, 'RGBA' if 'A' in im.mode else 'RGB')
    out = dict(c=srgb2lin(a[..., :3]))
    if a.shape[2] == 4: out['a'] = a[..., 3]
    return out


def _frames(N, ax_u):
    """Tangent frame on N with u along ax_u."""
    t = ax_u - N * (ax_u * N).sum(1, keepdims=True)
    l = np.linalg.norm(t, axis=1, keepdims=True)
    alt = np.cross(N, [0.31, 0.83, 0.46]); alt = norm(alt)
    t = np.where(l > 1e-3, t / np.maximum(l, 1e-9), alt)
    return t, np.cross(N, t)


def _project(S, pid, P, N, size, grain, offset):
    """Planar projection in each part's own frame. Returns uv (v down) and the world directions of +u and image-up."""
    F = S.F[pid]; R = F[:, :, :3]; o = F[:, :, 3]
    L = np.einsum('nij,ni->nj', R, P - o) - S.cen[pid]
    Ln = np.einsum('nij,ni->nj', R, N)
    dom = np.abs(Ln).argmax(1)
    ext = S.ext[pid]
    # candidate axes per dominant axis
    others = np.array([[2, 1], [0, 2], [0, 1]])[dom]
    a0, a1 = others[:, 0], others[:, 1]
    if grain:
        rows = np.arange(len(P))
        e0, e1 = ext[rows, a0], ext[rows, a1]
        along = np.where(e0 >= e1, a0, a1) if grain[0] == 'auto' else np.where(a0 == grain[0], a0, np.where(a1 == grain[0], a1, np.where(e0 >= e1, a0, a1)))
        across = np.where(along == a0, a1, a0)
        # image grain vertical -> image v follows `along`
        ua, va = (across, along) if grain[1] == 'v' else (along, across)
    else: ua, va = a0, a1
    rows = np.arange(len(P))
    uv = np.c_[L[rows, ua], -L[rows, va]] / size + offset[pid]
    U = R[rows, :, ua]; V = R[rows, :, va]
    return uv, U, V


def _tri(img, P, N, size, off=0.0):
    """Triplanar sample of a tiling image."""
    w = np.abs(N) ** 4; w /= w.sum(1, keepdims=True) + 1e-9
    q = P / size + off
    return (sample(img, q[:, [2, 1]]) * w[:, :1] + sample(img, q[:, [0, 2]] + 0.37) * w[:, 1:2] + sample(img, q[:, [0, 1]] + 0.71) * w[:, 2:3])


def _mix(a, b, t):
    t = np.asarray(t)
    if t.ndim == 1 and (np.ndim(a) == 2 or np.ndim(b) == 2 or (np.ndim(b) == 1 and len(b) == 3 and np.ndim(a) == 2)): t = t[:, None]
    return a + (b - a) * t


# ------------------------------------------------------------------ shading one finish
def shade(m, S, k, X, opts):
    """Evaluate finish m at samples k. Fills X outputs."""
    kind = m.kind
    if kind == 'surface': kind = SURF_FINISH.get(m.get('base'), 'stone')
    P, N, pid = X['P'][k], X['N'][k], X['pid'][k]
    n = len(P); age = opts['age']
    wear = min(1.0, m.get('wear', 0.25) * age * opts['wear']); dirt = min(1.0, m.get('dirt', 0.3) * age * opts['dirt'])
    base = np.tile(np.float32(m.color), (n, 1)); rough = np.full(n, m.rough, np.float32); metal = np.full(n, m.metal, np.float32)
    emit = np.zeros((n, 3), np.float32); Nb = N.copy(); alpha = np.ones(n, np.float32)
    ao, cav, edge, crease, up = X['ao'][k], X['cav'][k], X['edge'][k], X['crease'][k], X['up'][k]
    gs = opts['gscale'] * m.get('gscale', 1.0)
    G = _tri(texlib.grunge(), P, N, gs, 0.13 * (seed_of(m.key) % 7))
    G2 = _tri(texlib.grunge(), P, N, gs * 0.31, 0.5)
    broad, chip, scr, smudge = G[:, 0], G[:, 1] * 0.6 + G2[:, 1] * 0.4, np.maximum(G[:, 2], G2[:, 2] * 0.6), G[:, 3]
    chip = np.clip((chip - 0.5) * 1.5 + 0.5, 0, 1)
    detail = np.ones(n, np.float32)

    if m.kind == 'image' or m.get('image'):
        im = _image(m.get('image')); uv = X['UV'][k] * [1, -1] + [0, 1]
        if 'rect' in m.k:
            r = m.k['rect']; uv = np.c_[r[0] + uv[:, 0] * (r[2] - r[0]), r[1] + uv[:, 1] * (r[3] - r[1])]
        c = sample(im['c'], uv, m.get('wrap', False)) * np.float32(m.color)
        if m.emit > 0 and m.get('screen', True) and kind == 'image':
            emit = c * m.emit; base = c * 0.08
        else: base = c
        if 'r' in im: rough = sample(im['r'], uv, False)
        if 'm' in im: metal = sample(im['m'], uv, False)
        if 'e' in im: emit = sample(im['e'], uv, False) * (m.emit or 1.0)
        if 'a' in im: alpha = sample(im['a'], uv, False)
        if 'n' in im:
            t = sample(im['n'], uv, False); T, B = X['sT'][k], X['sB'][k]
            Nb = norm(T * t[:, :1] + B * t[:, 1:2] + N * t[:, 2:3])
        detail = (c @ LUM) / max(float((im['c'] @ LUM).mean()), 1e-3)
        wear = m.get('wear', 0.0) * age; dirt = m.get('dirt', 0.15) * age
        kind = m.get('as', 'image')

    tex = m.get('tex', DEFAULT_TEX.get(kind))
    if m.kind == 'metal' and 'tex' not in m.k:
        tex = 'brass' if m.get('tarnish') else 'forged' if m.get('rust') else 'brushed' if m.rough < 0.3 else 'metal'
    if m.kind == 'paint' and m.get('grain') and 'tex' not in m.k: tex = 'wood'
    if m.kind == 'ceramic' and m.rough > 0.5 and 'tex' not in m.k: tex = 'clay'
    if m.kind == 'plastic' and m.rough > 0.65 and 'tex' not in m.k: tex = 'rubber'
    if kind == 'image': tex = m.get('tex')
    if tex:
        L = texlib.layer(tex)
        g = m.get('grain', 'auto' if L['grain'] else None)
        grain = None
        if g and L['grain']: grain = ({'x': 0, 'y': 1, 'z': 2}.get(g, 'auto'), L['grain'])
        size = L['size'] * m.scale * opts['tscale']
        uv, U, V = _project(S, pid, P, N, size, grain, X['off'])
        d = sample(L['d'], uv); con = L['con'] * m.get('con', 1.0)
        if m.kind == 'paint' and m.get('grain'): con *= 0.25
        detail = 1 + (d[:, 0] - 1) * con
        if m.get('keep'): base = sample(L['rgb'], uv) * np.float32(m.color)
        else:
            ch = sample(L['c'], uv); base = base * detail[:, None] * (1 + (ch - 1) * min(1, con) * (0.8 if kind in ('wood', 'stone', 'leather') else 0.3))
        rough = rough + d[:, 1] * m.get('rvar', 1.0) * (0.6 + 0.6 * con)
        bump = L['bump'] * m.get('bump', 1.0)
        T, B = _frames(Nb, U); sgn = np.sign((B * V).sum(1, keepdims=True) + 1e-9)
        Nb = norm(Nb + (T * d[:, 2:3] + B * sgn * d[:, 3:4]) * bump)

    if S.hasc: base = base * X['C'][k]
    # per-part variation so that repeated boards and panels differ
    var = m.get('var', 0.06 if kind in ('wood', 'stone', 'leather') else 0.025 if kind in ('paint', 'metal', 'plastic', 'cloth') else 0)
    if var: base = base * (1 + (X['pv'][pid] - 0.5) * 2 * var)[:, None]
    base = base * (1 + (broad - 0.5) * 0.16 * min(1.5, age) * (0 if kind in ('glow', 'flat') else 1))[:, None]

    h = X['h'][k]
    exposed = np.clip(edge * (0.35 + 1.3 * chip) + (X['cvx'][k] * 0.6), 0, 1.5)
    occl = np.clip((1 - cav) * 1.6 + (1 - ao) * 0.7 + crease * 0.5, 0, 1)
    grime = sstep(0.25, 0.95, occl * (0.55 + 0.9 * broad) + (1 - sstep(0, 0.25, h)) * 0.35 * opts['ground'] * broad) * dirt
    dirtc = np.float32(lin(opts.get('dirt_color', '#3a3228')))

    if kind == 'paint':
        thr = 1.05 - wear * 0.95
        w = sstep(thr, thr + 0.08, exposed + scr * wear * 0.5) if wear > 0 else np.zeros(n)
        rim = sstep(thr - 0.12, thr, exposed) - w if wear > 0 else np.zeros(n)
        under = np.float32(m.get('under', [0.3, 0.3, 0.3])); um = m.get('under_metal', 1.0)
        base = base * (1 - 0.25 * np.clip(rim, 0, 1))[:, None]
        base = _mix(base, under * (0.8 + 0.4 * G2[:, :1]), w)
        metal = _mix(metal, um, w); rough = _mix(rough, 0.32 if um > 0.5 else 0.7, w)
        rough = rough + (smudge - 0.5) * 0.14 * age + scr * 0.1 * wear
        Nb = norm(Nb + (G2[:, :3] - 0.5) * 0.25 * w[:, None])
    elif kind == 'metal':
        w = sstep(0.3, 1.0, exposed) * min(1, wear * 1.6)
        if m.get('tarnish'):
            t = np.clip(occl * 1.2 + (broad - 0.45) * 0.9, 0, 1) * (0.4 + dirt) * (1 - w)
            base = _mix(base, base * np.float32([0.32, 0.27, 0.2]), t * 0.85); rough = rough + t * 0.25
        base = _mix(base, np.minimum(base * 1.35 + 0.06, 0.95), w * 0.8); rough = rough - w * 0.12
        metal = _mix(metal, 1.0, w)
        rough = rough + (smudge - 0.5) * 0.16 * age + scr * 0.12
        rust = m.get('rust', 0) * age
        if rust > 0:
            R = texlib.layer('rust'); uv, _, _ = _project(S, pid, P, N, R['size'], None, X['off'])
            rc = sample(R['rgb'], uv) * 1.3
            r = sstep(1.15 - rust * 0.7, 1.35 - rust * 0.7, occl * 0.6 + chip * 0.5 + broad * 0.4 - w * 0.5)
            base = _mix(base, rc, r); metal = _mix(metal, 0.1, r); rough = _mix(rough, 0.85, r)
    elif kind == 'wood':
        w = sstep(0.25, 1.1, exposed) * min(1, wear * 1.8)
        lum = (base @ LUM)[:, None]
        rubbed = np.minimum((base * 0.6 + lum * 0.4) * 1.7 + 0.015, 0.8)
        base = _mix(base, rubbed, w * 0.75); rough = rough + w * 0.08 - w * (0.15 if m.rough > 0.6 else 0)
        rough = rough + (smudge - 0.5) * 0.12 * age + scr * 0.08 * wear
    elif kind == 'leather':
        w = sstep(0.2, 1.1, exposed) * min(1, wear * 1.6)
        base = _mix(base, np.minimum(base * 1.8 + 0.02, 0.7), w * 0.6); rough = rough - w * 0.1
    elif kind in ('cloth',):
        w = sstep(0.3, 1.2, exposed) * wear
        lum = (base @ LUM)[:, None]; base = _mix(base, lum * 1.3 + 0.02, w * 0.5)
    elif kind in ('stone', 'ceramic'):
        w = sstep(0.3, 1.1, exposed) * min(1, wear * 1.5)
        base = _mix(base, np.minimum(base * 1.3 + 0.02, 0.85), w * 0.6)
        if kind == 'ceramic' and m.rough < 0.4:
            c = sstep(1.0, 1.1, exposed * wear * 3); base = _mix(base, np.float32([0.5, 0.45, 0.38]), c); rough = _mix(rough, 0.7, c)
        rough = rough + (smudge - 0.5) * 0.08 * age
    elif kind == 'plastic':
        w = sstep(0.3, 1.1, exposed) * min(1, wear * 2)
        base = _mix(base, np.minimum(base * 1.25 + 0.02, 0.85), w * 0.5)
        rough = rough + (smudge - 0.5) * 0.14 * age + scr * 0.15 * min(1, wear * 3) + w * 0.1
    elif kind == 'paper':
        base = base * (1 - 0.12 * sstep(0.4, 1.0, broad) * age)[:, None] * np.float32([1, 0.99, 0.96])

    if kind == 'glow':
        emit = np.tile(np.float32(m.color) * m.emit, (n, 1)); base = base * 0.2; rough[:] = 0.4
    else:
        if m.emit > 0 and kind != 'image' and m.kind != 'image': emit = base * m.emit
        if m.get('glow'): emit = emit + np.float32(lin(m.get('glow'))) * m.get('glow_e', 1.0) * (detail[:, None] ** 2) * (X['C'][k] if S.hasc else 1)
        g = grime[:, None] if n else grime
        base = base * (1 - 0.55 * g) + dirtc * 0.25 * g * (1 - metal[:, None] * 0.5)
        rough = rough + grime * 0.25; metal = metal * (1 - grime * 0.6)
        dust = opts['dust'] * m.get('dust', 1.0)
        if dust > 0:
            dd = sstep(0.55, 0.95, N[:, 1]) * up * sstep(0.2, 0.9, broad * 0.7 + occl * 0.6) * dust
            base = _mix(base, np.float32(lin('#8a8276')), dd * 0.5); rough = _mix(rough, 0.9, dd * 0.7); metal = metal * (1 - dd * 0.6)

    X['alb'][k] = np.clip(base, 0.0, 1.0); X['rough'][k] = np.clip(rough, 0.04, 1); X['metal'][k] = np.clip(metal, 0, 1)
    X['emit'][k] = emit; X['Nb'][k] = Nb; X['alpha'][k] = alpha


def _decals(X, decals):
    for d in decals:
        im = _image(d['image']); c, n, u = A(d['pos']), norm(d['normal']), A(d.get('up', (0, 1, 0)))
        if abs(n @ norm(u)) > 0.99: u = A((0, 0, -1))
        r = norm(np.cross(u, n)); u = np.cross(n, r)
        w, h = d['size'] if np.ndim(d['size']) else (d['size'], d['size'] * im['c'].shape[0] / im['c'].shape[1])
        rel = X['P'] - c; x, y, z = rel @ r / w + 0.5, 0.5 - rel @ u / h, rel @ n
        k = np.nonzero((x > 0) & (x < 1) & (y > 0) & (y < 1) & (np.abs(z) < d.get('depth', 0.05)) & (X['N'] @ n > 0.5))[0]
        if not len(k): continue
        uv = np.c_[x[k], y[k]]
        a = (sample(im['a'], uv, False) if 'a' in im else np.ones(len(k))) * d.get('opacity', 1.0)
        if d.get('wear', 0.3): a = a * (1 - sstep(0.6, 1.0, X['edge'][k] + _tri(texlib.grunge(), X['P'][k], X['N'][k], 0.4)[:, 1] * 0.6) * d.get('wear', 0.3))
        col = sample(im['c'], uv, False) * (np.float32(lin(d['color'])) if d.get('color') is not None else 1)
        X['alb'][k] = _mix(X['alb'][k], col, a)
        X['rough'][k] = _mix(X['rough'][k], d.get('rough', 0.5), a); X['metal'][k] = _mix(X['metal'][k], d.get('metal', 0.0), a)
        if d.get('emit'): X['emit'][k] = _mix(X['emit'][k], col * d['emit'], a)
        if 'n' in im:
            t = sample(im['n'], uv, False); nn = norm(r * t[:, :1] + u * t[:, 1:2] + X['Nb'][k] * t[:, 2:3]); X['Nb'][k] = norm(_mix(X['Nb'][k], nn, a))


def _blur(R, v, s):
    """Blur samples inside the atlas without bleeding across empty space."""
    if s <= 0: return v
    m = R['mask'].astype(np.float32); a = R['img'](v)
    num = cv2.GaussianBlur(a, (0, 0), s); den = cv2.GaussianBlur(m, (0, 0), s)
    out = num / np.maximum(den, 1e-4)[(...,) + (None,) * (a.ndim - 2)]
    return out[R['ys'], R['xs']]


def _reduce(S, target):
    """Simplified copy of a soup for use as the low mesh."""
    km = kitgeo.Mesh(S.P, S.I, nrm=S.N)
    I, _ = kitgeo.simplify(km, target, err=0.05, flags=kitgeo.PERMISSIVE, weights={'nrm': 0.3})
    if len(I) > target * 1.3: I, _ = kitgeo.simplify(km, target, err=0.2, flags=kitgeo.PERMISSIVE | kitgeo.PRUNE, weights={'nrm': 0.1})
    return I


def _ground(lo, hi, mount):
    e = float(max(hi - lo)) * 3; c = (lo + hi) / 2
    if mount in ('floor', 'surface'):
        y = lo[1] - 0.001; return np.array([[c[0] - e, y, c[2] - e], [c[0] - e, y, c[2] + e], [c[0] + e, y, c[2] + e], [c[0] + e, y, c[2] - e]])
    if mount == 'wall':
        z = lo[2] - 0.001; return np.array([[c[0] - e, c[1] - e, z], [c[0] + e, c[1] - e, z], [c[0] + e, c[1] + e, z], [c[0] - e, c[1] + e, z]])
    if mount == 'ceiling':
        y = hi[1] + 0.001; return np.array([[c[0] - e, y, c[2] - e], [c[0] + e, y, c[2] - e], [c[0] + e, y, c[2] + e], [c[0] - e, y, c[2] + e]])
    return None


def bake_textures(parts, hi_parts=(), res=1024, tris=None, high=None, mount='floor', age=1.0, wear=1.0, dirt=1.0, dust=0.15, decals=(),
                  ao=None, edge=None, bevel=None, cage=None, spp=32, seed=1, tscale=1.0, gscale=None, dirt_color='#3a3228', ao_in_albedo=0.25, ss=1):
    """-> (kitgeo.Mesh with tangents, TexSet, params)."""
    S = Soup(list(parts))
    lo, hi = S.P.min(0), S.P.max(0); ext = float((hi - lo).max())
    H = None; I = S.I
    if high is not None: H = Soup(list(high) + list(hi_parts))
    elif tris and len(S.I) > tris * 1.1:
        H = Soup(list(parts) + list(hi_parts)); I = _reduce(S, tris)
    elif hi_parts: H = Soup(list(parts) + list(hi_parts))
    src = H or S
    u, inv = np.unique(I, return_inverse=True); I = inv.reshape(-1, 3)
    LP, LN = S.P[u], S.N[u]
    # map low triangles back to their source triangle
    full = np.full(len(S.P), -1); full[u] = np.arange(len(u))
    pad = max(3, res // 256)
    vm, J, tuv, W, Hh = uvmap.unwrap(LP, LN, I, res, pad, iters=2 if len(I) < 20000 else 1)
    LP, LN = LP[vm], LN[vm]; orig = u[vm]
    km = kitgeo.Mesh(LP, J, nrm=LN, uv=tuv / [W, Hh]); kitgeo.tangents(km)
    R = uvmap.raster(LP, LN, J, tuv, W, Hh, inset=0.5)
    n = len(R['t']); texel = float(np.median(np.linalg.norm(R['Tu'], axis=1)))
    P, N, G = R['P'].copy(), R['N'].copy(), R['fn'].copy()
    if H is None:
        # xatlas keeps triangle order; recover source attributes through the original vertices
        tri = orig[R['tri']]; w = R['w'][..., None]
        vpart = np.zeros(len(S.P), int); vpart[S.I.ravel()] = np.repeat(S.T, 3)
        pid = vpart[tri[:, 0]]; UV = (S.UV[tri] * w).sum(1); C = (S.C[tri] * w).sum(1); stri = None
    else:
        cage = cage or max(ext * 0.015, 0.004)
        B = trace.plain(H.P, H.I, H.N)
        pr = B.project(P, N, cage, cage * 1.5)
        miss = pr[:, 0] < 0
        if miss.any():
            pr2 = B.project(P[miss], N[miss], cage * 3, cage * 4); pr[miss] = pr2
        miss = pr[:, 0] < 0
        stri = pr[:, 0].astype(int)
        w = np.c_[1 - pr[:, 1] - pr[:, 2], pr[:, 1], pr[:, 2]].astype(float)
        if miss.any():
            from scipy.spatial import cKDTree
            _, j = cKDTree(H.P[H.I].mean(1)).query(P[miss]); stri[miss] = j; w[miss] = 1 / 3
        tri = H.I[stri]; w3 = w[..., None]
        hit = ~miss
        P[hit] = (H.P[tri] * w3).sum(1)[hit]; N[hit] = norm((H.N[tri] * w3).sum(1))[hit]; G[hit] = H.fn()[tri.shape[0] and stri][hit]
        # reject transfers that face away from the low surface
        bad = (N * R['N']).sum(1) < 0.1; N[bad] = R['N'][bad]; G[bad] = R['fn'][bad]
        pid = H.T[stri]; UV = (H.UV[tri] * w3).sum(1); C = (H.C[tri] * w3).sum(1)

    # probes
    aor = ao or float(np.clip(ext * 0.35, 0.05, 1.5)); er = edge or float(np.clip(ext * 0.012, max(texel * 2.5, 0.002), 0.03))
    br = bevel if bevel is not None else float(np.clip(ext * 0.004, texel * 1.2, 0.008))
    gp = _ground(lo, hi, mount)
    TP, TN, TI = src.P, src.N, src.I
    if gp is not None:
        TI = np.vstack([TI, np.array([[0, 1, 2], [0, 2, 3]]) + len(TP)]); TP = np.vstack([TP, gp]); TN = np.vstack([TN, np.tile([0, 1, 0.], (4, 1))])
    B = trace.plain(TP, TI, TN)
    eps = max(texel * 0.3, ext * 2e-4)
    o = B.probe(P, N, G, spp=spp, ao=aor, cav=max(aor * 0.15, texel * 6), edge=er * 1.5, bevel=br, eps=eps)
    del B
    occ = _blur(R, o[:, [0, 1, 8]], 1.2 * res / 1024 + 0.4)
    seg, st, cvx = uvmap.creases(src.P, src.I, 28)
    # rounded bevels split one corner into several soft creases; gather those too
    seg2, st2, cvx2 = uvmap.creases(src.P, src.I, 12)
    soft = (st2 < 28 / 90)
    E = np.maximum(uvmap.edge_field(P, seg[cvx], st[cvx], er), uvmap.edge_field(P, seg2[cvx2 & soft], st2[cvx2 & soft] * 2.2, er * 0.8) if H is None or len(src.I) < 60000 else 0)
    Cc = uvmap.edge_field(P, seg[~cvx], st[~cvx], er * 2.5)
    rng = np.random.default_rng(seed_of(seed))
    npart = len(src.parts)
    X = dict(P=P, N=N, pid=pid, UV=UV, C=C.astype(np.float32), ao=occ[:, 0], cav=occ[:, 1], up=occ[:, 2], edge=E, crease=Cc,
             cvx=np.clip(_blur(R, o[:, 2], 1.0) * 6, 0, 1), h=((P[:, 1] - lo[1]) / max(hi[1] - lo[1], 1e-3)).astype(np.float32),
             off=rng.random((npart, 2)), pv=rng.random(npart).astype(np.float32),
             alb=np.zeros((n, 3), np.float32), rough=np.zeros(n, np.float32), metal=np.zeros(n, np.float32), emit=np.zeros((n, 3), np.float32),
             Nb=N.copy(), alpha=np.ones(n, np.float32))
    # source tangent frames for image materials
    smat = src.pmat[pid]
    if any(m.get('image') for m in src.mats):
        a, b, c = src.P[src.I[:, 0]], src.P[src.I[:, 1]], src.P[src.I[:, 2]]
        d1, d2 = src.UV[src.I[:, 1]] - src.UV[src.I[:, 0]], src.UV[src.I[:, 2]] - src.UV[src.I[:, 0]]
        det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det[np.abs(det) < 1e-12] = 1e-12
        T = norm(((b - a) * d2[:, 1:] - (c - a) * d1[:, 1:]) / det[:, None]); Bt = norm(((c - a) * d1[:, :1] - (b - a) * d2[:, :1]) / det[:, None])
        if stri is None:
            vt = np.zeros(len(S.P), int); vt[S.I[:, 0]] = np.arange(len(S.I)); vt[S.I[:, 1]] = np.arange(len(S.I))
            # find the exact triangle
            key = {tuple(sorted(t)): i for i, t in enumerate(S.I.tolist())}
            lt = np.array([key.get(tuple(sorted(t)), vt[t[0]]) for t in orig[J].tolist()]); stri = lt[R['t']]
        X['sT'], X['sB'] = T[stri], Bt[stri]
    opts = dict(age=age, wear=wear, dirt=dirt, dust=dust * min(age, 1.5), gscale=gscale or float(np.clip(ext * 0.8, 0.25, 1.6)), tscale=tscale,
                ground=1.0 if mount == 'floor' and ext > 0.5 else 0.0, dirt_color=dirt_color)
    for i, m in enumerate(src.mats):
        k = np.nonzero(smat == i)[0]
        if len(k): shade(m, src, k, X, opts)
    if decals: _decals(X, decals)

    # rounded edges on hard creases
    Nb = X['Nb']
    if br > 0:
        rn = norm(_blur(R, o[:, 4:7], 0.8)); near = np.maximum(E, Cc)[:, None]
        Nb = norm(Nb + (rn - N) * np.clip(near * 1.5, 0, 1))
    # to tangent space of the low mesh
    tg = km.tan.astype(float); t4 = (tg[R['tri']] * R['w'][..., None]).sum(1)
    Nl = R['N']; T = norm(t4[:, :3] - Nl * (t4[:, :3] * Nl).sum(1, keepdims=True)); Bt = np.cross(Nl, T) * np.where(t4[:, 3:] < 0, -1, 1)
    ts = np.c_[(Nb * T).sum(1), (Nb * Bt).sum(1), (Nb * Nl).sum(1)]
    ts[:, 2] = np.maximum(ts[:, 2], 0.15); ts = norm(ts)

    aoc = np.clip(X['ao'] * 0.85 + 0.15 * X['cav'], 0, 1)
    aoc = 0.25 + 0.75 * aoc
    alb = X['alb'] * (1 - ao_in_albedo + ao_in_albedo * aoc)[:, None]
    fill = lambda v: uvmap.fill(R['img'](v), R['mask'])
    A_ = lin2srgb(fill(alb))
    if X['alpha'].min() < 0.99: A_ = np.dstack([A_, fill(X['alpha'])])
    orm = fill(np.c_[aoc, X['rough'], X['metal']])
    nrm = fill(ts)
    emit, ei = None, 0.0
    peak = float(X['emit'].max()) if n else 0
    if peak > 0:
        ei = peak; emit = lin2srgb(fill(X['emit'] / peak))
    ts_ = TexSet(A_.astype(np.float32), nrm.astype(np.float32), orm.astype(np.float32), emit)
    ts_.masks = dict(edge=R['img'](E), ao=R['img'](aoc), crease=R['img'](Cc))
    return km, ts_, ei


def separate(parts):
    """Parts that keep their own material: glass, backdrops, cut-outs, decals."""
    groups = {}
    for p in parts: groups.setdefault(p.mat.key, []).append(p)
    meshes, tex = [], {}
    for i, ps in enumerate(groups.values()):
        m = ps[0].mat; g = geo.join([p.mesh for p in ps]); uv = g.UV * [1, -1] + [0, 1]
        key = None
        if m.get('image'):
            im = _image(m.get('image')); a = lin2srgb(im['c'])
            if 'a' in im: a = np.dstack([a, im['a']])
            key = f's{i}'; tex[key] = TexSet(a, im.get('n'), np.dstack([np.ones_like(im['r']), im['r'], im.get('m', np.zeros_like(im['r']))]) if 'r' in im else None)
        kind = m.mode; extra = {}
        if kind == 'flame': kind = 'additive' if key else 'emissive'; extra = dict(flame=True, emit=False, doubleSide=True)
        if kind == 'glass': extra = dict(opacity=m.get('opacity', 0.2))
        if kind in ('cutout', 'foliage'): extra = dict(alphaTest=0.5, doubleSide=True)
        if kind == 'decal': extra = dict(opacity=m.get('opacity', 1.0))
        if m.get('two'): extra['doubleSide'] = True
        if m.emit: extra.update(emissive=[1, 1, 1] if key else r3(m.color, 3), emissiveIntensity=m.emit)
        if m.get('noemit'): extra['emit'] = False
        if m.get('transmission'): extra['transmission'] = m.get('transmission')
        if not m.cast: extra['cast'] = False
        has_orm = key and tex[key].orm is not None
        mid, prm = prop_params(key, m.color, 1.0 if has_orm else m.rough, 1.0 if has_orm else m.metal, kind, **extra)
        if not key: prm['avg'] = r3(m.color, 3)
        meshes.append(kitgeo.Mesh(g.P, g.I, nrm=g.N, uv=uv, material=mid, params=prm))
    return meshes, tex


def finish(g, id='prop', res=1024, tris=None, high=None, mount='floor', lods=True, info=None, **opts):
    """Bake a Geo into a Model. `high` is an optional detailed Geo to transfer from; parts added with g.detail() join it."""
    parts = [p for p in g.parts if len(p.mesh.I)]
    solid = [p for p in parts if p.mat.mode not in SEPARATE and not p.mat.get('keepuv')]
    other = [p for p in parts if p.mat.mode in SEPARATE or p.mat.get('keepuv')]
    meshes, tex = [], {}
    if solid:
        km, ts, ei = bake_textures(solid, g.hi, res=res, tris=tris, high=high.parts if high is not None else None, mount=mount,
                                   decals=getattr(g, 'decals', ()), seed=id, **opts)
        extra = dict(emissive=[1, 1, 1], emissiveIntensity=round(ei, 3)) if ei > 0 else {}
        if ts.albedo.shape[2] == 4: extra['alphaTest'] = 0.5
        kinds = {}
        for p in solid: kk = p.mat.get('as', p.mat.kind); kinds[kk] = kinds.get(kk, 0) + p.mesh.area()
        main = max(kinds, key=kinds.get)
        if any(p.mat.get('two') for p in solid): extra['doubleSide'] = True
        if g.lights and ei > 0: extra['emit'] = False
        cloth = main == 'cloth' and kinds[main] > 0.7 * sum(kinds.values())
        if cloth and any(p.mat.get('tex') == 'velvet' for p in solid): extra['velvet'] = 0.7
        km.materials = [prop_params('main', kind='cloth' if cloth else 'opaque', **extra)]
        meshes.append(km); tex['main'] = ts
    sm, st = separate(other); meshes += sm; tex.update(st)
    mesh = meshes[0] if len(meshes) == 1 else kitgeo.merge(meshes)
    if lods: make_lods(mesh)
    return Model(id, mesh, tex, info)
