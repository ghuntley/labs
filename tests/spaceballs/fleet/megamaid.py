"""Mega Maid: a colossal armoured housekeeper with a crown, an apron and an upright vacuum cleaner.
Built standing, centred on the origin. js/fleet/maid.js folds her out of Spaceball One."""
from hullkit import *
from shape import *
from face import head
import sdf
from spaceball1 import face as qface

A1 = Mat('hull', '#a8acb2', .6, .12, wear=.4, grime=.35, tile=260)
A2 = Mat('hull', '#969aa0', .62, .12, wear=.4, grime=.4, tile=220)
A3 = Mat('hull', '#7c8086', .65, .15, wear=.4, grime=.45, tile=180)
APR = Mat('hull', '#c8cacc', .55, .1, wear=.3, grime=.25, tile=260)
SKIN = Mat('hull', '#aeb2b8', .6, .1, wear=.2, grime=.2, tile=400)
HAIR = Mat('hull', '#94989e', .62, .12, wear=.2, grime=.3, tile=200)
GOWN = Mat('scales', '#90949a', .62, .12, wear=.3, grime=.4, tile=110)
LIT = Mat('windows', '#9ea2a8', .6, .12, emit=2.2, wear=.3, grime=.4, tile=150, kind='lit', chan=3)
JOINT = Mat('greeble', '#5c6066', .65, .3, grime=.5, tile=40)
BAG = Mat('cloth', '#b4a0a0', .9, wear=0, grime=.15, tile=60, kind='soft')

HS = 70.            # half height of the head
HC = np.array([0, 322, 10.])


def hexa(y, w, d, z=0, fw=.62, bw=.7, x=0):
    """Six-sided ring: flat front and back, points at the sides."""
    return [(x - w * fw, y, z + d), (x + w * fw, y, z + d), (x + w, y, z + d * .15), (x + w * bw, y, z - d), (x - w * bw, y, z - d), (x - w, y, z + d * .15)]


def octa(y, w, d, z=0, c=.35, x=0):
    a, b = w * c, d * c
    return [(x - w + a, y, z + d), (x + w - a, y, z + d), (x + w, y, z + d - b), (x + w, y, z - d + b), (x + w - a, y, z - d), (x - w + a, y, z - d), (x - w, y, z - d + b), (x - w, y, z + d - b)]


def solid(m, mt, rings): m.loft(mt, rings, flat=True)


def hull8(m, mt, c, b=2.):
    g = g_hull8(c); m.add(g_bevel(g, b) if m.hi and b else g, mt)


def plate_on(m, A, B, i, mt=A2, k=.8, t=3, lit=0, seed=0, gre=0):
    """Raised plating, windows and fittings on one face of a loft."""
    ctx, w, d = qface(m, A, B, i, (i + 1) % len(A))
    if w < 8 or d < 8: return
    r = random.Random(seed)
    with ctx:
        armour(m, mt, w * k, d * k, t, .12, .04)
        if lit: m.box(LIT, (0, t + .3, 0), (w * k * lit, 1, d * k * lit), skip='-y')
        if gre and m.hi:
            for q in range(gre):
                with m.at((r.uniform(-.3, .3) * w * k, t, r.uniform(-.3, .3) * d * k)): greebles(m, KIT, w * .18, d * .2, 8, 3, seed + q, smin=1.6, pipes=False)


