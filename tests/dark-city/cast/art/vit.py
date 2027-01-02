"""The Vitruvian character for CharMorph (CC0): its head, morphs and 4K skin maps, carried onto the GNM head."""
import functools, os, glob
import numpy as np, cv2
from common import *
from mesh import *
import ghead as gnm, wrap, gkit

D = f'{SRC}/vit'
def cv(v): return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


@functools.lru_cache(None)
def data():
    z = dict(np.load(f'{D}/out/mesh.npz')); z['V'] = cv(np.load(f'{D}/morphs/L1/Default.npy'))
    k = (z['M'] == 4) & (z['UV'][..., 0].mean(1) < 1); z['HT'] = z['T'][k]; z['HU'] = z['UV'][k] * [1, -1] + [0, 1]; return z


@functools.lru_cache(None)
def morph(n):
    f = glob.glob(f'{D}/morphs/L*/{n}.np*')[0]; d = np.zeros((len(data()['V']), 3))
    if f.endswith('.npy'): d = np.load(f).astype(float)
    else: z = np.load(f); d[z['idx']] = z['delta']
    return cv(d)


def shape(spec):
    V = data()['V'].copy()
    for n, w in spec.items(): V += morph(n) * w
    return V


def eyes(V):
    z = data(); out = []
    for sg in (1, -1):
        i = np.unique(z['T'][z['M'] == 3]); i = i[V[i, 0] * sg > 0]; p = V[i]
        # sphere through the back of the ball
        A = np.c_[2 * p, np.ones(len(p))]; c = np.linalg.lstsq(A, (p * p).sum(1), rcond=None)[0]; out.append((c[:3], np.sqrt(c[3] + (c[:3] ** 2).sum())))
    return out


def marks(V):
    z = data(); E = eyes(V); c = (E[0][0] + E[1][0]) / 2
    m = wrap.seen_eyes(V, z['HT'], z['T'][z['M'] == 3], c)
    q = V[rings(z['HT'])[1]]; m['mL'] = q[q[:, 0].argmax()]; m['mR'] = q[q[:, 0].argmin()]; m['mC'] = q[np.abs(q[:, 0]) < .004].mean(0)
    return wrap.profile(V, z['HT'], m, c[1])


@functools.lru_cache(None)
def reg():
    """Where each GNM vertex falls on the Vitruvian head."""
    def make():
        z = data(); V = z['V']; from raster import dense
        lp = z['c_ColLipMask'][:, 0]; T = z['HT'][(lp[z['HT']] > .3).all(1)]; P, w = dense(V, T, 4, [lp[:, None]])
        r = wrap.onto(Surface(V, z['HT']), marks(V), extra=list(zip(wrap.lip_outline(P[w[:, 0] > .5]), wrap.gnm_lips()))); r.pop('S'); sim = r.pop('sim'); r['b'] = sim(np.zeros((1, 3)))[0]; r['A'] = sim(np.eye(3)) - r['b']; return r
    return cached('vitreg1', make)


def on_gnm(V):
    """The Vitruvian shape V sampled at the GNM vertices, in GNM space."""
    z = data(); r = reg(); return (V[z['HT'][r['ti']]] * r['bw'][..., None]).sum(1) @ r['A'] + r['b']


@functools.lru_cache(None)
def uvmap(S):
    """Vitruvian uv under each texel of the GNM layout, and how far to trust it."""
    def make():
        z = data(); r = reg(); m = gkit.uvmap(S); H = gnm.head()
        X = m.get((z['V'][z['HT'][r['ti']]] * r['bw'][..., None]).sum(1)).astype(float)
        surf = Surface(z['V'], z['HT']); ti, bw, d = surf.closest(X, None, 12)
        uv = (z['HU'][ti] * bw[..., None]).sum(1)
        ok = m.get(sstep(.02, .006, r['d']) * H.g('skin_exterior'))
        return m.img(uv), m.img(ok)
    return cached(f'vituv1_{S}', make)


@functools.lru_cache(8)
def tex(n, S=4096):
    a = np.load(glob.glob(f'{D}/out/{n}.*.npy')[0]).astype(np.float32)
    return a if S == 4096 else cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)


def pull(n, S=2048):
    uv, _ = uvmap(S); t = tex(n)
    return cv2.remap(t, (uv[..., 0] * 4096 - .5).astype(np.float32), (uv[..., 1] * 4096 - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def pullv(a, S=2048):
    z = data(); r = reg(); return gkit.uvmap(S).bake((a[z['HT'][r['ti']]] * (r['bw'] if a.ndim == 1 else r['bw'][..., None])).sum(1))
