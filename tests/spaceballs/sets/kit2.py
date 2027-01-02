"""More shared dressing: windows, cloth, household clutter, plants and trees."""
from furn import *


def onwall(m, p, normal, up=(0, 1, 0)):
    """with onwall(m, p, n): local XY on a surface, +z out of it."""
    return m.at(M=look(p, normal, up))


def window(m, p, w, h, normal=(0, 0, 1), r=.1, t=.06, d=.08, mt=None, fill=None, fw=None, fh=None):
    """Rounded window surround. `fill` closes the corners of a rectangular wall cut."""
    mt = mt or CHROME
    with onwall(m, p, normal):
        n = 4 if m.hi else 2
        m.ring(mt, rrect(w + 2 * t, h + 2 * t, r + t, n), rrect(w, h, r, n), d, (0, 0, -d * .6))
        if fill is not None:
            a, b = (fw or w) / 2 + .01, (fh or h) / 2 + .01
            m.ring(fill, [(-a, -b), (a, -b), (a, b), (-a, b)], rrect(w + t, h + t, r + t / 2, n), .02, (0, 0, -.015))


def curtains(m, p, w, h, normal, mt, share=.22, rod=CHROME):
    """A pair of curtains drawn to either side of a window centred on p."""
    with onwall(m, p, normal):
        y0, y1 = -h / 2 - .08, h / 2 + .1
        m.rod(rod, (-w / 2 - .15, y1, .08), (w / 2 + .15, y1, .08), .012, n=5)
        for s in (-1, 1):
            a, b = s * (w / 2 + .12), s * (w / 2 + .12 - w * share)
            m.drape(mt, (a, .09), (b, .09), y0, y1, max(3, int(w * share / .08)), .025, .25)


def garment(m, p, normal, mt, L_=.8, w=.42, seed=0):
    """A shirt or coat hanging from a hook at p."""
    r = random.Random(seed)
    with onwall(m, p, normal):
        m.rod(CHROME, (0, 0, 0), (0, .03, .08), .01, n=5)
        ph = r.random() * 6
        def f(u, v):
            ww = w * (.3 + .7 * smooth(v * 7)) * (1 - .12 * math.sin(v * 3))
            x = (u - .5) * ww + math.sin(v * 3 + ph) * .015
            z = .04 + .025 * math.sin(u * 11 + ph) * (.3 + v) + .05 * math.sin(u * math.pi) * math.sin(min(1, v * 1.3) * 2.6)
            return (x, -v * L_ - .04 * math.sin(u * 7 + ph) * v, z)
        for s_ in (-1, 1):
            m.add(limb([(s_ * w * .4, -L_ * .14, .06), (s_ * w * .52, -L_ * .4, .08), (s_ * w * .5, -L_ * .68, .07)], [.05, .045, .035], 6, 2, .6, (0, 0, 1)), mt.k(.9))
        g = skin(patch(f, 10 if m.hi else 4, 8 if m.hi else 3), out=(0, 0, 1))
        m.add(tint(g, lambda P, N: .7 + .3 * np.abs(N[:, 2])).two(), mt)
    m.clutter += 1


def heap(m, p, r=.3, h=.2, mats=(), n=6, seed=0):
    """A pile of laundry or sacking."""
    rr_ = random.Random(seed); p = np.asarray(p, float)
    for i in range(n if m.hi else 3):
        a = rr_.uniform(0, TAU); d = rr_.uniform(0, r * .7)
        q = p + (math.cos(a) * d, h * .3 + rr_.uniform(0, h * .5) * (1 - d / r), math.sin(a) * d)
        s = r * rr_.uniform(.35, .6)
        g = blob(s, (1.3, .45, 1), 10 if m.hi else 6, lambda P, N: P * (1 + .25 * np.sin(N[:, :1] * 7 + i) * np.sin(N[:, 2:] * 6)))
        m.add(g, rr_.choice(mats), X(q, (rr_.uniform(-15, 15), rr_.uniform(0, 360), 0)))
    m.clutter += 1


