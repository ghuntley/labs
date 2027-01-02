"""Hand-set poses and the means to lay them over captured motion. Metres on the reference frame; x to the figure's left, z forward."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from common import norm
from rig import TRACKS, PARENT, align
from mocap import Clip, OFF, HIP, ANK, LEG, UPPER, ARMS, ARML, ARMR, LEGS, TI, fk, slerp, from_local

L1, L2 = np.linalg.norm(OFF['foreArmL']), np.linalg.norm(OFF['handL']); ARM = L1 + L2
T1, T2 = np.linalg.norm(OFF['shinL']), np.linalg.norm(OFF['footL'])
V = lambda *a: np.array(a, float)
KIDS = {b: [c for c in TRACKS if PARENT[c] == b] for b in TRACKS}
def below(b): return [b] + [x for c in KIDS[b] for x in below(c)]
SUB = {b: below(b) for b in TRACKS}


def R(pitch=0, yaw=0, roll=0):
    """Degrees. pitch > 0 leans forward, yaw > 0 turns to the left, roll > 0 tips toward the right."""
    return Rot.from_euler('YXZ', [yaw, pitch, roll], degrees=True).as_matrix()


def part(M, k): return Rot.from_rotvec(Rot.from_matrix(M).as_rotvec() * k).as_matrix()
def mixr(A, B, k): return A @ part(A.T @ B, k)
def ease(x): x = min(1., max(0., x)); return x * x * (3 - 2 * x)
def env(t, a, b, c, d): return ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)))
def lerp(a, b, k): return np.asarray(a, float) * (1 - k) + np.asarray(b, float) * k
def S(ph, k=1, o=0): return np.sin((ph * k + o) * 2 * np.pi)
def keys(t, *ks):
    """Eased path through (time, value) keys."""
    if t <= ks[0][0]: return np.asarray(ks[0][1], float) if np.ndim(ks[0][1]) else ks[0][1]
    for (a, x), (b, y) in zip(ks, ks[1:]):
        if t <= b: return lerp(x, y, ease((t - a) / (b - a))) if np.ndim(x) else x + (y - x) * ease((t - a) / (b - a))
    return np.asarray(ks[-1][1], float) if np.ndim(ks[-1][1]) else ks[-1][1]


def wob(t, seed=0, f=1.):
    """Smooth wandering in about -1..1."""
    return (np.sin(t * 1.3 * f + seed * 1.7) * .5 + np.sin(t * 2.9 * f + seed * 4.1) * .3 + np.sin(t * 5.3 * f + seed * 2.3) * .2)


def lwob(ph, seed=0, n=3):
    """The same, closing over a loop."""
    return sum(np.sin(2 * np.pi * (ph * (n + i * 2 + (seed + i) % 3)) + seed * 1.3 + i * 2.1) / (i + 1.5) for i in range(3))


def ik(a, t, l1, l2, pole):
    d = t - a; n = np.linalg.norm(d) + 1e-9; u = d / n
    n = min(max(n, abs(l1 - l2) + 1e-3), (l1 + l2) * .9995)
    x = (l1 * l1 - l2 * l2 + n * n) / (2 * n); h = np.sqrt(max(0, l1 * l1 - x * x))
    p = norm(pole - u * np.dot(pole, u))
    return a + u * x + p * h, a + u * n


class Pose:
    def __init__(s, root=(0, HIP * .985, 0), hips=None):
        s.root = np.array(root, float); s.W = {b: np.eye(3) for b in TRACKS}; s.grip = [.25, .25]
        if hips is not None: s.W = {b: hips for b in TRACKS}
        s.fk()

    @staticmethod
    def of(c, i):
        p = Pose.__new__(Pose); p.root = c.root[i].copy(); p.W = {b: c.W[b][i].copy() for b in TRACKS}
        p.grip = list(c.grip[i]) if c.grip is not None else [.25, .25]; return p.fk()

    def copy(s):
        p = Pose.__new__(Pose); p.root = s.root.copy(); p.W = dict(s.W); p.grip = list(s.grip); return p.fk()

    def fk(s): s.P = fk(s.W, s.root); return s

    def turn(s, b, M, world=False):
        """Rotates a bone and all below it, in its own frame or the world's."""
        D = M if world else s.W[b] @ M @ s.W[b].T
        for c in SUB[b]: s.W[c] = D @ s.W[c]
        return s.fk()

    def bend(s, pitch=0, yaw=0, roll=0):
        for b, k in (('spine', .3), ('chest', .35), ('upperChest', .35)): s.turn(b, R(pitch * k, yaw * k, roll * k))
        return s

    def look(s, nod=0, yaw=0, tilt=0):
        s.turn('neck', R(nod * .4, yaw * .4, tilt * .4)); return s.turn('head', R(nod * .6, yaw * .6, tilt * .6))

    def torso(s, lean=2, yaw=0, roll=0, nod=0, look=0, tilt=0):
        H = s.W['hips']
        for b, k in (('spine', .3), ('chest', .65), ('upperChest', 1)): s.W[b] = H @ R(lean * k, yaw * k, roll * k)
        C = s.W['upperChest']; s.W['neck'] = C @ R(nod * .4, look * .4, tilt * .4); s.W['head'] = C @ R(nod, look, tilt)
        for b in ARMS: s.W[b] = C
        return s.fk()

    def move(s, d): s.root = s.root + np.asarray(d, float); return s.fk()

    # points in the frame of a bone, given as offsets in the T-pose
    def at(s, b, off): return s.P[b] + s.W[b] @ np.asarray(off, float)
    def chest(s, x, y, z): return s.at('upperChest', (x, y, z))
    def headp(s, x, y, z): return s.at('head', (x, y, z))

    def leg(s, sd, foot, yaw=None, pole=None, pitch=0, toe=0, F=None):
        sg = 1 if sd == 'L' else -1; yaw = sg * 8 if yaw is None else yaw
        Fm = R(pitch, yaw) if F is None else F; a = s.P['thigh' + sd]
        pole = (R(0, yaw) if F is None else F) @ V(sg * .1, 0, 1) if pole is None else np.asarray(pole, float)
        k, e = ik(a, np.asarray(foot, float), T1, T2, pole)
        side = norm(np.cross(pole, norm(e - a)))
        s.W['thigh' + sd] = align(V(0, -1, 0), V(1, 0, 0), k - a, side); s.W['shin' + sd] = align(V(0, -1, 0), V(1, 0, 0), e - k, side)
        s.W['foot' + sd] = Fm; s.W['toe' + sd] = Fm @ R(toe)
        return s.fk()

    def limb(s, sd, swing=0, out=0, knee=0, point=0, twist=0):
        """A leg set by angles from the hips: swing forward, out to the side, knee bend, toes pointed."""
        sg = 1 if sd == 'L' else -1; H = s.W['hips']
        s.W['thigh' + sd] = H @ R(0, sg * twist, sg * out) @ R(-swing); s.W['shin' + sd] = s.W['thigh' + sd] @ R(knee)
        s.W['foot' + sd] = s.W['shin' + sd] @ R(point); s.W['toe' + sd] = s.W['foot' + sd]
        return s.fk()

    def reach(s, sd, target, pole=(.4, -1, -.3), palm=(-1, 0, 0), point=None, grip=None, lift=0, fwd=0, world=False, k=1.):
        """Puts the wrist at a world point. pole, palm and point are for the left arm (x outward), in chest space unless world."""
        sg = 1 if sd == 'L' else -1; C = s.W['upperChest']; old = {b: s.W[b] for b in (ARML if sd == 'L' else ARMR)}
        w = (lambda v: np.asarray(v, float)) if world else (lambda v: C @ (np.asarray(v, float) * [sg, 1, 1]))
        if lift or fwd or k >= 1: s.W['shoulder' + sd] = (C if k >= 1 else s.W['shoulder' + sd]) @ R(0, -sg * fwd, sg * lift)
        s.fk(); a = s.P['upperArm' + sd]; out = V(sg, 0, 0)
        e, h = ik(a, np.asarray(target, float), L1, L2, w(pole)); u, f = norm(e - a), norm(h - e)
        hinge = np.cross(u, f)
        if np.linalg.norm(hinge) < .08: hinge = np.cross(u, -w(pole)) + hinge
        hinge = norm(hinge)
        s.W['upperArm' + sd] = align(out, V(0, -sg, 0), u, hinge)
        pn = norm(w(palm)); back = -norm(pn - f * np.dot(pn, f))
        nat = align(out, V(0, -sg, 0), f, hinge); want = align(out, V(0, 1, 0), f, back)
        s.W['foreArm' + sd] = mixr(nat, want, .55)
        d = f if point is None else norm(w(point))
        s.W['hand' + sd] = align(out, V(0, 1, 0), d, -pn)
        if k < 1:
            for b in old: s.W[b] = mixr(old[b], s.W[b], k)
        if grip is not None: i = 0 if sd == 'L' else 1; s.grip[i] = s.grip[i] + (grip - s.grip[i]) * k
        return s.fk()

    def arm(s, sd, reach, *a_, **kw):
        """reach: wrist offset from the shoulder in arm lengths, x outward, in chest space."""
        sg = 1 if sd == 'L' else -1; C = s.W['upperChest']
        a = s.P['upperChest'] + C @ (OFF['shoulder' + sd] + OFF['upperArm' + sd])
        return s.reach(sd, a + C @ (np.asarray(reach, float) * [sg, 1, 1]) * ARM, *a_, **kw)

    def both(s, a, b=None): return s.arm('L', **a).arm('R', **(b or a))

    def hold_feet(s, fn):
        """Applies fn while the feet stay planted."""
        keep = {sd: (s.P['foot' + sd].copy(), s.W['foot' + sd], s.W['toe' + sd], s.P['shin' + sd] - (s.P['thigh' + sd] + s.P['foot' + sd]) / 2) for sd in 'LR'}
        fn(s)
        for sd, (p, F, T, pole) in keep.items():
            s.leg(sd, p, pole=pole + s.W['hips'] @ V(0, 0, .05), F=F); s.W['toe' + sd] = T
        return s.fk()


