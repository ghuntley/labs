"""Shared skin maps for the body: shading, redness, nails, palms, knuckle and palm creases, occlusion."""
import functools
import numpy as np, cv2
from scipy import ndimage
from .geo import *
from . import topo, anatomy, texfields as tf
from .model import model
from .skel import *


def _g(d, r): return np.exp(-(d / r) ** 2)


def _seg(P, a, b):
    """Distance in 2D from points to segment a-b, and the parameter along it."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[:, None] * d, axis=1), t


@functools.lru_cache(None)
def vertex_fields():
    """Per model vertex: occlusion and thinness."""
    def make():
        b = model(); V = b.B.V; N = vnormals(V, b.skinT); T, _ = topo.body_layout(); idx = np.unique(T)
        ao = np.ones(b.n); ao[idx] = ao_points(V[idx], N[idx], V, b.skinT, 48, 0.12, 1024, 0.003)
        ao = smooth(ao, b.A, 2)
        fing = np.clip(wsum(b.W, [fb(f, i, s) for s in 'LR' for f in FINGERS for i in (1, 2, 3)] + ['toeL', 'toeR']), 0, 1)
        return ao, smooth(fing, b.A, 2) * 0.6
    return cached('bodyv1', make)


@functools.lru_cache(None)
def maps(n=1024):
    """Returns (shade, red, nail), (normal x, normal y, palm)."""
    def make():
        b = model(); V = b.B.V; N = vnormals(V, b.skinT); T, U = topo.body_layout()
        left = V[T].mean(1)[:, 0] > 0
        keep = left | (U.mean(1)[:, 0] < 0.5) & (U.mean(1)[:, 1] < 0.52)
        T, U = T[keep], U[keep]
        src, uv, TT = split_uv(T, U); m = UVMap(uv, TT, n)
        P = m.get(V, T); Q = norm(m.get(N, T))
        J, tips = b.joints(b.B.J); A = tpose_rotations(J, tips)
        W = lambda *names: m.get(wsum(b.W, list(names)), T)
        shade = np.ones(len(P)); red = np.zeros(len(P)); nail = np.zeros(len(P)); palm = np.zeros(len(P)); h = np.zeros(len(P))
        nz = tf.snoise(P, 18, 3); nz2 = tf.snoise(P, 70, 4)
        shade *= 1 + 0.035 * nz + 0.02 * nz2; red += 0.12 + 0.08 * nz2

        # ---- hand, in T-pose coordinates relative to the wrist: x along the fingers, y up, z toward the thumb
        s = 'L'; R = A['handL']; o = J['handL']
        L = lambda p: (p - o) @ R.T
        hw = W(*HAND[s], 'faL'); hand = W(*HAND[s])
        k = np.where(hand > 0.3)[0]
        # each finger in its own straightened frame
        for f in FINGERS:
            bs = [fb(f, i, s) for i in (1, 2, 3)]; pts = [J[q] for q in bs] + [tips[f + s]]
            fw = W(*bs); kk = np.where(fw > 0.35)[0]
            if not len(kk): continue
            lens = np.cumsum([0] + [np.linalg.norm(pts[i + 1] - pts[i]) for i in range(3)])
            best = np.full(len(kk), 1e9); along = np.zeros(len(kk)); up = np.zeros(len(kk)); side = np.zeros(len(kk)); nup = np.zeros(len(kk))
            for i in range(3):
                ax = norm(pts[i + 1] - pts[i])
                dorsal = A[bs[i]].T @ (np.array([0, 1, 0.]) if f != 'thumb' else norm([0.25, 0.55, 0.8]))
                dorsal = norm(dorsal - ax * (dorsal @ ax)); lat = np.cross(ax, dorsal)
                d = P[kk] - pts[i]; t = d @ ax; L_ = lens[i + 1] - lens[i]
                tc = np.clip(t, -0.02 if i == 0 else 0, L_ + (0.02 if i == 2 else 0))
                dist = np.linalg.norm(d - tc[:, None] * ax, axis=1); c = dist < best
                best[c] = dist[c]; along[c] = lens[i] + t[c]; up[c] = (d @ dorsal)[c]; side[c] = (d @ lat)[c]; nup[c] = (Q[kk] @ dorsal)[c]
            top, bot = ss(0.1, 0.6, nup), ss(-0.1, -0.6, nup)
            rad = np.percentile(np.abs(side), 90)
            w = ss(0.35, 0.7, fw[kk])
            # nail
            L3 = np.percentile(along, 99.5) - lens[2]; t3 = (along - lens[2]) / L3
            e = np.sqrt((np.maximum(np.abs(t3 - 0.62) - 0.10, 0) / 0.2) ** 2 + (side / (rad * 0.68)) ** 2)
            nl = ss(1.05, 0.9, e) * ss(0.2, 0.5, nup) * (along > lens[2])
            nail[kk] = np.maximum(nail[kk], nl)
            h[kk] += (nl * 0.5 - _g(e - 1.08, 0.12) * ss(0.2, 0.5, nup) * (along > lens[2]) * 0.8) * w
            red[kk] += 0.35 * _g(e - 1.15, 0.25) * (along > lens[2]) * top
            palm[kk] = np.maximum(palm[kk], bot * w)
            red[kk] += 0.4 * ss(0.3, 1.0, t3) * w
            for j in (0, 1, 2):
                if f == 'thumb' and j == 0: continue
                dj = along - lens[j]
                kn = _g(dj, 0.008 if j == 0 else 0.006) * top
                red[kk] += (0.55 if j < 2 else 0.4) * kn * w; shade[kk] *= 1 - 0.06 * kn * w
                # wrinkles over the knuckle, a crease beneath
                wr = np.sin((dj + side ** 2 * 25) / 0.0013 * 1.6) * _g(dj, 0.004) * _g(side, rad * 0.8) * top * (0.3 if j == 0 else 1.0)
                h[kk] += (wr * 0.3 + kn * 0.6) * w
                cr = (_g(dj - (0.012 if j == 0 else 0.0), 0.0009) + 0.6 * _g(dj - (0.012 if j == 0 else 0.0) - 0.003, 0.0008) * (j == 1)) * bot
                h[kk] -= cr * 1.2 * w; shade[kk] *= 1 - 0.18 * cr * w
        # palm and back of the hand
        pw = W('handL', 'thumbL'); kk = np.where(pw > 0.3)[0]
        X = L(P[kk]); XN = Q[kk] @ R.T; w = ss(0.3, 0.7, pw[kk])
        top, bot = ss(0.2, 0.7, XN[:, 1]), ss(-0.2, -0.7, XN[:, 1])
        palm[kk] = np.maximum(palm[kk], bot * w)
        kn = {f: L(J[fb(f, 1, s)]) for f in FINGERS}
        q = X[:, [0, 2]]; ln = kn['fing'][0]
        def line(pts, wd=0.0011):
            from scipy.interpolate import make_interp_spline
            pts = np.array(pts); sp = make_interp_spline(np.linspace(0, 1, len(pts)), pts, k=min(3, len(pts) - 1))(np.linspace(0, 1, 16))
            out = np.zeros(len(q))
            for i, (a, c) in enumerate(zip(sp[:-1], sp[1:])):
                d, t = _seg(q, a, c); out = np.maximum(out, _g(d, wd) * np.sin(np.pi * (i + t) / 15) ** 0.5)
            return out
        zi, zp = kn['idx'][2], kn['pinky'][2]
        heart = line([(ln * 0.72, zp - 0.012), (ln * 0.76, zp * 0.4), (ln * 0.84, zi * 0.3), (ln * 0.95, zi * 0.6)])
        headl = line([(ln * 0.74, zi + 0.01), (ln * 0.66, zi * 0.3), (ln * 0.58, zp * 0.5), (ln * 0.52, zp)])
        life = line([(ln * 0.74, zi + 0.01), (ln * 0.6, zi * 0.35), (ln * 0.4, zi * 0.15), (ln * 0.15, zi * 0.3)])
        cr = np.maximum.reduce([heart, headl, life]) * bot * w
        h[kk] -= cr * 1.3; shade[kk] *= 1 - 0.16 * cr
        red[kk] += 0.25 * bot * w * _g(np.linalg.norm(q - [ln * 0.85, 0], axis=1), 0.03)
        # tendons and a vein on the back
        for f in FINGERS[1:]:
            d, t = _seg(q, [ln * 0.15, kn[f][2] * 0.4], kn[f][[0, 2]]); h[kk] += _g(d, 0.004) * 0.9 * top * w * ss(0.1, 0.5, t)
            red[kk] += 0.5 * _g(np.linalg.norm(q - kn[f][[0, 2]], axis=1), 0.011) * top
        vein = line([(0.0, -0.005), (ln * 0.3, 0.004), (ln * 0.5, -0.004), (ln * 0.75, 0.012)], 0.0022) + line([(ln * 0.3, 0.004), (ln * 0.55, 0.016), (ln * 0.8, 0.02)], 0.0018)
        h[kk] += np.clip(vein, 0, 1) * 0.7 * top * w; red[kk] -= 0.15 * np.clip(vein, 0, 1) * top * w
        # wrist creases
        kk = np.where((hw > 0.5) & (np.linalg.norm(P - o, axis=1) < 0.04))[0]; X = L(P[kk]); XN = Q[kk] @ R.T
        cr = (_g(X[:, 0] - 0.004, 0.0012) + 0.7 * _g(X[:, 0] + 0.006, 0.0012)) * ss(-0.2, -0.7, XN[:, 1])
        h[kk] -= cr; shade[kk] *= 1 - 0.1 * cr

        # ---- elbows, knees, feet
        ids = anatomy.landmark_ids()
        for nm, r_, a in (('elbowL', 0.035, 0.5), ('kneecapL', 0.05, 0.45), ('heelL', 0.04, 0.4), ('ankleL', 0.025, 0.3), ('toeTipL', 0.03, 0.4), ('acromionL', 0.05, 0.2)):
            g = _g(np.linalg.norm(P - V[ids[nm][0]], axis=1), r_); red += a * g; shade *= 1 - 0.05 * g * (nm in ('elbowL', 'kneecapL'))
        g = _g(np.linalg.norm(P - V[ids['elbowL'][0]], axis=1), 0.025); h += g * np.sin(P[:, 1] * 1800 + nz2 * 2) * 0.5
        g = _g(np.linalg.norm(P - V[ids['kneecapL'][0]], axis=1), 0.035); h += g * np.sin(P[:, 1] * 1400 + nz2 * 2) * 0.4
        fw = W('ftL', 'toeL'); sole = ss(-0.3, -0.8, Q[:, 1]) * fw; palm = np.maximum(palm, sole); red += 0.2 * fw
        # collarbones
        for sg in (1, -1):
            a, c = V[ids['suprasternal'][0]] * 1, V[ids['acromionL'][0]] * [sg, 1, 1]
            d, t = _seg(P[:, :2], a[:2] + [0.02 * sg, 0], c[:2]); fr = ss(0.0, 0.05, P[:, 2])
            h += _g(d, 0.008) * 2.0 * fr * ss(1.0, 0.7, t)
        h += nz2 * 0.12

        # fade to neutral at the neck seam
        seam = np.unique(b.skinT[b.ishead[b.skinT].any(1) & ~b.ishead[b.skinT].all(1)])
        from scipy.spatial import cKDTree
        fade = ss(0.0, 0.05, cKDTree(V[seam]).query(P)[0])
        shade = 1 + (shade - 1) * fade; red = red * fade; h = h * fade
        I = lambda a: m.img(a)
        edge = ndimage.gaussian_filter(ndimage.binary_erosion(m.cov, iterations=2).astype(float), 1.5)
        H_ = ndimage.gaussian_filter(I(h), 0.7 * n / 1024) * edge
        nr = height_to_normal(H_, 1.3 * n / 1024)
        A_ = np.dstack([I(shade) / 1.25, np.clip(I(red), 0, 1), I(nail)])
        B_ = np.dstack([nr[..., 0], nr[..., 1], I(np.clip(palm, 0, 1))])
        return A_.astype(np.float32), B_.astype(np.float32)
    return cached(f'bodymaps2_{n}', make)
