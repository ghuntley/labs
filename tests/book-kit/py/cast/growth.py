"""Child and teen proportions, measured from MakeHuman's age targets and carried onto the shared topology.

The change from a neutral adult MakeHuman body to one of a given age is measured per limb (length and
girth) and along the trunk (width and depth at each level), then applied to the shared topology. The
covered part of the result is replaced by the smooth form of loose clothing."""
import functools, os
import numpy as np
from .geo import *
from . import mh
from .model import model, MMAP
from .skel import *

LIMBS = ('ua', 'fa', 'hand', 'th', 'sh', 'ft')
SEGS = ['trunk', 'neck', 'head'] + [n + s for s in 'LR' for n in LIMBS]


def seg_of(b):
    if b in SEGS: return b
    if b in ('hips', 'spine', 'chest', 'chest2', 'clavL', 'clavR'): return 'trunk'
    if b.startswith('toe'): return 'ft' + b[-1]
    if b.startswith('eye') or b == 'jaw': return 'head'
    return 'hand' + b[-1]


def seg_weights(W):
    out = np.zeros((len(W), len(SEGS)))
    for i, b in enumerate(BONES[:W.shape[1]]):
        if W[:, i].any(): out[:, SEGS.index(seg_of(OWNER.get(b, b)))] += W[:, i]
    return out


def mh_age(age, male=0.5, weight=0.0, muscle=0.0, race=(1, 1, 1)):
    """MakeHuman macro targets for an age in years, blended as MakeHuman does (1 baby, 11 child, 25 adult)."""
    a = np.clip((age - 1) / 10 * 0.1875 if age < 11 else 0.1875 + (age - 11) / 14 * 0.3125, 0, 0.5)
    mix = {'baby': 1 - a / 0.1875, 'child': a / 0.1875} if a < 0.1875 else {'child': 1 - (a - 0.1875) / 0.3125, 'young': (a - 0.1875) / 0.3125}
    mu = 'maxmuscle' if muscle > 0 else 'minmuscle'; wt = 'maxweight' if weight > 0 else 'minweight'
    m_, w_ = abs(muscle), abs(weight)
    combos = [('averagemuscle', 'averageweight', (1 - m_) * (1 - w_)), (mu, 'averageweight', m_ * (1 - w_)), ('averagemuscle', wt, (1 - m_) * w_), (mu, wt, m_ * w_)]
    s = {}
    def add(k, w):
        if w > 1e-3 and os.path.exists(f'{mh.DATA}/targets/macrodetails/{k}.target.gz'): s['macrodetails/' + k] = s.get('macrodetails/' + k, 0) + w
    for sex, sw in (('male', male), ('female', 1 - male)):
        for ag, aw in mix.items():
            k = sw * aw
            for r, rw in zip(('caucasian', 'asian', 'african'), race): add(f'{r}-{sex}-{ag}', k * rw / sum(race))
            for m, w, cw in combos: add(f'universal-{sex}-{ag}-{m}-{w}', k * cw)
    return s


@functools.lru_cache(None)
def _mw(): return seg_weights(model().WM)


def mh_t(spec):
    """MakeHuman body in T-pose, normalised to unit height with the hips over the origin."""
    b = model(); v = b.M.shape(spec) * 0.1
    J, tips = b.mjoints(v); A = tpose_rotations(J, tips); JT = tpose_joints(J, A)
    M = np.zeros((NBONE, 3, 4))
    for n in MMAP: M[BI[n], :, :3] = A[n]; M[BI[n], :, 3] = JT[n] - A[n] @ J[n]
    V = lbs(v, b.WM, M)
    lo, hi = V[:mh.NB, 1].min(), V[:mh.NB, 1].max(); h = hi - lo; o = np.array([0, lo, JT['hips'][2]])
    return (V - o) / h, {k: (p - o) / h for k, p in JT.items()}, h