def scatter_lights(m, A, B, i, n, seed):
    ctx, w, d = qface(m, A, B, i, (i + 1) % len(A)); r = random.Random(seed)
    with ctx:
        for _ in range(n if m.hi else n // 3):
            x, z = r.uniform(-.4, .4) * w, r.uniform(-.4, .4) * d
            for q in range(r.randint(1, 4)): m.box(r.choice((LAMP, WARM, WARM)), (x + q * 3, .4, z), (1.6, 1, 1.4), skip='-y')


# ------------------------------------------------------------------ head
_cache = {}
def head_mesh(hi):
    k = ('h', hi)
    if k not in _cache:
        f = head(jaw=1.1, chin=1.2, nose=1.15, brow=1.3, cheek=1.15, lips=1.2, smile=-.4, wide=1.05, lid=.2, eye=1.1)
        # ear canals
        f = f.cut(sdf.cap((.4, -.12, -.1), (1., -.12, -.1), .14).sym(), .03)
        g = sdf.sculpt(f, (-.95, -1.6, -1.1), (.95, 1.15, 1.15), 110 if hi else 60, 6000 if hi else 1400, 32 if hi else 45)
        _cache[k] = g
    return _cache[k]


def maid_head(m, spikes=True, parts=True, wreck=False):
    """The head in unit space (chin -1, crown 1)."""
    m.add(head_mesh(m.hi), SKIN)
    for s in (-1, 1):
        # ear: an angular shell around a tunnel
        with m.at((s * .58, -.1, -.1), (0, 90 * s, 0)):
            m.add(g_cyl(.14, .3, 14, caps=False).flip(), JOINT, T(0, -.02, -.2) @ RX(90))
            m.add(g_disc(.14, 14), HOLE, T(0, -.02, -.18) @ RX(90))
            if not wreck: m.add(g_torus(.135, .012, 14, 4), glow('#ffb070', 2.5, chan=3), T(0, -.02, -.06) @ RX(90))
            # local +x points backward on the left ear
            out = [(x * s, y) for x, y in [(-.05, -.42), (.12, -.36), (.24, -.15), (.3, .12), (.24, .32), (.05, .42), (-.16, .36), (-.24, .18), (-.22, -.1), (-.16, -.3)]]
            inner = [(.14 * math.cos(a), -.02 + .14 * math.sin(a)) for a in np.linspace(0, TAU, 12, endpoint=False)]
            m.ext(SKIN, out, .18, (0, 0, -.06), plane='xy', holes=[inner], b=.02)
            m.tube(SKIN.k(1.06), [(x * .93, y * .93, .13) for x, y in out[1:9]], .05, 5)
            m.tube(SKIN.k(.95), [(x * .62 + .02 * s, y * .62, .13) for x, y in out[2:7]], .03, 5)
    # hair: swept masses and fluted falls
    m.add(g_flat(*_ico_cap()), HAIR)
    for s in (-1, 1):
        # waves over the brow
        for i in range(3):
            a = [(s * .02, .62 - i * .02, .74 - i * .05), (s * .3, .58 - i * .08, .66 - i * .06), (s * .58, .42 - i * .12, .42 - i * .08), (s * .7, .22 - i * .1, .12 - i * .12)]
            g = sweep(a, [(.05, .06), (.13, .1), (.14, .11), (.08, .08)], 6, 3 if m.hi else 1, up=(0, .3, 1))
            m.add(g_flat(g.P, g.I), HAIR.k(1 - i * .05))
        # fluted falls behind the ears
        for i in range(4 if m.hi else 3):
            z = -.42 - i * .12; x = s * (.62 - i * .08)
            L_ = 1.25 + i * .08
            m.loft(HAIR.k(.95 + .05 * (i % 2)), [[(x + dx * k, y, z + dz * k - (.2 - y) * .12) for dx, dz in ngon(.11, 6)] for y, k in ((.35, .7), (-.2, 1), (.35 - L_, 1.35))], flat=True)
            m.cyl(A2, (x, .35 - L_ + .06, z - L_ * .12), .165, .07, 6)
    # back of the hair and a bun
    m.loft(HAIR, [[(x * w_, y, -.45 + z * d_ - (.3 - y) * .1) for x, z in ngon(1, 10)] for y, w_, d_ in ((.5, .6, .4), (-.3, .62, .42), (-1.05, .7, .4))], flat=True)
    m.add(g_flat(*_ico(.3, (0, -.35, -.95))), HAIR)
    # crown: a diadem pierced with windows
    with m.at((0, .5, -.08), (-12, 0, 0), (1, 1, 1.18)):
        n = 20 if m.hi else 12
        m.lathe(A1, [(.66, -.08), (.74, 0), (.8, .06), (.74, .06)], n, sharp=20)
        m.lathe(A1, [(.8, .26), (.86, .28), (.86, .36), (.7, .38)], n, sharp=20)
        m.lathe(HOLE if wreck else glow('#c8a070', .35, chan=3), [(.72, .05), (.76, .27)], n)
        for i in range(n):
            with m.at(rot=(0, i * 360 / n, 0)): m.box(A1, (0, .16, .775), (.09, .24, .08), rot=(10, 0, 0))
        m.lathe(HAIR, [(.72, .36), (.6, .52), (.3, .62), (0, .64)], 10, sharp=10)
        if spikes:
            ctx = m.part('spikes', (0, .3, 0), solo=True) if parts else m.at()
            with ctx:
                for i in range(7):
                    a = -90 + i * 30
                    if wreck and i == 5: L_ = .5
                    else: L_ = 1.05
                    with m.at(rot=(0, a, 0)):
                        with m.at((0, .32, .8), (62, 0, 0)): m.taper(A1, (0, 0, 0), (.2, L_, .1), (.35, .5))
    # collar
    for i in range(14):
        with m.at((0, -1.25, -.16), (0, i * 360 / 14, 0)): m.box(A2, (0, 0, .46), (.14, .2, .12), rot=(-10, 0, 0))


def _ico(r, c, sub=1):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); bm.verts.index_update()
    P = np.array([v.co[:] for v in bm.verts]) + c; I = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free(); return P, I


