"""Retargets the takes listed in clips.py and packs them.
  python3 build.py            -> assets/anims.bin (always loaded) and assets/motion/more.bin (loaded per scene)
Read by js/anim.js. Rotations are local, as int16 deltas along time; the root is in hip heights."""
import gzip, json, os, struct, sys
from multiprocessing import Pool
import numpy as np
from scipy.ndimage import gaussian_filter1d, uniform_filter1d
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(1, os.path.join(HERE, '../art'))
from mocap import *
from clips import CLIPS
from pack import Pack, OUT

# Quaternius clips kept from the earlier library, as packed for games/enders-game.
OLD = 'push reach cast hit punch fall knock fold no yes eat carry throw jump ride stagger lunge call lean swim shamble march'.split()
OLD_LIB = os.path.join(HERE, '../../../games/enders-game/assets/anims.bin')
SEAT = .59   # hip height of a seated body, in hip heights


def facing(t):
    f = (t.W[:, 0] @ [0, 0, 1.]).mean(0) + (t.W[:, 3] @ [0, 0, 1.]).mean(0)
    return np.arctan2(f[0], f[2])


def liveliest(t, m):
    P = t.P(); w = P[:, [BI['handL'], BI['handR']]]
    act = np.r_[0, np.linalg.norm(np.diff(w - P[:, :1], axis=0), axis=2).sum(1)] * t.fps / 30
    act = act + np.maximum(w[..., 1].max(1) - P[:, 0, 1] + .05, 0) * .08 * 30 / t.fps
    cs = np.r_[0, np.cumsum(act)]
    return int(np.argmax(cs[m:] - cs[:-m]))


def calm_head(t, k):
    """Draw the head back toward the front; the game aims it at whoever is speaking."""
    f = t.W[:, 5] @ [0, 0, 1.]
    yaw = np.arctan2(f[:, 0], f[:, 2]); pitch = np.arcsin(np.clip(f[:, 1], -1, 1))
    # keep quick nods, remove the slow drift
    sy, sp = gaussian_filter1d(yaw, t.fps * .5, mode='nearest'), gaussian_filter1d(pitch, t.fps * .5, mode='nearest')
    fix = lambda a: ry(-sy * a) @ rx(sp * a * .7)
    t.W[:, 4] = fix(k * .5) @ t.W[:, 4]; t.W[:, 5] = fix(k) @ t.W[:, 5]


def damp(t, k):
    L = to_local(t.W)
    for i in range(NB):
        m = mean_rot(L[:, i]); L[:, i] = m @ part(m.T @ L[:, i], k)
    t.W = to_world(L)


def feet(t): P = t.P(); return P[:, [BI['footL'], BI['footR']]]


def ground(t):
    """Set the lowest foot on the floor."""
    P = t.P(); lo = np.minimum(P[:, [BI['footL'], BI['footR']], 1].min(1) - ANKLE, P[:, [BI['toeL'], BI['toeR']], 1].min(1) - J[BI['toeL'], 1])
    t.r[:, 1] -= np.percentile(lo, 10)


def hold(t, lim=.12):
    """Keep travel within `lim` of the mark, carrying the feet along."""
    c = gaussian_filter1d(t.r[:, [0, 2]], t.fps * 1.2, axis=0, mode='nearest')
    t.r[:, [0, 2]] -= c * .85
    t.r[:, [0, 2]] -= t.r[:, [0, 2]].mean(0)
    ext = np.abs(t.r[:, [0, 2]]).max()
    if ext > lim: t.r[:, [0, 2]] *= lim / ext


def plant(t, tol=.07):
    """Feet that hardly move stay exactly where they are."""
    F = feet(t)
    for i, s in enumerate('LR'):
        f = F[:, i]
        if np.ptp(f[:, [0, 2]], 0).max() < tol * 2 and np.ptp(f[:, 1]) < tol:
            tgt = np.repeat(np.median(f, 0)[None], len(t), 0); tgt[:, 1] = max(tgt[0, 1], ANKLE)
            reach(t, 'leg', s, tgt)


