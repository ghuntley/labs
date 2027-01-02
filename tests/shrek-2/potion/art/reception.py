"""pot-reception: the waiting room inside the cottage."""
from parlour import *
from croft import arch_stones, croft_door

WALLC = ('lime', '#9ea2bc'); MAUVE = ('paint', '#86607a'); MAUVE2 = ('paint', '#96708a'); TOP = ('veneer', '#a08450'); SEAT = ('velvet', '#8a3a60'); OAKG = ('veneer', '#8e6c40')
FLOWERS = ['oil_fl0', 'oil_fl1', 'oil_fl2', 'oil_fl3', 'oil_fl4', 'oil_fl5']


def desk(m, step):
    """A bowed, panelled counter."""
    hw, y = 1.4, .9
    zf = lambda x: .5 - .32 * (x / hw) ** 2
    xs = np.linspace(-hw, hw, 17)
    front = [(x, zf(x)) for x in xs]
    def band(off, y0, y1, depth=None):
        out = [(x * (1 + off * .5), zf(x) + off) for x in xs]
        back = [(x * (1 + off * .5), zf(x) - depth) for x in xs[::-1]] if depth else [(hw + off * .5, -.5 - off), (-hw - off * .5, -.5 - off)]
        return m.slab(out + back, y1 - y0, y=y0, bev=.012)
    m.use('veneer', '#6a4a3a'); band(.03, 0, .1, .5)
    m.use(*MAUVE); band(0, .1, y - .06, .45)
    for s in (-1, 1): m.box(s * (hw - .2), .1, -.2, .4, y - .16, .6, bev=.01)
    m.use('veneer', '#6a4a3a'); m.box(0, 0, -.2, hw * 2, .1, .62, bev=.01)
    m.use(*MAUVE); m.box(0, .1, -.15, hw * 2 - .1, y - .16, .6, bev=0)
    m.use(*TOP); band(.07, y - .06, y)
    m.use(*GILT)
    for yy in (.14, y - .12): m.tube([(x, yy, z + .012) for x, z in front], .014, 4, cap=False)
    for s in (-1, 1):
        m.box(s * (hw - .02), .1, zf(hw) - .02, .08, y - .16, .08, bev=.01)
        finial(m, s * (hw - .02), y, zf(hw) - .02, .05)
    n = 6
    for i in range(n):
        x = -hw + .12 + (2 * hw - .24) * (i + .5) / n; a = math.degrees(math.atan(.64 * x / hw ** 2))
        with m.at(x, 0, zf(x), a):
            m.use(*MAUVE2); panel(m, 0, .2, .36, .52, .025, .04)
    # on the counter
    m.use('leather', '#4a5a4a'); m.box(0, y, -.22, .7, .008, .42, bev=0)
    folio(m, -.02, y + .008, -.24, 180, 1.0, 'ledger', '#4a2a4a')
    sheets(m, .5, y, -.2, 4, .08); sheets(m, -.45, y, .12, 2, .05)
    tray(m, 1.0, y, -.1, -15)
    inkwell(m, .36, y, -.4)
    m.use(*GILT); m.lathe([(0, 0), (.06, 0), (.06, .01), (.05, .02), (.035, .05), (.01, .06), (.012, .075), (0, .08)], .62, y, .22, 12, sharp=60)
    with m.at(.05, y, .3):
        m.use(*WALNUT); m.box(0, 0, 0, .3, .08, .04, bev=.008, taper=(1, .5))
        m.decal('nameplate', 0, .04, .017, .26, .06, rx=-7)
    pile(m, -1.08, y, -.9, 2, ['#6a3a5a', '#4a5a7a'], .8)
    # the arrangement of stones and reeds
    with m.at(-1.2, y, -.12, sc=.7):
        m.use('dressed', '#8a8478'); m.blob(0, .09, 0, .13, (1.3, .8, 1), 2, .15, flat=-.09); m.blob(.15, .05, .06, .07, (1.2, .8, 1), 1, .15, flat=-.05)
        r = random.Random(3)
        for i in range(7): blade(m, (0, .14, 0), i * 2.4, r.uniform(.35, .6), .035, 1.3, .55, r.choice(['#3e6a2c', '#4e7a34']))
        for i in range(3):
            tip = V((r.uniform(-.15, .1), r.uniform(.6, .8), r.uniform(-.1, .1)))
            m.use('matte', '#6a6a3a'); m.rod((0, .15, 0), tip, .008, 4, cap=False); m.use('matte', '#a89060'); m.ball(tip.x, tip.y, tip.z, .022, 6, sc=(1, 4.5, 1))
    m.use('veneer', '#5a3e34'); m.span(-.85, 0, -1.25, .85, step, -.5, bev=.01)
    for s in (-1, 1):
        m.use(*MAUVE); m.span(s * .85, 0, -1.3, s * 1.3, y - .06, -.4, bev=.01)
        m.use(*TOP); m.span(s * .81, y - .06, -1.35, s * 1.35, y, -.45, bev=.012)
        with m.at(s * 1.3, 0, -.9, 90 * s): m.use(*MAUVE2); panel(m, 0, .2, .66, .52, .025, .04)


