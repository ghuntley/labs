"""The tiger. Starts from a CC0 big-cat mesh (Mint "African Lioness", CC0 1.0), rebuilds it as a heavier
Bengal tiger with a broad head, cheek ruffs and a working jaw, rigs it, adds eyes, teeth, tongue, whiskers
and fur tufts, and paints the coat.
  blender -b --python tiger.py -- [keep] [notex]"""
import os, sys, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import *
import tigerhead as HD

SOURCE = 'https://mint.gg/free-3d-models/download/african-lioness.glb'

# ---- landmarks in the source mesh (feet on y=0, nose +Z, left = +X)
J = dict(hips=(0, .88, -.42), spine=(0, .90, -.16), chest=(0, .91, .10), chest2=(0, .93, .34), neck=(0, 1.00, .50), neck2=(0, 1.12, .60), head=(0, 1.22, .68), jaw=tuple(HD.HINGE))
LEG = dict(scap=(.13, 1.06, .34), arm=(.17, .78, .47), fore=(.175, .52, .37), wrist=(.165, .17, .41), fpaw=(.168, .06, .47),
           thigh=(.14, .84, -.42), shin=(.16, .54, -.31), hock=(.155, .30, -.57), hpaw=(.165, .06, -.48))
TAIL = [(0, .92, -.56), (0, .86, -.66), (0, .75, -.74), (0, .62, -.80), (0, .49, -.86), (0, .38, -.94), (0, .31, -1.05), (0, .29, -1.18), (0, .32, -1.30)]
FRONT = ('scap', 'arm', 'fore', 'wrist', 'fpaw'); HIND = ('thigh', 'shin', 'hock', 'hpaw')


def source():
    d = read_glb(fetch(SOURCE, 'tiger/african-lioness.glb'))
    v = d['v'] - [0, d['v'][:, 1].min(), 0]
    w, t = largest(*weld(v, d['t']))
    return w, t


def tail_w(p):
    d = np.min([seg_dist(p, TAIL[i], TAIL[i + 1])[0] for i in range(1, len(TAIL) - 1)], 0)
    return (1 - ss(.06, .10, d)) * ss(-.585, -.63, p[:, 2]) * (1 - ss(.07, .1, np.abs(p[:, 0])))


def ear_w(p):
    q = np.abs(p[:, 0]); e = np.c_[q, p[:, 1:]] - HD.EAR
    return ss(.0, .06, e @ nrm([.6, 1, 0])) * ss(.11, .15, q) * ss(.62, .65, p[:, 2]) * (1 - ss(.75, .78, p[:, 2]))


def stretch(x, a, b, k, soft=.06):
    """Rescale the interval [a,b] by k with soft ends."""
    g = np.linspace(-3, 3, 6001); r = 1 + (k - 1) * ss(a - soft, a + soft, g) * (1 - ss(b - soft, b + soft, g))
    c = np.cumsum(r) * (g[1] - g[0]); c -= np.interp(0, g, c)
    return np.interp(x, g, c)


HEADC = V(0, 1.22, .74)
SCALE = .86
NECK = .42
LEGK = .98
SHIFT = .0


def head_w(p): return ss(.50, .68, p[:, 2]) * ss(.80, 1.0, p[:, 1])


def warp(p, tw=None):
    o = np.atleast_2d(np.asarray(p, float)); p = o.copy()
    if tw is None: tw = tail_w(o)
    x, y, z = o[:, 0], o[:, 1], o[:, 2]; sg = np.sign(x)
    # smaller ears
    ew = ear_w(o); ec = np.c_[sg * HD.EAR[0], np.full(len(o), HD.EAR[1]), np.full(len(o), HD.EAR[2])]
    p = p + (ec - p) * (.22 * ew)[:, None]
    # broader, larger head carried lower and further forward
    hw = head_w(o)[:, None]
    p = p + (p - HEADC) * hw * [.08, .03, .05]
    # bend the neck forward about its base, then level the head again
    def bend(p, c, a):
        yy, zz = p[:, 1] - c[0], p[:, 2] - c[1]; co, si = np.cos(a), np.sin(a)
        return np.c_[p[:, 0], c[0] + yy * co - zz * si, c[1] + yy * si + zz * co]
    nw = ss(.30, .66, z) * ss(.62, 1.05, y)
    p = bend(p, (.92, .42), NECK * nw)
    c2 = bend(np.array([[0, 1.20, .68]]), (.92, .42), NECK)[0]
    p = bend(p, (c2[1], c2[2]), -NECK * .9 * ss(.56, .72, z) * ss(.85, 1.02, y))
    p = p + (ss(.30, .70, z) * ss(.62, 1.05, y))[:, None] * [0, -.08, .02]
    # take the hump off the nape
    hump = ss(.25, .45, z) * (1 - ss(.58, .74, z)) * ss(1.0, 1.35, y)
    p[:, 1] -= .07 * hump
    q = p.copy()
    q[:, 2] = stretch(p[:, 2], -.22, .22, 1.42)
    lift = stretch(.50, .14, .50, LEGK) - .50
    q[:, 1] = stretch(p[:, 1], .14, .50, LEGK) * (1 - tw) + (p[:, 1] + lift) * tw
    # fill out the tucked loin a little
    q[:, 1] -= .04 * ss(-.36, -.2, z) * (1 - ss(-.05, .1, z)) * (1 - ss(.6, .85, y)) * ss(.45, .58, y) * (1 - ss(.1, .2, np.abs(x)))
    q = q * SCALE; q[:, 2] += SHIFT
    return q


