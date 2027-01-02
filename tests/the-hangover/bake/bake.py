#!/usr/bin/env python3
"""Bakes captured places into light grids for games/the-hangover/js/bake.

  bake.py /tmp/bake [regex] [--fast] [--force] [--reuse]

Each grid stores how light travels through the place, separately for sky, sun and lamps,
so the game can recombine it when a look's colours or strengths change.
"""
import ctypes, glob, gzip, hashlib, json, math, os, re, struct, sys, time
import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
OUT = os.path.join(ROOT, 'games/the-hangover/assets/bake')
LIB = ctypes.CDLL(os.path.join(os.environ.get('BAKE_HOME', '/tmp/bake/lib'), 'libtrace.so'))
F = ctypes.POINTER(ctypes.c_float)
fp = lambda a: a.ctypes.data_as(F)
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)

class Params(ctypes.Structure):
    _fields_ = [('lo', ctypes.c_float * 3), ('size', ctypes.c_float * 3), ('n', ctypes.c_int * 3), ('sunD', ctypes.c_float * 3),
                ('rays', ctypes.c_int), ('bounces', ctypes.c_int), ('indoor', ctypes.c_int),
                ('floorY', ctypes.c_float), ('aoR', ctypes.c_float), ('ground', ctypes.c_float), ('reach', ctypes.c_float),
                ('shellLo', ctypes.c_float * 3), ('shellHi', ctypes.c_float * 3), ('gAlb', ctypes.c_float * 3), ('gY', ctypes.c_float),
                ('leak', ctypes.c_float), ('nwin', ctypes.c_int), ('win', F)]

def region(m):
    """The box to fill with probes, and the grid."""
    b, a = m['box'], m['area']
    o = m.get('bake') if isinstance(m.get('bake'), dict) else {}
    if m['indoor']:
        lo = np.array([b['x0'], b['floor'], b['z0']]); hi = np.array([b['x1'], b['ceil'], b['z1']])
        # sprawling plans: keep to where the story goes
        for i in (0, 2):
            if hi[i] - lo[i] > 44: lo[i] = max(lo[i], a[i] - 10); hi[i] = min(hi[i], a[i + 3] + 10)
        hi[1] = min(hi[1], lo[1] + 8)
        cell, cap = 0.35, 20000
    else:
        pad = 6 if m['lamps'] and len(m['lamps']) > 3 else 10
        lo = np.array([a[0] - pad, min(b['floor'], a[1]), a[2] - pad * 1.]); hi = np.array([a[3] + pad, 0, a[5] + pad * 1.])
        hi[1] = lo[1] + min(10, max(6, a[4] - lo[1] + 4))
        for i in (0, 2):
            c = (lo[i] + hi[i]) / 2; w = min(hi[i] - lo[i], 80); lo[i], hi[i] = c - w / 2, c + w / 2
        cell, cap = (0.6 if len(m['lamps']) > 3 else 0.9), 14000
    if 'box' in o: lo, hi = np.array(o['box'][:3], float), np.array(o['box'][3:], float)
    size = hi - lo
    while np.prod(np.maximum(2, np.round(size / cell))) > cap: cell *= 1.05
    n = np.maximum(3, np.round(size / cell)).astype(int)
    return lo, size, n

