"""Eyelash cards and tear lines anchored to the lid margins."""
import numpy as np, cv2
from scipy.spatial import cKDTree
from geo import *
import gnm, faces


def curves():
    H = gnm.head(); V = H.V
    ext = np.where(H.g('skin_exterior') & ~H.g('eye_sockets'))[0]
    out = []
    for sg, j in ((1, 2), (-1, 3)):
        c = H.J[j]
        for upper, ring in zip((1, -1), faces.lid_rings(sg)):
            P = V[ring]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]
            K = 14 if upper > 0 else 10
            u = np.linspace(0.08 if upper > 0 else 0.2, 0.97, K)
            pick = np.array([np.argmin(np.abs(s - x)) for x in u])
            out.append((sg, upper, c, ring[pick], u))
    return out


def build():
    """Returns anchor ids, offsets, uv, tris, kind (0 lash, 1 tear)."""
    H = gnm.head(); V = H.V
    anc, off, uv, T, kind = [], [], [], [], []
    def strip(ids, rows, uvs, k, flip):
        base = len(anc); K = len(ids); R = len(rows)
        for r in range(R):
            for i in range(K): anc.append(ids[i]); off.append(rows[r][i]); uv.append(uvs[r][i]); kind.append(k)
        for r in range(R - 1):
            for i in range(K - 1):
                a, b, c, d = base + r * K + i, base + r * K + i + 1, base + (r + 1) * K + i, base + (r + 1) * K + i + 1
                T.extend([[a, b, d], [a, d, c]] if not flip else [[a, d, b], [a, c, d]])
    for sg, up, c, ids, u in curves():
        P = V[ids]; r = norm(P - c); t = norm(np.gradient(P, axis=0))
        away = norm(np.cross(t, r)); away *= np.sign(away[:, 1:2]) * up
        mid = np.sin(np.pi * np.clip(u, 0, 1) ** 0.8)
        L = ((0.0085 if up > 0 else 0.0045) * (0.45 + 0.55 * mid))[:, None]
        root = r * 0.0016 + away * 0.0003
        fan = t * ((u - 0.35) * 0.6)[:, None]
        d1 = norm(r + away * 0.05 + fan); d2 = norm(r * 0.8 + away * (0.75 if up > 0 else 0.5) + fan)
        p1 = root + d1 * L * 0.5; p2 = p1 + d2 * L * 0.55
        v0, v1 = (0.5, 1.0) if up > 0 else (0.25, 0.5)
        rows = [root, p1, p2]
        strip(ids, rows, [[(x, lerp(v0, v1, f)) for x in u] for f in (0.02, 0.5, 0.98)], 0, sg * up < 0)
        # tear meniscus
        h = (0.0007 if up < 0 else 0.0004) * (0.3 + 0.7 * mid)[:, None]
        rows = [r * 0.0009 - away * 0.0001, r * 0.0001 - away * h * 1.3]
        strip(ids, rows, [[(x, 0.05 + 0.1 * f) for x in u] for f in (0, 1)], 1, sg * up > 0)
    return np.array(anc), np.array(off), np.array(uv), np.array(T), np.array(kind)


def morph(D, anc, off, kind):
    """Lash deltas for a head delta: follow the anchor and swing down as the lid closes."""
    H = gnm.head(); d = D[anc].copy()
    # rotation of the lid about the eye's x axis
    c = np.where(H.V[anc][:, :1] > 0, H.J[2], H.J[3])
    a = H.V[anc] - c; b = a + d
    ang = np.arctan2(b[:, 1], b[:, 2]) - np.arctan2(a[:, 1], a[:, 2])
    ang = ang * 1.6 * (kind == 0)
    cs, sn = np.cos(ang), np.sin(ang)
    o2 = off.copy(); o2[:, 1] = off[:, 1] * cs + off[:, 2] * sn; o2[:, 2] = -off[:, 1] * sn + off[:, 2] * cs
    return d + (o2 - off)


def texture():
    W, Hh = 1024, 512; S = 2
    img = np.zeros((Hh * S, W * S), np.float32); rng = np.random.default_rng(2)
    def row(y0, y1, n, wmax, alpha):
        # y0 root, y1 tip in pixels (image space)
        for i in range(n):
            u = (i + rng.random()) / n
            x = u * W * S; L = (y0 - y1) * rng.uniform(0.6, 1.0)
            lean = (u - 0.4) * 60 * S + rng.normal(0, 10 * S)
            t = np.linspace(0, 1, 12)
            xs = x + lean * t ** 1.5; ys = y0 - L * t
            for k in range(11):
                w = max(1, int(wmax * S * (1 - t[k] * 0.8)))
                cv2.line(img, (int(xs[k]), int(ys[k])), (int(xs[k + 1]), int(ys[k + 1])), float(alpha * (1 - 0.5 * t[k])), w, cv2.LINE_AA)
    row(Hh * S * 0.5, 4, 150, 3.2, 1.0)
    row(Hh * S * 0.75, Hh * S * 0.5 + 4, 70, 2.4, 0.7)
    # dense root band
    yy = np.arange(Hh * S)[:, None] / (Hh * S)
    img = np.maximum(img, (ss(0.44, 0.5, yy) * (yy < 0.5)) * 0.8)
    img[int(Hh * S * 0.78):] = 1.0
    a = cv2.resize(img, (W, Hh), interpolation=cv2.INTER_AREA)
    save_img(np.stack([a, a, a], -1), 'skin/lash.webp', 90)
