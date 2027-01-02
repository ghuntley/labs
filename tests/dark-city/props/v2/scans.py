"""Brings scanned and authored glTF models into a forge model."""
import re, os, functools, math
import numpy as np
import fetch, gltf


@functools.lru_cache(maxsize=32)
def load(key):
    if ':' not in key: key = 'ph:' + key
    return gltf.load(fetch.model(key))


@functools.lru_cache(maxsize=32)
def _small(path):
    from PIL import Image
    im = Image.open(path).convert('RGBA').resize((256, 256), Image.BILINEAR)
    return np.asarray(im, np.float32) / 255


def _at(path, uv):
    a = _small(path); x = (uv[:, 0] * 256).astype(int) % 256; y = ((1 - uv[:, 1]) * 256).astype(int) % 256
    return a[y, x]


def probe(node, mat):
    """Colour (sRGB), roughness and metalness at the middle of each triangle."""
    uv = node['UV'][node['I']].mean(1); mp = mat['maps']; n = len(uv)
    c = _at(mp['c'], uv)[:, :3] * np.array(mat['base'][:3]) ** (1 / 2.2) if mp.get('c') else np.tile(np.array(mat['base'][:3]) ** (1 / 2.2), (n, 1))
    r = np.full(n, mat['rough']); m = np.full(n, mat['metal'])
    if mp.get('orm'): a = _at(mp['orm'], uv); r = r * a[:, 1]; m = m * a[:, 2]
    return c, r, m


def _match(pat, name):
    if pat is None: return True
    if callable(pat): return pat(name)
    return re.search(pat, name) is not None


def nodes(key, only=None, skip=None):
    g = load(key); out = []
    for n in g['nodes']:
        mt = g['mats'][n['mat']]; nm = n['path'] + '|' + mt['name']
        if only is not None and not _match(only, nm): continue
        if skip is not None and _match(skip, nm): continue
        out.append((n, mt))
    assert out, f'{key}: nothing matches {only}'
    return out


def bounds(key, only=None, skip=None, R=None):
    A = np.concatenate([n['P'][np.unique(n['I'])] for n, _ in nodes(key, only, skip)])
    if R is not None: A = A @ np.asarray(R).T
    return A.min(0), A.max(0)


def _rot(ry=0, rx=0, rz=0):
    from kit import rotX, rotY, rotZ
    return rotY(ry) @ rotX(rx) @ rotZ(rz)


def soup(key, only=None, skip=None):
    L = [n for n, _ in nodes(key, only, skip)]; off = np.cumsum([0] + [len(n['P']) for n in L])
    return np.concatenate([n['P'] for n in L]), np.concatenate([n['I'] + o for n, o in zip(L, off)])


def fit_(key, only=None, skip=None, at=(0, 0, 0), ry=0, rx=0, rz=0, R=None, sc=None, size=None, h=None, w=None, d=None, each=False, tol=.12, anchor='base'):
    """The placement (rotation, scale, shift) that `place` would use."""
    R = _rot(ry, rx, rz) if R is None else np.asarray(R, float)
    lo, hi = bounds(key, only, skip, R); ext = np.maximum(hi - lo, 1e-6)
    if sc is not None: k = np.broadcast_to(np.asarray(sc, float), (3,))
    elif size is not None:
        k = np.asarray(size, float) / ext
        if not each: u = float(np.exp(np.log(k).mean())); k = np.clip(k, u * (1 - tol), u * (1 + tol))
    elif h: k = np.full(3, h / ext[1])
    elif w: k = np.full(3, w / ext[0])
    elif d: k = np.full(3, d / ext[2])
    else: k = np.ones(3)
    c = (lo + hi) / 2
    o = {'base': [c[0], lo[1], c[2]], 'mid': c, 'wall': [c[0], lo[1], lo[2]], 'top': [c[0], hi[1], c[2]], 'none': [0, 0, 0]}[anchor]
    frame = (R, k, np.asarray(at, float) - np.asarray(o) * k)
    return frame


