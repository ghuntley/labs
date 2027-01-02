"""Reads captured motion and retargets it onto the shared rig of the cast.
Adapted from tests/the-matrix/anim/retarget.py.

A Take holds world rotations away from the T pose, W[F, 22, 3, 3], the hip position r[F, 3] in hip heights
of the reference body, and hand shapes h[F, 6]: curl of fingers, index and thumb for left then right.
"""
import os, re
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d

SRC = os.environ.get('DF_MOTION', '/tmp/df/src/motion')
TRACKS = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
for s in 'LR': TRACKS += [b + s for b in ('shoulder', 'upperArm', 'foreArm', 'hand')]
for s in 'LR': TRACKS += [b + s for b in ('thigh', 'shin', 'foot', 'toe')]
BI = {b: i for i, b in enumerate(TRACKS)}
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
NB = len(TRACKS)

# The reference body (the cast's `m` form).
_J = {'hips': (0, .946, 0), 'spine': (0, 1.036, -.033), 'chest': (0, 1.182, -.024), 'upperChest': (0, 1.317, -.034), 'neck': (0, 1.521, .009), 'head': (0, 1.619, .051)}
for s, k in (('L', 1), ('R', -1)):
    for b, (x, y, z) in dict(shoulder=(.023, 1.444, .018), upperArm=(.192, 1.413, .015), foreArm=(.45, 1.413, .015), hand=(.718, 1.413, .015),
                             thigh=(.111, .941, -.011), shin=(.111, .505, -.011), foot=(.111, .073, -.011), toe=(.115, .008, .115)).items():
        _J[b + s] = (x * k, y, z)
HIP = .946
J = np.array([_J[b] for b in TRACKS]) / HIP          # in hip heights
OFF = np.array([J[i] - J[PAR[i]] if PAR[i] >= 0 else np.zeros(3) for i in range(NB)])
THIGH, SHIN, ANKLE = J[BI['thighL'], 1] - J[BI['shinL'], 1], J[BI['shinL'], 1] - J[BI['footL'], 1], J[BI['footL'], 1]
UPPER, FORE = J[BI['foreArmL'], 0] - J[BI['upperArmL'], 0], J[BI['handL'], 0] - J[BI['foreArmL'], 0]


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def frame(d, r):
    x = norm(d); r = np.asarray(r, float)
    y = norm(r - x * (r * x).sum(-1, keepdims=True)); return np.stack([x, y, np.cross(x, y)], -1)


def T(m): return np.swapaxes(m, -1, -2)
def quat(M): M = np.asarray(M); return Rot.from_matrix(M.reshape(-1, 3, 3)).as_quat().reshape(M.shape[:-2] + (4,))
def mat(q): q = np.asarray(q); return Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(q.shape[:-1] + (3, 3))
def rvec(v): v = np.asarray(v, float); return Rot.from_rotvec(v.reshape(-1, 3)).as_matrix().reshape(v.shape[:-1] + (3, 3))
def vec(M): M = np.asarray(M); return Rot.from_matrix(M.reshape(-1, 3, 3)).as_rotvec().reshape(M.shape[:-2] + (3,))
def mean_rot(M): return Rot.from_matrix(np.asarray(M).reshape(-1, 3, 3)).mean().as_matrix()
def rx(a): return rvec(np.stack(np.broadcast_arrays(a, 0., 0.), -1))
def ry(a): return rvec(np.stack(np.broadcast_arrays(0., a, 0.), -1))
def rz(a): return rvec(np.stack(np.broadcast_arrays(0., 0., a), -1))
def app(M, v): return np.einsum('...ij,...j->...i', M, v)


def nlerp(a, b, w):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); return norm(a * (1 - w) + b * w)


def slerp(A, B, t): return mat(nlerp(quat(A), quat(B), t))
def part(M, k): return rvec(vec(M) * (np.asarray(k)[..., None] if np.ndim(k) else k))


def swing(a, b):
    a, b = norm(a), norm(b); c = np.cross(a, b); d = (a * b).sum(-1, keepdims=True)
    ang = np.arctan2(np.linalg.norm(c, axis=-1, keepdims=True), d)
    return rvec(norm(c) * ang)


def cont(q):
    q = q.copy()
    for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(-1) < 0] *= -1
    return q


def fk(W, r):
    P = np.zeros(W.shape[:2] + (3,)); P[:, 0] = r
    for i in range(1, NB): P[:, i] = P[:, PAR[i]] + W[:, PAR[i]] @ OFF[i]
    return P


def to_local(W):
    L = W.copy()
    for i in range(1, NB): L[:, i] = T(W[:, PAR[i]]) @ W[:, i]
    return L


def to_world(L):
    W = L.copy()
    for i in range(1, NB): W[:, i] = W[:, PAR[i]] @ L[:, i]
    return W


