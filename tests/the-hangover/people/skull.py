"""Google's GNM v4 head (Apache-2.0): a statistical head with eyes, teeth and tongue, and the OpenXR set of
facial actions over the same vertices. fetch.py gnm downloads it."""
import functools, pickle
import numpy as np
from scipy.sparse.linalg import spsolve
from lib import *

DATA = f'{SRC}/gnmdata'
PKG = f'{SRC}/gnm/gnm/shape/data'
EYE_R = .0146


def cached(name, make):
    f = f'{WORK}/gnm_{name}.pkl'
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    v = make(); tmp = f'{f}.{os.getpid()}'; pickle.dump(v, open(tmp, 'wb')); os.replace(tmp, f); return v


class Model:
    def __init__(s, name):
        z = np.load(f'{DATA}/{name}.npz')
        s.V = z['template_vertex_positions'].astype(float); s.J = z['template_joint_positions'].astype(float)
        s.IB = z['vertex_identity_basis'].reshape(len(z['identity_names']), -1); s.JB = z['joint_identity_basis'].astype(float)
        s.EB = z['expression_basis'].reshape(len(z['expression_names']), -1)
        s.inames = [str(x) for x in z['identity_names']]; s.enames = [str(x) for x in z['expression_names']]
        s.W = z['skinning_weights'].T.astype(float)
        s.T = z['triangles'].astype(np.int64); s.UV = z['triangle_uvs'].astype(float)
        s.G = {str(n): g.astype(float) for n, g in zip(z['vertex_group_names'], z['vertex_groups'])}
        s.mirror = z['mirror_indices'].astype(int)
        s.n = len(s.V)
    def ident(s, c): return (np.asarray(c, np.float32) @ s.IB).reshape(-1, 3).astype(float)
    def delta(s, e): return (np.asarray(e, np.float32) @ s.EB).reshape(-1, 3).astype(float)
    def joints(s, c): return s.J + np.tensordot(np.asarray(c, float), s.JB, 1)
    def g(s, *names):
        out = np.zeros(s.n, bool)
        for n in names: out |= s.G[n] > .5
        return out
    def both(s, n): return s.g('left_' + n, 'right_' + n)
    def faces(s, m): return (s.g(m) if isinstance(m, str) else m)[s.T].all(1)
    def xr(s, spec):
        """Facial actions -> displacement. A name without a side acts on both."""
        e = np.zeros(len(s.enames))
        for k, w in spec.items():
            hit = [i for i, n in enumerate(s.enames) if n == k or n in [k + x for x in ('_l', '_r', '_lb', '_lt', '_rb', '_rt', 'b', 't')]]
            if not hit: raise KeyError(k)
            e[hit] += w
        return s.delta(e)


@functools.lru_cache(None)
def head(): return Model('gnm_head')
@functools.lru_cache(None)
def xr(): return Model('gnm_openxr_head')


EXPRS = 'surprise disgust suck compress stretch happy squint platysma blow funnel smile_wide corners_down pucker wink_l wink_r mouth_l mouth_r roll_in snarl tongue'.split()


def _decode(name, z, c):
    d = np.load(f'{PKG}/semantic_sampler/{name}_decoder_model.npz'); x = np.concatenate([z, np.repeat(np.asarray(c, float)[None], len(z), 0)], -1)
    for i, a in enumerate(d['activations']):
        x = x @ d[f'kernel_{i}'] + d[f'bias_{i}']
        if str(a) == 'relu': x = np.maximum(x, 0)
    return x


def _lat(name): return int(np.load(f'{PKG}/semantic_sampler/{name}_decoder_model.npz')['latent_dim'])


@functools.lru_cache(None)
def expression(name):
    """Displacement of a typical expression of that name."""
    def make():
        c = np.zeros(len(EXPRS)); c[EXPRS.index(name)] = 1
        return head().delta(_decode('expression', np.random.default_rng(0).normal(size=(64, _lat('expression'))), c).mean(0))
    return cached('x_' + name, make)


