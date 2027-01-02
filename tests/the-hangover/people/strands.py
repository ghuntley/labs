"""Hair for fitted heads. Tens of thousands of strands are grown along a combing field, gathered into clumps,
baked into the scalp's texture and carried outward on layered cards. Cards share one sheet that holds
shade, coverage and a value of each strand's own; every card vertex knows its flow, depth and place along the strand."""
import hashlib, inspect
import numpy as np, cv2
from lib import *
from mesh import Part
import groom
from groom import Volume, along, resample, soften, V3, around, roots, outside, clump

FILE = 'hair/strands.webp'
SW, SH = 2048, 2048
CELLS = {}
def _row(y, h, names, w=256):
    for i, n in enumerate(names.split()): CELLS[n] = (i * w, y, w, h)
_row(0, 1024, 'dense dense2 lock lock2 lock3 wave wave2 thin')
_row(1024, 512, 'tuft tuft2 tuft3 sweep sweep2 crop short fuzz')
_row(1536, 256, 'wisp fly edge edge2 beard beard2 beard3 stache')
_row(1792, 256, 'curl curl2 sparse sparse2 brow brow2')
CELLS['lash'] = (1536, 1792, 512, 256)


def cell_uv(name, u, v, flip=False):
    x, y, w, h = CELLS[name]; u = 1 - u if flip else u
    return np.stack([(x + 4 + u * (w - 8)) / SW, 1 - (y + 4 + v * (h - 8)) / SH], -1)


