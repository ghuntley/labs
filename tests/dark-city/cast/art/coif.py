"""Set hair of the 1940s, groomed over the skull: side parts, finger waves, rolls and pageboys.
Every style shares one sheet of combed strands."""
import numpy as np
from numba import njit
from scipy import ndimage
from scipy.spatial import cKDTree
from common import *
from rig import *
from cloth import gnorm, gtris, gsmooth, glen
from form import form
from hats import skull
from raster import occlusion, dense

TAU = 2 * np.pi
PI = np.pi


# ------------------------------------------------------------------ the sheet of strands
# Strands run down v. Rows 0..0.5: a continuous mass, feathered at the root and broken into tips at the end.
# Rows 0.5..1: eight locks. 0-2 dense, 3-4 loose, 5-6 fine, 7 a short tapered tuft.
@njit(cache=True)
def _draw(X, Y0, Y1, val, wid, jit, col, g, acc, wrapx):
    """Lays strands down, later ones over earlier. X: (n, H) centre per row."""
    H, W = col.shape
    for i in range(X.shape[0]):
        y0, y1 = Y0[i], Y1[i]
        for y in range(max(0, int(y0)), min(H, int(y1) + 1)):
            t = (y - y0) / max(y1 - y0, 1.)
            w = wid[i] * min(1., (1 - t) * 5 + .15) * min(1., t * 12 + .3)
            a0 = min(1., t * 10 + .2) * min(1., (1 - t) * 6)
            v = val[i] * (.9 + .2 * t)
            x = X[i, y]
            for k in range(int(np.floor(x - w - 1)), int(np.ceil(x + w + 1)) + 1):
                c = min(1., max(0., w + .5 - abs(k + .5 - x))) * a0
                if c <= 0: continue
                kk = k % W if wrapx else k
                if kk < 0 or kk >= W: continue
                col[y, kk] = col[y, kk] * (1 - c) + v * c
                g[y, kk] = g[y, kk] * (1 - c) + jit[i] * c
                acc[y, kk] = acc[y, kk] + c * (1 - acc[y, kk])


def _strands(r, H, W, n, clumps, spread, root, tip, gather, wander, wrapx, wid=1., under=0.):
    """A patch of strands gathered into clumps."""
    v = np.linspace(0, 1, H)[None]
    cc = (np.arange(clumps) + r.uniform(.2, .8, clumps)) / clumps * W if wrapx else (np.arange(clumps) + .5 + r.uniform(-.25, .25, clumps)) / clumps * W * .7 + W * .15
    ci = r.integers(0, clumps, n)
    cw = W / clumps * (1. if wrapx else .8)
    off = r.normal(0, spread * cw, n)
    cval = r.normal(0, .045, clumps); cjit = r.uniform(.25, .75, clumps); ctip = r.uniform(*tip, clumps); croot = r.uniform(*root, clumps)
    ph = r.uniform(0, TAU, clumps); fq = r.uniform(.6, 1.6, clumps)
    sway = wander * cw * np.sin(v * TAU * fq[ci, None] + ph[ci, None]) + wander * cw * .3 * np.sin(v * TAU * 2.3 + r.uniform(0, TAU, (n, 1)))
    gth = 1 - gather * sstep(.2, 1., v)
    X = cc[ci, None] + off[:, None] * gth + sway
    y0 = np.clip(croot[ci] + r.exponential(max(root[1] - root[0], .01) * .5, n), 0, .5) * H
    y1 = np.clip(ctip[ci] - np.abs(r.normal(0, .04, n)) - np.abs(off) / cw * .08, .3, .995) * H
    val = np.clip(.5 + cval[ci] + r.normal(0, .07, n) - .06 * np.abs(off) / cw, .25, .8)
    o = np.argsort(val + r.normal(0, .1, n))   # brighter strands mostly on top
    jit = np.clip(cjit[ci] + r.normal(0, .12, n), 0, 1)
    col = np.full((H, W), .36); g = np.full((H, W), .5); acc = np.zeros((H, W))
    _draw(X[o], y0[o], y1[o], val[o], (r.uniform(.5, 1.1, n) * wid), jit[o], col, g, acc, wrapx)
    return col, g, acc