def _ico_cap():
    P, I = _ico(1, np.zeros(3), 2)
    P = P * (.7, .76, .86) + (0, .3, -.16)
    keep = [t for t in I if not (P[t].mean(0)[2] > .25 and P[t].mean(0)[1] < .62) and P[t].mean(0)[1] > -.35]
    return P, np.array(keep)


# ------------------------------------------------------------------ body
def torso(m):
    with m.part('torso', (0, 90, 0)):
        R = [octa(85, 58, 40), octa(130, 64, 46, 2), octa(185, 96, 64, 8), octa(225, 104, 58, 2), octa(245, 70, 42, -4)]
        solid(m, A2, R)
        for k in range(3):
            for i in range(8):
                if i == 0: plate_on(m, R[k], R[k + 1], i, LIT if k == 1 else A1, .86, 3, 0, k * 10 + i, 2)
                elif i % 2 == 0: plate_on(m, R[k], R[k + 1], i, A1 if k % 2 else A3, .8, 3, .5 if (i + k) % 3 == 0 else 0, k * 10 + i, 2)
                else: scatter_lights(m, R[k], R[k + 1], i, 5, k * 10 + i)
        # bodice
        hull8(m, APR, [(-38, 140, 46), (38, 140, 46), (40, 140, 58), (-40, 140, 58), (-66, 200, 60), (66, 200, 60), (70, 200, 80), (-70, 200, 80)])
        hull8(m, APR, [(-66, 200, 60), (66, 200, 60), (70, 200, 80), (-70, 200, 80), (-50, 232, 50), (50, 232, 50), (52, 232, 62), (-52, 232, 62)])
        m.box(LIT, (0, 172, 70.5), (64, 34, 3), rot=(20, 0, 0))
        # high collar behind the neck
        hull8(m, A1, [(-90, 225, -60), (90, 225, -60), (90, 225, -30), (-90, 225, -30), (-110, 272, -66), (110, 272, -66), (110, 272, -54), (-110, 272, -54)])
        with on(m, (0, 258, -46), (0, .45, 1), (0, 1, 0)):
            for i in range(12): m.box(WARM if i % 3 else LAMP, (-80 + i * 14.5, .5, (i * 7) % 12 - 6), (2, 1, 2))
        m.cyl(JOINT, (0, 235, -2), 34, 20, 12)
        # waist band
        solid(m, A3, [octa(78, 68, 48), octa(84, 72, 52), octa(100, 70, 50), octa(104, 64, 45)])
        m.box(APR, (0, 91, 53), (30, 20, 6), 2)
        # back: machinery and an apron bow
        with on(m, (0, 160, -52), (0, 0, -1), (0, 1, 0)):
            m.box(GR2, (0, 1, 0), (80, 4, 90)); greebles(m, KIT, 76, 86, 60, 10, 5, smin=4)
        for s in (-1, 1):
            hull8(m, APR, [(s * 6, 86, -58), (s * 50, 70, -62), (s * 50, 70, -54), (s * 6, 86, -50), (s * 6, 98, -58), (s * 50, 116, -62), (s * 50, 116, -54), (s * 6, 98, -50)])
            hull8(m, APR, [(s * 14, 20, -70), (s * 34, 14, -70), (s * 34, 14, -66), (s * 14, 20, -66), (s * 4, 88, -60), (s * 16, 88, -60), (s * 16, 88, -55), (s * 4, 88, -55)])
        m.box(APR, (0, 92, -56), (18, 18, 14), 2)


