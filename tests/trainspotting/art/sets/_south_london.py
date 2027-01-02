"""Postcard London for the southern acts: landmarks built cheaply enough to stand in the middle distance."""
from _south_out import *
from shapes import label, toplabel

BUFF = ('ashlar', '#b8a078')
PALE = ('stone', '#c8c0b0')


def spire4(m, x, y, z, w, h, mat):
    M(m, mat)
    with m.at(x, y, z, ry=PI / 4): m.lathe([(w * .707, 0), (0, h)], 4, smooth=False)


def clocktower(m, k=1.):
    with fine(m, 0), m.at(sc=k):
        w, H = 11, 52
        M(m, BUFF); m.box(-w / 2, -2, -w / 2, w / 2, H, w / 2, skip='d')
        m.box(-w / 2 - .6, H, -w / 2 - .6, w / 2 + .6, H + 12, w / 2 + .6); m.box(-w / 2 + .3, H + 12, -w / 2 + .3, w / 2 - .3, H + 18, w / 2 - .3)
        for f in range(4):
            with m.at(ry=f * H90):
                m.m('window', '#2a2a28')
                for i in range(5):
                    for j in range(7): x = -4 + i * 2; Q(m, x - .4, 6 + j * 6.5, x + .4, 10.5 + j * 6.5, w / 2 + .05)
                for i in range(6): Q(m, -4.2 + i * 1.6, H + 13, -3.4 + i * 1.6, H + 17, w / 2 - .25)
                m.m('stone', '#a08860')
                for i in range(6): m.box(-5.2 + i * 2, 0, w / 2, -4.8 + i * 2, H, w / 2 + .25, skip='bd')
                for j in range(8): m.box(-w / 2, 5 + j * 6.5, w / 2, w / 2, 5.4 + j * 6.5, w / 2 + .3, skip='b')
                m.box(-w / 2 - .8, H + 11.5, w / 2, w / 2 + .8, H + 12.3, w / 2 + .9, skip='b')
                m.m('gold', '#b89040'); Q(m, -w / 2 - .6, H + .6, w / 2 + .6, H + 1.1, w / 2 + .64)
                for i in range(7):
                    with m.at(-4.5 + i * 1.5, 0, w / 2 - .2): spire4(m, 0, H + 18, 0, .5, 2.5, ('gold', '#b89040'))
                z = w / 2 + .65
                m.m('gold', '#b89040'); Q(m, -4.6, H + 1.4, 4.6, H + 10.6, z)
                m.m('matte', '#ece4cc'); disc(m, 0, H + 6, z + .05, 3.6, 24)
                m.m('matte', '#151515'); disc(m, 0, H + 6, z + .1, 3.7, 24, 3.4)
                for i in range(12):
                    with m.at(0, H + 6, z + .1, rz=i * PI / 6): Q(m, -.1, 2.7, .1, 3.3)
                with m.at(0, H + 6, z + .15, rz=.9): Q(m, -.15, 0, .15, 2.0)
                with m.at(0, H + 6, z + .15, rz=-1.0): Q(m, -.1, 0, .1, 2.9)
        for sx in (-1, 1):
            for sz in (-1, 1): spire4(m, sx * w / 2, H + 12, sz * w / 2, 1.6, 7, BUFF)
        with m.at(ry=PI / 4):
            m.m('slate', (.8, .9, 1)); m.lathe([(7.6, H + 18), (4.5, H + 26)], 4, smooth=False); m.lathe([(3.6, H + 29), (0, H + 42)], 4, smooth=False)
        M(m, BUFF); m.box(-2.6, H + 26, -2.6, 2.6, H + 29, 2.6); m.m('gold', '#c8a040'); m.cyl(0, H + 41, 0, .3, 4, 5, 0)


