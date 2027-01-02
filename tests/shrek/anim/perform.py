"""Fits performed takes to the timing of the game's clips. Recipes live in acts*.py; build them with
   python3 tests/shrek/anim/perform.py [--only regex] [--out file] [--sheet prefix]
Chosen generated takes are kept in gen/takes.bin, so rebuilding needs no model."""
import glob, importlib, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motion as M
from motion import *

TIME = json.load(open(HERE + '/timing.json'))
OUT, USED = {}, {}
STORE = HERE + '/gen/takes.bin'


def unpack_takes():
    if not os.path.exists(STORE): return {}
    b = zlib.decompress(open(STORE, 'rb').read()); n = struct.unpack('<I', b[:4])[0]; idx = json.loads(b[4:4 + n])
    a = np.cumsum(np.frombuffer(b[4 + n:], '<i2').reshape(123, -1).T.astype(np.int32), 0).astype(float); a[:, :3] /= 2000; a[:, 3:] /= 4000
    out, o = {}, 0
    for k, m in idx: out[k] = a[o:o + m]; o += m
    return out


def pack_takes(T_):
    idx = json.dumps([[k, len(v)] for k, v in T_.items()]).encode()
    a = np.concatenate(list(T_.values())).astype(float); a[:, :3] *= 2000; a[:, 3:] *= 4000
    d = np.diff(np.round(a).astype(np.int32), axis=0, prepend=0).astype('<i2')
    open(STORE, 'wb').write(zlib.compress(struct.pack('<I', len(idx)) + idx + d.T.tobytes(), 9))


_kept = unpack_takes()
_log = json.load(open(HERE + '/gen/takes.json')) if os.path.exists(HERE + '/gen/takes.json') else {}
_only = None


def take(name):
    """A source clip. Bare 'pool.3' names a generated take."""
    flip = name.startswith('~'); n = name.lstrip('~'); span = None
    if '@' in n: n, span = n.split('@')
    if ':' not in n:
        if n not in _kept:
            r, G = soma.read(f'{CACHE}/gen/out/{n}.bin')
            q = quat(G.reshape(-1, 3, 3)).reshape(len(r), 30, 4)
            for j, nm in enumerate(soma.NAMES):
                if nm in ('Jaw', 'LeftEye', 'RightEye', 'Neck2') or nm.endswith('End'): q[:, j] = [0, 0, 0, 1]
            for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
            _kept[n] = np.concatenate([np.round(r * 2000) / 2000, np.round(q.reshape(len(r), -1) * 4000) / 4000], 1)
            p, i = n.split('.'); j = json.load(open(f'{CACHE}/gen/out/{p}.json'))
            _log[n] = {'model': j['model'], 'prompt': j['prompt'][int(i) % len(j['prompt'])], 'score': j['score'][int(i)]}
        if n not in M._mem:
            a = _kept[n].astype(float); M._mem[n] = from_soma(a[:, :3], mat(a[:, 3:].reshape(-1, 4)).reshape(-1, 30, 3, 3))
        c = M._mem[n]
    else: c = load(n)
    USED.setdefault(CUR[0], []).append(n)
    if span: a, b = span.split(':'); c = c.sec(float(a or 0), float(b) if b else None)
    if c.fps != 30 and abs(c.fps - 30) > .5: c = c.rate(30)
    return c.mirror() if flip else c


