"""Hands: the only bare skin of the body. Their own topology and a painted map of nails, knuckle creases,
palm lines, tendons and veins."""
import functools
import numpy as np
from scipy import ndimage
from geo import *
from body import body
from rig import *
import topo
from skin import blur, snoise

BOX = (0.5, 0.5, 0.5, 0.25)   # u0, v0, width, height of the hands in the body's layout


def region():
    b = body(); B = b.B
    k = ~B.faces(b.ishead, b.skinT); T, UV = b.skinT[k], b.skinUV[k]
    u = (UV - BOX[:2]) / BOX[2:]
    inside = ((u > 0) & (u < 1)).all((1, 2))
    w = wsum(b.W, HAND['L'] + HAND['R'] + ['foreArmL', 'foreArmR'])
    keep = inside & (w[T] > 0.5).all(1)
    return T[keep], u[keep]


@functools.lru_cache(None)
def hand_topo():
    def make():
        b = body(); T, UV = region()
        src, uv, TT = split_uv(T, UV)
        return topo.Part(src, uv, topo.lods(b.B.V, src, uv, TT, [5200, 1800, 500], uvw=0.2))
    return cached('handtopo1', make)


def seg(P, a, c):
    d = c - a; L = np.linalg.norm(d); d = d / L
    t = (P - a) @ d
    return t, L, d


