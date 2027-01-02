"""Tools for hand-keyed and layered body motion on the shared skeleton.
A Clip holds world rotations per bone and hip positions in metres. Facing +Z, the body's left is +X.
Angles are degrees: pitch tips forward (chin down), yaw turns to the body's left, roll leans to the body's right."""
import math
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from rig import TRACKS, PARENT, norm, frame

I3 = np.eye(3)
KIDS = {b: [c for c in TRACKS if PARENT[c] == b] for b in TRACKS}
def below(b): return [b] + [d for c in KIDS[b] for d in below(c)]
SUB = {b: below(b) for b in TRACKS}
UPPER = SUB['spine']
ARMS = {s: SUB['shoulder' + s] for s in 'LR'}
LEGS = SUB['thighL'] + SUB['thighR']
SG = {'L': 1, 'R': -1}
V = lambda *a: np.array(a if len(a) == 3 else a[0], float)


def E(p=0, y=0, r=0):
    """Rotation from (pitch, yaw, roll) in degrees."""
    return Rot.from_euler('YXZ', [y, p, r], degrees=True).as_matrix()


def ax(axis, deg): return Rot.from_rotvec(norm(axis) * math.radians(deg)).as_matrix()
def slerp(A, B, t):
    if t <= 0: return A
    if t >= 1: return B
    return A @ Rot.from_rotvec(Rot.from_matrix(A.T @ B).as_rotvec() * t).as_matrix()
def part(R, t): return Rot.from_rotvec(Rot.from_matrix(R).as_rotvec() * t).as_matrix()
def ease(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)
def seg(t, a, b): return ease((t - a) / (b - a))
def bump(t, a, b, c, d=None): return seg(t, a, b) * (1 - seg(t, c, d if d is not None else c + (b - a)))
def lerp(a, b, t): return np.asarray(a, float) + (np.asarray(b, float) - np.asarray(a, float)) * t
def wave(t, k=1, ph=0): return math.sin(2 * math.pi * (t * k + ph))


def align(d0, r0, d1, r1):
    d1 = norm(d1); r1 = np.asarray(r1, float)
    if abs(d1 @ norm(r1)) > .995: r1 = np.cross(d1, [1, 0, 0]) if abs(d1[0]) < .9 else np.cross(d1, [0, 1, 0])
    return frame(d1, r1) @ frame(d0, r0).T


class Skel:
    def __init__(s, T):
        s.T = {b: np.asarray(T[b], float) for b in TRACKS}; s.hip = s.T['hips'][1]
        s.off = {b: s.T[b] - s.T[PARENT[b]] for b in TRACKS if PARENT[b]}
        s.ankle = s.T['footL'][1]


SK = None  # the skeleton being animated


