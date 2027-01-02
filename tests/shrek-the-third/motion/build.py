"""Builds games/shrek-the-third/assets/motion/clips.bin from freely licensed motion capture.

  python3 tests/shrek-the-third/motion/fetch.py            # download sources into $MOCAP (/tmp/mocap)
  blender -b --python tests/shrek-the-third/motion/sample.py -- /tmp/mocap
  python3 tests/shrek-the-third/motion/build.py [--only regex] [--out file]
"""
import json, os, re, sys, traceback
import numpy as np
from scipy.ndimage import gaussian_filter1d, uniform_filter1d
from scipy.signal import find_peaks
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from library import src, USED
from prep import *
from pack import save
from sources import REPO

OUT, JOBS, SRCS = {}, [], {}
ONLY = re.compile(sys.argv[sys.argv.index('--only') + 1]) if '--only' in sys.argv else None


def job(name):
    def deco(fn): JOBS.append((name, fn)); return fn
    return deco


def reg(name, fn, *a, **k): JOBS.append((name, lambda: fn(name, *a, **k)))


def put(name, X, dur, **m):
    OUT[name] = (np.asarray(X, float), {'d': round(float(dur), 4), **m})


def get(key, t0=None, t1=None, mirror=False):
    c = src(key) if isinstance(key, str) else key
    if t0 is not None or t1 is not None: c = c.sec(t0 or 0, t1)
    return c.mirror() if mirror else c


def push(X, amp=1.0, arms=None, torso=None, head=None, hips=None):
    """Exaggerate motion about its mean."""
    for idx, k in ((ARM_CH, arms), (TORSO_CH, torso), (HEAD_CH, head), (HIP_CH, hips)):
        k = amp if k is None else k
        if k != 1.0: amplify(X, idx, k)
    for s in 'LR':
        ii = [I['a' + a + s] for a in 'xyz']; v = X[:, ii]; n = np.linalg.norm(v, axis=1, keepdims=True)
        X[:, ii] = v * np.minimum(1, 1.0 / np.maximum(n, 1e-6))
    return X


def add(X, **kw):
    for k, v in kw.items():
        for i in group(k): X[:, i] += v
    return X


def conv(c, key, **kw):
    if isinstance(key, str) and key.startswith('c:'): kw.setdefault('wrist', 0.0); kw.setdefault('twist', 0.0); kw.setdefault('shrug', 0.5)
    if isinstance(key, str) and key.startswith(('a:', 's:')): kw.setdefault('wrist', 0.6)
    return convert(c, **kw)


def pin(X, thr=0.06):
    """Feet that barely move stay planted."""
    for s in 'LR':
        ii = [I['fx' + s], I['fz' + s]]
        if np.ptp(X[:, ii], axis=0).max() < thr:
            X[:, ii] = np.median(X[:, ii], 0); X[:, I['fw' + s]] = np.median(X[:, I['fw' + s]])
            if X[:, I['fy' + s]].max() < 0.05: X[:, I['fy' + s]] = 0; X[:, I['fp' + s]] = np.median(X[:, I['fp' + s]])
    return X


def ground(X):
    """Remove capture jitter near the floor."""
    for s in 'LR':
        y = X[:, I['fy' + s]]; X[:, I['fy' + s]] = np.maximum(0, y - 0.012) * sm(0.0, 0.04, y)
    return X