SPEC = {
    'dense': dict(n=700, groups=9, gather=.5, spread=.44, L=(.75, 1.), rad=2.2, frizz=3, root=.1, sep=.2),
    'dense2': dict(n=620, groups=8, gather=.6, spread=.43, L=(.7, 1.), rad=2.2, frizz=3, root=.1, wave=.02, freq=1.2, sep=.3),
    'lock': dict(n=380, groups=7, gather=.75, spread=.42, L=(.65, 1.), rad=2.1, frizz=3, sep=.6),
    'lock2': dict(n=320, groups=5, gather=.85, spread=.4, L=(.7, 1.), rad=2.1, frizz=4, wave=.025, sep=.7),
    'lock3': dict(n=340, groups=10, gather=.7, spread=.43, L=(.55, 1.), rad=2., frizz=4, stray=.1, sep=.6),
    'wave': dict(n=360, groups=6, gather=.8, spread=.34, L=(.7, 1.), rad=2.1, wave=.06, freq=1.6, sync=.8, frizz=4, sep=.6),
    'wave2': dict(n=280, groups=7, gather=.75, spread=.35, L=(.6, 1.), rad=2., wave=.05, freq=2.2, sync=.5, frizz=5, sep=.7),
    'thin': dict(n=150, groups=7, gather=.65, spread=.42, L=(.55, 1.), rad=2., wave=.03, frizz=6, stray=.15, sep=.8),
    'tuft': dict(n=380, groups=10, gather=.6, spread=.44, L=(.6, 1.), rad=2.2, frizz=3, root=.25, taper=.7, start=.2, sep=.5),
    'tuft2': dict(n=280, groups=7, gather=.75, spread=.42, L=(.55, 1.), rad=2.2, wave=.03, freq=1, frizz=4, root=.25, taper=.7, start=.2, sep=.6),
    'tuft3': dict(n=330, groups=12, gather=.55, spread=.45, L=(.5, 1.), rad=2.1, frizz=4, root=.25, taper=.7, start=.25, stray=.1, sep=.5),
    'sweep': dict(n=420, groups=9, gather=.7, spread=.42, L=(.65, 1.), rad=2.2, wave=.03, freq=1, sync=1., bend=.06, frizz=3, root=.25, start=.2, sep=.5),
    'sweep2': dict(n=320, groups=7, gather=.8, spread=.4, L=(.6, 1.), rad=2.2, wave=.04, freq=1.2, sync=1., bend=-.06, frizz=4, root=.25, start=.2, stray=.1, sep=.6),
    'crop': dict(n=520, groups=14, gather=.4, spread=.46, L=(.5, 1.), rad=2.1, frizz=3, root=.3, taper=.8, start=.4, sep=.3),
    'short': dict(n=420, groups=12, gather=.45, spread=.45, L=(.5, 1.), rad=2.1, frizz=4, root=.3, taper=.8, start=.35, sep=.4),
    'fuzz': dict(n=130, groups=10, gather=.3, spread=.43, L=(.4, 1.), rad=1.9, frizz=8, root=.3, taper=.8, start=.3, stray=.3, alpha=.85, sep=.8),
    'wisp': dict(n=50, groups=5, gather=.55, spread=.4, L=(.5, 1.), rad=2., wave=.05, freq=1, frizz=7, stray=.3, alpha=.9, k=20, sep=.8),
    'fly': dict(n=14, groups=5, gather=.2, spread=.3, L=(.5, 1.), rad=1.8, wave=.1, freq=1.1, frizz=12, stray=.6, alpha=.8, k=20, sep=1),
    'edge': dict(n=180, groups=12, gather=.3, spread=.46, L=(.4, 1.), rad=1.9, frizz=4, root=.4, taper=.8, start=.45, stray=.2, alpha=.8, k=16),
    'edge2': dict(n=110, groups=10, gather=.4, spread=.45, L=(.4, 1.), rad=1.8, frizz=5, root=.4, taper=.8, start=.5, stray=.3, alpha=.75, k=16),
    'beard': dict(n=320, groups=9, gather=.65, spread=.44, L=(.6, 1.), rad=2.2, curl=.012, wave=.03, freq=1.2, frizz=6, root=.3, taper=.7, start=.3, stray=.12, k=24, sep=.5),
    'beard2': dict(n=230, groups=7, gather=.75, spread=.42, L=(.55, 1.), rad=2.2, curl=.015, wave=.04, freq=1.5, frizz=7, root=.3, taper=.7, start=.3, stray=.2, k=24, sep=.7),
    'beard3': dict(n=280, groups=11, gather=.6, spread=.45, L=(.5, 1.), rad=2.1, curl=.018, wave=.03, freq=1.8, frizz=7, root=.3, taper=.7, start=.35, stray=.15, k=24, sep=.6),
    'stache': dict(n=260, groups=10, gather=.55, spread=.45, L=(.6, 1.), rad=2.1, frizz=4, root=.3, taper=.8, start=.25, bend=.06, k=16),
    'curl': dict(n=320, groups=6, gather=.8, spread=.32, L=(.7, 1.), rad=2.2, wave=.08, freq=1.5, sync=.9, frizz=5, root=.2, start=.15, k=28, sep=.6),
    'curl2': dict(n=260, groups=6, gather=.8, spread=.32, L=(.65, 1.), rad=2.2, wave=.07, freq=2., sync=.7, frizz=6, root=.2, start=.15, stray=.1, k=28, sep=.7),
    'sparse': dict(n=100, groups=9, gather=.3, spread=.43, L=(.4, 1.), rad=2., curl=.02, frizz=8, root=.25, taper=.8, start=.35, stray=.3, alpha=.85, k=20),
    'sparse2': dict(n=60, groups=8, gather=.3, spread=.43, L=(.4, 1.), rad=1.9, curl=.015, frizz=7, root=.25, taper=.8, start=.35, stray=.3, alpha=.8, k=16),
    'brow': dict(n=40, groups=6, gather=.3, spread=.42, L=(.5, 1.), rad=3., frizz=5, root=.2, taper=.8, start=.3, bend=.1, k=12),
    'brow2': dict(n=30, groups=5, gather=.4, spread=.4, L=(.5, 1.), rad=3., frizz=6, root=.2, taper=.8, start=.3, bend=-.1, k=12),
}
def lock(rng, W, H, n, groups=5, gather=.6, spread=.36, L=(.7, 1.), rad=1.6, wave=0., freq=2., frizz=3., val=(.36, .8), root=.12, alpha=1., stray=.05, taper=.5, k=40, curl=0., start=0., sync=0., bend=0., sep=.5):
    """Strands of one lock in a W x H cell, gathered into sub-clumps that each carry their own shade,
    so that the grain of the hair survives at a distance."""
    t = np.linspace(0, 1, k)[None]
    gx = (np.linspace(-1, 1, groups) * spread * .82 + rng.normal(0, .03, groups)) if groups > 1 else np.zeros(1)
    gl = rng.uniform(*L, groups); gph = rng.uniform(0, 6.28, groups); gtip = gx * (1 - gather * .6) + rng.normal(0, .05, groups)
    gph = mix(gph, gph[0] + rng.normal(0, .5, groups), sync)
    g = rng.integers(0, groups, n); width = spread * 1.7 / groups * (1.25 - sep * .6)
    off = rng.normal(0, width * .6, n)
    # a share of loose strands bridges the gaps
    loose = rng.random(n) < .25 * (1 - sep) + .05
    off = np.where(loose, rng.uniform(-spread, spread, n) - gx[g], off)
    ln = np.clip(gl[g] * rng.uniform(.8, 1.05, n), .25, 1.)
    y0 = rng.uniform(0, start, n) if start else np.zeros(n)
    tt = t * ln[:, None]
    centre = gx[g][:, None] + (gtip[g] - gx[g])[:, None] * tt ** 1.2
    x = centre + off[:, None] * (1 - gather * .85 * tt ** .8)
    ph = gph[g][:, None] + rng.normal(0, .2, (n, 1))
    if wave: x = x + wave * np.sin(tt * freq * 6.283 + ph) * (.25 + tt)
    if bend: x = x + bend * (tt ** 2 - .3)
    f1, f2 = rng.uniform(1, 3, (n, 1)), rng.uniform(3, 7, (n, 1)); p1, p2 = rng.uniform(0, 6.28, (2, n, 1))
    amp = frizz / W * rng.uniform(.3, 1.5, (n, 1))
    x = x + amp * (np.sin(tt * f1 * 6.283 + p1) + .4 * np.sin(tt * f2 * 6.283 + p2)) * (.3 + tt)
    if curl: x = x + curl * np.sin(tt * rng.uniform(3, 6, (n, 1)) * 6.283 + p1) * rng.uniform(.5, 1.2, (n, 1))
    s = rng.random(n) < stray
    if s.any(): x[s] += rng.normal(0, .12, (s.sum(), 1)) * tt[s] ** 1.5
    X = (.5 + x) * W; Y = (y0[:, None] + tt * (1 - y0[:, None])) * (H - 4) + 2
    R = rad * rng.uniform(.7, 1.3, (n, 1)) * (1 - taper * t ** 2)
    # each clump is rounded: lit along its middle, dark at its sides
    gv = rng.uniform(-.12, .12, groups); gd = rng.permutation(groups) / max(groups - 1, 1)
    round_ = np.exp(-(off / (width * .7 + 1e-3)) ** 2)
    depth = np.clip(gd[g] * .5 + round_ * .5 + rng.normal(0, .1, n), 0, 1.2)
    v = (val[0] + (val[1] - val[0]) * (.6 * np.clip(depth, 0, 1) + .4 * rng.random(n)) + gv[g])[:, None]
    v = v * (.85 + .2 * t) * (1 + .06 * np.sin(tt * 9 + p2))
    if sync: v = v * (1 + .12 * np.cos(tt * freq * 6.283 + ph))
    a = alpha * (ss(0, root, t) if root else 1) * (1 - ss(.8, 1, t) * .85) + 0 * t
    a = np.broadcast_to(a, X.shape) * rng.uniform(.75, 1, (n, 1))
    gi = rng.random(groups); ident = np.clip(gi[g] * .6 + rng.random(n) * .4, 0, 1)
    o = np.argsort(depth)
    return np.stack([X, Y, R, v, a], -1)[o], ident[o]