class Pose:
    """One frame."""
    def __init__(s, W=None, root=None):
        s.W = {b: (W[b].copy() if W else I3.copy()) for b in TRACKS}; s.root = np.array(root if root is not None else SK.T['hips'], float)

    def copy(s): return Pose(s.W, s.root)

    def pos(s, b):
        chain = []
        while PARENT[b]: chain.append(b); b = PARENT[b]
        p = s.root.copy()
        for c in reversed(chain): p = p + s.W[PARENT[c]] @ SK.off[c]
        return p

    def all(s):
        P = {'hips': s.root.copy()}
        for b in TRACKS[1:]: P[b] = P[PARENT[b]] + s.W[PARENT[b]] @ SK.off[b]
        return P

    def turn(s, b, R):
        """Rotates a bone and all below it in world space."""
        for c in SUB[b]: s.W[c] = R @ s.W[c]
        return s

    def local(s, b, R): return s.turn(b, s.W[b] @ R @ s.W[b].T)
    def set(s, b, R): return s.turn(b, R @ s.W[b].T)

    def bend(s, p=0, y=0, r=0):
        R = E(p / 3, y / 3, r / 3)
        for b in ('spine', 'chest', 'upperChest'): s.local(b, R)
        return s

    def look(s, p=0, y=0, r=0):
        s.local('neck', E(p * .4, y * .4, r * .4)); s.local('head', E(p * .6, y * .6, r * .6)); return s

    def face(s, p=0, y=0, r=0, k=1.):
        """Points the head in a world direction."""
        want = E(p, y, r); D = part(want @ s.W['head'].T, k)
        s.turn('neck', part(D, .4)); s.turn('head', part(D, .6)); return s

    def _ik(s, a, b, c, to, pole):
        A, B, C = s.pos(a), s.pos(b), s.pos(c); la, lb = np.linalg.norm(B - A), np.linalg.norm(C - B)
        d = np.asarray(to, float) - A; L = np.clip(np.linalg.norm(d), abs(la - lb) + .02, (la + lb) * .995); d = norm(d)
        al = (la * la - lb * lb + L * L) / (2 * L); out = math.sqrt(max(0, la * la - al * al))
        n = np.asarray(pole, float); n = norm(n - d * (n @ d))
        e = norm(d * al + n * out); f = norm(d * L - e * la)
        return e, f, n, d

    def arm(s, side, to, pole=None, hand=None, palm=None, curl=.4, space='w', shrug=0.):
        """Wrist to a point. space: 'w' world, 'c' from the upper chest in its own frame, 'h' from the head, 'o' world offset from the upper chest."""
        g = SG[side]; U, F, H = 'upperArm' + side, 'foreArm' + side, 'hand' + side
        ref = {'c': 'upperChest', 'h': 'head'}.get(space)
        M = s.W[ref] if ref else I3; O = s.pos(ref) if ref else s.pos('upperChest') if space == 'o' else np.zeros(3)
        to = O + M @ np.asarray(to, float)
        pole = M @ np.asarray(pole if pole is not None else (g * .6, -1, -.3), float)
        if shrug: s.local('shoulder' + side, E(0, 0, g * shrug))
        e, f, n, d = s._ik(U, F, H, to, pole)
        hinge = norm(np.cross(d, n))
        s.set(U, align((g, 0, 0), (0, -g, 0), e, hinge)); Rf = align((g, 0, 0), (0, -g, 0), f, hinge)
        hd = M @ norm(hand) if hand is not None else f
        pm = M @ np.asarray(palm, float) if palm is not None else Rf @ V(0, -1, 0)
        Rh = align((g, 0, 0), (0, -1, 0), hd, pm)
        s.set(F, slerp(Rf, align((g, 0, 0), (0, -1, 0), f, Rh @ V(0, -1, 0)), .6)); s.set(H, Rh)
        s.fist(side, curl); return s

    def fist(s, side, curl):
        g = SG[side]; H = s.W['hand' + side]
        s.W['fingers' + side] = H @ ax((0, 0, 1), -g * math.degrees(curl)); s.W['fingers2' + side] = s.W['fingers' + side] @ ax((0, 0, 1), -g * math.degrees(curl * .9))
        s.W['thumb' + side] = H @ ax((0, 0, 1), -g * math.degrees(curl * .4)); return s

    def leg(s, side, to, pole=None, foot=None, space='w', point=None):
        """Ankle to a point. foot: (pitch, yaw, roll) of the foot in the same space, or `point` degrees of plantar flexion from the shin."""
        g = SG[side]; U, F, H = 'thigh' + side, 'shin' + side, 'foot' + side
        M = s.W['hips'] if space == 'b' else I3; O = s.root if space == 'b' else np.zeros(3)
        to = O + M @ np.asarray(to, float); pole = M @ np.asarray(pole if pole is not None else (g * .15, 0, 1), float)
        e, f, n, d = s._ik(U, F, H, to, pole)
        hinge = norm(np.cross(d, n))
        s.set(U, align((0, -1, 0), (-1, 0, 0), e, hinge)); s.set(F, align((0, -1, 0), (-1, 0, 0), f, hinge))
        if point is not None: s.set(H, s.W[F] @ E(point, 0, 0))
        else: s.set(H, M @ E(*(foot or (0, 0, 0))))
        return s

    def toe(s, side, deg): return s.local('toe' + side, E(-deg, 0, 0))

    def stand(s, w=.12, l=0., r=0., out=8, lift=(0, 0)):
        """Plants both feet; l and r shift each forward."""
        for side, z, up in (('L', l, lift[0]), ('R', r, lift[1])):
            g = SG[side]; s.leg(side, (g * w, SK.ankle + up, z), (g * .2, 0, 1), (0, g * out, 0))
        return s

    def mix(s, o, t):
        """Blends toward another pose, joint by joint."""
        if t <= 0: return s.copy()
        if t >= 1: return o.copy()
        q = Pose.__new__(Pose); q.W = {}; q.root = lerp(s.root, o.root, t)
        for b in TRACKS:
            p = PARENT[b]
            if p is None: q.W[b] = slerp(s.W[b], o.W[b], t)
            else: q.W[b] = q.W[p] @ slerp(s.W[p].T @ s.W[b], o.W[p].T @ o.W[b], t)
        return q

    def over(s, o, bones, t=1.):
        """Takes the local motion of some bones from another pose."""
        q = s.copy()
        for b in bones:
            p = PARENT[b]; L = o.W[p].T @ o.W[b] if p else o.W[b]
            q.W[b] = slerp(s.W[b], (q.W[p] @ L) if p else L, t)
        return q

    def ground(s, y=0., pad=None):
        """Drops the body until its lowest joint rests on the floor."""
        P = s.all(); R = {'hips': .11, 'spine': .1, 'chest': .11, 'upperChest': .11, 'head': .1, 'neck': .07, **(pad or {})}
        rad = lambda b: R.get(b, .05 if 'Arm' in b or 'shin' in b or 'thigh' in b else .03 if 'hand' in b else .07 if 'foot' in b else None)
        lo = min(P[b][1] - rad(b) for b in TRACKS if rad(b) is not None)
        s.root = s.root + [0, y - lo, 0]; return s