def loop(t, k):
    n = len(t) - k; w = np.arange(k) / k; w = w * w * (3 - 2 * w)
    q = quat(to_local(t.W)); o = q[:n].copy(); o[:k] = nlerp(q[n:], q[:k], w[:, None, None])
    mix = lambda x: np.concatenate([x[n:] * (1 - w[:, None]) + x[:k] * w[:, None], x[k:n]])
    return Take(to_world(mat(o)), mix(t.r), mix(t.h), t.fps)


def best_loop(t, m):
    """Start and end whose poses match best."""
    P = t.P(); X = (P - P[:, :1] * [1, 0, 1]).reshape(len(t), -1)
    best, ba, bb = 1e9, 0, min(m, len(t) - 1)
    for a in range(0, max(1, len(t) - m), 3):
        for b in range(a + int(m * .75), min(len(t), a + m + 1), 2):
            d = np.abs(X[a] - X[b]).mean() - (b - a) / m * .004
            if d < best: best, ba, bb = d, a, b
    return ba, bb


def cycle(t, src):
    """One clean stride, in place, starting with the left foot furthest forward."""
    if src.startswith('c'):
        d = t.r[-1] - t.r[0]; t.turn(-np.arctan2(d[0], d[2]))
        P = t.P(); rel = (P - P[:, :1] * [1, 0, 1]).reshape(len(t), -1)
        v = np.linalg.norm(np.gradient(t.r[:, [0, 2]], axis=0), axis=1) * t.fps
        best = (1e9, 0, 0)
        for a in range(5, len(t) - 20, 2):
            for n in range(int(t.fps * .6), int(t.fps * 2.2)):
                b = a + n
                if b >= len(t) - 3: break
                dd = t.r[b] - t.r[a]
                if np.hypot(dd[0], dd[2]) < .5: continue
                f0, f1 = t.W[a, 0] @ [0, 0, 1.], t.W[b, 0] @ [0, 0, 1.]
                e = np.abs(rel[a] - rel[b]).mean() + np.linalg.norm(f0 - f1) * .2 + abs(v[a] - v[b]) * .05
                if e < best[0]: best = (e, a, b)
        t = t.cut(best[1], best[2] + 1)
    d = t.r[-1] - t.r[0]; dist = np.hypot(d[0], d[2]); dur = (len(t) - 1) / t.fps
    t.turn(-np.arctan2(d[0], d[2]))
    u = np.linspace(0, 1, len(t))[:, None]
    t.r[:, [0, 2]] -= t.r[0, [0, 2]] + u * (t.r[-1, [0, 2]] - t.r[0, [0, 2]])
    t.r[:, [0, 2]] -= t.r[:, [0, 2]].mean(0)
    # close the seam
    q = quat(to_local(t.W)); err = vec(T(mat(q[-1])) @ mat(q[0]))
    q = quat(mat(q) @ rvec(err[None] * u[:, :, None])); t.W = to_world(mat(q))
    t.r += u * (t.r[0] - t.r[-1]); t.h += u * (t.h[0] - t.h[-1])
    t = t.cut(0, len(t) - 1); ground(t)
    F = feet(t); s0 = int(np.argmax(F[:, 0, 2] - F[:, 1, 2]))
    t = Take(np.roll(t.W, -s0, 0), np.roll(t.r, -s0, 0), np.roll(t.h, -s0, 0), t.fps)
    return t, dist / dur


def contacts(t, speed=0, looped=True):
    """Per frame, how firmly each foot is planted."""
    P = t.P(); out = []
    for s in 'LR':
        a, b = P[:, BI['foot' + s]], P[:, BI['toe' + s]]
        h = np.minimum(a[:, 1] - ANKLE, b[:, 1] - J[BI['toeL'], 1])
        if speed: h = h - h.min()
        mode = 'wrap' if looped else 'nearest'
        v = (np.roll(b, -1, 0) - np.roll(b, 1, 0)) * t.fps / 2 if looped else np.gradient(b, axis=0) * t.fps
        v[:, 2] += speed
        sp = np.linalg.norm(v, axis=1)
        c = np.clip(1 - (h - .025) / .05, 0, 1) * np.clip(1 - (sp - (.25 + speed * .25)) / (.4 + speed * .3), 0, 1)
        out.append(uniform_filter1d(c, 3, mode=mode))
    return np.stack(out, 1)


