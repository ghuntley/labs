"""Fittings of Spaceball City's executive floor: bays framed in prismatic light, lacquered drums, sculpted chairs,
spire sculptures and clinical equipment."""
from deck import *
import capital as cap_
from capital import along

LAC = gloss('#121316', .2, wear=.05, grime=.08)
LAC2 = paint('#1c1d20', .35, wear=.08, grime=.1)
SATIN = M_('satin', '#8d9298', .38, wear=.05, grime=.08, tile=2.5)
SATIN2 = M_('satin', '#73787e', .4, wear=.05, grime=.1, tile=2.5)
SATIN3 = M_('satin', '#4c5056', .45, wear=.05, grime=.1, tile=2.5)
ALU = M_('smudge', '#b4b8bc', .3, 1, wear=.1, grime=.1, tile=1.)
MIRROR = chrome('#c4c8cc', .16, wear=0, grime=.08)
NAPPA = M_('nappa', '#1e1d1f', .42, wear=.05, grime=.1, tile=.5)
ENAMEL = M_('satin', '#c9ccc8', .35, wear=.15, grime=.15, tile=1.)
STEEL = M_('smudge', '#b0b4b8', .28, 1, wear=.1, grime=.15, tile=.6)
SCRUB = soft('cloth', '#4f7f7c', tile=.4)
LINEN = soft('cloth', '#d6d8d4', tile=.4)


def prismlight(e=1.5, c='#e2e4ee', ch=1, tile=.48): return litm('prism', c, e * .6, tile=tile, chan=ch)


def litband(m, x0, y0, x1, y1, z=.03, e=1.5, c='#dfe4f4', ch=1, frame=ALU, d=.07, t=.025, mull=1.2):
    """A recessed run of prismatic diffuser in a slim metal frame, in local XY."""
    w, h = x1 - x0, y1 - y0; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    if w < .05 or h < .05: return
    mt = prismlight(e, c, ch)
    m.rect(mt, (cx, cy, z), w, h, uv=(0, 0, max(1, round(w / .06)) / 8, max(1, round(h / .06)) / 8))
    if frame is None: return
    for s in (-1, 1):
        m.box(frame, (cx, cy + s * (h / 2 + t / 2), d / 2), (w + 2 * t, t, d), skip='-z')
        m.box(frame, (cx + s * (w / 2 + t / 2), cy, d / 2), (t, h, d), skip='-z')
    if m.hi and mull:
        L_ = max(w, h); n = round(L_ / mull)
        for i in range(1, n):
            if w > h: m.box(frame, (x0 + i * w / n, cy, z + .01), (.02, h, .03), skip='-z')
            else: m.box(frame, (cx, y0 + i * h / n, z + .01), (w, .02, .03), skip='-z')


def litpier(m, x, y0, y1, w=.5, d=.16, e=1.6, ch=1):
    """A pier of prismatic light standing proud of the wall, lit on three faces."""
    mt = prismlight(e, ch=ch); h = y1 - y0; cy = (y0 + y1) / 2; uvv = round(h / .06) / 8
    m.rect(mt, (x, cy, d), w, h, uv=(0, 0, round(w / .06) / 8, uvv))
    for s in (-1, 1):
        m.rect(mt, (x + s * w / 2, cy, d / 2), d, h, (s, 0, 0), uv=(0, 0, max(1, round(d / .06)) / 8, uvv))
        m.box(ALU, (x + s * w / 2, cy, d), (.03, h, .03))
    if m.hi:
        n = max(1, round(h / 1.1))
        for i in range(1, n): m.box(ALU, (x, y0 + i * h / n, d / 2), (w + .02, .025, d + .02), skip='-z')


