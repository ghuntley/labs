"""Hair grown as strands.
A style is a set of fields over the scalp: where hair grows, how thick it lies, which way it is combed and how long it is.
Locks are traced through those fields. They are stored as guides for close-ups, where js/cast/strands.js grows single hairs
about them; baked by the thousand into the texture of a shell that carries a soft hairline; and laid over that shell as cards
for every other distance. Works in the head space of coif.py."""
import functools, zlib
import numpy as np, cv2
from numba import njit, prange
from scipy import ndimage
from scipy.spatial import cKDTree
from common import *
from rig import *
from cloth import gtris
import coif
from coif import G_, TAU, PI

# ------------------------------------------------------------------ a grid over the scalp
POLE = norm([0, 1, -.3]); FWD = norm(np.array([0, 0, 1.]) - POLE * POLE[2]); SIDE = np.cross(POLE, FWD)
NA, NB, AMAX = 120, 240, 2.3


def sph(P):
    d = norm(P); return np.arccos(np.clip(d @ POLE, -1, 1)), np.arctan2(d @ SIDE, d @ FWD)


def unsph(a, b):
    a = np.asarray(a)[..., None]; b = np.asarray(b)[..., None]
    return np.cos(a) * POLE + np.sin(a) * (np.cos(b) * FWD + np.sin(b) * SIDE)


GA, GB = np.meshgrid(np.linspace(0, AMAX, NA), np.arange(NB) / NB * TAU, indexing='ij'); GD = unsph(GA, GB)


def look(G, P):
    a, b = sph(P); i = np.minimum(np.ravel(a) / AMAX, 1) * (NA - 1); j = (np.ravel(b) % TAU) / TAU * NB
    one = lambda g: ndimage.map_coordinates(g, [i, j], order=1, mode='grid-wrap').reshape(np.shape(a))
    return one(G) if G.ndim == 2 else np.stack([one(G[..., k]) for k in range(G.shape[-1])], -1)


def gblur(G, s):
    if G.ndim == 3: return np.stack([gblur(G[..., k], s) for k in range(G.shape[-1])], -1)
    return ndimage.gaussian_filter(G, s, mode=('nearest', 'wrap'))


def gnorm_(G):
    da = np.gradient(G, axis=0); db = (np.roll(G, -1, 1) - np.roll(G, 1, 1)) / 2
    N = norm(np.cross(da, db)); N = np.where(((N * GD).sum(-1) < 0)[..., None], -N, N); N[0] = POLE; return N


def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def g3(P, c, r): return np.exp(-(((P - np.asarray(c)) / np.asarray(r)) ** 2).sum(-1))
def az(P): return np.abs(np.arctan2(P[..., 0], P[..., 2]))
def top(P, a=.035, b=.085): return sstep(a, b, P[..., 1])
def front(P, a=-.02, b=.08): return sstep(a, b, P[..., 2])
def ramp(e, d=.02): return sstep(-.002, d, e) ** .8
def one(x): return np.ones_like(x)


def even(P, n):
    """Resamples paths (m, k, c) to n points evenly spaced."""
    L = np.concatenate([np.zeros((len(P), 1)), np.cumsum(np.linalg.norm(np.diff(P[..., :3], axis=1), axis=-1), 1)], 1)
    u = np.linspace(0, 1, n)[None] * L[:, -1:]; k = P.shape[1]
    i = np.clip((L[:, None, :] <= u[..., None]).sum(-1) - 1, 0, k - 2)
    r = np.arange(len(P))[:, None]; l0, l1 = L[r, i], L[r, i + 1]; f = np.clip((u - l0) / np.maximum(l1 - l0, 1e-9), 0, 1)[..., None]
    return P[r, i] * (1 - f) + P[r, i + 1] * f


def plen(P): return np.linalg.norm(np.diff(P, axis=1), axis=-1).sum(1)


# Height of the hairline above the eyes, by azimuth: forehead, temple, sideburn, over the ear, nape.
HA = np.array([0, .3, .55, .7, .8, .9, .98, 1.05, 1.12, 1.18, 1.24, 1.3, 1.38, 1.43, 1.5, 1.6, 1.75, 1.88, 2.0, 2.15, 2.4, 2.8, 3.15])
HY = np.array([.061, .062, .063, .060, .055, .047, .038, .030, .024, .016, .004, -.006, -.007, .004, .010, .012, .011, .004, -.010, -.028, -.045, -.057, -.060])


def hairline(front=0., recede=0., nape=0., burn=0., temple=0., peak=0., soft=0., ear=0.):
    """Offsets in metres; positive values raise the line. Returns P -> metres inside."""
    A2 = np.linspace(0, 3.15, 320); w = lambda *v: np.interp(A2, v[0], v[1]); Y = np.interp(A2, HA, HY)
    if soft: Y = mix(Y, w([0, .5, .8, 1., 1.1, 1.2, 1.32, 1.45, 1.6, 1.85, 2.05, 2.4, 3.15], [.06, .06, .054, .038, .026, .014, .004, .008, .011, .004, -.016, -.044, -.058]), soft)
    Y = Y + front * w([0, .9, 1.15], [1, .8, 0])
    Y = Y + recede * w([0, .25, .62, .9, 1.08], [.25, .5, 1., .8, 0])
    Y = Y - peak * w([0, .25], [1, 0])
    Y = Y + temple * w([.95, 1.12, 1.28], [0, 1, 0])
    Y = Y + burn * w([1.25, 1.3, 1.38, 1.43], [0, 1, 1, 0])
    Y = Y + ear * w([1.4, 1.5, 1.8, 1.95], [0, 1, 1, 0])
    Y = Y + nape * w([1.95, 2.4], [0, 1])
    Y = ndimage.gaussian_filter1d(Y, 5., mode='nearest')
    return lambda P: P[..., 1] - np.interp(az(P), A2, Y)


