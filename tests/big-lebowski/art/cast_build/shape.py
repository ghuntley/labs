"""Semantic control of GNM bodies and heads."""
import functools
import numpy as np
from geo import *
import gnm, mh
from rig import *
from body import body, corr, from_mh

NC = 50


@functools.lru_cache(None)
def body_measures():
    """Linear measurements (name -> weight matrix [n,3]) over GNM body vertices."""
    b = body(); B = b.B; V = B.V; n = b.n
    tor = (wsum(b.W, TORSO + ['thighL', 'thighR']) > 0.7) & b.skin & (np.abs(V[:, 0]) < 0.25) & (wsum(b.W, ARM["L"] + ARM["R"] + HAND["L"] + HAND["R"]) < 0.1)
    J, _ = b.joints(B.J, V)
    M = {}

    def band(y, h=0.015): return np.where(tor & (np.abs(V[:, 1] - y) < h))[0]

    def ext(idx, ax, sg, k=6):
        o = idx[np.argsort(-sg * V[idx, ax])[:k]]; return o

    def span(name, idx, ax):
        w = np.zeros((n, 3)); hi, lo = ext(idx, ax, 1), ext(idx, ax, -1)
        w[hi, ax] += 1 / len(hi); w[lo, ax] -= 1 / len(lo); M[name] = w

    def one(name, idx, ax, sg):
        w = np.zeros((n, 3)); o = ext(idx, ax, sg); w[o, ax] = sg / len(o); M[name] = w

    span('waist', band(1.09), 0); span('belly', band(1.0), 2); span('hip', band(0.86, 0.02), 0); span('seat', band(0.86, 0.02), 2)
    span('chest', band(1.25), 0); span('chestd', band(1.24), 2); span('ribs', band(1.17), 0); span('ribsd', band(1.17), 2)
    span('shoulders', np.where(b.skin & (np.abs(V[:, 1] - 1.36) < 0.015) & (np.abs(V[:, 0]) < 0.3))[0], 0)
    # bust: protrusion of the breast over the sternum and underbust
    w = np.zeros((n, 3))
    for sg in (1, -1):
        k = np.where(tor & (np.abs(V[:, 0] - sg * 0.09) < 0.03) & (np.abs(V[:, 1] - 1.24) < 0.03))[0]
        o = ext(k, 2, 1); w[o, 2] += 0.5 / len(o)
        k = np.where(tor & (np.abs(V[:, 0] - sg * 0.09) < 0.03) & (np.abs(V[:, 1] - 1.16) < 0.01))[0]
        o = ext(k, 2, 1); w[o, 2] -= 0.3 / len(o)
    k = np.where(tor & (np.abs(V[:, 0]) < 0.01) & (np.abs(V[:, 1] - 1.24) < 0.02))[0]; o = ext(k, 2, 1); w[o, 2] -= 0.4 / len(o)
    M['bust'] = w

    def girth(name, a, c, t, bones):
        w = np.zeros((n, 3))
        for s in 'LR':
            p0, p1 = J[a + s], J[c + s]; ax = norm(p1 - p0); L = np.linalg.norm(p1 - p0)
            r = V - p0; u = r @ ax / L; rad = r - np.outer(r @ ax, ax)
            k = np.where((wsum(b.W, [x + s for x in bones]) > 0.6) & (np.abs(u - t) < 0.05) & b.skin)[0]
            w[k] += norm(rad[k]) / len(k) / 2
        M[name] = w
    girth('arm', 'upperArm', 'foreArm', 0.5, ['upperArm']); girth('delt', 'upperArm', 'foreArm', 0.15, ['upperArm', 'shoulder'])
    girth('forearm', 'foreArm', 'hand', 0.3, ['foreArm']); girth('thigh', 'thigh', 'shin', 0.4, ['thigh']); girth('calf', 'shin', 'foot', 0.3, ['shin'])
    girth('knee', 'thigh', 'shin', 0.97, ['thigh', 'shin'])
    k = np.where(b.skin & (np.abs(V[:, 1] - 1.46) < 0.01) & (np.abs(V[:, 0]) < 0.1))[0]
    span('neck', k, 0)
    # overall volume proxy
    N = vnormals(V, b.skinT); k = b.skin & ~b.ishead & ~B.g('left_hand', 'right_hand')
    M['mass'] = N * k[:, None] / k.sum()
    return M