def bay(m, w, y0, y1, mt=SATIN, inner=None, t=.22, d=.12, inset=.06, split=0):
    """A wall bay: a deep moulded surround holding one broad recessed panel. Local XY, centred on x=0."""
    inner = inner or mt.k(1.06); h = y1 - y0; cy = (y0 + y1) / 2
    for s in (-1, 1):
        m.box(mt, (s * (w / 2 - t / 2), cy, d / 2), (t, h, d), .012, skip='-z')
        m.box(mt, (0, cy + s * (h / 2 - t / 2), d / 2), (w - 2 * t, t, d), .012, skip='-z')
    iw, ih = w - 2 * t, h - 2 * t
    n = split + 1
    for i in range(n):
        pw = iw / n; m.box(inner, (-iw / 2 + (i + .5) * pw, cy, inset / 2), (pw - .012, ih - .012, inset), .008, skip='-z')
    if m.hi:
        # a fine bright reveal where surround meets panel
        for s in (-1, 1):
            m.box(ALU, (s * (iw / 2 - .006), cy, inset + .02), (.012, ih, .04), skip='-z')
            m.box(ALU, (0, cy + s * (ih / 2 - .006), inset + .02), (iw, .012, .04), skip='-z')


def slats(m, w, h, z=0., mt=SATIN2, pitch=.07, x=0., y=0.):
    """A field of fine horizontal slats."""
    m.rect(M_('ribs', mt.c, .45, .1, tile=pitch * 24, wear=0, grime=.1), (x, y, z + .004), w, h)


def drum(m, r, h, p=(0, 0, 0), mt=LAC, bands=(.15, .8), n=32, s=(1, 1, 1), top=None):
    """A lacquered drum with rounded shoulders and inlaid bright bands."""
    with m.at(p, s=s):
        b = min(.025, h * .1)
        m.lathe(LAC2, [(r * .94, 0), (r * .94, .05)], n)
        m.lathe(mt, [(r - b, .05), (r, .05 + b), (r, h - b), (r - b * .3, h - b * .3), (r - b, h), (0, h)], n)
        for f in bands: m.lathe(MIRROR, [(r + .004, h * f), (r + .006, h * f + .012), (r + .004, h * f + .025)], n)
        if top is not None: m.add(g_disc(r - b, m.n(n)), top, T(0, h + .002, 0))


def rounded(m, mt, pts, y0, y1, b=.02, k=2):
    """A vertical prism over an (x, z) outline with a softly rounded top edge."""
    o = np.asarray(pts, float)
    if area2(o) < 0: o = o[::-1]
    ring = lambda q, y: np.column_stack([q[:, 0], np.full(len(q), y), q[:, 1]])
    if not m.hi: return m.prism(mt, o, y0, y1)
    R = [ring(o, y0), ring(o, y1 - b)] + [ring(inset2(o, b * (1 - math.cos(a))), y1 - b + b * math.sin(a)) for a in np.linspace(0, math.pi / 2, k + 1)[1:]]
    return m.add(g_loft(R, sharp=50), mt)


def spire(m, p, h=1.6, w=.22, mt=None, yaw=0, n=3):
    """A cluster of twisted, tapering blades of polished metal."""
    mt = mt or M_('smudge', '#c8ccd0', .3, .7, wear=0, grime=.05, tile=.8)
    r = random.Random(int(h * 100) + n)
    with m.place(p, yaw):
        n = n + 3
        for i in range(n):
            a = i * 2.4; d = 0 if i == 0 else w * (.5 + .12 * i); hh = h * (1 if i == 0 else r.uniform(.4, .85) * (1 - i * .05)); ww = w * (.42 if i == 0 else .3)
            k = 12 if m.hi else 5; tw = r.uniform(1., 2.2) * (1 if i % 2 else -1); rings = []
            ang = np.arange(6) / 6 * TAU; star_ = np.where(np.arange(6) % 2, .45, 1.)
            for j in range(k + 1):
                t = j / k; s = ww * (math.sin(min(1, t * .85 + .15) * math.pi) ** .7) * (1 - t * .4) + .002
                q = np.column_stack([np.cos(ang + tw * t), np.sin(ang + tw * t)]) * (s * star_)[:, None]
                lean = d * (1 + t * .5)
                rings.append(np.column_stack([q[:, 0] + math.cos(a) * lean, np.full(len(q), t * hh), q[:, 1] + math.sin(a) * lean]))
            m.add(g_loft(rings, caps=False, flat=True), mt)
    m.clutter += 1


