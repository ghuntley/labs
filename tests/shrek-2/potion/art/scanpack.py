"""Packs the textures of scanned props (scanlist.py) into shared atlases.
  tex/<atlas>.webp colour, tex/<atlas>_n.webp normal, tex/<atlas>_r.webp R occlusion, G roughness, B metal.
Usage: python3 scanpack.py [atlas...]"""
import json, os, sys
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from scipy import ndimage
from texlib import *
from fetch import model, SRC
from scanlist import ATLASES

SIZE = 2048


def sources(src):
    """-> list of (material name, dict(diff, nor, arm, rough, ao)) in glTF material order."""
    p = model(src); d = os.path.dirname(p); g = json.load(open(p))
    def img_(t):
        if not t: return None
        return os.path.join(d, g['images'][g['textures'][t['index']]['source']]['uri'])
    out = []
    for m in g.get('materials', []):
        pb = m.get('pbrMetallicRoughness', {})
        out.append((m.get('name', ''), dict(diff=img_(pb.get('baseColorTexture')), nor=img_(m.get('normalTexture')), arm=img_(pb.get('metallicRoughnessTexture')),
                                            ao=img_(m.get('occlusionTexture')), mf=pb.get('metallicFactor', 1.0), rf=pb.get('roughnessFactor', 1.0),
                                            base=pb.get('baseColorFactor', [1, 1, 1, 1]))))
    return out


def subcells(cell, n):
    """Splits a cell among n materials. -> [(x, y, w, h)] in eighths."""
    x, y, s = cell
    if n == 1: return [(x, y, s, s)]
    k = 2 if n <= 4 else 3 if n <= 9 else 4
    return [(x + (i % k) * s / k, y + (i // k) * s / k, s / k, s / k) for i in range(n)]


def fill(c):
    """Spreads colour into the black gutters between UV islands."""
    have = (c.max(-1) > .03).astype(np.float32)
    if have.mean() > .97 or have.mean() < .05: return c
    idx = ndimage.distance_transform_edt(have < .5, return_distances=False, return_indices=True)
    return c[idx[0], idx[1]]


def grade(c, o):
    w = c.max(-1) > .04
    if not w.any(): return c
    l = lum(c)[..., None]; c = l + (c - l) * o.get('sat', 1)
    mu = c[w].mean(0); c = mu + (c - mu) * o.get('con', 1)
    if o.get('mean'): c = c * (hexc(o['mean']) / np.maximum(mu, 1e-3))
    if o.get('mul'): c = c * np.array(o['mul'], np.float32)
    return np.clip(c * o.get('gain', 1), 0, 1)


def pack(name):
    C = np.full((SIZE, SIZE, 3), .4, np.float32); N = np.zeros((SIZE, SIZE, 3), np.float32); N[...] = (.5, .5, 1)
    R = np.zeros((SIZE, SIZE, 3), np.float32); R[...] = (1, .8, 0)
    E = ATLASES[name]
    with ThreadPoolExecutor(8) as ex: list(ex.map(model, E))
    u = SIZE // 8
    for src, o in E.items():
        S = sources(src)
        if o.get('mats'): S = [s for s in S if s[0] in o['mats']]
        for (mn, s), (x, y, w, h) in zip(S, subcells(o['cell'], len(S))):
            oo = {**o, **o.get('per', {}).get(mn, {})}
            X, Y, W, H = int(x * u), int(y * u), int(w * u), int(h * u)
            ld = lambda p, mode='RGB': load(p, (W, H), mode)
            c = ld(s['diff']) if s['diff'] else np.broadcast_to(np.array(s['base'][:3], np.float32) ** (1 / 2.2), (H, W, 3)).copy()
            c = fill(grade(c, oo))
            n = ld(s['nor']) if s['nor'] else np.broadcast_to(np.array([.5, .5, 1], np.float32), (H, W, 3))
            ao = np.ones((H, W), np.float32); ro = np.full((H, W), .8 * s['rf'], np.float32); me = np.zeros((H, W), np.float32)
            if s['arm']:
                a = ld(s['arm']); ro = a[..., 1] * s['rf']
                if '_arm' in s['arm']: ao = a[..., 0]
                me = a[..., 2] * s['mf']
            elif s['mf'] > .5 and not s['diff']: me[:] = s['mf']
            if s['ao'] and s['ao'] != s['arm']: ao = ld(s['ao'], 'L')
            if 'rough' in oo: lo, hi = oo['rough']; ro = lo + (hi - lo) * ro
            me = me * oo.get('metal', 1.0)
            C[Y:Y + H, X:X + W] = c * (.7 + .3 * ao[..., None]); N[Y:Y + H, X:X + W] = n
            R[Y:Y + H, X:X + W] = np.stack([ao, ro, me], -1)
    t = save(C, f'tex/{name}', 80) + save(N, f'tex/{name}_n', 80, 1024) + save(R, f'tex/{name}_r', 75, 1024)
    print(name, t // 1024, 'KB', flush=True)


if __name__ == '__main__':
    for a in sys.argv[1:] or ATLASES: pack(a)