def subtree(b):
    i = BI[b] if isinstance(b, str) else b; out = [i]
    for j in range(i + 1, NB):
        if PAR[j] in out: out.append(j)
    return out


class Take:
    def __init__(s, W, r, h, fps): s.W, s.r, s.h, s.fps = W, r, h, fps
    def __len__(s): return len(s.r)
    def cut(s, a, b=None): return Take(s.W[a:b].copy(), s.r[a:b].copy(), s.h[a:b].copy(), s.fps)
    def copy(s): return s.cut(0)
    def P(s): return fk(s.W, s.r)
    def turn(s, ang):
        R = ry(ang); s.W = R @ s.W; s.r = s.r @ R.T; return s
    def resample(s, fps):
        n = max(2, int(round((len(s) - 1) / s.fps * fps)) + 1)
        t = np.linspace(0, len(s) - 1, n); i = np.minimum(t.astype(int), len(s) - 2); f = t - i
        q = quat(s.W); L = lambda x: x[i] * (1 - f[:, None]) + x[i + 1] * f[:, None]
        return Take(mat(nlerp(q[i], q[i + 1], f[:, None, None])), L(s.r), L(s.h), fps)
    def mirror(s):
        S = np.diag([-1., 1, 1]); idx = [BI[b[:-1] + ('R' if b[-1] == 'L' else 'L')] if i >= 6 else i for i, b in enumerate(TRACKS)]
        return Take(S @ s.W[:, idx] @ S, s.r @ S, s.h[:, [3, 4, 5, 0, 1, 2]], s.fps)
    def bend(s, b, R):
        """Turn a bone and everything below it in world space."""
        k = subtree(b); s.W[:, k] = (R[:, None] if R.ndim == 3 else R) @ s.W[:, k]


# ------------------------------------------------------------------ two-bone solver
def hinge(kind, s):
    g = 1 if s == 'L' else -1
    return np.cross([g, 0, 0.], [0, 0, 1.]) if kind == 'arm' else np.cross([0, -1, 0.], [0, 0, -1.])


def axis(kind, s): return np.array([1. if s == 'L' else -1., 0, 0]) if kind == 'arm' else np.array([0, -1., 0])


def solve(kind, s, a, target, pole):
    """World rotations of the upper and lower bone that bring the end to `target`."""
    l1, l2 = (UPPER, FORE) if kind == 'arm' else (THIGH, SHIN)
    d = target - a; L = np.clip(np.linalg.norm(d, axis=-1, keepdims=True), .05, (l1 + l2) * .9995); u = norm(d)
    x = (l1 ** 2 + L ** 2 - l2 ** 2) / (2 * L); h = np.sqrt(np.maximum(l1 ** 2 - x ** 2, 0))
    p = norm(pole - u * (pole * u).sum(-1, keepdims=True))
    k = a + u * x + p * h; e = a + u * L
    du, dl = norm(k - a), norm(e - k); hg = norm(np.cross(p, u))
    F = frame(axis(kind, s), hinge(kind, s)).T
    return frame(du, hg) @ F, frame(dl, hg) @ F


def reach(t, kind, s, target, pole=None, keep=True):
    """Move a wrist or ankle of a take onto `target`, keeping the bend plane and the end's orientation."""
    u, l, e = [BI[b + s] for b in (('upperArm', 'foreArm', 'hand') if kind == 'arm' else ('thigh', 'shin', 'foot'))]
    P = t.P(); ax, hg = axis(kind, s), hinge(kind, s)
    if pole is None: pole = np.cross(t.W[:, u] @ ax, t.W[:, u] @ hg)
    U, Lo = solve(kind, s, P[:, u], target, pole)
    # keep the twist the take had about each bone
    cu = T(frame(t.W[:, u] @ ax, t.W[:, u] @ hg)) @ t.W[:, u]
    cl = T(frame(t.W[:, l] @ ax, t.W[:, l] @ hg)) @ t.W[:, l]
    F = frame(ax, hg)
    U2, L2 = U @ F @ cu, Lo @ F @ cl
    if not keep:
        for k in subtree(e): t.W[:, k] = L2 @ T(t.W[:, l]) @ t.W[:, k]
    t.W[:, u], t.W[:, l] = U2, L2