@functools.lru_cache(None)
def body_jac():
    B = gnm.body(); M = body_measures(); names = list(M)
    F = np.stack([M[k].ravel() for k in names], 1).astype(np.float32)
    Jm = (B._IBf[61:61 + NC] @ F).T.astype(float)  # [m, NC]
    base = F.T @ B.V.ravel()
    return names, Jm, base, np.linalg.norm(Jm, axis=1)


def body_coef(spec, reg=0.02, extra=None):
    """spec: measurement -> change in standard deviations."""
    names, Jm, base, sd = body_jac()
    rows = [names.index(k) for k in spec]
    A = Jm[rows] / sd[rows, None]; y = np.array([spec[k] for k in spec])
    prior = np.zeros(NC)
    for i, v in (extra or {}).items(): prior[i] = v
    c = np.linalg.solve(A.T @ A + reg * np.eye(NC), A.T @ (y - A @ prior)) + prior
    return c


MALE = dict(bust=-2.2, hip=-1.0, shoulders=1.0, waist=0.3, seat=-0.8, arm=0.6, neck=1.0, forearm=0.6)
FEMALE = dict(bust=1.6, hip=0.8, shoulders=-0.8, waist=-1.2, seat=0.6, arm=-0.6, neck=-1.0, forearm=-0.6, chestd=0.3)


def mix(*ds):
    o = {}
    for d, k in ds:
        for a, v in d.items(): o[a] = o.get(a, 0) + v * k
    return o


FAT = dict(mass=1, belly=1.2, waist=1.2, hip=0.8, thigh=0.8, arm=0.8, neck=0.6, chestd=0.6)
MUSCLE = dict(shoulders=1, delt=1.2, arm=1.2, forearm=0.8, chest=0.8, chestd=0.8, neck=0.8, thigh=0.5, calf=0.5, waist=-0.2, belly=-0.5)


# ------------------------------------------------------------------ faces
NF = 120


