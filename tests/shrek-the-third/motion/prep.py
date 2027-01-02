"""Cutting, centring, looping and gait extraction on canonical clips."""
import numpy as np
from scipy.ndimage import gaussian_filter1d, uniform_filter1d
from scipy.signal import find_peaks
from sources import Clip, norm, mix, Rot
from convert import *


def heading(c, f=None, bone='hips'):
    d = c.W[bone] @ [0, 0, 1.]; d = d.mean(0) if f is None else d[f]
    return np.arctan2(d[0], d[2])


def face(c, f=None, bone='hips', extra=0.0): return c.yaw(-heading(c, f, bone) + extra)


def centre(c, at='mean', keep=1.0, drift=0.0):
    """Put the hips over the origin. keep scales horizontal travel; drift (seconds) removes slow wandering."""
    h = hipc(c) * [1, 0, 1]
    if drift: o = gaussian_filter1d(h, drift * c.fps, axis=0, mode='nearest')
    elif at == 'mean': o = np.broadcast_to(h.mean(0), h.shape)
    elif at == 'feet': o = np.broadcast_to(((c.P['footL'] + c.P['footR']) / 2).mean(0) * [1, 0, 1], h.shape)
    else: o = np.broadcast_to(h[at], h.shape)
    return c.shift(o + (h - o) * (1 - keep))


def activity(c):
    h = hipc(c); pts = np.stack([c.P[b] - h for b in ('handL', 'handR', 'head', 'footL', 'footR')], 1)
    return np.r_[0, np.linalg.norm(np.diff(pts, axis=0), axis=2).sum(1)] * c.fps


