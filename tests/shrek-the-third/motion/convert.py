"""Turns a canonical clip into the pose vector of games/shrek-the-third/beasts/rt/pose.js.

Lengths are leg lengths (hips, feet) and arm lengths (hands), angles radians, sides mirrored so +x points outward.
Extra channels per side place a hand against the head: hw (weight) and qx qy qz (head radii from the face centre, chest space).
"""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d, uniform_filter1d
from sources import Clip, norm, frames, mix, quat, mat, nlerp

BODY = 'gx gy gz grx gry grz hx hy hz hrx hry hrz sx sy sz cx cy cz nx ny nz shrugL shrugR fwdL fwdR'.split()
ARMC = 'ax ay az ex ey ez wb wt wd cu pt hw qx qy qz'.split()
LEGC = 'fx fy fz fp fw fr kn'.split()
CH = BODY + [c + s for s in 'LR' for c in ARMC] + [c + s for s in 'LR' for c in LEGC] + ['air']
I = {c: i for i, c in enumerate(CH)}
NCH = len(CH)
MID = 0.36      # reference half shoulder width in arm lengths
HIPW = 0.12     # reference half hip width in leg lengths


def T(M): return np.swapaxes(M, -1, -2)
def app(M, v): return np.einsum('...ij,...j->...i', M, v)
def yxz(M):
    e = Rot.from_matrix(M).as_euler('YXZ'); return np.stack([e[:, 1], e[:, 0], e[:, 2]], 1)
def from_yxz(e): return Rot.from_euler('YXZ', e[:, [1, 0, 2]]).as_matrix()
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def dist(a, b): return np.linalg.norm(a - b, axis=-1)
def wrap(a): return (a + np.pi) % (2 * np.pi) - np.pi


def dims(c):
    P = c.P
    L = np.median(dist(P['shinL'], P['thighL']) + dist(P['footL'], P['shinL']))
    A = np.median((dist(P['foreL'], P['armL']) + dist(P['handL'], P['foreL']) + dist(P['foreR'], P['armR']) + dist(P['handR'], P['foreR'])) / 2)
    return L, A


def hipc(c): return (c.P['thighL'] + c.P['thighR']) / 2
def shc(c): return (c.P['armL'] + c.P['armR']) / 2


def floor_of(c, q=5):
    return np.percentile(np.minimum(c.P['footL'][:, 1], c.P['footR'][:, 1]), q)


def unwrap_euler(e, alt):
    """Pick, frame by frame, the Euler triple closest to the previous one."""
    e = e.copy()
    for i in range(1, len(e)):
        p = e[i - 1]; a = p + wrap(e[i] - p); b = alt(e[i]); b = p + wrap(b - p)
        e[i] = a if np.abs(a - p).sum() <= np.abs(b - p).sum() else b
    return e


def poles(a, m, h, default):
    d = norm(h - a); v = m - a; p = v - d * (v * d).sum(1, keepdims=True); n = np.linalg.norm(p, axis=1)
    L = dist(m, a) + dist(h, m)
    conf = sm(0.03, 0.12, n / L)[:, None]
    dflt = np.broadcast_to(default, p.shape); dflt = norm(dflt - d * (dflt * d).sum(1, keepdims=True))
    # carry the last confident pole through straight stretches
    q = norm(p); out = q.copy(); last = None
    for i in range(len(q)):
        if conf[i, 0] > 0.5: last = q[i]
        fb = dflt[i] if last is None else norm(last * 0.6 + dflt[i] * 0.4)
        out[i] = norm(q[i] * conf[i] + fb * (1 - conf[i]))
    return norm(gaussian_filter1d(out, 1.0, axis=0, mode='nearest')) if len(q) > 3 else out


