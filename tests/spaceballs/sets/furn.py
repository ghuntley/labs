"""Reusable furniture and dressing. Each piece stands at the origin facing +z (the side a user approaches from),
except seats, which face the way the sitter faces."""
from sk import *

GREY = paint('#9a9c9e', .5, wear=.4, grime=.35)
GREY2 = paint('#7c7e82', .55, wear=.4, grime=.4)
GREY3 = paint('#55585c', .55, wear=.4, grime=.4)
PALE = paint('#b4b6b6', .45, wear=.35, grime=.3)


def crt(m, p, w, h, v=0, kind=None, normal=(0, 0, 1), up=(0, 1, 0), bezel=GREY3, d=.06):
    """A small monitor set into a surface."""
    with m.at(M=look(p, normal, up)):
        m.box(bezel, (0, 0, d / 2 - .01), (w + .08, h + .08, d), .015)
        m.rect(DARK, (0, 0, d - .005), w + .02, h + .02)
        k = kind if kind is not None else v % 5
        m.label(f'crt{k}', (0, 0, d), w, h, v=v % 3)


def keypad(m, p, w, h, normal=(0, 1, 0), up=(0, 0, -1), mt=None):
    mt = mt or keys()
    return m.rect(mt, p, w, h, normal, up, uvoff=(m.r.random(), m.r.random()))


