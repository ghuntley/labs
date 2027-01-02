"""Ways of standing and speaking, keyed over the idle loop with two-bone IK for the arms.

Positions are given in the frame of the chest, in hip heights: x outward from the
midline toward the arm's own side, y up from the shoulders, z forward."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from mocap import Clip, TRACKS
from rig import PARENT, align, norm, rot


def kids(b):
    out = [b]
    for k in TRACKS:
        if PARENT[k] in out: out.append(k)
    return out


def turn(c, b, R):
    R = np.broadcast_to(R, (len(c), 3, 3)); o = c.P[b].copy()
    for k in kids(b):
        c.W[k] = R @ c.W[k]; c.P[k] = o + np.einsum('fij,fj->fi', R, c.P[k] - o)


def eul(x=0, y=0, z=0, n=1):
    a = np.stack([np.broadcast_to(np.asarray(v, float), (n,)) for v in (y, x, z)], 1)
    return Rot.from_euler('YXZ', a, degrees=True).as_matrix()


def loop(c, n, reps=2):
    """`reps` passes of a looping clip, stretched to n frames."""
    one = c.cut(0, len(c) - 1)
    cat = lambda f: np.concatenate([f(one)] * reps + [f(one)[:1]])
    return Clip({k: cat(lambda q: q.W[k]) for k in c.W}, cat(lambda q: q.root), {k: cat(lambda q: q.P[k]) for k in c.P}, c.fps).resample(n + 1)


def reach(o, tgt, a, b, pole):
    """Middle and end joints of a two-bone chain from o toward tgt, bending toward pole."""
    d = tgt - o; r = np.clip(np.linalg.norm(d, axis=1), 0.1, (a + b) * 0.995); d = norm(d)
    pole = norm(pole - d * (pole * d).sum(1, keepdims=True))
    x = (a * a - b * b + r * r) / (2 * r); h = np.sqrt(np.maximum(a * a - x * x, 0))
    return o + d * x[:, None] + pole * h[:, None], o + d * r[:, None]


def keys(u, *ks):
    """Smooth periodic curve through (phase, value...) keys; the first and last must agree."""
    t = np.array([k[0] for k in ks]); v = np.array([k[1:] for k in ks], float)
    i = np.clip(np.searchsorted(t, u, 'right') - 1, 0, len(t) - 2); f = (u - t[i]) / (t[i + 1] - t[i]); f = f * f * (3 - 2 * f)
    return v[i] * (1 - f[:, None]) + v[i + 1] * f[:, None]


class Pose:
    def __init__(s, base, n=120, reps=2, square=0.8, stance=0.15, lift=0.06):
        c = s.c = loop(base, n, reps); s.n = n + 1; s.u = np.arange(n + 1) / n
        yaw = lambda b: (lambda f: np.degrees(np.arctan2(f[0], f[2])))(c.W[b].mean(0) @ [0, 0, 1.])
        # face forward, stand a little taller and set the feet under the hips
        ground = c.P['footL'][0, 1]
        turn(c, 'hips', rot([0, 1, 0], -yaw('chest') * square)); turn(c, 'neck', rot([0, 1, 0], -yaw('head')))
        f = c.W['head'].mean(0) @ [0, 0, 1.]; turn(c, 'head', rot([1, 0, 0], np.degrees(np.arcsin(f[1])) * 0.6))
        up = np.array([0, lift, 0]); c.root = c.root + up
        for k in c.P: c.P[k] = c.P[k] + up
        mid = c.P['hips'].mean(0)
        for sd, sg, dz in (('L', 1, 0.04), ('R', -1, -0.03)):
            T, S, Ft, To = 'thigh' + sd, 'shin' + sd, 'foot' + sd, 'toe' + sd
            a, b = np.linalg.norm(c.P[S][0] - c.P[T][0]), np.linalg.norm(c.P[Ft][0] - c.P[S][0])
            tgt = np.tile([mid[0] + sg * stance, ground, mid[2] + dz], (s.n, 1))
            kn, an = reach(c.P[T], tgt, a, b, np.tile(norm([sg * 0.25, 0, 1]), (s.n, 1)))
            for i in range(s.n):
                c.W[T][i] = align([0, -1, 0.], [0, 0, 1.], kn[i] - c.P[T][i], [sg * 0.25, 0, 1])
                c.W[S][i] = align([0, -1, 0.], [0, 0, 1.], an[i] - kn[i], [sg * 0.25, 0, 1])
            R = rot([0, 1, 0], sg * 12); toe = np.linalg.solve(c.W[Ft][0], c.P[To][0] - c.P[Ft][0])
            c.W[Ft] = c.W[To] = np.tile(R, (s.n, 1, 1)); c.P[S], c.P[Ft], c.P[To] = kn, an, an + R @ toe
        s.frame()

    def frame(s):
        f = s.c.W['chest'] @ [0, 0, 1.]; f[:, 1] = 0; f = norm(f); up = np.tile([0, 1., 0], (s.n, 1))
        s.F = np.stack([np.cross(up, f), up, f], 2)  # columns: left, up, forward
        s.o = (s.c.P['upperArmL'] + s.c.P['upperArmR']) / 2

    def w(self, ph=0, k=1): return np.sin(2 * np.pi * (self.u * k + ph))
    def vec(s, v, sg=1): return np.einsum('fij,fj->fi', s.F, np.broadcast_to(np.asarray(v, float), (s.n, 3)) * [sg, 1, 1])

    def bend(s, b, x=0, y=0, z=0):
        """Rotate a bone in the chest's frame: x leans forward, y turns left, z tilts right."""
        R = s.F @ eul(x, y, z, s.n) @ np.swapaxes(s.F, 1, 2); turn(s.c, b, R)
        if b in ('spine', 'chest', 'upperChest'): s.frame()

    def arm(s, sd, at, fingers, palm, elbow=(0.5, -1, -0.3)):
        sg = 1 if sd == 'L' else -1; c = s.c; U, L, H = 'upperArm' + sd, 'foreArm' + sd, 'hand' + sd
        sh = c.P[U]; a = np.linalg.norm(c.P[L][0] - sh[0]); b = np.linalg.norm(c.P[H][0] - c.P[L][0])
        el, wr = reach(sh, s.o + s.vec(at, sg), a, b, s.vec(elbow, sg))
        d1, d2 = norm(el - sh), norm(wr - el); d3 = norm(s.vec(fingers, sg)); pn = norm(s.vec(palm, sg))
        X, Z, D = [sg, 0, 0.], [0, 0, 1.], [0, -1, 0.]
        for i in range(s.n):
            hinge = norm(np.cross(d1[i], d2[i]))
            ref1 = np.cross(hinge, d1[i]); ref2 = np.cross(hinge, d2[i])
            c.W[U][i] = align(X, Z, d1[i], ref1)
            Rh = align(X, D, d3[i], pn[i])
            R2 = align(X, Z, d2[i], ref2)
            # the forearm takes most of the twist the hand asks for
            want = align(X, D, d2[i], Rh @ D)
            q0, q1 = Rot.from_matrix(R2).as_quat(), Rot.from_matrix(want).as_quat()
            if q0 @ q1 < 0: q1 = -q1
            c.W[L][i] = Rot.from_quat(q0 * 0.35 + q1 * 0.65).as_matrix(); c.W[H][i] = Rh
        c.P[L] = el; c.P[H] = wr