CUR = ['']
# ------------------------------------------------------------------ signals that say how far into a gesture each frame is
def up(s='R'): return lambda c: c.P['hand' + s][:, 1] - c.P['arm' + s][:, 1]
def fwd(s='R'): return lambda c: c.P['hand' + s][:, 2] - c.P['hips'][:, 2]
def away(s='R'): return lambda c: np.linalg.norm((r := rel(c, 'hand' + s)) - r[0], axis=1)
def side(s='R'): return lambda c: np.abs(c.P['hand' + s][:, 0] - c.P['hips'][:, 0])
def both(f): return lambda c: (f('L')(c) + f('R')(c)) / 2
def mouth(c): return c.P['head'] + c.W['head'] @ [0, .03, .1]
def skull(c): return c.P['head'] + c.W['head'] @ [0, .09, .01]
def near(s='R', to=mouth): return lambda c: -np.linalg.norm(c.P['hand' + s] - to(c), axis=1)
def low(s='R'): return lambda c: -c.P['hand' + s][:, 1]
def bend(c): return pitch(c)
def lean(c): return -pitch(c)
def nodp(c): return pitch(c, 'head')
def turn(c): h = heading(c, 'head'); return np.abs(h - h[0])
def sink(c): return -c.root[:, 1]
def rise(c): return c.root[:, 1]
def back(c): return -c.root[:, 2]
def foot(s='R'): return lambda c: c.P['foot' + s][:, 1]
def fast(s='R'): return lambda c: gaussian_filter1d(speed(c, 'hand' + s), 1)
def busy(c): return energy(c)
def twist(c): h = heading(c, 'chest2'); return np.abs(h - h[0])


def span(sig, c, th=.2):
    """(start, peak, end) seconds of the main excursion of a signal."""
    v = gaussian_filter1d(np.asarray(sig, float), 1.5); v = v - min(v[0], np.percentile(v, 10))
    p = int(np.argmax(v)); t = v[p] * th
    a = p
    while a > 0 and v[a] > t: a -= 1
    b = p
    while b < len(v) - 1 and v[b] > t: b += 1
    return a / c.fps, p / c.fps, b / c.fps


def arrive(sig, c, k=.85):
    v = gaussian_filter1d(np.asarray(sig, float), 1); v = (v - v[0]) / max(1e-6, v.max() - v[0])
    return int(np.argmax(v >= k)) / c.fps


def recipe(name):
    def deco(fn):
        RECIPES[name] = fn; return fn
    return deco
RECIPES = {}


def put(name, c, hit=None, loop=False, fps=None, **meta):
    fps = fps or (15 if loop else 24 if c.dur > 1.3 else 30)
    if abs(c.fps - fps) > 1: c = c.rate(fps)
    m = {'l': int(loop), **meta}
    if hit is not None: m['h'] = round(float(hit), 3)
    OUT[name] = (c, m); return c


def timing(name, like=None):
    k = like or re.sub(r'(_\d+)?[FH]?$', '', name)
    t = TIME[k]; return t['d'], t['h']


def prep(src, one=False, f=0, keep=.6, most=.35):
    c = take(src) if isinstance(src, str) else src
    if one: c = right(c)
    return place(face(c, f), f, keep, most)