def execchair(m, mt=NAPPA, shell_=LAC):
    """A tall executive chair: a lacquered shell with swept wings around channelled leather. Sitter faces +z."""
    m.lathe(MIRROR, [(.3, 0), (.3, .02), (.1, .07), (.045, .12), (.045, .3), (.12, .32)], 20)
    cush(m, mt, (0, .4, .04), (.6, .15, .58), .06, puff=.015, res=.08, seed=2)
    m.box(shell_, (0, .32, .02), (.66, .05, .6), .02)
    with m.at((0, .36, -.27), (-9, 0, 0)):
        # a lacquered back, dipped in the middle, between two thick wings that fold forward
        cush(m, shell_, (0, .56, -.06), (.74, 1.14, .09), .04, puff=.01, res=.2, wrinkle=0, f=lambda P, N: P + np.column_stack([P[:, 0] * 0, .06 * sstep(.1, .3, np.abs(P[:, 0])) * sstep(.2, .55, P[:, 1]), (P[:, 0] / .37) ** 2 * .06]))
        for s in (-1, 1):
            wing = [(s * .33, .0, .04), (s * .35, .4, .06), (s * .355, .9, .06), (s * .36, 1.12, .04), (s * .37, 1.2, .02), (s * .375, 1.235, .01)]
            secs = [(.06, .13), (.065, .14), (.065, .13), (.06, .11), (.045, .08), (.015, .03)]
            m.add(sweep(wing, secs, 16 if m.hi else 8, 4 if m.hi else 1, up=(0, 0, 1), e=3.2), shell_)
        if m.hi:
            for j in range(6):
                y = .17 + j * .165
                cush(m, mt, (0, y, .03), (.56, .164, .11), .05, puff=.012, res=.08, wrinkle=0, seed=j, f=lambda P, N: P + np.column_stack([P[:, 0] * 0, P[:, 0] * 0, (P[:, 0] / .3) ** 2 * .04]))
        else: m.box(mt, (0, .58, .03), (.56, 1.0, .1))
    for s in (-1, 1):
        m.add(sweep([(s * .36, .3, -.28), (s * .38, .5, -.1), (s * .38, .56, .2), (s * .37, .5, .3)], [(.05, .12), (.05, .14), (.05, .08), (.04, .05)], 10 if m.hi else 6, 3 if m.hi else 1, e=3), shell_)
        cush(m, mt, (s * .38, .64, .02), (.12, .07, .5), .03, puff=.008, res=.15)


def hornchair(m, mt=LAC, seat=NAPPA):
    """A glossy sculpted armchair whose back sweeps up into two horns."""
    m.lathe(mt, [(.26, 0), (.27, .03), (.2, .12), (.2, .22), (.34, .36), (.36, .42), (0, .42)], 28)
    cush(m, seat, (0, .45, .04), (.52, .1, .5), .05, puff=.012, res=.12, f=lambda P, N: P * np.column_stack([1 - .15 * (P[:, 2] / .25) ** 2, P[:, 0] * 0 + 1, 1 - .15 * (P[:, 0] / .26) ** 2]))
    def f(u, v):
        a = lerp(-2.1, 2.1, u); e = abs(a)
        horn = math.exp(-((e - 1.0) / .5) ** 2)
        top = .5 + .26 * horn - .26 * smooth((e - 1.3) / .8)
        r = .33 + (.05 + .2 * horn) * v ** 2.2
        return (math.sin(a) * r, .36 + v * top, -math.cos(a) * r)
    P = patch(f, 36 if m.hi else 14, 10 if m.hi else 4)
    o, i, rim = shell(P, .05, c=(0, .7, 0))
    m.add(o, mt); m.add(rim, mt); m.add(i, seat)


def lowsofa(m, w=2.8, mt=NAPPA, base=LAC):
    n = max(2, round(w / .9)); cw = (w - .3) / n
    m.box(base, (0, .16, 0), (w, .2, .86), .03); m.box(MIRROR, (0, .04, 0), (w - .2, .08, .7))
    for i in range(n):
        x = -w / 2 + .15 + (i + .5) * cw
        cush(m, mt, (x, .35, .08), (cw - .01, .18, .66), .07, puff=.02, res=.14, seed=i)
        cush(m, mt, (x, .64, -.28), (cw - .01, .46, .2), .08, (-10, 0, 0), .02, .14, seed=i + 5)
    for s in (-1, 1): cush(m, mt, (s * (w / 2 - .08), .45, 0), (.17, .4, .86), .07, puff=.01, res=.2)
    m.box(base, (0, .5, -.41), (w, .5, .06), .02)


