"""The tiger. Starts from a CC0 tiger mesh (Mint "Bengal Tiger", CC0 1.0), reshapes it into a longer-legged,
leaner cat with raised shoulder blades, a tucked waist and big paws, gives it a working jaw and eyes,
rigs it, adds teeth, tongue, whiskers and fur, and paints the coat.
  blender -b --python tiger.py -- [keep] [notex]"""
import os, sys, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import *
import tigerhead as HD

SOURCE = 'https://mint.gg/free-3d-models/download/bengal-tiger.glb'

# ---- landmarks in the source mesh (feet on y=0, nose +Z, left = +X)
J = dict(hips=(0, .84, -.36), spine=(0, .86, -.14), chest=(0, .87, .08), chest2=(0, .89, .28), neck=(0, .95, .46), neck2=(0, 1.02, .58), head=(0, 1.07, .68), jaw=tuple(HD.HINGE))
LEG = dict(scap=(.13, 1.04, .27), arm=(.16, .74, .42), fore=(.165, .45, .33), wrist=(.145, .16, .345), fpaw=(.148, .06, .41),
           thigh=(.14, .80, -.37), shin=(.16, .46, -.31), hock=(.14, .27, -.545), hpaw=(.145, .06, -.50))
TAIL = [(0, .89, -.50), (0, .84, -.61), (0, .73, -.70), (0, .60, -.77), (0, .47, -.83), (0, .36, -.91), (0, .29, -1.02), (0, .27, -1.15), (0, .30, -1.27)]
FRONT = ('scap', 'arm', 'fore', 'wrist', 'fpaw'); HIND = ('thigh', 'shin', 'hock', 'hpaw')


def source_raw():
    d = read_glb(fetch(SOURCE, 'tiger/bengal-tiger.glb'))
    d['v'] = d['v'] - [0, d['v'][:, 1].min(), 0]
    return d


def source():
    d = source_raw(); return largest(*weld(d['v'], d['t']))


def tail_w(p):
    d = np.min([seg_dist(p, TAIL[i], TAIL[i + 1])[0] for i in range(1, len(TAIL) - 1)], 0)
    return (1 - ss(.08, .12, d)) * ss(-.58, -.64, p[:, 2]) * (1 - ss(.09, .12, np.abs(p[:, 0])))


def ear_w(p):
    q = np.abs(p[:, 0]); e = np.c_[q, p[:, 1:]] - HD.EAR
    return ss(-.01, .05, e @ HD.EARD) * ss(.12, .15, q) * ss(.58, .62, p[:, 2]) * (1 - ss(.74, .77, p[:, 2]))


def stretch(x, a, b, k, soft=.06):
    """Rescale the interval [a,b] by k with soft ends."""
    g = np.linspace(-3, 3, 6001); r = 1 + (k - 1) * ss(a - soft, a + soft, g) * (1 - ss(b - soft, b + soft, g))
    c = np.cumsum(r) * (g[1] - g[0]); c -= np.interp(0, g, c)
    return np.interp(x, g, c)


SCALE = .84
NECK = .26
DROP = .08
LEGK = 1.22
BODYK = 1.62
WIDE = .84
SHIFT = .0


def head_w(p): return ss(.50, .68, p[:, 2]) * ss(.70, .90, p[:, 1])