def comb(topf, side=(-.8, -.6), backf=None, a=.03, b=.075, whorl=None, wk=.35):
    """Flow over the head: topf(x, y, z) on top, (down, back) on the sides, down behind."""
    def flow(P):
        x, y, z = P.T
        s = V3(x * 3, side[0] * one(x), side[1] * one(x))
        bk = backf(x, y, z) if backf else V3(x * 4, -one(x), -.3 * one(x))
        d = mix(norm(s), norm(bk), sstep(1.7, 2.4, az(P))[:, None])
        d = norm(mix(d, norm(topf(x, y, z)), top(P, a, b)[:, None]))
        if whorl is not None:
            r = P - np.asarray(whorl); k = wk * np.exp(-(np.linalg.norm(r, axis=1) / .03) ** 2)[:, None]
            d = mix(d, norm(r + np.cross(norm(P), r) * .4 + 1e-9), k)
        return d
    return flow


def sdf(P, F):
    p = P.reshape(-1, 3); f = F.ravel(); ins = f > 0
    if ins.all() or not ins.any(): return F
    d1 = cKDTree(p[~ins]).query(p[ins])[0]; d0 = cKDTree(p[ins]).query(p[~ins])[0]
    out = np.zeros(len(p)); out[ins] = d1; out[~ins] = -d0
    near = np.abs(out) < .004; out[near] = np.clip(f[near], -.004, .004)
    return gblur(out.reshape(NA, NB), .8)


# ------------------------------------------------------------------ baking
@njit(cache=True)
def _splat(paths, val, rnd, dep, wid, alpha, img, acc):
    H, W = acc.shape
    for s in range(paths.shape[0]):
        L = paths.shape[1]; w = wid[s]
        for i in range(L - 1):
            x0, y0 = paths[s, i, 0], paths[s, i, 1]; x1, y1 = paths[s, i + 1, 0], paths[s, i + 1, 1]
            seg = np.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2)
            if seg > 80: continue
            steps = int(seg / .8) + 1
            for k in range(steps):
                f = k / steps; x = x0 + (x1 - x0) * f; y = y0 + (y1 - y0) * f; t = (i + f) / (L - 1)
                ww = w * (1. - .55 * t * t); v = val[s, 0] + (val[s, 1] - val[s, 0]) * t
                al = alpha[s] * (1. - .6 * t * t * t) * min(1., .3 + t * 8)
                R = int(ww + 1.); cx = int(x); cy = int(y)
                for yy in range(max(cy - R, 0), min(cy + R + 1, H)):
                    for xx in range(max(cx - R, 0), min(cx + R + 1, W)):
                        c = ww + .5 - np.sqrt((xx + .5 - x) ** 2 + (yy + .5 - y) ** 2)
                        if c <= 0: continue
                        c = min(c, 1.) * al * .7
                        prev = acc[yy, xx]; m = c if prev > .05 else 1.
                        img[yy, xx, 0] += (v - img[yy, xx, 0]) * m
                        img[yy, xx, 1] += (rnd[s] - img[yy, xx, 1]) * m
                        img[yy, xx, 2] += (dep[s] * (1. - .25 * t) - img[yy, xx, 2]) * m
                        acc[yy, xx] = prev + (1 - prev) * c


@njit(cache=True, parallel=True)
def _occ(P, N, vol, lo, cell, dirs, reach, k):
    out = np.zeros(P.shape[0]); n = vol.shape
    for i in prange(P.shape[0]):
        tot = 0.; got = 0.
        for d in range(dirs.shape[0]):
            c = N[i, 0] * dirs[d, 0] + N[i, 1] * dirs[d, 1] + N[i, 2] * dirs[d, 2]
            if c <= .1: continue
            acc = 0.; s = cell
            while s < reach:
                x = int((P[i, 0] + dirs[d, 0] * s - lo[0]) / cell); y = int((P[i, 1] + dirs[d, 1] * s - lo[1]) / cell); z = int((P[i, 2] + dirs[d, 2] * s - lo[2]) / cell)
                if x < 0 or y < 0 or z < 0 or x >= n[0] or y >= n[1] or z >= n[2]: break
                acc += vol[x, y, z]; s += cell
            tot += c; got += c * np.exp(-acc * k)
        out[i] = got / max(tot, 1e-6)
    return out


def occlusion(P, N, cell=.003, reach=.03, k=1., solid=None):
    """How open each point of the guides is to the light, through the hair about it."""
    from raster import sphere_dirs
    Q = even(P, 24).reshape(-1, 3); lo = Q.min(0) - .01; hi = Q.max(0) + .01; n = np.ceil((hi - lo) / cell).astype(int)
    vol = np.zeros(n); np.add.at(vol, tuple(((Q - lo) / cell).astype(int).T), 1.)
    vol = ndimage.gaussian_filter(vol, .7); vol /= np.percentile(vol[vol > .05], 80) + 1e-6
    if solid is not None:
        g = np.stack(np.meshgrid(*[lo[i] + (np.arange(n[i]) + .5) * cell for i in range(3)], indexing='ij'), -1); vol = vol + solid(g) * 4
    return _occ(P.reshape(-1, 3), N.reshape(-1, 3), vol, lo, cell, np.asarray(sphere_dirs(48), float), reach, .35 * k).reshape(P.shape[:2])


class Proj:
    def __init__(s, a, b, n):
        x, y = a * np.sin(b), -a * np.cos(b)
        s.cx, s.cy = (x.min() + x.max()) / 2, (y.min() + y.max()) / 2; s.s = (n - 16) / max(np.ptp(x), np.ptp(y)); s.n = n

    def px(s, a, b, k=1): return ((a * np.sin(b) - s.cx) * s.s + s.n / 2) * k, ((-a * np.cos(b) - s.cy) * s.s + s.n / 2) * k

    def sph(s, x, y, k=1):
        X = (x / k - s.n / 2) / s.s + s.cx; Y = (y / k - s.n / 2) / s.s + s.cy; return np.hypot(X, Y), np.arctan2(X, -Y)