def W1(p): return warp(np.atleast_2d(V(p)), np.zeros(1))[0]
def W0(p): p = np.asarray(p, float); return warp(p, np.zeros(len(p)))
def wdir(p, d): p = V(p); return nrm(W1(p + V(d) * .01) - W1(p))


def rig():
    r = Rig(); r.add('root', None, (0, 0, 0)); prev = 'root'
    for n in ('hips', 'spine', 'chest', 'chest2', 'neck', 'neck2', 'head', 'jaw'): prev = r.add(n, prev, J[n])
    r.add('tongue', 'jaw', HD.swing((0, HD.lip(.80) - .012, .80), HD.GAPE)); r.add('tongue2', 'tongue', HD.swing((0, HD.lip(.86) - .012, .86), HD.GAPE))
    for sg, sd in ((1, 'L'), (-1, 'R')):
        m = lambda p: (p[0] * sg, p[1], p[2])
        r.add('ear' + sd, 'head', m(HD.EAR)); r.add('lip' + sd, 'head', m((.06, 1.15, .89)))
        for ch, prev in ((FRONT, 'chest2'), (HIND, 'hips')):
            for b in ch: prev = r.add(b + sd, prev, m(LEG[b]))
    prev = 'hips'
    for i, p in enumerate(TAIL[:-1]): prev = r.add(f'tail{i}', prev, p)
    return r


def ends():
    E = dict(hips=(0, .90, -.56), spine=J['chest'], chest=J['chest2'], chest2=J['neck'], neck=J['neck2'], neck2=J['head'], head=(0, 1.2, .92))
    for sg, sd in ((1, 'L'), (-1, 'R')):
        m = lambda p: (p[0] * sg, p[1], p[2])
        for ch, tip in ((FRONT, (.168, .04, .57)), (HIND, (.165, .04, -.37))):
            for i, n in enumerate(ch): E[n + sd] = m(LEG[ch[i + 1]] if i + 1 < len(ch) else tip)
    for i in range(len(TAIL) - 1): E[f'tail{i}'] = TAIL[i + 1]
    return E


def final_rig(r):
    f = Rig(); f.names, f.parent = list(r.names), list(r.parent)
    f.pos = [np.zeros(3) if n == 'root' else warp(p[None], np.array([1. if n.startswith('tail') and n != 'tail0' else 0.]))[0] for n, p in zip(r.names, r.pos)]
    return f


