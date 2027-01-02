"""Packs Motion clips into the kit 'anim' pack read by runtime/anim/clip.js.

Each clip is a self-contained byte range [o, o+len) of the `data` array, so subsets can be
repacked without decoding. Layout per clip: root track (3), optional root-motion track (4),
one rotation track per bone (x,y,z; w >= 0 implied), one byte track per channel.
Track: varint key count, varint frame gaps, then per component zigzag-varint deltas.
"""
import os, sys, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import kitpack

QS = 1 / 8191      # rotation quantum
PS = 1 / 1000      # metres
YS = 1 / 2000      # radians for root yaw


def varint(b, v):
    while v > 127: b.append((v & 127) | 128); v >>= 7
    b.append(v)


def zig(b, v): varint(b, (v << 1) if v >= 0 else ((-v) << 1) - 1)


def reduce(v, tol, rot=False, maxgap=240):
    """Greedy key selection keeping linear interpolation within tol."""
    n = len(v)
    def err(a, b):
        t = (np.arange(1, b - a) / (b - a))[:, None]
        e = v[a] + (v[b] - v[a]) * t
        if rot: e = norm(e)
        return np.abs(e - v[a + 1:b]).max()
    if np.abs(v - v[0]).max() <= tol: return [0]
    keys, a = [0], 0
    while a < n - 1:
        b = a + 1
        # exponential then binary search for the furthest acceptable key
        step = 1; lo = b; hi = None
        while True:
            c = min(n - 1, a + maxgap, lo + step)
            if c == lo: break
            if err(a, c) <= tol: lo = c; step *= 2
            else: hi = c; break
        if hi is not None:
            while hi - lo > 1:
                mid = (lo + hi) // 2
                if err(a, mid) <= tol: lo = mid
                else: hi = mid
        keys.append(lo); a = lo
    return keys


def track(b, v, scale, tol, rot=False):
    keys = reduce(v, tol, rot)
    varint(b, len(keys))
    for i in range(1, len(keys)): varint(b, keys[i] - keys[i - 1])
    k = v[keys]
    if rot: k = np.where(k[:, 3:] < 0, -k, k)[:, :3]
    q = np.round(k / scale).astype(int)
    for d in range(q.shape[1]):
        prev = 0
        for x in q[:, d]: zig(b, int(x) - prev); prev = int(x)
    return len(keys)


def encode_clip(m, tol=0.0016):
    b = bytearray()
    assert np.isfinite(m.W).all() and np.isfinite(m.root).all(), 'non-finite motion'
    track(b, m.root, PS, 0.0012)
    if m.rm is not None: track(b, m.rm / [1, 1, 1, YS / PS], PS, 0.002)
    q = cont(q_of(to_local(m.W)))
    for i, n in enumerate(BODY):
        k = 0.6 if i < 4 else 0.8 if n[:2] in ('th', 'sh') else 1.5 if n.startswith('toe') else 1.0
        track(b, q[:, i], QS, tol * k, True)
    c = np.clip(m.c, 0, 1)
    for i in range(NCH): track(b, c[:, i:i + 1], 1 / 255, 0.03)
    return bytes(b)


def clean(o):
    if isinstance(o, float): return round(o, 4)
    if isinstance(o, (np.floating,)): return round(float(o), 4)
    if isinstance(o, np.integer): return int(o)
    if isinstance(o, np.ndarray): return clean(o.tolist())
    if isinstance(o, dict): return {k: clean(v) for k, v in o.items() if v is not None}
    if isinstance(o, (list, tuple)): return [clean(v) for v in o]
    return o


def write(path, clips, **extra):
    """clips: {name: Motion}. Returns {name: bytes}."""
    data = bytearray(); metas = {}; sizes = {}
    for name, m in clips.items():
        meta = dict(m.meta); tol = meta.pop('tol', 0.0016)
        blob = encode_clip(m, tol)
        meta.update(o=len(data), len=len(blob), n=len(m), dur=round(m.dur, 4), loop=bool(m.loop))
        if m.rm is not None: meta['rm'] = 1
        data += blob; metas[name] = clean(meta); sizes[name] = len(blob)
    pk = kitpack.Pack(kind='anim', v=1, bones=BODY, joints=clean(J), channels=CHANNELS, height=HEIGHT, clips=metas, **extra)
    pk.add('data', np.frombuffer(bytes(data), np.uint8))
    pk.save(path)
    return sizes
