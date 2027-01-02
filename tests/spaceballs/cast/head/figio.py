# Reads and writes the figure files of js/cast/body.js.
import os
import numpy as np
from hk import *
from pack import load, Pack

CH = {'p': 3, 'uv': 2, 'i': 1, 'lod': 1, 'si': 1}
BLOBS = ('p', 'nr', 'mt', 'uv', 'j', 'w', 'i', 'c', 'lod', 'si', 'sd')


def delta(a):
    d = np.diff(np.asarray(a).astype(np.int64).reshape(len(a), -1).T, axis=1, prepend=0).ravel()
    d = ((d + 32768) % 65536) - 32768
    z = ((d << 1) ^ (d >> 63)).astype(np.uint16)
    return np.concatenate([(z & 255).astype(np.uint8), (z >> 8).astype(np.uint8)])


def undelta(raw, ch, T='<i2'):
    a = np.frombuffer(raw, np.uint8).astype(np.int64); n = len(a) // 2
    z = a[:n] | (a[n:] << 8); d = (z >> 1) ^ -(z & 1)
    return np.cumsum(d.reshape(ch, -1), 1).T.astype(T)


def planar(a, dt): return np.ascontiguousarray(np.asarray(a).astype(dt).T)


class Fig:
    def __init__(s, name, d=None):
        d = d or OUT; s.name = name; s.dir = d
        m, b = load(f'{d}/{name}.bin'); s.m = m; s.raw = b
        g = s.blob = lambda k: b[m[k][0]:m[k][0] + m[k][1]]
        pl = lambda k, c, t='u1': np.frombuffer(g(k), t).reshape(c, -1).T
        s.P = undelta(g('p'), 3) * (m['sc'] / 8191); s.N = pl('nr', 3, 'i1') / 127
        s.UV = undelta(g('uv'), 2, '<u2') / 8191; s.mt = pl('mt', 4); s.j = pl('j', 4); s.w = pl('w', 4) / 255
        I = undelta(g('i'), 1, '<u2').ravel().astype(np.int64)
        s.T = I[:m['op']].reshape(-1, 3); s.A = I[m['op']:].reshape(-1, 3)
        s.L = undelta(g('lod'), 1, '<u2').ravel().astype(np.int64).reshape(-1, 3) if 'lod' in m else None
        s.C = pl('c', 4) / 255 if 'c' in m else None
        s.J = np.array(m['J']).reshape(-1, 3); s.eye = np.array(m['eye'])
        s.xb = {x[0]: 26 + i for i, x in enumerate(m.get('extra', []))}
        s._tex = None

    @property
    def tex(s):
        if s._tex is None: s._tex = load_img(f'{s.dir}/{s.name}.webp')
        return s._tex

    def weight(s, bones):
        return (s.w * np.isin(s.j, bones)).sum(1)

    def onhead(s):
        """Vertices textured from the head quarter of the atlas."""
        return (s.UV[:, 0] <= .5) & (s.UV[:, 1] >= 1 / 3 - 1e-3)

    def color(s, idx):
        c = sample(s.tex, s.UV[idx])
        return c * s.C[idx, :3] if s.C is not None else c
