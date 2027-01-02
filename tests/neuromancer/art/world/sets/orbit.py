# Orbit: Zion cluster, the Founders' chamber, Marcus Garvey and Haniwa.
from tk import *
from orbitkit import *
import orbitkit as ok, orbitart as oa, orbitgeo as og
from orbitkit2 import lux, ribbon, pad, padded_rail

RASTA = ['#b02a20', '#d8a820', '#2a7a3a']
SALVAGE = [Mat('rcorr'), Mat('corr', '#6a7068'), Mat('corr', '#8a9098'), Mat('gpaint'), Mat('sheet', '#8a3a2a'), Mat('sheet', '#a08030'), Mat('sheet', '#3a6a48'), Mat('sheet', '#3a5a7a'), Mat('hull2', '#8a8478'), Mat('hull2', '#6a7a80')]


@world('garvey')
def garvey(s):
    R = s.R; s.sound('ship', 'space'); s.nook(); s.h = 2.8; s['camAreas'] = [[-1.3, -4.4, 1.3, 4.4]]; s['floatY'] = 0.3
    s.vol = (-1.9, 0, -5, 1.9, 3.2, 5); s.cell = 0.18; s.xk = 1.3
    s.mood('tech', wear=0.8, grime=0.45, rim=['#90b8ff', 0.16], vol=dict(d=0.012), fog=('#0c0e10', 0.006, 0.5), grade=dict(bloom=0.08, contrast=1.1, vig=0.45, sat=1.0))
    r, cy, z0, z1 = 1.95, 1.3, -5.2, 5.0
    frame = enamel('#55564e'); dark = iron('#34363a'); P = lambda a, z, rr=r: hullpt(a, z, rr, cy)
    s.drum(oa.tile('ob_hull', '#d8d4cc'), r, z0, z1, cy, n=48)
    zs = np.arange(-4.5, 4.6, 1.5)
    for z in zs:
        s.rib(frame, r, z, cy, w=0.14, d=0.13, n=40)
        s.rib(dark, r - 0.12, z, cy, w=0.2, d=0.025, n=40, a0=0.9, a1=TAU - 0.9)
    # stringers
    for a in (0.55, 1.2, 1.95, 2.6, -0.35, PI + 0.35):
        with s.ondrum(a, 0, r, cy): s.box(frame, z0, -0.03, 0, z1, 0.03, 0.06, 0, skip='z')
    # patched plates, quilted insulation and foil between the ribs
    patch = [Mat('padding', '#8a8070'), Mat('foil', '#c0a070'), Mat('sheet', '#6a3a2c'), Mat('padding', '#5c6a5c'), Mat('sheet', '#4a5c58'), Mat('foil', '#a8a8a8'), Mat('sheet', '#8a7a50')]
    for i, z in enumerate(zs[:-1]):
        for _ in range(4):
            a = R.uniform(-0.5, 3.4); wd = R.uniform(0.25, 0.55); q = R.uniform(0.12, 0.5)
            skin(s, R.choice(patch).but(cast=False), r - 0.03 - _ * 0.008, a, a + wd, z + q, z + 1.4 - R.uniform(0, 0.4), cy)
            if R.random() < 0.6:
                with s.ondrum(a + wd, z + 0.7, r - 0.04, cy): strip(s, (-0.3, 0, 0.005), (0.3, 0.03, 0.005), 0.06, R.choice(['#9a9a96', '#b8a070', '#3a3a3a']))

    # deck: mismatched plates over a grated trench
    s.floor(Mat('deckplate', '#5e5e58'), -1.5, z0, 1.5, z1)
    s.floor(Mat('grate', '#4a4a46'), -0.42, z0, 0.42, z1, 0.012)
    for sx in (-1, 1): s.box(dark, sx * 0.42, 0, z0, sx * 0.47, 0.025, z1, 0.005)
    for z in np.arange(-4.8, 4.8, 1.2): s.box(dark, -0.42, 0, z, 0.42, 0.02, z + 0.05, 0)
    for (x, z, w, d, c) in ((0.8, 1.2, 0.5, 0.7, '#6a5a48'), (-0.85, -2.6, 0.55, 0.6, '#4a5a54'), (0.1, 2.9, 0.6, 0.5, '#70706a'), (-0.8, 3.6, 0.5, 0.8, '#7a4a3a')):
        with s.at(x, 0, z, R.uniform(-0.1, 0.1)):
            s.box(Mat('sheet', c), -w / 2, 0, -d / 2, w / 2, 0.02, d / 2, 0.004, skip='y')
            strip(s, (-w / 2 - 0.05, 0.024, -d / 2), (w / 2 + 0.05, 0.024, -d / 2 + 0.03), 0.06, n=(0, 1, 0))
    for z in (-3, 0, 3): s.handrail(enamel('#b89020'), (0.9, 0, z - 0.3), (0.9, 0, z + 0.3), (0, 0.07, 0))
    # cables snaking along the deck edge, taped down
    for sx in (-1, 1):
        loom(s, [(sx * 1.0, 0.03, -4.4), (sx * 0.95, 0.03, -2), (sx * 1.05, 0.03, 0.5), (sx * 0.92, 0.03, 2.5), (sx * 1.0, 0.03, 4.6)], 4, 0.014, 0.035, 5 + sx, ties=6)
    loom(s, [(1.3, 0.03, -2.0), (0.7, 0.025, -1.2), (0.0, 0.03, -0.9), (-0.7, 0.025, -1.1), (-1.3, 0.03, -1.3)], 3, 0.012, 0.03, 9)
    for x in (-0.5, 0.3): strip(s, (x, 0.05, -1.25), (x + 0.05, 0.05, -0.8), 0.07, n=(0, 1, 0))

    # ---- flight deck
    s.space(earth=(0.25, -0.25, -1), sun=(-0.7, 0.45, -0.2), dist=10, R=4.2)
    pink = enamel('#a8487a'); pink2 = enamel('#8a4068')
    with s.at(0, cy, z0):
        s.bulkhead(oa.tile('ob_hull', '#c8c4bc'), r + 0.05, [(0, 0.85, 0.62)], 0.2, 48)
        s.porthole(0, 0.85, 0.62, enamel('#5a5a52'), 0.3)
        s.ext(dark, circle(0.95, 40), 0.08, 0, 0.85, 0, holes=[circle(0.76, 40)], bev=0.02)
        # caulk squeezed from the gaskets like imitation seaweed
        ck = Mat('plain', '#b8b090', 0.3, x=0.8)
        for i in range(26):
            a = R.uniform(0, TAU); rr = R.choice([0.78, 0.95]); p = A((math.cos(a) * rr, 0.85 + math.sin(a) * rr, 0.1)); o = A((math.cos(a), math.sin(a), 0))
            L_ = R.uniform(0.06, 0.3); t = np.linspace(0, 1, 6)[:, None]
            Q = p + o * t * L_ * 0.5 + A((0, -1, 0.3)) * t * L_ + np.sin(t * 7 + i) * 0.015
            s.tube(ck, Q, np.linspace(0.022, 0.006, 6), 5, caps=False)
        s.wash((0, 0.85, 0.35), 1.2, 1.2, (0, -0.25, 1), '#7aa8ff', 3.2, vol=0.6)
    with s.at(0, 0, z0 + 0.05):
        # main console, sprayed hot pink
        sideext(s, pink, [(0, 0), (0.6, 0), (0.6, 0.68), (0.85, 0.78), (0.85, 0.86), (0.45, 1.05), (0.3, 1.42), (0, 1.45)], 2.3, bev=0.02)
        for j, x in enumerate((-0.72, 0, 0.72)):
            slope(s, oa.M('ob_gauges' if j != 1 else 'ob_breakers'), (0.83, 0.87), (0.47, 1.045), 0.64, 0.006, (0.05, 0.1 + j * 0.2, 0.95, 0.6 + j * 0.2), x)
            slope(s, oa.scr('ob_screens', 1.8, x=j * 0.3), (0.43, 1.1), (0.325, 1.37), 0.5 if j != 1 else 0.62, 0.008, art.sub([2, 0, 1][j], 2, 2, 0.01), x)
        for i in range(10): s.cyl(plastic(R.choice(['#c02020', '#d0a020', '#202020', '#d8d8d0'])), -1.0 + i * 0.22, 0.9, 0.78, 0.018, 0.03, 8)
        s.box(pink2, -0.15, 0.95, 0.55, 0.15, 1.02, 0.75, 0.01)
        for x in (-0.06, 0.06): s.rod(steel(), (x, 1.0, 0.65), (x, 1.18, 0.72), 0.01); s.ball(rubber(), x, 1.19, 0.72, 0.03, 8)
        strip(s, (-1.1, 0.5, 0.605), (-0.5, 0.55, 0.605), 0.06); strip(s, (0.6, 0.3, 0.605), (0.9, 0.6, 0.605), 0.06, '#c8b080')
        face(s, 9, 0.3, 0.45, 0.606, 0.2, 0.26); face(s, 5, -0.2, 0.2, 0.606, 0.5, 0.12)
        droop(s, (-1.0, 0.75, 0.7), (-0.2, 0.72, 0.7), 4, 0.25, 0.01, 0.05, 1); droop(s, (0.2, 0.75, 0.7), (1.0, 0.72, 0.7), 4, 0.3, 0.01, 0.05, 2)
        s.wash((0, 1.3, 0.6), 1.8, 0.3, (0, 0.4, 1), '#70ffa0', 0.9)
    for sx in (-1, 1):
        with s.at(sx * 1.5, 0, -4.5, -sx * 0.8):
            sideext(s, pink2 if sx < 0 else enamel('#6a6458'), [(0, 0), (0.5, 0), (0.5, 0.75), (0.68, 0.85), (0.68, 0.92), (0.35, 1.1), (0.25, 1.75), (0, 1.75)], 0.95, bev=0.015)
            slope(s, oa.M('ob_mixer' if sx < 0 else 'ob_bay'), (0.66, 0.93), (0.37, 1.095), 0.85, 0.006, (0, 0.3, 1, 0.8))
            slope(s, oa.M('ob_gauges' if sx < 0 else 'ob_breakers'), (0.345, 1.13), (0.265, 1.7), 0.85, 0.006, (0.05, 0.2, 0.95, 0.85))
            slope(s, oa.lit('ob_leds', 2.2), (0.33, 1.2), (0.3, 1.42), 0.25, 0.012, art.sub(3 if sx < 0 else 6, 4, 4), 0.25)
            droop(s, (-0.4, 0.85, 0.6), (0.4, 0.85, 0.6), 4, 0.35, 0.01, 0.05, 3 + sx)
            s.wash((0, 1.4, 0.5), 0.7, 0.4, (0, 0, 1), '#ffb060' if sx < 0 else '#60c0ff', 0.6)
        # monitors hung either side of the port
        with s.at(sx * 1.12, 2.12, -4.72, -sx * 0.55, rx=0.2):
            s.put('ob_crt', 0, 0, 0.1, 0, 1.0, tint='#ffb0d0' if sx < 0 else None)
            if sx > 0: screen(s, 3, 0, 0.01, 0.108, 0.4, 0.3, 1.5)
        s.rod(dark, (sx * 1.2, 2.1, -4.9), (sx * 1.3, 2.1, -5.2), 0.03)
        s.put('ob_unit4' if sx < 0 else 'ob_unit5', sx * 1.25, 1.62, -5.15, -sx * 0.2, 0.8)
    # overhead switch panel
    with s.at(0, 2.92, -4.35, rx=1.15):
        s.box(pink2, -0.7, -0.25, -0.15, 0.7, 0.25, 0.05, 0.02)
        s.panel(oa.M('ob_breakers'), -0.35, 0, 0.054, 0.62, 0.42, 0, (0, 0.2, 1, 0.85)); s.panel(oa.M('ob_gauges'), 0.35, 0, 0.054, 0.62, 0.42, 0, (0, 0.1, 1, 0.75))
        leds(s, 7, 0, 0, 0.058, 0.12, 0.3)
    loom(s, [(-0.6, 2.95, -4.4), (-0.9, 2.7, -4.8), (-1.1, 2.3, -5.0), (-1.2, 1.7, -5.05)], 5, 0.012, 0.04, 11, ties=2)
    loom(s, [(0.6, 2.95, -4.4), (1.0, 2.75, -4.7), (1.3, 2.3, -4.9), (1.45, 1.7, -4.8)], 5, 0.012, 0.04, 12, ties=2)
    s.put('ob_seat', -1.05, 0, -3.85, N_ + 0.8, 0.85, tint='#8a8078')
    # key on the pilot's station from the side
    with s.ondrum(0.75, -3.3, r - 0.05, cy): worklight(s, 0, 0, 0, 3000, 0.01)
    s.key((1.25, 2.45, -3.0), (0, 1.6, -3.2), 3200, 2.2, 70, vol=0.5)

    # ---- deck station
    with s.at(1.78, 0, -2.2, W_):
        s.box(Mat('sheet', '#6a6e70'), -0.8, 0.8, -0.2, 0.8, 0.85, 0.72, 0.01)
        s.box(dark, -0.8, 0.74, 0.68, 0.8, 0.8, 0.72, 0.005)
        for o in (-0.65, 0.65): s.beam(frame, (o, 0.35, 0.0), (o, 0.8, 0.65), 0.04)
        s.box(enamel('#4a4c48'), -0.85, 0.85, -0.2, 0.85, 2.25, 0.12, 0.02)
        s.callscreen(0, 1.57, 1.0, 0.66, 0.12, 'data0', '#60ffb0', 1.4, enamel('#3a3c40'), 0.08)
        s.rectframe(enamel('#6a6458'), 0, 1.57, 1.1, 0.76, 0.04, 0.1, 0.12)
        s.panel(oa.M('ob_bay'), -0.72, 1.57, 0.125, 0.22, 0.8, 0, (0.3, 0, 0.6, 1)); s.panel(oa.M('ob_mixer'), 0.72, 1.57, 0.125, 0.22, 0.8, 0, (0.1, 0, 0.4, 1))
        leds(s, 4, 0.72, 1.3, 0.13, 0.18, 0.12); leds(s, 9, -0.72, 1.85, 0.13, 0.16, 0.12)
        for i in range(5): face(s, [2, 10, 3, 11, 15][i], -0.6 + i * 0.3, 1.02, 0.125, 0.26, 0.2)
        leds(s, 2, -0.3, 2.12, 0.125, 0.3, 0.14, 1.6, 'pulse'); face(s, 1, 0.3, 2.12, 0.125, 0.2, 0.2); text(s, 'CRAY', 0, 2.12, 0.125, 0.09)
        strip(s, (-0.62, 1.9, 0.235), (-0.45, 2.02, 0.235), 0.05); strip(s, (0.45, 1.13, 0.235), (0.62, 1.24, 0.235), 0.05, '#c8b080')
        face(s, 9, 0.68, 1.62, 0.135, 0.14, 0.18); face(s, 8, -0.7, 1.5, 0.135, 0.13, 0.13)
        s.rig(-0.05, 0.85, 0.45)
        s.put('hosaka', 0, 0, 0.4, 0, 1.0)
        s.put('ob_unit3', -0.55, 0.4, 0.1); s.put('ob_bag1', 0.55, 0.35, 0.05)
        loom(s, [(0.45, 0.9, 0.4), (0.75, 0.95, 0.3), (0.88, 1.5, 0.2), (0.8, 2.3, 0.1)], 4, 0.01, 0.03, 21, ties=2)
        loom(s, [(-0.45, 0.88, 0.45), (-0.8, 0.8, 0.5), (-0.7, 0.4, 0.4), (-0.2, 0.5, 0.3)], 3, 0.01, 0.03, 22)
        strip(s, (-0.3, 0.853, 0.62), (0.2, 0.853, 0.64), 0.05, n=(0, 1, 0))
        # a clamp lamp over the desk
        s.pipe(dark, [(-0.8, 2.2, 0.1), (-0.8, 2.35, 0.5), (-0.6, 2.3, 0.6)], 0.012)
        with s.at(-0.6, 2.3, 0.6, rx=PI / 2): s.put('ob_lamp', 0, 0, 0, 0, 0.8)
        s.key((-0.6, 2.15, 0.6), (0, 0.85, 0.45), 2700, 1.6, 80)
    s.put('ob_rack1', 1.5, 0, -3.45, W_ + 0.2, 0.9)

    # ---- the scrubber
    s.put('ob_scrubber', -1.62, 0, -1.55, E_, 1.0)
    hose(s, [(-1.62, 2.1, -1.2), (-1.55, 2.45, -1.15), (-1.2, 2.68, -0.8), (-1.08, 2.66, 0.0), (-1.0, 2.8, 0.75), (-1.05, 2.68, 1.5), (-1.0, 2.8, 2.25), (-1.08, 2.7, 3.0), (-1.0, 2.8, 3.75), (-0.9, 2.8, 5.0)], 0.1, Mat('foil', '#8a867c', r=0.5), 0.06)
    s.pipe(steel('#8a8478'), [(-1.62, 2.1, -1.6), (-1.62, 2.5, -1.6), (-1.5, 2.6, -2.0), (-1.45, 2.6, -4.0), (-1.2, 2.7, -5.2)], 0.07)
    for z in (-2.6, -3.6): s.cyl(dark, -1.45, 2.6, z, 0.09, 0.05, 12, axis='z')
    s.pipe(metal('#b87333'), [(-1.7, 1.0, -2.25), (-1.7, 1.0, -2.6), (-1.55, 0.1, -2.6)], 0.03)
    with s.at(-1.85, 0, -3.0, E_):
        s.put('ob_manifold', 0, 1.75, 0); s.put('ob_tanks', 0.05, 0.75, 0.05, 0, 0.9); s.put('ob_unit1', -0.1, 2.35, 0.25)
    # warm practical over the scrubber keys the people who talk in front of it
    with s.ondrum(PI - 0.95, -0.6, r - 0.12, cy): worklight(s, 0, 0, 0, 2600, 0.01)
    s.key((-0.95, 2.55, -0.5), (-0.4, 1.5, -1.6), 2700, 2.4, 75, vol=0.5)
    s.lamp(-1.0, 1.2, -2.4, '#ff9040', 0.35, r=2.5, key=False)

    # ---- port side living
    s.put('ob_web', -1.45, 0.75, 0.75, 0, 1.0)
    with s.at(-1.9, 0, 0.75, E_):
        cloth_hang(s, oa.M('ob_cloth0', '#c8b8a8', mode='cloth'), 0.2, 2.15, 0.12, 1.5, 1.2, 3, folds=5, depth=0.03)
        s.put('ob_bag0', -0.5, 0.35, 0.3); s.put('ob_bag3', 0.1, 0.3, 0.35); s.put('ob_bag2', 0.7, 0.33, 0.3)
        s.put('ob_coil', -1.05, 1.9, 0.05)
    with s.ondrum(PI - 0.62, 1.3, r - 0.1, cy): worklight(s, 0, 0, 0, 2300, 1.3, r=3.5)
    with s.at(-1.88, 0, 2.75, E_):
        s.box(Mat('sheet', '#5a5c58'), -0.6, 0.9, -0.1, 0.6, 2.1, 0.06, 0.01)
        s.panel(oa.M('ob_mural0'), 0, 1.5, 0.065, 1.1, 1.1); s.put('ob_tools', 0.0, 0.62, 0.25)
    s.put('ob_suit', -1.85, 1.45, 3.85, E_, 0.95); s.put('ob_bag4', -1.7, 2.25, 3.9, E_, 0.8)
    s.put('cargo3', -1.35, 0, 2.75, 1.4, 0.9)

    # ---- starboard side
    with s.at(1.9, 0, 0.0, W_):
        fillwall(s, -1.15, 1.15, 0.75, 2.05, UNITS + ['ob_tools'], 0.04, 0.05, 0.05)
        s.box(dark, -1.2, 0.68, -0.2, 1.2, 0.72, 0.4, 0.005)
        for x in (-0.8, 0, 0.8): s.put(R.choice(BAGS), x, 0.4, 0.3)
        loom(s, [(-1.3, 2.15, 0.3), (0, 2.05, 0.35), (1.3, 2.15, 0.3)], 5, 0.012, 0.04, 31, ties=3)
    s.put('ob_web', 1.45, 0.8, 2.45, PI, 1.0, tint='#c0c8d0')
    with s.at(1.88, 0, 2.45, W_):
        s.box(Mat('sheet', '#4a5a50'), -0.9, 1.15, -0.1, 0.9, 2.1, 0.06, 0.01)
        s.panel(oa.M('ob_mural1'), -0.4, 1.62, 0.065, 0.9, 0.9); s.put('ob_unit5', 0.5, 1.75, 0.06); s.put('ob_unit6', 0.5, 1.38, 0.06)
        for x in (-0.5, 0.4): s.put(R.choice(BAGS), x, 0.38, 0.3)
    s.put('ob_cab1', 1.5, 0, 4.2, W_ - 0.3, 0.75); s.put('ob_cab2', 1.5, 0.525, 4.2, W_ - 0.2, 0.75)

    # ---- shoulders packed with gear
    for i, z in enumerate(zs[:-1]):
        for side in (0, 1):
            for j in range(2):
                a = (0.62 + j * 0.36) if side == 0 else PI - (0.62 + j * 0.36)
                zz = z + 0.42 + (j % 2) * 0.62 + R.uniform(-0.08, 0.08)
                if side == 1 and -2.4 < zz < -0.7: continue
                if side == 1 and j == 1: continue
                if side == 0 and -3.1 < zz < -1.3 and j == 0: continue
                n = R.choice(UNITS if (i + side) % 2 == 0 or z < 0 else BAGS)
                with s.ondrum(a, zz, r - 0.06, cy): s.put(n, 0, 0, 0, 0, 0.85, rz=R.uniform(-0.05, 0.05))
    # overhead spine: tray, looms and drooping runs
    s.box(dark, -0.25, 3.02, z0, 0.25, 3.05, z1, 0)
    for k, x in enumerate((-0.15, 0.12, 0.45)):
        pts = [(x + R.uniform(-0.04, 0.04), (2.98 if k < 2 else 2.95) - (0.0 if j % 2 == 0 else R.uniform(0.05, 0.16)), z) for j, z in enumerate(np.linspace(z0, z1, 14))]
        loom(s, pts, 5, 0.013, 0.05, 40 + k, k=3, ties=6, sides=4)
    for i in range(9):
        z = R.uniform(-3.5, 4.2); a = R.choice([0.5, 0.9, 2.2, 2.6])
        droop(s, (R.uniform(-0.2, 0.3), 3.0, z), P(a, z + R.uniform(-0.8, 0.8), r - 0.1), 3, R.uniform(0.12, 0.3), 0.009, 0.06, 60 + i)
    for z in (-0.75, 2.25, 3.75):
        droop(s, P(0.95, z - 0.6, r - 0.15), P(2.2, z + 0.5, r - 0.15), 3, 0.22, 0.01, 0.05, int(z * 10) + 50)
    s.rod(enamel('#b89020'), (0.75, 2.72, -3), (0.75, 2.72, 3.5), 0.018)
    for z in (-3, 0, 3.4): s.rod(dark, (0.75, 2.72, z), (0.85, 3.05, z), 0.012)
    # light along the cabin: pools with darkness between
    with s.at(0.0, 3.0, 1.6, rx=PI / 2): worklight(s, 0, 0, 0, 3000, 0.01)
    s.key((0.0, 2.8, 1.6), (-0.2, 0, 1.2), 3000, 2.6, 85, vol=0.6)
    s.key((0.9, 2.5, 1.4), (-0.4, 1.6, 0.5), 3400, 1.5, 60)
    with s.ondrum(0.95, 1.4, r - 0.3, cy): s.put('ob_lamp', 0, 0, 0)
    with s.at(0.2, 3.0, -1.0, rx=PI / 2): worklight(s, 0, 0, 0, '#a0d0ff', 0.01)
    s.key((0.2, 2.8, -1.0), (0.4, 0, -1.4), '#a8c8ff', 1.3, 80)
    s.fill(0, 1.6, -1.5, '#8090a0', 0.5, 6); s.fill(0, 1.6, 2.5, '#a09080', 0.9, 6)
    with s.at(-0.3, 3.0, 3.6, rx=PI / 2): worklight(s, 0, 0, 0, 2600, 0.01)
    s.key((-0.3, 2.8, 3.6), (0.3, 0.5, 3.4), 2600, 3.0, 95)
    s.key((0.3, 2.7, 3.4), (-1.6, 1.2, 3.9), '#ffd0a0', 1.6, 60); s.key((-0.2, 2.6, 3.2), (0, 1.3, 5.0), '#ffc890', 1.4, 70, key=False)
    s.key((-0.9, 2.6, 0.3), (1.5, 1.3, 2.4), '#a8c8ff', 1.3, 70, key=False)
    with s.at(0.1, 3.0, 0.3, rx=PI / 2): worklight(s, 0, 0, 0, 3000, 0.01)
    s.key((0.7, 2.7, 0.2), (-0.4, 1.5, 0.6), '#ffe0c0', 1.6, 65); s.key((0.8, 2.6, 0.6), (0.2, 0, 0.2), 3000, 1.5, 90, key=False)
    with s.ondrum(0.5, -0.9, r - 0.3, cy): s.put('ob_lamp', 0, 0, 0)
    s.lamp(1.2, 2.2, -0.9, 2800, 0.8, r=3); s.wash((0.6, 2.3, 0.2), 1.6, 0.4, (1, -0.8, 0), 3200, 1.4, key=False); s.lamp(0.6, 2.2, 2.6, '#ffc890', 0.7, r=3.5, key=False)

    # ---- aft lock
    with s.at(0, cy, z1, N_):
        s.bulkhead(oa.tile('ob_hull', '#c8c4bc'), r + 0.05, (), 0.2, 48); s.put('hatch', 0, 0, 0, 0, 0.95)
        s.box(dark, -0.25, 1.15, 0, 0.25, 1.32, 0.06, 0.01); s.box(lampglow('#ff3020', 6), -0.2, 1.19, 0.06, 0.2, 1.28, 0.1, 0); s.lamp(0, 1.15, 0.45, '#ff4028', 0.6, r=4)
        text(s, 'LOCK 2', 0, 1.5, 0.01, 0.16, '#d8c060')
        s.put('ob_unit2', 1.4, 0.3, 0.02, 0, 0.8); s.put('ob_unit0', 1.4, -0.2, 0.02, 0, 0.8); s.put('ob_coil', -1.4, 0.6, 0.02)
        s.put('extinguisher', 1.35, -1.0, 0.25, 0, 0.8)
    s.drift(['can', 'mug', 'cassette'], (-0.9, 2.3, 0, 0.9, 2.6, 3.5), 3)
    s.fdecal('oil', 0.6, -1.5, 1.0, a=0.6, y=0.02); s.fdecal('stain', -0.6, -3, 1.0, a=0.6, y=0.02); s.fdecal('dirt', 0.3, 3.5, 1.4, a=0.5, y=0.02)
    s.probe(0, 1.4, -2, (-1.9, 0, z0, 1.9, 3.2, 0)); s.probe(0, 1.4, 2.5, (-1.9, 0, 0, 1.9, 3.2, z1))
    s.cams(((0.5, 1.7, 3.8), (0, 1.3, -4)), ((-0.6, 1.7, -1.6), (1.6, 1.3, -2.3)), ((0.3, 1.6, -2.5), (-0.3, 1.2, 4)))


