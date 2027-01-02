"""A dark bay riding horse, sculpted in one piece and skinned to a simple skeleton.
Skin weights travel in the edge channel: two bone indices and the share of the first."""
from shape import *
import sdf
from sdf import F, ell, cap, chain, sphere, rbox, union

COAT = Mat('fur', '#6a4430', .5, wear=0, grime=.1, tile=.6)
HAIR = Mat('fur', '#1a1412', .6, wear=0, grime=0, tile=.3, kind='soft')
HOOF = Mat('paint', '#2a2622', .5, wear=0, grime=.3)
TACK = Mat('leather', '#3a2418', .5, wear=.2, grime=.2, tile=.3)
BLANKET = cloth('#5a5a34', .9, tile=.3)
BRASS = gold('#b08a48', .35, tile=.3)

# name, parent, joint, tip
BONES = [
    ('root', None, (0, 1.2, 0), (0, 1.2, .5)),
    ('hips', 'root', (0, 1.2, -.1), (0, 1.25, -.7)),
    ('chest', 'root', (0, 1.2, .1), (0, 1.2, .65)),
    ('neck', 'chest', (0, 1.3, .62), (0, 1.62, .9)),
    ('neck2', 'neck', (0, 1.62, .9), (0, 1.9, 1.08)),
    ('head', 'neck2', (0, 1.9, 1.08), (0, 1.5, 1.45)),
    ('tail', 'hips', (0, 1.4, -.82), (0, 1.15, -1.0)),
    ('tail2', 'tail', (0, 1.15, -1.0), (0, .6, -1.05)),
]
for s, k in ((1, 'L'), (-1, 'R')):
    BONES += [
        ('f' + k, 'chest', (s * .15, 1.12, .55), (s * .15, .55, .56)),
        ('f' + k + '2', 'f' + k, (s * .15, .55, .56), (s * .15, .17, .56)),
        ('f' + k + '3', 'f' + k + '2', (s * .15, .17, .56), (s * .15, 0, .62)),
        ('h' + k, 'hips', (s * .16, 1.2, -.6), (s * .16, .6, -.72)),
        ('h' + k + '2', 'h' + k, (s * .16, .6, -.72), (s * .16, .17, -.66)),
        ('h' + k + '3', 'h' + k + '2', (s * .16, .17, -.66), (s * .16, 0, -.6)),
    ]
BI = {b[0]: i for i, b in enumerate(BONES)}
J = {b[0]: np.array(b[2], float) for b in BONES}
E_ = {b[0]: np.array(b[3], float) for b in BONES}


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def bind(g, b0, b1=None, w=1.):
    """Attach geometry to one bone, or blend two."""
    n = len(g.P); E = np.zeros((n, 4))
    E[:, 0] = BI[b0] if isinstance(b0, str) else b0
    E[:, 1] = (BI[b1] if isinstance(b1, str) else b1) if b1 is not None else E[:, 0]
    E[:, 2] = w; E[:, 3] = 0
    return G(g.P, g.N, g.UV, g.I, E, g.C)


def torso_w(P):
    """Blend between hips and chest along the barrel."""
    return ss(-.35, .35, P[:, 2])


def on_torso(g): return bind(g, 'chest', 'hips', torso_w(g.P))


# head frame: from the poll down to the muzzle
POLL, MUZ = np.array([0, 1.93, 1.1]), np.array([0, 1.5, 1.47])
HD = unit(MUZ - POLL); HU = unit(np.cross(HD, [1, 0, 0]))   # HU points out of the face
if HU[1] < 0: HU = -HU
def hp(t, u=0., x=0.): return POLL + HD * t + HU * u + np.array([x, 0, 0])
HROT = (math.degrees(math.atan2(-HD[1], HD[2])), 0, 0)