def parliament(m, L=120, H=22):
    with fine(m, 0):
        mass(m, L, 20, H, BUFF, True, False); pitched(m, L, 20, H, 6, ('slate', (.8, .9, 1)), BUFF)
        for i in range(int(L / 4)):
            x = 2 + i * 4
            m.m('window', '#2a2a28')
            for y in (4, 12): Q(m, x - .8, y, x + .8, y + 5.5, .05)
            M(m, BUFF); m.box(x + 1.7, 0, 0, x + 2.3, H + 1, .6, skip='bd'); spire4(m, x + 2, H + 1, .3, .8, 4, BUFF)


def towerbridge(m, k=1.):
    """Spans along X, centred on the origin, roadway at y=10."""
    blue = '#5a9ac8'
    with fine(m, 0), m.at(sc=k):
        for sx in (-1, 1):
            with m.at(sx * 38, 0, 0):
                m.m('stone', '#8a8478'); m.box(-12, -6, -16, 12, 10, 16, skip='d')
                M(m, PALE); m.box(-8, 10, -10, 8, 52, 10, skip='d')
                for a in (-1, 1):
                    for b in (-1, 1): m.m(*PALE); m.cyl(a * 8, 10, b * 10, 2.4, 48, 8); m.m('slate', (.8, .9, 1.1)); m.cyl(a * 8, 58, b * 10, 2.6, 10, 8, 0)
                spire4(m, 0, 52, 0, 13, 14, ('slate', (.8, .9, 1.1)))
                for f in range(4):
                    with m.at(ry=f * H90):
                        d = 8.05 if f % 2 else 10.05
                        m.m('window', '#22262a')
                        for x in (-4, 0, 4):
                            for y in (26, 36, 44): Q(m, x - .8, y, x + .8, y + 5, d)
                        if f % 2: m.m('matte', '#1a1a1a'); Q(m, -5, 10, 5, 22, d)
            # suspension chains
            for sz in (-7, 7):
                m.m('paint', blue); pts = [(sx * (46 + t * 70), 40 - 28 * math.sin(t * H90 * 1.1) , sz) for t in np.linspace(0, 1, 10)]
                m.tube(pts, .9, 5)
                for p in pts[1:-1]: m.rod(p, (p[0], 10, sz), .2, 4, caps=False)
            m.m(*PALE); m.box(sx * 116 - 5, -6, -10, sx * 116 + 5, 22, 10, skip='d')
        m.m('paint', blue); m.box(-116, 8.5, -8, 116, 11, 8)
        for sz in (-5, 5):
            m.m('paint', blue); m.box(-30, 42, sz - 1.5, 30, 46, sz + 1.5)
            m.m('paint', '#e8eef0')
            for i in range(15): m.beam((-30 + i * 4, 42.3, sz * 1.31), (-26 + i * 4, 45.7, sz * 1.31), .3)


def dome_(m, k=1.):
    """St Paul's."""
    with fine(m, 0), m.at(sc=k):
        M(m, PALE); m.box(-18, -2, -60, 18, 28, 60, skip='d'); m.box(-35, -2, -14, 35, 28, 14, skip='d')
        m.cyl(0, 28, 0, 19, 22, 24)
        m.m('window', '#2a2a2a')
        for i in range(24):
            with m.at(ry=i / 24 * 2 * PI): Q(m, -1, 33, 1, 45, 19.05)
        M(m, PALE); m.cyl(0, 50, 0, 16, 8, 24)
        m.m('metal', '#6a7078'); m.lathe([(16.5, 58), (16, 66), (13, 74), (8, 80), (3.5, 83)], 24)
        M(m, PALE); m.cyl(0, 82, 0, 3.5, 10, 10); m.m('gold', '#c8a040'); m.ball(0, 94, 0, 1.6, 8); m.box(-.3, 95, -.3, .3, 100, .3); m.box(-1.5, 97.5, -.3, 1.5, 98.1, .3)
        for sx in (-1, 1): M(m, PALE); m.box(sx * 14 - 5, 28, 48, sx * 14 + 5, 48, 58, skip='d'); m.cyl(sx * 14, 48, 53, 4, 8, 8); m.m('metal', '#6a7078'); m.cyl(sx * 14, 56, 53, 4, 8, 8, .5)


