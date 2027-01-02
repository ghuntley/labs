"""Reference skeleton, rotation maths and the Motion container used by the offline pipeline.

Canonical T-pose: arms run exactly along +-x with palms down and thumbs toward +z,
legs run exactly along -y, feet point +z and rest flat on y = 0.
"""
import os, sys, json
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitrig

BODY = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'clavR', 'uaR', 'faR', 'handR',
        'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR']
B = {n: i for i, n in enumerate(BODY)}
NB = len(BODY)
PAR = [B[kitrig.BONES[kitrig.PARENTS[kitrig.B[n]]]] if kitrig.PARENTS[kitrig.B[n]] >= 0 else -1 for n in BODY]
MIRROR = [B[n[:-1] + ('R' if n[-1] == 'L' else 'L')] if n[-1] in 'LR' else i for i, n in enumerate(BODY)]
KIDS = [[c for c in range(NB) if PAR[c] == i] for i in range(NB)]


def subtree(b):
    b = B[b] if isinstance(b, str) else b
    out = [b]
    for c in KIDS[b]: out += subtree(c)
    return out


_J = {'hips': (0, 0.96, 0), 'spine': (0, 1.06, -0.005), 'chest': (0, 1.19, -0.01), 'chest2': (0, 1.32, -0.015), 'neck': (0, 1.49, -0.02), 'head': (0, 1.585, 0.0)}
_L = {'clav': (0.04, 1.44, -0.01), 'ua': (0.185, 1.43, -0.03), 'fa': (0.465, 1.43, -0.03), 'hand': (0.72, 1.43, -0.03),
      'th': (0.09, 0.92, 0), 'sh': (0.09, 0.50, 0), 'ft': (0.09, 0.085, 0), 'toe': (0.09, 0.02, 0.135)}
for k, v in _L.items():
    _J[k + 'L'] = v; _J[k + 'R'] = (-v[0], v[1], v[2])
J = np.array([_J[n] for n in BODY], float)
OFF = np.array([J[i] - (J[PAR[i]] if PAR[i] >= 0 else 0) for i in range(NB)])
MID = (J[B['thL']] + J[B['thR']]) / 2
ANKLE = J[B['ftL'], 1]
LEG = J[B['thL'], 1] - ANKLE
HEIGHT = 1.75

FING = ['thumb', 'idx', 'mid', 'ring', 'pinky', 'spread', 'opp']
CHANNELS = [f + 'L' for f in FING] + [f + 'R' for f in FING] + ['plantL', 'plantR', 'grip', 'look']
CH = {n: i for i, n in enumerate(CHANNELS)}
NCH = len(CHANNELS)

HANDS = {
    'relaxed': [0.25, 0.22, 0.28, 0.34, 0.4, 0.25, 0.25],
    'fist': [0.75, 1, 1, 1, 1, 0, 1],
    'open': [0.05, 0.04, 0.04, 0.06, 0.08, 0.8, 0.05],
    'grip': [0.55, 0.68, 0.72, 0.76, 0.8, 0.05, 0.85],
    'point': [0.7, 0.02, 0.95, 1, 1, 0, 0.9],
    'flat': [0.1, 0.05, 0.05, 0.07, 0.1, 0.2, 0.2],
    'loose': [0.45, 0.5, 0.55, 0.6, 0.65, 0.1, 0.6],
    'cup': [0.2, 0.3, 0.32, 0.34, 0.36, 0.1, 0.5],
    'pinch': [0.5, 0.5, 0.4, 0.45, 0.5, 0.2, 1],
    'claw': [0.45, 0.5, 0.5, 0.52, 0.55, 1, 0.6],
    'trigger': [0.45, 0.3, 0.75, 0.8, 0.85, 0, 0.7],
    'glass': [0.35, 0.42, 0.45, 0.48, 0.52, 0.05, 0.75],
    'hook': [0.5, 0.75, 0.8, 0.85, 0.9, 0.1, 0.4],
    'paper': [0.35, 0.4, 0.45, 0.5, 0.55, 0.1, 0.8],
}

