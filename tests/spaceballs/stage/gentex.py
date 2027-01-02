# Procedurally made PBR layers: sci-fi panelling, trim sheets, grilles and other surfaces the scan libraries lack.
import numpy as np, math, functools
from common import rnd, srgb2lin, lin2srgb, hexc

GEN = {}
def gen(name, size=1.0, **o):
    def w(f): GEN[name] = (f, size, o); return f
    return w
def register(T):
    for k, (f, size, o) in GEN.items(): T(k, 'gen:' + k, size, **o)
    import importlib
    for mod in ('gentex2', 'gentex3'):
        try: importlib.import_module(mod)
        except ModuleNotFoundError as e:
            if e.name != mod: raise
    for k, (f, size, o) in GEN.items(): T(k, 'gen:' + k, size, **o)
def make(name):
    if name not in GEN:
        register(lambda *a, **k: None)
    M = GEN[name][0]()
    S = M['c'].shape[0]
    M.setdefault('r', np.full((S, S), 0.5, np.float32)); M.setdefault('m', np.zeros((S, S), np.float32)); M.setdefault('ao', np.ones((S, S), np.float32))
    if 'n' not in M: M['n'] = h2n(M['h'], M.pop('bump', 4.0)) if 'h' in M else np.full((S, S, 3), (0.5, 0.5, 1), np.float32)
    M.pop('bump', None)
    for k in ('r', 'm', 'ao'):
        if np.isscalar(M[k]): M[k] = np.full((S, S), M[k], np.float32)
    return {k: np.asarray(v, np.float32) for k, v in M.items()}

# ------------------------------------------------------------------ helpers (all tileable)
def h2n(h, k=4.0, wrap=True):
    """Height (in arbitrary units) -> GL normal map 0..1. Image rows run downward."""
    if wrap: dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    else: dy, dx = np.gradient(h)
    n = np.dstack([-dx * k, dy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5
def pnoise(S, cells, seed=0, oct=4, gain=0.5):
    """Tileable fractal value noise 0..1."""
    import cv2
    R = rnd(seed); out = np.zeros((S, S), np.float32); a = 1; tot = 0
    cx, cy = (cells, cells) if np.isscalar(cells) else cells
    for o in range(oct):
        g = R.random((cy, cx)).astype(np.float32)
        g3 = np.tile(g, (3, 3)); up = cv2.resize(g3, (S * 3, S * 3), interpolation=cv2.INTER_CUBIC)[S:2 * S, S:2 * S] if cx * 1 <= S else None
        out += a * up; tot += a; a *= gain; cx *= 2; cy *= 2
        if cx > S or cy > S: break
    out /= tot; return np.clip((out - out.min()) / (out.max() - out.min() + 1e-6), 0, 1)
def blur(a, s, wrap=True):
    import cv2
    if s <= 0: return a
    if not wrap: return cv2.GaussianBlur(a, (0, 0), s)
    p = int(s * 3) + 1; b = np.pad(a, ((p, p), (p, p)) + ((0, 0),) * (a.ndim - 2), mode='wrap')
    return cv2.GaussianBlur(b, (0, 0), s)[p:-p, p:-p]
def cavity(h, s=6, k=3.0):
    return np.clip(1 - np.maximum(blur(h, s) - h, 0) * k, 0, 1)
def uv(S):
    y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S; return x, y
def col(c): return np.array(hexc(c), np.float32)
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t); 
    if t.ndim == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)): t = t[..., None]
    return a + (b - a) * t

@gen('plain', 1, res=64, r=0.5)
def _plain(): return dict(c=np.ones((64, 64, 3), np.float32))