def body_field():
    v, t = source()
    F = Field.from_mesh(v, t, .009, lo=(-.33, -.03, -1.40), hi=(.33, 1.50, 1.02), fine=((-.24, .96, .62), (.24, 1.47, .98), .004))
    # drop the old tail
    def untail(P, D):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        edge = np.interp(y, [.25, .4, .5, .6, .75, .9, 1.0], [-.70, -.62, -.575, -.575, -.585, -.595, -.62])
        return np.maximum(D, np.minimum(edge - z, .075 - x))
    F.edit(untail, (-.4, .2, -1.5), (.4, 1.1, -.55))
    # heavier build: thicker forelegs and haunches
    def bulk(P, D):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        k = .003 + .007 * (1 - ss(.45, .7, y)) * ss(.25, .35, z) + .004 * (1 - ss(.5, .7, y)) * (1 - ss(-.4, -.25, z))
        k = k * (1 - ss(.55, .65, z) * ss(.9, 1.0, y))
        return np.maximum(D - k, -y)
    F.edit(bulk, (-.4, -.1, -.8), (.4, 1.3, .7))
    redistance(F, (-.4, .4, -.8), (.4, 1.3, .8), .15)
    s = Sculpt()
    s.ball((0, .70, -.12), (.13, .10, .24), .08)                    # belly fold
    s.ball((0, .86, -.56), (.07, .08, .07), .05)                    # tail root
    rad = np.linspace(.052, .034, len(TAIL)); rad[0] = .065
    s.chain(TAIL, rad, .03, n=4)
    s.ball((0, 1.02, .61), (.10, .12, .10), .07, rot=R3(-35))       # throat
    F.apply(s)
    HD.shape(F); HD.open_mouth(F)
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
    take(ss(.64, .73, z) * ss(.90, 1.0, y), 'head')
    jw = smooth(HD.jaw_w(v), t, 2); take(jw, 'jaw')
    ew = ear_w(v)
    for sg, sd in ((1, 'L'), (-1, 'R')):
        take(ew * (x * sg > 0), 'ear' + sd)
        lip = np.exp(-(((v - [.055 * sg, 1.105, .905]) / [.05, .04, .06]) ** 2).sum(1)) * (1 - jw) * ss(.0, .02, x * sg)
        take(lip, 'lip' + sd)
        for n in LEG: W[:, r.i(n + sd)] *= ss(-.06, .02, x * sg)
    return W / W.sum(1, keepdims=True)


def geometry():
    t0 = time.time(); F = body_field(); v, t = F.mesh(); print('field', F.n, len(t), f'{time.time() - t0:.0f}s', flush=True)
    v, t = largest(v, t); v = relax(v, t, 3)
    keep = ss(.6, .72, v[:, 2]) * ss(.92, 1.0, v[:, 1])
    v, t = reduce(v, t, 90000); keep = ss(.6, .72, v[:, 2]) * ss(.92, 1.0, v[:, 1])
    v, t = reduce(v, t, 24000, keep * .5); v, t = largest(*weld(v, t, 1e-6)); print('reduced', len(t), f'{time.time() - t0:.0f}s', flush=True)
    r = rig(); W = skin(v, t, r)
    n0 = vnormals(v, t)
    jw = W[:, r.i('jaw')] + W[:, r.i('tongue')] + W[:, r.i('tongue2')]
    mouth = (1 - ss(.0, .006, HD.cut(v))) * ss(.76, .78, v[:, 2])
    # only the faces inside the lips count as mouth
    inner = 1 - ss(HD.jaw_half(v[:, 2]) - .016, HD.jaw_half(v[:, 2]) - .006, np.abs(v[:, 0]))
    mouth = mouth * inner * (1 - ss(.900, .912, v[:, 2]))
    tw = tail_w(v); q = warp(v, tw); fr = final_rig(r)
    eyes = []
    for sg in (1, -1):
        c0 = HD.EYE * [sg, 1, 1]; c = W1(c0); d = wdir(c0, HD.EYEN * [sg, 1, 1]); R_ = np.linalg.norm(W1(c0 + [0, HD.EYER, 0]) - c)
        eyes.append(np.r_[c, d, R_])
    n = vnormals(q, t); tree = bvh(q, t)
    ao = smooth(ao_rays(q, n, tree, 24, .35, .003, floor=0.), t, 2)
    hz = W1((0, 1.2, .68))
    src, T, uv = unwrap(q, t, 70, .003, scale=lambda c: 2.4 if c[2] > hz[2] and c[1] > hz[1] - .25 else 1.0)
    print('geometry', f'{time.time() - t0:.0f}s', flush=True)
    return dict(v=v, c=HD.closed(v, jw), q=q, t=t, n=n, n0=n0, W=W, ao=ao, mouth=mouth, tw=tw, src=src, T=T, uv=uv, eyes=np.array(eyes), bones=np.array(fr.pos))


def load_geometry(fresh=False):
    f = os.path.join(WORK, 'tiger_geo.npz')
    if fresh or not os.path.exists(f): np.savez(f, **geometry())
    return dict(np.load(f))


