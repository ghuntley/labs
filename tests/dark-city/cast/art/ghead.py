"""Google GNM v4 head (Apache-2.0): the statistical model, its eyelids and lashes. Partly adapted from tests/the-matrix/cast/build."""
import os, functools
import numpy as np

SRC = os.environ.get('DC_SRC', '/tmp/src')


class Model:
    def __init__(self, name):
        z = np.load(f'{SRC}/gnmdata/{name}.npz')
        self.z = {k: z[k] for k in z.files}
        self.V = self.z['template_vertex_positions'].astype(float)
        self.J = self.z['template_joint_positions'].astype(float)
        self.IB = self.z['vertex_identity_basis']
        self.JB = self.z['joint_identity_basis']
        self.EB = self.z['expression_basis']
        self.inames = [str(s) for s in self.z['identity_names']]
        self.enames = [str(s) for s in self.z['expression_names']]
        self.jnames = [str(s) for s in self.z['joint_names']]
        self.parent = self.z['joint_parent_indices']
        self.W = self.z['skinning_weights'].T.astype(float)
        self.Q = self.z['quads'].astype(np.int64); self.QUV = self.z['quad_uvs'].astype(float)
        self.T = self.z['triangles'].astype(np.int64); self.TUV = self.z['triangle_uvs'].astype(float)
        self.G = {str(n): g.astype(float) for n, g in zip(self.z['vertex_group_names'], self.z['vertex_groups'])}
        self.mirror = self.z['mirror_indices']
        self._IBf = self.IB.reshape(len(self.IB), -1); self._EBf = self.EB.reshape(len(self.EB), -1)

    def shape(self, ident=None, expr=None):
        v = self.V.copy()
        if ident is not None: v += (np.asarray(ident, np.float32) @ self._IBf).reshape(-1, 3)
        if expr is not None: v += (np.asarray(expr, np.float32) @ self._EBf).reshape(-1, 3)
        return v

    def delta(self, expr): return (np.asarray(expr, np.float32) @ self._EBf).reshape(-1, 3).astype(float)

    def joints(self, ident): return self.J + np.tensordot(np.asarray(ident, float), self.JB, 1)

    def g(self, *names):
        return sum((self.G[n] for n in names)) > 0.5

    def faces(self, mask, F=None):
        F = self.T if F is None else F
        return mask[F].all(1)

    def xr(self, spec):
        """OpenXR blendshape weights -> vertex delta. Names without _l/_r apply to both sides."""
        e = np.zeros(len(self.enames))
        for k, w in spec.items():
            if k in self.enames: e[self.enames.index(k)] += w; continue
            hit = False
            if k[-1] in 'bt' and k[:-1] + '_l' + k[-1] in self.enames: e[self.enames.index(k[:-1] + '_l' + k[-1])] += w; e[self.enames.index(k[:-1] + '_r' + k[-1])] += w; continue
            for suf in ('_l', '_r', '_lb', '_lt', '_rb', '_rt'):
                if k + suf in self.enames: e[self.enames.index(k + suf)] += w; hit = True
            if not hit:
                for suf in ('b', 't'):
                    if k + suf in self.enames: e[self.enames.index(k + suf)] += w; hit = True
            if not hit: raise KeyError(k)
        return self.delta(e)


@functools.lru_cache(None)
def head(): return Model('gnm_head')
@functools.lru_cache(None)
def xr(): return Model('gnm_openxr_head')
class Decoder:
    def __init__(self, name):
        d = np.load(f'{SRC}/gnm/gnm/shape/data/semantic_sampler/{name}_decoder_model.npz')
        self.lat = int(d['latent_dim']); self.cond = int(d['condition_dim'])
        self.layers = [(d[f'kernel_{i}'], d[f'bias_{i}'], str(a)) for i, a in enumerate(d['activations'])]

    def __call__(self, z, c):
        x = np.concatenate([z, c], -1).astype(np.float32)
        for k, b, a in self.layers:
            x = x @ k + b
            if a == 'relu': x = np.maximum(x, 0)
        return x.astype(float)


ETH = ['me', 'as', 'wh', 'bl']
EXPRS = 'surprise disgust suck compress stretch happy squint platysma blow funnel smile_wide corners_down pucker wink_l wink_r mouth_l mouth_r roll_in snarl tongue'.split()


@functools.lru_cache(None)
def _dec(n): return Decoder(n)