def mean_identity(male=1., eth=(0, 0, 1, 0)):
    """Average identity; eth weighs Middle Eastern, Asian, White and Black."""
    eth = np.asarray(eth, float) / sum(eth)
    return _decode('identity', np.random.default_rng(1).normal(size=(256, _lat('identity'))), [1 - male, male, *eth]).mean(0)


@functools.lru_cache(None)
def _lm():
    a = np.loadtxt(f'{PKG}/landmarks/head_sparse_68.txt'); return a[:, 0::2].astype(int), a[:, 1::2]
def landmarks(V):
    i, w = _lm(); return (V[i] * w[..., None]).sum(1)


# ------------------------------------------------------------------ topology
@functools.lru_cache(None)
def skinT(): H = head(); return H.T[H.faces('skin')]
@functools.lru_cache(None)
def extT(): H = head(); return H.T[H.faces('skin_exterior')]
@functools.lru_cache(None)
def adj(): return adjacency(head().n, skinT())


def loops(T):
    nxt = {}
    for a, b in border(T): nxt.setdefault(int(a), []).append(int(b))
    out = []
    while nxt:
        a = next(iter(nxt)); l = [a]
        while a in nxt:
            b = nxt[a].pop()
            if not nxt[a]: del nxt[a]
            if b == l[0]: break
            l.append(b); a = b
        out.append(np.array(l))
    return sorted(out, key=len, reverse=True)


def split_uv(T, UV):
    q = np.round(np.asarray(UV).reshape(-1, 2) * 1e5).astype(np.int64)
    u, f, inv = np.unique(np.stack([T.ravel(), q[:, 0], q[:, 1]], 1), axis=0, return_index=True, return_inverse=True)
    return u[:, 0], np.asarray(UV).reshape(-1, 2)[f].astype(float), inv.reshape(-1, 3)


def spread(target, w, hold, k=2.):
    """Carries values known at some vertices smoothly over the skin. hold pins toward zero; w >= 10 is exact."""
    A = adj(); L = (sparse.diags(np.asarray(A.sum(1)).ravel()) - A).tocsr()
    one = target.ndim == 1; t = target.reshape(len(target), -1)
    fixed = w >= 10; free = ~fixed
    M = (sparse.diags(w + hold + 1e-4) + k * L).tocsr()
    rhs = (w[:, None] * t)[free] - M[free][:, fixed] @ t[fixed]
    out = t.astype(float).copy(); out[free] = spsolve(M[free][:, free].tocsc(), rhs).reshape(-1, t.shape[1])
    return out[:, 0] if one else out


def taubin(x, it=5, mask=None):
    A = adj(); d = np.asarray(A.sum(1)).ravel(); M = sparse.diags(1 / np.maximum(d, 1)) @ A
    k = ((d > 0) * (1. if mask is None else mask))[:, None]; x = x.copy()
    for _ in range(it):
        x = x + (M @ x - x) * .5 * k; x = x + (M @ x - x) * -.53 * k
    return x


def ease(x, it, mask=None, k=.5): return relax(x, adj(), it, k if mask is None else k * mask)


def curve(P, u):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]
    return np.stack([np.interp(u, s, P[:, i]) for i in range(P.shape[1])], -1)
def height_at(P):
    o = np.argsort(P[:, 0]); return lambda x: np.interp(x, P[o, 0], P[o, 1])


def halves(lp, V, axis):
    """Splits a closed loop at its extremes along `axis` into an upper and a lower run."""
    x = axis * V[lp, 0]; i0, i1 = int(np.argmin(x)), int(np.argmax(x))
    lp = np.roll(lp, -i0); k = (i1 - i0) % len(lp)
    a, b = lp[:k + 1], np.r_[lp[k:], lp[0]][::-1]
    return (a, b) if V[a, 1].mean() > V[b, 1].mean() else (b, a)


@functools.lru_cache(None)
def margins(sg):
    """Upper and lower lid margins of one eye, inner to outer corner."""
    H = head(); c = H.J[2 if sg > 0 else 3]
    return halves(next(l for l in loops(extT()) if np.linalg.norm(H.V[l].mean(0) - c) < .03), H.V, sg)