def shack(s, x, z, ry, w, d, h, seed, mats, k=1.0, mural=None, y=0.0, lit_=True):
    """A lean-to dwelling knocked together from salvage. Front faces local +z; origin at front centre on the floor."""
    R = random.Random(seed); fr = wood('#5a4634')
    with s.at(x, y, z, ry):
        hw = w / 2
        # front wall of mismatched sheets around a doorway
        dx = R.uniform(-hw + 0.8, hw - 0.8); dw = 1.0
        for (a, b) in ((-hw, dx - dw / 2), (dx + dw / 2, hw)):
            c = a
            while c < b - 0.05:
                e = min(b, c + R.uniform(0.6, 1.3)); m = R.choice(mats); t = R.uniform(0.0, 0.05)
                s.box(m, c, 0, -0.06, e + 0.03, h + R.uniform(-0.05, 0.1), t, 0, skip='zy')
                if R.random() < 0.5: s.box(R.choice(mats), c + 0.1, R.uniform(0.2, 1.2), t, e - 0.05, R.uniform(1.6, 2.3), t + 0.03, 0, skip='z')
                c = e
        s.box(R.choice(mats), dx - dw / 2, 2.05, -0.06, dx + dw / 2, h, 0.02, 0, skip='z')
        for sx in (-1, 1): s.box(fr, dx + sx * dw / 2 - 0.05, 0, -0.05, dx + sx * dw / 2 + 0.05, 2.1, 0.08, 0)
        s.box(fr, dx - dw / 2 - 0.1, 2.02, -0.05, dx + dw / 2 + 0.1, 2.12, 0.09, 0)
        # interior
        inner = Mat('ply', '#8a7a68')
        s.wallq(inner, -hw, -d, hw, -d, 0, h + 0.4); s.wallq(inner, -hw, 0, -hw, -d, 0, h + 0.4); s.wallq(inner, hw, -d, hw, 0, 0, h + 0.4)
        s.wallq(inner, -hw, -d, -hw, 0, 0, h + 0.4); s.wallq(inner, hw, 0, hw, -d, 0, h + 0.4)
        s.floor(Mat('planks', '#8a8070'), -hw, -d, hw, 0, 0.02)
        cloth_hang(s, oa.M(f'ob_cloth{seed % 4}', '#b0a090', mode='cloth'), dx - 0.25, 2.02, -0.02, 0.55, 1.9, seed, folds=3, depth=0.05, sag=0.02, nx=12, ny=5)
        s.panel(oa.M(f'ob_cloth{(seed + 1) % 4}', '#a09080'), dx, 1.3, -d + 0.02, 1.6, 1.4)
        if lit_:
            s.ball(lampglow('#ffb060', 8), dx + 0.2, 1.9, -d * 0.5, 0.05, 6); s.lamp(dx + 0.2, 1.8, -d * 0.5, 2300, 1.6 * k, r=4, key=False)
        # sloping roof
        q = [(-hw - 0.2, h, 0.5), (hw + 0.2, h + R.uniform(-0.1, 0.15), 0.5)]
        n = max(2, int(w / 1.1))
        for i in range(n):
            a = -hw - 0.2 + i * (w + 0.4) / n; m = quad((a, h - 0.05 + (i % 2) * 0.03, 0.55 + R.uniform(-0.1, 0.1)), ((w + 0.4) / n + 0.05, 0, 0), (0, 0.6, -d - 0.6))
            two(s, R.choice(mats[:4]), m)
        for sx in (-1, 1): s.beam(fr, (sx * (hw - 0.05), 0, 0.4), (sx * (hw - 0.05) + R.uniform(-0.05, 0.05), h, 0.4), 0.09, bev=0)
        s.beam(fr, (-hw, h - 0.08, 0.4), (hw, h - 0.08, 0.4), 0.08, bev=0)
        # dressing on the wider side
        side = (dx + dw / 2 + hw) / 2 if dx < 0 else (dx - dw / 2 - hw) / 2; sw = ((hw - dx - dw / 2) if dx < 0 else (hw + dx - dw / 2))
        if sw > 1.0:
            if mural is not None: q_ = min(sw - 0.2, 1.9); s.panel(oa.M(f'ob_mural{mural}', '#d0c8c0'), side, 1.35, 0.1, q_, q_)
            else:
                s.box(fr, side - 0.5, 1.1, 0.05, side + 0.5, 1.9, 0.12, 0); s.panel(lampglow('#ffb868', 1.6), side, 1.5, 0.125, 0.85, 0.65)
                for o in (-0.2, 0, 0.2): s.box(fr, side + o - 0.02, 1.15, 0.12, side + o + 0.02, 1.85, 0.15, 0)
                if lit_: s.lamp(side, 1.5, 0.6, 2400, 0.8 * k, r=4, key=False)
        if lit_:
            s.rod(wire(), (dx + 0.7, h - 0.1, 0.4), (dx + 0.7, h - 0.4, 0.4), 0.006, 3); s.ball(lampglow('#ffc070', 10), dx + 0.7, h - 0.45, 0.4, 0.045, 6)
            s.lamp(dx + 0.7, h - 0.55, 0.55, 2400, 1.5 * k, r=5)