def glassblock(m, x, z, w, d, h, c='#4a6a88', seed=0, crown=False):
    """A curtain-walled office tower, its glass painted with a sky gradient."""
    r = random.Random(seed); base = col(c)
    with fine(m, 0), m.at(x, 0, z):
        m.m('concrete', '#4a4e54'); m.box(-w / 2 + .3, -2, -d / 2 + .3, w / 2 - .3, h, d / 2 - .3, skip='d')
        for f in range(4):
            L, o = (w, d / 2) if f % 2 == 0 else (d, w / 2)
            with m.at(ry=f * H90):
                nx, ny = 8, 12; X, Y = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
                k = .35 + .9 * Y ** 1.3 + .35 * np.exp(-((X * .8 + Y * 1.6 - 1.2 - f * .1) / .18) ** 2)
                C = base[None, None] * k[..., None] * np.array([.9, 1, 1.15])
                m.m('gloss'); m.sheet(np.stack([(X - .5) * L, Y * h, np.full_like(X, o)], -1), (0, 0, 1), c=C)
                m.m('matte', '#20262e')
                for y in np.arange(3.6, h, 3.6): Q(m, -L / 2, y, L / 2, y + .7, o + .08)
                m.m('matte', '#8a96a4')
                for xx in np.arange(-L / 2, L / 2 + .1, L / 8): Q(m, xx - .12, 0, xx + .12, h, o + .12)
                for i in range(int(h * L / 50)):
                    m.m('lamp', r.choice(('#ffe0b0', '#d0e8ff', '#fff0d0'))); xx = -L / 2 + (L / 8) * r.randrange(8) + .2; y = .8 + 3.6 * r.randrange(1, int(h / 3.6) - 1); Q(m, xx, y, xx + L / 8 - .4, y + 2.6, o + .16)
        if crown: spire4(m, 0, h, 0, w, w * .7, ('metal', '#b8c0c8'))


def column_(m, h=30):
    with fine(m, 0):
        M(m, PALE); m.box(-4, 0, -4, 4, 6, 4, skip='d'); m.cyl(0, 6, 0, 2.2, 2, 16, 1.8); m.cyl(0, 8, 0, 1.7, h, 16, 1.4); m.box(-2.2, 8 + h, -2.2, 2.2, 10 + h, 2.2)
        m.m('stone', '#8a8478'); m.cyl(0, 10 + h, 0, .8, 4, 8, .5); m.ball(0, 14.5 + h, 0, .6, 8)


def sentrybox(m):
    with fine(m):
        m.m('wood', '#3a3a40'); m.box(-.7, 0, -.6, .7, 2.6, -.5); m.box(-.7, 0, -.6, -.6, 2.6, .6); m.box(.6, 0, -.6, .7, 2.6, .6)
        m.extrude([(-.85, 2.6), (.85, 2.6), (0, 3.2)], -.7, .7)
        m.m('gold', '#c8a040'); disc(m, 0, 2.8, .71, .12, 10)
    solid(m, -.7, -.6, .7, .6, 2.6)


def roundel(m, x, y, z=0, r=.6):
    with fine(m, 0):
        for sg in (1, -1):
            with m.at(x, y, z, ry=0 if sg > 0 else PI):
                m.m('paint', '#d01818'); disc(m, 0, 0, .03, r, 24, r * .72); m.m('matte', '#f0f0f0'); disc(m, 0, 0, .02, r * .75, 20)
                m.m('paint', '#1c2a7a'); Q(m, -r * 1.25, -r * .2, r * 1.25, r * .2, .05); text(m, 'UNDERGROUND', 0, 0, .055, r * .2, r * 2.2, 'matte', '#f4f4f4', bold=.04)


