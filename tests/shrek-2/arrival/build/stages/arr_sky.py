"""Night flight over Far Far Away: rooftop kit, landmarks and the castle-shaped drive-through.
Houses are 12 x 12 m, centred on the origin. Their wall heights are listed in HEIGHTS (mirrored in stages/arr-sky.js)."""
from royal import *

AO = dict(rays=8, dist=2.5, strength=0.6)
WALLS = ['#e8dcc4', '#dcc8b4', '#cfd0dc', '#e6d2b8', '#d4dcc8', '#e0c4b8']
ROOFS = [('#a8603e', 'roof'), ('#7e4c40', 'roof'), ('#5a6684', 'slate'), ('#b06a44', 'roof'), ('#6a5a6a', 'slate'), ('#8e5a44', 'roof')]
HEIGHTS = [8, 12, 12, 16, 20, 16]
WARM = ['#e8a858', '#f0b868', '#d89048', '#f0c888']


def pane(k, x, y, w, h, kind='round', p=0.5, frame=True):
    o = opening(x, y, w, h, kind, 3) if kind != 'gothic' else opening(x, y, w, h, kind, 4); on = k.r.random() < p
    if frame:
        with k.use('paint', '#d8ccb8'): k.shape(offset2(o, 0.18), 0.04)
    with k.use('lamp' if on else 'window', k.r.choice(WARM) if on else '#2c3448'): k.shape(o, 0.08)


def sides(k, w=12, d=12):
    for s in range(4):
        yield s * PI / 2, (d if s % 2 == 0 else w) / 2, (w if s % 2 == 0 else d)


def house(k, i):
    h = HEIGHTS[i]; wc = WALLS[i]; rc, rf = ROOFS[i]
    with k.obj(f'lib_h{i}', noao=True, noshadow=True, h=h):
        k.m('stucco', wc, uv=1.5); k.box(0, -1, 0, 12, h + 1, 12, b=0, skip='bt')
        k.m('paint', '#cfc4b0'); k.box(0, h - 0.5, 0, 12.7, 0.5, 12.7, b=0, skip='t'); k.box(0, 3.8, 0, 12.3, 0.3, 12.3, b=0, skip='tb')
        for yaw, off, w in sides(k):
            with k.at(yaw=yaw), k.at(0, 0, off):
                for f in range(int(h / 4)):
                    for c in ((-3.6, 0, 3.6) if h <= 12 else (-3, 3)):
                        if f == 0: pane(k, c, 0.8, 2.4, 2.6, 'flat', 0.6, False)
                        else: pane(k, c, f * 4 + 0.9, 1.5, 2.2, 'round' if i % 2 else 'flat', 0.45, i % 2 == 0)
        k.m(rf, rc, uv=1.6)
        if i == 0:
            gable_roof(k, 12, 12, 5, 0.5, 0.3, 0, h, 0, gable=('stucco', wc))
            with k.at(0, h + 1.2, 4.2): dormer(k, 2, 2, 3, ('stucco', wc), (rf, rc), 'lamp')
        elif i == 1: hip_roof(k, 12, 12, 6, 0.6, 0, h, 0)
        elif i == 2:
            hip_roof(k, 12, 12, 4, 0.3, 0, h, 0, mansard=1.8)
            for s in range(4):
                with k.at(yaw=s * PI / 2):
                    for c in (-2.5, 2.5):
                        k.m('stucco', wc); k.box(c, h + 0.5, 5.0, 1.6, 2.2, 1.4, b=0, skip='nb')
                        k.m(rf, rc); hip_roof(k, 1.6, 1.4, 1, 0.15, c, h + 2.7, 5.0)
                        with k.at(0, 0, 5.7): pane(k, c, h + 1.1, 1.0, 1.3, 'flat', 0.5, False)
        elif i == 3:
            with k.at(yaw=PI / 2): gable_roof(k, 12, 12, 8, 0.5, 0.3, 0, h, 0, gable=('stucco', wc))
            with k.at(0, 0, 6): pane(k, 0, h + 1, 1.8, 3, 'gothic', 1)
            k.m(rf, rc, uv=1.6)
            with k.at(0, 0, 0): gable_roof(k, 8, 7, 5, 0.4, 0.3, 0, h, 0)
        elif i == 4:
            hip_roof(k, 12, 12, 5, 0.5, 0, h, 0)
            k.m('stucco', wc); k.cyl(5.5, h - 6, 5.5, 2.4, 9, n=10, cap=False); k.m(rf, rc); k.cyl(5.5, h + 3, 5.5, 2.9, 9, 0, 10, cap=False)
            with k.at(5.5, 0, 7.9): pane(k, 0, h - 2, 1, 2, 'flat', 1, False)
            k.m('stucco', wc); k.lathe([(0.2, h - 9), (2.4, h - 6)], 5.5, 0, 5.5, 10)
        else:
            k.m('paint', '#cfc4b0'); k.box(0, h, 0, 12, 0.2, 12, b=0, skip='b')
            for yaw, off, w in sides(k):
                with k.at(yaw=yaw): merlons(k, -6, 6, h, 5.8, 3)
            k.m('stucco', wc, uv=1.5); k.box(0, h, 0, 7, 5, 7, b=0, skip='bt')
            for yaw, off, w in sides(k, 7, 7):
                with k.at(yaw=yaw), k.at(0, 0, off): pane(k, 0, h + 1.2, 1.8, 2.8, 'round', 0.8, False)
            k.m(rf, rc, uv=1.6); hip_roof(k, 7, 7, 7, 0.4, 0, h + 5, 0)
        if i < 5:
            k.m('brick', '#8a6a5a'); k.box(-3.2, h, -2.5, 1.3, 7.5 if i == 3 else 6, 1.1, b=0, skip='b')
            k.m('paint', '#a89c90'); k.box(-3.2, h + (7.5 if i == 3 else 6), -2.5, 1.6, 0.4, 1.4, b=0)


