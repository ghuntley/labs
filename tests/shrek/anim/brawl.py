"""Fitting strikes, reactions and falls. Used by acts_fight.py and acts_hurt.py."""
from perform import *
from scipy.interpolate import PchipInterpolator

SIDE = {'L': np.array([1., 1, 1]), 'R': np.array([-1., 1, 1])}
other = lambda s: 'L' if s == 'R' else 'R'


def striker(c, kind=None):
    """The limb that strikes: a raised foot, or else the fastest hand."""
    f = max(('footL', 'footR'), key=lambda b: c.P[b][:, 1].max())
    if kind == 'foot' or (not kind and c.P[f][:, 1].max() > .45): return f
    return max(('handL', 'handR'), key=lambda b: speed(c, b).max())


def contact(c, limb):
    """Seconds at which a limb lands its blow: furthest out just after moving fastest."""
    r = rel(c, limb, 'chest2' if limb[0] == 'h' else 'hips'); v = gaussian_filter1d(speed(c, limb), 1)
    i = int(np.argmax(v)); out = np.linalg.norm(r[:, [0, 2]], axis=1) + (.5 * r[:, 1] if limb[0] == 'f' else 0)
    j = min(len(c) - 1, i + int(.3 * c.fps)); return (i + int(np.argmax(out[i:j + 1]))) / c.fps


def toward(c, limb, t, k=1.):
    """Turn so that the limb points along +Z at t."""
    i = min(len(c) - 1, int(round(t * c.fps))); r = (rel(c, limb) if limb in c.P else (rel(c, 'handL') + rel(c, 'handR')) / 2)[i]
    return c.yaw(-np.arctan2(r[0], r[2]) * k)


def curve(c, pts, dur=None, fps=30):
    """Retime smoothly through [(out_t, src_t), ...]."""
    o, s = np.array(pts, float).T; dur = dur or o[-1]; n = max(2, int(round(dur * fps)) + 1)
    return c.at(np.clip(PchipInterpolator(o, s)(np.linspace(0, dur, n)), 0, c.dur) * c.fps, (n - 1) / dur)


def known(src):
    if not isinstance(src, str) or ':' not in src or '@' in src: return None
    n = src.lstrip('~')
    if n.startswith('ff:'): return load(n).hit
    if n.startswith('pm:'): h = catalog()[n[3:]]['hit_seconds']; return float(h) if h else None


def blow(name, src, limb=None, at=None, pre=None, post=None, aim=1., dwell=.05, g=1., keep=.6, most=.4, like=None, dur=None, hit=None,
         k=1., kt=1., post_fn=None, sig=None, pace=1.6, **meta):
    """Fit a strike: contact lands on the hit time and lingers there a moment. The striking limb is recorded as `k`."""
    if not wanted(name): return
    CUR[0] = name
    d, h = (dur, hit) if dur else timing(name, like)
    if hit is not None: h = hit
    c = take(src) if isinstance(src, str) else src
    limb = limb or striker(c); one = 'handR' if limb == 'both' else limb
    if at is None: at = peak(c, gaussian_filter1d(sig(c), 1)) if sig else known(src) or contact(c, one)
    if aim: c = toward(c, limb, at, aim)
    A = pre if pre is not None else min(at, h * pace); B = post if post is not None else min(c.dur - at, (d - h) * pace)
    a, b = max(0, at - A), min(c.dur, at + B); at = min(max(at, a + .04), b - .1)
    c = place(c, int(a * c.fps), keep, most)
    o = curve(c, [(0, a), (h, at), (h + dwell, at + dwell * .35), (d, b)], d)
    if k != 1: o = amp(o, k, ARMS, ref=0)
    if kt != 1: o = amp(o, kt, TRUNK, ref=0)
    if g is not None: o = grip(o, g, g)
    if post_fn: o = post_fn(o, h)
    return put(name, o, h, k=limb, **meta)


def drive(c, h, a=.55, b=.2, end=.1, wind=1.):
    """-1 wound up, 1 at contact, easing back."""
    return keys(c, (0, -.3 * wind), (h * a, -wind), (h, 1), (min(c.dur * .93, h + b), .85), (c.dur, end))


def path(c, h, start, wind, hit, thru=None, a=.55, b=.15, bow=None):
    """A limb's course through a blow. `bow` bulges the way from wind-up to contact."""
    thru = thru or hit; S_, W_, H_ = (np.array(x, float) for x in (start, wind, hit))
    mid = [(h * (a + 1) / 2, (W_ + H_) / 2 + bow)] if bow is not None else []
    return keys(c, (0, S_ + (W_ - S_) * .3), (h * a, W_), *mid, (h, H_), (min(c.dur * .93, h + b), thru), (c.dur, S_))


def watch(c, k=.8, most=1.1, drop=0.):
    """Keep the eyes on the opponent ahead."""
    W = dict(c.W); f = W['head'] @ [0, 0, 1.]; y = np.clip(np.arctan2(f[:, 0], f[:, 2]), -most, most) * k
    W['neck'] = ry(-y * .45) @ W['neck']; W['head'] = ry(-y) @ W['head']
    f = W['head'] @ [0, 0, 1.]; p = (np.arcsin(np.clip(f[:, 1], -1, 1)) + drop) * k; ax = norm(np.stack([f[:, 2], 0 * p, -f[:, 0]], 1))
    W['head'] = rv(ax * p[:, None]) @ W['head']; W['neck'] = rv(ax * p[:, None] * .45) @ W['neck']
    return refit(c, W)


