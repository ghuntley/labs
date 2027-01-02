"""A broad street of white stucco hotels near Victoria. Two carriageways run along Z either side of a tree-lined
reservation. The coach sets down on the west pavement; the hotel stands across the traffic to the east, its steps at z=0."""
from _south_sights import *
from bridge import steeple

STUCCO = '#ece6d6'
TRIM = ('stone', '#dcd4c0')
# carriageways: west x in -16..-4 (northbound), east x in 4..16 (southbound)
K0, K1, FX = 4.0, 16.0, 22.0


def house(m, W, r, lod, name=None, floors=5):
    """One tall stucco house with a raised ground floor, steps and a columned porch."""
    fh, up = 3.5, 1.1; H = up + floors * fh + .6
    sc = mix(STUCCO, r.choice(('#f4f0e6', '#e0d6c0', '#e8dcd0', '#dcdcd4')), r.random() * .7)
    mass(m, W, 12, H, ('render', sc), top=False); pitched(m, W, 12, H - .4, 2.4)
    M(m, TRIM); m.box(0, up + fh - .1, 0, W, up + fh + .15, .15, skip='b'); m.box(0, H - .8, 0, W, H - .5, .4, skip='b'); m.box(0, H, -.3, W, H + .15, .1)
    stack(m, .4, H, -6, ('stockbrick', None), 4, 3.4, 1 if lod == 0 else 2)
    if lod == 0:  # rustication
        m.m('render', shade(sc, .8))
        for y in np.arange(.4, up + fh - .2, .45): Q(m, 0, y, W, y + .04, .01)
    dx = 1.5
    for f in range(floors):
        for b in range(3):
            x = W * (b + .5) / 3 if b else dx; x = dx if b == 0 else 1.5 + b * (W - 3) / 2; y = up + f * fh + .7
            if f == 0 and b == 0:
                m.m('gloss', r.choice(('#14181c', '#1c2c24', '#5a1418', '#1c2840'))); Q(m, x - .6, up, x + .6, up + 2.5, .03)
                m.m('window', '#2a2e30'); fill(m, dict(x=x, y=up + 2.55, w=1.2, h=.6, kind='round'), .03)
                continue
            hh = 2.5 if f == 1 else 2.1 if f < floors - 1 else 1.5
            window_(m, x, y - (.4 if f == 1 else 0), 1.15, hh, r, .1, '#f0ece0', (0 if f < 2 else 1) if lod == 0 else 2, TRIM, 2)
            if lod == 0 and f == 1: M(m, TRIM); m.extrude([(x - .8, y + 2.35), (x + .8, y + 2.35), (x, y + 2.8)], 0, .15)
    if lod:
        m.m('matte', '#2a2a2a'); Q(m, .2, up + fh + 1.1, W - .2, up + fh + 1.2, .5); M(m, TRIM); m.box(dx - 1.25, up + 3.0, 0, dx + 1.25, up + 3.5, 1.6, skip='b')
    if lod == 0:
        M(m, TRIM); m.box(.2, up + fh + .15, 0, W - .2, up + fh + .3, .8, skip='b')
        railing(m, [(.2, .8), (W - .2, .8)], up + fh + .3, .9, .4, spikes=False)
        # porch and steps
        M(m, TRIM)
        for sx in (-.95, .95): m.cyl(dx + sx, up, 1.3, .16, 3.0, 8, caps=False)
        m.box(dx - 1.25, up + 3.0, 0, dx + 1.25, up + 3.5, 1.6, skip='b')
        m.m('stone', '#b8b2a4'); m.box(dx - 1.2, 0, 0, dx + 1.2, up, 1.6, skip='bd')
        if lod == 0:
            for i in range(5): m.box(dx - 1.0, 0, 1.6 + i * .28, dx + 1.0, up - (i + 1) * .18, 1.88 + i * .28, skip='bd')
            for sx in (-1.05, 1.05): railing(m, [(dx + sx, 1.6), (dx + sx, 3.0)], lambda x, z: up * (1 - (z - 1.6) / 1.6), .9, .3, spikes=False)
        m.m('matte', '#2a2826'); F(m, dx + 1.3, 0, W - .1, 1.5, .13)
        railing(m, [(dx + 1.3, 1.5), (W - .1, 1.5)], .1, 1.1, .3, spikes=False)
        if name:
            text(m, name, dx, up + 3.25, 1.61, .26, 2.3, 'matte', '#1a1a1a', bold=.04)
            if lod == 0:
                with m.at(W - .3, 0, 0, ry=H90):
                    m.m('paint', r.choice(('#1c3a7a', '#7a1a1a', '#1c5a3a'))); m.box(.1, 5.6, -.04, 1.5, 6.3, .04)
                    text(m, 'HOTEL', .8, 5.95, .05, .3, 1.2, 'matte', '#f4f0e0', bold=.04)
                    with m.at(ry=PI): text(m, 'HOTEL', -.8, 5.95, .05, .3, 1.2, 'matte', '#f4f0e0', bold=.04)
    return H


