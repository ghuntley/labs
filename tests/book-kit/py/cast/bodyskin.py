"""Shared skin maps for the body: shading, redness, nails, palms, knuckle and palm creases, occlusion."""
import functools
import numpy as np, cv2
from scipy import ndimage
from .geo import *
from . import topo, anatomy, texfields as tf, skinkit
from .model import model
from .skel import *


COLOR_GAIN = 1.5   # stored colour = 0.5 + (ratio - 1) * this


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
    """Returns (shade, red, nail), (normal x, normal y, palm), colour ratio / 2."""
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
        shade *= 1 + 0.03 * nz + 0.015 * nz2; red += 0.12 + 0.05 * nz2
        real = skinkit.has('limbs')
        if real:
            px = m.cov; u = n / 1024
            C0 = skinkit.get('limbs', n).astype(np.float32); H0 = skinkit.get('limbs_h', n).astype(np.float32) * 100
            # keep the creases and blotches, drop the broad drift and the coarsest lumps
            G = lambda a, s: cv2.GaussianBlur(a, (0, 0), s * u)
            lo = G(C0, 16); C0 = (C0 - lo) + (lo - 1) * 0.25
            H0 = np.clip(H0, -1.2, 1.2); H0 = G(H0, 0.7) - G(H0, 7) * 0.8
            rel = C0[px].astype(float); rh = H0[px].astype(float)
            rc = skinkit.get('limbs_c', n)[px].astype(float)
        else: rel, rh, rc = np.ones((len(P), 3)), np.zeros(len(P)), np.zeros(len(P))
        proc = 1 - 0.2 * rc   # drawn detail gives way a little to the transferred skin
        edge_ = np.zeros(len(P))

        # ---- hand, in T-pose coordinates relative to the wrist: x along the fingers, y up, z toward the thumb
        s = 'L'; R = A['handL']; o = J['handL']
        L = lambda p: (p - o) @ R.T
        armw = W(*HAND[s], 'faL'); hand = W(*HAND[s])
        k = np.where(hand > 0.3)[0]
        # each finger in its own straightened frame
        for f in FINGERS:
            bs = [fb(f, i, s) for i in (1, 2, 3)]; pts = [J[q] for q in bs] + [tips[f + s]]
            fw = W(*bs); kk = np.where(fw > 0.15)[0]
            if not len(kk): continue
            lens = np.cumsum([0] + [np.linalg.norm(pts[i + 1] - pts[i]) for i in range(3)])
            best = np.full(len(kk), 1e9); along = np.zeros(len(kk)); up = np.zeros(len(kk)); side = np.zeros(len(kk)); nup = np.zeros(len(kk))
            for i in range(3):
                ax = norm(pts[i + 1] - pts[i])
                dorsal = A[bs[i]].T @ (np.array([0, 1, 0.]) if f != 'thumb' else norm([-0.48, 0.35, 0.8]))
                dorsal = norm(dorsal - ax * (dorsal @ ax)); lat = np.cross(ax, dorsal)
                d = P[kk] - pts[i]; t = d @ ax; L_ = lens[i + 1] - lens[i]
                tc = np.clip(t, -0.02 if i == 0 else 0, L_ + (0.02 if i == 2 else 0))
                dist = np.linalg.norm(d - tc[:, None] * ax, axis=1); c = dist < best
                best[c] = dist[c]; along[c] = lens[i] + t[c]; up[c] = (d @ dorsal)[c]; side[c] = (d @ lat)[c]; nup[c] = (Q[kk] @ dorsal)[c]
            top, bot = ss(0.1, 0.6, nup), ss(-0.1, -0.6, nup)
            rad = np.percentile(np.abs(side), 90)
            w = ss(0.15, 0.7, fw[kk]); jit = nz2[kk]
            # nail: a rounded plate on the back of the last segment
            L3 = np.percentile(along, 99.7) - lens[2]; t3 = (along - lens[2]) / L3
            tip = t3 > 0.2; side3 = side - np.median(side[tip]); r3 = np.percentile(np.abs(side3[tip & (t3 < 0.7)]), 92)
            hw = r3 * (0.74 if f != 'thumb' else 0.8); a0, a1 = 0.40 * L3, 0.95 * L3
            qa = (along - lens[2] - (a0 + a1) / 2); hl = (a1 - a0) / 2; rr = hw * 0.85
            qx, qy = np.abs(side3) - (hw - rr), np.abs(qa) - (hl - rr)
            sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rr   # metres, < 0 inside
            face_ = ss(0.05, 0.4, nup) * ss(-0.001, 0.001, up)
            nl = ss(0.0004, -0.0004, sd) * face_
            nail[kk] = np.maximum(nail[kk], nl)
            edge_[kk] = np.maximum(edge_[kk], nl * ss(a1 - 0.0026, a1 - 0.0014, along - lens[2] + side3 ** 2 * 40))
            fold = _g(sd - 0.0005, 0.0006) * face_ * (qa < hl * 0.6)
            h[kk] += (nl * 0.8 - fold * 1.4) * w; shade[kk] *= 1 - 0.22 * fold * w
            red[kk] += 0.4 * _g(sd - 0.0015, 0.0015) * face_
            rc[kk] *= 1 - ss(0.0, 0.4, t3) * (1 - 0.5 * bot)   # the source's own nails sit elsewhere
            palm[kk] = np.maximum(palm[kk], bot * w)
            red[kk] += 0.45 * ss(0.2, 1.0, t3) * w
            for j in (0, 1, 2):
                if f == 'thumb' and j == 0: continue
                dj = along - lens[j]
                kn = _g(dj, 0.006) * top * (j > 0)
                red[kk] += (0.8 if j < 2 else 0.6) * kn * w; shade[kk] *= 1 - 0.12 * kn * w
                # fine curved wrinkles over the knuckle, creases beneath
                q = dj + side ** 2 * 40 * np.sign(dj + 1e-6) * 0.6 + jit * 0.0004
                wr = (np.maximum(np.sin(q / 0.0016 * np.pi), 0) ** 3) * _g(dj, 0.0045) * _g(side, rad * 0.75) * top * (0.25, 1.0, 0.6)[j]
                h[kk] += (-wr * 1.1 * (0.4 + 0.6 * proc[kk]) + kn * 1.2) * w; shade[kk] *= 1 - 0.14 * wr * w
                oc = ((0.014, 0.001, 0.0) if f != 'thumb' else (0, 0.002, 0.0))[j]
                cr = (_g(dj - oc - side ** 2 * 15, 0.0007) + 0.6 * _g(dj - oc - 0.0025 - side ** 2 * 10, 0.0006) * (j < 2)) * bot * ss(rad, rad * 0.5, np.abs(side))
                h[kk] -= cr * 1.4 * w; shade[kk] *= 1 - 0.22 * cr * w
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
        h[kk] -= cr * 1.5; shade[kk] *= 1 - 0.2 * cr
        red[kk] += 0.25 * bot * w * _g(np.linalg.norm(q - [ln * 0.85, 0], axis=1), 0.03)
        # tendons and a vein on the back
        for f in FINGERS[1:]:
            d, t = _seg(q, [ln * 0.15, kn[f][2] * 0.4], kn[f][[0, 2]]); tn = _g(d, 0.0045) * top * w * ss(0.1, 0.5, t) * ss(1.0, 0.85, t)
            h[kk] += tn * 2.4
            g_ = _g(np.linalg.norm(q - kn[f][[0, 2]], axis=1), 0.010) * top
            red[kk] += 0.75 * g_; h[kk] += 2.2 * g_; shade[kk] *= 1 - 0.08 * g_
        vein = line([(0.0, -0.005), (ln * 0.3, 0.004), (ln * 0.5, -0.004), (ln * 0.75, 0.012)], 0.003) + line([(ln * 0.3, 0.004), (ln * 0.55, 0.016), (ln * 0.8, 0.02)], 0.0025)
        vein = np.clip(vein, 0, 1) * top * w; vn = np.zeros(len(P)); vn[kk] = vein
        h[kk] += vein * 0.6 * proc[kk]; red[kk] -= 0.12 * vein
        # wrist creases
        kk = np.where((armw > 0.5) & (np.linalg.norm(P - o, axis=1) < 0.04))[0]; X = L(P[kk]); XN = Q[kk] @ R.T
        cr = (_g(X[:, 0] - 0.004, 0.0012) + 0.7 * _g(X[:, 0] + 0.006, 0.0012)) * ss(-0.2, -0.7, XN[:, 1])
        cr = cr * ss(0.03, 0.015, np.abs(X[:, 2])); h[kk] -= cr * 0.6; shade[kk] *= 1 - 0.06 * cr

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
        # the source is coarse on the back of the hand and the heel of the palm; its creases at the joints are the useful part
        jd = np.min([np.linalg.norm(P - J[fb(f, i, s)], axis=1) for f in FINGERS for i in (2, 3)], 0)
        h += nz2 * 0.08 * proc + np.tanh(rh / 0.6) * 0.5 * rc * (0.15 + 0.6 * _g(jd, 0.008))
        rel = 1 + (np.clip(rel, 0.75, 1.2) - 1) * rc[:, None] * 0.8
        # veins read faintly blue-green
        rel = rel * (1 + vn[:, None] * np.array([-0.06, -0.01, 0.02]))
        # the free edge of each nail is pale
        rel = lerp(rel, np.array([1.15, 1.3, 1.35]), edge_[:, None] * 0.4)

        # fade to neutral at the neck seam
        seam = np.unique(b.skinT[b.ishead[b.skinT].any(1) & ~b.ishead[b.skinT].all(1)])
        from scipy.spatial import cKDTree
        fade = ss(0.0, 0.05, cKDTree(V[seam]).query(P)[0])
        shade = 1 + (shade - 1) * fade; red = red * fade; h = h * fade; rel = 1 + (rel - 1) * fade[:, None]
        I = lambda a: m.img(a)
        edge = ndimage.gaussian_filter(ndimage.binary_erosion(m.cov, iterations=2).astype(float), 1.5)
        H_ = ndimage.gaussian_filter(I(h), 0.6 * n / 1024) * edge
        nr = height_to_normal(H_, 2.6 * n / 1024)
        A_ = np.dstack([I(shade) / 1.25, np.clip(I(red), 0, 1), I(nail)])
        B_ = np.dstack([nr[..., 0], nr[..., 1], I(np.clip(palm, 0, 1))])
        C_ = np.clip(0.5 + (I(rel) - 1) * COLOR_GAIN, 0, 1)
        return A_.astype(np.float32), B_.astype(np.float32), C_.astype(np.float32)
    return cached(f'bodymaps9_{n}_{int(skinkit.has("limbs"))}', make)