def beampad(m, r=.75, h=.2, ch=5, top=3.0, ceil=4.):
    """Transporter: a lacquered drum on the floor and its twin overhead."""
    n = 40
    m.lathe(LAC, [(r * .97, 0), (r, .03), (r, h - .04)], n)
    m.lathe(MIRROR, [(r, h - .04), (r * 1.008, h - .03), (r * 1.008, h - .008), (r * .985, h), (r * .86, h), (r * .84, h - .02)], n)
    m.lathe(MIRROR, [(r + .004, .05), (r + .004, .07)], n)
    m.add(g_disc(r * .85, m.n(n)), glow('#f4f4f8', 1.5, chan=ch), T(0, h - .015, 0))
    if m.hi:
        for k in (.25, .45, .65): m.add(g_disc(r * k + .006, 32, r * k), ALU, T(0, h - .012, 0))
    m.lamp((0, h + .1, 0), '#eef0ff', r * 1.5, ch, k=.3, soft=1)
    R = r * .85
    m.lathe(LAC, [(R * .9, top), (R, top + .04), (R, top + .3), (R * .96, top + .34), (.12, top + .36)], n)
    m.lathe(MIRROR, [(R + .005, top + .06), (R + .005, top + .09)], n); m.lathe(MIRROR, [(R + .005, top + .25), (R + .005, top + .27)], n)
    m.add(g_disc(R * .9, m.n(n)), glow('#f4f4f8', 1.5, chan=ch), T(0, top + .005, 0) @ RX(180))
    m.cyl(MIRROR, (0, top + .35, 0), .05, ceil - top - .35, 10)
    m.cyl(LAC, (0, ceil - .06, 0), .2, .06, 16)


def arclamp(m, p, yaw=0, reach=.4, h=.42, ch=3):
    """A counterweighted desk lamp on a curved chrome arm."""
    with m.place(p, yaw):
        m.lathe(LAC, [(.09, 0), (.09, .015), (.07, .03), (0, .03)], 16)
        m.tube(MIRROR, spline([(0, .02, 0), (0, h * .6, -.06), (0, h, .08), (0, h * .98, reach)], 5 if m.hi else 2), .008, 6)
        m.ball(MIRROR, (0, h * .55, -.1), .03, n=10)
        with m.at((0, h * .98 - .02, reach), (15, 0, 0)):
            m.lathe(LAC, [(.1, -.04), (.09, -.01), (.04, .03), (0, .035)], 18)
            m.add(g_disc(.095, 16), lamp('#fff0dc', 3, ch), T(0, -.035, 0) @ RX(180))
    m.clutter += 1


def globe(m, p, r=.12, mt=MIRROR):
    """A desk globe in a meridian ring."""
    x, y, z = p
    m.lathe(LAC, [(.07, 0), (.07, .015), (.015, .03), (.012, .08)], 12, p)
    m.ball(mt, (x, y + .1 + r, z), r, n=20)
    m.torus(MIRROR, (x, y + .1 + r, z), r * 1.15, .006, 28, 4, axis='z', arc=270, a0=-90)
    m.clutter += 1


def deskphone(m, p, yaw=0, mt=None):
    mt = mt or paint('#b8b8b4', .4, wear=.1, grime=.1)
    with m.place(p, yaw):
        m.profile(mt, roundpoly([(-.11, 0), (.11, 0), (.11, .03), (-.06, .08), (-.11, .07)], .01, 1), -.1, .1, b=.008)
        c, n, up, L_ = slope((.1, .035), (-.05, .078))
        with m.at(M=look(c, n, up)):
            if m.hi:
                for i in range(3):
                    for j in range(4): m.box(LAC2, (.0 + i * .025, -.05 + j * .028, .004), (.018, .018, .008), skip='-z')
        cush(m, mt, (-.06, .09, 0), (.055, .045, .22), .02, (-14, 0, 0), .004, .1, 0)
        if m.hi: m.tube(mt.k(.8), [(-.1 - .05 * t + .012 * math.cos(t * 60), .02 + .012 * math.sin(t * 60) + .03 * (1 - t), .08 - .2 * t) for t in np.linspace(0, 1, 60)], .004, 4, caps=False)
    m.clutter += 1