def act(name, src, sig=None, at=None, one=False, pre=None, post=None, pace=1.6, g=None, gl=None, gr=None, k=1., kt=1., keep=.6, most=.35,
        cut=None, like=None, dur=None, hit=None, f=0, post_fn=None, th=.2, even=False, held=None, **meta):
    """Fit a one-shot. The peak of `sig` (or second `at`) lands on the clip's hit time.
    pre/post: source seconds kept either side; by default the active span, played at most `pace` times faster."""
    if _only and not re.search(_only, name): return
    CUR[0] = name
    d, h = (dur, hit if hit is not None else dur * .45) if dur else timing(name, like)
    if hit is not None: h = hit
    c = prep(src, one, f, keep, most)
    if cut: c = c.sec(*cut)
    if held:
        # Rise into the gesture, live in it, and let it go.
        v = gaussian_filter1d(np.asarray(sig(c), float), 1.5); v = (v - v[0]) / max(1e-6, v.max() - v[0])
        on = np.where(v > held if held is not True else v > .7)[0]; i0, i1 = on[0], on[-1]
        s0 = i0
        while s0 > 0 and v[s0] > .08: s0 -= 1
        s1 = i1
        while s1 < len(v) - 1 and v[s1] > .1: s1 += 1
        s0, i0, i1, s1 = (x / c.fps for x in (s0, i0, i1, s1))
        r0, r1 = min(.3, d * .22), min(.35, d * .25)
        s0 = max(s0 - .05, i0 - r0 * 2.2); s1 = min(s1 + .05, i1 + r1 * 2.2)
        mid = d - r0 - r1
        if i1 - i0 > mid * pace: i1 = i0 + mid * pace; s1 = min(c.dur, i1 + r1)
        if i1 - i0 < .1: i1 = min(c.dur - .05, i0 + .1); s1 = max(s1, i1 + .05)
        o = warp(c, [(0, s0), (r0, max(i0, s0 + .04)), (d - r1, i1), (d, s1)]); hh = None
    elif even or (sig is None and at is None):
        a, b = (0, c.dur) if cut or isinstance(src, str) and '@' in src else window(c)
        o = fit(c.sec(a, b), d); hh = None
    else:
        v = sig(c) if sig else None
        a, p, b = span(v, c, th) if sig else (0, at, c.dur)
        if at is not None: p = at
        elif sig and callable(sig) and getattr(sig, 'arrive', 0): p = arrive(v, c, sig.arrive)
        A = pre if pre is not None else np.clip(p - a + .12, h * .8, h * pace)
        B = post if post is not None else np.clip(b - p + .15, (d - h) * .8, (d - h) * pace)
        a, b = max(0, p - A), min(c.dur, p + B); p = min(max(p, a + .05), b - .05)
        o = warp(c, [(0, a), (h, p), (d, b)]); hh = h
    if k != 1: o = amp(o, k, ARMS, ref=0)
    if kt != 1: o = amp(o, kt, TRUNK + HEAD, ref=0)
    if g is not None: o = grip(o, g, g)
    if gl is not None or gr is not None: o = grip(o, gl, gr)
    if post_fn: o = post_fn(o, h)
    return put(name, o, hh, **meta)


def first(sig, k=.85):
    """Land the moment a gesture arrives rather than its furthest point."""
    fn = lambda c: sig(c); fn.arrive = k; return fn


def loop(name, src, sec=4, fade=.6, one=False, g=None, k=1., kt=1., keep=.5, most=.3, f=None, post_fn=None, fps=15, cut=None, **meta):
    if _only and not re.search(_only, name): return
    CUR[0] = name
    c = prep(src, one, f, keep, most)
    if cut: c = c.sec(*cut)
    if k != 1: c = amp(c, k, ARMS)
    if kt != 1: c = amp(c, kt, TRUNK + HEAD)
    if g is not None: c = grip(c, g, g)
    if post_fn: c = post_fn(c)
    return put(name, cycle(c, sec, fade), loop=True, fps=fps, **meta)


def wanted(name): return not (_only and not re.search(_only, name))


def custom(name):
    def deco(fn):
        if not (_only and not re.search(_only, name)):
            CUR[0] = name; fn()
        return fn
    return deco


# ------------------------------------------------------------------ touches
def close(c, h, a=.2, b=.9, s='R'):
    """Close (or open) a hand at the hit."""
    v = a + (b - a) * ramp(c, h - .06, h + .06)
    return grip(c, v if 'L' in s else None, v if 'R' in s else None)


def reach(c, s, off, w):
    """Shift a hand by an offset in hip heights."""
    return ik(c, 'arm' + s, c.P['hand' + s] + np.asarray(off, float), w)


def onto(c, s, target, w): return ik(c, 'arm' + s, target, w)


def palm(c, s, f, n, w=1.):
    """Turn a hand so fingers point along f and the palm faces n (world, or per frame)."""
    g = 1 if s == 'L' else -1
    R = basis(np.broadcast_to(f, (len(c), 3)), np.broadcast_to(n, (len(c), 3))) @ basis([g, 0, 0.], [0, -1., 0]).T
    W = dict(c.W); W['hand' + s] = slerp(c.W['hand' + s], R, np.broadcast_to(w, len(c))); return refit(c, W)


