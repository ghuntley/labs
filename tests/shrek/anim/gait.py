"""Cutting seamless gait cycles out of longer captures. Used by acts_gait.py."""
from converse import *


def close_loop(c):
    """Spread the mismatch between the ends over the whole cycle."""
    L = local(c); n = len(c); u = np.linspace(0, 1, n)[:, None]
    for b in BONES:
        e = vec(L[b][0] @ L[b][-1].T); L[b] = rv(u * e) @ L[b]
    r = c.root + u * (c.root[0] - c.root[-1])
    return make(world(L), r, c.fps, c.grip)


def feat(c): return np.concatenate([c.P[b] - c.root for b in ('footL', 'footR', 'shinL', 'shinR', 'handL', 'handR', 'head')], 1)


def cut_cycle(c, way=0., lo=.45, hi=2.6, cycles=1):
    """(in-place cycle, speed). `way`: direction of travel against the body's facing (0 ahead, pi/2 to the left)."""
    if c.dur < 2.7 and np.linalg.norm((c.root[-1] - c.root[0])[[0, 2]]) > .3:
        a, b = 0, len(c) - 1
    else:
        vel = gaussian_filter1d(np.gradient(c.root, axis=0) * c.fps, c.fps * .4, axis=0)
        sp = np.linalg.norm(vel[:, [0, 2]], axis=1); hd = heading(c)
        # Phase from the spread of the feet along the direction of travel.
        d = norm(vel * [1, 0, 1]); s = gaussian_filter1d(((c.P['footL'] - c.P['footR']) * d).sum(1), 2)
        pk, _ = find_peaks(s, distance=int(lo * c.fps), prominence=.05)
        best, a, b = 1e9, None, None
        top = np.percentile(sp, 80)
        for i in range(len(pk) - cycles):
            p, q = pk[i], pk[i + cycles]; T_ = (q - p) / c.fps / cycles
            if not lo <= T_ <= hi: continue
            tr = c.root[q] - c.root[p]; v = np.linalg.norm(tr[[0, 2]]) / (T_ * cycles)
            ang = np.arctan2(tr[0], tr[2]) - hd[p:q].mean() - way; ang = abs(np.arctan2(np.sin(ang), np.cos(ang)))
            seg = c.cut(p, q + 1).yaw(-np.arctan2(tr[0], tr[2])); F = feat(seg)
            cost = np.abs(F[0] - F[-1]).sum() + 3 * abs(hd[q] - hd[p]) + 2 * ang + 2 * max(0, top - v) / max(top, .1)
            if cost < best: best, a, b = cost, p, q
        if a is None: raise ValueError('no cycle in ' + CUR[0])
    seg = c.cut(a, b + 1); tr = seg.root[-1] - seg.root[0]
    seg = seg.yaw(way - np.arctan2(tr[0], tr[2])); tr = (seg.root[-1] - seg.root[0]) * [1, 0, 1]
    u = np.linspace(0, 1, len(seg))[:, None]
    r = seg.root - seg.root[0] * [1, 0, 1] - u * tr; r = r - r.mean(0) * [1, 0, 1]
    seg = close_loop(refit(seg, root=r))
    return seg, np.linalg.norm(tr) / seg.dur


def align(c, way=0.):
    """Start every cycle where the left foot leads furthest along the way."""
    n = len(c) - 1; d = np.array([np.sin(way), 0, np.cos(way)])
    i = int(np.argmax(((c.P['footL'] - c.root) @ d)[:n]))
    idx = np.r_[(np.arange(n) + i) % n, i]
    return c.map(lambda v: v[idx])


def stride(c, k=1., wide=0., lift=1., way=0.):
    """Lengthen strides, set feet apart, scale how high they lift."""
    d = np.array([np.sin(way), 0, np.cos(way)])
    for s, g in (('L', 1), ('R', -1)):
        f = c.P['foot' + s].copy(); m = f.mean(0); al = (f - m) @ d
        f += np.outer(al * (k - 1), d); f[:, 0] += g * wide
        lo = f[:, 1].min(); f[:, 1] = lo + (f[:, 1] - lo) * lift
        c = ik(c, 'leg' + s, f)
    return c


def bounce(c, k):
    """Scale the rise and fall of the hips, feet kept."""
    L, R = c.P['footL'].copy(), c.P['footR'].copy(); r = c.root.copy(); m = r.mean(0)
    r = m + (r - m) * [k, k, 1]
    return ik(ik(refit(c, root=r), 'legL', L), 'legR', R)


def square(c, k=1.):
    """Face the body along +Z on average."""
    return c.yaw(-heading(c).mean() * k)


def roll(c, amp_=.03, tilt_=.04, twist_=0.):
    """Add the side-to-side carry of weight over each planted foot."""
    n = len(c) - 1; ph = np.arange(n + 1) / n * 2 * np.pi; w = np.sin(ph)   # left foot planted in the first half
    L, R = c.P['footL'].copy(), c.P['footR'].copy()
    c = refit(c, root=c.root + np.outer(w * amp_, [1, 0, 0]))
    c = tilt(c, 0, 0, w * tilt_); c = spine(c, 0, np.cos(ph) * twist_, -w * tilt_ * 1.3)
    return ik(ik(c, 'legL', L), 'legR', R)


