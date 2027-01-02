"""Two-handed spear work, keyed as whole-body poses and solved with IK.

Each key places the hips, turns the body, sets the feet and lays the shaft.
Hips lead the chest and the chest leads the hands, so blows carry weight.
Positions are in hip heights in the fighter's frame: +x left, +y up, +z forward."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot, Slerp
from mocap import Clip
from rig import align, norm, rot
from gestures import turn, eul, reach
from gait import leg, shift, TOE

# hip offset, hip yaw, chest yaw, lean, rear grip, shaft yaw, shaft pitch, grip gap, left foot (fwd, up), right foot (fwd, up)
G = dict(o=(0, 0, 0), hy=0, cy=0, ln=4, g=(-0.2, 1.12, -0.12), sy=14, sp=8, gap=0.5, fl=(0, 0), fr=(0, 0), roll=0)


def K(**k): return {**G, **k}


def curve(keys, t, lag=0.0):
    """Eased path through (time, pose) keys, with the ease of each span set by an optional third item."""
    ts = np.array([k[0] for k in keys]); names = list(G)
    V = np.array([np.concatenate([np.atleast_1d(np.asarray(k[1][n], float)) for n in names]) for k in keys])
    x = np.clip(t - lag, ts[0], ts[-1]); i = np.clip(np.searchsorted(ts, x, 'right') - 1, 0, len(ts) - 2)
    f = (x - ts[i]) / (ts[i + 1] - ts[i])
    mode = np.array([keys[j + 1][2] if len(keys[j + 1]) > 2 else 'io' for j in i])
    e = np.where(mode == 'in', f ** 2.2, np.where(mode == 'out', 1 - (1 - f) ** 2.5, np.where(mode == 'lin', f, f * f * (3 - 2 * f))))
    out = V[i] * (1 - e[:, None]) + V[i + 1] * e[:, None]; r, o = {}, 0
    for n in names:
        w = np.size(G[n]); r[n] = out[:, o:o + w] if w > 1 else out[:, o]; o += w
    return r


def grip(c, sd, at, shaft, pole):
    """Closes a hand on a shaft. `at` is the centre of the fist."""
    sg = 1 if sd == 'L' else -1; U, L, H = 'upperArm' + sd, 'foreArm' + sd, 'hand' + sd
    a, b = np.linalg.norm(c.P[L][0] - c.P[U][0]), np.linalg.norm(c.P[H][0] - c.P[L][0])
    X, Z, D = np.array([sg, 0, 0.]), np.array([0, 0, 1.]), np.array([0, -1, 0.])
    fist = np.array([sg * 0.087, -0.03, 0])
    sh = c.P[U]; wr = at.copy(); Rh = np.zeros((len(c), 3, 3))
    for _ in range(3):
        el, w2 = reach(sh, wr, a, b, pole)
        d = norm(w2 - el)
        for i in range(len(c)): Rh[i] = align(Z, X, shaft[i], d[i])
        wr = at - Rh @ fist
    el, w2 = reach(sh, wr, a, b, pole)
    d1, d2 = norm(el - sh), norm(w2 - el)
    for i in range(len(c)):
        h = norm(np.cross(d1[i], d2[i]))
        c.W[U][i] = align(X, Z, d1[i], np.cross(h, d1[i]))
        R2 = align(X, Z, d2[i], np.cross(h, d2[i])); want = align(X, D, d2[i], Rh[i] @ D)
        c.W[L][i] = Slerp([0, 1], Rot.from_matrix([R2, want]))(0.6).as_matrix()
    c.W[H] = Rh; c.P[L] = el; c.P[H] = w2


def fighter(base, P):
    n = len(P['hy'])
    c = Clip({k: np.repeat(v[:1], n, 0) for k, v in base.W.items()}, np.repeat(base.root[:1], n, 0), {k: np.repeat(v[:1], n, 0) for k, v in base.P.items()}, 30)
    feet = {sd: (c.P['foot' + sd].copy(), c.W['foot' + sd].copy(), c.W['toe' + sd].copy()) for sd in 'LR'}
    shift(c, P['o'] + [0, 0.05, 0])
    turn(c, 'hips', eul(y=P['hy'], n=n))
    turn(c, 'spine', eul(x=P['ln'] * 0.5, y=P['cy'] * 0.5, z=P['roll'] * 0.5, n=n)); turn(c, 'chest', eul(x=P['ln'] * 0.5, y=P['cy'] * 0.5, z=P['roll'] * 0.5, n=n))
    # eyes stay on the foe
    turn(c, 'neck', eul(x=-P['ln'] * 0.4, y=-(P['hy'] + P['cy']) * 0.4, n=n)); turn(c, 'head', eul(x=-P['ln'] * 0.4, y=-(P['hy'] + P['cy']) * 0.45, n=n))
    for sd, sg, key in (('L', 1, 'fl'), ('R', -1, 'fr')):
        at, R, Rt = feet[sd]; m = P[key]
        at = at + np.stack([0 * m[:, 0], m[:, 1], m[:, 0]], 1)
        lift = np.clip(m[:, 1] * 150, 0, 25) + (np.clip(-m[:, 0] * 60 + P['o'][:, 2] * 60, 0, 30) if sd == 'R' else 0)
        R2 = np.array([r @ rot([1, 0, 0], l) for r, l in zip(R, lift)])
        at = at + R @ TOE - R2 @ TOE
        leg(c, sd, at, R2, norm(np.tile([sg * 0.35 + (0 if sg > 0 else -0.3), 0, 1.], (n, 1)))); c.W['toe' + sd] = Rt if sd == 'R' else R2
    y, p = np.radians(P['sy']), np.radians(P['sp'])
    ax = np.stack([np.sin(y) * np.cos(p), np.sin(p), np.cos(y) * np.cos(p)], 1)
    g = P['g'] + P['o'] * [1, 1, 1]
    grip(c, 'R', g, ax, norm(np.tile([-0.6, -1, -0.5], (n, 1))))
    grip(c, 'L', g + ax * P['gap'][:, None], ax, norm(np.tile([0.5, -1, 0.0], (n, 1))))
    return c


def move(base, keys, dur):
    t = np.arange(int(round(dur * 30)) + 1) / 30
    body, chest, hands = curve(keys, t, -0.04), curve(keys, t, -0.015), curve(keys, t, 0.0)
    P = dict(hands); P.update(o=body['o'], hy=body['hy'], fl=body['fl'], fr=body['fr'], cy=chest['cy'], ln=chest['ln'], roll=chest['roll'])
    return fighter(base, P)


def polearms(base):
    out = {}
    n = 60; t = np.arange(n + 1) / n * 2 * np.pi; s, q = np.sin(t), np.cos(t)
    P = curve([(0, G), (1, G)], np.zeros(n + 1))
    P['o'] = np.stack([0.01 * q, 0.012 * s, 0.01 * q], 1); P['g'] = P['g'] + np.stack([0 * s, 0.012 * np.sin(t - 0.6), 0.015 * q], 1)
    P['sp'] = P['sp'] + 1.5 * np.sin(t - 1); P['sy'] = P['sy'] + 2 * q; P['ln'] = P['ln'] + s
    out['spearGuard'] = (fighter(base, P), None)

    # a straight thrust behind a stepping lead foot
    back = K(o=(0, -0.02, -0.08), hy=-10, cy=-14, ln=0, g=(-0.24, 1.14, -0.32), sy=12, sp=4, gap=0.55)
    hit = K(o=(0, -0.06, 0.24), hy=22, cy=26, ln=14, g=(-0.08, 1.24, 0.2), sy=4, sp=2, gap=0.3, fl=(0.3, 0))
    thru = K(o=(0, -0.08, 0.28), hy=26, cy=30, ln=17, g=(-0.07, 1.22, 0.25), sy=3, sp=0, gap=0.28, fl=(0.3, 0))
    out['thrust'] = (move(base, [(0, G), (0.1, back), (0.2, hit, 'in'), (0.3, thru, 'out'), (0.42, thru), (0.75, G)], 0.75), 0.2)

    # a rising jab at the head, weight thrown onto the front leg
    back = K(o=(0.02, -0.06, -0.04), hy=-8, cy=-10, ln=10, g=(-0.22, 1.0, -0.28), sy=12, sp=18, gap=0.55)
    hit = K(o=(0, 0.02, 0.2), hy=20, cy=24, ln=6, g=(-0.1, 1.3, 0.18), sy=5, sp=14, gap=0.32, fl=(0.22, 0))
    thru = K(o=(0, 0.03, 0.22), hy=23, cy=28, ln=5, g=(-0.09, 1.33, 0.22), sy=4, sp=16, gap=0.3, fl=(0.22, 0))
    out['thrust2'] = (move(base, [(0, G), (0.1, back), (0.2, hit, 'in'), (0.3, thru, 'out'), (0.4, thru), (0.72, G)], 0.72), 0.2)

    # a flat sweep from right to left
    back = K(o=(-0.04, -0.03, -0.05), hy=-25, cy=-35, ln=6, g=(-0.05, 1.2, -0.25), sy=-75, sp=6, gap=0.45)
    mid = K(o=(0, -0.06, 0.1), hy=10, cy=5, ln=10, g=(-0.12, 1.2, 0.12), sy=-15, sp=2, gap=0.42, fl=(0.15, 0))
    end = K(o=(0.04, -0.08, 0.14), hy=35, cy=45, ln=12, g=(0.0, 1.18, 0.25), sy=80, sp=-4, gap=0.42, fl=(0.15, 0))
    out['sweep'] = (move(base, [(0, G), (0.14, back), (0.24, mid, 'in'), (0.36, end, 'out'), (0.48, end), (0.85, G)], 0.85), 0.25)

    # a long lunging drive, gathered low and thrown through
    back = K(o=(-0.03, -0.1, -0.16), hy=-20, cy=-25, ln=2, g=(-0.28, 1.08, -0.42), sy=10, sp=6, gap=0.6, fr=(-0.1, 0))
    hold = K(o=(-0.03, -0.12, -0.18), hy=-23, cy=-28, ln=1, g=(-0.29, 1.07, -0.45), sy=10, sp=5, gap=0.6, fr=(-0.1, 0))
    step = K(o=(0, -0.06, 0.15), hy=5, cy=0, ln=12, g=(-0.18, 1.15, -0.1), sy=8, sp=3, gap=0.45, fl=(0.3, 0.12), fr=(-0.1, 0))
    hit = K(o=(0, -0.14, 0.42), hy=28, cy=32, ln=22, g=(-0.06, 1.3, 0.24), sy=3, sp=0, gap=0.26, fl=(0.55, 0), fr=(-0.05, 0))
    thru = K(o=(0, -0.17, 0.47), hy=32, cy=36, ln=25, g=(-0.05, 1.28, 0.3), sy=2, sp=-2, gap=0.25, fl=(0.55, 0), fr=(-0.05, 0))
    rec = K(o=(0, -0.06, 0.2), hy=10, cy=10, ln=10, g=(-0.16, 1.15, 0.0), sy=10, sp=6, gap=0.45, fl=(0.25, 0.08))
    out['drive'] = (move(base, [(0, G), (0.2, back, 'out'), (0.3, hold), (0.36, step, 'lin'), (0.42, hit, 'lin'), (0.55, thru, 'out'), (0.7, thru), (0.88, rec), (1.1, G)], 1.1), 0.42)
    return out