@world('zion', share={'night': ''})
def zion(s):
    R = s.R; night = s.v == 'night'; s.sound('zion', 'dub'); H = 7.0; s.hall(6, 0.4)
    k = 0.05 if night else 1.0; kk = 0.35 if night else 1.0
    s.mood('grimy', wear=0.9, grime=0.5, fog=('#080a12' if night else '#140e08', 0.006, 0.5), vol=dict(d=0.008), rim=['#6080ff' if night else '#ffb060', 0.16],
           emit=0.45 if night else 1.0, grade=dict(bloom=0.08, contrast=1.1, vig=0.45, sat=0.9))
    s.xk = 0.38 if night else 1.15; s.subdiv = 2.5
    X, Z0, Z1 = 12.5, -14.0, 12.0
    s.shell(Mat('deckplate', '#5c5850'), Mat('rcorr', '#8a8a8a'), Mat('corr', '#403c38'), h=H, pad=0, areas=[(-X, Z0, X, Z1)])
    frame = enamel('#44423c')
    SALV = [Mat('rcorr'), Mat('corr', '#6a7068'), Mat('corr', '#7a5a48'), Mat('corr', '#4a6a58'), Mat('sheet', '#8a3a2a'), Mat('sheet', '#a08030'), Mat('sheet', '#3a6a48'), Mat('sheet', '#3a5a7a'), Mat('planks', '#a09080'), oa.tile('ob_hull'), Mat('ply', '#b0a090')]
    # hull: big irregular welded plates
    for w in s.walls:
        with w:
            x = -w.half
            while x < w.half - 0.1:
                e = min(w.half, x + R.uniform(1.8, 3.6)); y = 0
                while y < H - 0.1:
                    t = min(H, y + R.uniform(1.5, 3.2)); dd = R.uniform(0.03, 0.2)
                    s.box(R.choice(SALV[:8] + [SALV[9]] * 3), x, y, 0, e, t, dd, 0, skip='z')
                    if R.random() < 0.3 and y > 2:
                        i = R.randrange(8); s.panel(oa.dec('ob_scrawl', 0.7, R.choice(['#d8d0b0', '#d0a020', '#c04030', '#50a060'])), (x + e) / 2, (y + t) / 2, dd + 0.01, 1.1, 1.1, 0, art.sub(i, 4, 2))
                    y = t
                x = e
            for x in np.arange(-w.half + 3, w.half - 1, 5):
                s.box(frame, x - 0.15, 0, 0, x + 0.15, H, 0.4, 0, skip='zy'); s.beam(frame, (x, H - 1.8, 0.3), (x, H - 0.3, 1.8), 0.22, bev=0)
    for z in np.arange(-12, 12, 4): s.ibeam((-X, H - 0.3, z), (X, H - 0.3, z), 0.5, Mat('sheet', '#3a3834'))
    s.duct((-5, 6.0, Z0), (-5, 6.0, Z1), 0.9, 0.6); s.pipes((6, 6.1, Z0), (6, 6.1, Z1), 3, 0.09, [steel('#7a6a58'), enamel('#5a6a60'), enamel('#8a3a2a')])

    # ---- floor: a patchwork of plates, planks and mats
    fl = [Mat('planks', '#9a8a78'), Mat('sheet', '#5a5a54'), Mat('sheet', '#6a5040'), oa.tile('ob_hull', '#b0b0b0'), Mat('grate', '#555550'), Mat('ply', '#8a7a68')]
    for i in range(34):
        x, z = R.uniform(-9, 9), R.uniform(-12, 10); w, d = R.uniform(1.2, 3.2), R.uniform(1.0, 2.6)
        with s.at(x, 0, z, R.choice([0, 0, PI / 2]) + R.uniform(-0.06, 0.06)): s.box(R.choice(fl), -w / 2, 0, -d / 2, w / 2, 0.006 + i * 0.0004, d / 2, 0, skip='y')
    # worn painted walkway from the entrance
    for i in range(3):
        s.box(Mat('grate', '#6a665e'), -0.7, 0, 4.2 + i * 2.0, 0.7, 0.03, 6.1 + i * 2.0, 0, skip='y')
    mat_on_floor(s, 'ob_cloth0', -7.6, -3, 2.0, 3.0, 0.05, 0.02); mat_on_floor(s, 'ob_cloth2', 7.6, 1.2, 2.6, 3.2, -0.08, 0.02)
    mat_on_floor(s, 'ob_cloth1', -7.8, 4.5, 2.2, 2.6, 0.1, 0.02); mat_on_floor(s, 'ob_cloth3', 7.8, -6.5, 2.0, 2.4, 0.2, 0.02); mat_on_floor(s, 'ob_cloth3', 4.5, 7.5, 2.4, 1.8, 0.3, 0.02)
    mat_on_floor(s, 'ob_cloth1', -3.2, -9.5, 2.4, 2.0, -0.2, 0.02)

    # ---- the strung cables and battered yellow sheets
    for bi, b in enumerate(s.L['blocks'][:3]):
        cx, cz, w, d = centre(b); a, e = (A((b[0], cz)), A((b[2], cz))) if w > d else (A((cx, b[1])), A((cx, b[3])))
        dv = e - a; Ln = float(np.linalg.norm(dv)); u = dv / Ln; ry = math.atan2(-dv[1], dv[0]); top = 2.9
        n = max(2, round(Ln / 2.2)); sw = Ln / n
        with s.at(cx, 0, cz, ry):
            for i in range(n):
                x = -Ln / 2 + (i + 0.5) * sw; t = (i + 0.5) / n; sag = 0.18 * 4 * t * (1 - t)
                hh = R.uniform(2.45, 2.65); uv = (0, 0, 1, 1) if i % 2 else (1, 0, 0, 1)
                v_ = (bi * 2 + i + 4) % 5; hh = hh - (0.25 if v_ == 3 else 0)
                m = hanging(sw + 0.12, hh, bi * 7 + i, folds=4 + i % 3, depth=0.1, sag=0.14, nx=20, ny=10, pins=2, uv=uv, rag=0.1, flare=0.04)
                two(s, oa.M('ob_sheet', ['#f0e8d8', '#d8c8a0', '#e8e0c8', '#c8c0b0', '#e0c890'][v_], e=0.05), m, xf(x, top - sag - hh, (i % 2) * 0.06, R.uniform(-0.03, 0.03)))
                if v_ in (1, 4):
                    # a woven cloth thrown over the cable
                    cloth_hang(s, oa.M(f'ob_cloth{(bi + i) % 4}', '#ffffff', mode='cloth', e=0.1), x + 0.2, top - sag + 0.02, 0.24, sw * 0.55, 1.5, bi * 5 + i, folds=4, depth=0.04, sag=0.06, nx=14, ny=6)
                    cloth_hang(s, oa.M(f'ob_cloth{(bi + i) % 4}', '#ffffff', mode='cloth', e=0.1), x + 0.2, top - sag + 0.02, -0.2, sw * 0.55, 1.1, bi * 5 + i + 1, folds=4, depth=0.04, sag=0.06, nx=14, ny=5)
                elif v_ == 2:
                    for sg in (-1, 1):
                        with s.at(x, 0, 0.03, 0 if sg > 0 else PI):
                            for j, c in enumerate(RASTA): s.panel(oa.dec('ob_scrawl', 0.8, c), -0.5 + j * 0.5, 1.7 - (j % 2) * 0.5, 0.16, 0.7, 0.7, 0, art.sub((bi * 3 + j) % 8, 4, 2))
                for o in (-0.45, 0, 0.45): s.cc(steel(), x + o * sw, top - sag - 0.03, 0.03, 0.04, 0.08, 0.04, 0)
            s.cable(wire(), (-Ln / 2 - 0.1, top, 0), (Ln / 2 + 0.1, top, 0), 0.18, 0.012)
            droop(s, (-Ln / 2, top + 0.05, 0), (Ln / 2, top + 0.1, 0), 2, 0.3, 0.01, 0.05, bi)
            for sg in (-1, 1):
                s.cyl(steel('#6a6a6a'), sg * (Ln / 2 + 0.1), 0, 0, 0.03, top + 0.15, 8); s.cyl(steel('#6a6a6a'), sg * (Ln / 2 + 0.1), top - 0.2, 0, 0.036, 0.1, 8, caps='')
                s.cyl(tape('#a03028'), sg * (Ln / 2 + 0.1), 1.2, 0, 0.036, 0.12, 8, caps='')
        for p in (a, e): droop(s, (p[0], top + 0.1, p[1]), (p[0] * 1.3 + R.uniform(-1, 1), H - 0.6, p[1] + R.uniform(-2, 2)), 1, 0.3, 0.01, 0.05, int(p[0] * 10) & 255)

    # ---- projector
    s.put('holotable', 0, 0, -5, 0, 1.1, light=max(k, 0.3)); s.spotmark('holo', 0, 2.1, -5)
    s.add(Mat('grate', '#707070'), disc(1.5, 32), T(0, 0.026, -5)); s.torus(enamel('#b89020'), 0, 0.02, -5, 1.5, 0.025, 32, 4)
    loom(s, [(0.3, 0.04, -5.3), (1.2, 0.04, -7.5), (2.0, 0.04, -10), (3, 0.04, -12.5)], 4, 0.018, 0.05, 3, ties=4)
    loom(s, [(-0.4, 0.04, -4.9), (-3, 0.04, -6.8), (-6.5, 0.04, -6.6), (-9.5, 0.04, -7)], 3, 0.016, 0.04, 4, ties=4)
    loom(s, [(0.2, 0.04, -4.6), (1.5, 0.04, -1), (4.5, 0.04, 4.5), (6, 0.04, 7), (8, 0.04, 10.5)], 3, 0.016, 0.04, 5, ties=5)

    # ---- dwellings around the edge
    shacks = [(-10.0, -9.3, E_, 4.6, 0), (-10.0, 8.4, E_, 3.8, 2), (10.0, -8.6, W_, 4.6, 3), (10.0, 6.6, W_, 4.6, None), (-6.6, -12.7, S_, 5.0, None), (-6.2, 11.0, N_, 4.0, 1)]
    for i, (x, z, ry, w, mu) in enumerate(shacks):
        d = 2.4 if abs(x) > 9.5 else 1.2 if z < 0 else 0.9
        shack(s, x, z, ry, w, d, 2.6 + (i % 3) * 0.2, i + 3, SALV, kk, mu)
    # sleeping bays under the catwalk
    for (sx, za, zb, c) in ((-1, -6.8, 6.3, 0), (1, -6.1, 4.1, 2)):
        with s.at(sx * 12.3, 0, (za + zb) / 2, -sx * PI / 2):
            n = 5; bw = (zb - za) / n
            for j in range(n):
                x = -(zb - za) / 2 + (j + 0.5) * bw
                if j % 2 == 0: cloth_hang(s, oa.M(f'ob_cloth{(j + c) % 4}', '#b0a090', mode='cloth'), x, 3.3, 0.15, bw - 0.2, 2.6, j + c, folds=6, depth=0.06, sag=0.08, nx=24, ny=6)
                else: s.box(SALV[(j * 3 + c) % 8], x - bw / 2, 0, 0, x + bw / 2, 3.4, 0.1, 0, skip='z'); s.panel(oa.M(f'ob_mural{(j + c) % 4}', '#c8c0b8'), x, 1.9, 0.11, 2.0, 2.0)
                if j % 2 == 0: s.put('ob_nest', x, 0, 0.3, 0, 1.0, tint=['#ffffff', '#d0c0a0', '#c0d0c0'][j // 2])
                else:
                    s.put('ob_web', x, 0.75, 0.9, PI / 2, 1.0)
                    for o in (-1.3, 1.3): s.cyl(wood('#6a5040'), x + o, 0, 0.9, 0.04, 1.5, 6)
                s.put(R.choice(['crate', 'ob_drum', 'cargo3', 'duffel']), x + bw / 2 - 0.3, 0, 1.9, R.uniform(0, 3))
                if j % 2 == 0:
                    s.rod(wire(), (x, 3.5, 1.4), (x, 2.5, 1.4), 0.006, 3); s.ball(lampglow('#ffb060', 10), x, 2.45, 1.4, 0.05, 6); s.lamp(x, 2.3, 1.5, 2200, 2.2 * kk, r=5)
            for j in range(n + 1):
                x = -(zb - za) / 2 + j * bw
                if 0 < j < n:
                    with s.at(x, 0, 1.2, PI / 2): cloth_hang(s, oa.M(f'ob_cloth{(j + c + 1) % 4}', '#a89888', mode='cloth'), 0, 2.6, 0, 2.0, 2.3, j * 3 + c, folds=4, depth=0.05, sag=0.15, nx=16, ny=5)
    # upper storey and catwalks
    for sx in (-1, 1):
        s.box(Mat('planks', '#8a7a68'), sx * 9.7, 3.5, -12.5, sx * 12.5, 3.62, 11, 0)
        s.railing(steel('#6a645a'), [(sx * 9.75, -12.5), (sx * 9.75, 11)], 1.0, y=3.62, gap=2.5, mid=1)
        for z in np.arange(-12.5, 11.1, 4.7): s.beam(frame, (sx * 9.8, 0, z), (sx * 9.8, 3.5, z), 0.12, bev=0)
        for j, z in enumerate((-10, -5, 0.5, 6)):
            zz = z + (1.2 if sx > 0 else 0)
            shack(s, sx * 10.9, zz, -sx * PI / 2, 3.8, 1.5, 2.3, 20 + j + (sx > 0) * 5, SALV, kk, (j + (sx > 0)) % 4 if j % 2 else None, y=3.62)
        for j, z in enumerate((-7.5, -2, 3.2, 8.8)):
            with s.at(sx * 9.7, 0, z + sx * 0.6, -sx * PI / 2): cloth_hang(s, oa.M(f'ob_cloth{(j + (sx > 0) * 2) % 4}', '#b8a898', mode='cloth'), 0, 4.62, 0.05, 1.7, 1.4 + (j % 2) * 0.6, j + sx + 5, folds=4, depth=0.04, sag=0.05, nx=16, ny=5)
    for o in (-0.25, 0.25): s.rod(steel('#707070'), (-9.6, 0, -6.9 + o + 0.0), (-9.7, 4.6, -6.9 + o), 0.025)
    for y in np.arange(0.3, 3.6, 0.35): s.rod(steel('#707070'), (-9.62, y, -7.15), (-9.62, y, -6.65), 0.015, 4)

    # Riviera's cot
    s.box(frame, 6.55, 0.3, 0.0, 7.45, 0.36, 2.0, 0.01); s.add(cloth('#8a7a50', 'fabric'), cushion(0.9, 0.14, 2.0, 0.2), T(7, 0.36, 1)); s.add(cloth('#c8c0b0'), pillow(0.6, 0.35, 0.12), T(7, 0.56, 0.25))
    for (x, z) in ((6.6, 0.05), (7.4, 0.05), (6.6, 1.95), (7.4, 1.95)): s.cyl(frame, x, 0, z, 0.025, 0.3, 6)
    s.lift(6.5, 0, 7.5, 2, 0.5); s.seat(7, 1, 0.05)
    for (x, z, c) in ((-8.5, -4.8, '#a03a2a'), (-8.6, -1.2, '#3a6a3a'), (8.7, 3.0, '#c09030'), (-8.6, 5.5, '#a03a2a')): s.put('zabuton', x, 0.03, z, x, 1.3, tint=c)

    # ---- the hatch
    with s.at(0, 0, Z1 * 0 + Z0 + 0.2):
        s.box(oa.tile('ob_hull'), -2.4, 0, -0.2, 2.4, 3.6, 1.0, 0.03, skip='z'); s.put('hatch', 0, 1.5, 1.0, 0, 1.25)
        for sx in (-1, 1):
            s.box(frame, sx * 2.4 - 0.15, 0, 0.9, sx * 2.4 + 0.15, 3.7, 1.15, 0)
            s.put('ob_unit2', sx * 1.85, 1.6, 1.0); s.put('ob_unit4' if sx < 0 else 'ob_unit1', sx * 1.85, 2.4, 1.0, 0, 0.9)
            loom(s, [(sx * 1.85, 2.6, 1.1), (sx * 2.0, 3.8, 1.0), (sx * 3.5, 5.5, 0.5), (sx * 6, 6.3, 0.4)], 4, 0.02, 0.06, 7 + sx)
        s.box(lampglow('#ff3020', 6), -0.25, 3.05, 1.0, 0.25, 3.18, 1.1, 0)
        # hand-painted sign over the lock
        for i, c in enumerate(RASTA): s.box(Mat('sheet', c), -3.2, 3.9 + i * 0.6, 0.3, 3.2, 4.5 + i * 0.6, 0.4, 0)
        text(s, 'ZION', 0, 4.8, 0.41, 1.5, '#141414', 'stencil', 0.95)
        for sx in (-1, 1): s.beam(frame, (sx * 2.5, 3.6, 0.35), (sx * 2.5, 5.8, 0.3), 0.1, bev=0)
        s.key((0, 6.3, 3.5), (0, 4.8, 0.4), 2800, 5 * k, 70)
        s.panel(oa.M('ob_mural0', '#d0c8c0'), -6.6, 5.0, 0.05, 2.8, 2.8); s.panel(oa.M('ob_mural1', '#d0c8c0'), 6.5, 5.0, 0.05, 2.8, 2.8)
        s.key((-6.6, 6.4, 3.0), (-6.6, 5.0, 0), 2600, 3 * k, 70); s.key((6.5, 6.4, 3.0), (6.5, 5.0, 0), 2600, 3 * k, 70)

    # ---- hydroponic forest
    for i in range(3):
        x = 4.0 + i * 2.3; s.put('ob_grow', x, 0, -13.2, 0)
        for y in (0.35, 1.15, 1.95):
            for j in range(4): s.put(R.choice(['fern2', 'ob_tropic4', 'ob_shrub0']) if y < 1.9 else 'fern2', x - 0.72 + j * 0.48, y, -13.2, R.uniform(0, 6), R.uniform(0.4, 0.55), lod=1 if j % 2 else 0, lit='p')
        s.strip((x - 0.9, 2.4, -12.7), (x + 0.9, 2.4, -12.7), '#ffb0e0', 2.5 * LK * max(k, 0.4), d=(0, -1, 0.5))
    for i in range(6):
        x = 3.4 + i * 1.2; s.put(R.choice(['barrel', 'barrel3']), x, 0, -12.45, i, 0.7) if i % 2 == 0 else s.put('ob_tropic0', x, 0, -12.5, i, 1.0)
        if i % 2 == 0: s.put('fern', x, 0.6, -12.45, i, 0.8)
    s.put('scrubber', 9.6, 0, -12.9, -0.6, 1.0, tint='#a0b0a0')

    # ---- galley and sound system on the south wall
    s.put('ob_cook', 3.6, 0, 11.2, N_); s.put('ob_cook', 5.8, 0, 11.3, N_ + 0.05, 0.95)
    s.steam(4.1, 1.4, 11.2); s.steam(6.2, 1.3, 11.3)
    s.box(Mat('sheet', '#6a6a64'), 2.5, 2.6, 10.8, 7.0, 3.0, 12, 0); s.cyl(steel('#707070'), 4.7, 3.0, 11.5, 0.25, 4, 10, caps='')
    s.lamp(4.7, 2.4, 10.9, 2500, 3 * kk, r=6)
    for i, (x, z) in enumerate(((7.6, 11.0), (8.2, 11.4), (7.9, 10.6))): s.put(['sack', 'cargo3', 'keg'][i], x, 0, z, i)
    for i, x in enumerate((-1.9, 1.9)):
        sg = 1 if x > 0 else -1
        for j in range(2):
            xx = x + sg * j * 1.05; s.put('ob_cab0' if j else 'ob_cab3', xx, 0, 11.2, N_); s.put('ob_cab1', xx, 1.1, 11.2, N_ + 0.05 * sg)
            if j == 0: s.put('ob_cab2', xx, 1.8, 11.2, N_ - 0.1)
    with s.at(0, 0, Z1 - 0.2, N_):
        s.put('hatch', 0, 1.4, 0.05, 0, 1.1); cloth_hang(s, oa.M('ob_mural3', '#c8c0b8', mode='cloth'), 0, 5.9, 0.3, 2.8, 2.8, 4, folds=3, depth=0.04)
        for sx in (-1, 1): cloth_hang(s, oa.M('ob_cloth2', '#c0b0a0', mode='cloth'), sx * 3.2, 5.8, 0.3, 1.4, 2.6, sx + 3, folds=3, depth=0.05)
    with s.at(-9.2, 0, 11.4, N_):
        s.desk(0, 0, 0, 1.8, 0.8, 0.9, wood('#8a7058'), frame, 'solid')
        s.box(enamel('#3a3a3a'), -0.6, 0.9, -0.3, 0.6, 1.0, 0.3, 0.01)
        for i, q in enumerate((11, 10, 11)): s.floor(oa.M('ob_bits'), -0.55 + i * 0.37, -0.25, -0.2 + i * 0.37, 0.25, 1.005, uv=art.sub(q, 4, 4))
    s.put('ob_rack2', -2.9 - 0.0, 0, -13.3, 0.2); s.put('ob_rack0', 2.85, 0, -13.4, -0.2)
    for (x, z) in ((-9.3, 6.0), (9.4, 3.9), (-9.3, -6.6)): s.put('ob_drum', x, 0, z, x); s.put('ob_drum', x + 0.1, 0, z + 0.45 * (1 if z < 6 else -1), z, 0.8)
    s.crates(-9.6, -12.6, 4, ('crate', 'cargo3', 'mcrate')); s.put('worktable', 11.2, 0, 10.0, W_, 0.8); s.put('gweb', 10.9, 3.62, 9.6, 0, 0.8)

    # ---- overhead: canopies, bunting, cables
    for (a, b) in (((-9.7, 4.6, -8), (9.7, 4.6, -3)), ((-9.7, 4.6, 2), (9.7, 4.6, 6)), ((-9.7, 4.7, 7), (9.7, 4.5, -6)), ((-4, 5.5, -13.5), (5, 5.0, 11.5))):
        bunting(s, a, b, 36, 0.9, size=0.32)
    for i in range(7): droop(s, (-X, R.uniform(5.2, 6.2), R.uniform(-12, 10)), (X, R.uniform(5.2, 6.2), R.uniform(-12, 10)), 2, R.uniform(0.6, 1.4), 0.018, 0.2, 80 + i, seg=12)
    for (x, z, w, d, c, ry) in ((-6.5, -8.5, 4.5, 3.5, 2, 0.2), (6.5, -4.5, 4, 3.5, 0, -0.3), (-6.8, 4.0, 4, 4, 3, 0.4), (6.5, 7.5, 4.5, 3, 1, 0.1)):
        u, v = np.meshgrid(np.linspace(-0.5, 0.5, 11), np.linspace(-0.5, 0.5, 11))
        y = 4.3 - 0.5 * np.cos(u * PI) * np.cos(v * PI) + u * 0.5 + 0.05 * np.sin(u * 20 + v * 7)
        m = grid(np.stack([u * w, y, v * d], -1), np.stack([u + 0.5, v + 0.5], -1)); two(s, oa.M(f'ob_cloth{c}', '#a89888', mode='cloth'), m, xf(x, 0, z, ry))
        for (p, q) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            e = tp(xf(x, 0, z, ry), (p * w / 2, 4.3 + p * 0.25, q * d / 2)); s.rod(wire(), e, (e[0], H - 0.5, e[2]), 0.008, 3, caps=False)

    # ---- light: pools over the places people gather
    for (x, z, c, i, y) in ((-3.0, 5.5, 3200, 9, 3.8), (3.2, 5.2, 3000, 7, 3.8), (0, -5, '#ffe8d0', 7, 4.2), (0.5, 1.2, 3600, 7, 4.0), (-3.5, -9, 2900, 6, 3.8), (3, -9.3, 3600, 5, 3.8), (7, 1, 2800, 5, 3.4), (-7.3, -3, 2800, 5, 3.4), (-3.6, -1.0, 3400, 5, 3.8), (0.5, 7.8, 3200, 5, 3.8)):
        s.pendant(x, y, z, H - 0.5, c, i * k, 0.32, enamel(R.choice(['#3a4a3a', '#6a2a20', '#4a4a44'])), 'dome', cone=95, vol=0.7)
    s.key((-1.5, 3.6, 3.0), (-3.5, 1.5, 5), 3000, 4 * k, 50); s.key((1.5, 3.6, 3.2), (3, 1.5, 5), 3000, 4 * k, 50)
    s.key((2.5, 4.0, -2.5), (-1.5, 1.4, -5.5), '#ffd0a0', 3.5 * k, 45); s.key((-2.5, 4.0, -7.5), (1.5, 1.4, -4.5), '#a0c0ff', 3 * k, 55)
    for z in (-10, 0, 8.5): s.stringlights((-9.7, 4.4, z), (9.7, 4.4, z + 1.5), 26, 0.8, 2300, 2.5 * kk)
    s.fill(0, 4, -1, '#a0a8b8', 3 * k, 16)
    if night:
        s.lamp(0, 3, -12.2, '#ff3020', 5, r=10); s.lamp(-6, 4, -2, '#4060c0', 4, r=12); s.lamp(4, 4, 4, '#4060c0', 3, r=12); s.lamp(-5, 3.5, -9, '#5070d0', 3, r=10); s.lamp(-3, 2.5, 6, '#4060c0', 2.5, r=10); s.key((-8.6, 3.2, 0.8), (-7.2, 1.4, -0.8), '#ffb070', 2.5, 50); s.lamp(-8.6, 2.2, -4.5, 2300, 1.8, r=5); s.key((-9, 3.0, 3.5), (-7.5, 1.4, 1.6), '#7090ff', 2.5, 60)
    for _ in range(14): s.fdecal(R.choice(['oil', 'stain', 'ruststain', 'dirt']), R.uniform(-9, 9), R.uniform(-12, 10), R.uniform(1, 2.5), y=0.03, ry=R.uniform(0, 6), a=0.5)
    s.litter(-9, -11, 9, 10, 24, y=0.03, kinds=('paper', 'can'))
    s.probe(0, 2, -1, (-X, 0, Z0, X, H, Z1))
    s.cams(((3, 2, 9.5), (-1, 2, -8)), ((4, 1.8, -2), (-8, 1.5, -3)), ((-2, 2, -9), (3, 2, 8)))


@world('founders')
def founders(s):
    R = s.R; s.sound('zion', 'dub'); s.h = 7; s['floatY'] = 0.8; s.hall(6, 0.4); s.vol = (-7, 0, -7, 7, 7, 7); s.subdiv = 2.0
    s.mood('room', grime=0.15, wear=0.4, fog=('#120c08', 0.006, 0.5), vol=dict(d=0.012), rim=['#ffc880', 0.2], grade=dict(bloom=0.09, sat=1.0, contrast=1.1, vig=0.5))
    Rr, cy = 7.8, 2.5; C = A((0, cy, 0))
    sp = lambda a, e, rr=Rr: C + rr * A((math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)))
    n = 5; e0, e1 = -0.75, 0.8
    for i in range(n):
        a, e = np.meshgrid(np.linspace(i, i + 1, 15) / n * TAU + 3.4, np.linspace(e0, e1, 15))
        P = np.stack([np.cos(a) * np.cos(e) * Rr, cy + np.sin(e) * Rr, np.sin(a) * np.cos(e) * Rr], -1)
        u, v = np.meshgrid(np.linspace(0, 1, 15), np.linspace(0, 1, 15))
        if i in (2, 4): u = 1 - u
        s.add(oa.M('ob_jungle2' if i in (0, 2) else 'ob_jungle1', '#e0e0e0', e=0.07), grid(P, np.stack([u, v], -1)), lit='lm')
    cap_ = lambda a, b: [(max(0.01, Rr * math.cos(e)), Rr * math.sin(e)) for e in np.linspace(a, b, 8)]
    s.add(Mat('moss', '#708060'), lathe(cap_(-PI / 2, e0 + 0.01), 32, inside=True), T(0, cy, 0), lit='lm')
    hull = oa.tile('ob_hull', '#a89880')
    s.add(hull, lathe(cap_(e1 - 0.01, 1.25), 32, inside=True), T(0, cy, 0), lit='lm')
    # hull frames standing proud of the mural
    rib = enamel('#4a4038')
    for i in range(n * 2):
        a = i / (n * 2) * TAU + 3.4; s.sweep(rib, rrect(0.16 if i % 2 else 0.3, 0.22, 0.03, 1), [sp(a, e, Rr - 0.08) for e in np.linspace(-1.3, 1.25, 22)], closed=True, up=(math.cos(a), 0, math.sin(a)))
    for e in (e0, e1, 1.05):
        s.torus(rib, 0, cy + Rr * math.sin(e), 0, Rr * math.cos(e) - 0.08, 0.12, 48, 6)
    # the light well: a shaft of reflected sun through a louvred throat
    ty = cy + Rr * math.sin(1.25); tr = Rr * math.cos(1.25)
    s.add(hull, lathe([(tr, ty), (tr * 0.8, ty + 1.5), (tr * 0.8, ty + 3)], 24, inside=True), lit='vl')
    s.add(lampglow('#fff0d0', 8), disc(tr * 0.8, 24).flip(), T(0, ty + 3, 0))
    for i in range(12):
        a = i * TAU / 12; s.beam(brass('#a08040'), (math.cos(a) * 0.5, ty + 0.6, math.sin(a) * 0.5), (math.cos(a) * tr, ty + 0.1, math.sin(a) * tr), 0.06, 0.3, 0)
    s.torus(brass('#a08040'), 0, ty + 0.6, 0, 0.5, 0.08, 16, 6); s.torus(brass('#a08040'), 0, ty, 0, tr, 0.15, 32, 6)
    s.halo((0, ty, 0), '#ffd890', 6, 0.35)
    s.key((0.3, ty - 0.3, -0.2), (0, 0, -1.0), 4200, 60, 70, vol=1.0, rad=0.6)
    s.shaft((0, ty, 0), '#ffe0b0', 4.5, 11, 0.05, top=1.6, to=(0, -1, -1.0))
    s.lamp(0, 6.5, 0, 3800, 10, rad=1.0, key=False)
    # coloured bounce off the mural and a side key for the speakers
    s.key((3.0, 4.5, 2.5), (-1, 2.2, -2), '#ffd8b0', 18, 45); s.key((-4.5, 3.5, 0.5), (1, 2.2, -2), '#80c0ff', 6, 50)
    s.key((2, 4.5, -1), (0, 2.2, 2.5), '#ffc890', 6, 55)
    s.fill(0, 1.0, 0, '#d0c0c0', 4, 12); s.xk = 1.25
    for i in range(5):
        a = (i + 0.5) / n * TAU + 3.4; p = sp(a, -0.6, Rr - 1.2); s.key(p, sp(a, 0.2), ['#ffd0a0', '#ffc0d0', '#ffd8b0', '#c0f0e0', '#ffd0a0'][i], 9, 90, key=False)
        s.ball(lampglow('#ffc080', 6), *p, 0.08, 6)

    def plant(nm, a, e, k, lift=0.5, **o):
        p = sp(a, e, Rr - 0.15); d = norm(norm(C - p) + A((0, lift, 0))); xax = norm(np.cross(d, (0.3, 0.1, 1))); zax = np.cross(xax, d)
        M_ = np.eye(4); M_[:3, 0], M_[:3, 1], M_[:3, 2], M_[:3, 3] = xax * k, d * k, zax * k, p
        s.put(nm, m=M_ @ Ry(R.uniform(0, 6)), lit='p', **o)
    kinds = ['ob_tropic0', 'ob_tropic1', 'ob_tropic2', 'ob_tropic3', 'ob_tropic4', 'ob_tropic0']
    # growth banked around the lower hull, in drifts
    for i in range(34):
        a = i / 34 * TAU + R.uniform(-0.1, 0.1); plant(R.choice(kinds), a, R.uniform(-0.95, -0.62), R.uniform(1.1, 1.7), lod=1 if i % 3 == 2 else 0)
    for i in range(10): plant(R.choice(['fern', 'palmlet']), i * 0.63, R.uniform(-1.2, -0.95), 1.5)
    # planters clamped up the ribs, with growth climbing them
    for i in range(n):
        a = i / n * TAU + 3.4
        for j, e in enumerate((-0.4, -0.12, 0.2)):
            if (i + j) % 2 and j: continue
            p = sp(a, e, Rr - 0.4); s.ball(Mat('hessian', '#a08868'), *p, 0.4, 8, sy=0.8); plant(R.choice(kinds), a + 0.03, e, R.uniform(0.9, 1.3), 0.3)
        loom(s, [sp(a + 0.05, e, Rr - 0.25) for e in np.linspace(-0.9, 1.1, 8)], 3, 0.025, 0.07, i, k=2)
    # lianas and roots from the upper ring
    for i in range(22):
        a = i / 22 * TAU + R.uniform(-0.1, 0.1); e = R.uniform(0.55, 0.95); p = sp(a, e, Rr - 0.3)
        s.put(f'ob_liana{i % 3}', *p, R.uniform(0, 6), R.uniform(0.7, 1.1), lit='p', lod=1 if i % 2 else 0)
    for i in range(8):
        a = i / 8 * TAU; droop(s, sp(a, 0.75, Rr - 0.2), sp(a + 0.9, 0.7, Rr - 0.2), 2, 1.2, 0.03, 0.1, i, cols=RASTA + ['#6a5030'], seg=12)
    # guide ropes strung with knotted cloth
    for i in range(6):
        a = i * 1.05 + 0.4; p, q = sp(a, -0.5, Rr - 0.2), sp(a + 0.5, 0.75, Rr - 0.2); P = catenary(p, q, 0.5, 10); s.tube(cloth('#a08860'), P, 0.025, 5, caps=False)
        for j in (3, 5, 7): s.ball(cloth(RASTA[j % 3]), *P[j], 0.07, 6)
    # net floor and the way in
    s.add(oa.tile('ob_net', '#b89868', sc=1.5), disc(3.4, 24), T(0, -1.0, 0)); s.torus(wood('#6a4a30'), 0, -1.0, 0, 3.4, 0.09, 32, 6)
    for i in range(10):
        a = i * TAU / 10; s.rod(cloth('#a08050'), (math.cos(a) * 3.4, -1.0, math.sin(a) * 3.4), sp(a, -0.6, Rr - 0.1), 0.018, 4)
    s.add(oa.M('ob_cloth3', '#a89888', mode='cloth'), fit_top(disc(1.8, 24), 3.6, 3.6), T(0, -0.97, 0))
    with s.at(0, 2.2, 7.6, N_):
        s.add(hull, lathe([(1.5, -0.6), (1.5, 0.5), (1.25, 0.6), (1.2, 0.3)], 32), Rx(PI / 2)); s.put('hatch', 0, 0, 0.3, 0, 1.15)
        for i, c in enumerate(RASTA): s.torus(enamel(c), 0, 0, 0.1 + i * 0.12, 1.52, 0.05, 32, 4, axis='z')
    for i in range(2):
        a = i * 2.6 + 0.2; s.put('ob_drum', math.cos(a) * 4.6, R.uniform(0.3, 1.2), math.sin(a) * 4.6, a, 1.0, rx=R.uniform(0, 3), anim=dict(tumble=0.04, bob=0.1, f=0.3), nocast=True, lit='p')
    s.weather('motes', 500, '#ffd890', 12)
    s.probe(0, 2.5, 0)
    s.cams(((2, 2.4, 5.5), (0, 2.4, -2)), ((-3, 1.5, 3), (2, 5, -4)))


def roundwin(s, mat, frame, x, y, w, h, r=0.25, d=0.2):
    """A rounded window cut through a rectangular wall patch in the current frame."""
    outer = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]; hole = rrect(w - 0.3, h - 0.3, r, 5)
    s.add(mat, cap(outer, 0, [hole]), T(x, y, 0), lit='lm')
    s.add(frame, _wallin(hole, d), T(x, y, 0))
    s.ext(frame, rrect(w - 0.2, h - 0.2, r + 0.05, 5), 0.04, x, y, 0, holes=[hole], bev=0.012, caps='t')