def sheet(S=1024):
    r = np.random.default_rng(11); k = S / 1024
    out = np.zeros((S, S, 4), np.float32)
    H = S // 2
    col, g, acc = _strands(r, H, S, int(4200 * k), 28, .55, (.0, .03), (.9, .99), .2, .06, True, .9 * k)
    v = np.linspace(0, 1, H)[:, None]
    # the body of the mass is solid
    e = ndimage.gaussian_filter1d(r.standard_normal(S), 6 * k, mode='wrap'); e /= e.std()
    solid = sstep(.03, .1, v + e[None] * .006) * sstep(.9, .8, v + e[None] * .012)
    a = np.maximum(acc, solid)
    col = col / np.median(col[H // 4:H * 3 // 4]) * .5
    fine = col - ndimage.gaussian_filter(col, 3 * k, mode='wrap')
    out[:H] = np.dstack([np.clip(col, .15, 1), g, np.clip(.5 + fine * 3, 0, 1), a])
    h2 = S - H; w2 = S // 8
    kinds = [(420, 3, .5, (0, .12), (.85, 1.), .5, .07), (400, 2, .55, (0, .12), (.88, 1.), .6, .08), (460, 4, .5, (0, .1), (.82, 1.), .4, .06),
             (180, 3, .5, (0, .2), (.75, 1.), .5, .12), (150, 2, .6, (0, .2), (.75, 1.), .5, .15),
             (60, 3, .6, (0, .2), (.6, 1.), .3, .25), (44, 2, .7, (0, .2), (.6, 1.), .3, .3), (260, 5, .45, (0, .15), (.6, .95), .5, .08)]
    for i, (n, cl, sp, ro, ti, ga, wa) in enumerate(kinds):
        col, g, acc = _strands(r, h2, w2, n, cl, sp, ro, ti, ga, wa, False, 0.8 * k)
        u = np.abs(np.linspace(-1, 1, w2))[None]
        acc = acc * sstep(1., .8, u)
        m = acc > .5
        col = fill(col, acc > .3); g = fill(g, acc > .3)
        col = col / (np.median(col[m]) if m.any() else .5) * (.5 + (i % 3 - 1) * .02)
        fine = col - ndimage.gaussian_filter(col, 3 * k)
        out[H:, i * w2:(i + 1) * w2] = np.dstack([np.clip(col, .15, 1), g, np.clip(.5 + fine * 3, 0, 1), acc])
    return out


# ------------------------------------------------------------------ helpers
def wrap(a): return (a + PI) % TAU - PI
def G_(x, c, w): return np.exp(-((x - c) / w) ** 2)


def D(az, el):
    az, el = np.broadcast_arrays(az, el); return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)


def AZ(d): return np.arctan2(d[..., 0], d[..., 2])
def EL(d): return np.arcsin(np.clip(d[..., 1], -1, 1))


def slerp(A, B, t):
    A, B = norm(A), norm(B); om = np.arccos(np.clip((A * B).sum(-1), -1, 1))[..., None] + 1e-6; t = np.asarray(t)[..., None]
    return (np.sin((1 - t) * om) * A + np.sin(t * om) * B) / np.sin(om)


def bez(*P):
    """Bezier through control directions; returns f(t)."""
    P = [np.asarray(p, float) for p in P]
    def f(t):
        t = np.asarray(t, float)[..., None]; Q = list(P)
        while len(Q) > 1: Q = [a * (1 - t) + b * t for a, b in zip(Q, Q[1:])]
        return norm(Q[0])
    return f


def grid(C, R): return np.linspace(0, 1, R + 1)[:, None], np.linspace(0, 1, C + 1)[None]


def curve(xs, ys):
    """A smooth periodic-free interpolant."""
    from scipy.interpolate import PchipInterpolator
    f = PchipInterpolator(xs, ys); return lambda x: f(np.clip(x, xs[0], xs[-1]))


# hairline elevation about the skull centre, by |azimuth|
_HA = [0, .3, .55, .8, 1.0, 1.15, 1.27, 1.36, 1.48, 1.75, 1.95, 2.25, 2.65, PI]
_HM = curve(_HA, [.57, .575, .59, .52, .34, .14, -.04, -.02, .13, .14, -.08, -.46, -.66, -.72])
_HF = curve(_HA, [.54, .545, .53, .46, .34, .2, .1, .1, .14, .12, -.1, -.52, -.76, -.82])
_HR = curve([0, .3, .6, .9, 1.2, 1.6, PI], [.26, .3, .32, .2, .06, 0, 0])


def hairline(az, recede=0., fem=False):
    a = np.abs(wrap(az)); return (_HF if fem else _HM)(a) + recede * _HR(a)


def above(d, recede=0., fem=False):
    """Elevation above the hairline."""
    return EL(d) - hairline(AZ(d), recede, fem)


def keep(d, recede=0., fem=False, slack=.03):
    az = AZ(d); return D(az, np.maximum(EL(d), hairline(az, recede, fem) - slack))


def resample(P, n):
    """Even spacing along each column of P (R, C, 3)."""
    L = np.concatenate([np.zeros((1, P.shape[1])), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1), 0)])
    out = np.empty((n, P.shape[1], 3)); u = np.linspace(0, 1, n)
    for j in range(P.shape[1]):
        for k in range(3): out[:, j, k] = np.interp(u * L[-1, j], L[:, j], P[:, j, k])
    return out


def sample_grid(G, t, s):
    """Bilinear lookup in a grid, t and s in 0..1."""
    R, C = G.shape[:2]; t, s = np.broadcast_arrays(np.clip(t, 0, 1) * (R - 1), np.clip(s, 0, 1) * (C - 1))
    i = np.minimum(t.astype(int), R - 2); j = np.minimum(s.astype(int), C - 2); a = (t - i)[..., None]; b = (s - j)[..., None]
    return (G[i, j] * (1 - b) + G[i, j + 1] * b) * (1 - a) + (G[i + 1, j] * (1 - b) + G[i + 1, j + 1] * b) * a


