"""Compact array storage inside kit packs. Decoded by runtime/attire/pack.js.
Integer arrays are delta coded along rows and split into byte planes before zlib."""
import numpy as np
from .geo import *
import kitpack


class Writer:
    def __init__(self, **meta):
        self.pk = kitpack.Pack(kind='attire', v=1, **meta); self.meta = self.pk.meta; self.meta['enc'] = {}

    def raw(self, name, a, dt):
        self.pk.add(name, np.asarray(a), dt); return name

    def ints(self, name, a, bits=16):
        """Delta + zigzag + byte planes."""
        a = np.asarray(a).astype(np.int64); a2 = a.reshape(len(a), -1) if a.ndim > 1 else a.reshape(-1, 1)
        k = a2.shape[1]
        M = 1 << bits
        d = (np.diff(a2, axis=0, prepend=0) + M // 2) % M - M // 2
        z = ((d << 1) ^ (d >> 63)) & (M - 1)
        nb = bits // 8
        planes = np.stack([((z >> (8 * i)) & 255).astype(np.uint8) for i in range(nb)])   # [nb, n, k]
        self.pk.add(name, planes.transpose(0, 2, 1).ravel(), 'u1')
        self.meta['enc'][name] = [bits, k, len(a2)]
        return name

    def quant(self, name, a, bits=16, lo=None, hi=None):
        a = np.asarray(a, float); a2 = a.reshape(len(a), -1)
        lo = a2.min(0) if lo is None else np.broadcast_to(lo, a2.shape[1]).astype(float)
        hi = a2.max(0) if hi is None else np.broadcast_to(hi, a2.shape[1]).astype(float)
        sc = np.maximum(hi - lo, 1e-9) / ((1 << bits) - 1)
        q = np.clip(np.round((a2 - lo) / sc), 0, (1 << bits) - 1)
        self.ints(name, q, bits); self.meta['enc'][name] += [[float(x) for x in lo], [float(x) for x in sc]]
        return name

    def save(self, path): return self.pk.save(path)


def clean(o):
    """JSON-safe copy."""
    if isinstance(o, dict): return {k: clean(v) for k, v in o.items() if v is not None}
    if isinstance(o, (list, tuple)): return [clean(v) for v in o]
    if isinstance(o, np.ndarray): return clean(o.tolist())
    if isinstance(o, (np.floating, float)): return round(float(o), 5)
    if isinstance(o, np.integer): return int(o)
    if isinstance(o, np.bool_): return bool(o)
    return o