def warp(p, tw=None):
    o = np.atleast_2d(np.asarray(p, float)); p = o.copy()
    if tw is None: tw = tail_w(o)
    x, y, z = o[:, 0], o[:, 1], o[:, 2]; sg = np.sign(x); ax = np.abs(x)
    hw = head_w(o)
    # a leaner frame
    leg = (1 - ss(.36, .62, y)) * (1 - tw)
    wide = WIDE + (.12) * leg
    p[:, 0] = x * (wide + (1 - wide) * hw)
    # a shallower trunk
    p[:, 1] += .035 * (1 - ss(.5, .95, y)) * ss(.36, .50, y) * (1 - ss(.3, .5, z)) * (1 - tw)
    # big paws
    for c, k in ((V(.148, .0, .40), .26), (V(.145, .0, -.49), .16)):
        w = (1 - ss(.07, .22, y)) * (1 - ss(.12, .2, np.abs(z - c[2]))) * (1 - tw) * ss(.02, .06, ax)
        cc = np.c_[sg * c[0] * (WIDE + .12), np.zeros(len(o)), np.full(len(o), c[2])]
        p = p + (p - cc) * (k * w)[:, None] * [1.2, .7, 1]
    # slightly smaller ears
    ew = ear_w(o); ec = np.c_[sg * HD.EAR[0], np.full(len(o), HD.EAR[1]), np.full(len(o), HD.EAR[2])]
    p = p + (ec - p) * (.12 * ew)[:, None]
    # carry the head lower and further forward
    def bend(p, c, a):
        yy, zz = p[:, 1] - c[0], p[:, 2] - c[1]; co, si = np.cos(a), np.sin(a)
        return np.c_[p[:, 0], c[0] + yy * co - zz * si, c[1] + yy * si + zz * co]
    nw = ss(.28, .66, z) * ss(.55, .95, y)
    p = bend(p, (.90, .40), NECK * nw)
    c2 = bend(np.array([[0, 1.06, .68]]), (.90, .40), NECK)[0]
    p = bend(p, (c2[1], c2[2]), -NECK * .85 * ss(.56, .72, z) * ss(.75, .92, y))
    p = p + (ss(.30, .70, z) * ss(.55, .95, y))[:, None] * [0, -DROP, .05]
    # take the hump off the nape
    hump = ss(.28, .50, z) * (1 - ss(.60, .76, z)) * ss(.98, 1.28, y)
    p[:, 1] -= .07 * hump
    # tucked waist and a dip behind the shoulders
    waist = np.exp(-((z + .12) / .13) ** 2) * (1 - tw)
    p[:, 0] *= 1 - .14 * waist * ss(.4, .55, y)
    p[:, 1] += .075 * waist * (1 - ss(.5, .85, y)) * ss(.40, .50, y)
    p[:, 1] -= .025 * np.exp(-((z - .02) / .14) ** 2) * ss(.8, 1.05, y)
    q = p.copy()
    q[:, 2] = stretch(p[:, 2], -.20, .20, BODYK)
    lift = stretch(.46, .12, .46, LEGK) - .46
    q[:, 1] = stretch(p[:, 1], .12, .46, LEGK) * (1 - tw) + (p[:, 1] + lift) * tw
    q = q * SCALE; q[:, 2] += SHIFT
    return q


def W1(p): return warp(np.atleast_2d(V(p)), np.zeros(1))[0]
def W0(p): p = np.asarray(p, float); return warp(p, np.zeros(len(p)))
def wdir(p, d): p = V(p); return nrm(W1(p + V(d) * .01) - W1(p))


def rig():
    r = Rig(); r.add('root', None, (0, 0, 0)); prev = 'root'
    for n in ('hips', 'spine', 'chest', 'chest2', 'neck', 'neck2', 'head', 'jaw'): prev = r.add(n, prev, J[n])
    r.add('tongue', 'jaw', HD.swing((0, HD.lip(.78) - .012, .78), HD.GAPE)); r.add('tongue2', 'tongue', HD.swing((0, HD.lip(.84) - .012, .84), HD.GAPE))
    for sg, sd in ((1, 'L'), (-1, 'R')):
        m = lambda p: (p[0] * sg, p[1], p[2])
        r.add('ear' + sd, 'head', m(HD.EAR)); r.add('lip' + sd, 'head', m((.06, 1.00, .88))); r.add('brow' + sd, 'head', m((.08, 1.14, .83)))
        for ch, prev in ((FRONT, 'chest2'), (HIND, 'hips')):
            for b in ch: prev = r.add(b + sd, prev, m(LEG[b]))
    prev = 'hips'
    for i, p in enumerate(TAIL[:-1]): prev = r.add(f'tail{i}', prev, p)
    return r