def row(m, n, seed, W=7, lod=0, names=()):
    r = random.Random(seed)
    with fine(m, 0):
        for i in range(n):
            with m.at(i * W, 0, 0): house(m, W, r, lod, names[i % len(names)] if names and r.random() < .7 else None, 5 if r.random() < .8 else 4)


def hotel(m):
    """The Grand: a wide front centred on x=0, with a pillared canopy and a flight of steps."""
    r = random.Random(3); W, up, fh = 16, .9, 3.6; H = up + 5 * fh + .8
    with fine(m, 0), m.at(-W / 2, 0, 0):
        mass(m, W, 14, H, ('render', '#f0eadc'), top=False); pitched(m, W, 14, H - .4, 2.6)
        M(m, TRIM)
        for f in range(1, 5): m.box(0, up + f * fh - .1, 0, W, up + f * fh + .12, .18, skip='b')
        m.box(-.2, H - .9, 0, W + .2, H - .5, .5, skip='b'); m.box(0, H, -.3, W, H + .2, .1)
        m.extrude([(W / 2 - 4, H + .2), (W / 2 + 4, H + .2), (W / 2, H + 2.2)], -.3, .1)
        for x in (.3, 5.2, 10.8, 15.7): m.box(x - .3, up, 0, x + .3, H - .9, .2, skip='b')
        for f in range(5):
            for i in range(6):
                x = 1.5 + i * 2.6
                if f == 0 and i in (2, 3): continue
                window_(m, x, up + f * fh + .6, 1.3, 2.4 if f < 4 else 1.7, r, .1, '#f0ece0', 0 if f < 3 else 1, TRIM, 2)
        m.box(.3, up + fh + .12, 0, W - .3, up + fh + .28, 1.0, skip='b'); railing(m, [(.3, 1.0), (W - .3, 1.0)], up + fh + .28, .95, .3, spikes=False)
    c = W / 2
    with fine(m, 0):
        m.m('wood', '#3a1c14'); m.box(-1.5, up, 0, 1.5, up + 3.0, .08, skip='b')
        m.m('window', '#3a3028'); Q(m, -1.2, up + .8, -.15, up + 2.6, .09); Q(m, .15, up + .8, 1.2, up + 2.6, .09)
        m.m('gold', '#c8a048')
        for x in (-.2, .2): m.box(x - .02, up + 1.0, .09, x + .02, up + 1.5, .14)
        m.m('stone', '#c0b8a8'); m.box(-3.2, 0, 0, 3.2, up, 2.6, skip='bd')
        for i in range(5): m.box(-2.2, 0, 2.6 + i * .32, 2.2, up - (i + 1) * .15, 2.92 + i * .32, skip='bd')
        m.m('redcarpet'); F(m, -.8, 0, .8, 2.6, up + .01)
        for i in range(5): F(m, -.8, 2.6 + i * .32, .8, 2.92 + i * .32, up - (i + 1) * .15 + .01); Q(m, -.8, up - (i + 1) * .15, .8, up - i * .15, 2.61 + i * .32)
        for x in (-2.8, 2.8): pillar(m, x, 2.3, 3.2, .22, TRIM, up)
        M(m, TRIM); m.box(-3.4, up + 3.2, 0, 3.4, up + 4.0, 3.0); m.box(-3.5, up + 4.0, 0, 3.5, up + 4.15, 3.1)
        text(m, 'GRAND HOTEL', 0, up + 3.6, 3.01, .46, 6.2, 'matte', '#1a1a1a', bold=.05)
        for sg in (-1, 1):
            with m.at(sg * 3.41, 0, 1.5, ry=sg * H90): text(m, 'HOTEL', 0, up + 3.6, 0, .46, 2.6, 'matte', '#1a1a1a', bold=.05)
            railing(m, [(sg * 2.25, 2.6), (sg * 2.25, 4.2)], lambda x, z: up * (1 - (z - 2.6) / 1.9), .9, .25, spikes=False)
            railing(m, [(sg * 3.3, 1.5), (sg * 8, 1.5)], .1, 1.1, .22)
            m.m('stone', '#8a8478'); B(m, sg * 2.7, 0, 3.4, .6, .7, .6); m.m('matte', '#2e4a2a'); m.ball(sg * 2.7, 1.2, 3.4, .45, 8, sy=1.3)
        with m.at(0, up + 4.1, 2.8, ry=H90): flag(m, 0, 0, 0, 3.5)


