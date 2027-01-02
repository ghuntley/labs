"""The great seated idol of Yogurt's temple: a scowling, gnarled sage in a gouged green robe."""
from shape import *
import sdf
from sdf import F, ell, cap, chain, sphere, rbox, union, smin

ROBE = Mat('chisel', '#56624c', .8, wear=0, grime=.5, tile=3.6)
SKIN = Mat('stone', '#94806c', .72, wear=0, grime=.4, tile=1.6)
GILT = Mat('chisel', '#b08a48', .45, .75, wear=0, grime=.5, tile=1.6)
THRONE = Mat('stone', '#6e5c4c', .85, wear=0, grime=.6, tile=3)
HOLE = dark('#0c0a08', .9)

_cache = {}
def cached(k, f):
    if k not in _cache: _cache[k] = f()
    return _cache[k]


def ridge(base, pts, r, n=8, sink=.3, d=(0, 0, -1)):
    """A wrinkle lying on the surface of `base`."""
    P = resample(spline(np.array(pts, float), 4), n)
    Q = sdf.onto(base, P, d, 2., -r * sink)
    R_ = [r * (.45 + .55 * math.sin(math.pi * (i + .5) / n)) for i in range(n)]
    return chain(Q, R_, r * .6)


EYE = (.28, .06, .6)
MY = -.6


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def skull():
    """Unit head: chin at -1, crown at 1, facing +z."""
    f = ell((0, .3, -.12), (.7, .72, .8))
    f = f.u(ell((0, -.2, .18), (.62, .78, .6)), .3)
    f = f.u(ell((0, -.58, .22), (.54, .44, .52)), .25)                      # heavy jaw
    f = f.u(cap((.52, -.42, -.05), (.2, -.88, .5), .13, .14).sym(), .2)
    f = f.u(ell((0, -.9, .58), (.27, .16, .18)), .12)                       # chin
    f = f.u(ell((0, -.58, .55), (.4, .27, .26)), .15)                       # muzzle
    f = f.u(ell((.4, -.15, .5), (.21, .14, .19)).sym(), .15)                # cheekbones
    f = f.u(ell((.44, -.55, .35), (.15, .24, .2)).sym(), .15)               # jowls
    # scowling brow, low at the bridge and high at the temples
    f = f.u(chain([(.06, .17, .74), (.28, .27, .72), (.5, .32, .5)], [.1, .11, .08], .05).sym(), .1)
    f = f.cut(ell((.28, .06, .8), (.16, .1, .17)).sym(), .07)
    return f


def wrinkles(f):
    """Carved furrows: rings around the eyes, a fan over the brow, creases across the forehead."""
    ex, ey, _ = EYE
    def g(P):
        d = f(P); x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        dx, dy = x - ex, y - ey; r = np.hypot(dx, dy * 1.5); a = np.arctan2(dy * 1.5, dx)
        front = sstep(.25, .5, z)
        wob = np.sin(a * 4 + x * 9) * .02 + np.sin(a * 9) * .008
        rings = np.sin((r + wob) * 80) * sstep(.14, .18, r) * (1 - sstep(.27, .33, r)) * np.where(dy > 0, 1., .55)
        fan = np.sin(a * 13 + np.sin(r * 14) * 1.1 + r * 6) * sstep(.27, .33, r) * (1 - sstep(.6, .8, r)) * sstep(-.2, .3, np.sin(a))
        brow = np.sin((y + .05 * np.cos(x * 9) + .02 * np.sin(x * 23)) * 50) * sstep(.55, .65, y) * (1 - sstep(.85, .98, y)) * (1 - sstep(.4, .55, x))
        knot = np.sin(x * 55 + y * 8) * (1 - sstep(.08, .16, x)) * sstep(.12, .2, y) * (1 - sstep(.4, .5, y))
        cheek = np.sin((x * .8 - y * .5) * 70 + np.sin(y * 15)) * sstep(.36, .45, x) * (1 - sstep(-.3, -.15, y)) * sstep(-.8, -.6, y) * .5
        return d - (rings * .022 + fan * .03 + brow * .024 + knot * .026 + cheek * .02) * front
    return F(g)