def maps(W=1024):
    b = body(); B = b.B; J, tips = b.joints(B.J, B.V)
    T, UV = region(); src, uv, TT = split_uv(T, UV); m = UVMap(uv, TT, W, W // 2)
    Nn = vnormals(B.V, b.skinT); P = m.get(B.V, T); N = norm(m.get(Nn, T))
    idx = np.unique(T); ao = np.ones(len(B.V)); ao[idx] = ao_points(B.V[idx], Nn[idx], B.V, b.skinT, 48, 0.04, 1024, 0.001)
    ao = smooth(ao, b.A, 1)
    occ = m.get(ao, T)
    n = len(P); red = np.full(n, 0.12); nail = np.zeros(n); h = np.zeros(n); shade = np.ones(n); pale = np.zeros(n)
    nz = snoise(P, 160, 3); nz2 = snoise(P, 600, 4, 2)
    for s, sg in (('L', 1), ('R', -1)):
        k = np.where(P[:, 0] * sg > 0)[0]; Q, QN = P[k], N[k]
        wr = J['hand' + s]; ax = norm(J['middle1' + s] - wr); ac = norm(J['index1' + s] - J['pinky1' + s])
        back = norm(np.cross(ax, ac)) * sg
        if back[1] < 0: back = -back
        ac = norm(np.cross(back, ax)) * sg
        if ac @ (J['index1' + s] - J['pinky1' + s]) < 0: ac = -ac
        dors = ss(-0.1, 0.5, QN @ back); palm = ss(-0.1, 0.5, -(QN @ back))
        R = np.full(len(k), 0.1); H = np.zeros(len(k)); NL = np.zeros(len(k)); S = np.ones(len(k))
        u = (Q - wr) @ ax; v = (Q - wr) @ ac; Lh = np.linalg.norm(J['middle1' + s] - wr)
        best = np.full(len(k), 1e9); owner = np.full(len(k), -1)
        chains = [[J[f'{f}{i}{s}'] for i in (1, 2, 3)] + [tips[f + s]] for f in FINGERS]
        for fi, ch in enumerate(chains):
            for i in range(3):
                t, L, d = seg(Q, ch[i], ch[i + 1]); dist = np.linalg.norm(Q - (ch[i] + np.clip(t, 0, L)[:, None] * d), axis=1)
                owner[dist < best] = fi; best = np.minimum(best, dist)
        for fi, ch in enumerate(chains):
            mine = (owner == fi) & (best < 0.016)
            fb = back if fi else norm(back * 0.3 + ac)
            dd = ss(-0.2, 0.5, QN @ fb); pp = ss(0.0, 0.6, -(QN @ fb))
            for i in range(3):
                a = ch[i]; t, L, d = seg(Q, a, ch[i + 1]); side = norm(np.cross(d, fb)); x = (Q - a) @ side
                kn = np.exp(-(t / 0.007) ** 2) * mine * (dd if i else dors)
                R += (0.55 if i else 0.45) * kn
                # creases over the knuckle
                cr = np.exp(-(t / 0.0045) ** 2) * mine * dd * (1 if i else 0.4)
                H -= cr * (0.5 + 0.5 * np.sin(t * 2 * np.pi / 0.0019 + nz[k] * 1.5)) * 0.6
                S -= cr * 0.06
                H -= np.exp(-((t - 0.001) / 0.0009) ** 2) * mine * pp * 0.9
                S -= np.exp(-((t - 0.001) / 0.0012) ** 2) * mine * pp * 0.12
                if i == 2:
                    tipk = mine * ss(L * 0.2, L, t)
                    R += 0.5 * tipk
                    # nail plate
                    c = L * 0.68; hw = 0.0058 if fi else 0.0075
                    e = ((t - c) / (L * 0.36)) ** 4 + (x / hw) ** 4
                    pl = ss(1.3, 0.8, e) * mine * ss(0.3, 0.6, QN @ fb)
                    NL = np.maximum(NL, pl)
                    H += pl * 0.5 - np.exp(-((e - 1.3) / 0.35) ** 2) * mine * dd * 0.5
            # tendon running to each knuckle
            if fi:
                o = wr + ac * ((ch[0] - wr) @ ac * 0.3); t, L, d = seg(Q, o, ch[0])
                off = ((Q - o) - t[:, None] * d) @ ac
                H += np.exp(-(off / 0.0035) ** 2) * dors * ss(0.1, 0.4, t / L) * ss(1.0, 0.8, t / L) * 0.7
        # veins over the back of the hand
        vein = np.exp(-((snoise(Q * [1, 1, 1] - np.outer(u, ax) * 0.7, 70, 9, 2)) / 0.18) ** 2) * dors * ss(-0.04, 0.0, u) * ss(Lh, Lh * 0.6, u)
        H += vein * 0.5; S -= vein * 0.03
        # palm lines
        on = palm * ss(0.0, 0.2, u / Lh) * ss(1.15, 1.0, u / Lh) * (np.abs(v) < 0.05)
        for line in (u - (Lh * 0.82 + 0.25 * v - 6 * v ** 2), u - (Lh * 0.68 - 0.3 * v), np.hypot(u - Lh * 0.3, v - 0.045) - 0.04):
            c = np.exp(-(line / 0.0011) ** 2) * on; H -= c * 0.9; S -= c * 0.12
        R += 0.25 * palm
        pale[k] = palm * 0.5
        red[k] = R; h[k] = H; nail[k] = NL; shade[k] = S
    shade = shade * (1 + 0.035 * nz + 0.015 * nz2) * (0.75 + 0.25 * occ) * (1 + 0.12 * pale)
    red = np.clip(red + 0.08 * nz, 0, 1) * (1 - nail)
    h = h + 0.12 * nz2 * (1 - nail)
    Hm = blur(m.img(h), 0.8)
    edge = blur(ndimage.binary_erosion(m.cov, iterations=2).astype(float), 1.5)
    nr = height_to_normal(Hm * edge, 1.6)
    save_img(m.img(np.stack([np.clip(shade / 1.25, 0, 1), red, nail], 1)), 'skin/hands.webp', 90)
    save_img(np.stack([nr[..., 0], nr[..., 1], m.img(occ, 1.0)], -1), 'skin/hands_n.webp', 88)
    return ao


if __name__ == '__main__':
    maps(); t = hand_topo(); print(t.nv, [len(l) for l in t.L])