def ends():
    E = dict(hips=(0, .86, -.50), spine=J['chest'], chest=J['chest2'], chest2=J['neck'], neck=J['neck2'], neck2=J['head'], head=(0, 1.04, .92))
    for sg, sd in ((1, 'L'), (-1, 'R')):
        m = lambda p: (p[0] * sg, p[1], p[2])
        for ch, tip in ((FRONT, (.148, .04, .50)), (HIND, (.145, .04, -.41))):
            for i, n in enumerate(ch): E[n + sd] = m(LEG[ch[i + 1]] if i + 1 < len(ch) else tip)
    for i in range(len(TAIL) - 1): E[f'tail{i}'] = TAIL[i + 1]
    return E


def final_rig(r):
    f = Rig(); f.names, f.parent = list(r.names), list(r.parent)
    f.pos = [np.zeros(3) if n == 'root' else warp(p[None], np.array([1. if n.startswith('tail') and n != 'tail0' else 0.]))[0] for n, p in zip(r.names, r.pos)]
    return f


def body_field(head=True):
    v, t = source()
    F = Field.from_mesh(v, t, .009, lo=(-.34, -.03, -1.36), hi=(.34, 1.36, 1.0), fine=((-.26, .84, .62), (.26, 1.33, .97), .0035))
    # drop the old tail
    def untail(P, D):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        edge = np.interp(y, [.6, .75, .85, .95, 1.05], [-.53, -.545, -.565, -.575, -.60])
        return np.maximum(D, np.minimum(edge - z, .11 - x))
    F.edit(untail, (-.4, .6, -1.5), (.4, 1.1, -.5))
    # heavier forelegs
    def bulk(P, D):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        k = .016 * (1 - ss(.45, .65, y)) * ss(.12, .30, y) * ss(.18, .26, z) + .003 * (1 - ss(.45, .6, y)) * (1 - ss(-.3, -.2, z))
        return np.maximum(D - k, -y)
    F.edit(bulk, (-.4, -.1, -.8), (.4, .7, .7))
    redistance(F, (-.4, .3, -.8), (.4, 1.3, .8), .15)
    s = Sculpt()
    s.ball((0, .86, -.52), (.07, .08, .07), .05)                    # tail root
    rad = np.linspace(.052, .034, len(TAIL)); rad[0] = .065
    s.chain(TAIL, rad, .03, n=4)
    for sg in (1, -1):
        # shoulder blades standing proud of the back
        s.ball((sg * .11, 1.045, .27), (.05, .075, .12), .08, rot=R3(-25, 0, sg * -15))
        s.limb((sg * .13, 1.01, .28), (sg * .20, .76, .40), .055, .07, .07)
    F.apply(s)
    if head: HD.shape(F); HD.open_mouth(F)
    return F


def skin(v, t, r):
    W = heat_weights(v, t, r, ends())
    bad = W.sum(1) < .5
    if bad.all(): raise RuntimeError('no weights')
    if bad.any(): W[bad] = transfer(v[~bad], W[~bad], v[bad])
    W = smooth(W, t, 8)
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    def take(mask, bone):
        nonlocal W
        mask = np.clip(mask, 0, 1)[:, None]; W = W * (1 - mask); W[:, r.i(bone)] += mask[:, 0]
    take(ss(.63, .72, z) * ss(.80, .90, y), 'head')
    jw = smooth(HD.jaw_w(v), t, 2); take(jw, 'jaw')
    ew = ear_w(v)
    for sg, sd in ((1, 'L'), (-1, 'R')):
        take(ew * (x * sg > 0), 'ear' + sd)
        lipw = np.exp(-(((v - [.062 * sg, .962, .885]) / [.05, .035, .065]) ** 2).sum(1)) * (1 - jw) * ss(.0, .025, x * sg)
        take(lipw, 'lip' + sd)
        brow = np.exp(-(((v - [.082 * sg, 1.145, .835]) / [.045, .03, .05]) ** 2).sum(1)) * ss(.0, .03, x * sg)
        take(brow * .9, 'brow' + sd)
        for n in LEG: W[:, r.i(n + sd)] *= ss(-.06, .02, x * sg)
    return W / W.sum(1, keepdims=True)


