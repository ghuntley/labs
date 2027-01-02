"""The dwarves' forest forge and the great snare tree."""
from more import *

AO = dict(rays=12, dist=2, strength=0.65)


def anvil(k):
    stump(k, 0, 0, 0.4, 0.5)
    k.m('metal', '#4a4a50')
    k.box(0, 0.5, 0, 0.5, 0.1, 0.36, b=0.02); k.box(0, 0.6, 0, 0.3, 0.15, 0.22, b=0.02, top=(1.3, 1.1)); k.box(-0.05, 0.75, 0, 0.8, 0.15, 0.3, b=0.02)
    k.rod((0.35, 0.83, 0), (0.7, 0.87, 0), 0.1, 0.01, 8)


def build(k):
    # forge at (0, 55): a beehive of fieldstones
    with k.at(0, 0, 55):
        k.m('rubble', '#7a7064', uv=0.6); k.lathe([(1.5, -0.2), (1.4, 0.8), (1.0, 1.8), (0.5, 2.5), (0.45, 3.0), (0.3, 3.0), (0.3, 2.6)], n=16, hard=70)
        for r in range(6):
            y = 0.15 + r * 0.38; rad = [1.48, 1.44, 1.36, 1.2, 1.05, 0.85][r]; n = int(rad * 9)
            for i in range(n):
                a = (i + r * 0.5) / n * TAU
                if r in (1, 2) and abs(math.atan2(math.sin(a - PI / 2), math.cos(a - PI / 2))) < 0.4: continue
                with k.use('rock', k.vary('#80766a', 0.18), uv=0.3): k.blob(math.cos(a) * rad, y, math.sin(a) * rad, 0.26, (1, 0.75, 1), 0.2, sub=1)
        o = opening(0, 0.4, 1.0, 0.9, 'round', 8)
        k.m('glow', '#ff6a18'); k.shape(o, 1.47)
        k.m('rock', '#5a524a', uv=0.3); k.frame(o, 0.18, 1.2, 1.6, b=0.04, closed=False)
        k.m('glow', '#ff7a20'); k.cyl(0, 2.8, 0, 0.32, 0.05, n=10)
        # bellows
        with k.at(1.9, 0, 0.6, -1.2):
            k.m('leather', '#6a4a30'); k.prism([(-0.5, 0.6), (0.5, 0.75), (-0.5, 1.0)], -0.25, 0.25, b=0.05)
            k.m('wood', '#7a5a3a'); k.beam((-0.6, 0.58, 0), (0.5, 0.74, 0), 0.55, 0.05); k.beam((-0.6, 1.03, 0), (0.5, 0.78, 0), 0.55, 0.05)
            for s in (-1, 1): k.box(-0.3, 0, s * 0.2, 0.08, 0.62, 0.08)
    with k.at(0, 0, 59): anvil(k)
    with k.at(7, 0, 57):
        rustic_table(k, 1.6, 1.0, 1.0)
        bottle(k, 0.3, 1.0, 0.1, '#c88a20', 1.4, 1); bottle(k, 0.55, 1.0, -0.2, '#4a6a8a', 1.1, 0)
        k.m('metal', '#55555a')
        for i in range(3): k.box(-0.5 + i * 0.2, 1.0, 0.1, 0.04, 0.03, 0.5, b=0, yaw=0.2 * i)
        k.m('gold', '#d8b050')
        for i in range(3): k.box(-0.4 + (i % 2) * 0.22, 1.0 + (i // 2) * 0.08, -0.3, 0.2, 0.08, 0.1, b=0.01, top=0.8)
    barrel(k, -4.5, 0, 54.5, 0.45, 0.9); k.m('water', '#30404a'); k.cyl(-4.5, 0.9, 54.5, 0.36, 0.01, n=12)
    barrel(k, -5.4, 0, 55.3, 0.4, 1.0); crate(k, 5, 0, 53.5, 0.8, yaw=0.3); crate(k, 5.1, 0.8, 53.5, 0.6, yaw=0.8)
    # tool rack and shelter behind the forge
    for s in (-1, 1): timber(k, (s * 3.5, 0, 51.5), (s * 3.5, 3.6, 51.5), 0.25); timber(k, (s * 3.5, 0, 56.5), (s * 3.5, 4.4, 56.5), 0.25)
    timber(k, (-3.8, 3.6, 51.5), (3.8, 3.6, 51.5), 0.25); timber(k, (-3.8, 4.4, 56.5), (3.8, 4.4, 56.5), 0.25)
    k.m('shingle', '#6a5040'); k.beam((0, 3.75, 51), (0, 4.6, 57), 8.4, 0.12, 0)
    timber(k, (-3.5, 2.2, 51.6), (-1.2, 2.2, 51.6), 0.12)
    for i in range(6):
        x = -3.2 + i * 0.36
        k.m('wood', '#8a6a48'); k.rod((x, 2.2, 51.7), (x, 1.4 - (i % 2) * 0.2, 51.7), 0.025, n=5)
        k.m('metal', '#4a4a50'); k.box(x, 1.3 - (i % 2) * 0.2, 51.7, 0.2, 0.12, 0.1, b=0.01)
    k.m('scorched', '#2a2a2a'); k.blob(2.5, 0, 52.5, 1.0, (1.2, 0.6, 1), 0.3)
    for i in range(8):
        with k.use('bark', k.vary('#6a5440')): k.rod((-7, 0.2 + (i // 4) * 0.35, 58 + (i % 4) * 0.4 + (i // 4) * 0.2), (-5.6, 0.2 + (i // 4) * 0.35, 58 + (i % 4) * 0.4 + (i // 4) * 0.2), 0.2, n=7)

    # the snare tree at (0, -70) with a long limb over (0, 7, -64)
    bark = '#8a8070'
    root(k, [(0, -1, -70), (0.3, 3, -70), (-0.2, 7, -70.3), (0.2, 12, -70)], 1.5, 0.7, bark, 14, 'palebark', 0.06)
    for i in range(7):
        a = i / 7 * TAU; c, s = math.cos(a), math.sin(a)
        root(k, [(c, 1.5, -70 + s), (c * 2, 0.4, -70 + s * 2), (c * 3.4, -0.3, -70 + s * 3.4)], 0.6, 0.15, bark, 8, 'palebark')
    root(k, [(0, 5.5, -69.5), (0.2, 7, -67), (0, 7.4, -64), (-0.3, 8, -61)], 0.6, 0.2, bark, 10, 'palebark', 0.05)
    for i in range(6):
        a = i / 6 * TAU + 2; c, s = math.cos(a), math.sin(a)
        root(k, [(0, 8 + i * 0.6, -70), (c * 3, 10 + i * 0.5, -70 + s * 3), (c * 6, 12 + (i % 2), -70 + s * 6)], 0.5, 0.12, bark, 8, 'palebark')
    k.m('rope', '#a08a60')
    with k.at(0, 7.4, -64, rx=PI / 2):
        for i in range(3): k.torus(0, i * 0.08, 0, 0.36, 0.04, 12, 5)
    k.tube([(0, 7.3, -64.2), (0.1, 6.2, -68.6), (0.6, 1.2, -68.7)], 0.04, 5)
    for i in range(4): k.torus(0.1, 1.0 + i * 0.09, -70, 1.42, 0.045, 20, 5)
    # grove clutter
    for x, z, r in ((-12, -66, 1.2), (12.5, -62, 1.0), (-11, -52, 0.9), (10, -70, 1.4), (11, -51, 0.8)): rock(k, x, 0.2, z, r, (1.3, 0.7, 1), '#8a8a80', 'mossrock')
    for i in range(12): mushroom(k, k.r.uniform(-3, 3), 0, -70 + k.r.uniform(1.5, 2.8), k.r.uniform(1, 2.2), k.r.choice(['#b0402a', '#c8a060']))
    stump(k, -10, -60.5, 0.5, 0.6)
