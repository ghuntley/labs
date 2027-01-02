"""Gaits built for the speeds the game actually moves at.

The upper body comes from a library clip, retimed. The legs are solved with IK so
that a planted foot travels backward at exactly `speed` (hip heights per second).
Phase 0 of every gait is the moment the left foot lands."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from mocap import Clip
from rig import align, norm, rot
from gestures import turn, eul, reach

TOE = np.array([0, -0.096, 0.162])  # ankle to ball of the foot in the T-pose
GROUND = 0.017


def cycle(c, n, start=None):
    """One loop of `c` in n frames (plus the closing one), rolled so the left foot leads at frame 0."""
    m = len(c) - 1
    if start is None: start = int(np.argmax(c.P['footL'][:m, 2] - c.root[:m, 2]))
    t = (start + np.arange(n + 1) / n * m) % m; i = t.astype(int) % m; j = i + 1; f = (t - np.floor(t))[:, None]
    W = {}
    for k, v in c.W.items():
        q = Rot.from_matrix(v).as_quat(); a, b = q[i], q[j].copy(); b[(a * b).sum(1) < 0] *= -1
        W[k] = Rot.from_quat(a * (1 - f) + b * f).as_matrix()
    L = lambda x: x[i] * (1 - f) + x[j] * f
    return Clip(W, L(c.root), {k: L(v) for k, v in c.P.items()}, c.fps)


def shift(c, d):
    d = np.broadcast_to(d, c.root.shape); c.root = c.root + d
    for k in c.P: c.P[k] = c.P[k] + d


def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


def leg(c, sd, ankle, R, pole):
    T, S, F, To = 'thigh' + sd, 'shin' + sd, 'foot' + sd, 'toe' + sd
    a, b = np.linalg.norm(c.P[S][0] - c.P[T][0]), np.linalg.norm(c.P[F][0] - c.P[S][0])
    kn, an = reach(c.P[T], ankle, a, b, pole)
    for i in range(len(c)):
        d1, d2 = norm(kn[i] - c.P[T][i]), norm(an[i] - kn[i])
        h = norm(np.cross(pole[i], d1))  # the knee hinge
        c.W[T][i] = align([0, -1, 0.], [0, 0, 1.], d1, np.cross(d1, h))
        c.W[S][i] = align([0, -1, 0.], [0, 0, 1.], d2, np.cross(d2, h))
    c.W[F] = R; c.P[S], c.P[F] = kn, an; c.P[To] = an + R @ TOE
    return kn, an


def arm(c, sd, d1, d2, twist=0.0):
    """Aims upper arm and forearm, keeping the elbow hinge true and the palm inward."""
    sg = 1 if sd == 'L' else -1; U, L, H = 'upperArm' + sd, 'foreArm' + sd, 'hand' + sd
    a, b = np.linalg.norm(c.P[L][0] - c.P[U][0]), np.linalg.norm(c.P[H][0] - c.P[L][0])
    d1, d2 = norm(d1), norm(d2); X = [sg, 0, 0.]
    for i in range(len(c)):
        h = norm(np.cross(d1[i], d2[i]))
        c.W[U][i] = align(X, [0, 0, 1.], d1[i], np.cross(h, d1[i]))
        c.W[L][i] = align(X, [0, 0, 1.], d2[i], np.cross(h, d2[i])) @ rot(X, twist)
        c.W[H][i] = c.W[L][i]
    c.P[L] = c.P[U] + d1 * a; c.P[H] = c.P[L] + d2 * b


def pump(c, u, lo=-0.75, hi=0.55, bend=1.55, out=0.16, cross=0.35, lean=0.0):
    """Running arms: elbows close to the ribs, hands driving from hip to chin."""
    for sd, sg, ph in (('L', 1, 0.5), ('R', -1, 0.0)):
        s = np.cos(2 * np.pi * (u - ph - 0.04)); s2 = np.cos(2 * np.pi * (u - ph - 0.09))
        th = (lo + hi) / 2 + (hi - lo) / 2 * s - lean
        el = bend + 0.18 * s2
        d1 = np.stack([sg * (out + 0.04 * (1 - s) / 2) + 0 * s, -np.cos(th), np.sin(th)], 1)
        t2 = th + el; inward = cross * (0.35 + 0.65 * (s2 + 1) / 2)
        d2 = np.stack([-sg * inward, -np.cos(t2), np.sin(t2)], 1)
        arm(c, sd, d1, d2)


def gait(src, speed, n, duty, lift=0.12, height=0.95, bob=0.03, width=0.1, heading=0.0, kick=0.0, push=35, strike=12,
         ahead=0.0, lean=0.0, sway=0.015, yaw=6, arms=None, fps=30, start=None, hipyaw=0.0, pole=0.12, drive=0.0):
    """speed in hip heights/s, n frames per cycle, duty the share of the cycle each foot is down.
    heading turns the direction of travel (radians, + toward the left) while the chest keeps facing forward."""
    c = cycle(src, n, start); c.fps = fps; u = np.arange(n + 1) / n; T = n / fps
    mid = c.root[:-1].mean(0)
    D = np.array([np.sin(heading), 0, np.cos(heading)]); side = np.array([D[2], 0, -D[0]])
    span = speed * duty * T
    run = duty < 0.5
    # hips: lowest at mid stance when running, highest when walking
    ph = 4 * np.pi * (u - duty / 2)
    y = height + (-bob if run else bob) * np.cos(ph)
    lat = sway * np.sin(2 * np.pi * (u - duty / 2) + np.pi / 2)
    want = np.stack([mid[0] * 0 + lat * side[0], y, mid[2] + lat * side[2]], 1)
    shift(c, want - c.root)
    if hipyaw: turn(c, 'hips', rot([0, 1, 0], hipyaw)); turn(c, 'spine', rot([0, 1, 0], -hipyaw * 0.5)); turn(c, 'chest', rot([0, 1, 0], -hipyaw * 0.5))
    if lean:
        turn(c, 'spine', eul(lean * 0.6, n=n + 1)); turn(c, 'chest', eul(lean * 0.4, n=n + 1)); turn(c, 'neck', eul(-lean * 0.6, n=n + 1))
    if yaw:
        w = -yaw * np.cos(2 * np.pi * u)
        turn(c, 'hips', eul(y=w, n=n + 1)); turn(c, 'spine', eul(y=-w * 1.3, n=n + 1)); turn(c, 'neck', eul(y=w * 0.3, n=n + 1))
    if arms: arms(c, u)

    base = (c.P['thighL'] + c.P['thighR'])[:-1].mean(0) * [1, 0, 1]
    fwd = np.cos(heading) >= -0.1
    plan = []
    for sd, sg, off in (('L', 1, 0.0), ('R', -1, 0.5)):
        p = (u + off) % 1.0
        st = p < duty; s = np.where(st, p / duty, 0); w = np.where(st, 0, (p - duty) / (1 - duty))
        k = 1 if fwd else -1
        # along the path
        along = np.where(st, span * (0.5 - s), span * (-0.5 + smooth(w) * 1.0 + 0.0))
        if not run: along = np.where(st, along, span * (-0.5 + w * w * (3 - 2 * w)))
        else:
            # carry momentum out of toe-off and into landing
            m0 = -speed * (1 - duty) * T * 0.35
            h00, h10, h01, h11 = 2 * w**3 - 3 * w**2 + 1, w**3 - 2 * w**2 + w, -2 * w**3 + 3 * w**2, w**3 - w**2
            along = np.where(st, along, h00 * -span / 2 + h10 * m0 + h01 * span / 2 + h11 * m0 * 0.6 + drive * np.sin(np.pi * np.clip((w - 0.4) / 0.6, 0, 1)))
        # foot pitch: + toes down
        ps = np.where(s < 0.2, -strike * (1 - smooth(s / 0.2)), push * smooth((s - 0.55) / 0.45))
        pw = push * (1 - smooth(w / 0.6)) - strike * smooth((w - 0.55) / 0.45) + kick * 40 * np.sin(np.pi * np.clip(w / 0.6, 0, 1))
        pitch = np.where(st, ps, pw) * k
        up = np.where(st, 0, lift * np.sin(np.pi * w ** (0.75 if run else 0.9)) + kick * np.sin(np.pi * np.clip(w / 0.7, 0, 1)) ** 1.5 + drive * 0.6 * np.sin(np.pi * np.clip((w - 0.35) / 0.6, 0, 1)))
        fyaw = np.degrees(heading) * 0.25 if abs(heading) < 2 else 0
        Ry = rot([0, 1, 0], fyaw + sg * 5 + hipyaw * 0.6)
        R = np.array([Ry @ rot([1, 0, 0], a) for a in pitch])
        home = base + np.array([sg * width, 0, 0])
        if abs(heading) > 0.5 and abs(heading) < 2.6: home = home + np.array([0, 0, sg * 0.08])
        ball = home + Ry @ TOE * [1, 0, 1] + D * (along + ahead)[:, None]; ball[:, 1] = GROUND + up
        off_ = R @ TOE
        ank = ball - off_
        # rolling over the heel lifts the toes instead of sinking the heel
        heel = np.array([0, -0.1, -0.06]); hy = (ank + R @ heel)[:, 1]
        ank[:, 1] += np.maximum(0, 0.012 - hy) * (pitch < 0)
        flat = np.where(st, smooth((s - 0.4) / 0.2), 1 - smooth(w / 0.3)) if fwd else np.zeros_like(p)
        Rt = np.array([Ry @ rot([1, 0, 0], a * (1 - f)) for a, f in zip(pitch, flat)])
        pl = norm(np.tile(Ry @ np.array([sg * pole, 0, 1.]), (n + 1, 1)))
        plan.append((sd, ank, R, Rt, pl))
    # lower the hips wherever a leg could not reach
    L = np.linalg.norm(c.P['shinL'][0] - c.P['thighL'][0]) + np.linalg.norm(c.P['footL'][0] - c.P['shinL'][0])
    drop = np.zeros(n + 1)
    for sd, ank, *_ in plan:
        d = c.P['thigh' + sd] - ank; hz = np.hypot(d[:, 0], d[:, 2]); mx = np.sqrt(np.maximum((L * 0.985) ** 2 - hz ** 2, 0.01))
        drop = np.maximum(drop, d[:, 1] - mx)
    if drop.max() > 0:
        from scipy.ndimage import gaussian_filter1d, maximum_filter1d
        dd = gaussian_filter1d(maximum_filter1d(drop[:n], 5, mode='wrap'), 1.5, mode='wrap'); dd = np.maximum(dd, drop[:n])
        shift(c, np.stack([0 * u, -np.append(dd, dd[0]), 0 * u], 1))
    for sd, ank, R, Rt, pl in plan:
        leg(c, sd, ank, R, pl); c.W['toe' + sd] = Rt
    return c
