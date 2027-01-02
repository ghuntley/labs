"""Classical and royal fittings for Druidia: mouldings, arched windows, drapes, flowers, gilded furniture."""
from kit2 import *
from capital import along

GILT = gold('#d8a848', .3)
IVORY = paint('#e8e0d0', .5, wear=.1, grime=.15)
OAK = woodm('#c89a68', rough=.45, wear=.1, grime=.15, tile=1.6)
OAK2 = woodm('#a87a4c', rough=.45, wear=.1, grime=.2, tile=1.6)
MAHOG = woodm('#6a3420', 'walnut', rough=.35, wear=.1, grime=.15)
CRIMSON = soft('velvet', '#8a1424', tile=.8)
VELV = lambda c: soft('velvet', c, tile=.8)
DAY = glow('#fff4e4', 1.6, chan=1)
WALLP = lambda c='#e6dccb': M_('paint', c, .85, wear=0, grime=.12, tile=4)
RUN = lambda c='#7a2028': soft('velvet', c, tile=1.5, rough=1)
BLOOMS = ('#f6f2ec', '#f6f2ec', '#f4c0cc', '#e88aa4', '#f8e0a0', '#c8a8e0')


def moulding(m, mt, L_, y, kind='crown', s=1., x=0.):
    """A run of moulding along local x, projecting toward +z."""
    P = {'crown': [(0, 0), (.04, 0), (.06, .05), (.16, .14), (.2, .16), (.22, .24), (0, .24)],
         'base': [(0, 0), (.05, 0), (.05, .16), (.03, .2), (0, .22)],
         'rail': [(0, 0), (.04, .01), (.05, .04), (.03, .07), (0, .08)],
         'cornice': [(0, 0), (.1, 0), (.1, .3), (.18, .34), (.18, .4), (.4, .5), (.45, .62), (.45, .7), (0, .7)]}[kind]
    return m.profile(mt, [(a * s, y + b * s) for a, b in P], x - L_ / 2, x + L_ / 2)


def wainscot(m, L_, h=1.1, mt=IVORY, trim=None, n=None, x=0.):
    trim = trim or mt
    m.box(mt, (x, h / 2, .02), (L_, h, .04), skip='-z')
    moulding(m, trim, L_, 0, 'base', 1, x); moulding(m, trim, L_, h, 'rail', 1.2, x)
    n = n or max(1, round(L_ / 1.2)); w = L_ / n
    for i in range(n):
        c = x - L_ / 2 + (i + .5) * w
        if m.hi: m.framebox(trim, (c, h / 2 + .08, .04), w - .3, h - .55, .04, .025)
        else: m.rect(mt.k(.9), (c, h / 2 + .08, .045), w - .3, h - .55)


def pilaster(m, x, h, w=.5, mt=IVORY, cap=GILT, d=.12):
    m.box(mt, (x, h / 2, d / 2), (w, h, d), .01, skip='-z')
    m.box(mt, (x, .2, d / 2 + .03), (w + .12, .4, d + .06), .01, skip='-z')
    m.box(cap, (x, h - .2, d / 2 + .04), (w + .1, .3, d + .08), .02, skip='-z'); m.box(mt, (x, h - .03, d / 2 + .06), (w + .2, .08, d + .12), skip='-z')
    if m.hi:
        for i in (-1, 0, 1): m.box(mt.k(.85), (x + i * w * .25, h / 2, d + .002), (w * .1, h - 1.2, .01), skip='-z')


def archwin(m, p, w, h, kind='round', fill=DAY, frame=IVORY, t=.15, bars=3, rows=5, bar=None, normal=(0, 0, 1), uv=2.):
    """An arched window on a wall. p is the bottom centre."""
    bar = bar or frame
    with onwall(m, p, normal):
        inner = m.arch(w, h, kind, 12); outer = [(x, y) for x, y in m.arch(w + 2 * t, h + t, kind, 12, 0)]
        outer = [(outer[0][0], -t)] + outer[1:-1] + [(outer[-1][0], -t)]
        g = g_poly([(x, y, .02) for x, y in inner], (0, 0, 1)); g.UV = g.P[:, :2]
        m.add(g, fill, uvoff=(m.r.random(), m.r.random()))
        m.ring(frame, outer, inner, .16, b=.02)
        spring = h - (w / 2 if kind == 'round' else w * .75 if kind == 'point' else w * .2)
        for i in range(1, bars):
            x = -w / 2 + i * w / bars; top = spring + (h - spring) * math.sqrt(max(0, 1 - (x / (w / 2)) ** 2)) * (.9 if kind == 'point' else 1)
            m.box(bar, (x, top / 2, .05), (.05, top, .05), skip='-z')
        for j in range(1, rows + 1):
            if j * spring / rows <= spring + .01: m.box(bar, (0, j * spring / rows, .05), (w, .05, .05), skip='-z')
        m.box(frame, (0, -t - .05, .12), (w + 2 * t + .2, .1, .24), .02)


