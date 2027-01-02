"""Transfers CharMorph Vitruvian's limb skin (CC0) onto the left arm, hand and leg of the shared body."""
import functools
import numpy as np, cv2
from scipy import sparse
from scipy.sparse.linalg import factorized
from .geo import *
from . import vitruvian as vit, topo
from .model import model
from .skel import *

FN = dict(thumb='Thumb', idx='Index', fing='Middle', ring='Ring', pinky='Pinky')


def _table(path):
    z = np.load(path); names = [n.split(':')[-1] for n in z['names'].tobytes().decode().split('\0') if n]
    o = np.r_[0, np.cumsum(z['cnt'])]
    return {n: (z['idx'][o[i]:o[i + 1]].astype(int), z['weights'][o[i]:o[i + 1]].astype(float)) for i, n in enumerate(names)}


def rig():
    V = vit.mesh()['V']; jt = _table(f'{vit.D}/joints/Mixamo.npz'); wt = _table(f'{vit.D}/weights/mixamo.npz')
    j = lambda n: np.average(V[jt[n][0]], 0, jt[n][1])
    J = {'uaL': j('LeftShoulder_tail'), 'faL': j('LeftArm_tail'), 'handL': j('LeftForeArm_tail'),
         'thL': j('LeftUpLeg_head'), 'shL': j('LeftUpLeg_tail'), 'ftL': j('LeftLeg_tail'), 'toeL': j('LeftToeBase_head')}
    src = {'uaL': 'LeftArm', 'faL': 'LeftForeArm', 'handL': 'LeftHand', 'thL': 'LeftUpLeg', 'shL': 'LeftLeg', 'ftL': 'LeftFoot', 'toeL': 'LeftToeBase'}
    tips = {}
    for f, n in FN.items():
        for i in (1, 2, 3): J[fb(f, i, 'L')] = j(f'LeftHand{n}{i}_head'); src[fb(f, i, 'L')] = f'LeftHand{n}{i}'
        tips[f + 'L'] = j(f'LeftHand{n}3_tail')
    W = np.zeros((len(V), NBONE))
    for b, n in src.items(): W[wt[n][0], BI[b]] = wt[n][1]
    for k in list(J): J[k[:-1] + 'R'] = J[k] * [-1, 1, 1]
    for k in list(tips): tips[k[:-1] + 'R'] = tips[k] * [-1, 1, 1]
    return J, tips, W


LIMB = ['uaL', 'faL'] + HAND['L'] + ['thL', 'shL', 'ftL', 'toeL']


@functools.lru_cache(None)
def registered():
    """Vitruvian vertices posed and fitted onto the template body. Returns V, T, UV, tile, W."""
    def make():
        b = model(); m = vit.mesh(); V = m['V']; Jv, tv, W = rig()
        J, tips = b.joints(b.B.J); Ag, Av = tpose_rotations(J, tips), tpose_rotations(Jv, tv)
        nxt = {'uaL': 'faL', 'faL': 'handL', 'handL': 'fingL', 'thL': 'shL', 'shL': 'ftL', 'ftL': 'toeL'}
        end = {}
        for f in FINGERS:
            nxt[fb(f, 1, 'L')] = fb(f, 2, 'L'); nxt[fb(f, 2, 'L')] = fb(f, 3, 'L'); end[fb(f, 3, 'L')] = (tv[f + 'L'], tips[f + 'L'])
        for k, c in nxt.items(): end[k] = (Jv[c], J[c])
        tot = W.sum(1); Wn = W / np.maximum(tot, 1e-6)[:, None]
        X = np.zeros_like(V)
        for k in LIMB:
            w = Wn[:, BI[k]]; s = w > 0
            if not s.any(): continue
            R = Ag[k].T @ Av[k]
            if k in end:
                a, c = end[k]; dv, dg = R @ (a - Jv[k]), c - J[k]
                R = swing(dv, dg) @ R; ax = norm(dg); sc = np.linalg.norm(dg) / np.linalg.norm(dv)
            else: ax, sc = np.array([0, 0, 1.]), 1.0
            rad = np.clip(sc, 0.85, 1.15)
            M = rad * np.eye(3) + (sc - rad) * np.outer(ax, ax)
            X[s] += ((V[s] - Jv[k]) @ (M @ R).T + J[k]) * w[s, None]
        keep = (tot[m['T']] > 0.5).all(1) & np.isin(m['tile'], (1003, 1004))
        T, U, tile = m['T'][keep], m['UV'][keep], m['tile'][keep]
        ids, TT = submesh(T); X0 = X[ids]; Wv = Wn[ids]
        gw = wsum(b.W, LIMB); GT = b.skinT[(gw[b.skinT] > 0.3).all(1)]
        S = Surface(b.B.V, GT)
        # match only within the same digit
        def lab(Q):
            cols = [wsum(Q, [fb(f, i, 'L') for i in (1, 2, 3)]) for f in FINGERS]
            return np.stack(cols + [wsum(Q, ['handL']), wsum(Q, ['uaL', 'faL']), wsum(Q, ['thL', 'shL', 'ftL', 'toeL'])], 1)
        lv, lg = lab(Wv), lab(b.W)
        A = adjacency(TT, len(ids)); L = (sparse.diags(np.asarray(A.sum(1)).ravel()) - A).tocsr()
        D = np.zeros_like(X0)
        for st, lim in ((60, 0.04), (25, 0.03), (10, 0.02), (5, 0.015), (3, 0.01)):
            P = X0 + D; N = vnormals(P, TT); ti, bw, d = S.closest(P, N, 24)
            agree = (S.interp(lg, ti, bw) * lv).sum(1)
            w = ((d < lim) & (agree > 0.3) & ((S.FN[ti] * N).sum(1) > 0.3)).astype(float)
            sol = factorized((sparse.diags(w + 1e-3) + st * L).tocsc())
            D = np.stack([sol(w * (S.point(ti, bw) - X0)[:, i]) for i in range(3)], 1)
        return X0 + D, TT, U, tile, lv
    return cached('vitbody1', make)