def shoulders(m):
    for s, n in ((1, 'L'), (-1, 'R')):
        with m.part('sh' + n, (s * 90, 215, 0), 'torso'):
            hull8(m, A1, [(s * 80, 200, -58), (s * 170, 185, -50), (s * 170, 185, 50), (s * 80, 200, 58), (s * 75, 250, -50), (s * 150, 228, -40), (s * 150, 228, 40), (s * 75, 250, 50)], 3)
            hull8(m, A2, [(s * 100, 180, -40), (s * 160, 172, -36), (s * 160, 172, 36), (s * 100, 180, 40), (s * 100, 200, -44), (s * 165, 190, -40), (s * 165, 190, 40), (s * 100, 200, 44)])
            with on(m, (s * 115, 240, 0), (s * .3, 1, 0)):
                armour(m, A2, 50, 60, 3); greebles(m, KIT, 30, 40, 20, 5, 7 + s, smin=2.5)
            with on(m, (s * 125, 218, 52), (s * .1, .2, 1), (0, 1, 0)):
                armour(m, LIT, 50, 18, 2)
            m.ball(JOINT, (s * 128, 180, 0), 24, n=12)


def hand(m, grip=False):
    """Hand hanging down -y from the wrist, palm toward -x."""
    m.cyl(A2, (0, -14, 0), 13, 14, 10)
    m.taper(SKIN, (0, -44, 0), (14, 32, 30), (.8, .8), b=2)
    for i in range(4):
        z = -11 + i * 7.3; L_ = (24, 28, 27, 22)[i]
        if grip: pts = [(0, -42, z), (-4, -56, z), (-16, -60, z), (-24, -50, z)]
        else: pts = [(0, -42, z), (-2, -42 - L_ * .5, z * 1.1), (-8, -42 - L_, z * 1.2)]
        m.add(g_tube(pts, [3.6] * (len(pts) - 1) + [2.8], 6), SKIN)
    m.add(g_tube([(-4, -22, 14), (-12, -34, 20), (-18 if grip else -14, -46, 18 if grip else 22)], [4.5, 4, 3], 6), SKIN)


def seg_(m, a, b, r0, r1, mt=A1):
    a, b = np.asarray(a, float), np.asarray(b, float); L_ = np.linalg.norm(b - a)
    with m.at(M=frame(a, b - a)):
        m.lathe(mt, [(r0 * .8, 4), (r0, 12), (r0 * .98, L_ * .5), (r1, L_ - 10), (r1 * .8, L_ - 4)], 12, caps=True, sharp=25)
        for t in (.3, .7): m.cyl(A3, (0, L_ * t, 0), lerp(r0, r1, t) * 1.06, 5, 12, caps=False)
        if m.hi:
            for i in range(4):
                with m.at(rot=(0, i * 90 + 45, 0)): m.box(A2 if i % 2 else LIT, (0, L_ * .5, lerp(r0, r1, .5) - 1), (r0 * .7, L_ * .3, 4))


# arm joints in the final pose
ARM = {1: [(128, 180, 0), (150, 70, -5), (140, -20, 50)], -1: [(128, 180, 0), (158, 75, 10), (172, 10, 95)]}
def J(s, i): x, y, z = ARM[s][i]; return np.array([s * x, y, z], float)


def arms(m):
    for s, n in ((1, 'L'), (-1, 'R')):
        a, b, c = J(s, 0), J(s, 1), J(s, 2)
        with m.part('arm' + n, a, 'torso'):
            seg_(m, a, b, 25, 20)
            m.ball(JOINT, b, 19, n=12)
            with m.part('fore' + n, b, solo=False):
                seg_(m, b, c, 23, 16, A1)
                d = unit(c - b)
                with m.at(M=frame(c, -d, (s, 0, 0)) if s > 0 else frame(c, -d, (-1, 0, 0))):
                    if s > 0:
                        with m.at(s=1.2): hand(m)
                    else:
                        with m.at(M=S(-1.2, 1.2, 1.2)): hand(m, True)


