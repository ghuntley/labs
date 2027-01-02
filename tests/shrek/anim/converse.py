"""Fitting conversational motion. Used by acts_talk.py."""
from perform import *
from scipy.signal import find_peaks

G = {'L': np.array([1., 1, 1]), 'R': np.array([-1., 1, 1])}
PALM = {'up': ([.2, .1, 1], [0, 1, .1]), 'down': ([.1, 0, 1], [0, -1, 0]), 'in': ([0, .2, 1], [-1, 0, 0]), 'stop': ([.1, 1, .2], [0, -.1, 1]),
        'chest': ([-1, .3, 0], [0, 0, -1]), 'open': ([.6, .5, .6], [-.2, .5, .8]), 'fist': ([0, 1, .3], [-1, 0, 0])}


def attend(c, most=.3, nod=.22):
    """Keep a speaker's attention on the listener."""
    W = dict(c.W); f = W['head'] @ [0, 0, 1.]; y = np.arctan2(f[:, 0], f[:, 2])
    fix = most * np.tanh((y - np.median(y)) / most) - y
    W['neck'] = ry(fix * .5) @ W['neck']; W['head'] = ry(fix) @ W['head']
    f = W['head'] @ [0, 0, 1.]; p = np.arcsin(np.clip(f[:, 1], -1, 1)); ax = norm(np.stack([f[:, 2], 0 * p, -f[:, 0]], 1))
    lift = (p - nod * np.tanh((p - np.median(p) * .6) / nod))[:, None] * ax
    W['neck'] = rv(lift * .5) @ W['neck']; W['head'] = rv(lift) @ W['head']
    return refit(c, W)


def within(c, most=.15, bones=HEAD, ref=0):
    """Softly limit how far bones turn away from a reference (a frame, or the mean)."""
    L = local(c)
    for b in bones:
        M = mean_rot(L[b]) if ref is None else L[b][ref]
        v = vec(M @ T(L[b])); n = np.linalg.norm(v, axis=1, keepdims=True)
        L[b] = rv(v * (most * np.tanh(n / most)) / np.maximum(n, 1e-9)) @ M
    return refit(c, world(L))


def strokes(c, hands='LR'):
    """Moments a gesturing hand lands: the end of each quick movement."""
    v = sum(gaussian_filter1d(speed(c, 'hand' + s), 2) for s in hands)
    pk, pr = find_peaks(v, distance=int(c.fps * .6), prominence=.25 * v.std() + .05)
    out = []
    for i in pk:
        j = i
        while j < len(v) - 1 and v[j] > v[i] * .5 and j - i < 10: j += 1
        out.append((float(v[i]), round(j / c.fps, 2)))
    return out


