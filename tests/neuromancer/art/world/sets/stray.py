# Villa Straylight and the beach inside the construct.
from tk import *
from straykit import *
from straykit2 import *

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


def stripped(s, H):
    """The unfinished corridors: raw steel, scabrous epoxy and the leavings of a work crew."""
    R = s.R
    s.mood('tech', wear=0.9, grime=0.5, rim=['#ffb060', 0.16], vol=dict(d=0.012, amb=0.5), fog=('#100c08', 0.012, 0.7), grade=dict(sat=0.85, contrast=1.08, shadows=[0.92, 0.98, 1.1])); s.xk = 0.85
    plate = Mat('mplates2', '#b0b4b8', sc=1.2); ep = Mat('plain', '#5a3a1c', 0.25, x=0.4)
    s.shell(Mat('polish', '#5a5a5c', r=0.4), plate, Mat('hull2', '#5a5c60'), h=H, pad=0.6)
    i = 0
    for w in s.longwalls(2):
        with w:
            s.pipes((-w.half, 3.9, 0.15), (w.half, 3.9, 0.15), 3, 0.07, side=(0, 0, 1))
            s.box(iron(), -w.half, 0, 0, w.half, 0.25, 0.08, 0.01, skip='z')
            for x in w.slots(4, 1.5):
                i += 1; s.ibeam((x + 1.9, 0, 0.12), (x + 1.9, H, 0.12), 0.24)
                # seams smeared with epoxy
                ey = R.choice([1.0, 2.0, 3.0]) + R.uniform(-0.05, 0.05); L_ = R.uniform(1.2, 3); x0 = x - 1.6 + R.uniform(0, 3.2 - L_)
                u, v = np.meshgrid(np.linspace(0, 1, 12), [-1, 0, 1]); wd_ = (0.05 + 0.08 * noise2(u * 6 + i, u * 0 + 1, 4)) * np.sin(u * PI) ** 0.5
                s.add(ep, grid(np.stack([x0 + u * L_, ey + v * wd_ + 0.04 * np.sin(u * 7 + i), 0.004 + 0.012 * (1 - np.abs(v))], -1)))
                for _ in range(3):
                    q = x0 + L_ * R.uniform(0.2, 0.8); s.box(ep, q, ey - R.uniform(0.1, 0.35), 0, q + 0.025, ey, 0.008, 0, skip='z')
                if i % 2: s.sconce(x, 3.0, '#ffb050', 4.5, 'bulk')
                elif i % 4 == 0: s.wallpanel('breakers', x, 1.5, 1.2, 1.2); s.put('powerbox', x + 1.2, 1.6, 0, 0, 1.0, lod=2)
                else:
                    s.greebles(x - 1.5, x + 1.5, 0.5, 3, 5, dmax=0.15)
                s.decal(R.choice(['leak', 'ruststain', 'drip']), x + R.uniform(-1, 1), 2.6, 1.6, a=0.6)
    for z in range(10, -80, -4):
        if -29 < z or z < -47: s.ibeam((-2.8, H - 0.15, z), (2.8, H - 0.15, z), 0.3)
    for z in range(9, -80, -6):
        if -48 < z < -28: continue
        s.put('sl_ganglia', -1.3, H - 0.35, z, 0, nocast=True); s.put('sl_ganglia', 1.5, H - 0.4, z, PI, (1.3, 1.5, 1), nocast=True, far=True)
    for z in range(8, -28, -9):
        s.crates(2.4, z - 2, 3, ('mcrate', 'barrel', 'cargo3')); s.cables((-2.6, 4.2, z), (2.6, 4.2, z - 3), 3, 1.0, 0.02, cols=('#c08020', '#151515'))
    s.floorcables((1.5, 0, 10), (1.0, 0, -28), 3, 0.02); s.floorcables((-1.5, 0, -48), (-1.2, 0, -76), 2, 0.02)
    # the core column in the hall, wrapped in scaffolding
    s.cyl(Mat('hull2', '#70747a'), 0, 0, -38, 2, H, 24, caps='')
    for y in (0.5, 2.2, 4.0): s.torus(iron(), 0, y, -38, 2.02, 0.08, 32, 6)
    for k in range(8):
        a = k * TAU / 8; s.rod(steel('#808488'), (math.cos(a) * 2.08, 0, -38 + math.sin(a) * 2.08), (math.cos(a) * 2.08, H, -38 + math.sin(a) * 2.08), 0.06, 6)
    for z in (-43, -38, -33): s.truss((-8.5, H - 0.6, z), (8.5, H - 0.6, z), 0.5, iron(), 0.03)
    s.lamp(0, 3.2, -33.5, '#ffb050', 6); s.lamp(4, 3.2, -42, '#ffb050', 5); s.lamp(-4, 3.2, -40, '#ffb050', 5)
    s.put('worklight', 7.6, 0, -31, -2.2); s.put('scaffold', -8.0, 0, -33, E_); s.put('welder', 7.8, 0, -44, 2); s.put('scaffold', 8.0, 0, -38, W_)
    s.put('rack2', -8.2, 0, -43, E_); s.put('generator', 5, 0, -46.1, 0.3); s.crates(-5, -46, 4, ('cargo', 'cargo2', 'barrel', 'canister')); s.crates(5, -29.6, 3, ('cargo', 'barrel2', 'canister'))
    for (x, z) in ((-2.75, 3), (-2.75, -10), (2.75, -26), (-2.75, -55), (2.75, -74), (-8.55, -38)): s.put('sl_toolcab', x, 0, z, E_ if x < 0 else W_)
    for (x, z, ry) in ((-2.4, -25, 0.6), (2.4, -60, -0.8), (2.4, 9, -2.4)):
        s.put('worklight', x, 0, z, ry); s.key((x * 0.8, 2.4, z), (-x * 0.5, 0.5, z - 4), '#ffe0b0', 5, 60, vol=0.8)
    s.put('scaffold', 8.0, 0, -67, W_); s.put('toolcart', -7.8, 0, -17, E_); s.put('welder', -5, 0, -20, 0.4)
    s.lamp(-5.5, 3.2, -17, '#ffb050', 4); s.lamp(5.5, 3.2, -67, '#80a0ff', 4)
    for z in (-14, -52, -70): s.lamp(0, 3.4, z, '#7090d0', 2.5, r=9, key=False)
    for z in (-52, -64, -76): s.crates(-2.4 if z != -64 else 2.4, z, 3, ('mcrate', 'barrel', 'cargo3'))
    s.steam(-2.3, 0.3, -18); s.steam(2.3, 0.3, -58)
    s.grime(14, a=0.5, floor=('oil', 'stain', 'ruststain'), fn=16)


@world('stray', share={'dark': ''})
def stray(s):
    R = s.R; dark, raw = s.v == 'dark', s.v == 'stripped'; H = 4.5
    s.sound('hum' if raw else 'villa', 'stray'); s.hall(5, 0.4); s.volcell = 1.2; s.maxkeys = 64
    wd = Mat('dwood', '#807c78'); br = brass('#a88448', 0.35)
    if raw:
        stripped(s, H)
    else:
        look(s, **({'emit': 0.25, 'rim': ['#8090c0', 0.14], 'fog': ('#05060a', 0.012, 0.7)} if dark else
                   {'fog': ('#0c0a0a', 0.01, 0.7), 'vol': dict(d=0.01, amb=0.5), 'grade': dict(contrast=1.08, shadows=[0.92, 0.97, 1.1], highs=[1.06, 1.0, 0.93])}))
        conc = Mat('sl_vault', '#7c766e')
        s.shell(Mat('dcarpet', '#4a3a34'), conc, conc.k(0.85), h=H, pad=0.7)
        for w in s.longwalls(1.5):
            with w:
                hall = -47 < w.z < -28.5
                if abs(w.z + 80.7) > 0.1: cove(s, conc, -w.half, w.half, H, 1.5 if hall else 1.1, wob=0.15)
        def claim(x, z, w):
            wl, lx = s.wallat(x, z); wl.take(lx, w); return s.at_wall(x, z)
        def globe(x, i=2.8, y=2.6):
            s.put('sl_globe', x, y, 0); s.lamp(x, y + 0.2, 0.75, 3400, i, r=10, vol=0.5)
        with claim(2.5, -6, 5.4):
            for o, n in ((-1.7, 'sl_case4'), (0, 'sl_case0'), (1.7, 'sl_case3')): s.put(n, o, 0, 0.05)
            s.key((0, 4.2, 2.2), (0, 1.5, 0.3), 3400, 3, 80, key=False)
        with claim(-8.3, -40, 3.5): s.put('bigdoor', 0, 0, 0, 0, 1.05); s.lamp(0, 3.2, 1.8, 2800, 4)
        for z in (-34, -44):
            with claim(-8.3, z, 2.6): s.door(0, 1.4, 2.7, Mat('dwood'), wd); globe(1.15, 1.8, 2.3)
        with claim(2.5, -58, 3.2):
            s.box(conc, -1.4, 0, 0, 1.4, 4.0, 0.3, 0.05, skip='z')
            s.box(iron('#151515'), -1.1, 0.4, 0.3, 1.1, 3.8, 0.36, 0.01); s.panel(art.M('largeglass', e=0.15), 0, 2.1, 0.37, 2.0, 3.2)
            s.quad(glass('#c0d8d8', 0.06), (-1.0, 0.5, 0.42), (2.0, 0, 0), (0, 3.2, 0))
            s.lamp(0, 3.0, 1.8, '#e0e8ff', 3.5, r=6)
        with claim(-2.5, -61.5, 8):
            s.box(Mat('bmarble', mode='std'), -3.8, 0, 0, 3.8, 3.7, 0.3, 0.02, skip='z')
            for a in range(5):
                for b in range(2): s.put('cryptdoor', -3 + a * 1.5, 1.0 + b * 1.6, 0.3)
            s.box(chrome(r=0.2), -3.9, 3.6, 0, 3.9, 3.7, 0.4, 0.01)
            s.lamp(0, 2.5, 1.6, '#60a0ff', 4, r=8); s.lamp(2.5, 1, 1.2, '#60a0ff', 1, r=5, key=False)
        with claim(-2.5, 6, 3): s.put('sl_grille', 0, 0, 0.02); globe(1.3, 2.5)
        with claim(-2.5, -2, 2.5): pass
        with claim(0, 12.3, 4): s.door(0, 2.4, 3, steel('#70767e'), iron(), 'slide', light='#40ff80', double=True)
        with claim(0, -80.3, 6):
            s.box(Mat('rock', '#4a4440'), -2.9, 0, 0, 2.9, H, 0.3, 0)
            s.archway(Mat('rock', '#5a544e'), 0, 3, 1.8, 0.8, 0.6, 0.6); s.quad(paint('#000000', 1), (-1.5, 0, 0.32), (3, 0, 0), (0, 3.4, 0))
            for (x, y, k) in ((-2.2, 0, 1.0), (2.2, 0.2, 0.9), (-1.8, 2.8, 0.8), (1.9, 3.0, 0.8), (0, 3.7, 0.7)): s.put('crag', x, y - 0.2, 0.5, x * 3, k, tint='#807870')
            s.lamp(0, 3, 2.2, '#ffc060', 2.5, r=6, key=False)
        # the closet of tool cabinets
        with claim(-8.3, -17, 5):
            for o in (-1.8, -0.6, 0.6, 1.8): s.put('sl_toolcab', o, 0, 0.05)
        with claim(-5.6, -13.7, 4):
            for o in (-1.2, 0, 1.2): s.put('sl_toolcab', o, 0, 0.05)
        with claim(-5.6, -20.3, 4): s.put('sl_chest', -0.9, 0, 0.05); s.put('sl_toolcab', 1.2, 0, 0.05)
        with claim(8.3, -67, 3): s.put('vcab', 0, 0, 0.4)
        with claim(8.3, -38, 2.4): s.put('gclock', 0, 0, 0.3); globe(0.9, 2.5)
        ribs = [10, 2.5, -10.5, -24, -51, -74]
        for z in ribs:
            for sx in (-1, 1): claim(sx * 2.5, z, 0.9)
        # the drawers Molly searches
        for (x, z) in ((-5.2, -29.2), (5.4, -46.3)):
            with claim(x, z, 4.4):
                for o in (-1.0, 1.0): s.put('sl_chest', o, 0, 0.05)
                s.put('sl_masks', 0, 2.3, 0.02, 0, 1.3); s.key((0, 3.6, 2.2), (0, 1.2, 0.3), 3200, 3, 70, key=False)
        with claim(8.3, -42.5, 2.2): s.put('sl_whale', 0, 0, 0.8, 0.8); s.key((0, 3.6, 2.4), (0, 1.5, 0.8), 3600, 3, 50, key=False)
        with claim(8.3, -33.5, 2.2): s.put('sl_whale', 0, 0, 0.8, -0.8); s.key((0, 3.6, 2.4), (0, 1.5, 0.8), 3600, 3, 50, key=False)
        # everything else: cases, hoards, hangings
        i = 0; last = -1
        for w in s.longwalls(2.5):
            with w:
                for a, b in w.gaps():
                    x = a + 0.05
                    if b - a > 3.5: globe(x + 0.25); x += 0.6
                    while x < b - 1.8:
                        i += 1; t = R.random(); c = x + 0.95
                        if i % 5 == 0 and b - x > 2.6:
                            globe(x + 0.25); x += 0.6; continue
                        if t < 0.55:
                            n = R.choice([q for q in range(8) if q != last]); last = n
                            s.put(f'sl_case{n}', c, 0, 0.04 + R.uniform(0, 0.06), R.uniform(-0.03, 0.03)); x += 1.85
                        elif t < 0.75 and b - x > 2.4:
                            n = R.randint(1, 3); s.put(f'sl_hoard{n}', c + 0.25, 0, 0.03, R.uniform(-0.06, 0.06), 0.95)
                            if n != 3: s.put('sl_masks', c + 0.25, 2.5, 0.02)
                            x += 2.5
                        elif t < 0.85:
                            tapestry(s, 'sl_misc', R.choice([1, 2]), c, 3.2, 1.9, 2.6, 0.08, c='#c8c0b8'); x += 2.1
                        elif t < 0.92:
                            s.door(c, 1.3, 2.6, Mat('dwood'), wd); x += 2.0
                        else:
                            s.put('sl_chest', c, 0, 0.05); s.put(R.choice(PAINTINGS), c, 2.4, 0, 0, 1.6); x += 1.95
                        x += R.uniform(0.03, 0.25)
        for z in ribs: s.put('sl_rib', 0, 0, z, 0, (1.08, 1.0, 1))
        for z in range(9, -80, -6):
            if -48 < z < -28: continue
            s.put('sl_ganglia', 0.7 if z % 4 else -0.7, H - 0.1, z, 0, nocast=True)
        # hundreds of rugs
        rug = Rugs(s)
        for z in np.arange(11, -80, -1.5):
            if -46 < z < -29: continue
            for o in (-1.1, 0.0, 1.1): rug(o + R.uniform(-0.4, 0.4), z + R.uniform(-0.6, 0.6), R.uniform(1.4, 2.4), R.uniform(1.8, 3.0))
        for gx in range(-6, 7, 3):
            for gz in range(-44, -30, 3): rug(gx + R.uniform(-0.8, 0.8), gz + R.uniform(-0.8, 0.8), R.uniform(2.4, 3.6), R.uniform(2.8, 4.2))
        for _ in range(24): rug(R.uniform(-6.8, 6.8), R.uniform(-44.8, -30.8), R.uniform(1.5, 2.6), R.uniform(2, 3.2))
        for _ in range(8): rug(R.uniform(3, 7), R.uniform(-69, -65), 2, 2.6); rug(R.uniform(-7, -3), R.uniform(-19, -15), 2, 2.6)
        # the hall and its inverted tree of crystal
        s.cyl(Mat('bmarble', '#505050', r=0.5, mode='std'), 0, 0, -38, 2.2, 0.1, 40, bev=0.02); s.add(gold('#a08040', 0.4), disc(2.0, 40, 1.9), T(0, 0.105, -38))
        s.put('crystaltree', 0, H, -38, 0, 1.05, nocast=True, lit='p')
        s.lamp(0, 2.2, -38, 2900, 12, r=16, rad=1.2); s.lamp(3.5, 3.4, -34.5, 2900, 3); s.lamp(-3.5, 3.4, -41.5, 2900, 3)
        s.add(conc.k(0.9), lathe([(0, H - 0.15), (3.0, H - 0.15), (3.3, H - 0.38), (3.9, H - 0.38), (4.2, H - 0.12), (6.0, H - 0.12), (6.4, H - 0.3), (7.0, H - 0.28), (7.5, H)], 48), T(0, 0, -38))
        for r_, y in ((6.0, H - 0.14), (3.0, H - 0.17)): s.torus(br, 0, y, -38, r_, 0.04, 48, 5)
        s.torus(br, 0, H - 0.14, -38, 5.1, 0.05, 48, 4)
        for j in range(4):
            a = j * TAU / 4 + PI / 4; s.put('sl_ganglia', math.cos(a) * 6.5, H - 0.4, -38 + math.sin(a) * 6.5, PI / 2 - a, (1, 1.3, 0.8), nocast=True)
        s.put('statue', 7.9, 0, -29.9, -0.7, 1.1); s.put('statue', -7.9, 0, -45.8, 2.4, 1.1, far=True)
        s.lamp(-5.5, 3.4, -17, 4000, 3); s.lamp(5.5, 3.2, -67, '#ff6040', 4)
        for z in (-6, -17, -54, -68): s.key((0, 4.3, z), (0, 0, z), 3200, 3, 60, vol=0.8); s.put('sl_lantern', 0, H, z, 0, 0.8, nocast=True)
        if dark: dim(s, 0.15); s.xk = 0.26
        else: s.xk = 0.85
    with s.at(-2.7, 0, -2, E_):
        s.box(iron() if raw else wd, -0.9, 0, -0.2, 0.9, 2.9, 0, 0.01)
        s.console(0, 1.4, 'data4', 'luxpanel', Mat('dwood') if not raw else None, h=1.5); s.callscreen(0, 2.3, 1.3, 0.8, 0, 'data4', '#80c0ff', 2 if not dark else 0.3)
    if raw: s.doorat(0, 12.6, N_, w=2.4, h=3, double=True, kind='slide', mat=steel('#70767e'), light='#40ff80')
    s.spare('straycart', 0, 0, -8, 'cart'); s.spare('braun', 0, 0.3, -8, 'drone')
    s.probe(0, 1.7, -8, (-2.9, 0, -29, 2.9, H, 12.7)); s.probe(4, 1.7, -38, (-8.7, 0, -46.7, 8.7, H, -28.8)); s.probe(0, 1.7, -62, (-2.9, 0, -80.7, 2.9, H, -46.7))
    s.cams(((1, 1.8, 10), (0, 1.8, -20)), ((-4, 1.8, -31), (2, 2.2, -40)), ((0.5, 1.7, -53), (0, 1.8, -62)))


