"""Real strand grooms for the upper tiers. The builder stores guide strands; js/people/fibres.js grows
the rest around them when the file loads and draws every strand as a thin ribbon facing the camera."""
import numpy as np
from lib import *
import groom
from groom import along, soften, outside, clump

SLOT = dict(hair=1, beard=2, brow=4)


def q8(a): return np.round(np.clip(a, 0, 1) * 255)


def add(h, kind, P, N, depth, tone, spread, W=None, roots=None, follow=False, weight=None, **o):
    """Registers one set of guides on a head.
    P (n, k, 3) paths; N (n, k, 3) or (n, 3) outward normals; depth, tone, spread (metres), weight per guide.
    o: n (strands at full count), width (metres), clump, frizz, vary, sway, flat, grey, taper."""
    n, k, _ = P.shape
    if not n: return
    N = np.broadcast_to(N[:, None] if N.ndim == 2 else N, P.shape)
    per = lambda a: np.broadcast_to(np.asarray(a, float), (n,))
    # shuffled, so that any prefix is an even sample of the whole
    i = np.random.default_rng(h.seed + len(getattr(h, 'fibres', []))).permutation(n)
    s = dict(kind=kind, P=P[i], N=norm(N[i]), depth=per(depth)[i], tone=per(tone)[i], spread=per(spread)[i], weight=per(1. if weight is None else weight)[i],
             W=(rigid(n, 'head') if W is None else W)[i], roots=(P[:, 0] if roots is None else roots)[i], follow=follow, o=o)
    h.fibres = getattr(h, 'fibres', []) + [s]


def spacing(P):
    d, _ = cKDTree(P[:, 0]).query(P[:, 0], k=5); return d[:, 1:].mean(1)