class Clip:
    def __init__(s, W, root, fps=30, loop=False, speed=0., **meta):
        s.W, s.root, s.fps, s.loop, s.speed, s.meta = W, np.asarray(root, float), fps, loop, speed, meta
    def __len__(s): return len(s.root)
    @property
    def dur(s): return (len(s) if s.loop else len(s) - 1) / s.fps
    def __getitem__(s, i): return Pose({b: s.W[b][i] for b in TRACKS}, s.root[i])
    @staticmethod
    def of(poses, fps=30, loop=False, **k): return Clip({b: np.array([p.W[b] for p in poses]) for b in TRACKS}, np.array([p.root for p in poses]), fps, loop, **k)
    def copy(s): return Clip({b: s.W[b].copy() for b in TRACKS}, s.root.copy(), s.fps, s.loop, s.speed, **s.meta)

    def at(s, t):
        f = t * s.fps; n = len(s)
        if s.loop: f %= n; i, j = int(f), (int(f) + 1) % n
        else: f = min(max(f, 0), n - 1); i = min(int(f), n - 2) if n > 1 else 0; j = min(i + 1, n - 1)
        return s[i].mix(s[j], f - i)

    def quats(s):
        out = []
        for b in TRACKS:
            p = PARENT[b]; L = s.W[b] if p is None else np.swapaxes(s.W[p], 1, 2) @ s.W[b]
            q = Rot.from_matrix(L).as_quat()
            for f in range(1, len(q)):
                if q[f] @ q[f - 1] < 0: q[f] *= -1
            out.append(q)
        return np.stack(out, 1)

    def resample(s, n, loop=None):
        loop = s.loop if loop is None else loop; m = len(s)
        t = np.linspace(0, m if (s.loop and loop) else m - 1, n, endpoint=not loop)
        i = np.minimum(t.astype(int), m - 1); j = (i + 1) % m if s.loop else np.minimum(i + 1, m - 1); f = (t - i)[:, None]
        W = {}
        for b in TRACKS:
            q = Rot.from_matrix(s.W[b]).as_quat(); a, c = q[i], q[j]; c = np.where((a * c).sum(1, keepdims=True) < 0, -c, c)
            W[b] = Rot.from_quat(norm(a * (1 - f) + c * f)).as_matrix()
        return Clip(W, s.root[i] * (1 - f) + s.root[j] * f, s.fps, loop, s.speed, **s.meta)

    def cut(s, t0, t1=None):
        a = int(round(t0 * s.fps)); b = len(s) if t1 is None else min(len(s), int(round(t1 * s.fps)) + 1)
        return Clip({k: v[a:b].copy() for k, v in s.W.items()}, s.root[a:b].copy(), s.fps, False, s.speed, **s.meta)

    def timed(s, dur, fps=30):
        """Plays the whole clip in `dur` seconds."""
        c = s.resample(max(2, int(round(dur * fps)) + (0 if s.loop else 1))); c.fps = fps; return c

    def rate(s, fps): return s.timed(s.dur, fps)

    def warp(s, keys, fps=30):
        """keys: [(out_t, src_t)] remaps time."""
        K = np.array(keys, float); ts = np.arange(int(round(K[-1, 0] * fps)) + 1) / fps
        return Clip.of([s.at(np.interp(t, K[:, 0], K[:, 1])) for t in ts], fps, False, speed=s.speed, **s.meta)

    def each(s, fn):
        """fn(pose, u, t) edits every frame; u runs 0..1."""
        out = []
        for i in range(len(s)):
            p = s[i]; r = fn(p, i / (len(s) if s.loop else max(1, len(s) - 1)), i / s.fps); out.append(r or p)
        return Clip.of(out, s.fps, s.loop, speed=s.speed, **s.meta)

    def looped(s, k=.6):
        n = int(k * s.fps); m = len(s) - n; out = []
        for i in range(m): out.append(s[m + i].mix(s[i], i / n) if i < n else s[i])
        return Clip.of(out, s.fps, True, speed=s.speed, **s.meta)

    def then(s, o, blend=0):
        A = [s[i] for i in range(len(s))]; B = [o[i] for i in range(len(o))]
        if blend:
            for i in range(blend): A[len(A) - blend + i] = A[len(A) - blend + i].mix(B[i], (i + 1) / (blend + 1))
            B = B[blend:]
        return Clip.of(A + B, s.fps, False, **s.meta)

    def centred(s, first=False):
        c = s.copy(); o = c.root[0] if first else c.root.mean(0); c.root = c.root - o * [1, 0, 1]; return c

    def inplace(s, keep=0.):
        c = s.copy(); d = (c.root[-1] - c.root[0]) * [1, 0, 1]; c.root = c.root - c.root[0] * [1, 0, 1] - np.linspace(0, 1, len(c))[:, None] * d * (1 - keep); return c

    def mirror(s):
        S = np.diag([-1., 1, 1]); sw = lambda b: b[:-1] + {'L': 'R', 'R': 'L'}[b[-1]] if b[-1] in 'LR' else b
        return Clip({sw(b): S @ s.W[b] @ S for b in TRACKS}, s.root * [-1, 1, 1], s.fps, s.loop, s.speed, **s.meta)

    def turned(s, R, about=None):
        c = s.copy(); o = np.zeros(3) if about is None else np.asarray(about, float)
        c.W = {b: R @ v for b, v in c.W.items()}; c.root = (c.root - o) @ R.T + o; return c

    def reverse(s): return Clip({b: v[::-1].copy() for b, v in s.W.items()}, s.root[::-1].copy(), s.fps, s.loop, s.speed, **s.meta)

    def shift(s, n):
        """Starts a loop n frames later."""
        return Clip({b: np.roll(v, -n, 0) for b, v in s.W.items()}, np.roll(s.root, -n, 0), s.fps, s.loop, s.speed, **s.meta)

    def track(s, b): return np.array([s[i].pos(b) for i in range(len(s))])


