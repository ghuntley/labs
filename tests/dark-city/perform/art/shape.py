"""Ways of cutting, calming and re-seating captured motion."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
from skel import TRACKS, PARENT, norm
from mocap import Clip, HIP, ANK, LEG, UPPER, ARMS, ARML, ARMR, LEGS, fk, slerp, from_local, rb, pm, ual, concat
from poise import Pose, R, V, edit, stack, blend, ease, env, part, mixr, SUB


def mean_rot(M):
    q = Rot.from_matrix(M).as_quat(); q[(q * q[0]).sum(1) < 0] *= -1
    return Rot.from_quat(q.mean(0) / np.linalg.norm(q.mean(0))).as_matrix()


def rebuild(c, L, root=None):
    return from_local(L, c.root if root is None else root, fps=c.fps, loop=c.loop, speed=c.speed, grip=c.grip, **c.meta)


def calm(c, k=.5, bones=None, root=None, toward=None):
    """Scales how far each joint strays from its mean (or from `toward`, a dict of local rotations)."""
    L = c.local()
    for b in (bones or TRACKS):
        m = toward[b] if toward is not None else mean_rot(L[b])
        kk = k.get(b, 1.) if isinstance(k, dict) else k
        L[b] = slerp(np.broadcast_to(m, L[b].shape), L[b], kk)
    r = c.root
    rk = root if root is not None else (k if not isinstance(k, dict) and bones is None else 1.)
    if rk != 1.: mu = r.mean(0); r = mu + (r - mu) * rk
    return rebuild(c, L, r)


def smoothc(c, secs=.08, bones=None):
    """Takes the jitter out of a capture."""
    L = c.local(); sg = secs * c.fps; mode = 'wrap' if c.loop else 'nearest'
    for b in (bones or TRACKS):
        q = Rot.from_matrix(L[b]).as_quat()
        for i in range(1, len(q)):
            if (q[i] * q[i - 1]).sum() < 0: q[i] *= -1
        L[b] = Rot.from_quat(gaussian_filter1d(q, sg, axis=0, mode=mode)).as_matrix()
    return rebuild(c, L, gaussian_filter1d(c.root, sg, axis=0, mode=mode) if bones is None else c.root)


def heading(c, i=None, bone='hips'):
    f = c.W[bone] @ V(0, 0, 1); f = f.mean(0) if i is None else f[i]
    if abs(f[1]) > .8: f = c.W[bone] @ V(0, 1, 0); f = f.mean(0) if i is None else f[i]
    return np.arctan2(f[0], f[2])


def face(c, i=None, bone='upperChest', extra=0.):
    """Turns a clip to face +Z."""
    return c.yaw(-heading(c, i, bone) + extra)


def level_head(c, k=1., nod=0., keep=.3):
    """Brings the head round to look ahead, keeping `keep` of its wandering."""
    c = calm(c, keep, ['neck', 'head'])
    def fn(p, t, ph):
        C = p.W['upperChest']; f = C @ V(0, 0, 1); yaw = np.degrees(np.arctan2(f[0], f[2]))
        want = R(nod, yaw)
        p.W['neck'] = mixr(p.W['neck'], mixr(C, want, .5), k); p.W['head'] = mixr(p.W['head'], want, k)
    return edit(c, fn)


def quiet(c, dur, step=.5, what=('handL', 'handR', 'head')):
    """Start of the calmest stretch of `dur` seconds."""
    P = c.P(); v = sum(np.linalg.norm(np.diff(P[b], axis=0), axis=1) for b in what)
    n = int(dur * c.fps)
    if n >= len(v): return 0.
    cs = np.r_[0, np.cumsum(v)]; best, bt = 1e9, 0
    for i in range(0, len(v) - n, max(1, int(step * c.fps))):
        s = cs[i + n] - cs[i]
        if s < best: best, bt = s, i
    return bt / c.fps


def busiest(c, dur, step=.25, what=('handL', 'handR')):
    P = c.P(); v = sum(np.linalg.norm(np.diff(P[b] - c.root, axis=0), axis=1) for b in what)
    n = int(dur * c.fps)
    if n >= len(v): return 0.
    cs = np.r_[0, np.cumsum(v)]; idx = np.arange(0, len(v) - n, max(1, int(step * c.fps)))
    return idx[np.argmax(cs[idx + n] - cs[idx])] / c.fps


def loop(c, t0=0., dur=6., fps=10, k=.8):
    c = c.cut(t0, min(c.dur, t0 + dur + k)).centred()
    return c.looped(k).rate(fps)


def fit(c, secs, fps=24):
    """Retimes a one-shot to last `secs`."""
    return c.rate(fps, c.dur / secs)


def pin(c, k=0., axes=(1, 0, 1)):
    """Holds the hips near where they began; k is the share of travel kept."""
    c = c.copy(); o = c.root[0].copy(); a = np.array(axes, float)
    c.root = c.root - (c.root - o) * a * (1 - k); return c


def home(c, k=.3):
    """Keeps a share of the travel and brings the body home by the end."""
    c = pin(c, k); u = np.linspace(0, 1, len(c)); u = u * u * (3 - 2 * u)
    c.root = c.root - np.outer(u, (c.root[-1] - c.root[0]) * [1, 0, 1]); return c


def ground(c, q=5):
    """Sets the lowest foot on the floor."""
    P = c.P(); y = np.minimum(P['footL'][:, 1], P['footR'][:, 1]); c = c.copy(); c.root[:, 1] += ANK - np.percentile(y, q); return c


def plant(c, sides='LR'):
    """Nails the feet where they stand on average."""
    P = c.P(); at = {sd: P['foot' + sd].mean(0) for sd in sides}; F = {sd: mean_rot(c.W['foot' + sd]) for sd in sides}
    def fn(p, t, ph):
        for sd in sides: p.leg(sd, at[sd], pole=p.P['shin' + sd] - (p.P['thigh' + sd] + p.P['foot' + sd]) / 2 + p.W['hips'] @ V(0, 0, .05), F=F[sd])
    return edit(c, fn)


def life(base, src, k=1., bones=None, root=0.):
    """Lays the small motions of `src` about its mean over `base`."""
    n = len(base); reps = max(1, round(base.dur / src.dur))
    s2 = src.at(np.arange(n) / n * src.dur * reps) if base.loop else src.at(np.arange(n) / base.fps)
    A, B = base.local(), s2.local()
    for b in (bones or UPPER + ARMS):
        m = mean_rot(B[b]); d = Rot.from_rotvec(Rot.from_matrix(m.T @ B[b]).as_rotvec() * k).as_matrix()
        A[b] = A[b] @ d
    r = base.root + (s2.root - s2.root.mean(0)) * root
    return rebuild(base, A, r)


def inout(c, base, a=.2, b=.3):
    """Eases out of and back into pose `base`."""
    d = c.dur
    return edit(c, lambda p, t, ph: blend(base, p, ease(t / a if a else 1) * (ease((d - t) / b) if b else 1)))


def cycle(c, t0=0., t1=None, lo=.7, hi=2.2, fps=30, cycles=1):
    """Cuts one clean stride cycle out of a walk and makes it travel in place."""
    c = c.cut(t0, t1); d = c.root[-1] - c.root[0]; c = c.yaw(-np.arctan2(d[0], d[2]))
    P = c.P(); z = (P['footL'] - P['footR'])[:, 2]
    pk = [i for i in range(2, len(z) - 2) if z[i] == z[max(0, i - 6):i + 7].max() and z[i] > 0]
    best = None
    for j, i in enumerate(pk):
        for e in pk[j + 1:]:
            T = (e - i) / c.fps
            if T < lo * cycles or T > hi * cycles: continue
            err = sum(np.linalg.norm((P[b][i] - c.root[i]) - (P[b][e] - c.root[e])) for b in ('handL', 'handR', 'footL', 'footR', 'head'))
            err += abs(c.root[e, 0] - c.root[i, 0])
            if best is None or err < best[0]: best = (err, i, e)
    _, i, e = best
    seg = c.take(slice(i, e + 1)); dv = seg.root[-1] - seg.root[0]; seg = seg.yaw(-np.arctan2(dv[0], dv[2])); dv = seg.root[-1] - seg.root[0]
    sp = float(np.hypot(dv[0], dv[2]) / seg.dur)
    seg.root = seg.root - np.linspace(0, 1, len(seg))[:, None] * dv * [1, 0, 1]
    # close the seam
    L = seg.local(); n = len(seg) - 1; u = np.linspace(0, 1, n + 1)
    for b in TRACKS:
        err = Rot.from_matrix(L[b][-1].T @ L[b][0]).as_rotvec()
        L[b] = (L[b] @ Rot.from_rotvec(np.outer(u, err)).as_matrix())[:n]
    r = seg.root + np.outer(u, seg.root[0] - seg.root[-1])
    o = from_local(L, r[:n], fps=c.fps, loop=True, speed=sp, grip=seg.grip[:n] if seg.grip is not None else None, cycles=cycles)
    return o.centred().rate(fps)


def src(name):
    import os
    from skel import SRC
    if os.path.exists(f'{SRC}/npz/anim_{name}.npz'): return rb(name)
    if name.split('-')[0] in ('cmu', 'accad', 'style', 'push', 'anim', 'work') and '-' in name: return pm(name)
    return ual(name, loop=False)


def pingpong(c):
    """There and back, for a loop out of a short stretch."""
    o = concat(c, c.reverse().take(slice(1, len(c) - 1))); o.loop = True; o.meta = dict(c.meta); return o


def hold(p, secs, fps=10, **meta):
    return stack([p] * max(2, int(secs * fps)), fps, True, **meta)


def tuck(c, deg=8, sides='LR'):
    """Draws the upper arms in toward the body."""
    def fn(p, t, ph):
        C = p.W['upperChest']
        for sd in sides: p.turn('upperArm' + sd, C @ R(0, 0, -(1 if sd == 'L' else -1) * deg) @ C.T, True)
    return edit(c, fn)


def grip(c, l=.3, r=None):
    c = c.copy(); c.grip = np.tile([l, l if r is None else r], (len(c), 1)).astype(float); return c


def warp(c, *ks, fps=30):
    """Retimes through (out time, source time) keys."""
    o, i = zip(*ks); ts = np.arange(0, o[-1] + 1e-6, 1 / fps)
    r = c.at(np.interp(ts, o, i)); r.fps = fps; r.loop = False; return r


def lag(c, delays):
    """Delays joints by seconds, so that motion travels out along the limbs."""
    L = c.local(); t = np.arange(len(c)) / c.fps
    for b, d in delays.items(): L[b] = c.at(t - d).local()[b]
    return rebuild(c, L)


def above(c, y=.04, bones=('handL', 'handR', 'footL', 'footR', 'head', 'shinL', 'shinR', 'foreArmL', 'foreArmR')):
    """Lifts the body wherever a joint would sink through the floor."""
    P = c.P(); low = np.min([P[b][:, 1] - (.09 if b == 'head' else y) for b in bones], 0)
    up = gaussian_filter1d(np.maximum(0, -low), 2, mode='nearest'); c = c.copy(); c.root[:, 1] += np.maximum(up, -low * .8); return c


def lean_of(p):
    u = p.W['upperChest'] @ V(0, 1, 0); return np.degrees(np.arctan2(u[2], u[1]))


def set_lean(p, deg):
    p.bend(deg - lean_of(p)); return p


def onset(c, thr=.25):
    v = gaussian_filter1d(np.r_[0, np.linalg.norm(np.diff(c.P()['upperChest'], axis=0), axis=1) * c.fps], 2)
    return max(0, np.argmax(v > thr) / c.fps - .1)


def facing(c, i=None, bone='hips'):
    """Heading from the line across the hips, sound however far the body leans."""
    x = c.W[bone] @ V(1, 0, 0); x = x.mean(0) if i is None else x[i]
    return np.arctan2(-x[2], x[0])


def square(c, i=None, extra=0., bone='hips'): return c.yaw(-facing(c, i, bone) + extra)


def upright(p, lean, yaw=0., k=1.):
    """Brings the whole trunk to a stated lean and heading, keeping its shape."""
    x = p.W['hips'] @ V(1, 0, 0); h = np.degrees(np.arctan2(-x[2], x[0]))
    p.turn('hips', R(0, (yaw - h) * k), True)
    u = p.P['neck'] - p.P['hips']; side = np.degrees(np.arctan2(u[0], u[1]))
    p.turn('hips', R(0, 0, side * k * .8), True)
    u = p.P['neck'] - p.P['hips']; cur = np.degrees(np.arctan2(u[2], u[1]))
    p.turn('hips', R((lean - cur) * k), True)
    return p
