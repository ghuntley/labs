"""Cleaning and editing Motion clips: placement, loops, gait cycles, foot locking, root motion, events."""
import os, sys
import numpy as np
from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d, median_filter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *

D = np.pi / 180
UPPER = np.array([0, .5, .85, 1] + [1] * 10 + [0] * 8, float)
ARMS = np.array([1. if 6 <= i < 14 else 0 for i in range(NB)])


def mask(*names):
    out = np.zeros(NB)
    for n in names: out[subtree(n)] = 1
    return out


# ------------------------------------------------------------------ feet geometry
HEEL = np.array([0, -ANKLE, -0.05]); BALL = np.array([0, -J[B['toeL'], 1], 0.0]); TIP = np.array([0, -J[B['toeL'], 1], 0.06])


def sole(m, s, P=None):
    """Height of the lowest sole point per frame, and the heel and ball points."""
    P = m.P() if P is None else P
    f, t = B['ft' + s], B['toe' + s]
    heel = P[:, f] + mv(m.W[:, f], HEEL); ball = P[:, t] + mv(m.W[:, f], BALL); tip = P[:, t] + mv(m.W[:, t], TIP)
    return np.minimum(np.minimum(heel[:, 1], ball[:, 1]), tip[:, 1]), heel, ball


def lowest(m):
    P = m.P(); return np.minimum(sole(m, 'L', P)[0], sole(m, 'R', P)[0])


def ground(m, pct=10, limit=0.2):
    y = np.percentile(lowest(m), pct)
    return m.shift([0, -np.clip(y, -limit, limit), 0])


# ------------------------------------------------------------------ placement
def heading(m, bone='hips'):
    l = m.W[:, B[bone]][:, :, 0]
    return np.arctan2(-l[:, 2], l[:, 0])


def mean_angle(a): return float(np.arctan2(np.sin(a).mean(), np.cos(a).mean()))


def face(m, how='mean', ang=0.0, bone='hips'):
    h = heading(m, bone)
    cur = mean_angle(h) if how == 'mean' else h[0] if how == 'start' else h[-1] if how == 'end' else float(how)
    return m.turn(ang - cur)


def center(m, how='mean', at=(0, 0)):
    r = m.root
    c = r.mean(0) if how == 'mean' else r[0] if how == 'start' else r[-1] if how == 'end' else np.asarray(how, float)
    return m.shift([at[0] - c[0], 0, at[1] - c[2]])


def place(m, how='mean', ang=0.0, bone='hips'):
    face(m, how, ang, bone); center(m, how); return ground(m)


# ------------------------------------------------------------------ loops
def close_loop(m, span=1.0):
    """Spread the mismatch between last and first frame back over the tail."""
    n = len(m); u = sstep(1 - span, 1, np.linspace(0, 1, n)) if span < 1 else np.linspace(0, 1, n)
    L = to_local(m.W)
    err = rv_of(L[0] @ T(L[-1]))
    L = m_rv(err[None] * u[:, None, None]) @ L
    m.W = to_world(L); m.W[-1] = m.W[0]
    m.root = m.root + (m.root[0] - m.root[-1]) * u[:, None]
    m.c = m.c + (m.c[0] - m.c[-1]) * u[:, None]
    for k, v in m.aux.items(): m.aux[k] = v + (v[0] - v[-1]) * u.reshape((-1,) + (1,) * (v.ndim - 1))
    m.loop = True
    return m