# ------------------------------------------------------------------ maths
def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def T(m): return np.swapaxes(m, -1, -2)
def mv(M, v): return np.einsum('...ij,...j->...i', M, v)
def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def frame(d, r):
    """Matrix whose columns are (d, r made perpendicular to d, d x r)."""
    x = norm(d); r = np.broadcast_to(np.asarray(r, float), x.shape)
    y = norm(r - x * (r * x).sum(-1, keepdims=True)); z = np.cross(x, y)
    return np.stack([x, y, z], -1)


def align(d0, r0, d1, r1): return frame(d1, r1) @ T(frame(d0, r0))


def q_of(M):
    M = np.asarray(M, float); return Rot.from_matrix(M.reshape(-1, 3, 3)).as_quat().reshape(M.shape[:-2] + (4,))


def m_of(q):
    q = np.asarray(q, float); return Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(q.shape[:-1] + (3, 3))


def rv_of(M):
    M = np.asarray(M, float); return Rot.from_matrix(M.reshape(-1, 3, 3)).as_rotvec().reshape(M.shape[:-2] + (3,))


def m_rv(v):
    v = np.asarray(v, float); return Rot.from_rotvec(v.reshape(-1, 3)).as_matrix().reshape(v.shape[:-1] + (3, 3))


def axis_angle(ax, ang):
    ax = norm(ax); ang = np.asarray(ang, float)
    return m_rv(ax * ang[..., None])


def rx(a): return axis_angle([1, 0, 0.], a)
def ry(a): return axis_angle([0, 1, 0.], a)
def rz(a): return axis_angle([0, 0, 1.], a)


def euler(x=0., y=0., z=0.):
    """YXZ order like three.js 'YXZ': yaw, then pitch, then roll."""
    return ry(y) @ rx(x) @ rz(z)


def swing(a, b):
    """Shortest rotation taking direction a onto b (batched)."""
    a, b = np.broadcast_arrays(norm(a), norm(b))
    v = np.cross(a, b); c = (a * b).sum(-1)
    q = np.concatenate([v, (1 + c)[..., None]], -1)
    bad = c < -0.99999
    if np.any(bad):
        alt = norm(np.cross(a, np.where(np.abs(a[..., :1]) < 0.9, [1, 0, 0.], [0, 1, 0.])))
        q = np.where(bad[..., None], np.concatenate([alt, np.zeros_like(c)[..., None]], -1), q)
    return m_of(norm(q))


def cont(q):
    """Make quaternion signs continuous along axis 0."""
    q = np.array(q, float)
    if len(q) > 1:
        s = np.sign((q[1:] * q[:-1]).sum(-1)); s[s == 0] = 1
        q[1:] *= np.cumprod(s, 0)[..., None]
    return q


def nlerp(a, b, t):
    t = np.asarray(t, float)[..., None]
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    return norm(a * (1 - t) + b * t)


def slerp(A, Bm, t): return m_of(nlerp(q_of(A), q_of(Bm), t))
def part(M, k): return m_rv(rv_of(M) * np.asarray(k, float)[..., None])


def mean_rot(M):
    return Rot.from_matrix(np.asarray(M).reshape(-1, 3, 3)).mean().as_matrix()


def yaw_of(M):
    """Heading of a rotation, robust when the forward axis points up or down."""
    f = M[..., :, 2]; u = M[..., :, 1]
    # blend toward the up axis as forward nears vertical
    g = f - u * f[..., 1:2]
    return np.arctan2(g[..., 0], g[..., 2])


def wrap(a): return (np.asarray(a) + np.pi) % (2 * np.pi) - np.pi


def smooth(x, sigma, loop=False):
    if sigma <= 0: return x
    return gaussian_filter1d(x, sigma, axis=0, mode='wrap' if loop else 'nearest')


def smooth_rot(M, sigma, loop=False):
    if sigma <= 0: return M
    return m_of(norm(smooth(cont(q_of(M)), sigma, loop)))