def mouth_w(v):
    """Faces inside the lips."""
    x, z = np.abs(v[:, 0]), v[:, 2]
    m = (1 - ss(.0, .006, HD.cut(v))) * ss(.74, .76, z)
    inner = 1 - ss(HD.jaw_half(z) - .02, HD.jaw_half(z) - .008, x)
    return m * inner * (1 - ss(.888, .900, z + .5 * np.maximum(x - .03, 0)))


def geometry():
    t0 = time.time(); F = body_field(); v, t = F.mesh(); print('field', F.n, len(t), f'{time.time() - t0:.0f}s', flush=True)
    v, t = largest(v, t); v = relax(v, t, 3)
    v, t = reduce(v, t, 90000)
    keep = ss(.62, .72, v[:, 2]) * ss(.84, .92, v[:, 1]) * .25 + .2 * (1 - ss(.08, .16, v[:, 1]))
    v, t = reduce(v, t, 16000, keep); v, t = largest(*weld(v, t, 1e-6)); print('reduced', len(t), f'{time.time() - t0:.0f}s', flush=True)
    r = rig(); W = skin(v, t, r)
    n0 = vnormals(v, t)
    jw = W[:, r.i('jaw')]
    mouth = mouth_w(v)
    tw = tail_w(v); q = warp(v, tw); fr = final_rig(r)
    eyes = []
    for sg in (1, -1):
        c0 = HD.EYE * [sg, 1, 1]; c = W1(c0); d = wdir(c0, HD.EYEN * [sg, 1, 1]); R_ = np.linalg.norm(W1(c0 + [0, HD.EYER, 0]) - c)
        eyes.append(np.r_[c, d, R_])
    n = vnormals(q, t); tree = bvh(q, t)
    ao = smooth(ao_rays(q, n, tree, 24, .35, .003, floor=0.), t, 2)
    hz = W1((0, 1.07, .70))
    src, T, uv = unwrap(q, t, 70, .003, scale=lambda c: 2.6 if c[2] > hz[2] and c[1] > hz[1] - .2 else 1.0)
    # a coarse twin carries the fur shells and casts the shadow
    lq, lt = reduce(q, t, 3200); lq, lt = largest(*weld(lq, lt, 1e-6))
    print('geometry', f'{time.time() - t0:.0f}s', flush=True)
    return dict(v=v, c=HD.closed(v, jw), q=q, t=t, n=n, n0=n0, W=W, ao=ao, mouth=mouth, tw=tw, src=src, T=T, uv=uv, eyes=np.array(eyes), bones=np.array(fr.pos), lq=lq, lt=lt)


def load_geometry(fresh=False):
    f = os.path.join(WORK, 'tiger2_geo.npz')
    if fresh or not os.path.exists(f): np.savez(f, **geometry())
    return dict(np.load(f))


def regions(g):
    r = rig(); W = g['W']; grp = lambda names: sum(W[:, r.i(n)] for n in names)
    both = lambda names: grp([n + s for n in names for s in 'LR'])
    v = g['v']
    head = ss(.58, .68, v[:, 2]) * ss(.78, .88, v[:, 1])
    fleg = np.clip(both(['fore', 'wrist', 'fpaw']) + .5 * both(['arm']), 0, 1) * (1 - ss(.50, .65, v[:, 1]))
    hleg = np.clip(both(['shin', 'hock', 'hpaw']) + .6 * both(['thigh']), 0, 1)
    P = np.array(TAIL); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    best = np.full(len(v), 9.); tu = np.zeros(len(v))
    for i in range(len(P) - 1):
        d, h = seg_dist(v, P[i], P[i + 1]); k = d < best; best[k] = d[k]; tu[k] = ((L[i] + h * (L[i + 1] - L[i])) / L[-1])[k]
    tail = (1 - ss(.08, .11, best)) * ss(-.57, -.63, v[:, 2]) * (1 - ss(.08, .11, np.abs(v[:, 0])))
    return dict(head=head, fleg=fleg, hleg=hleg, tail=tail, tu=tu, mouth=g['mouth'], ear=ear_w(v))


KEYS = ['head', 'fleg', 'hleg', 'tail', 'tu', 'mouth', 'ear']