def gen(dur, fn, fps=30, loop=False, **k):
    """Builds a clip from fn(u, t) -> Pose."""
    n = max(2, int(round(dur * fps)))
    return Clip.of([fn(i / n, i / fps) for i in range(n if loop else n + 1)], fps, loop, **k)


EASE = {'s': ease, 'l': lambda t: t, 'o': lambda t: 1 - (1 - t) ** 3, 'i': lambda t: t * t, 'x': lambda t: 1 - (1 - t) ** 5}


def keys(K, fps=30, loop=False, **k):
    """K: [(t, pose[, ease])] where ease shapes the approach to that key."""
    K = [(e[0], e[1], e[2] if len(e) > 2 else 's') for e in K]
    def at(u, t):
        for (t0, a, _), (t1, b, e) in zip(K, K[1:]):
            if t <= t1: return a.mix(b, EASE[e](min(1, max(0, (t - t0) / max(t1 - t0, 1e-6)))))
        return K[-1][1]
    return gen(K[-1][0], at, fps, loop, **k)


def path(K, t, e='s'):
    """Interpolates values along [(t, value)]."""
    if t <= K[0][0]: return np.asarray(K[0][1], float)
    for (t0, a), (t1, b) in zip(K, K[1:]):
        if t <= t1: return lerp(a, b, EASE[e]((t - t0) / (t1 - t0)))
    return np.asarray(K[-1][1], float)


def cyc(K, u):
    """Smooth closed path through evenly spaced points."""
    P = np.asarray(K, float); n = len(P); f = (u % 1) * n; i = int(f); t = f - i
    a, b, c, d = P[i - 1], P[i % n], P[(i + 1) % n], P[(i + 2) % n]
    return .5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