@functools.lru_cache(None)
def face_measures():
    H = gnm.head(); V = H.V; n = len(V)
    a = np.loadtxt(f'{SRC}/gnm/gnm/shape/data/landmarks/head_sparse_68.txt')
    li, lw = a[:, 0::2].astype(int), a[:, 1::2]
    M = {}
    ext = H.g('skin_exterior')

    def lm(w, ids, vec):
        ids = np.atleast_1d(ids)
        for i in ids:
            for j, c in zip(li[i], lw[i]): w[j] += np.asarray(vec) * c / len(ids)

    def grp(w, mask, vec):
        k = np.where(mask)[0]; w[k] += np.asarray(vec) / len(k)

    def new(name): M[name] = np.zeros((n, 3)); return M[name]
    X, Y, Z = np.eye(3)
    eyes = [36, 39, 42, 45]
    w = new('width'); lm(w, [16, 15], X); lm(w, [0, 1], -X)
    w = new('jaw'); lm(w, [12, 13], X); lm(w, [4, 3], -X)
    w = new('chinw'); lm(w, [10], X); lm(w, [6], -X)
    w = new('length'); lm(w, eyes, Y); lm(w, [8], -Y)
    w = new('chin'); lm(w, [57], Y); lm(w, [8], -Y)
    w = new('chinout'); lm(w, [8], Z); lm(w, [33], -Z)
    w = new('nosel'); lm(w, [27], Y); lm(w, [33], -Y)
    w = new('nosew'); lm(w, [35], X); lm(w, [31], -X)
    w = new('noseout'); lm(w, [30], Z); lm(w, [31, 35], -Z)
    w = new('bridge'); lm(w, [28], Z); lm(w, [39, 42], -Z)
    w = new('hump'); lm(w, [28], Z); lm(w, [27], -Z * 0.5); lm(w, [30], -Z * 0.5)
    w = new('tipup'); lm(w, [30], Y); lm(w, [33], -Y)
    w = new('mouthw'); lm(w, [54], X); lm(w, [48], -X)
    w = new('lips'); lm(w, [51], Y); lm(w, [62], -Y); lm(w, [66], Y); lm(w, [57], -Y)
    w = new('lipout'); lm(w, [51, 57], Z); lm(w, [8], -Z * 0.5); lm(w, [33], -Z * 0.5)
    w = new('philtrum'); lm(w, [33], Y); lm(w, [51], -Y)
    w = new('eyew'); lm(w, [45], X); lm(w, [42], -X); lm(w, [39], X); lm(w, [36], -X)
    w = new('eyeh'); lm(w, [37, 38, 43, 44], Y); lm(w, [40, 41, 46, 47], -Y)
    w = new('eyegap'); lm(w, [42], X); lm(w, [39], -X)
    w = new('tilt'); lm(w, [36, 45], Y); lm(w, [39, 42], -Y)
    w = new('browh'); lm(w, [18, 19, 20, 23, 24, 25], Y); lm(w, eyes, -Y)
    w = new('browout'); lm(w, [19, 20, 23, 24], Z); lm(w, [39, 42], -Z)
    w = new('depth'); lm(w, [30], Z); lm(w, [0, 16], -Z)
    w = new('corner'); lm(w, [48, 54], Y); lm(w, [62, 66], -Y)
    for name, g, vec in [('cheekb', 'zygomatic_region', (0.7, 0.2, 0.7)), ('cheek', 'cheek_region', (0.8, 0, 0.6)), ('jowl', 'parotid_region', (1, -0.3, 0.2))]:
        w = new(name); grp(w, H.g('left_' + g), vec); grp(w, H.g('right_' + g), np.array(vec) * [-1, 1, 1])
        lm(w, [0, 16, 27], (0, -2 * vec[1], -2 * vec[2]))
    w = new('skullw'); grp(w, ext & (V[:, 1] > 0.33) & (V[:, 1] < 0.36) & (V[:, 0] > 0.06), X); grp(w, ext & (V[:, 1] > 0.33) & (V[:, 1] < 0.36) & (V[:, 0] < -0.06), -X)
    w = new('skullh'); grp(w, ext & (V[:, 1] > 0.395), Y); lm(w, eyes, -Y)
    w = new('forehead'); grp(w, ext & (np.abs(V[:, 0]) < 0.02) & (np.abs(V[:, 1] - 0.36) < 0.01) & (V[:, 2] > 0.08), Z); lm(w, [27], -Z)
    w = new('ears'); grp(w, H.g('ears') & (V[:, 0] > 0.085), X); grp(w, H.g('ears') & (V[:, 0] < -0.085), -X)
    w = new('neckw'); grp(w, ext & (np.abs(V[:, 1] - 0.17) < 0.01) & (V[:, 0] > 0.045), X); grp(w, ext & (np.abs(V[:, 1] - 0.17) < 0.01) & (V[:, 0] < -0.045), -X)
    w = new('dblchin'); grp(w, ext & (np.abs(V[:, 0]) < 0.015) & (np.abs(V[:, 2] - 0.085) < 0.01) & (V[:, 1] < 0.2), (0, -0.7, 0.7)); lm(w, [8], (0, 0.7, -0.7))
    w = new('size'); grp(w, ext & (V[:, 1] > 0.395), Y); lm(w, [8], -Y); lm(w, [16], X); lm(w, [0], -X)
    return M


@functools.lru_cache(None)
def face_jac():
    H = gnm.head(); M = face_measures(); names = list(M)
    F = np.stack([M[k].ravel() for k in names], 1).astype(np.float32)
    Jm = (H._IBf[:NF] @ F).T.astype(float)
    return names, Jm, np.linalg.norm(Jm, axis=1)


ADJ, VAR = 1.5, 1.35


def face_coef(male=1.0, eth=None, seed=0, var=0.8, gain=1.3, reg=0.15, **adj):
    """Identity coefficients: class mean pushed out by `gain`, a seeded individual, and semantic adjustments in sd."""
    mean = _mean(round(male, 2), tuple(sorted((eth or {'wh': 1}).items())))
    ind = gnm.identity(male, eth, seed) - mean
    c = mean * gain + ind * var * VAR
    c[170:] *= 0.3
    if adj:
        names, Jm, sd = face_jac(); rows = [names.index(k) for k in adj]
        A = Jm[rows] / sd[rows, None]; y = np.array(list(adj.values()), float) * ADJ
        c[:NF] += np.linalg.solve(A.T @ A + reg * np.eye(NF), A.T @ y)
    return c