def intercom(B):
    ic = B.prop('intercom', ao=.2); ic.stack.append(M(s=.8))
    ic.use(*WALNUT); ic.lathe([(0, 0), (.12, 0), (.12, .03), (.1, .05), (0, .05)], n=16)
    ic.use(*GILT); ic.lathe([(.07, .05), (.05, .07), (.02, .1), (.018, .16)], n=12, sharp=70)
    ic.tube(spline([(0, .15, 0), (0, .26, -.08), (0, .33, -.06), (0, .35, 0)], 4), .018, 8)
    with ic.at(0, .35, 0, rx=72):
        horn(ic, .16, .26, GILT, 32, 8)
        ic.use('potion', '#ff70d0'); ic.ball(0, .08, 0, .03, 8)


def speaker(m, x, y, ry=0, R=.32):
    with m.at(x, y, 0, ry):
        m.use(*GILT); m.lathe([(.12, 0), (.1, .03), (.04, .06)], n=12, rx=90)
        m.tube(spline([(0, 0, .04), (0, -.05, .25), (0, 0, .4)], 3), .035, 8)
        with m.at(0, 0, .38, rx=100): horn(m, R, .55, GILT, 32, 8)


def small(m, i, x, y=2.35, w=.62):
    gilt(m, FLOWERS[i % 6], x, y, w, fw=.08); piclamp(m, x, y - w * .64 - .28, k=.35)


