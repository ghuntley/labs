"""Compact storage inside the game's pack container. Read by js/gfx/cast/codec.js."""
import numpy as np
from common import Pack


class CPack(Pack):
    def __init__(self, **meta):
        super().__init__(**meta); self.meta['enc'] = {}

    def q(self, name, a, step):
        """Quantised float rows, delta coded along rows and stored as byte planes."""
        a = np.asarray(a, float).reshape(len(a), -1); n, k = a.shape
        lo = a.min(0) if n else np.zeros(k)
        q = np.round((a - lo) / step).astype(np.int64)
        if q.max(initial=0) > 65535: raise ValueError(f'{name}: range too wide for step {step}')
        d = np.diff(q, axis=0, prepend=np.zeros((1, k), np.int64)) & 0xffff
        b = d.astype('<u2').view(np.uint8).reshape(n, k, 2).transpose(2, 1, 0)
        self.add(name, np.ascontiguousarray(b).ravel(), 'u1')
        self.meta['enc'][name] = ['q', k, float(step), [float(x) for x in lo]]

    def b(self, name, a, signed=False):
        a = np.asarray(a).reshape(len(a), -1); k = a.shape[1]
        self.add(name, np.ascontiguousarray(a.T).ravel(), 'i1' if signed else 'u1'); self.meta['enc'][name] = ['b', k]

    def u8(self, name, a): self.b(name, np.round(np.clip(a, 0, 1) * 255))
    def i8(self, name, a): self.b(name, np.round(np.clip(a, -1, 1) * 127), True)

    def index(self, name, t):
        t = np.asarray(t, np.int64).ravel()
        d = np.diff(t, prepend=0) & 0xffff
        b = d.astype('<u2').view(np.uint8).reshape(-1, 2).T
        self.add(name, np.ascontiguousarray(b).ravel(), 'u1'); self.meta['enc'][name] = ['i']

    def morphs(self, prefix, D, eps=0.0002):
        """D: {name: [n,3]} sparse deltas. Returns the table for the header."""
        tab = []
        for i, (name, d) in enumerate(D.items()):
            idx = np.where(np.abs(d).max(1) > eps)[0]
            if not len(idx): continue
            v = d[idx]; sc = np.abs(v).max() / 127
            self.index(f'{prefix}{i}i', idx); self.b(f'{prefix}{i}d', np.round(v / sc), True)
            tab.append([name, i, float(sc)])
        return tab