def build():
    s = city('terrace', 400, (-21, -40, 21, 40), 181, ('asphalt', 'paving', 'gravel', 'grass'), neglect=.1, hills=3, season='summer', street=0)
    r = random.Random(11)
    with fine(s, 0): s.m('asphalt'); F(s, -400, -400, 400, 400, -.03)
    kerb(s, -FX - 2, -200, -K1, 200); kerb(s, K1, -200, FX + 2, 200)
    # the reservation, dropped for the crossing
    kerb(s, -K0, -200, K0, -7); kerb(s, -K0, 7, K0, 200)
    with fine(s, 0):
        s.m('paving'); F(s, -K0, -7, K0, 7, .03)
        s.m('grass', (.8, .85, .7)); F(s, -K0 + .8, -200, K0 - .8, -9, .13); F(s, -K0 + .8, 9, K0 - .8, 200, .13)
    for sg in (-1, 1):
        for x in (8, 12): dashes(s, sg * x, -200, 200, on=3, off=6)
        yellows(s, sg * (K1 - .35), -120, 120)
        for z in (-7.5, 7.5): bollard_(s, sg * (K0 - .5), z, .12)
        # studs marking the crossing
        for z in (-5, 5):
            for x in np.arange(K0 + .5, K1, 1.0): paintline(s, sg * x, z - .08, sg * x + .16, z + .08)
    for z in (-30, -16, 16, 30, 46, -46, 64, -64): s.tree('sycamore', 0, z, .6, .12, abs(z) < 40)
    for z in (-11, 11): gaslamp(s, 0, z)
    s.put('parkbench', 0, -22, E, dy=.12); s.put('parkbench', 0, 23, W_, dy=.12)

    names = ('HOTEL', 'REGENCY', 'ALBANY', 'HOTEL', 'WINDSOR', 'CARLTON')
    # east side, hotel in the middle
    with s.at(FX + 2, 0, 0, ry=-H90): hotel(s)
    with s.at(FX + 2, 0, 8, ry=-H90): row(s, 4, 1, 7, 0, names)
    with s.at(FX + 2, 0, 36, ry=-H90): row(s, 14, 2, 7, 1)
    with s.at(FX + 2, 0, -36, ry=-H90): row(s, 4, 3, 7, 0, names[2:] + names[:2])
    with s.at(FX + 2, 0, -92, ry=-H90): row(s, 8, 4, 7, 1)
    with s.at(-FX - 2, 0, 28, ry=H90): row(s, 7, 5, 7, 0, names[3:])
    with s.at(-FX - 2, 0, 126, ry=H90): row(s, 14, 6, 7, 1)
    with s.at(-FX - 2, 0, -21, ry=H90): row(s, 10, 7, 7, 1)
    with s.at(-FX - 2, 0, 28, ry=H90): streetsign(s, 'BELGRAVE ROAD', 'SW1', 24.5, 4.2)
    s.solid(FX - 1.2, -60, FX + 4, 60, 10); s.solid(-FX - 4, -60, -FX + 1.2, 60, 10)
    # close the vistas
    # to the north the street ends in a crescent round a church, with taller blocks behind
    with s.at(-40, 0, -104): row(s, 5, 21, 7, 1)
    with s.at(5, 0, -104): row(s, 5, 22, 7, 1)
    with s.at(0, 0, -112), fine(s, 0):
        steeple(s, 30, 8, 0)
        s.m('stone', '#a89c88'); s.box(-9, 0, -30, 9, 14, 2, skip='d')
    with s.at(-9, 0, -110), fine(s, 0):
        s.m('slate'); s.extrude([(-.5, 14), (18.5, 14), (9, 21)], -32, .3)
        s.m('stone', '#b8ac98'); s.extrude([(0, 14), (18, 14), (9, 20.5)], 0, .5)
    with s.at(0, 0, -107.9), fine(s, 0):
        s.m('matte', '#e8e0c8'); disc(s, 0, 18, .05, 1.8, 20); s.m('matte', '#1a1a1a'); disc(s, 0, 18, .1, 2.0, 20, 1.75); Q(s, -.1, 18, .1, 19.4, .12); Q(s, 0, 17.9, 1.0, 18.1, .12)
        s.m('wood', '#3a2418'); fill(s, dict(x=0, y=0, w=3, h=5, kind='round'), .05)
    with s.at(-70, 0, -150): riverfront(s, 60, 30, 16, 31, ('stockbrick', '#9a8068'), 1, False)
    with s.at(14, 0, -160): riverfront(s, 60, 34, 16, 32, ('brick', '#8a5c4c'), 0, False)
    with s.at(60, 0, 190, ry=PI): frontage(s, 120, 22, 14, PALE, 6, 0, 2)
    with s.at(48, 0, -230): clocktower(s, .8)
    for z in (-80, -96): s.tree('sycamore', 0, z, .6, .12, False)
    for x in (-20, -10, 12, 22): s.tree('sycamore', x, -99, .55, .12, False)
    for z in (-50, -70, -90): lamppost(s, K1 + .5, z, W_, 7, False, .12)
    for c, x, z in (('saloon_s', 14.8, -48), ('hatch2_s', 14.8, -55), ('estate_s', 14.8, -80), ('redbus_s', 8, -96)):
        s.put(c, x, z, E if 'bus' in c else S_, solid=False)
    skyline(s, 0, 0, 220, 300, 30, 3, 15, 40)

    for z in (-36, -16, 24, 40):
        lamppost(s, K1 + .5, z + 6, W_, 7, False, .12); lamppost(s, -K1 - .5, z, E, 7, False, .12)
    s.put('postbox', -K1 - .8, -12, E, dy=.12); s.put('phonebox', K1 + 1, 12, W_, dy=.12); s.put('phonebox', K1 + 1, 13.1, W_, dy=.12)
    bin_(s, K1 + .7, -11, .12); bin_(s, -K1 - .7, -20, .12)
    with s.at(-K1 - .6, .12, 20, ry=E), fine(s, 0):  # coach stop
        s.m('metal', '#444444'); s.cyl(0, 0, 0, .04, 3, 6); board(s, 'COACHES', 0, 2.8, .9, .4, '#c01818', '#ffffff', -.02, .04, bold=.04)
        with s.at(ry=PI): board(s, 'COACHES', 0, 2.8, .9, .4, '#c01818', '#ffffff', 0, .04, bold=.04)
    for i, (c, x, z) in enumerate((('hatch_s', -14.8, 60), ('saloon_s', -14.8, 68), ('estate_s', 14.8, -62), ('cab_s', 14.8, -70), ('saloon2_s', -14.8, -66), ('hatch3_s', 14.8, 64), ('whitevan_s', 14.8, 74))):
        s.put(c, x, z, N if x < 0 else S_, solid=False)
    for i in range(14): stain(s, r.choice(('oil', 'manhole', 'repair', 'crack')), r.choice((-1, 1)) * r.uniform(5, 15), r.uniform(-40, 40), r.uniform(.8, 2), None, .5)
    for i in range(8): stain(s, r.choice(('gum', 'leaves')), r.choice((-1, 1)) * r.uniform(17, 20), r.uniform(-30, 30), 1.2, None, .4, .125)

    anc(s, 'start', -17.5, 0, E); anc(s, 'refuge', 0, 0, E); anc(s, 'cross', 17.5, 0, E); anc(s, 'hotel', 19.5, 0, E); anc(s, 'door', 20, 0, E)
    anc(s, 'mid', -18.5, -3, E); anc(s, 'mid2', -17.3, -3, W_); anc(s, 'coach', -18, 14, N)
    ringa(s, 's', 6, 0, 0, 1.5)
    return done(s, ('refuge', 'cross', 'hotel', 'coach'))
