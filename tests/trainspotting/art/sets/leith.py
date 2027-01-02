"""Leith Walk: tenements over small shops, a deck-access block with painted panels, the bookies, the pub and the Volcano."""
from _north import *

F = 9.0
FILL = [('#6a1a1a', 'OFF SALES', '#e8d8a0', 'goods'), ('#1e4a6a', 'CHIPPY', '#f0f0e0', 'cafe'), ('#2a2a2a', '', '#ffffff', 'shut'), ('#3a5a2a', 'FRUIT & VEG', '#f0e0a0', 'goods'),
        ('#7a5a1a', 'PAWNBROKER', '#f0e8d0', 'goods'), ('#4a2a5a', 'CHARITY', '#f0f0f0', 'fashion'), ('#1a3a5a', 'LAUNDERETTE', '#f0f0f0', 'dark'), ('#8a3a1a', 'CAFE', '#f0e0c0', 'cafe'),
        ('#333333', 'TO LET', '#dddddd', 'board'), ('#1e3a2e', 'HARDWARE', '#e8d8a0', 'goods'), ('#5a5a6a', 'TV RENTAL', '#f0d040', 'tv'), ('#8a1a3a', 'KEBAB', '#f0e0a0', 'cafe'),
        ('#2a4a4a', '', '#ffffff', 'shut'), ('#6a6a2a', 'NEWSAGENT', '#f0f0e0', 'goods')]
STONE = [('sandstone', None), ('tenement', None), ('sootstone', (1.3, 1.3, 1.3)), ('sandstone', (.85, .8, .75)), ('tenement', (.9, .85, .8))]