def streetsign(m, name, code, x=0, y=3.0):
    with fine(m, 0):
        m.m('paint', '#f0f0ec'); m.box(x - .9, y - .25, 0, x + .9, y + .25, .03, skip='b')
        text(m, name, x - .2, y, .035, .2, 1.25, 'matte', '#111111', bold=.04); text(m, code, x + .65, y, .035, .16, .35, 'matte', '#c01818', bold=.04)


def shoprow(m, L, seed, names=(), floors=4, lod=0, mat=('stockbrick', None), n=None):
    """London parade: shops below, flats above."""
    r = random.Random(seed); H = 4 + (floors - 1) * 3.1 + .8
    with fine(m, 0):
        mass(m, L, 12, H, mat, top=False); pitched(m, L, 12, H - .4, 2.4)
        m.m('stone', '#c8c0b0'); m.box(0, H - .4, 0, L, H, .25, skip='b')
        n = n or max(1, round(L / 6.5)); w = L / n
        for i in range(n):
            spec = names[i] if i < len(names) else None
            shopfront(m, i * w + .15, (i + 1) * w - .15, r, 3.8, spec, lod, not spec and r.random() < .1, .6, lod == 0)
            for f in range(1, floors):
                for b in (.3, .7): window_(m, i * w + w * b, 4 + (f - 1) * 3.1 + .7, 1.1, 1.8, r, .3, '#e8e4d8', lod if f < 2 else max(lod, 1), ('stone', '#c8c0b0'))
            if i % 2 == 0: stack(m, i * w + .4, H, -6, ('stockbrick', None), 3, 3, 1)
    solid(m, 0, -12, L, .2, H)


def zebra(s, x0, x1, z, w=3.2):
    for x in np.arange(x0 + .3, x1 - .4, 1.2): paintline(s, x, z - w / 2, x + .6, z + w / 2, '#e8e8e0')
    for sg in (-1, 1):  # zigzags
        for x in (x0 + .6, (x0 + x1) / 2, x1 - .6):
            for i in range(6):
                a = z + sg * (w / 2 + 1 + i * 2); o = .25 if i % 2 else -.25
                s.m('matte', '#d8d8d0'); s.face([(x + o - .06, .012, a), (x + o + .06, .012, a), (x - o + .06, .012, a + sg * 2), (x - o - .06, .012, a + sg * 2)], (0, 1, 0))


def pillar(m, x, z, h, r=.35, mat=PALE, y=0, seg=12):
    M(m, mat); B(m, x, y, z, r * 2.6, r * .6, r * 2.6); m.cyl(x, y + r * .6, z, r, h - r * 1.4, seg, r * .85, caps=False); B(m, x, y + h - r * .8, z, r * 2.6, r * .8, r * 2.6)


def frontage(m, L, H=16, D=14, mat=PALE, seed=0, port=0, lod=0, floors=3, lit=.2):
    """A classical public building along +X, with an optional portico of `port` columns in the middle."""
    r = random.Random(seed)
    with fine(m, 0):
        mass(m, L, D, H, mat, True); M(m, mat); m.box(-.2, H - .8, 0, L + .2, H, .6, skip='b'); m.box(0, H, -.4, L, H + 1.1, 0); m.box(0, -.5, 0, L, 1.2, .2, skip='bd')
        fh = (H - 2) / floors; n = max(2, int(L / 4.2))
        for f in range(floors):
            if f: M(m, mat); m.box(0, 1.2 + f * fh - .3, 0, L, 1.2 + f * fh, .25, skip='b')
            for i in range(n): window_(m, L * (i + .5) / n, 1.2 + f * fh + .8, 1.6, fh - 2.0, r, lit, '#e8e4d8', lod if f == 0 else max(lod, 1), mat, 2)
        if port:
            w = port * 3.2; x0 = L / 2 - w / 2; ph = H - 3.5
            M(m, mat)
            for i in range(4): m.box(x0 - .5, -.5, 0, x0 + w + .5, (i + 1) * .25, 5.2 - i * .4, skip='bd')
            for i in range(port): pillar(m, x0 + 1.6 + i * 3.2, 3.2, ph, .5, mat, 1.0)
            y = 1.0 + ph; M(m, mat); m.box(x0, y, 0, x0 + w, y + 1.8, 4); m.box(x0 - .3, y + 1.8, 0, x0 + w + .3, y + 2.2, 4.3)
            m.extrude([(x0 - .3, y + 2.2), (x0 + w + .3, y + 2.2), (L / 2, y + 2.2 + w * .2)], 0, 4.2)
            m.m('matte', '#2a2420'); Q(m, L / 2 - 1.5, 1, L / 2 + 1.5, 6, .05)
            solid(m, x0 - .5, 0, x0 + w + .5, 5.2, H)
    solid(m, 0, -D, L, .2, H)