def pack_attrs(g):
    R = regions(g); return np.c_[g['q'], g['c'], g['n'], g['n0'], np.stack([R[k] for k in KEYS], 1)]


def eval_coat(A):
    import tigercoat
    if not tigercoat.SRC_LOOK: tigercoat.learn(source_raw())
    out = [[], [], [], []]
    for i in range(0, len(A), 150000):
        a = A[i:i + 150000].astype(float); reg = {k: a[:, 12 + j] for j, k in enumerate(KEYS)}
        for o, r in zip(out, tigercoat.coat(a[:, 0:3], a[:, 3:6], nrm(a[:, 6:9]), nrm(a[:, 9:12]), reg)): o.append(r)
    return [np.concatenate(o) for o in out]


# ------------------------------------------------------------------ extras
def warped(part, lower=False):
    f = (lambda p: W0(HD.swing(p, HD.GAPE))) if lower else W0
    for L in part.g.values():
        for k in L:
            o = k.v.copy(); k.v = f(o); k.n = nrm(f(o + k.n * .004) - k.v)
    return part


def tooth(p, a, d, L, r, bend=(0, 0, -.25), sides=7):
    a, d, bend = V(a), nrm(d), V(bend)
    pts = [a - d * L * .35, a, a + (d * .5 + bend * .2) * L, a + (d + bend) * L]
    p.tube(pts, [r * 1.05, r, r * .62, r * .08], sides, smooth=2 if sides > 5 else 0)


def mouth_parts(body, fr):
    """Teeth and tongue, laid out with the mouth closed."""
    up, lo = Part(), Part()
    ivory = Mat('#eadcb8', .25); gum = Mat('#9a5250', .3)
    U = lambda z: float(HD.lip(z)) + .010; Lw = lambda z: float(HD.lip(z)) - .008
    dn = (0, -1, .05); upd = (0, 1, .2)
    for sg in (1, -1):
        up.m(ivory); lo.m(ivory)
        tooth(up, (sg * .044, U(.884) - .002, .884), (sg * .08, -1, .12), .058, .0115, (0, 0, -.28))
        tooth(lo, (sg * .032, Lw(.892) + .002, .892), (sg * .12, 1, .32), .040, .009, (0, 0, -.3))
        for i in range(3):
            x = sg * (.006 + i * .010)
            tooth(up, (x, U(.898), .898 - i * .002), dn, .015, .0042, (0, 0, 0), 5)
            tooth(lo, (x * .75, Lw(.896), .896 - i * .002), upd, .012, .0036, (0, 0, 0), 5)
        for i in range(3):
            z = .858 - i * .022; x = sg * (HD.jaw_half(z) - .028)
            tooth(up, (x, U(z) + .006, z), dn, .018 + i * .003, .0075, (0, 0, 0), 5)
            tooth(lo, (x * .92, Lw(z) - .004, z), upd, .016, .0065, (0, 0, 0), 5)
        arc = [(.0, .900), (.02, .896), (.044, .884), (.054, .858), (.058, .836), (.062, .81)]
        up.m(gum); up.tube([(sg * x, U(z) + .007, z) for x, z in arc], .008, 6, smooth=2)
        lo.m(gum); lo.tube([(sg * x * .85, Lw(z - .002) - .005, z - .002) for x, z in arc], .007, 6, smooth=2)
    body.part('hard', warped(up), 'head'); body.part('hard', warped(lo, True), 'jaw')
    tg = Part(); tg.m(Mat('#c07070', .35)); G = []
    for i, z in enumerate(np.linspace(.77, .884, 10)):
        u = i / 9; w = .036 * (1 - max(0, u - .65) ** 2 * 7) + .002; h = .009 * (1 - .5 * u)
        a = np.linspace(0, 2 * PI, 10, endpoint=False)
        G.append(np.c_[w * np.cos(a), Lw(z) - .002 + h * np.sin(a) - .003 * np.exp(-(np.cos(a) * 4) ** 2) * (np.sin(a) > 0), np.full(10, z)])
    tg.solid(np.array(G)); warped(tg, True)
    z0, z1 = fr['tongue'][2], fr['tongue2'][2]
    def tw(v):
        k = ss(z0, z1 + .01, v[:, 2]); W = np.zeros((len(v), len(fr.names))); W[:, fr.i('tongue')] = 1 - k; W[:, fr.i('tongue2')] = k; return W
    body.part('hard', tg, None, tw)