def lamps_of(m, pos, att, lo, size):
    L = [l for l in m['lamps'] if all(lo[i] - l['r'] < l['p'][i] < lo[i] + size[i] + l['r'] for i in range(3))]
    L.sort(key=lambda l: -l['k'] * float(np.dot(l['c'], LUM)))
    L = L[:48]
    if not L: return L, np.zeros((0, 16), np.float32)
    pts = np.array([l['p'] for l in L], np.float32); near = np.zeros((len(L), 4), np.float32)
    LIB.probeLamps(fp(pos), fp(att), len(att), fp(pts), len(L), fp(near))
    # Give overlapping lamps different channels.
    for i, l in enumerate(L):
        cost = np.zeros(4)
        for j in range(i):
            d = np.linalg.norm(pts[i] - pts[j]); r = min(l['r'], 8) + min(L[j]['r'], 8)
            if d < r: cost[L[j]['ch']] += (1 - d / r) * L[j]['k']
        l['ch'] = int(np.argmin(cost + np.arange(4) * 1e-3))
        # A lamp inside its own fitting must still shine out of it.
        l['clear'] = float(np.clip(near[i, 2] + 0.08, 0.3, 0.9)) if near[i, 2] < 0.8 else 0.3
    A = np.zeros((len(L), 16), np.float32)
    for i, l in enumerate(L):
        A[i, :3] = l['p']; A[i, 3] = l['r']; A[i, 4:7] = np.array(l['c']) * l['k']
        if l['d']: A[i, 7] = math.cos(l['angle']); A[i, 8:11] = l['d']; A[i, 11] = math.cos(l['angle'] * (1 - l['penumbra'])) + 1e-4
        else: A[i, 7] = -2
        A[i, 12] = l['ch']; A[i, 13] = l['clear']
    return L, A

def fill(v, ok, passes=6, default=0.0):
    """Spreads valid values into empty cells."""
    v = v.copy(); ok = ok.copy(); v[~ok] = 0
    k = np.ones((3, 3, 3), np.float32)
    for _ in range(passes):
        if ok.all(): break
        w = ndimage.convolve(ok.astype(np.float32), k, mode='constant')
        new = (~ok) & (w > 0)
        if not new.any(): break
        for c in range(v.shape[-1]):
            s = ndimage.convolve(v[..., c], k, mode='constant'); v[..., c][new] = s[new] / w[new]
        ok |= new
    v[~ok] = default
    return v

def smooth(v, ok, s=0.6):
    w = ndimage.gaussian_filter(ok.astype(np.float32), s, mode='nearest')
    out = np.empty_like(v)
    for c in range(v.shape[-1]): out[..., c] = ndimage.gaussian_filter(np.where(ok, v[..., c], 0), s, mode='nearest') / np.maximum(w, 1e-4)
    return out

# Array axes are z, y, x; link bits are x, y, z.
AX = (2, 1, 0)
def links(bits, shift=0):
    """-> per array axis, whether each cell sees the next one along it."""
    b = bits.astype(np.int32); L = [None] * 3
    for i, ax in enumerate(AX): L[ax] = ((b >> (i + shift)) & 1) > 0
    return L

def sl(ax, a, b):
    s = [slice(None)] * 3; s[ax] = slice(a, b); return tuple(s)

def blur(v, ok, L, passes=2, k=0.5):
    """Smooths between neighbours that can see each other, so light stays on its side of a wall."""
    v = np.where(ok[..., None], v, 0).astype(np.float32)
    for _ in range(passes):
        acc = v.copy(); w = np.ones(ok.shape, np.float32)
        for ax in range(3):
            lo, hi = sl(ax, 0, -1), sl(ax, 1, None)
            e = (L[ax][lo] & ok[lo] & ok[hi]).astype(np.float32) * k
            acc[lo] += v[hi] * e[..., None]; acc[hi] += v[lo] * e[..., None]; w[lo] += e; w[hi] += e
        v = acc / w[..., None]
    return v

def flood(seed, ok, L, steps=400):
    r = seed & ok
    E = [(L[ax][sl(ax, 0, -1)] & ok[sl(ax, 0, -1)] & ok[sl(ax, 1, None)]) for ax in range(3)]
    for _ in range(steps):
        n = r.copy()
        for ax in range(3):
            lo, hi = sl(ax, 0, -1), sl(ax, 1, None)
            n[hi] |= r[lo] & E[ax]; n[lo] |= r[hi] & E[ax]
        if (n == r).all(): break
        r = n
    return r

def centres(lo, size, n):
    z, y, x = np.meshgrid(*[(np.arange(c) + 0.5) / c for c in (n[2], n[1], n[0])], indexing='ij')
    return lo + np.stack([x, y, z], -1) * size