@functools.lru_cache(None)
def mouth_loop():
    H = head(); a, b = halves(next(l for l in loops(extT()) if np.linalg.norm(H.V[l].mean(0) - [0, .232, .123]) < .02), H.V, 1)
    return (a, b) if H.G['upper_lip_region'][a].mean() > H.G['upper_lip_region'][b].mean() else (b, a)


@functools.lru_cache(None)
def lid_dist(sg, which=None):
    H = head(); u, l = margins(sg); t = np.linspace(0, 1, 120)
    P = [curve(H.V[r], t) for r, n in ((u, 'up'), (l, 'lo')) if which in (None, n)]
    return cKDTree(np.concatenate(P)).query(H.V)[0]


# ------------------------------------------------------------------ texture layout
# The skin takes the upper part of the square, stretched so that the face gets most of it. The strip below
# holds the eyes, the teeth and anything worn.
STRIP = .18
EYE_BOX = (0., 0., .18, .18); MOUTH_BOX = (.18, 0., .18, .18); TONGUE_BOX = (.36, 0., .18, .18); SOCK_BOX = (.54, 0., .14, .18); EXTRA_BOX = (.68, 0., .32, .18)


def _warp(lo, hi, gain, soft=.06, a=0., b=1.):
    t = np.linspace(a, b, 2001); d = 1 + (gain - 1) * ss(lo - soft, lo + soft, t) * (1 - ss(hi - soft, hi + soft, t))
    c = np.concatenate([[0], np.cumsum((d[1:] + d[:-1]) / 2)]); return t, c / c[-1]


@functools.lru_cache(None)
def skin_uv():
    H = head(); k = H.faces('skin'); uv = H.UV[k]
    sock = H.g('mouth_sock')[H.T[k]].any(1) & (uv.mean(1)[:, 0] > .85) & (uv.mean(1)[:, 1] > .9)
    wu, wv = _warp(.3, .7, 2.3, .07, .005, .995), _warp(.36, .74, 2.2, .06, .04, .98)
    out = np.stack([np.interp(uv[..., 0], *wu), STRIP + .006 + np.interp(uv[..., 1], *wv) * (1 - STRIP - .01)], -1)
    s = uv[sock]; lo, hi = s.min((0, 1)), s.max((0, 1)); x, y, w, h = SOCK_BOX
    out[sock] = [x + .01, y + .01] + (s - lo) / (hi - lo) * [w - .02, h - .02]
    return out


def in_box(uv, box, pad=.006):
    x, y, w, h = box; return np.stack([x + pad + uv[..., 0] * (w - 2 * pad), y + pad + uv[..., 1] * (h - 2 * pad)], -1)


class Texels:
    """The skin's texels at one resolution."""
    def __init__(s, n):
        s.n = n; T = skinT(); s.h = uvhits(skin_uv().reshape(-1, 2), np.arange(T.size).reshape(-1, 3), n, n, 1.); s.I = T.ravel()
        s.T = s.I[s.h.T]; s.B = s.h.B; s.cov = s.h.cov
    def at(s, a):
        a = np.asarray(a, np.float32)
        return sum(a[s.T[:, k]] * (s.B[:, k:k + 1] if a.ndim > 1 else s.B[:, k]) for k in range(3))
    def img(s, v, pad=True):
        v = np.asarray(v, np.float32); o = np.zeros((s.n, s.n) + v.shape[1:], np.float32); o[s.cov] = v
        return fill(o, s.cov) if pad else o
    def __call__(s, a): return s.img(s.at(a))


@functools.lru_cache(4)
def texels(n): return Texels(n)


# ------------------------------------------------------------------ adjusting a face within what faces do
NF = 120