def fields():
    # barrel
    t = ell((0, 1.2, .0), (.27, .32, .62))
    t = t.u(ell((0, 1.22, .45), (.25, .33, .32)), .15)          # chest
    t = t.u(ell((0, 1.27, -.52), (.28, .3, .34)), .15)          # quarters
    t = t.u(ell((0, 1.47, .38), (.1, .12, .22)), .12)           # withers
    t = t.u(ell((.13, 1.22, .55), (.11, .26, .17), (-25, 0, 0)).sym(), .1)   # shoulder
    t = t.u(ell((.15, 1.15, -.58), (.13, .3, .24), (15, 0, 0)).sym(), .1)    # thigh
    t = t.u(ell((.1, 1.12, .7), (.1, .15, .1)).sym(), .08)      # breast
    # neck
    n = chain([(0, 1.25, .55), (0, 1.58, .84), (0, 1.86, 1.05)], [.27, .19, .11], .1)
    n = n.u(ell((0, 1.6, .76), (.12, .36, .2), (42, 0, 0)), .1)
    n = n.u(cap((0, 1.15, .7), (0, 1.72, 1.08), .16, .08), .1)
    n = F(lambda P, n=n: n(P * [1.45, 1, 1]) / 1.25)
    # head
    h = ell(hp(.14, -.04), (.105, .135, .17), HROT)
    h = h.u(ell(hp(.16, -.12), (.085, .12, .13), HROT), .05)    # jowl
    h = h.u(cap(hp(.2, -.01), hp(.52, -.02), .095, .066), .06)
    h = h.u(ell(hp(.56, -.02), (.068, .075, .08), HROT), .04)   # muzzle
    h = h.u(ell(hp(.55, -.08), (.045, .04, .06), HROT), .03)    # chin
    h = h.u(ell(hp(.57, .02, .04), (.03, .035, .04), HROT).sym(), .02)
    h = h.cut(sphere(hp(.62, .02, .035), .016).sym(), .01)      # nostril
    h = h.cut(ell(hp(.6, -.055), (.08, .008, .07), HROT), .01)  # mouth
    h = h.u(sphere(hp(.15, .04, .085), .03).sym(), .02)         # brow
    ear = cap(hp(.02, .08, .05), hp(-.08, .15, .075), .035, .01)
    h = h.u(ear.sym(), .03)
    # foreleg
    x = .15
    fl = chain([(x, 1.1, .52), (x, .85, .55), (x, .56, .56)], [.13, .095, .055], .05)
    fl = fl.u(sphere((x, .55, .565), .056), .03)
    fl = fl.u(cap((x, .55, .56), (x, .18, .56), .04, .038), .03)
    fl = fl.u(cap((x, .5, .535), (x, .2, .535), .025), .02)
    fl = fl.u(sphere((x, .17, .555), .048), .03).u(cap((x, .17, .56), (x, .08, .6), .036, .04), .02)
    # hind leg
    x = .16
    hl = chain([(x, 1.15, -.6), (x, .92, -.52), (x, .62, -.72)], [.15, .12, .055], .06)
    hl = hl.u(ell((x, .85, -.64), (.08, .16, .1), (30, 0, 0)), .05)
    hl = hl.u(sphere((x, .6, -.72), .058), .03).u(sphere((x, .64, -.77), .035), .03)
    hl = hl.u(cap((x, .6, -.72), (x, .18, -.66), .044, .039), .03)
    hl = hl.u(cap((x, .55, -.74), (x, .2, -.69), .026), .02)
    hl = hl.u(sphere((x, .17, -.665), .048), .03).u(cap((x, .17, -.66), (x, .08, -.62), .036, .04), .02)
    return dict(t=t, n=n, h=h, fl=fl.sym(), hl=hl.sym())


def whole(Fd):
    f = Fd['t'].u(Fd['n'], .12).u(Fd['h'], .06)
    return f.u(Fd['fl'], .08).u(Fd['hl'], .1)