def talk(name, src, sec=10, k=1., kt=1., lean=0., fps=12, post_fn=None, g=None):
    """A stretch of someone talking, with its strongest strokes listed in `s`."""
    if not wanted(name): return
    CUR[0] = name
    c = prep(src, f=None, keep=.4, most=.25)
    n = int(sec * c.fps)
    if len(c) > n + 5:
        e = uniform_filter1d(speed(c, 'handL') + speed(c, 'handR'), n); i = int(np.clip(np.argmax(e) - n // 2, 0, len(c) - n)); c = place(face(c.cut(i, i + n), None), None)
    # Frantic takes are calmed and timid ones encouraged.
    v = (speed(c, 'handL') + speed(c, 'handR')).mean() / 2
    k = k * float(np.clip((.4 / max(v, .05)) ** .5, .7, 1.4))
    if abs(k - 1) > .03: c = amp(c, k, ARMS)
    if kt != 1: c = amp(c, kt, TRUNK + HEAD)
    p = pitch(c).mean(); c = spine(c, lean - max(0, p - .12) * .7 - min(0, p + .05) * .7)
    c = within(within(attend(c), .12, HEAD, None), .08, TRUNK, None)
    c = refit(c, {b: smoothq(v, 1.2) if b in ARMS else v for b, v in c.W.items()})
    if g is not None: c = grip(c, g, g)
    if post_fn: c = post_fn(c)
    c = c.rate(fps).loop(fps)
    s = sorted(t for _, t in sorted(strokes(c), reverse=True)[:8])
    put(name, c, loop=True, fps=fps, s=s)


def lap(c, low=-.3, front=.22):
    """Keep a seated speaker's hands above the lap."""
    for s in 'LR':
        r = c.P['hand' + s] - c.P['arm' + s]; t = r.copy()
        t[:, 1] = low + np.logaddexp(0, (r[:, 1] - low) * 12) / 12; t[:, 2] = front + np.logaddexp(0, (r[:, 2] - front) * 12) / 12
        c = ik(c, 'arm' + s, c.P['arm' + s] + t, 1, pole=np.array([.5, -1, -.3]) * G[s])
    return c


def lift(s='R'):
    """How far a hand has come up and out from hanging."""
    return lambda c: (lambda r: r[:, 1] + .55 + .6 * r[:, 2] + .4 * np.abs(r[:, 0]))(rel(c, 'hand' + s, 'arm' + s))


def say(name, src, hands='R', sig=None, at=None, to=None, frm=None, w=.6, palm=None, pw=.7, g=.2, k=1., kt=1., lean=0., post_fn=None, hold=1.0, dur=1.8, pole=(.6, -1, -.3), beats=0):
    """One conversational gesture whose stroke lands 30% of the way in.
    to/frm: optional guide for the wrist at the stroke and before it, in arm lengths from the shoulder (x outward)."""
    if not wanted(name): return
    CUR[0] = name
    c = prep(src, one=hands == 'R', keep=.4, most=.2)
    v = gaussian_filter1d(np.asarray((sig or (lift() if hands == 'R' else both(lift)))(c), float), 2)
    if isinstance(at, str):   # '#2': the third strongest stroke of a long take
        S_ = sorted(((q, t) for q, t in strokes(c, hands) if .6 < t < c.dur - 1.8), reverse=True); pick = []
        for q, t in S_:
            if all(abs(t - x) > 2 for x in pick): pick.append(t)
        at = pick[int(at[1:]) % len(pick)]
    if at is None:
        p = int(np.argmax(v)); base = v[:max(1, p)].min() if p else v[0]
        i = p
        while i > 0 and v[i] > base + (v[p] - base) * .8: i -= 1
        at = max(.2, i / c.fps)
    h = dur * .3
    o = warp(c, [(0, max(0, at - .5)), (h, at), (dur * .75, min(c.dur - .1, at + hold)), (dur, min(c.dur, at + hold + .6))])
    o = place(o, 0, 1)
    if k != 1: o = amp(o, k, ARMS, ref=0)
    if kt != 1: o = amp(o, kt, TRUNK + HEAD, ref=0)
    o = within(within(within(attend(o, .25, .2), .1), .07, TRUNK), .08, ['hips'])
    e = ramp(o, 0, h) * (1 - ramp(o, dur * .72, dur))
    if lean: o = spine(o, lean * e)
    if to is not None:
        T_ = np.array(to, float); F_ = np.array(frm if frm is not None else T_ * [.8, 1, .6] - [0, .25, 0], float)
        path = keys(o, (0, F_), (h * .6, F_), (h * 1.1, T_), (dur, T_))
        if beats: path = path + np.outer(np.maximum(0, np.sin((np.arange(len(o)) / 30 - h) * 6.283 * 2.2)) * e, [0, -beats, .02])
        for s in hands: o = ik(o, 'arm' + s, o.P['arm' + s] + path * G[s] * .55, e * w, keep=False, pole=np.array(pole) * G[s])
    if palm:
        f, n = PALM[palm] if isinstance(palm, str) else palm
        o = palms(o, f, n, e * pw, hands)
    if g is not None:
        for s in hands: o = grip(o, **{s: g})
    if post_fn: o = post_fn(o, e)
    put(name, o, h, fps=20)


def hear(name, src, k=1.3, dur=1.4, sec=1.8, post_fn=None, sig=None):
    """A listener's small response, added over whatever they are doing."""
    if not wanted(name): return
    CUR[0] = name
    c = prep(src, keep=.3, most=.1)
    v = sig(c) if sig else np.linalg.norm(np.gradient(vec(c.W['head'] @ c.W['head'][0].T), axis=0), axis=1) * c.fps
    n = min(len(c) - 1, int(sec * c.fps)); e = uniform_filter1d(v, n); i = int(np.clip(np.argmax(e) - n // 2, 0, len(c) - 1 - n))
    o = within(within(amp(fit(c.cut(i, i + n + 1), dur), k, TRUNK + HEAD, ref=0), .1), .05, TRUNK)
    if post_fn: o = post_fn(o, envl(o, .3, .5))
    put(name, blend(still(o, 0), o, envl(o, .15, .4)), fps=20)