@world('chamber')
def chamber(s):
    R = s.R; H = 4.6; E = 6.6; s.sound('villa', 'dread'); s.density = 10; s.cell = 0.25
    look(s, rim=['#ff9060', 0.18], fog=('#0e0808', 0.01, 0.6), vol=dict(d=0.012, amb=0.5), grime=0.3,
         grade=dict(bloom=0.08, contrast=1.08, vig=0.5, sat=0.92, shadows=[0.92, 0.97, 1.1], highs=[1.07, 1.0, 0.92])); s.xk = 1.0
    wd = Mat('dwood', '#8a8078'); br = brass('#a88448', 0.35)
    s.shell(Mat('parquet', '#907868'), cloth('#4a2224', 'damask'), Mat('dwood', '#6a5c54'), h=H, pad=0.6, wains=(Mat('dpanels'), 1.2), trimc=wd, skirt='skirt2', crown='crown2')
    s.coffers(wd, -E, -E, E, E, H, 2.2, 0.22, 0.3)
    for i in range(6):
        for j in range(6):
            cx, cz = -E + 1.1 + i * 2.2, -E + 1.1 + j * 2.2
            s.box(Mat('dwood', '#a09080'), cx - 0.7, H - 0.06, cz - 0.7, cx + 0.7, H, cz + 0.7, 0.02, skip='Y')
            s.lathe(br, cx, H - 0.06, cz, [(0.25, 0), (0.2, 0.03), (0.08, 0.06), (0.04, 0.12), (0, 0.14)], 10, axis='-y')
    rug = Rugs(s)
    for (n, x, z, w, d, r) in (('rug0', 0.5, 0.5, 5, 6.5, 0.03), ('rug2', 2.6, -2.2, 3.4, 3.4, -0.1), ('rug3', -2.5, 2.8, 3, 3.6, 0.2), ('rug1', -3.6, -1.4, 3.2, 2.6, 0.05), ('rug2', 3.5, 3.5, 2.6, 3, -0.3), ('rug3', 0, -3.8, 2.6, 2, 0.1), ('rug1', 3.8, 0.8, 2.2, 2.8, 0.15), ('rug3', -4.3, 1.0, 2.0, 2.6, -0.2)):
        rug(x, z, w, d, r, n)
    # bed
    s.put('sl_brassbed', -4.25, 0, -4.0); contact(s, -4.25, -4, 3.4, 3.6)
    s.put('quiltshape', -4.2, 0.03, -2.2, 0.05, 0.8, tint='#c8b8a8')
    s.fdecal('stain', -3.5, -2.0, 1.1, 0.9, y=0.05, a=0.5, c='#c04030')
    with s.at_wall(-4.25, -6):
        tapestry(s, 'sl_misc', 1, 0, 4.1, 3.0, 2.9, 0.06)
        for sx in (-1, 1): s.curtain(cloth('#3a0a10', 'velvet'), sx * 1.75, 0.7, H - 0.3, 0.02, 0.2, depth=0.07)
    with s.at_wall(-6, -4): s.curtain(cloth('#3a0a10', 'velvet'), 0, 3.4, H - 0.3, 0.02, 0.15, depth=0.07)
    s.put('nstand', -2.6, 0, -6.2); candles(s, -2.6, 0.7, -6.2, 5, 0.12, 1.2); s.put('sl_strewn', -2.3, 0.02, -4.9, 1, lod=1)
    s.key((-1.5, 3.8, -1.8), (-4.2, 0.6, -3.4), '#8098e0', 4, 55, vol=0.6)
    # Ashpool's chair
    s.put('sl_armchair', 2.5, 0, -2.2); s.seat(2.5, -2.3, 0.0); contact(s, 2.5, -2.3, 2, 2, y=0.05)
    s.put('sl_bottles', 3.6, 0, -2.2, 0.4, 0.95)
    s.put('sl_strewn', 4.1, 0.02, -1.2, 2, lod=1); s.put('sl_strewn', 1.2, 0.02, -3.3, 4, 0.8, lod=1)
    s.key((0.6, 3.2, -0.6), (2.5, 1.2, -2.2), '#ffc898', 4.5, 40, vol=0.5, key=True)
    s.key((4.2, 3.4, -4.2), (2.5, 1.3, -2.2), '#7090ff', 3, 40, vol=0.4)
    # the clutter heaped behind him
    s.put('sl_case1', 2.3, 0, -4.45, 0, 0.85)
    lx, lz = 3.3, -3.75
    s.cyl(br, lx, 0, lz, 0.018, 1.6, 8); s.lathe(br, lx, 0, lz, [(0.17, 0), (0.16, 0.02), (0.04, 0.06), (0.02, 0.1)], 16)
    s.lathe(lampglow('#ffb070', 1.4), lx, 1.45, lz, [(0.24, 0), (0.16, 0.3)], 20); s.lathe(lampglow('#ffb070', 3), lx, 1.45, lz, [(0.238, 0), (0.158, 0.3)], 20, inside=True)
    s.lamp(lx, 1.35, lz, 2200, 2.0, r=7, rad=0.15)
    # behind him: the rack of monitors, records and the great console
    with s.at_wall(2.9, -6): s.put('sl_monitors', 0, 0, 0.05); s.wash((0, 1.4, 0.9), 1.8, 2, (0, 0, 1), '#70a0ff', 3.5, vol=0.5); s.put('sl_masks', 0, 3.4, 0.02)
    with s.at_wall(5.2, -6): s.put('sl_records', 0, 0, 0.05); salon(s, -0.9, 0.9, 2.7, 4.2, k=(1.1, 1.4))
    with s.at_wall(6, -4.3): s.put('sl_hifi', 0, 0, 0.05); s.put('sl_painting2', 0, 2.7, 0, 0, 2.2); s.key((0, 4.0, 1.2), (0, 2.6, 0), 3000, 1.5, 60, key=False); candles(s, -0.9, 1.34, 0.3, 4, 0.1, 0.8); s.lamp(0, 0.7, 1.0, '#ff9030', 1.0, r=4, key=False)
    with s.at_wall(6, -2.1): s.put('sl_records', 0, 0, 0.05, 0, (0.8, 1, 1))
    # worktable
    s.put('sl_bench', 0.25, 0, -5.75); s.rig(0.75, 0.85, -5.7, -0.1, False); s.put('banklamp', -0.45, 0.85, -6.05, 0.3, light=1.5)
    with s.at_wall(0.25, -6): salon(s, -1.4, 1.4, 1.6, 4.2, k=(1.2, 1.9)); s.key((0, 4.1, 1.5), (0, 2.6, 0), 3000, 2, 70, key=False)
    # east cabinets
    s.put('gcab', 5.95, 0, 0, W_); s.put('sl_case4', E - 0.05, 0, 2.0, W_); s.put('sl_hoard1', E - 0.05, 0, 4.2, W_)
    with s.at_wall(6, 2.0): s.put('sl_masks', 0, 3.5, 0.02, 0, 0.9); s.key((0, 4.2, 1.6), (0, 1.5, 0.3), 3000, 1.5, 70, key=False)
    with s.at_wall(6, 4.3): tapestry(s, 'sl_misc', 2, 0, 4.0, 2.2, 2.2)
    # west wall
    with s.at_wall(-6, -0.6): s.put('sl_case5', 0, 0, 0.05); s.put('sl_painting4', 0, 3.5, 0, 0, 1.2)
    s.put('gclock', -6.3, 0, 1.2, E_); s.put('gcommode', -6.25, 0, 2.8, E_); s.put('candelabra', -6.25, 1.21, 2.8, E_)
    with s.at_wall(-6, 2.8): s.put('sl_painting1', 0, 2.7, 0, 0, 2.0); s.key((0, 4.0, 1.2), (0, 2.6, 0), 3000, 1.5, 60, key=False)
    with s.at_wall(-6, 5.0): s.put('sl_hoard3', 0, 0, 0.05)
    s.put('brazier', -6.1, 0, -1.95, 0, 0.7); s.fire(-6.1, 0.75, -1.95, 0.45); s.lamp(-5.8, 1.4, -1.95, 1900, 2.5, r=7)
    # south wall
    s.walldoor(0, 6, w=1.8, h=2.8, double=True, mat=Mat('dwood'), frame=wd)
    with s.at_wall(-3.4, 6): tapestry(s, 'sl_misc', 2, 0, 3.9, 2.6, 2.6); s.put('sl_chest', 0, 0, 0.05)
    with s.at_wall(3.2, 6): s.lancet(0, 1.4, 1.2, 1.6, e=0.7, i=2.5, c='#8070ff', frame=wd)
    s.put('gchair', -5.4, 0, 6.2, PI); s.put('gchair', 1.7, 0, 6.2, PI)
    s.key((3.2, 3.5, 5.8), (1.5, 0, 1.5), '#7080ff', 5, 45, vol=1.0, key=False)
    s.put('sl_strewn', -1.8, 0.02, 3.6, 0.5, lod=1); s.put('sl_strewn', 4.3, 0.02, 3.2, 3, lod=1); s.put('sl_strewn', -0.8, 0.02, -3.6, 5, 0.8, lod=1)
    s.chandelier('chand', 0.5, 0.5, H, 2400, 3, 0.3, sc=1.3)
    for (x, z, w, d, r) in ((-0.5, 4.6, 3, 2.4, 0.1), (-1.5, -1.2, 2.4, 2.0, -0.25), (1.8, 2.2, 2.0, 2.6, 0.3), (-4.6, 4.6, 2.4, 2.4, 0.4), (4.8, -4.6, 2.4, 2.4, 0.2), (-1.8, -4.8, 1.8, 2.2, 0), (-2.4, 0.6, 2.6, 2.6, 0.5), (2.2, 4.8, 2.4, 2.2, -0.2)): rug(x, z, w, d, r)
    s.put('sl_hoard2', 4.9, 0, 6.55, PI, 0.8)
    for (x, z) in ((-6, 3.9), (-1.6, 6), (-1.9, -6), (6, 3.05)):
        with s.at_wall(x, z): s.put('sl_globe', 0, 2.5, 0.02, 0, 0.8); s.lamp(0, 2.7, 0.6, 2400, 1.6, r=6, key=False)
    s.put('throne', -1.9, 0, -6.0, 0.2, 0.85); keep(s, 'fourposter')
    s.weather('motes', 120, '#ffc8a0', 10)
    s.roomprobe()
    s.cams(((-1.5, 1.8, 5.5), (1.5, 1.2, -3)), ((1, 1.7, 1), (-4, 1, -3.5)))