def weights(Fd, P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    D = {k: f(P) for k, f in Fd.items()}
    b0 = np.full(len(P), BI['chest']); b1 = np.full(len(P), BI['hips']); w = torso_w(P)
    # neck and head
    a, b = J['neck'], J['head']; t = (P - a) @ (b - a) / ((b - a) @ (b - a))
    nk = ss(.06, -.06, D['n'] - D['t']) * ss(-.3, .1, t)
    hd = ss(.03, -.03, D['h'] - D['n'])
    m = (nk > .02) | (hd > .02)
    # three spans: chest->neck, neck->neck2, neck2->head
    s1 = m & (t < .3); s2 = m & (t >= .3) & (hd < .02); s3 = m & (hd >= .02)
    b0[s1], b1[s1], w[s1] = BI['neck'], BI['chest'], nk[s1]
    b0[s2], b1[s2], w[s2] = BI['neck2'], BI['neck'], ss(.3, .7, t[s2])
    b0[s3], b1[s3], w[s3] = BI['head'], BI['neck2'], hd[s3]
    for key, pre, par, top, knee in (('fl', 'f', 'chest', (1.18, .95), .55), ('hl', 'h', 'hips', (1.2, .95), .6)):
        lw = ss(.08, -.04, D[key] - D['t']) * ss(top[0], top[1], y)
        lw = np.maximum(lw, ss(.95, .85, y) * ((z > 0) if key == 'fl' else (z < 0)))
        for s, k in ((1, 'L'), (-1, 'R')):
            side = (x * s > 0) & (lw > .02) & ((z > 0) if key == 'fl' else (z < 0))
            L1, L2, L3 = BI[pre + k], BI[pre + k + '2'], BI[pre + k + '3']
            q1 = side & (y > knee + .15); q2 = side & (y <= knee + .15) & (y > .3); q3 = side & (y <= .3)
            b0[q1], b1[q1], w[q1] = L1, BI[par], lw[q1]
            b0[q2], b1[q2], w[q2] = L2, L1, ss(knee + .06, knee - .06, y[q2])
            b0[q3], b1[q3], w[q3] = L3, L2, ss(.21, .13, y[q3])
    return b0, b1, w


_cache = {}
def body(hi):
    if hi in _cache: return _cache[hi]
    Fd = _cache.setdefault('f', fields()); f = whole(Fd)
    g = sdf.carve(f, (-.4, .03, -1.0), (.4, 2.2, 1.65), 190 if hi else 100, 9000 if hi else 2200)
    P = g.P
    # bay colouring: black points on the legs and muzzle, a paler belly
    dark_ = np.maximum(ss(.75, .45, P[:, 1]), ss(.35, .6, (P - POLL) @ HD) * .7)
    dark_ = np.maximum(dark_, ss(2.0, 2.08, P[:, 1]) * .6)
    cav = sdf.cavity(f, P, g.N, .1)
    c = (1 - dark_ * .62) * (1 - cav * .5)
    g = sdf.triplanar(sdf.paint_by(g, lambda P, N: c[:, None] * np.array([1, .95, .92])))
    # fur runs along the body
    g.UV = g.UV[:, ::-1].copy()
    _cache[hi] = bind(g, *weights(Fd, g.P))
    return _cache[hi]


def add(m, g, mt, bone):
    m.add(bind(g, bone), mt, uvoff=(0, 0))


def band(m, f, t, u, w, mt):
    """A strap fitted around the head."""
    n = 16 if m.hi else 8; rows = []
    for dt in (-w / 2, w / 2):
        c = hp(t + dt, u); a = np.linspace(0, TAU, n + 1)
        d = np.outer(np.cos(a), [1, 0, 0]) + np.outer(np.sin(a), HU)
        rows.append(sdf.onto(f, c + d * .1, -d, .3, .008))
    add(m, skin(np.array(rows), c=hp(t, u)), mt, 'head')


def drape(Fd, z0, z1, a0, off, nu, nv, flare=0.):
    """A sheet lying over the barrel between two stations."""
    def P(u, v):
        a = lerp(-a0, a0, u); z = lerp(z0, z1, v)
        return (math.sin(a) * .3, 1.2 + math.cos(a) * .3, z)
    G_ = patch(P, nu, nv); Q = G_.reshape(-1, 3)
    C = np.column_stack([np.zeros(len(Q)), np.full(len(Q), 1.2), Q[:, 2]]); d = unit(Q - C)
    Q = sdf.onto(Fd['t'], C + d * .3, -d, .8, off)
    Q = Q + np.column_stack([np.sign(Q[:, 0]) * flare * np.clip(1.25 - Q[:, 1], 0, 1), np.zeros((len(Q), 2))])
    return Q.reshape(G_.shape)


def horse(m):
    m.add(body(m.hi), COAT, uvoff=(0, 0))
    Fd = _cache['f']
    hi = m.hi; n = 10 if hi else 6
    # hooves and eyes
    for s, k in ((1, 'L'), (-1, 'R')):
        for pre, x, z in (('f', .15, .62), ('h', .16, -.6)):
            add(m, g_cyl(.062, .09, n, .046).xf(T(s * x, 0, z)), HOOF, pre + k + '3')
        add(m, g_sphere(.022, 8).xf(T(hp(.16, .015, s * .098))), gloss('#0c0806', .1, wear=0, grime=0), 'head')
    # mane: a fall of hair over the near side of the crest, with a ragged edge
    crest = [np.array(p) for p in ((0, 1.6, .45), (0, 1.75, .62), (0, 1.9, .8), (0, 2.0, .96), (0, 2.05, 1.08))]
    C = resample(spline(crest, 4), 28 if hi else 8)
    NF = Fd['n'].u(Fd['t'], .12)
    C = sdf.onto(NF, C, (0, -1, .7), .8, 0)
    r = random.Random(3); rows = []
    for i, c in enumerate(C):
        t = i / (len(C) - 1); L_ = (.06 + .13 * math.sin(min(1., t * 1.1 + .08) * math.pi) ** .7) * (r.uniform(.8, 1.15) if hi else 1)
        q = np.array([c + (.1, -L_ * v - .01, -.01 * v) for v in np.linspace(0, 1, 5)])
        q[1:] = sdf.onto(NF, q[1:], (-1, 0, 0), .4, .012 + .006 * (i % 2)); q[1:, 0] = np.maximum(q[1:, 0], .03)
        rows.append(np.concatenate([[c + (-.035, -.03, .01)], [c + (0, .022, 0)], q[1:]]))
    g = skin(np.array(rows), (1, .5, 0)).two()
    m.add(bind(g, 'neck2', 'neck', ss(.6, .95, g.P[:, 2])), HAIR)
    add(m, sweep([hp(-.02, .08), hp(.06, .12), hp(.16, .1)], [(.04, .02), (.04, .02), (.01, .005)], 5, 2, up=HU), HAIR, 'head')
    # tail
    tp = [(0, 1.4, -.8), (0, 1.37, -.92), (0, 1.18, -1.0), (0, .88, -1.04), (0, .55, -1.02)]
    for i in range(7 if hi else 1):
        a = i * TAU / 6; o = np.array([math.cos(a) * .025, 0, math.sin(a) * .025]) if hi and i < 6 else np.zeros(3)
        pts = [np.array(p) + o * (j / 2) - (0, (i % 3) * .05 * (j == 4), 0) for j, p in enumerate(tp)]
        k = (.75 if i < 6 else 1.1) if hi else 1.2
        g = sweep(pts, [(.04 * k, .04 * k), (.06 * k, .06 * k), (.09 * k, .08 * k), (.1 * k, .08 * k), (.03, .02)], 8 if hi else 6, 3 if hi else 2, up=(0, 0, 1))
        m.add(bind(g, 'tail2', 'tail', ss(1.3, 1.0, g.P[:, 1])), HAIR.k(.9 + .1 * (i % 3)))
    # blanket and saddle
    nu, nv = (16, 6) if hi else (8, 2)
    B = drape(Fd, -.38, .36, 1.75, .015, nu, nv, .05)
    m.add(on_torso(slabg(B, .015, c=(0, 1.2, 0))), BLANKET)
    if hi:
        for e in (B[:, 0], B[:, -1], B[0], B[-1]): m.add(on_torso(g_tube(e, .014, 4)), cloth('#8a6a30'))
    Sd = drape(Fd, -.26, .26, 1.25, .045, nu, nv, .06)
    m.add(on_torso(slabg(Sd, .03, c=(0, 1.2, 0))), TACK)
    seat = sweep([(0, 1.6, -.3), (0, 1.54, -.18), (0, 1.52, 0), (0, 1.54, .16), (0, 1.6, .26)], [(.14, .04), (.17, .05), (.15, .05), (.11, .05), (.07, .05)], 10 if hi else 6, 3 if hi else 1)
    m.add(on_torso(seat), TACK.k(1.3))
    add(m, g_sphere(.035, 8).xf(T(0, 1.65, .25)), TACK.k(1.3), 'chest')
    G2 = drape(Fd, .16, .22, math.pi, .012, 20 if hi else 10, 1)
    m.add(on_torso(skin(G2, c=(0, 1.2, .19))), TACK)
    for s in (-1, 1):
        add(m, g_tube([(s * .2, 1.5, .1), (s * .31, 1.35, .1), (s * .34, 1.0, .1)], .015, 4), TACK, 'chest')
        add(m, g_torus(.06, .01, 10, 4).xf(T(s * .35, .95, .1) @ RZ(90)), BRASS, 'chest')
        # breast collar
        pts = sdf.onto(Fd['t'], [(s * .3, 1.4, .3), (s * .28, 1.25, .6), (s * .15, 1.15, .8), (0, 1.13, .85)], (-s * .6, 0, -.8), .8, .012)
        m.add(on_torso(g_tube(spline(pts, 3 if hi else 1), .02, 4, flat=.5)), TACK)
        # bridle and reins
        cp = sdf.onto(Fd['h'], [hp(.06, .03, s * .1), hp(.2, -.05, s * .1), hp(.4, -.05, s * .08), hp(.55, -.06, s * .07)], (-s, 0, 0), .2, .006)
        add(m, g_tube(cp, .011, 4), TACK, 'head')
        add(m, g_torus(.025, .006, 8, 4).xf(T(hp(.56, -.06, s * .075)) @ RZ(90)), BRASS, 'head')
        bit, hand = hp(.56, -.06, s * .08), np.array([s * .1, 1.76, .33])
        R_ = spline([bit, (bit + hand) / 2 + (s * .08, -.12, 0), hand], 5 if hi else 2)
        g = g_tube(R_, .009, 4, caps=False); m.add(bind(g, 'head', 'chest', np.clip((g.P[:, 2] - hand[2]) / (bit[2] - hand[2]), 0, 1)), TACK)
    band(m, Fd['h'], .45, -.03, .03, TACK)
    band(m, Fd['h'], .1, -.06, .025, TACK)
    m.mark('saddle', (0, 1.52, 0)); m.mark('head', hp(.25)); m.mark('mouth', hp(.62, -.04)); m.mark('tail', (0, 1.3, -1.0))
    m.meta['bones'] = [[b[0], BI[b[1]] if b[1] else -1, *r3(b[2])] for b in BONES]


def build(): export(horse, 'horse', ground=True, reach=.35)