def energy(t):
    """Where in a talking clip the hands are busy: good places to start."""
    P = t.P(); w = P[:, [BI['handL'], BI['handR']]] - P[:, :1]
    e = np.linalg.norm(np.roll(w, -1, 0) - np.roll(w, 1, 0), axis=2).sum(1) * t.fps / 2
    e = uniform_filter1d(e, max(3, int(t.fps)), mode='wrap')
    # starts sit just before a burst
    n = len(t); lead = int(t.fps * .5); picks = []
    for i in np.argsort(-e):
        s = (i - lead) % n
        if all(min(abs(s - p), n - abs(s - p)) > t.fps * 2 for p in picks): picks.append(int(s))
        if len(picks) == 3: break
    return round(float(e.mean()), 3), [round(p / t.fps, 2) for p in picks]


def lie(t):
    """A body on its back, head toward -z, breathing."""
    P = t.P(); d = P[0, 5] - P[0, 0]; t.turn(-np.arctan2(-d[0], -d[2]))
    n = 40; fps = 10
    W = np.repeat(t.W[:1], n, 0); r = np.repeat(t.r[:1], n, 0); r[:, [0, 2]] = 0
    o = Take(W, r, np.tile([.3, .22, .3, .3, .22, .3], (n, 1)), fps)
    P = o.P(); o.r[:, 1] -= P[0, 0, 1] - .12
    # settle the limbs onto the mattress
    for s, g in (('L', 1), ('R', -1)):
        P = o.P(); sh = P[:, BI['upperArm' + s]]; hp = P[:, BI['thigh' + s]]
        reach(o, 'arm', s, sh + [g * .1, -.06, .5], np.tile([g, -.3, 0.], (n, 1)), keep=False)
        o.W[:, BI['hand' + s]] = frame(np.tile([0, -.1, 1.], (n, 1)), np.tile([g * .5, 1, 0.], (n, 1))) @ frame([g, 0, 0.], [0, -1, 0.]).T
        reach(o, 'leg', s, hp + [g * .06, -.03, .88 if g > 0 else .84], np.tile([g * .4, 1, 0.], (n, 1)))
        o.W[:, BI['foot' + s]] = o.W[:, BI['shin' + s]] @ rx(.5); o.W[:, BI['toe' + s]] = o.W[:, BI['foot' + s]]
    br = np.sin(np.arange(n) / n * 2 * np.pi)
    o.W[:, 3] = rx(-.012 * br) @ o.W[:, 3]; o.W[:, 2] = rx(-.006 * br) @ o.W[:, 2]
    return o


def process(name):
    c = CLIPS[name]; src = c['src']; kind = c['kind']
    t = load(src)
    if 't' in c: t = t.cut(int(c['t'][0] * t.fps), int(c['t'][1] * t.fps))
    meta = {'kind': kind}
    fps = c.get('fps', 30 if kind == 'loco' else 15)
    looped = kind not in ('once', 'sitonce')
    if kind == 'loco':
        t, v = cycle(t, src); meta['v'] = round(float(v), 3)
        calm_head(t, .5)
    elif kind == 'lie': t = lie(t)
    else:
        t = t.resample(fps)
        m = min(len(t), int(c.get('len', 10) * fps))
        if c.get('live') and len(t) > m: a = liveliest(t, m); t = t.cut(a, a + m)
        elif looped and len(t) > m: a, b = best_loop(t, m); t = t.cut(a, b)
        else: t = t.cut(0, m)
        t.turn(-facing(t))
        if src.startswith('c') and kind != 'sit': ground(t)
        if c.get('damp'): damp(t, c['damp'])
        if c.get('stoop'):
            a = np.radians(c['stoop'])
            for b in ('spine', 'chest', 'upperChest'): t.bend(b, rx(a / 3))
            t.bend('neck', rx(a * .3))
            for s in 'LR': t.bend('upperArm' + s, rx(-a * .8))
        if c.get('calm'): calm_head(t, c['calm'])
        if kind in ('sit', 'sitonce'):
            t.r[:, [0, 2]] -= t.r[:, [0, 2]].mean(0)
            t.r[:, 2] -= .06
            dy = SEAT - t.r[:, 1].mean()
            F = feet(t); t.r[:, 1] += dy
            for i, s in enumerate('LR'):
                tgt = F[:, i].copy(); tgt[:, 1] = np.maximum(tgt[:, 1] + ANKLE - F[..., 1].min(), ANKLE)
                reach(t, 'leg', s, tgt)
        else:
            hold(t, c.get('move', .12 if kind == 'stand' else .2))
        if looped and len(t) > fps * 1.5: t = loop(t, int(fps * min(.8, len(t) / fps / 4)))
        if kind in ('stand', 'sit', 'sitonce'): plant(t)
        if name.startswith(('talk', 'present', 'explain')): meta['e'], meta['at'] = energy(t)
    meta.update(fps=t.fps, loop=looped, frames=len(t))
    con = contacts(t, meta.get('v', 0), looped) if kind != 'lie' else np.zeros((len(t), 2))
    return name, c.get('pack', 'core'), meta, cont(quat(to_local(t.W))), t.r, np.concatenate([t.h, con], 1)