def sheet():
    import anatomy
    key = hashlib.sha1((repr(SPEC) + repr(CELLS) + inspect.getsource(sheet) + inspect.getsource(lock) + inspect.getsource(anatomy.lash_tex)).encode()).hexdigest()[:10]
    f = f'{WORK}/strands_{key}.npy'
    if os.path.exists(f): return np.load(f)
    rng = np.random.default_rng(33); out = np.zeros((SH, SW, 3), np.float32); out[..., 0] = .58; out[..., 2] = .5
    for name, o in SPEC.items():
        x, y, w, h = CELLS[name]
        P, ident = lock(rng, w, h, **o)
        c, a = draw_strands(P, w, h)
        Q = P.copy(); Q[..., 3] = ident[:, None]; r, _ = draw_strands(Q, w, h)
        g = fill(c / np.maximum(a, 1e-3), a > .15); g = np.clip(g * (.58 / g[a > .3].mean()), 0, 1)
        r = fill(r / np.maximum(a, 1e-3), a > .15)
        edge = ss(0, 16, np.minimum(np.arange(w), w - 1 - np.arange(w)))[None]
        out[y:y + h, x:x + w] = np.stack([g, np.clip(a * 1.15, 0, 1) * edge, r], -1)
    x, y, w, h = CELLS['lash']; out[y:y + h, x:x + w, 1] = anatomy.lash_tex(w, h)
    np.save(f, out); return out


def save_sheet():
    p = f'{OUT}/{FILE}'; im = sheet(); key = hashlib.sha1(im[::16, ::16].tobytes()).hexdigest(); stamp = f'{WORK}/strands_{hashlib.sha1(OUT.encode()).hexdigest()[:8]}.key'
    if os.path.exists(p) and os.path.exists(f'{OUT}/hd/strands.webp') and os.path.exists(stamp) and open(stamp).read() == key: return 0
    n = save(im, 'hd/strands.webp', 84) + save(cv2.resize(im, (1024, 1024), interpolation=cv2.INTER_AREA), FILE, 84)
    open(stamp, 'w').write(key); return n


# ------------------------------------------------------------------ cards
class Cards:
    def __init__(s, seed=0):
        s.V, s.N, s.UV, s.T, s.M, s.F, s.A, s.U = [], [], [], [], [], [], [], []; s.n = 0; s.rng = np.random.default_rng(seed); s.R = []
    def add(s, P, N, width, cell, depth=1., ao=1., sway=0., fade=(.3, .2), tilt=0., taper=.6, base=.7, arch=0., mid=True, far=False, root=None, tone=None, under=False):
        k = len(P); t = np.linspace(0, 1, k); d = norm(np.gradient(P, axis=0)); side = norm(np.cross(d, N)); up = norm(np.cross(side, d))
        if tilt: side = norm(side * np.cos(tilt) + up * np.sin(tilt))
        w = width * (1 - (1 - taper) * t ** 1.5) * (base + (1 - base) * ss(0, .2, t))
        cols = np.array([-.5, 0, .5]) if arch else np.array([-.5, .5]); C = len(cols)
        V = P[None] + side[None] * (w[None, :, None] * cols[:, None, None]); NN = np.broadcast_to(N, V.shape).copy()
        if arch:
            V = V + up[None] * (w[None, :, None] * arch * (1 - 4 * cols[:, None, None] ** 2)); NN = norm(NN + side[None] * cols[:, None, None] * arch * 2)
        def quads(j, cs):
            a, b = j[:-1], j[1:]; o = []
            for c0, c1 in zip(cs[:-1], cs[1:]): o += [np.stack([a + c0 * k, a + c1 * k, b + c1 * k], 1), np.stack([a + c0 * k, b + c1 * k, b + c0 * k], 1)]
            return np.concatenate(o) + s.n
        flip = s.rng.random() < .5
        s.V.append(V.reshape(-1, 3)); s.N.append(NN.reshape(-1, 3)); s.UV.append(np.concatenate([cell_uv(cell, np.full(k, c + .5), t, flip) for c in cols]))
        s.T.append(quads(np.arange(k), range(C)))
        half = np.unique(np.r_[np.arange(0, k - 1, 2 if k > 4 else 1), k - 1])
        if mid: s.M.append(quads(half, [0, C - 1]))
        if under: s.U.append(quads(half, [0, C - 1]))
        if far: s.F.append(quads(np.unique(np.r_[np.arange(0, k - 1, 3 if k > 5 else 2), k - 1]), [0, C - 1]))
        fd = np.asarray(fade) if len(fade) == k and k != 2 else np.maximum(fade[0] * (1 - ss(0, .3, t)), fade[1] * ss(.6, 1, t))
        ramp = lambda v: np.broadcast_to(v, (k,))
        tn = s.rng.random() if tone is None else tone
        s.A.append(np.tile(np.stack([ramp(ao), sway * t, fd, t, ramp(depth), np.full(k, tn)], 1), (C, 1)))
        s.R.append(np.tile(P[0] if root is None else root, (C * k, 1))); s.n += C * k
    def part(s, name, tint=1):
        V = np.concatenate(s.V); A = np.concatenate(s.A); cat = lambda L: np.concatenate(L) if L else np.zeros((0, 3), int)
        p = Part(name, V, np.concatenate(s.T), np.concatenate(s.UV), rigid(len(V), 'head'), norm(np.concatenate(s.N)), kind='hair', alpha=True)
        p.ao, p.aux, p.aux2 = A[:, 0], A[:, 1], A[:, 2]; p.x = np.c_[A[:, 3], A[:, 4], A[:, 5], np.zeros(len(V))]
        p.roots = np.concatenate(s.R); p.midI, p.farI, p.underI = cat(s.M), cat(s.F), cat(s.U); p.vtint = np.full(len(V), tint); return p


SHORT = ['short', 'crop', 'tuft3', 'edge']


# ------------------------------------------------------------------ growing
def even(P, n):
    """Resamples many paths at once."""
    L = along(P); u = np.linspace(0, 1, n)[None] * L[:, -1:]
    i = np.clip((L[:, None, :] < u[:, :, None]).sum(2) - 1, 0, P.shape[1] - 2)
    r = np.arange(len(P))[:, None]; l0, l1 = L[r, i], L[r, i + 1]; f = np.clip((u - l0) / np.maximum(l1 - l0, 1e-9), 0, 1)
    return P[r, i] * (1 - f[..., None]) + P[r, i + 1] * f[..., None]


