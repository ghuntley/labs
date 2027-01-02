"""The Dragon's Keep: ledge, broken bridge, courtyard of armoured statues, stairs and the tallest tower."""
from more import *

AO = dict(rays=10, dist=4, strength=0.7)
ST, DK, RF = '#66666e', '#505058', '#3a3c46'


def B(k, x0, y0, z0, x1, y1, z1, b=0, **kw):
    k.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, b=b, **kw)


def spire_tower(k, x, z, r, y0, h, rh, lit=False, n=16):
    with k.use('castle', k.vary(ST, 0.08), uv=1.5):
        k.lathe([(r * 1.15, 0), (r, h * 0.15), (r * 0.9, h - r * 0.8), (r * 1.25, h - r * 0.2), (r * 1.25, h + r * 0.8), (r * 1.1, h + r * 0.8)], x, y0, z, n)
    with k.use('castle', DK):
        for i in range(12):
            a = i / 12 * TAU; k.box(x + math.cos(a) * r * 1.05, y0 + h - r * 0.7, z - math.sin(a) * r * 1.05, r * 0.18, r * 0.5, r * 0.3, b=0, yaw=a + PI / 2)
    for i in range(5):
        a = i / 5 * TAU + 0.3
        with k.at(x + math.sin(a) * r * 1.25, y0 + h, z + math.cos(a) * r * 1.25, a):
            o = opening(0, 0, r * 0.3, r * 0.65, 'gothic', 6)
            with k.use('glow' if lit else 'window', '#ffb040' if lit else '#202028'): k.shape(o, 0.05)
            with k.use('castle', DK): k.frame(o, r * 0.06, -0.1, 0.2, b=0, closed=False)
    with k.use('slate', RF, uv=1.5): spire(k, x, y0 + h + r * 0.8, z, r * 1.2, rh, n, 1.15, None, 1.3)
    with k.use('metal', '#2a2a30'):
        k.rod((x, y0 + h + r * 0.8 + rh - 1, z), (x, y0 + h + r * 0.8 + rh + r, z), 0.15, 0.03, 5)
        for i in range(8):
            a = i / 8 * TAU; c, s = math.cos(a), math.sin(a); yy = y0 + h - r * 0.2
            k.rod((x + c * r * 1.2, yy, z + s * r * 1.2), (x + c * r * 1.7, yy + r * 0.3, z + s * r * 1.7), r * 0.06, 0.01, 5)


def broken_wall(k, x0, x1, z, y, h, t=1.2, jag=1.5):
    """Wall along X with a ragged top."""
    n = max(2, int((x1 - x0) / 1.5))
    for i in range(n):
        a = x0 + (x1 - x0) * i / n; b = x0 + (x1 - x0) * (i + 1) / n; hh = h + k.r.uniform(-jag, jag)
        with k.use('castle', k.vary(ST, 0.06), uv=1.2): B(k, a, y, z - t / 2, b + 0.01, y + hh, z + t / 2, skip='b')
        if i % 2 == 0 and k.r.random() < 0.7:
            with k.use('castle', DK): B(k, a + 0.2, y + hh, z - t / 2, b - 0.2, y + hh + 1, z + t / 2, 0.05)


def knight(k, x, z, yaw):
    """Weathered colossus leaning on a great sword."""
    with k.use('castle', DK): k.box(x, 8, z, 2.4, 0.5, 2.4, b=0.06); k.box(x, 8.5, z, 2.0, 0.9, 2.0, b=0.05); k.box(x, 9.4, z, 2.3, 0.3, 2.3, b=0.05)
    with k.at(x, 9.7, z, yaw, sc=2.5), k.use('rock', '#6c6a74', uv=0.4):
        for f in (-1, 1):
            k.box(f * 0.14, 0, 0.05, 0.16, 0.12, 0.3, b=0.03)
            k.lathe([(0.07, 0.1), (0.09, 0.4), (0.08, 0.55), (0.12, 0.95)], f * 0.14, 0, 0, 10, hard=70)
            k.ball(f * 0.3, 1.5, 0, 0.15, 0.75, n=10)
            k.tube([(f * 0.32, 1.45, 0), (f * 0.34, 1.2, 0.12), (f * 0.06, 1.12, 0.36)], 0.075, 8)
        k.lathe([(0.3, 0.6), (0.2, 1.05), (0.27, 1.4), (0.24, 1.55), (0.1, 1.64)], n=12, sz=0.7, hard=70)
        k.lathe([(0.12, 1.62), (0.15, 1.75), (0.15, 1.9), (0.1, 2.0), (0, 2.06)], n=12, hard=80)
        k.box(0, 1.95, -0.02, 0.05, 0.2, 0.3, b=0.01, top=(1, 0.5))
        k.box(0, 0, 0.38, 0.14, 1.0, 0.04, b=0.01); k.box(0, 1.0, 0.38, 0.5, 0.07, 0.08, b=0.01); k.cyl(0, 1.05, 0.38, 0.03, 0.25, n=6); k.ball(0, 1.32, 0.38, 0.05, n=8)
        k.drape(-0.32, 0.32, 0.05, 1.55, -0.2, 4, 0.04, rows=4, flare=-0.15)