def loop(name, key, t0=None, t1=None, sec=8, fps=12, calm=False, keep=0.5, look=0.35, amp=1.0, skip=None, rank=0, turn=None, drift=0.0, facing='hips',
         search=True, pad=None, mirror=False, post=None, meta=None, at='mean', still=True, lim=None, **kw):
    c = get(key, t0, t1, mirror)
    exact = isinstance(key, str) and key.startswith('u:') and t0 is None
    pad = pad if pad is not None else min(1.0, sec * 0.2)
    if not exact:
        sk = skip if skip is not None else (1.5 if isinstance(key, str) and key.startswith('rb:') and t0 is None and c.dur > sec + 3 else 0)
        c = window(c, (sec * 1.15 if rank else sec * (1.8 if search else 1)) + pad, calm, sk, rank)
    c = face(c, bone=facing) if facing else c
    if turn: c = steady(c, turn)
    c = centre(c, at, keep, drift)
    if not exact and search and c.dur > sec * 1.1: c = best_loop(c, sec * 0.75, sec * 1.15, pad)
    if look: c = attend(c, look)
    fl = kw.pop('floor', None)
    c = c.rate(fps)
    X = conv(c, key, floor=fl, **kw)
    push(X, **(amp if isinstance(amp, dict) else {'amp': amp}))
    if post: post(X)
    if not exact:
        k = max(2, int(pad * fps)); X = loopfix(X, k)
        if lim: X = tame(X, **lim)
        if still: pin(X)
    else:
        X = X - (X[-1] - X[0]) * np.linspace(0, 1, len(X))[:, None]
        if lim: X = tame(X, **lim)
    ground(X)
    put(name, X, (len(X) - 1) / c.fps, l=1, **(meta or {}))


def once(name, key, t0=None, t1=None, fps=24, keep=0.4, at=0, facing=0, look=None, amp=1.0, mirror=False, post=None, meta=None, cut=False, dur=None, warp=None, turn=None, lim=None, **kw):
    c = get(key, t0, t1, mirror)
    if cut: c = trim(c)
    if facing is not None: c = face(c, facing if isinstance(facing, int) else None)
    if turn: c = steady(c, turn)
    c = centre(c, at, keep)
    if look: c = attend(c, look)
    if warp: c = c.warp(warp, fps)
    elif dur: c = c.warp([(0, 0), (dur, c.dur)], fps)
    else: c = c.rate(fps)
    X = conv(c, key, **kw)
    push(X, **(amp if isinstance(amp, dict) else {'amp': amp}))
    if post: post(X)
    if lim: X = tame(X, **{'ref': 0, **lim})
    if not kw.get('free'): ground(X)
    put(name, X, c.dur, **(meta or {}))


def walk(name, key, t0=None, t1=None, lo=0.55, hi=2.2, amp=None, direction=0.0, sym=False, post=None, pick=None, mirror=False, duty=None, meta=None, lim=None, **kw):
    c = get(key, t0, t1, mirror)
    kw.setdefault('head', 0.0)
    if isinstance(key, str) and key.startswith('c:'): kw.setdefault('wrist', 0.0); kw.setdefault('twist', 0.0); kw.setdefault('shrug', 0.5)
    if isinstance(key, str) and key.startswith(('a:', 's:')): kw.setdefault('wrist', 0.5)
    if key.startswith('rb:'): X, m = gait(c, **kw)
    elif key.startswith('u:'): X, m = gait(c, inplace=True, **kw)
    else:
        cc, n = straight(c, lo, hi, direction, pick); X, m = gait(cc, n, direction=direction, **kw)
    if sym or abs(m['r'] - 0.5) < 0.08 and not key.startswith('c:'):
        if sym: X = symmetrize(X)
        m['r'] = 0.5
    if duty: m['u'] = duty
    elif m['v'] > 2.6 or 'run' in name or key.endswith(('_FR', '_BR', '_SR')): m['u'] = min(m['u'], 0.34 if m['v'] > 5 else 0.38)
    push(X, **(amp or {'arms': 1.15, 'torso': 1.15, 'head': 1.0, 'hips': 1.1}))
    if post: post(X)
    if lim: X = tame(X, legs=False, **lim)
    X = lock(X, m, direction)
    # where each foot lands, for the runtime stride scaler
    for s in 'LR':
        i = 0 if s == 'L' else int(round(m['r'] * (len(X) - 1))) % (len(X) - 1)
        m['f' + s] = [round(float(X[i, I['fx' + s]]), 3), round(float(X[i, I['fz' + s]]), 3)]
    if direction: m['dir'] = round(direction, 3)
    OUT[name] = (X, {**m, **(meta or {})})