def lamps(m, a, b, n, s=.03, cols=('#ff3020', '#ffb020', '#40e060', '#f0f0ff'), ch=2, seed=0, normal=(0, 0, 1)):
    if not m.hi: n = max(1, n // 3)
    r = random.Random(seed); a, b = np.asarray(a, float), np.asarray(b, float)
    for i in range(n):
        c = r.choice(cols); k = 'blink' if r.random() < .3 else 'flat'
        m.rect(glow(c, r.uniform(1.5, 3), chan=ch, kind=k), a + (b - a) * ((i + .5) / n), s, s, normal)


def console(m, w=1.6, body=GREY, v=0, screen=True, top=1.25):
    """Seated operator's console. The operator sits at +z."""
    d = .8
    prof = [(-d / 2, 0), (d / 2 - .35, 0), (d / 2 - .35, .62), (d / 2, .68), (d / 2, .78), (d / 2 - .3, .86), (-.05, top - .08), (-.1, top), (-d / 2, top)]
    m.profile(body, prof, -w / 2, w / 2, b=.02)
    for s in (-1, 1): m.profile(body.k(.85), [(-d / 2, 0), (d / 2 - .05, 0), (d / 2 + .03, .7), (d / 2 + .03, .8), (-.08, top + .03), (-d / 2, top + .03)], s * w / 2 - .04, s * w / 2 + .04)
    m.rect(DARK, (0, .3, d / 2 - .345), w - .1, .6)
    # desk keys
    n1 = unit((0, .3, .08)); keypad(m, (0, .823, d / 2 - .15), w - .16, .27, n1, (0, .08, -.3))
    # sloped face
    a, b = np.array([0, .86, d / 2 - .3]), np.array([0, top - .08, -.05]); up = unit(b - a); n2 = np.array([0, -up[2], up[1]]); L_ = np.linalg.norm(b - a); c = (a + b) / 2
    if screen:
        sw = min(.6, w * .4)
        crt(m, c + n2 * .0, sw, L_ * .7, v, normal=n2, up=up, d=.03)
        side = (w - sw) / 2 - .14
        if side > .1:
            for s in (-1, 1): keypad(m, c + (s * (sw / 2 + .08 + side / 2), 0, 0) + n2 * .005, side, L_ * .85, n2, up)
    else: keypad(m, c + n2 * .005, w - .16, L_ * .85, n2, up)


def stool(m, seat=None, h=.46, back=True):
    seat = seat or hide('#6a6c70')
    m.cyl(CHROME, (0, 0, 0), .24, .03, 14, r2=.2); m.cyl(CHROME, (0, 0, 0), .03, h - .06, 8)
    m.cyl(seat, (0, h - .08, 0), .23, .09, 16, b=.03)
    if back:
        m.rod(CHROME, (0, h - .06, -.15), (0, h + .25, -.27), .02)
        m.soft(seat, (0, h + .32, -.27), (.42, .26, .07), .03, (-8, 0, 0))


def chair(m, seat, frame=CHROME, h=.46, w=.52, back=.6, arms=True, head=False, base='post'):
    if base == 'post':
        m.cyl(frame, (0, 0, 0), .28, .04, 16, r2=.22); m.cyl(frame, (0, 0, 0), .05, h - .1, 10)
    else:
        for x in (-1, 1):
            for z in (-1, 1): m.box(frame, (x * (w / 2 - .04), (h - .1) / 2, z * .2), (.05, h - .1, .05))
    m.soft(seat, (0, h - .06, .02), (w, .13, .52), .05)
    m.soft(seat, (0, h + back / 2 - .02, -.28), (w, back, .12), .05, (-8, 0, 0))
    if head: m.soft(seat, (0, h + back + .1, -.34), (w * .6, .22, .12), .05, (-8, 0, 0))
    if arms:
        for s in (-1, 1):
            m.soft(seat, (s * (w / 2 + .04), h + .2, 0), (.08, .07, .42), .03); m.box(frame, (s * (w / 2 + .04), h + .05, .12), (.04, .26, .04))


def pedestal(m, body=GREY, w=.8, h=1.15, d=.6, v=0):
    """A standing command pedestal; user at +z."""
    m.profile(body, [(-d / 2, 0), (d / 2 - .1, 0), (d / 2 - .1, h - .35), (d / 2 + .05, h - .25), (d / 2 + .05, h - .18), (-d / 2 + .15, h), (-d / 2, h)], -w / 2, w / 2, b=.02)
    a, b = np.array([0, h - .18, d / 2 + .05]), np.array([0, h, -d / 2 + .15]); up = unit(b - a); n = np.array([0, -up[2], up[1]])
    keypad(m, (a + b) / 2 + n * .006, w - .12, np.linalg.norm(b - a) - .08, n, up)
    m.rect(M_('vent', '#606266', .5, .4, tile=.5), (0, .4, d / 2 - .095), w * .6, .4)
    m.box(GREY3, (0, .04, -.05), (w + .04, .08, d - .06))


def cabinet(m, w=2., h=2.8, d=.7, body=GREY, label=None, screen=None, sw=1.2, sh=.9, sy=1.75, v=0):
    """Tall equipment cabinet with a header and a screen."""
    m.box(body, (0, h / 2, 0), (w, h, d), .03)
    z = d / 2
    m.box(PALE, (0, h - .25, z + .02), (w - .1, .36, .05), .01)
    if label: m.label(label, (0, h - .25, z + .05), w - .3, .26)
    if screen or sw:
        m.framebox(GREY3, (0, sy, z), sw, sh, .08, .08, b=.01)
        m.rect(DARK, (0, sy, z + .01), sw, sh)
        if screen: m.screen(screen, (0, sy, z + .03), sw, sh)
        else: m.label(f'crt{v % 5}', (0, sy, z + .02), sw, sh, v=v % 3)
        side = (w - sw) / 2 - .2
        if side > .12:
            for s in (-1, 1): keypad(m, (s * (sw / 2 + .14 + side / 2), sy, z + .006), side, sh, (0, 0, 1), (0, 1, 0))
    yb = sy - sh / 2 - .2
    if yb > .5:
        keypad(m, (0, yb - .15, z + .006), w - .3, .3, (0, 0, 1), (0, 1, 0))
        m.rect(M_('vent', '#6a6c70', .5, .4, tile=.6), (0, (yb - .4) / 2 + .05, z + .006), w - .5, max(.1, yb - .55))


def railing(m, a, b, h=1., mt=None, posts=1.5, mid=True, r=.03):
    mt = mt or steel('#8a8e94', .4)
    a, b = np.asarray(a, float), np.asarray(b, float); L_ = np.linalg.norm(b - a); n = max(1, round(L_ / posts))
    m.rod(mt, a + (0, h, 0), b + (0, h, 0), r, n=6)
    if mid: m.rod(mt, a + (0, h * .5, 0), b + (0, h * .5, 0), r * .7, n=5)
    for i in range(n + 1):
        p = a + (b - a) * i / n; m.rod(mt, p, p + (0, h, 0), r, n=6, caps=False)


def stairs(m, w, rise, run, mt=GREY2, n=None, rails=True, solid=False, rail=None):
    """Stairs climbing toward +z from the origin."""
    n = n or max(2, round(rise / .2)); sh, sd = rise / n, run / n
    for i in range(n):
        if solid: m.box(mt, (0, (i + 1) * sh / 2, (i + .5) * sd), (w, (i + 1) * sh, sd), skip='-y')
        else: m.box(mt, (0, (i + 1) * sh - .025, (i + .5) * sd), (w, .05, sd + .03))
    if not solid:
        for s in (-1, 1): m.beam(mt.k(.8), (s * w / 2, 0, 0), (s * w / 2, rise, run), .06, .25)
    if rails:
        for s in (-1, 1): railing(m, (s * w / 2, 0, 0), (s * w / 2, rise, run), 1., rail, 1.6)


def blastdoor(m, name, w=3., h=3.4, mt=GREY2, frame=GREY3, t=.5, kind='chamfer', split=True):
    """Door in local XY, opening centred on x=0, floor at 0. Leaves are parts name+'L' and name+'R' (or name+'U')."""
    c = w * .18 if kind == 'chamfer' else .02
    o = .35
    inner = [(-w / 2, 0), (w / 2, 0), (w / 2, h - c), (w / 2 - c, h), (-w / 2 + c, h), (-w / 2, h - c)]
    for s in (-1, 1):
        m.ext(frame, [(s * w / 2, 0), (s * (w / 2 + o), 0), (s * (w / 2 + o), h - c + o * .4), (s * (w / 2 - c + o * .4), h + o), (0, h + o), (0, h), (s * (w / 2 - c), h), (s * w / 2, h - c)], t, plane='xy', mid=True, b=.03)
    if split:
        for s, nm in ((1, 'L'), (-1, 'R')):
            with m.part(name + nm, (0, 0, 0), solo=True):
                pts = [(0, 0), (s * w / 2, 0), (s * w / 2, h - c), (s * (w / 2 - c), h), (0, h)]
                m.ext(mt, pts, .16, plane='xy', mid=True, b=.02)
                for f in (1, -1):
                    m.box(mt.k(.8), (s * w * .25, h * .45, f * .09), (w * .3, h * .6, .03), .01)
                    m.box(GREY3, (s * .06, h * .5, f * .09), (.05, h * .95, .03))
    else:
        with m.part(name + 'U', (0, 0, 0), solo=True):
            m.ext(mt, inner, .16, plane='xy', mid=True, b=.02)
            for f in (1, -1):
                for i in range(5): m.box(mt.k(.85), (0, .4 + i * (h - .8) / 4, f * .09), (w * .8, .12, .04))


def pipes(m, a, b, n=3, r=.08, gap=.22, side=(0, 1, 0), mats=None, seed=0):
    rr_ = random.Random(seed); a, b, side = (np.asarray(q, float) for q in (a, b, side))
    mats = mats or [steel('#7a7e84', .45), paint('#6a6c70'), paint('#8a6a40', .5)]
    off = 0
    for i in range(n):
        q = r * rr_.uniform(.5, 1.3); off += q
        m.rod(rr_.choice(mats), a + side * off, b + side * off, q, n=8, caps=False); off += q + gap * .3
    L_ = np.linalg.norm(b - a)
    if m.hi:
        for i in range(int(L_ // 3) + 1):
            p = a + (b - a) * (i + .5) / (int(L_ // 3) + 1); m.beam(GREY3, p - side * .05, p + side * (off + .05), r * 3, .08, up=unit(b - a))


def crate(m, s=1., mt=None, h=None):
    mt = mt or paint('#6a7068', .6, wear=.6); h = h or s * .8
    m.box(mt, (0, h / 2, 0), (s, h, s * .8), .03 * s)
    for y in (.08, .92): m.box(mt.k(.75), (0, h * y, 0), (s * 1.03, h * .1, s * .83))
    for x in (-.4, .4): m.box(mt.k(.75), (x * s, h / 2, 0), (s * .08, h, s * .84))
    m.clutter += 1


def barrel(m, r=.3, h=.9, mt=None):
    mt = mt or paint('#7a3a2a', .5, wear=.7, grime=.6)
    m.lathe(mt, [(0, 0), (r * .95, 0), (r, .03), (r, h * .3), (r * 1.04, h * .32), (r, h * .35), (r, h * .65), (r * 1.04, h * .67), (r, h * .7), (r, h - .03), (r * .95, h), (0, h - .02)], 14)
    m.clutter += 1


def mug(m, p, c='#e8e4dc'):
    if not m.hi: return
    m.lathe(gloss(c, .3), [(0, 0), (.04, 0), (.042, .1), (.036, .1), (.034, .08), (0, .08)], 10, p); m.clutter += 1


def bottle(m, p, c='#3a6a3a', h=.3, r=.04):
    m.lathe(gloss(c, .15, wear=0), [(0, 0), (r, 0), (r, h * .6), (r * .35, h * .78), (r * .35, h), (0, h)], 8, p); m.clutter += 1


def can(m, p, c='#c03020'):
    if not m.hi: return
    m.cyl(steel(c, .35), p, .033, .12, 8); m.clutter += 1


def papers(m, p, n=4, seed=0, spread=.15):
    if not m.hi: return
    r = random.Random(seed)
    for i in range(n): m.box(paint('#e8e4d8', .8, wear=0, grime=.1), (p[0] + r.uniform(-spread, spread), p[1] + .003 + i * .003, p[2] + r.uniform(-spread, spread)), (.21, .003, .29), rot=(0, r.uniform(0, 180), 0), skip='-y')
    m.clutter += 1


def table(m, w, d, h=.76, top=None, leg=None, t=.05):
    top = top or woodm(); leg = leg or top
    m.box(top, (0, h - t / 2, 0), (w, t, d), .01)
    for x in (-1, 1):
        for z in (-1, 1): m.box(leg, (x * (w / 2 - .08), (h - t) / 2, z * (d / 2 - .08)), (.06, h - t, .06))


def roundtable(m, r=.5, h=.76, top=None, leg=None):
    top = top or woodm(); leg = leg or BRASS
    m.cyl(top, (0, h - .05, 0), r, .05, 24, b=.015)
    m.lathe(leg, [(r * .5, 0), (r * .5, .03), (.06, .12), (.04, h * .5), (.07, h * .7), (.05, h - .05)], 12)


def column(m, r, h, mt, cap=None, n=16, flutes=False):
    cap = cap or mt
    m.box(cap, (0, r * .3, 0), (r * 2.8, r * .6, r * 2.8), r * .08)
    m.lathe(cap, [(r * 1.3, r * .6), (r * 1.35, r * .8), (r * 1.15, r), (r * 1.2, r * 1.15), (r, r * 1.3)], n)
    m.lathe(mt, [(r, r * 1.3), (r * 1.02, h * .35), (r * .86, h - r * 1.6)], n)
    m.lathe(cap, [(r * .86, h - r * 1.6), (r, h - r * 1.5), (r * .9, h - r * 1.4), (r * 1.1, h - r), (r * 1.45, h - r * .5)], n)
    m.box(cap, (0, h - r * .25, 0), (r * 3, r * .5, r * 3), r * .08)


def candle(m, p, h=.25, r=.025, ch=3, glowsize=.12):
    m.cyl(soft('paint', '#f0e8d0', rough=.6), p, r, h, 6)
    q = (p[0], p[1] + h + .03, p[2])
    m.ball(glow('#ffb050', 5, chan=ch, kind='pulse'), q, .015, (1, 2, 1), 6)
    if glowsize: m.lamp(q, '#ffa040', glowsize, ch, k=.5, soft=.8)


def chandelier(m, p, r=1., n=10, drop=2., mt=BRASS, ch=3):
    x, y, z = p
    m.rod(mt, (x, y, z), (x, y + drop, z), .03, n=6)
    m.lathe(mt, [(0, -.6 * r), (.08 * r, -.5 * r), (.15 * r, -.3 * r), (.08 * r, -.1 * r), (.2 * r, 0), (.1 * r, .2 * r), (.05 * r, .5 * r), (0, .6 * r)], 12, p)
    for tier, (rr_, yy, k) in enumerate(((r, 0, n), (r * .6, .35 * r, max(5, n // 2)))):
        m.torus(mt, (x, y + yy, z), rr_, .025 * r, 24, 5)
        for i in range(k):
            a = i * TAU / k + tier * .3; q = (x + math.cos(a) * rr_, y + yy, z + math.sin(a) * rr_)
            if i % 2 == 0 or not m.hi: m.tube(mt, spline([(x, y + yy - .2 * r, z), (x + math.cos(a) * rr_ * .6, y + yy - .25 * r, z + math.sin(a) * rr_ * .6), q], 3), .015 * r, 4, caps=False)
            m.cyl(mt, q, .05 * r, .04 * r, 6)
            candle(m, (q[0], q[1] + .04 * r, q[2]), .16 * r, .02 * r, ch, .25 * r if i % 2 == 0 else 0)
            if m.hi: m.ball(glass('#c0d0e0', emit=.3), (q[0], q[1] - .12 * r, q[2]), .03 * r, (1, 1.8, 1), 5)


def vase(m, p, s=1., mt=None, flowers=('#f0f0f0', '#f0a0b0', '#e04060'), n=9, seed=0):
    mt = mt or gloss('#e8e4dc', .2)
    m.lathe(mt, [(0, 0), (.1 * s, 0), (.08 * s, .05 * s), (.16 * s, .2 * s), (.1 * s, .38 * s), (.13 * s, .45 * s), (.1 * s, .45 * s)], 12, p)
    bouquet(m, (p[0], p[1] + .5 * s, p[2]), .25 * s, flowers, n, seed)


def bouquet(m, p, r=.25, cols=('#f4f0ec', '#f0a0b4', '#e86a80'), n=9, seed=0):
    rr_ = random.Random(seed); p = np.asarray(p, float)
    m.ball(leaf('#3a5a28', tile=.5), p, r * .8, (1, .8, 1), 8)
    for i in range(n if m.hi else max(3, n // 3)):
        a = rr_.uniform(0, TAU); e = rr_.uniform(-.2, 1.3)
        q = p + np.array([math.cos(a) * math.cos(e), math.sin(e) * .8, math.sin(a) * math.cos(e)]) * r * .85
        m.ball(soft('cloth', rr_.choice(cols), tile=.2), q, r * rr_.uniform(.22, .32), (1, .8, 1), 7)
    m.clutter += 1


def plant(m, p, s=1., seed=0, pot=None):
    rr_ = random.Random(seed); p = np.asarray(p, float)
    m.lathe(pot or paint('#a85a3a', .7), [(0, 0), (.18 * s, 0), (.25 * s, .4 * s), (.27 * s, .45 * s), (.23 * s, .45 * s), (0, .4 * s)], 12, p)
    for i in range(9 if m.hi else 5):
        a = i * 2.4; L_ = rr_.uniform(.6, 1.1) * s; d = np.array([math.cos(a), 0, math.sin(a)]); b = p + (0, .4 * s, 0)
        pts = [b, b + d * L_ * .2 + (0, L_ * .6, 0), b + d * L_ * .6 + (0, L_ * .8, 0), b + d * L_ * .9 + (0, L_ * .55, 0)]
        m.add(sweep(pts, [(.02 * s, .01), (.12 * s, .015), (.1 * s, .01), (.01, .005)], 4, 3), leaf('#3c6a2c', tile=.6))
    m.clutter += 1


def picture(m, key, p, w, h, normal=(0, 0, 1), frame=BRASS, t=.08, **k):
    with m.at(M=look(p, normal)):
        m.framebox(frame, (0, 0, 0), w, h, t, .06, b=.015)
        m.rect(DARK, (0, 0, .01), w, h)
        m.label(key, (0, 0, .02), w, h, **k)


def sconce(m, p, normal=(0, 0, 1), c='#ffc080', ch=3):
    with m.at(M=look(p, normal)):
        m.box(BRASS, (0, 0, .02), (.14, .3, .04), .01)
        m.tube(BRASS, spline([(0, -.05, .03), (0, -.12, .15), (0, 0, .25)], 3), .015, 5)
        m.cyl(BRASS, (0, 0, .25), .05, .04, 8); candle(m, (0, .04, .25), .15, .02, ch, .3)


def banner(m, key, p, w, h, normal=(0, 0, 1), mt=None, **k):
    """Hanging banner; p is the top centre."""
    mt = mt or soft('velvet', '#7a1830')
    with m.at(M=look(p, normal)):
        m.rod(BRASS, (-w / 2 - .1, 0, .08), (w / 2 + .1, 0, .08), .03)
        for s in (-1, 1): m.ball(BRASS, (s * (w / 2 + .12), 0, .08), .05, n=8)
        pts = [(-w / 2, 0), (w / 2, 0), (w / 2, -h), (0, -h + w * .35), (-w / 2, -h)]
        m.ext(mt, pts, .02, (0, 0, .07), plane='xy')
        if key: m.label(key, (0, -h * .42, .1), w * .8, min(w * .8, h * .6) if not k.get('tall') else h * .7, **{a: b for a, b in k.items() if a != 'tall'})


def sofa(m, w, mt, frame=None, d=.85, arms=True, n=None):
    frame = frame or mt.k(.7); n = n or max(1, round(w / .8))
    m.box(frame, (0, .17, 0), (w, .3, d), .04)
    cw = (w - (.3 if arms else 0)) / n
    for i in range(n):
        x = (i - (n - 1) / 2) * cw
        m.soft(mt, (x, .39, .08), (cw - .02, .16, d - .2), .06, puff=.02)
        m.soft(mt, (x, .72, -d / 2 + .14), (cw - .02, .6, .2), .07, (-10, 0, 0), .02)
    m.box(frame, (0, .5, -d / 2 + .05), (w, .9, .1), .03)
    if arms:
        for s in (-1, 1): m.soft(frame, (s * (w / 2 - .08), .35, 0), (.16, .66, d), .06)


def shelf(m, w, h, d=.35, mt=None, fill=None, rows=5):
    mt = mt or woodm('#5a3a22', 'walnut')
    for s in (-1, 1): m.box(mt, (s * w / 2, h / 2, 0), (.05, h, d))
    m.box(mt, (0, h, 0), (w + .1, .06, d + .04)); m.box(mt.k(.6), (0, h / 2, -d / 2), (w, h, .02))
    if fill is not None:
        m.rect(fill, (0, h / 2, d * .2), w - .05, h - .05, uv=(0, 0, (w) / (h / rows * 2), rows / 2))
    else:
        for i in range(rows): m.box(mt, (0, .05 + i * h / rows, 0), (w, .04, d))


def desk(m, w=2.4, d=1.1, h=.8, mt=None, top=None, trim=None):
    """Executive desk; the sitter is at -z."""
    mt = mt or woodm('#4a2a1a', 'walnut', rough=.35)
    m.box(top or mt, (0, h - .03, 0), (w, .06, d), .015)
    for s in (-1, 1):
        m.box(mt, (s * (w / 2 - .35), (h - .06) / 2, 0), (.6, h - .06, d - .1), .01)
        for i in range(3):
            m.box(mt.k(1.15), (s * (w / 2 - .35), .14 + i * .22, -d / 2 + .04), (.5, .18, .03), .01); m.box(BRASS, (s * (w / 2 - .35), .14 + i * .22, -d / 2 + .02), (.12, .02, .03))
    m.box(mt, (0, (h - .06) / 2 + .05, d / 2 - .1), (w - 1.2, h - .2, .05))
    if trim:
        for i in (-1, 0, 1): m.framebox(trim, (i * w / 3.2, h / 2 - .03, d / 2 - .06 if i else d / 2 - .075), w / 3.2 - .25, h - .3, .025, .02)


def rug(m, x, z, w, d, mt=None, y=.012, border=None):
    mt = mt or full('rug', tile=1.6, rough=.95, kind='soft')
    if border: m.box(border, (x, y / 2, z), (w + .3, y, d + .3), skip='-y')
    m.floor(mt, x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + .004, cell=2)


def desklamp(m, p, shade='#2a6a3a', ch=3):
    x, y, z = p
    m.cyl(BRASS, p, .08, .02, 10); m.rod(BRASS, p, (x, y + .35, z), .012)
    m.cyl(gloss(shade), (x - .15, y + .36, z), .07, .3, 10, axis='x')
    m.box(lamp('#ffe0a0', 3, ch), (x, y + .3, z), (.26, .02, .08))


def floorlamp(m, p, shade='#e8d0a0', ch=3, h=1.5):
    x, y, z = p
    m.cyl(BRASS, p, .16, .03, 12); m.rod(BRASS, p, (x, y + h, z), .015)
    m.lathe(M_('cloth', shade, .9, emit=.8, chan=ch, wear=0, grime=0, tile=.4), [(.24, h - .1), (.15, h + .2)], 14, p)
    m.add(g_lathe([(.15, h + .2), (.24, h - .1)], 14), lamp('#ffd8a0', 1.5, ch), T(p))