# ------------------------------------------------------------------ calibration
TORSO = ('hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'shoulderR', 'footL', 'footR', 'toeL', 'toeR')
LIMBS = {'arm': ('upperArm', 'foreArm', 'hand'), 'leg': ('thigh', 'shin', 'foot')}


def limb_cal(C, G, P, kind, s):
    u, l, e = (b + s for b in LIMBS[kind])
    du, dl = norm(P[l] - P[u]), norm(P[e] - P[l])
    h = np.cross(du, dl); sel = np.linalg.norm(h, axis=1) > .45
    lu = norm(np.einsum('fji,fj->fi', G[u], du).mean(0)); ll = norm(np.einsum('fji,fj->fi', G[l], dl).mean(0))
    hu = norm(np.einsum('fji,fj->fi', G[u][sel], h[sel]).mean(0)); hl = norm(np.einsum('fji,fj->fi', G[l][sel], h[sel]).mean(0))
    F = frame(axis(kind, s), hinge(kind, s)).T
    C[u] = frame(lu, hu) @ F; C[l] = frame(ll, hl) @ F


def foot_cal(C, G, P, s):
    f = 'foot' + s; d = norm((P['toe' + s] - P[f]).mean(0) * [1, 0, 1]); up = np.array([0, 1., 0])
    fr = np.stack([np.cross(up, d), up, d], 1)
    C[f] = mean_rot(G[f]).T @ fr; C['toe' + s] = mean_rot(G['toe' + s]).T @ fr


def leg_len(P):
    return np.mean([np.linalg.norm(P['shin' + s] - P['thigh' + s], axis=-1).mean() + np.linalg.norm(P['foot' + s] - P['shin' + s], axis=-1).mean() for s in 'LR'])


def make(W, P, k, floor, h, fps):
    W = np.stack([W[b] for b in TRACKS], 1)
    mid = (P['thighL'] + P['thighR']) / 2
    m = mid * k; m[:, 1] = (mid[:, 1] - floor) * k + ANKLE
    r = m - W[:, 0] @ ((OFF[BI['thighL']] + OFF[BI['thighR']]) / 2)
    return Take(W, r, h, fps)


def share_twist(t, k=.5):
    """Give part of the wrist's twist to the forearm."""
    for s in 'LR':
        l, e = BI['foreArm' + s], BI['hand' + s]
        q = quat(T(t.W[:, l]) @ t.W[:, e]); q[q[:, 3] < 0] *= -1
        ang = 2 * np.arctan2(q[:, 0], q[:, 3])
        t.W[:, l] = t.W[:, l] @ rx(ang * k)


# ------------------------------------------------------------------ Rocketbox
RB = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'upperChest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    for a, b in zip(('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'), ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')):
        RB[a + s] = f'{s} {b}'


def load_rb(n):
    d = np.load(f'{SRC}/rbd/{n}.npz'); bn = [str(x) for x in d['bones']]
    R, P = d['R'].astype(float), d['P'].astype(float)
    if R.ndim == 3: R, P = R[None], P[None]
    return {b: R[:, i] for i, b in enumerate(bn)}, {b: P[:, i] for i, b in enumerate(bn)}, float(d['fps']) if 'fps' in d else 30.


_cal = {}


def rb_cal(sex):
    if sex in _cal: return _cal[sex]
    R0, P0, _ = load_rb('Male_Adult_20' if sex == 'm' else 'Female_Adult_07')
    S = {b: R0[RB[b]] for b in TRACKS}; SP = {b: P0[RB[b]] for b in TRACKS}
    C = {b: S[b][0].T.copy() for b in TRACKS}
    smp = [load_rb(f'{sex}_{x}') for x in ('run_neutral', 'walk_neutral', 'gestic_talk_neutral_01', 'sit_chair_idle_neutral_01')]
    G = {b: np.concatenate([x[0][RB[b]][::2] for x in smp]) for b in TRACKS}
    P = {b: np.concatenate([x[1][RB[b]][::2] for x in smp]) for b in TRACKS}
    for s, g in (('L', 1), ('R', -1)):
        foot_cal(C, S, SP, s); limb_cal(C, G, P, 'arm', s); limb_cal(C, G, P, 'leg', s)
        j = lambda f: P0[f'{s} Finger{f}'][0]
        Gh = S['hand' + s][0].T
        C['hand' + s] = frame(Gh @ (j(2) - SP['hand' + s][0]), Gh @ (j(1) - j(4))) @ frame([g, 0, 0.], [0, 0, 1.]).T
    _cal[sex] = (C, (THIGH + SHIN) / leg_len(SP), SP['footL'][0, 1])
    return _cal[sex]


def curl(a, b, c, d, full=2.6):
    u, v, w = norm(b - a), norm(c - b), norm(d - c)
    ang = np.arccos(np.clip((u * v).sum(-1), -1, 1)) + np.arccos(np.clip((v * w).sum(-1), -1, 1))
    return np.clip((ang - .1) / full, 0, 1)


def rocketbox(n):
    C, k, floor = rb_cal(n[0]); R, PP, fps = load_rb(n)
    P = {b: PP[RB[b]] for b in TRACKS}; W = {b: R[RB[b]] @ C[b] for b in TRACKS}
    h = []
    for s in 'LR':
        f = lambda i, full=2.6: curl(P['hand' + s], *(PP[f'{s} Finger{i}{j}'] for j in ('', '1', '2')), full)
        h += [(f(2) + f(3) + f(4)) / 3, f(1), f(0, 1.4)]
    t = make(W, P, k, floor, np.stack(h, 1), fps); share_twist(t, .4)
    return t