def convert(c, free=False, floor=None, origin=None, grip=None, point=None, head=1.0, wrist=1.0, twist=None, shrug=1.0, ext=0.985, spine=0.75, hipk=1.0):
    """free: whole-body rotation with feet in hip space (falls, rolls, lying)."""
    P, W = c.P, c.W; F = len(c); L, A = dims(c)
    out = np.zeros((F, NCH)); put = lambda n, v: out.__setitem__((slice(None), I[n]), v)
    hc = hipc(c); fl = floor_of(c) if floor is None else floor
    o = np.zeros(3) if origin is None else np.asarray(origin, float)
    H = W['hips']
    if hipk != 1.0:
        e = yxz(H); e[:, [0, 2]] *= hipk; H = from_yxz(e)
    off = (hc - o) / L; off[:, 1] = (hc[:, 1] - fl) / L - 1.0
    if free:
        e = Rot.from_matrix(H).as_euler('YZX'); e = np.stack([e[:, 2], e[:, 0], e[:, 1]], 1)
        e = unwrap_euler(e, lambda v: np.array([v[0] + np.pi, v[1] + np.pi, np.pi - v[2]]))
        for i, n in enumerate('xyz'): put('g' + n, off[:, i]); put('gr' + n, e[:, i])
        put('air', 1.0); G = H
    else:
        e = yxz(H)
        for i, n in enumerate('xyz'): put('h' + n, off[:, i]); put('hr' + n, e[:, i])
        G = np.broadcast_to(np.eye(3), H.shape)
    Ch = W['chest2']
    e = yxz(T(H) @ Ch)
    for i, n in enumerate('xyz'): put('s' + n, e[:, i] * spine); put('c' + n, e[:, i] * (1 - spine))
    e = yxz(T(Ch) @ W['head'])
    for i, n in enumerate('xyz'): put('n' + n, e[:, i])

    shw = np.median(dist(P['armL'], P['armR'])) / 2 / A
    hipw = min(np.median(dist(P['thighL'], P['thighR'])) / 2 / L, 0.14)
    face = P['head'] + app(W['head'], np.array([0, 0.09, 0.07])) * L
    hr = 0.13 * L
    for si, (s, k) in enumerate((('L', 1), ('R', -1))):
        M = np.array([k, 1, 1.])
        a, m, h = (app(T(Ch), P[b + s] - P['arm' + s]) / A for b in ('arm', 'fore', 'hand'))
        v = h * M
        n = np.linalg.norm(v, axis=1, keepdims=True); v = v * np.minimum(1, ext / np.maximum(n, 1e-6))
        # normalise the midline so hands that meet keep meeting on every body
        v[:, 0] = np.where(v[:, 0] < 0, v[:, 0] * MID / shw, v[:, 0])
        for i, ax in enumerate('xyz'): put(f'a{ax}{s}', v[:, i])
        p = poles(a * M, m * M, h * M, np.array([0.35, -0.3, -1.0]))
        for i, ax in enumerate('xyz'): put(f'e{ax}{s}', p[:, i])

        # shoulders
        cl = app(T(Ch), P['arm' + s] - P['clav' + s]) * M; cl = norm(cl)
        up = np.arcsin(np.clip(cl[:, 1], -1, 1)); fw = np.arctan2(cl[:, 2], cl[:, 0])
        auto_up = np.clip(v[:, 1] + 0.2, 0, 1.2) * 0.28; auto_fw = np.clip(v[:, 2], -0.5, 1) * 0.16 + np.clip(-v[:, 0], 0, 1) * 0.1
        put('shrug' + s, np.clip((up - np.percentile(up, 20)) * shrug - auto_up * 0.3, -0.15, 0.35))
        put('fwd' + s, np.clip((fw - np.median(fw)) * shrug, -0.25, 0.3))

        # wrist
        d = norm(P['hand' + s] - P['fore' + s]); dirn = norm(P['hand' + s] - P['arm' + s])
        pw = app(Ch, p * M); pd = norm(pw - dirn * (pw * dirn).sum(1, keepdims=True))
        hinge = norm(np.cross(dirn, pd)); b0 = norm((hinge - d * (hinge * d).sum(1, keepdims=True)) * k); c0 = np.cross(b0, d)
        Fb = np.stack([d, c0, b0], -1)
        hd = app(W['hand' + s], np.array([k, 0, 0.])); hb = app(W['hand' + s], np.array([0, 1., 0]))
        hb = norm(hb - hd * (hb * hd).sum(1, keepdims=True)); Fh = np.stack([hd, np.cross(hb, hd), hb], -1)
        we = Rot.from_matrix(T(Fb) @ Fh).as_euler('XYZ')
        wt = np.unwrap(we[:, 0] * k); wt -= 2 * np.pi * np.round(np.median(wt) / (2 * np.pi))
        wt = np.clip(gaussian_filter1d(wt, 0.8, mode='nearest'), -2.6, 2.6) if F > 3 else wt
        if twist is not None: wt = wt * 0 + twist
        put('wt' + s, wt); put('wb' + s, np.clip(we[:, 1], -1.3, 1.3) * wrist); put('wd' + s, np.clip(we[:, 2] * k, -0.7, 0.7) * wrist)
        gi, gm = c.grip[:, si * 2], c.grip[:, si * 2 + 1]
        cu = gm if grip is None else (grip[si] if isinstance(grip, (tuple, list)) else grip) + 0 * gm
        put('cu' + s, cu)
        pt = np.clip((gm - gi) * 2.5, 0, 1) if point is None else (point[si] if isinstance(point, (tuple, list)) else point) + 0 * gm
        put('pt' + s, pt)

        # hand against the head
        palm = P['hand' + s] + hd * 0.12 * A
        q = app(T(Ch), P['hand' + s] - face) / hr * M
        w = (1 - sm(1.5, 2.6, dist(palm, face) / hr)) * head
        if F > 3: w = gaussian_filter1d(w, 1.0, mode='nearest')
        put('hw' + s, w)
        for i, ax in enumerate('xyz'): put(f'q{ax}{s}', np.clip(q[:, i], -3.5, 3.5) if head else 0.0)

        # leg
        th, kn, ft = P['thigh' + s], P['shin' + s], P['foot' + s]
        if free:
            r = app(T(H), ft - hc) / L
            fx, fy, fz = r[:, 0] * k - hipw, r[:, 1] + 1.0, r[:, 2]
        else:
            r = (ft - o) / L
            fx, fy, fz = r[:, 0] * k - hipw, np.maximum(0, (ft[:, 1] - fl) / L), r[:, 2]
        fe = yxz(T(G) @ W['foot' + s]); fp, fyaw, fr = fe[:, 0], fe[:, 1], fe[:, 2] * k
        if not free:
            # the solver raises a planted ankle by its pitch
            lift = np.sin(np.maximum(fp, 0)) * 0.15 * np.clip(1 - fy * 8, 0, 1)
            fy = np.maximum(0, fy - lift)
        # knee swivel that reproduces the captured bend
        kp = app(T(G), poles(th, kn, ft, app(G, np.array([0.1 * k, 0, 1.]))))
        dl = norm(app(T(G), ft - th))
        best = np.zeros(F); err = np.full(F, 9.)
        for cand in np.linspace(-1.5, 2.5, 81):
            pl = np.stack([np.sin(fyaw) + cand * k, np.full(F, 0.05), np.cos(fyaw)], 1)
            pl = norm(pl - dl * (pl * dl).sum(1, keepdims=True)); e2 = 1 - (pl * kp).sum(1) + 0.002 * abs(cand - 0.15)
            sel = e2 < err; best[sel] = cand; err[sel] = e2[sel]
        bend = sm(0.995, 0.95, dist(th, ft) / L); best = 0.12 + (best - 0.12) * bend
        if F > 3: best = gaussian_filter1d(best, 1.2, mode='nearest')
        for n_, val in zip(LEGC, (fx, fy, fz, np.clip(fp, -1.2, 1.5), np.clip(fyaw * k, -1.5, 2.0), np.clip(fr, -1.2, 1.2), best)): put(n_ + s, val)
    return out


def col(X, n): return X[:, I[n]]
def cols(X, names): return X[:, [I[n] for n in names.split()]]
def group(prefixes):
    return [I[c] for c in CH if any(c == p or (c[:-1] == p and c[-1] in 'LR') for p in prefixes.split())]


TORSO_CH = group('hrx hry hrz sx sy sz cx cy cz')
HEAD_CH = group('nx ny nz')
ARM_CH = group('ax ay az')
HIP_CH = group('hx hy hz')


def amplify(X, idx, k, ref=None):
    """Scale motion about its mean (or ref)."""
    m = X[:, idx].mean(0) if ref is None else ref
    X[:, idx] = m + (X[:, idx] - m) * k; return X


def loopfix(X, k):
    """Spread the seam error over the tail so the last frame meets the first."""
    k = min(k, len(X) // 2); n = len(X) - k; w = sm(0, 1, np.arange(k) / k)[:, None]
    o = X[:n].copy(); o[:k] = X[n:] * (1 - w) + X[:k] * w
    return np.concatenate([o, o[:1]])