# ------------------------------------------------------------------ the groom
DEFAULTS = dict(clumps=420, per=5, clump=.5, jit=.06, cjit=1.5, wave=0., wf=70., over=.006, ragged=.008, fade=.008, solid=.016, wobble=.004,
                rise=.3, fall=.4, deep=.5, shell=.6, w=.006, th=.0016, tex=1024, baked=24000, contrast=1., relief=.3, taper=1.,
                cards=260, cardw=.02, cardlift=.0012, cardmask=None, cardin=.01, tiles=(0, 1, 2), fly=40, flyh=.005, density=None,
                K=10, count=12000, width=.0002, frizz=1., gather=.5, curl=0., curlf=90., arch=0., hang=None, shade=None, gloss=1.,
                stiff=.4, fine=300, smooth=3., fsmooth=2., tone=1., var=.15, seed=1, sway=0., root=.3, body=0., lockw=.008, occ=1., cardfree=.3)


class Groom:
    def __init__(s, fr, line, thick, flow, length, **o):
        s.o = o = {**DEFAULTS, **o}; s.c = coif.Coif(fr, o['seed']); s.rng = np.random.default_rng(o['seed']); s.fr = fr; s.K = o['K']
        s.R = s.c.rad(GD); s.P0 = GD * s.R[..., None]; s.N0 = gnorm_(s.P0); p = s.P0.reshape(-1, 3)
        E = sdf(s.P0, np.asarray(line(p)).reshape(NA, NB)); s.E0 = E
        s.E = E + noise3(s.P0 * 60, o['seed']) * o['wobble'] * .5 + noise3(s.P0 * 160, o['seed'] + 5) * o['wobble'] * .2
        e = E.ravel()
        s.TH = np.maximum(gblur(np.broadcast_to(thick(p, e), e.shape).reshape(NA, NB), o['smooth']), 0)
        F = flow(p).reshape(NA, NB, 3); F = F - s.N0 * (F * s.N0).sum(-1, keepdims=True); s.F = norm(gblur(F, o['fsmooth']) + 1e-9)
        FS = o['shade'](p).reshape(NA, NB, 3) if o['shade'] else s.F; s.FS = norm(gblur(FS, 8.) + 1e-9)
        s.L = np.broadcast_to(length(p, e) if callable(length) else length, e.shape).reshape(NA, NB).astype(float)
        ov = o['over'](p) if callable(o['over']) else o['over']; s.OV = np.broadcast_to(ov, e.shape).reshape(NA, NB).astype(float)
        s.DN = np.broadcast_to(o['density'](p, e), e.shape).reshape(NA, NB).astype(float) if o['density'] else np.ones((NA, NB))
        s.RV = s.R + .0018 + s.TH * o['shell']
        s.NV = norm(gblur(gnorm_(GD * (s.R + s.TH)[..., None]), 6.) + GD * .5)
        use = (E + s.OV + .012 > 0) & (s.DN > .02); s.amax = min(AMAX, GA[use].max() + .05)
        s.proj = Proj(GA[use], GB[use], o['tex'])
        s.P, s.S, s.C, s.Nn = [], [], [], []

    def surf(s, P, h=0.):
        d = norm(P); return d * (look(s.R, d) + h)[..., None]

    def roots(s, n, lo=0., hi=1., weight=None, fade=None):
        fade = s.o['fade'] if fade is None else fade; out, got = [], 0
        for _ in range(50):
            m = max(n * 3, 2000); a = np.arccos(1 - s.rng.random(m) * (1 - np.cos(s.amax))); d = unsph(a, s.rng.random(m) * TAU)
            e = look(s.E, d); w = sstep(lo - fade * .5, lo + fade, e) * (e < hi) * look(s.DN, d)
            P = d * look(s.R, d)[:, None]
            if weight is not None: w = w * np.clip(weight(P, e), 0, 1)
            k = s.rng.random(m) < w; out.append(P[k]); got += k.sum()
            if got >= n: break
        return np.concatenate(out)[:n]

    def trace(s, P, L, steps=16, jit=None, phase=None, bias=None, stop=True, rag=None, wave=None):
        """Paths over the scalp along the combing."""
        o, r = s.o, s.rng; n = len(P); jit = o['jit'] if jit is None else jit; wave = o['wave'] if wave is None else wave
        ph = r.random(n) * TAU if phase is None else phase; off = r.normal(0, jit, n) if jit else np.zeros(n)
        rag = (r.random(n) ** 1.5 if rag is None else rag) * o['ragged']
        out = np.zeros((n, steps + 1, 3)); p = s.surf(P); out[:, 0] = p; alive = np.ones(n, bool); ds = L / steps
        d = norm(look(s.F, p))
        for i in range(steps):
            N = norm(p); f = look(s.F, p)
            if bias is not None: f = f + bias
            f = norm(f - N * (f * N).sum(1, keepdims=True) + 1e-9); sd = np.cross(N, f)
            a = off + (wave * np.sin(ph + i * ds * o['wf']) if wave else 0)
            g = f * np.cos(a)[:, None] + sd * np.sin(a)[:, None]
            d = g if i == 0 else norm(d * o['stiff'] + g * (1 - o['stiff']))
            q = s.surf(p + d * ds[:, None])
            if stop and i > 1:
                eq = look(s.E, q); alive &= ~((eq + look(s.OV, q) < rag) & (eq < look(s.E, p)))
            p = np.where(alive[:, None], q, p); out[:, i + 1] = p
        return out

    def raise_(s, T, dep, rise=None, fall=None, arch=None):
        """Lifts paths off the scalp into the volume. dep 0..1 per path."""
        o = s.o; rise = o['rise'] if rise is None else rise; fall = o['fall'] if fall is None else fall; arch = o['arch'] if arch is None else arch
        n, k = T.shape[:2]; t = np.linspace(0, 1, k)[None]; th = look(s.TH, T)
        up = 1 - (1 - np.minimum(t / rise, 1)) ** 2
        prof = (o['root'] + (1 - o['root']) * up) * (1 - fall * sstep(.5, 1, t))
        h = .001 + th * dep[:, None] * prof + arch * np.sin(PI * t) * dep[:, None]
        if o['hang'] is not None:   # hair past the line comes to rest near the skin
            e = look(s.E, T); h = mix(h, np.minimum(h, o['hang'] + .004 * dep[:, None]), sstep(.004, -.012, e))
        return norm(T) * (look(s.R, T) + h)[..., None], h

    def add(s, P, S, cid=None, N=None):
        """Guides: paths (n, K, 3); S rows of half width, half thickness, share of strands, kind (0 lock, 1 fine, 2 flyaway)."""
        s.P.append(P); s.S.append(np.broadcast_to(np.asarray(S, float), (len(P), 4)).copy())
        s.C.append(np.broadcast_to(-1 if cid is None else cid, (len(P),)).copy()); s.Nn.append(norm(look(s.NV, P)) if N is None else N)

    def grow(s):
        o, r = s.o, s.rng; nc = o['clumps']; st = 16
        C = s.roots(nc, fade=.003); nc = len(C)
        CL = look(s.L, C) * r.uniform(1 - o['var'], 1 + o['var'], nc); cph = r.random(nc) * TAU; cb = r.normal(0, o['jit'] * o['cjit'], (nc, 3))
        crag = r.random(nc) ** 1.5; cdep = r.random(nc); cval = r.normal(0, .06, nc); crnd = r.random(nc)
        CT = s.trace(C, CL, st, 0., cph, cb, rag=crag)
        s.cl = dict(C=C, L=CL, ph=cph, b=cb, rag=crag, dep=cdep, val=cval, rnd=crnd, T=CT)
        tree = cKDTree(C); t = np.linspace(0, 1, st + 1)[None, :, None]

        def members(n, extra=0):
            P = s.roots(n); ne = 0
            if extra: Pe = s.roots(extra, -o['fade'] * .6, .02, fade=o['fade'] * 1.6); ne = len(Pe); P = np.concatenate([P, Pe])
            n = len(P); edge = np.arange(n) >= n - ne; e0 = look(s.E, P); _, ci = tree.query(P)
            L = mix(look(s.L, P) * r.uniform(.8, 1.15, n), CL[ci] * r.uniform(.85, 1.08, n), .6)
            L = np.where(edge, np.minimum(L, .014) * r.uniform(.4, 1.1, n), L)
            low = sstep(.02, -.03, P[:, 1]) * o['taper']; L = L * mix(1., .4 + .6 * sstep(0, .04, e0), low)
            T = s.trace(P, L, st, o['jit'] * .6, cph[ci] + r.normal(0, .3, n), cb[ci], rag=np.clip(crag[ci] + r.normal(0, .1, n), 0, 1))
            c = o['clump'] * r.uniform(.6, 1.25, (n, 1, 1)) * (sstep(0, .02, e0) * ~edge)[:, None, None]
            # locks of unlike length are not drawn together
            c = c * sstep(.5, .8, np.minimum(L, CL[ci]) / np.maximum(L, CL[ci]))[:, None, None]
            G = CT[ci]; tgt = G + (T - T[:, :1] - (G - G[:, :1])) * .3 + (T[:, :1] - G[:, :1]) * .2
            T = s.surf(mix(T, tgt, np.clip(c * t ** 1.3, 0, .95)))
            dep = np.clip(cdep[ci] * .7 + r.random(n) * .3, 0, 1)
            return P, T, ci, dep, e0, edge, low

        s.members = members
        P, T, ci, dep, e0, _, low = members(nc * o['per'])
        rel = (1 - o['deep']) + o['deep'] * dep
        Q, h = s.raise_(T, rel)
        Nn = norm(look(s.NV, Q))
        if o['curl']:
            u = (np.linspace(0, 1, st + 1)[None] * plen(T)[:, None]) * o['curlf'] + cph[ci][:, None] + r.normal(0, .4, (len(P), 1))
            N = norm(Q); sd = norm(np.cross(np.gradient(Q, axis=1), N) + 1e-9); amp = (o['curl'] * sstep(0, .3, t[..., 0]) * sstep(.02, .05, plen(T))[:, None])[..., None]
            Q = Q + amp * (sd * np.sin(u)[..., None] + N * np.cos(u)[..., None] * .6)
        if o['body']:
            # each lock has a rounded back: its flanks lie lower and face outward
            Q0, _ = s.raise_(CT, (1 - o['deep']) + o['deep'] * cdep); G0 = Q0[ci]
            N = norm(Q); sd = norm(np.cross(np.gradient(G0, axis=1), N) + 1e-9)
            off = np.clip(((Q - G0) * sd).sum(-1) / o['lockw'], -1.2, 1.2)[..., None]; k = (sstep(0, .3, t[..., 0]) * sstep(.015, .04, plen(T))[:, None])[..., None]
            Q = Q - N * off ** 2 * o['body'] * k; Nn = norm(Nn + sd * off * .7 * k)
        # most of each guide lies over the shell that fills in beneath
        d = norm(Q); rr = np.linalg.norm(Q, axis=-1); tt = t[..., 0]
        over_ = look(s.RV, d) + (.0006 + .0018 * dep[:, None]) * sstep(0, .3, tt) * (1 - .5 * sstep(.7, 1, tt)) - .001 * (1 - sstep(0, .25, tt))
        Q = d * np.maximum(np.maximum(rr, over_), look(s.R, d) + .0008)[..., None]
        ok = plen(Q) > .006; Q, Nn, ci, e0, low, dep = Q[ok], Nn[ok], ci[ok], e0[ok], low[ok], dep[ok]
        X = even(np.concatenate([Q, Nn], -1), s.K); Q, Nn = X[..., :3], norm(X[..., 3:]); n = len(Q); L = plen(Q)
        dens = (.2 + .8 * sstep(-.002, .018, e0)) * (1 - .6 * low * (1 - sstep(0, .03, e0)))
        w = o['w'] * r.uniform(.8, 1.2, n) * np.clip(L / .04, .6, 1.2)
        s.add(Q, np.stack([w, np.full(n, o['th']), dens, np.zeros(n)], 1), ci, Nn)
        if o['fine']:
            Pe = s.roots(o['fine'], -o['fade'] * .7, .012, fade=o['fade'] * 1.4); m = len(Pe)
            Te = s.trace(Pe, r.uniform(.007, .018, m), 6, .2)
            Qe, _ = s.raise_(Te, r.uniform(.15, .6, m), .4, .5, 0.); ok = plen(Qe) > .004; Qe = even(Qe[ok], s.K)
            s.add(Qe, [.004, .0006, .25, 1])
        if o['fly']:
            Pf = s.roots(o['fly'], .012, weight=o['cardmask']); m = len(Pf)
            Tf = s.trace(Pf, look(s.L, Pf) * r.uniform(.6, 1.1, m), 10, .25)
            Qf, _ = s.raise_(Tf, np.ones(m), .3, .1, 0.); u = np.linspace(0, 1, 11)[None, :, None]
            Qf = even(Qf + norm(Qf) * r.uniform(.3, 1., (m, 1, 1)) * o['flyh'] * np.sin(u * PI * .8), s.K)
            s.add(Qf, [.002, .001, .1, 2])
        return s

    def guides(s):
        if hasattr(s, '_g'): return s._g
        P = np.concatenate(s.P); N = np.concatenate(s.Nn); S = np.concatenate(s.S); C = np.concatenate(s.C)
        solid = lambda g: (np.linalg.norm(g, axis=-1) < look(s.R, g) - .001).astype(float)
        A = occlusion(P, N, k=s.o.get('occ', 1.), solid=solid)
        A = ndimage.gaussian_filter1d(A, .8, axis=1, mode='nearest')
        A = np.clip(.15 + .95 * A / max(np.percentile(A, 92), .2), 0, 1)
        A[S[:, 3] == 2] = 1; A[S[:, 3] == 1] = np.maximum(A[S[:, 3] == 1], .6)
        s._g = (P, N, A, S, C); return s._g

    # ---- the shell
    def bake(s):
        o, r, cl = s.o, s.rng, s.cl; n = o['tex']; S2 = 2; M = n * S2; k = n / 1024
        ns = int(o['baked'] * k ** 1.5)
        P, T, ci, dep, e0, edge, low = s.members(ns, ns // 2); dep = np.where(edge, dep * .4, dep); order = np.argsort(dep)
        a, b = sph(T); x, y = s.proj.px(a, b, S2); paths = np.stack([x, y], -1)
        v = (cl['val'][ci] + r.normal(0, .07, len(P))) * o['contrast']; sh = .84 + .26 * dep
        val = np.stack([(.45 + v) * sh, (.55 + v) * sh], 1)
        rnd = np.clip(cl['rnd'][ci] * .6 + r.random(len(P)) * .4, 0, 1)
        wid = .65 * S2 * r.uniform(.7, 1.3, len(P)) * np.where(edge, .7, 1.)
        al = np.where(edge, .35, .8) * (.4 + .6 * sstep(-o['fade'], o['fade'], e0)) * (1 - .7 * low * (1 - sstep(0, .03, e0)))
        img = np.zeros((M, M, 3)); img[...] = (.4, .5, .3); acc = np.zeros((M, M))
        _splat(paths[order], val[order], rnd[order], dep[order], wid[order], al[order], img, acc)
        yy, xx = np.mgrid[0:M, 0:M] + .5; A, B = s.proj.sph(xx, yy, S2); d = unsph(np.minimum(A, AMAX), B)
        E = look(s.E, d); PP = d * look(s.R, d)[..., None]
        lowE = sstep(.035, -.01, PP[..., 1]) * o['taper']
        lo_, hi_ = -o['fade'] * .7, o['solid'] * (1 + .7 * lowE)
        strands = np.clip(acc * 1.15, 0, 1)
        fine = ndimage.gaussian_filter(strands, .7 * S2 * k); fine = np.tanh((fine - ndimage.gaussian_filter(fine, 5 * S2 * k)) * 3.) * .0035
        rp = sstep(0, 1, (E + fine * (1 - .5 * lowE) - lo_) / (hi_ - lo_))
        cov = rp * (1 - (1 - rp) * .35 * (1 - strands))
        cov = mix(cov, ndimage.gaussian_filter(cov, 1.2 * S2 * k), .5 * (1 - sstep(.85, 1., rp)))
        dn = look(s.DN, d); cov = cov * np.clip(dn * 1.15 + (fine / .0035) * .25 * (dn < .95) * (dn > .05), 0, 1)
        dp = img[..., 2]; rel = ndimage.gaussian_filter(dp, 4 * S2 * k) - ndimage.gaussian_filter(dp, 18 * S2 * k)
        img[..., 0] = img[..., 0] * (1 + o['relief'] * 2.2 * rel) * (.85 + .15 * sstep(0, .02, E))
        cov = cov * sstep(s.amax, s.amax - .05, A)
        out = cv2.resize(np.dstack([img, cov]).astype(np.float32), (n, n), interpolation=cv2.INTER_AREA).astype(float)
        known = out[..., 3] > .15
        for c in range(3): out[..., c] = fill(out[..., c], known)
        out[..., 0] = out[..., 0] / np.median(out[out[..., 3] > .8, 0]) * .5
        out[..., 1] = .5 + (out[..., 1] - .5) * .8
        s.tex = np.clip(out, 0, 1); return s.tex

    def uv(s, P):
        n = s.o['tex']; x, y = s.proj.px(*sph(P)); return np.stack([x / n, y / (n * 1.5)], -1)

    def shell(s, M, na=22, nb=56):
        o = s.o; n = o['tex']; bs = np.arange(nb + 1) / nb * TAU; probe = np.linspace(.2, s.amax, 120); ext = np.zeros(nb)
        for i in range(nb):
            best = .4
            for db in np.linspace(-1, 1, 5) * PI / nb:
                x, y = s.proj.px(probe, bs[i] + db); c = s.tex[np.clip(y.astype(int), 0, n - 1), np.clip(x.astype(int), 0, n - 1), 3]
                hit = np.where(c > .06)[0]
                if len(hit): best = max(best, probe[hit[-1]])
            ext[i] = best + .06
        ext = np.minimum(ndimage.gaussian_filter1d(ndimage.maximum_filter1d(ext, 5, mode='wrap'), 1.5, mode='wrap'), s.amax); ext = np.r_[ext, ext[0]]
        t = np.linspace(0, 1, na + 1)[:, None] ** .9; d = unsph(t * ext[None], np.broadcast_to(bs, (na + 1, nb + 1)))
        e = look(s.E, d)
        G = d * (look(s.RV, d) - .0025 * sstep(.93, 1., t))[..., None]
        N = norm(look(s.NV, d)); T = norm(look(s.FS, d))
        # the hair over the shell shades it
        P, _, A, S, _ = s.guides(); m = S[:, 3] == 0
        dist, idx = cKDTree(P[m].reshape(-1, 3)).query(G.reshape(-1, 3), k=12)
        ao = A[m].ravel()[idx].mean(1).reshape(G.shape[:2]); ao = ndimage.gaussian_filter(ao, 1., mode=('nearest', 'wrap'))
        M.add(G, N, s.uv(d), np.clip(.6 + .3 * ao, 0, 1), 1., T, lo=2)


# ------------------------------------------------------------------ cards
@functools.lru_cache(None)
def strip(n=1024):
    """Eight tiles of locks, strands running down: 0-2 dense, 3-4 middling, 5-6 fine, 7 a gathered lock."""
    def make():
        r = np.random.default_rng(21); H = n // 2; w = n // 8; out = np.zeros((H, n, 4), np.float32); k = n / 1024
        kinds = [(150, 4, .45, (0, .25), (.65, 1.), .5, .06), (140, 3, .5, (0, .25), (.68, 1.), .6, .07), (160, 5, .45, (0, .25), (.62, 1.), .45, .06),
                 (100, 4, .5, (0, .25), (.6, 1.), .45, .1), (90, 3, .55, (0, .25), (.6, 1.), .5, .12),
                 (50, 4, .6, (0, .2), (.55, 1.), .3, .18), (20, 3, .7, (0, .2), (.5, 1.), .2, .3), (240, 3, .55, (0, .2), (.8, 1.), .7, .08)]
        for i, (c, cl, sp, ro, ti, ga, wa) in enumerate(kinds):
            col, g, acc = coif._strands(r, H, w, int(c * k), cl, sp, ro, ti, ga, wa, False, .9 * k)
            u = np.abs(np.linspace(-1, 1, w))[None]; v = np.linspace(0, 1, H)[:, None]
            acc = np.clip(acc * 1.1, 0, 1) * sstep(1., .7, u) * (.25 + .75 * sstep(0, .3 if i < 7 else .15, v))
            known = acc > .25; col = fill(col, known); g = fill(g, known); col = col / np.median(col[known]) * .5
            fine = col - ndimage.gaussian_filter(col, 3)
            out[:, i * w:(i + 1) * w] = np.dstack([np.clip(col, .15, 1), .5 + (g - .5) * .8, np.clip(.5 + fine * 3, 0, 1), acc])
        return out
    from mesh import cached
    return cached(f'gstrip4_{n}', make)


def tile(k, u, v): return np.stack(np.broadcast_arrays((k + .04 + u * .92) / 8, (1 + .5 * (.006 + v * .988)) / 1.5), -1)


class Cards:
    def __init__(s): s.V, s.N, s.T, s.UV, s.A, s.O, s.I, s.L, s.n = [], [], [], [], [], [], [], [], 0

    def add(s, G, N, uv, A, op=1., T=None, lo=0, keep=None):
        R, C = G.shape[:2]; tri = gtris(R, C, keep)
        if not len(tri): return
        g = G.reshape(-1, 3); nn = N.reshape(-1, 3)
        flip = (np.cross(g[tri[:, 1]] - g[tri[:, 0]], g[tri[:, 2]] - g[tri[:, 0]]) * nn[tri[:, 0]]).sum() < 0
        if flip: tri = tri[:, ::-1]
        T = norm(np.gradient(G, axis=0) + 1e-9) if T is None else T
        bc = lambda x: np.broadcast_to(x, (R, C)).ravel()
        s.V.append(g); s.N.append(nn); s.T.append(T.reshape(-1, 3)); s.UV.append(uv.reshape(-1, 2)); s.A.append(bc(A)); s.O.append(bc(op)); s.I.append(tri + s.n)
        if lo == 1: s.L.append(tri + s.n)
        elif lo == 2:
            ri = np.unique(np.r_[np.arange(0, R, 2), R - 1]); ci = np.unique(np.r_[np.arange(0, C, 2), C - 1])
            lt = (ri[:, None] * C + ci[None]).ravel()[gtris(len(ri), len(ci))]; s.L.append((lt[:, ::-1] if flip else lt) + s.n)
        s.n += R * C

    def count(s): return sum(len(i) for i in s.I)

    def card(s, p, nn, w, k, a, r, twist=0., taper=.45, op=1., lo=0, v=(0, 1), T=None):
        t = np.linspace(0, 1, len(p)); d = norm(np.gradient(p, axis=0) + 1e-9); sd = norm(np.cross(d, nn) + 1e-9); sd = norm(sd + nn * twist)
        w = w * (.75 + .25 * sstep(0, .3, t)) * (1 - taper * t ** 1.5); c = np.array([-.5, .5])[None, :, None]
        G = p[:, None] + sd[:, None] * c * w[:, None, None]
        u = np.array([0., 1.]) if r.random() < .5 else np.array([1., 0.])
        s.add(G, np.broadcast_to(norm(nn[:, None] + sd[:, None] * c * .2), G.shape), tile(k, u[None], (v[0] + (v[1] - v[0]) * t)[:, None]), np.broadcast_to(np.asarray(a)[..., None] if np.ndim(a) else a, G.shape[:2]), op, None if T is None else np.broadcast_to(T[:, None], G.shape), lo=lo)


def cards(g, M):
    o, r = g.o, g.rng; P, N, A, S, C = g.guides()
    e0 = look(g.E, P[:, 0]); e1 = look(g.E, P[:, -1]); ok = (S[:, 3] == 0) & (e0 > o['cardin']) & (plen(P) > .015) & (e1 > .002)
    if o['cardmask']: ok &= r.random(len(P)) < o['cardmask'](P[:, 0], e0)
    # one card for each of the outer locks
    idx = np.where(ok)[0]; idx = idx[np.argsort(-A[idx].mean(1))]; _, first = np.unique(C[idx], return_index=True); idx = idx[first]
    if len(idx) > o['cards']: idx = r.choice(idx, o['cards'], replace=False)
    idx = idx[np.argsort(A[idx].mean(1))]
    for n_, i in enumerate(idx):
        L = plen(P[i:i + 1])[0]; seg = int(np.clip(L / .012, 4, 8)); X = even(np.concatenate([P[i], N[i], A[i][:, None]], 1)[None], seg)[0]
        p, nn, a = X[:, :3], norm(X[:, 3:6]), X[:, 6]; t = np.linspace(0, 1, seg)
        # cards keep above the shell
        d = norm(p); rr = np.linalg.norm(p, axis=1); base = look(g.RV, d); need = base + o['cardlift'] * r.uniform(.5, 1.5) * np.sin(PI * np.minimum(t * .8 + .1, 1)) - .0015 * (1 - sstep(0, .3, t))
        hang = sstep(.004, -.006, look(g.E, d)); p = d * mix(np.maximum(mix(need, rr, o['cardfree']), need), rr, hang)[:, None]; nn = norm(mix(norm(look(g.NV, d)), nn, .15))
        T = norm(mix(norm(look(g.FS, d)), norm(np.gradient(p, axis=0)), .15 + .85 * hang[:, None]))
        g_w = o['cardw'] * r.uniform(.7, 1.3) * np.clip(L / .05, .7, 1.2)
        M.card(p, nn, g_w, int(r.choice(o['tiles'])), np.clip((.6 + .35 * a) * r.uniform(.96, 1.04), 0, 1), r, r.normal(0, .06), lo=1 if n_ % 4 == 0 else 0, T=T)
    fl = np.where(S[:, 3] == 2)[0]
    for i in fl[::6]: M.card(P[i][::2] if g.K > 6 else P[i], N[i][::2] if g.K > 6 else N[i], .012, 6, 1., r, r.normal(0, .4), .3)


def weights(Q, sway):
    W = np.zeros((len(Q), NB_)); k = sstep(-.03, -.16, Q[:, 1]) * sway
    side = sstep(.02, .07, np.abs(Q[:, 0])) * sstep(-.08, 0, Q[:, 2])
    W[:, BI['hairB']] = k * (1 - side); W[:, BI['hairL']] = k * side * (Q[:, 0] > 0); W[:, BI['hairR']] = k * side * (Q[:, 0] <= 0); W[:, BI['head']] = 1 - k
    ch = sstep(-.16, -.3, Q[:, 1]) * .6; W *= (1 - ch)[:, None]; W[:, BI['upperChest']] = ch
    return W


# ------------------------------------------------------------------ styles
STYLES = {}


def style(fn): STYLES[fn.__name__] = fn; return fn


JOHN = hairline(front=-.002, recede=.005, nape=.002, burn=.004, soft=.8, ear=-.004)


def _john(fr, vol=1., mess=1., fall=.35, **kw):
    """Dark, loosely waved hair, full on top and swept across from a loose parting, a little fallen at the front."""
    px = .03

    def thick(P, e):
        x, y, z = P.T; lump = 1 + fbm3(P * 16, 5, 2) * .1 * mess
        main = sstep(px + .005, px - .03, x); t = top(P, .02, .085)
        v = .0045 + .011 * t * (.7 + .3 * main) + .011 * g3(P, [-.012, .1, .065], [.05, .03, .045])
        v = v * (1 - .2 * sstep(-.03, -.09, z)) * (1 - .3 * G_(x, px, .007) * sstep(-.02, .04, z))
        return v * vol * lump * mix(ramp(e, .03), ramp(e + .003, .024), front(P, .02, .07)) * (.4 + .6 * sstep(-.05, .01, y))

    def topf(x, y, z):
        f = sstep(-.02, .08, z); sg = np.where(x > px, 1., -1.); k = sstep(-.05, .01, z)
        return V3(mix(x * 6 - .2, sg * (.8 + .3 * f), k), np.where(sg > 0, -.1, .15 - fall * f) * k, mix(-1., np.where(sg > 0, -.6, mix(-.5, fall, f)), k))
    flow = comb(topf, (-.75, -.7), a=.02, b=.075, whorl=[.01, .085, -.06], wk=.3)
    shade = comb(lambda x, y, z: V3(np.where(x > px, .8, -.9), .0 * x, -.4 * one(x)), (-.75, -.7), a=.02, b=.075)
    over = lambda P: .007 + .023 * fall * front(P, .05, .08) * sstep(px, px - .04, P[:, 0]) * (.5 + .5 * np.sin(P[:, 0] * 140))
    o = dict(seed=5, clumps=240, per=8, clump=.6, jit=.08 * mess, cjit=1.5, wave=.22 * mess, wf=95, curl=.0016 * mess, curlf=105,
             over=over, ragged=.01, hang=.004, arch=.002, fly=20, flyh=.003, cards=200, cardw=.022, relief=.4, contrast=1.2, frizz=1.1, gather=.55,
             body=.0035, lockw=.01, occ=1.1, smooth=4., fsmooth=3., shade=shade, cardmask=lambda P, e: .25 + .75 * top(P, .0, .06), rise=.4)
    return Groom(fr, JOHN, thick, flow, lambda P, e: .03 + .05 * top(P, .01, .07), **{**o, **kw})


@style
def tousled(fr): return _john(fr)


@style
def tousled2(fr): return _john(fr, 1.05, 1.4, .6, seed=8, fly=40, flyh=.005, frizz=1.5)


@style
def soaked(fr): return _john(fr, .5, .8, .9, seed=9, clumps=160, per=10, clump=.85, gather=.85, curl=0., fly=0, frizz=.5, gloss=1.4, tex=512, cards=120, arch=0., body=.002)


@style
def swept(fr):
    """Fine fair hair combed back and across from a high forehead."""
    line = hairline(front=.006, recede=.014, nape=.004, burn=.004, soft=.4)

    def thick(P, e):
        t = top(P, .035, .085)
        v = .003 + .006 * t + .004 * g3(P, [-.012, .1, .05], [.05, .03, .04])
        return v * (1 + .06 * fbm3(P * 16, 3, 2)) * ramp(e, .036) * (.4 + .6 * sstep(-.06, 0, P[:, 1]))

    def topf(x, y, z): return V3(-.8 + x * 3, .1 * one(x), -one(x))
    flow = comb(topf, (-.55, -1.), a=.035, b=.07)
    return Groom(fr, line, thick, flow, lambda P, e: .03 + .06 * top(P), seed=3, clumps=260, per=7, clump=.5, jit=.03, cjit=1., wave=.06, wf=60, width=.00016, gloss=.7, body=.0015, lockw=.009,
                 density=lambda P, e: 1 - .3 * top(P, .05, .09) * sstep(.03, 0, e), cards=140, cardmask=lambda P, e: .2 + .8 * top(P, .02, .07), fsmooth=5., smooth=4., rise=.6, fall=.6, fly=6, flyh=.002, frizz=.4, gather=.5, deep=.3,
                 contrast=.7, relief=.25, occ=.8, tone=.9)


def make(fr, name): return STYLES[name](fr).grow()


def build(fr, name):
    g = make(fr, name); c, o = g.c, g.o
    tex = np.concatenate([g.bake(), strip(o['tex'])], 0)
    M = Cards(); g.shell(M); ncap = M.count(); cards(g, M)
    Q, N, T, UV, A, O, I = map(np.concatenate, (M.V, M.N, M.T, M.UV, M.A, M.O, M.I))
    d = dict(v=c.w(Q), n=norm(N / c.sc), uv=np.clip(UV, 0, 1), t=I, W=weights(Q, o['sway']), attrs={'ao': A, 'op': O}, tan=norm(T * c.sc), lo=np.concatenate(M.L))
    P, N, A, S, C = g.guides(); n, K = P.shape[:2]
    j, w = top4(weights(P.reshape(-1, 3), o['sway']))
    d['groom'] = dict(meta=dict(n=n, k=K, cap=int(ncap * 3), clump=o['gather'], count=o['count'], width=o['width'], sway=o['sway'], frizz=o['frizz'], gloss=o['gloss'], tone=o['tone']),
                      p=c.w(P.reshape(-1, 3)), nrm=norm(N.reshape(-1, 3) / c.sc), a=A.ravel(), s=S, j=j, w=w)
    return d, f'{fr}_{name}', tex


def write(pk, G):
    pk.meta['groom'] = G['meta']; qpos(pk, 's.p', G['p']); pk.add('s.n', np.round(G['nrm'] * 127).T, 'i1'); pk.add('s.a', np.round(np.clip(G['a'], 0, 1) * 255), 'u1')
    S = G['s']; pk.add('s.s', np.round(np.clip(np.stack([S[:, 0] / .04, S[:, 1] / .02, S[:, 2], S[:, 3] / 4], 0), 0, 1) * 255), 'u1')
    if G['meta']['sway']: pk.add('s.j', G['j'].T, 'u1'); pk.add('s.w', G['w'].T, 'u1')


def scalp(fr, name, P):
    """Metres inside the hairline of a style, for points in frame space: paints the scalp beneath it."""
    g = _fields(fr, name); q = g.c.q(P); a, _ = sph(q)
    return np.where(a > AMAX - .02, -.1, look(g.E0, q) - .03 * (1 - look(g.DN, q)))


@functools.lru_cache(None)
def _fields(fr, name): return STYLES[name](fr)