def around(c, h, a=.25, b=.3): return ramp(c, h - a, h - a * .3) * (1 - ramp(c, h + b * .4, h + b))


def tame(c, most=.6, bones=HEAD):
    """Limit how far bones turn from their parent."""
    L = local(c)
    for b in bones:
        v = vec(L[b]); n = np.linalg.norm(v, axis=1, keepdims=True); L[b] = rv(v * (most * np.tanh(n / most)) / np.maximum(n, 1e-9))
    return refit(c, world(L))


def level(c, k=.5, b='head'):
    """Take some of the pitch out of the head."""
    W = dict(c.W); f = W[b] @ [0, 0, 1.]; p = np.arcsin(np.clip(f[:, 1], -1, 1)); ax = norm(np.stack([f[:, 2], 0 * p, -f[:, 0]], 1))
    W[b] = rv(ax * (p * k)[:, None]) @ W[b]; W['neck'] = slerp(W['chest2'], W[b], .5); return refit(c, W)


def home(c, o=.3):
    """Bring the hips back over the origin by the end."""
    r = c.root.copy(); r[:, [0, 2]] -= r[-1, [0, 2]] * ramp(c, c.dur - o, c.dur)[:, None]; return refit(c, root=r)


def lunge(c, h, dz=.15, dy=-.06, a=.2, b=.35):
    """Add a step of weight into a blow, feet planted."""
    w = around(c, h, a, b)[:, None]; L, R = c.P['footL'].copy(), c.P['footR'].copy()
    c = refit(c, root=c.root + w * [0, dy, dz]); return ik(ik(c, 'legL', L), 'legR', R)


def shrug(c, k, w=1.):
    w = np.broadcast_to(w, len(c)) * k
    return add(add(c, 'clavL', rz(w)), 'clavR', rz(-w))


def lands(s=None):
    """The moment a raised foot comes down."""
    def f(c):
        y = np.maximum(c.P['footL'][:, 1], c.P['footR'][:, 1]) if s is None else c.P['foot' + s][:, 1]
        i = int(np.argmax(y)); j = i
        while j < len(y) - 1 and y[j] > y.min() + .04: j += 1
        v = np.zeros(len(y)); v[j] = 1; return v
    return f


def touch(c, s, off, w, to=None):
    """Bring a wrist to an offset from the mouth (x outward) in the head's frame."""
    g = 1 if s == 'L' else -1; o = np.array(off, float) * [g, 1, 1]
    return ik(c, 'arm' + s, (to or mouth)(c) + c.W['head'] @ o, w)


def hands_on(c, s, off, f, n, w, to=None, pole=None):
    """Place a hand by the head: wrist offset, finger direction and palm normal, x outward."""
    g = np.array([1. if s == 'L' else -1., 1, 1]); W = c.W['head']
    c = touch(c, s, off, w, to) if pole is None else ik(c, 'arm' + s, (to or mouth)(c) + W @ (np.array(off, float) * g), w, pole=np.array(pole) * g)
    return palm(c, s, W @ (np.array(f) * g), W @ (np.array(n) * g), w)


def widen(c, k, w=1.):
    """Set the feet further apart."""
    for s, g in (('L', 1), ('R', -1)): c = ik(c, 'leg' + s, c.P['foot' + s] + np.outer(np.broadcast_to(w, len(c)), [g * k, 0, 0]))
    return c


def sinkby(c, dy, w=1., dz=0.):
    L, R = c.P['footL'].copy(), c.P['footR'].copy(); w = np.broadcast_to(w, len(c))
    c = refit(c, root=c.root + np.outer(w, [0, -dy, dz])); return ik(ik(c, 'legL', L), 'legR', R)


def shake(c, hz=9, a=.03, w=1.):
    t = np.arange(len(c)) / c.fps; return np.sin(t * hz * 6.283) * a * w