def drapes(m, p, w, h, mt=CRIMSON, normal=(0, 0, 1), share=.3, valance=True, tie=GILT):
    """Heavy curtains tied back either side of an opening whose bottom centre is p."""
    with onwall(m, p, normal):
        cw = w * share + .3
        for s in (-1, 1):
            x0 = s * (w / 2 + .35)
            def f(u, v, s=s, x0=x0):
                # v=0 at the floor; pinched at the tie
                k = .45 + .55 * min(1, abs(v - .35) * (2.2 if v > .35 else 1.6))
                xx = x0 - s * u * cw * k
                return (xx, v * h, .22 + .07 * math.sin(u * 5 * TAU) * (.6 + .4 * k))
            g = skin(patch(f, 20 if m.hi else 8, 10 if m.hi else 4), out=(0, 0, 1))
            m.add(tint(g, lambda P, N: .65 + .35 * np.abs(N[:, 2])).two(), mt)
            m.torus(tie, (x0 - s * cw * .22, h * .35, .22), cw * .25, .025, 12, 4)
        if valance:
            n = max(2, round((w + .7) / 1.2)); W_ = w + .8
            for i in range(n):
                a = -W_ / 2 + i * W_ / n
                f = lambda u, v, a=a: (a + u * W_ / n, h - v * (.25 + .45 * math.sin(u * math.pi)), .36 + .05 * math.sin(v * 9) * math.sin(u * math.pi))
                g = skin(patch(f, 8 if m.hi else 4, 6 if m.hi else 2), out=(0, 0, 1))
                m.add(tint(g, lambda P, N: .7 + .3 * np.clip(N[:, 1] + .6, 0, 1)).two(), mt.k(1.1))
            m.box(tie, (0, h + .05, .25), (W_ + .1, .14, .4), .02)


def sheers(m, L_, y0, y1, z=.15, c='#f4eee4', e=.35):
    """Floor-length translucent curtains glowing with daylight."""
    mt = M_('cloth', c, .9, emit=e, wear=0, grime=0, tile=1., chan=1)
    n = max(4, int(L_ / .22))
    f = lambda u, v: ((u - .5) * L_, lerp(y0, y1, v), z + .06 * math.sin(u * n * TAU))
    g = skin(patch(f, n * (4 if m.hi else 2), 2), out=(0, 0, 1))
    m.add(tint(g, lambda P, N: .78 + .22 * np.abs(N[:, 2])), mt)


def bloom(m, p, r, c, n=6):
    m.add(g_sphere(r, n, 3, True), soft('cloth', c, tile=.2), frame(p, unit((m.r.uniform(-1, 1), m.r.uniform(.2, 1.5), m.r.uniform(-1, 1)))) @ S(1, .7, 1))