def apart(c, most=.08, least=.05):
    """Keep each foot on its own side."""
    m = (c.P['footL'][:, 0].mean() - c.P['footR'][:, 0].mean()) / 2
    return stride(c, wide=np.clip(m, least, max(least, m)) - m)


def tread(c, v, way=0.):
    """Hold each planted foot to the ground's own speed."""
    n = len(c) - 1; d = np.array([np.sin(way), 0, np.cos(way)]); side = np.array([d[2], 0, -d[0]])
    for s in 'LR':
        f = c.P['foot' + s][:n].copy(); al = f @ d; vel = (np.roll(al, -1) - np.roll(al, 1)) * c.fps / 2
        on = (f[:, 1] < f[:, 1].min() + .05) & (vel < -v * .4)
        if on.sum() < 3 or on.all(): continue
        i0 = next(i for i in range(n) if on[i] and not on[i - 1]); idx = []
        i = i0
        while on[i % n] and len(idx) < n: idx.append(i % n); i += 1
        idx = np.array(idx); t = (np.arange(len(idx)) - (len(idx) - 1) / 2) / c.fps
        want = al[idx].mean() - v * t; lat = (f[idx] @ side).mean()
        off = np.zeros((n, 3)); off[idx] = np.outer(want - al[idx], d) + np.outer(lat - f[idx] @ side, side)
        off[idx, 1] = (f[idx, 1].min() - f[idx, 1]) * .7
        w = np.zeros(n); w[idx] = 1
        sm_ = gaussian_filter1d(w, 1.5, mode='wrap'); o2 = gaussian_filter1d(off, 1.5, axis=0, mode='wrap') / np.maximum(sm_, .05)[:, None]
        o2 = np.where(on[:, None] & (w[:, None] > 0), off, o2 * np.minimum(1, sm_ * 2)[:, None])
        o2 = np.clip(o2, -.15, .15)
        c = ik(c, 'leg' + s, c.P['foot' + s] + np.r_[o2, o2[:1]])
    return c


def gait(name, src, way=0., k=1., wide=0., lift=1., bob=1., arms=1., trunk=1., lean=None, bow=None, g=None, post_fn=None, sink=0., pace=1., fps=30, cycles=1, lo=.45, hi=2.6, over=None, floor=True, face_=1., gap=.06, grip_=True):
    """k lengthens the stride, pace quickens it. over: (other source, share) lends its upper body."""
    if not wanted(name): return
    CUR[0] = name
    def one(s):
        c, v = cut_cycle(take(s), way, lo, hi, cycles); return square(align(c, way), face_), v
    c, v = one(src)
    if over:
        o, w = over; o, _ = one(o); o = o.at(np.linspace(0, len(o) - 1, len(c)), c.fps)
        c = blend(c, o, {b: w for b in UPPER}, root=False)
    if floor: c = ground(c)
    if way == 0 and gap: c = apart(c, least=gap)
    if arms != 1: c = amp(c, arms, ARMS)
    if trunk != 1: c = amp(c, trunk, TRUNK)
    if lean is not None: c = spine(c, lean - pitch(c).mean())
    if bob != 1: c = bounce(c, bob)
    if sink: c = sinkby(c, sink)
    if k != 1 or wide or lift != 1: c = stride(c, k, wide, lift, way); v *= k
    if post_fn: c = post_fn(c)
    if grip_: c = tread(c, v, way)
    c = level(c, .3) if bow is None else look(c, bow - pitch(c, 'head').mean())
    if g is not None: c = grip(c, g, g)
    c = close_loop(c)
    n = max(8, int(round(c.dur / pace * fps)))
    c = c.at(np.linspace(0, len(c) - 1, n + 1), n / (c.dur / pace))
    put(name, c, loop=True, fps=c.fps, v=round(float(v * pace), 3))
    return c


def beat(c, off=0.):
    n = len(c) - 1; return np.sin(np.arange(n + 1) / n * 2 * np.pi + off)


def paws(c, off, swing=.06, w=.9, f=(0, -.8, .6), n=(0, -.6, -.8), pole=(.8, -.6, -.3)):
    """Hold both hands up in front, bobbing against the steps."""
    for s, g in (('L', 1), ('R', -1)):
        o = np.array(off, float) * [g, 1, 1] + np.outer(beat(c) * swing * g, [0, 1, -.6])
        c = ik(c, 'arm' + s, c.P['arm' + s] + o, w, pole=[pole[0] * g, pole[1], pole[2]])
    return palms(c, f, n, w)


def toes(c, a=.6):
    """Stand up on the toes."""
    L, R = c.P['footL'].copy(), c.P['footR'].copy(); up = np.array([0, .16 * np.sin(a), 0])
    c = refit(c, root=c.root + up * .9)
    for s, f in (('L', L), ('R', R)):
        c = ik(c, 'leg' + s, f + up); W = dict(c.W)
        W['foot' + s] = rx(a) @ W['foot' + s]; W['toe' + s] = rx(a * .3) @ W['toe' + s]; c = refit(c, W)
    return c


def highstep(c, k=.15):
    """Lift each swinging knee higher."""
    for s in 'LR':
        f = c.P['foot' + s].copy(); v = np.gradient(f[:, 2]); w = gaussian_filter1d((v > 0).astype(float), 2.5, mode='wrap')
        f[:, 1] += k * w ** 2; c = ik(c, 'leg' + s, f)
    return c