def hairline(recede=0., low=0., nape=0., burn=0., seed=0, wob=.002):
    """Signed distance inside the hairline, in head units, for points relative to the volume's centre."""
    A = [0, .3, .55, .8, 1.05, 1.2, 1.3, 1.38, 1.46, 1.85, 2.05, 2.4, 3.15]
    Y = np.array([.052, .051, .048, .038, .02, -.005, -.032, -.032, -.002, -.002, -.045, -.09, -.105])
    Y = Y + np.array([.25, .7, 1, .7, .2, 0, 0, 0, 0, 0, 0, 0, 0]) * recede - low * np.array([1, 1, 1, .8, .5, .2, 0, 0, 0, 0, 0, 0, 0]) \
        - nape * np.array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .3, .8, 1]) - burn * np.array([0, 0, 0, 0, 0, .3, 1, 1, 0, 0, 0, 0, 0])
    def line(q):
        az = np.arctan2(q[..., 0], q[..., 2]); d = q[..., 1] - around(az, A, Y)
        return d + (noise3(q * 60 + 3, seed) * wob if wob else 0)
    return line


class Groom:
    """One head of hair.
    line(q): > 0 where hair grows.  thick(q, az, e): depth of the mass.  flow(q, t): combing direction.
    length(q, e): strand length.  hem(az): height below which strands stop, or None."""
    def __init__(s, h, line, thick, flow, length, hem=None, seed=1, hang=0., taper=.3, flare=0., drop=.22, rise=.03, stop=None, lump=.2):
        s.h, s.seed, s.line, s.flow, s.length, s.hem, s.stop = h, seed, line, flow, length, hem, stop; s.clip = False; s.dress = None
        s.rng = np.random.default_rng(seed); v = s.vol = Volume(h, drop); s.k = v.k
        def th(q, az, m):
            e = line(q); return np.maximum(thick(q, az, e) * (.2 + .8 * ss(-.005, rise, e)) * (1 + lump * fbm3(q * 14, seed + 3, 2)), .0015)
        v.shape(th, hang=hang, taper=taper, flare=flare, smooth=2.5)
    def where(s, q): return ss(-.002, .006, s.line(q))
    def grow(s, n, f0, f1, where=None, seg=14, scale=1., jit=.08, bias=None, rise=.3, stiff=.55, slack=0., over=0., gi=None):
        v, rng, k = s.vol, s.rng, s.k
        az, m = roots(v, n, where or s.where, int(rng.integers(1 << 30))); n = len(az)
        q0 = v.rel(v.at(az, m, 0)); e = s.line(q0)
        g = s.clumps(q0) if gi is None else gi
        L = np.broadcast_to(s.length(q0, e), (n,)) * k * scale * rng.uniform(.8, 1.2, n) * (1 + .12 * s.cl[g])
        J = rng.normal(0, jit, (n, 3)) + s.cj[g] + (0 if bias is None else bias)
        end = s.ce[g] * slack + rng.normal(0, slack * .5, n) + over
        def stop(q):
            out = np.zeros(len(q), bool)
            if s.hem is not None: out |= q[:, 1] < s.hem(np.arctan2(q[:, 0], q[:, 2])) + end
            if s.stop is not None: out |= s.stop(q, end)
            return out
        d1 = np.clip(f1 + s.cd[g] + rng.uniform(-.04, .04, n), 0, 1.3)
        if s.clip: d1 = d1 * mix(.35 + .65 * ss(0, .05, e), 1, ss(.0, .04, q0[:, 1]))
        P = v.trace(az, m, L, lambda q, t: norm(s.flow(q, t)) + J, np.full(n, f0), d1, seg=seg, rise=rise, stop=stop if (s.hem or s.stop) else None, stiff=stiff)
        return even(P, seg), g, q0
    def group(s, n=80, mess=1., rough=1.):
        v, rng = s.vol, s.rng; az, m = roots(v, n, s.where, s.seed + 11); s.C = v.rel(v.at(az, m, 0)); n = len(s.C); s.tree = cKDTree(s.C)
        s.cl, s.ce, s.cj = rng.normal(0, 1, n), rng.normal(0, 1, n), rng.normal(0, .22 * mess, (n, 3))
        s.cd, s.cp, s.ct, s.ca = rng.uniform(-.12, .12, n) * rough, rng.uniform(0, 6.28, n), rng.random(n), rng.uniform(.6, 1.4, n)
        s.cf = rng.uniform(-.3, .7, n)
        return s
    def clumps(s, q): return s.tree.query(q)[1]
    def finish(s, P, g, f1):
        """Lets a style shape its locks once grown."""
        return s.dress(P, g, f1) if s.dress else P

    def bake(s, n=24000, col=None, amt=.95, soft=.012, shade=.8, length=.5, gather=.5, taper=1.):
        """Paints the grown strands into the scalp's texture."""
        h, v, rng, N = s.h, s.vol, s.rng, s.h.N; col = hexc(col) if col is not None else h.haircol
        P, g, q0 = s.grow(n, 0, .05, lambda q: ss(-soft, soft, s.line(q)), seg=8, scale=length, jit=.12)
        P = clump(P, g, gather)
        o, d = v.ray(*v.coord(P.reshape(-1, 3))[:2])
        U = h.uv_along(o + d * .3, -d).reshape(P.shape[0], -1, 2)
        X = U[..., 0] * N; Y = (1 - U[..., 1]) * N
        ok = (np.abs(np.diff(X, axis=1)).max(1) < N * .05) & (np.abs(np.diff(Y, axis=1)).max(1) < N * .05) & (U[..., 0] >= 0).all(1)
        t = np.linspace(0, 1, P.shape[1])[None]; e = s.line(q0)
        val = (.75 + .5 * (s.ct[g] * .5 + rng.random(len(g)) * .5))[:, None] * (.85 + .3 * t)
        al = (.35 + .65 * ss(-soft, soft * 1.5, e))[:, None] * (1 - .6 * t) * .8
        rad = np.full(X.shape, .9 * N / 2048 + .3) * (1 - .5 * t)
        c, a = draw_strands(np.stack([X, Y, rad, val, al], -1)[ok], N, N)
        G_ = 512; q = cv2.resize(v.rel(h.pos).astype(np.float32), (G_, G_), interpolation=cv2.INTER_AREA)
        D = cv2.resize(s.line(q.astype(float)).astype(np.float32), (N, N))
        keep = h.outer * (1 - np.clip(h.ears * 1.5, 0, 1))
        lowq = cv2.resize(ss(.03, -.03, q[..., 1]).astype(np.float32), (N, N)) * taper
        core = ss(-soft * .1, soft * 2.6, D / (1 + 1.5 * lowq)) * keep; a = np.clip(a, 0, 1) * keep * (1 - .5 * lowq * (1 - core))
        tone = np.where(a > .05, c / np.maximum(a, .05), 1.)
        tone = mix(.8, np.clip(tone, .5, 1.5), np.clip(a * 2, 0, 1))
        m = np.clip(np.maximum(core, a * .9 * (.5 + .5 * ss(-soft, soft, D))), 0, 1) * amt
        # a soft shadow of roots reaches past the line
        h.mul(ss(-soft * 1.5, soft, D) * keep * .5, [.84, .82, .82])
        h.col = over(h.col, np.clip(col * (shade * tone)[..., None], 0, 1), m).astype(np.float32)
        h.sethair(np.maximum(h.hairm, core)); h.matte = np.maximum(h.matte, m); h.hgt = h.hgt * (1 - core) + a * tone * .6
        return s

    def cards(s, n=900, layers=None, wave=0., wavelen=.07, gather=.6, width=1., length=1., mess=1., sway=.2, seg=7, where=None, fly=.04, edge=1., slack=.008, flick=.005, tilt=.2, lift=.0, clip=True):
        v, rng, k = s.vol, s.rng, s.k; C = s.C_ = Cards(s.seed)
        w0 = where or s.where; s.clip = clip
        if clip:   # clipped sides and nape are left to the baked strands
            where = lambda q: w0(q) * np.maximum(ss(.0, .03, q[:, 1]), ss(.01, .035, s.line(q)) * ss(1.9, 2.3, np.abs(np.arctan2(q[:, 0], q[:, 2]))))
        layers = layers or [  # share, depth, cells, width, mid, far
            (.2, .35, ['dense', 'dense2'], .034, 1, 2), (.25, .6, ['dense2', 'lock', 'lock3'], .028, 2, 4),
            (.3, .85, ['lock', 'lock2', 'lock3', 'sweep'], .023, 2, 5), (.25, 1.02, ['lock2', 'thin', 'tuft2'], .019, 3, 0)]
        for li, (share, f1, cells, wd, mid, far) in enumerate(layers):
            cnt = int(n * share); top = li / max(len(layers) - 1, 1)
            P, g, q0 = s.grow(cnt, max(0, f1 - .45), f1, where, seg=16, scale=length * (1.1 - .15 * top), jit=.06 * mess, slack=slack, over=.012 * (1 - top), rise=.3 + lift)
            if not len(P): continue
            P = clump(soften(P, 2), g, gather * (.5 + .5 * top))
            az, m, _ = v.coord(P); Nn = v.normal(az, m); t = np.linspace(0, 1, P.shape[1])[None, :, None]
            P = P + Nn * (s.cf[g][:, None, None] * flick * k * mess * ss(.5, 1, t) * top)
            if wave: P = groom.waves(v, P, wave * s.ca[g], wavelen, s.cp[g] + rng.normal(0, .35, len(g)), .45)
            P = even(outside(v, s.finish(P, g, f1), .0015), seg); L = along(P)[:, -1]
            for i in range(len(P)):
                if L[i] < .008 * k: continue
                az, m, _ = v.coord(P[i]); nn = norm(v.normal(az, m) + [0, .12, 0])
                tt = np.linspace(0, 1, seg); dep = np.clip((f1 + s.cd[g[i]]) * (.7 + .3 * ss(0, .5, tt)), 0, 1)
                cs = SHORT if L[i] < .045 * k and cells[0] not in ('crop', 'tuft', 'tuft2') and seg > 5 else cells
                C.add(P[i], nn, min(wd * width * k, L[i] * .6) * rng.uniform(.8, 1.25), cs[rng.integers(len(cs))], dep, 1., sway * min(1, L[i] / (.15 * k)),
                      (.45 + .2 * top, .15 + .25 * top + (.4 if clip and q0[i, 1] < -.02 else 0)), rng.normal(0, tilt), .55, mid=i % mid == 0, far=bool(far) and i % far == 0, under=li == 0 and (i % 2 == 0 or not clip), arch=.18 if li == 2 and i % 3 == 0 else 0,
                      tone=float(np.clip(s.ct[g[i]] * .7 + rng.random() * .3, 0, 1)))
        if edge:
            # fine hairs rooted on the hairline itself
            cnt = int(n * .14 * edge)
            P, g, q0 = s.grow(cnt, 0, .6, lambda q: ss(-.006, 0, s.line(q)) * ss(.018, .006, s.line(q)) * (ss(1.1, .8, np.abs(np.arctan2(q[:, 0], q[:, 2]))) if clip else 1), seg=8, scale=.45, jit=.15, rise=.5)
            if len(P):
                P = even(outside(v, P, .001), 5); L = along(P)[:, -1]
                for i in range(len(P)):
                    if L[i] < .006 * k: continue
                    az, m, _ = v.coord(P[i]); C.add(P[i], v.normal(az, m), .014 * k * rng.uniform(.8, 1.3), ['edge', 'edge2', 'thin', 'wisp'][rng.integers(4)], .8, 1., .03, (.5, .4), rng.normal(0, .2), mid=i % 3 == 0)
        if fly:
            P, g, q0 = s.grow(int(n * fly), .8, 1.15, where, seg=12, scale=1., jit=.25, slack=slack)
            if len(P):
                P = even(outside(v, groom.waves(v, P, .004 + wave * .5, .08, rng.uniform(0, 6, len(P)), .5), .004), 7)
                for i in range(len(P)):
                    az, m, _ = v.coord(P[i]); C.add(P[i], v.normal(az, m), .02 * k, ['fly', 'wisp'][rng.integers(2)], 1., 1., sway * 1.5, (.6, .4), rng.normal(0, .5), mid=False)
        return s

    def wear(s, col, gain=1., real=None):
        h = s.h; h.haircol = np.clip(hexc(col) * gain, 0, 1).astype(np.float32)
        p = s.C_.part('hair'); p.W = h.hang(p.v, p.aux * .5); h.cards.append(p); h.groom = s
        if real is not None and h.opt.get('real', True):
            import fibres; fibres.scalp(s, **{'grey': h.opt.get('grey', 0.), **real})
        return p