def blend(a, b, k):
    p = Pose.__new__(Pose); p.root = lerp(a.root, b.root, k); p.grip = list(lerp(a.grip, b.grip, k))
    # through local rotations, so that limbs swing rather than shear
    la = {n: a.W[n] if PARENT[n] is None else a.W[PARENT[n]].T @ a.W[n] for n in TRACKS}
    lb = {n: b.W[n] if PARENT[n] is None else b.W[PARENT[n]].T @ b.W[n] for n in TRACKS}
    M = slerp(np.array([la[n] for n in TRACKS]), np.array([lb[n] for n in TRACKS]), k); p.W = {}
    for i, n in enumerate(TRACKS): p.W[n] = M[i] if PARENT[n] is None else p.W[PARENT[n]] @ M[i]
    return p.fk()


def mixa(a, b, k):
    """Between two arm shapes."""
    d = {'lift': 0, 'fwd': 0, 'pole': (.4, -1, -.3), 'palm': (-1, 0, 0), 'grip': .25}; out = {}
    for key in set(a) | set(b):
        x = a.get(key, d.get(key, norm(a['reach']))); y = b.get(key, d.get(key, norm(b['reach']))); out[key] = lerp(x, y, k)
    return out


def bake(fn, secs, fps=15, loop=True, **meta):
    n = max(2, int(round(secs * fps))); ts = [i / fps for i in range(n if loop else n + 1)]
    return stack([fn(t, t / secs) for t in ts], fps, loop, **meta)