def flowers(m, p, r=.3, cols=BLOOMS, n=14, seed=0, s=(1, .85, 1), spikes=0):
    """A full floral arrangement."""
    rr_ = random.Random(seed); p = np.asarray(p, float); s = np.asarray(s, float)
    g = blob(r * .85, s, 10 if m.hi else 6, lambda P, N: P * (1 + .25 * np.sin(N[:, :1] * 8 + seed) * np.sin(N[:, 2:] * 7)))
    m.add(g, leaf('#4a6e34', tile=.5), T(p))
    k = int(n * 2.2) if m.hi else max(5, n // 2)
    bud = g_lathe([(1, 0), (.75, .5), (0, .7)], 5, sharp=80)
    # loose clusters of one colour each
    for c_ in range(max(3, k // 4)):
        a = rr_.uniform(0, TAU); e = rr_.uniform(-.4, 1); q = math.sqrt(max(0, 1 - e * e)); c0 = np.array([math.cos(a) * q, e, math.sin(a) * q]); col = rr_.choice(cols)
        for i in range(4):
            d = unit(c0 + np.array([rr_.uniform(-.4, .4) for _ in range(3)]))
            b = min(r * rr_.uniform(.12, .26), .11) * (1 if m.hi else 1.6)
            m.add(bud, soft('cloth', col if i else rr_.choice(cols), tile=.2), frame(p + d * s * r * rr_.uniform(.75, 1.05), d) @ S(b, b * .8, b))
    if m.hi:
        for i in range(6):   # trailing fronds
            a = rr_.uniform(0, TAU); d = np.array([math.cos(a), 0, math.sin(a)])
            m.add(sweep([p + d * r * .5, p + d * r * 1.1 + (0, .1 * r, 0), p + d * r * 1.4 - (0, .5 * r, 0)], [(.03 * r, .01), (.16 * r, .01), (.01, .005)], 4, 2), leaf('#4a6e34', tile=.5))
    if m.hi:
        for i in range(spikes):
            a = i * 2.4; d = unit((math.cos(a) * .5, 1, math.sin(a) * .5)); b = p + d * r * .6
            m.rod(soft('cloth', cols[i % len(cols)]), b, b + d * r * 1.1, r * .1, r * .02, 5, caps=False)
    m.clutter += 1


def topiary(m, p, h=1.8, cols=BLOOMS, seed=0, stand=None):
    """Flowers on a tall stand."""
    x, y, z = p; stand = stand or GILT
    m.lathe(stand, [(.2, 0), (.2, .04), (.05, .15), (.03, h * .5), (.05, h * .55), (.03, h * .6), (.03, h - .3), (.16, h - .15), (.18, h - .1), (0, h - .1)], 10, p)
    flowers(m, (x, y + h + .1, z), .36, cols, 18, seed, spikes=5)


def urn(m, p, s=1., mt=None):
    mt = mt or marble('#e8e2d8')
    m.lathe(mt, [(0, 0), (.22 * s, 0), (.22 * s, .06 * s), (.1 * s, .15 * s), (.08 * s, .25 * s), (.3 * s, .45 * s), (.34 * s, .7 * s), (.38 * s, .78 * s), (0, .74 * s)], 14, p)


def plinth(m, p, h=1.1, w=.45, mt=None):
    mt = mt or marble()
    x, y, z = p
    m.box(mt, (x, y + .08, z), (w + .12, .16, w + .12), .02); m.box(mt, (x, y + h / 2, z), (w, h - .2, w), .01); m.box(mt, (x, y + h - .06, z), (w + .14, .12, w + .14), .02)


def garland(m, a, b, sag=.25, r=.07, cols=BLOOMS, seed=0, bows=True):
    rr_ = random.Random(seed); a, b = np.asarray(a, float), np.asarray(b, float)
    pts = [a + (b - a) * t - (0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, 9 if m.hi else 5)]
    m.tube(leaf('#4a6a34', tile=.5), pts, r, 6, caps=False)
    if m.hi:
        n = max(3, int(np.linalg.norm(b - a) / .25))
        for i in range(n):
            t = (i + .5) / n; q = a + (b - a) * t - (0, sag * 4 * t * (1 - t), 0)
            bloom(m, q + np.array([rr_.uniform(-1, 1), rr_.uniform(-.3, 1), rr_.uniform(-1, 1)]) * r * .8, r * .8, rr_.choice(cols), 5)
    if bows: bow(m, a)


def bow(m, p, s=1., c='#f6f2ec', yaw=0):
    mt = soft('cloth', c, rough=.6)
    with m.at(p, (0, yaw, 0), s):
        for k in (-1, 1):
            m.ball(mt, (k * .08, 0, 0), .07, (1.2, .7, .35), 6, rot=(0, 0, k * 20))
            m.box(mt, (k * .04, -.16, 0), (.035, .28, .008), rot=(0, 0, k * 12))
        m.ball(mt, (0, 0, 0), .04, n=6)


def stanchion(m, p, h=1.):
    m.lathe(GILT, [(.16, 0), (.15, .04), (.04, .1), (.03, h - .1), (.06, h - .06), (.05, h), (0, h + .04)], 10, p)


def rope(m, a, b, sag=.3, mt=CRIMSON):
    m.cable(mt, a, b, sag, .025)


def candelabra(m, p, h=1.6, n=5, ch=3):
    x, y, z = p
    m.lathe(GILT, [(.22, 0), (.2, .06), (.06, .2), (.035, h * .5), (.06, h * .55), (.035, h * .6), (.03, h)], 10, p)
    candle(m, (x, y + h, z), .25, .025, ch, .3)
    for i in range(n - 1):
        a = i / (n - 1) * TAU; d = np.array([math.cos(a), 0, math.sin(a)]) * .3
        q = np.array([x, y + h - .15, z]) + d
        m.tube(GILT, spline([(x, y + h - .4, z), np.array([x, y + h - .4, z]) + d * .8, q], 3), .015, 4, caps=False)
        m.cyl(GILT, q, .05, .04, 8); candle(m, q + (0, .04, 0), .22, .025, ch, .2 if i % 2 == 0 else 0)


def giltchair(m, mt=CRIMSON, w=.6, back=.9, arms=True, grand=False):
    """A gilded armchair."""
    for sx in (-1, 1):
        for sz in (-1, 1): m.lathe(GILT, [(.025, 0), (.04, .1), (.03, .2), (.05, .3), (.04, .36)], 8, (sx * (w / 2 - .05), 0, sz * .24))
    m.box(GILT, (0, .37, 0), (w, .07, .58), .02)
    m.soft(mt, (0, .44, .02), (w - .04, .1, .54), .04, puff=.015)
    top = .4 + back
    out = [(-w / 2, .4), (w / 2, .4), (w / 2, top - .15)] + [(w / 2 * math.cos(t), top - .15 + .2 * math.sin(t)) for t in np.linspace(.3, math.pi - .3, 7)] + [(-w / 2, top - .15)]
    m.ext(GILT, out, .07, (0, 0, -.33), plane='xy', b=.015)
    inn = [(x * .82, .5 + (y - .4) * .86) for x, y in out]
    m.ext(mt, inn, .06, (0, 0, -.27), plane='xy', b=.02)
    if grand:
        m.ext(GILT, [(-.2, top), (-.25, top + .25), (-.1, top + .15), (0, top + .35), (.1, top + .15), (.25, top + .25), (.2, top)], .05, (0, 0, -.32), plane='xy')
        for s in (-1, 1): m.ball(GILT, (s * w / 2, top - .1, -.3), .06, n=8)
    if arms:
        for s in (-1, 1):
            m.tube(GILT, spline([(s * w / 2, .7, -.28), (s * (w / 2 + .04), .68, 0), (s * (w / 2 + .02), .66, .24), (s * (w / 2 - .03), .4, .22)], 3), .03, 6)
            m.soft(mt, (s * (w / 2 + .03), .72, -.05), (.08, .05, .3), .02)


def thronechair(m, mt=None):
    mt = mt or M_('tuft', '#8a1424', .8, wear=0, grime=.1, tile=.5, kind='soft')
    with m.at(s=(1.5, 1, 1.3)): giltchair(m, mt, .6, 1.7, True, True)
    for s in (-1, 1):
        m.lathe(GILT, [(.06, 0), (.08, .1), (.05, .3), (.07, 1.9), (.1, 2.0), (.04, 2.2), (0, 2.35)], 10, (s * .5, 0, -.4))
    m.label('royal', (0, 1.75, -.25), .4, .4)


def doubledoor(m, name, w=3.6, h=4.4, mt=OAK, trim=GILT, frame=None, kind='flat'):
    """Tall hinged doors in local XY. Hinges at ±w/2; leaves name+'L' (+x) and name+'R'."""
    frame = frame or mt.k(.85)
    for s in (-1, 1): m.box(frame, (s * (w / 2 + .15), h / 2, 0), (.3, h, .4), .03)
    m.box(frame, (0, h + .15, 0), (w + .6, .3, .4), .03)
    m.box(frame, (0, h + .38, .05), (w + 1.0, .16, .55), .03)
    m.box(trim, (0, h + .3, .26), (w + .9, .05, .05))
    for s, n in ((1, 'L'), (-1, 'R')):
        with m.part(name + n, (s * w / 2, 0, 0), solo=True):
            c = s * w / 4
            m.box(mt, (c, h / 2, 0), (w / 2 - .01, h, .1), .015)
            rows = 3 if h > 3 else 2; ph = (h - .3) / rows
            for f in (1, -1):
                for j in range(rows):
                    y = .15 + (j + .5) * ph
                    m.box(mt.k(1.08), (c, y, f * .06), (w / 2 - .5, ph - .35, .03), .012)
                    m.framebox(trim, (c, y, f * .05), w / 2 - .36, ph - .22, .04, .03, (0, 0, f))
                m.rod(trim, (s * .15, 1.0, f * .12), (s * .15, 1.6, f * .12), .025, n=6)
                for y in (1.05, 1.55): m.rod(trim, (s * .15, y, f * .05), (s * .15, y, f * .12), .015, n=4)


def vestibule(m, w, h, d=4, fl=None, wl=None, c='#fff0d8', e=1.5):
    """A bright passage behind a doorway."""
    fl = fl or marble('#c8c0b0'); wl = wl or plaster('#d8ccb8')
    with m.shell():
        m.room(-w / 2, -d, w / 2, 0, h, fl, wl, wl, {'n': [(-w / 2, w / 2, 0, h)]})
        # a panelled antechamber with a sunlit window at its end
        wood = OAK2
        for (px, pz, yaw, L_) in ((0, -d, 0, w), (-w / 2, -d / 2, 90, d), (w / 2, -d / 2, -90, d)):
            with m.at((px, 0, pz), (0, yaw, 0)):
                wainscot(m, L_, 1.0, OAK, wood); moulding(m, wood, L_, h - .25, 'crown')
                if yaw and d >= 3:
                    picture(m, 'portrait', (0, min(2.2, h * .55), .02), .8, 1.05, frame=GILT, t=.08, v=3 if yaw > 0 else 4)
                    sconce(m, (L_ * .3, 2.0, .02))
        ww = min(w * .5, 1.8); wh = h - 1.6
        archwin(m, (0, 1.25, -d + .05), ww, wh, 'round', glow(c, e, chan=7), wood, .12, 3, 4, wood)
        if w > 3:
            for s in (-1, 1): m.drape(VELV('#7a1424'), (s * (ww / 2 + .15), -d + .3), (s * (ww / 2 + .75), -d + .3), 0, h - .3, 4, .06)
        m.floor(RUN(), -w * .25, -d, w * .25, 0, .012)
    m.light((0, h * .5, -d * .5), c, 1.2, d + 4, ch=7)


def bust(m, p, s=1., mt=None, yaw=0, seed=0):
    """A marble bust of an ancestor."""
    from face import head
    from sdf import sculpt, ell
    mt = mt or marble('#e6e0d6', rough=.35)
    key = ('bust', seed, m.lod)
    if key not in _cache:
        r = random.Random(seed)
        f = head(jaw=r.uniform(.95, 1.2), nose=r.uniform(1, 1.4), chin=1.2, brow=1.2, ears=True, old=r.uniform(.3, 1), smile=r.uniform(-.3, .5))
        f = f.u(ell((0, .5, -.25), (.72, .62, .85)), .12)
        for i in range(7):
            a = lerp(-2.2, 2.2, i / 6); f = f.u(ell((math.sin(a) * .62, .2 - .1 * (i % 2), -math.cos(a) * .6 - .15), (.2, .3, .2)), .1)
        f = f.u(ell((0, -2.1, -.2), (1.7, .75, .75)), .3)
        from sdf import plane
        f = f & plane((0, -1, 0), 2.3)
        _cache[key] = sculpt(f, (-1.9, -2.4, -1.3), (1.9, 1.3, 1.2), 56 if m.hi else 28, 2400 if m.hi else 600, 90)
    with m.at(p, (0, yaw, 0), s):
        m.lathe(mt, [(.12, 0), (.12, .03), (.06, .08), (.08, .14), (0, .14)], 12)
        m.add(_cache[key], mt, T(0, .14 + 2.3 * .13, 0) @ S(.13))


_cache = {}


def carpet(m, x0, z0, x1, z1, mt=None, edge=None, y=.012):
    mt = mt or RUN()
    edge = edge or soft('cloth', '#c8a048', tile=.5)
    m.floor(mt, x0, z0, x1, z1, y, cell=1.5)
    e = .08
    if (x1 - x0) < (z1 - z0):
        for x in (x0 + .12, x1 - .12 - e): m.floor(edge, x, z0, x + e, z1, y + .004, cell=4)
    else:
        for z in (z0 + .12, z1 - .12 - e): m.floor(edge, x0, z, x1, z + e, y + .004, cell=4)


def bigrug(m, x, z, w, d, tile=2.4, edge='#5a1018'):
    m.floor(RUN(edge), x - w / 2 - .3, z - d / 2 - .3, x + w / 2 + .3, z + d / 2 + .3, .01, cell=2)
    m.floor(full('rug', tile=tile, rough=.95, kind='soft')('#b09a90'), x - w / 2, z - d / 2, x + w / 2, z + d / 2, .016, cell=1.5)