@functools.lru_cache(None)
def _ref(): return mh_t(mh_age(25, 0.5))


def _scale(X, Y, w):
    w = w / w.sum(); xc, yc = X - w @ X, Y - w @ Y
    return (w[:, None] * xc * yc).sum(0) / np.maximum((w[:, None] * xc * xc).sum(0), 1e-12)


LEVELS = np.linspace(-0.15, 1.0, 12)   # along the trunk, 0 at the hip joints and 1 at the shoulders


def _trunk(P, J, k):
    """Half width, front and back of the trunk at each level."""
    y0, y1 = J['thL'][1], J['uaL'][1]; out = []
    for l in LEVELS:
        m = k & (np.abs(P[:, 1] - (y0 + l * (y1 - y0))) < 0.012) & (np.abs(P[:, 0]) < J['uaL'][0] * 1.05 + 0.02)
        q = P[m] if m.sum() > 8 else P[k][np.argsort(np.abs(P[k, 1] - (y0 + l * (y1 - y0))))[:40]]
        out.append([np.percentile(np.abs(q[:, 0]), 97), np.percentile(q[:, 2], 97), np.percentile(q[:, 2], 3)])
    return np.array(out)


def change(age, male, weight=0.0, muscle=0.0):
    X, J0, _ = _ref(); Y, J1, _ = mh_t(mh_age(age, male, weight, muscle))
    W = _mw()[:mh.NB]; X, Y = X[:mh.NB], Y[:mh.NB]
    S = {}
    for n in LIMBS:
        s = 0
        for sd in 'LR':
            i = SEGS.index(n + sd); k = W[:, i] > 0.5; s = s + _scale(X[k], Y[k], W[k, i]) / 2
        s = np.clip(s, 0.75, 1.35)
        if n in ('hand', 'ft'): s = np.full(3, s.mean())
        S[n + 'L'] = S[n + 'R'] = s
    k = W[:, 2] > 0.8; S['head'] = np.full(3, np.clip(_scale(X[k], Y[k], W[k, 2]).mean(), 0.9, 1.5))
    k = (W[:, 0] > 0.6) | ((W[:, 0] + W[:, SEGS.index('thL')] + W[:, SEGS.index('thR')] > 0.9) & (X[:, 1] > J0['thL'][1] - 0.06))
    A, B = _trunk(X, J0, k), _trunk(Y, J1, k)
    from scipy.ndimage import gaussian_filter1d
    ratio = np.c_[B[:, 0] / A[:, 0], (B[:, 1] - B[:, 2]) / (A[:, 1] - A[:, 2])]
    ratio = gaussian_filter1d(np.clip(ratio, 0.8, 1.3), 1.2, axis=0, mode='nearest')
    shift = gaussian_filter1d((B[:, 1] + B[:, 2]) / 2 - (A[:, 1] + A[:, 2]) / 2, 1.5, mode='nearest')
    # the youngest source is a toddler's; keep a preschooler's trunk upright and less deep
    small = float(ss(9, 4, age))
    ratio[:, 1] = 1 + (ratio[:, 1] - 1) * (1 - 0.45 * small); shift = shift * (1 - 0.6 * small)
    return S, ratio, shift, J0, J1


@functools.lru_cache(None)
def _gw(): return seg_weights(model().W)