def square(c, k=.5, f=0):
    """Turn a side-on stance partway to the front."""
    return c.yaw(-heading(c)[f] * k)


def step_in(c, h, dz=.2, dy=-.08, a=None, b=.35, lead=None):
    """Throw the body's weight into a blow: the leading foot steps, the other stays."""
    a = a or h; w = around(c, h + .03, a, min(b, c.dur - h)); lead = lead or ('L' if c.P['footL'][0, 2] > c.P['footR'][0, 2] else 'R')
    F = {s: c.P['foot' + s].copy() for s in 'LR'}
    c = refit(c, root=c.root + w[:, None] * [0, dy, dz])
    for s in 'LR':
        t = F[s] + (np.outer(w, [0, 0, dz * 1.1]) + np.outer(np.sin(w * 3.14), [0, .06, 0]) if s == lead else 0)
        c = ik(c, 'leg' + s, t)
    return c


def wield(c, s, b, k, w=1.):
    """Aim a held prop: its length along b, its edge toward k."""
    n = len(c); B = norm(np.broadcast_to(b, (n, 3))); K = np.broadcast_to(k, (n, 3)); K = norm(K - B * (K * B).sum(1, keepdims=True))
    F = K * .966 + B * .26; Z = B * .966 - K * .26
    return palm(c, s, F, np.cross(F, Z) * SIDE[s][0], w)


def arc(c, s, off, w=1., pole=(.7, -1, -.3)):
    """Guide a wrist along offsets from its shoulder in arm lengths (x outward), in the ground frame."""
    g = SIDE[s]; return ik(c, 'arm' + s, c.P['arm' + s] + np.asarray(off, float) * g * .55, w, keep=False, pole=np.asarray(pole, float) * g)


def arcs(c, off, w=1., pole=(.7, -1, -.3)): return arc(arc(c, 'L', off, w, pole), 'R', off, w, pole)


def fist(c, s, n=(-.3, -1, 0), w=1.):
    """A straight wrist, palm facing n (x outward)."""
    return palm(c, s, c.P['hand' + s] - c.P['fore' + s], np.asarray(n, float) * SIDE[s], w)


def twistby(c, y=0, p=0, hips=.4):
    """Turn the trunk, sharing it with the hips while the feet stay."""
    y = np.broadcast_to(y, len(c)); p = np.broadcast_to(p, len(c)); F = [c.P['foot' + s].copy() for s in 'LR']
    c = spine(tilt(c, p * .3, y * hips), p * .7, y * (1 - hips))
    return ik(ik(c, 'legL', F[0]), 'legR', F[1])



def lower(c, dy, wide=0.):
    """Sink into a wider stance."""
    F = {s: c.P['foot' + s] + [SIDE[s][0] * wide, 0, 0] for s in 'LR'}
    c = refit(c, root=c.root - [0, dy, 0])
    return ik(ik(c, 'legL', F['L']), 'legR', F['R'])


def settle_feet(c):
    """Keep ankles above the floor."""
    for s in 'LR':
        f = c.P['foot' + s]
        if f[:, 1].min() < .085: c = ik(c, 'leg' + s, np.stack([f[:, 0], np.maximum(f[:, 1], .09), f[:, 2]], 1))
    return c


def footing(c, wide=.08, stride=.18, low=.08, k=.5, feet=.4, lead='L'):
    """Carry a take's movement over onto a square fighting stance: `k` of its trunk motion, `feet` of its footwork."""
    n = len(c); L = local(c); O = {}
    for b in BONES:
        if b == 'hips': O[b] = rv(vec(L[b] @ mean_rot(L[b]).T) * k)
        elif b in TRUNK + HEAD: O[b] = rv(vec(L[b] @ mean_rot(L[b]).T) * k)
        else: O[b] = np.tile(np.eye(3), (n, 1, 1))
    m = c.root - c.root.mean(0)
    o = make(world(O), np.array([0, 1 - low, 0]) + m * [.5, .6, .5], c.fps, c.grip)
    for s in 'LR':
        g = SIDE[s][0]; f = c.P['foot' + s]; d = (f - f.mean(0)) * feet
        t = np.array([g * (.1 + wide), .095, stride if s == lead else -stride]) + d; t[:, 1] = np.maximum(t[:, 1], .095)
        o = ik(o, 'leg' + s, t, pole=[g * .25, 0, 1])
    return flatfeet(o, .2)


def departure(c):
    """How far the trunk and head have moved from the first frame."""
    return gaussian_filter1d(np.linalg.norm(vec(c.W['head'] @ c.W['head'][0].T), axis=1) * .5 + np.linalg.norm(vec(c.W['chest2'] @ c.W['chest2'][0].T), axis=1), 1.5)