def twist_angle(M, ax):
    """Angle of the twist component of M about ax."""
    q = q_of(M); ax = norm(ax)
    p = (q[..., :3] * ax).sum(-1)
    return wrap(2 * np.arctan2(p, q[..., 3]))


# ------------------------------------------------------------------ kinematics
def fk(W, root):
    P = np.zeros(W.shape[:-2] + (3,)); P[..., 0, :] = root
    for i in range(1, NB): P[..., i, :] = P[..., PAR[i], :] + mv(W[..., PAR[i], :, :], OFF[i])
    return P


def to_local(W):
    L = W.copy()
    for i in range(1, NB): L[..., i, :, :] = T(W[..., PAR[i], :, :]) @ W[..., i, :, :]
    return L


def to_world(L):
    W = L.copy()
    for i in range(1, NB): W[..., i, :, :] = W[..., PAR[i], :, :] @ L[..., i, :, :]
    return W


LIMBS = {'armL': ('uaL', 'faL', 'handL'), 'armR': ('uaR', 'faR', 'handR'), 'legL': ('thL', 'shL', 'ftL'), 'legR': ('thR', 'shR', 'ftR')}


def limb_dirs(limb):
    u, l, e = (B[n] for n in LIMBS[limb])
    du, dl = norm(OFF[l]), norm(OFF[e])
    bend = np.array([0, 0, 1.]) if limb.startswith('arm') else np.array([0, 0, -1.])
    return du, dl, norm(np.cross(du, bend))


def default_channels(n):
    c = np.zeros((n, NCH)); c[:, :7] = HANDS['relaxed']; c[:, 7:14] = HANDS['relaxed']; c[:, CH['look']] = 1
    return c