def off(p, dx=0, dy=0, dz=0):
    p = np.asarray(p, float); n = max(np.size(dx), np.size(dy), np.size(dz))
    return p + np.stack([np.broadcast_to(v, (n,)) for v in (dx, dy, dz)], 1)


def gestures(idle, fold):
    G = {}

    def make(name, fn, base=idle, n=120, reps=2, **kw):
        p = Pose(base, n, reps, **kw); fn(p); G[name] = p.c

    def hang(p, *sides):
        for sd in sides: p.arm(sd, off((0.3, -0.55, 0.04), dz=0.006 * p.w()), (0.1, -1, 0.12), (-1, 0, -0.25), (0.3, 0, -1))

    def life(p, k=1.0, beats=4):
        """The small movements of a head in conversation."""
        p.bend('head', x=2.2 * k * p.w(0.1, beats) + 1.5 * k * p.w(0.3, 2), y=3 * k * p.w(0.2, 1), z=2 * k * p.w(0.6, 1))

    # ---- standing
    make('stand', lambda p: hang(p, 'L', 'R'), n=75, reps=1)

    def behind(p):
        p.bend('chest', x=-3)
        for sd, dy in (('L', 0.0), ('R', 0.03)): p.arm(sd, (0.04, -0.43 + dy, -0.2), (-1, -0.2, -0.1), (0, 0, 1) if sd == 'L' else (0, 0, -1), (1, -0.4, -0.5))
    make('behind', behind, n=75, reps=1)

    def clasp(p):
        for sd, dz in (('L', 0.0), ('R', 0.035)): p.arm(sd, (0.07, -0.42, 0.2 + dz), (-0.9, -0.45, 0.1), (0, 0.1, -1), (1, -0.5, -0.2))
    make('clasp', clasp, n=75, reps=1)

    def akimbo(p):
        p.bend('chest', x=-2)
        for sd in 'LR': p.arm(sd, (0.25, -0.36, 0.0), (-0.45, -0.6, 0.65), (-1, -0.2, -0.2), (1, 0.1, -0.45))
    make('akimbo', akimbo, n=75, reps=1, stance=0.19)

    def hip(p):
        p.bend('chest', z=2); hang(p, 'R')
        p.arm('L', (0.25, -0.36, 0.0), (-0.45, -0.6, 0.65), (-1, -0.2, -0.2), (1, 0.1, -0.45))
    make('hip', hip, n=75, reps=1)

    def bowed(p):
        p.bend('chest', x=6); p.bend('neck', x=8); p.bend('head', x=10 + 1.5 * p.w(), z=3)
        for sd, dz in (('L', 0.0), ('R', 0.03)): p.arm(sd, (0.06, -0.45, 0.2 + dz), (-0.9, -0.5, 0.1), (0, 0.1, -1), (1, -0.5, -0.2))
    make('bowed', bowed, n=75, reps=1)

    def ponder(p):
        p.bend('head', x=6, z=-5)
        p.arm('L', (-0.1, -0.3, 0.24), (-1, 0.15, 0.1), (0, 1, 0.2), (1, -0.6, 0.1))
        p.arm('R', (0.06, -0.06, 0.2), (-0.3, 0.9, -0.3), (-0.3, 0.1, -1), (0.3, -1, 0.6))
    make('ponder', ponder, n=75, reps=1)

    # ---- speaking
    def explain(p):
        """One open hand offered, beating gently with the words."""
        u = p.u; k = keys(u, (0, 0.2, -0.3, 0.36), (0.2, 0.26, -0.24, 0.42), (0.32, 0.25, -0.29, 0.42), (0.5, 0.18, -0.25, 0.38), (0.65, 0.24, -0.3, 0.4), (0.85, 0.2, -0.28, 0.36), (1, 0.2, -0.3, 0.36))
        p.bend('chest', y=4 + 2 * p.w(), x=2); life(p)
        hang(p, 'L'); p.arm('R', k + [0, 0.05, 0], (-0.15, 0.15, 1), (-0.5, 0.85, 0.1), (0.6, -1, -0.3))
    make('explain', explain)

    def reason(p):
        """Both hands low and open, moving apart and together."""
        u = p.u; k = keys(u, (0, 0.14, -0.32, 0.34), (0.25, 0.24, -0.27, 0.38), (0.4, 0.22, -0.31, 0.38), (0.6, 0.15, -0.28, 0.36), (0.8, 0.2, -0.3, 0.36), (1, 0.14, -0.32, 0.34))
        p.bend('chest', x=2 + p.w(0, 2)); life(p)
        k = k + [0, 0.05, 0]
        p.arm('R', k, (-0.3, 0.2, 1), (-0.8, 0.6, 0), (0.6, -1, -0.3))
        p.arm('L', np.roll(k[:-1], 8, 0)[np.arange(p.n) % (p.n - 1)] + [0, -0.02, -0.02], (-0.3, 0.2, 1), (-0.8, 0.6, 0), (0.6, -1, -0.3))
    make('reason', reason)

    def urge(p):
        """Leaning in, a fist driving the point home."""
        u = p.u; k = keys(u, (0, 0.16, -0.3, 0.36), (0.12, 0.14, -0.2, 0.36), (0.2, 0.13, -0.32, 0.42), (0.35, 0.14, -0.22, 0.38), (0.43, 0.12, -0.33, 0.43), (0.7, 0.18, -0.26, 0.38), (0.8, 0.15, -0.32, 0.4), (1, 0.16, -0.3, 0.36))
        p.bend('spine', x=5); p.bend('chest', x=4 + 2 * p.w(0.1, 3), y=6); p.bend('head', x=-6); life(p, 1.4, 6)
        hang(p, 'L'); p.arm('R', k + [0, 0.06, 0], (-0.2, 0.1, 1), (-1, -0.2, 0), (0.7, -1, -0.2))
    make('urge', urge, stance=0.19)

    def point(p):
        u = p.u; k = keys(u, (0, 0.14, -0.16, 0.5), (0.15, 0.12, -0.13, 0.56), (0.3, 0.13, -0.17, 0.52), (0.45, 0.12, -0.14, 0.56), (0.75, 0.16, -0.2, 0.48), (1, 0.14, -0.16, 0.5))
        p.bend('chest', x=4, y=10); p.bend('neck', y=-8); life(p, 1.0, 4)
        hang(p, 'L'); p.arm('R', k, (-0.15, 0.15, 1), (-0.9, -0.4, 0), (0.6, -1, 0))
    make('point', point)

    def heart(p):
        """A hand laid on the chest."""
        p.bend('chest', x=3 + p.w()); p.bend('head', x=4, z=4); life(p, 0.6, 2)
        hang(p, 'L'); p.arm('R', (0.08, -0.2, 0.2), (-0.85, 0.5, -0.1), (0, 0, -1), (0.8, -1, 0))
    make('heart', heart)

    def plead(p):
        u = p.u; k = keys(u, (0, 0.17, -0.26, 0.4), (0.3, 0.22, -0.22, 0.44), (0.55, 0.18, -0.27, 0.42), (0.8, 0.2, -0.24, 0.43), (1, 0.17, -0.26, 0.4))
        p.bend('chest', x=6); p.bend('head', x=-5, z=4); life(p, 0.8, 3)
        for sd in 'LR': p.arm(sd, k + [0, 0.03, 0], (-0.2, 0.25, 1), (-0.3, 1, 0), (0.5, -1, -0.2))
    make('plead', plead)

    def shrug(p):
        u = p.u; k = keys(u, (0, 0.36, -0.3, 0.26), (0.2, 0.42, -0.24, 0.28), (0.5, 0.4, -0.26, 0.28), (0.75, 0.36, -0.3, 0.27), (1, 0.36, -0.3, 0.26))
        p.bend('head', z=6 + 2 * p.w(), x=-2); life(p, 0.7, 3)
        for sd in 'LR': p.arm(sd, k, (0.6, 0.2, 0.8), (0, 1, 0.1), (0.3, -1, -0.4))
    make('shrug', shrug)

    def quiet(p):
        """Hands clasped low, the head doing the talking."""
        p.bend('chest', x=2 + p.w(), y=2 * p.w(0.3)); life(p, 1.1, 3)
        for sd, dz in (('L', 0.0), ('R', 0.035)): p.arm(sd, off((0.07, -0.4, 0.21 + dz), dy=0.008 * p.w(0, 3)), (-0.9, -0.45, 0.1), (0, 0.1, -1), (1, -0.5, -0.2))
    make('quiet', quiet)

    def command(p):
        """Hands behind the back, chin up."""
        p.bend('chest', x=-3, y=3 * p.w()); p.bend('head', x=-4); life(p, 1.0, 4)
        for sd, dy in (('L', 0.0), ('R', 0.03)): p.arm(sd, (0.04, -0.43 + dy, -0.2), (-1, -0.2, -0.1), (0, 0, 1) if sd == 'L' else (0, 0, -1), (1, -0.4, -0.5))
    make('command', command)

    def grieve(p):
        p.bend('chest', x=6 + p.w()); p.bend('neck', x=6); p.bend('head', x=8, y=4 * p.w(), z=3); life(p, 0.5, 2)
        p.arm('L', (-0.08, -0.34, 0.22), (-1, 0.1, 0), (0, 0, -1), (1, -0.6, 0))
        p.arm('R', (-0.1, -0.3, 0.25), (-1, 0.2, -0.1), (0, 0, -1), (1, -0.6, 0))
    make('grieve', grieve)

    def recoil(p):
        """Hands raised a little, leaning away."""
        p.bend('spine', x=-5); p.bend('head', x=3, y=5 * p.w(0, 2)); life(p, 0.8, 5)
        for sd in 'LR': p.arm(sd, off((0.2, -0.16, 0.34), dy=0.01 * p.w(0.2, 4)), (-0.1, 0.8, 0.6), (-0.1, 0.3, 1), (0.6, -1, -0.1))
    make('recoil', recoil)

    def wonder(p):
        p.bend('chest', x=-3); p.bend('head', x=-8, y=6 * p.w()); life(p, 0.5, 2)
        for sd in 'LR': p.arm(sd, off((0.3, -0.3, 0.3), dy=0.015 * p.w(0, 2)), (0.3, 0.3, 1), (-0.3, 0.9, 0.2), (0.6, -1, -0.3))
    make('wonder', wonder)

    def muse(p):
        p.bend('head', x=3, z=-5); life(p, 0.8, 3)
        p.arm('L', (-0.1, -0.3, 0.24), (-1, 0.15, 0.1), (0, 1, 0.2), (1, -0.6, 0.1))
        p.arm('R', off((0.14, -0.14, 0.3), dx=0.03 * p.w(0, 2), dy=0.02 * p.w(0.25, 2)), (-0.1, 0.8, 0.6), (-0.8, 0, 0.5), (0.4, -1, 0.4))
    make('muse', muse)

    def folded(p):
        p.bend('chest', x=-2, y=2 * p.w()); life(p, 1.2, 4)
    make('folded', folded, base=fold)

    def present(p):
        """An arm swept out to one side."""
        u = p.u; k = keys(u, (0, 0.42, -0.24, 0.34), (0.3, 0.52, -0.18, 0.3), (0.6, 0.5, -0.2, 0.3), (1, 0.42, -0.24, 0.34))
        p.bend('chest', y=-6); p.bend('neck', y=4); life(p)
        hang(p, 'L'); p.arm('R', k, (0.8, 0.2, 0.6), (-0.2, 1, 0.2), (0.3, -1, -0.3))
    make('present', present)

    def drift(p):
        """Hanging in the air, arms loose and feet trailing."""
        c = p.c; p.bend('chest', x=-2 + 1.5 * p.w())
        for sd, sg, ph in (('L', 1, 0), ('R', -1, 0.4)):
            p.arm(sd, off((0.36, -0.5, 0.06), dx=0.02 * p.w(ph), dy=0.015 * p.w(ph + 0.2)), (0.4, -0.9, 0.15), (-0.6, -0.6, 0.3), (0.6, -0.5, -1))
            turn(c, 'thigh' + sd, eul((-14 if sg > 0 else 4) + 3 * p.w(ph), 0, 0, p.n)); turn(c, 'shin' + sd, eul((28 if sg > 0 else 12) + 4 * p.w(ph + 0.1), 0, 0, p.n))
            turn(c, 'foot' + sd, rot([1, 0, 0], 35))
    make('drift', drift)
    return G
