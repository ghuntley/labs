from royal import *

AO = dict(rays=8, dist=4, strength=0.6, ground=0.0)


def build(k):
    k.wear = 0.04; k.minbevel = 0.5
    with k.at(0, 0, -32): palace(k, True)
    # great doorway
    with k.at(0, 0, -32):
        o = opening(0, 3, 5, 8, 'round', 14)
        k.m('paint', TRIM)
        for i in range(3): k.frame(opening(0, 3, 5 + i * 0.9, 8 + i * 0.45, 'round', 14), 0.45, -0.6 + i * 0.3, 0.2 + i * 0.25, b=0.05, closed=False)
        for f in (-1, 1):
            column(k, f * 4.4, 0.6, 9, 0.4, 3, 12); k.box(f * 4.4, 12, 0.6, 1.2, 0.5, 1.2)
            k.cyl(f * 4.4, 12.5, 0.6, 0.5, 3, 0.03, 8)
        k.m('wood', '#5a3820')
        for f in (-1, 1):
            with k.at(f * 2.45, 3, -0.8, -f * 1.35):
                with k.at(-f * 1.25, 0, 0): door_leaf(k, 2.5, 6.5, 'flat', 'panel', '#5a3820', t=0.2)
        k.m('paint', '#2a2018'); k.box(0, 3, -2.9, 6, 9, 0.1, b=0)
        k.m('lamp', '#c88a48'); k.shape(opening(0, 3, 3, 5, 'round', 10), -2.8)
        for f in (-1, 1): royal_banner(k, f * 6.0, 19, 0.9, 1.8, 6.5)
        crest(k, 0, 13.4, 0.3, 1.6, BLUE)
        for f in (-1, 1):
            for i in (1, 3, 5): royal_banner(k, f * (7 + i * 5), 14, -1.4, 1.8, 6)

    # landing and steps
    k.m('lime', STONE); k.box(0, 0, -29, 28, 3, 6, b=0.05)
    k.m('flag', '#d8ccb8'); k.face((-14, 3.005, -26), (28, 0, 0), (0, 0, -6))
    k.m('marble', '#e0d6c4')
    n = 15
    for i in range(n):
        sh, sd = 3 / n, 8 / n; k.box(0, 0, -26 + (n - i) * sd / 2, 16, sh * (i + 1), (n - i) * sd, b=0, skip='nb')
    for f in (-1, 1):
        k.m('lime', STONE)
        with k.at(f * 8.5, 0, 0, PI / 2): k.prism([(18.3, 0), (26, 0), (26, 3.6), (25, 3.6), (19.5, 1.2), (18.3, 1.2)], -0.5, 0.5, b=0.04)
        k.m('paint', TRIM); k.box(f * 8.5, 0, -18.9, 1.4, 1.5, 1.4, b=0.05); urn(k, f * 8.5, 1.5, -18.9, 1.5, flowers=('#e04a5a', '#f0c040', '#ffffff'))
        k.m('marble', '#e8e0d0'); balustrade(k, (f * 9, 3, -26.2), (f * 13.8, 3, -26.2), 1.0, 0.5, n=6); balustrade(k, (f * 13.8, 3, -26.2), (f * 13.8, 3, -31.8), 1.0, 0.5, n=6)
        urn(k, f * 13.8, 4.1, -26.2, 1.0)
    # carpet, flush with the ground
    with k.obj('carpet', noao=True, noshadow=True):
        y = 0.012
        k.m('carpet', '#b01c24'); k.face((-2, y, 22), (4, 0, 0), (0, 0, -40)); k.face((-2, 3 + y, -26), (4, 0, 0), (0, 0, -8.5))
        for i in range(n):
            sh, sd = 3 / n, 8 / n; z = -18 - i * sd
            k.m('carpet', '#b01c24'); k.face((-2, sh * (i + 1) + y, z), (4, 0, 0), (0, 0, -sd)); k.face((-2, sh * i, z + y), (4, 0, 0), (0, sh + y, 0))
            k.m('gold', '#d8b050'); k.rod((-2.1, sh * (i + 1) + 0.03, z - sd + 0.04), (2.1, sh * (i + 1) + 0.03, z - sd + 0.04), 0.025, n=4, cap=False)
        k.m('carpet', '#d8a840')
        for f in (-1, 1): k.face((f * 1.8 - 0.06, y + 0.004, 22), (0.12, 0, 0), (0, 0, -40)); k.face((f * 1.8 - 0.06, 3 + y + 0.004, -26), (0.12, 0, 0), (0, 0, -6))

    # paving
    with k.obj('paving', noao=True, noshadow=True):
        k.m('tile', '#d8c8b0', uv=1.6); k.face((-34, 0, 100), (68, 0, 0), (0, 0, -134))
        for f in (-1, 1):
            k.face((min(f * 34, f * 64), 0, -22), (30, 0, 0), (0, 0, -12)); k.face((min(f * 34, f * 64), 0, 100), (30, 0, 0), (0, 0, -60))
        k.m('flag', '#e0d4c0')
        for r0, r1 in ((6, 8), (13, 14)): k.lathe([(r1, 0.006), (r0, 0.006)], 0, 0, 50, 48)
        for f in (-1, 1): k.face((f * 3.2 - 0.4, 0.006, 22), (0.8, 0, 0), (0, 0, -40)); k.face((f * 26 - 0.5, 0.006, 60), (1, 0, 0), (0, 0, -80))
        for z in (-10, 5, 36): k.face((-26, 0.007, z + 0.4), (52, 0, 0), (0, 0, -0.8))
        k.m('grass', '#6a8a40')
        for f in (-1, 1): k.face((min(f * 34, f * 64), 0, 40), (30, 0, 0), (0, 0, -62))
        k.m('gravel', '#c8b898')
        for f in (-1, 1):
            k.face((min(f * 34, f * 60), 0.008, 8.5), (26, 0, 0), (0, 0, -3)); k.face((f * 46 - 1.5, 0.009, 38), (3, 0, 0), (0, 0, -60)); k.lathe([(5, 0.01), (0, 0.01)], f * 46, 0, 7, 24)
            k.face((min(f * 34, f * 44), 0.011, 27.5), (10, 0, 0), (0, 0, -5))

    # fountain
    lv = fountain(k, 0, 50, 5, '#e4dccc', 'marble', 2); k.extras['water'] = [[round(r, 2), round(y, 2)] for r, y in lv]
    k.m('gold', '#d8b050'); k.ball(0, lv[-1][1] + 1.9, 50, 0.35, 1.3)

    # gardens
    for f in (-1, 1):
        gazebo(k, f * 46, 7, 2.5, '#ece4d4', '#7a5a48')
        for (x, z) in ((52, -15), (52, 33)): statue(k, f * x, 0, z, -f * PI / 2, 1.0)
        for (x, z) in ((38, 3.5), (38, 10.5)): urn(k, f * x, 0, z, 1.4, flowers=('#e04a5a', '#f080a0', '#ffffff'))
        for z in (-2, 16):
            with k.at(f * 52, 0, z, -f * PI / 2):
                k.m('marble', '#e0d8c8'); k.box(0, 0.4, 0, 2.2, 0.12, 0.6); k.box(-0.8, 0, 0, 0.2, 0.4, 0.5); k.box(0.8, 0, 0, 0.2, 0.4, 0.5)
    # lamps along the edges of the square, outside the band used for grandstands
    lamps = []
    for f in (-1, 1):
        for z in (-24, -8, 10, 36, 56): grand_lamp(k, f * 31, z); lamps.append([f * 31, 5.8, z])
        for x in (18, 28): grand_lamp(k, f * x, -27); lamps.append([f * x, 5.8, -27])
    k.extras['lamps'] = lamps

    # enclosing walls and wings
    with k.obj('outer', noao=True):
        for f in (-1, 1):
            with k.at(f * 72, 0, 20, -f * PI / 2):
                hall(k, 0, 0, -6, 110, 12, 14, 7, 14, 2, False, True)
            turret(k, f * 68, 0, 78, 4.5, 24, 16, 14, True); turret(k, f * 68, 0, -36, 4.5, 26, 16, 14)
            with k.at(f * 42, 0, 92, PI):
                k.m('lime', STONE, uv=1.5); k.box(0, 0, -3, 52, 10, 6, b=0, skip='b')
                k.m('paint', TRIM); k.box(0, 9.6, 0.2, 52, 0.6, 0.8, b=0); merlons(k, -26, 26, 10.2, 0.2, 2)
                for i in range(8): win(k, -22 + i * 6.3, 2, 2.4, 5.5, 'round')
            turret(k, f * 16, 0, 94, 4, 20, 14, 14, True)
        with k.at(0, 0, 91, PI):
            k.m('lime', STONE, uv=1.5); wall(k, 26, 14, 6, [opening(0, 0, 14, 12, 'seg', 12)])
            k.m('paint', TRIM); merlons(k, -13, 13, 14, -0.3, 2); k.frame(opening(0, 0, 14, 12, 'seg', 12), 0.8, 0, 0.4, b=0, closed=False)
        # far curtain behind the palace
        k.m('lime', STONE, uv=2); k.box(0, -2, -100, 200, 16, 8, b=0)

    # festive pavilions for the day crowd and the gala, kept off the open square
    with k.obj('festive', noao=True):
        for i, (x, z) in enumerate(((-24, 48), (24, 48), (-24, 64), (26, 66), (-26, -22), (26, -22))):
            with k.at(x, 0, z, i): pavilion(k, 3.2, *((BLUE, YEL) if i % 2 == 0 else ('#b03a3a', '#f0e0c0')))
        for f in (-1, 1):
            for z in (-16, 1, 46): bunting(k, (f * 31, 5.5, z), (f * 31, 5.5, z + 16 if z < 40 else z + 10), 1.0, (BLUE, YEL, '#f0f0f0'), 0.6)