def cheap(k, i):
    """Distant block."""
    h = (10, 16)[i]; rc, rf = ROOFS[i * 2]
    with k.obj(f'lib_far{i}', noao=True, noshadow=True):
        k.m('stucco', WALLS[i * 2], uv=2); k.box(0, -2, 0, 12, h + 2, 12, b=0, skip='bt')
        k.m(rf, rc, uv=2); hip_roof(k, 12, 12, 6, 0.4, 0, h, 0)
        for yaw, off, w in sides(k):
            with k.at(yaw=yaw), k.at(0, 0, off):
                for f in range(int(h / 5)):
                    for c in (-3, 3):
                        if k.r.random() < 0.55: pane(k, c, 2 + f * 5, 1.8, 2.6, 'flat', 1, False)


def landmarks(k):
    with k.obj('lib_spire', noao=True, noshadow=True):
        turret(k, 0, 0, 0, 5, 46, 22, 14, True, wins=5)
    with k.obj('lib_clock', noao=True, noshadow=True):
        k.m('lime', STONE, uv=2); k.box(0, 0, 0, 12, 48, 12, b=0, skip='b', top=0.85)
        k.m('paint', TRIM)
        for y in (16, 32, 47): k.box(0, y, 0, 12.8 - y * 0.035, 1, 12.8 - y * 0.035, b=0)
        for yaw, off, w in sides(k):
            with k.at(yaw=yaw), k.at(0, 0, 5.3):
                k.m('lamp', '#f0d8a0'); k.shape(circle(3.6, 20, 0, 41), 0.3)
                k.m('gold', '#c8a048'); k.frame(circle(3.6, 20, 0, 41), 0.5, 0, 0.5, b=0)
                k.m('metal', '#222222'); k.box(0, 41, 0.4, 0.35, 3, 0.1, b=0); k.box(0.15, 41, 0.45, 0.4, 2.2, 0.1, b=0)
                for y in (6, 20): pane(k, 0, y, 2.4, 7, 'gothic', 0.8)
        k.m('lime', STONE, uv=2); k.box(0, 48, 0, 9, 8, 9, b=0, skip='b')
        for yaw, off, w in sides(k, 9, 9):
            with k.at(yaw=yaw), k.at(0, 0, off):
                for c in (-2, 2): pane(k, c, 49.5, 2.4, 5.5, 'round', 1, False)
        k.m('slate', '#4e6a78', uv=2); hip_roof(k, 9, 9, 18, 0.6, 0, 56, 0)
        k.m('gold', '#d8b050'); k.rod((0, 73, 0), (0, 80, 0), 0.3, 0.05, 6); k.ball(0, 75, 0, 0.8, n=8)
        for sx in (-1, 1):
            for sz in (-1, 1): bartizan(k, sx * 5.3, 44, sz * 5.3, 1.3, 6)
    with k.obj('lib_dome', noao=True, noshadow=True):
        k.m('lime', STONE, uv=2); k.box(0, 0, 0, 30, 16, 30, b=0, skip='b'); k.cyl(0, 16, 0, 11, 10, n=20, cap=False)
        k.m('paint', TRIM); k.box(0, 15.4, 0, 31, 1, 31, b=0); k.cyl(0, 25.5, 0, 11.8, 1, n=20)
        for yaw, off, w in sides(k, 30, 30):
            with k.at(yaw=yaw), k.at(0, 0, off):
                for c in (-10, -5, 0, 5, 10): pane(k, c, 4, 2.6, 8, 'round', 0.7)
        k.m('paint', '#5a9a8a'); k.lathe([(11.5, 26.5), (11.2, 30), (9.5, 34), (6, 37.5), (2.5, 39)], n=20, hard=60)
        k.m('lime', STONE); k.cyl(0, 38.5, 0, 2.5, 4, n=10)
        k.m('gold', '#d8b050'); k.lathe([(2.8, 42.5), (1.5, 44.5), (0.4, 46), (0, 50)], n=10, hard=60)
        for i in range(10):
            a = i / 10 * TAU
            with k.at(math.sin(a) * 11, 18, math.cos(a) * 11, a): pane(k, 0, 0, 2.4, 5.5, 'round', 0.85, False)
        for sx in (-1, 1):
            for sz in (-1, 1): turret(k, sx * 14, 0, sz * 14, 2.6, 20, 9, 10, wins=1, pennant=False)
    # A triumphal arch the carriage flies through. Opening 34 m wide, 52 m tall.
    with k.obj('arch', noao=True, noshadow=True):
        o = opening(0, 0, 34, 52, 'round', 16)
        k.m('lime', STONE, uv=2.5); k.prism([(-26, 0)] + o + [(26, 0), (26, 60), (-26, 60)], -4, 4)
        for s in (0, 1):
            with k.at(yaw=s * PI):
                k.m('paint', TRIM); k.frame(o, 1.6, 4, 4.8, b=0, closed=False); k.box(0, 59, 4.3, 54, 2, 1.6, b=0)
                for f in (-1, 1):
                    k.m('paint', TRIM); k.box(f * 21.5, 34, 4.3, 10, 1.2, 1.2, b=0); k.box(f * 21.5, 0, 4.3, 10, 4, 1.4, b=0)
                    royal_banner(k, f * 21.5, 50, 4.3, 4.5, 14)
                crest(k, 0, 56.3, 4, 3.2, BLUE)
                k.m('lamp', '#ffc070')
                for i in range(17):
                    a = PI * i / 16; k.ball(math.cos(a) * 17.8, 35 + math.sin(a) * 17.8, 5, 0.45, n=6)
        k.m('paint', TRIM); k.box(0, 60, 0, 54, 1.2, 10, b=0); merlons(k, -26, 26, 61, 4.5, 3, 0.8); merlons(k, -26, 26, 61, -4.5, 3, 0.8)
        for f in (-1, 1): turret(k, f * 26, 0, 0, 4.5, 64, 16, 12, wins=3)
    with k.obj('lib_post', noao=True, noshadow=True):
        k.m('metal', '#3a3c44'); k.cyl(0, 0, 0, 0.15, 5, 0.1, 5, cap=False)
        k.m('lamp', '#ffc070'); k.lathe([(0, 0), (0.5, 0.5), (0, 1)], 0, 4.9, 0, 5)