def _wallin(hole, d):
    from geo import _wall
    return _wall(ccw(hole)[::-1], [(0, -d), (0, 0)])


@world('haniwa')
def haniwa(s):
    R = s.R; s.sound('ship', 'tense'); H = 3.0; s.h = H; s['floatY'] = 0.3; s.density = 12; s.cell = 0.25; s.subdiv = 1.2; s.xk = 1.05
    s.vol = (-4.6, 0, -14.6, 4.6, 3, 10.6)
    s.mood('clean', refl=0, reflK=0.6, rim=['#ffd0a0', 0.14], vol=dict(d=0.01), fog=('#141210', 0.004, 0.5), grade=dict(contrast=1.08, vig=0.42, bloom=0.07))
    s.space(earth=(-1, 0.15, -0.2), sun=(0.6, 0.5, -0.4), dist=10, R=5.0)
    eb = Mat('walnut', '#8a6a5c', r=0.25); cream = Mat('leather', '#d8c8ae'); cream2 = Mat('leather', '#c4b49a'); wallm = Mat('plaster', '#d8ccb8')
    fl = Mat('ftiles', '#a0a0a0', r=0.25); gd = gold('#c0a070', 0.3); blk = Mat('plain', '#0c0c0e', 0.12); railm = leather('#5a3a2a')
    # ---- corridor with rounded shoulders
    hw = 1.6; sh = [(hw - 0.7 + 0.7 * math.cos(a), 2.3 + 0.7 * math.sin(a)) for a in np.linspace(0, PI / 2, 6)]
    right = [(hw, 0)] + sh; left = [(-x, y) for x, y in right]; prof = left + right[::-1]
    s.floor(fl, -hw, -6, hw, 10.6); s.floor(fl, hw, -3.4, 2.6, -0.6)
    for sx in (-1, 1): s.floor(eb, sx * 1.0 - 0.08, -6, sx * 1.0 + 0.08, 10.6, 0.004); s.floor(gd, sx * 0.9 - 0.01, -6, sx * 0.9 + 0.01, 10.6, 0.005)
    s.tunnel(wallm, prof[::-1], -6, -3.4); s.tunnel(wallm, prof[::-1], -0.6, 10.6); s.tunnel(wallm, prof[:-2][::-1], -3.4, -0.6)
    for z in np.arange(-5.5, 10.5, 2.0):
        gap = -3.5 < z < -0.5
        s.hoop(eb, prof[:-2] if gap else prof, z, 0.2, 0.1); s.hoop(gd, prof[:-2] if gap else prof, z + 0.11, 0.02, 0.06)
    for i, z in enumerate(np.arange(-5.5, 9, 2.0)):
        zc = z + 1
        for sx in (-1, 1):
            if sx > 0 and -4.5 < zc < 0: continue
            with s.at(sx * hw, 0, zc, -sx * PI / 2):
                s.box(eb, -0.88, 0, 0, 0.88, 0.85, 0.04, 0.01, skip='z')
                for o in (-0.44, 0.44): s.box(eb.k(1.3), o - 0.4, 0.15, 0.04, o + 0.4, 0.75, 0.05, 0.008, skip='z')
                s.box(gd, -0.88, 0.85, 0, 0.88, 0.88, 0.06, 0)
                kind = (i + (sx > 0) * 2) % 4
                if kind == 1:
                    s.box(eb, -0.88, 0.95, 0, 0.88, 2.25, 0.03, 0.01, skip='z'); s.box(blk, -0.5, 1.3, 0.03, 0.5, 1.95, 0.045, 0.01)
                    lux(s, (i + sx + 1) % 4, 0, 1.62, 0.048, 0.9, 0.58); s.lamp(0, 1.6, 0.4, '#ff9060', 0.5, r=3, key=False)
                elif kind == 3:
                    s.box(eb, -0.88, 0.95, 0, 0.88, 2.25, 0.03, 0.01, skip='z')
                    s.pic(['art9', 'art3', 'art12', 'art0', 'art7'][i % 5], 0, 1.62, 0.85, z=0.03, w=1.1, frame=gd)
                    s.box(lampglow('#ffd8a8', 5), -0.4, 2.2, 0.05, 0.4, 2.22, 0.1, 0); s.key((0, 2.2, 0.45), (0, 1.5, 0), 3000, 0.8, 90, key=False)
                else:
                    for o in (-0.58, 0, 0.58):
                        for (y0, y1) in ((1.2, 1.7), (1.72, 2.22)): pad(s, cream if (o == 0) == (kind == 0) else cream2, o - 0.28, o + 0.28, y0, y1, 0.06)
                padded_rail(s, (-0.7, 1.04, 0.03), (0.7, 1.04, 0.03), railm, gd)
                s.led((-0.8, 0.03, 0.06), (0.8, 0.03, 0.06), 2800, 3, 0.015, i=0.25, d=(0, 0.2, 1), key=False)
        # padded shoulders over a hidden strip of light
        for sx in (-1, 1):
            arc_ = [(sx * (x - 0.03 * math.cos(a)), y - 0.03 * math.sin(a)) for (x, y), a in zip(sh, np.linspace(0, PI / 2, 6))]
            for o in (0.14, 1.02):
                G = np.array([[(x, y, zz) for x, y in arc_] for zz in (z + o + 0.84, z + o)])
                s.add(cream2.k(0.8), grid(G, np.stack(np.meshgrid(np.arange(6) * 0.22, [0.84, 0]), -1), flip=sx < 0), lit='vl')
            s.box(eb, sx * 1.45, 2.24, z + 0.1, sx * 1.6, 2.3, z + 1.9, 0)
            s.led((sx * 1.5, 2.32, z + 0.15), (sx * 1.5, 2.32, z + 1.85), 3000, 2.5, 0.02, i=0.4, d=(-sx * 0.6, 0.8, 0), key=False)
        # ceiling coffer with a glowing lens
        s.ceil(eb, -0.85, z + 0.15, 0.85, z + 1.85, H - 0.01)
        s.ceil(lampglow(lc(3200), 2.2), -0.35, z + 0.4, 0.35, z + 1.6, H - 0.02)
        for sx in (-1, 1): s.box(gd, sx * 0.36 - 0.015, H - 0.04, z + 0.38, sx * 0.36 + 0.015, H - 0.01, z + 1.62, 0)
        s.wash((0, H - 0.3, zc), 0.8, 1.3, (0, -1, 0), 3200, 3.0 if i % 2 == 0 else 1.8)
        if i % 2: padded_rail(s, (0.65, H - 0.01, zc - 0.5), (0.65, H - 0.01, zc + 0.5), railm, gd, (0, -0.1, 0))
    with s.at(0, 0, 10.6, N_): s.add(wallm, cap(prof)); s.door(0, 1.4, 2.2, enamel('#8a8e94'), eb, 'slide', light='#40ff80')
    # ---- pilot station
    with s.at(2.6, 0, -2, W_):
        s.wallface(eb, -1.4, 1.4, 0, 2.3)
        s.console(0, 2.2, ['data3', 'data3'], 'luxpanel', eb, '#ff6040', 1.5, h=1.45)
        s.box(blk, -1.2, 1.5, 0, 1.2, 2.2, 0.05, 0.01)
        for j, k in enumerate((2, 0, 3)): lux(s, k, (j - 1) * 0.78, 1.85, 0.055, 0.72, 0.62, 1.8)
        s.lamp(0, 1.8, 0.6, '#ff6040', 1.2, r=4)
    for z in (-3.4, -0.6): s.box(eb, 1.55, 0, z - 0.05, 2.6, 2.3, z + 0.05, 0.01)
    s.ceil(eb, 1.55, -3.4, 2.6, -0.6, 2.28); s.box(eb, 1.55, 2.28, -3.4, 1.65, 2.4, -0.6, 0)
    s.seatmark('pilot', 'pilotseat')

    # ---- lounge
    X0, X1, Z0, Z1 = -4.5, 4.5, -14.5, -5.9
    s.floor(fl, X0, Z0, X1, Z1); s.ceil(wallm, X0, Z0, X1, Z1, H)
    s.floor(Mat('dcarpet', '#6a645e'), -2.2, -12.6, 2.0, -8.4, 0.01)
    for (a, b, c, d) in ((-2.2, -12.6, 2.0, -12.5), (-2.2, -8.5, 2.0, -8.4), (-2.2, -12.6, -2.1, -8.4), (1.9, -12.6, 2.0, -8.4)): s.floor(Mat('dcarpet', '#a89c8c'), a, b, c, d, 0.014)
    def bay(x0, x1, kind=0):
        """Ebony dado under upholstered panels."""
        s.box(eb, x0, 0, 0, x1, 0.9, 0.05, 0.01, skip='z'); s.box(gd, x0, 0.9, 0, x1, 0.93, 0.07, 0)
        n = max(1, round((x1 - x0) / 0.6)); w = (x1 - x0) / n
        for j in range(n):
            a = x0 + j * w
            if kind == 0:
                for (y0, y1) in ((1.05, 1.8), (1.82, 2.6)): pad(s, cream, a + 0.01, a + w - 0.01, y0, y1, 0.07)
            else: s.box(eb.k(1.2 if j % 2 else 1.0), a + 0.005, 0.95, 0, a + w - 0.005, 2.7, 0.03, 0.005, skip='z')
    # port wall with a long window onto Earth
    with s.at(X0, 0, -10.2, E_):   # local x = -(z + 10.2)
        s.wallface(wallm, -4.3, 4.3, 0, H, [(0.3, 1.1, 3.0, 1.4)])
        roundwin(s, eb, gd, 0.3, 1.8, 3.0, 1.4, 0.4, 0.3)
        for o in (-0.6, 1.2): s.box(eb, o - 0.03, 1.2, -0.2, o + 0.03, 2.4, -0.1, 0)
        s.wash((0.3, 1.8, 0.2), 2.6, 1.0, (0, -0.1, 1), '#80a8ff', 5)
        s.box(eb, -1.2, 0, 0, 1.8, 1.1, 0.05, 0.01, skip='z'); s.box(eb, -1.2, 2.5, 0, 1.8, 2.75, 0.05, 0, skip='z')
        bay(-4.3, -2.4); bay(-2.4, -1.2, 1); bay(1.8, 4.3, 1)
        s.pic('art9', -1.8, 1.75, 1.0, z=0.03, w=0.9, frame=gd)
    # starboard wall
    with s.at(X1, 0, -10.2, W_):   # local x = z + 10.2
        s.wallface(wallm, -4.3, 4.3, 0, H, [(3.2, 1.1, 1.6, 1.4)])
        roundwin(s, eb, gd, 3.2, 1.8, 1.6, 1.4, 0.4, 0.3); s.wash((3.2, 1.8, 0.2), 1.2, 1.0, (0, 0, 1), '#8090c0', 1.5)
        s.box(eb, 2.4, 0, 0, 4.3, 1.1, 0.05, 0.01, skip='z'); s.box(eb, 4.0, 1.1, 0, 4.3, 2.75, 0.05, 0, skip='z'); s.box(eb, 2.4, 2.5, 0, 4.0, 2.75, 0.05, 0, skip='z')
        bay(-4.3, -3.0); bay(-3.0, -0.6, 1); bay(-0.6, 2.4, 1)
        s.box(blk, 0.0, 1.2, 0.03, 2.2, 2.45, 0.07, 0.01); s.panel(art.lit('media3', 1.2, mode='screen', z=1.0), 1.1, 1.82, 0.075, 2.1, 1.15)
        s.wash((1.1, 1.8, 0.3), 2, 1.1, (0, 0, 1), '#8090ff', 1.5)
    # fore wall with the sealed bridge
    with s.at(0, 0, Z0):
        s.wallface(wallm, -4.5, 4.5, 0, H)
        bay(-4.5, -1.7); bay(1.7, 4.5)
        arch_ = lambda w, top, r: fillet([(-w / 2, 0), (w / 2, 0), (w / 2, top), (-w / 2, top)], r, 5)
        s.ext(eb, arch_(3.4, 2.75, 0.3), 0.12, bev=0.03, caps='t')
        s.ext(gd, arch_(2.5, 2.5, 0.3), 0.03, z=0.12, caps='t')
        for sx in (-1, 1):
            h_ = fillet([(sx * 0.01, 0.02), (sx * 1.18, 0.02), (sx * 1.18, 2.43), (sx * 0.01, 2.43)], 0.08, 3)
            s.ext(metal('#6a6c70', 0.35), h_, 0.04, z=0.15, bev=0.01, caps='t')
            for y in (0.6, 1.2, 1.8): s.box(blk, sx * 0.2, y, 0.19, sx * 1.0, y + 0.03, 0.195, 0)
            s.box(lampglow('#ff2010', 5), sx * 1.45 - 0.03, 0.5, 0.12, sx * 1.45 + 0.03, 2.2, 0.14, 0)
        s.box(blk, 0.35, 1.35, 0.19, 0.85, 1.85, 0.21, 0.01); lux(s, 3, 0.6, 1.6, 0.215, 0.45, e=2.2)
        s.lamp(1.3, 1.6, 0.7, '#ff2010', 1.2, r=5); s.lamp(-1.3, 1.6, 0.7, '#ff2010', 0.8, r=5)
        s.pic('art3', -3.1, 1.8, 1.1, z=0.07, frame=gd, light=1.5); s.pic('art0', 3.1, 1.8, 1.1, z=0.07, frame=gd, light=1.5)
    with s.at(0, 0, Z1, N_):
        s.wallface(eb, -4.6, 4.6, 0, H, [(0, 0, 3.2, H)]); s.rectframe(gd, 0, H / 2, 3.2, H, 0.06, 0.06, bottom=False)
        for sx in (-1, 1):
            a, b = sorted((sx * 1.8, sx * 4.4)); bay(a, b)
    # rounded corners
    for sx in (-1, 1):
        for (z, sz) in ((Z0, 1), (Z1, -1)):
            cx, cz = sx * 3.9, z + sz * 0.6; st = math.atan2(sx, 0); en = math.atan2(0, -sz)
            if en - st > PI: en -= TAU
            if st - en > PI: en += TAU
            s.add(eb, lathe([(0.6, 0), (0.6, H)], 8, min(st, en), max(st, en), inside=True), T(cx, 0, cz))
            s.add(lampglow('#ffd0a0', 3), lathe([(0.58, 0.5), (0.58, 2.5)], 2, (st + en) / 2 - 0.04, (st + en) / 2 + 0.04, inside=True), T(cx, 0, cz))
    s.cove(X0, Z0, X1, Z1, H, 3000, 16, 0.7, 0.25, eb)
    # ceiling: slatted ebony raft with lit slots
    for i in range(14):
        x = -3.25 + i * 0.5; s.box(eb, x - 0.2, H - 0.12, -13.4, x + 0.2, H - 0.06, -7.0, 0, skip='Y')
    for x in (-1.5, 0.5, 2.0):
        s.ceil(lampglow(lc(3200), 3), x - 0.04, -13.2, x + 0.04, -7.2, H - 0.07); s.strip((x, H - 0.25, -13), (x, H - 0.25, -7.4), 3200, 4 * LK, d=(0, -1, 0))
    # furniture
    s.put('ob_sofa', -2.6, 0, -10.5, E_, 0.9)
    s.rtab(2.5, -8.5, 0.5, 0.7, Mat('bmarble', mode='std'), gd); s.put('vase2', 2.5, 0.7, -8.5); s.put('wineglass', 2.7, 0.7, -8.3)
    s.put('clubchair2', 3.95, 0, -7.0, -2.2); s.plant(3.95, -13.95, 0.8, 'potplant'); s.plant(-3.95, -6.6, 0.8, 'potpalm')
    # the printer and its tangle
    with s.at(X1, 0, -12, W_):
        s.counter(-0.9, 0.9, 0.55, 0.85, eb, Mat('bmarble', mode='std'), z=0.55, kind='flat', rail=False, over=0.02, strip=3000)
        s.put('ob_printer', 0, 0.85, 0.28)
        ribbon(s, [(0, 1.09, 0.53), (0, 1.2, 0.8), (0.3, 1.7, 1.0), (0.1, 2.3, 0.8), (-0.6, 2.4, 1.2), (-1.0, 2.0, 1.6), (-0.5, 2.5, 2.2), (0.6, 2.45, 2.6), (1.2, 2.6, 3.4), (0.4, 2.4, 4.2)], twist=9)
        ribbon(s, [(0.05, 1.1, 0.53), (-0.3, 1.3, 0.9), (-0.8, 1.0, 0.8), (-1.2, 1.6, 0.5), (-1.0, 2.4, 0.6), (0.2, 2.6, 0.9), (1.4, 2.3, 1.0), (2.0, 2.6, 1.8)], twist=7)
        s.lamp(0, 2.0, 1.2, '#fff0e0', 1.6, r=5)
    for (n, x, y, z, k) in (('ob_ribbon0', 2.6, 2.3, -11.2, 0.7), ('ob_ribbon1', 1.0, 2.5, -10.0, 0.45), ('ob_ribbon2', -0.6, 2.5, -8.6, 0.8), ('ob_ribbon0', -1.6, 2.4, -12.4, 0.6), ('ob_ribbon2', 0.9, 2.5, -4.6, 0.7), ('ob_ribbon2', -0.9, 2.45, 1.5, 0.6), ('ob_ribbon1', 2.8, 0.35, -10.3, 0.35)):
        s.put(n, x, y, z, R.uniform(0, 6), k, rx=R.uniform(-0.5, 0.5), anim=dict(tumble=0.04, bob=0.04, f=0.3), nocast=True)
    # the drilled Hosaka
    with s.at(X0, 0, -12.9, E_):
        s.counter(-0.8, 0.8, 0.65, 0.9, eb, Mat('bmarble', mode='std'), z=0.65, kind='flat', rail=False, over=0.02)
        s.put('hosaka', -0.3, 0.9, 0.3, 0, 1.1); s.put('hosaka', 0.35, 0.9, 0.3, 0.3, 1.1, tint='#403830')
        s.decal('scorch', 0.3, 1.9, 1.2, z=0.04, a=0.6)
        s.put('ob_beads', 0.2, 1.7, 1.0, 0, 1.1, anim=dict(tumble=0.05, bob=0.03, f=0.3), nocast=True)
        s.lamp(0.3, 1.6, 1.1, '#ff4020', 1.8); s.steam(0.3, 1.5, 0.4)
    s.key((1.5, 2.8, -6.8), (0, 1.5, -8.2), 3200, 2.5, 60); s.key((-1.5, 2.8, -11), (1.0, 1.5, -12.8), 3200, 2.2, 60)
    s.key((1.0, 2.8, 3.0), (0, 1.6, 4.2), 3200, 1.5, 70)
    s.fx('drift', box=[-4, 0.3, -14, 4, 2.7, -6], n=40, i=0.22); s.fx('drift', box=[-1.3, 0.3, -5, 1.3, 2.6, 6], n=10, i=0.22)
    s.probe(0, 1.5, -10, (-4.5, 0, -14.5, 4.5, H, -5.9)); s.probe(0, 1.5, 3, (-1.6, 0, -6, 1.6, H, 10.6))
    s.cams(((0.3, 1.6, 6), (0, 1.3, -10)), ((2.5, 1.7, -7), (-3, 1.3, -12.5)), ((-1, 1.6, -1), (2.4, 1.2, -2.2)))