def stack(P, fps, loop=False, **meta):
    return Clip({b: np.stack([p.W[b] for p in P]) for b in TRACKS}, np.stack([p.root for p in P]), fps, loop, grip=np.array([p.grip for p in P]), **meta)


def edit(c, fn):
    """fn(pose, t, phase) applied to every frame of a clip."""
    P = []
    for i in range(len(c)):
        p = Pose.of(c, i); r = fn(p, i / c.fps, i / max(1, len(c) if c.loop else len(c) - 1)); P.append(r or p)
    o = stack(P, c.fps, c.loop, **c.meta); o.speed = c.speed; return o


def keyed(seq, fps=20, **meta):
    """Through (time, Pose) keys."""
    def fn(t, ph):
        for (a, x), (b, y) in zip(seq, seq[1:]):
            if t <= b: return blend(x, y, ease((t - a) / max(b - a, 1e-6)))
        return seq[-1][1]
    return bake(fn, seq[-1][0], fps, False, **meta)


def graft(base, top, bones=UPPER + ARMS, k=1.):
    """The upper body of one clip on the lower body of another."""
    n = len(base); t2 = top.at(np.arange(n) / n * top.dur * max(1, round(base.dur / top.dur))) if base.loop and top.loop else top.at(np.arange(n) / base.fps)
    A, B = base.local(), t2.local()
    for b in bones: A[b] = slerp(A[b], B[b], k) if k < 1 else B[b]
    g = base.grip if t2.grip is None else t2.grip
    return from_local(A, base.root, fps=base.fps, loop=base.loop, speed=base.speed, grip=g, **base.meta)


# ------------------------------------------------------------------ common shapes
def hang(sw=0, out=0, **k): return {**dict(reach=(.12 + out, -.96, .06 + sw), pole=(.3, 0, -1), palm=(-1, 0, -.25), point=(.03, -1, .15), grip=.25), **k}
def A(reach, pole=(.4, -1, -.3), palm=(-1, 0, 0), point=None, grip=.25, **k):
    d = dict(reach=reach, pole=pole, palm=palm, grip=grip, **k)
    if point is not None: d['point'] = point
    return d


def stand(ph=0, weight=.6, wide=0., lean=2, yaw=0, roll=0, nod=0, look=0, tilt=0, sway=1., drop=0., step=0.):
    s = S(ph) * sway; b = S(ph, 2) * sway; x = weight * .03 + s * .01
    p = Pose((x, HIP * .982 - drop + b * .002, 0), R(0, -4 * weight, 2.5 * weight))
    p.torso(lean + b * .6, yaw + 4 * weight + s * 1.2, roll - 4 * weight - s, nod + b * .6, look, tilt)
    for sd, sg in (('L', 1), ('R', -1)):
        free = max(0, -sg * weight)
        p.leg(sd, (sg * (.12 + wide + free * .03), ANK, free * .08 - .01 + sg * step), sg * (9 + free * 8))
    return p