@functools.lru_cache(None)
def _mean(male, eth): return gnm.mean_identity(male, dict(eth))


# ------------------------------------------------------------------ assembled bodies
def skel_coef(height=0.0, shoulders=0.0, hips=0.0, legs=0.0, arms=0.0, neck=0.0, torso=0.0, hands=0.0):
    """Skeletal edits in standard deviations (correlated) plus direct per-bone edits (fractions)."""
    B = gnm.body(); M = B.z['skeletal_pca_mapping'].astype(float); names = B.inames[:61]
    z = np.zeros(61); z[0] = height
    s = z @ M
    def add(key, v):
        for i, n in enumerate(names):
            if n.endswith(key): s[i] += v
    add('_arm', shoulders); add('_leg', hips)
    add('_knee', legs); add('_foot', legs); add('_elbow', arms); add('_hand', arms)
    add('skel_head', neck)
    for k in ('spine_1', 'spine_2', 'spine_3'): add(k, torso)
    for i, n in enumerate(names):
        if '_hand_' in n: s[i] += hands
    return s


@functools.lru_cache(None)
def _mh_ref():
    b = body(); J, tips = b.joints(b.B.J, b.B.V)
    return from_mh(b.mh_posed(b.M.shape(mh.macro(0.5)) * 0.1, J, tips))


def mh_detail(spec):
    """Shape change of a MakeHuman recipe relative to the neutral body, on GNM vertices."""
    b = body(); J, tips = b.joints(b.B.J, b.B.V)
    return from_mh(b.mh_posed(b.M.shape(spec) * 0.1, J, tips)) - _mh_ref()


def gauss(V, c, r):
    return np.exp(-(((V - np.asarray(c)) / np.asarray(r)) ** 2).sum(1))


def make_body(sex=1.0, fat=0.0, muscle=0.0, adj=None, skel=None, detail=None, detail_k=1.0, define=0.0, child=0.0, height=1.75, paunch=0.0):
    """Returns dict(V, J, tips, A, JT) in bind pose, scaled to `height`, feet on y=0."""
    b = body(); B = b.B
    spec = mix((MALE, sex), (FEMALE, 1 - sex), (FAT, fat), (MUSCLE, muscle), (adj or {}, 1))
    e = np.zeros(352); e[61:61 + NC] = body_coef(spec, reg=0.03)
    e0 = e.copy(); e[:61] = skel_coef(**(skel or {}))
    V = B.shape(e0)
    T0 = B.V
    bodym = (b.skin & ~b.ishead).astype(float)
    handm = B.g('left_hand', 'right_hand').astype(float)
    keep = smooth(bodym * (1 - handm), b.A, 6)
    if detail:
        D = mh_detail(detail) * detail_k
        D = smooth(D, b.A, 8) * keep[:, None]
        V = V + D
    N = vnormals(V, b.skinT)
    if define:
        V = V + N * (muscle_relief(T0, N) * define * keep)[:, None]
    # tasteful, non-anatomical groin and chest
    g = np.clip(gauss(T0, [0, 0.80, 0.10], [0.07, 0.07, 0.09]) * 1.6, 0, 1) * bodym
    V = V + (smooth(V, b.A, 60, 0.6) - V) * g[:, None]
    V = V - N * (gauss(T0, [0, 0.81, 0.13], [0.05, 0.05, 0.06]) * 0.012 * bodym)[:, None]
    for sg in (1, -1):
        g = np.clip(gauss(T0, [sg * 0.095, 1.245, 0.16], [0.03, 0.03, 0.05]) * 1.5, 0, 1)
        V = V + (smooth(V, b.A, 12, 0.6) - V) * (g * 0.8)[:, None]
    if paunch:  # a soft middle-aged belly
        g = np.exp(-((T0[:, 1] - 1.05) / 0.2) ** 2) * smooth(wsum(b.W, TORSO + ['thighL', 'thighR']), b.A, 6) * keep
        g = g * (0.35 + 0.65 * ss(-0.06, 0.12, T0[:, 2])) * ss(0.84, 0.95, T0[:, 1])
        d = norm(np.stack([T0[:, 0] * 0.8, 0 * T0[:, 1], T0[:, 2] - 0.0], 1))
        V = V + d * (g * paunch)[:, None]
    # skeletal change
    V = V + (B.shape(e) - B.shape(e0))
    Jg = B.joints(e)
    J, tips = b.joints(Jg, V)
    if child: V, J, tips = childify(V, J, tips, child)
    return finish_body(V, J, tips, height)