class Motion:
    """W (F,NB,3,3) world rotations, root (F,3) hip position in reference metres, c (F,NCH) channels,
    rm (F,4) extracted root motion x,y,z,yaw or None."""

    def __init__(self, W, root, fps=30., c=None, rm=None, meta=None, loop=False):
        self.W = np.array(W, float); self.root = np.array(root, float); self.fps = float(fps)
        self.c = default_channels(len(self.W)) if c is None else np.array(c, float)
        self.rm = None if rm is None else np.array(rm, float)
        self.meta = dict(meta or {}); self.loop = loop; self.aux = {}

    def __len__(self): return len(self.W)
    @property
    def dur(self): return (len(self.W) - 1) / self.fps
    def f(self, t): return int(np.clip(round(t * self.fps), 0, len(self) - 1))
    def t(self): return np.arange(len(self)) / self.fps
    def P(self): return fk(self.W, self.root)
    def p(self, n): return self.P()[:, B[n]]
    def w(self, n): return self.W[:, B[n]]

    def copy(self):
        m = Motion(self.W, self.root, self.fps, self.c, self.rm, json.loads(json.dumps(self.meta)), self.loop)
        m.aux = {k: np.array(v) for k, v in self.aux.items()}; return m

    def take(self, idx):
        m = self.copy(); m.W = self.W[idx].copy(); m.root = self.root[idx].copy(); m.c = self.c[idx].copy()
        m.rm = None if self.rm is None else self.rm[idx].copy(); m.aux = {k: v[idx].copy() for k, v in self.aux.items()}
        return m

    def cut(self, t0=0, t1=None):
        a = self.f(t0); b = len(self) if t1 is None else self.f(t1) + 1
        return self.take(np.arange(a, b))

    def sample(self, ts):
        """Resample at times ts (seconds)."""
        x = np.clip(np.asarray(ts, float) * self.fps, 0, len(self) - 1)
        i = np.minimum(x.astype(int), len(self) - 2); u = x - i
        q = cont(q_of(self.W)); L = lambda a: a[i] * (1 - u.reshape((-1,) + (1,) * (a.ndim - 1))) + a[i + 1] * u.reshape((-1,) + (1,) * (a.ndim - 1))
        m = Motion(m_of(nlerp(q[i], q[i + 1], u[:, None])), L(self.root), self.fps, L(self.c), None if self.rm is None else L(self.rm), json.loads(json.dumps(self.meta)), self.loop)
        m.aux = {k: L(v) for k, v in self.aux.items()}
        return m

    def retime(self, k=1.0, fps=None):
        """k > 1 plays faster."""
        fps = fps or self.fps; d = self.dur / k; n = max(2, int(round(d * fps)) + 1)
        m = self.sample(np.linspace(0, self.dur, n)); m.fps = (n - 1) / d; return m

    def turn(self, ang, pivot=None):
        R = ry(ang); pv = np.zeros(3) if pivot is None else np.asarray(pivot, float)
        self.W = R @ self.W; self.root = (self.root - pv) @ R.T + pv
        for k, v in self.aux.items():
            self.aux[k] = v @ R.T if k.endswith('dir') else (v - pv) @ R.T + pv
        return self

    def shift(self, d):
        d = np.asarray(d, float); self.root = self.root + d
        for k, v in self.aux.items():
            if not k.endswith('dir'): self.aux[k] = v + d
        return self

    def rot(self, bone, R, keep=()):
        """Apply a world-space delta R to bone and its descendants. keep: bones whose world rotation stays."""
        idx = subtree(bone); kept = {i for k in keep for i in subtree(k)}
        idx = [i for i in idx if i not in kept]
        self.W[:, idx] = (R[:, None] if np.ndim(R) == 3 else R) @ self.W[:, idx]
        return self

    def set_world(self, bone, M):
        i = B[bone] if isinstance(bone, str) else bone
        return self.rot(i, M @ T(self.W[:, i]))

    def hand(self, side, pose, w=1.0):
        h = np.array(HANDS[pose] if isinstance(pose, str) else pose, float)
        for s in side:
            o = 0 if s == 'L' else 7; ww = np.asarray(w, float)
            ww = ww[:, None] if ww.ndim else ww
            self.c[:, o:o + 7] = self.c[:, o:o + 7] * (1 - ww) + h * ww
        return self

    def mirror(self):
        m = self.copy(); S = np.diag([-1., 1, 1])
        m.W = S @ self.W[:, MIRROR] @ S; m.root[:, 0] *= -1
        m.c[:, :7], m.c[:, 7:14] = self.c[:, 7:14], self.c[:, :7]
        m.c[:, 14], m.c[:, 15] = self.c[:, 15], self.c[:, 14]
        if m.rm is not None: m.rm[:, [0, 3]] *= -1
        for v in m.aux.values(): v[..., 0] *= -1
        return m

    def save(self, path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        d = dict(q=q_of(self.W).astype('f4'), root=self.root.astype('f4'), c=self.c.astype('f4'), fps=self.fps, loop=self.loop, meta=json.dumps(self.meta))
        if self.rm is not None: d['rm'] = self.rm.astype('f4')
        for k, v in self.aux.items(): d['aux_' + k] = v.astype('f4')
        np.savez(path, **d)

    @staticmethod
    def load(path):
        d = np.load(path)
        m = Motion(m_of(d['q']), d['root'], float(d['fps']), d['c'], d['rm'] if 'rm' in d else None, json.loads(str(d['meta'])), bool(d['loop']))
        m.aux = {k[4:]: d[k].astype(float) for k in d.files if k.startswith('aux_')}
        return m


def concat(*ms):
    out = ms[0].copy()
    out.W = np.concatenate([ms[0].W] + [m.W[1:] for m in ms[1:]]); out.root = np.concatenate([ms[0].root] + [m.root[1:] for m in ms[1:]])
    out.c = np.concatenate([ms[0].c] + [m.c[1:] for m in ms[1:]])
    if all(m.rm is not None for m in ms):
        parts = [ms[0].rm]
        for m in ms[1:]: parts.append(m.rm[1:] + parts[-1][-1] - m.rm[0])
        out.rm = np.concatenate(parts)
    else: out.rm = None
    out.aux = {k: np.concatenate([ms[0].aux[k]] + [m.aux[k][1:] for m in ms[1:]]) for k in ms[0].aux if all(k in m.aux for m in ms)}
    return out


def ik(m, limb, target, pole=None, keep_end=True, w=None, soft=0.0):
    """Two-bone IK in place. target (F,3) or (3,). Preserves the limb's twist."""
    u, l, e = (B[n] for n in LIMBS[limb])
    P = m.P(); a, k, c = P[:, u], P[:, l], P[:, e]
    la, lb = np.linalg.norm(OFF[l]), np.linalg.norm(OFF[e])
    tgt = np.broadcast_to(np.asarray(target, float), a.shape)
    if w is not None: tgt = c + (tgt - c) * np.asarray(w, float).reshape(-1, 1)
    d = tgt - a; dist = np.linalg.norm(d, axis=1); dn = d / np.maximum(dist, 1e-9)[:, None]
    mx = (la + lb) * 0.9995
    if soft > 0:
        s0 = mx * (1 - soft); r = mx - s0
        reach = np.where(dist > s0, s0 + r * (1 - np.exp(-(dist - s0) / r)), dist)
    else: reach = np.minimum(dist, mx)
    reach = np.maximum(reach, abs(la - lb) + 0.05)
    du, dl, h = limb_dirs(limb)
    cur = norm(c - a)
    # pole: current knee offset, stabilised by the hinge carried in the upper bone
    implied = mv(m.W[:, u], -np.cross(h, du))
    if pole is None: pv = (k - a) + implied * 0.03 * la
    else: pv = np.broadcast_to(np.asarray(pole, float), a.shape)
    pv = norm(pv - dn * (pv * dn).sum(1, keepdims=True))
    ca = np.clip((la * la + reach * reach - lb * lb) / (2 * la * reach), -1, 1); sa = np.sqrt(1 - ca * ca)
    nu = dn * ca[:, None] + pv * sa[:, None]
    nl = norm(dn * reach[:, None] - nu * la)
    # keep twist: swing the old bones onto the new directions, after aligning the bend plane
    ou, ol = norm(k - a), norm(c - k)
    oh = norm(np.cross(ou, ol)); bendmag = np.linalg.norm(np.cross(ou, ol), axis=1)
    ih = mv(m.W[:, u], h)
    oh = norm(np.where((bendmag > 0.15)[:, None], oh, ih))
    nh = norm(np.cross(dn, -pv))
    Dl = align(ol, oh, nl, nh)
    m.W[:, u] = align(ou, oh, nu, nh) @ m.W[:, u]; m.W[:, l] = Dl @ m.W[:, l]
    if not keep_end: m.rot(e, Dl)
    return m


def solve_limb(m, limb, target, pole, w=None):
    """IK that rebuilds the limb from the canonical hinge (for authored poses)."""
    u, l, e = (B[n] for n in LIMBS[limb])
    du, dl, h = limb_dirs(limb)
    a = m.P()[:, u]; la, lb = np.linalg.norm(OFF[l]), np.linalg.norm(OFF[e])
    d = np.broadcast_to(np.asarray(target, float), a.shape) - a
    dist = np.linalg.norm(d, axis=1); dn = d / np.maximum(dist, 1e-9)[:, None]
    reach = np.clip(dist, abs(la - lb) + 0.05, (la + lb) * 0.9995)
    pv = np.broadcast_to(np.asarray(pole, float), a.shape); pv = norm(pv - dn * (pv * dn).sum(1, keepdims=True))
    ca = np.clip((la * la + reach * reach - lb * lb) / (2 * la * reach), -1, 1); sa = np.sqrt(1 - ca * ca)
    nu = dn * ca[:, None] + pv * sa[:, None]; nl = norm(dn * reach[:, None] - nu * la)
    nh = norm(np.cross(dn, -pv))
    Wu, Wl = align(du, h, nu, nh), align(dl, h, nl, nh)
    if w is not None:
        w = np.broadcast_to(np.asarray(w, float), dist.shape)
        Wu, Wl = slerp(m.W[:, u], Wu, w), slerp(m.W[:, l], Wl, w)
    rel = T(m.W[:, l]) @ m.W[:, e]
    m.W[:, u] = Wu; m.W[:, l] = Wl; m.set_world(e, Wl @ rel)
    return m
