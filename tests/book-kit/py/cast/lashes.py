"""Eyelash cards anchored to the lid margins."""
import functools
import numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
from .geo import *
from . import gnm, lids


@functools.lru_cache(None)
def curves():
    """Per lid: side, up, margin ids, sample positions, and for each sample a few vertices on the visible edge of the lid."""
    from scipy.spatial import cKDTree
    H = gnm.head(); V = H.V
    skin = np.where(H.g('skin_exterior'))[0]; tree = cKDTree(V[skin])
    out = []
    for sg in (1, -1):
        c = H.J[lids.eye_of(sg)]
        for up, ring, rim in zip((1, -1), lids.margins(sg), lids.rim(sg)):
            K = 16 if up > 0 else 12
            u = np.linspace(0.10 if up > 0 else 0.22, 0.95, K)
            x = lerp(rim[0, 0], rim[-1, 0], u)
            o = np.argsort(rim[:, 0]); q = np.stack([x] + [np.interp(x, rim[o, 0], rim[o, i]) for i in (1, 2)], 1)
            q[:, 1] += up * (0.0002 if up > 0 else 0.0008)
            d, i = tree.query(q, k=6); w = 1 / (d + 0.0004) ** 2; w /= w.sum(1, keepdims=True)
            ids = skin[i]
            out.append(dict(sg=sg, up=up, ring=ring, u=u, ids=ids, w=w, front=ids[:, 0], j=lids.eye_of(sg)))
    return out


def frame_at(V, ring, c, up, u):
    P = V[ring]
    p = lids.curve(P, u); t = norm(lids.curve(P, u + 0.06) - lids.curve(P, u - 0.06))
    r = norm(p - c); away = norm(np.cross(t, r)); away = away * np.sign(away[:, 1:2] + 1e-9) * up
    return p, t, r, away


def place(V, J, scale=1.0, shut=0.0):
    """Positions of every lash vertex on the face V. `shut` 0..1 lays the lashes down along the closed lid."""
    out = []
    for cv in curves():
        up, u = cv['up'], cv['u']; c = J[cv['j']]
        root = gaussian_filter1d((V[cv['ids']] * cv['w'][..., None]).sum(1), 1.0, axis=0, mode='nearest')
        t = norm(np.gradient(root, axis=0)); r = norm(root - c)
        away = norm(np.cross(t, r)); away = away * np.sign(away[:, 1:2] + 1e-9) * up
        mid = np.sin(np.pi * np.clip(u, 0, 1) ** 1.1)
        L = ((0.0072 if up > 0 else 0.0034) * (0.45 + 0.55 * mid) * scale)[:, None]
        root = root + r * 0.0003 - away * 0.0001
        fwd = norm(r * [0.5, 0.2, 1.0] + [0, 0, 0.5])
        lean = np.tan(np.radians(-12 + 40 * u))[:, None]
        if up > 0:   # forward and a little down over the eye, then curling up
            a = np.radians([-14, 0, 24])
            a = lerp(a, np.radians([-50, -42, -32]), shut); L = L * (1 - 0.2 * shut)
        else:
            a = np.radians([15, 25, 35]); L = L * (1 - 0.7 * shut)
        q = root; out.append(q)
        for i, ai in enumerate(a):
            d = norm(np.cos(ai) * fwd + np.sin(ai) * away + lean * (0.4 + 0.3 * i) * t)
            q = q + d * L / 3; out.append(q)
    return np.concatenate(out)


@functools.lru_cache(None)
def build():
    """Returns anchor ids, rest positions, uv, tris, kind (0 upper, 1 lower)."""
    H = gnm.head(); anc, uv, T, kind = [], [], [], []
    def strip(ids, uvs, k, flip):
        base = len(anc); K = len(ids); R = len(uvs)
        for r in range(R):
            for i in range(K): anc.append(ids[i]); uv.append(uvs[r][i]); kind.append(k)
        for r in range(R - 1):
            for i in range(K - 1):
                a, b, c, d = base + r * K + i, base + r * K + i + 1, base + (r + 1) * K + i, base + (r + 1) * K + i + 1
                T.extend([[a, b, d], [a, d, c]] if not flip else [[a, d, b], [a, c, d]])
    for cv in curves():
        up, u, sg = cv['up'], cv['u'], cv['sg']
        v0, v1 = (0.5, 1.0) if up > 0 else (0.25, 0.5)
        strip(cv['front'], [[(x, lerp(v0, v1, f)) for x in u] for f in (0.02, 0.34, 0.66, 0.98)], 0 if up > 0 else 1, sg * up < 0)
    return np.array(anc), place(H.V, H.J), np.array(uv), np.array(T), np.array(kind)


def morphs(V, J, M, scale=1.0):
    """Lash deltas for head deltas. M: {name: (n,3)} in head space."""
    P0 = place(V, J, scale); out = {}; ids = np.concatenate([c['ring'] for c in curves()])
    for k, D in M.items():
        if np.abs(D[ids]).max() < 2e-4: continue
        if k.startswith('eyeBlink'):
            d = place(V + D, J, scale, 1.0) - P0; half = len(P0) // 2
            if k.endswith('L'): d[half:] = 0
            else: d[:half] = 0
        else: d = place(V + D, J, scale) - P0
        out[k] = d
    return out


def texture():
    W, Hh = 1024, 512; S = 2
    img = np.zeros((Hh * S, W * S), np.float32); rng = np.random.default_rng(2)
    def row(y0, y1, n, wmax, alpha, spread, group):
        # y0 root, y1 tip in pixels (image space); neighbours gather into small clumps
        i = 0
        while i < n:
            g = rng.integers(max(1, group - 2), group + 3); cx = (i + g / 2) / n * W * S + rng.normal(0, spread * S)
            gl = rng.uniform(0.6, 1.0)
            for _ in range(g):
                x = (i + rng.random()) / n * W * S; i += 1
                L = (y0 - y1) * gl * rng.uniform(0.7, 1.0); w0 = wmax * rng.uniform(0.7, 1.2); a0 = alpha * rng.uniform(0.6, 1.0)
                pull = rng.uniform(0.3, 0.9); jit = rng.normal(0, spread * 0.4 * S)
                t = np.linspace(0, 1, 16)
                xs = x + ((cx - x) * pull + jit) * t ** 1.3; ys = y0 - L * t
                for k in range(15):
                    w = max(1, int(round(w0 * S * (1 - t[k] ** 1.5 * 0.8))))
                    cv2.line(img, (int(xs[k] * 8), int(ys[k] * 8)), (int(xs[k + 1] * 8), int(ys[k + 1] * 8)), float(a0 * (1 - 0.6 * t[k] ** 2)), w, cv2.LINE_AA, 3)
    row(Hh * S * 0.5, 4, 300, 2.6, 0.85, 26, 7)
    row(Hh * S * 0.75, Hh * S * 0.5 + 4, 70, 2.2, 0.6, 16, 3)
    yy = np.arange(Hh * S)[:, None] / (Hh * S); xx = np.arange(W * S)[None] / (W * S)
    ends = ss(0.1, 0.32, xx) * ss(0.97, 0.82, xx)
    img = np.maximum(img, (ss(0.42, 0.5, yy) * (yy < 0.5)) * 0.55) * ends
    img[int(Hh * S * 0.78):] = 1.0
    a = cv2.resize(img, (W, Hh), interpolation=cv2.INTER_AREA)
    return np.stack([a, a, a], -1)
