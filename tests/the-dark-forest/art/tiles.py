"""Tiling surfaces for one area, from Poly Haven scans (CC0) or generated here. Specs are collected in
js/areas/<area>/tiles.js for the area's data.js to spread into `surfaces`."""
import os, sys, json
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import area
from fetch import tex, TEX, SRC
from pack import OUT, save_img
from noise import spectral, worley, norm01, warp


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def rd(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n) if np.isscalar(n) else n, Image.LANCZOS), np.float32) / 255
def nz(n, seed, beta=2.2, lo=2, **k): return norm01(spectral(n, beta, seed, lo=lo, **k)).astype(np.float32)
def grid(n): y, x = (np.mgrid[0:n, 0:n] + 0.5) / n; return x.astype(np.float32), y.astype(np.float32)
def mix(a, b, t):
    t = np.asarray(t); t = t[..., None] if t.ndim == 2 else t
    return np.asarray(a, np.float32) * (1 - t) + np.asarray(b, np.float32) * t
def col(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def normal(h, k=4.0):
    """OpenGL normal x, y in 0..1 from a height field (rows run downward)."""
    s = k * h.shape[0] / 512
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n[..., :2] * 0.5 + 0.5


def cavity(h, k=3.0):
    n = h.shape[0] / 512
    return 1 - np.clip((blur(h, 3 * n) - h) * k + (blur(h, 12 * n) - h) * k * 0.6, 0, 0.8)


def scan(src, n=1024):
    """albedo, normal xy, roughness, occlusion, height, metal of a Poly Haven texture."""
    TEX[src] = src; f = tex(src); a = rd(f['a'], n); nr = rd(f['n'], n)
    if 'arm' in f: arm = rd(f['arm'], n); ao, ro, me = arm[..., 0], arm[..., 1], arm[..., 2]
    else: ro = rd(f['r'], n, 'L') if 'r' in f else np.full((n, n), .7, np.float32); ao = rd(f['o'], n, 'L') if 'o' in f else np.ones((n, n), np.float32); me = np.zeros((n, n), np.float32)
    h = rd(f['d'], n, 'L') if 'd' in f else None
    if h is None or np.ptp(np.percentile(h, [1, 99])) < 0.02:
        from textures import integrate
        h = integrate(nr)
    h = norm01(h, 1, 99); h = norm01(h - 0.6 * blur(h, n / 8), 1, 99.5)
    return dict(a=a, n=nr[..., :2], r=ro, ao=ao, h=h.astype(np.float32), m=me)


def neutral(a, mean=0.7, keep=0.15):
    L = a.mean(-1, keepdims=True); a = L + (a - L) * keep; return np.clip(a * (mean / a.mean()), 0, 1)


class Tiles:
    def __init__(s, name):
        s.A = area.Area(name); s.file = f'{area.JS}/areas/{name}/tiles.js'; s.src = set()
        s.T = json.loads(open(s.file).read().split('=', 1)[1].strip().rstrip(';')) if os.path.exists(s.file) else {}

    def put(s, name, a, h=None, r=0.6, ao=None, m=None, n=None, k=4.0, size=1024, nsize=512, q=80, **spec):
        """Writes one surface. Without `h` and `n` it is flat."""
        a = np.clip(np.asarray(a, np.float32), 0, 1); N = a.shape[0]
        full = lambda v: np.broadcast_to(np.asarray(v, np.float32), (N, N))
        if n is None: n = normal(h, k) if h is not None else np.full((N, N, 2), .5, np.float32)
        relief = h is not None and spec.get('depth', 0) > 0
        if ao is None: ao = cavity(h) if h is not None else 1.
        if not relief and h is not None: a = a * (0.6 + 0.4 * full(ao))[..., None]
        for suf in ('', '_n', '_h'):
            p = f'{s.A.dir}/{name}{suf}.webp'
            if os.path.exists(p): os.remove(p)
        e = s.A.tile(name, a, n, full(r), full(h) if relief else None, full(ao), full(m if m is not None else 0.), size=min(size, N), nsize=min(nsize, N), **spec)
        if q != 82: save_img(a, f'{s.A.name}/{name}.webp', q, min(size, N))
        s.T[name] = e; print(name, sum(os.path.getsize(f'{s.A.dir}/{name}{x}.webp') for x in ('', '_n', '_h') if os.path.exists(f'{s.A.dir}/{name}{x}.webp')) // 1000, 'kB', flush=True)
        return e

    def scan(s, name, src, n=1024, grade=None, rough=None, **spec):
        d = scan(src, n); s.src.add(src)
        a = d['a'] * (0.6 + 0.4 * d['ao'])[..., None]
        if grade: a = grade(a)
        r = d['r'] if rough is None else rough(d['r'])
        return s.put(name, a, d['h'], r, np.minimum(d['ao'], 0.3 + 0.7 * cavity(d['h'])), d['m'] if spec.get('metal') else None, d['n'], **spec)

    def save(s):
        open(s.file, 'w').write('// Written by tests/the-dark-forest/art/tiles.py.\nexport const TILES = {\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(s.T.items())) + '\n};\n')
        p = f'{SRC}/{s.A.name}-tiles.txt'; old = set(open(p).read().split()) if os.path.exists(p) else set()
        open(p, 'w').write('\n'.join(sorted(old | s.src)))