def coil(m, p, normal, r=.15, mt=BLACK):
    """A loop of cable on a hook."""
    if not m.hi: return
    with onwall(m, p, normal):
        for i in range(3):
            with m.at((i * .01, -r * 1.2, .03 + i * .02), (0, 0, 0), (1, 1.3, 1)): m.torus(mt, (0, 0, 0), r, .012, 14, 4, axis='z')
    m.clutter += 1


def wrench(m, p, L_=.25, ang=0):
    """Flat on the local XY plane."""
    if not m.hi: return
    with m.at(p, (0, 0, ang)):
        m.box(steel('#b0b4b8'), (0, 0, .01), (L_, .025, .012))
        for s in (-1, 1): m.torus(steel('#b0b4b8'), (s * L_ / 2, 0, .01), .025, .01, 8, 4, axis='z', arc=270, a0=45 if s > 0 else 225)


def plate(m, p, r=.11, c='#e8e0d0', n=1):
    if not m.hi: return
    for i in range(n): m.lathe(gloss(c, .3), [(0, 0), (r * .6, 0), (r, .02), (r * .6, .008), (0, .008)], 12, (p[0], p[1] + i * .015, p[2]))
    m.clutter += 1


def jar(m, p, c='#b01830', r=.045, h=.12):
    m.cyl(gloss(c, .15, wear=0), p, r, h, 10); m.cyl(gold(), (p[0], p[1] + h, p[2]), r * 1.03, .02, 10); m.clutter += 1


def carton(m, p, size=(.2, .28, .07), c='#d8a030', key=None, yaw=0, **k):
    with m.place(p, yaw):
        m.slab(paint(c, .6, wear=0, grime=.1), (0, 0, 0), size)
        if key: m.label(key, (0, size[1] / 2, size[2] / 2 + .002), size[0] * .95, size[1] * .95, **k)
    m.clutter += 1


def cupboards(m, w, h, d, mt, n=None, y=0, knob=CHROME, top=None, inset=None):
    """A run of cupboards, back at z=0, front at z=d."""
    n = n or max(1, round(w / .5))
    m.box(mt.k(.8), (0, y + h / 2, d / 2 - .01), (w, h, d - .02))
    cw = w / n
    for i in range(n):
        x = -w / 2 + (i + .5) * cw
        m.box(mt, (x, y + h / 2, d - .01), (cw - .02, h - .03, .025), .008)
        if inset: m.box(inset, (x, y + h / 2, d + .004), (cw - .14, h - .16, .01))
        m.box(knob, (x + (cw * .32) * (1 if i % 2 == 0 else -1), y + h * (.8 if y < .5 else .2), d + .015), (.02, .1, .025))
    if top: m.box(top, (0, y + h + .02, d / 2 + .01), (w + .02, .04, d + .04), .01)


def toggles(m, p, w, n, normal=(0, 1, 0), up=(0, 0, -1), seed=0):
    """A row of toggle switches."""
    if not m.hi: return
    r = random.Random(seed)
    with onwall(m, p, normal, up):
        for i in range(n):
            x = (i - (n - 1) / 2) * w / n
            m.cyl(CHROME, (x, 0, 0), .012, .01, 6, axis='z'); m.rod(CHROME, (x, 0, .01), (x, .015 * r.choice((-1, 1)), .045), .005, n=4)


def buttons(m, p, cols, rows, gap=.05, s=.035, normal=(0, 1, 0), up=(0, 0, -1), seed=0, ch=2, palette=('#ff3020', '#ffb020', '#40e060', '#f0f0ff', '#40a0ff')):
    r = random.Random(seed)
    with onwall(m, p, normal, up):
        if not m.hi: keypad(m, (0, 0, .005), cols * gap, rows * gap, (0, 0, 1), (0, 1, 0)); return
        for i in range(cols):
            for j in range(rows):
                c = r.choice(palette); on = r.random()
                mt = glow(c, 2.2, chan=ch, kind='blink' if on < .15 else 'flat') if on < .7 else paint(c, .4).k(.5)
                m.box(mt, ((i - (cols - 1) / 2) * gap, (j - (rows - 1) / 2) * gap, .006), (s, s, .014), skip='-z')