def old():
    raw = gzip.decompress(open(OLD_LIB, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]; h = json.loads(raw[8:8 + n])
    g = lambda k, dt: np.frombuffer(raw, dt, h['views'][k][2], 8 + n + h['views'][k][1])
    q = g('rot', '<i2').reshape(-1, NB, 4) / 32767.; r = g('root', '<f4').reshape(-1, 3).astype(float)
    for name in OLD:
        c = h['clips'][name]; a, b = c['start'], c['start'] + c['frames']
        t = Take(to_world(mat(q[a:b])), r[a:b].copy(), np.tile([.35, .28, .3] * 2, (b - a, 1)), c['fps'])
        meta = dict(fps=c['fps'], loop=c['loop'], frames=b - a, kind='old')
        if name == 'march':
            F = feet(t); s0 = int(np.argmax(F[:, 0, 2] - F[:, 1, 2]))
            t = Take(np.roll(t.W, -s0, 0), np.roll(t.r, -s0, 0), t.h, t.fps); meta.update(kind='loco', v=1.4)
        con = contacts(t, meta.get('v', 0), c['loop'])
        yield name, 'core', meta, cont(quat(to_local(t.W))), t.r, np.concatenate([t.h, con], 1)


def delta(a):
    """int16 [F, C] -> zigzag deltas, all low bytes then all high bytes."""
    a = a.astype(np.int32); d = np.diff(a, axis=0, prepend=0)
    z = ((d << 1) ^ (d >> 31)) & 0xffff
    z = z.T.ravel()
    return np.concatenate([(z & 255).astype(np.uint8), (z >> 8).astype(np.uint8)])


def write(path, items):
    pk = Pack(kind='anims2', tracks=TRACKS, clips={}, qs=1 / 8192, rs=1 / 4096); off = 0; Q, R, H = [], [], []
    for name, _, meta, q, r, h in items:
        pk.meta['clips'][name] = dict(meta, start=off); off += len(q); Q.append(q); R.append(r); H.append(h)
    pk.add('q', delta(np.round(np.concatenate(Q).reshape(off, -1) * 8192)))
    pk.add('r', delta(np.round(np.concatenate(R) * 4096)))
    pk.add('h', np.round(np.clip(np.concatenate(H), 0, 1) * 255).astype(np.uint8))
    os.makedirs(os.path.dirname(os.path.join(OUT, path)), exist_ok=True); pk.save(path)


if __name__ == '__main__':
    with Pool(4) as p: items = p.map(process, list(CLIPS), chunksize=4)
    for name, _, meta, q, r, h in items:
        print(f"{name:16} {meta['frames'] / meta['fps']:5.1f}s root {r.mean(0).round(2)} {meta.get('v', '')} {meta.get('e', '')} c={h[:, 6:].mean():.2f} curl={h[:, 0].mean():.2f}")
    items += list(old())
    write('anims.bin', [i for i in items if i[1] == 'core'])
    write('motion/more.bin', [i for i in items if i[1] == 'more'])