def mansion(m, L=30, floors=4, seed=0, lod=0, mat=('brick', (.55, .5, .5)), door=None):
    """A soot-darkened Victorian block of flats."""
    r = random.Random(seed); fh = 3.3; H = floors * fh + 1.2
    with fine(m, 0):
        mass(m, L, 14, H, mat, True); M(m, mat); m.box(0, H, -.4, L, H + .9, 0)
        n = max(2, round(L / 3.3)); bw = L / n; di = n // 2 if door is None else door
        for f in range(floors):
            m.m('stone', '#a8a090'); m.box(0, (f + 1) * fh + .2, 0, L, (f + 1) * fh + .45, .15 if f < floors - 1 else .4, skip='b')
            for i in range(n):
                x = (i + .5) * bw
                if f == 0 and i == di:
                    m.m('stone', '#a8a090'); m.box(x - 1.3, 0, 0, x + 1.3, 3.4, .3, skip='bd'); m.m('gloss', '#e4e0d4'); Q(m, x - .8, 0, x + .8, 2.5, .31)
                    m.m('window', '#20262c'); Q(m, x - .6, 1.1, x - .1, 2.2, .32); Q(m, x + .1, 1.1, x + .6, 2.2, .32); Q(m, x - .8, 2.65, x + .8, 3.1, .32)
                    continue
                window_(m, x, f * fh + 1.0, 1.4, 1.9, r, .25, '#d8d4c8', lod if f < 2 else max(lod, 1), ('stone', '#a8a090'), 2)
        for i in range(0, n + 1, 3): M(m, mat); m.box(i * bw - .4, -.5, 0, i * bw + .4, H + 1.4, .35, skip='bd')
        for i in range(1, n, 3): stack(m, i * bw, H, -6, mat, 4, 2.5, lod)
    solid(m, 0, -14, L, .3, H)
    return (di + .5) * bw


def fountain(m, r=4):
    with fine(m, 0):
        M(m, PALE); m.lathe([(r, 0), (r, .6), (r + .15, .65), (r + .15, .8), (r - .4, .8), (r - .4, .5)], 28)
        m.m('gloss', '#4a6a78'); m.cyl(0, .55, 0, r - .4, .02, 28)
        M(m, PALE); m.lathe([(.9, .5), (.5, 1.2), (.4, 2.0), (1.8, 2.5), (1.9, 2.7), (.3, 2.7), (.25, 3.4), (.9, 3.7), (.9, 3.85), (.15, 3.85), (.1, 4.4), (0, 4.5)], 16)
    m.post(0, 0, r, .8)


def lion(m):
    with fine(m, 0):
        M(m, PALE); m.box(-1, 0, -2, 1, 1.2, 2, skip='d')
        m.m('metal', '#4a4a3a'); m.ball(0, 1.65, -.5, .6, 10, sz=2.0, sy=.8); m.ball(0, 1.9, .5, .65, 10, sy=1.1)
        m.m('metal', '#3a3a2c'); m.ball(0, 2.6, .8, .62, 10, sy=1.15, sz=.9); m.m('metal', '#55554a'); m.ball(0, 2.65, 1.25, .36, 8); B(m, 0, 2.4, 1.55, .3, .25, .3)
        for sx in (-.4, .4): m.rod((sx, 1.4, .6), (sx, 1.35, 1.8), .18, 6)
    solid(m, -1, -2, 1, 2, 2.5)