def skirt(m):
    with m.part('hips', (0, 80, 0)):
        R = [octa(-20, 84, 60), octa(80, 62, 44)]
        solid(m, A3, R)
        # inner core under the skirt
        solid(m, JOINT, [octa(-300, 70, 50), octa(-20, 60, 42)])
    # flared peplum, four petals
    top, bot = octa(82, 70, 50, c=.4), octa(-10, 128, 100, 6, c=.4)
    for q, (nm, idx) in enumerate((('pepF', (7, 0, 1)), ('pepL', (2,)), ('pepB', (3, 4, 5)), ('pepR', (6,)))):
        ctr = np.mean([top[i] for i in idx] + [top[(idx[-1] + 1) % 8]], 0)
        with m.part(nm, ctr, 'hips'):
            for i in idx:
                j = (i + 1) % 8; t0, t1, b0, b1 = (np.array(v, float) for v in (top[i], top[j], bot[i], bot[j]))
                n = unit(np.cross(t1 - t0, b0 - t0));
                if n @ (t0 - (0, t0[1], 0)) < 0: n = -n
                hull8(m, APR if nm == 'pepF' else A1, [b0, b1, b1 - n * 6, b0 - n * 6, t0, t1, t1 - n * 6, t0 - n * 6], 0)
                with on(m, (t0 + t1 + b0 + b1) / 4, n, (t0 + t1) / 2 - (b0 + b1) / 2):
                    w = np.linalg.norm(t1 - t0); d = np.linalg.norm((t0 + t1) / 2 - (b0 + b1) / 2)
                    m.box(LIT, (0, .5, 0), (w * .7, 1.5, d * .6), skip='-y')
                    if m.hi: greebles(m, KIT, w * .6, d * .5, 10, 2.5, i, smin=2, pipes=False)
    # skirt gores
    top, mid, bot = octa(-10, 92, 68, c=.4), octa(-160, 108, 82, c=.4), octa(-320, 124, 96, c=.4)
    for q in range(4):
        idx = [(q * 2 + 7) % 8, q * 2]
        ctr = np.array(top[(q * 2) % 8], float)
        with m.part(f'sk{q}', ctr, 'hips'):
            for i in idx:
                j = (i + 1) % 8
                for (U, D) in ((top, mid), (mid, bot)):
                    t0, t1, b0, b1 = (np.array(v, float) for v in (U[i], U[j], D[i], D[j]))
                    n = unit(np.cross(t1 - t0, b0 - t0))
                    if n @ (t0 - (0, t0[1], 0)) < 0: n = -n
                    hull8(m, GOWN if i % 2 else A2, [b0, b1, b1 - n * 8, b0 - n * 8, t0, t1, t1 - n * 8, t0 - n * 8], 0)
                    with on(m, (t0 + t1 + b0 + b1) / 4, n, (t0 + t1) / 2 - (b0 + b1) / 2):
                        w = np.linalg.norm(t1 - t0); d = np.linalg.norm((t0 + t1) / 2 - (b0 + b1) / 2)
                        if i % 2 == 0:
                            armour(m, A1, w * .8, d * .85, 3)
                            m.box(LIT, (0, 3.5, 0), (w * .5, 1, d * .6), skip='-y')
                            for e in (-1, 1): m.box(A3, (e * w * .45, 3, 0), (6, 6, d))
                        elif m.hi: greebles(m, KIT, w * .5, d * .7, 14, 4, i + int(t0[1]), smin=2.5)
    # apron skirt
    with m.part('apron', (0, -5, 80), 'hips'):
        for s in (-1, 1):
            q = [(0, -262, 116), (s * 66, -246, 98), (s * 52, -5, 78), (0, -5, 90)]
            q = [np.array(v, float) for v in q]
            hull8(m, APR, [q[0] - (0, 0, 6), q[1] - (0, 0, 6), q[1], q[0], q[3] - (0, 0, 6), q[2] - (0, 0, 6), q[2], q[3]], 0)
            c = sum(q) / 4; n = unit(np.cross(q[1] - q[0], q[3] - q[0]))
            if n[2] < 0: n = -n
            with on(m, c, n, (0, 1, 0)):
                armour(m, A1, 34, 40, 3, p=(0, 0, 10)); m.box(A3, (0, 3.5, 26), (30, 2, 5))
                for i in range(5): m.box(APR.k(.92), (-26 + i * 13, -2, -128 + (i - 2) * s * 3), (11, 5, 11), rot=(0, 45, 0))
                if s > 0: m.decal('apron', (0, 1, 75), 44, 30, (0, 1, 0), (0, 0, 1))
    # legs and boots
    for s, n in ((1, 'L'), (-1, 'R')):
        with m.part('leg' + n, (s * 50, -280, 0), 'hips'):
            x = s * 50
            m.lathe(A2, [(30, -420), (34, -400), (30, -340), (36, -290)], 12, (x, 0, 0), caps=True, sharp=25)
            for y in (-390, -370, -350): m.cyl(A3, (x, y, 0), 34, 6, 12, caps=False)
            hull8(m, A1, [(x - 38, -450, -45), (x + 38, -450, -45), (x + 42, -450, 95), (x - 42, -450, 95), (x - 32, -405, -40), (x + 32, -405, -40), (x + 34, -425, 80), (x - 34, -425, 80)], 4)
            m.box(A3, (x, -446, 25), (88, 10, 146), 2)
            m.cyl(JOINT, (x, -452, 10), 28, 3, 12)