def friar(k):
    """Jolly oversized friar mascot holding up a drumstick. About 7 m tall, facing +Z."""
    k.m('lime', '#8a8490'); k.cyl(0, 0, 0, 2.4, 1.4, 2.2, 16, b=0.08); k.cyl(0, 1.4, 0, 2.4, 0.25, n=16, b=0.05)
    k.m('glow', '#ffa040')
    for i in range(8): a = i / 8 * TAU; k.ball(math.cos(a) * 2.0, 1.7, math.sin(a) * 2.0, 0.14, 0.6, n=6)
    with k.at(0, 1.65, 0):
        robe, skin = '#8a5a34', '#f0b890'
        k.m('leather', '#4a3020')
        for s in (-1, 1): k.ball(s * 0.6, 0.2, 0.5, 0.45, 0.5, 1.5, 10)
        k.m('paint', robe)
        k.lathe([(1.5, 0.3), (1.55, 0.5), (1.6, 1.4), (1.75, 2.2), (1.6, 3.0), (1.2, 3.6), (0.7, 4.0), (0, 4.1)], n=20, hard=70, sz=0.92)
        k.ball(0, 2.1, 0.7, 1.25, 0.95, 0.9, 16)
        k.torus(0, 3.85, -0.15, 0.85, 0.35, 16, 8); k.ball(0, 3.7, -0.9, 0.7, 1.1, 0.6, 10)
        # arms
        k.tube(spline([(1.0, 3.4, 0), (1.9, 3.6, 0.2), (2.3, 4.5, 0.4)], 5), lambda t: 0.45 + 0.1 * t, 10)
        k.tube(spline([(-1.0, 3.4, 0), (-1.9, 2.7, 0.3), (-1.2, 2.2, 1.5)], 5), 0.42, 10)
        k.m('rope', '#e0c890'); k.torus(0, 1.35, 0.12, 1.66, 0.12, 24, 6); k.tube([(0.5, 1.35, 1.72), (0.6, 0.9, 1.7), (0.55, 0.5, 1.65)], 0.1, 6); k.ball(0.55, 0.5, 1.65, 0.16, n=8)
        k.m('paint', skin)
        k.ball(0, 4.9, 0.1, 1.15, 1.0, 1.0, 20); k.ball(0, 4.5, 0.45, 0.95, 0.8, 0.9, 14)
        k.ball(2.35, 5.0, 0.45, 0.42, n=10); k.ball(-1.05, 2.15, 1.75, 0.4, 0.8, 0.6, 10)
        for s in (-1, 1): k.ball(s * 1.12, 4.85, 0.1, 0.22, 1.3, 0.8, 8)
        k.m('paint', '#e88a70'); k.ball(0, 4.8, 1.3, 0.3, n=10)
        for s in (-1, 1): k.ball(s * 0.6, 4.65, 1.05, 0.28, 0.8, 0.5, 8)
        k.m('paint', '#5a3a24'); k.torus(0, 5.25, -0.05, 1.08, 0.24, 18, 6, PI * 0.85, PI * 2.15)
        for s in (-1, 1): k.tube([(s * 0.22, 5.4, 1.08), (s * 0.42, 5.5, 1.02), (s * 0.62, 5.42, 0.9)], 0.07, 5)
        k.m('paint', '#ffffff')
        for s in (-1, 1): k.ball(s * 0.42, 5.12, 1.1, 0.2, 1.2, 0.6, 10)
        k.m('paint', '#201810')
        for s in (-1, 1): k.ball(s * 0.4, 5.1, 1.21, 0.1, 1.2, 0.6, 8)
        k.m('paint', '#7a2a20'); k.tube([(u * 0.55, 4.42 - 0.22 * (1 - u * u), 1.3 - 0.2 * u * u) for u in np.linspace(-1, 1, 9)], lambda t: 0.05 + 0.08 * math.sin(t * PI), 6)
        # drumstick
        with k.at(2.35, 5.0, 0.45, rz=-0.3):
            k.m('bone', '#f4ecd8'); k.cyl(0, -0.5, 0, 0.12, 1.4, n=8); k.ball(0.1, -0.55, 0, 0.16, n=8); k.ball(-0.1, -0.55, 0, 0.16, n=8)
            k.m('gloss', '#b8642a'); k.lathe([(0.15, 0.6), (0.3, 0.9), (0.65, 1.5), (0.7, 1.9), (0.5, 2.3), (0, 2.45)], n=14, hard=80)