def react(name, src, at=.22, k=.8, ka=.8, span=1.1, keep=.4, most=.25, like=None, g=.5, post_fn=None, sig=departure, within=1.2, lim=.3, **meta):
    """Fit a reaction: the blow tells at once, peaks `at` of the way through, and ebbs."""
    if not wanted(name): return
    CUR[0] = name; d, _ = timing(name, like)
    c = face(take(src)); e = energy(c); i0 = max(0, int(np.argmax(e > e.max() * .25)) - 3); c = c.cut(i0)
    v = sig(c); p = int(np.argmax(v[:int(within * c.fps)])) / c.fps; p = max(p, .1)
    c = place(c, 0, keep, most); t = d * at
    o = curve(c, [(0, 0), (t, p), (d, min(c.dur, p + span))])
    o = amp(o, k, ['hips'] + TRUNK + HEAD, ref=0); o = amp(o, ka, ARMS, ref=0)
    o = tame(tame(o, .45), lim, TRUNK)
    o = blend(still(o, 0), o, 1 - ramp(o, d * .55, d))
    o = grip(o, g, g)
    if post_fn: o = post_fn(o, t)
    return put(name, settle_feet(o), **meta)


def lying(c, f=-1):
    """Which way up a body lies: 'back' or 'front'."""
    return 'back' if (c.W['chest2'][f] @ [0, 0, 1.])[1] > 0 else 'front'


def align(c, f=-1, k=1.):
    """Turn so a lying body has its head behind the hips (on its back) or ahead (face down)."""
    r = (c.P['head'] - c.P['hips'])[f]; a = np.arctan2(r[0], r[2]) - (np.pi if lying(c, f) == 'back' else 0)
    return c.yaw(-np.angle(np.exp(1j * a)) * k)


def rest_on(c, y=.13):
    """Set a lying body on the floor."""
    r = c.root.copy(); w = np.clip((.6 - r[:, 1]) / .35, 0, 1); r[:, 1] += (y - r[-1 if r[-1, 1] < r[0, 1] else 0, 1]) * w
    return refit(c, root=r)


def above(c, y=.05):
    """Keep hands and feet out of the floor."""
    for s in 'LR':
        for limb, b, lo in (('arm', 'hand', y), ('leg', 'foot', .08)):
            p = c.P[b + s]
            if p[:, 1].min() < lo: c = ik(c, limb + s, np.stack([p[:, 0], np.maximum(p[:, 1], lo), p[:, 2]], 1))
    return c


def fall(name, src, thud=.5, lead=.35, tail=.9, keep=.35, most=.5, like=None, post_fn=None, turn=1., g=.2, start=None, land=None, tip=None, **meta):
    """Fit a fall: the body hits the floor `thud` of the way through and comes to rest."""
    if not wanted(name): return
    CUR[0] = name; d, _ = timing(name, like)
    c = take(src); y = c.root[:, 1]; lo = y[-10:].mean()
    i = int(np.argmax(y < lo + .12)) if land is None else int(land * c.fps)
    j = i
    while j > 0 and y[j] < y[:i + 1].max() - .12 and y[j] < .85: j -= 1
    a = start if start is not None else max(0, j / c.fps - lead); t = i / c.fps
    c = align(c, -1, turn); c = place(c, int(a * c.fps), keep, most)
    m = [(d * thud * tip, a + (t - a) * .6)] if tip else []
    o = curve(c, [(0, a), *m, (d * thud, t), (d, min(c.dur, t + tail))])
    o = rest_on(grip(o, g, g))
    if post_fn: o = post_fn(o, d * thud)
    o = above(o)
    return put(name, o, lie=lying(o), **meta)


def getup(name, src, keep=.5, most=.4, like='get_up', post_fn=None, **meta):
    if not wanted(name): return
    CUR[0] = name; d, _ = timing(name, like)
    c = take(src); y = c.root[:, 1]; e = energy(c)
    a = max(0, int(np.argmax(e > e.max() * .15)) - 3); b = int(np.argmax(y > y.max() - .04)); b = min(len(c) - 1, b + 8)
    c = c.cut(a, b + 1); g = lying(c, 0)
    # Start lying as falls end, and finish facing forward over the origin.
    r = (c.P['head'] - c.P['hips'])[0]; a0 = -np.angle(np.exp(1j * (np.arctan2(r[0], r[2]) - (np.pi if g == 'back' else 0))))
    a1 = -heading(c)[-1]; a1 = a0 + np.angle(np.exp(1j * (a1 - a0)))
    o = fit(rest_on(c), d); w = ramp(o, d * .3, d * .9); R_ = ry(a0 + (a1 - a0) * w)
    o = refit(o, {q: R_ @ v for q, v in o.W.items()}, np.einsum('fij,fj->fi', R_, o.root))
    r = o.root.copy(); r[:, [0, 2]] -= r[0, [0, 2]]; r[:, [0, 2]] = most * np.tanh(r[:, [0, 2]] * keep / most); r[:, [0, 2]] -= r[-1, [0, 2]] * w[:, None]
    o = refit(o, root=r)
    if post_fn: o = post_fn(o)
    return put(name, above(o), lie=g, **meta)