def muscle_relief(V, N):
    """Gentle displacement (metres) sharpening an athletic torso, in template coordinates."""
    b = body(); x, y, z = V.T; ax = np.abs(x); d = np.zeros(len(V))
    front = ss(0.02, 0.08, z); back = ss(0.0, -0.05, z)
    tor = wsum(b.W, TORSO)
    # pectoral lower edge
    edge = 1.205 + 0.5 * np.maximum(ax - 0.06, 0) ** 2 * 6
    d += 0.006 * np.exp(-(((ax - 0.085) / 0.05) ** 2 + ((y - 1.255) / 0.04) ** 2)) * front
    d -= 0.004 * np.exp(-((y - edge) / 0.008) ** 2) * ss(0.16, 0.12, ax) * ss(0.0, 0.03, ax) * front
    d -= 0.003 * np.exp(-(x / 0.008) ** 2) * ss(1.0, 1.04, y) * ss(1.32, 1.28, y) * front
    # abdominals
    for yy in (1.165, 1.115, 1.065):
        d += 0.0035 * np.exp(-(((ax - 0.035) / 0.022) ** 2 + ((y - yy) / 0.018) ** 2)) * front
    d -= 0.003 * np.exp(-((ax - 0.075 - (1.1 - y) * 0.1) / 0.01) ** 2) * ss(0.95, 1.02, y) * ss(1.2, 1.15, y) * front
    # obliques / v line
    vl = 0.02 + (y - 0.86) * 0.75
    d -= 0.004 * np.exp(-((ax - vl) / 0.012) ** 2) * ss(0.86, 0.9, y) * ss(1.02, 0.98, y) * front
    # spine groove and lats
    d -= 0.005 * np.exp(-(x / 0.012) ** 2) * ss(0.95, 1.05, y) * ss(1.42, 1.36, y) * back
    d += 0.008 * np.exp(-(((ax - 0.15) / 0.04) ** 2 + ((y - 1.22) / 0.07) ** 2)) * back
    d += 0.005 * np.exp(-(((ax - 0.09) / 0.05) ** 2 + ((y - 1.42) / 0.03) ** 2)) * back  # traps
    d *= tor
    J, _ = b.joints(b.B.J, V)
    for s in 'LR':
        a, c = J['upperArm' + s], J['foreArm' + s]
        w = wsum(b.W, ['upperArm' + s, 'shoulder' + s])
        d += 0.006 * gauss(V, lerp(a, c, 0.12) + [0, 0.03, 0], 0.06) * w
        d += 0.005 * gauss(V, lerp(a, c, 0.55) + [0, 0.0, 0.035], 0.05) * w
        d += 0.004 * gauss(V, lerp(a, c, 0.45) + [0, 0.0, -0.035], 0.05) * w
    return smooth(d, b.A, 3)