def eatery(k):
    """Mock-castle drive-through. The hatch wall is on x=0 facing -X; the building extends to +X."""
    ST, ST2 = '#8e8a96', '#a09ca8'
    W, D, H = 18, 12, 7
    with k.at(0, 0, 0, -PI / 2):  # local x = world z, local -z = world +x
        hatch = opening(0, 1.0, 3.0, 1.9, 'flat')
        k.m('ashlar', ST); wall(k, W, H, 0.5, [hatch])
        k.box(0, 0, -D + 0.25, W, H, 0.5, b=0); k.box(-W / 2 + 0.25, 0, -D / 2, 0.5, H, D, b=0); k.box(W / 2 - 0.25, 0, -D / 2, 0.5, H, D, b=0)
        k.box(0, H - 0.3, -D / 2, W, 0.3, D, b=0)
        k.m('ashlar', ST2); k.box(0, H - 0.6, 0.15, W + 0.4, 0.7, 0.8, b=0.05); k.box(0, 0, 0.1, W, 0.6, 0.3, b=0.04)
        for i in range(12): k.box(-8.25 + i * 1.5, H - 1.3, 0.2, 0.5, 0.7, 0.5, b=0.03)
        crenels(k, (-W / 2, 0.2), (W / 2, 0.2), H + 0.1, 0.6, 1.3, 1.1, 1.0); crenels(k, (-W / 2, -D), (W / 2, -D), H, 0.6, 1.3, 1.1, 1.0)
        for s in (-1, 1): crenels(k, (s * W / 2, 0), (s * W / 2, -D), H, 0.6, 1.3, 1.1, 1.0)
        # hatch surround
        k.m('wood', '#7a4a2a'); k.frame(hatch, 0.22, -0.5, 0.12, b=0.03); k.box(0, 0.92, 0.0, 3.6, 0.12, 1.1, b=0.03)
        for s in (-1, 1): k.beam((s * 1.4, 0.4, 0.05), (s * 1.4, 0.92, 0.45), 0.12)
        awning(k, 4.2, 1.0, 0.45, '#b8342a', '#f0c040', 3.75)
        for s in (-1, 1):
            lantern(k, s * 2.4, 2.3, 0.3, 1.1, '#ffb860'); k.m('metal', '#2e2a28'); k.rod((s * 2.4, 2.9, 0), (s * 2.4, 2.9, 0.3), 0.03)
            o = opening(s * 5.6, 1.4, 2.6, 3.2, 'gothic', 8)
            k.m('glow', '#c88040'); k.shape(o, 0.04)
            k.m('ashlar', ST2); k.frame(o, 0.3, 0, 0.25, b=0.04)
            k.m('metal', '#2e2a28'); k.box(s * 5.6, 1.4, 0.08, 0.1, 3.1, 0.08, b=0); k.box(s * 5.6, 2.8, 0.08, 2.6, 0.1, 0.08, b=0)
        banner(k, -3.4, 5.5, 0.12, 1.0, 2.2, '#b8342a', '#f0c040'); banner(k, 3.4, 5.5, 0.12, 1.0, 2.2, '#b8342a', '#f0c040')
        # kitchen behind the hatch
        k.m('plaster', '#c8b090'); k.face((-3, 0, -4), (6, 0, 0), (0, 4.5, 0)); k.face((-3, 0, -0.5), (0, 0, -3.5), (0, 4.5, 0)); k.face((3, 0, -4), (0, 0, 3.5), (0, 4.5, 0))
        k.face((-3, 4.5, -4), (6, 0, 0), (0, 0, 3.5))
        k.m('tile', '#8a7a68'); k.face((-3, 0.01, -0.5), (6, 0, 0), (0, 0, -3.5))
        k.m('wood', '#6a4a30'); k.box(0, 0, -3.6, 5.6, 1.0, 0.7, b=0.03); k.box(0, 4.2, -1.5, 6, 0.3, 0.3, b=0.03)
        with k.at(-1.9, 0, -3.98): shelf(k, 1.5, 1.5, 0.3); crockery(k, 1.5, 1.5)
        # hanging board on the left; its face and the menu are added by the view
        k.m('metal', '#2e2a28'); k.rod((-2.6, 3.3, -3.2), (-0.9, 3.3, -3.2), 0.03)
        for x in (-2.1, -1.4): k.rod((x, 3.3, -3.2), (x, 2.7, -3.2), 0.015, n=4)
        k.m('boards', '#8a7a68'); k.box(-1.75, 1.3, -3.2, 1.1, 1.4, 0.06, b=0.01)
        armour(k, 2.2, 0, -3.3, -0.4, 1.05)
        cauldron(k, 1.2, 1.0, -3.6, 0.3, '#c88030', True)
        for i in range(3): k.m('paper', '#c8a070'); k.box(-0.6 + i * 0.4, 1.0, -3.5, 0.28, 0.34, 0.2, b=0.01)
        # towers
        for x, z, r, h in ((-W / 2, 0, 2.6, 10), (W / 2, 0, 2.6, 10), (-W / 2, -D, 2.4, 9), (W / 2, -D, 2.4, 9), (5, -D + 2, 3.2, 14)):
            k.m('ashlar', ST); k.lathe([(r * 1.1, 0), (r, 1), (r, h - 1.2), (r * 1.2, h - 0.5), (r * 1.2, h + 0.6), (r, h + 0.6), (r, h), (0, h)], x, 0, z, 16)
            k.m('ashlar', ST2)
            for i in range(10):
                a = i / 10 * TAU; k.box(x + math.cos(a) * r * 1.1, h + 0.6, z - math.sin(a) * r * 1.1, r * 0.4, 0.9, 0.5, b=0.03, yaw=a + PI / 2)
            for i in range(3):
                a = i * 2.1 + 0.3
                with k.at(x + math.sin(a) * r, h * 0.55, z + math.cos(a) * r, a): far_window(k, 0, 0, 0.8, 1.8, 'round', True, (ST2, 'paint'), '#c88040')
            if h > 12: flag(k, x, h, z, 5, '#b8342a', '#f0c040', 3)
    # tall sign on the roof, turned toward the approach. Face centred at world (5, 18, -2), yaw -0.8, radius 4.2.
    with k.at(5, 0, -2, -0.8):
        k.m('boards', '#6a5a50'); k.box(0, H, -0.9, 9, 17, 0.5, b=0.05)
        k.m('wood', '#5a4a40')
        for x in (-3.5, 3.5): k.box(x, H, -0.5, 0.6, 17.5, 0.6, b=0.05); k.beam((x, H, -4), (x, H + 8, -1), 0.4)
        k.box(0, H + 17, -0.8, 10, 0.6, 1, b=0.05)
        with k.at(0, 18, -0.5, rx=PI / 2):
            k.m('wood', '#6a3a24'); k.cyl(0, 0, 0, 4.4, 0.5, n=32, b=0.08)
            k.m('glow', '#ffb050'); k.torus(0, 0.5, 0, 4.3, 0.16, 40, 6)
        k.m('glow', '#ffa040')
        for i in range(16):
            a = i / 16 * TAU; k.ball(math.cos(a) * 4.3, 18 + math.sin(a) * 4.3, 0.1, 0.22, n=6)


def build(k):
    k.minbevel = 1
    for i in range(6): house(k, i)
    for i in range(2): cheap(k, i)
    landmarks(k)
    k.minbevel = 0.2; k.wear = 0.15
    with k.obj('lib_eatery', solo=True, aodist=2.5): eatery(k)
    with k.obj('lib_friar', solo=True, aodist=1.5): friar(k)