@functools.lru_cache(None)
def measures():
    H = head(); V = H.V; li, lw = _lm(); M = {}; ext = H.g('skin_exterior'); X, Y, Z = np.eye(3)
    def lm(w, ids, vec):
        ids = np.atleast_1d(ids)
        for i in ids:
            for j, c in zip(li[i], lw[i]): w[j] += np.asarray(vec) * c / len(ids)
    def grp(w, m, vec): k = np.where(m)[0]; w[k] += np.asarray(vec) / len(k)
    def new(n): M[n] = np.zeros((H.n, 3)); return M[n]
    eyes = [36, 39, 42, 45]
    for n, a, b, d in (('width', [16, 15], [0, 1], X), ('jaw', [12, 13], [4, 3], X), ('chinw', 10, 6, X), ('length', eyes, 8, Y), ('chin', 57, 8, Y), ('chinout', 8, 33, Z),
                       ('nosel', 27, 33, Y), ('nosew', 35, 31, X), ('noseout', 30, [31, 35], Z), ('bridge', 28, [39, 42], Z), ('mouthw', 54, 48, X), ('eyegap', 42, 39, X),
                       ('eyeh', [37, 38, 43, 44], [40, 41, 46, 47], Y), ('tilt', [36, 45], [39, 42], Y), ('browh', [18, 19, 20, 23, 24, 25], eyes, Y),
                       ('browout', [19, 20, 23, 24], [39, 42], Z), ('corner', [48, 54], [62, 66], Y), ('tipup', 30, 33, Y)):
        w = new(n); lm(w, a, d); lm(w, b, -d)
    w = new('lips'); lm(w, 51, Y); lm(w, 62, -Y); lm(w, 66, Y); lm(w, 57, -Y)
    w = new('hump'); lm(w, 28, Z); lm(w, 27, -Z * .5); lm(w, 30, -Z * .5)
    for n, g, d in (('cheekb', 'zygomatic_region', (.7, .2, .7)), ('cheek', 'cheek_region', (.8, 0, .6)), ('jowl', 'parotid_region', (1, -.3, .2))):
        w = new(n); grp(w, H.g('left_' + g), d); grp(w, H.g('right_' + g), np.array(d) * [-1, 1, 1]); lm(w, [0, 16, 27], (0, -2 * d[1], -2 * d[2]))
    w = new('ears'); grp(w, H.g('ears') & (V[:, 0] > .085), X); grp(w, H.g('ears') & (V[:, 0] < -.085), -X)
    w = new('neckw'); grp(w, ext & (np.abs(V[:, 1] - .17) < .01) & (V[:, 0] > .045), X); grp(w, ext & (np.abs(V[:, 1] - .17) < .01) & (V[:, 0] < -.045), -X)
    w = new('dblchin'); grp(w, ext & (np.abs(V[:, 0]) < .015) & (np.abs(V[:, 2] - .085) < .01) & (V[:, 1] < .2), (0, -.7, .7)); lm(w, 8, (0, .7, -.7))
    names = list(M); Jm = (H.IB[:NF] @ np.stack([M[k].ravel() for k in names], 1).astype(np.float32)).T.astype(float)
    return names, Jm / np.linalg.norm(Jm, axis=1, keepdims=True)


def adjust(c, reg=.15, **adj):
    """Moves an identity by so many standard deviations along named measures."""
    c = np.array(c, float)
    if adj:
        names, Jm = measures(); A = Jm[[names.index(k) for k in adj]]
        c[:NF] += np.linalg.solve(A.T @ A + reg * np.eye(NF), A.T @ np.array(list(adj.values()), float))
    return c


@functools.lru_cache(None)
def unseen():
    """How little a portrait says about each vertex: the neck and the back of the skull."""
    H = head(); V = H.V
    neck = 1 - H.W[:, 1:].sum(1)
    back = ss(.0, -.05, V[:, 2]) * ss(.36, .3, V[:, 1]) * .6
    m = np.maximum(ss(.15, .75, neck), back) * (1 - np.clip(ease(H.g('ears') * 1., 6) * 2, 0, 1))
    return np.clip(ease(m, 12), 0, 1) * H.g('skin')


def calm(D, typical, amt=.8):
    """Eases an identity's displacement toward a typical one where portraits give no evidence."""
    m = unseen()[:, None]; D = D + (typical - D) * m * amt
    return ease(D, 25, m[:, 0])