def weight(spots, C):
    """How much of the story happens around each cell."""
    w = np.zeros(C.shape[:3], np.float32)
    for x, y, z, k in spots[:120]:
        d2 = (C[..., 0] - x) ** 2 + (C[..., 2] - z) ** 2 + ((C[..., 1] - y - 1.2) * 1.5) ** 2
        w += np.sqrt(k) * np.exp(-d2 / 8.0)
    return w / max(w.max(), 1e-6)

def enc(v):
    """sqrt-encoded bytes and the range."""
    r = float(max(np.percentile(v, 99.7), 1e-4))
    return np.round(np.sqrt(np.clip(v / r, 0, 1)) * 255).astype(np.uint8), r
def encd(d): return np.round((np.clip(d, -2, 2) / 4 + 0.5) * 255).astype(np.uint8)
def enc1(v): return np.round(np.clip(v, 0, 1) * 255).astype(np.uint8)

def inside(out, ok, L, spots, lo, size, n):
    """The part of an interior's box that belongs to its rooms."""
    roofed = out[..., 36] > 0.5
    # A column counts as roofed when its lower cells are.
    col = roofed[:, :max(1, n[1] // 2)].mean(1) > 0.3
    col = ndimage.binary_closing(col, iterations=1, border_value=0) | col
    room = ok & col[:, None, :]
    seed = np.zeros_like(ok)
    for x, y, z, _ in spots:
        i, j, k = np.floor((np.array([x, y + 1.2, z]) - lo) / size * n).astype(int)
        if 0 <= i < n[0] and 0 <= k < n[2]: seed[k, min(n[1] - 1, max(0, j))][i] = True
    r = flood(seed, room, L)
    if r.sum() < 0.25 * room.sum(): r = room if room.sum() > 0.2 * ok.sum() else ok
    return r

VERSION = 3   # raise when the tracer or this script changes what it produces

def digest(path, spots):
    """What a grid depends on, coarsely enough that an unchanged set keeps its grid."""
    m = json.load(open(path + '.json'))
    r = lambda v: [r(x) for x in v] if isinstance(v, list) else {k: r(x) for k, x in sorted(v.items())} if isinstance(v, dict) else round(v, 1) if isinstance(v, float) else v
    keep = {k: r(m.get(k)) for k in ('indoor', 'sun', 'lamps', 'windows', 'bake', 'plan')}
    keep['box'] = r({k: m['box'][k] for k in ('x0', 'z0', 'x1', 'z1', 'floor', 'ceil')})
    keep['tris'] = round(math.log(m['tris'] + 10) * 30); keep['sign'] = round(math.log(m.get('sign', 0) + 10) * 30)
    keep['where'] = sorted({(round(x / 6), round(z / 6)) for x, _, z, w in spots[:25]})
    return hashlib.sha1(json.dumps([VERSION, keep]).encode()).hexdigest()[:12]

def head_of(f):
    with gzip.open(f) as g:
        b = g.read(8); return json.loads(g.read(struct.unpack('<I', b[4:])[0]))

def bake(path, fast=False, spots=()):
    m = json.load(open(path + '.json'))
    pos = np.fromfile(path + '.pos', np.float32).reshape(-1, 9); att = np.fromfile(path + '.att', np.float32).reshape(-1, 8)
    good = np.isfinite(pos).all(1) & np.isfinite(att).all(1); pos, att = np.ascontiguousarray(pos[good]), np.ascontiguousarray(att[good])
    lo, size, n = region(m)
    o = m.get('bake') if isinstance(m.get('bake'), dict) else {}
    name = os.path.basename(path)
    # Outdoors the sun and the live solver carry the picture.
    if not m['indoor'] and not m.get('bake'):
        if os.path.exists(f'{OUT}/{name}.bin'): os.remove(f'{OUT}/{name}.bin')
        return None
    L, A = lamps_of(m, pos, att, lo, size)
    sun = m['sun']['power'] > 0.01 and m['sun']['cast']
    f3 = lambda v: (ctypes.c_float * 3)(*[float(x) for x in v]); b = m['box']
    shell = ([b['x0'] - 1.5, b['floor'] - 3, b['z0'] - 1.5], [b['x1'] + 1.5, b['ceil'] + 4, b['z1'] + 1.5])
    win = np.array([[*w['p'][:3], min(4.0, max(1.5, w['r'] * 0.5))] for w in m.get('windows', []) if isinstance(w.get('p'), list)], np.float32).reshape(-1, 4)
    P = Params(f3(lo), f3(size), (ctypes.c_int * 3)(*n), f3(m['sun']['dir']),
               128 if fast else 1024, 2 if fast else 4, int(m['indoor']), b['floor'], 3.0 if m['indoor'] else 4.0, 0.35, 1.0 if sun else 0.0,
               f3(shell[0]), f3(shell[1]), f3(b['floorAlbedo'] or b['albedo']), float(lo[1]) - (0.05 if m['indoor'] else 0.6),
               float(o.get('leak', 0.0)), len(win), fp(win))
    reach = np.ones(len(L), np.float32)
    if L: LIB.lampReach(fp(pos), fp(att), len(att), fp(A), len(A), ctypes.c_float(1.0), fp(reach))
    for i, l in enumerate(L):
        # A lamp shut inside geometry was meant to shine through it.
        l['keep'] = float(np.clip((reach[i] - 0.15) / 0.25, 0, 1))
        if l['keep'] < 0.3: A[i, 13] = max(A[i, 13], min(l['r'], 3.0))
    out = np.zeros((n[2], n[1], n[0], 40), np.float32)
    t = time.time()
    if '--reuse' in sys.argv and os.path.exists(path + '.npz'): out = np.load(path + '.npz')['out']
    else: LIB.bake(fp(pos), fp(att), len(att), fp(A), len(A), ctypes.byref(P), fp(out))
    ok = out[..., 29] > 0.5
    if ok.mean() < 0.05: print(name, 'no open space'); return None
    K = links(out[..., 35])
    if m['indoor']: ok = inside(out, ok, links(out[..., 35], 3), spots, lo, size, n)
    C = centres(lo, size, n)
    W = weight(spots, C) if len(spots) else np.ones(ok.shape, np.float32)
    W = np.where(ok, W, 0)
    if W.sum() < 1: W = ok.astype(np.float32)

    def spread(v, has, passes=2, k=0.5, default=0.0):
        return fill(blur(v, has, K, passes, k), has, 12, default)

    slabs, rng = [], {}
    def light(name, i):
        c, d = out[..., i:i + 3], out[..., i + 3:i + 6]
        l = (c @ LUM)[..., None]
        c2 = spread(c, ok, 3); d2 = spread(d * l, ok, 4) / np.maximum((c2 @ LUM)[..., None], 1e-6)
        e, rng[name] = enc(c2); slabs.append(e); slabs.append(encd(d2))
        return c2
    sky = light('sky', 0); sb = light('sun', 6); lb = light('lamp', 12)
    op = spread(out[..., 18:22], ok, 1, 0.5, 0.5)
    slabs.append(np.concatenate([enc1(op[..., :1]), encd(op[..., 1:])], -1))
    ch = np.ones(out.shape[:3] + (4,), np.float32)
    for i in range(4):
        v = out[..., 22 + i]; has = ok & (v >= 0)
        if has.any(): ch[..., i] = fill(blur(v[..., None], has, K, 1, 0.35), has, 4, 1.0)[..., 0]
    slabs.append(enc1(ch))
    has = ok & (out[..., 27] > 0)
    agg = fill(blur(out[..., 26:27], has, K, 1, 0.35), has, 4, 1.0) if has.any() else np.ones(out.shape[:3] + (1,), np.float32)
    sv = fill(out[..., 28:29], ok)
    enc_ = ok[..., None].astype(np.float32) if m['indoor'] else fill(smooth(out[..., 30:31], ok, 0.8), ok)
    direct, rng['direct'] = enc(spread(out[..., 31:32], ok))
    slabs.append(np.concatenate([enc1(np.concatenate([agg, sv, enc_, W[..., None]], -1)), direct], -1))

    # Statistics over where the story happens.
    mean = lambda v: round(float(((v @ LUM) * W).sum() / W.sum()), 5)
    head = dict(v=VERSION, key=digest(path, spots), n=[int(x) for x in n], lo=[round(float(x), 3) for x in lo], size=[round(float(x), 3) for x in size], indoor=m['indoor'], range=rng,
                mean=dict(sky=mean(sky), sun=mean(sb), lamp=mean(lb), open=round(float((op[..., 0] * W).sum() / W.sum()), 3),
                          vis=round(float(out[ok][:, 31].sum() / max(out[ok][:, 27].sum(), 1e-6)) if has.any() else 1.0, 3),
                          sky90=round(float(np.percentile(sky[ok] @ LUM, 90)), 5), cover=round(float(ok.mean()), 3)),
                sun=dict(dir=m['sun']['dir'], on=bool(sun)), lamps=[[round(x, 2) for x in l['p']] + [l['ch'], round(l['k'] * float(np.dot(l['c'], LUM)), 3), round(l['keep'], 2)] for l in L],
                layout=[s.shape[-1] for s in slabs], sign=m.get('sign', 0), plan=m.get('plan', 0))
    # Planar, delta-coded along x.
    def code(s):
        a = np.moveaxis(s, -1, 0).astype(np.int16); d = np.diff(a, axis=-1, prepend=0)
        return (d & 255).astype(np.uint8).tobytes()
    blob = b''.join(code(s) for s in slabs)
    h = json.dumps(head, separators=(',', ':')).encode()
    data = gzip.compress(b'HGB1' + struct.pack('<I', len(h)) + h + blob, 9, mtime=0)
    os.makedirs(OUT, exist_ok=True); open(f'{OUT}/{name}.bin', 'wb').write(data)
    np.savez_compressed(path + '.npz', out=out, ok=ok)
    M = head['mean']
    print(f"{name}: {tuple(int(x) for x in n)} cell {size[0] / n[0]:.2f} kept {ok.mean():.2f} sky {M['sky']:.3f}/{M['sky90']:.3f} sun {M['sun']:.4f} "
          f"lamp {M['lamp']:.4f} open {M['open']:.2f} vis {M['vis']:.2f} lamps {len(L)} free {sum(l['keep'] < 0.5 for l in L)} {len(data) // 1024}K {time.time() - t:.0f}s", flush=True)
    return head

def index():
    idx = {}
    for f in sorted(glob.glob(f'{OUT}/*.bin')):
        name = os.path.basename(f)[:-4]; idx[name] = os.path.getsize(f)
    src = '// Written by tests/the-hangover/bake/bake.py. Baked grids in assets/bake/, named place[.variant].look.\nexport const BAKED = ' + json.dumps(sorted(idx), indent=0).replace('\n', ' ') + ';\n'
    open(f'{ROOT}/games/the-hangover/js/bake/index-data.js', 'w').write(src)
    print(len(idx), 'grids,', sum(idx.values()) // 1024, 'K')

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    sv = args[0] + '/survey.json'
    spots = {'.'.join(x for x in (e['place'], e['variant'], e['look']) if x): e.get('spots', []) for e in json.load(open(sv))} if os.path.exists(sv) else {}
    for f in sorted(glob.glob(args[0] + '/scene/*.json')):
        p = f[:-5]; name = os.path.basename(p)
        if spots and name not in spots: continue
        if len(args) > 1 and not re.search(args[1], name): continue
        o = f'{OUT}/{name}.bin'
        if '--force' not in sys.argv and os.path.exists(o) and head_of(o).get('key') == digest(p, spots.get(name, ())): continue
        if json.load(open(f)).get('bake') is False:
            if os.path.exists(o): os.remove(o)
            continue
        bake(p, '--fast' in sys.argv, spots.get(name, ()))
    # Grids of places and looks the story no longer visits.
    if spots and (len(args) < 2 or args[1] == '.'):
        for f in glob.glob(f'{OUT}/*.bin'):
            if os.path.basename(f)[:-4] not in spots: os.remove(f); print('dropped', os.path.basename(f))
    index()