class Coif:
    """Collects sheets of hair in head space: adult-male metres about the centre of the skull, y up from the eyes, z forward."""
    def __init__(s, fr, seed=0):
        s.f = form(fr); s.S = S = skull(s.f); s.k = S.k; s.rng = np.random.default_rng(seed)
        s.sc = np.array([S.rx / .073, (S.top - S.e[1]) / .111, S.rz / .103])
        s.parts = []; s._env = None
        # a finer, smoother dome than the one hats use
        from face import kit
        H = kit().H; F = s.f.F
        from mh import DATA
        from raster import sample
        ear = sample(load(f'{DATA}/textures/mpfb_ears.jpg', 512, 'L'), H.uv0)
        T = H.T[((H.part[H.T] < 2) & (ear[H.T] < .3)).all(1)]
        P, = dense(F.v[H.src], T, 3); q = s.q(P); s.skin = q
        r = np.linalg.norm(q, axis=1); d = q / r[:, None]
        s.na, s.ne = 96, 64; R = np.zeros((s.ne, s.na))
        ia = ((AZ(d) % TAU) / TAU * s.na).astype(int) % s.na; ie = np.clip(((EL(d) + PI / 2) / PI * s.ne).astype(int), 0, s.ne - 1)
        np.maximum.at(R, (ie, ia), r); R = fill(R, R > 0)
        R = ndimage.gaussian_filter(R, 1.3, mode=('nearest', 'wrap'))
        R[-4:] = mix(R[-4:], R[-1].mean(), np.linspace(.3, 1, 4)[:, None])
        s.R = R

    def w(s, q): return s.S.o + np.asarray(q) * s.sc
    def q(s, p): return (np.asarray(p) - s.S.o) / s.sc

    def rad(s, d):
        i = np.clip((EL(d) + PI / 2) / PI * s.ne - .5, 0, s.ne - 1); j = (AZ(d) % TAU) / TAU * s.na - .5
        return ndimage.map_coordinates(s.R, [np.ravel(i), np.ravel(j)], order=1, mode='grid-wrap').reshape(np.shape(i))

    def dome(s, d, off=0.):
        d = norm(d); return d * (s.rad(d) + off)[..., None]

    def env(s, az, y):
        """How far out from the axis hair must stay to clear head, ears, neck and shoulders."""
        if s._env is None:
            f = s.f; B = s.q(f.P[f.P[:, 1] > f.chest - .1])
            from face import kit
            H = kit().H; P, = dense(f.F.v[H.src], H.T[(H.part[H.T] < 2).all(1)], 2)
            Q = np.concatenate([s.q(P), B]); Q = Q[np.hypot(Q[:, 0], Q[:, 2]) < .3]
            ys = np.linspace(-.4, .12, 105); na = 72; E = np.zeros((len(ys), na))
            iy = np.clip(np.round((Q[:, 1] + .4) / .005).astype(int), 0, 104); ia = (np.round((AZ(Q) % TAU) / TAU * na).astype(int)) % na
            np.maximum.at(E, (iy, ia), np.hypot(Q[:, 0], Q[:, 2]))
            E = ndimage.maximum_filter(E, (3, 3), mode=('nearest', 'wrap'))
            s._env = ndimage.gaussian_filter(E, 1.2, mode=('nearest', 'wrap'))
        az, y = np.broadcast_arrays(az, y)
        i = np.clip((y + .4) / .005, 0, 104); j = (az % TAU) / TAU * 72
        return ndimage.map_coordinates(s._env, [np.ravel(i), np.ravel(j)], order=1, mode='grid-wrap').reshape(np.shape(i))

    def add(s, G, uv, ao=1., N=None, out=None, closed=False, tan=None, lod=1, op=1.):
        """G: rows run along the strands."""
        G = np.asarray(G, float)
        if N is None:
            N = gnorm(G, closed); o = np.zeros(3) if out is None else out
            if ((G - o) * N).sum() < 0: N = -N
        T = norm(np.gradient(G, axis=0) + 1e-9) if tan is None else tan
        bc = lambda x: np.broadcast_to(x[:, None] if np.ndim(x) == 1 else x, G.shape[:2]).copy()
        s.parts.append((G, N, np.broadcast_to(uv, G.shape[:2] + (2,)).copy(), T, bc(ao), lod, bc(op)))
        return G

    def mass(s, G, u0=None, span=None, v0=.12, v1=.72, **kw):
        R, C = G.shape[:2]; du, dv = glen(G)
        if span is None: span = min(1., du[R // 2, -1] / .3)
        if u0 is None: u0 = s.rng.uniform(0, 1 - span)
        u = np.broadcast_to(np.linspace(u0, u0 + span, C), (R, C))
        v = v0 + (v1 - v0) * (dv / np.maximum(dv[-1:], 1e-6))
        return s.add(G, np.stack([u, .004 + v * .492], -1), **kw)

    def lock(s, P, w, nrm, kind=None, ao=1., cup=.12, side=None, v=(0., 1.), cols=3, lod=0, op=1.):
        """One lock along path P (n, 3)."""
        P = np.asarray(P, float); n = len(P); kind = int(s.rng.integers(0, 3)) if kind is None else kind
        d = norm(np.gradient(P, axis=0)); nrm = norm(np.broadcast_to(nrm, P.shape))
        side = norm(np.cross(d, nrm)) if side is None else norm(side); up = norm(np.cross(side, d))
        up = np.where(((up * nrm).sum(-1) < 0)[:, None], -up, up)
        w = np.broadcast_to(w, (n,))[:, None, None]; c = np.linspace(-.5, .5, cols)[None, :, None]
        G = P[:, None] + side[:, None] * c * w - up[:, None] * ((np.abs(c) * 2) ** 2 * cup * w)
        t = np.linspace(v[0], v[1], n)[:, None]
        cc = c[0, :, 0] + .5
        if s.rng.random() < .5: cc = 1 - cc
        uv = np.stack(np.broadcast_arrays((kind + .03 + cc * .94) / 8, .503 + t * .494), -1)
        N = norm(nrm[:, None] + side[:, None] * c * .5)
        return s.add(G, uv, ao, N=N, lod=lod, op=op)

    def clump(s, P, w, th, nrm, ao=1., n=6, v=(.12, .8), under=.5, flat=0., nk=.5, twist=0.):
        """A lock with body: a lens-shaped tube along P, w wide and th thick."""
        P = np.asarray(P, float); m = len(P)
        d = norm(np.gradient(P, axis=0)); nrm = np.broadcast_to(nrm, P.shape)
        side = norm(np.cross(d, nrm)); up = norm(np.cross(side, d))
        w = np.broadcast_to(w, (m,))[:, None]; th = np.broadcast_to(th, (m,))[:, None]
        a = np.linspace(-PI, PI, n + 1)[None] + np.broadcast_to(twist, (m,))[:, None]   # 0 is the top
        ca, sa = np.cos(a), np.sin(a)
        off = side[:, None] * (sa * w / 2)[..., None] + up[:, None] * (np.where(ca > 0, ca, ca * under) * th)[..., None]
        G = P[:, None] + off
        N = norm(side[:, None] * (sa * th * 2 / np.maximum(w, 1e-4))[..., None] * 1.5 + up[:, None] * ca[..., None])
        N = norm(mix(N, nrm[:, None] + 0 * N, nk * (ca > -.2)[..., None]))
        span = min(.5, float(np.max(w)) / .25); u0 = s.rng.uniform(0, 1 - span)
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L /= L[-1]
        uv = np.stack(np.broadcast_arrays(u0 + span * np.abs(np.linspace(-1, 1, n + 1))[None], .004 + (v[0] + (v[1] - v[0]) * L)[:, None] * .492), -1)
        A = np.broadcast_to(ao, (m,))[:, None] * (.62 + .38 * sstep(-.6, .8, ca))
        return s.add(G, uv, A, N=N)

    def finish(s, sway=0.):
        from face import kit
        H = kit().H; F = s.f.F
        V, N, UV, T, A, I, O, OP = [], [], [], [], [], [], [], []; o = 0; lo = []
        for G, n, uv, t, a, lod, op in s.parts:
            OP.append(op.ravel())
            R, C = G.shape[:2]; tri = gtris(R, C)
            g = G.reshape(-1, 3); nn = n.reshape(-1, 3)
            flip = (np.cross(g[tri[:, 1]] - g[tri[:, 0]], g[tri[:, 2]] - g[tri[:, 0]]) * nn[tri[:, 0]]).sum() < 0
            if flip: tri = tri[:, ::-1]
            V.append(g); N.append(nn); UV.append(uv.reshape(-1, 2)); T.append(t.reshape(-1, 3)); A.append(a.ravel()); I.append(tri + o)
            if lod:
                O.append(tri + o)
                ri = np.unique(np.r_[np.arange(0, R, 2 if R > 6 else 1), R - 1]); ci = np.unique(np.r_[np.arange(0, C, 2 if C > 8 else 1), C - 1])
                lt = (ri[:, None] * C + ci[None]).ravel()[gtris(len(ri), len(ci))]
                lo.append((lt[:, ::-1] if flip else lt) + o)
            o += R * C
        Q, N, UV, T, A, I = map(np.concatenate, (V, N, UV, T, A, I))
        P = s.w(Q); N = norm(N / s.sc); T = norm(T * s.sc)
        hv = F.v[H.src]
        ao = occlusion(P, N, np.concatenate([hv, P]), np.concatenate([H.T, np.concatenate(O) + len(hv)]), cell=.006, reach=.06, k=32, bias=.012)
        A = A * (.55 + .45 * ao)
        W = np.zeros((len(P), NB_)); k = sstep(-.03, -.16, Q[:, 1]) * sway
        side = sstep(.02, .07, np.abs(Q[:, 0])) * sstep(-.08, 0, Q[:, 2])
        W[:, BI['hairB']] = k * (1 - side); W[:, BI['hairL']] = k * side * (Q[:, 0] > 0); W[:, BI['hairR']] = k * side * (Q[:, 0] <= 0); W[:, BI['head']] = 1 - k
        ch = sstep(-.16, -.3, Q[:, 1]) * .6; W *= (1 - ch)[:, None]; W[:, BI['upperChest']] = ch
        return dict(v=P, n=N, uv=np.clip(UV, 0, 1), t=I, W=W, attrs={'ao': A, 'op': np.concatenate(OP)}, tan=T, lo=np.concatenate(lo))


# ------------------------------------------------------------------ scalp panels
class Panel:
    """A combed sheet over the skull: d (R, C, 3) directions, th thickness."""
    def __init__(s, c, d, th):
        s.c, s.d, s.th = c, d, np.broadcast_to(th, d.shape[:2]).copy()
        s.G = c.dome(d, s.th); s.N = gnorm(s.G)
        if (s.N * d).sum() < 0: s.N = -s.N
        s.N = norm(mix(s.N, d, .4))
        R, C = d.shape[:2]; s.t, s.s = np.meshgrid(np.linspace(0, 1, R), np.linspace(0, 1, C), indexing='ij')

    def put(s, v0=.1, v1=.8, ao=1., op=1., **kw):
        s.c.mass(s.G, v0=v0, v1=v1, ao=ao, N=s.N, op=op, **kw); return s

    def locks(s, n, w=(.018, .03), lift=.0015, kinds=(0, 1, 2), t0=(0, .3), t1=(.7, 1.), seg=9, drift=0., flare=0., ao=1., span=(.03, .97), cup=.1, op=1., mask=None, var=(.88, 1.08)):
        r = s.c.rng
        for i in range(n):
            s0 = mix(span[0], span[1], (i + r.random()) / n); a, b = r.uniform(*t0), r.uniform(*t1)
            t = np.linspace(a, b, seg); u = np.linspace(0, 1, seg)
            ss = s0 + drift * r.normal() * u
            P = sample_grid(s.G, t, ss); N = norm(sample_grid(s.N, t, ss))
            h = lift * (.6 + .8 * r.random()) * sstep(0, .25, u) + flare * r.random() * u ** 2 - .0008
            s.c.lock(P + N * h[:, None], r.uniform(*w), N, int(r.choice(kinds)), ao * r.uniform(*var), cup, op=op if mask is None else op * mask(norm(sample_grid(s.d, t, ss))))
        return s


def cap(c, field, recede=0., fem=False, pole=(0, 1, -.5), C=56, R=12, inset=-.06, ao=.8, soft=.2, gap=None, fine=False):
    """The layer next to the scalp. In front the strands leave the hairline; behind they run down to it."""
    t, s_ = grid(C, R); az = mix(-PI, PI, s_)
    E = D(az, hairline(az, recede, fem) + inset)
    d = slerp(norm(pole), E, .02 + .98 * ((1 - (1 - t) ** 1.5) if fine else t ** .8))
    h = above(d, recede, fem) - inset
    p = Panel(c, d, field(d) + (.0012 * sstep(0, .12, h) + .0012 if fine else .0014 * sstep(0, .1, h) - .0004))
    op = sstep(0, soft, h)
    if gap is not None: op = op * (1 - gap(d))
    q = C // 4 - 4
    for j0, j1, up in ((0, q, 0), (q, C - q, 1), (C - q, C, 0)):
        sl = (slice(None, None, -1 if up else 1), slice(j0, j1 + 1))
        c.mass(p.G[sl], span=.5 if up else .3, v0=.12, v1=.78, ao=ao, N=p.N[sl], op=op[sl])
    return p


def top(x, z):
    """Direction through a point of the plan of the head."""
    x, z = np.broadcast_arrays(x, z); r = np.hypot(x, z); k = np.minimum(1, .995 / np.maximum(r, 1e-6))
    x, z = x * k, z * k; return np.stack([x, np.sqrt(np.maximum(1 - x * x - z * z, 0)), z], -1)


def front_z(x, recede=0., fem=False):
    """Where a line of constant x in plan meets the front hairline."""
    for z in np.linspace(.95, -.5, 300):
        if above(top(x, z), recede, fem) > 0: return z
    return 0.


def crop(c, vol=1., wave=0., recede=0., quiff=1., side=1, mess=0., back=False, locks=36, px=.4, fringe=0., sides=1., clump=1., ridge=0.):
    """A man's cut. Parted on `side` with the top combed across and back, or combed straight back."""
    X = np.array([side, 1, 1.]); r = c.rng; ncl = 6
    zf = front_z(px, recede); zb = -.42
    onpart = lambda x, y, z: G_(x, px, .04) * sstep(zb - .15, zb + .1, z) * sstep(.3, .5, y)

    def field(d):
        q = d * X; x, y, z = q[..., 0], q[..., 1], q[..., 2]
        h = above(d, recede)
        up = sstep(.2, .95, y)
        th = .0026 * sides + .005 * up + .0015 * sstep(.2, -.6, z) * sstep(-.3, .4, y)
        if back: th = th + .012 * quiff * G_(z, .5, .32) * G_(x, 0, .55) * sstep(.35, .7, y)
        else:
            th = th * mix(1., .75, sstep(px - .05, px + .15, x) * up)
            th = th + .011 * quiff * G_(z, zf - .15, .3) * G_(x, px - .42, .36) * sstep(.4, .75, y)
            th = th + .003 * G_(x, -.45, .35) * up
            if ridge: th = th + ridge * .004 * G_(x, px - .22, .18) * sstep(-.35, .2, z) * sstep(.5, .8, y)
            th = th * (1 - .7 * G_(x, px, .08) * sstep(zb - .2, zb + .1, z) * sstep(.3, .6, y))
        if wave: th = th + wave * .0016 * np.sin((x * .7 - z * .7) * 12) * up
        if mess: th = th + mess * .0015 * noise3(d * 2.5, 3)
        return np.maximum(th, .0012) * vol * sstep(-.02, .3, h)

    gap = None if back else (lambda d: np.clip(onpart(*(d * X).transpose(2, 0, 1)) * 1.6, 0, 1) * .7)
    base = cap(c, lambda d: field(d) * .7, recede, pole=np.array([px * .5, 1, -.55]) * X if not back else (0, .8, .6), ao=.85, gap=gap, fine=True, R=14, soft=.24)
    ramp = lambda t, a=.12, b=.3: sstep(0, a, t) * (1 - .85 * sstep(1 - b, 1, t))
    fade = lambda d: sstep(-.04, .2, above(d, recede))
    edge = lambda d: sstep(.04, .24, above(d, recede))
    rib = lambda t, s_, n: np.cos(TAU * n * s_ + .9 * np.sin(s_ * 11 + t * 2.5)) * sstep(.04, .25, t) * sstep(.95, .55, t) * sstep(0, .1, s_) * sstep(1, .85, s_)
    L_ = dict(mask=edge, var=(.92, 1.05))

    if back:
        t, s_ = grid(40, 24); x = mix(-.95, .95, s_); q = np.sqrt(1 - x ** 2)
        th0 = np.array([next((a for a in np.linspace(-.3, 1.6, 240) if above(np.array([xx, np.sqrt(1 - xx * xx) * np.sin(a), np.sqrt(1 - xx * xx) * np.cos(a)]), recede) > 0), 1.2) for xx in x[0]])[None]
        th1 = PI - mix(-.75, .05, np.abs(x) ** 2)
        th = mix(th0, th1, t); d = keep(np.stack(np.broadcast_arrays(x, q * np.sin(th), q * np.cos(th)), -1), recede, slack=0)
        e = np.minimum(s_, 1 - s_); rb = rib(t, s_, ncl + 2) * clump
        P = Panel(c, d, field(d) * (.6 + .4 * ramp(t, .1, .3)) * sstep(0, .1, e) + .0032 + .0012 * rb)
        P.put(ao=1 - .1 * np.maximum(-rb, 0), op=fade(d) * sstep(0, .08, e) * sstep(1, .8, t)).locks(locks, (.02, .032), .0015, t0=(.02, .2), t1=(.6, .95), span=(.06, .94), drift=mess * .06, flare=mess * .005, **L_)
    else:
        # heavy side: from the parting across the top and back
        t, s_ = grid(40, 22)
        zz = mix(zf, zb, s_ ** 1.1)
        A = top(px - .035, zz)
        a = -mix(1.15, 2.9, s_ ** .9)
        B = D(a, hairline(a, recede) + mix(.12, .1, s_))
        M1 = top(mix(px - .45, px - .35, s_), zz - mix(.05, .25, s_))
        M2 = D(-mix(.75, 2.3, s_), mix(hairline(.75, recede) + .15, .85, sstep(0, .7, s_)))
        d = bez(A, M1, M2, B)(t + 0 * s_)
        a0 = float(AZ(A[0, 0])); la = mix(a0, -1.15, t) + 0 * s_
        along = D(la, hairline(la, recede) - .02 + s_ * 1.5 + .1 * t ** 2)
        d = norm(mix(along, d, sstep(.0, .35, s_)[..., None]))
        d = keep(d * X, recede, slack=.03)
        rb = rib(t, s_, ncl) * clump
        th = field(d) * (.45 + .55 * ramp(t, .08, .4)) * sstep(0, .12, s_) * (.3 + .7 * sstep(1, .75, s_)) + .0032 + .0012 * rb
        P1 = Panel(c, d, th)
        P1.put(ao=(.7 + .3 * sstep(0, .12, t) + 0 * s_) * (1 - .12 * np.maximum(-rb, 0)), op=fade(d) * sstep(1, .8, s_) * sstep(1, .75, t))
        # light side: down and back
        t2, s2 = grid(24, 12)
        zz2 = mix(zf, zb, s2); A2 = top(px + .035, zz2)
        a2 = mix(1.3, 2.9, s2 ** .9); B2 = D(a2, hairline(a2, recede) + .1)
        M = D(mix(1.0, 2.1, s2), mix(hairline(1., recede) + .12, .7, s2))
        d2 = bez(A2, M, B2)(t2 + 0 * s2)
        la2 = mix(a0, 1.3, t2) + 0 * s2
        d2 = norm(mix(D(la2, hairline(la2, recede) - .02 + s2 * 1.2 + .1 * t2 ** 2), d2, sstep(0, .4, s2)[..., None]))
        d2 = keep(d2 * X, recede, slack=.03)
        rb2 = rib(t2, s2, 3) * clump
        P2 = Panel(c, d2, field(d2) * (.45 + .55 * ramp(t2, .1, .4)) * sstep(0, .15, s2) * (.3 + .7 * sstep(1, .7, s2)) + .003 + .001 * rb2)
        P2.put(ao=(.7 + .3 * sstep(0, .15, t2) + 0 * s2) * (1 - .1 * np.maximum(-rb2, 0)), op=fade(d2) * sstep(1, .75, s2) * sstep(1, .75, t2))
        P1.locks(locks, (.018, .03), .0018, t0=(.0, .25), t1=(.5, .9), span=(.06, .95), drift=.02 + mess * .08, flare=mess * .006, **L_)
        P2.locks(locks // 2, (.016, .026), .0014, t0=(.0, .25), t1=(.6, .92), seg=7, span=(.08, .95), drift=.02 + mess * .08, flare=mess * .004, **L_)
    for sp in ((.02, .28), (.72, .98)): base.locks(int(locks * .3), (.018, .026), .001, (2, 3, 7), (.35, .6), (.85, .95), 6, span=sp, ao=.92, flare=mess * .003)
    for i in range(int(fringe)):   # a few fine strands astray over the brow
        a = r.uniform(-.6, .3) * side; tt = np.linspace(0, 1, 9); hl = hairline(a, recede)
        dd = D(a - side * r.uniform(.1, .4) * tt, mix(hl + .3, hl - r.uniform(.08, .2), tt ** 1.3))
        c.lock(c.dome(dd, .004 + .005 * np.sin(tt * PI * .8)), r.uniform(.02, .03), dd, int(r.choice([4, 5, 6])), op=.8)


# ------------------------------------------------------------------ women
def outn(G, ctr=(0, -.05, -.01), k=.3):
    N = gnorm(G); o = norm((G - ctr) * [1, .5, 1])
    if (N * o).sum() < 0: N = -N
    return norm(mix(N, o, k))


def wave_prof(ph, ridge=.5):
    """A finger wave: a broad trough and a pinched crest."""
    sn = np.sin(ph); crest = 1 - 2 * np.abs(np.cos(ph / 2 - PI / 4)) ** .7
    return mix(sn, crest * 1.4 + .3, ridge)


def fall(c, length=.18, vol=.012, lift=.016, part=.38, open_=.95, full=.02, flare=.015, roll=.012, flick=0., sweep=.35, back=.5, over=0., fore=.0, tuckL=0.,
         wave=.006, pitch=.085, swing=.1, ridge=.4, slant=1., seed=0, C=48, R=40, n=24, cards=8, asym=.005, scallop=.01, tuck=.0, w0=.06, body=.007, tip=.5,
         deep=.035, jaw=.01, lobes=9, lobe=.004, rake=0.):
    """Set hair of the 1940s: from a side parting over the crown, framing the face, down to `length` below the eyes.
    wave, pitch and swing shape the finger waves; roll turns the ends under; open_ is the half angle kept clear for the face;
    deep is how far the edges beside the face turn in, jaw and lobes fill out the fall."""
    r = c.rng; sg = 1 if part >= 0 else -1; px = abs(part); X = np.array([sg, 1, 1.])
    zf = front_z(px, 0, True); zb = -.45
    gap = lambda d: np.clip(G_((d * X)[..., 0], px, .04) * sstep(zb - .15, zb + .1, d[..., 2]) * sstep(.3, .5, d[..., 1]) * 1.6, 0, 1) * .8
    cap(c, lambda d: (.004 + .9 * max(vol, .01) * sstep(.3, -.3, d[..., 2]) * sstep(.5, .85, d[..., 1])) * sstep(0, .25, above(d, 0, True)), 0, True, pole=np.array([px * .6, 1, -.4]) * X, ao=.8, gap=gap)
    a0 = float(AZ(top(px, zf)))
    oL = open_ + .1 + tuckL * .5
    s_ = np.linspace(0, 1, C + 1); A = mix(open_, TAU - oL, s_)
    isH = A < PI; am = np.where(isH, A, TAU - A); sx = np.where(isH, -1., 1.)
    o = np.where(isH, open_, oL)
    k = np.clip((am - o) / np.where(isH, 1.9, 1.5), 0, 1)
    lead = np.minimum(s_, 1 - s_)
    heavy = sstep(PI + .6, PI - .6, A)

    # ---- over the skull, in (azimuth, elevation) unwrapped per side
    crown = norm(D(sx * am, 1.35) + np.array([px * .5, 0, -.4]))
    root = norm(mix(top(px + sx * .035, mix(zf, zb, np.minimum(k * 1.25, 1))), crown, sstep(.72, 1., k)[:, None]))
    elE = .05
    E = D(sx * am, elE + 0 * am)
    n1 = 16; u = np.linspace(0, 1, n1 + 1)[:, None]
    # the arch that frames the face: a quarter ellipse from the part down to the temple
    def arch(e_):
        th = u * PI / 2
        la = a0 + (e_ - a0) * mix(np.sin(th) ** 1.1, 1 - (1 - u) ** 1.6, .5)
        e0 = float(hairline(a0, 0, True)) + .01
        le = elE + (e0 - elE) * mix(np.cos(th) ** 1.1, 1 - u ** 1.5, .5) + (.03 - fore if e_ < 0 else .02) * np.sin(2 * th)
        return D(la, le)
    free = bez(root, norm(root + E + np.array([0, .35, 0])), E)(u + 0 * s_)
    ar = np.where(isH[None, :, None], arch(-open_), arch(oL))
    b = sstep(0, .7, k)[None] + 0 * u
    d = slerp(ar, free, b)
    d = norm(mix(d, root, sstep(.25, 0, u)[..., None] * (b < 1)[..., None]))
    d = slerp(d, E[None] + 0 * d, sstep(.35, 1., u) + 0 * s_)   # each strand arrives where its fall begins
    d = norm(gsmooth(d, 4, .5)); d[-1] = E
    lf = lift * (.2 + .8 * heavy) * (1 - .65 * k)
    v = vol + asym * heavy
    e = .6 + .4 * sstep(0, .1, lead)
    th = (v * (.6 + .4 * u) + lf * np.sin(PI * np.minimum(u * 1.15, 1)) ** 1.2) * e * mix(mix(.25, .85, sstep(.7, 1, k)), 1., sstep(0, .15, u)) + .0025
    G1 = c.dome(d, th)

    # ---- the fall
    n2 = 22; u2 = np.linspace(0, 1, n2 + 1)[1:, None]
    p0 = G1[-1]; r0 = np.hypot(p0[:, 0], p0[:, 2]); y0 = p0[:, 1]
    cl = np.sin(s_ * 50 + seed) * .6 + np.sin(s_ * 83 + seed * 2) * .4
    L = (length + y0) * (.95 + .05 * sstep(0, .2, lead)) + scallop * cl
    y = y0 - u2 * L
    low = sstep(-.06, -.19, y); fw = sstep(1.8, 1.4, am) * over
    am2 = am + sweep * u2 * sstep(2.6, 1., am) * (1 - fw * .7)
    am2 = am2 + low * back * np.maximum(2.5 - am2, 0) * .7 * (1 - fw) - low * fw * np.maximum(am2 - .85, 0) * .6
    az2 = sx * am2
    rr = r0 + full * sstep(0, .55, u2) * (1 - rake * sstep(1.8, 2.8, am)) * (.75 + .25 * sstep(0, .2, lead)) * (.8 + .3 * heavy) + flare * u2 ** 1.5 - tuck * G_(u2, .4, .2)
    rr = rr + roll * .8 * G_(u2, .8, .1) - roll * 1.8 * sstep(.82, 1., u2) ** 1.4 + flick * sstep(.75, 1, u2) ** 2
    rr = rr + jaw * G_(y, -.1, .06) * G_(am, 1.5, .6)
    lb = np.cos(s_ * lobes * TAU + seed)
    rr = rr + lobe * lb * sstep(.3, 1, u2)
    need = np.minimum(c.env(az2 * sg, y), .15) + .012 + .012 * low
    rr = np.maximum(rr, need)
    for i in range(1, n2): rr[i] = np.maximum(rr[i], rr[i - 1] - .004 - .012 * (u2[i, 0] > .8) * (roll > 0))
    rr = ndimage.gaussian_filter(rr, (1.5, 2.), mode='nearest')
    G2 = np.stack([np.sin(az2) * rr, y + 0 * rr, np.cos(az2) * rr], -1)
    G = resample(gsmooth(np.concatenate([G1, G2]), 6, .5), R + 1)
    t0_ = np.linspace(0, 1, R + 1)[:, None]
    G = mix(G, gsmooth(G, 30, .5, axes=(0,)), (G_(t0_, .42, .14) * sstep(.3, 0, lead)[None])[..., None])
    G = mix(G, gsmooth(G, 16, .5), (G_(s_, .5, .12)[None] * sstep(.5, .15, t0_))[..., None])
    dd = norm(G); th_ = np.maximum(np.linalg.norm(G, axis=-1) - c.rad(dd), max(vol, .01) * mix(.8, 1.2, sstep(.6, 1, k))[None] * sstep(0, .1, lead)[None])
    G = mix(G, dd * (c.rad(dd) + th_)[..., None], sstep(-.02, .03, G[..., 1])[..., None])

    # ---- waves
    du, dv = glen(G); t = np.linspace(0, 1, R + 1)[:, None] + 0 * s_
    N0 = outn(G, k=.5); side = norm(np.gradient(G, axis=1))
    ph = (.1 - G[..., 1] + .15 * dv) / pitch * TAU + slant * am[None] + seed
    wk = sstep(w0, w0 + .08, dv) * (1 - .6 * sstep(.88, 1, t) * (roll > 0))
    prof = wave_prof(ph, ridge)
    sw = -sx[None] * np.cos(ph) * swing * .1 * wk * (.35 + .65 * sstep(PI, 1.2, am))[None] * mix(.5, 1., sstep(0, .15, lead))[None]
    G = G + side * sw[..., None] + N0 * (prof * wave * wk * (.8 + .3 * heavy))[..., None]
    G = (G - N0 * (.007 * sstep(.06, 0, lead) ** 1.5 * sstep(-.03, .03, G[..., 1]) * sstep(0, .1, t))[..., None]) * X
    N = outn(G, k=.35)
    ao = (1 - .45 * sstep(.4, -1., prof) * wk * min(1, wave / .005)) * mix(mix(.6, .9, sstep(.7, 1, k))[None], 1., sstep(0, .08, t))
    ao = ao * (1 - .12 * min(1, lobe / .004) * (.5 - .5 * lb)[None] * sstep(.5, .9, t))
    ctr = np.array([0, -.05, -.01])

    # ---- the body of the hair
    op = 1 - sstep(.03, 0, lead)[None] * sstep(.4, .25, t) * .85
    c.mass(G - N * .003, 0, 1., .1, .76 if roll else .97, ao=ao * .72, N=N, op=op)
    if roll:
        e_ = G[-1] - N[-1] * .003; n_ = norm(e_ * [1, 0, 1]); ang = np.linspace(0, PI * 1.2, 6)[1:, None, None]; rad = roll * .6
        c.mass(np.concatenate([e_[None], e_ - n_ * rad + n_ * np.cos(ang) * rad - np.array([0, 1, 0]) * np.sin(ang) * rad]), 0, 1., .4, .76, ao=.6, out=ctr)
    # the edges beside the face turn in toward the neck, so that the hair has depth seen from before
    i0 = int(R * .3); sl = slice(int(R * .2), None)
    for j, jj in ((0, 3), (C, C - 3)):
        e_ = G[sl, j] - N[sl, j] * .003
        ease_ = lambda q: norm(gsmooth((q * [1, 0, 1])[:, None], 10, .5, axes=(0,))[:, 0])
        o_, r_ = ease_(G[sl, j] - G[sl, jj]), ease_(e_)
        room = np.maximum(np.hypot(e_[:, 0], e_[:, 2]) - np.minimum(c.env(AZ(e_), e_[:, 1]), .15) - .004, 0)
        D_ = ndimage.gaussian_filter1d(np.minimum(deep * sstep(.03, -.06, e_[:, 1]) * (1 - .5 * sstep(.85, 1, t[sl, 0])), room), 2)[:, None, None] + .002
        an = np.linspace(0, PI * .9, 7)[None, :, None]
        T_ = e_[:, None] + (o_[:, None] * np.sin(an) * .4 - r_[:, None] * (1 - np.cos(an)) * .55) * D_
        Tn = norm(r_[:, None] * np.cos(an) * .8 + o_[:, None] * (np.sin(an) + .3))
        c.mass(T_, span=.12, v0=.3, v1=.76 if roll else .95, ao=(ao[sl, j][:, None] * .9 * (1 - .3 * an[0, :, 0] / PI)), N=Tn)
    c.mass((G - N * .016)[i0::2, 2:-2:2], .1, .8, .2, .92, ao=.45, out=ctr)

    # ---- broad locks laid over it, each a shallow arch cut from the surface itself
    for i in range(n):
        s0 = (i + .5 + r.uniform(-.3, .3)) / n; hw = r.uniform(1.1, 1.6) / n; s0 = np.clip(s0, hw * .8, 1 - hw * .8)
        a_ = r.uniform(0, .25) if i % 3 else r.uniform(0, .05); b_ = r.uniform(.9, 1.)
        M_ = max(16, R * 5 // 8); tt = np.linspace(a_, b_, M_)[:, None]; uu = np.linspace(0, 1, M_)[:, None]; cc = np.linspace(-1, 1, 4)[None]
        ss = s0 + cc * hw * (1 - tip * sstep(.6, 1, uu)) + r.normal(0, .4 / n) * uu
        P = sample_grid(G, tt, ss); Nn = norm(sample_grid(N, tt, ss)); A_ = sample_grid(ao[..., None], tt, ss)[..., 0]
        h = body * r.uniform(.5, 1.1) * (1 - cc ** 2) * sstep(0, .2, uu) * (1 - .6 * sstep(.8, 1, uu)) - .002
        kind = int(r.choice([0, 1, 2]))
        cu = (cc + 1) / 2
        if r.random() < .5: cu = 1 - cu
        uv = np.stack(np.broadcast_arrays((kind + .03 + cu * .94) / 8, .503 + (.08 + .9 * uu if not roll else .08 + .6 * uu) * .494), -1)
        Nl = norm(Nn + norm(np.gradient(P, axis=1)) * cc[..., None] * .5)
        c.add(P + Nn * h[..., None], uv, A_ * r.uniform(.88, 1.08) * (1 - .25 * cc ** 2), N=Nl, lod=1 if i % 2 else 0)
    for i in range(cards):
        s0 = r.uniform(.0, 1.); a_ = r.uniform(.05, .5); b_ = min(1., a_ + r.uniform(.35, .8))
        tt = np.linspace(a_, b_, 10); uu = np.linspace(0, 1, 10)
        P = sample_grid(G, tt, s0 + 0 * tt); Nn = norm(sample_grid(N, tt, s0 + 0 * tt)); A_ = sample_grid(ao[..., None], tt, s0 + 0 * tt)[:, 0]
        c.lock(P + Nn * (body * r.uniform(.6, 1.1) * sstep(0, .2, uu))[:, None], r.uniform(.018, .03), Nn, int(r.choice([3, 4, 5])), A_, .08)
    return G


def knot(c, ctr, rad=(.04, .034, .03), n=7):
    """A coiled knot of hair."""
    ctr = np.asarray(ctr, float); rad = np.asarray(rad)
    b = np.linspace(.05, PI - .05, 9)[:, None]; aa = np.linspace(0, TAU, 15)[None]
    G = ctr + np.stack([np.sin(b) * np.cos(aa) * rad[0], np.sin(b) * np.sin(aa) * rad[1], -np.cos(b) * rad[2] + 0 * aa], -1) * .9
    c.mass(G, span=.4, v0=.15, v1=.75, out=ctr, closed=True, ao=.6)
    for i in range(n):
        u = np.linspace(0, 1, 12); ang = i / n * TAU + u * 2.6; bb = .5 + u * 1.5
        D_ = np.stack([np.sin(bb) * np.cos(ang), np.sin(bb) * np.sin(ang), -np.cos(bb)], -1)
        c.clump(ctr + D_ * rad * .92, rad[0] * .8 * (.4 + .6 * np.sin(u * PI)), .006 * (.3 + .7 * np.sin(u * PI)), norm(D_), .95)


def updo(c, part=.3, at=(0, -.03, -.108), vol=1., size=1., wave=1.):
    """Hair drawn back from the face into a knot at the nape."""
    K = norm(at); r = c.rng
    def field(d):
        h = above(d, 0, True); x, y, z = d[..., 0], d[..., 1], d[..., 2]
        return (.006 + .012 * G_(z, .5, .35) * sstep(.4, .8, y) * (.6 + .6 * sstep(.5, -.5, x)) + .0018 * wave * np.sin(z * 12 + x * 5)) * vol * sstep(-.02, .25, h)
    cap(c, lambda d: field(d) * .6, 0, True, pole=K, ao=.7)
    t, s_ = grid(56, 18); a = mix(-PI, PI, s_)
    A = D(a, hairline(a, 0, True))
    m = np.cos(a / 2) ** 2
    via = norm(D(a * .9 + np.sign(a) * (.5 + part * np.sign(a) * .5) * m, mix(.0, 1.3, m)))
    d = norm(mix(mix(A, via, t[..., None]), mix(via, K, t[..., None]), t[..., None]))
    d = keep(norm(mix(slerp(A, K, t * .95), d, m[..., None])), 0, True, .0)
    P = Panel(c, d, field(d) + .002)
    P.put(op=sstep(-.01, .14, above(d, 0, True)), u0=0, span=1.)
    P.locks(40, (.02, .032), .0015, t0=(.03, .3), t1=(.7, 1.), seg=10, span=(0, 1))
    knot(c, at, np.array([.042, .034, .03]) * size)


def horseshoe(c, vol=1.):
    """What is left round the sides and back of a bald crown."""
    t, s_ = grid(40, 8); a = mix(1.2, TAU - 1.2, s_)
    hi = mix(.3, .5, sstep(1.3, 2.4, np.abs(wrap(a))))
    lo = hairline(a) - .03
    d = D(a + .25 * np.sign(wrap(a)) * t * 0, mix(hi, lo, t))
    e = sstep(0, .2, np.minimum(s_, 1 - s_))
    P = Panel(c, d, .006 * vol * np.sin(PI * t) * e + .001)
    P.put(op=sstep(0, .5, t) * sstep(1, .75, t) * e)
    P.locks(30, (.018, .028), .001, (2, 3, 7), (0, .3), (.8, 1.), 5, span=(.05, .95))


STYLES = {
    'sidepart': (lambda c: crop(c, 1., 1., .1, 1.1, sides=.9, clump=1.2, ridge=.6), 0),
    'neat': (lambda c: crop(c, .85, 0, 0, .7, -1, locks=28, clump=.6), 0),
    'rumpled': (lambda c: crop(c, 1.05, 1., .1, 1., 1, .7, fringe=4, clump=1.5), 0),
    'slicked': (lambda c: crop(c, .8, .5, .25, .8, back=True, locks=28, clump=.8), 0),
    'thinning': (lambda c: crop(c, .6, 0, .8, .3, locks=20, clump=.5), 0),
    'damp': (lambda c: crop(c, .5, .5, .1, .3, 1, 1., fringe=10, locks=44, clump=1.2), 0),
    'bald': (lambda c: horseshoe(c), 0),
    'fingerwave': (lambda c: fall(c, .19, .008, .017, .38, .9, .028, .016, .014, over=1., back=1., sweep=.3, fore=.03, wave=.008, pitch=.09, swing=.18, body=.008, slant=1.6, jaw=.012, lobe=.005, rake=.3), .8),
    'set': (lambda c: fall(c, .155, .011, .019, -.42, .92, .03, .02, .017, sweep=.25, back=.3, wave=.0085, pitch=.075, swing=.15, ridge=.6, body=.008, seed=2, jaw=.008), .6),
    'pageboy': (lambda c: fall(c, .16, .01, .01, .3, 1.0, .018, .01, .022, sweep=.25, back=.4, wave=.002, pitch=.1, swing=.03, body=.005, scallop=.002, R=36, lobe=.002, jaw=.006), .6),
    'flowing': (lambda c: fall(c, .25, .009, .012, -.3, .92, .02, .026, 0, sweep=.3, back=1., over=.6, wave=.007, pitch=.1, swing=.12, seed=4, cards=10, R=44), 1),
    'bob': (lambda c: fall(c, .11, .01, .008, .3, 1.0, .018, .012, .014, sweep=.2, back=0, wave=.004, pitch=.07, swing=.08, n=22, body=.006, C=40, R=28, deep=.02, jaw=.004, lobe=.002), .5),
    'chignon': (lambda c: updo(c, vol=.8), 0),
}
_sheet = None


def build(fr, style):
    global _sheet
    if _sheet is None: _sheet = sheet()
    fn, sway = STYLES[style]; c = Coif(fr, len(style)); fn(c)
    return c.finish(sway), 'coif', _sheet


def scalp(A, spec):
    """Height in metres above the hairline, for painting the scalp beneath the hair on a face atlas."""
    from form import form as _f
    key = ('scalp',)
    if key not in A._mh:
        S = skull(_f(A.fr)); sc = np.array([S.rx / .073, (S.top - S.e[1]) / .111, S.rz / .103])
        q = (A.M['p'] - S.o) / sc; d = norm(q); A._mh[key] = (AZ(d), EL(d), np.linalg.norm(q, axis=-1))
    az, el, r = A._mh[key]
    st = spec.get('style'); fem = A.fr == 'f' or spec.get('macro', {}).get('sex', 1) < .5
    rec = RECEDE.get(st, 0.) if st in STYLES else spec.get('recede', 0) * .8
    h = (el - hairline(az, rec, fem)) * .1 + spec.get('low', 0)
    if st == 'bald':
        a = np.abs(az); hi = mix(.3, .5, sstep(1.3, 2.4, a))
        h = np.minimum(h, np.minimum((hi - el) * .1, (a - 1.25) * .08))
    return h


RECEDE = {'sidepart': .1, 'rumpled': .1, 'damp': .1, 'slicked': .25, 'thinning': .8}
if os.environ.get('COIF'):
    for _n, _e in (x.split('=', 1) for x in os.environ['COIF'].split(';')): STYLES[_n] = (lambda c, e=_e: eval(e), .5)