@world('hangar')
def hangar(s):
    R = s.R; H = 16; s.sound('hangar', 'tense'); s.hall(4, 0.8); s.volcell = 2
    s.mood('tech', env='hall', wear=0.9, grime=0.5, fog=('#0e1218', 0.01, 0.8), vol=dict(d=0.012, far=50, amb=0.5), rim=['#ffb060', 0.16], refl=0, reflK=0.4,
           grade=dict(contrast=1.1, shadows=[0.92, 0.98, 1.1], highs=[1.06, 1.0, 0.94]))
    s.shell(Mat('polish', '#6a6c70', r=0.32), Mat('corr', '#4e5662'), Mat('hull2', '#3a3c40'), h=H, pad=1.5, wains=(Mat('concrete', '#6a6c70'), 3), trimc=iron())
    gm = painted('#56687a', 0.5, 0.9); y = painted('#b08a20', 0.5, 0.9)
    for z in range(-15, 13, 6):
        s.truss((-13.5, 13, z), (13.5, 13, z), 1.4, gm, 0.07)
        for x in (-13, 13):
            s.ibeam((x, 0, z), (x, H, z), 0.8, gm); s.ibeam((x, 10.5, z), (x * 0.82, 12.6, z), 0.4, gm); s.cb(Mat('concrete', '#5a5c60'), x, 0, z, 1.1, 0.5, 1.1, 0.03)
    for x in (-8, -4, 0, 4, 8): s.ibeam((x, 14, -17.5), (x, 14, 13.5), 0.5, gm)
    for z in (-15, -3, 9):
        for sx in (-1, 1): s.rod(gm, (sx * 13.2, 6.5, z), (sx * 13.2, 12, z + 3 if z < 9 else z - 3), 0.08, 6)
    # crane rails and gantry
    for sx in (-1, 1): s.ibeam((sx * 12.4, 10.5, -17), (sx * 12.4, 10.5, 13), 0.7, gm)
    s.put('sl_gantry', 0, 12.2, -2, 0, (2.0, 1.2, 1.5), nocast=True)
    for x in (-10.5, 10.5):
        for z in np.arange(-14, 12, 5.4): s.put('sl_duct', x, 11.6, z, 0, nocast=True, far=True)
    def mark(i, x, z, w, ry=0, c='#c8a040'):
        s.add(sa4.dec('sl_marks', 0.75, c), quad((-w / 2, 0, w / 8), (w, 0, 0), (0, 0, -w / 4), uv=sa4.sub(i, 1, 4)), xf(x, 0.012, z, ry))
    for i, b in enumerate(s.L['blocks']):
        x, z, r = b
        s.add(paint('#b08a20', 0.6), disc(r + 0.8, 48, r + 0.62), T(x, 0.01, z))
        s.add(Mat('grate', '#606060'), disc(r + 0.5, 40), T(x, 0.008, z))
        if i == 0: s.put('sl_builder', x, 0, z, 0.6, 1.05)
        else: s.put(['', 'tug', 'lifeboat'][i], x, 0, z, [0, 2.0, 4.0][i], [0, 0.75, 0.85][i])
        c = '#ffb060' if i == 1 else '#c0d8ff'; p = (x + 3, 12, z + 3)
        s.lathe(iron(), p[0], 12, p[2], [(0.9, 0), (0.5, 0.5), (0.2, 0.7)], 16); s.add(lampglow(c, 8), disc(0.85, 16).flip(), T(p[0], 12.02, p[2])); s.rod(iron(), (p[0], 12.7, p[2]), (p[0], H, p[2]), 0.03)
        s.key((p[0], 11.8, p[2]), (x, 0, z), c, 110, 55, vol=1.2); s.shaft(p, c, 4, 12.8, 0.06, to=(x, 0, z), top=0.6)
        s.put('toolcart', x + r * 0.95, 0, z + 0.5, i); s.steam(x - 1, 1, z + 1); s.put('scaffold', x - r * 0.85, 0, z - 1, i)
        s.floorcables((x, 0, z), (x + 4, 0, z + 4), 3, 0.025); s.fdecal('oil', x + 1, z + 2, 3, ry=i)
        s.cables((x + 0.5, 12.5, z), (x + 0.3, 4.5, z + 0.2), 3, 0.3, 0.04, cols=('#151515', '#a08020'))
        mark(2, x, z + r + 1.6, 3.2)
    s.put('sl_redcart', 7 + 2.3, 0, 4 + 1.6, -0.8); s.put('sl_compressor', -7 - 2.6, 0, -6 + 1.8, 0.8)
    s.put('worklight', -9.5, 0, -8.5, 0.8); s.key((-9.3, 2.3, -8.3), (-7, 1.5, -6), '#ffd8a0', 12, 60)
    s.put('worklight', 9.6, 0, 2.6, -1.0); s.key((9.4, 2.3, 2.7), (7, 1.2, 4), '#ffd8a0', 10, 60)
    s.put('welder', 8.6, 0, -9.5, 1); s.put('generator', -12.6, 0, -3, 1)
    # stores along the walls
    for (x, z, n, ry) in ((-12.8, -12, 'sl_cradle', 0), (12.8, -5, 'sl_cradle', 0.1), (-12.8, 6, 'sl_cradle', 3.1), (12.8, -13, 'sl_compressor', 0)): s.put(n, x, 0, z, ry)
    for _ in range(14):
        sx = R.choice([-1, 1]); z = R.uniform(-15, 12)
        if min(abs(z - q) for q in (-15, -12, -9, -5, -3, 1, 3, 6, 9)) < 1.4: continue
        s.put(R.choice(['module', 'barrel', 'barrel2', 'mcrate', 'canister', 'barrel3']), sx * 12.8, 0, z, R.uniform(0, 6), 1.1)
    s.stack('module', -11.5, -16.5, 2); s.stack('module', 11, 12.5, 2, 0.4); s.put('lifeboat2', 5, 0, 14.2, 1.57, (0.7, 0.85, 0.85)); s.put('cont3', -6, 0, 13.4, E_, 0.9)
    for sx in (-0.3, 0.3): s.rod(y, (sx, 0, -16.5), (sx, H, -16.5), 0.04)
    for yy in np.arange(0.3, H, 0.35): s.rod(y, (-0.3, yy, -16.5), (0.3, yy, -16.5), 0.02, 4)
    for yy in range(3, 16): s.add(y, torus(0.45, 0.02, 12, 4, -PI / 2, PI / 2), T(0, yy, -16.5))
    with s.side('n'):
        s.panel(sa4.dec('sl_marks', 0.85, '#d0d0c8'), 0, 8.5, 0.02, 6, 1.5, 0, sa4.sub(0, 1, 4)); s.panel(sa4.dec('sl_marks', 0.8, '#c8a040'), 0, 6.8, 0.02, 4.4, 1.1, 0, sa4.sub(1, 1, 4))
        s.box(lampglow('#40ff80', 5), -0.6, 3.4, 0, 0.6, 3.6, 0.1, 0); s.lamp(0, 3, 2, '#40ff80', 5, r=8)
        for sx in (-1, 1):
            s.box(Mat('hull', '#6a7078'), sx * 7.5 - 4, 0, 0, sx * 7.5 + 4, 9, 0.3, 0.05, skip='z'); s.box(M('hazard'), sx * 7.5 - 4, 0, 0.3, sx * 7.5 + 4, 0.6, 0.32, 0)
            for j in range(1, 6): s.box(gm, sx * 7.5 - 4, j * 1.5, 0.3, sx * 7.5 + 4, j * 1.5 + 0.15, 0.45, 0.01)
            for o in (-4.2, 0, 4.2): s.box(gm, sx * 7.5 + o - 0.15, 0, 0.2, sx * 7.5 + o + 0.15, 9.3, 0.55, 0.02)
            s.box(gm, sx * 7.5 - 4.4, 9, 0, sx * 7.5 + 4.4, 9.5, 0.6, 0.03)
            s.panel(sa4.dec('sl_marks', 0.8, '#c04030'), sx * 7.5 + 2, 5.3, 0.32, 3.4, 0.85, 0, sa4.sub(3, 1, 4))
            for o in (-3, 3): s.ball(lampglow('#ff4020', 6), sx * 7.5 + o, 9.7, 0.4, 0.15, 8)
            s.lamp(sx * 7.5, 9.5, 1.5, '#ff4020', 6, r=10, key=False)
    for d in 'ew':
        with s.side(d):
            s.pipes((-14, 4, 0.3), (14, 4, 0.3), 4, 0.12, side=(0, 1, 0)); s.box(Mat('grate', '#707070'), -14, 6, 0, 14, 6.1, 1.5, 0); s.railing(y, [(-14, 1.5), (14, 1.5)], 1.0, 6.1, 3)
            s.box(gm, -14, 5.7, 1.4, 14, 6.1, 1.55, 0)
            for x in (-9, 0, 9): s.sconce(x, 8, '#ffb060', 10, 'bulk')
            for x in (-11, -5, 5, 11): s.wallpanel('breakers', x, 1.6, 1.2, 1.2)
            for x in (-6, 6): s.box(steel('#60666e'), x - 0.7, 6.1, 0, x + 0.7, 8.3, 0.1, 0.02)
    # control booth over the south end
    with s.side('s'):
        s.box(gm, -5, 7, 0, 5, 10.5, 3, 0.05, skip='z'); s.quad(lampglow('#80b0e0', 1.2), (-4.5, 8, 3.02), (9, 0, 0), (0, 1.6, 0))
        for x in np.arange(-4.5, 4.6, 1.5): s.box(iron(), x - 0.05, 8, 3, x + 0.05, 9.6, 3.08, 0)
        s.wash((0, 8.8, 3.5), 8, 1.5, (0, -0.3, 1), '#80b0e0', 20, key=False)
    for z in range(-14, 12, 3): s.box(paint('#b08a20', 0.7), -0.08, 0, z, 0.08, 0.005, z + 1.5, 0)
    mark(0, -8, 7, 3.5); mark(1, 0, -13, 3)
    s.lamp(-9, 4, 8, '#8090c0', 6, r=12); s.fill(0, 6, 0, '#8090a0', 8, 25); s.xk = 0.85
    for (x, z) in ((-12.6, -5.5), (12.6, -8), (-4, -16.6), (4, -16.6), (12.6, 10.5)): s.crates(x, z, 4, ('cargo', 'mcrate', 'barrel', 'canister'))
    for (x, z) in ((-12.9, -8), (12.9, 1), (-12.9, 1)): s.put('rack2', x, 0, z, E_ if x < 0 else W_)
    for z in (-12, 0, 9): s.cables((-13, 10, z), (13, 10, z + 2), 2, 1.5, 0.04)
    s.grime(16, a=0.6, floor=('oil', 'stain', 'crack0', 'dirt'), fn=20)
    s.weather('motes', 200, '#c0d0ff', 20)
    s.spare('braun', -5, 0.3, 4, 'drone')
    s.probe(0, 3, -2, (-13.5, 0, -17.5, 13.5, H, 13.5))
    s.cams(((-10, 3, 10), (2, 3, -8)), ((2, 1.8, 2), (-7, 2, -6)))


@world('cave')
def cave(s):
    R = s.R; s.sound('cave', 'dread'); s.h = 4; s.hall(7, 0.4)
    look(s, env='night', fog=('#0a0806', 0.016, 0.8), rim=['#ffc070', 0.18], vol=dict(d=0.012, amb=0.5), grime=0.2, grade=dict(sat=0.75, contrast=1.08, shadows=[0.92, 0.98, 1.1])); s.xk = 0.85
    # dark sand that closes like a fluid
    s.terrain(Mat('sand', '#2e2c2c', r=0.6, mode='std'), -5, -60, 5, 12, lambda x, z: 0.25 * _ss(2.3, 3.6, np.abs(x)) * (0.5 + noise2(x, z * 0.5, 3)) + 0.01 * noise2(x * 2, z * 2, 1), 20, 144,
              lambda x, y, z: np.repeat((0.8 + 0.4 * noise2(x * 0.4, z * 0.3, 9))[:, None], 3, 1))
    rk = Mat('sl_caverock', '#6e6c6c')
    def prof(a, z):
        D = np.stack([np.cos(a) * 3.5, np.sin(a) * 4.3, z + 0 * a], -1)
        k = 1 + (fbm(D * (0.35, 0.35, 0.2), 4, 3) - 0.45) * 0.5 + (fbm(D * 1.3, 3, 8) - 0.5) * 0.16
        k = k * (1 + 0.12 * np.sin(z * 0.21))
        return np.stack([D[..., 0] * k, D[..., 1] * k, D[..., 2]], -1)
    # panels of imitation rock with seams between them, over bare steel
    a, z = np.meshgrid(np.linspace(PI + 0.3, -0.3, 17), np.linspace(12, -60, 37))
    s.add(Mat('mplates2', '#707070'), turned(grid(prof(a, z) * (1.12, 1.12, 1)), lambda P: np.c_[-P[:, 0], 1 - P[:, 1], 0 * P[:, 0]]), lit='lm')
    z0 = 4.0; i = 0
    while z0 > -58:
        L_ = R.uniform(2.2, 3.4); cuts = [PI + 0.3, PI * 0.72 + R.uniform(-0.1, 0.1), PI * 0.3 + R.uniform(-0.1, 0.1), -0.3]
        for c in range(3):
            i += 1
            if i in (17, 40) or (z0 > 3 and c == 2): continue  # a missing panel shows the hull
            a, z = np.meshgrid(np.linspace(cuts[c] - 0.012, cuts[c + 1] + 0.012, 13), np.linspace(z0 - 0.03, z0 - L_ + 0.03, 11))
            P = prof(a, z); u, v = np.meshgrid(np.linspace(0, 1, 13), np.linspace(0, 1, 11))
            edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); lip = 1 + 0.03 * (1 - _ss(0, 0.12, edge)) + (i % 3) * 0.008
            P = P * np.stack([lip, lip, 1 + 0 * lip], -1)
            m = turned(grid(P), lambda Q: np.c_[-Q[:, 0], 1 - Q[:, 1], 0 * Q[:, 0]])
            m.UV = m.UV + (i * 0.37, i * 0.61); m.C = np.repeat((0.75 + 0.3 * ((i * 7) % 5) / 5) * (0.6 + 0.4 * _ss(0, 0.15, edge)).ravel()[:, None], 3, 1)
            s.add(rk, m, lit='lm')
        z0 -= L_
    # the steel corridor it opens from
    st = Mat('mplates2', '#a0a0a0')
    for sx in (-1, 1): s.box(st, sx * 2.9, 0, 4, sx * 3.2, 4.2, 12, 0)
    s.box(st, -3.2, 4.0, 4, 3.2, 4.2, 12, 0); s.box(st, -3.2, 0, 11.5, 3.2, 4.2, 12, 0)
    for z in (5, 8, 11):
        for sx in (-1, 1): s.ibeam((sx * 2.8, 0, z), (sx * 2.8, 4, z), 0.24)
        s.ibeam((-2.8, 3.88, z), (2.8, 3.88, z), 0.24)
    s.pipes((-2.75, 3.5, 4), (-2.75, 3.5, 11.5), 3, 0.06, side=(0, -1, 0)); s.put('sl_ganglia', 1.0, 3.7, 8, 0, nocast=True)
    with s.at(0, 0, 11.5, N_): s.door(0, 2.2, 2.8, steel('#70767e'), iron(), 'slide', light='#40ff80', double=True)
    with s.at(-2.9, 0, 6.5, E_): s.sconce(0, 2.8, '#ffb050', 3, 'bulk')
    # the plates
    s.box(Mat('mplates2', '#808080'), 2.85, 0, 0.5, 3.6, 3.2, 4, 0)
    for i in range(6): s.box(painted('#5a5e62', 0.5), 2.8, 1 + (i % 2) * 0.5, 1 + (i >> 1) * 0.6, 2.85, 1.4 + (i % 2) * 0.5, 1.5 + (i >> 1) * 0.6, 0.01)
    with s.at(2.85, 0, 2, W_): s.wallpanel('breakers', 0, 2.5, 1.0, 0.7)
    # the ragged gash into 3Jane's country
    s.wallq(lampglow('#20c0d0', 1.6), -8, -60, 8, -60, -2, 9); s.wash((0, 2, -56), 5, 4, (0, 0, 1), '#20c0d0', 16, vol=1.0)
    s.lamp(0, 2.5, -52, '#30c0d0', 4, r=12, key=False)
    for (n, x, y, z, ry, k) in (('sl_rockface', -3.6, -0.5, -53, 0.5, 1.6), ('sl_rockface', 3.8, -0.5, -53.5, -0.6, 1.6), ('sl_rockface2', -2.2, 3.2, -53, 0.2, 1.5), ('sl_rockface2', 2.0, 3.4, -53.2, -0.3, 1.6), ('sl_rockface2', 0, 4.0, -53.5, 0, 1.8)):
        s.put(n, x, y, z, ry, k, tint='#a09890')
    for sx in (-1, 1): s.put('sl_vine2', sx * 1.2, 4.0, -54, 0, 0.8, nocast=True)
    for m in ('h1', 'h2', 'h3', 'h4', 'h5'):
        x, z, _ = s.mk(m); zz = z - (0.8 if m == 'h3' else 0)
        s.put('holoemitter', x, 0, zz); s.lamp(x, 1.5, z, '#ff9050' if m == 'h5' else '#ff90b8', 1.0, r=6)
    # the last, dim hologram: a view of Bonn
    hm = sa4.M('sl_holo', '#ffb080', e=1.6, mode='add', z=1.0)
    with s.at(-2.1, 0, -32, E_):
        s.add(hm, quad((-0.9, 0.05, 0), (1.8, 0, 0), (0, 1.35, 0), uv=(0, 0, 1, 1)))
        s.add(sa4.M('sl_holo', '#ffb080', e=0.6, mode='add', z=1.0), quad((-0.7, 0.1, 0.25), (1.4, 0, 0), (0, 0.5, 0), uv=(0.1, 0.1, 0.9, 0.45)))
    s.holo('ruins', (-1.9, 0, -32), '#ff8040', 0.5, 0.6, freq=80)
    s.holo('horror', (2.2, 1.5, -20), '#c040ff', 0.5, 1.2, spin=1.0, pulse=0.07)
    for (x, z, c, sh) in ((-2.3, -13, '#60a0ff', 'figure'), (2.3, -26, '#ff5060', 'figure'), (-2.3, -17, '#ff5060', 'rings'), (2.3, -36, '#80c0ff', 'figure'), (-2.3, -41, '#c060ff', 'knot')):
        s.put('sl_projector', x, 0.01, z); s.holo(sh, (x, 0.08 if sh == 'figure' else 1.3, z), c, 1.0 if sh == 'figure' else 0.35, 0.7, ry=-math.copysign(PI / 2, x), **({} if sh == 'figure' else dict(spin=0.4)))
        s.lamp(x * 0.9, 1.2, z, c, 0.7, r=5, key=False)
    # harsh yellow globes behind grating
    for j, z in enumerate(range(0, -50, -7)):
        sx = 1 if j % 2 else -1; zz = z - 2.5
        P = prof(np.array(0.55 if sx > 0 else PI - 0.55), np.array(float(zz)))
        x, y = float(P[0]) * 0.97, float(P[1]) * 0.97
        s.put('sl_cagelamp', x, y, zz, -sx * PI / 2)
        s.lamp(x - sx * 0.5, y, zz, '#ffc878', 4.0, r=11, rad=0.05, vol=0.6)
        if j % 2: s.fill(0, 2, zz, '#6070a0', 0.5, 8)
        s.tube(rubber(), [(x, y + 0.25, zz), (x + sx * 0.1, y + 1.0, zz + 0.5), (x * 0.6, 3.9, zz + 1.5)], 0.015, 4, caps=False)
    for j in range(10):
        sx = 1 if j % 2 else -1; z = -3 - j * 4.8 + R.uniform(-1, 1)
        s.put('sl_rockface2' if j % 3 else 'sl_rockface', sx * 4.3, -0.4, z, -sx * PI / 2 + R.uniform(-0.3, 0.3), 1.0 if j % 3 else 0.8, tint='#a09890', far=j % 2 == 0)
    for _ in range(24): s.put(R.choice(['crag', 'crag2', 'crag3']), R.choice([-1, 1]) * R.uniform(2.8, 3.3), -0.1, R.uniform(-52, 3), R.uniform(0, 6), R.uniform(0.25, 0.55), tint='#807870')
    s.weather('motes', 150, '#ffc880', 12)
    s.probe(0, 1.6, -10, (-3.4, 0, -30, 3.4, 4.2, 12)); s.probe(0, 1.6, -40, (-3.4, 0, -57, 3.4, 4.2, -30))
    s.cams(((0.5, 1.7, 4), (0, 1.5, -20)), ((0.5, 1.6, -27), (-1.5, 1, -33)))