# ------------------------------------------------------------------ vacuum
def _grip():
    b, c = J(-1, 1), J(-1, 2); M = frame(c, -unit(c - b), (-1, 0, 0)) @ S(-1.2, 1.2, 1.2)
    return (M @ np.array([-13, -50, 0, 1.]))[:3]
GRIP = _grip(); FOOT = np.array([-180., -370, 200])


def vacuum(m):
    ax = unit(FOOT - GRIP); L_ = np.linalg.norm(FOOT - GRIP)
    F_ = frame(GRIP, -ax, (1, 0, 0))     # local +y runs up the handle
    with m.part('vac', GRIP):
        with m.at(M=F_):
            m.cyl(steel('#b0b4ba', .35, tile=30), (0, -L_, 0), 8, L_ + 70, 12)
            m.tube(rubber('#2a2a2e', .6, tile=20), [(0, 60, 0), (0, 85, -6), (0, 95, -30), (0, 92, -50)], 9, 10)
            m.tube(rubber('#2a2a2e', .6, tile=20), [(0, -L_ + 20, -10), (0, -L_ * .6, -22), (0, -L_ * .3, -16), (0, -40, -10)], 5, 8)
            # switch housing
            with m.at((0, -62, 14)):
                m.ext(A1, rrect(56, 74, 12), 26, (0, 0, -10), plane='xy', b=3)
                m.ext(A2, rrect(46, 64, 8), 3, (0, 0, 16), plane='xy')
                m.decal('panel', (0, 0, 19.6), 42, 60)
                m.box(HOLE, (-29, 0, 3), (3, 44, 12))
                m.mark('switch', (-50, 0, 3))
                with m.part('lever', (-26, 0, 3), solo=True):
                    m.ext(A3, [(0, -5), (-34, -7), (-40, 0), (-34, 7), (0, 5)], 9, plane='xy', mid=True, b=1.5)
                    m.box(glow('#ff8a20', 4, chan=5), (-24, 0, 0), (18, 8, 10))
                    m.lamp((-26, 0, 0), '#ff8020', 40, 5, k=1.2, soft=.8)
            # bag, modelled half full; the view swells it
            with m.part('bag', (0, -L_ * .55, 30), solo=True):
                y0, y1 = -L_ + 30, -112
                def f(u, v):
                    a = u * TAU; prof = math.sin(math.pi * (.06 + .88 * v)) ** .7
                    r = 58 * prof * (1 + .05 * math.sin(a * 7 + v * 9) + .04 * math.sin(v * 23 + a * 3))
                    return (math.cos(a) * r * 1.05, lerp(y0, y1, v), 30 + 10 * prof + math.sin(a) * r * .8)
                g = g_grid(patch(f, 28 if m.hi else 14, 20 if m.hi else 10), wrapu=True)
                g = outward(g, (0, (y0 + y1) / 2, 35))
                m.add(tint(g, lambda P, N: np.where(np.abs(N[:, 2]) > .985, .6, 1.) * (.9 + .1 * N[:, 1])), BAG)
                m.mark('bag', (0, (y0 + y1) / 2, 60))
            m.cyl(A3, (0, -118, 24), 18, 14, 12); m.rod(A3, (0, -110, 0), (0, -110, 24), 6)
            m.cyl(A3, (0, -L_ + 18, 24), 20, 16, 12)
        # floor head
        x, y, z = FOOT
        hull8(m, A1, [(x - 85, -440, z - 50), (x + 85, -440, z - 50), (x + 90, -440, z + 60), (x - 90, -440, z + 60), (x - 55, -385, z - 35), (x + 55, -385, z - 35), (x + 60, -400, z + 40), (x - 60, -400, z + 40)], 4)
        m.box(rubber('#303034', .7, tile=20), (x, -442, z + 5), (186, 12, 122), 3)
        m.box(glow('#a8d0ff', 3, chan=6), (x, -449, z + 5), (160, 2, 90))
        m.taper(A2, (x, -395, z - 5), (70, 40, 60), (.6, .6), b=3)
        m.box(glow('#fff0d0', 3, chan=6), (x, -418, z + 51), (70, 8, 4), rot=(-28, 0, 0))
        m.decal('brand', (x, -372, z + 22.5), 40, 12, (0, .3, 1), (0, 1, -.3))
        for s in (-1, 1):
            m.cyl(rubber('#26262a', .7, tile=10), (x + s * 60 - 8, -432, z - 50), 18, 16, 14, axis='x')
            with on(m, (x + s * 72, -414, z + 5), (s, .55, 0)):
                for i in range(5): m.box(A3, (0, 1, -30 + i * 14), (30, 3, 6))
        m.mark('nozzle', (x, -450, z + 5))
        m.lamp((x, -455, z + 5), '#90c0ff', 120, 6, k=.5, soft=1)