def grow(V, J, tips, age, male, weight=0.0, muscle=0.0):
    """V, J, tips: neutral adult in T-pose (any scale). Returns the grown body in the same units."""
    b = model(); S, ratio, shift, J0, J1 = change(age, male, weight, muscle)
    lo, hi = V[b.skin, 1].min(), V[b.skin, 1].max(); h = hi - lo; o = np.array([0, lo, J['hips'][2]])
    n_ = lambda p: (p - o) / h
    X = n_(V); W = _gw(); G = {k: n_(v) for k, v in J.items()}
    d = lambda n: J1[n] - J0[n]
    # trunk: piecewise vertical remap through hip, shoulder and neck joints
    ys0 = np.array([G['thL'][1], G['uaL'][1], G['neck'][1]]); ys1 = ys0 + [d('thL')[1], d('uaL')[1], d('neck')[1]]
    zc = G['spine'][2]
    def trunk(P):
        P = np.atleast_2d(P); y = P[:, 1]
        ny = np.interp(y, ys0, ys1) + np.minimum(y - ys0[0], 0) + np.maximum(y - ys0[-1], 0)
        l = (y - ys0[0]) / (ys0[1] - ys0[0])
        rx, rz, sz = (np.interp(l, LEVELS, c) for c in (ratio[:, 0], ratio[:, 1], shift))
        return np.c_[P[:, 0] * rx, ny, zc + (P[:, 2] - zc) * rz + sz]
    F = {'trunk': trunk}
    def seg(n, anchor, target, s):
        a0 = G[anchor]; F[n] = lambda P, a0=a0, t=target, s=s: (np.atleast_2d(P) - a0) * s + t
    # head keeps its place relative to the shoulders; the neck spans the gap
    hs = S['head'][0]
    eye0 = (G['eyeL'] + G['eyeR']) / 2; eye1 = eye0 + [0, d('eyeL')[1], d('eyeL')[2]]
    F['head'] = lambda P: (np.atleast_2d(P) - eye0) * hs + eye1
    n0, n1 = G['neck'], trunk(G['neck'])[0]; h1 = F['head'](G['head'])[0]
    ky = (h1[1] - n1[1]) / (G['head'][1] - n0[1]); kr = lerp(1.0, hs, 0.2) * (1 - 0.12 * float(ss(12, 4, age)))
    F['neck'] = lambda P: (np.atleast_2d(P) - n0) * [kr, ky, kr] + n1 + (h1 - n1 - (G['head'] - n0) * [kr, ky, kr]) * np.clip((np.atleast_2d(P)[:, 1:2] - n0[1]) / (G['head'][1] - n0[1]), 0, 1)
    for sd in 'LR':
        for chain in (('ua', 'fa', 'hand'), ('th', 'sh', 'ft')):
            root = chain[0] + sd; t = G[root] + d(root) * [1, 1, 0.5]
            for i, c in enumerate(chain):
                n = c + sd; seg(n, n, t, S[n])
                if i + 1 < len(chain): t = F[n](G[chain[i + 1] + sd])[0]
    out = np.zeros_like(X)
    for i, n in enumerate(SEGS):
        k = W[:, i] > 0
        if k.any(): out[k] += F[n](X[k]) * W[k, i:i + 1]
    back = lambda p: p * h + o
    J2 = {n: back(F[seg_of(n)](G[n])[0]) for n in J if n in CANON and n not in DRIVES}
    t2 = {k: back(F['hand' + k[-1]](n_(p))[0]) for k, p in tips.items()}
    return back(out), J2, t2


# ------------------------------------------------------------------ featureless form and modest cover
@functools.lru_cache(None)
def cover_fields(short=False):
    """Signed fields in template space (> 0 inside, metres): shirt and trousers, or shorts to the knee."""
    b = model(); V = b.B.V; J, _ = b.joints(b.B.J); x, y, z = V.T; ax = np.abs(x)
    arm = wsum(b.W, ARM['L'] + ARM['R'] + HAND['L'] + HAND['R'])
    neck = (1.44 - 0.03 * ss(0.0, 0.10, z) * ss(0.10, 0.0, ax)) - y
    neck = np.where(ax > 0.12, 1.0, neck)
    neck = np.where(b.ishead & (y > 1.48), -1.0, neck)
    sleeve = np.full(b.n, 1.0)
    for s, g in (('L', 1), ('R', -1)):
        a = J['fa' + s] - J['ua' + s]; t = (V - J['ua' + s]) @ a / (a @ a)
        k = (x * g > 0) & (arm > 0.3); sleeve[k] = (0.62 - t[k]) * np.linalg.norm(a)
    shirt = np.minimum(np.minimum(neck, sleeve), y - 0.90)
    legs = np.minimum(np.minimum(1.02 - y, y - (0.47 if short else 0.13)), np.where(arm > 0.3, -1.0, 1.0))
    from .anatomy import regions, RI, expand
    torso = np.isin(regions(), [RI[r] for r in expand(['torso', 'shoulder', 'thigh'] + ([] if short else ['knee']))])
    shirt = np.where(torso & (y > 1.0), np.maximum(shirt, 0.03), shirt)
    legs = np.where(torso & (y <= 1.0), np.maximum(legs, 0.03), legs)
    return smooth(np.clip(shirt, -0.2, 0.2), b.A, 6), smooth(np.clip(legs, -0.2, 0.2), b.A, 4)


