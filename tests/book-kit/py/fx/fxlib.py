"""Shared helpers of the flipbook pipeline: sources -> frames -> packed flipbook.

A frame is a float32 HxWxC array with the channels of vol.cpp:
  0..5 light from +x -x +y -y +z -z (straight), 6 alpha, 7 emission, 8 glow, 9 coverage
"""
import glob, hashlib, io, json, os, shutil, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE)
import kitpack, sources

WORK = os.environ.get('FX_WORK', '/tmp/kit/work/fx')
SRC, CACHE, BIN = (os.path.join(WORK, d) for d in ('src', 'cache', 'bin'))
for d in (SRC, CACHE, BIN): os.makedirs(d, exist_ok=True)
R, L, T, B, F, K, A, E, G, COV = range(10)
NC = 10
ENC = 1.6          # emission is stored as 1 - exp(-e / ENC)
FLOWDIV = 4
PAD = 8


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), max(float(s), 0.1))
def enc(e): return np.minimum(1 - np.exp(-np.maximum(e, 0) / ENC), 0.992)
def dec(v): return -np.log(1 - np.minimum(v, 0.992)) * ENC
def md5(*a): return hashlib.md5(repr(a).encode()).hexdigest()[:16]


# ------------------------------------------------------------------ tools
_exe = {}
def exe(name):
    if name in _exe: return _exe[name]
    src = os.path.join(HERE, name + '.cpp')
    stamp = md5(open(src).read(), open(os.path.join(HERE, 'fxvol.h')).read())
    out = os.path.join(BIN, f'{name}-{stamp}')
    if not os.path.exists(out):
        subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', src, '-o', out], check=True)
    _exe[name] = (out, stamp); return _exe[name]


def kv(d): return ' '.join(f'{k}={v}' for k, v in d.items()) if isinstance(d, dict) else d


def vdb_python():
    if os.environ.get('VDB_PYTHON'): return os.environ['VDB_PYTHON'].split() + [os.path.join(HERE, 'vdbconv.py')]
    if subprocess.run([sys.executable, '-c', 'import openvdb'], capture_output=True).returncode == 0: return [sys.executable, os.path.join(HERE, 'vdbconv.py')]
    b = shutil.which('blender')
    if not b: sys.exit('need openvdb for Python or Blender')
    py = glob.glob(os.path.join(os.path.dirname(os.path.realpath(b)), '*', 'python', 'bin', 'python3*'))
    if py: return [py[0], os.path.join(HERE, 'vdbconv.py')]
    return [b, '-b', '--factory-startup', '--python', os.path.join(HERE, 'vdbconv.py'), '--']


def read_frame(fn):
    w, h, x, y, c = np.fromfile(fn, np.int32, 5)
    return np.fromfile(fn, np.float32, offset=20).reshape(h, w, c), (int(x), int(y))


def simulate(kind, **o):
    """Runs sim.cpp once per parameter set. Returns the list of volume files."""
    e, stamp = exe('sim')
    d = os.path.join(CACHE, f'sim-{kind}-{md5(stamp, sorted(o.items()))}')
    if not os.path.exists(d + '/.ok'):
        os.makedirs(d, exist_ok=True)
        subprocess.run([e, kind, d, *kv(o).split()], check=True); open(d + '/.ok', 'w').close()
    return sorted(glob.glob(d + '/*.fxv'))