def deck(s, L, floors=4, door_x=None):
    """Deck-access flats with bright infill panels, after the Banana Flats."""
    fh, bay = 2.9, 4.0; n = int(L / bay); bay = L / n; H = floors * fh
    cols = ['#2a6ab0', '#c8506a', '#d8a820', '#4a9a5a', '#d86a2a']
    s.m('concrete', '#8a8884'); s.box(0, -.5, -10, L, H + .4, 0, skip='d', bev=-1)
    for f in range(floors):
        y = f * fh
        s.m('concrete', '#4e4c48'); bx(s, 0, y + fh - .25, 0, L, y + fh, .25)
        for i in range(n):
            x = i * bay; c = cols[(i // 2 + f * 2) % 5]
            s.m('paint', '#d0d0cc'); flat(s, x + .15, y, x + bay - .15, y + fh - .25, .02)
            if not (f == 0 and door_x is not None and abs(x + bay / 2 - door_x) < 3):
                s.m('paint', c); flat(s, x + .4, y + .3, x + bay - .4, y + 2.4, .03)
                on = s.rng.random() < .25; s.m('lamp' if on else 'window', '#d8a060' if on else '#1c2228'); flat(s, x + .5, y + 1.25, x + bay - .5, y + 2.3, .04)
                s.m('paint', '#e4e4e0')
                for k in range(5): u = x + .4 + (bay - .86) * k / 4; flat(s, u, y + .3, u + .06, y + 2.4, .05)
                flat(s, x + .4, y + 1.2, x + bay - .4, y + 1.27, .05)
            s.m('concrete', '#5e5c58'); bx(s, x - .15, y, 0, x + .15, y + fh, .3, 'btd')
    s.m('concrete', '#5e5c58'); s.box(L * .4, H, -8, L * .4 + 6, H + 3, -2, skip='d', bev=-1)
    if door_x is not None:
        s.m('matte', '#141414'); flat(s, door_x - 1.1, 0, door_x + 1.1, 2.5, .06)
        s.m('paint', '#2a4a6a'); flat(s, door_x - .9, 0, door_x + .9, 2.2, .07); s.m('window', '#1c2228'); flat(s, door_x - .7, 1.0, door_x - .1, 2.0, .08); flat(s, door_x + .1, 1.0, door_x + .7, 2.0, .08)
        s.m('concrete', '#6a6864'); bx(s, door_x - 1.6, 2.6, 0, door_x + 1.6, 2.9, 1.8)
        s.m('lamp', '#ffe0b0'); s.cbox(door_x, 2.5, 1.0, .4, .1, .2, bev=-1); s.light(door_x, 2.3, 1.2, '#ffd8a0', 1, 7)
    s.solid(0, -10, L, .2, 12)


def booth(s):
    """A red telephone kiosk with clear glass and its door standing open, so someone can be seen inside."""
    red = ('gloss', '#a01818'); s.m(*red); s.cbox(0, 0, 0, 1.1, .06, 1.1); s.cbox(0, 2.3, 0, 1.14, .22, 1.14); s.ball(0, 2.52, 0, .56, 12, sy=.3)
    for sx in (-1, 1):
        for sz in (-1, 1): s.cbox(sx * .5, 0, sz * .5, .1, 2.3, .1)

    def side(glass=True):
        s.m(*red); s.box(-.45, .06, -.02, .45, .35, .02); s.box(-.45, 2.12, -.02, .45, 2.3, .02)
        for i in (1, 2, 3, 5): s.box(-.45, .35 + i * .295, -.015, .45, .375 + i * .295, .015, bev=-1)
        for x in (-.25, .25): s.box(x - .012, .35, -.015, x + .012, 2.12, .015, bev=-1)
        if glass: s.m('clear'); flat(s, -.45, .35, .45, 2.12, 0)
    for k in (1, 3):
        with s.at(ry=k * PI / 2):
            with s.at(0, 0, .5): side()
    with s.at(0, 0, -.5):
        s.m('paint', '#6a6a64'); s.box(-.45, .06, -.02, .45, 2.3, .02)
        s.m('metal', '#8a8c90'); rc(s, .1, 1.15, .1, .26, .5, .16, .02); s.m('matte', '#222222'); flat(s, .02, 1.3, .18, 1.5, .182)
        s.m('plastic', '#151515'); rc(s, -.1, 1.3, .1, .06, .22, .06, .02); s.tube([(-.1, 1.3, .1), (-.12, 1.0, .14), (0, 1.0, .12), (.02, 1.18, .1)], .008, 4)
        for i in range(10): s.m('matte', s.rng.choice(['#e8e0c0', '#e8a0c0', '#a0d0e8', '#f0f0f0'])); x, y = -.4 + (i % 2) * .1 + (i // 6) * .6, 1.2 + (i % 5) * .12; flat(s, x, y, x + .08, y + .06, .025)
    with s.at(-.45, 0, .5, ry=-1.9):
        with s.at(.45, 0, 0): side()
    for k in range(4):
        with s.at(ry=k * PI / 2): s.m('glow', '#807868'); flat(s, -.4, 2.34, .4, 2.48, .575); s.m('matte', '#111111'); letters(s, 'TELEPHONE', 0, 2.375, .07, .58)
    s.solid(-.55, -.55, .55, -.45, 2.5); s.solid(-.55, -.55, -.45, .55, 1.0); s.solid(.45, -.55, .55, .55, 1.0)


def build():
    s = land('leith', 320, (-9.5, -72, 9.5, 72), ('asphalt', 'setts', 'concretefloor', 'grass'), 1920, 65, 'summer', grass=0, hills=12)
    s.shape(lambda x, z: 0 * x); r = s.rng
    s.paint('setts', (abs(s.X) > 14).astype(float))
    SIDE = (-28, -18)  # a side street to the east
    kerb(s, 5, -120, F + 1, SIDE[0]); kerb(s, 5, SIDE[1], F + 1, 120); kerb(s, -F - 1, -120, -5, 120)
    kerb(s, F + 1, SIDE[0] - 2, 80, SIDE[0]); kerb(s, F + 1, SIDE[1], 80, SIDE[1] + 2)
    s.m('setts'); ground(s, F, SIDE[0], 80, SIDE[1], .01)
    dashes(s, 0, -120, 120)
    for sx in (-1, 1):
        for o in (.2, .38):
            for a, b in ((-120, SIDE[0]), (SIDE[1], 120)) if sx > 0 else ((-120, 120),): marking(s, sx * (5 - o) - .05, a, sx * (5 - o) + .05, b, '#c8a020')
    for x in np.arange(-4.5, 4.5, 1.1): marking(s, x, -3, x + .55, 0)
    for sx in (-1, 1):  # belisha beacons
        with s.at(sx * 5.4, .12, -3.5 if sx > 0 else .5):
            for i in range(8): s.m('paint', '#111111' if i % 2 else '#e8e8e8'); s.cyl(0, i * .32, 0, .05, .32, 6, caps=False)
            s.m('glow', '#a06010'); s.ball(0, 2.7, 0, .16, 10); s.post(0, 0, .1)

    # Special frontages: (side, z, width, builder(m, x0, x1, door))
    def shop(c, t, fg, kind, **k): return lambda m, a, b, d: shopfront(m, a, b, c, t, fg, kind, 3.7, True, d, **k)

    def pub(m, a, b, d):
        shop('#5a1414', 'THE VOLLEY', '#e8c060', 'pub')(m, a, b, d); hanging(m, a + .3, 5.0, 'BAR', '#5a1414', '#e8c060')
        m.light(d, 2.4, 1.5, '#ffa850', 1.4, 9); m.effect('glow', d, 2.2, .6, s=3, i=.4, c='#ffa850', night=1)
        for x in (a + 1.2, b - 1.2):
            m.m('matte', '#1a1a1a'); bx(m, x - .4, 1.0, .1, x + .4, 2.0, .14); m.m('matte', '#e8e8e0'); letters(m, 'ALES', x, 1.6, .16, .15); letters(m, 'POOL', x, 1.3, .16, .15)
        m.prop('g_keg', b - .5, 0, .6)

    def bookie(m, a, b, d):
        shop('#1a3a7a', 'TURF ACCOUNTANT', '#f0f0f0', 'bookie')(m, a, b, d)
        m.m('glow', '#802010'); letters(m, 'BETS', a + 1.6, 2.0, .4, .05, .06); art(m, 'runners', b - 1.3, 2.2, .8, z=.05, tape=False)
        m.light(d, 2.4, 1.5, '#c8d8ff', 1.2, 8)
        for i in range(12): paper(m, d + m.rng.uniform(-1.5, 1.5), i * .0005, m.rng.uniform(.4, 1.6), .08, .14, m.rng.uniform(0, 6))

    def video(m, a, b, d):
        shop('#d8a810', 'VIDEO CITY', '#1a2a7a', 'video')(m, a, b, d)
        m.m('matte', '#f0f0f0'); flat(m, d - .3, 1.3, d + .3, 1.7, .05); m.m('matte', '#b01010'); letters(m, 'CLOSED', d, 1.52, .09, .055); m.m('matte', '#111111'); letters(m, 'OPEN 11', d, 1.38, .07, .055)
        hanging(m, b - .3, 5.0, 'VIDEO', '#1a2a7a', '#f0c020')

    def club(m, a, b, d):
        m.m('paint', '#121014'); bx(m, a, 0, 0, b, 3.9, .15, 'bd')
        m.m('gloss', '#3a0a10'); flat(m, d - 1, 0, d + 1, 2.5, .16); m.m('chrome', '#aaaaaa'); bx(m, d - .15, 1, .16, d - .1, 1.5, .22); bx(m, d + .1, 1, .16, d + .15, 1.5, .22)
        m.m('glow', '#c02810'); letters(m, 'VOLCANO', d, 2.85, .6, .2, .07, tube=True)
        m.m('glow', '#c06010'); m.tube([(d - 3.4, 2.8, .2), (d - 2.9, 3.5, .2), (d - 2.7, 3.5, .2), (d - 2.2, 2.8, .2)], .03, 5)
        for i, x in enumerate((a + .8, a + 1.6, b - 1.6, b - .8)): art(m, ('clubnight', 'rave')[i % 2], x, 1.6, 1.0, z=.15, tape=False)
        m.m('gold', '#b09050')
        for x in (d - 1.3, d + 1.3): m.cyl(x, 0, 1.0, .04, 1, 6); m.cyl(x, 0, 1.0, .15, .05, 8)
        m.m('cloth', '#8a0a14'); m.tube([(d + 1.3, .95, 1.0), (d + 2.2, .7, 1.0), (d + 3.1, .95, 1.0)], .025, 5); m.m('gold', '#b09050'); m.cyl(d + 3.1, 0, 1.0, .04, 1, 6)
        m.light(d, 3, 1.5, '#ff4020', 1.8, 10); m.effect('glow', d, 3.1, .8, s=5, i=.5, c='#ff4020', night=1)

    def snooker(m, a, b, d):
        shop('#0e3a24', 'SNOOKER CLUB', '#e8e8d0', 'dark')(m, a, b, d)
        m.m('matte', '#e8e8e0'); flat(m, d - .4, 1.3, d + .4, 1.7, .05); m.m('matte', '#111111'); letters(m, 'MEMBERS', d, 1.52, .1, .055); letters(m, 'ONLY', d, 1.37, .1, .055)

    def closeup(m, a, b, d):
        recess(m, d, 1.8, 1.6, 2.9, ('tenement', (.8, .75, .7)), '#2a1a14')
        m.m('stone', '#8a8070')
        for k in (-1, 1): bx(m, d + k * 1.05 - .15, 0, 0, d + k * 1.05 + .15, 2.9, .25, 'bd')
        bx(m, d - 1.3, 2.9, 0, d + 1.3, 3.25, .3)
        m.m('matte', '#e8e8e0'); letters(m, '47', d, 2.97, .2, .31)
        with m.at(d - .89, 0, -.8, ry=PI / 2): stain(m, 'tag', 0, 1.5, 1.2, None, .8)
        m.m('lamp', '#ffc080'); m.cbox(d, 2.8, -.8, .2, .1, .2, bev=-1); m.light(d, 2.5, -.6, '#ffc080', 1, 6)
        for x in (a + 1.6, b - 1.6): owin(m, x, 1.0, 1.2, 2.0, .5)

    special = {1: [(10, 10, pub), (-40, 9, bookie), (-8, 9, snooker)], -1: [(20, 9, video), (-10, 9, closeup), (-55, 10, club)]}
    k = [0]

    def filler(m, a, b):
        w = b - a
        if w < 3:
            if w > 2.2: close(m, (a + b) / 2, m.rng.choice(['#3a1a14', '#1a2a3a', '#1e3a2a']))
            return
        n = max(1, round(w / 6.5))
        for i in range(n):
            c, t, fg, kind = FILL[k[0] % len(FILL)]; k[0] += 1
            p, q = a + w * i / n, a + w * (i + 1) / n
            shopfront(m, p + .1, q - .1, c, t, fg, kind, 3.6, awning=c if t in ('FRUIT & VEG', 'CAFE') else None)
            if t == 'FRUIT & VEG':
                for j in range(3):
                    with m.at(p + 1.6 + j * .6, 0, .6): crate(m, '#2a6a3a'); m.m('gloss', ('#d87a10', '#a01c1c', '#6a9a2a')[j]); [m.ball(-.12 + (e % 3) * .12, .32, -.07 + (e // 3) * .14, .06, 6) for e in range(6)]
                m.solid(p + 1.3, 0, p + 3.1, .8, .5)

    def row(side, z0, z1, cheap=False):
        """Tenements from z0 to z1 (z0 < z1) on one side."""
        z = z0
        while z < z1 - .5:
            L = min(z1 - z, r.uniform(14, 20))
            if z1 - z - L < 8: L = z1 - z
            for sz, w, _ in special[side]:  # never split a special frontage
                if z < sz + w / 2 and sz - w / 2 - 1 < z + L < sz + w / 2 + 1: L = min(z1 - z, sz + w / 2 + 3.5 - z) if sz - w / 2 < z + 4 else sz - w / 2 - 1 - z
                if z1 - z - L < 6 and L > 0 and z + L < z1: L = z1 - z
            here = [(sz, w, f) for sz, w, f in special[side] if z <= sz < z + L]
            loc = (lambda q: q - z) if side > 0 else (lambda q: z + L - q)
            here = sorted((loc(sz), w, f) for sz, w, f in here)
            def g(m, L, here=here):
                c = .2
                for d, w, f in here:
                    a, b = max(c, d - w / 2), min(L - .2, d + w / 2); filler(m, c, a - .1); f(m, a, b, d); c = b + .1
                filler(m, c, L - .2)
            holes = [(d, 1.8, 2.9) for d, w, f in here if f is closeup]
            with s.at(side * F, .12, z if side > 0 else z + L, ry=-side * PI / 2):
                tenement(s, L, r.choice([4, 4, 5]), 11, r.choice(STONE), None if cheap else g, .3, 3.2, 4.1, ('stone', r.choice(['#a89c88', '#8a8070', '#9a8c78'])), cheap, holes=holes)
            z += L

    row(1, -80, SIDE[0] - 2); row(1, SIDE[1] + 2, 80); row(-1, -80, 30)
    with s.at(-F - 1.5, .12, 78, ry=E): deck(s, 48, 4, 78 - 50)
    kerb(s, -F - 2, 30, -F - 1, 78)
    row(1, 80, 130, True); row(1, -130, -80, True); row(-1, 78, 130, True); row(-1, -130, -80, True)
    with s.at(F + 11, .12, SIDE[0] - 2): tenement(s, 40, 4, 11, ('tenement', None), None, .3, cheap=True)
    with s.at(F + 51, .12, SIDE[1] + 2, ry=PI): tenement(s, 40, 4, 11, ('sandstone', None), None, .3, cheap=True)
    farblock(s, 75, -23, 12, 30, 16, '#6e665c', 0, .3, 0, 'tenement', '#4a4c52')
    s.solid(F, SIDE[0] - 2, F + 2, SIDE[1] + 2, 1.0)
    for zz, ry in ((140, PI), (-140, 0)):
        with s.at(-30 if ry == 0 else 30, 0, zz, ry=ry): tenement(s, 60, 5, 11, ('tenement', None), None, .3, cheap=True)
    # dock cranes to the north, the hill to the south
    for x in (-40, 30):
        with s.at(x, 0, -190, ry=.6):
            s.m('metal', '#8a3a2a')
            for a in (-4, 4):
                for b in (-4, 4): s.beam((a, 0, b), (a * .5, 22, b * .5), .6)
            s.cbox(0, 22, 0, 6, 5, 8, bev=-1); s.beam((0, 25, 2), (0, 48, 26), 1.2); s.beam((0, 26, -3), (0, 30, -12), 1.5)
    with s.at(60, 0, 330): crag(s, 160, 90, 70, 9, 80, 10, top=.5, y0=-5)
    for i in range(12): farblock(s, (1 if i % 2 else -1) * r.uniform(45, 80), -120 + i * 22, 20, 16, r.uniform(14, 40 if i % 5 == 0 else 20), '#6e6860', 0, .25)

    # ---- street furniture
    with s.at(8.3, .12, 40, ry=W_): booth(s)
    s.prop('phonebox', 8.3, .12, 41.3, W_); A(s, 'booth', 8.25, 40, ry=E)
    s.light(7.8, 2.2, 40, '#fff0d0', .8, 5)
    s.prop('postbox', 5.6, .12, 52); s.prop('bin', 5.5, .12, 16); s.prop('bin', -5.5, .12, -30); s.prop('bin', -5.5, .12, 12)
    with s.at(-5.5, .12, -36, ry=E): busstop(s)
    for i, zz in enumerate(range(-66, 70, 22)):
        lamppost(s, 5.4, zz + (8 if zz in (-22, -44) else 0), W_, 7.5, True, y=.12); lamppost(s, -5.4, zz + (17 if zz < -60 else 14 if zz == -22 else 11), E, 7.5, True, y=.12)
    for zz, c in ((-58, 'n_hatch2_s'), (-50, 'van_s'), (48, 'n_saloon_s'), (66, 'n_estate_s'), (-90, 'car2_s'), (95, 'car3_s')): s.prop(c, 3.9, 0, zz, PI)
    for zz, c in ((8, 'n_hatch_s'), (36, 'rover_s'), (-44, 'n_cab_s'), (60, 'van2_s'), (100, 'renault_s')): s.prop(c, -3.9, 0, zz, 0)
    s.prop('n_bus', -2.2, 0, 110, 0, solid=False)
    for x, z in ((8.5, 30), (8.4, 30.6), (-8.5, -20), (-8.5, 2), (8.5, -60), (-8.4, -66)): binbag(s, x, .12, z)
    litter(s, 7.8, -70, 8.8, 70, 30, ('can', 'paper', 'crisps', 'take'), .12); litter(s, -8.8, -70, -7.8, 28, 24, ('can', 'paper', 'crisps', 'news'), .12)
    with s.at(F - .01, 0, SIDE[1] + 3.5, ry=W_): sign(s, 'LEITH WALK', 0, 4.6, .2, 0, 2.2, .4, '#e8e4d8', '#111111')
    s.prop('g_aboard', 8.3, .12, 24, W_ + .3, solid=False); s.prop('bicycle', -8.5, .12, -24, .1, solid=False)

    s.paths['run'] = [[7, 60], [6.6, 46], [6.4, 40], [7, 32], [7, -62]]
    s.paths['road'] = [[-1.5, 120], [-1.5, -120]]
    s.paths['west'] = [[-7, 60], [-7, -62]]
    A(s, 'phone', 7.1, 40, ry=E); A(s, 'mikey', -9.2, 50, ry=W_); A(s, 'decks', -7.5, 62, ry=N); A(s, 'snooker', 7.5, -8, ry=E)
    A(s, 'corner', 7.5, -15, ry=N); A(s, 'crossing', 6, -1.5, ry=W_); A(s, 'queue', -7.8, -50, ry=N); A(s, 'cardoor', 5.6, 25, ry=W_)
    s.meta['neglect'] = .75
    return planned(s)
