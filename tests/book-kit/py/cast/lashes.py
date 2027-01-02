"""Eyelash cards anchored to the lid margins."""
import functools
import numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
from .geo import *
from . import gnm, lids


@functools.lru_cache(None)
def curves():
    """Per lid: side, up, margin ids, sample positions, and the vertex on the front edge of the lid above each sample."""
    H = gnm.head(); V = H.V
    skin = np.where(H.g('skin_exterior'))[0]
    out = []
    for sg in (1, -1):
        c = H.J[lids.eye_of(sg)]
        for up, ring in zip((1, -1), lids.margins(sg)):
            K = 16 if up > 0 else 12
            u = np.linspace(0.10 if up > 0 else 0.22, 0.95, K)
            p, t, r, away = frame_at(V, ring, c, up, u)
            front, depth = [], []
            for j in range(K):
                d = V[skin] - p[j]; along, o = d @ away[j], d @ r[j]
                ok = (np.abs(d @ t[j]) < 0.0016) & (along > -0.0015) & (along < 0.0008) & (o > 0) & (o < 0.0032)
                if ok.any():
                    i = np.argmax(np.where(ok, o, -1)); front.append(skin[i]); depth.append(o[i])
                else:
                    front.append(ring[np.argmin(np.linalg.norm(V[ring] - p[j], axis=1))]); depth.append(0.0012)
            depth = np.clip(gaussian_filter1d(np.array(depth), 1.5, mode='nearest'), 0.0008, 0.0011 if up > 0 else 0.0014)
            out.append(dict(sg=sg, up=up, ring=ring, u=u, front=np.array(front), depth=depth, j=lids.eye_of(sg)))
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
        p, t, r, away = frame_at(V, cv['ring'], c, up, u)
        mid = np.sin(np.pi * np.clip(u, 0, 1) ** 0.85)
        L = ((0.0078 if up > 0 else 0.0038) * (0.45 + 0.55 * mid) * scale)[:, None]
        root = p + r * cv['depth'][:, None] + away * 0.0001
        lean = np.tan(np.radians(-18 + 48 * u))[:, None]
        a0, a1 = (np.radians(-18), np.radians(14)) if up > 0 else (np.radians(-5), np.radians(15))
        if up > 0:  # closed: the lashes hang down and forward over the lower lid
            a0, a1 = lerp(a0, np.radians(-45), shut), lerp(a1, np.radians(-30), shut); L = L * (1 - 0.2 * shut)
        else:
            L = L * (1 - 0.7 * shut)
        d0 = norm(np.cos(a0) * r + np.sin(a0) * away + lean * 0.5 * t)
        d1 = norm(np.cos(a1) * r + np.sin(a1) * away + lean * t)
        p1 = root + d0 * L * 0.5; p2 = p1 + d1 * L * 0.55
        out += [root, p1, p2]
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
        strip(cv['front'], [[(x, lerp(v0, v1, f)) for x in u] for f in (0.02, 0.5, 0.98)], 0 if up > 0 else 1, sg * up < 0)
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
    def row(y0, y1, n, wmax, alpha, spread):
        # y0 root, y1 tip in pixels (image space); neighbours gather into small clumps
        clump = 0.0
        for i in range(n):
            if i % 4 == 0: clump = rng.normal(0, spread * 0.6) * S; cx = (i + 2) / n * W * S
            u = (i + rng.random()) / n
            x = u * W * S; L = (y0 - y1) * rng.uniform(0.55, 1.0)
            lean = clump + (cx - x) * 0.5 + rng.normal(0, spread * S)
            t = np.linspace(0, 1, 14)
            xs = x + lean * t ** 1.4; ys = y0 - L * t
            for k in range(13):
                w = max(1, int(round(wmax * S * (1 - t[k] ** 2 * 0.85))))
                cv2.line(img, (int(xs[k]), int(ys[k])), (int(xs[k + 1]), int(ys[k + 1])), float(alpha * (1 - 0.6 * t[k] ** 1.5)), w, cv2.LINE_AA)
    row(Hh * S * 0.5, 4, 230, 4.2, 1.0, 9)
    row(Hh * S * 0.75, Hh * S * 0.5 + 4, 50, 2.2, 0.5, 16)
    yy = np.arange(Hh * S)[:, None] / (Hh * S); xx = np.arange(W * S)[None] / (W * S)
    ends = ss(0.08, 0.25, xx) * ss(0.97, 0.88, xx)
    img = np.maximum(img, (ss(0.43, 0.5, yy) * (yy < 0.5)) * 0.85) * ends
    img[int(Hh * S * 0.78):] = 1.0
    a = cv2.resize(img, (W, Hh), interpolation=cv2.INTER_AREA)
    return np.stack([a, a, a], -1)