def gauge(m, p, r, v=0, normal=(0, 0, 1), up=(0, 1, 0)):
    with onwall(m, p, normal, up):
        m.cyl(CHROME, (0, 0, 0), r * 1.12, .015, 14, axis='z'); m.label('gauge', (0, 0, .018), r * 2, r * 2, v=v % 4)


def wheel(m, p, r=.19, tilt=25, mt=BLACK):
    """Steering wheel facing -z (toward a driver at -z)."""
    with m.at(p, (-tilt, 180, 0)):
        m.torus(mt, (0, 0, 0), r, .018, 24, 6, axis='z')
        m.cyl(mt, (0, 0, -.03), .05, .05, 12, axis='z')
        for a in (0, 180, 270):
            t = math.radians(a); m.beam(CHROME, (0, 0, 0), (math.cos(t) * r, math.sin(t) * r, 0), .03, .01, up=(0, 0, 1))
        m.cyl(mt, (0, 0, -.4), .035, .4, 8, axis='z')


def captain(m, mt, ins=None, w=.56):
    """A 70s motorhome captain's chair."""
    ins = ins or mt.k(1.25)
    m.cyl(CHROME, (0, 0, 0), .25, .04, 16, r2=.2); m.cyl(CHROME, (0, 0, 0), .06, .32, 10)
    m.soft(mt, (0, .38, .03), (w, .14, .54), .05)
    m.soft(ins, (0, .445, .05), (w * .62, .04, .46), .02)
    with m.at((0, .42, -.25), (-10, 0, 0)):
        m.soft(mt, (0, .36, 0), (w, .74, .13), .05)
        for i in range(4): m.soft(ins, (0, .14 + i * .16, .065), (w * .64, .15, .05), .025, puff=.01)
        for s in (-1, 1): m.soft(mt, (s * (w / 2 - .04), .3, .07), (.1, .55, .12), .04)
        m.soft(mt, (0, .86, 0), (w * .62, .2, .12), .05)
    for s in (-1, 1): m.soft(mt, (s * (w / 2 + .05), .64, -.02), (.09, .08, .4), .035)


def bench(m, w, mt, base, d=.6, n=None):
    """Built-in bench seat, back at z=0."""
    n = n or max(1, round(w / .7))
    m.box(base, (0, .16, d / 2 - .02), (w, .32, d - .04))
    cw = w / n
    for i in range(n):
        x = -w / 2 + (i + .5) * cw
        m.soft(mt, (x, .39, d / 2 + .03), (cw - .01, .15, d - .02), .05, puff=.015)
        m.soft(mt, (x, .72, .1), (cw - .01, .55, .16), .06, (-8, 0, 0), .015)


def dome(m, p, r=.12, c='#ffd8a0', ch=1):
    m.cyl(CHROME, p, r * 1.1, .03, 14, axis='-y')
    m.ball(lamp(c, 1.6, ch), (p[0], p[1] - .03, p[2]), r, (1, .4, 1), 12)


def extinguisher(m, p, normal=(0, 0, 1)):
    with onwall(m, p, normal):
        m.lathe(gloss('#c01810'), [(0, -.25), (.06, -.25), (.06, .15), (.03, .2), (.02, .25), (0, .25)], 10, (0, 0, .08))
        m.box(BLACK, (0, .27, .08), (.12, .03, .03)); m.tube(BLACK, [(0, .22, .1), (.08, .15, .12), (.08, -.1, .12)], .012, 5)


def clock(m, p, r, normal=(0, 0, 1), rim=BRASS):
    with onwall(m, p, normal):
        m.cyl(rim, (0, 0, 0), r * 1.1, .05, 20, axis='z'); m.label('clock', (0, 0, .055), r * 2, r * 2)


def book(m, p, c='#7a2020', yaw=0, s=(.16, .04, .22)):
    if not m.hi: return
    with m.place(p, yaw): m.slab(paint(c, .6, wear=.1), (0, 0, 0), s); m.box(paint('#e8e0c8', .9, wear=0), (.004, s[1] / 2, 0), (s[0], s[1] * .8, s[2] * .95))
    m.clutter += 1