def childify(V, J, tips, k):
    """Re-proportion an adult body toward a child by scaling bone segments."""
    b = body()
    child_of = {'hips': 'spine', 'spine': 'chest', 'chest': 'upperChest', 'upperChest': 'neck', 'neck': 'head'}
    for s in 'LR':
        child_of.update({'shoulder' + s: 'upperArm' + s, 'upperArm' + s: 'foreArm' + s, 'foreArm' + s: 'hand' + s, 'thigh' + s: 'shin' + s, 'shin' + s: 'foot' + s, 'foot' + s: 'toe' + s})
    L = {'hips': 0.97, 'spine': 0.95, 'chest': 0.95, 'upperChest': 0.93, 'neck': 0.9, 'shoulder': 0.9, 'upperArm': 0.93, 'foreArm': 0.92, 'thigh': 0.93, 'shin': 0.93}
    G = {'head': 1.24}
    def key(n): return n[:-1] if n[-1] in 'LR' and n not in L and n not in G else n
    S, P = {}, {}
    for n in BONES[:NCANON]:
        if n == 'jaw': continue
        p = PARENT[n]; kk = key(n)
        if n.startswith('eye'): S[n] = S['head']; P[n] = P['head'] + S['head'] @ (J[n] - J['head']); continue
        if n in child_of:
            ax = norm(J[child_of[n]] - J[n]); l = lerp(1, L.get(kk, 1.0), k); r = lerp(1, 1.0 if kk in ('hips', 'spine', 'chest', 'upperChest') else 1.05, k)
            S[n] = np.eye(3) * r + (l - r) * np.outer(ax, ax)
        elif kk == 'head': S[n] = np.eye(3) * lerp(1, G['head'], k)
        elif kk == 'toe': S[n] = S[p]
        elif kk == 'hand': S[n] = np.eye(3) * lerp(1, 1.0, k)
        else: S[n] = S[p]
        P[n] = J[n].copy() if p is None else P[p] + S[p] @ (J[n] - J[p])
    M = np.zeros((NBONE, 3, 4))
    for n in S: M[BI[n], :, :3] = S[n]; M[BI[n], :, 3] = P[n] - S[n] @ J[n]
    out = lbs(V, b.W, M)
    t2 = {f + s: P[f + '3' + s] + S[f + '3' + s] @ (tips[f + s] - J[f + '3' + s]) for f in FINGERS for s in 'LR'}
    return out, P, t2


def finish_body(V, J, tips, height):
    b = body()
    J = {k: v.copy() for k, v in J.items()}
    # straighten the legs into the bind pose
    A = tpose_rotations(J, tips)
    M = np.zeros((NBONE, 3, 4)); M[:, :, :3] = np.eye(3)
    for s in 'LR':
        P = {'thigh' + s: J['thigh' + s]}
        for n, c in (('thigh', 'shin'), ('shin', 'foot'), ('foot', 'toe'), ('toe', None)):
            bn = n + s; M[BI[bn], :, :3] = A[bn]; M[BI[bn], :, 3] = P[bn] - A[bn] @ J[bn]
            if c: P[c + s] = P[bn] + A[bn] @ (J[c + s] - J[bn])
        J.update(P)
    V = lbs(V, b.W, M)
    lo, hi = V[b.skin, 1].min(), V[b.skin, 1].max(); k = height / (hi - lo)
    off = np.array([0, lo, J['hips'][2]])
    f = lambda q: (q - off) * k
    V = f(V); J = {n: f(p) for n, p in J.items()}; tips = {n: f(p) for n, p in tips.items()}
    J['jaw'] = J['head'] + np.array([0, 0.03, 0.0]) * k
    # spread the spine joints like the reference rig
    A = tpose_rotations(J, tips)
    JT = tpose_joints(J, A)
    return dict(V=V, J=J, tips=tips, A=A, JT=JT, k=k, height=height, off=off)


def to_t(bd, V=None, W=None):
    return lbs(bd['V'] if V is None else V, body().W if W is None else W, to_tpose_mats(bd['J'], bd['A'], bd['JT']))


def from_t(bd, V, W):
    M = np.zeros((NBONE, 3, 4))
    for n in BONES[:NCANON]:
        R = bd['A'][n].T; M[BI[n], :, :3] = R; M[BI[n], :, 3] = bd['J'][n] - R @ bd['JT'][n]
    return lbs(V, W, M)


def posed(bd, local, V=None, W=None):
    """Preview a pose given local T-pose rotations."""
    R, P = pose_mats(bd['JT'], local)
    M = np.zeros((NBONE, 3, 4))
    for n in BONES[:NCANON]:
        Q = R[n] @ bd['A'][n]; M[BI[n], :, :3] = Q; M[BI[n], :, 3] = P[n] - Q @ bd['J'][n]
    return lbs(bd['V'] if V is None else V, body().W if W is None else W, M)


def stand():
    return {'upperArmL': rot([0, 0, 1], -1.3), 'upperArmR': rot([0, 0, 1], 1.3), 'foreArmL': rot([0, 1, 0], -0.2), 'foreArmR': rot([0, 1, 0], 0.2)}
