"""Retargeting and editing of captured motion on the shared skeleton.

A Take holds local rotations q (F, 22, 4) in BODY order, the hips r (F, 3) in hip heights,
and hand channels h (F, 14) in the layout of js/cast/anim/hands.js.
"""
import json, os, re, struct, sys
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d, uniform_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import rig  # noqa: E402

SRC = os.environ.get('ANIM_SRC', '/tmp/bl/src/anim')

BODY = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
for s in 'LR': BODY += [b + s for b in ('shoulder', 'upperArm', 'foreArm', 'hand')]
for s in 'LR': BODY += [b + s for b in ('thigh', 'shin', 'foot', 'toe')]
BI = {b: i for i, b in enumerate(BODY)}
NB = len(BODY)
PAR = [BI[rig.PARENT[b]] if rig.PARENT[b] else -1 for b in BODY]
MIRROR = [i if i < 6 else BI[b[:-1] + ('R' if b[-1] == 'L' else 'L')] for i, b in enumerate(BODY)]

# Reference body of js/cast/fig/rig.js.
REST = {'hips': (0, .98, 0), 'spine': (0, 1.08, 0), 'chest': (0, 1.22, 0), 'upperChest': (0, 1.36, 0), 'neck': (0, 1.52, -.01), 'head': (0, 1.61, 0)}
for s, k in (('L', 1), ('R', -1)):
    REST.update({'shoulder' + s: (.03 * k, 1.46, .01), 'upperArm' + s: (.19 * k, 1.46, -.01), 'foreArm' + s: (.47 * k, 1.46, -.01),
                 'hand' + s: (.73 * k, 1.46, -.01), 'thigh' + s: (.095 * k, .94, 0), 'shin' + s: (.1 * k, .51, .01),
                 'foot' + s: (.1 * k, .09, -.02), 'toe' + s: (.1 * k, .02, .11)})
REST = np.array([REST[b] for b in BODY], float)
OFF = np.array([REST[i] - (REST[PAR[i]] if PAR[i] >= 0 else 0) for i in range(NB)])
HIP = 0.98
RELAXED = np.array([0.25, 0.22, 0.28, 0.34, 0.4, 0.25, 0.25])


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def T(m): return np.swapaxes(m, -1, -2)


def to_q(M):
    sh = M.shape[:-2]; return Rot.from_matrix(M.reshape(-1, 3, 3)).as_quat().reshape(*sh, 4)


def to_m(q):
    sh = q.shape[:-1]; return Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(*sh, 3, 3)


def cont(q):
    q = q.copy(); d = (q[1:] * q[:-1]).sum(-1); s = np.cumprod(np.where(d < 0, -1., 1.), axis=0)
    q[1:] *= s[..., None]; return q


def nlerp(a, b, t):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    return norm(a * (1 - t) + b * t)


def mean_q(q):
    q = nlerp(np.broadcast_to(q[0], q.shape), q, 1.0); return norm(q.mean(0))


def qinv(q): return q * [-1, -1, -1, 1]


def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qscale(q, k):
    sh = q.shape; v = Rot.from_quat(q.reshape(-1, 4)).as_rotvec() * k
    return Rot.from_rotvec(v).as_quat().reshape(sh)


def eul(x=0, y=0, z=0):
    """Same order as qeuler in math.js (YXZ)."""
    return Rot.from_euler('YXZ', [y, x, z]).as_quat()


def world(q):
    W = np.empty_like(q); W[:, 0] = q[:, 0]
    for i in range(1, NB): W[:, i] = qmul(W[:, PAR[i]], q[:, i])
    return W


def local(W):
    q = np.empty_like(W); q[:, 0] = W[:, 0]
    for i in range(1, NB): q[:, i] = qmul(qinv(W[:, PAR[i]]), W[:, i])
    return cont(norm(q))


def fk(q, r):
    """Joint positions on the reference body, metres."""
    M = to_m(world(q)); P = np.empty(q.shape[:2] + (3,)); P[:, 0] = r * HIP
    for i in range(1, NB): P[:, i] = P[:, PAR[i]] + M[:, PAR[i]] @ OFF[i]
    return P