def render(files, args, down=1, only='density,heat,flame', drift=0.0, jobs=None):
    """Renders .vdb or .fxv files. `args` is a string, dict or function of the index.
    Returns frames on one canvas and the pixel position of the view centre."""
    e, stamp = exe('vol')
    def job(i):
        a = kv(args(i) if callable(args) else args) + (f' t={i * drift:.3f}' if drift else '')
        return a, os.path.join(CACHE, md5(stamp, files[i], a, down, only) + '.f32')
    todo = [(i, *job(i)) for i in range(len(files))]
    missing = [t for t in todo if not os.path.exists(t[2])]
    n = jobs or max(1, (os.cpu_count() or 2) // 2)
    env = {k: v for k, v in os.environ.items() if k != 'PYTHONPATH'}
    def one(t):
        i, a, fn = t; f = files[i]; raw = f
        if f.endswith('.vdb'):
            raw = fn + '.fxv'
            subprocess.run(vdb_python() + ['--down', str(down), '--only', only, f, raw], check=True, env=env, stdout=subprocess.DEVNULL)
        subprocess.run([e, raw, fn + '.tmp', *a.split()], check=True, env={**os.environ, 'OMP_NUM_THREADS': str(max(1, (os.cpu_count() or 2) // n))})
        if raw != f: os.remove(raw)
        os.replace(fn + '.tmp', fn)
    if missing:
        with ThreadPoolExecutor(n) as ex: list(ex.map(one, missing))
    return on_canvas([read_frame(fn) for _, _, fn in todo])


def on_canvas(fr):
    x0 = min(o[0] for _, o in fr); y0 = min(o[1] for _, o in fr)
    x1 = max(o[0] + d.shape[1] for d, o in fr); y1 = max(o[1] + d.shape[0] for d, o in fr)
    res = []
    for d, (x, y) in fr:
        c = np.zeros((y1 - y0, x1 - x0, NC), np.float32); c[y - y0:y - y0 + d.shape[0], x - x0:x - x0 + d.shape[1]] = d; res.append(c)
    return res, (float(-x0), float(-y0))


def vdb(name): return sources.vdb(SRC, name)


def exr(name, i):
    import OpenEXR
    return list(OpenEXR.File(sources.unity(SRC, name)[i]).channels().values())[0].pixels.astype(np.float32)


def blank(h, w): return np.zeros((h, w, NC), np.float32)


# ------------------------------------------------------------------ shaping
def punch(e, amt, sig):
    """Local contrast on log emission."""
    if amt <= 0: return e
    l = np.log1p(np.maximum(e, 0) * 2); return np.maximum(np.expm1(l + amt * (l - blur(l, sig))), 0) / 2


def level(e, q=50, floor=0.03):
    m = e[e > max(e.max() * floor, 1e-4)]
    return float(np.percentile(m, q)) if m.size > 40 else 0.0


def expose(es, target, follow=0.5, q=50, lim=(0.3, 4.0)):
    """Gain per frame. follow=0 keeps one gain, follow=1 holds every frame at `target`."""
    lv = np.array([level(e, q) for e in es]); ok = lv > 0
    base = np.median(lv[ok]) if ok.any() else 1
    lv = ndimage.gaussian_filter1d(np.log(np.where(ok, lv, base)), 1.5, mode='nearest')
    return target / base * np.clip(np.exp(-(lv - np.log(base)) * follow), *lim)


def keyed(keys):
    """[(4, 0), (40, 20), (90, 8)] spends 20 frames between 4 and 40, then 8 up to 90."""
    f = [keys[0][0]]
    for (a, _), (b, n) in zip(keys, keys[1:]): f += [int(round(a + (b - a) * (i + 1) / n)) for i in range(n)]
    for i in range(1, len(f)): f[i] = max(f[i], f[i - 1] + 1)
    return f


def times(f): return [(i - f[0]) / max(1, f[-1] - f[0]) for i in f]


def content(f): return (f[..., A] > 0.02) | (f[..., E] > 0.03)


def extent(mask, q=0.3):
    ys, xs = np.where(mask)
    if len(xs) < 10: return None
    return np.array([np.percentile(xs, q), np.percentile(ys, q), np.percentile(xs, 100 - q) + 1, np.percentile(ys, 100 - q) + 1], float)


def centroid(m):
    tot = m.sum()
    if tot < 1e-3: return None
    return np.array([(m.sum(0) * np.arange(m.shape[1])).sum() / tot, (m.sum(1) * np.arange(m.shape[0])).sum() / tot])


def radius(mask): return float(np.sqrt(mask.sum() / np.pi))


def thicken(a, k): return 1 - (1 - np.minimum(a, 0.9995)) ** k


def norm_light(frames, q=98, gamma=1.0, floor=0.0):
    """Scales the six light maps so the brightest reaches 1, keeping their balance."""
    s = np.concatenate([f[::3, ::3][f[::3, ::3, A] > 0.3][:, :6] for f in frames[::max(1, len(frames) // 8)]] or [np.ones((1, 6))])
    if len(s) < 10: return frames
    top = np.percentile(s, q); lo = np.percentile(s, 1) * floor
    for f in frames: f[..., :6] = np.clip((f[..., :6] - lo) / max(top - lo, 1e-3), 0, 1) ** gamma
    return frames


def synth_light(a, lum=None, depth=1.0):
    """Six-way light estimated from a flat image, for sources that only exist as pictures.
    `lum` is the baked shading of the source, if any."""
    S = max(a.shape) / 256
    h = blur(a, 6 * S) * 0.6 + blur(a, 16 * S) * 0.4
    gy, gx = np.gradient(h); k = 40 * S * depth
    nx, ny = -gx * k, gy * k
    out = np.zeros(a.shape + (6,), np.float32)
    det = np.ones_like(a) if lum is None else np.clip(0.55 + 0.9 * lum, 0.3, 1.4)
    def through(dx, dy):  # cheap transmittance toward a direction
        acc = np.zeros_like(a); w = 0
        for s in (4, 10, 20, 36, 60):
            M = np.float32([[1, 0, -dx * s * S], [0, 1, -dy * s * S]])
            acc += cv2.warpAffine(h, M, a.shape[::-1], borderValue=0) * s; w += s
        return np.exp(-acc / w * 2.2 * depth)
    for i, (dx, dy) in enumerate(((1, 0), (-1, 0), (0, -1), (0, 1))):
        lam = np.clip(0.5 + (nx * dx - ny * dy) * 1.5, 0, 1)
        out[..., i] = np.clip((0.25 + 0.75 * through(dx, dy)) * (0.6 + 0.6 * lam) * det, 0, 1)
    out[..., F] = np.clip((0.85 - 0.25 * h) * det, 0, 1)
    out[..., K] = np.clip(np.exp(-h * 2.5) * 0.9 + 0.08, 0, 1)
    return out


# ------------------------------------------------------------------ sequences
class Seq:
    """frames, origin in pixels, `unit` pixels per element unit (the runtime size multiplies it).
    layout: lit | fire | blast | mask.  anchor: origin is the foot and the sprite stays upright."""
    def __init__(s, id, frames, origin, unit, layout, t=None, anchor=False, fps=0, px=128, even=0.6, cover=0.0,
                 source='own', sizeM=1.0, meta=None, q=80, tail=1.0, still=False, maxpx=320, trim=0.1, budget=1.0):
        s.id, s.frames, s.origin, s.unit, s.layout = id, frames, origin, float(unit), layout
        s.n = len(frames); s.origins = [tuple(origin)] * s.n
        s.t = list(t) if t is not None else list(np.linspace(0, 1, s.n))
        s.anchor, s.fps, s.px, s.even, s.cover, s.source, s.sizeM = anchor, fps, px, even, cover, source, sizeM
        s.meta, s.q, s.tail, s.still, s.maxpx, s.trim, s.budget = meta or {}, q, tail, still, maxpx, trim, budget
        s.loop = fps > 0

    def recentre(s, amount=1.0, sigma=3):
        cs, last = [], np.array(s.origin, float)
        for f in s.frames:
            c = centroid(f[..., A] + np.minimum(f[..., E], 2)); last = c if c is not None else last; cs.append(last)
        cs = ndimage.gaussian_filter1d(np.array(cs), sigma, axis=0, mode='nearest') if s.n > 1 else np.array(cs)
        s.origins = [tuple(np.array(s.origin) + (c - np.array(s.origin)) * amount) for c in cs]
        return s


def flow_between(a, b, limit=256):
    def g(f): return (np.clip(f[..., A] * (0.45 + 0.35 * f[..., T]) + (1 - np.exp(-f[..., E])) * 0.8, 0, 1) * 255).astype(np.uint8)
    k = min(1.0, limit / max(a.shape[:2])); sz = (max(16, int(a.shape[1] * k)), max(16, int(a.shape[0] * k)))
    ga, gb = (cv2.resize(g(f), sz, interpolation=cv2.INTER_AREA) for f in (a, b))
    fl = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(ga, gb, None)
    w = cv2.resize((content(a) | content(b)).astype(np.float32), sz, interpolation=cv2.INTER_AREA)
    ws = blur(w, 5) + 1e-3
    fl = np.dstack([blur(fl[..., c] * w, 5) / ws for c in range(2)]) * sstep(0.0, 0.1, ws)[..., None]
    return cv2.resize(fl, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR) / k


def premul(f):
    o = f.copy(); o[..., :6] *= f[..., A:A + 1]; return o
def unpremul(f):
    o = f.copy(); o[..., :6] /= np.maximum(f[..., A:A + 1], 1e-3); return o


def warp(img, fl, k):
    h, w = img.shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    mx, my = xx + fl[..., 0] * k, yy + fl[..., 1] * k
    return np.dstack([cv2.remap(np.ascontiguousarray(img[..., c:c + 4]), mx, my, cv2.INTER_LINEAR, borderValue=0) for c in range(0, img.shape[2], 4)])[..., :img.shape[2]]


def make_loop(frames, n, morph=True, keep=0.25):
    """Folds the frames past n back over the head. With morph, both sides are pushed toward each other."""
    X = len(frames) - n; res = [f.copy() for f in frames[:n]]
    for i in range(X):
        w = (i + 0.5) / X; a, b = premul(frames[n + i]), premul(frames[i])
        if morph:
            fl = flow_between(frames[n + i], frames[i])
            a, b = warp(a, fl, -w), warp(b, fl, 1 - w)
        m = a * (1 - w) + b * w
        boost = 1 + keep * 4 * w * (1 - w)
        o = unpremul(m); o[..., A] = np.minimum(1, m[..., A] * boost); o[..., E] *= boost
        res[i] = o
    return res


def crop(img, b, w, h):
    sx, sy = w / (b[2] - b[0]), h / (b[3] - b[1])
    if sx < 0.8: img = blur(img, 0.45 / sx)
    M = np.float32([[sx, 0, -b[0] * sx + 0.5 * sx - 0.5], [0, sy, -b[1] * sy + 0.5 * sy - 0.5]])
    if img.ndim == 2: return cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_LINEAR, borderValue=0)
    return np.dstack([cv2.warpAffine(np.ascontiguousarray(img[..., c:c + 4]), M, (w, h), flags=cv2.INTER_LINEAR, borderValue=0) for c in range(0, img.shape[2], 4)])[..., :img.shape[2]]


def fill(rgb, a, thr=0.02):
    """Extends colour past the silhouette so filtering never pulls in black."""
    m = a > thr
    if not m.any(): return np.full_like(rgb, 0.5)
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    f = rgb[idx[0], idx[1]]
    sm = np.dstack([blur(np.ascontiguousarray(f[..., c]), 3) for c in range(f.shape[2])])
    return np.where(m[..., None], rgb, sm)


# ------------------------------------------------------------------ packing
def frame_boxes(s):
    Bx = [extent(content(f), s.trim) for f in s.frames]
    good = [b for b in Bx if b is not None]
    if not good: raise RuntimeError(f'{s.id}: empty')
    last = good[0]
    for i in range(s.n):
        if Bx[i] is None: Bx[i] = last
        last = Bx[i]
    Bx = np.array(Bx) - np.array(s.origins)[:, [0, 1, 0, 1]]  # relative to each origin
    if s.loop or s.still:
        Bx = np.tile(np.r_[Bx[:, :2].min(0), Bx[:, 2:].max(0)], (s.n, 1))
    elif s.n > 2:
        lo = ndimage.minimum_filter1d(Bx[:, :2], 5, axis=0, mode='nearest'); hi = ndimage.maximum_filter1d(Bx[:, 2:], 5, axis=0, mode='nearest')
        Bx = ndimage.gaussian_filter1d(np.hstack([lo, hi]), 1.0, axis=0, mode='nearest')
    m = 0.05 * s.unit + 2
    return Bx + np.array([-m, -m, m, m])


def skyline(tiles, W):
    g = FLOWDIV; sky = np.zeros(W // g, int)
    for t in sorted(tiles, key=lambda t: (-t['h'], -t['w'])):
        w, h = (t['w'] + 2 * PAD) // g, t['h'] + 2 * PAD
        top = np.lib.stride_tricks.sliding_window_view(sky, w).max(1)
        x = int(np.argmin(top)); y = int(top[x]); sky[x:x + w] = y + h
        t['x'], t['y'] = x * g + PAD, y + PAD
    return int(np.ceil(sky.max() / 16) * 16)


def webp(arr, q, lossless=False):
    a = (np.clip(np.nan_to_num(arr), 0, 1) * 255 + 0.5).astype(np.uint8)
    if a.ndim == 2: a = np.dstack([a] * 3)
    b = io.BytesIO(); Image.fromarray(a).save(b, 'WEBP', quality=q, method=6, lossless=lossless); return np.frombuffer(b.getvalue(), np.uint8)


def pack(s, out, maxw=1536):
    """Writes <out>/<id>.bin. Sheets are opaque so browsers cannot damage them by premultiplying.
      a     full size.  fire: emission (grey)   mask: (mask, core, extra)
                        lit: (alpha, front, top)   blast: (alpha, emission, top)
      b     half size, lit and blast: (right, left, back)
      c     half size.  lit: bottom (grey)   blast: bottom beside front (grey, double width)
      flow  quarter size: displacement to the next frame in element units, y down
      table per frame: x y w h in texels, cx cy hw hh in element units (y up), time 0..1
    """
    Bx = frame_boxes(s); tiles = []
    lit = s.layout in ('lit', 'blast')
    dens = []
    for i, b in enumerate(Bx):
        bw, bh = b[2] - b[0], b[3] - b[1]
        rel = np.sqrt(bw * bh) / (2.4 * s.unit)
        d = s.px / s.unit * (1 if s.loop or s.still else np.clip(rel, 0.3, 3) ** -s.even)
        if s.tail < 1: d *= 1 - (1 - s.tail) * sstep(s.meta.get('burn', 0.5), s.meta.get('burn', 0.5) + 0.25, s.t[i])
        dens.append(min(d, 1.5))
    big = max(max(b[2] - b[0], b[3] - b[1]) * d for b, d in zip(Bx, dens))
    shrink = min(1.0, s.maxpx / big)
    # `budget` caps the sheet in megatexels, since every loaded flipbook shares one atlas
    used = sum(((b[2] - b[0]) * d * shrink + 2 * PAD) * ((b[3] - b[1]) * d * shrink + 2 * PAD) for b, d in zip(Bx, dens))
    if used > s.budget * 1e6: shrink *= np.sqrt(s.budget * 1e6 / used) * 0.97
    for i, f in enumerate(s.frames):
        b = Bx[i]; bw, bh = b[2] - b[0], b[3] - b[1]; d = dens[i] * shrink
        w, h = (max(16, int(round(v * d / 8)) * 8) for v in (bw, bh))
        ox, oy = s.origins[i]; ab = b + np.array([ox, oy, ox, oy])
        c = crop(premul(f), ab, w, h)
        yy = np.arange(h)[:, None]; xx = np.arange(w)[None, :]
        edge = sstep(0, 3, np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)))
        c = unpremul(c * edge[..., None])
        if lit: c[..., :6] = fill(np.clip(c[..., :6], 0, 1), c[..., A])
        if s.layout == 'mask': c[..., E:G + 1] = fill(np.clip(c[..., E:G + 1], 0, 1), c[..., A], 0.004)
        fl = None
        if not s.still and s.n > 1:
            j = (i + 1) % s.n if s.loop else min(i + 1, s.n - 1)
            if j != i:
                fl = flow_between(f, s.frames[j]) - (np.array(s.origins[j]) - np.array(s.origins[i])).astype(np.float32)
                fl = crop(fl, ab, w // FLOWDIV, h // FLOWDIV) / s.unit
            else: fl = np.zeros((h // FLOWDIV, w // FLOWDIV, 2), np.float32)
        tiles.append({'img': c, 'flow': fl, 'w': w, 'h': h, 'rect': ((b[0] + b[2]) / 2 / s.unit, -(b[1] + b[3]) / 2 / s.unit, bw / 2 / s.unit, bh / 2 / s.unit)})
    area = sum((t['w'] + 2 * PAD) * (t['h'] + 2 * PAD) for t in tiles)
    W = int(min(maxw, max(max(t['w'] for t in tiles) + 2 * PAD, np.ceil(np.sqrt(area) * 1.05 / 64) * 64)))
    W = -(-W // 16) * 16
    H = skyline(tiles, W)
    full = np.zeros((H, W, NC), np.float32); full[..., :6] = 0.5
    flowmax = 0.0
    if tiles[0]['flow'] is not None:
        flowmax = float(max(0.02, np.percentile(np.concatenate([np.abs(t['flow']).ravel() for t in tiles]), 99.5)))
        FL = np.full((H // FLOWDIV, W // FLOWDIV, 3), 0.5, np.float32)
    table = []
    for i, t in enumerate(tiles):
        x, y, w, h = t['x'], t['y'], t['w'], t['h']
        img = np.pad(t['img'], ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge'); img[:PAD, :, A:] = 0; img[-PAD:, :, A:] = 0; img[:, :PAD, A:] = 0; img[:, -PAD:, A:] = 0
        full[y - PAD:y + h + PAD, x - PAD:x + w + PAD] = img
        if flowmax:
            p = PAD // FLOWDIV; fl = np.pad(np.clip(0.5 + t['flow'] / (2 * flowmax), 0, 1), ((p, p), (p, p), (0, 0)), mode='edge')
            FL[y // FLOWDIV - p:y // FLOWDIV + h // FLOWDIV + p, x // FLOWDIV - p:x // FLOWDIV + w // FLOWDIV + p, :2] = fl
        table.append([x, y, w, h, *t['rect'], s.t[i]])
    ext = [max(abs(r[4]) + r[6] for r in table), max(r[5] + r[7] for r in table), min(r[5] - r[7] for r in table)]
    meta = dict(kind='flipbook', v=1, id=s.id, layout=s.layout, frames=s.n, fps=s.fps, loop=s.loop, still=s.still, anchor=s.anchor,
                size=[W, H], sizeM=s.sizeM, flow=round(flowmax, 4), enc=ENC, cover=s.cover, ext=[round(float(v), 3) for v in ext],
                source=sources.credit(s.source), **s.meta)
    P = kitpack.Pack(**meta)
    P.add('table', np.array(table, np.float32))
    q = int(os.environ.get('FX_Q', s.q))
    half = lambda ch: cv2.resize(np.ascontiguousarray(full[..., ch]), (W // 2, H // 2), interpolation=cv2.INTER_AREA)
    if s.layout == 'fire':
        P.add('a', webp(enc(full[..., E]), q))
    elif s.layout == 'mask':
        P.add('a', webp(np.dstack([full[..., A], full[..., E], full[..., G]]), q))
    else:
        # Sheet a carries what needs full detail; b and c the rest of the light at half size.
        third = full[..., F] if s.layout == 'lit' else enc(full[..., E])
        P.add('a', webp(np.dstack([full[..., A], third, full[..., T]]), q))
        P.add('b', webp(half([R, L, K]), q - 6))
        # c: bottom light beside front light, side by side in one grey sheet
        cc = np.hstack([half(B), half(F)]) if s.layout == 'blast' else half(B)
        P.add('c', webp(cc, q - 6))
    if flowmax: P.add('flow', webp(FL, 75))
    n = P.save(os.path.join(out, s.id + '.bin'), 6)
    print(f'{s.id}: {s.layout} {s.n} frames, {W}x{H}, {n // 1024} KB', flush=True)
    return meta, n


# ------------------------------------------------------------------ preview
STOPS = [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1]
COLS = np.array([[0, 0, 0], [60, 14, 6], [128, 46, 20], [200, 84, 32], [240, 124, 46], [250, 158, 62], [251, 190, 84], [252, 220, 112], [253, 242, 170]]) / 255
def ramp(t): return np.stack([np.interp(t, STOPS, COLS[:, i]) for i in range(3)], -1)


def shade(f, light=(0.6, 0.7, 0.4), albedo=0.6, bg=(0.32, 0.38, 0.46), cover=0.8, key=1.6, amb=0.35):
    d = np.array(light, float); d /= np.linalg.norm(d)
    w = [max(d[0], 0) ** 2, max(-d[0], 0) ** 2, max(d[1], 0) ** 2, max(-d[1], 0) ** 2, max(d[2], 0) ** 2, max(-d[2], 0) ** 2]
    l = sum(f[..., i] * w[i] for i in range(6)) * key + amb * (f[..., T] * 0.8 + f[..., F] * 0.5 + f[..., R] * 0.3 + f[..., L] * 0.3)
    a = f[..., A:A + 1]; t = 1 - np.exp(-f[..., E]); cov = sstep(0.02, 0.3, t)[..., None] * cover
    lin = np.array(bg) * (1 - a) + (l[..., None] * albedo) * a
    disp = np.clip(lin, 0, 1) ** (1 / 2.2)
    return np.clip(disp * (1 - cov) + ramp(t), 0, 1)


def preview(s, path, cols=8, rows=2, S=200, **kw):
    Bx = frame_boxes(s) / s.unit
    x0, y0, x1, y1 = Bx[:, 0].min(), Bx[:, 1].min(), Bx[:, 2].max(), Bx[:, 3].max()
    r = max(x1 - x0, y1 - y0) / 2; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    cells = []
    for i in np.linspace(0, s.n - 1, cols * rows).astype(int):
        ox, oy = s.origins[i]
        c = unpremul(crop(premul(s.frames[i]), (ox + (cx - r) * s.unit, oy + (cy - r) * s.unit, ox + (cx + r) * s.unit, oy + (cy + r) * s.unit), S, S))
        cells.append(shade(c, **kw))
    img = np.concatenate([np.concatenate(cells[r * cols:(r + 1) * cols], 1) for r in range(rows)], 0)
    Image.fromarray((img * 255).astype(np.uint8)).save(path, quality=90)