def regions(g):
    r = rig(); W = g['W']; grp = lambda names: sum(W[:, r.i(n)] for n in names)
    both = lambda names: grp([n + s for n in names for s in 'LR'])
    v = g['v']
    head = ss(.56, .66, v[:, 2]) * ss(.88, .98, v[:, 1])
    fleg = np.clip(both(['fore', 'wrist', 'fpaw']) + .5 * both(['arm']), 0, 1) * (1 - ss(.55, .7, v[:, 1]))
    hleg = np.clip(both(['shin', 'hock', 'hpaw']) + .6 * both(['thigh']), 0, 1)
    P = np.array(TAIL); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    best = np.full(len(v), 9.); tu = np.zeros(len(v))
    for i in range(len(P) - 1):
        d, h = seg_dist(v, P[i], P[i + 1]); k = d < best; best[k] = d[k]; tu[k] = ((L[i] + h * (L[i + 1] - L[i])) / L[-1])[k]
    tail = (1 - ss(.07, .1, best)) * ss(-.60, -.66, v[:, 2])
    return dict(head=head, fleg=fleg, hleg=hleg, tail=tail, tu=tu, mouth=g['mouth'], ear=ear_w(v))


KEYS = ['head', 'fleg', 'hleg', 'tail', 'tu', 'mouth', 'ear']


def pack_attrs(g):
    R = regions(g); return np.c_[g['q'], g['c'], g['n'], g['n0'], np.stack([R[k] for k in KEYS], 1)]


def eval_coat(A):
    import tigercoat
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


def tooth(p, a, d, L, r, bend=(0, 0, -.25)):
    a, d, bend = V(a), nrm(d), V(bend)
    pts = [a - d * L * .35, a, a + (d * .5 + bend * .2) * L, a + (d + bend) * L]
    p.tube(pts, [r * 1.05, r, r * .62, r * .08], 8, smooth=3)


def mouth_parts(body, fr):
    """Teeth and tongue, laid out with the mouth closed."""
    up, lo = Part(), Part()
    ivory = Mat('#e6d8b4', .25); gum = Mat('#8a4a48', .3)
    U = lambda z: float(HD.lip(z)) + .010; Lw = lambda z: float(HD.lip(z)) - .008
    dn = (0, -1, .05); upd = (0, 1, .2)
    for sg in (1, -1):
        up.m(ivory); lo.m(ivory)
        tooth(up, (sg * .046, U(.898) - .004, .898), (sg * .06, -1, .10), .062, .012, (0, 0, -.28))
        tooth(lo, (sg * .034, Lw(.908) + .003, .908), (sg * .10, 1, .30), .042, .0095, (0, 0, -.3))
        for i in range(3):
            x = sg * (.006 + i * .010)
            tooth(up, (x, U(.912), .912 - i * .002), dn, .016, .0044, (0, 0, 0))
            tooth(lo, (x * .75, Lw(.912), .912 - i * .002), upd, .013, .0038, (0, 0, 0))
        for i in range(3):
            z = .870 - i * .02; x = sg * (HD.jaw_half(z) - .022)
            tooth(up, (x, U(z) + .006, z), dn, .02 + i * .003, .0075, (0, 0, 0))
            tooth(lo, (x * .92, Lw(z) - .004, z), upd, .017, .0065, (0, 0, 0))
        arc = [(.0, .914), (.02, .910), (.046, .898), (.054, .870), (.058, .845), (.060, .815)]
        up.m(gum); up.tube([(sg * x, U(z) + .007, z) for x, z in arc], .008, 6, smooth=3)
        lo.m(gum); lo.tube([(sg * x * .85, Lw(z + .002) - .005, z + .002) for x, z in arc], .007, 6, smooth=3)
    body.part('hard', warped(up), 'head'); body.part('hard', warped(lo, True), 'jaw')
    tg = Part(); tg.m(Mat('#b86a68', .35)); G = []
    for i, z in enumerate(np.linspace(.79, .898, 12)):
        u = i / 11; w = .034 * (1 - max(0, u - .65) ** 2 * 7) + .002; h = .008 * (1 - .5 * u)
        a = np.linspace(0, 2 * PI, 12, endpoint=False)
        G.append(np.c_[w * np.cos(a), Lw(z) - .002 + h * np.sin(a) - .003 * np.exp(-(np.cos(a) * 4) ** 2) * (np.sin(a) > 0), np.full(12, z)])
    tg.solid(np.array(G)); warped(tg, True)
    z0, z1 = fr['tongue'][2], fr['tongue2'][2]
    def tw(v):
        k = ss(z0, z1 + .01, v[:, 2]); W = np.zeros((len(v), len(fr.names))); W[:, fr.i('tongue')] = 1 - k; W[:, fr.i('tongue2')] = k; return W
    body.part('hard', tg, None, tw)