def gnarl(f, amp=.05):
    """Lumpy, brain-like convolutions over the scalp."""
    def g(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        q = np.sin(x * 9 + np.sin(y * 7 + z * 5) * 2.2) + np.sin(z * 10 + np.sin(x * 8 + y * 6) * 2.2) + np.sin(y * 11 + np.sin(z * 7) * 2)
        k = sstep(.55, .85, y + np.clip(.3 - z, 0, 1) * 1.1)
        return f(P) - (np.abs(np.sin(q * 1.6)) - .5) * amp * k
    return F(g)


def face():
    base = skull(); f = gnarl(wrinkles(base))
    # nose: long, broad and fleshy
    nose = chain([(0, .16, .72), (0, -.08, .86), (0, -.28, .96)], [.09, .1, .13], .05)
    nose = nose.u(ell((.16, -.33, .8), (.11, .09, .12)).sym(), .05)
    nose = nose.u(sphere((0, -.31, .95), .12), .05)
    f = f.u(nose, .07)
    f = f.cut(sphere((.085, -.42, .88), .045).sym(), .02)
    # eyes between heavy lids
    ex, ey, ez = EYE
    f = f.u((sphere(EYE, .13) & ell((ex, ey, ez + .08), (.14, .06, .2), (0, 0, 10))).sym(), .015)
    f = f.u(chain([(ex - .15, ey - .02, ez + .08), (ex, ey + .07, ez + .13), (ex + .15, ey + .03, ez + .03)], [.035, .045, .03], .02).sym(), .02)
    f = f.u(chain([(ex - .13, ey - .03, ez + .07), (ex, ey - .07, ez + .12), (ex + .14, ey, ez + .03)], [.03, .04, .025], .02).sym(), .02)
    # the grimace: thick lips around a wide, downturned mouth
    my = MY
    up = [(0, my + .13, .83), (.17, my + .12, .8), (.3, my + .03, .71), (.35, my - .12, .65)]
    lo = [(0, my - .13, .81), (.17, my - .13, .78), (.32, my - .13, .68)]
    f = f.u(chain(up, [.055, .058, .05, .04], .03).sym(), .04).u(chain(lo, [.06, .058, .045], .03).sym(), .04)
    mouth = ell((0, my - .01, .8), (.31, .1, .3)).u(ell((.2, my - .06, .75), (.13, .07, .25), (0, 0, -20)).sym(), .04)
    f = f.cut(mouth, .02)
    f = f.u(ell((0, my - .01, .52), (.36, .16, .1)), .02)                   # back of the mouth
    # deep folds from nose to jaw
    fold = [(.2, -.26, .8), (.33, -.42, .75), (.42, -.62, .7), (.4, -.85, .62)]
    f = f.cut(ridge(base, fold, .035, 8, -.1).sym(), .04)
    f = f.u(ridge(base, [(.28, -.25, .8), (.42, -.42, .75), (.5, -.62, .7), (.47, -.82, .62)], .06, 8, .45).sym(), .05)
    f = f.cut(ell((0, -.8, .8), (.18, .03, .07)), .04)
    # ears: long, flared and lobed, turned toward the front
    ear = ell((0, 0, 0), (.22, .44, .07))
    ear = ear.u(cap((.02, .2, 0), (.14, .52, 0), .16, .07), .08).u(cap((0, -.3, 0), (-.03, -.66, .02), .11, .08), .08)
    ear = ear.cut(ell((.03, .04, .08), (.13, .32, .07)), .04)
    ear = ear.u(chain([(-.03, -.22, .04), (.07, 0, .04), (.03, .25, .04)], [.035, .04, .025], .02), .03)
    ear = ear.xf(X((.8, -.2, -.02), (0, -30, -10)))
    f = f.u(ear.sym(), .06)
    f = f.cut(cap((.55, -.15, .02), (.95, -.15, .14), .065).sym(), .03)     # steam vent
    f = f.u(cap((0, -.5, -.15), (0, -1.6, -.2), .44, .5), .2)
    return f


def face_mesh(hi):
    def go():
        f = cached('face', face)
        g = sdf.carve(f, (-1.2, -1.5, -1.1), (1.2, 1.2, 1.2), 170 if hi else 72, 16000 if hi else 2600)
        cav = sdf.cavity(f, g.P, g.N, .1)
        return sdf.triplanar(sdf.paint_by(g, lambda P, N: np.clip(1.05 - cav * 1.3, .25, 1)[:, None] * np.array([1, .97, .95])))
    return cached(('face', hi), go)


# ------------------------------------------------------------------ body
def folds(f, amp, k, axis='v', seed=0):
    """Ripple a field with hanging folds of uneven width."""
    def g(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        warp = np.sin(y * 1.1 + x * .7 + seed) * 1.3 + np.sin(z * 1.7 + y * .6 + seed * 2) * .9
        if axis == 'v':
            u = (x + z * .8) * k + warp
            w = np.sin(u) * .6 + np.sin(u * 1.9 + 1.3 + y * .5) * .3 + np.sin((x - z) * k * .6 + seed) * .4
        else:
            u = (y - np.abs(x + .1) * .55) * k + warp * .6
            w = (np.abs(np.sin(u)) - .6) * 1.6 + np.sin(u * .43 + x) * .4
        return f(P) + w * amp
    return F(g)


DOOR = (.62, 2.0, 1.75)   # half width, height, front plane
KNEE = (1.3, 3.0, 1.35)


def body():
    # torso
    t = ell((0, 4.35, -.45), (1.6, 1.45, 1.1))
    t = t.u(ell((0, 3.6, -.3), (1.5, .9, 1.15)), .4)
    t = t.u(cap((.2, 5.05, -.5), (1.7, 4.8, -.5), .75, .62).sym(), .4)
    t = folds(t, .08, 7, 'c', 1)
    # arms in wide sleeves, forearms reaching to the knees
    a = chain([(1.8, 4.7, -.5), (2.15, 3.8, -.1), (1.85, 3.72, 1.0)], [.56, .5, .4], .2)
    a = a.u(ell((2.05, 3.5, .1), (.3, .45, .6)), .2)
    a = folds(a, .05, 9, 'c', 3)
    f = t.u(a.sym(), .2)
    # lap and legs under the robe
    kx, ky, kz = KNEE
    leg = cap((1.0, ky, -.4), KNEE, .72, .66)
    leg = leg.u(cap((kx, ky - .1, kz + .1), (1.4, .5, 1.75), .64, .76), .3)
    leg = leg.u(ell((1.4, .2, 1.8), (.98, .42, .85)), .3)
    lap = rbox((0, 1.45, .3), (1.45, 1.45, 1.45), .4)
    lap = lap.u(cap((1.2, 2.95, 1.3), (0, 2.72, 1.3), .5, .45).sym(), .3)
    skirt = leg.sym().u(lap, .45)
    skirt = skirt.u(cap((1.5, 3.0, -.9), (1.9, .2, -.6), .7, 1.0).sym(), .5)
    skirt = skirt.u(rbox((0, 1.6, -1.3), (1.9, 1.6, .9), .5), .4)
    # swags between the knees
    for i, (dy, r) in enumerate(((0, .14), (-.22, .1))):
        sw = chain([(-1.15, 3.1 - dy, 1.72), (-.55, 2.85 - dy, 1.78), (0, 2.78 - dy, 1.78), (.55, 2.85 - dy, 1.78), (1.15, 3.1 - dy, 1.72)], [r * .7, r, r, r, r * .7], .1)
        skirt = skirt.u(sw, .22)
    rough = folds(skirt, .13, 5.5, 'v', 2)
    # keep the cloth around the secret door flat enough to meet its frame
    def flat(P, a=skirt, b=rough):
        k = sstep(.8, 1.2, np.abs(P[:, 0])); k = np.maximum(k, sstep(2.45, 2.8, P[:, 1])); k = np.maximum(k, 1 - sstep(.8, 1.2, P[:, 2]))
        da, db = a(P), b(P); d = da + (db - da) * k
        return np.maximum(d, P[:, 2] - DOOR[2] - k * 2)
    skirt = F(flat)
    f = f.u(skirt, .3)
    # the robe falls down the back
    f = f.u(folds(ell((0, 2.6, -1.2), (1.5, 2.6, .8)), .08, 5, 'v', 5), .5)
    return f & sdf.plane((0, -1, 0), 0)


def door_cut(grow=0.):
    w, h, z = DOOR
    box = rbox((0, (h - .4) / 2 - .5, 1.6), (w + grow, (h - .4) / 2 + .5, 1.6), 0)
    return box | sdf.cylf((0, h - .4, 1.6), w + grow, 1.6, 2)


def body_mesh(hi):
    def go():
        f = cached('body', body)
        g = sdf.carve(f, (-3.3, -.15, -3.0), (3.3, 6.2, 3.0), 140 if hi else 64, 14000 if hi else 3000)
        cav = sdf.cavity(f, g.P, g.N, .5)
        g = sdf.paint_by(g, lambda P, N: 1 - cav * .6)
        c = g.P[g.I].mean(1)
        inside = (door_cut(.12)(c) < 0) & (c[:, 2] > .3)
        door, rest = sdf.split(g, inside)
        return sdf.triplanar(rest), sdf.triplanar(door)
    return cached(('body', hi), go)


def hand():
    """A left hand resting over a knee, fingers hanging forward."""
    f = rbox((0, 0, 0), (.36, .13, .36), .12)
    f = f.u(cap((0, 0, -.3), (0, .05, -.8), .24, .26), .1)
    for i in range(4):
        x = -.27 + i * .18; L_ = (.55, .65, .62, .5)[i]
        f = f.u(chain([(x, .02, .25), (x * 1.05, -.05, .5), (x * 1.08, -.3, .62), (x * 1.08, -L_, .6)], [.1, .095, .09, .08], .04), .05)
        f = f.u(sphere((x, .1, .32), .09), .06)
    f = f.u(chain([(-.3, -.02, -.1), (-.48, -.12, .15), (-.5, -.35, .3)], [.13, .11, .09], .04), .06)
    return f


def foot():
    """A curled slipper toe."""
    f = ell((0, .3, 0), (.55, .38, .8))
    f = f.u(chain([(0, .32, .4), (0, .36, .8), (0, .55, 1.0)], [.45, .3, .12], .1), .2)
    f = f.u(cap((0, .4, -.4), (0, 1.0, -.6), .45, .45), .2)
    return f.rough(.03, 6, 2) & sdf.plane((0, -1, 0), 0)


def part_mesh(k, fn, lo, hi_, n, tris, hi):
    def go():
        f = cached(k, fn)
        g = sdf.carve(f, lo, hi_, n if hi else n // 2, tris if hi else tris // 5)
        cav = sdf.cavity(f, g.P, g.N, .15)
        return sdf.triplanar(sdf.paint_by(g, lambda P, N: 1 - cav * .6))
    return cached((k, hi), go)


def mantle(m, y0, y1, r0, r1, zc, wave, dip, hem=.09, seed=0.):
    """A cape draped from the neck over the shoulders, with a gilded hem."""
    nu, nv = (72, 12) if m.hi else (24, 5)
    def P(u, v):
        a = u * TAU; s, c = math.sin(a), math.cos(a)
        e = 1 - (1 - v) ** 2.4
        w = 1 + wave * v * v * (math.sin(a * 9 + seed) + .5 * math.sin(a * 5 + 1 + seed))
        rx, rz = lerp(r1[0], r0[0], e) * w, lerp(r1[1], r0[1], e) * w
        y = lerp(y1, y0, v ** 1.5) - dip * v * max(c, 0) ** 2 + wave * 2.5 * v * math.sin(a * 7 + seed)
        return (s * rx, y, zc + c * rz)
    G_ = patch(P, nu, nv)
    o = skin(G_, c=(0, y0 - 1.5, zc)); N = o.N.reshape(G_.shape)
    Q = G_ - N * .08
    m.add(o, ROBE); m.add(g_grid(Q).flip() if (g_grid(Q).N * o.N).sum() > 0 else g_grid(Q), ROBE.k(.55))
    m.tube(GILT, G_[-1] - N[-1] * .03, hem, 8 if m.hi else 4, closed=True)


def rope(m, pts, r, mt=GILT):
    P = spline(np.array(pts, float), 6 if m.hi else 2)
    ln = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    P = resample(P, max(6, int(ln / (r * (1.3 if m.hi else 5)))))
    if not m.hi: return m.tube(mt, P, r, 5)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    tg = unit(np.gradient(P, axis=0))
    u = unit(np.cross(tg, [.3, 1, .2])); w = np.cross(tg, u)
    for s in range(2):
        a = d / r * 1.3 + s * math.pi
        m.tube(mt, P + (u * np.cos(a)[:, None] + w * np.sin(a)[:, None]) * r * .45, r * .62, 5)


HS, HC = 1.55, (0, 7.05, .2)


def statue(m):
    m.minfeat = .1
    rest, door = body_mesh(m.hi)
    m.add(rest, ROBE)
    w, h, z = DOOR
    arch = lambda e: [(-w - e, 0), (w + e, 0)] + [((w + e) * math.cos(a), h - .4 + (w + e) * math.sin(a)) for a in np.linspace(0, math.pi, 11)]
    # the passage behind the secret door
    f = cached('body', body)
    A = arch(.16); zf = z
    rings = [[(x, y, zz) for x, y in A] for zz in (0., zf)]
    m.add(g_loft(rings, caps=False).flip(), THRONE.k(.45))
    m.add(g_poly(rings[0], (0, 0, 1)), HOLE)
    m.add(g_poly([(x * .75, y * .85, .03) for x, y in A], (0, 0, 1)), glow('#ffb060', .25, chan=3))
    m.lamp((0, .9, 1.0), '#ffb060', 1.3, 3, (0, 0, 1), k=.35, soft=1)
    with m.part('door', (0, 0, z), solo=True):
        m.add(door, ROBE)
        # thickness behind the carved face, so the door reads as solid while it rises
        m.ext(ROBE.k(.6), arch(.14), .5, (0, 0, zf - .6), plane='xy')
    # a carved surround hides the cut edge of the robe
    O = arch(.2); I_ = arch(.0)
    U = [O[1], *O[2:], O[0], I_[0], *I_[2:][::-1], I_[1]]
    m.ext(ROBE.k(.95), U, .8, (0, 0, zf - .74), plane='xy', b=.04)
    kx, ky, kz = KNEE
    for s in m.mirror():
        m.add(part_mesh('hand', hand, (-.7, -.8, -1.1), (.6, .35, .85), 56, 1800, m.hi), SKIN, X((kx + .42, ky + .66, kz + .2), (10, -10, -8), 1.15))
        m.add(part_mesh('foot', foot, (-.8, -.1, -1.3), (.8, 1.6, 1.3), 48, 1000, m.hi), SKIN.k(.85), X((1.3, 0, 2.0), (0, 6, 0)))
    # mantle and collar
    mantle(m, 4.8, 5.95, (2.75, 1.65), (.85, .8), -.4, .05, .35)
    mantle(m, 5.6, 6.2, (1.9, 1.5), (.78, .75), -.2, .03, .25, .08, 2.)
    # rope belt with a knot and tassels
    belt = [(x, 3.68 - .1 * math.cos(x * 1.2), 1.0) for x in np.linspace(-1.5, 1.5, 9)]
    B = sdf.onto(f, belt, (0, -.2, -1), 4, .08)
    rope(m, B, .12)
    kn = B[5] + (0, 0, .1)
    m.ball(GILT, kn, .22, (1.2, 1, .9), 12)
    for dx, L_ in ((.35, .9), (.6, .65)):
        Q = sdf.onto(f, [kn + (dx * (.5 + t * .6), -L_ * t, 0) for t in np.linspace(0, 1, 7)], (0, -.5, -1), 4, .07); Q[0] = kn
        rope(m, Q, .08)
        e = Q[-1] + (0, 0, .06); m.ball(GILT, e, .12, n=8); m.cyl(GILT, e - (0, .42, 0), .15, .4, 10, r2=.07)
    # head
    with m.at(HC, (6, 0, 0), HS):
        m.add(face_mesh(m.hi), SKIN)
        m.ball(HOLE, (0, MY - .02, .6), .3, (1.05, .4, .2), 10)
        r = random.Random(8)
        for i in range(9):  # worn, uneven teeth
            x = (i - 4) * .058; q = (abs(x) / .3) ** 2; zz = .72 - q * .1; sag = q * .05
            m.box(SKIN.k(1.15), (x, MY + .06 - sag, zz), (.052, .08 * r.uniform(.75, 1.1), .05), .015, rot=(0, -x * 90, r.uniform(-6, 6)))
            if r.random() < .8: m.box(SKIN.k(1.05), (x, MY - .075 - sag * .5, zz - .02), (.05, .06 * r.uniform(.7, 1.2), .05), .015, rot=(0, -x * 90, r.uniform(-6, 6)))
        ex, ey, ez = EYE
        for s, k in ((1, 'L'), (-1, 'R')):
            m.ball(Mat('paint', '#7a1408', .3, emit=.5, wear=0, grime=0), (s * ex, ey, ez + .1), .07, (1.3, .8, .7), 12)
            with m.part('eyes', (0, ey, ez), solo=True, noshadow=1):
                m.ball(glow('#ff4a10', 6, chan=1), (s * ex, ey, ez + .115), .075, (1.4, .8, .7), 12)
                m.lamp((s * ex, ey, ez + .25), '#ff5010', .22, 1, (0, 0, 1), k=.7)
                m.lamp((s * ex, ey, ez + .3), '#ff7020', .6, 1, (0, 0, 1), k=.2, soft=1)
            m.mark('eye' + k, (s * ex, ey, ez + .3))
            m.mark('ear' + k, (s * 1.0, -.1, .05))
        m.mark('head', (0, 0, 0))
    m.mark('door', (0, 0, 2.4)); m.mark('inside', (0, 0, .6)); m.mark('foot', (1.3, 0, 2.9))


def build(): export(statue, 'statue', ground=True, reach=1.5)