def keys(c, *kv):
    """Eased curve through (t, value) pairs; values may be vectors."""
    t = np.arange(len(c)) / c.fps; T_ = np.array([k[0] for k in kv]); V = np.array([k[1] for k in kv], float)
    i = np.clip(np.searchsorted(T_, t, 'right') - 1, 0, len(T_) - 2); u = np.clip((t - T_[i]) / np.maximum(T_[i + 1] - T_[i], 1e-6), 0, 1); u = u * u * (3 - 2 * u)
    if V.ndim > 1: u = u[:, None]
    return V[i] * (1 - u) + V[i + 1] * u


def pose_arm(c, s, off, w=1.):
    """Guide a wrist to an offset from its shoulder (x outward), in the ground frame."""
    g = np.array([1. if s == 'L' else -1., 1, 1]); return ik(c, 'arm' + s, c.P['arm' + s] + np.asarray(off, float) * g, w)


def pose_arms(c, off, w=1.): return pose_arm(pose_arm(c, 'L', off, w), 'R', off, w)


def palms(c, f, n, w=1., s='LR'):
    for k in s:
        g = np.array([1. if k == 'L' else -1., 1, 1]); c = palm(c, k, np.asarray(f, float) * g, np.asarray(n, float) * g, w)
    return c


def release(s='R'):
    """Fastest forward motion of a hand."""
    return lambda c: gaussian_filter1d(np.gradient(c.P['hand' + s][:, 2]) * c.fps, 1)
def pullback(s='R'): return lambda c: -release(s)(c)


def tilt(c, p=0, y=0, r=0):
    """Turn the whole body about the hips."""
    n = len(c); v = np.stack([np.broadcast_to(x, n) for x in (y, p, r)], 1)
    return add(c, 'hips', Rot.from_euler('YXZ', v).as_matrix())


def stance(c, wide=.08, stride=.25, lead='L'):
    """Set the feet in a fixed stance under the hips."""
    m = c.root.mean(0) * [1, 0, 1]
    for s, g in (('L', 1), ('R', -1)):
        c = ik(c, 'leg' + s, m + [g * (.1 + wide), .095, stride if s == lead else -stride], pole=[g * .2, 0, 1])
    return flatfeet(c)


def flatfeet(c, out=.15):
    W = dict(c.W)
    for s, g in (('L', 1), ('R', -1)): W['foot' + s] = W['toe' + s] = np.repeat(ry(g * out), len(c), 0)
    return refit(c, W)


def surge(c, b='chest2'):
    """-1..1 following the main rhythm of a take."""
    v = pitch(c, b) + (c.root[:, 2] - c.root[:, 2].mean()) * 3; v = gaussian_filter1d(v - v.mean(), 3)
    return v / max(1e-3, np.abs(v).max())


def upright(c, k=.5):
    """Take some of the lean out of the trunk."""
    return spine(c, -pitch(c) * k)


def steady(c, most=.5): return tame(level(c, .4), most)


if __name__ == '__main__':
    arg = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
    sys.modules['perform'] = sys.modules['__main__']
    _only = arg('--only')
    for f in sorted(glob.glob(HERE + '/acts*.py')): importlib.import_module(os.path.basename(f)[:-3])
    pack(arg('--out') or REPO + '/games/shrek/assets/anim/acts.bin', OUT)
    if not _only and not arg('--out'):
        used = {n for v in USED.values() for n in v}
        pack_takes({k: v for k, v in sorted(_kept.items()) if k in used})
        json.dump({k: v for k, v in sorted(_log.items()) if k in used}, open(HERE + '/gen/takes.json', 'w'), indent=0)
        json.dump({k: sorted(set(v)) for k, v in sorted(USED.items())}, open(HERE + '/used.json', 'w'), indent=0)
    if arg('--sheet'):
        it = [(n, c) for n, (c, m) in OUT.items()]
        for i in range(0, len(it), 24): sheet(f"{arg('--sheet')}{i // 24}.png", it[i:i + 24])