# ------------------------------------------------------------------ CMU
def read_bvh(path, fps=30, limit=40):
    head, mot = open(path).read().split('MOTION')
    names, parent, offs, chans, stack, ends = [], [], [], [], [], {}
    toks = re.findall(r'\S+', head); i = 0; cur = -1; in_end = False
    while i < len(toks):
        t = toks[i]
        if t in ('ROOT', 'JOINT'): names.append(toks[i + 1]); parent.append(stack[-1] if stack else -1); chans.append([]); offs.append(None); cur = len(names) - 1; i += 2; in_end = False; continue
        if t == 'End': in_end = True; i += 2; continue
        if t == '{': stack.append(cur); i += 1; continue
        if t == '}': stack.pop(); in_end = False; i += 1; continue
        if t == 'OFFSET':
            o = np.array([float(x) for x in toks[i + 1:i + 4]])
            if in_end: ends[names[stack[-1]]] = o
            else: offs[cur] = o
            i += 4; continue
        if t == 'CHANNELS': n = int(toks[i + 1]); chans[cur] = toks[i + 2:i + 2 + n]; i += 2 + n; continue
        i += 1
    lines = mot.strip().splitlines(); nf = int(lines[0].split()[1]); dt = float(lines[1].split()[-1])
    step = max(1, int(round(1 / fps / dt))); rows = lines[2:2 + nf]
    rows = [rows[0]] + rows[1::step][:int(limit * fps)]
    data = np.array(' '.join(rows).split(), float).reshape(len(rows), -1)
    G, P, c = {}, {}, 0
    for j, n in enumerate(names):
        ch = chans[j]; d = data[:, c:c + len(ch)]; c += len(ch)
        rc = [k for k, x in enumerate(ch) if x.endswith('rotation')]
        L = Rot.from_euler(''.join(ch[k][0] for k in rc), d[:, rc], degrees=True).as_matrix()
        if parent[j] < 0: G[n] = L; P[n] = d[:, :3]
        else: pn = names[parent[j]]; G[n] = G[pn] @ L; P[n] = P[pn] + G[pn] @ offs[j]
    return G, P, 1 / dt / step


CMU = dict(zip(('hips', 'spine', 'chest', 'upperChest', 'neck', 'head'), ('Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck1', 'Head')))
for s, w in (('L', 'Left'), ('R', 'Right')):
    for a, b in zip(('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'), ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')):
        CMU[a + s] = w + b


def cmu(n):
    G0, P0, fps = read_bvh(f'{SRC}/cmu/{n}.bvh')
    S = {b: G0[CMU[b]][:1] for b in TRACKS}; SP = {b: P0[CMU[b]][:1] for b in TRACKS}
    G = {b: G0[CMU[b]][1:] for b in TRACKS}; P = {b: P0[CMU[b]][1:] for b in TRACKS}
    C = {b: S[b][0].T.copy() for b in TORSO}
    for s in 'LR':
        foot_cal(C, S, SP, s)
        for kind, (u, l, e) in LIMBS.items():
            u, l, e = u + s, l + s, e + s; ch = hinge(kind, s); F = frame(axis(kind, s), ch).T
            C[u] = frame(S[u][0].T @ norm(SP[l][0] - SP[u][0]), S[u][0].T @ ch) @ F
            C[l] = frame(S[l][0].T @ norm(SP[e][0] - SP[l][0]), S[l][0].T @ ch) @ F
        C['hand' + s] = S['hand' + s][0].T
    k = (THIGH + SHIN) / leg_len(SP)
    floor = np.percentile(np.minimum(P['footL'][:, 1], P['footR'][:, 1]), 8)
    W = {b: G[b] @ C[b] for b in TRACKS}
    W['spine'] = slerp(W['hips'], W['chest'], .5); W['neck'] = slerp(W['upperChest'], W['head'], .5)
    for s in 'LR':
        W['hand' + s] = W['foreArm' + s].copy(); W['toe' + s] = W['foot' + s].copy()
        W['shoulder' + s] = slerp(W['upperChest'], W['shoulder' + s], .5)
    h = np.tile([.35, .25, .3, .35, .25, .3], (len(P['hips']), 1))
    t = make(W, P, k, floor, h, fps)
    t.W = mat(norm(gaussian_filter1d(cont(quat(t.W)), 1.0, axis=0, mode='nearest')))
    t.r = gaussian_filter1d(t.r, 1.0, axis=0, mode='nearest')
    return t


def load(src): return cmu(src[1:]) if src.startswith('c') else rocketbox(src)