@world('pool', share={'dark': ''})
def pool(s):
    R = s.R; dark = s.v == 'dark'; K = 0.6 if dark else 1.0; W = 0.35 if dark else 1.0
    s.sound('pool', 'dread' if dark else 'stray'); s.h = 11
    s.hall(4, 0.8); s.vol = (-17, 0, -21, 17, 8, 15); s.volcell = 2; s.maxkeys = 64
    s.mood('tech', env='night', fog=('#060c12' if dark else '#0c1016', 0.012, 0.8), refl=-0.15, reflK=0.7, rim=['#60d8e8', 0.2], skinGrey=0.4, vol=dict(d=0.007, far=50, amb=0.5),
           emit=0.45 if dark else 1.0, grime=0.3, wear=0.5, wind=0.5, grade=dict(bloom=0.09, contrast=1.1, vig=0.5, sat=0.9 if dark else 1.05, shadows=[0.9, 1.0, 1.1], highs=[1.08, 1.0, 0.92]))
    s.xk = 0.8 if dark else 1.3
    P = (-3, -8, 3, 2); lime = Mat('travertine', '#a8a49c'); st = Mat('ashlar', '#a09c94'); gilt = brass('#a88448', 0.35)
    # paving around the pool, garden earth beyond
    s.floorcut(caustic(Mat('flag', '#b8b0a4', r=0.55, sc=0.8), 0.25, 0.2), -13, -15, 13, 14.5, [P])
    # inlaid walks and a compass rose before the stairs
    for sx in (-1, 1): s.floor(Mat(sa.img('sl_mosaic'), '#a0a0a0'), sx * 2.2 - 0.3, 3.2, sx * 2.2 + 0.3, 14.5, 0.008)
    for (a, b, c, d) in ((-7.4, -12.4, 7.4, -12.1), (-7.4, 6.1, 7.4, 6.4), (-7.4, -12.1, -7.1, 6.1), (7.1, -12.1, 7.4, 6.1)): s.floor(Mat('flag', '#4a4440', r=0.4), a, b, c, d, 0.005)
    # a compass rose inlaid before the stairs, and borders of darker stone
    s.add(sa.M('sl_starmap', '#c8c0b0', r=0.4), _disc(2.2), xf(0, 0.012, 8.6, rx=-PI / 2))
    s.add(gilt, disc(2.3, 48, 2.2), T(0, 0.014, 8.6)); s.add(Mat('flag', '#4a4440', r=0.4), disc(2.8, 48, 2.3), T(0, 0.01, 8.6))
    for sx in (-1, 1):
        for z in (5.5, 9.5, 13): s.floor(Mat('flag', '#4a4440', r=0.4), sx * 9.5 - 1.5, z - 0.12, sx * 9.5 + 1.5, z + 0.12, 0.006)
        s.floor(Mat(sa.img('sl_mosaic'), '#a0a0a0'), sx * 9.5 - 0.25, 6.4, sx * 9.5 + 0.25, 14.5, 0.008)
    s.rug('rug2', 8.5, 10.5, 3.4, 3.4, 0.4, c='#a89c94'); s.rug('rug0', -5.5, 11.8, 3, 2.4, -0.2, c='#a89c94')
    for (x, z, i) in ((9.2, 11.2, 1), (8.0, 11.4, 3), (9.4, 10.0, 0), (-6.2, 12.2, 2)): s.add(sa.M('sl_silk', '#a89890', mode='cloth'), fit(pillow(0.7, 0.7, 0.2, 6), sa.sub(i, 2, 2)), xf(x, 0.1, z, i))
    for (x, z) in ((-13, 9.2), (13, 9.2), (-13, 7.4), (13, 7.4)):
        for o in (-0.6, 0.6): s.put('sl_monstera', x + o, 0, z, x + o, 0.9)
    with s.mode(lmk=0.5): s.floorcut(Mat('soil', '#6a6050'), -34, -40, 34, 30, [(-13, -15, 13, 14.5)])
    for (a, b, c, d) in ((-13.2, -15.2, 13.2, -15), (-13.2, -15, -13, 14.5), (13, -15, 13.2, 14.5)): s.box(lime, a, 0, b, c, 0.06, d, 0.01, skip='y')
    mos = Mat(sa.img('sl_mosaic'), '#c0c0c0')
    for (a, b, c, d) in ((-4.2, -9.2, 4.2, -8.4), (-4.2, 2.4, 4.2, 3.2), (-4.2, -8.4, -3.4, 2.4), (3.4, -8.4, 4.2, 2.4)): s.floor(mos, a, b, c, d, 0.008)
    s.basin(*P, depth=1.6, bed=caustic(Mat('pooltile', '#30c0c8', e=0.22), 0.9, 0.3), rim=lime, c='#0e98a8', clear=0.7, wave=0.2, scale=1.5, e=0.04, lip=0.4, up=0.08, level=-0.15)
    s.floor(mos.but(e=0.25), -0.8, -7, 0.8, 1, -1.59)
    for i in range(12):
        x, z = R.uniform(-12, 12), R.uniform(-14, 13)
        if abs(x) < 4.5 and -9.5 < z < 3.5: continue
        s.fdecal(R.choice(['damp', 'dirt', 'stain']), x, z, R.uniform(2, 4), ry=i, a=0.5, y=0.006)

    for _ in range(60):
        x, z = R.uniform(-12.5, 12.5), R.uniform(-14.5, 14)
        if abs(x) < 3.5 and -8.5 < z < 2.5: continue
        with s.mode(lod=1): s.add(sa.M('sl_leaves', '#c8b8a0', mode='cut'), quad((-0.12, 0, 0.12), (0.24, 0, 0), (0, 0, -0.24), uv=sa.sub(R.choice([0, 1]), 2, 2, 0.04)), xf(x, 0.012, z, R.uniform(0, 6)))
    for z in (-6, -3, 0):
        for sx in (-1, 1): s.panel(lampglow('#60f0ff', 3), sx * 2.98, -0.9, z, 0.22, 0.22, -sx * PI / 2)
    s.wash((0, 0.1, -3), 5, 9, (0, 1, 0), '#30d0e8', 40 * K, vol=0.25)
    s.lamp(0, 1.5, -3, '#30d0e8', 14 * K, r=24, rad=2.0, vol=0.1)
    s.put('sl_lily', -1.2, -0.15, -5.5, 0.3, 0.8, anim=dict(spin=0.02), nocast=True); s.put('sl_lily', 1.3, -0.15, -0.5, 2, 0.7, anim=dict(spin=-0.02), nocast=True)

    # the vault of the hull
    rk = caustic(Mat('rock', '#8a8480', sc=2), 0.35, 0.1)
    dome = s.cavern(rk, 0, -4, 34, 36, 17, 72, 18, 0.1, 4, lmk=0.3)
    top = dome[8:17].reshape(-1, 3); s.stalactites(rk, [top[R.randrange(len(top))] for _ in range(40)], (1.5, 4.0), 0.18)

    # remnants of the labyrinth in the collision blocks
    for i, b in enumerate(s.L['blocks'][1:]):
        cx, cz, w, d = centre(b); L_ = max(w, d); ry = 0 if w > d else PI / 2
        n = ['sl_ruinwall', 'sl_ruinwall2', 'sl_ruinwall2', 'sl_ruinwall', 'sl_ruinwall2', 'sl_ruinwall', 'sl_ruinwall3', 'sl_ruinwall3'][i]
        bw = {'sl_ruinwall': 3.0, 'sl_ruinwall2': 4.0, 'sl_ruinwall3': 2.2}[n]
        s.put(n, cx, 0, cz, ry + (PI if i % 2 else 0), (L_ / bw, 1.15 if n != 'sl_ruinwall3' else 1.2, 1))
        with s.at(cx, 0, cz, ry):
            for sx in (-1, 1):
                s.put(R.choice(['sl_monstera', 'sl_blooms', 'fern']), sx * (L_ / 2 - 0.2), 0, 0.55, R.uniform(0, 6), R.uniform(0.7, 1.0))
                s.put('sl_blooms', sx * (L_ / 2 - 0.5), 0, -0.6, R.uniform(0, 6), 0.9, lod=1)
            s.put('ivy', R.uniform(-0.5, 0.5) * (L_ - 2), 0, 0.3, 0, (0.6, 0.75, 0.6), tint='#b0c8a0')
            s.put('ivy', 0.3, 0, -0.3, PI, (0.6, 0.7, 0.6), tint='#b0c8a0', lod=1)
            if i < 6:
                s.put('sl_vine3', 0.4, 3.3 if n != 'sl_ruinwall' else 3.2, 0.4, 0, 1.0, nocast=True)
                s.key((0, 0.2, 1.6), (0, 3, 0), '#ffb070' if i % 2 else '#50c8d8', 5 * (W if i % 2 else K), 70, key=False, vol=0.3)

    # arcade enclosing the garden
    def arcade(x0, z0, x1, z1, skip=()):
        L_ = math.hypot(x1 - x0, z1 - z0); n = round(L_ / 5); ry = math.atan2(-(z1 - z0), x1 - x0); ux, uz = (x1 - x0) / L_, (z1 - z0) / L_
        for i in range(n):
            t = (i + 0.5) * L_ / n; x, z = x0 + ux * t, z0 + uz * t
            if i in skip: s.put('sl_column2', x - ux * 2.5, 0, z - uz * 2.5, i); continue
            s.put('sl_arcade', x, 0, z, ry, (L_ / n / 5, 1, 1))
            s.put(R.choice(['sl_vine', 'sl_vine2', 'sl_vine3']), x, 8.6, z, ry, R.uniform(1.0, 1.4), nocast=True)
            if i % 2 == 0:
                s.put('sl_lantern', x, 7.8, z, 0, 1.8, nocast=True); s.lamp(x, 5.6, z, '#ffa860', 5 * W, r=10, rad=0.3, key=False)
    arcade(-17.5, 15, -17.5, -21.5, (1, 4)); arcade(-17.5, -21.5, 17.5, -21.5, (3, 5)); arcade(17.5, -21.5, 17.5, 15, (2, 5))
    arcade(17.5, 15.5, 3.5, 15.5, (1,)); arcade(-3.5, 15.5, -17.5, 15.5, (2,))
    # a second, higher terrace behind
    for sx in (-1, 1):
        s.box(st, sx * 24, 0, -30, sx * 34, 4, 24, 0, skip='y')
        for z in (-20, -14, 4, 10): s.put('sl_arcade', sx * 25, 4, z, PI / 2, 1.2, far=True)
        for z in (-6, 18): s.put('sl_column', sx * 25, 4, z, 0, 1.2, far=True)
    s.box(st, -34, 0, -40, 34, 4, -28, 0, skip='y')
    for x in (-18, -12, 12, 18): s.put('sl_arcade', x, 4, -29, 0, 1.2, far=True)

    # cascade at the far end, under a great arch
    with s.at(0, 0, -27.5):
        s.archway(st, 0, 6, 7, 2.0, 1.5, top=13); s.box(lime, -4.8, 13, -1.2, 4.8, 13.6, 1.2, 0.05)
        s.box(Mat('rock', '#403c38'), -3, 0, -3, 3, 11, -1.2, 0)
        for (x, y, r) in ((-2.4, 0, 1.6), (2.5, 0.5, 1.4), (-2.6, 4, 1.3), (2.7, 5.5, 1.2), (0, 9.6, 1.5), (-1.5, 9.3, 1.2)): s.put('crag', x, y - 0.5, -0.8, x, (r, r, r * 0.7), tint='#807870')
        for (x, w, e, z) in ((0, 3.0, 0.9, -0.5), (-0.9, 1.4, 0.7, -0.2), (1.0, 1.2, 0.6, -0.1)):
            s.add(sa.M('sl_falls', '#80e0f0', e=e, mode='add', z=1.0), quad((x - w / 2, 0, z + 0.6), (w, 0, 0), (0, 9.6, -0.6), uv=(0, 0, 1, 1)))
        s.put('sl_vine2', 0, 10, 1.1, 0, 1.3, nocast=True)
        s.add(water('#108898', 0.5, 2.0, 0.5, 0.08), quad((-5, 0.25, 6), (10, 0, 0), (0, 0, -7), 4, 4), lit='vl')
        s.box(lime, -5.3, 0, 6, 5.3, 0.4, 6.4, 0.03); s.box(lime, -5.3, 0, -1, -5, 0.4, 6, 0.03); s.box(lime, 5, 0, -1, 5.3, 0.4, 6, 0.03)
        s.lamp(0, 1.5, 1.5, '#40d0e8', 16 * K, r=18, rad=1.5, key=False); s.lamp(0, 8, 1, '#40c0e0', 8 * K, r=14, key=False)
        s.steam(0, 0.5, 0.5); s.put('statue', -6.5, 0, 2, 0.3, 2.2, tint='#c8c0b0'); s.put('statue', 6.5, 0, 2, -0.3, 2.2, tint='#c8c0b0', far=True)
        for sx in (-1, 1): s.key((sx * 5, 0.3, 5), (sx * 6.5, 3, 2), '#ffb070', 8 * W, 50, key=False)

    # gardens beyond the walkable floor
    for _ in range(44):
        side = R.randrange(4)
        if side == 0: x, z = R.uniform(-23, -18.5), R.uniform(-26, 20)
        elif side == 1: x, z = R.uniform(18.5, 23), R.uniform(-26, 20)
        elif side == 2: x, z = R.choice([-1, 1]) * R.uniform(8, 22), R.uniform(-27, -22.5)
        else: x, z = R.choice([-1, 1]) * R.uniform(5, 20), R.uniform(17, 22)
        n = R.choice(['palm', 'sl_banana', 'sl_banana', 'sl_monstera2', 'palmlet', 'palmlet', 'bush2', 'bougain'])
        s.put(n, x, 0, z, R.uniform(0, 6), R.uniform(1.0, 1.6) * (1.8 if n in ('bush2', 'bougain') else 1.3 if n == 'palmlet' else 1), nocast=n != 'palm', far=True)
    for (x, z, k) in ((-21, -12, 1.0), (21, 2, 1.1), (-12, -25, 0.9), (13, -25.5, 1.0), (-21, 10, 0.9)): s.put('sl_bigtree', x, 0, z, x, k)
    for i in range(10):
        a = i / 10 * TAU; x, z = math.cos(a) * 21, -3 + math.sin(a) * 23
        if abs(x) < 6: continue
        s.key((x * 0.85, 0.4, -3 + (z + 3) * 0.85), (x, 7, z), ['#ffb070', '#40c0c8', '#ff70a0', '#80e0a0'][i % 4], 14 * (W if i % 2 == 0 else K), 60, key=False, vol=0.5)
    # low planting along the edges of the floor
    for _ in range(70):
        side = R.randrange(3)
        x, z = [(-15.5 + R.uniform(-1, 1.5), R.uniform(-20, 14)), (15.5 + R.uniform(-1.5, 1), R.uniform(-20, 14)), (R.uniform(-16, 16), -19.5 + R.uniform(-1, 1.5))][side]
        if not s.clear_of_marks(x, z, 2.5): continue
        n = R.choice(['fern', 'fern2', 'sl_blooms', 'sl_monstera', 'fern2']); s.put(n, x, 0, z, R.uniform(0, 6), R.uniform(0.7, 1.2), nocast=True, lod=1 if n == 'fern2' else 0)
    for (x, z) in ((-16.5, -8), (16.5, -14), (-16.5, 6), (16.5, 10), (-9, -20.8), (10, -20.8)): s.put('sl_banana', x, 0, z, x + z, 1.1)

    # stairs down into the country
    s.stairs(st, 0, 14.5, PI, 5, 14, 0.25, 0.45)
    for sx in (-1, 1):
        s.box(st, sx * 2.5, 0, 14.5, sx * 3.3, 4.6, 23, 0.05); s.box(lime, sx * 2.4, 4.6, 14.4, sx * 3.4, 4.8, 23, 0.03)
        s.put('sl_censer', sx * 2.9, 4.8, 15, 0, 1.0); s.fire(sx * 2.9, 6.15, 15, 0.8); s.lamp(sx * 2.9, 6.8, 14.5, '#ff9040', 5 * K, r=12)
    s.box(st, -3.3, 0, 20.8, 3.3, 3.5, 24, 0)
    with s.at(0, 3.5, 22): s.archway(st, 0, 4, 3, 1.5, 1.0); s.quad(lampglow('#ffb070', 0.8), (-2, 0, -0.8), (4, 0, 0), (0, 5, 0))
    s.box(Mat('rock', '#6a6460'), -8, 0, 23, 8, 14, 28, 0); s.lamp(0, 6, 20, '#ffb070', 6 * K)

    s.put('sl_dive', 0, 0, -9.6); s.lift(-0.5, -10, 0.5, -7, 3.05)
    for m in ('chair', 'chair2', 'chair3'):
        x, z, ry = s.mk(m); s.chair(x, z, ry, 'sl_poolseat')
    s.rtab(6.4, -6, 0.45, 0.75, lime, gilt)
    for i in range(3): s.put('wineglass', 6.4 + math.cos(i * 2) * 0.2, 0.75, -6 + math.sin(i * 2) * 0.2)
    s.put('bottle0', 6.4, 0.75, -6); candles(s, 6.55, 0.75, -6.2, 3, 0.06, 0.6 * K)
    # pavilions in the garden, fire bowls and urns tucked against the ruins
    for (x, z, ry) in ((12.5, -14.5, -0.6), (-20.5, -4, PI / 2), (20.5, 8, -PI / 2)):
        s.put('sl_canopy', x, 0, z, ry, 1.0, far=abs(x) > 16); s.put('sl_divan', x, 0, z, ry, far=abs(x) > 16)
        s.put('sl_lantern', x, 4.3, z, 0, 1.0, nocast=True); s.lamp(x, 2.8, z, '#ffa860', 4 * W, r=9)
    s.rug('rug3', 12.5, -14.5, 4, 4, 0.3, c='#c0b0a8'); s.rug('rug0', 5.8, -3.2, 3.2, 4.2, 0.1, c='#b0a8a0')
    for (x, z) in ((10.7, -2.6), (6.4, -11.7), (-6.4, -11.7), (-10.7, -0.6), (9.6, -16.7), (-8.6, -16.7)):
        s.put('sl_censer', x, 0, z); s.fire(x, 1.35, z, 0.6); s.lamp(x, 2.0, z, '#ff9040', 3 * K, r=9, rad=0.2)
    for (x, z) in ((10.7, 2.8), (10.8, -11.7), (-10.8, -11.7), (-10.7, 4.8)): s.put('sl_planter', x, 0, z, x)
    s.put('sl_cage', 11.8, 0, 0.5); s.put('sl_cage', -11.8, 0, 2, 1)
    s.put('sl_divan', 8.5, 0, -10.6, 0); s.put('sl_divan', 9.6, 0, 0, -PI / 2)
    with s.at(-8, 0, 8, E_):
        s.add(cloth('#b8a898'), cushion(2.0, 0.2, 2.2, 0.15, 5, 0.05))
        for sx in (-1, 1): s.add(cloth('#d0c8b8'), pillow(0.6, 0.38, 0.13, 6), xf(sx * 0.45, 0.25, -0.8, sx * 0.08))
        s.add(sa.M('sl_silk', '#a89890', mode='cloth'), cloth_sheet(2.1, 1.1, lambda x, z: 0.23 + 0.03 * np.sin(x * 9 + z * 5) - np.maximum(np.abs(x) - 0.95, 0) * 1.5, 12, 8, sa.sub(0, 2, 2)), T(0, 0, 0.5))
    s.lift(-9.2, 6.8, -6.8, 9.2, 0.2)
    s.rug('rug1', -8.3, 8, 4.2, 4.2, 0.5, c='#b0a8a0')
    for (x, z, i) in ((-9.3, 7.2, 0), (-9.4, 8.6, 2), (-8.6, 9.5, 3)): s.add(sa.M('sl_silk', '#a89890', mode='cloth'), fit(pillow(0.6, 0.6, 0.2, 5), sa.sub(i, 2, 2)), xf(x, 0.1, z, i))
    s.put('poolchair', -10, 0, 10.5, 2.2, tint='#d8d0c0')
    # lanterns strung over the water
    for (a, b) in (((-10.7, 4.2, 2), (10.7, 4.2, 0)), ((-8.5, 4.4, -11.7), (8.5, 4.4, -11.7)), ((-8.5, 4.4, -11.7), (-10.7, 4.2, 2)), ((8.5, 4.4, -11.7), (10.7, 4.2, 0))):
        for p in (a, b): s.cyl(gilt, p[0], 2.0, p[2], 0.04, p[1] - 2.0, 6)
        C = catenary(a, b, 0.5, 12); s.tube(rubber(), C, 0.012, 4, caps=False)
        for j in (3, 6, 9): s.put('sl_lantern', *C[j], j, 0.6, nocast=True)
    for (x, y, z) in ((7.5, 6.5, -6.5), (9, 7.5, -4), (6, 8, -8.5), (-7, 7, -5), (11, 6, -9)):
        s.rod(rubber(), (x, y, z), (x, 15, z), 0.01, 3, caps=False); s.put('sl_lantern', x, y, z, x, 1.3, nocast=True)
    s.lamp(0, 3.4, 1, '#ffa860', 2 * W, r=9, key=False); s.lamp(0, 3.6, -11.7, '#ffa860', 2 * W, r=9, key=False)
    # a shaft of false moonlight
    s.key((-6, 15, -8), (0, 0, -3), '#90b8ff', 40 * K, 30, vol=1.0, key=False); s.shaft((-6, 15, -8), '#90b8ff', 3.5, 16.5, 0.035, to=(0, 0, -3), top=1.2)
    s.key((7.5, 3.5, -1.5), (4.5, 1.1, -3), '#ffc898', 3.0 * K, 50, vol=0.2); s.key((2.5, 3.5, 1), (4.8, 1.1, -1.2), '#a0d8ff', 1.5 * K, 50, vol=0.2)
    s.key((-5, 3.5, 6), (-7, 1, 7.6), '#ffc898', 2.5 * K, 55, vol=0.2)
    s.key((4, 4, 9), (1, 1.2, 6), '#ffc8a0' if not dark else '#80c0ff', 3 * K, 60, vol=0.2)
    s.weather('motes', 300, '#ffd8a0' if not dark else '#80c0e0', 16)
    for i, (x, y, z) in enumerate(((7, 2.2, -7), (-7, 2.5, -10), (12, 3, 6))): s.holo('butterfly', (x, y, z), '#ffb0e0', 0.18, 0.8 * W, orbit=1.5, sp=0.4)
    keep(s, 'diveboard')
    s.spare('bathchair', 4.6, 0, 5.8)
    s.probe(0, 2, -3, (-22, 0, -27, 22, 14, 21))
    s.cams(((6, 2.6, 11), (-1, 0.5, -5)), ((-8, 2, -8), (4, 1, -2)))