def whiskers(body, g, fr):
    rng = np.random.default_rng(5); tree = bvh(g['q'], g['t'])
    for sg, sd in ((1, 'L'), (-1, 'R')):
        p = Part(); p.m(Mat('#e6e0d6', .5)); roots = []
        def strand(o, d, L, sag, r):
            loc, _, fi, _ = tree.find_nearest(W1(o).tolist()); o = np.array(loc) - [sg * .003, 0, .003]
            pts = [o + nrm(d) * L * u + V(sag) * u * u for u in np.linspace(0, 1, 5)]
            n0 = sum(len(k.v) for k in p.g.get('kit', []))
            p.tube(pts, [r, r * .8, r * .5, r * .15], 3, caps=False)
            roots.append((n0, g['W'][g['t'][fi][0]]))
        for i in range(12):
            r_, c_ = i % 4, i // 4
            L = rng.uniform(.12, .18) * (1 - .07 * r_)
            strand((sg * (.045 + c_ * .016), .966 + r_ * .0105 + c_ * .003, .93 - c_ * .012), [sg * 1., (r_ - 1.6) * .2 + rng.normal(0, .05), .40 - c_ * .16], L, (0, -.025, -.03), .0015)
        for i in range(3):
            strand((sg * (.07 + i * .012), 1.16, .85), [sg * .6, .8, .2], .05, (sg * .02, 0, 0), .0009)
        A = p.arrays('kit'); W = np.zeros((len(A['v']), len(fr.names)))
        for i, (n0, w) in enumerate(roots): W[n0:roots[i + 1][0] if i + 1 < len(roots) else None] = w
        body.add('whisker', A['v'], A['n'], A['t'], W, None, np.c_[A['c'], A['ao']], np.c_[A['s'][:, :2], np.zeros((len(A['v']), 2))])


def fur_len(g, R):
    """Coat length 0..1 (1 = 5 cm) and the direction it lies."""
    v, q, n = g['v'], g['q'], g['n']; sx, sy, sz = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    legs = np.clip(R['fleg'] + R['hleg'], 0, 1)
    L = np.full(len(v), .30)
    L += .45 * (1 - ss(-.7, -.1, n[:, 1])) * (1 - legs)                       # belly
    L += .35 * ss(.40, .55, sz) * (1 - ss(.9, 1.05, sy)) * ss(.55, .7, sy)     # chest and throat
    L = L * (1 - R['fleg']) + .24 * R['fleg']; L = L * (1 - R['hleg'] * .7) + .26 * R['hleg'] * .7
    L += .35 * R['hleg'] * ss(.35, .5, sy) * (1 - ss(-.50, -.40, sz))          # back of the thigh
    L += .2 * R['fleg'] * ss(.25, .4, sy) * (1 - ss(.28, .33, sz))             # elbow
    ruff = ss(.12, .18, sx) * ss(.58, .66, sz) * (1 - ss(.76, .82, sz)) * (1 - ss(1.10, 1.17, sy)) * ss(.84, .92, sy)
    hl = .12 + .85 * ruff + .35 * (1 - ss(.89, .93, sy))
    L = L * (1 - R['head']) + hl * R['head']
    L = L * (1 - R['tail']) + .32 * R['tail']
    L *= 1 - .6 * R['ear']
    L *= ss(.0, .06, q[:, 1]) * .7 + .3
    D = np.tile([0, -.45, -1.], (len(v), 1))
    D = D * (1 - legs[:, None]) + legs[:, None] * [0, -1, -.3]
    hd = nrm(np.c_[v[:, 0] * 6, (sy - 1.06) * 2 - .4, np.full(len(v), -1.)])
    hd = hd * (1 - ruff[:, None]) + ruff[:, None] * nrm(np.c_[np.sign(v[:, 0]) * .8, np.full(len(v), -.8), np.full(len(v), -.6)])
    D = D * (1 - R['head'][:, None]) + hd * R['head'][:, None]
    D = D * (1 - R['tail'][:, None]) + R['tail'][:, None] * [0, -.5, -.8]
    D = nrm(D - n * (D * n).sum(1, keepdims=True))
    return np.clip(L, 0, 1), D, ruff