def fold_loop(m, sec=0.8):
    """Cross-fade the tail into the head. Shortens the clip by sec."""
    k = max(2, min(int(sec * m.fps), len(m) // 3)); n = len(m) - k
    w = sstep(0, 1, np.arange(k) / k)
    o = m.take(np.arange(n))
    La, Lb = to_local(m.W[n:]), to_local(m.W[:k])
    o.W[:k] = to_world(slerp(La, Lb, w[:, None]))
    o.root[:k] = m.root[n:] * (1 - w[:, None]) + m.root[:k] * w[:, None]
    o.c[:k] = m.c[n:] * (1 - w[:, None]) + m.c[:k] * w[:, None]
    o.aux = {}
    o = o.take(np.r_[np.arange(n), 0]); o.loop = True
    return o


def features(m):
    P = m.P(); idx = [B[n] for n in ('ftL', 'ftR', 'shL', 'shR', 'handL', 'handR', 'faL', 'faR', 'head')]
    return (P[:, idx] - P[:, :1]).reshape(len(m), -1)


def best_window(m, lo, hi, start=0.0, end=None, prefer=None):
    """Find (a, b) frames whose poses match best, for cutting a loop."""
    F = features(m); V = np.gradient(F, axis=0)
    a0 = m.f(start); b1 = len(m) - 1 if end is None else m.f(end)
    best, arg = 1e18, (a0, min(b1, a0 + int(lo * m.fps)))
    for L in range(int(lo * m.fps), int(hi * m.fps) + 1):
        if a0 + L > b1: break
        A = np.arange(a0, b1 - L + 1)
        e = ((F[A] - F[A + L]) ** 2).sum(1) + 20 * ((V[A] - V[A + L]) ** 2).sum(1)
        if prefer is not None: e = e - prefer(A, L)
        i = int(np.argmin(e))
        if e[i] < best: best, arg = e[i], (int(A[i]), int(A[i] + L))
    return arg


def find_cycle(m, lo=0.5, hi=1.8, start=0.2, end=None):
    F = features(m); V = np.gradient(F, axis=0)
    a0 = m.f(start); b1 = len(m) - 1 if end is None else m.f(end)
    best, arg = 1e18, None
    for L in range(int(lo * m.fps), int(hi * m.fps) + 1):
        if a0 + L > b1: break
        A = np.arange(a0, b1 - L + 1)
        e = ((F[A] - F[A + L]) ** 2).sum(1) + 10 * ((V[A] - V[A + L]) ** 2).sum(1)
        mv_ = ((F[A][:, :6] - F[A + L // 2][:, :6]) ** 2).sum(1)
        sc = np.where(mv_ > 0.04, e / (mv_ + 0.02), 1e9) + L * 0.0005
        i = int(np.argmin(sc))
        if sc[i] < best: best, arg = sc[i], (int(A[i]), int(A[i] + L))
    if arg is None: raise ValueError('no cycle found')
    return arg


def roll(m, k):
    n = len(m) - 1; idx = (np.arange(n) + k) % n
    return m.take(np.r_[idx, idx[0]])


def repeat(m, times):
    return concat(*[m] * times)


# ------------------------------------------------------------------ gait
def axis(d): return np.array([np.sin(d), 0, np.cos(d)])


def measure_speed(m, d=0.0):
    P = m.P(); ax = axis(d); vs = []
    for s in 'LR':
        y, _, ball = sole(m, s, P); v = -np.gradient(ball @ ax) * m.fps
        vs += list(v[1:-1][y[1:-1] < y.min() + 0.03])
    return float(np.median(vs)) if vs else 1.0


def cycle(m, d=0.0, find=None, speed=None, align_=True, phase=0.0, lock=True, span=None):
    """In-place, phase-aligned gait cycle. d: travel direction (0 forward, +pi/2 left)."""
    m = m.copy()
    if find:
        o = {} if find is True else find
        a, b = find_cycle(m, **o); m = m.take(np.arange(a, b + 1))
    tr = (m.root[-1] - m.root[0]) * [1, 0, 1]
    if align_ and np.linalg.norm(tr) > 0.2: m.turn(d - np.arctan2(tr[0], tr[2]))
    tr = (m.root[-1] - m.root[0]) * [1, 0, 1]
    v = np.linalg.norm(tr) / m.dur
    if v > 0.05: m.shift(-np.linspace(0, 1, len(m))[:, None] * tr)
    center(m); ground(m, 15)
    if speed is not None: v = speed
    elif v <= 0.05: v = measure_speed(m, d)
    close_loop(m, span or (0.7 if find else 1.0))
    m = set_phase(m, d, phase)
    m.meta['speed'] = round(float(v), 3)
    if d: m.meta['dir'] = round(float(d), 4)
    return plant_cycle(m, lock=lock)


def set_phase(m, d=0.0, off=0.0):
    P = m.P(); r = P[:-1, B['ftL']] - P[:-1, B['ftR']]; ax = axis(d)
    if abs(ax[0]) > 0.7:
        # strafes: left foot furthest along travel
        v = r @ ax + r[:, 1] * 0.3
    else: v = r @ ax
    return roll(m, int(np.argmax(v)) + int(round(off * (len(m) - 1))))


def runs(on):
    on = np.asarray(on, bool); e = np.diff(np.r_[0, on.astype(int), 0])
    return list(zip(np.where(e == 1)[0], np.where(e == -1)[0]))


def plant_cycle(m, lock=True, h=0.045, maxc=0.12):
    v, d = m.meta.get('speed', 0), m.meta.get('dir', 0.0)
    vel = axis(d) * v; n = len(m) - 1; dt = 1 / m.fps
    P = m.P()
    for fi, s in enumerate('LR'):
        y, heel, ball = sole(m, s, P); y, heel, ball = y[:n], heel[:n], ball[:n]
        ank = P[:n, B['ft' + s]]
        def sp(x):
            g = (np.roll(x, -1, 0) - np.roll(x, 1, 0)) / (2 * dt) + vel; return np.hypot(g[:, 0], g[:, 2])
        spd = np.minimum(sp(ball), sp(heel))
        on = (y < y.min() + h) & (spd < max(0.5, v * (0.4 if v < 2.2 else 0.28)))
        best = (0, 0)
        for i in range(n):
            if on[i] and not on[i - 1]:
                L = 0
                while L < n and on[(i + L) % n]: L += 1
                if L > best[1]: best = (i, L)
        w = np.zeros(n); corr = np.zeros((n, 3))
        s0, L = best
        if L > 2:
            idx = (s0 + np.arange(L)) % n; mid = L // 2
            # integrate the drift of whichever sole point is lower
            useb = ball[:, 1] <= heel[:, 1] + 0.01
            step = np.zeros((L, 3))
            for k in range(1, L):
                i, j = idx[k - 1], idx[k]; pt = ball if useb[j] else heel
                step[k] = (pt[j] - pt[i]) + vel * dt
            drift = np.cumsum(step, 0); drift -= drift[mid]
            c = -drift; c[:, 1] = -y[idx] * 0.7
            corr[idx] = np.clip(c, -maxc, maxc); w[idx] = 1
            gap = n - L
            for k in range(1, gap + 1):
                t = sstep(0, 1, k / (gap + 1)); corr[(idx[-1] + k) % n] = corr[idx[-1]] * (1 - t) + corr[idx[0]] * t
        ws = np.clip(smooth(w, 1.0, True) * 1.4 - 0.2, 0, 1)
        m.c[:, CH['plantL'] + fi] = np.r_[ws, ws[0]]
        if lock and L > 2:
            ik(m, 'leg' + s, np.r_[ank + corr, (ank + corr)[:1]])
    seal(m)
    return m


def seal(m):
    m.W[-1] = m.W[0]; m.root[-1] = m.root[0]; m.c[-1] = m.c[0]; return m


def stride(m, k, drop=0.0):
    ax = axis(m.meta.get('dir', 0.0)); P = m.P()
    tg = {}
    for s in 'LR':
        a = P[:, B['ft' + s]]; r = (a - m.root) * [1, 0, 1]; tg[s] = a + (r @ ax)[:, None] * ax * (k - 1)
    m.root[:, 1] -= drop
    for s in 'LR': ik(m, 'leg' + s, tg[s])
    m.meta['speed'] = round(m.meta['speed'] * k, 3)
    return m


def retime(m, k, fps=None):
    o = m.retime(k, fps)
    if 'speed' in o.meta: o.meta['speed'] = round(o.meta['speed'] * k, 3)
    return o


def warp(m, keys):
    """Non-uniform retime. keys: [(out_t, src_t), ...] piecewise, smoothed."""
    keys = np.asarray(keys, float); n = int(round(keys[-1, 0] * m.fps)) + 1
    ts = np.interp(np.linspace(0, keys[-1, 0], n), keys[:, 0], keys[:, 1])
    if n > 8:
        sm = smooth(ts, 1.5); sm[0], sm[-1] = ts[0], ts[-1]; ts = np.maximum.accumulate(sm)
    return m.sample(ts)


# ------------------------------------------------------------------ contacts in place
def world_points(m):
    """Joint positions with extracted root motion put back."""
    P = m.P()
    if m.rm is None: return P
    return mv(ry(m.rm[:, 3])[:, None], P) + m.rm[:, None, :3]


def contacts(m, h=0.06, vmax=0.35, min_len=0.1):
    P = world_points(m); out = {}
    for s in 'LR':
        y, heel, ball = sole(m, s)
        if m.rm is not None:
            R = ry(m.rm[:, 3]); heel = mv(R, heel) + m.rm[:, :3]; ball = mv(R, ball) + m.rm[:, :3]
        sp = lambda x: np.linalg.norm(np.gradient(x, axis=0)[:, [0, 2]], axis=1) * m.fps
        spd = smooth(np.minimum(sp(heel), sp(ball)), 1.0)
        on = (y < max(h, np.percentile(y, 5) + 0.03)) & (spd < vmax)
        k = max(1, int(0.05 * m.fps))
        on = minimum_filter1d(maximum_filter1d(on.astype(int), 2 * k + 1), 2 * k + 1).astype(bool)
        out[s] = [(a, b) for a, b in runs(on) if (b - a) / m.fps >= min_len]
    return out


def lock_feet(m, blend=0.15, maxc=0.15, flat=True, **kw):
    """Pin each planted foot and record contacts."""
    C = contacts(m, **kw); P = m.P(); n = len(m); kb = max(1, int(blend * m.fps))
    R = ry(m.rm[:, 3]) if m.rm is not None else np.tile(np.eye(3), (n, 1, 1))
    O = m.rm[:, :3] if m.rm is not None else np.zeros((n, 3))
    for fi, s in enumerate('LR'):
        f = B['ft' + s]; y, heel, ball = sole(m, s, P)
        A = mv(R, P[:, f]) + O; H = mv(R, heel) + O; Bl = mv(R, ball) + O
        corr = np.zeros((n, 3)); w = np.zeros(n); have = np.zeros(n, bool)
        for a, b in C[s]:
            # anchor the lower sole point, integrating so heel-to-toe roll survives
            useb = Bl[a:b, 1] <= H[a:b, 1] + 0.01
            st = np.zeros((b - a, 3))
            for k in range(1, b - a):
                pt = Bl if useb[k] else H; st[k] = pt[a + k] - pt[a + k - 1]
            dr = np.cumsum(st, 0); dr -= dr.mean(0)
            c = -dr; c[:, 1] = np.clip(-y[a:b], -0.06, 0.04) if flat else 0
            corr[a:b] = np.clip(c, -maxc, maxc); w[a:b] = 1; have[a:b] = True
        if not have.any():
            m.c[:, CH['plantL'] + fi] = 0; continue
        # ease corrections in and out
        idx = np.where(have)[0]
        for i in np.where(~have)[0]:
            j = np.searchsorted(idx, i); acc = np.zeros(3); tot = 0
            for q in (j - 1, j):
                if 0 <= q < len(idx):
                    dist = abs(idx[q] - i)
                    if dist <= kb: ww = 1 - sstep(0, kb + 1, dist); acc += corr[idx[q]] * ww; tot += ww
            corr[i] = acc / max(1, tot)
        tgt = mv(T(R), A + corr - O)
        if np.abs(corr).max() > 1e-4: ik(m, 'leg' + s, tgt)
        m.c[:, CH['plantL'] + fi] = np.clip(smooth(w, 1.2, m.loop) * 1.3 - 0.15, 0, 1)
    if m.loop: seal(m)
    return m


def clear_floor(m):
    P = m.P()
    for s in 'LR':
        y = sole(m, s, P)[0]; lift = np.maximum(0, -y - 0.005)
        if lift.max() > 0.005:
            lift = np.maximum(lift, smooth(maximum_filter1d(lift, 5), 1.5))
            ik(m, 'leg' + s, P[:, B['ft' + s]] + lift[:, None] * [0, 1, 0])
    return m


# ------------------------------------------------------------------ root motion
def extract_root(m, sigma=0.25, turn=False, y=False, linear=False, keep=1.0):
    """Move horizontal travel (and optionally turning) out of the pose into m.rm."""
    n = len(m); r = m.root.copy()
    if linear: path = r[0] + np.linspace(0, 1, n)[:, None] * (r[-1] - r[0])
    else:
        path = smooth(r, sigma * m.fps)
        # pin the ends to the true start and end
        u = np.linspace(0, 1, n)[:, None]
        path = path + (r[0] - path[0]) * (1 - u) ** 3 + (r[-1] - path[-1]) * u ** 3
    path = (path - path[0]) * keep
    if not y: path[:, 1] = 0
    yaw = np.zeros(n)
    if turn:
        h = np.unwrap(heading(m)); tot = h[-1] - h[0] if turn is True else float(turn)
        prog = smooth(h - h[0], 0.12 * m.fps); span = prog[-1] if abs(prog[-1]) > 1e-3 else 1
        yaw = np.clip(prog / span, 0, 1) * tot; yaw[0] = 0; yaw[-1] = tot
    m.root = r - path
    for k, v in m.aux.items():
        if not k.endswith('dir'): m.aux[k] = v - path
    if turn:
        Ri = ry(-yaw); m.W = Ri[:, None] @ m.W; m.root = mv(Ri, m.root)
    m.rm = np.c_[path, yaw]
    return m


# ------------------------------------------------------------------ clean-up
def denoise(m, sigma=1.0, bones=None):
    L = to_local(m.W)
    if m.loop:
        S = smooth_rot(L[:-1], sigma, True); S = np.concatenate([S, S[:1]])
        r = smooth(m.root[:-1], sigma, True); r = np.r_[r, r[:1]]
    else: S = smooth_rot(L, sigma); r = smooth(m.root, sigma)
    if bones is None: m.W = to_world(S); m.root = r
    else:
        idx = [B[b] for b in bones]; L[:, idx] = S[:, idx]; m.W = to_world(L)
    return m


def despike(m, lim=0.6):
    """Replace isolated one-frame rotation jumps."""
    L = to_local(m.W); q = cont(q_of(L))
    d = 2 * np.arccos(np.clip(np.abs((q[1:] * q[:-1]).sum(-1)), 0, 1))
    fixed = 0
    for i, b in zip(*np.where(d[:-1] > lim)):
        k = i + 1
        if k + 1 < len(q) and 2 * np.arccos(min(1, abs(q[k - 1, b] @ q[k + 1, b]))) < lim * 0.6:
            q[k, b] = nlerp(q[k - 1, b], q[k + 1, b], 0.5); fixed += 1
    if fixed: m.W = to_world(m_of(q))
    return fixed


def share_twist(m, share=0.5):
    """Give part of the wrist roll to the forearm."""
    for s in 'LR':
        l, e = B['fa' + s], B['hand' + s]; ax = np.array([1., 0, 0])
        rel = T(m.W[:, l]) @ m.W[:, e]
        a = np.unwrap(twist_angle(rel, ax))
        if abs(a.mean()) > np.pi: a -= 2 * np.pi * np.round(a.mean() / (2 * np.pi))
        m.W[:, l] = m.W[:, l] @ axis_angle(ax, np.clip(a * share, -1.6, 1.6))
    return m


def limit_joint(m, bone, mx):
    i = B[bone]; rel = rv_of(T(m.W[:, PAR[i]]) @ m.W[:, i]); a = np.linalg.norm(rel, axis=1, keepdims=True)
    return m.set_world(i, m.W[:, PAR[i]] @ m_rv(rel * np.minimum(1, mx / np.maximum(a, 1e-9))))


def calm_head(m, k=0.6, pitch=0.5, bias=True):
    """Pull the head toward facing forward. bias: remove the mean offset fully and scale the rest."""
    f = m.W[:, 5][:, :, 2]
    yaw = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); pt = np.arcsin(np.clip(f[:, 1], -1, 1))
    my, mp = yaw.mean(), pt.mean()
    dy = -(my * (0.9 if bias else k) + (yaw - my) * k); dp = -((mp * (0.6 if bias else pitch)) + (pt - mp) * pitch)
    side = norm(np.cross([0, 1., 0], f))
    full = ry(dy) @ axis_angle(side, -dp); half = ry(dy * 0.45) @ axis_angle(side, -dp * 0.45)
    m.W[:, 4] = half @ m.W[:, 4]; m.W[:, 5] = full @ m.W[:, 5]
    return m


def damp(m, bones, k):
    """Scale motion of bones about their mean local rotation."""
    L = to_local(m.W)
    for b in bones:
        i = B[b]; mu = mean_rot(L[:, i]); L[:, i] = mu @ part(T(mu) @ L[:, i], k)
    m.W = to_world(L); return m


# ------------------------------------------------------------------ posture edits
def with_feet(m, fn, sides='LR'):
    P = m.P(); keep = {s: (P[:, B['ft' + s]].copy(), m.W[:, B['ft' + s]].copy()) for s in sides}
    fn(m)
    for s in sides:
        m.set_world('ft' + s, keep[s][1]); ik(m, 'leg' + s, keep[s][0])
    return m


def bend(m, x=0., y=0., z=0., bones=('spine', 'chest', 'chest2')):
    """Spread a rotation (radians, in the hips' heading frame) over the spine. +x leans forward."""
    hd = ry(heading(m))
    R = euler(np.asarray(x) / len(bones), np.asarray(y) / len(bones), np.asarray(z) / len(bones))
    Rw = hd @ R @ T(hd)
    for b in bones: m.rot(b, Rw)
    return m


def look(m, x=0., y=0., z=0.):
    hd = ry(heading(m, 'chest2'))
    for b, k in (('neck', .4), ('head', .6)):
        m.rot(b, hd @ euler(np.asarray(x) * k, np.asarray(y) * k, np.asarray(z) * k) @ T(hd))
    return m


def local_rot(m, bone, R):
    i = B[bone]; return m.set_world(i, m.W[:, PAR[i]] @ R @ T(m.W[:, PAR[i]]) @ m.W[:, i])


def arms_out(m, a):
    for s, g in (('L', 1), ('R', -1)): local_rot(m, 'ua' + s, rz(a * g))
    return m


def upright(m, k=0.5, bones=('spine', 'chest', 'chest2', 'neck', 'head')):
    """Remove a share of the mean forward lean of the torso."""
    for b in bones:
        i = B[b]; mu = mean_rot(m.W[:, i]); hd = ry(mean_angle(heading(m, b)))
        rel = hd.T @ mu; fix = hd @ part(rel.T, k / len(bones) * 1.6) @ hd.T
        m.rot(i, fix)
    return m


def overlay(base, top, msk=UPPER, w=1.0, comp=0.0, offset=0.0):
    """Layer top over base through a mask (local space). comp keeps top's model-space chest."""
    ts = (base.t() + offset)
    ts = ts % top.dur if top.loop else np.minimum(ts, top.dur)
    t = top.sample(ts)
    La, Lb = to_local(base.W), to_local(t.W)
    if comp > 0:
        fixed = T(base.W[:, 0]) @ t.W[:, 1]; Lb[:, 1] = slerp(Lb[:, 1], fixed, comp)
    ww = np.asarray(w, float).reshape(-1, 1) * msk[None]
    if comp > 0: ww = ww.copy(); ww[:, 1] = np.maximum(ww[:, 1], comp * np.asarray(w, float).reshape(-1))
    base.W = to_world(slerp(La, Lb, ww))
    for o, b in ((0, 'handL'), (7, 'handR')):
        k = ww[:, B[b]:B[b] + 1]; base.c[:, o:o + 7] = base.c[:, o:o + 7] * (1 - k) + t.c[:, o:o + 7] * k
    return base


def additive(base, top, w=1.0, msk=None, ref=0, offset=0.0, root=False):
    ts = base.t() + offset; ts = ts % top.dur if top.loop else np.clip(ts, 0, top.dur)
    t = top.sample(ts); Lt = to_local(t.W); L0 = to_local(top.W[ref:ref + 1]) if isinstance(ref, int) else ref
    d = rv_of(T(L0) @ Lt) * np.asarray(w, float).reshape(-1, 1, 1)
    if msk is not None: d = d * msk[None, :, None]
    base.W = to_world(to_local(base.W) @ m_rv(d))
    if root: base.root = base.root + (t.root - top.root[ref]) * np.asarray(w, float).reshape(-1, 1)
    return base


def join(a, b, sec=0.2):
    """Concatenate with a cross-fade."""
    k = max(1, min(int(sec * a.fps), len(a) - 1, len(b) - 1))
    w = sstep(0, 1, (np.arange(k) + 1) / (k + 1))
    mid = a.take(np.arange(len(a) - k, len(a)))
    mid.W = to_world(slerp(to_local(mid.W), to_local(b.W[:k]), w[:, None]))
    mid.root = mid.root * (1 - w[:, None]) + b.root[:k] * w[:, None]; mid.c = mid.c * (1 - w[:, None]) + b.c[:k] * w[:, None]
    idx_a = a.take(np.arange(len(a) - k)); idx_b = b.take(np.arange(k, len(b)))
    o = a.copy(); o.aux = {}; o.rm = None
    o.W = np.concatenate([idx_a.W, mid.W, idx_b.W]); o.root = np.concatenate([idx_a.root, mid.root, idx_b.root]); o.c = np.concatenate([idx_a.c, mid.c, idx_b.c])
    return o


def hold(m, i, sec):
    n = max(2, int(round(sec * m.fps)) + 1); o = m.take(np.full(n, i)); o.loop = False; return o


def settle(m, target, sec=0.3, i=0, start=False):
    """Ease the end (or start) of m into frame i of target."""
    n = len(m); k = min(n - 1, int(sec * m.fps))
    w = np.zeros(n)
    if start: w[:k] = 1 - sstep(0, 1, np.arange(k) / k)
    else: w[n - k:] = sstep(0, 1, (np.arange(k) + 1) / k)
    L = to_local(m.W); Lt = to_local(target.W[i:i + 1])
    m.W = to_world(slerp(L, Lt, w[:, None])); m.root = m.root * (1 - w[:, None]) + target.root[i] * w[:, None]
    return m


def env(m, a, b, c=None, d=None):
    """Envelope rising a..b and falling c..d."""
    t = m.t(); e = sstep(a, b, t)
    return e if c is None else e * (1 - sstep(c, d, t))


def trim_still(m, thresh=0.08, pad=0.1):
    P = m.P(); v = np.linalg.norm(np.gradient(P, axis=0), axis=2).max(1) * m.fps
    act = np.where(smooth(v, 2) > thresh)[0]
    if not len(act): return m
    k = int(pad * m.fps); return m.take(np.arange(max(0, act[0] - k), min(len(m), act[-1] + k + 1)))


# ------------------------------------------------------------------ analysis
def velocity(m, bone, ext=None):
    P = world_points(m)[:, B[bone]]
    if ext is not None: P = P + mv(m.W[:, B[bone]], ext)
    return P, np.linalg.norm(np.gradient(P, axis=0), axis=1) * m.fps


def find_hit(m, limb=None, ext=None, lo=0.0, hi=None, mode='reach'):
    """Contact frame of a strike: furthest reach (punches, kicks) or peak speed (swings)."""
    a, b = m.f(lo), (len(m) - 1 if hi is None else m.f(hi))
    best = None
    for l in ([limb] if limb else ['handL', 'handR', 'ftL', 'ftR']):
        P = m.P()[:, B[l]]
        if ext is not None: P = P + mv(m.W[:, B[l]], ext)
        v = smooth(np.linalg.norm(np.gradient(P, axis=0), axis=1) * m.fps, 1)
        reach = P[:, 2] - m.root[:, 2]
        if mode == 'speed':
            i = a + int(np.argmax(v[a:b + 1]))
        else:
            pk = a + int(np.argmax(v[a:b + 1])); e = min(b, pk + int(0.25 * m.fps))
            i = pk + int(np.argmax(reach[pk:e + 1]))
        sc = v[a:b + 1].max() * (0.6 if l.startswith('ft') else 1)
        if best is None or sc > best[0]: best = (sc, i, l, P[i])
    _, i, l, p = best
    return {'t': round(i / m.fps, 3), 'limb': l, 'at': [round(float(x), 3) for x in p], 'reach': round(float(p[2]), 3)}


def energy(m):
    P = m.P(); v = np.linalg.norm(np.gradient(P[:, [B['handL'], B['handR'], 5]], axis=0), axis=2).mean() * m.fps
    return float(np.clip(v / 0.8, 0, 1))


def finish(m):
    """Fill derived metadata."""
    md = m.meta; ev = [list(e) for e in md.get('events', [])]
    con = {}
    for fi, s in enumerate('LR'):
        on = m.c[:, CH['plantL'] + fi] > 0.5
        rr = runs(on)
        if rr: con[s] = [[round(a / m.fps, 3), round(min(b, len(m) - 1) / m.fps, 3)] for a, b in rr]
        for a, b in rr:
            if a > 0 or (m.loop and not on[-2]):
                if (b - a) > 2 and not (m.loop and a == len(m) - 1): ev.append([round(a / m.fps, 3), 'step_' + s.lower()])
    if con: md['contacts'] = con
    for h in md.get('hits', []): ev.append([h['t'], 'hit'])
    if ev: md['events'] = sorted(ev, key=lambda e: e[0])
    if m.rm is not None:
        e = m.rm[-1]
        if np.abs(m.rm).max() < 0.01: m.rm = None
        else: md['root'] = {'move': [round(float(x), 3) for x in e[:3]], 'turn': round(float(e[3]), 4)}
    md.setdefault('energy', round(energy(m), 2))
    if md.get('hits') and 'cancel' not in md: md['cancel'] = round(min(m.dur, md['hits'][-1]['t'] + 0.25), 3)
    return m


def straight(m, d=0.0, sec=3.0, start=0.0, end=None, tol=0.5):
    """Cut the straightest stretch of a wandering take in which travel is along d relative to facing."""
    v = smooth(np.gradient(m.root, axis=0) * m.fps, 0.4 * m.fps)
    sp = np.hypot(v[:, 0], v[:, 2]); h = np.unwrap(heading(m))
    rel = np.abs(wrap(np.arctan2(v[:, 0], v[:, 2]) - h - d))
    a0 = m.f(start); b1 = len(m) if end is None else m.f(end)
    k = min(int(sec * m.fps), b1 - a0)
    ref = np.percentile(sp[a0:b1], 70)
    best, arg = 1e9, a0
    for a in range(a0, b1 - k + 1, 3):
        s = slice(a, a + k)
        sc = rel[s].mean() + np.ptp(h[s]) + np.abs(sp[s] - ref).mean() / max(ref, 0.2) + (rel[s].max() > tol * 2)
        if sc < best: best, arg = sc, a
    return m.take(np.arange(arg, arg + k))


def active(m, thresh=0.5, pre=0.15, post=0.25, bones=('handL', 'handR', 'ftL', 'ftR', 'head')):
    """Cut to the span in which the body moves faster than thresh m/s."""
    P = m.P()[:, [B[b] for b in bones]]
    v = smooth(np.linalg.norm(np.gradient(P, axis=0), axis=2).max(1) * m.fps, 1.5)
    idx = np.where(v > thresh)[0]
    if not len(idx): return m
    return m.cut(max(0, idx[0] / m.fps - pre), min(m.dur, idx[-1] / m.fps + post))


def aim_strike(m, limb):
    """Turn so the furthest reach of `limb` points along +z."""
    P = m.P(); r = (P[:, B[limb]] - P[:, 3]) * [1, 0, 1]
    i = int(np.argmax(np.linalg.norm(r, axis=1) + (P[:, B[limb], 1] if limb.startswith('ft') else 0)))
    return m.turn(-np.arctan2(r[i, 0], r[i, 2]))


def lower(m, dy, sides='LR'):
    """Shift the hips vertically while the feet stay put."""
    return with_feet(m, lambda q: q.shift(np.asarray(dy, float).reshape(-1, 1) * [0, 1, 0]), sides)


def soften(m, ref, k, bones=None):
    """Blend toward frame 0 of ref by k (tones down exaggerated motion)."""
    L = to_local(m.W); R = to_local(ref.W[:1])
    w = np.full(NB, k) if bones is None else np.array([k if b in bones else 0 for b in BODY])
    m.W = to_world(slerp(L, R, w[None]))
    return m


# Approximate flesh radius around each joint, for keeping bodies above the floor.
FLESH = np.array([0.11, 0.1, 0.1, 0.1, 0.07, 0.09, 0.07, 0.06, 0.045, 0.03, 0.07, 0.06, 0.045, 0.03, 0.09, 0.055, 0.06, 0.015, 0.09, 0.055, 0.06, 0.015])


def above_floor(m, sigma=2.0):
    """Lift the body, then stray limbs, out of the floor."""
    P = m.P(); core = [0, 1, 2, 3, 5, 14, 18]
    lift = np.maximum(0, (FLESH[core] - P[:, core, 1]).max(1))
    if lift.max() > 0: m.shift((smooth(maximum_filter1d(lift, 7), sigma))[:, None] * [0, 1, 0])
    for limb, (u, l, e) in LIMBS.items():
        P = m.P(); i, j = B[e], B[l]
        up = np.maximum(np.maximum(0, FLESH[i] - P[:, i, 1]), np.maximum(0, FLESH[j] - P[:, j, 1]))
        if up.max() > 0.003:
            up = np.maximum(up, smooth(maximum_filter1d(up, 5), 1.5))
            ik(m, limb, P[:, i] + up[:, None] * [0, 1, 0], keep_end=limb.startswith('leg'))
    return m


def amplify(m, k, bones=None, ref=0):
    """Scale motion away from frame `ref`."""
    L = to_local(m.W); d = rv_of(T(L[ref:ref + 1]) @ L)
    w = np.full(NB, k) if bones is None else np.array([k if b in bones else 1.0 for b in BODY])
    m.W = to_world(L[ref:ref + 1] @ m_rv(d * w[None, :, None])); return m


def onset(m, thresh=0.8):
    """Time at which motion first exceeds thresh m/s."""
    P = m.P(); v = smooth(np.linalg.norm(np.gradient(P, axis=0), axis=2).max(1) * m.fps, 1)
    i = np.where(v > thresh)[0]; return i[0] / m.fps if len(i) else 0.0