@world('stacks')
def stacks(s):
    R = s.R; H = 4.5; s.sound('villa', 'stray'); s.density = 8
    look(s, rim=['#a0c0ff', 0.14], vol=dict(d=0.008, amb=0.5), fog=('#0c0c10', 0.008, 0.6), grade=dict(contrast=1.08, shadows=[0.93, 0.98, 1.08], highs=[1.05, 1.0, 0.94])); s.xk = 0.9
    wh = painted('#a8a8a2', 0.45, 0.5); bays = ['sl_bay', 'sl_bay2', 'sl_bay3']
    s.shell(Mat('dcarpet', '#3c3a3e'), Mat('sl_vault', '#6a6660'), Mat('sl_vault', '#5a5652'), h=H, pad=0.6)
    for w in s.walls:
        with w: cove(s, Mat('sl_vault', '#6a6660'), -w.half, w.half, H, 0.9)
    for bi, b in enumerate(s.L['blocks']):
        cx, cz, w, d = centre(b); n = round(d / 1.25); L_ = d / n
        for sx in (-1, 1):
            for j in range(n): s.put(bays[(j + bi + (sx > 0)) % 3], cx + sx * 0.18, 0, b[1] + (j + 0.5) * L_, sx * PI / 2, (L_ / 1.25, 1, 1))
        for z, ry in ((b[1], PI), (b[3], 0)):
            s.put('sl_bayend', cx, 0, z, ry)
            with s.at(cx, 0, z, ry): s.panel(sa4.M('sl_labels'), 0, 2.085, 0.045, 0.46, 0.23, 0, sa4.sub(bi * 2 + (ry == 0), 2, 4))
        s.cb(wh.k(0.7), cx, 3.4, cz, 0.74, 0.03, d, 0)
        for _ in range(n // 2): s.put('bookstack', cx + R.uniform(-0.15, 0.15), 3.43, R.uniform(b[1] + 0.5, b[3] - 0.5), R.uniform(0, 6), 1.2, lod=1)
    def run(x0, x1):
        n = round((x1 - x0) / 1.25); L_ = (x1 - x0) / n
        for j in range(n): s.put(bays[R.randrange(3)], x0 + (j + 0.5) * L_, 0, 0.2, 0, (L_ / 1.25, 1, 1))
    for d in 'ew':
        with s.side(d): run(-8.6, 8.6)
    with s.side('n'):
        run(-7.2, -2.2); run(2.2, 7.2)
        s.box(Mat('bmarble', mode='std'), -2.1, 0, 0, 2.1, 3.6, 0.05, 0.01, skip='z')
        s.panel(sa.M('sl_starmap', e=0.2), 0, 2.6, 0.06, 1.6, 1.6); s.torus(brass('#a88448', 0.35), 0, 2.6, 0.08, 0.8, 0.03, 40, 6, axis='z')
    with s.side('s'):
        run(-7.2, -1.6); run(1.6, 4.4); s.door(0, 1.8, 2.8, Mat('dwood'), Mat('dwood', '#807c78'), double=True)
    s.put('libladder', -7.15, 0, 1.5, E_); s.put('libladder', 4.42, 0, -3, W_, 0.95); s.put('libladder', 7.15, 0, -4, W_)
    for x in (-3.4, 0, 3.4, -6.1, 6.1):
        for z in ((-3.5, 1.5) if abs(x) < 5 else (-4, 2)):
            s.put('sl_striplight', x, H, z, 0, nocast=True)
            s.strip((x, H - 0.8, z - 0.9), (x, H - 0.8, z + 0.9), 3600, (6 if abs(x) < 5 else 4) * LK, d=(0, -1, 0), soft=0.6)
    for z in (-7.5, 6): s.put('sl_ganglia', 0, H - 0.1, z, PI / 2, (1, 1, 2.2), nocast=True)
    for z in np.arange(-8, 8, 2.5): s.box(Mat('sl_vault', '#6a6660'), -7.6, H - 0.3, z - 0.15, 7.6, H, z + 0.15, 0.05, skip='Y')
    for x in (-1.7, 1.7, -4.8, 4.8): s.tray((x, H - 0.45, -9), (x, H - 0.45, 8), 0.4)
    for x in (-3.4, 0, 3.4): s.fill(x, 1.6, -2, 3400, 0.8, 5)
    # the terminal
    s.cb(wh, 0, 0.74, -9.0, 2.4, 0.05, 0.9, 0.01)
    for sx in (-1, 1): s.cb(wh.k(0.85), sx * 0.95, 0, -9.0, 0.45, 0.74, 0.8, 0.01)
    s.put('sl_terminal', 0, 0, -9.22)
    with s.at(0, 0.79, -9.15): s.callscreen(0, 0.42, 0.8, 0.55, -0.1, 'data4', '#60c0ff', 3, body=painted('#6a665e'))
    s.rig(0.75, 0.79, -8.75, -0.2, False); s.put('banklamp', -0.85, 0.79, -9.15, 0.4); s.put('bookstack', -0.8, 0.79, -8.75, 0.3)
    s.key((1.5, 3.8, -6.5), (0.5, 1.2, -8), '#ffd8b0', 3, 60, vol=0.3)
    s.rug('rug3', 0, 3.5, 2.6, 4.5, c='#a8a098'); s.rug('rug1', 0, -7.6, 3, 1.8, c='#a8a098')
    s.put('sl_trolley', -4.8, 0, 4.45, 0.1); s.put('sl_trolley', 2.0, 0, -0.6, -0.1)
    s.put('orb', -6.9, 0, 7.9); s.put('sl_catalogue', 5.5, 0, 8.2, PI)
    keep(s, 'stackbay')
    for (x, z) in ((-4.6, 5.0), (-5.1, 4.9), (5.0, 4.4), (4.6, 4.5), (-2.1, -0.6), (6.9, -1), (-6.9, -5), (1.6, -9.2)): s.put('bookstack', x, 0, z, x * 3, 1.2, lod=1)
    s.weather('motes', 120, '#ffe8c8', 12)
    s.spare('braun', 0, 0.3, 0, 'drone')
    s.roomprobe()
    s.cams(((1, 1.8, 7), (0, 1.5, -8)), ((-3.4, 1.7, 3), (-4.5, 1.5, -4)))


@world('core')
def core(s):
    R = s.R; H = 5.2; E = 4.2; s.sound('core', 'dread'); s.density = 12; s.cell = 0.2; s['floatY'] = 0.5
    look(s, env='studio', rim=['#90c0ff', 0.2], fog=('#06060c', 0.006, 0.5), vol=dict(d=0.014, amb=0.6), grime=0.12, wear=0.4,
         grade=dict(bloom=0.09, contrast=1.1, vig=0.5, sat=1.05, shadows=[0.92, 0.97, 1.1], highs=[1.06, 1.0, 0.94]))
    s.xk = 1.2; s.vol = (-4, 0, -4, 4, 5, 4)
    wd = Mat('dwood', '#a08878'); dk = Mat('dwood', '#6a584c'); br = brass('#b08a48', 0.32)
    s.shell(Mat('dwood', '#807068'), dk, None, h=H, pad=0.7, trimc=wd)
    # the carpet, woven after a microchip
    s.box(cloth('#101830'), -3.3, 0, -3.3, 3.3, 0.02, 3.3, 0.005, skip='yY')
    s.floor(sa.M('sl_chiprug', '#d8d8e0', mode='cloth', e=0.03), -3.3, -3.3, 3.3, 3.3, 0.02, uv=(0, 0, 1, 1), lit='lm')
    for (a, b, c, d) in ((-3.36, -3.36, 3.36, -3.3), (-3.36, 3.3, 3.36, 3.36), (-3.36, -3.3, -3.3, 3.3), (3.3, -3.3, 3.36, 3.3)): s.box(br, a, 0, b, c, 0.025, d, 0)

    for wi, w in enumerate(s.walls):
        with w:
            south = w.faces(N_)
            # low run of drawer cabinets
            x = -E + 0.45
            while x < E - 1.2:
                n = R.choice(['sl_drawers', 'sl_drawers2']); bw = s.size(n)[0]
                if not (south and abs(x + bw / 2) < 1.5): s.put(n, x + bw / 2, 0, 0.02)
                x += bw + 0.02
            # pilasters dividing three bays
            for px in (-1.35, 1.35, -E + 0.25, E - 0.25):
                s.box(wd, px - 0.13, 0.95 if abs(px) < 2 else 0, 0, px + 0.13, H - 0.5, 0.42, 0.015, skip='z')
                s.box(br, px - 0.02, 1.1, 0.42, px + 0.02, H - 0.7, 0.435, 0)
                for yy in (1.0, H - 0.75): s.box(br, px - 0.16, yy, 0.0, px + 0.16, yy + 0.08, 0.46, 0.01, skip='z')
            for b, (a0, a1) in enumerate(((-E + 0.42, -1.52), (-1.18, 1.18), (1.52, E - 0.42))):
                cx = (a0 + a1) / 2
                if south and b == 1:
                    # the blank door with its Chubb lock
                    s.box(Mat('scuffed', '#3a3c44', 0.4, 0.8), -0.9, 0, 0, 0.9, 2.7, 0.12, 0.02, skip='z'); s.rectframe(br, 0, 1.35, 1.8, 2.7, 0.1, 0.2, bottom=False)
                    s.cyl(br, 0.55, 1.2, 0.12, 0.07, 0.02, 20, axis='z'); s.cyl(paint('#050505'), 0.55, 1.2, 0.14, 0.02, 0.005, 10, axis='z')
                    curiowall(s, a0, a1, 2.95, H - 0.6, 0.05)
                    continue
                if b == 1:
                    # a great clockwork rose behind the head
                    cy = 2.75
                    s.add(sa.M('sl_starmap', e=0.35), _disc(1.15), T(cx, cy, 0.03))
                    s.torus(br, cx, cy, 0.08, 1.17, 0.05, 64, 8, axis='z'); s.torus(br, cx, cy, 0.1, 1.05, 0.015, 64, 5, axis='z')
                    bz = brass('#7a5a30', 0.4)
                    for (gx, gy, gr, t) in ((-0.92, -1.2, 0.3, 24), (-0.55, -1.42, 0.17, 16), (0.9, -1.22, 0.27, 22), (0.98, 1.08, 0.2, 18), (-0.98, 1.1, 0.22, 18)):
                        s.add(bz, gear(gr, t, 0.04, 0.62), xf(cx + gx, cy + gy, 0.14, rz=gx * 3))
                        for q in range(3): s.add(bz, rbox(gr * 1.3, 0.025, 0.03), xf(cx + gx, cy + gy, 0.14, rz=q * PI / 3 + gx))
                    for (rr, tl) in ((0.75, 0.5), (0.5, -0.7)): s.add(br, torus(rr, 0.012, 48, 4), xf(cx, cy, 0.2, tl, PI / 2 - 0.5))
                    s.ball(Mat('plain', '#ffcf80', 0.3, e=1.5), cx, cy, 0.2, 0.09, 14)
                    for k in range(12):
                        a = k * TAU / 12; s.ball(lampglow('#ffd8a0', 5), cx + math.cos(a) * 1.17, cy + math.sin(a) * 1.17, 0.14, 0.025, 6)
                    curiowall(s, a0, a1, 4.0, H - 0.55, 0.05, k=0.9)
                    s.wash((cx, cy, 0.5), 1.6, 1.6, (0, 0, 1), '#6080ff', 1.2, key=False)
                    continue
                curiowall(s, a0, a1, 1.0, H - 0.6, 0.03, depth=0.22, k=1.15)
                s.wash((cx, 2.8, 0.9), 1.8, 2.6, (0, 0, 1), '#ffb878', 1.4, key=False)
                s.key((cx, H - 0.7, 1.6), (cx, 2.4, 0.2), '#ffc890', 2.6, 75, key=False)
            # cornice
            s.box(wd, -E, H - 0.55, 0, E, H, 0.55, 0.02, skip='zY'); s.trim(br, 'crown2', -E, E, H - 0.5, 0.5, 0.8)
            s.led((-E + 0.6, H - 0.57, 0.5), (E - 0.6, H - 0.57, 0.5), '#ffb070', 2.5, 0.02, i=1.0, d=(0, -1, -0.3), key=False)

    # ceiling: a stepped octagonal well opening on the silicon core
    s.poly(dk, [(-E, -E), (E, -E), (E, E), (-E, E)], H, [circle(3.0, 8, a0=PI / 8)], down=True, lit='lm')
    core_m = Mat('circuit', '#8090b0', e=0.25, sc=1.5)
    for i, (r0, r1, y0, y1) in enumerate(((3.0, 2.4, H, H + 0.5), (2.4, 1.8, H + 0.5, H + 1.1), (1.8, 1.2, H + 1.1, H + 1.9))):
        s.add(wd, lathe([(r0, y0), (r0, y1), (r1, y1)], 8, PI / 8, TAU + PI / 8, inside=True, angle=20))
        s.add(br, lathe([(r0 - 0.02, y0 - 0.06), (r0 - 0.02, y0 + 0.04)], 8, PI / 8, TAU + PI / 8, inside=True, angle=20))
        s.add(lampglow('#60a0ff' if i % 2 == 0 else '#ff4060', 3), lathe([(r0 - 0.03, y1 - 0.08), (r0 - 0.03, y1 - 0.04)], 8, PI / 8, TAU + PI / 8, inside=True, angle=20))
    s.add(core_m, lathe([(1.2, H + 1.9), (1.2, H + 5)], 16, inside=True))
    s.add(lampglow('#a0c8ff', 5), disc(1.2, 16).flip(), T(0, H + 5, 0))
    for y in np.arange(H + 2.2, H + 5, 0.6): s.torus(br, 0, y, 0, 1.18, 0.03, 24, 5)
    # ribs across the corners
    for k in range(8):
        a = k * TAU / 8 + PI / 8; d = A((math.sin(a), 0, math.cos(a)))
        s.beam(wd, d * 3.0 + (0, H - 0.1, 0), d * 5.6 + (0, H - 0.1, 0), 0.16, 0.2)
    # fibres spilling from the core to the walls
    for k in range(8):
        a = k * TAU / 8; d = A((math.sin(a), 0, math.cos(a)))
        fibre(s, [d * 1.0 + (0, H + 3, 0), d * 1.1 + (0, H + 1.6, 0), d * 1.9 + (0, H + 0.3, 0), d * 2.8 + (0, H - 0.45, 0), d * 3.75 + (0, H - 0.5, 0)], 4, 0.008, 0.1, ('#ff5060', '#5080ff', '#ffc070'), 1.2, dark=0.6)

    # the terminal
    s.cyl(Mat('bmarble', mode='std'), 0, 0, 0, 0.75, 0.08, 8, bev=0.015); s.add(br, disc(0.7, 48, 0.66), T(0, 0.083, 0))
    s.put('sl_plinth', 0, 0.08, 0); s.put('sl_head', 0, 1.58, 0, 0, 1.2, tag='@head', dyn=True)
    s.key((1.3, 4.3, 2.0), (0, 2.0, 0), '#ffe2c4', 3.2, 28, vol=0.5, key=True)
    s.key((-1.6, 3.4, -1.6), (0, 2.0, 0), '#ff5070', 2.2, 35, vol=0.3); s.key((1.8, 3.2, -1.4), (0, 2.0, 0), '#6090ff', 2.2, 35, vol=0.3)
    s.key((0, H + 2.5, 0), (0, 0, 0), '#a8c8ff', 5, 40, vol=1.2); s.shaft((0, H + 2, 0), '#a8c8ff', 1.5, H + 2, 0.05, top=0.7)
    s.lamp(-0.8, 1.2, 1.2, '#c0d8ff', 0.5, r=5, key=False)
    # side keys for those who gather here
    s.key((0.6, 4.2, 2.6), (2.0, 2.0, 0.0), '#ffd8b8', 2.0, 45, vol=0.2); s.key((-0.6, 4.2, 2.4), (-2.0, 2.0, 0), '#c8d8ff', 2.0, 45, vol=0.2)
    # orrery and drifting keepsakes
    s.put('sl_orrery', 0, 4.15, 0, 0.4, 0.95, anim=dict(spin=0.05), nocast=True, lit='p')
    s.lamp(0, 4.0, 0.01, '#ffd8a0', 0.8, r=5, key=False)
    for (x, z) in ((-2.9, -2.9), (2.9, -2.9), (-2.9, 2.9), (2.9, 2.9)): s.put('sl_mobile', x, H - 0.5, z, x + z, 1.1, anim=dict(spin=0.08), nocast=True, lit='p')
    for i, (x, y, z) in enumerate(((-2.6, 3.6, -1.2), (2.7, 3.8, -1.6), (-1.2, 4.0, -2.8), (1.5, 3.7, 2.8))):
        s.put('sl_flotsam2' if i % 2 else 'sl_flotsam', x, y, z, i, 1.0, anim=dict(spin=0.03 * (1 if i % 2 else -1), bob=0.06, f=0.3), nocast=True, lit='p')
    for i in range(7):
        a = i * 0.9 + 0.3; r = 1.7 + (i % 3) * 0.4
        s.put('sl_crane', math.cos(a) * r, 3.2 + (i % 4) * 0.3, math.sin(a) * r, a, 1.3, rx=0.2 * (i % 3 - 1), anim=dict(orbit=[0, 0, r, 0.04], ph=a, bob=0.1), nocast=True, lit='p', tint=['#ffffff', '#ffb0a0', '#ffe0a0'][i % 3])
    s.weather('motes', 220, '#c0d8ff', 8)
    keep(s, 'pedestal')
    s.probe(0.9, 2.0, 1.2, (-E, 0, -E, E, H, E))
    s.cams(((1.8, 2.2, 3.3), (0, 1.9, 0)), ((0.5, 2.2, 1.3), (0, 2.1, 0)))


def _disc(r, n=48):
    m = cap(circle(r, n), 0); m.UV = m.P[:, :2] / r * 0.5 + 0.5; return m


# ------------------------------------------------------------------ the beach
def shore(z): return -15 + np.sin(z * 0.05) * 1.5
def _ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def _calm(x, z):
    """0 near the bunker door and the places people meet."""
    k = _ss(5, 11, np.hypot(x - 17, z + 92))
    return k * _ss(3, 8, np.hypot(x + 10.5, z + 100))
def dune(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float)
    d = x - shore(z); calm = _calm(x, z)
    # cusps along the berm and a runnel behind it
    cusp = np.sin(z * 0.28 + np.sin(z * 0.05) * 2) * 0.5 + 0.5
    dd = d + (cusp - 0.5) * 2.0 * _ss(2, 8, d)
    h = np.where(d < 0, d * 0.08, 0.03 * np.minimum(d, 6) + 0.5 * _ss(5, 13, dd) + 0.025 * np.maximum(np.minimum(d, 45) - 10, 0))
    run = 16 + 3 * np.sin(z * 0.07 + 1)
    h = h - 0.42 * np.exp(-((d - run) / 2.6) ** 2) * _ss(0.35, 0.6, noise2(z * 0.03, z * 0 + 3, 5, 2)) * calm
    # wind-scoured hummocks and hollows
    n1 = noise2(x * 0.09, z * 0.06, 7, 3) - 0.5; n2 = noise2(x * 0.3, z * 0.22, 8, 2) - 0.5
    h = h + (n1 * 0.9 + n2 * 0.18) * _ss(8, 20, d) * (0.3 + 0.7 * calm)
    # the dune front: an eroded scarp, then ridged dunes
    front = 27 + 3 * np.sin(z * 0.045) + (noise2(z * 0.1, z * 0 + 9, 3, 2) - 0.5) * 6
    e = x - front
    scarp = 1.6 * _ss(-0.5, 2.5, e) * (0.5 + noise2(z * 0.05, z * 0 + 1, 11, 2))
    r = 1 - np.abs(noise2(x * 0.035 + z * 0.01, z * 0.025, 2, 3) - 0.5) * 4
    gul = np.abs(noise2(x * 0.05, z * 0.25, 12, 2) - 0.5)
    dunes = scarp + np.maximum(e, 0) * 0.12 + _ss(0, 14, e) * (np.clip(r, 0, 1) * 5 + (noise2(x * 0.02, z * 0.02, 4, 3) - 0.4) * 8 - gul * 3)
    h = h + np.minimum(dunes, 30) * _ss(6, 14, np.hypot(x - 19, z + 92))
    # drifts banked around the bunker
    bx, bz = x - 19, z + 92
    bank = np.exp(-(((bx - 4.0) / 7) ** 2 + (bz / 10) ** 2)) * 5.0 * _ss(-5.0, 1.5, bx - np.maximum(4.5 - np.abs(bz), 0) * 1.2)
    bank = bank + 1.5 * np.exp(-(((bx + 1.0) / 4) ** 2 + ((np.abs(bz) - 6) / 3.2) ** 2)) * (0.8 + 0.4 * noise2(x * 0.3, z * 0.3, 5, 2))
    return h + bank


@world('beach', share={'day': 'dusk', 'dawn': 'dusk'})
def beach(s):
    R = s.R; v = s.v or 'dusk'; s.sound('surf', 'beach'); s['open'] = True
    s.outdoor(3, (-16, -0.5, -152, 32, 8, 22), 1.0, 3.0)
    P = {'dusk': dict(sky='dusk', i=0.8, sun=(-1, 0.25, -0.6), sc='#c8a8b0', si=1.5, fog='#4e4c56', env='dusk', xk=0.8, glow=1.0, sat=0.45, show=0.6, fd=0.0022),
         'day': dict(sky='heavy', i=1.0, sun=(-0.6, 0.6, 0.4), sc='#e0e4e8', si=2.2, fog='#8c9096', env='overcast', xk=0.95, glow=0.5, sat=0.3, show=0.5, fd=0.0018),
         'dawn': dict(sky='dawn', i=0.9, sun=(-1, 0.2, -0.6), sc='#ffc8a8', si=2.6, fog='#8a8690', env='dawn', xk=0.9, glow=0.8, sat=0.5, show=0.55, fd=0.002)}[v]
    s.hdri(P['sky'], P['i'], face=P['sun'], sun=False, sat=P['sat'], showk=P['show']); s.sun(P['sun'], P['sc'], P['si'], 0.04); s.xk = P['xk']
    s.mood('day', env=P['env'], refl=0, reflK=0.7, rim=[P['sc'], 0.14], grime=0.3, wear=0.8, wind=1.6, skyFog=0.7, shadowR=20, vol=dict(d=0.0015, far=100),
           grade=dict(sat=0.7, bloom=0.05, contrast=1.1, vig=0.45, grain=0.03))
    s.fog(P['fog'], P['fd'], 0.8, h=0.02, y=0, max=0.85)
    sand = Mat(sa3.img('sl_sand'), '#b4b4b8')
    def col(x, y, z):
        d = x - shore(z); n = noise2(x * 0.05, z * 0.05, 4) - 0.5
        k = 0.8 + 0.2 * _ss(4, 16, d) + n * 0.35
        # dark wrack along the tide line
        k = k * (1 - 0.3 * np.exp(-((d - 9 - np.sin(z * 0.2)) / 0.8) ** 2) * _ss(0.4, 0.6, noise2(z * 0.2, z * 0, 6, 2)))
        return np.repeat(k[:, None], 3, 1) * (1, 1, 1.03)
    s.terrain(sand, -26, -165, 46, 35, dune, 90, 250, col)
    for (a, b, c, d, nx, nz) in ((-40, -700, 60, -165, 20, 50), (-40, 35, 60, 300, 20, 24), (46, -700, 300, 300, 30, 80)):
        s.terrain(sand, a, b, c, d, lambda x, z: dune(x, z) - 0.08, nx, nz, col, lmk=0.08)
    s.groundmap(lambda x, z: np.maximum(-0.1, dune(x, z)), -16, -152, 32, 22, 1.0)
    s.sea(-1200, -1200, -60, 900, 0, '#161c22', 0.45, 0.6, 0.04)
    s.sea(-60, -1200, -6, 900, 0, '#1a2226', 0.4, 0.8, 0.12)
    line = []
    for z in np.arange(60, -230, -2.0):
        x = float(shore(z)); line.append([round(x, 2), float(z)] + [round(float(dune(np.array(x + o), np.array(z))), 2) for o in (-9, -4, 0, 1.6, 3.2)])
    s.fx('surf', line=line, c='#c8ccd0', i=1.2 * P['xk'])
    H_ = lambda x, z: float(dune(float(x), float(z)))
    S_ = lambda z: float(shore(z))
    def patch(mat, x, z, w, d, ry=0.0, uv=(0, 0, 1, 1), n=3, lift=0.03):
        """A decal laid over the sand."""
        u, t = np.meshgrid(np.linspace(-0.5, 0.5, n + 1), np.linspace(-0.5, 0.5, n + 1)); c, sn = math.cos(ry), math.sin(ry)
        X = x + u * w * c - t * d * sn; Z = z - u * w * sn - t * d * c
        s.add(mat, grid(np.stack([X, dune(X, Z) + lift, Z], -1), np.stack([uv[0] + (u + 0.5) * (uv[2] - uv[0]), uv[1] + (t + 0.5) * (uv[3] - uv[1])], -1)))
    # lines of breakers further out
    foam = sa3.dec('sl_foam', 0.4)
    for k, off in enumerate((-16, -27, -42)):
        z = 40 + k * 7
        while z > -260:
            L_ = R.uniform(18, 34); x = S_(z - L_ / 2) + off + R.uniform(-2, 2)
            s.add(foam, quad((x - 3, 0.06, z), (6 + k * 2, 0, 0), (0, 0, -L_), uv=(0, 0, 1, 1))); z -= L_ + R.uniform(2, 20)
    # bunker, buried in the drifts
    by = H_(15, -92); cc = Mat('boardform', '#60605e'); cd = Mat('concrete', '#5c5c5a')
    with s.at(19, by, -92, W_):
        s.box(cc, -4, -1.5, -3, 4, 2.7, 1.9, 0.08, skip='y')
        s.wallface(cc, -4, 4, -1.5, 2.7, [(0, -1.5, 1.4, 3.5), (2.3, 1.6, 1.4, 0.28)], 1.1, z=3.0, reveal=cd)
        for sx in (-1, 1): s.box(cc, sx * 4, -1.5, 1.9, sx * 3.98, 2.7, 3.0, 0)
        s.ext(cd, [(-4.3, 0), (4.3, 0), (4.3, 0.3), (3.9, 0.6), (-3.9, 0.6), (-4.3, 0.3)], 6.6, 0, 2.65, -3.3, bev=0.04)
        for sx in (-1, 1): s.box(cd, sx * 4.1, -1.5, 2.9, sx * 3.4, 2.6, 3.5, 0.06)
        s.box(cd, -1.1, 2.0, 3.0, 1.1, 2.3, 3.4, 0.04)
        s.quad(Mat('plain', '#ff7020', e=2.2, mode='emit', z=1.0), (-0.7, -1.5, 1.92), (1.4, 0, 0), (0, 3.5, 0)); s.quad(lampglow('#ff8030', 3), (1.6, 1.6, 1.92), (1.4, 0, 0), (0, 0.28, 0))
        s.add(art.M('halo', '#ffb060', e=3, mode='add', z=1.0), quad((-1.0, -0.3, 1.95), (2.0, 0, 0), (0, 2.2, 0), uv=(0, 0, 1, 1)))
        s.floor(cd, -0.7, 1.9, 0.7, 3.0, 0.02)
        s.wash((0, 1.1, 3.5), 1.4, 2, (0, -0.2, 1), '#ff8030', 12 * P['glow'], vol=1.0); s.halo((0, 1.1, 3.6), '#ff8030', 5, 0.5 * P['glow'])
        s.cyl(Mat('rust2'), 2, 3.2, -1, 0.12, 1.4, 10); s.cyl(Mat('rust2'), 2, 4.6, -1, 0.2, 0.12, 10, r2=0.02); s.steam(2, 4.8, -1)
        for _ in range(10):
            x, z = R.uniform(-3.5, 3.5), R.uniform(1.5, 3.1); s.tube(Mat('rust2'), [(x, 3.1, z), (x + 0.1, 3.6, z), (x + R.uniform(-0.4, 0.4), 3.7 + R.random() * 0.5, z + R.uniform(-0.4, 0.4))], 0.018, 4)
        for x in (-2.6, -1.6, 1.3, 2.6, 3.0): s.decal(R.choice(['leak', 'leak2', 'drip']), x, 1.9, 1.4, 1.6, z=3.0, a=0.8)
        s.decal('crack1', -2.2, 1.2, 1.8, z=3.0, a=0.8); s.decal('ruststain', 2.3, 1.1, 1.4, z=3.0, a=0.7)
        s.put('sl_rubble', -2.4, -0.15, 3.5, 0.4, 0.5); s.put('sl_woodpile', 2.2, -0.05, 3.45, 0, 1.0)
    s.put('sl_searock', 27, H_(27, -80) - 0.6, -80, 1, 0.8)
    # rocks at the north end and out in the surf
    for _ in range(9):
        x, z = R.uniform(27, 40), R.uniform(-140, -118); n = R.choice(['sl_searock', 'sl_searock2', 'sl_boulder'])
        s.put(n, x, H_(x, z) - 0.5, z, R.uniform(0, 6), {'sl_searock': R.uniform(1, 1.8), 'sl_searock2': R.uniform(1.5, 3), 'sl_boulder': R.uniform(2, 4)}[n])
    for (x, z, n, k, ry) in ((-26, -150, 'sl_searock', 1.6, 0.3), (-30, -156, 'sl_searock2', 3.5, 1), (-24, -8, 'sl_searock2', 2.2, 2), (-22, -40, 'sl_searock', 0.9, 0.2), (-60, -60, 'sl_boulder', 9, 1), (-75, -250, 'sl_boulder', 18, 2), (-110, -330, 'sl_boulder', 26, 0), (-50, 40, 'sl_boulder', 8, 3)):
        s.put(n, x, -0.3 * k, z, ry, (k, k * 1.3, k), far=k > 5)
    for (x, z, k, ry) in ((70, -330, 3.0, -0.5), (150, -420, 4, -0.3), (-20, -420, 2.5, 0.2), (90, -200, 2.0, -1.3), (80, 120, 2.5, -2.2)): s.put('sl_cliff', x, -3, z, ry, k, far=True, nocast=True)
    clear = lambda x, z, r=4: s.clear_of_marks(x, z, r) and not (11 < x < 26 and -99 < z < -85) and not (r > 2 and abs(z + 91) < 5 and x < 16)
    # groynes, breakwater and a wreck
    for z0 in (-45, -128, -175): s.put('sl_groyne', S_(z0) + 6, 0.0, z0, PI + 0.05)
    for i in range(7):
        x = S_(-70) - 1 - i * 2.0; z = -70 + i * 0.6 + R.uniform(-1, 1); s.put('sl_boulder', x, -0.6, z, R.uniform(0, 6), R.uniform(1.6, 2.6), far=i > 2)
    s.put('sl_wreck', 33, H_(33, -40) - 0.6, -40, 0.5, 1.1, rz=0.25)
    s.put('sl_wreck', -21, -0.9, -118, 2.2, 1.3, rz=-0.3)
    for (x, z) in ((32, -15), (34, -70), (31, -110), (36, 10), (20, -160), (8, 28), (33, -55)): s.put(R.choice(['sl_rubble', 'sl_rubble2']), x, H_(x, z) - 0.1, z, R.uniform(0, 6), R.uniform(1, 1.8))
    for (x, z) in ((31, -25), (35, -100), (30, 0), (-5, 30)): s.put('sl_stump', x, H_(x, z) - 0.15, z, R.uniform(0, 6), 1.8)
    # driftwood and flotsam
    for _ in range(22):
        z = R.uniform(-150, 20); x = S_(z) + R.uniform(8, 34)
        if clear(x, z): s.put(R.choice(['drift', 'drift', 'drift2']), x, H_(x, z) - 0.06, z, R.uniform(0, 6), R.uniform(0.6, 1.2), tint='#a0a0a0', far=True)
    for _ in range(32):
        z = R.uniform(-155, 25); x = S_(z) + R.uniform(8, 30)
        if clear(x, z, 3): s.put(R.choice(['sl_twigs', 'sl_jetsam', 'sl_twigs']), x, H_(x, z) - 0.02, z, R.uniform(0, 6), R.uniform(0.8, 1.3), lod=1, nocast=True)
    for _ in range(20):
        z = R.uniform(-155, 25); x = S_(z) + R.uniform(5, 40)
        if clear(x, z, 3): s.put('sl_boulder', x, H_(x, z) - 0.08, z, R.uniform(0, 6), R.uniform(0.2, 0.45), lod=1, far=True)
    wr = sa3.dec('sl_wrack', 0.95)
    for _ in range(150):
        z = R.uniform(-160, 30); near = R.random() < 0.7; x = S_(z) + (R.gauss(9, 1.5) if near else R.uniform(10, 38))
        if not clear(x, z, 1.5): continue
        k = R.choice([0, 0, 1, 3, 2]) if near else R.choice([1, 3, 3, 2]); w = R.uniform(0.6, 1.3)
        with s.mode(lod=1 if _ % 2 else 0): patch(wr, x, z, w, w, R.uniform(0, 6), sa3.sub(k, 2, 2))
    # one line of footprints
    fp = sa3.dec('sl_print', 0.5)
    with s.mode(lod=1):
        for i in range(90):
            z = 18 - i * 0.7; x = 1.5 + 2 * math.sin(z * 0.05) + (0.13 if i % 2 else -0.13); patch(fp, x, z, 0.13, 0.28, 0, n=1, lift=0.02)
    s.grass(28, -170, 55, 40, 380, ('dunepatch', 'dunegrass'), (0.8, 1.5), f=H_, lod=0)
    s.grass(20, -160, 29, 25, 70, ('dunegrass',), (0.6, 1.1), f=H_, ok=lambda x, z: not (-99 < z < -85 and x < 26) and s.clear_of_marks(x, z, 3))
    # the far city, or ruin
    s.terrain(Mat('concrete', '#404044', sc=6), -250, -1100, 800, -560, lambda x, z: _ss(570, 640, -z) * _ss(-230, -120, x) * (6 + noise2(x * 0.01, z * 0.01) * 14) - 4, 50, 12, lmk=0.05)
    city = sa3.M('sl_ruins', '#c0c0c4', e=0.12, mode='cut', cast=False)
    for (x, z, w, flip) in ((150, -700, 620, False), (420, -820, 700, True), (-60, -900, 560, True)):
        ry = math.atan2(-x, -60 - z); h = w / 4 * 1.15
        with s.at(x, 2, z, ry): s.add(city, quad((-w / 2, 0, 0), (w, 0, 0), (0, h, 0), 6, 2, uv=(1, 0, 0, 1) if flip else (0, 0, 1, 1)))
    for i in range(11):
        x = R.uniform(-40, 380); z = R.uniform(-640, -590); k = R.uniform(1.0, 2.0) * (0.7 + 0.6 * math.exp(-(((x - 150) / 150) ** 2)))
        s.put(R.choice(['sl_hulk', 'sl_hulk2', 'sl_hulk', 'sl_stack']), x, 2, z, R.uniform(0, 3), k, rz=R.uniform(-0.06, 0.06), nocast=True, far=True)
    for (x, z, k) in ((-60, -330, 0.8), (60, -300, 0.7), (-120, -420, 1.2)): s.put('sl_hulk2', x, -6, z, x, k, rz=0.12, nocast=True)
    mist = sa3.dec('sl_mist', 0.6)
    for (x, z, w) in ((100, -560, 500), (300, -600, 500), (-100, -500, 400), (0, -380, 300), (-150, -300, 300)):
        with s.at(x, -4, z, math.atan2(-x, -60 - z)): s.add(mist, quad((-w / 2, 0, 0), (w, 0, 0), (0, w / 7, 0), 4, 1, uv=(0, 0, 1, 1)))
    for i in range(9):
        cz = -10 - (i // 3) * 55; s.put('gull', -15, 12 + (i % 3) * 3, cz, 0, 1.4, anim=dict(orbit=[-12, cz, 14 + i * 2, 0.25], ph=i * 1.1, bob=1.0, bank=0.3), nocast=True, lit='p')
    s.probe(0, 2.5, -60); s.probe(10, 3, -92)
    s.cams(((4, 3.0, -60), (-6, 2.5, -110)), ((6, 2.8, -84), (17, 2.6, -92)), ((2, 2.6, -20), (-30, 1, -40)))


@world('bunker')
def bunker(s):
    R = s.R; H = 2.6; s.sound('fire', 'beach'); s.density = 16; s.cell = 0.18
    look(s, env='overcast', rim=['#ff9040', 0.22], fog=('#0c0a0a', 0.012, 0.6), vol=dict(d=0.016, amb=0.6), grime=0.7, wear=0.9,
         grade=dict(bloom=0.1, sat=0.9, contrast=1.1, vig=0.5, shadows=[0.9, 0.98, 1.12], highs=[1.08, 1.0, 0.9])); s.xk = 0.9
    holes = lambda w: [(0.25, 1.6, 2.5, 0.3)] if w.faces(E_) and w.x < 0 else [(0, 0, 1.3, 2.05)] if w.faces(N_) and w.z > 3 else []
    cc = Mat('boardform', '#7c8084')
    s.shell(Mat('cfloor', '#68686a', r=0.8), cc, Mat('concrete', '#606060'), h=H, holes=holes, depth=0.6)
    dw = Mat('bark2', '#a8a298'); rust = Mat('rust2', '#908880', sc=0.6)
    # hearth
    s.put('sl_hearth', 0, 0, -3.35, 0, (1.3, 1.1, 1.1)); s.fire(0, 0.22, -3.3, 0.9); s.fire(0.25, 0.22, -3.25, 0.55); s.fire(-0.25, 0.22, -3.3, 0.5)
    s.lamp(0, 0.6, -2.7, '#ff8a3a', 7, r=10, rad=0.25, vol=0.6); s.lamp(0.3, 1.4, -2.3, '#ff9a50', 1.2, r=7, rad=0.3, key=False)
    s.put('kettle', 0.55, 1.145, -2.9, 1, 0.9); s.put('tin', -0.6, 1.145, -2.9); s.put('pot', -1.1, 0, -3.0)
    for sx in (-1, 1):
        for j in range(4): s.add(Mat('concrete', '#6a6a68'), cbox(0.4, 0.2, 0.3, 0.02), xf(sx * 1.08, 0.1 + j * 0.2, -3.55, R.uniform(-0.1, 0.1)))
    with s.at_wall(0, -3.5): s.decal('scorch', 0, 1.7, 2.8, 2.4, a=0.9); s.decal('soot', 0, 2.2, 4, a=0.8)
    s.fdecal('scorch', 0, -2.8, 2.2, a=0.8)
    s.put('sl_woodpile', 2.1, 0, -3.4, 0.05, 1.1); s.put('sl_woodpile2', -1.9, 0, -3.4, -0.1, 1.2); s.put('driftpile', 3.2, 0, -3.3, 0.6, 0.7)
    s.put('sl_branch', 3.5, 0, -3.5, 0.5, rx=-0.1, rz=0.12); s.put('sl_branch2', -3.5, 0, -3.5, 2, rx=-0.12); s.put('sl_branch', -3.3, 0, -3.6, 4, 0.9, rx=-0.08)
    with s.at_wall(2.3, -3.5): s.put('sl_salvage', 0, 2.3, 0, 0, 1.15)
    with s.at_wall(-2.4, -3.5): s.put('sl_rag1', 0, 2.4, 0, 0, 1.3)
    # the nest
    s.put('sl_nest', -2.55, 0, -1.5); s.seat(-2.2, -1.5, -0.34); s.put('sl_keepsakes', -3.2, 0.0, 0.15, 0.5, 1.4)
    with s.at_wall(-3.5, -2.7): s.put('sl_rag0', 0, 2.45, 0, 0, (1.2, 1.3, 1))
    with s.at_wall(-3.5, -1.0): s.put('sl_rag3', 0, 1.55, 0.03, 0, (1.6, 0.8, 1.5)); s.put('sl_rag2', -1.3, 1.55, 0.05, 0, (0.9, 1.1, 1.5))
    with s.at_wall(-3.5, -2.7): s.put('sl_branch2', 0.9, 0, 0.25, 1, 1.3, rx=-0.12)
    s.key((-0.8, 1.3, -2.9), (-2.2, 0.8, -1.5), '#ffa060', 1.6, 60, vol=0.1)
    # driftwood frame and a line of drying things overhead
    for z in (-2.2, 0.4, 2.6): s.add(dw, stick(R, (-3.8, 2.42, z), (3.8, 2.4, z + 0.2), 0.06, 0.01, 6, 6))
    s.add(dw, stick(R, (-2.6, 2.36, -3.8), (-2.4, 2.36, 3.8), 0.05, 0.01, 6, 6))
    C = catenary((-3.7, 2.3, 1.2), (-1.0, 2.35, 3.7), 0.15, 10); s.tube(Mat('plain', '#8a7a5a', 0.9), C, 0.008, 4, caps=False)
    for j, k in ((3, 1), (6, 2)):
        m = hanging(0.6, 0.5 + 0.1 * k, j, 3, 0.03, nx=10, ny=4, uv=sa.sub(k, 2, 2), ragged=0.06); two(s, sa.M('sl_blanket', mode='cloth'), m, xf(*C[j], -0.75))
    for i in range(5):
        x = -1.5 + i * 0.7; L_ = R.uniform(0.15, 0.35); s.rod(Mat('plain', '#8a7a5a', 0.9), (x, 2.4, 0.45), (x, 2.4 - L_, 0.45), 0.004, 3, caps=False)
        s.add(dw if i % 2 else Mat('plain', '#c8c0b0', 0.7), stick(R, (x - 0.08, 2.4 - L_, 0.45), (x + 0.08, 2.38 - L_, 0.47), 0.015) if i % 2 else lump(i, 6, 4).xf(xf(x, 2.37 - L_, 0.45, s=(0.04, 0.05, 0.03))))
    # ration canisters
    s.put('sl_drum', 2.5, 0, 2.0, PI + 0.5); s.put('sl_drum2', 3.2, 0, 2.9, 2.5); s.put('sl_drum2', 3.25, 0, 1.95, 4.0, 0.8)
    s.put('sl_packets', 2.2, 0, 1.4, 1); s.put('ration', 3.3, 0, 3.5, 0.2); s.put('ration', 2.4, 0, 3.1, 1.2); s.put('ration', 2.45, 0.3, 3.1, 1.0)
    contact(s, 2.8, 2.5, 2.4, a=0.6)
    with s.at_wall(2.3, 3.5): s.put('sl_rag2', 0, 2.4, 0)
    # the corner by the door
    with s.at_wall(-3.5, 2.4): s.put('sl_plankshelf', 0, 0, 0.02)
    with s.at_wall(-2.2, 3.5): s.put('sl_salvage', 0, 2.2, 0, 0, 0.9)
    s.put('sl_watercan', -1.6, 0, 3.5, 0.3); s.put('sl_watercan', -2.05, 0, 3.55, -0.2, 0.9); s.put('bucket', -2.6, 0, 3.4)
    s.put('crate', -3.4, 0, 0.9, PI / 2); s.put('tin', -3.4, 0.35, 0.8); s.put('mug', -3.4, 0.35, 1.05); candles(s, -3.4, 0.35, 1.2, 2, 0.04, 0.4)
    # a windbreak of salvaged sheet and boards beside the door
    with s.at_wall(1.25, 3.5):
        for k in range(5): s.add(Mat('rplanks', '#908880'), rbox(0.22, 1.9 - k * 0.13, 0.03), xf(-0.4 + k * 0.23, 0.95 - k * 0.06, 0.05 + (k % 2) * 0.03, rz=R.uniform(-0.04, 0.04)))
    with s.at_wall(-1.2, 3.5): s.add(rust, rbox(0.7, 1.3, 0.02), xf(0, 0.65, 0.12, rx=-0.15))
    s.put('sl_branch2', 3.55, 0, -2.0, 1, 1.2, rz=0.1)
    for (x, z) in ((-1.2, -2.6), (1.3, 3.3), (-2.9, 3.0)):
        for _ in range(5): s.add(dw, stick(R, (x + R.uniform(-0.4, 0.4), 0.03, z + R.uniform(-0.2, 0.2)), (x + R.uniform(-0.4, 0.4), 0.04, z + R.uniform(-0.2, 0.2)), 0.025, 0.05, 5, 3))
    # more salvage: blankets spread flat, nets, and wrack blown in
    s.add(sa.M('sl_blanket', mode='cloth'), cloth_sheet(1.6, 1.2, lambda x, z: 0.012 + 0.02 * np.abs(noise2(x * 3, z * 3, 5) - 0.5) * 2, 10, 8, sa.sub(3, 2, 2)), xf(0.6, 0, -0.6, 0.3))
    s.add(sa.M('sl_blanket', mode='cloth'), cloth_sheet(1.3, 1.0, lambda x, z: 0.012 + 0.02 * np.abs(noise2(x * 3, z * 3, 6) - 0.5) * 2, 10, 8, sa.sub(0, 2, 2)), xf(-1.2, 0, 1.4, -0.4))
    for (x, z, k, w) in ((0.3, 2.6, 0, 0.9), (-0.6, 2.2, 3, 0.8), (1.0, 1.0, 2, 1.1), (2.6, -1.8, 3, 1.0), (-2.8, 0.9, 1, 0.7), (5.5, 1.2, 3, 1.0)):
        s.add(sa3.dec('sl_wrack', 0.95), quad((-w / 2, 0, w / 2), (w, 0, 0), (0, 0, -w), uv=sa3.sub(k, 2, 2)), xf(x, 0.015, z, x * 2))
    with s.at_wall(1.3, -3.5): s.add(sa3.M('sl_wrack', mode='cut'), hanging(1.3, 1.3, 3, 3, 0.05, uv=sa3.sub(2, 2, 2)), T(0, 2.5, 0.08))
    with s.at_wall(-3.5, 1.0): s.add(sa3.M('sl_wrack', mode='cut'), hanging(1.2, 1.2, 4, 3, 0.05, uv=sa3.sub(2, 2, 2)), T(0, 2.5, 0.08))
    s.put('sl_twigs', 2.9, 0, -2.6, 1, 1.0, lod=1); s.put('sl_twigs', -3.3, 0, 3.0, 2, 0.9, lod=1)
    s.put('sl_woodpile2', 3.5, 0, -2.1, W_, 0.8)
    s.put('wstool', 1.1, 0, -2.6); s.put('sack', 3.4, 0, -2.4, 0.2, 1.2)
    s.scatter(['tin', 'can', 'tin'], 0.9, -3.0, 3.2, -2.7, 4)
    # store room
    for i, z in enumerate((-0.4, 0.5, 1.4, 2.3)): s.put('sl_drum2' if i != 1 else 'sl_drum', 7.8, 0, z, W_ + i * 0.3 if i != 1 else W_)
    s.put('sl_drum2', 7.8, 1.0, -0.4, 1, 0.9)
    with s.at_wall(5.5, -1.5): s.shelving(-1.2, 1.2, 2.0, 0.4, 4, steel('#6a6a66'), ['tin', 'can', 'ammobox', 'tin', 'sl_packets'], gap=(0.05, 0.2))
    s.put('mjerry', 5, 0, 2.55, 1, 1.2); s.put('sl_watercan', 6.3, 0, 2.55); s.put('woodstove', 7.0, 0, -1.4, 0.3, 0.7); keep(s, 'blanketnest')
    s.put('lantern', 5.5, 1.02, -1.6, 0, 1.2); s.lamp(5.8, 1.8, 0.3, '#ffb070', 1.6, r=6)
    s.stack('ration', 6.9, 2.5, 3, 0.1)
    # slit and door
    with s.at(-3.8, 0, 0, E_):
        s.quad(lampglow('#8090b0', 1.2), (-1.0, 1.6, -0.6), (2.5, 0, 0), (0, 0.3, 0)); s.wash((0.25, 1.75, 0.3), 2.5, 0.3, (0, -0.4, 1), '#7890c8', 2.5, vol=1.0)
        for x in np.arange(-0.8, 1.5, 0.4): s.rod(rust, (x, 1.6, -0.2), (x + 0.02, 1.9, -0.2), 0.012, 5)
        with s.group('day'): s.quad(lampglow('#e0e8f0', 4), (-1.0, 1.6, -0.58), (2.5, 0, 0), (0, 0.3, 0))
    with s.at(0, 0, 3.8, N_):
        s.quad(lampglow('#60708a', 0.8), (-0.65, 0, -0.6), (1.3, 0, 0), (0, 2.05, 0)); s.floor(Mat('sand', '#707070', mode='std'), -0.65, -0.6, 0.65, 0)
        with s.group('day'): s.quad(lampglow('#f0e0c8', 3), (-0.65, 0, -0.58), (1.3, 0, 0), (0, 2.05, 0))
        s.wash((0, 1.1, 0.2), 1.2, 1.8, (0, -0.2, 1), '#7088c0', 1.4, vol=0.8)
    s.hide('day'); s.spotmark('day', -2.5, 1.8, 0.2); s.spotmark('wall', 3.78, 1.4, -2.6, W_)
    s.beams(Mat('concrete', '#5a5a58'), -3.8, -3.8, 3.8, 3.8, H, 2.5, 0.3, 0.16)
    s.pipes((3.65, 2.3, -3.8), (3.65, 2.3, 3.8), 2, 0.04, [rust, steel('#6a6a66')])
    with s.at_wall(3.5, -2.6): s.decal('crack1', 0, 1.4, 2.5, a=0.8)
    # exposed rebar and spalled patches
    for (x, z) in ((-1.0, 3.5), (3.5, 3.3), (1.2, 3.5)):
        with s.at_wall(x, z):
            for k in range(4): s.rod(rust, (-0.3 + k * 0.2, 1.9 + (k % 2) * 0.1, 0.02), (-0.28 + k * 0.2, 2.4, 0.03), 0.01, 4)
            s.decal('ruststain', 0, 2.1, 1.0, a=0.8)
    # drifts of sand
    sand = Mat('sand', '#8a8a8c', mode='std')
    def drift_(x, z, rx, rz, h):
        f = lambda a, b: h * np.clip(1 - np.hypot(a / rx, b / rz), 0, 1) ** 1.5 * (0.8 + 0.4 * noise2(a * 2 + x, b * 2 + z, 3)) - 0.01
        m = cloth_sheet(rx * 2, rz * 2, f, 10, 10); m.UV = m.P[:, [0, 2]]; s.add(sand, m, T(x, 0, z), lit='vl')
    for a in ((0, 3.6, 1.6, 1.2, 0.12), (-3.6, 3.6, 1.2, 1.2, 0.3), (3.7, -3.7, 1.0, 1.0, 0.25), (3.7, 0.5, 0.8, 1.5, 0.08), (5.5, 0.5, 1.5, 1.2, 0.05), (-3.7, 0.3, 0.7, 1.2, 0.12), (1.5, 3.7, 1, 0.6, 0.15)): drift_(*a)
    s.grime(16, a=0.7, floor=('damp', 'stain', 'crack1'), fn=8)
    s.weather('motes', 80, '#ffb080', 6)
    s.roomprobe()
    s.cams(((0.9, 1.6, 3.0), (-1, 0.8, -3)), ((-1, 1.6, 0), (7, 1, 0.5)))