def tufts(body, g, L, D, want, K, length, width, lift=(.2, .5), seed=21, seg=2, col=None):
    """Cards of longer hair that break up the outline."""
    rng = np.random.default_rng(seed); src, T, uv = g['src'], g['T'], g['uv']
    q, n = g['q'][src], g['n'][src]
    a, b, c = q[T[:, 0]], q[T[:, 1]], q[T[:, 2]]
    ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) * want[src][T].mean(1)
    idx = rng.choice(len(T), K, p=ar / ar.sum())
    if col is not None:   # tufts rooted on a stripe edge read as flecks; keep to even patches
        lum = col[src][T].mean(2); ar = ar * (1 - ss(.08, .25, lum.max(1) - lum.min(1))) + 1e-12
        idx = rng.choice(len(T), K, p=ar / ar.sum())
    V_, N_, U_, C_, A_, W_, T_ = [], [], [], [], [], [], []
    us = np.linspace(0, 1, seg + 1); tri0 = gridtri(seg + 1, 2)
    for j, f in enumerate(idx):
        w = rng.dirichlet([2, 2, 2]); tri = T[f]; o = src[tri[0]]
        P = w @ q[tri]; N = nrm(w @ n[tri]); d = nrm(w @ D[src[tri]]); l = w @ L[src[tri]]
        ln = (length[0] + length[1] * l) * rng.uniform(.7, 1.3); wd = (width[0] + width[1] * l) * rng.uniform(.8, 1.2)
        side = nrm(np.cross(N, d) + rng.normal(0, .3, 3)); lf = rng.uniform(*lift)
        for u in us:
            ctr = P + (d + N * lf * (1 - u * .6)) * ln * u - N * .005
            V_ += [ctr - side * wd * (1 - .4 * u) / 2, ctr + side * wd * (1 - .4 * u) / 2]
        k = 2 * len(us)
        N_ += [nrm(N + d * .2)] * k; U_ += [w @ uv[tri]] * k; C_ += [[1, 1, 1, .15 + .85 * g['ao'][o]]] * k
        sd = rng.random(); A_ += [[u, s_, sd, 0] for u in us for s_ in (0, 1)]
        W_ += [g['W'][o]] * k; T_ += (tri0 + j * k).tolist()
    body.add('tuft', V_, N_, T_, np.array(W_), U_, C_, A_)


def proxy(body, g, L, D):
    """The coarse twin of the coat. Each face borrows its texture from one island of the coat's atlas."""
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    src, T, uv = g['src'], g['T'], g['uv']; P = g['q'][src]
    A = sp.coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (len(P), len(P)))
    _, isl = cg.connected_components(A, directed=False)
    S, SU, SI = points_on(P, T, 300000, 3, uv, isl.astype(float))
    SI = np.round(SI).astype(int)
    lq, lt = g['lq'], g['lt']
    _, near = cKDTree(g['q']).query(lq)
    lL = transfer(g['q'], L[:, None], lq)[:, 0]
    C = lq[lt].mean(1); tree = cKDTree(S)
    _, ci = tree.query(C); face_isl = SI[ci]
    order = np.argsort(SI); bounds = np.searchsorted(SI[order], np.arange(isl.max() + 2))
    fuv = np.zeros((len(lt), 3, 2))
    for i in np.unique(face_isl):
        sel = order[bounds[i]:bounds[i + 1]]; m = np.nonzero(face_isl == i)[0]
        Q = lq[lt[m]]; d, j = cKDTree(S[sel]).query(Q.reshape(-1, 3)); d = d.reshape(-1, 3); U = SU[sel[j]].reshape(-1, 3, 2)
        # a face that straddles a seam keeps to the part of the island it covers
        cu = SU[ci[m]][:, None]; k = np.clip(1 - (d - .006) / .02, .15, 1)[..., None]
        fuv[m] = cu + (U - cu) * k
    key = np.c_[lt.ravel(), np.round(fuv.reshape(-1, 2) * 4096)]
    uk, inv = np.unique(key, axis=0, return_inverse=True); luv = uk[:, 1:] / 4096; uk = uk.astype(int)
    vi = uk[:, 0]; o = near[vi]
    ln = nrm(transfer(g['q'], g['n'], lq))
    lD = nrm(transfer(g['q'], D, lq))
    body.add('shell', lq[vi], ln[vi], inv.reshape(-1, 3), g['W'][o], luv, np.c_[lD[vi] * .5 + .5, g['ao'][o]], np.c_[lL[vi], np.zeros((len(vi), 3))])


