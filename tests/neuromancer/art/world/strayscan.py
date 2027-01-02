# Scanned CC0 props (Poly Haven) combined with modelled geometry into single pieces.
import os, re, pickle, hashlib, functools
import numpy as np
from common import *
import kit, surf, fetch, gltf
from geo import Mesh, Part, Mat, glass, xf, T, Ry
from mesh import Geo2, flatten, concat, clean, lod, lod_mesh

CACHE = f'{WORK}/slscan'; os.makedirs(CACHE, exist_ok=True)


def _raw(src): return gltf.read(fetch.ph_model(src))


def parts(src): return [(p['name'], len(p['I']), p['P'].min(0).round(2).tolist(), p['P'].max(0).round(2).tolist()) for p in _raw(src)[0]]


@functools.lru_cache(None)
def scan(src, tris=2000, res=256, only=None, drop=None, sat=1.0, gain=1.0, tag='', ry=0, noglass=False, origin='base', rough=None, metal=None, tint=None, skipmat=None):
    """A library scan by name, or a Poly Haven model under our own texture names, as Geo2."""
    key = hashlib.md5(repr((src, tris, res, only, drop, sat, gain, tag, ry, noglass, origin, rough, metal, tint, skipmat, 2)).encode()).hexdigest()[:12]
    f = f'{CACHE}/{key}.pkl'
    if os.path.exists(f):
        g = pickle.load(open(f, 'rb'))
        if all(surf.is_layer(q['t']) or surf.has_image(q['t']) for q in g.surfs): return g
    reg = kit.registry().get(src)
    if reg and reg[0] == 'scan':
        q = kit.get(src).g; g = Geo2(q.P, q.N, q.UV, q.S, q.I, [dict(d) for d in q.surfs], q.C)
        if len(g.I) > tris * 1.15: g = _thin(g, tris)
        if tint:
            c = lin(tint); g.surfs = [dict(d, c=[round(float(a * b), 4) for a, b in zip(d['c'], c)]) for d in g.surfs]
    else:
        g = _load(src, tris, res, only, drop, sat, gain, tag, ry, noglass, origin, rough, metal, tint, skipmat)
    pickle.dump(g, open(f, 'wb')); return g


def _thin(g, tgt):
    if len(g.I) <= tgt * 1.1: return g
    J = lod(g, tgt, 0.02)
    if len(J) > tgt * 1.3: J = lod(g, tgt, 0.1, True)
    return g.take(J) if len(J) <= tgt * 1.8 else lod_mesh(g, tgt, 0.1)


def _load(src, tris, res, only, drop, sat, gain, tag, ry, noglass, origin, rough, metal, tint, skipmat):
    ps, mats = _raw(src)
    if only: ps = [p for p in ps if re.search(only, p['name']) or re.search(only, p['top'] or '')]
    if drop: ps = [p for p in ps if not re.search(drop, p['name'])]
    if skipmat: ps = [p for p in ps if not re.search(skipmat, mats[p['mat']]['name'])]
    if not ps: raise ValueError(f'{src}: nothing selected')
    total = sum(len(p['I']) for p in ps); by = {}
    for p in ps: by.setdefault(p['mat'], []).append(p)
    gs = []
    for mi, q in by.items():
        m = mats[mi]; off = np.cumsum([0] + [len(p['P']) for p in q[:-1]])
        P, N, UV = (np.concatenate([p[k] for p in q]) for k in ('P', 'N', 'UV')); I = np.concatenate([p['I'] + o for p, o in zip(q, off)])
        if m['glass'] or 'glass' in m['name'].lower():
            if noglass: continue
            mat = glass('#8090a0', 0.2)
        elif not m['c']: mat = Mat('plain', tuple(lin2srgb(m['col'][:3])), m['rough'], m['metal'])
        else:
            name = surf.safe(f"sl_s_{m['name'] or src}{tag}")
            if not surf.has_image(name):
                c4 = kit._img(m['c'], 'RGBA', res); c = c4[..., :3] * lin2srgb(m['col'][:3])
                n = kit._img(m['n'], 'RGB', res)[..., :2] * 2 - 1 if m['n'] else np.zeros((res, res, 2), np.float32)
                if m['arm']:
                    a = kit._img(m['arm'], 'RGB', res); r = a[..., 1] * m['rough']; mt = a[..., 2] * m['metal']; c = c * (0.45 + 0.55 * a[..., :1])
                else: r, mt = m['rough'], m['metal']
                o = None
                if m['mode'] != 'OPAQUE':
                    o = c4[..., 3]
                    if o.min() > 0.99:
                        ap = kit._alpha_for(src, m['c']); o = kit._img(ap, 'L', res) if ap else None
                    if o is not None and o.min() > 0.9: o = None
                l = (c * [0.3, 0.59, 0.11]).sum(-1, keepdims=True); c = np.clip((l + (c - l) * sat) * gain, 0, 1)
                surf.image(name, c, n, np.clip(r, 0.05, 1), mt, o, q=72, src='ph:' + src)
            UV = UV - np.floor(UV.min(0) + 0.02); UV = np.clip(UV, 0.002, 0.998)
            mat = surf.pic(name, tint or '#ffffff', r=rough, m=metal)
        gs.append(_thin(flatten([Part(Mesh(P, N, UV, I), mat)]), max(12, int(tris * len(I) / total))))
    g = clean(concat(gs)).xf(Ry(np.radians(ry))); lo, hi = g.bounds(); c = (lo + hi) / 2
    o = {'base': (c[0], lo[1], c[2]), 'top': (c[0], hi[1], c[2]), 'wall': (c[0], c[1], lo[2]), 'mid': tuple(c), 'keep': (0, 0, 0)}[origin]
    return g.xf(T(*(-np.array(o))))


class Mix:
    """Collects scans beside the modelled parts of a piece."""
    def __init__(s, g): s.g = g; s.gs = []
    def add(s, q, x=0, y=0, z=0, ry=0, sc=1, rx=0, rz=0, fit=None, m=None):
        if fit: sc = fit / float(np.ptp(q.P[:, 1]))
        q = q.xf(s.g.M @ (xf(x, y, z, ry, rx, rz, sc) if m is None else m)); s.gs.append(q); return q
    def top(s, q): return float(q.P[:, 1].max())
    def done(s): return clean(concat([flatten(s.g.parts)] + s.gs))


def size(q): return np.ptp(q.P, 0).astype(float)
def asmesh(q): return Mesh(q.P, q.N, q.UV, q.I)
def recolour(q, c=None, **k):
    """Copy with every surface tinted or overridden."""
    f = lin(c) if c is not None else (1, 1, 1)
    return Geo2(q.P, q.N, q.UV, q.S, q.I, [dict(d, c=[round(float(a * b), 4) for a, b in zip(d['c'], f)], **k) for d in q.surfs], q.C)
def keep(q, mask): return q.take(q.I[mask])
def centres(q): return q.P[q.I].mean(1)


def warp(q, f):
    """Move vertices through f(P) -> P, keeping normals roughly right."""
    from geo import norm
    P = f(q.P.astype(float)); e = 0.01; Q = f(q.P + q.N * e)
    return Geo2(P, norm(Q - P), q.UV, q.S, q.I, q.surfs, q.C)