def save(h, name):
    sets = getattr(h, 'fibres', [])
    if not sets: return 0
    pk = Pack(id=name, sets=[])
    for j, s in enumerate(sets):
        P = s['P']; n, k, _ = P.shape; key = f's{j}'
        lo = P.reshape(-1, 3).min(0); sc = np.maximum(P.reshape(-1, 3).max(0) - lo, 1e-3)
        pk.pack(key + '.p', np.round((P.reshape(-1, 3) - lo) / sc * 8191), 'u2', 3)
        # normals at the root, middle and tip
        pk.pack(key + '.n', np.round(s['N'][:, [0, k // 2, k - 1]].reshape(-1, 3) * 63), 'i1', 3)
        smax = max(float(s['spread'].max()), 1e-4)
        pk.pack(key + '.a', np.stack([q8(s['depth']), q8(s['tone']), q8(s['spread'] / smax), q8(s['weight'])], 1), 'u1', 4)
        W = s['W']; idx = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, idx, 1); w = w[:, 1] / np.maximum(w.sum(1), 1e-9)
        m = dict(k=key, kind=s['kind'], slot=SLOT[s['kind']], g=n, seg=k, lo=r4(lo), sc=[float(x) for x in sc], smax=round(smax, 5), **{a: (round(float(b), 5)) for a, b in s['o'].items()})
        if w.max() > .02 or (idx[:, 0] != BI['head']).any(): pk.pack(key + '.j', np.stack([idx[:, 0], idx[:, 1], q8(w)], 1), 'u1', 3)
        if s['follow']:
            m['follow'] = 1; pk.pack(key + '.r', np.round((s['roots'] - lo) / sc * 8191), 'i2', 3)
        pk.meta['sets'].append(m)
    return pk.save(name)


def scalp(g, guides=1300, n=8000, seg=10, width=.0008, gather=.55, clump_=.6, frizz=.0006, wave=0., wavelen=.07, mess=1., sway=.2, where=None, clip=True, slack=.008, flick=.004,
          length=1., vary=.25, edge=1., fly=.01, deep=.25, spread=1., grey=0., extra=None, lift=0.):
    """Grows guide strands through a Groom's volume."""
    v, rng, k = g.vol, g.rng, g.k
    w0 = where or g.where; g.clip = clip
    if clip: where = lambda q: w0(q) * np.maximum(ss(-.01, .03, q[:, 1]), ss(.0, .03, g.line(q)) * ss(1.9, 2.3, np.abs(np.arctan2(q[:, 0], q[:, 2]))))
    where = where or w0
    P, G, D, T, Wt, S = [], [], [], [], [], []
    layers = [(.3, deep + .2), (.35, .75), (.35, 1.)]
    for share, f1 in layers:
        p, gi, q0 = g.grow(int(guides * share), max(0, f1 - .5), f1, where, seg=18, scale=length, jit=.05 * mess, slack=slack, rise=.35 + lift)
        if not len(p): continue
        p = clump(soften(p, 2), gi, gather)
        az, m, _ = v.coord(p); Nn = v.normal(az, m); t = np.linspace(0, 1, p.shape[1])[None, :, None]
        p = p + Nn * (g.cf[gi][:, None, None] * flick * k * mess * ss(.5, 1, t) * f1)
        if wave: p = groom.waves(v, p, wave * g.ca[gi], wavelen, g.cp[gi] + rng.normal(0, .3, len(gi)), .45)
        p = _even(outside(v, g.finish(p, gi, f1), .0012), seg)
        e = g.line(q0)
        P.append(p); D.append(np.clip(f1 + g.cd[gi] + rng.uniform(-.1, .1, len(gi)), 0, 1)); T.append(np.clip(g.ct[gi] * .7 + rng.random(len(gi)) * .3, 0, 1))
        Wt.append((.3 + .7 * ss(0, .025, e)) * (np.where(q0[:, 1] < -.02, .6, 1.) if clip else 1)); S.append(np.ones(len(gi)))
    if edge:
        p, gi, q0 = g.grow(int(guides * .15 * edge), 0, .5, lambda q: ss(-.006, .002, g.line(q)) * ss(.016, .006, g.line(q)) * ((ss(1.3, 1., np.abs(np.arctan2(q[:, 0], q[:, 2])))) if clip else 1), seg=10, scale=.5, jit=.12, rise=.5)
        if len(p):
            P.append(_even(outside(v, p, .0008), seg)); D.append(np.full(len(p), .7)); T.append(rng.random(len(p))); Wt.append(np.full(len(p), .5)); S.append(np.full(len(p), .8))
    if fly:
        # a few strays lift gently off the mass
        p, gi, q0 = g.grow(max(4, int(guides * fly * 3)), .9, 1.08, where, seg=14, scale=.9, jit=.12, slack=slack)
        if len(p):
            p = _even(outside(v, groom.waves(v, g.finish(p, gi, 1.), .003 + wave * .4, .1, rng.uniform(0, 6, len(p)), .5), .004), seg)
            P.append(p); D.append(np.ones(len(p))); T.append(rng.random(len(p))); Wt.append(np.full(len(p), .1)); S.append(np.full(len(p), .6))
    for p in extra or []:
        P.append(_even(p, seg)); D.append(np.ones(len(p))); T.append(rng.random(len(p))); Wt.append(np.full(len(p), .7)); S.append(np.full(len(p), .6))
    P, D, T, Wt, S = map(np.concatenate, (P, D, T, Wt, S))
    L = along(P)[:, -1]; ok = L > .006 * k
    P, D, T, Wt, S = (a[ok] for a in (P, D, T, Wt, S))
    az, m, _ = v.coord(P); N = norm(v.normal(az, m) + [0, .1, 0])
    sp = np.clip(spacing(P) * 1.1, .002, .012) * spread * S
    W = g.h.hang(P[:, -1], np.full(len(P), sway * .5))
    add(g.h, 'hair', P, N, D, T, sp, W, weight=Wt, n=n, width=width * k, clump=clump_, frizz=frizz * k, vary=vary, sway=sway, flat=.5, grey=grey, hang=1)


def _even(P, n):
    from strands import even
    return even(P, n)