def flag(m, x, y, z, h=6):
    """A Union flag on a pole."""
    with fine(m, 0), m.at(x, y, z):
        m.m('paint', '#e8e8e8'); m.cyl(0, 0, 0, .06, h, 6, .04)
        w, fh, y0 = 2.4, 1.3, h - 1.35
        for sg in (1, -1):
            with m.at(0, 0, 0, ry=0 if sg > 0 else PI):
                cx = sg * (w / 2 + .05); cy = y0 + fh / 2
                m.m('matte', '#1c2a7a'); Q(m, cx - w / 2, y0, cx + w / 2, y0 + fh, .005)
                for a in (1, -1):
                    m.m('matte', '#f0f0f0'); m.face([(cx - w / 2, cy - a * fh / 2, .01), (cx - w / 2 + .3, cy - a * fh / 2, .01), (cx + w / 2, cy + a * fh / 2, .01), (cx + w / 2 - .3, cy + a * fh / 2, .01)], (0, 0, 1))
                    m.m('matte', '#c01820'); m.face([(cx - w / 2 + .1, cy - a * fh / 2, .015), (cx - w / 2 + .2, cy - a * fh / 2, .015), (cx + w / 2 - .1, cy + a * fh / 2, .015), (cx + w / 2 - .2, cy + a * fh / 2, .015)], (0, 0, 1))
                m.m('matte', '#f0f0f0'); Q(m, cx - .2, y0, cx + .2, y0 + fh, .02); Q(m, cx - w / 2, cy - .2, cx + w / 2, cy + .2, .02)
                m.m('matte', '#c01820'); Q(m, cx - .12, y0, cx + .12, y0 + fh, .025); Q(m, cx - w / 2, cy - .12, cx + w / 2, cy + .12, .025)


def roadsign(m, lines, bg='#1c6a3a', w=2.6, h=1.6, y=2.2):
    with fine(m, 0):
        m.m('metal', '#777777')
        for sx in (-w * .35, w * .35): m.cyl(sx, 0, -.05, .05, y + h, 6)
        m.m('metal', '#888888'); m.box(-w / 2, y, -.03, w / 2, y + h, 0)
        board(m, lines, 0, y + h / 2, w, h, bg, '#f4f4f4', 0, .01, frame='#f4f4f4', bold=.035)


def tolet(m, x, y, z=0):
    with fine(m, 0), m.at(x, y, z, ry=H90):
        m.m('metal', '#333333'); m.box(-.6, -.02, -.02, .6, .02, .02); m.m('paint', '#1c5a3a'); m.box(-.5, -.8, -.01, .5, -.05, .01)
        label(m, 'tolet', 0, -.425, .013, 1.0, .75)
        with m.at(ry=PI): label(m, 'tolet', 0, -.425, .013, 1.0, .75)


def gaslamp(s, x, z, y=.12, light=False):
    """A black Victorian standard."""
    with fine(s, 0):
        s.m('metal', '#1c2420'); s.lathe([(.18, 0), (.16, .5), (.09, .8), (.06, 3.6), (.1, 3.7)], 8, x, y, z)
        s.m('lamp', '#ffd090'); s.cyl(x, y + 3.7, z, .14, .45, 6, .24); s.m('metal', '#1c2420'); s.cyl(x, y + 4.15, z, .28, .25, 6, .03)
        s.effect('glow', x, y + 3.9, z, s=3, i=.7, c='#ffc080', night=1)
        if light: s.light(x, y + 3.8, z, '#ffc080', 1.5, 12)
    s.post(x, z, .15)