def eyeball(body, fr, c, d, R_, sg, tilt, bone='head'):
    B = look(d) @ rotZ(sg * tilt)
    th = np.linspace(0, 1.9, 12)[:, None]; ph = np.linspace(0, 2 * PI, 25)[None]
    L = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th) + 0 * ph], -1).reshape(-1, 3)
    uv = np.c_[L[:, 0] * sg, L[:, 1]] * .5 + .5       # +u points outward on both eyes
    T = gridtri(12, 25); v = c + (L * R_) @ B.T; n = L @ B.T
    fn = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]])
    if (fn * n[T[:, 0]]).sum() < 0: T = T[:, ::-1]
    body.add('eye', v, n, T, fr.rigid(len(v), bone), uv, aux=[1. if sg > 0 else 0., 0, 0, 0])


def whiskers(body, tree):
    rng = np.random.default_rng(5); p = Part(); p.m(Mat('#f0ece4', .5))
    for sg in (1, -1):
        for i in range(12):
            r_, c_ = i % 4, i // 4
            o = np.array(tree.find_nearest(W1((sg * (.04 + c_ * .016), 1.108 + r_ * .0105 + c_ * .002, .93)).tolist())[0]) - [sg * .004, 0, .004]
            L = rng.uniform(.11, .17) * (1 - .08 * r_); d = nrm([sg * 1., (r_ - 1.8) * .16 + rng.normal(0, .05), .35 - c_ * .15])
            pts = [o + d * L * u + V(0, -.03 * u * u, -.03 * u * u) for u in np.linspace(0, 1, 6)]
            p.tube(pts, [.0011, .0009, .0006, .0002], 3, caps=False)
        for i in range(3):
            o = np.array(tree.find_nearest(W1((sg * (.07 + i * .012), 1.315, .86)).tolist())[0])
            d = nrm([sg * .6, .8, .2]); p.tube([o + d * .05 * u + V(sg * .02 * u * u, 0, 0) for u in np.linspace(0, 1, 4)], [.0007, .0002], 3, caps=False)
    body.part('hard', p, 'head')


def fur_len(g, R):
    """Coat length 0..1 (1 = 4 cm) and the direction it lies."""
    v, q, n = g['v'], g['q'], g['n']; sx, sy, sz = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    legs = np.clip(R['fleg'] + R['hleg'], 0, 1)
    L = np.full(len(v), .26)
    L += .4 * (1 - ss(-.7, -.2, n[:, 1])) * (1 - legs)
    L += .35 * ss(.40, .55, sz) * (1 - ss(1.0, 1.15, sy)) * ss(.6, .75, sy)
    L = L * (1 - R['fleg']) + .2 * R['fleg']; L = L * (1 - R['hleg'] * .7) + .22 * R['hleg'] * .7
    L += .3 * R['hleg'] * ss(.4, .55, sy) * (1 - ss(-.52, -.42, sz))
    ruff = ss(.11, .17, sx) * ss(.60, .67, sz) * (1 - ss(.79, .85, sz)) * (1 - ss(1.25, 1.31, sy)) * ss(1.0, 1.06, sy)
    hl = .13 + .8 * ruff + .25 * (1 - ss(1.03, 1.07, sy))
    L = L * (1 - R['head']) + hl * R['head']
    L = L * (1 - R['tail']) + .28 * R['tail']
    L *= ss(.0, .06, q[:, 1]) * .7 + .3
    D = np.tile([0, -.45, -1.], (len(v), 1))
    D = D * (1 - legs[:, None]) + legs[:, None] * [0, -1, -.3]
    hd = nrm(np.c_[v[:, 0] * 6, (sy - 1.2) * 2 - .4, np.full(len(v), -1.)])
    hd = hd * (1 - ruff[:, None]) + ruff[:, None] * nrm(np.c_[np.sign(v[:, 0]) * .8, np.full(len(v), -.8), np.full(len(v), -.6)])
    D = D * (1 - R['head'][:, None]) + hd * R['head'][:, None]
    D = D * (1 - R['tail'][:, None]) + R['tail'][:, None] * [0, -.5, -.8]
    D = nrm(D - n * (D * n).sum(1, keepdims=True))
    return np.clip(L, 0, 1), D, ruff