def covered(short=False):
    s, l = cover_fields(short); return np.maximum(s, l)


def is_short(r):
    c = r.get('cover'); return isinstance(c, dict) and c.get('legs') == 'short'


def _profile(P, c, n=24):
    """Outer radius per angle bin of 2D points around c."""
    q = P - c; a = np.arctan2(q[:, 1], q[:, 0]); r = np.hypot(q[:, 0], q[:, 1])
    i = ((a + np.pi) / (2 * np.pi) * n).astype(int) % n
    out = np.zeros(n); np.maximum.at(out, i, r)
    ok = out > 0
    if ok.sum() < 3: return None
    idx = np.arange(n); return np.interp(idx, idx[ok], out[ok], period=n)


def _eval(prof, a):
    n = len(prof); u = (a + np.pi) / (2 * np.pi) * n - 0.5
    i = np.floor(u).astype(int); f = u - i
    return prof[i % n] * (1 - f) + prof[(i + 1) % n] * f


def _lowpass(prof, k=3):
    F = np.fft.rfft(prof); F[k + 1:] = 0; return np.fft.irfft(F, len(prof))


def envelope(V, J, ease=1.0, cov=None, hang=0.9, k=2, leg_hang=0.86):
    """Replaces the covered surface of a T-posed body with the smooth form of a loose shirt and trousers.
    Nothing of the underlying anatomy survives: each cross-section becomes a low-order oval that hangs
    straight down from the widest point above it."""
    from scipy.ndimage import gaussian_filter1d
    b = model(); T0 = b.B.V; W = b.W
    h = np.ptp(V[b.skin, 1]); u = h / 1.7
    cov = covered() if cov is None else cov; inside = (cov > -0.02) & b.skin
    H_, K_, LH = hang, k, leg_hang
    armw = wsum(W, ARM['L'] + ARM['R'] + HAND['L'] + HAND['R'])
    legw = {s: wsum(W, ['th' + s, 'sh' + s, 'ft' + s, 'toe' + s]) for s in 'LR'}
    out = V.copy(); wsum_ = np.zeros(b.n); acc = np.zeros_like(V)

    def tube(sel, axis, e1, e2, origin, weight, gap, hang=0.0, flare=0.0, bins=28, k=3, keep_min=True):
        """axis points in the direction cloth hangs."""
        idx = np.where(sel & inside)[0]
        if len(idx) < 20: return
        q = V[idx] - origin; t = q @ axis; P = np.c_[q @ e1, q @ e2]
        ts = np.linspace(t.min(), t.max(), bins); dt = ts[1] - ts[0]
        C, R = [], []
        for c in ts:
            m = np.abs(t - c) < dt * 1.2
            if m.sum() < 6: C.append(None); R.append(None); continue
            cc = (P[m].min(0) + P[m].max(0)) / 2; pr = _profile(P[m], cc)
            C.append(cc); R.append(None if pr is None else _lowpass(pr, k))
        ok = [i for i in range(bins) if R[i] is not None]
        C = np.array([C[min(ok, key=lambda j: abs(j - i))] for i in range(bins)]); R = np.array([R[min(ok, key=lambda j: abs(j - i))] for i in range(bins)])
        C = gaussian_filter1d(C, 2.0, axis=0, mode='nearest'); R = gaussian_filter1d(R, 1.5, axis=0, mode='nearest')
        R = R + gap
        for i in range(1, bins):  # cloth falls from the widest section above
            R[i] = np.maximum(R[i], R[i - 1] - (1 - hang) * dt)
        f = (ts - ts[0]) / max(ts[-1] - ts[0], 1e-6); R = R + (flare * f)[:, None]
        fi = np.clip((t - ts[0]) / dt, 0, bins - 1.001); i0 = fi.astype(int); fr = (fi - i0)[:, None]
        c = C[i0] * (1 - fr) + C[i0 + 1] * fr; d = P - c; a = np.arctan2(d[:, 1], d[:, 0])
        r = np.array([_eval(R[i], aa) * (1 - w) + _eval(R[i + 1], aa) * w for i, aa, w in zip(i0, a, fr[:, 0])])
        r0 = np.hypot(d[:, 0], d[:, 1])
        nd = d / np.maximum(r0, 1e-9)[:, None] * r[:, None] + c
        Q = origin + t[:, None] * axis + nd[:, :1] * e1 + nd[:, 1:] * e2
        w = weight[idx]; acc[idx] += Q * w[:, None]; wsum_[idx] += w

    X, Y, Z = np.eye(3)
    y0 = T0[:, 1]
    # trunk, from the chest down past the hips
    trunk_w = (1 - armw) * ss(0.70, 0.84, y0) * ss(1.40, 1.33, y0)
    tube((armw < 0.5) & (y0 > 0.70) & (y0 < 1.40), -Y, X, Z, np.zeros(3), trunk_w, 0.012 * u * ease, hang=H_, k=K_)
    for s, g in (('L', 1), ('R', -1)):
        lw = legw[s] * ss(0.86, 0.72, y0) + (T0[:, 0] * g > 0) * 0
        side = (T0[:, 0] * g > 0) & (armw < 0.5)
        lw = np.where(side, ss(0.86, 0.72, y0), 0.0)
        a = J['th' + s]; ax = norm(J['ft' + s] - a); e1 = norm(np.cross(ax, Z)); e2 = np.cross(ax, e1)
        tube(side & (y0 < 0.86), ax, e1, e2, a, lw, 0.011 * u * ease, hang=LH, flare=0.004 * u, k=K_)
        aw = wsum(W, ARM[s] + HAND[s])
        a = J['ua' + s]; ax = norm(J['fa' + s] - a)
        tube(aw > 0.3, ax, Y, Z, a, ss(0.3, 0.8, aw), 0.010 * u * ease, hang=0.9, flare=0.012 * u * ease, bins=10, k=2)
    has = wsum_ > 1e-6
    # shoulders and anything the tubes miss: heavy smoothing plus ease
    S = smooth(V, b.A, 40, 0.5); N = vnormals(S, b.skinT)
    base = S + N * 0.008 * u * ease
    tgt = (acc + base * np.maximum(1 - wsum_, 0)[:, None]) / np.maximum(wsum_, 1)[:, None]
    k = ss(-0.02, 0.03, cov) * b.skin
    out = lerp(V, tgt, k[:, None])
    out = smooth(out, b.A, 12, 0.5, mask=ss(-0.03, 0.02, cov) * b.skin)
    # legs must not merge
    for s, g in (('L', 1), ('R', -1)):
        m = (T0[:, 0] * g > 0) & (y0 < 0.74) & (k > 0) & (armw < 0.5)
        out[m, 0] = g * np.maximum(out[m, 0] * g, np.minimum(V[m, 0] * g, 0.006 * u))
    return out