def build(k):
    k.minbevel = 0.5; k.shade = grime(8, 3, 0.3)
    # ---- ledge
    with k.use('basalt', '#5a5660', uv=1.5): B(k, -12, 12, 30, 12, 14, 80)
    for i in range(14):
        f = 1 if i % 2 else -1; rock(k, f * k.r.uniform(11, 14), 14, 31 + i * 3, k.r.uniform(1.5, 3.5), (1, 0.8, 1), '#4a4650', 'basalt')
    with k.use('castle', DK):
        for i in range(16):
            x = -11.5 + i * 1.5
            if abs(x) > 3.5: k.box(x, 14, 30.4, 1.4, k.r.uniform(0.4, 1.3), 0.8, b=0.05, yaw=k.r.uniform(-0.1, 0.1))
    # broken bridge stub on the near side
    with k.use('castle', ST): B(k, -3, 10, 27, 3, 14, 30.5)
    for i in range(6):
        with k.use('castle', k.vary(ST, 0.1)): k.box(-2.5 + i, 12.5 + k.r.random(), 26.6 + k.r.random() * 0.5, 1, 0.8, 1.2, b=0.05, yaw=k.r.uniform(-0.3, 0.3))
    # rope anchor beside the ledge edge
    timber(k, (-1.8, 13.5, 31), (-1.8, 17.6, 31), 0.45, c='#4a3a30')
    with k.use('rope', '#8a7050'):
        for i in range(5): k.torus(-1.8, 16.8 + i * 0.1, 31, 0.3, 0.05, 10, 5)

    # ---- far bridgehead
    with k.use('castle', ST): B(k, -3, -16, -4, 3, 7.8, 2)
    with k.use('flag', '#6a6670'): B(k, -3.1, 7.8, -4, 3.1, 8, 2.1)
    with k.use('castle', DK):
        for s in (-1, 1):
            for i in range(5): k.box(s * 3.2, 8, -3.5 + i * 1.2, 0.5, k.r.uniform(0.5, 1.1), 1.1, b=0.04)
        for i in range(5): k.box(-2.4 + i * 1.2, 6.5 + k.r.random(), 2.3, 1.1, 0.9, 1, b=0.05, yaw=k.r.uniform(-0.3, 0.3))
    with k.use('rough', '#5a4636'): k.cyl(1.6, 8, -1.5, 0.25, 4.8, 0.22, 10)
    with k.use('rope', '#8a7050'):
        for i in range(5): k.torus(1.6, 10.5 + i * 0.1, -1.5, 0.27, 0.05, 10, 5)
    chain(k, (1.6, 11, -1.5), (3.2, 9, -3.5), 0.4, 0.06)
    # ruined piers in the chasm
    for z, h in ((10, 2), (19, 5)):
        with k.use('castle', DK, uv=1.5): k.box(-1, -16, z, 5, 16 + h, 4, b=0, top=(0.8, 0.8))

    # ---- courtyard
    with k.use('castle', DK, uv=2): B(k, -15, -16, -42, 15, 7.8, -3)
    with k.use('flag', '#77737c', uv=1.3): k.face((-14, 8, -4), (28, 0, 0), (0, 0, -30), 2)
    with k.use('castle', ST): B(k, -15, 7.8, -4, 15, 8, -3)
    # gate wall with arch
    broken_wall(k, -15, -3, -3.5, 8, 8, 1.2, 1.2); broken_wall(k, 3, 15, -3.5, 8, 8, 1.2, 1.2)
    with k.at(0, 8, -2.9), k.use('castle', ST):
        o = opening(0, 0, 6, 8.5, 'gothic', 12); wall(k, 9, 11, 1.4, [o])
        with k.use('castle', '#7e7a86'): k.frame(o, 0.6, -1.6, 0.2, b=0.05, closed=False)
        crenels(k, (-4.5, -0.7), (4.5, -0.7), 11, 1.2, 1.2, 1.2, 0.8)
    with k.use('rust', '#5a4a44'):
        for i in range(-4, 5): k.box(i * 0.6, 13.2 + abs(i) * 0.1, -3.6, 0.12, 3, 0.12, b=0)
        k.box(0, 14, -3.6, 5.4, 0.12, 0.14, b=0)
    spire_tower(k, -15, -3.5, 3.5, -16, 40, 12); spire_tower(k, 15, -3.5, 3.5, -16, 36, 11)
    # side walls
    for s in (-1, 1):
        with k.at(s * 14.6, 0, -22, PI / 2): broken_wall(k, -20, 19, 0, 8, 14 if s < 0 else 18, 1.4, 2.5)
        with k.at(s * 13.9, 8, -22, -s * PI / 2):
            for u in (-12, -4, 4, 12):
                with k.use('castle', '#7a7682'): k.box(u, 0, 0.3, 1.2, 12, 0.8, b=0.05)
            for u in (-8, 0, 8):
                o = opening(u, 3, 3, 7, 'gothic', 10)
                with k.use('castle', '#3a3842'): k.shape(o, 0.03)
                with k.use('castle', '#7e7a86'): k.frame(o, 0.4, 0, 0.3, b=0.04, closed=False)
                if s < 0 and u != 0: banner(k, u, 11, 0.5, 2.2, 6, '#6a1a1a', '#8a7040')
    for x, z in ((-6, -12), (6, -12), (-6, -22), (6, -22)): knight(k, x, z, PI / 2 if x < 0 else -PI / 2)
    # freestanding arch behind the reveal spot
    with k.at(0, 8, -18), k.use('castle', ST):
        o = opening(0, 0, 5, 7, 'gothic', 12); wall(k, 8, 9, 1.2, [o])
        with k.use('castle', '#7e7a86'): k.frame(o, 0.5, -1.4, 0.2, b=0.05, closed=False)
        k.prism([(-4, 9), (4, 9), (1, 11.5), (-1.5, 10.5)], -1.2, 0)
    banner(k, -3.3, 16.5, -16.7, 1.1, 4, '#6a1a1a', '#8a7040'); banner(k, 3.3, 16.5, -16.7, 1.1, 4, '#6a1a1a', '#8a7040')
    for s in (-1, 1): brazier(k, s * 4.8, 8, -16.5, 1.2)

    # ---- stairs
    with k.use('castle', '#7a7682'):
        stairs(k, 5, 8, 24, 40, 11.5, 8, -8)
        B(k, 9, 8, -40, 14, 16, -32)
        with k.at(9, 16, -37.5, PI / 2): stairs(k, 5, 6, 11, 30)
        B(k, -2, 8, -40, 9, 16, -35); B(k, -10, 8, -40, -2, 22, -35)
    with k.use('castle', ST, uv=1.3):
        B(k, -14, 8, -35, -10, 22, -34); B(k, -10, 8, -35, 9, 15.5, -34)
        B(k, -16, 8, -43, 16, 34, -40)
        crenels(k, (-14, -40.5), (14, -40.5), 34, 1, 1.4, 1.4, 1)
    # parapets
    with k.use('castle', DK):
        k.beam((8.8, 9.7, -10), (8.8, 17, -32), 0.5, 0.3, 0.03)
        with k.at(8.8, 0, 0, PI / 2): k.prism([(10, 8), (32, 8), (32, 17), (10, 9.7)], -0.2, 0.2)
        B(k, -10, 22, -35, -2, 23.1, -34.6, 0.04)
        k.beam((9, 16.8, -34.8), (-2, 22.8, -34.8), 0.4, 1.0, 0.03)
        with k.at(0, 0, -34.8): k.prism([(9, 15.5), (9, 16.6), (-2, 22.6), (-2, 15.5)], -0.15, 0.15)
    # blind arcading under the stairs
    for u in (-7, -2, 3):
        o = opening(u, 8, 3.4, 6, 'gothic', 10)
        with k.use('castle', '#34323c'): k.shape(o, -33.97)
        with k.use('castle', '#7e7a86'): k.frame(o, 0.4, -34, -33.7, b=0.04, closed=False)
    with k.at(0, 0, -40):
        for u in (-4, 2, 8, 12):
            o = opening(u, 25, 2, 6, 'gothic', 8)
            with k.use('window', '#202028'): k.shape(o, 0.05)
            with k.use('castle', '#7e7a86'): k.frame(o, 0.35, 0, 0.3, b=0, closed=False)
        banner(k, 5, 32, 0.4, 2.4, 8, '#6a1a1a', '#8a7040')

    # ---- the tallest tower, door at (-10, 22, -37.5) facing east
    with k.at(-10, 22, -37.5, PI / 2):
        o = opening(0, 0, 2, 3, 'gothic', 10)
        with k.use('castle', ST): wall(k, 6, 9, 3, [o])
        with k.use('castle', '#86828e'): k.frame(o, 0.4, 0, 0.3, b=0.05, closed=False)
        with k.use('paint', '#0c0a10'): k.box(0, 0, -2.8, 3, 4, 0.2, b=0)
        torch(k, -2, 2.2, 0); torch(k, 2, 2.2, 0)
    single_door(k, 'towerdoor', 2, 3, kind='gothic', style='plank', c='#4a3428', metal='#3a3634', t=0.16)
    spire_tower(k, -17, -39, 5.5, -16, 80, 26, True, 20)
    with k.use('castle', ST, uv=1.5): B(k, -16, 8, -41, -12.8, 31, -34.5); B(k, -16, 31, -41, -10, 40, -34.5, top=(0.8, 0.8))
    spire_tower(k, 4, -52, 6, 0, 52, 18); spire_tower(k, 18, -44, 4.5, -16, 62, 15); spire_tower(k, -4, -62, 5, 0, 66, 20)
    spire_tower(k, 26, -24, 4, -16, 44, 12); spire_tower(k, -26, -20, 4, -16, 40, 12)
    with k.use('castle', DK, uv=2): B(k, -14, 0, -64, 18, 40, -43)
    with k.use('slate', RF, uv=2): hip_roof(k, 30, 18, 12, 0.5, 2, 40, -53)

    # ---- dressing
    for i in range(40):
        x, z = k.r.uniform(-13, 8), k.r.uniform(-33, -5)
        if abs(x) < 3 or (abs(abs(x) - 6) < 2 and min(abs(z + 12), abs(z + 22)) < 2) or math.hypot(x + 10, z + 16) < 3 or math.hypot(x + 12.8, z + 30) < 2.5 or (abs(z + 18) < 2 and abs(x) < 6): continue
        s = k.r.uniform(0.2, 0.7)
        with k.use('castle', k.vary(ST, 0.15)): k.box(x, 7.95, z, s * 1.4, s * 0.6, s, b=0.04, yaw=k.r.random() * 3)
    for (x, z, a) in ((-11, -9, 0.4), (5, -29, 1.2), (-3, -31.5, 1.7)):
        with k.at(x, 8.5, z, a), k.use('castle', '#7e7a86'): k.rod((-1.5, 0, 0), (1.5, 0, 0), 0.5, n=10)
    # puddle rim and dragon egg
    with k.use('castle', DK):
        for i in range(12):
            a = i / 12 * TAU; k.blob(-10.4 + math.cos(a) * 1.3, 8, -16 + math.sin(a) * 1.0, 0.25, (1, 0.3, 1), sub=1)
    with k.use('rough', '#4a3a2c'):
        for i in range(16):
            a = i / 16 * TAU; k.rod((-12.9 + math.cos(a) * 0.9, 8.2, -30 + math.sin(a) * 0.9), (-12.9 + math.cos(a + 1.5) * 0.9, 8.3 + k.r.random() * 0.2, -30 + math.sin(a + 1.5) * 0.9), 0.08, n=5)
    with k.use('gloss', '#6a2a5a'): k.ball(-12.9, 8.9, -30, 0.55, 1.35, n=16)
    with k.use('gold', '#c89a40'):
        for i in range(10): a = i * 2.4; k.ball(-12.9 + math.cos(a) * 0.5, 8.6 + (i % 4) * 0.2, -30 + math.sin(a) * 0.5, 0.1, n=6)
    k.shade = None

    # ---- crags
    with k.obj('crags', noao=True):
        crag(k, 0, -20, 46, 20, 33.5, '#4a4450', n=16, rows=8, jag=0.15, top=0.85)
        crag(k, 0, -20, -30, 36, 27, '#4a4450', n=18, rows=8, jag=0.15, top=0.85)
        for s in (-1, 1):
            crag(k, s * 26, -20, 44, 9, 44 - s * 6, '#4a4450', jag=0.3, top=0.2)
            crag(k, s * 40, -20, 15, 12, 45, '#443e4a', jag=0.3, top=0.15)
            crag(k, s * 45, -20, -50, 18, 80, '#443e4a', jag=0.3, top=0.15)
            crag(k, s * 70, -20, -10, 20, 70, '#443e4a', jag=0.3, top=0.2)
        crag(k, 0, -20, -100, 40, 90, '#443e4a', n=14, jag=0.3, top=0.2)
        crag(k, -24, -20, 80, 16, 45, '#4a4450', jag=0.3, top=0.3)
        crag(k, 0, -20, 75, 22, 33.5, '#4a4450', n=14, rows=6, jag=0.15, top=0.8)
        for i in range(8): crag(k, k.r.choice([-1, 1]) * k.r.uniform(14, 32), -16, k.r.uniform(4, 26), k.r.uniform(1.5, 3), k.r.uniform(6, 14), '#3a3440', n=8, rows=5, top=0.1)