def place(m, key, only=None, skip=None, at=(0, 0, 0), ry=0, rx=0, rz=0, R=None, sc=None, size=None, h=None, w=None, d=None, each=False, tol=.12,
          anchor='base', tris=None, cls='plain', mats=None, split=None, glass='glass', warp=None, parts=None, cage=None, both=False, frame=None, merge=False, **kw):
    """Adds a model. By default it stands centred on `at`.
    size: fit inside (w, h, d), stretching each axis by up to `tol` (or freely with each=True). h, w, d: fit that one measure.
    mats: {pattern: overrides | finish | None to drop}. split: fn(colour, rough, metal, pos) -> bool mask of triangles given `kw2` via (fn, overrides).
    parts: {pattern: (name, pivot, motion)} in the placed frame. frame: reuse the placement of an earlier call."""
    from kit import nrm
    if ':' not in key: key = 'ph:' + key
    m.credit.add(key)
    L = nodes(key, only, skip)
    if merge:
        by = {}
        for n, mt in L: by.setdefault(id(mt), (mt, []))[1].append(n)
        L = []
        for mt, ns in by.values():
            off = np.cumsum([0] + [len(n['P']) for n in ns])
            L.append((dict(ns[0], **{q: np.concatenate([n[q] for n in ns]) for q in ('P', 'N', 'UV')}, I=np.concatenate([n['I'] + o for n, o in zip(ns, off)])), mt))
    if frame is None: frame = fit_(key, only, skip, at, ry, rx, rz, R, sc, size, h, w, d, each, tol, anchor)
    R, k, t = frame; A = np.diag(k) @ R; NA = np.linalg.inv(A)
    total = sum(len(n['I']) for n, mt in L if not mt.get('glass'))
    out = []
    for n, mt in L:
        nm = n['path'] + '|' + mt['name']
        used, inv = np.unique(n['I'], return_inverse=True)
        P = n['P'][used] @ A.T + t; N = nrm(n['N'][used] @ NA); UV = n['UV'][used]; I = inv.reshape(-1, 3)
        if warp is not None: P = warp(P.copy())
        over = None; spec = None; drop = False
        for pat, v in (mats or {}).items():
            if _match(pat, nm):
                if v is None: drop = True
                elif isinstance(v, str): spec = v
                else: over = v
                break
        if drop: continue
        ctx = None
        for pat, (pn, piv, mo) in (parts or {}).items():
            if _match(pat, nm): ctx = m.part(pn, piv, **mo); break
        import contextlib
        with ctx or contextlib.nullcontext():
            if spec is not None and spec.split('#')[0] in ('glass', 'frost', 'mirror', 'water') or (mt.get('glass') and over is None and spec is None):
                g = {'glass': 'g', 'frost': 'f', 'mirror': 'm', 'water': 'w'}[(spec or glass or 'none').split('#')[0]] if (spec or glass) else None
                if g:
                    import native as nv
                    I2 = I if len(I) < 1500 else nv.simplify(P, I, 1200)[0]
                    u2, i2 = np.unique(I2, return_inverse=True)
                    m.glass(P[u2], i2.reshape(-1, 3), N[u2], '#' + spec.split('#')[1] if spec and '#' in spec else '#d0dcdc', g)
                continue
            if spec is not None: mat = m.mid(spec); UV2 = np.zeros_like(UV)
            else:
                e = {q: v for q, v in mt.items() if q not in ('alpha', 'glass', 'double', 'emissive', 'name')}
                e.update(cls=cls, tag=mt['name']); e.update(kw)
                if mt.get('alpha') and (mt['maps'].get('o') or (mt['maps'].get('c', '').endswith('.png') and _small(mt['maps']['c'])[..., 3].min() < .5)): e['cls'] = 'cut'
                if over: e.update(over)
                mat = m.mat_(**e); UV2 = UV
                if split is not None and over is None:
                    fn, o2 = split; c, r, me = probe(dict(UV=UV, I=I), mt); sel = fn(c, r, me, P[I].mean(1))
                    e2 = dict(e); e2.update(o2); mat = np.where(sel, m.mat_(**e2), mat).astype(np.int32)
            want = int(len(I) * tris / max(total, 1)) if tris else len(I)
            want = max(want, min(len(I), 60))
            if both and not (isinstance(mat, (int, np.integer)) and m.mats[mat].get('cls') == 'cut'):
                out.append(m.dense(P, I[:, ::-1], want, -N, UV2, mat, cage=cage))
            out.append(m.dense(P, I, want, N, UV2, mat, cage=cage))
    return Placed(frame, out)


class Placed:
    def __init__(s, frame, pieces): s.frame, s.pieces = frame, pieces
    def pt(s, p):
        """A point of the source model, where it now lies."""
        R, k, t = s.frame; return np.asarray(p, float) @ R.T * k + t
    @property
    def lo(s): return np.min([q.P.min(0) for q in s.pieces], 0)
    @property
    def hi(s): return np.max([q.P.max(0) for q in s.pieces], 0)


def sat_(c): return (c.max(1) - c.min(1)) / np.maximum(c.max(1), 1e-3)
def lum_(c): return c @ np.array([.3, .59, .11])