def debris(m):
    r = random.Random(4)
    for i in range(6):
        c = np.array([r.uniform(-60, 60), r.uniform(-200, 150), r.uniform(-30, 30)])
        with m.part(f'chunk{i}', c, solo=True):
            s = r.uniform(18, 34)
            m.add(g_solid([c + np.array([r.uniform(-1, 1), r.uniform(-.6, .6), r.uniform(-.3, .3)]) * s for _ in range(9)]), A2 if i % 2 else GR)


def maid(m):
    m.minfeat = 8
    torso(m); shoulders(m); arms(m); skirt(m); vacuum(m); debris(m)
    with m.part('head', (0, 245, 0), 'torso'):
        with m.at(M=T(HC) @ S(HS)): maid_head(m)
        m.mark('head', HC); m.mark('face', HC + (0, -10, 60)); m.mark('crown', HC + (0, 110, 0))
        m.mark('earL', HC + np.array([.75, -.12, -.1]) * HS); m.mark('earR', HC + np.array([-.75, -.12, -.1]) * HS)
        m.mark('earInL', HC + np.array([.42, -.12, -.1]) * HS); m.mark('earInR', HC + np.array([-.42, -.12, -.1]) * HS)
    m.meta['axis'] = r3(unit(FOOT - GRIP))
    m.mark('chest', (0, 175, 75)); m.mark('back', (0, 160, -70)); m.mark('feet', (0, -450, 20)); m.mark('handL', J(1, 2) + (0, -40, 25))
    m.mark('core', (0, 0, 0))


def build(): export(maid, 'megamaid', reach=50)


# ------------------------------------------------------------------ the wreck on the beach
def wreck(m):
    k = 36.
    M = T(0, 24, 0) @ RZ(-8) @ RX(-8) @ S(k)
    with m.at(M=M):
        maid_head(m, True, False, True)
        # the nostril they climb out of
        m.add(g_disc(.04, 10), HOLE, T(.06, -.375, .87) @ RX(150))
        m.mark('nose', (.06, -.4, .92)); m.mark('ear', (.75, -.12, -.1)); m.mark('mouth', (0, -.56, .86)); m.mark('top', (0, 1.9, 0))
    with m.part('rope', (0, 0, 0), solo=True):
        a = (M @ np.array([.06, -.39, .92, 1]))[:3]
        pts = [a, a + (0, -.8, 1.5), a + (.3, -a[1] * .5, 2.5), np.array([a[0] + .6, 0, a[2] + 3.5])]
        sp = spline(pts, 6); m.tube(Mat('cloth', '#c8b088', .9, tile=1), sp, .07, 6)
        for q in sp[2::2]: m.ball(Mat('cloth', '#b8a078', .9), q, .14, n=6)
        m.mark('ropeEnd', (a[0] + .6, 0, a[2] + 3.5))
    # the raised arm, still clutching the vacuum handle
    with m.part('arm', (-80, 0, 15)):
        with m.at((-80, -6, 15), (0, 160, -8)):
            seg_(m, (0, 0, 0), (0, 40, 0), 11, 8)
            with m.at((0, 40, 0), (180, 0, 0), .62): hand(m, True)
            with m.at((8, 71, 0), (0, 0, -6)):
                m.cyl(steel('#a0a4aa', .4, tile=10), (0, -40, 0), 4, 62, 12)
                m.tube(rubber('#3a3a3e', .6, tile=5), [(0, 20, 0), (0, 30, 0), (0, 36, -8), (0, 36, -22)], 5, 10)
        m.mark('arm', (-75, 65, 15))


def build_maidHead(): export(wreck, 'maidHead', reach=12, ground=True)