def identity(male=1.0, eth=None, seed=0, var=1.0, n=1):
    eth = eth or {'wh': 1}
    c = np.array([1 - male, male] + [eth.get(e, 0) for e in ETH], float); c[2:] /= c[2:].sum()
    d = _dec('identity')
    z = np.random.default_rng(seed).normal(size=(n, d.lat)) * var
    out = d(z, np.repeat(c[None], n, 0))
    return out[0] if n == 1 else out


def mean_identity(male=1.0, eth=None):
    return identity(male, eth, 123, 1.0, 256).mean(0)


def expression(name, seed=0, n=64):
    d = _dec('expression'); c = np.zeros(d.cond); c[EXPRS.index(name)] = 1
    z = np.random.default_rng(seed).normal(size=(n, d.lat))
    return d(z, np.repeat(c[None], n, 0)).mean(0)


def landmarks(V):
    a = np.loadtxt(f'{SRC}/gnm/gnm/shape/data/landmarks/head_sparse_68.txt')
    i = a[:, 0::2].astype(int); w = a[:, 1::2]
    return (V[i] * w[..., None]).sum(1)


from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
from mesh import *

EYE_R = .0146   # radius of the eyeball in the model's metres


@functools.lru_cache(None)
def adj(): H = head(); return adjacency(H.Q[H.faces(H.g('skin'), H.Q)], len(H.V))
@functools.lru_cache(None)
def skin_tris(): H = head(); return H.T[H.faces(H.g('skin'))]
@functools.lru_cache(None)
def ext_tris(): H = head(); return H.T[H.faces(H.g('skin_exterior'))]


def diffuse(target, w, hold=0., k=2.0):
    """Spreads target values, weighted by w, over the skin; `hold` draws vertices to zero; w >= 10 pins."""
    A = adj(); n = A.shape[0]; hold = np.broadcast_to(hold, (n,)); L = (sparse.diags(np.asarray(A.sum(1)).ravel()) - A).tocsr()
    target = np.asarray(target, float); one = target.ndim == 1
    if one: target = target[:, None]
    fixed = w >= 10; free = ~fixed
    M = (sparse.diags(w + hold + 1e-4) + k * L).tocsr()
    rhs = (w[:, None] * target)[free] - M[free][:, fixed] @ target[fixed]
    out = target.copy(); out[free] = spsolve(M[free][:, free].tocsc(), rhs).reshape(-1, target.shape[1])
    return out[:, 0] if one else out


# ------------------------------------------------------------------ lids
def eye_of(sg): return 2 if sg > 0 else 3


@functools.lru_cache(None)
def margins(sg):
    """(upper, lower) vertices along the edge where lid meets eyeball, inner to outer corner."""
    H = head(); V = H.V
    lp = next(l for l in rings(ext_tris()) if np.linalg.norm(V[l].mean(0) - H.J[eye_of(sg)]) < .03)
    x = sg * V[lp, 0]; i0, i1 = int(np.argmin(x)), int(np.argmax(x))
    lp = np.roll(lp, -i0); k = (i1 - i0) % len(lp)
    a, b = lp[:k + 1], np.r_[lp[k:], lp[0]][::-1]
    return (a, b) if V[a, 1].mean() > V[b, 1].mean() else (b, a)


def curve(P, u):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]
    return np.stack([np.interp(u, s, P[:, i]) for i in range(P.shape[1])], -1)


def height_at(P): o = np.argsort(P[:, 0]); return lambda x: np.interp(x, P[o, 0], P[o, 1])


@functools.lru_cache(None)
def edge_dist(sg):
    H = head(); u, l = margins(sg); t = np.linspace(0, 1, 120)
    return cKDTree(np.concatenate([curve(H.V[u], t), curve(H.V[l], t)])).query(H.V)[0]


def lid_dist(): return np.minimum(edge_dist(1), edge_dist(-1))