def build(B):
    L = B.layout('reception'); R = L.ROOM; X, z0, z1, H = R['x'], R['z0'], R['z1'], R['h']
    m = B.mesh('main', ao=1.0, flat=['deco2', 'matte', 'gloss', 'paper']); sh = B.mesh('shell', ao=1.4, noshadow=True)
    fl = B.mesh('floor', ao=1.0, noshadow=True, mirror=dict(kind='floor', strength=.18, rough=.3))
    fl.use('tiles', .95)
    ch = floor(fl, -X, z0, X, z1, 0, 1.0); u, v = ch.UV[..., 0].copy(), ch.UV[..., 1].copy()
    ch.UV = np.stack([(u - v) * .7071, (u + v) * .7071], -1)  # laid on the diagonal
    sh.use('lime', '#8e8ea8'); ceiling(sh, -X, z0, X, z1, H)
    S = sides(-X, z0, X, z1)
    fd, sd = hole(0, 0, 1.8, 2.8, 'round'), hole(along(S['e'], X, -1), 0, 1.8, 2.8, 'round')
    ex = along(S['e'], X, -1)
    for k, f in S.items():
        with on(sh, f): sh.use(*WALLC); wall(sh, f[4] + .6, H, .3, [fd] if k == 's' else [sd] if k == 'e' else [], seg=1.0)
        with on(m, f):
            hw = f[4] / 2; gaps = [(-1.35, 1.35)] if k == 's' else [(ex - 1.15, ex + 1.15)] if k == 'e' else []
            dado(m, -hw, hw, 1.0, gaps, MAUVE, 1.1)
            m.use(*MAUVE); run(m, prof_cornice(.22, .16), -hw, hw, H - .22)
            for x in {'n': (-3.7, 3.7), 's': (-1.6, 1.6), 'w': (-2.5, 4.4), 'e': (ex - 1.5, ex + 1.5)}[k]: batten(m, x, H, .24, .07, MAUVE)
            for s in (-1, 1): batten(m, s * (hw - .1), H, .2, .07, MAUVE)
    # ceiling joists and light panels
    m.use('paint', '#6a5466')
    for i in range(10): m.box(-X + .55 + i * 1.1, H - .22, (z0 + z1) / 2, .16, .22, z1 - z0, bev=.02, skip='Y')
    for z in (-2, 2.5): m.box(0, H - .3, z, 2 * X, .3, .26, bev=.02, skip='Y')
    for x, z in ((-2.75, -.9), (2.75, -.9), (-2.75, 3.6), (2.75, 3.6), (0, 1.2)):
        lightpanel(m, x + .55 * (x == 0), H - .22, z, 1.8, .55, 90)
        spill(m, x, H - .8, z, '#ffe8d0', .4, 5, soft=1)
    m.light(0, 3.8, .5, '#ffe6cc', 14, 13, kind='lamp', flicker=0, haze=0); m.light(-.8, 3.2, -.8, '#ffdcb8', 9, 7, kind='lamp', flicker=0, haze=0)
    spill(m, 0, 3.2, -3.6, '#ffd8b0', .5, 4.5, to=(0, 3.2, -3.0))

    # doors
    with on(m, S['s']):
        arch_stones(m, 0, 1.9, .9, .4, .2, 9, 1.9, ('dressed', '#8a8694'), z=.04)
        for i, x in enumerate((-4.2, -2.8, 2.8, 4.2)): small(m, i + 2, x)
    with on(m, S['e']):
        m.use(*MAUVE); frame(m, sd, .2, .1, open_bottom=True, steps=2)
        signboard(m, 'staff', ex, 3.3, 0, .8, mat=('veneer', '#6a4a3a'))
        small(m, 1, ex + 2.6); small(m, 4, ex + 4.2); small(m, 5, ex - 2.6)
    croft_door(B, 'front', 1.8, 2.8, -100, col='#7a5a3a')
    doors(B, 'staff', 1.8, 2.8, False, 100, kind='round', style='panel', mat=('paint', '#8c5c7c'))
    # vestibules
    sh.use('crazy2', '#8a8478'); floor(sh, -1.6, z1, 1.6, z1 + 2.7)
    sh.use('lamp', '#b8c8a0'); sh.box(0, 0, z1 + 2.6, 3.2, 3.2, .1, bev=0)
    sh.use('render', '#b8a888'); sh.span(-1.8, 0, z1 + .3, -1.5, 3.2, z1 + 2.7, bev=0); sh.span(1.5, 0, z1 + .3, 1.8, 3.2, z1 + 2.7, bev=0); sh.span(-1.8, 3, z1 + .3, 1.8, 3.2, z1 + 2.7, bev=0)
    sh.use('setts'); floor(sh, X, -2.3, X + 3.2, .3)
    sh.use('masonry'); sh.span(X + .3, 0, -2.5, X + 3.3, 3.2, -2.2, bev=0); sh.span(X + .3, 0, .2, X + 3.3, 3.2, .5, bev=0); sh.span(X + .3, 3, -2.5, X + 3.3, 3.2, .5, bev=0)
    sh.use('lamp', '#70b0a0'); sh.box(X + 3.1, 0, -1, .1, 3.2, 2.6, bev=0)

    with m.at(0, 0, -1.7): desk(m, L.STEP)
    intercom(B)

    # back wall
    for x in (-1.75, 0, 1.75):
        with m.at(x, 0, z0 + .27): commode(m, 1.7, 1.0, .5, MAUVE, TOP, GILT, 3 if x else 0, 2, MAUVE2)
    pile(m, -2.1, 1.0, z0 + .3, 4, ['#6a3a5a', '#4a5a7a', '#7a5a3a', '#4a6a5a']); tray(m, 1.5, 1.0, z0 + .28, 90)
    with m.at(2.25, 1.0, z0 + .28): urn2(m, .42, '#6a7ab0', 2)
    with m.at(-1.2, 1.0, z0 + .3): posy(m, .45)
    for i, c in enumerate(('#c070c0', '#70a0e0', '#e0b060')): flask(m, -.75 + i * .16, 1.0, z0 + .25, .26 + .05 * (i % 2), c, i, 10)
    with on(m, S['n']):
        for s, n in ((-1, 'oil_fairy0'), (1, 'oil_fairy1')):
            gilt(m, n, s * 1.75, 3.05, 2.5, 2.9, .22, rich=True)
            piclamp(m, s * 1.75, 1.2, k=.8, rng=3.6)
            small(m, 0 if s < 0 else 3, s * 4.5, 2.4, .7)
        speaker(m, -4.3, 3.9, 30); speaker(m, 4.3, 3.9, -30)
    with on(m, S['w']):
        px = along(S['w'], -X, -1.5)
        gilt(m, 'oil_fairy2', px, 2.5, 1.1, fw=.13, rich=True, plate='motm'); spill(m, px, 2.3, .6, '#ffd8a0', .5, 2.6)
        for i, x in enumerate((px - 1.7, px - 3.4, px - 5.4, px + 1.6)): small(m, i + 1, x)
        speaker(m, px - 6.6, 4.0, 20, .26)

    # seating
    ch = B.part('chair', ao=.4); curule(ch, OAKG, SEAT)
    for i in range(7):
        if i == 3: continue
        m.put('chair', -X + .45, 0, -2.5 + i * .95, 90 + m.r.uniform(-4, 4), merge=1)
    with m.at(-X + .5, 0, -2.5 + 3 * .95):
        gueridon(m, .3, .6, OAKG)
        with m.at(0, .6, 0): posy(m, .35)
    for i in range(4): m.put('chair', X - .45, 0, 1.45 + i * .9, -90 + m.r.uniform(-4, 4), merge=1)
    for s in (-1, 1):
        for i in range(3): m.put('chair', s * (2.25 + i * .85), 0, z1 - .45, 180 + m.r.uniform(-4, 4), merge=1)
    with m.at(-2.9, 0, 1.6):
        sidetable(m, 1.1, .7, .5, OAKG, ('veneer', '#a07a6a'))
        for i in range(4):
            with m.at(-.32 + i * .2, .5, (i % 2) * .16 - .08, i * 23 - 30):
                m.use('paper', '#e0d8c8'); m.box(0, i * .012, 0, .22, .01, .29, bev=0); m.decal(f'gloss{i % 3}', 0, i * .012 + .012, 0, .22, .29, rx=-90)
        with m.at(.38, .5, -.18): posy(m, .3)
        pile(m, -.2, .165, 0, 2, ['#6a3a5a', '#4a5a7a'])
    with m.at(-X + .7, 0, z0 + .7): houseplant(m, 1.7, ('gloss', '#7a6a90'), 'palm', 1, .3)
    with m.at(X - .7, 0, z0 + .7): houseplant(m, 1.8, ('gloss', '#7a6a90'), 'reeds', 2, .3)
    with m.at(-X + .6, 0, z1 - .6): houseplant(m, 1.3, ('gloss', '#7a6a90'), 'fern', 3, .28)
    with m.at(X - .6, 0, z1 - .6): houseplant(m, 1.3, ('gloss', '#7a6a90'), 'fern', 4, .28)