def bake(g, S=2048):
    f = os.path.join(WORK, f'tiger2_rast{S}.npz'); A = pack_attrs(g)[g['src']]
    key = float(g['uv'].sum() + g['q'].sum() + A[:, 12:].sum()); R = None
    if os.path.exists(f):
        z = np.load(f)
        if abs(float(z['key']) - key) < 1e-6: R, hit = z['R'], z['hit']
    if R is None: R, hit = raster(g['uv'], g['T'], A, S); R = R[hit]; np.savez(f, R=R, hit=hit, key=key)
    col, rough, fur, white = eval_coat(R)
    img = np.zeros((S, S, 3), np.float32); img[hit] = col; webp(dilate(img, hit), 'tiger.webp', 86)
    q = R[:, :3].astype(float)
    H = np.zeros((S, S), np.float32); H[hit] = fbm(q * [1.6, 1.6, .35], 160, 2, 31) + .4 * fbm(q, 60, 2, 32); H = dilate(H, hit)
    Rg = np.zeros((S, S), np.float32); Rg[hit] = rough; Rg = dilate(Rg, hit)
    half = lambda a: a.reshape(S // 2, 2, S // 2, 2).mean((1, 3))
    webp(np.dstack([normal_from_height(half(H), 2.0) * .5 + .5, half(Rg)]), 'tiger_n.webp', 80)


def build(fresh=False, tex=True):
    g = load_geometry(fresh)
    r = rig(); fr = Rig(); fr.names, fr.parent, fr.pos = r.names, r.parent, list(g['bones'])
    if tex: bake(g)
    R = regions(g); L, D, ruff = fur_len(g, R)
    col, _, fur, _ = eval_coat(pack_attrs(g)); L = L * fur
    body = Body('tiger', fr); s = g['src']
    body.add('coat', g['q'][s], g['n'][s], g['T'], g['W'][s], g['uv'], np.c_[D[s] * .5 + .5, g['ao'][s]], np.c_[L[s], np.zeros((len(s), 3))])
    proxy(body, g, L, D)
    for e, sg in zip(g['eyes'], (1, -1)): eyeball(body, fr, e[:3], e[3:6], e[6], sg, HD.TILT)
    mouth_parts(body, fr); whiskers(body, g, fr)
    ok = (L > .15) & (R['ear'] < .3)
    tufts(body, g, L, D, ruff ** 2 * ok, 600, (.025, .04), (.012, .012), (.2, .45), 21, 2, col)
    tufts(body, g, L, D, (ss(.5, .7, L) * (1 - ruff)) * ok, 600, (.02, .03), (.012, .012), (.1, .28), 22, 2, col)
    tufts(body, g, L, D, ((1 - R['head']) * (1 - ss(.45, .6, L)) * ss(.08, .15, g['q'][:, 1])) * ok, 1200, (.02, .025), (.012, .01), (.2, .4), 23, 1, col)
    e = g['eyes'][0]; r3 = lambda p: [round(float(x), 3) for x in p]
    body.extra = dict(eye=r3((0, e[1], e[2])), mouth=r3(W1((0, .95, .90))), jawShut=-HD.GAPE)
    body.save('tiger.glb')


if __name__ == '__main__':
    a = args(); build('keep' not in a, 'notex' not in a)