def opening(V, c, sg, n=200, ext=.036, R=EYE_R):
    """Visible opening of one eye from the front, in eyeball radii: [x0, x1, top, bottom]."""
    T = skin_tris(); T = T[(np.abs(V[T] - c) < ext).all(2).any(1)]
    P = np.stack([((V[:, 0] - c[0]) / ext + .5) * n, (.5 - (V[:, 1] - c[1]) / ext) * n, -(V[:, 2] - c[2])], 1)
    _, _, zb = raster_id(P, T, n, n)
    g = ((np.arange(n) + .5) / n - .5) * ext; x, y = np.meshgrid(g, -g)
    rr = np.hypot(x, y); vis = (rr < R) & (-zb < np.sqrt(np.maximum(R ** 2 - rr ** 2, 0)))
    cols = np.where(vis.any(0))[0]
    if not len(cols): return np.zeros(4)
    mid = vis[:, n // 2 - 6:n // 2 + 6].any(1); xs = sg * x[0, cols]
    return np.array([xs.min(), xs.max(), y[mid, 0].max(initial=0), y[mid, 0].min(initial=0)]) / R


def close(V, J, D, R=EYE_R):
    """A clean closure of the lids of face V, starting from the model's own closure D."""
    H = head(); A = adj(); ext = H.g('skin_exterior'); skin = H.g('skin'); W = V + D
    fix = np.zeros_like(V); w = np.zeros(len(V)); hold = np.ones(len(V)); zone = np.zeros(len(V))
    for sg in (1, -1):
        c = J[eye_of(sg)]; u, l = margins(sg); t = np.linspace(0, 1, 200)
        x0, x1 = V[u[0], 0], V[u[-1], 0]; lo, hi = height_at(curve(V[l], t)), height_at(curve(V[u], t))
        def seam(x):
            f = np.clip((x - x0) / (x1 - x0), 0, 1)
            return lo(x) + .22 * np.maximum(hi(x) - lo(x), 0) * np.sin(np.pi * f) ** .5
        for ids, sgn in ((l, -1), (u, 1)):
            P = W[ids]; R0 = V[ids]; f = np.clip((R0[:, 0] - x0) / (x1 - x0), 0, 1)
            x = mix(R0[:, 0], P[:, 0], .5); y = seam(x) - sgn * .0004 * np.sin(np.pi * f) ** .5
            r0 = np.linalg.norm(R0 - c, axis=1); r = mix(r0, np.maximum(r0, R + .0002), np.sin(np.pi * f))
            dx, dy = x - c[0], y - c[1]
            z = mix(R0[:, 2], c[2] + np.sqrt(np.maximum(r ** 2 - dx ** 2 - dy ** 2, (.3 * r) ** 2)), sstep(0, .25, np.minimum(f, 1 - f)))
            fix[ids] = np.stack([x, y, z], 1) - P; w[ids] = 30
        d = edge_dist(sg)
        hold = np.minimum(hold, np.where(skin, sstep(.008, .02, d), 1.))
        zone = np.maximum(zone, sstep(.016, .006, d) * ext * sstep(.0005, .003, d))
    W = W + diffuse(fix, w, hold * 2 + .01) * skin[:, None]
    W = msmooth(taubin(W, A, 12, zone), A, 4, .5, zone * .6)
    for sg in (1, -1):
        c = J[eye_of(sg)]; rel = W - c; r = np.linalg.norm(rel, axis=1)
        need = np.minimum(R + .0004 + .0014 * sstep(0, .004, edge_dist(sg)), np.maximum(np.linalg.norm(V - c, axis=1), R + .0004))
        push = np.where(ext & (r < .03) & (rel[:, 2] > 0), np.maximum(need - r, 0), 0)
        for _ in range(6): push = np.maximum(push, smooth(push, A, 1))
        W = W + norm(rel) * push[:, None]
    return W - V


# ------------------------------------------------------------------ lashes
def _frame(V, ring, c, up, u):
    P = V[ring]; p = curve(P, u); t = norm(curve(P, u + .06) - curve(P, u - .06))
    r = norm(p - c); away = norm(np.cross(t, r)); return p, t, r, away * np.sign(away[:, 1:2] + 1e-9) * up


@functools.lru_cache(None)
def lash_rows():
    """Where lashes grow: skin vertices along the outer edge of each lid's rim."""
    H = head(); V = H.V; out = []; t = np.linspace(0, 1, 200)
    for sg in (1, -1):
        c = H.J[eye_of(sg)]; rings_ = margins(sg); C = [curve(V[r], t) for r in rings_]
        D = [cKDTree(q).query(V) for q in C]
        for k, (up, ring) in enumerate(zip((1, -1), rings_)):
            K = 16 if up > 0 else 12; u = np.linspace(.10 if up > 0 else .22, .95, K)
            (d, i), (d2, _) = D[k], D[1 - k]
            want = .0026 if up > 0 else .0015
            cand = np.where(H.g('skin_exterior') & (d < d2) & (np.abs(d - want) < .0005))[0]
            ids = []
            for x in u:
                e = np.abs(t[i[cand]] - x) * .03 + np.abs(d[cand] - want) * 2; ids.append(cand[e.argmin()])
            out.append(dict(sg=sg, up=up, ring=ring, u=u, ids=np.array(ids)))
    return out


def lashes(V, J, scale=1., shut=0.):
    """Three rows of points along each lid: root, middle, tip."""
    out = []
    for cv in lash_rows():
        up, u = cv['up'], cv['u']; c = J[eye_of(cv['sg'])]; p, t, r, away = _frame(V, cv['ring'], c, up, u)
        mid = np.sin(np.pi * np.clip(u, 0, 1) ** .85)
        L = ((.0075 if up > 0 else .004) * (.45 + .55 * mid) * scale)[:, None]
        q = V[cv['ids']]; q = q * .5 + gaussian_filter1d(q, .8, axis=0, mode='nearest') * .5
        # outward, mostly ahead
        o = norm(mix(norm(q - c), np.array([0, 0, 1.]), .45)); o = norm(o - t * (o * t).sum(1, keepdims=True))
        away = norm(np.cross(t, o)); away = away * np.sign(away[:, 1:2] + 1e-9) * up
        root = q + o * .0001 - away * .0002; lean = np.tan(np.radians(-18 + 48 * u))[:, None]
        a0, a1 = (np.radians(-6), np.radians(34)) if up > 0 else (np.radians(0), np.radians(28))
        s = shut[0 if cv['sg'] > 0 else 1] if np.ndim(shut) else shut
        if up > 0: a0, a1 = mix(a0, np.radians(-45), s), mix(a1, np.radians(-30), s); L = L * (1 - .2 * s)
        else: L = L * (1 - .7 * s)
        d0 = norm(np.cos(a0) * o + np.sin(a0) * away + lean * .5 * t); d1 = norm(np.cos(a1) * o + np.sin(a1) * away + lean * t)
        p1 = root + d0 * L * .5; out += [root, p1, p1 + d1 * L * .55]
    return np.concatenate(out)


def lash_mesh():
    """uv (u along the lid, v from root to tip; upper lids in the top half) and triangles."""
    uv, T, o = [], [], 0
    for cv in lash_rows():
        K = len(cv['u']); v0 = 0 if cv['up'] > 0 else .5
        for f in (.02, .5, .98): uv.append(np.stack([cv['u'], np.full(K, v0 + f * .5)], 1))
        for r in range(2):
            a = o + r * K + np.arange(K - 1); T += [np.stack([a, a + 1, a + K + 1], 1), np.stack([a, a + K + 1, a + K], 1)]
        o += 3 * K
    T = np.concatenate(T); return np.concatenate(uv), np.concatenate([T, T[:, ::-1]])


# ------------------------------------------------------------------ lips
@functools.lru_cache(None)
def lip_rings():
    """(upper, lower) vertices of the mouth's opening, from the figure's right to its left."""
    H = head(); V = H.V; lp = rings(ext_tris())[1]
    i0, i1 = int(np.argmin(V[lp, 0])), int(np.argmax(V[lp, 0])); lp = np.roll(lp, -i0); k = (i1 - i0) % len(lp)
    a, b = lp[:k + 1], np.r_[lp[k:], lp[0]][::-1]
    jaw = xr().xr({'jaw_drop': 1.})
    return (a, b) if jaw[a, 1].mean() > jaw[b, 1].mean() else (b, a)


@functools.lru_cache(None)
def lip_dist():
    H = head(); u, l = lip_rings(); t = np.linspace(0, 1, 160)
    return cKDTree(np.concatenate([curve(H.V[u], t), curve(H.V[l], t)])).query(H.V)[0]


@functools.lru_cache(None)
def lower_share():
    """How far each vertex follows the lower jaw."""
    H = head(); j = -xr().xr({'jaw_drop': 1.})[:, 1]; return np.clip(j / np.percentile(j[H.g('lower_lip')], 80), 0, 1)


def seal(V, most=.006):
    """Brings parted lips together, as they lie on the template."""
    H = head(); u, l = lip_rings(); t = np.linspace(0, 1, 60)
    gap = lambda X: (curve(X[u], t) - curve(X[l], t))
    g = gap(V) - gap(H.V); g[:, 1] = np.clip(g[:, 1], 0, most); g[:, [0, 2]] *= .5
    fix = np.zeros_like(V); w = np.zeros(len(V))
    for ring, sg in ((u, -.4), (l, .6)):
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(H.V[ring], axis=0), axis=1))]; s /= s[-1]
        fix[ring] = sg * np.stack([np.interp(s, t, g[:, i]) for i in range(3)], 1); w[ring] = 30
    hold = sstep(.006, .02, lip_dist()) * 3 + .01
    return V + diffuse(fix, w, hold) * H.g('skin')[:, None]
