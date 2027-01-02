# Serialises meshes, surfaces and lighting for js/gfx/world/.
import numpy as np, os, json, math
from common import *
import surf, baker
from geo import MODES

class TexTable:
    def __init__(s): s.names = []; s.idx = {}
    def __call__(s, n):
        if n not in s.idx: s.idx[n] = len(s.names); s.names.append(n)
        return s.idx[n]
    def out(s): return {n: surf.ship(n) for n in s.names}

def surf_rec(d, tt):
    # [tex, r, g, b, rough(-1 = from map), metal(-1 = from map), emit, mode, x, y, z]
    i = surf.info(d['t']); r = d['r']
    if d['mode'] != 'water':
        if d.get('rk') and not i.get('flat') and d['t'] != 'plain': r = -1
        elif i.get('atlas') and not i.get('flat'): r = min(1, r / max(i['r'], 0.05) / 2)
    return [tt(d['t']), *r3(d['c']), round(r, 3), -1 if d.get('mm') else round(d['m'], 3), round(d['e'], 3), MODES[d['mode']], round(d['x'], 3), round(d.get('y', 0.5), 3), round(d.get('z', 0), 3)]

def oct_enc(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); x, y, z = n[:, 0], n[:, 1], n[:, 2]
    ox = np.where(z < 0, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x); oy = np.where(z < 0, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.round(np.c_[ox, oy] * 32767 / 16).astype(np.int32)  # 12 bits

def pack_geo(pk, g, tt, lods=None, extra=()):
    """Writes one mesh. Vertex order is optimised unless extra per-vertex data outside g forbids it; returns (meta, order)."""
    I0, order = baker.optimize(g.I, g.nv)
    if lods:
        # keep vertices only lower LODs use
        used = np.zeros(g.nv, bool); used[order] = True
        rest = np.unique(np.concatenate([l.ravel() for l in lods])); rest = rest[~used[rest]]
        order = np.r_[order, rest]
    inv = np.full(g.nv, -1, np.int64); inv[order] = np.arange(len(order))
    P, N, UV, S = g.P[order], g.N[order], g.UV[order], g.S[order]
    # compact surfaces
    us, sinv = np.unique(S, return_inverse=True)
    lo, hi = P.min(0), P.max(0); ext = np.maximum(hi - lo, 1e-4)
    m = dict(n=len(P), lo=r3(lo, 5), ext=r3(ext, 5), surfs=[surf_rec(g.surfs[i], tt) for i in us])
    if ext.max() > 60:  # 16 bits over 60 m is 1 mm; go finer for big sets
        m['p32'] = pk.add(delta32(np.round((P - lo) / 0.0005)))
    else: m['p'] = pk.add(delta16(np.round((P - lo) / ext * 65535)))
    m['nr'] = pk.add(delta16(oct_enc(N)))
    m['uv'] = pk.add(delta32(np.round(UV * 4096)))
    m['s'] = pk.add(delta16(sinv)) if len(us) > 255 else pk.add(sinv.astype(np.uint8)); m['s16'] = int(len(us) > 255)
    if g.C is not None: m['c'] = pk.add(planar8(u8(np.sqrt(np.clip(g.C[order] / 2, 0, 1)))))
    def idx(I):
        I = I.ravel().astype(np.int64)
        return pk.add(delta32(I))
    m['i'] = idx(I0); m['ni'] = int(I0.size)
    if lods: m['lods'] = [[idx(inv[l]), int(l.size)] for l in lods]
    if 'ao' in g.x: m['ao'] = pk.add(u8(g.x['ao'][order]))
    if 'la' in g.x:
        la = g.x['la'][order]; m['la'] = pk.add(delta32(la[:, 0])); m['lb'] = pk.add(delta32(la[:, 1] - la[:, 0])); m['lw'] = pk.add(u8(g.x['lw'][order] * 2))
    for k, f in extra: m[k] = pk.add(f(g.x[k][order]))
    return m, order

def pack_light(pk, E, D, sun=None):
    """Per-sample irradiance, dominant direction and sun visibility."""
    o = dict(e=pk.add(delta8(u8(enc_hdr(E)))), d=pk.add(delta8(np.round(np.clip(D, -1, 1) * 127).astype(np.int8).view(np.uint8))))
    if sun is not None: o['s'] = pk.add(u8(sun))
    return o
