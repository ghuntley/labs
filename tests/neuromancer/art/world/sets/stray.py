# Villa Straylight and the beach inside the construct.
from tk import *

GOTH = ['art12', 'art13', 'art14', 'art3', 'art0', 'art1', 'art4', 'art9', 'art17', 'art16']


def villa(s, **k):
    o = dict(env='bar', fog=('#0e0a08', 0.01, 0.6), vol=dict(d=0.009), rim=['#ffc080', 0.14], grime=0.25, grade=dict(bloom=0.08, contrast=1.07, vig=0.5, sat=0.95))
    for a, v in k.items():
        if isinstance(v, dict) and a in o: o[a] = {**o[a], **v}
        else: o[a] = v
    s.mood('room', **o)


def dim(s, k):
    """Turn every lamp in the set down together."""
    for L_ in s.lights: L_['i'] *= k
    s.emitk *= k


@world('stray', share={'dark': ''})
def stray(s):
    R = s.R; dark, raw = s.v == 'dark', s.v == 'stripped'; H = 4.5
    s.sound('hum' if raw else 'villa', 'stray'); s.hall(6, 0.4); s.volcell = 1.2; s.maxkeys = 64
    wd = wood('#2e1e14')
    if raw:
        s.mood('tech', wear=0.9, grime=0.5, rim=['#ffb060', 0.16], vol=dict(d=0.012), fog=('#100c08', 0.015, 0.7), grade=dict(sat=0.8)); s.xk = 0.7
        s.shell(Mat('deckplate', '#6a6c70'), Mat('hull', '#7a7c80'), Mat('hull2', '#5a5c60'), h=H, pad=0.5)
        i = 0
        for w in s.longwalls(2):
            with w:
                s.pipes((-w.half, 3.9, 0.15), (w.half, 3.9, 0.15), 3, 0.07, side=(0, 0, 1))
                for x in w.slots(4, 1.5):
                    i += 1; s.ibeam((x + 1.9, 0, 0.12), (x + 1.9, H, 0.12), 0.24)
                    for _ in range(2):
                        ey = R.uniform(0.6, 3.2); s.box(Mat('plain', '#c8a060', 0.25), x - 1.6, ey, 0, x + R.uniform(0, 1.6), ey + 0.07, 0.015, 0)
                    if i % 2: s.sconce(x, 3.0, '#ffb050', 4.5, 'bulk')
                    elif i % 4 == 0: s.wallpanel('breakers', x, 1.5, 1.2, 1.2)
                    else: s.greebles(x - 1.5, x + 1.5, 0.5, 3, 8, dmax=0.15)
        for z in range(10, -80, -4):
            if -29 < z or z < -47: s.ibeam((-2.7, H - 0.15, z), (2.7, H - 0.15, z), 0.3)
        for z in range(8, -28, -9):
            s.crates(2.1, z - 2, 3, ('cargo2', 'cargo3', 'canister')); s.cables((-2.5, 4.2, z), (2.5, 4.2, z - 3), 3, 1.0, 0.02, cols=('#c08020', '#151515'))
        s.floorcables((1.5, 0, 10), (1.0, 0, -28), 3, 0.02)
        s.cyl(Mat('hull2', '#70747a'), 0, 0, -38, 2, H, 24, caps='')
        for y in (0.5, 2.2, 4.0): s.torus(iron(), 0, y, -38, 2.02, 0.08, 32, 6)
        s.lamp(0, 3.2, -33.5, '#ffb050', 6); s.lamp(4, 3.2, -42, '#ffb050', 5); s.lamp(-4, 3.2, -40, '#ffb050', 5)
        s.put('worklight', 5, 0, -33, -1.2); s.put('scaffold', -6.5, 0, -32, E_); s.put('welder', 6.5, 0, -44, 2); s.put('scaffold', 6.8, 0, -38, W_)
        s.grime(14, a=0.5, floor=('oil', 'stain', 'ruststain'), fn=16)
    else:
        villa(s, **({'emit': 0.12, 'rim': ['#8090c0', 0.12], 'fog': ('#040406', 0.02, 0.7)} if dark else {}))
        s.shell(Mat('carpetpat', '#6a2020'), cloth('#6a5a44', 'damask'), Mat('coffer', '#3e2c22'), h=H, pad=0.5, wains=(Mat('dpanels'), 1.3), trimc=wd, skirt='skirt2', crown='crown2')
        # claimed spans
        def claim(x, z, w):
            wl, lx = s.wallat(x, z); wl.take(lx, w); return s.at_wall(x, z)
        with claim(2.5, -6, 6):
            for o in (-1.9, 0, 1.9): s.put('vitrine', o, 0, 0.35)
            s.banner('art15', 0, 4.1, 2.4, 2.1, 0.06)
        with claim(-8.3, -40, 3.5): s.put('bigdoor', 0, 0, 0, 0, 1.15); s.lamp(0, 3.2, 1.5, 2600, 4)
        for z in (-34, -43.5):
            with claim(-8.3, z, 2.4): s.door(0, 1.4, 2.8, Mat('walnut'), wd)
        with claim(2.5, -58, 3):
            s.box(iron('#151515'), -1.1, 0.4, 0, 1.1, 3.8, 0.08, 0.01); s.panel(art.M('largeglass', e=0.12), 0, 2.1, 0.09, 2.0, 3.2)
            s.quad(glass('#c0d0d8', 0.06), (-1.0, 0.5, 0.16), (2.0, 0, 0), (0, 3.2, 0)); s.lamp(0, 3.2, 1.3, '#e0e8ff', 3.5, r=6)
        with claim(-2.5, -61.5, 8):
            s.box(Mat('bmarble', mode='std'), -3.8, 0, 0, 3.8, 3.6, 0.1, 0.02, skip='z')
            for a in range(5):
                for b in range(2): s.put('cryptdoor', -3 + a * 1.5, 1.0 + b * 1.6, 0.1)
            s.lamp(0, 2.5, 1.3, '#60a0ff', 4, r=8)
        with claim(-2.5, 6, 3):
            s.box(iron(), -1.1, 0.15, 0, 1.1, 2.3, 0.06, 0.01); s.quad(Mat('grate', '#808080'), (-1, 0.25, 0.07), (2, 0, 0), (0, 1.95, 0))
        with claim(-2.5, -2, 2.5): pass
        with claim(0, 12.3, 4): s.door(0, 2.4, 3, steel('#70767e'), iron(), 'slide', light='#40ff80', double=True)
        with claim(0, -80.3, 6):
            s.box(Mat('rock', '#4a4440'), -2.8, 0, 0, 2.8, H, 0.3, 0)
            s.archway(Mat('rock', '#5a544e'), 0, 3, 1.8, 0.8, 0.6, 0.6); s.quad(paint('#000000', 1), (-1.5, 0, 0.32), (3, 0, 0), (0, 3.4, 0))
        for (x, z, nm) in ((-8.3, -17, 'gcab'), (-4.5, -13.7, 'drawers'), (-6.2, -13.7, 'gcommode'), (-4.5, -20.3, 'gcommode'), (-6.5, -20.3, 'drawers'), (8.3, -67, 'gcab'), (5, -70.3, 'gclock'),
                           (-6.5, -46.3, 'console'), (6.5, -46.3, 'drawers'), (5, -29.2, 'drawers'), (-5, -29.2, 'gcommode'), (8.3, -36, 'vcab'), (8.3, -41, 'drawers'), (5.5, -63.7, 'gcommode')):
            with claim(x, z, 2.0): s.against(nm, 0)
        i = 0
        for w in s.longwalls(2.5):
            with w:
                for x in w.slots(3.6, 1.4):
                    if not w.free(x, 2.0): continue
                    i += 1; t = i % 5
                    if t == 0: s.sconce(x, 2.4, 2600, 4.5)
                    elif t == 1: s.put('vitrine', x, 0, 0.35); s.key((x, 4.2, 1.4), (x, 1, 0.3), 3000, 3, 60)
                    elif t == 2: s.pic(GOTH[i % 10], x, 2.6, 1.7, light=3)
                    elif t == 3: s.door(x, 1.4, 2.8, Mat('walnut'), wd); s.sconce(x + 1.3, 2.4, 2600, 3)
                    else:
                        s.put(R.choice(['armor', 'urn', 'orb', 'gclock']), x, 0, 0.4); s.pic(GOTH[(i + 3) % 10], x, 3.0, 1.1, light=2.5)
                    if w.free(x + 1.8, 0.4): s.pilaster(wd, x + 1.8, H, 0.25, 0.1, gold('#a08040', 0.4))
        for j, z in enumerate(range(8, -78, -7)):
            if -28 < z or z < -48: s.rug(f'rug{j % 4}', 0, z, 2.8, 4.4, c='#c0b0a0')
        for j in range(12): s.rug(f'rug{(j * 3) % 4}', -6 + (j % 4) * 4, -32.5 - (j // 4) * 5.5, 3.9, 5.4, ry=R.uniform(-0.05, 0.05), y=j * 0.002, c='#c0b0a0')
        for z in range(10, -80, -4):
            if -29 < z or z < -47: s.box(wd, -2.7, H - 0.3, z - 0.15, 2.7, H, z + 0.15, 0.02, skip='YxX')
        s.cyl(Mat('bmarble', mode='std'), 0, 0, -38, 2.2, 0.1, 40, bev=0.02); s.add(gold(), disc(2.0, 40, 1.9), T(0, 0.105, -38))
        s.put('crystaltree', 0, H, -38, 0, 1.0, nocast=True, lit='p')
        s.lamp(0, 2.2, -38, 2700, 10, r=16, rad=1.2); s.lamp(3, 3.2, -35, 2700, 3); s.lamp(-3, 3.2, -41, 2700, 3)
        s.put('statue', 7.5, 0, -30.5, -0.7, 1.2); s.put('statue', -7.5, 0, -30.5, 0.7, 1.2)
        s.lamp(-5.5, 3.2, -17, 2600, 4); s.lamp(5.5, 3.2, -67, '#ff6040', 4)
        for z in (-8, -24, -52, -72): s.chandelier('chand2', 0, z, H, 2700, 4, 0.2)
        if dark: dim(s, 0.15); s.xk = 0.25
        else: s.xk = 0.85
    with s.at(-2.7, 0, -2, E_):
        s.console(0, 1.4, 'data4', 'luxpanel', Mat('dwood') if not raw else None, h=1.5); s.callscreen(0, 2.3, 1.3, 0.8, 0, 'data4', '#80c0ff', 2 if not dark else 0.3)
    if raw: s.doorat(0, 12.5, N_, w=2.4, h=3, double=True, kind='slide', mat=steel('#70767e'), light='#40ff80')
    s.spare('straycart', 0, 0, -8, 'cart'); s.spare('braun', 0, 0.3, -8, 'drone')
    s.probe(0, 1.7, -8, (-2.7, 0, -29, 2.7, H, 12.5)); s.probe(4, 1.7, -38, (-8.5, 0, -46.5, 8.5, H, -29)); s.probe(0, 1.7, -62, (-2.7, 0, -80.5, 2.7, H, -46.5))
    s.cams(((1, 1.8, 10), (0, 1.8, -20)), ((-4, 1.8, -31), (2, 2.2, -40)), ((0.5, 1.7, -53), (0, 1.8, -62)))


@world('chamber')
def chamber(s):
    R = s.R; H = 4.2; s.sound('villa', 'dread'); s.density = 10
    villa(s, rim=['#ff8060', 0.16], fog=('#120806', 0.015, 0.6), vol=dict(d=0.016)); s.xk = 0.7
    wd = wood('#24140c')
    s.shell(Mat('parquet', '#a08070'), cloth('#5a181c', 'damask'), Mat('coffer', '#3a2620'), h=H, wains=(Mat('dpanels'), 1.2), trimc=wd, skirt='skirt2', crown='crown2')
    s.rug('rug0', 0.5, 0.5, 5, 7); s.rug('rug2', 2.5, -3, 3, 3, y=0.004)
    s.put('fourposter', -4.25, 0, -4.0, 0, 1.05)
    s.put('quiltshape', -4.2, 0, -2.2, 0.05, 0.8)
    s.put('nstand', -2.75, 0, -5.9); s.candle(-2.75, 0.7, -5.9, 0.15, 0.6)
    # throne
    s.cyl(wd, 2.5, 0, -3.5, 1.0, 0.12, 32, bev=0.02); s.put('armor', 2.5, 0.12, -3.6, 0, 1.1)
    s.seatmark('throne', 'throne', 0.1)
    s.rtab(3.6, -2.2, 0.4, 0.7, Mat('dwood'), gold())
    for i in range(7):
        a = i * 0.9; r = 0.1 + 0.15 * (i % 2); s.put(['bottle8', 'tumbler', 'bottle2', 'jar', 'bottle6', 'wineglass', 'jar'][i], 3.6 + math.cos(a) * r, 0.7, -2.2 + math.sin(a) * r, a)
    s.put('execdesk', 0.25, 0, -5.7, 0, 1.05); s.put('banklamp', -0.4, 0.83, -5.8, 0.3, light=1.5); s.clutter(0.3, 0.83, -5.6, 0.3, 0.2, 'desk', 3)
    s.put('gcab', 5.7, 0, 0, W_); s.put('gcab', 5.7, 0, 2, W_); s.put('gclock', -6.0, 0, 3, E_); s.put('gcommode', -5.95, 0, 0.5, E_); s.put('candelabra', -5.95, 1.21, 0.5, E_)
    for (x, z, nm) in ((0.2, -6, 'art12'), (4.3, -6, 'art14'), (6, -3.5, 'art13'), (-3, 6, 'art3'), (-6, -0.8, 'art16')):
        with s.at_wall(x, z): s.pic(nm, 0, 2.5, 1.5, light=1.2)
    with s.at_wall(-6, -4): s.drapes(0, 3, H, '#3a0a10', 'velvet', 1.0)
    with s.at_wall(6, 4.6): s.banner('art15', 0, 3.7, 2.2, 2.6, 0.06)
    s.chandelier('chand', 1, -0.5, H, 2400, 5, 0.2, sc=1.3)
    for (x, z) in ((-6, 1.8), (3, 6), (2.3, -6), (6, -1.8)):
        with s.at_wall(x, z): s.sconce(0, 2.3, '#ff9050', 2.5)
    s.key((1.5, 3.8, 0.5), (2.5, 1.2, -2.2), '#ffc090', 5, 40)
    with s.at_wall(6, -3.5): s.lancet(-1.8, 1.4, 0.9, 1.4, e=0.8, i=1.5, c='#a060c0')
    s.put('candelabra', 0.9, 0.83, -5.9); s.put('brazier', -1.6, 0, -5.6, 0, 0.8); s.fire(-1.6, 0.85, -5.6, 0.5); s.lamp(-1.6, 1.4, -5.2, 1900, 2.5, r=6)
    s.walldoor(0, 6, w=1.8, h=2.8, double=True, mat=Mat('walnut'), frame=wd)
    s.put('urn', 5.6, 0, -5.6, -0.8); s.put('chest', -5.6, 0, 5.5, 2.4); s.put('gchair', 4.5, 0, 5.6, PI); s.scatter(['bookstack', 'bottle0', 'papers'], -1, 3, 4, 5, 5, lod=1)
    s.roomprobe()
    s.cams(((-1.5, 1.8, 5.5), (1.5, 1.2, -3)), ((1, 1.7, 1), (-4, 1, -3.5)))


@world('hangar')
def hangar(s):
    R = s.R; H = 14; s.sound('hangar', 'tense'); s.hall(4, 0.8); s.volcell = 2
    s.mood('tech', env='hall', wear=0.9, grime=0.5, fog=('#10141a', 0.012, 0.8), vol=dict(d=0.016, far=50), rim=['#ffb060', 0.16], refl=0, reflK=0.35)
    s.shell(Mat('polish', '#6a6c70', r=0.35), Mat('corr', '#5a5e66'), Mat('hull2', '#3a3c40'), h=H, pad=1.5, wains=(Mat('concrete', '#6a6c70'), 3), trimc=iron())
    gm = enamel('#7a6430')
    for z in range(-15, 13, 6):
        s.truss((-13.5, 11.5, z), (13.5, 11.5, z), 1.2, gm, 0.06)
        for x in (-13, 13): s.ibeam((x, 0, z), (x, H, z), 0.7, gm)
    for x in (-8, 0, 8): s.ibeam((x, 12.4, -17.5), (x, 12.4, 13.5), 0.5, gm)
    s.ibeam((-13, 9.5, -3), (13, 9.5, -3), 0.8, enamel('#c8a020')); s.cb(enamel('#c8a020'), -2, 8.6, -3, 1.5, 0.6, 1.2, 0.05); s.rod(iron(), (-2, 8.6, -3), (-2, 6.5, -3), 0.03); s.cb(iron(), -2, 6.2, -3, 0.4, 0.4, 0.3, 0.05)
    for i, b in enumerate(s.L['blocks']):
        x, z, r = b
        s.add(paint('#c8a020', 0.6), disc(r + 0.8, 48, r + 0.6), T(x, 0.01, z))
        s.put(['tug', 'lifeboat', 'lifeboat2'][i], x, 0, z, [0.5, 2.0, 4.0][i], [0.8, 0.85, 0.85][i])
        c = '#ffb060' if i == 1 else '#c0d8ff'; p = (x + 3, 10.8, z + 3)
        s.cb(iron(), p[0], 10.8, p[2], 1.6, 0.3, 1.6, 0.03); s.ceil(lampglow(c, 8), p[0] - 0.7, p[2] - 0.7, p[0] + 0.7, p[2] + 0.7, 10.79)
        s.key((p[0], 10.6, p[2]), (x, 0, z), c, 90, 60, vol=1.2); s.shaft(p, c, 4, 11.5, 0.07, to=(x, 0, z), top=0.6)
        s.put('toolcart', x + r * 0.95, 0, z, i); s.steam(x - 1, 1, z + 1); s.put('scaffold', x - r * 0.8, 0, z - 1, i)
        s.floorcables((x, 0, z), (x + 4, 0, z + 4), 3, 0.025); s.fdecal('oil', x + 1, z + 2, 3, ry=i)
    s.put('worklight', -3, 0, -10, -2.2); s.put('worklight', 10, 0, 0, -1.0); s.put('welder', 3.5, 0, 6, 1); s.put('generator', -11, 0, -3, 1)
    for _ in range(16):
        sx = R.choice([-1, 1]); s.put(R.choice(['module', 'barrel', 'barrel2', 'cargo4', 'canister', 'cargo', 'pallet']), sx * 12.6, 0, R.uniform(-15, 12), R.uniform(0, 6), 1.1)
    s.stack('cargo4', -11.5, -15, 2); s.stack('module', 11, 11, 2, 0.4); s.put('cont3', -6, 0, 12, E_)
    y = enamel('#c8a020')
    for sx in (-0.3, 0.3): s.rod(y, (sx, 0, -16.5), (sx, H, -16.5), 0.04)
    for yy in np.arange(0.3, H, 0.35): s.rod(y, (-0.3, yy, -16.5), (0.3, yy, -16.5), 0.02, 4)
    for yy in range(3, 14): s.add(y, torus(0.45, 0.02, 12, 4, -PI / 2, PI / 2), T(0, yy, -16.5))
    with s.side('n'):
        s.sign('BAY 3', 0, 7.5, 1.6, fg='#111111', bg='#c8a020', e=0.6, f='stencil'); s.box(lampglow('#40ff80', 5), -0.6, 3.4, 0, 0.6, 3.6, 0.1, 0); s.lamp(0, 3, 2, '#40ff80', 4, r=8)
        for sx in (-1, 1):
            s.box(Mat('hull', '#6a7078'), sx * 7 - 4, 0, 0, sx * 7 + 4, 9, 0.3, 0.05, skip='z'); s.box(M('hazard'), sx * 7 - 4, 0, 0.3, sx * 7 + 4, 0.6, 0.32, 0)
            for j in range(1, 6): s.box(iron(), sx * 7 - 4, j * 1.5, 0.3, sx * 7 + 4, j * 1.5 + 0.1, 0.4, 0)
    for d in 'ew':
        with s.side(d):
            s.pipes((-14, 4, 0.3), (14, 4, 0.3), 4, 0.12, side=(0, 1, 0)); s.box(Mat('grate', '#707070'), -14, 6, 0, 14, 6.1, 1.5, 0); s.railing(y, [(-14, 1.5), (14, 1.5)], 1.0, 6.1, 3)
            for x in (-9, 0, 9): s.sconce(x, 8, '#ffb060', 8, 'bulk')
    for z in range(-14, 12, 3): s.box(paint('#c8a020', 0.7), -0.08, 0, z, 0.08, 0.005, z + 1.5, 0)
    s.lamp(-9, 4, 8, '#8090c0', 6, r=12); s.fill(0, 6, 0, '#8090a0', 12, 25); s.xk = 0.8
    for (x, z) in ((-11.5, 5), (11.5, -6), (-4, -15.5), (4, -15.8), (11.5, 8)): s.crates(x, z, 4, ('cargo', 'cargo2', 'cargo3', 'barrel', 'canister'))
    for (x, z) in ((-12.5, -9), (12.5, 1), (-12.5, 1)): s.put('rack2', x, 0, z, E_ if x < 0 else W_); s.stack('cargo2', x * 0.9, z + 2, 3)
    for z in (-12, 0, 9): s.cables((-13, 9, z), (13, 9, z + 2), 2, 1.5, 0.04)
    s.grime(16, a=0.6, floor=('oil', 'stain', 'crack0', 'dirt'), fn=16)
    s.spare('braun', -5, 0.3, 4, 'drone')
    s.probe(0, 3, -2, (-13.5, 0, -17.5, 13.5, H, 13.5))
    s.cams(((-10, 3, 10), (2, 3, -8)), ((2, 1.8, 2), (-7, 2, -6)))


@world('cave')
def cave(s):
    R = s.R; s.sound('cave', 'dread'); s.h = 4; s.hall(6, 0.4)
    villa(s, env='night', fog=('#05060a', 0.025, 0.8), rim=['#80a0ff', 0.18], vol=dict(d=0.012), grime=0.1, grade=dict(sat=0.8)); s.xk = 0.55
    s.floor(Mat('sand', '#3a3430', mode='std'), -5, -58, 5, 12)
    a, z = np.meshgrid(np.linspace(PI + 0.3, -0.3, 29), np.linspace(12, -58, 141))
    D = np.stack([np.cos(a) * 3.4, np.sin(a) * 4.2, z], -1)
    k = 1 + (fbm(D * (0.35, 0.35, 0.2), 4, 3) - 0.45) * 0.6 + (fbm(D * 1.5, 2, 8) - 0.5) * 0.12
    P = np.stack([D[..., 0] * k, D[..., 1] * k, z], -1)
    s.add(Mat('rock', '#6a605a'), grid(P, flip=True), lit='lm')
    s.wallq(Mat('rock', '#6a605a'), 6, 11.5, -6, 11.5, -1, 7)
    s.wallq(lampglow('#20c0d0', 2.0), -6, -57, 6, -57, -1, 7); s.wash((0, 2, -55), 5, 4, (0, 0, 1), '#20c0d0', 14, vol=1.0)
    for m in ('h1', 'h2', 'h3', 'h4', 'h5'):
        x, z, _ = s.mk(m); zz = z - (0.8 if m == 'h3' else 0)
        s.put('holoemitter', x, 0, zz); s.lamp(x, 1.5, z, '#ff9050' if m == 'h5' else '#ff90b8', 1.0, r=6)
    s.holo('ruins', (-2, 0, -32), '#ff8040', 1.0, 1.0, freq=80)
    s.holo('horror', (2.2, 1.5, -20), '#c040ff', 0.5, 1.2, spin=1.0, pulse=0.07)
    for z in range(4, -50, -8):
        s.lamp(0, 3, z, '#7080b0', 2.0, r=9, key=False); sx = 2.6 if z % 16 else -2.6
        s.cb(glow('#8090ff', 3), sx, 0.02, z, 0.1, 0.05, 0.4, 0)
    for i in range(6): s.box(steel('#808080', 0.4), 2.75, 1 + (i % 2) * 0.5, 1 + (i >> 1) * 0.6, 2.8, 1.4 + (i % 2) * 0.5, 1.5 + (i >> 1) * 0.6, 0.01)
    for _ in range(30): s.put(R.choice(['crag', 'crag2', 'crag3']), R.choice([-1, 1]) * R.uniform(2.9, 3.3), -0.1, R.uniform(-52, 9), R.uniform(0, 6), R.uniform(0.3, 0.7), tint='#807870')
    top = P[:, 10:19].reshape(-1, 3); s.stalactites(Mat('rock', '#6a605a'), [top[R.randrange(len(top))] for _ in range(70)], (0.3, 0.9), 0.25)
    s.probe(0, 1.6, -10, (-3.4, 0, -30, 3.4, 4.2, 12)); s.probe(0, 1.6, -40, (-3.4, 0, -57, 3.4, 4.2, -30))
    s.cams(((0.5, 1.7, 4), (0, 1.5, -20)), ((0.5, 1.6, -27), (-1.5, 1, -33)))


@world('pool', share={'dark': ''})
def pool(s):
    R = s.R; dark = s.v == 'dark'; K = 0.45 if dark else 1.0; s.sound('pool', 'dread' if dark else 'stray'); s.h = 9
    s.hall(5, 0.6); s.vol = (-17, 0, -21, 17, 8, 15); s.volcell = 2
    s.mood('tech', env='night', fog=('#040a0e', 0.015, 0.8), refl=-0.15, reflK=0.6, rim=['#60d8e8', 0.2], skinGrey=0.55, vol=dict(d=0.006, far=50), emit=0.6 if dark else 1.0, grime=0.3,
           grade=dict(bloom=0.1, contrast=1.08, vig=0.5))
    s.xk = 0.4 if dark else 0.6
    P = (-3, -8, 3, 2)
    s.floorcut(Mat('flag', '#8a9098', r=0.55), -26, -31, 26, 25, [P])
    s.basin(*P, depth=1.6, bed=caustic(Mat('pooltile', '#30c8d8', e=0.3), 0.9, 0.3), rim=Mat('travertine', '#c8c8c0'), c='#10a0b8', clear=0.7, wave=0.2, scale=1.5, e=0.06, lip=0.3, up=0.08, level=-0.15)
    for z in (-6, -3, 0):
        for sx in (-1, 1): s.panel(lampglow('#60f0ff', 3), sx * 2.98, -0.9, z, 0.22, 0.22, -sx * PI / 2)
    s.wash((0, 0.1, -3), 5, 9, (0, 1, 0), '#30d8f0', 50 * K, vol=0.3)
    s.lamp(0, 1.5, -3, '#30d8f0', 18 * K, r=24, rad=2.0, vol=0.1)
    rk = caustic(Mat('rock', '#8a8c90', sc=1.5), 0.6, 0.12)
    dome = s.cavern(rk, 0, -3, 25, 27, 14, 96, 24, 0.14, 4)
    st = caustic(Mat('ashlar', '#a0a0a8'), 0.5, 0.15)
    for b in s.L['blocks'][1:]:
        h = 2.6 + R.uniform(0, 2.5); cx, cz, w, d = centre(b)
        s.box(st, b[0], 0, b[1], b[2], h, b[3], 0, skip='y')
        s.box(st, b[0] - 0.08, h, b[1] - 0.08, b[2] + 0.08, h + 0.2, b[3] + 0.08, 0.03)
        # broken top
        if w > d: s.box(st, b[0] + w * 0.2, h + 0.2, b[1], b[0] + w * 0.55, h + 0.9, b[3], 0, skip='y')
        else: s.box(st, b[0], h + 0.2, b[1] + d * 0.3, b[2], h + 0.8, b[1] + d * 0.7, 0, skip='y')
    for i in range(30):
        a = i / 30 * TAU + R.uniform(0, 0.1)
        if abs(math.cos(a)) < 0.15 and math.sin(a) > 0: continue
        s.put(R.choice(['crag', 'crag2', 'crag3']), math.cos(a) * 21.5, -0.5, -3 + math.sin(a) * 23.5, a, R.uniform(1.8, 4), tint='#a0a4a8')
    for i in range(8):
        a = i / 8 * TAU + 0.4; x, z = math.cos(a) * 18.5, -3 + math.sin(a) * 20
        s.column(Mat('ashlar', '#a0a0a8'), x, z, 0.6, R.uniform(4, 9), kind='classic', n=16)
        s.key((x * 0.9, 0.3, -3 + (z + 3) * 0.9), (x * 1.2, 8, -3 + (z + 3) * 1.2), '#2a80b0', 14 * K, 70, key=False)
    top = dome[9:23].reshape(-1, 3); s.stalactites(rk, [top[R.randrange(len(top))] for _ in range(90)], (1.2, 4.0), 0.2)
    s.stalactites(rk, [(math.cos(a) * 19.5, 0, -3 + math.sin(a) * 21) for a in (R.uniform(0, TAU) for _ in range(30)) if not (abs(math.cos(a)) < 0.3 and math.sin(a) > 0)], (1.0, 3.0), 0.3, up=True)
    # stairs
    s.stairs(Mat('ashlar', '#a0a0a8'), 0, 14.5, PI, 4, 16, 0.25, 0.4)
    for sx in (-1, 1): s.box(Mat('ashlar', '#a0a0a8'), sx * 2, 0, 14.5, sx * 2.5, 5, 22, 0)
    s.box(lampglow('#ffc080', 1.0), -2, 4, 21, 2, 7, 21.1, 0); s.lamp(0, 5.5, 19, '#ffc080', 6 * K)
    s.put('diveboard', 0, 0, -9.6); s.lift(-0.5, -10, 0.5, -7, 3.05)
    for m in ('chair', 'chair2', 'chair3'):
        x, z, ry = s.mk(m); s.chair(x, z, ry, 'poolchair', tint='#9a9890')
    s.rtab(6.4, -6, 0.45, 0.75, Mat('marble', mode='std'), chrome(r=0.25))
    for i in range(3): s.put('wineglass', 6.4 + math.cos(i * 2) * 0.2, 0.75, -6 + math.sin(i * 2) * 0.2)
    s.put('bottle0', 6.4, 0.75, -6); s.put('parasol', 7.0, 0, -6.8, 0, tint='#909090')
    s.put('futon', -8, 0, 8, E_, tint='#a0a0b0'); s.lift(-9.2, 6.8, -6.8, 9.2, 0.2)
    s.put('lounger', -5.5, 0, 0, E_); s.put('lounger', -5.5, 0, -1.5, E_)
    for (x, z) in ((-6.5, -11), (6.5, -11), (-10, 4.8), (10, 2.8)): s.put('potpalm', x, 0, z, x, 1.5)
    if not dark: s.lamp(5, 3, -3, '#ffd8b0', 4, r=8); s.lamp(-8, 3, 8, '#ffd8b0', 3, r=7)
    s.lamp(0, 4, 9, '#60a0c0', 4 * K, r=10, key=False)
    s.spare('bathchair', 4.6, 0, 5.8)
    s.probe(0, 2, -3, (-22, 0, -27, 22, 12, 21))
    s.cams(((6, 2.6, 11), (-1, 0.5, -5)), ((-8, 2, -8), (4, 1, -2)))


@world('stacks')
def stacks(s):
    R = s.R; H = 4.5; s.sound('villa', 'stray'); s.density = 8
    villa(s, rim=['#a0c0ff', 0.14], vol=dict(d=0.005)); s.xk = 0.85
    wd = Mat('dwood')
    s.shell(Mat('parquet', '#b09880'), Mat('dpanels'), Mat('coffer', '#5a4030'), h=H, pad=0.6, skirt='skirt2', crown='crown2', trimc=wd)
    for b in s.L['blocks']:
        cx, cz, w, d = centre(b); n = round(d / 1.26); L_ = d / n
        for sx in (-1, 1):
            for j in range(n): s.put('stackbay', cx + sx * 0.17, 0, b[1] + (j + 0.5) * L_, sx * PI / 2, (L_ / 1.26, 1, 1))
        for z in (b[1], b[3]): s.cb(wd, cx, 0, z, 0.75, 3.5, 0.08, 0.01); s.cb(brass(), cx, 2.2, z, 0.4, 0.25, 0.1, 0)
    for d in 'ew':
        with s.side(d): s.bookwall(-8.5, 8.5, 4.0, 0.35, wd, 0.3)
    with s.side('n'):
        s.bookwall(-7.4, -2.2, 4.0, 0.35, wd, 0.3); s.bookwall(2.2, 7.4, 4.0, 0.35, wd, 0.3); s.lancet(0, 2.3, 1.4, 0.9, e=1.0, i=3, c='#8090ff')
    with s.side('s'):
        s.bookwall(-7.4, -1.6, 4.0, 0.35, wd); s.bookwall(1.6, 7.4, 4.0, 0.35, wd); s.door(0, 1.8, 2.8, Mat('walnut'), wd, double=True)
    s.put('libladder', -7.0, 0, 1.5, E_); s.put('libladder', 4.45, 0, -3, W_, 0.95)
    for x in (-3.4, 0, 3.4):
        for z in (-3, 3): s.pendant(x, 3.3, z, H, 2700, 7, 0.25, enamel('#1e4a30'), cone=140); s.fill(x, 2.2, z, 2800, 1.5, 5)
    s.put('execdesk', 0, 0, -8.95); s.put('banklamp', -0.7, 0.79, -9.1, 0.4)
    with s.at(0, 0.79, -9.15):
        s.cb(Mat('walnut'), 0, 0, -0.1, 0.3, 0.15, 0.2, 0.01); s.callscreen(0, 0.42, 0.8, 0.55, -0.1, 'data4', '#60c0ff', 3, body=Mat('walnut'))
    s.rig(0.55, 0.79, -8.7, -0.2, False)
    s.rug('rug2', 0, 3, 2.6, 4)
    s.put('orb', 3.4, 0, 1.0); s.put('clubchair', -3.6, 0, 5.5, 2.6); s.put('clubchair', 3.6, 0, 5.8, -2.6); s.put('orb', -6.2, 0, -7.5)
    s.scatter(['bookstack', 'bookstack', 'papers'], -6.5, -7.5, 6.5, 7, 14, lod=1)
    s.spare('braun', 0, 0.3, 0, 'drone')
    s.roomprobe()
    s.cams(((1, 1.8, 7), (0, 1.5, -8)), ((-3.4, 1.7, 3), (-4.5, 1.5, -4)))


@world('core')
def core(s):
    R = s.R; H = 5; s.sound('core', 'dread'); s.density = 14; s['floatY'] = 0.5
    villa(s, env='studio', rim=['#a0d0ff', 0.2], fog=('#08080c', 0.005, 0.5), vol=dict(d=0.012), grime=0.1)
    wd = Mat('dwood'); br = brass('#b08a48')
    s.shell(Mat('dpanels', '#c0a090'), Mat('dpanels'), Mat('coffer', '#5a4030'), h=H, pad=0.4, skirt='skirt2', crown='crown2', trimc=wd)
    s.floor(Mat('chiprug', sc=1.0), -3.8, -3.8, 3.8, 3.8, 0.012)
    for (a, b, c, d) in ((-3.8, -3.8, 3.8, -3.7), (-3.8, 3.7, 3.8, 3.8), (-3.8, -3.8, -3.7, 3.8), (3.7, -3.8, 3.8, 3.8)): s.floor(br, a, b, c, d, 0.016)
    for w in s.walls:
        with w:
            for x in np.arange(-3, 3.1, 1.5): s.box(br, x - 0.03, 0, 0, x + 0.03, H, 0.04, 0.005)
            for x in np.arange(-2.25, 2.3, 1.5):
                s.raised(wd, x - 0.7, x + 0.7, 0.3, 1.4, 1, tmat=br); s.panel(art.M('gothic'), x, 2.8, 0.01, 1.3, 2.4); s.rectframe(br, x, 2.8, 1.3, 2.4, 0.04, 0.04)
            s.handrail(br, (-3, 1.6, 0), (3, 1.6, 0), (0, 0, 0.1), 0.02)
            s.led((-3.8, 0.25, 0.05), (3.8, 0.25, 0.05), '#ffb070', 2, 0.02, i=1.2, d=(0, 1, 0.3), key=False)
    s.cyl(Mat('bmarble', mode='std'), 0, 0, 0, 0.8, 0.1, 40, bev=0.02)
    s.put('pedestal', 0, 0.1, 0); s.put('head', 0, 1.6, 0, 0, 1.3, tag='@head', dyn=True)
    s.lamp(0, 1.0, 1.0, '#c0e0ff', 1.5, r=7); s.key((0.8, 4.5, 1.8), (0, 2.0, 0), '#ffe0c0', 4, 35, vol=0.8); s.key((-1.5, 4, -1.5), (0, 2.0, 0), '#ff6080', 3, 40); s.key((1.8, 3.5, -1.2), (0, 2.0, 0), '#80b0ff', 3, 40)
    s.torus(lampglow('#c0e0ff', 4), 0, H - 0.05, 0, 1.5, 0.03, 48, 6); s.add(lampglow('#c0e0ff', 3), disc(0.6, 32).flip(), T(0, H - 0.02, 0))
    s.wash((0, H - 0.2, 0), 2.5, 2.5, (0, -1, 0), '#c0e0ff', 4); s.shaft((0, H, 0), '#c0e0ff', 1.4, H, 0.06, top=0.5)
    s.weather('motes', 300, '#c0e0ff', 8)
    s.roomprobe()
    s.cams(((1.8, 2.2, 3.3), (0, 1.9, 0)), ((0.5, 2.2, 1.3), (0, 2.1, 0)))


# ------------------------------------------------------------------ the beach
def shore(z): return -15 + np.sin(z * 0.05) * 1.5
def dune(x, z):
    d = x - shore(z); h = np.where(d < 0, d * 0.08, np.minimum(d, 30) * 0.035)
    e = np.clip((x - 30) / 8, 0, 1)
    h = h + np.minimum(np.maximum(x - 30, 0), 40) * 0.12 + (np.sin(z * 0.1 + x * 0.2) * 1.0 + (noise2(x * 0.06, z * 0.04, 2) - 0.4) * 7) * e
    return h + np.sin(x * 0.3 + z * 0.2) * 0.04 + (noise2(x * 0.15, z * 0.15, 7) - 0.5) * 0.15 * np.clip(d / 10, 0, 1)


@world('beach', share={'day': 'dusk', 'dawn': 'dusk'})
def beach(s):
    R = s.R; v = s.v or 'dusk'; s.sound('surf', 'beach'); s['open'] = True
    s.outdoor(3, (-16, -0.5, -152, 32, 6, 22), 1.0, 3.0)
    P = {'dusk': dict(sky='dusk', i=0.8, sun=(-1, 0.3, -0.5), sc='#c0a0a8', si=1.0, fog='#6a6874', env='dusk', xk=0.8, glow=1.0),
         'day': dict(sky='heavy', i=1.2, sun=(-0.5, 0.8, 0.3), sc='#e0e4e8', si=1.5, fog='#a8acb0', env='overcast', xk=1.1, glow=0.5),
         'dawn': dict(sky='dawn', i=1.0, sun=(-1, 0.3, -0.6), sc='#ffc0a0', si=2.0, fog='#a8a0a4', env='dawn', xk=0.95, glow=0.8)}[v]
    s.hdri(P['sky'], P['i'], face=P['sun'], sun=False, sat=0.4, showk=0.7); s.sun(P['sun'], P['sc'], P['si'], 0.05); s.xk = P['xk']
    s.mood('day', env=P['env'], refl=0, reflK=0.8, rim=[P['sc'], 0.14], grime=0.3, wear=0.8, wind=1.6, skyFog=0.9, vol=dict(d=0.004, far=100),
           grade=dict(sat=0.6, bloom=0.06, contrast=1.05, vig=0.4, grain=0.035))
    s.fog(P['fog'], 0.003, 0.8)
    sand = Mat('sand', '#8c8c90')
    col = lambda x, y, z: np.repeat((0.6 + 0.4 * np.clip((x - shore(z) - 1) / 5, 0, 1) + (noise2(x * 0.05, z * 0.05, 4) - 0.5) * 0.3)[:, None], 3, 1)
    s.terrain(sand, -40, -180, 60, 50, dune, 100, 230, col)
    with s.mode(lmk=0.1):
        for (a, b, c, d) in ((-40, -700, 60, -180), (-40, 50, 60, 300), (60, -700, 300, 300)): s.terrain(sand, a, b, c, d, lambda x, z: dune(x, z) - 0.05, 20, 60, col, lmk=0.08)
    s.groundmap(lambda x, z: np.maximum(-0.1, dune(x, z)), -16, -152, 32, 22, 1.0)
    s.sea(-1200, -1200, -8, 900, 0, '#1a2026', 0.5, 0.6, 0.12)
    line = []
    for z in np.arange(60, -230, -2.0):
        x = float(shore(z)); line.append([round(x, 2), float(z)] + [round(float(dune(np.array(x + o), np.array(z))), 2) for o in (-9, -4, 0, 1.6, 3.2)])
    s.fx('surf', line=line, c=P['fog'], i=1.3)
    H_ = lambda x, z: float(dune(np.array(float(x)), np.array(float(z))))
    # bunker
    by = H_(19, -92); cc = Mat('boardform', '#7a7a78'); cd = Mat('concrete', '#666664')
    with s.at(19, by, -92, W_):
        s.box(cc, -4, -1, -3, 4, 2.8, 2.4, 0.05, skip='y')
        s.wallface(cc, -4, 4, -1, 2.8, [(0, -1, 1.7, 3.15), (2.25, 1.6, 1.5, 0.3)], 0.6, z=3.0)
        for sx in (-1, 1): s.box(cc, sx * 4, -1, 2.4, sx * 3.95, 2.8, 3.0, 0)
        s.box(cd, -4.4, 2.8, -3.4, 4.4, 3.3, 3.4, 0.06)
        s.box(cd, -1.2, 2.15, 3.0, 1.2, 2.45, 3.5, 0.03)
        for sx in (-1, 1): s.box(cd, sx * 4.2, -1, 2.8, sx * 3.5, 2.8, 3.3, 0.04)
        s.quad(Mat('plain', '#ff7020', e=2.5, mode='emit', z=1.0), (-0.85, -1, 2.42), (1.7, 0, 0), (0, 3.15, 0)); s.quad(lampglow('#ff8030', 3), (1.5, 1.6, 2.42), (1.5, 0, 0), (0, 0.3, 0))
        s.add(art.M('halo', '#ffb060', e=3, mode='add', z=1.0), quad((-1.2, -0.6, 2.45), (2.4, 0, 0), (0, 2.4, 0), uv=(0, 0, 1, 1)))
        with s.at(-0.85, -0.2, 3.0, -1.9): s.box(Mat('rust2'), 0, 0, -0.04, 1.6, 2.3, 0.04, 0.01)
        s.wash((0, 1.2, 3.6), 1.6, 2, (0, -0.2, 1), '#ff8030', 10 * P['glow'], vol=1.0); s.halo((0, 1.2, 3.6), '#ff8030', 5, 0.5 * P['glow'])
        s.cyl(Mat('rust'), 2, 3.3, -1, 0.12, 1.6, 10); s.steam(2, 5.0, -1)
        with s.at(-2, 3.3, 1.5, 0.3, rz=0.12): s.box(cd, -1.2, 0, -1, 1.2, 0.5, 1, 0.04)
        for _ in range(9):
            x, z = R.uniform(-3.5, 3.5), R.uniform(-2, 3); s.tube(Mat('rust'), [(x, 3.2, z), (x + 0.1, 3.7, z), (x + R.uniform(-0.4, 0.4), 3.8 + R.random() * 0.6, z + R.uniform(-0.4, 0.4))], 0.02, 4)
        for _ in range(4): s.decal(R.choice(['leak', 'leak2', 'drip']), R.uniform(-3, 3), 2.0, 2, 1.5, z=3.0, a=0.8)
        for (x, z, r) in ((0, -3.5, 6), (5, -1.5, 4), (-5, -2, 4)): s.add(sand, sphere(r, 20, 10, 0.45, t0=0), T(x, -0.3, z))
    rk = Mat('rock', '#5a5a5e')
    for _ in range(14): x, z = R.uniform(22, 36), R.uniform(-136, -122); s.put(R.choice(['crag', 'crag2', 'crag3']), x, H_(x, z) - 0.5, z, R.uniform(0, 6), R.uniform(1.2, 4), tint='#909098')
    for _ in range(22):
        x, z = R.uniform(-6, 28), R.uniform(-150, 20)
        if s.clear_of_marks(x, z, 4) and not (13 < x < 24 and -98 < z < -86): s.put(R.choice(['drift', 'drift', 'drift2']), x, H_(x, z) - 0.05, z, R.uniform(0, 6), R.uniform(0.6, 1.3), tint='#a0a0a0')
    for _ in range(25):
        x, z = R.uniform(-8, 28), R.uniform(-150, 20); s.put('crag2', x, H_(x, z) - 0.05, z, R.uniform(0, 6), R.uniform(0.1, 0.3), lod=1, lit='p')
    s.grass(29, -170, 55, 40, 420, ('dunepatch', 'dunegrass'), (0.8, 1.5), f=H_, lod=0)
    s.grass(18, -160, 29, 25, 60, ('dunegrass',), (0.6, 1.1), f=H_, ok=lambda x, z: not (-98 < z < -86 and x < 24))
    for (x, z, r) in ((-55, -250, 10), (-70, -262, 6), (-70, -30, 5), (-110, -320, 16), (-48, 30, 4), (-24, -150, 2.2), (-27, -154, 1.4), (-22, -10, 1.6)):
        s.rock(x, z, r, -r * 0.3, Mat('rock', '#5a5a5e', sc=max(1, r / 3)), 1.3, 0.8, 28)
    wd = Mat('bark', '#6a645e')
    for z0 in (-45, -160):
        for i in range(16):
            x = -13 - i * 1.1; h = R.uniform(0.5, 1.4)
            if R.random() < 0.2: continue
            s.rod(wd, (x, -1.5, z0), (x + R.uniform(-0.15, 0.15), h * (1 - i / 30), z0 + R.uniform(-0.15, 0.15)), 0.14, 7, 0.11)
    # the far city, or ruin
    for i in range(60):
        z = R.uniform(-900, -650); x = R.uniform(-60, 360) + (-z - 650) * 0.3; k = (0.5 + math.exp(-(((x - 140) / 140) ** 2))) * R.uniform(0.6, 1.2)
        s.put(R.choice(['ruin', 'ruin2', 'ruin3']), x, -5, z, R.uniform(0, 3), k, rx=R.uniform(-0.06, 0.06), rz=R.uniform(-0.08, 0.08), nocast=True)
        if R.random() < 0.25:
            for _ in range(3): s.cb(glow('#ffb070', 4, z=1.0), x + R.uniform(-4, 4), R.uniform(8, 30) * k, z + 12 * k, 1.6, 2, 0.5, 0)
    s.terrain(Mat('rock', '#505054', sc=6), -150, -1100, 800, -600, lambda x, z: np.clip((-z - 610) / 40, 0, 1) * np.clip((x + 130) / 100, 0, 1) * (8 + noise2(x * 0.01, z * 0.01) * 20) - 4, 50, 12, lmk=0.05)
    for i in range(9):
        cz = -10 - (i // 3) * 55; s.put('gull', -15, 12 + (i % 3) * 3, cz, 0, 1.4, anim=dict(orbit=[-12, cz, 14 + i * 2, 0.25], ph=i * 1.1, bob=1.0, bank=0.3), nocast=True, lit='p')
    s.probe(0, 2, -60); s.probe(10, 2.5, -92)
    s.cams(((4, 2.6, -60), (-6, 2, -110)), ((6, 2.2, -84), (17, 2.2, -92)), ((2, 2, -20), (-30, 1, -40)))


@world('bunker')
def bunker(s):
    R = s.R; H = 2.6; s.sound('fire', 'beach'); s.density = 14; s.cell = 0.2
    villa(s, env='overcast', rim=['#ff9040', 0.2], fog=('#100a06', 0.015, 0.6), vol=dict(d=0.012), grime=0.6, wear=0.9, grade=dict(bloom=0.1, sat=0.85, contrast=1.08, vig=0.5)); s.xk = 0.7
    holes = lambda w: [(0.25, 1.6, 2.5, 0.3)] if w.faces(E_) and w.x < 0 else [(0, 0, 1.3, 2.05)] if w.faces(N_) and w.z > 3 else []
    s.shell(Mat('cfloor', '#6a6864'), Mat('boardform', '#8a8a86'), Mat('concrete', '#5a5a58'), h=H, holes=holes, depth=0.6)
    s.put('woodstove', 0, 0, -3.3); s.fire(0, 0.32, -3.25, 0.6); s.lamp(0, 0.7, -2.6, '#ff9040', 5, r=9, rad=0.2, vol=0.5)
    s.put('driftpile', 1.5, 0, -3.4, 0.1); s.put('kettle', 0.25, 0.93, -3.15, 1)
    with s.at_wall(0, -3.5): s.decal('scorch', 0, 1.6, 2.2, 2.2, a=0.8)
    s.put('blanketnest', -2.75, 0, -1.6); s.seat(-2.2, -1.5, -0.34)
    for i in range(3):
        for j in range(3):
            for q in range(2):
                if j == 2 and R.random() < 0.4: continue
                s.put('ration', 2.35 + q * 0.55, j * 0.3, 1.9 + i * 0.42, W_ + R.uniform(-0.08, 0.08))
    for z in np.arange(-1.4, 2.6, 0.6):
        for j in range(R.randint(2, 5)): s.put('ration', 7.95, j * 0.3, z, W_ + R.uniform(-0.1, 0.1))
    with s.at_wall(5.5, -1.5): s.shelving(-1.2, 1.2, 2.0, 0.4, 4, steel('#6a6a66'), ['tin', 'can', 'ration', 'jar', 'ammobox', 'tin'], gap=(0.02, 0.15))
    s.put('mjerry', 5, 0, 2.5, 1, 1.2); s.put('canister', 6.5, 0, 2.4, 0, 0.7); s.put('bucket', 4.3, 0, 2.5)
    s.put('lantern', 5.5, 1.0, -1.5, 0, 1.2); s.lamp(6, 1.9, 0.5, '#ffb070', 2.5, r=6)
    # slit and door
    with s.at(-3.8, 0, 0, E_):
        s.quad(lampglow('#8090b0', 1.2), (-1.0, 1.6, -0.6), (2.5, 0, 0), (0, 0.3, 0)); s.wash((0.25, 1.75, 0.2), 2.5, 0.3, (0, -0.3, 1), '#8090c0', 5, vol=1.0)
        with s.group('day'): s.quad(lampglow('#e0e8f0', 4), (-1.0, 1.6, -0.58), (2.5, 0, 0), (0, 0.3, 0))
    with s.at(0, 0, 3.8, N_):
        s.quad(lampglow('#60708a', 0.8), (-0.65, 0, -0.6), (1.3, 0, 0), (0, 2.05, 0)); s.floor(Mat('sand', '#707070', mode='std'), -0.65, -0.6, 0.65, 0)
        with s.group('day'): s.quad(lampglow('#e0e8f0', 3), (-0.65, 0, -0.58), (1.3, 0, 0), (0, 2.05, 0))
        with s.at(-0.65, 0, 0, -1.7): s.box(Mat('rust2'), 0, 0, -0.03, 1.25, 2.0, 0.03, 0.01)
        s.lamp(0, 1.2, 0.3, '#7080a0', 1.0, r=5, key=False)
    s.hide('day'); s.spotmark('day', -2.5, 1.8, 0.2); s.spotmark('wall', 3.78, 1.4, -2.6, W_)
    s.beams(Mat('concrete', '#5a5a58'), -3.8, -3.8, 3.8, 3.8, H, 2.5, 0.3, 0.2)
    s.pipes((3.6, 2.3, -3.8), (3.6, 2.3, 3.8), 2, 0.04, [Mat('rust'), steel('#6a6a66')])
    s.put('crate', -3.2, 0, 0.6, 0.3); s.put('tin', -3.2, 0.35, 0.6); s.put('mug', -3.0, 0.35, 0.65)
    s.scatter(['tin', 'can', 'tin'], 0.8, -2.8, 3.4, -1.8, 5); s.put('driftpile', -1.6, 0, -3.4, -0.2, 0.8); s.put('wstool', 1.0, 0, -2.3); s.put('sack', -3.3, 0, 2.8, 0.5, 1.3); s.put('sack', -3.3, 0.2, 2.8, 0.8, 1.3)
    with s.at_wall(3.5, -2.6): s.decal('crack1', 0, 1.4, 2.5, a=0.8); s.put('wstool', 0.3, 0, 0.5)
    s.put('ration', 1.6, 0, 3.3, 0.4); s.put('pot', -0.9, 0, -2.9); s.fdecal('dirt', 0, 3, 2.5); s.fdecal('scorch', 0, -2.8, 1.8)
    for (x, z) in ((-3.5, 3.5), (3.5, -3.5), (1.2, 3.6)): s.rock(x, z, 0.6, -0.25, Mat('sand', '#707070', mode='std'), 0.5)
    s.grime(14, a=0.7, floor=('damp', 'stain', 'crack1'), fn=8)
    s.roomprobe()
    s.cams(((0.9, 1.6, 3.0), (-1, 0.8, -3)), ((-1, 1.6, 0), (7, 1, 0.5)))