def window(c, sec, calm=False, skip=0.0, rank=0):
    """The liveliest (or calmest) stretch of `sec` seconds."""
    n = int(sec * c.fps); s0 = int(skip * c.fps)
    if rank:  # alternates come from the other half of the take
        mid = (s0 + len(c)) // 2; half = min(n, len(c) - mid - 1)
        return c.cut(len(c) - half - 1)
    if len(c) - s0 <= n + 2: return c.cut(s0)
    a = uniform_filter1d(activity(c), n, mode='constant')
    cand = np.arange(s0, len(c) - n, max(1, n // 2)); sc = a[cand + n // 2]
    order = np.argsort(sc if calm else -sc)
    i = cand[order[min(rank, len(order) - 1)]]
    return c.cut(i, i + n + 1)


def feat(c):
    h = hipc(c)
    return np.concatenate([c.P[b] - h for b in ('handL', 'handR', 'head', 'footL', 'footR', 'foreL', 'foreR', 'shinL', 'shinR')] + [h * [0, 1, 0]], 1)


def best_loop(c, lo, hi, pad=0.4):
    """Find start and end frames whose poses match best, `lo`..`hi` seconds apart. Returns a clip with `pad` extra seconds."""
    f = feat(c); v = np.gradient(f, axis=0) * c.fps * 0.1; f = np.concatenate([f, v], 1)
    fps = c.fps; k = int(pad * fps); n = len(c) - k
    a0, a1 = int(lo * fps), min(int(hi * fps), n - 1)
    if a1 <= a0: return c
    best, bi = 1e9, (0, a0); st = max(1, int(fps / 15))
    for i in range(0, n - a0, st):
        js = np.arange(i + a0, min(n, i + a1 + 1), st)
        if not len(js): break
        e = ((f[js] - f[i]) ** 2).sum(1); j = int(np.argmin(e))
        if e[j] < best: best, bi = e[j], (i, js[j])
    return c.cut(bi[0], bi[1] + k)


def trim(c, thr=0.15, pre=0.1, post=0.15):
    """Drop the still lead-in and tail of a one-shot."""
    a = uniform_filter1d(activity(c), max(1, int(c.fps * 0.15)))
    on = np.where(a > a.max() * thr)[0]
    if not len(on): return c
    return c.cut(max(0, on[0] - int(pre * c.fps)), min(len(c), on[-1] + int(post * c.fps) + 1))


def attend(c, most=0.3, pitch=0.25, keep=0.5):
    """Keep a speaker's attention toward the listener."""
    W = dict(c.W)
    f = W['head'] @ [0, 0, 1.]; y = np.arctan2(f[:, 0], f[:, 2]); med = np.median(y)
    fix = med * keep + most * np.tanh((y - med) / most) - y
    W['neck'] = Rot.from_euler('y', fix[:, None] * .5).as_matrix() @ W['neck']
    W['head'] = Rot.from_euler('y', fix[:, None]).as_matrix() @ W['head']
    f = W['head'] @ [0, 0, 1.]; p = np.arcsin(np.clip(f[:, 1], -1, 1)); med = np.median(p)
    side = norm(np.stack([f[:, 2], 0 * p, -f[:, 0]], 1))
    lift = (p - (med * keep + pitch * np.tanh((p - med) / pitch)))[:, None] * side
    W['neck'] = Rot.from_rotvec(lift * .5).as_matrix() @ W['neck']; W['head'] = Rot.from_rotvec(lift).as_matrix() @ W['head']
    return Clip(W, c.root, c.P, c.fps, c.grip)


def steady(c, most=0.4):
    """Limit how far the whole body turns away."""
    d = c.W['hips'] @ [0, 0, 1.]; y = np.unwrap(np.arctan2(d[:, 0], d[:, 2]))
    fix = most * np.tanh(y / most) - y
    R = Rot.from_euler('y', fix[:, None]).as_matrix(); h = hipc(c) * [1, 0, 1]
    P = {k: app(R, v - h) + h for k, v in c.P.items()}
    return Clip({k: R @ v for k, v in c.W.items()}, P['hips'], P, c.fps, c.grip)


# ------------------------------------------------------------------ gaits
def straight(c, lo=0.5, hi=2.2, direction=None, pick=None, cycles=1):
    """Cut `cycles` clean gait cycles out of a wandering take. direction: travel angle relative to facing (0 fwd, pi back, +pi/2 left)."""
    L, _ = dims(c); h = hipc(c); fps = c.fps
    v = gaussian_filter1d(np.gradient(h, axis=0) * fps, fps * 0.4, axis=0); v[:, 1] = 0
    sp = np.linalg.norm(v, axis=1); d = norm(v)
    rel = ((c.P['footL'] - c.P['footR']) * d).sum(1) / L
    pk, _ = find_peaks(gaussian_filter1d(rel, 1.5), distance=int(lo * fps * 0.8), prominence=0.08)
    f = feat(c) / L; best, bi = 1e9, None
    yaw = np.unwrap(np.arctan2(*(c.W['hips'] @ [0, 0, 1.])[:, [0, 2]].T))
    for i, j in zip(pk[:-cycles], pk[cycles:]):
        T = (j - i) / fps / cycles
        if not lo <= T <= hi or j + 8 >= len(c): continue
        turn = abs(yaw[j] - yaw[i]) + np.ptp(yaw[i:j]) * 0.5
        ang = np.arccos(np.clip(d[i] @ d[j], -1, 1))
        e = ((f[i] - f[j]) ** 2).sum() + turn * 2 + ang * 2 + abs(sp[j] - sp[i]) / L
        if direction is not None:
            tr = np.arctan2(d[i, 0], d[i, 2]); e += abs(wrap(tr - yaw[i] - direction)) * 3
        if pick is not None: e += abs(i / fps - pick)
        if e < best: best, bi = e, (i, j)
    if bi is None: raise ValueError('no gait cycle')
    i, j = bi
    return c.cut(i, j + 1 + int(0.12 * fps)), j - i


def gait(c, n=None, inplace=False, direction=0.0, frames=32, cycles=1, **kw):
    """A looping gait starting at left-foot contact, in place. Returns (X, meta)."""
    L, _ = dims(c)
    if n is None: n = len(c) - 1; cyc = c; pad = None
    else: cyc = c.cut(0, n + 1); pad = c
    h = hipc(cyc); d = (h[-1] - h[0]) * [1, 0, 1]
    if inplace:
        ang = heading(cyc) if direction == 0 else 0
        c = c.yaw(-ang); cyc = c.cut(0, n + 1)
        sp = []
        for s in 'LR':
            z = cyc.P['foot' + s][:n, 2]; i, j = int(np.argmax(z)), int(np.argmin(z)); ln = (j - i) % n
            sp.append((z[i] - z[j]) / (ln / c.fps))
        speed = np.mean(sp); c = c.shift(hipc(cyc).mean(0) * [1, 0, 1])
    else:
        ang = np.arctan2(d[0], d[2]) - direction; c = c.yaw(-ang); cyc = c.cut(0, n + 1); h = hipc(cyc)
        d = (h[-1] - h[0]) * [1, 0, 1]; speed = np.linalg.norm(d) / (n / c.fps)
        t = np.arange(len(c))[:, None] / n
        c = c.shift((h[0] + t * d) * [1, 0, 1])
    dur = n / c.fps
    fl = floor_of(c.cut(0, n + 1), 10)
    X = convert(c, floor=fl, **kw)
    if pad is not None:
        k = len(X) - n - 1; X = loopfix(X[:n + k], k)
    else:
        X = X.copy(); err = X[-1] - X[0]; X -= err * np.linspace(0, 1, len(X))[:, None]
    # resample to a fixed frame count
    m = frames * cycles; ts = np.linspace(0, n, m, endpoint=False)
    X = np.stack([np.interp(ts, np.arange(n + 1), X[:, i]) for i in range(NCH)], 1)
    stride = speed * dur / L
    dirv = np.array([np.sin(direction), np.cos(direction)])
    along = lambda s: col(X, 'fx' + s) * (1 if s == 'L' else -1) * dirv[0] + col(X, 'fz' + s) * dirv[1]
    # contact: where the foot is furthest along its travel, per cycle
    aL = along('L'); i0 = int(np.argmax(aL[:frames])); X = np.roll(X, -i0, 0)
    info = {}
    for s in 'LR':
        a = along(s); y = col(X, 'fy' + s)
        # stance: the stretch where the foot travels backward near the ground
        seg = a[:frames] if cycles == 1 else a
        if cycles == 1:
            st = int(np.argmax(a)); ln = (int(np.argmin(a)) - st) % m
            # toe-off happens a little before the rearmost point
            idx = (st + np.arange(ln + 1)) % m
            info[s] = (st, ln)
    if cycles == 1:
        duty = np.mean([info[s][1] for s in 'LR']) / m
        duty = float(np.clip(duty * 0.92, 0.22, 0.75))
        # align the right foot half a cycle later by warping time gently? keep captured asymmetry but report offsets
        offR = info['R'][0] / m
    else:
        duty, offR = 0.5, 0.5
    X = np.concatenate([X, X[:1]])
    return X, {'d': round(float(dur), 4), 'l': 1, 'v': round(float(speed / L), 3), 's': round(float(stride), 3), 'u': round(duty, 3), 'r': round(offR, 3), 'g': 1}


def lock(X, m, direction=0.0):
    """Make each stance foot travel at exactly ground speed and rest on the floor; ease the correction out over the swing."""
    n = len(X) - 1; Y = X[:n].copy(); duty = m['u']; stride = m['s']
    dirv = np.array([np.sin(direction), np.cos(direction)])
    for s, k, ph in (('L', 1, 0.0), ('R', -1, m['r'])):
        ix, iy, iz = I['fx' + s], I['fy' + s], I['fz' + s]
        u = ((np.arange(n) / n - ph) % 1)
        a = Y[:, ix] * k * dirv[0] + Y[:, iz] * dirv[1]
        lat = Y[:, ix] * k * dirv[1] - Y[:, iz] * dirv[0]
        st = u < duty; travel = stride * duty
        mid = np.mean(a[st] + (u[st] / duty - 0.5) * travel)
        want = mid + (0.5 - u / duty) * travel
        lm = lat[st].mean()
        order = np.argsort(u); so = order[st[order]]; wo = order[~st[order]]
        na, nl, ny = a.copy(), lat.copy(), Y[:, iy].copy()
        na[st] = want[st]; nl[st] = lm; ny[st] = 0
        e0a, e1a = na[so[-1]] - a[so[-1]], na[so[0]] - a[so[0]]
        e0l, e1l = nl[so[-1]] - lat[so[-1]], nl[so[0]] - lat[so[0]]
        e0y, e1y = -Y[so[-1], iy], -Y[so[0], iy]
        w = (u[wo] - duty) / (1 - duty); e = sm(0, 1, w)
        na[wo] += e0a * (1 - e) + e1a * e; nl[wo] += e0l * (1 - e) + e1l * e
        ny[wo] = np.maximum(Y[wo, iy] + e0y * (1 - e) + e1y * e, 0.03 * np.sin(np.pi * w) + 0.012)
        Y[:, ix] = (na * dirv[0] + nl * dirv[1]) * k; Y[:, iz] = na * dirv[1] - nl * dirv[0]; Y[:, iy] = ny
        # flat through mid stance
        fp = Y[:, I['fp' + s]]; su = u / duty
        flat = sm(0.05, 0.25, su) * (1 - sm(0.5, 0.8, su)) * st
        Y[:, I['fp' + s]] = fp * (1 - flat)
    return np.concatenate([Y, Y[:1]])


def symmetrize(X):
    """Average a gait with its mirrored, half-shifted self."""
    n = len(X) - 1; Y = mirrorX(np.roll(X[:n], n // 2, 0)); Z = (X[:n] + Y) / 2
    return np.concatenate([Z, Z[:1]])


NEG = [I[c] for c in 'gx gry grz hx hry hrz sy sz cy cz ny nz'.split()]
SW = [(I[c], I[c[:-1] + 'R']) for c in CH if c.endswith('L')]


def mirrorX(X):
    Y = X.copy()
    for a, b in SW: Y[:, a], Y[:, b] = X[:, b], X[:, a]
    Y[:, NEG] *= -1; return Y


# ------------------------------------------------------------------ strikes
def reach(c, limb):
    r = c.P[limb] - hipc(c); return np.linalg.norm(r[:, [0, 2]], axis=1)


def strike_cut(c, limb=None, pre=0.35, post=0.5, at=None, aim=True, up=False, nth=0):
    """Find the contact of a strike, turn it to face +Z and cut around it. Returns (clip, contact seconds)."""
    L, A = dims(c); h = hipc(c)
    def score(l):
        r = c.P[l] - (c.P['arm' + l[-1]] if l.startswith('hand') else h)
        return (r[:, 1] + 0.5 * np.linalg.norm(r[:, [0, 2]], axis=1)) / A if up else np.linalg.norm(r[:, [0, 2]], axis=1) / (A if l.startswith('hand') else L) + (r[:, 1] / L * 0.5 if l.startswith('foot') else 0)
    if limb is None: limb = max(('handL', 'handR'), key=lambda l: np.ptp(score(l)))
    elif limb in ('hand', 'foot'): limb = max((limb + 'L', limb + 'R'), key=lambda l: np.ptp(score(l)))
    sc = score(limb)
    if at is None:
        pk, pr = find_peaks(sc, prominence=0.25 * np.ptp(sc), distance=int(0.4 * c.fps))
        f = pk[nth] if len(pk) > nth else int(np.argmax(sc))
    else: f = int(at * c.fps)
    if aim:
        r = c.P[limb][f] - h[f]; c = c.yaw(-np.arctan2(r[0], r[2]))
    a = max(0, f - int(pre * c.fps)); b = min(len(c), f + int(post * c.fps) + 1)
    return c.cut(a, b), (f - a) / c.fps, limb


# ------------------------------------------------------------------ taming
def soft(x, lim):
    """Nearly linear up to half of lim, then easing toward lim."""
    return lim * np.tanh(x / lim)


def turn_body(X, d):
    """Rotate the whole standing body about the vertical through the hips by d radians per frame."""
    X[:, I['hry']] += d
    c, s = np.cos(d), np.sin(d); hx, hz = X[:, I['hx']], X[:, I['hz']]
    for side, k in (('L', 1), ('R', -1)):
        x = (X[:, I['fx' + side]] + HIPW) * k - hx; z = X[:, I['fz' + side]] - hz
        X[:, I['fx' + side]] = (x * c + z * s + hx) * k - HIPW; X[:, I['fz' + side]] = -x * s + z * c + hz
        X[:, I['fw' + side]] += d * k


def tame(X, yaw=None, lean=None, roll=None, head=None, drift=None, bob=None, feet=None, ref='mean', centre_yaw=None, centre_lean=None, legs=True, twist=None, hip=None):
    """Keep a take inside the range a staged character can use. Limits apply to excursions about the reference pose;
    centre_* limit the reference itself. Torso limits act on the sum over hips, spine and chest."""
    X = X.copy()
    R = lambda v: v.mean(0) if ref == 'mean' else v[ref]
    def group_lim(names, lim, mid=None, share=None):
        ii = [I[n] for n in names]; tot = X[:, ii].sum(1); m = R(tot)
        want = m if mid is None else soft(m, mid)
        want = want + (tot - m if lim is None else soft(tot - m, lim))
        return ii, tot, want
    if twist:
        # counter-rotation of hips against chest
        tw = X[:, I['sy']] + X[:, I['cy']]; m = R(tw); d = soft(m, twist) + soft(tw - m, twist) - tw
        if legs: turn_body(X, -d)
        else: X[:, I['hry']] -= d
        X[:, I['sy']] += d * 0.75; X[:, I['cy']] += d * 0.25
    if hip:
        for ax in 'xz':
            v = X[:, I['hr' + ax]]; m = R(v); d = soft(m, hip * 1.5) + soft(v - m, hip) - v
            X[:, I['hr' + ax]] += d; X[:, I['s' + ax]] -= d
    if yaw is not None or centre_yaw is not None:
        ii, tot, want = group_lim(['hry', 'sy', 'cy'], yaw, centre_yaw); d = want - tot
        if legs: turn_body(X, d * 0.7)
        else: X[:, I['hry']] += d * 0.7
        X[:, I['sy']] += d * 0.22; X[:, I['cy']] += d * 0.08; X[:, I['ny']] -= d * 0.3
    for ax, lim, mid in (('x', lean, centre_lean), ('z', roll, roll)):
        if lim is None and mid is None: continue
        ii, tot, want = group_lim(['hr' + ax, 's' + ax, 'c' + ax], lim, mid); d = want - tot
        X[:, I['hr' + ax]] += d * 0.25; X[:, I['s' + ax]] += d * 0.55; X[:, I['c' + ax]] += d * 0.2; X[:, I['n' + ax]] -= d * 0.4
    if head:
        for ax in 'xyz':
            v = X[:, I['n' + ax]]; m = R(v); X[:, I['n' + ax]] = soft(m, head * 1.5) + soft(v - m, head)
    if drift:
        for n in ('hx', 'hz'):
            v = X[:, I[n]]; m = R(v); d = m + soft(v - m, drift) - v; X[:, I[n]] += d
            for side, k in (('L', 1), ('R', -1)):
                if n == 'hx': X[:, I['fx' + side]] += d * k
                else: X[:, I['fz' + side]] += d
    if bob:
        v = X[:, I['hy']]; m = R(v); X[:, I['hy']] = m + soft(v - m, bob)
    if feet:
        for side in 'LR':
            for n in ('fx', 'fz', 'fw'):
                v = X[:, I[n + side]]; m = R(v); X[:, I[n + side]] = m + soft(v - m, feet * (3 if n == 'fw' else 1))
            X[:, I['fy' + side]] = soft(X[:, I['fy' + side]], feet)
    return X


def cap(X, lean=0.6, back=0.4, roll=0.35, yaw=1.2, low=0.3, drift=0.3):
    """Absolute limits for strikes and reactions."""
    X = X.copy()
    ii = [I[n] for n in ('hrx', 'sx', 'cx')]; t = X[:, ii].sum(1); w = np.where(t > 0, soft(t, lean), soft(t, back)); d = w - t
    X[:, ii[0]] += d * .3; X[:, ii[1]] += d * .5; X[:, ii[2]] += d * .2; X[:, I['nx']] -= d * .5
    ii = [I[n] for n in ('hrz', 'sz', 'cz')]; t = X[:, ii].sum(1); d = soft(t, roll) - t
    X[:, ii[0]] += d * .3; X[:, ii[1]] += d * .5; X[:, ii[2]] += d * .2; X[:, I['nz']] -= d * .5
    if yaw:
        ii = [I[n] for n in ('hry', 'sy', 'cy')]; t = X[:, ii].sum(1); d = soft(t, yaw) - t
        turn_body(X, d * 0.7); X[:, ii[1]] += d * .22; X[:, ii[2]] += d * .08; X[:, I['ny']] -= d * .4
    X[:, I['hy']] = np.where(X[:, I['hy']] < 0, soft(X[:, I['hy']], low), X[:, I['hy']])
    for n in ('hx', 'hz'):
        v = X[:, I[n]]; d = soft(v, drift) - v; X[:, I[n]] += d
        for side, k in (('L', 1), ('R', -1)):
            if n == 'hx': X[:, I['fx' + side]] += d * k
            else: X[:, I['fz' + side]] += d
    for ax, l in (('x', .6), ('y', 1.1), ('z', .4)): X[:, I['n' + ax]] = soft(X[:, I['n' + ax]], l)
    return X
