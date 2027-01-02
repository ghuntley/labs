"""Loader for Google GNM v4 (Apache-2.0): statistical head and body models.  Adapted from tests/the-matrix/cast/build."""
import os, functools
import numpy as np

from common import SRC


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
@functools.lru_cache(None)
def body(): return Model('gnm_body')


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


@functools.lru_cache(None)
def head_map():
    """Index of each GNM head vertex in the GNM body mesh."""
    from scipy.spatial import cKDTree
    B, H = body(), head(); m = np.full(len(H.V), -1)
    for comp in H.z['mesh_component_names']:
        for sub in (['eye_interiors', 'eye_exteriors'] if 'eye' in comp else [None]):
            hm = H.g(comp); bm = B.g(comp) & B.g('head')
            if sub: hm &= H.g(sub); bm &= B.g(sub)
            hf, bf = H.faces(hm), B.faces(bm)
            hu = H.TUV[hf].reshape(-1, 2); bu = B.TUV[bf].reshape(-1, 2)
            if comp == 'skin': hu = hu * 0.5 + [0, 0.5]
            _, i = cKDTree(hu).query(bu)
            m[H.T[hf].ravel()[i]] = B.T[bf].ravel()
    assert (m >= 0).all()
    return m


HEAD_OFF = None
def head_offset():
    return body().J[6] - head().J[2]


def _warp1(lo, hi, gain, soft=0.06):
    t = np.linspace(0, 1, 2001)
    s = lambda a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((t - a) / (b - a), 0, 1))
    d = 1 + (gain - 1) * s(lo - soft, lo + soft) * (1 - s(hi - soft, hi + soft))
    c = np.concatenate([[0], np.cumsum((d[1:] + d[:-1]) / 2)]); return t, c / c[-1]


_WU, _WV = _warp1(0.33, 0.67, 2.6), _warp1(0.36, 0.74, 2.4)


def head_uv():
    """Per-corner UVs of the head skin, warped so the face gets most of the texels."""
    H = head(); uv = H.TUV[H.faces(H.g('skin'))]
    return np.stack([np.interp(uv[..., 0], *_WU), np.interp(uv[..., 1], *_WV)], -1)