@functools.lru_cache(None)
def hand_relief():
    """Displacement in metres along the normal that gives the smooth template fingers their knuckles and slimmer shafts."""
    def make():
        b = model(); V = b.B.V; N = vnormals(V, b.skinT); J, tips = b.joints(b.B.J); A = tpose_rotations(J, tips)
        d = np.zeros(b.n)
        for s, g in (('L', 1), ('R', -1)):
            hand = wsum(b.W, HAND[s])
            for f in FINGERS:
                bs = [fb(f, i, s) for i in (1, 2, 3)]; pts = [J[q] for q in bs] + [tips[f + s]]
                fw = wsum(b.W, bs)
                up0 = np.array([0, 1, 0.]) if f != 'thumb' else norm([-0.48 * g, 0.35, 0.8])
                for i in range(3):
                    ax = norm(pts[i + 1] - pts[i]); L_ = np.linalg.norm(pts[i + 1] - pts[i])
                    up = A[bs[i]].T @ up0; up = norm(up - ax * (up @ ax)); lat = np.cross(ax, up)
                    r = V - pts[i]; t = r @ ax; near = (np.linalg.norm(r - np.clip(t, 0, L_)[:, None] * ax, axis=1) < 0.02)
                    own = (np.clip(fw * 1.5, 0, 1) if i else np.clip(hand, 0, 1)) * near
                    top, side, bot = ss(0.0, 0.7, N @ up), np.abs(N @ lat), ss(0.0, 0.7, -(N @ up))
                    if f == 'thumb' and i == 0: continue
                    if i == 0: d += 0.0016 * _g(t + 0.002, 0.008) * _g(r @ lat, 0.007) * top * own
                    else: d += (0.0009 if i == 1 else 0.0006) * _g(t, 0.005) * (top + 0.8 * side) * own
                    mid = _g(t - L_ * (0.6 if i == 0 else 0.5), L_ * 0.25) * np.clip(fw * 1.5, 0, 1) * near
                    if i < 2: d -= 0.0006 * mid * (side + 0.5 * top); d += 0.0005 * mid * bot
                    else: d -= 0.0005 * _g(t - L_ * 0.68, L_ * 0.22) * ss(0.5, 0.9, N @ up) * own   # flat nail bed
        return smooth(d, b.A, 1) * b.skin
    return cached('handrelief1', make)