class Take:
    def __init__(self, q, r, h=None, fps=30., src=''):
        self.q, self.r, self.fps, self.src = cont(norm(q)), np.asarray(r, float), float(fps), src
        self.h = np.tile(RELAXED, (len(q), 2)) if h is None else h

    def __len__(self): return len(self.q)

    @property
    def dur(self): return (len(self.q) - 1) / self.fps

    def copy(self): return Take(self.q.copy(), self.r.copy(), self.h.copy(), self.fps, self.src)

    def cut(self, a=0, b=None):
        i = int(round(a * self.fps)); j = len(self) if b is None else min(len(self), int(round(b * self.fps)) + 1)
        return Take(self.q[i:j].copy(), self.r[i:j].copy(), self.h[i:j].copy(), self.fps, self.src)

    def at(self, ts):
        """Samples at times ts (seconds)."""
        f = np.clip(np.asarray(ts) * self.fps, 0, len(self) - 1); i = np.minimum(f.astype(int), len(self) - 2); u = f - i
        return Take(nlerp(self.q[i], self.q[i + 1], u[:, None, None]), self.r[i] * (1 - u[:, None]) + self.r[i + 1] * u[:, None],
                    self.h[i] * (1 - u[:, None]) + self.h[i + 1] * u[:, None], self.fps, self.src)

    def rate(self, fps, dur=None):
        d = self.dur if dur is None else dur; n = max(2, int(round(d * fps)) + 1)
        t = self.at(np.linspace(0, self.dur, n)); t.fps = (n - 1) / d; return t

    def mirror(self):
        return Take(self.q[:, MIRROR] * [1, -1, -1, 1], self.r * [-1, 1, 1], np.concatenate([self.h[:, 7:], self.h[:, :7]], 1), self.fps, self.src)

    def smooth(self, sigma):
        return Take(norm(gaussian_filter1d(self.q, sigma, axis=0, mode='nearest')), gaussian_filter1d(self.r, sigma, axis=0, mode='nearest'),
                    gaussian_filter1d(self.h, sigma, axis=0, mode='nearest'), self.fps, self.src)

    def centre(self, how='mean'):
        c = self.r[:, [0, 2]].mean(0) if how == 'mean' else self.r[0 if how == 'first' else -1, [0, 2]]
        self.r[:, [0, 2]] -= c; return self

    def yaw(self):
        """Heading of the hips per frame."""
        x = to_m(self.q[:, 0])[:, :, 0]; return np.unwrap(np.arctan2(-x[:, 2], x[:, 0]))

    def turn(self, a):
        """Turns the whole take by `a` radians (scalar or per frame) about the vertical through the origin."""
        a = np.broadcast_to(a, (len(self),)); R = Rot.from_euler('y', a[:, None])
        self.q[:, 0] = qmul(R.as_quat(), self.q[:, 0]); self.r = R.apply(self.r); self.q = cont(self.q); return self

    def face(self):
        return self.turn(-np.mean(self.yaw()))

    def tame(self, keep=0.3, sigma=1.0, limit=0.08):
        """Holds a wandering performer near the spot: slow drift is removed, quick sway kept in part."""
        xz = self.r[:, [0, 2]]; slow = gaussian_filter1d(xz, sigma * self.fps, axis=0, mode='nearest')
        self.r[:, [0, 2]] = np.clip((xz - slow) * keep + (slow - slow.mean(0)) * keep * 0.3, -limit, limit); return self

    def steady(self, keep=0.5, sigma=1.5):
        """The same for the heading."""
        y = self.yaw(); slow = gaussian_filter1d(y, sigma * self.fps, mode='nearest')
        return self.turn(-(slow + (y - slow) * (1 - keep)))

    def loop(self, k=0.8):
        """Closes the loop by spreading the mismatch between the ends over the last k seconds and beyond."""
        n = len(self); m = max(2, min(n // 2, int(k * self.fps)))
        t = np.linspace(0, 1, m); t = t * t * (3 - 2 * t)
        q = self.q[:n - m].copy(); r = self.r[:n - m].copy(); h = self.h[:n - m].copy()
        q[:m] = nlerp(self.q[n - m:], self.q[:m], t[:, None, None])
        r[:m] = self.r[n - m:] * (1 - t[:, None]) + self.r[:m] * t[:, None]
        h[:m] = self.h[n - m:] * (1 - t[:, None]) + self.h[:m] * t[:, None]
        # the frame after the last is now the first; store it again so that both ends meet
        return Take(np.concatenate([q, q[:1]]), np.concatenate([r, r[:1]]), np.concatenate([h, h[:1]]), self.fps, self.src)

    def close(self):
        """Closes a loop that nearly meets by spreading the difference over the whole take."""
        n = len(self); t = np.linspace(0, 1, n)[:, None]
        fix = qmul(self.q[0], qinv(self.q[-1]))
        v = Rot.from_quat(fix).as_rotvec()
        corr = Rot.from_rotvec((v[None] * t[:, :, None]).reshape(-1, 3)).as_quat().reshape(n, NB, 4)
        return Take(qmul(corr, self.q), self.r + (self.r[0] - self.r[-1]) * t, self.h + (self.h[0] - self.h[-1]) * t, self.fps, self.src)

    def pos(self):
        return fk(self.q, self.r)

    def energy(self, bones=('handL', 'handR', 'head')):
        P = self.pos(); e = np.zeros(len(self))
        for b in bones:
            p = P[:, BI[b]] - P[:, 0]; e[1:] += np.linalg.norm(np.diff(p, axis=0), axis=1) * self.fps
        return uniform_filter1d(e, max(1, int(self.fps * 0.2)))

    def save(self, path):
        np.savez(path, q=self.q.astype('f4'), r=self.r.astype('f4'), h=self.h.astype('f4'), fps=self.fps, src=self.src)

    @staticmethod
    def load(path):
        d = np.load(path); return Take(d['q'].astype(float), d['r'].astype(float), d['h'].astype(float), float(d['fps']), str(d['src']))


def from_world(W, r, h=None, fps=30., src=''):
    return Take(local(np.stack([to_q(W[b]) for b in BODY], 1)), r, h, fps, src)


# ------------------------------------------------------------------ hands
def angle(a, b): return np.arccos(np.clip((norm(a) * norm(b)).sum(-1), -1, 1))


def hand_channels(wrist, fingers, thumb):
    """fingers: four lists of three points (knuckle, middle, last joint). thumb: three points."""
    out = np.zeros((len(wrist), 7))
    for i, (a, b, c) in enumerate(fingers):
        ang = angle(a - wrist, b - a) + angle(b - a, c - b)
        out[:, i + 1] = np.clip((ang - 0.12) / 2.5, 0.02, 1)
    a, b, c = thumb
    out[:, 0] = np.clip(angle(b - a, c - b) / 1.1 * 0.8 + 0.1, 0.05, 0.9)
    spread = angle(fingers[0][1] - fingers[0][0], fingers[3][1] - fingers[3][0])
    out[:, 5] = np.clip((spread - 0.15) / 0.6, 0, 1)
    # opposition: how far the thumb has come round under the palm
    along = norm(fingers[1][0] - wrist); across = norm(fingers[0][0] - fingers[3][0])
    palm = np.cross(along, across); palm = norm(palm)
    side = np.sign(((fingers[1][2] - fingers[1][0]) * palm).sum(-1).mean() or 1)
    th = norm(c - a)
    out[:, 6] = np.clip(((th * palm).sum(-1) * side - 0.1) / 0.7, 0, 1) * 0.7 + out[:, 1:5].mean(1) * 0.3
    return out


# ------------------------------------------------------------------ Rocketbox (calibrated with rig.py)
_cal = {}


def rb_cal(sex):
    if sex not in _cal:
        d = np.load(f'{SRC}/rbd/{"Male_Adult_05" if sex == "m" else "Female_Adult_12"}.npz')
        G = {str(b): m.astype(float) for b, m in zip(d['bones'], d['R'])}; P = {str(b): m.astype(float) for b, m in zip(d['bones'], d['P'])}
        R, J, Tp = rig.tpose(P)
        _cal[sex] = ({b: G[rig.RB[b]].T @ R[b].T for b in BODY}, Tp['hips'][1])
    return _cal[sex]


def rocketbox(name):
    d = np.load(f'{SRC}/rbd/{name}.npz'); C, h = rb_cal(name[0])
    ix = {str(b): i for i, b in enumerate(d['bones'])}; R = d['R'].astype(float); P = d['P'].astype(float)
    W = {b: R[:, ix[rig.RB[b]]] @ C[b] for b in BODY}
    hands = []
    for s in 'LR':
        F = [[P[:, ix[f'{s} Finger{f}{j}']] for j in ('', '1', '2')] for f in range(5)]
        hands.append(hand_channels(P[:, ix[f'{s} Hand']], F[1:], F[0]))
    return from_world(W, P[:, 0] / h, np.concatenate(hands, 1), float(d['fps']), 'rocketbox:' + name)


# ------------------------------------------------------------------ Quaternius
class Ual:
    def __init__(self, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n]); self.bin = b[28 + n:]
        self.nodes = self.j['nodes']; self.idx = {nd.get('name'): i for i, nd in enumerate(self.nodes)}
        self.par = {c: i for i, nd in enumerate(self.nodes) for c in nd.get('children', [])}
        self.anims = {a['name']: a for a in self.j['animations']}
        keys = ('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'); self.F = {}
        if 'pelvis' in self.idx:
            M = dict(zip(BODY[:6], ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head')))
            for s in 'LR':
                m = s.lower()
                M.update({k + s: f'{v}_{m}' for k, v in zip(keys, ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'))})
                self.F[s] = [[f'{f}_0{i}_{m}' for i in (1, 2, 3)] for f in ('thumb', 'index', 'middle', 'ring', 'pinky')]
        else:
            M = dict(zip(BODY[:6], ('DEF-hips', 'DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003', 'DEF-neck', 'DEF-head')))
            for s in 'LR':
                M.update({k + s: f'DEF-{v}.{s}' for k, v in zip(keys, ('shoulder', 'upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'toe'))})
                self.F[s] = [[f'DEF-{f}.0{i}.{s}' for i in (1, 2, 3)] for f in ('thumb', 'f_index', 'f_middle', 'f_ring', 'f_pinky')]
        self.M = M; self.want = list(M.values()) + [n for s in 'LR' for f in self.F[s] for n in f]
        G, P = self.fk('A_TPose', np.array([0.0]))
        self.G0 = {k: G[M[k]][0] for k in BODY}; self.G0f = {k: v[0] for k, v in G.items()}; self.h = P[M['hips']][0, 1]

    def acc(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(self.bin, '<f4', a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype(float)

    def dur(self, name): return max(self.acc(s['input'])[-1, 0] for s in self.anims[name]['samplers'])

    def fk(self, name, ts):
        a = self.anims[name]; tr = {}
        for ch in a['channels']:
            s = a['samplers'][ch['sampler']]; path = ch['target']['path']
            if path == 'scale': continue
            t = self.acc(s['input'])[:, 0]; v = self.acc(s['output'])
            if len(t) == 1: out = np.repeat(v, len(ts), 0)
            else:
                i = np.clip(np.searchsorted(t, ts, 'right') - 1, 0, len(t) - 2); f = np.clip((ts - t[i]) / np.maximum(t[i + 1] - t[i], 1e-6), 0, 1)[:, None]
                x, y = v[i], v[i + 1].copy()
                if path == 'rotation': y[(x * y).sum(1) < 0] *= -1
                out = x * (1 - f) + y * f
            tr[(ch['target']['node'], path)] = out
        G, P = {}, {}

        def rec(i):
            if i in G: return
            nd = self.nodes[i]
            q = tr.get((i, 'rotation'), np.repeat([nd.get('rotation', [0, 0, 0, 1])], len(ts), 0))
            t = tr.get((i, 'translation'), np.repeat([nd.get('translation', [0, 0, 0])], len(ts), 0))
            L = Rot.from_quat(q).as_matrix()
            if i in self.par:
                p = self.par[i]; rec(p); G[i] = G[p] @ L; P[i] = P[p] + np.einsum('fij,fj->fi', G[p], t)
            else: G[i] = L; P[i] = t
        for n in self.want: rec(self.idx[n])
        return {n: G[self.idx[n]] for n in self.want}, {n: P[self.idx[n]] for n in self.want}

    def take(self, name, fps=30):
        d = self.dur(name); ts = np.linspace(0, d, max(2, int(round(d * fps)) + 1))
        G, P = self.fk(name, ts)
        h = []
        for s in 'LR':
            # one curl for the whole hand, as these rigs pose it
            f1, f2 = self.F[s][2][:2]; hd = self.M['hand' + s]
            ang = sum(np.linalg.norm(Rot.from_matrix(T(G[p] @ self.G0f[p].T @ self.G0f[c]) @ G[c]).as_rotvec(), axis=1) for p, c in ((hd, f1), (f1, f2)))
            k = np.clip(ang / 2.6, 0.08, 0.95)[:, None]
            h.append(np.concatenate([0.2 + k * 0.5] + [np.minimum(1, k * 0.85 + i * 0.05) for i in range(4)] + [0.25 * (1 - k), 0.2 + k * 0.6], 1))
        h = np.concatenate(h, 1)
        return from_world({b: G[self.M[b]] @ self.G0[b].T for b in BODY}, P[self.M['hips']] / self.h, h, (len(ts) - 1) / max(d, 1e-3), 'ual:' + name)


# ------------------------------------------------------------------ BVH
def read_bvh(path, step=None, first=0, limit=None):
    txt = open(path).read(); head, mot = txt.split('MOTION')
    names, parent, offs, chans, stack, ends = [], [], [], [], [], {}
    toks = re.findall(r'\S+', head); i = 0; cur = -1; in_end = False
    while i < len(toks):
        t = toks[i]
        if t in ('ROOT', 'JOINT'):
            names.append(toks[i + 1]); parent.append(stack[-1] if stack else -1); chans.append([]); offs.append(None); cur = len(names) - 1; i += 2; in_end = False; continue
        if t == 'End': in_end = True; i += 2; continue
        if t == '{': stack.append(cur); i += 1; continue
        if t == '}': stack.pop(); in_end = False; i += 1; continue
        if t == 'OFFSET':
            o = np.array([float(x) for x in toks[i + 1:i + 4]])
            if in_end: ends[names[stack[-1]]] = o
            else: offs[cur] = o
            i += 4; continue
        if t == 'CHANNELS':
            n = int(toks[i + 1]); chans[cur] = toks[i + 2:i + 2 + n]; i += 2 + n; continue
        i += 1
    lines = mot.strip().splitlines()
    nf = int(lines[0].split()[1]); dt = float(lines[1].split()[-1])
    rows = lines[2:2 + nf]
    if step is None: step = max(1, int(round(1 / 30 / dt)))
    rows = ([rows[0]] if first else []) + rows[first::step][:limit]
    data = np.array(' '.join(rows).split(), float).reshape(len(rows), -1)
    G, P = {}, {}; c = 0
    for j, n in enumerate(names):
        ch = chans[j]; d = data[:, c:c + len(ch)]; c += len(ch)
        rc = [k for k, x in enumerate(ch) if x.endswith('rotation')]
        L = Rot.from_euler(''.join(ch[k][0] for k in rc), d[:, rc], degrees=True).as_matrix() if rc else np.repeat(np.eye(3)[None], len(d), 0)
        if parent[j] < 0: G[n] = L; P[n] = d[:, :3]
        else:
            pn = names[parent[j]]; G[n] = G[pn] @ L; P[n] = P[pn] + np.einsum('fij,j->fi', G[pn], offs[j])
    for n, o in ends.items(): P[n + '_end'] = P[n] + np.einsum('fij,j->fi', G[n], o)
    return G, P, 1 / dt / step


def frame(d, r):
    x = norm(d); r = np.asarray(r, float)
    y = norm(r - x * (r * x).sum(-1, keepdims=True)); return np.stack([x, y, np.cross(x, y)], -1)


def slerp_m(A, B, t): return to_m(nlerp(to_q(A), to_q(B), t))


def mb_map(spine):
    m = dict(zip(BODY[:6], spine))
    for s, w in (('L', 'Left'), ('R', 'Right')):
        for a, b in zip(('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'),
                        ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')): m[a + s] = w + b
    return m


CMU = mb_map(('Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck1', 'Head'))
LEG = np.linalg.norm(REST[BI['shinL']] - REST[BI['thighL']]) + np.linalg.norm(REST[BI['footL']] - REST[BI['shinL']])


def cdir(a, b): return norm(REST[BI[b]] - REST[BI[a]])


def cmu(name, limit=2400):
    G0, P0, fps = read_bvh(f'{SRC}/cmu/{name}.bvh', first=1, limit=limit)
    S = {b: G0[CMU[b]][0] for b in BODY}; SP = {b: P0[CMU[b]][0] for b in BODY}
    G = {b: G0[CMU[b]][1:] for b in BODY}; P = {b: P0[CMU[b]][1:] for b in BODY}
    C = {b: S[b].T for b in BODY}
    for s, g in (('L', 1), ('R', -1)):
        d = norm((SP['toe' + s] - SP['foot' + s]) * [1, 0, 1]); up = np.array([0, 1., 0])
        fr = np.stack([np.cross(up, d), up, d], 1)
        C['foot' + s] = S['foot' + s].T @ fr; C['toe' + s] = S['toe' + s].T @ fr
        for (u, l, e), bend in ((('upperArm', 'foreArm', 'hand'), [0, 0, 1.]), (('thigh', 'shin', 'foot'), [0, 0, -1.])):
            u, l, e = u + s, l + s, e + s; ch = np.cross(cdir(u, l), bend)
            C[u] = frame(S[u].T @ norm(SP[l] - SP[u]), S[u].T @ ch) @ frame(cdir(u, l), ch).T
            C[l] = frame(S[l].T @ norm(SP[e] - SP[l]), S[l].T @ ch) @ frame(cdir(l, e), ch).T
    leg = np.mean([np.linalg.norm(SP['shin' + s] - SP['thigh' + s]) + np.linalg.norm(SP['foot' + s] - SP['shin' + s]) for s in 'LR'])
    k = LEG / leg
    floor = np.percentile(np.minimum(P['footL'][:, 1], P['footR'][:, 1]), 5)
    W = {b: G[b] @ C[b] for b in BODY}
    W['spine'] = slerp_m(W['hips'], W['chest'], 0.5)
    W['neck'] = slerp_m(W['upperChest'], W['head'], 0.5)
    for s in 'LR':
        W['hand' + s] = W['foreArm' + s].copy()
        W['shoulder' + s] = slerp_m(W['upperChest'], W['shoulder' + s], 0.6)
        W['toe' + s] = W['foot' + s].copy()
    mid = (P['thighL'] + P['thighR']) / 2 * k; mid[:, 1] = (mid[:, 1] - floor * k) + REST[BI['footL']][1]
    root = mid + W['hips'] @ (REST[0] - [0, .94, 0])
    return from_world(W, root / HIP, None, fps, 'cmu:' + name).smooth(1.0)


# ------------------------------------------------------------------ cache
_ual = {}


def take(name):
    """'m_idle_neutral_01', 'c13_04' or 'u1:Driving_Loop'."""
    path = f'{SRC}/takes/{name.replace(":", "_")}.npz'
    if os.path.exists(path): return Take.load(path)
    if name[0] == 'c' and name[1].isdigit(): t = cmu(name[1:])
    elif name[0] == 'u' and ':' in name:
        n = name[1]
        if n not in _ual: _ual[n] = Ual(f'{SRC}/ual{n}.glb')
        t = _ual[n].take(name[3:])
    else: t = rocketbox(name)
    os.makedirs(os.path.dirname(path), exist_ok=True); t.save(path)
    return t