def strike(name, key, limb, pre=0.3, post_=0.5, at=None, t0=None, t1=None, then=None, up=False, aim=True, keep=0.25, mirror=False, grip=1.0, nth=0, amp=None, post=None, fps=40, yaw=0.0, lim=None, **kw):
    c = get(key)
    if then: c = c.then(src(then))
    c = get(c, t0, t1, mirror)
    if mirror and limb and limb[-1] in 'LR': limb = limb[:-1] + ('R' if limb[-1] == 'L' else 'L')
    if not aim and at is None:
        z = (c.P[limb] - hipc(c))[:, 2]; at = np.argmax(z[:int(len(z) * 0.7)]) / c.fps
    cc, h, l = strike_cut(c, limb, pre, post_, at, aim, up, nth)
    if yaw: cc = cc.yaw(yaw)
    cc = centre(cc, 0, keep)
    fl = floor_of(c if not aim else cc)
    # make sure a sample lands exactly on contact
    n0 = max(2, round(h * fps)); n1 = max(2, round((cc.dur - h) * fps)); D = (n0 + n1) / fps; H = n0 / fps
    cc = cc.warp([(0, 0), (H, h), (D, cc.dur)], fps)
    kw.setdefault('head', 0.0)
    X = conv(cc, key, floor=fl, grip=grip, **kw)
    if amp: push(X, **amp)
    if post: post(X)
    if lim is not None: X = cap(X, **lim)
    ground(X)
    put(name, X, D, h=round(H, 4), limb=l)


def beats(X, fps):
    """Gesture strokes: moments a hand arrives after a quick move."""
    v = np.zeros(len(X)); side = np.zeros(len(X))
    sp = []
    for s in 'LR':
        p = X[:, [I['a' + a + s] for a in 'xyz']]; sp.append(np.linalg.norm(np.gradient(p, axis=0), axis=1) * fps)
    sp = uniform_filter1d(np.array(sp), 3, axis=1); v = sp.max(0)
    pk, _ = find_peaks(v, height=max(0.5, np.percentile(v, 70)), distance=int(0.45 * fps))
    out = []
    for p in pk:
        j = p
        while j < len(v) - 1 and v[j] > v[p] * 0.45 and j - p < fps * 0.3: j += 1
        out.append(round(j / fps, 2))
    return out


def talk(name, key, t0=None, t1=None, sec=12, rank=0, amp=None, **kw):
    kw.setdefault('lim', dict(yaw=0.3, lean=0.16, roll=0.12, head=0.22, drift=0.06, bob=0.04, centre_lean=0.15, centre_yaw=0.15, twist=0.2, hip=0.08))
    loop(name, key, t0, t1, sec=sec, fps=15, rank=rank, keep=0.35, look=0.3, turn=0.5, amp=amp or {'arms': 1.25, 'torso': 1.2, 'head': 1.1, 'hips': 1.0}, **kw)
    X, m = OUT[name]; fps = (len(X) - 1) / m['d']; m['b'] = beats(X, fps)
    # how much each arm takes part
    for s in 'LR':
        p = X[:, [I['a' + a + s] for a in 'xyz']]
        m['e' + s] = round(float(np.clip((p[:, 1].mean() + 0.9) * 2.5 + p.std(0).sum() * 2, 0, 1)), 2)


exec(compile(open(os.path.join(HERE, 'catalogue.py')).read(), 'catalogue.py', 'exec'))

if __name__ == '__main__':
    bad = 0
    for name, fn in JOBS:
        if ONLY and not ONLY.search(name): continue
        before = set(USED); USED.clear()
        try: fn(); SRCS[name] = sorted(USED)
        except Exception: bad += 1; print('FAILED', name); traceback.print_exc()
        USED.update(before)
    for n, (X, m) in OUT.items(): print(n, {k: v for k, v in m.items() if k != 'b'}, len(m.get('b', [])) or '')
    path = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else f'{REPO}/games/shrek-the-third/assets/motion/clips.bin'
    save(path, OUT)
    if not ONLY: json.dump(SRCS, open(os.path.join(HERE, 'used.json'), 'w'), indent=0)
    sys.exit(1 if bad else 0)