def tufts(body, g, L, D, want, K=1800, length=(.02, .045), width=(.012, .014), seed=21):
    """Cards of longer hair."""
    rng = np.random.default_rng(seed); src, T, uv = g['src'], g['T'], g['uv']
    q, n = g['q'][src], g['n'][src]
    a, b, c = q[T[:, 0]], q[T[:, 1]], q[T[:, 2]]
    ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) * want[src][T].mean(1)
    idx = rng.choice(len(T), K, p=ar / ar.sum())
    V_, N_, U_, C_, A_, W_, T_ = [], [], [], [], [], [], []
    for j, f in enumerate(idx):
        w = rng.dirichlet([2, 2, 2]); tri = T[f]; o = src[tri[0]]
        P = w @ q[tri]; N = nrm(w @ n[tri]); d = nrm(w @ D[src[tri]]); l = w @ L[src[tri]]
        ln = (length[0] + length[1] * l) * rng.uniform(.7, 1.3); wd = width[0] + width[1] * l
        side = nrm(np.cross(N, d) + rng.normal(0, .3, 3)); lift = rng.uniform(.15, .4)
        for u in (0, .5, 1):
            ctr = P + (d + N * lift * (1 - u * .7)) * ln * u - N * .004
            V_ += [ctr - side * wd * (1 - .5 * u) / 2, ctr + side * wd * (1 - .5 * u) / 2]
        N_ += [nrm(N + d * .2)] * 6; U_ += [w @ uv[tri]] * 6; C_ += [[1, 1, 1, .6 + .4 * g['ao'][o]]] * 6
        sd = rng.random(); A_ += [[u, s_, sd, 0] for u in (0, .5, 1) for s_ in (0, 1)]
        W_ += [g['W'][o]] * 6; T_ += (np.array([[0, 1, 3], [0, 3, 2], [2, 3, 5], [2, 5, 4]]) + j * 6).tolist()
    body.add('tuft', V_, N_, T_, np.array(W_), U_, C_, A_)


def bake(g, S=2048):
    f = os.path.join(WORK, f'tiger_rast{S}.npz'); A = pack_attrs(g)[g['src']]
    key = float(g['uv'].sum() + g['q'].sum() + A[:, 12:].sum()); R = None
    if os.path.exists(f):
        z = np.load(f)
        if abs(float(z['key']) - key) < 1e-6: R, hit = z['R'], z['hit']
    if R is None: R, hit = raster(g['uv'], g['T'], A, S); np.savez(f, R=R, hit=hit, key=key)
    col, rough, fur, white = eval_coat(R[hit])
    img = np.zeros((S, S, 3), np.float32); img[hit] = col; webp(dilate(img, hit), 'tiger.webp', 86)
    q = R[hit][:, :3].astype(float)
    H = np.zeros((S, S), np.float32); H[hit] = fbm(q * [1.5, 1.5, .4], 180, 2, 31) + .5 * fbm(q, 70, 2, 32); H = dilate(H, hit)
    Rg = np.zeros((S, S), np.float32); Rg[hit] = rough; Rg = dilate(Rg, hit)
    half = lambda a: a.reshape(S // 2, 2, S // 2, 2).mean((1, 3))
    webp(np.dstack([normal_from_height(half(H), 2.2) * .5 + .5, half(Rg)]), 'tiger_n.webp', 80)


def build(fresh=False, tex=True):
    g = load_geometry(fresh)
    r = rig(); fr = Rig(); fr.names, fr.parent, fr.pos = r.names, r.parent, list(g['bones'])
    if tex: bake(g)
    R = regions(g); L, D, ruff = fur_len(g, R)
    _, _, fur, _ = eval_coat(pack_attrs(g)); L = L * fur
    body = Body('tiger', fr); s = g['src']
    body.add('coat', g['q'][s], g['n'][s], g['T'], g['W'][s], g['uv'], np.c_[D[s] * .5 + .5, g['ao'][s]], np.c_[L[s], np.zeros((len(s), 3))])
    tree = bvh(g['q'], g['t'])
    for e, sg in zip(g['eyes'], (1, -1)): eyeball(body, fr, e[:3], e[3:6], e[6], sg, HD.TILT)
    mouth_parts(body, fr); whiskers(body, tree)
    tufts(body, g, L, D, np.clip(ruff * 1.5 + ss(.5, .7, L) * .4, 0, 1) * (L > .2))
    e = g['eyes'][0]; r3 = lambda p: [round(float(x), 3) for x in p]
    body.extra = dict(eye=r3((0, e[1], e[2])), mouth=r3(W1((0, 1.08, .92))), jawShut=-HD.GAPE)
    body.save('tiger.glb')


if __name__ == '__main__':
    a = args(); build('keep' not in a, 'notex' not in a)