def body_map(n):
    """UV raster of the left side and trunk of the body layout, as bodyskin uses it."""
    b = model(); V = b.B.V; T, U = topo.body_layout()
    keep = (V[T].mean(1)[:, 0] > 0) | (U.mean(1)[:, 0] < 0.5) & (U.mean(1)[:, 1] < 0.52)
    T, U = T[keep], U[keep]; src, uv, TT = split_uv(T, U); m = UVMap(uv, TT, n); m.ST = T
    return m


def transfer(n=2048):
    """Returns relative colour (linear ratio), relief and confidence in the body layout."""
    b = model(); X, T, U, tile, lv = registered(); m = body_map(n)
    P = m.get(b.B.V, m.ST); N = norm(m.get(vnormals(b.B.V, b.skinT), m.ST))
    cols = [wsum(b.W, [fb(f, i, 'L') for i in (1, 2, 3)]) for f in FINGERS]
    lg = np.stack(cols + [wsum(b.W, ['handL']), wsum(b.W, ['uaL', 'faL']), wsum(b.W, ['thL', 'shL', 'ftL', 'toeL'])], 1)
    G = m.get(lg, m.ST)
    col = np.ones((len(P), 3)); h = np.zeros(len(P)); conf = np.zeros(len(P))
    # search per digit beyond the knuckles so neighbouring fingers cannot trade texels
    own = np.where(G[:, :5].max(1) > 0.8, G[:, :5].argmax(1), np.where(G[:, 7] > 0.5, 7, 5))
    for grp in ([0], [1], [2], [3], [4], [5], [7]):
        sel = np.where((own == grp[0]) & (G.sum(1) > 0.5))[0]
        g2 = [5, 6] if grp == [5] else grp
        tk = np.where(lv[T][:, :, g2].sum(2).mean(1) > 0.1)[0]
        if not len(sel) or not len(tk): continue
        S = Surface(X, T[tk]); ti, bw, d = S.closest(P[sel], N[sel], 24); ti = tk[ti]
        uv = (U[ti] * bw[..., None]).sum(1); conf[sel] = ss(0.012, 0.004, d)
        for t in np.unique(tile[ti]):
            k = tile[ti] == t; c, r = _maps(int(t))
            col[sel[k]] = sample(c, uv[k]); h[sel[k]] = sample(r, uv[k])
    return m.img(col, 1.0), m.img(h), m.img(conf)


@functools.lru_cache(None)
def _maps(t):
    c = vit.tex(f'Light_Skin_Color.{t}', 4096); r = vit.tex(f'Skin_Height.{t}', 4096)
    return c, r - cv2.GaussianBlur(r, (0, 0), 30)