def keydeck(m, w=.5, d=.3, h=.08, mt=LAC2, seed=0, pal=('#ffb040', '#ff5030', '#f0f0e0')):
    """A sloped desktop console with banks of keys."""
    r = random.Random(seed)
    m.profile(mt, [(-d / 2, 0), (d / 2, 0), (d / 2, h * .35), (-d / 2 + .05, h), (-d / 2, h)], -w / 2, w / 2, b=.008)
    c, n, up, L_ = slope((d / 2, h * .35), (-d / 2 + .05, h))
    with m.at(M=look(c, n, up)):
        if m.hi:
            nx, ny = int((w - .06) / .03), int((L_ - .06) / .03); g = g_box(.022, .022, .008, skip='-z')
            for i in range(nx):
                if i % 6 == 5: continue
                for j in range(ny):
                    on = r.random() < .08
                    m.add(g, glow(r.choice(pal), 1.6, chan=2) if on else paint(('#a8a8a4', '#6a6a6c')[(i // 6) % 2], .4, wear=0), T((i - nx / 2 + .5) * .03, (j - ny / 2 + .5) * .03, .003))
        else: keys2(m, (0, 0, .004), w - .06, L_ - .05, (0, 0, 1), (0, 1, 0), 1.)
    m.clutter += 1


def penstand(m, p, yaw=0):
    with m.place(p, yaw):
        m.box(LAC, (0, .015, 0), (.16, .03, .09), .008)
        for s in (-1, 1):
            m.cyl(MIRROR, (s * .04, .03, 0), .012, .02, 8); m.rod(LAC, (s * .04, .04, 0), (s * .07, .19, -.06), .006, .004, 6)


def lettertray(m, p, yaw=0, n=1, mt=ALU, key=None):
    with m.place(p, yaw):
        for i in range(n):
            y = i * .09
            m.box(mt, (0, y + .005, 0), (.27, .01, .35), skip='-y')
            for s in (-1, 1): m.box(mt, (s * .135, y + .03, 0), (.008, .06, .35))
            m.box(mt, (0, y + .03, -.175), (.27, .06, .008))
            m.box(paint('#d8d6d0', .8, wear=0, grime=.05), (0, y + .025, 0), (.21, .03, .29), rot=(0, 3 - i * 5, 0), skip='-y')
            if key and i == n - 1: m.label(key, (0, y + .042, 0), .2, .28, (0, 1, 0), (0, 0, -1))
    m.clutter += 1


def standard(m, p, h=2.7, yaw=0, c='#8a8c90'):
    """A furled standard on a pole, its cloth hanging in heavy folds."""
    with m.place(p, yaw):
        m.lathe(LAC, [(.2, 0), (.2, .04), (.12, .08), (.04, .12), (0, .12)], 18)
        m.rod(MIRROR, (0, .1, 0), (0, h, 0), .016, n=8)
        m.lathe(MIRROR, [(0, h), (.03, h + .03), (.045, h + .08), (0, h + .26)], 8)
        mt = soft('cloth', c, tile=.4)
        m.rod(MIRROR, (-.02, h - .1, 0), (.62, h - .1, 0), .01, n=6)
        def f(u, v):
            # hung from a crossbar, falling in deepening folds and drawn in a little toward the pole
            x = .03 + u * .58 * (1 - .25 * v); fold = math.sin(u * 5 * TAU + v * 1.5) * (.008 + .035 * v)
            return (x, h - .1 - v * 1.5 - .12 * u * v, fold + .04 * v * math.sin(u * 3))
        g = skin(patch(f, 30 if m.hi else 10, 10 if m.hi else 3), out=(0, 0, 1))
        g = shadeby(g, .72 + .28 * np.clip(g.N[:, 2], 0, 1) ** 4)
        m.add(g.two(), mt)
        if m.hi:
            edge = [f(u, 1) for u in np.linspace(0, 1, 31)]; m.tube(soft('cloth', '#a08a50'), edge, .012, 4)
            m.tube(BRASS, [(0, h - .12, .02), (.06, h - .5, .06), (.05, h - .75, .06)], .007, 4); m.cyl(BRASS, (.05, h - .85, .06), .02, .1, 8, r2=.008)


def torchere(m, p, h=1.8, ch=3):
    """A slim floor lamp with a lit column of diffuser."""
    x, y, z = p
    m.lathe(LAC, [(.17, 0), (.17, .03), (.05, .06), (0, .06)], 18, p)
    m.rod(MIRROR, p, (x, y + h, z), .014, n=8)
    m.cyl(prismlight(1.6, '#e8ecff', ch, .24), (x, y + h * .45, z), .07, h * .5, 12, caps=False)
    for f in (.45, .95): m.cyl(MIRROR, (x, y + h * f - .015, z), .08, .03, 12)


# ------------------------------------------------------------------ clinical
def castor(m, p, r=.04):
    x, y, z = p
    m.cyl(BLACK, (x - .012, y + r, z), r, .024, 10, axis='x'); m.box(STEEL, (x, y + r * 1.6, z), (.035, r * 1.2, .03))


def starfoot(m, r=.3, n=5, y=.12):
    m.cyl(STEEL, (0, y - .03, 0), .04, .08, 10)
    for i in range(n):
        a = i / n * TAU; e = (math.cos(a) * r, .09, math.sin(a) * r)
        m.rod(STEEL, (0, y, 0), e, .014, n=6); castor(m, (e[0], 0, e[2]), .035)


def draped(m, mt, w, d, y, drop=.2, seed=0, at=(0, 0)):
    """A cloth laid over a w x d top, its edges falling in folds."""
    W, D = w + 2 * drop, d + 2 * drop; nu, nv = (18, 14) if m.hi else (6, 5)
    def f(u, v):
        x, z = (u - .5) * W, (v - .5) * D
        ex, ez = max(0, abs(x) - w / 2), max(0, abs(z) - d / 2); e = math.hypot(ex, ez)
        if e <= 0: return (at[0] + x, y + .004 + .003 * math.sin(x * 20 + z * 13 + seed), at[1] + z)
        fold = .012 * math.sin((x + z) * 38 + seed) * min(1, e / .1)
        ox = math.copysign(w / 2 + (ex / e) * (.01 + fold + e * .08), x) if ex > 0 else x
        oz = math.copysign(d / 2 + (ez / e) * (.01 + fold + e * .08), z) if ez > 0 else z
        return (at[0] + ox, y + .004 - e * .95, at[1] + oz)
    g = skin(patch(f, nu, nv), out=(0, 1, 0))
    m.add(g.two(), mt)


def instruments(m, p, n=8, seed=0, yaw=0):
    """A row of surgical steel laid out on a cloth."""
    if not m.hi: return
    r = random.Random(seed)
    with m.place(p, yaw):
        for i in range(n):
            x = (i - n / 2) * .045; L_ = r.uniform(.12, .2); k = r.random()
            with m.at((x, .006, r.uniform(-.01, .01)), (0, r.uniform(-5, 5), 0)):
                if k < .4:   # forceps
                    for s in (-1, 1):
                        m.rod(MIRROR, (s * .012, 0, L_ / 2), (-s * .004, 0, -L_ / 2), .003, n=4); m.torus(MIRROR, (s * .016, 0, L_ / 2 + .012), .012, .003, 8, 3)
                elif k < .7:  # scalpel
                    m.box(STEEL, (0, 0, .02), (.01, .004, L_ * .7)); m.box(MIRROR, (0, 0, -L_ * .42), (.008, .002, L_ * .25))
                else: m.rod(STEEL, (0, 0, L_ / 2), (0, 0, -L_ / 2), .005, .002, 5)


def mayostand(m, seed=0, cloth_=LINEN):
    """An instrument stand on an offset column."""
    for s in (-1, 1):
        m.rod(STEEL, (s * .25, .08, -.25), (s * .25, .08, .3), .015, n=6); castor(m, (s * .25, 0, .3), .03); castor(m, (s * .25, 0, -.25), .03)
    m.rod(STEEL, (-.25, .08, -.25), (.25, .08, -.25), .015, n=6)
    m.rod(STEEL, (0, .08, -.25), (0, .6, -.25), .02, n=8); m.rod(MIRROR, (0, .6, -.25), (0, .93, -.25), .014, n=8)
    m.box(STEEL, (0, .94, 0), (.66, .02, .46), .005)
    draped(m, cloth_, .66, .46, .95, .22, seed)
    instruments(m, (-.08, .955, 0), 8, seed)
    m.lathe(MIRROR, [(0, 0), (.05, 0), (.08, .05), (.075, .05), (.045, .006), (0, .006)], 14, (.22, .955, .08))
    m.clutter += 1


def trolley(m, w=.8, d=.5, h=.9):
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.rod(STEEL, (sx * w / 2, .1, sz * d / 2), (sx * w / 2, h + .05, sz * d / 2), .013, n=6); castor(m, (sx * w / 2, 0, sz * d / 2))
    for y in (.25, h):
        m.box(STEEL, (0, y, 0), (w, .015, d))
        for s in (-1, 1): m.box(STEEL, (0, y + .02, s * d / 2), (w, .04, .01)); m.box(STEEL, (s * w / 2, y + .02, 0), (.01, .04, d))
    handle(m, STEEL, (w / 2, h, -d / 3), (w / 2, h, d / 3), (1, 0, 0), .08, .012)
    m.box(ENAMEL, (0, h - .1, 0), (w - .06, .14, d - .06), .01); handle(m, STEEL, (-.1, h - .1, d / 2 - .03), (.1, h - .1, d / 2 - .03))


def ivpole(m, h=2.0):
    starfoot(m, .28)
    m.rod(MIRROR, (0, .12, 0), (0, h, 0), .012, n=6); m.cyl(BLACK, (0, 1.2, 0), .02, .05, 8)
    for s in (-1, 1): m.tube(MIRROR, [(0, h, 0), (s * .14, h + .03, 0), (s * .17, h - .03, 0), (s * .15, h - .05, 0)], .006, 4)
    cush(m, paint('#c8d4d0', .2, wear=0, grime=0, emit=.08), (.15, h - .2, 0), (.13, .22, .04), .02, puff=.012, res=.06, f=lambda P, N: P * np.column_stack([1 - .3 * np.clip(P[:, 1] / .11, 0, 1), P[:, 0] * 0 + 1, P[:, 0] * 0 + 1]))
    m.cyl(paint('#d0d8d8', .3, wear=0), (.15, h - .4, 0), .01, .07, 6)
    if m.hi: m.tube(paint('#c0c8c0', .4, wear=0), spline([(.15, h - .4, 0), (.16, 1.1, .05), (.05, .8, .15), (-.02, 1.0, .05)], 5), .004, 4, caps=False)
    # infusion pump
    m.box(ENAMEL, (0, 1.35, .07), (.16, .2, .12), .015); m.rect(glow('#60d090', 1.2, chan=6), (0, 1.39, .132), .1, .05)


def gasbottle(m, p, c='#3c6a50', h=1.2, r=.1):
    x, y, z = p
    m.lathe(paint(c, .35, wear=.4, grime=.3), [(0, 0), (r * .9, 0), (r, .03), (r, h * .85), (r * .8, h * .93), (r * .35, h * .98), (r * .3, h)], 16, p)
    m.lathe(paint('#d0d0c8', .4, wear=.3), [(r * 1.005, h * .8), (r * 1.005, h * .85), (r * .81, h * .93)], 16, p)
    m.cyl(BRASS, (x, y + h, z), .02, .08, 8); m.cyl(BLACK, (x, y + h + .08, z), .035, .015, 8)
    m.cyl(STEEL, (x, y + h + .05, z + .02), .03, .02, 10, axis='z')


def hose(m, pts, r=.014, mt=None):
    """Corrugated breathing hose."""
    mt = mt or paint('#8a9498', .5, wear=0, grime=.1)
    P = spline(pts, 8 if m.hi else 3)
    if m.hi:
        L_ = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); P = resample(P, int(L_ / .012))
        m.tube(mt, P, [r * (1.15 if i % 2 else .95) for i in range(len(P))], 6, caps=False)
    else: m.tube(mt, P, r, 5, caps=False)


def anaesthesia(m, key='ecg'):
    """An anaesthesia workstation: drawers, flowmeters, bellows, gas bottles and a monitor. Front at +z."""
    for sx in (-1, 1):
        for sz in (-1, 1): castor(m, (sx * .28, 0, sz * .24), .05)
    m.box(ENAMEL, (0, .5, 0), (.66, .76, .56), .02)
    for i in range(3):
        m.box(ENAMEL.k(.95), (0, .28 + i * .2, .285), (.58, .18, .02), .006, skip='-z'); handle(m, STEEL, (-.15, .32 + i * .2, .295), (.15, .32 + i * .2, .295))
    m.box(STEEL, (0, .9, .05), (.74, .03, .68), .008)
    m.box(ENAMEL, (0, 1.2, -.15), (.66, .58, .26), .02)
    with m.at((0, 1.2, -.02)):
        m.rect(paint('#2c3034', .5, wear=0), (0, 0, .003), .58, .48)
        for i in range(3):
            x = -.2 + i * .07; m.box(glass('#30383c'), (x, .02, .015), (.035, .3, .02)); m.box(glow(('#60d080', '#60a0ff', '#f0d060')[i], 1.2, chan=6), (x, -.02 + i * .03, .027), (.02, .015, .005))
            knob(m, (x, -.18, .003), .02, paint(('#3c8a50', '#3a5a9a', '#b0a040')[i], .4))
        for j in range(2): gauge(m, (.1 + j * .1, .12, .01), .04, j)
        if m.hi:
            for i in range(4): rocker(m, (.08 + i * .045, -.05, .003), .02, .035, on=i % 2 == 0, c='#60d080', ch=6)
        for i in range(2): m.box(paint(('#6a4a8a', '#b08a30')[i], .4), (.1 + i * .1, -.16, .04), (.08, .12, .08), .01)
    # bellows
    m.cyl(ENAMEL, (.45, .9, 0), .1, .04, 14)
    m.lathe(rubber('#30343a'), [(.07 + (.012 if i % 2 else 0), .94 + i * .025) for i in range(11)] + [(0, 1.2)], 12, (.45, 0, 0))
    m.box(STEEL, (.38, .9, 0), (.16, .03, .1))
    hose(m, [(.2, .95, .2), (.3, .7, .45), (.1, .55, .5), (-.1, .75, .45), (-.15, .95, .2)])
    m.add(blob(.1, (.8, 1.3, .8), 12), rubber('#3a5a48'), T(-.42, .75, .1)); m.rod(STEEL, (-.33, .9, .1), (-.42, .88, .1), .012)
    gasbottle(m, (-.15, .12, -.4), '#3c6a50', .8, .07); gasbottle(m, (.05, .12, -.4), '#3a5488', .8, .07)
    # monitor
    m.rod(STEEL, (0, 1.49, -.15), (0, 1.6, -.15), .03)
    with m.at((0, 1.78, -.12), (-6, 0, 0)):
        m.box(ENAMEL, (0, 0, 0), (.5, .38, .3), .03); m.taper(ENAMEL.k(.9), (0, 0, -.15), (.4, .2, .3), (.6, .6), rot=(-90, 0, 0))
        crtface(m, .36, .27, .15, .008, key)
        if m.hi:
            for i in range(3): knob(m, (.215, .08 - i * .07, .15), .012)


def oplamp(m, r=.42, ch=6):
    """A surgical lamp head, facing down."""
    m.lathe(ENAMEL, [(r, 0), (r * 1.02, .04), (r * .95, .12), (r * .6, .2), (r * .2, .24), (0, .25)], 28)
    m.add(g_disc(r * .98, 28), paint('#8a8e90', .4), T(0, .005, 0) @ RX(180))
    for i in range(6):
        a = i / 6 * TAU; q = (math.cos(a) * r * .6, 0, math.sin(a) * r * .6)
        m.cyl(MIRROR, (q[0], -.01, q[2]), r * .26, .02, 14); m.add(g_disc(r * .22, 14), glow('#f4f8ff', 3.2, chan=ch), T(q[0], -.012, q[2]) @ RX(180))
    m.cyl(STEEL, (0, -.14, 0), .025, .15, 10)
    m.torus(STEEL, (0, .03, 0), r * 1.12, .012, 28, 5)