# ------------------------------------------------------------------ beards
def beard(h, col, n=1100, thick=.012, drop=.026, length=.04, cheek=0., neck=-.012, soft=.018, stache=1., wave=1., width=.014, keep=.5, only=None, seed=None, fill_=.4, real=None, clear=.003, light=1., own=0.):
    """A beard grown from the jaw. `keep` is how much of the portrait's own beard shows through the paint; `own` leaves that share of it untouched."""
    import emote
    was = h.col.copy()
    from groom import Jaw, beard_zone, strokes, on_jaw
    col = hexc(col); k = h.k; seed = h.seed if seed is None else seed; rng = np.random.default_rng(seed); J = h.jaw(); h.beardcol = col; N = h.N
    wob = lambda P: fbm3((P - h.mouth) / k * 40, seed + 1, 2) * .005
    def zone(P):
        d, lips = beard_zone(h, J, P, cheek, neck); lips = lips - clear
        if only: d = np.minimum(d, only((P - h.mouth) / k))
        return d + wob(P), lips
    G_ = 512; dg, lg = zone(cv2.resize(h.pos, (G_, G_), interpolation=cv2.INTER_AREA).reshape(-1, 3).astype(float))
    D, LP = (cv2.resize(a.reshape(G_, G_).astype(np.float32), (N, N)) for a in (dg, lg))
    def dens(az, y):
        d, l = zone(J.at(az, y, J.look(J.skin, az, y))); return ss(-soft * 1.4, soft * .8, d) ** 1.5 * ss(-.002, .004, l)
    g1, a1 = strokes(J, h, 120000, .009, seed + 3, 1.2, (.35, .8), dens, (2048, 1024)); g2, a2 = strokes(J, h, 14000, .016, seed + 4, 3., (.3, .8), dens, (2048, 1024))
    P = h.pos.reshape(-1, 3); sel = D.ravel() > -soft * 3; Ps = P[sel].astype(float)
    def fetch(img): o = np.zeros(len(P), np.float32); o[sel] = on_jaw(J, img, Ps); return o.reshape(N, N)
    A1, G1, A2, G2 = fetch(a1), fetch(g1), fetch(a2), fetch(g2)
    lipm = (ss(-.003, .003, LP) * (1 - np.clip(h.lips * 1.3, 0, 1) * .9)).astype(np.float32); ok = lipm * h.outer * ss(-.005, .02, h.nh)
    core = ss(-soft * .2, soft * 1.8, D); edge = ss(-soft * 1.3, soft * .6, D)
    cover = np.clip(np.maximum(core * .92, edge * np.clip(A1 * 1.2 + A2 * .3, 0, 1) * .75), 0, 1) * ok * ss(-.002, .006, LP)
    haze = ss(-soft * 1.8, soft * .3, D) * ok * ss(-.03, -.005, D + .03 * (1 - np.clip(h.nw * 2, 0, 1)))
    photo = np.clip(h.seen, 0, 1) * keep
    h.col = over(h.col, h.col * [.76, .74, .78], haze * .7 * (1 - photo)); h.col = over(h.col, col, haze * .2 * (1 - photo))
    tone = mix(.55, G1, np.clip(A1 * 1.5, 0, 1)) * .65 + mix(.55, G2, np.clip(A2, 0, 1)) * .35
    paint = np.clip(col * (.25 + 1. * tone)[..., None], 0, 1)
    # where the portrait shows beard, its own light and dark lead
    pl = lum(h.col); pm = np.median(pl[(core > .8) & (h.seen > .5)]) if ((core > .8) & (h.seen > .5)).sum() > 100 else 1
    paint = mix(paint, np.clip(col * np.clip(pl / max(pm, .03), .6, 1.6)[..., None] * .9, 0, 1), photo[..., None]) * light
    h.col = over(h.col, paint, cover * (1 - .5 * photo * (1 - core))).astype(np.float32)
    if own: h.col = mix(h.col, was, (np.clip(h.seen, 0, 1) * own)[..., None]).astype(np.float32)
    # lips framed by a beard are quieter
    ll = lum(h.col)[..., None]; h.col = mix(h.col, (ll + (h.col - ll) * .7) * .9, (h.lips * .8)[..., None]).astype(np.float32)
    h.hgt = h.hgt * (1 - core * ok) + (A1 * .3 + A2 * .4) * cover * ss(.0, .03, h.nh); h.matte = np.maximum(h.matte, np.maximum(cover, haze * .5)); h.beardm = cover
    h.cav = mix(h.cav, 1., core * ok)

    i, V, T, Nn = h.surface(); A = adjacency(len(V), T); d, l = zone(V); q = (V - h.mouth) / k
    w = relax(ss(.0, .035, d) * ss(.006, .03, l), A, 12, .5) * ss(0, .03, h.neckh[i])
    low = ss(.01, -.05, q[:, 1]); chin = ss(.09, .01, np.abs(q[:, 0])) * ss(-.13, -.04, q[:, 2])
    Ns = norm(relax(Nn, A, 20, .5))
    disp = Ns * (thick * fill_ * w * (.3 + .7 * low) * (.4 + .6 * chin))[:, None] + np.array([0, -1, .4]) * (drop * fill_ * w * low * chin)[:, None]
    h.v[i] += relax(disp * k, A, 8, .5); del h._surf; h.bvh = BVH(h.v, h.skinT)
    if hasattr(h, '_uvb'): del h._uvb
    if not n: return None
    J2 = Jaw(h); J2.edge, J2.ear = J.edge, J.ear
    Gp = J2.at(J2.A, J2.Y, J2.skin); gd, gl = zone(Gp.reshape(-1, 3)); gd = gd.reshape(J2.A.shape); gl = gl.reshape(J2.A.shape)
    a = np.abs(J2.A); front = ss(1.2, .2, a); lower = ss(.01, -.04, J2.Y)
    th = thick * (.35 + .8 * lower) * (.45 + .7 * front) * ss(-soft * .5, soft * 2., gd) * (.7 + .3 * ss(0, .015, gl)) * (1 + .3 * fbm3((Gp - h.mouth) / k * 30, seed + 7, 2))
    O = J2.skin + th * k
    hangd = drop * (.35 + .65 * ss(1.3, .0, np.abs(J.az))) * ss(J.ear - .1, J.ear - .6, np.abs(J.az))
    if only: hangd = hangd * 0
    r0 = J2.look(O, J2.az, J.edge + .015)
    for r in range(J2.NY - 2, -1, -1):
        b = (J.edge + .015 - J2.y[r]) / (hangd + .015); O[r] = np.where((b > 0) & (hangd > 0), np.maximum(O[r], r0 - .04 * np.clip(b, 0, 1.5) ** 2 * k), O[r])
    O = np.maximum(ndimage.gaussian_filter(O, 1.5, mode='nearest'), J2.skin)
    hem = lambda az: J.jaw(az) - .006 - np.interp(az, J.az, hangd)
    i, V, T, Nn = h.surface(); mw = h.mouthW / k
    M = n * 14; az = rng.uniform(-J.ear, J.ear, M); y = rng.uniform(-.1, .09, M); r0 = J2.look(J2.raw, az, y); Rt = J2.at(az, y, r0)
    d, l = zone(Rt); c = ss(-soft * .7, soft * 1.3, d) * ss(-.001, .006, l) * ss(J.jaw(az) - .012, J.jaw(az) + .004, y)
    qq = (Rt - h.mouth) / k; near = (np.abs(qq[:, 0]) < mw + .008) & (qq[:, 1] > -.025)
    kp = np.where(rng.random(M) < np.where(near, c ** .8, c ** 1.3 * .7) * (r0 / (.1 * k)))[0][:n]
    az, y, r0, Rt, c = az[kp], y[kp], r0[kp], Rt[kp], c[kp]; n = len(c); q = (Rt - h.mouth) / k
    Nr = norm(norm(relax(Nn, A, 10, .5))[h._tree.query(Rt, k=6)[1]].mean(1))
    must = (q[:, 1] > -.001) & (np.abs(q[:, 0]) < mw + .004)
    low = ss(.0, -.04, q[:, 1]); chin = ss(.08, .02, np.abs(q[:, 0]))
    gi = cKDTree(Rt[rng.choice(n, max(n // 12, 1), replace=False)]).query(Rt)[1]; ng = gi.max() + 1
    gd_, gt_, gl_ = rng.normal(0, .2, ng), rng.random(ng), rng.normal(0, .15, ng)
    L = length * (.4 + .6 * c) * (.55 + .7 * low * (.4 + .6 * chin)) * rng.uniform(.8, 1.2, n) * (1 + gl_[gi]) * mix(1, .55, ss(J.ear - .6, J.ear - .15, np.abs(az)))
    L = np.where(must, np.minimum(.02 * stache * rng.uniform(.8, 1.25, n), (q[:, 1] - clear - .001 + .012 * ss(.6, 1.2, np.abs(q[:, 0]) / mw)) * 1.25), L)
    f1 = rng.uniform(.45, 1.08, n) * (.5 + .5 * c); sg = np.sign(q[:, 0] + 1e-5)
    da = np.where(must, sg * (.5 + .8 * np.abs(q[:, 0]) / mw), sg * .25 * ss(.06, .025, np.abs(q[:, 0])) * (q[:, 1] > -.02) - sg * .45 * low) + rng.normal(0, .1, n) + gd_[gi] * wave
    dd = np.hypot(da, 1.); da, dy = da / dd, -1 / dd
    seg = 4; t = np.linspace(0, 1, seg + 1); ph = rng.uniform(0, 6.28, ng)[gi][:, None]
    L = np.minimum(np.maximum(L, .008), np.maximum(y - (hem(az) + rng.normal(0, .007, n) + gl_[gi] * .03), .012) / -dy)
    L = np.where(must, np.maximum(np.minimum(L, (q[:, 1] - clear + .012 * ss(.6, 1.2, np.abs(q[:, 0]) / mw)) / -dy), .005), L)
    aa = az[:, None] + (da[:, None] * L[:, None] * t + .0018 * wave * np.sin(t * 6 + ph) * t) / .1; yy = y[:, None] + dy[:, None] * L[:, None] * t
    base = J2.look(J2.skin, aa, yy); out = J2.look(O, aa, yy)
    rr = np.maximum(base + (out - base) * f1[:, None] * np.sin(np.minimum(t * 1.6, 1) * 1.57), base + .0012 * k * (t > 0)); rr[:, 0] = r0 - .0008 * k
    Pts = J2.at(aa, yy, rr); _, lp = zone(Pts.reshape(-1, 3)); lp = lp.reshape(n, seg + 1)
    C = Cards(seed); centre = h.mouth + np.array([0, .0, -.09]) * k
    for cnt, j in enumerate(np.argsort(f1)):
        Pj = Pts[j]; bad = np.where(lp[j, 1:] < (-9 if must[j] else 0.))[0]
        if len(bad):
            if bad[0] < 1: continue
            Pj = even(Pj[None, :bad[0] + 1], seg + 1)[0]
        nj = norm(norm(Pj - centre) * .6 + Nr[j] * .4 + [0, .35, .2]); e_ = 1 - c[j]
        cs = ['stache', 'tuft2', 'short'] if must[j] else ['sparse', 'sparse2', 'fuzz', 'beard2'] if e_ > .4 else ['beard', 'beard2', 'beard3', 'beard']
        wd = width * (.85 + .4 * low[j]) * k * rng.uniform(.75, 1.25) * (.7 if must[j] else 1)
        C.add(Pj, nj, wd, cs[rng.integers(len(cs))], np.clip(.6 + .4 * f1[j], 0, 1) * (.85 + .15 * t), 1., .03 * low[j], np.maximum((.5 + .3 * e_) * (1 - ss(0, .4, t)), (.35 + .3 * e_) * ss(.4, 1, t)) + .1 * e_,
              rng.normal(0, .25), .55, mid=cnt % 3 == 0, far=cnt % 8 == 0 and e_ < .3, under=cnt % 3 == 0 and e_ < .4 and f1[j] < .85, root=Rt[j], tone=float(gt_[gi[j]]))
    p = C.part('beard', 2); p.W, E = h.follow(p.roots, 8)
    p.W = p.W * .6 + rigid(len(p.v), 'head') * .4
    p.E = {s_: e for s_, e in E.items() if s_ in emote.LOWER and s_ not in ('cheek', 'mouthL', 'mouthR', 'sneerL', 'lipUp') and np.abs(e).max() > 1.5e-3}
    h.cards.append(p)
    if real is not False and h.opt.get('real', True):
        import fibres
        Q = Pts.copy(); ok = np.ones(n, bool)
        for j in range(n):
            bad = np.where(lp[j, 1:] < (-9 if must[j] else 0.))[0]
            if len(bad):
                if bad[0] < 1: ok[j] = False
                else: Q[j] = even(Q[j:j + 1, :bad[0] + 1], seg + 1)[0]
        Q = even(Q[ok], 5); R_ = Rt[ok]
        # real strands stand out from the skin and end at uneven depths, so the outline is ragged
        tt = np.linspace(0, 1, 5)[None, :, None]; outw = norm(Q - centre)
        Q = Q + outw * (rng.uniform(-.2, 1., (len(Q), 1, 1)) * .004 * k * tt ** 1.5 * (.4 + .6 * low[ok])[:, None, None])
        Q[:, :, 1] -= (rng.uniform(0, 1, (len(Q), 1)) * .006 * k * tt[..., 0] ** 2 * (low[ok] * chin[ok])[:, None]); Nq = norm(norm(Q - centre) * .6 + Nr[ok][:, None] * .4 + [0, .35, .2])
        W_, _ = h.follow(R_, 8); W_ = W_ * .6 + rigid(len(R_), 'head') * .4
        o = dict(n=int(5000 * min(1, n / 1000)), width=.0007 * k, clump=.4, frizz=.0012 * k, vary=.4, sway=.02, flat=.8, grey=h.opt.get('grey', 0.), taper=.7); o.update(real or {})
        fibres.add(h, 'beard', Q, Nq, np.clip(.55 + .45 * f1[ok], 0, 1), gt_[gi[ok]], np.clip(fibres.spacing(Q) * 1.2, .0015, .006), W_, R_, True, .35 + .65 * c[ok], **o)
    return p


# ------------------------------------------------------------------ brows
def brows(h, n=60, length=.007, lift=.0008, amt=.6, col=None):
    """Strands standing off the brows the portrait shows."""
    rng = np.random.default_rng(h.seed + 5); k = h.k; C = Cards(h.seed + 5)
    m = cv2.GaussianBlur(h.browm, (0, 0), h.N / 300); ys, xs = np.where(m > max(.45, np.percentile(m[m > .05], 60) if (m > .05).any() else 1))
    if len(ys) < 50: return None
    P = h.pos[ys, xs].astype(float); w = m[ys, xs]; pick = rng.choice(len(P), n, p=w / w.sum())
    if col is not None: h.beardcol = hexc(col)
    elif not hasattr(h, 'beardcol'): h.beardcol = np.percentile(h.col[ys, xs], 25, axis=0)
    for j in pick:
        p = P[j]; sg = np.sign(p[0]); u = np.clip((abs(p[0]) - .012 * k) / (.045 * k), 0, 1)
        d = norm([sg * (.7 + u), .6 * (1 - u) ** 2 - .3 * ss(.6, 1, u) + rng.normal(0, .1), -.3 * u])
        t = np.linspace(0, 1, 4)[:, None]; Q = p + d * t * length * k * rng.uniform(.7, 1.3)
        Q[:, 2] = h.fzs(Q[:, 0], Q[:, 1]) + lift * k * (.2 + t[:, 0])
        nn = norm(Q - h.skull)
        C.add(Q, nn, .004 * k, ['brow', 'brow2'][rng.integers(2)], 1., 1., 0, np.full(4, 1 - .8 * amt), 0, .8, mid=False, root=p)
    if h.opt.get('real', True):
        import fibres
        pick = rng.choice(len(P), 260, p=w / w.sum()); R_ = P[pick]; sg = np.sign(R_[:, 0]); u = np.clip((np.abs(R_[:, 0]) - .012 * k) / (.045 * k), 0, 1)
        d = norm(np.stack([sg * (.5 + 1.2 * u), .8 * (1 - u) ** 2 - .35 * ss(.55, 1, u) + rng.normal(0, .12, len(u)), 0 * u], 1))
        t = np.linspace(0, 1, 4)[None, :, None]; Q = R_[:, None] + d[:, None] * t * (length * k * rng.uniform(.6, 1.3, len(u)))[:, None, None]
        Q[..., 2] = h.fzs(Q[..., 0], Q[..., 1]) + lift * k * (.1 + 1.2 * t[..., 0])
        fibres.add(h, 'brow', Q, norm(Q - h.skull), 1., .5, .0012 * k, None, R_, True, w[pick], n=700, width=.00022 * k, clump=.3, frizz=.0003 * k, vary=.4, flat=.3, taper=.7, fade=max(0, .6 - .5 * amt))
    p = C.part('brow', 4); p.W, E = h.follow(p.roots, 4)
    p.E = {s_: e for s_, e in E.items() if np.abs(e).max() > 5e-4}
    h.cards.append(p); return p