def tree(m, h=8, r=3, seed=0, c='#4a6a2a', kind='round'):
    """A broadleaf tree, cypress or palm standing at the origin."""
    rr_ = random.Random(seed); bark = M_('bark', '#6a5440', .9, tile=1.5, wear=0)
    L1 = leaf(c, tile=2.5)
    if kind == 'cypress':
        m.cyl(bark, (0, 0, 0), .2, 1.2, 6)
        prof = [(.01, .6), (r * .8, 1.2), (r, h * .3), (r * .8, h * .6), (r * .4, h * .85), (.01, h)]
        g = g_lathe(spline(prof, 3 if m.hi else 1), 12 if m.hi else 7, sharp=80)
        g = g.warp(lambda P: P * np.column_stack([1 + .12 * np.sin(P[:, 1] * 3 + P[:, 0] * 5 + seed), np.ones(len(P)), 1 + .12 * np.cos(P[:, 1] * 2.3 + seed)]))
        m.add(tint(g, lambda P, N: .6 + .4 * np.clip(P[:, 1] / h + N[:, 1] * .3, 0, 1)), L1); return
    if kind == 'palm':
        lean = rr_.uniform(.5, 1.5); top = np.array([lean, h, 0])
        m.add(limb([(0, 0, 0), (lean * .2, h * .5, 0), top], [.3, .22, .18], 8, 4), bark)
        for i in range(9 if m.hi else 6):
            a = i * TAU / (9 if m.hi else 6) + rr_.random(); d = np.array([math.cos(a), 0, math.sin(a)]); L_ = r * rr_.uniform(.8, 1.2)
            m.add(sweep([top, top + d * L_ * .35 + (0, .6, 0), top + d * L_ * .75 + (0, .2, 0), top + d * L_ + (0, -1., 0)], [(.05, .03), (.45, .04), (.4, .03), (.03, .02)], 4, 3), L1)
        return
    th = h * .45
    m.add(limb([(0, -.3, 0), (.1, th * .5, 0), (0, th + .5, .1)], [h * .045, h * .03, h * .025], 8, 3), bark)
    k = 7 if m.hi else 4
    for i in range(k):
        a = i * 2.4 + seed; d = 0 if i == 0 else r * .55
        q = np.array([math.cos(a) * d, th + r * .6 + (r * .5 if i == 0 else rr_.uniform(-.2, .5) * r), math.sin(a) * d])
        if i and m.hi: m.rod(bark, (0, th * .8, 0), q, h * .018, h * .008, 5, caps=False)
        s = r * rr_.uniform(.5, .7)
        g = blob(s, (1, .85, 1), 12 if m.hi else 7, lambda P, N: P * (1 + .18 * (np.sin(N[:, :1] * 5 + i) * np.sin(N[:, 1:2] * 6 + seed) + np.sin(N[:, 2:] * 7))))
        m.add(tint(g, lambda P, N: .55 + .45 * np.clip(N[:, 1] * .6 + .5, 0, 1)), L1.k(rr_.uniform(.85, 1.15)), T(q))


def bush(m, r=.8, seed=0, c='#4a6a2a', flowers=None):
    rr_ = random.Random(seed)
    for i in range(3 if m.hi else 1):
        q = (rr_.uniform(-.4, .4) * r, r * .45, rr_.uniform(-.4, .4) * r) if m.hi else (0, r * .5, 0)
        g = blob(r * (.7 if m.hi else 1), (1, .8, 1), 10 if m.hi else 7, lambda P, N: P * (1 + .15 * np.sin(N[:, :1] * 6 + i) * np.sin(N[:, 2:] * 5)))
        m.add(tint(g, lambda P, N: .55 + .45 * np.clip(N[:, 1] * .6 + .5, 0, 1)), leaf(c, tile=1.2), T(q))
    if flowers and m.hi:
        for i in range(10):
            a = rr_.uniform(0, TAU); e = rr_.uniform(.2, 1.4)
            m.ball(soft('cloth', rr_.choice(flowers)), (math.cos(a) * math.cos(e) * r * .85, r * .5 + math.sin(e) * r * .6, math.sin(a) * math.cos(e) * r * .85), r * .09, n=5)
