from castle import *

AO = dict(rays=8, dist=4, strength=0.55, ground=0.0)
MARBLE = '#e4dccc'
FLOWERS = ('#e04a5a', '#f0c040', '#ffffff')
BEDS = ((41, -2), (41, 16), (50, -15), (41, -15), (50, 30), (41, 33))


def vase_urn(k, x, y, z, s=1.0, cols=FLOWERS):
    with k.use('trim', TRIM): k.lathe([(0.25 * s, 0), (0.25 * s, 0.08 * s), (0.1 * s, 0.2 * s), (0.12 * s, 0.35 * s), (0.4 * s, 0.6 * s), (0.45 * s, 0.85 * s), (0.5 * s, 0.9 * s), (0.42 * s, 0.9 * s)], x, y, z, 12, hard=60)
    if cols: bloom(k, x, y + 1.05 * s, z, 0.48 * s, cols, 12)
    else: shrub(k, x, y + 1.25 * s, z, 0.45 * s, n=10)


def candelabrum(k, x, z, h=6):
    """Five-light standard on a stone plinth."""
    with k.at(x, 0, z):
        with trimc(k): k.box(0, 0, 0, 1.1, 0.3, 1.1, b=0); k.box(0, 0.3, 0, 0.85, 0.6, 0.85, b=0, skip='tb'); k.box(0, 0.9, 0, 1.0, 0.15, 1.0, b=0)
        with k.use('metal', '#30343c'):
            k.lathe([(0.3, 0), (0.3, 0.15), (0.18, 0.4), (0.2, 0.8), (0.11, 1.1), (0.08, h - 1.05)], 0, 1.05, 0, 8, hard=60)
            for i in range(4):
                a = i * PI / 2 + PI / 4; c, s = math.cos(a), math.sin(a)
                k.tube([(0, h - 1.3, 0), (c * 0.4, h - 1.35, s * 0.4), (c * 0.8, h - 1.05, s * 0.8), (c * 0.9, h - 0.6, s * 0.9)], 0.04, 4, cap=False)
        with k.use('gold', GILT): k.lathe([(0.1, 0), (0.16, 0.1), (0.1, 0.2)], 0, h - 1.5, 0, 6); k.lathe([(0.12, 0), (0.18, 0.1), (0.12, 0.2)], 0, 2.2, 0, 6)
        for i in range(5):
            a = i * PI / 2 + PI / 4; px, pz, py = (math.cos(a) * 0.9, math.sin(a) * 0.9, h - 0.6) if i < 4 else (0, 0, h)
            with k.use('lamp', '#ffc878'): k.lathe([(0.12, 0), (0.22, 0.45)], px, py, pz, 6)
            with k.use('metal', '#30343c'): k.lathe([(0.27, 0.45), (0.1, 0.62), (0, 0.85)], px, py, pz, 6)


def standard(k, x, z, yaw, kind, h=9):
    """Tall pole carrying a hanging banner."""
    with k.at(x, 0, z, yaw):
        with trimc(k): k.lathe([(0.6, 0), (0.6, 0.4), (0.4, 0.6), (0.3, 1.0), (0, 1.0)], n=8)
        with k.use('metal', '#30343c'): k.cyl(0, 1, 0, 0.1, h - 1, 0.07, 6, cap=False)
        with k.use('gold', GILT): finial(k, 0, h, 0, 0.8); k.rod((0, h - 0.6, 0), (1.9, h - 0.6, 0), 0.04, n=4)
        cloth_banner(k, 1.0, h - 0.65, 0, 1.5, 5.6, kind=kind, wave=0.08, rod=False)


def tent(k, r=3, c1=BLUE, c2=YEL):
    n = 12
    prof = [(r, 2.6), (r * 0.72, 3.15), (r * 0.45, 3.9), (r * 0.22, 4.8), (0.05, 5.8)]
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        with k.use('fabric', c1 if i % 2 else c2):
            G = np.array([[(math.cos(a0 + (a1 - a0) * u) * rr * (1 - 0.05 * math.sin(u * PI)), y - 0.08 * math.sin(u * PI), -math.sin(a0 + (a1 - a0) * u) * rr * (1 - 0.05 * math.sin(u * PI))) for u in (0, 0.5, 1)] for rr, y in prof])
            k.grid(G); k.grid(G, flip=True)
            V_ = np.array([[G[0, q] - (0, 0.3 if q != 1 else 0.55, 0) for q in range(3)], G[0]]); k.grid(V_); k.grid(V_, flip=True)
            if i < 6:  # draped walls on the back half
                W_ = np.array([[(math.cos(a0 + (a1 - a0) * u) * r * (0.96 + 0.02 * math.sin(u * 12)), y, -math.sin(a0 + (a1 - a0) * u) * r * (0.96 + 0.02 * math.sin(u * 12))) for u in np.linspace(0, 1, 5)] for y in (0, 2.6)])
                k.grid(W_); k.grid(W_, flip=True)
        if i % 2 == 0:
            with k.use('paint', '#e8dcc0'): k.rod((math.cos(a0) * r * 0.97, 0, -math.sin(a0) * r * 0.97), (math.cos(a0) * r * 0.97, 2.6, -math.sin(a0) * r * 0.97), 0.06, n=5, cap=False)
    with k.use('paint', '#e8dcc0'): k.cyl(0, 0, 0, 0.1, 7, n=6, cap=False)
    with k.use('gold', GILT): finial(k, 0, 5.7, 0, 0.6)
    pennant(k, 0, 7, 0, 1.6, c1)
    # trestle with refreshments
    with k.use('fabric', '#f0e8d8'): k.box(0, 0.2, -0.9, 2.4, 0.7, 0.9, b=0, top=0.95)
    with k.use('gold', GILT):
        for x in (-0.7, 0.7): k.lathe([(0.06, 0), (0.02, 0.1), (0.08, 0.25), (0, 0.2)], x, 0.9, -0.8, 6)
    bloom(k, 0, 1.15, -0.9, 0.25, FLOWERS, 6)


def grand_fountain(k, x, z, r=5):
    """Basin ringed with piers, gadrooned bowls and a gilt crown. Returns water levels."""
    lv = [(r * 0.9, 0.6)]
    with k.use('marble', MARBLE):
        k.lathe([(r * 1.1, 0), (r * 1.1, 0.12), (r, 0.15), (r * 0.97, 0.55), (r * 1.04, 0.65), (r * 1.04, 0.78), (r * 0.98, 0.82), (r * 0.9, 0.8), (r * 0.88, 0.2), (0, 0.2)], x, 0, z, 40)
        for i in range(12):
            a = i * TAU / 12
            with k.at(x + math.sin(a) * r * 0.98, 0, z + math.cos(a) * r * 0.98, a):
                k.box(0, 0.1, 0.1, 0.7, 0.8, 0.5, b=0.04); k.lathe([(0.2, 0), (0.12, 0.15), (0.25, 0.35), (0, 0.7)], 0, 0.9, 0.1, 8, hard=80)
        y = 0.2; rr = r * 0.45; s = r / 4
        for t in range(2):
            h = (2.0 if t == 0 else 1.5) * s * (1 - t * 0.15)
            k.lathe([(rr * 0.55, 0), (rr * 0.55, 0.2 * s), (rr * 0.3, 0.45 * s), (rr * 0.22, 0.7 * s), (rr * 0.36, h * 0.5), (rr * 0.2, h * 0.72), (rr * 0.5, h * 0.8), (rr, h), (rr * 1.06, h + 0.15 * s), (rr * 0.95, h + 0.15 * s), (0, h - 0.1 * s)], x, y, z, 24, hard=60)
            with k.fine():
                for i in range(16):
                    a = i * TAU / 16; c, q = math.cos(a), math.sin(a)
                    k.tube([(x + c * rr * 0.3, y + h * 0.74, z + q * rr * 0.3), (x + c * rr * 0.7, y + h * 0.84, z + q * rr * 0.7), (x + c * rr * 1.03, y + h, z + q * rr * 1.03)], 0.07 * rr, 4, cap=False)
            lv.append((rr * 0.97, y + h + 0.08 * s)); y += h; rr *= 0.55
        for i in range(4):  # scrolls around the stem
            with k.at(x, 0.2, z, i * PI / 2 + PI / 4): k.tube(spline([(0, 1.6, 0.5), (0, 1.9, 1.2), (0, 1.3, 1.7), (0, 0.6, 1.6), (0, 0.5, 2.2)], 3), lambda t: 0.25 - 0.12 * t, 6)
        k.lathe([(rr * 0.5, 0), (rr * 0.3, 0.4 * s), (rr * 0.7, 0.8 * s), (rr * 0.3, 1.2 * s), (0, 1.6 * s)], x, y, z, 14, hard=80)
    with k.use('gold', GILT):
        k.ball(x, lv[-1][1] + 1.9, z, 0.35, 1.3)
        for i in range(4):
            a = i * PI / 2 + PI / 4; k.ball(x + math.sin(a) * 2.25, 0.72, z + math.cos(a) * 2.25, 0.16, n=8)
    return lv


def temple(k, x, z, r=2.5):
    with k.use('marble', MARBLE):
        k.cyl(x, 0, z, r + 0.3, 0.15, n=8); k.cyl(x, 0.15, z, r, 0.15, n=8)
        for i in range(8): a = i * TAU / 8; column(k, x + math.cos(a) * r * 0.88, z - math.sin(a) * r * 0.88, 3.0, 0.14, 0.3, 8)
        k.lathe([(r * 0.95, 3.3), (r, 3.4), (r, 3.7), (r * 1.1, 3.8), (r * 1.1, 3.9), (0, 3.9)], x, 0, z, 16)
    with k.use('scales', '#6a8a80', uv=0.6): k.lathe([(r * 1.08, 3.9), (r * 0.95, 4.5), (r * 0.7, 5.1), (r * 0.35, 5.5), (r * 0.12, 5.8), (0.03, 6.4)], x, 0, z, 16, hard=60)
    with k.use('gold', GILT): finial(k, x, 6.3, z, 0.7)


def ground(k, x0, z0, x1, z1, y=0.0, seg=None):
    k.face((x0, y, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), seg)


def worn(W, N, C):
    x, z = W[:, 0], W[:, 2]; ax = np.abs(x)
    n = np.sin(x * 0.31 + z * 0.17) * np.sin(z * 0.23 - x * 0.11) + 0.5 * np.sin(x * 0.9 + z * 0.7)
    edge = np.clip(1 - np.minimum(np.abs(ax - 34), np.abs(z + 34)) / 6, 0, 1)
    path = np.exp(-((ax - 4) ** 2) / 8) * (z < 30)
    return C * ((0.94 + 0.035 * n - 0.2 * edge + 0.05 * path)[:, None])


def build(k):
    k.minbevel = 0.5
    with k.at(0, 0, -32):
        palace2(k, True)
        for f in (-1, 1):
            cloth_banner(k, f * 7.4, 18.5, 0.6, 2.0, 8, kind='royal', wave=0.08)
            for i, x in enumerate((14, 20, 26, 32)):
                cloth_banner(k, f * x, 17, -1.5, 2.3, 9, kind='gold' if i % 2 else 'royal', wave=0.1)
                with k.use('metal', '#30343c'): k.rod((f * x, 17.1, -3), (f * x, 17.1, -1.4), 0.06, n=4, cap=False)
            ivy(k, f * 50, 0, 5, 9, -6.9, dens=0.7); ivy(k, f * 44, 0, 3, 6, -6.9, dens=0.7)

    # landing and steps
    with stone(k, STONE, 1.0): k.box(0, 0, -29, 28, 3, 6, b=0.05)
    with k.use('slabs', '#d8ccbc'): k.face((-14, 3.005, -26), (28, 0, 0), (0, 0, -6)); k.face((-4.2, 3.005, -32), (8.4, 0, 0), (0, 0, -3))
    n = 15; sh, sd = 3 / n, 8 / n
    with k.use('marble', '#d8cebc'):
        for i in range(n):
            z = -18 - i * sd; k.box(0, sh * i, z - sd / 2 - 0.02, 16, sh, sd + 0.04, b=0, skip='nb')
            with k.fine(): k.box(0, sh * (i + 1) - 0.05, z + 0.02, 16, 0.05, 0.05, b=0, skip='n')
    for f in (-1, 1):
        with stone(k, STONE, 1.0), k.at(f * 8.5, 0, 0, PI / 2): k.prism([(18.3, 0), (26, 0), (26, 3.6), (25, 3.6), (19.5, 1.2), (18.3, 1.2)], -0.5, 0.5, b=0.04)
        with trimc(k):
            k.sweep([(-0.6, 0), (0.6, 0), (0.6, 0.12), (0.5, 0.2), (-0.5, 0.2), (-0.6, 0.12), (-0.6, 0)], [(f * 8.5, 1.2, -18.3), (f * 8.5, 1.2, -19.5), (f * 8.5, 3.6, -25), (f * 8.5, 3.6, -26)])
            k.box(f * 8.5, 0, -18.9, 1.5, 0.3, 1.5, b=0.03); k.box(f * 8.5, 0.3, -18.9, 1.3, 1.0, 1.3, b=0.03); k.box(f * 8.5, 1.3, -18.9, 1.5, 0.2, 1.5, b=0.03)
            with k.at(f * 11.5, 0, -26):
                course(k, -2.5, 2.5, 0, 0.5, 0.15, 0, 'base'); course(k, -2.5, 2.5, 2.6, 0.4, 0.25)
                for x in (-1.1, 1.1): architrave(k, opening(x, 0.8, 1.4, 1.5, 'round', 8), 0.12, 0.08, rich=False)
            with k.at(f * 14, 0, -29, f * PI / 2): course(k, -3, 3, 0, 0.5, 0.15, 0, 'base'); course(k, -3, 3, 2.6, 0.4, 0.25)
            balusters(k, (f * 9, 3, -26.2), (f * 13.8, 3, -26.2), 1.0, 0.36, 0.26, 6); balusters(k, (f * 13.8, 3, -26.2), (f * 13.8, 3, -31.8), 1.0, 0.36, 0.26, 6)
            for px, pz in ((9.1, -26.2), (11.4, -26.2), (13.8, -26.2), (13.8, -29)): k.box(f * px, 3, pz, 0.45, 1.1, 0.45, b=0.02)
        vase_urn(k, f * 8.5, 1.5, -18.9, 1.5); vase_urn(k, f * 13.8, 4.1, -26.2, 1.0, None)
    # carpet, flush with the ground
    with k.obj('carpet', noao=True, noshadow=True):
        y = 0.012
        k.m('carpet', '#a01820'); k.face((-2, y, 22), (4, 0, 0), (0, 0, -40)); k.face((-2, 3 + y, -26), (4, 0, 0), (0, 0, -9))
        for i in range(n):
            z = -18 - i * sd
            k.m('carpet', '#a01820'); k.face((-2, sh * (i + 1) + y, z + 0.055), (4, 0, 0), (0, 0, -sd - 0.055)); k.face((-2, sh * i, z + 0.055), (4, 0, 0), (0, sh + y, 0))
            k.m('gold', GILT); k.rod((-2.1, sh * (i + 1) + 0.03, z - sd + 0.09), (2.1, sh * (i + 1) + 0.03, z - sd + 0.09), 0.025, n=4, cap=False)
        k.m('carpet', '#c89838')
        for f in (-1, 1):
            for o, w in ((1.8, 0.12), (1.6, 0.04)): k.face((f * o - w / 2, y + 0.004, 22), (w, 0, 0), (0, 0, -40)); k.face((f * o - w / 2, 3 + y + 0.004, -26), (w, 0, 0), (0, 0, -6))
        k.face((-1.86, y + 0.004, 21.86), (3.72, 0, 0), (0, 0, -0.12))

    # paving: dressed slabs framed by bands of setts
    with k.obj('paving', noao=True, noshadow=True), k.shaded(worn):
        k.m('slabs', '#c8c0b4', uv=1.25); ground(k, -34, -36, 34, 100, 0, 5)
        for f in (-1, 1):
            a, b = sorted((f * 34, f * 66)); ground(k, a, -40, b, -22, 0, 6); ground(k, a, 40, b, 100, 0, 6)
        k.m('setts', '#b0a89c', uv=1.2)
        for r0, r1 in ((6, 8.5), (13, 14.5), (19, 20)): k.lathe([(r1, 0.006), (r0, 0.006)], 0, 0, 50, 64)
        for i in range(16):
            a = i * TAU / 16; c, s = math.cos(a), math.sin(a)
            k.poly([(c * 8.5 - s * 0.4, 0.006, 50 + s * 8.5 + c * 0.4), (c * 13 - s * 0.4, 0.006, 50 + s * 13 + c * 0.4), (c * 13 + s * 0.4, 0.006, 50 + s * 13 - c * 0.4), (c * 8.5 + s * 0.4, 0.006, 50 + s * 8.5 - c * 0.4)])
        for f in (-1, 1):
            ground(k, f * 3.4 - 0.6, -18, f * 3.4 + 0.6, 30.5, 0.007, 4); ground(k, f * 26 - 0.8, -30, f * 26 + 0.8, 90, 0.007, 6); ground(k, f * 15 - 0.5, -18, f * 15 + 0.5, 36, 0.007, 6)
        for z in (-12, 0, 12, 24, 36):
            for f in (-1, 1): a, b = sorted((f * 4, f * 26)); ground(k, a, z - 0.5, b, z + 0.5, 0.008, 6)
        k.m('slabs', '#b0a89e', uv=1.25)
        for f in (-1, 1):
            for z in (-6, 6, 18, 30):
                for x, s in ((9.5, 2.4), (20.5, 2.4)): k.poly([(f * x, 0.006, z + s), (f * x + s, 0.006, z), (f * x, 0.006, z - s), (f * x - s, 0.006, z)])
        k.m('grass', '#5e7e3a')
        for f in (-1, 1): a, b = sorted((f * 34, f * 66)); ground(k, a, -22, b, 40, 0, 6)
        k.m('gravel', '#b8a888')
        for f in (-1, 1):
            k.face((min(f * 34, f * 60), 0.008, 8.5), (26, 0, 0), (0, 0, -3)); k.face((f * 46 - 1.5, 0.009, 38), (3, 0, 0), (0, 0, -60)); k.lathe([(5, 0.01), (0, 0.01)], f * 46, 0, 7, 24)
            k.face((min(f * 34, f * 44), 0.011, 27.5), (10, 0, 0), (0, 0, -5))
        k.m('dirt', '#5a4434')
        for f in (-1, 1):
            for (x, z) in BEDS: k.lathe([(2.8, 0.012), (0, 0.012)], f * x, 0, z, 16)

    lv = grand_fountain(k, 0, 50, 5); k.extras['water'] = [[round(r, 2), round(y, 2)] for r, y in lv]

    # gardens
    for f in (-1, 1):
        temple(k, f * 46, 7)
        for (x, z) in ((52, -15), (52, 33)): statue(k, f * x, 0, z, -f * PI / 2, 1.0)
        for (x, z) in ((38, 3.5), (38, 10.5)): vase_urn(k, f * x, 0, z, 1.4, ('#e04a5a', '#f080a0', '#ffffff'))
        for z in (-2, 16):
            with k.at(f * 52, 0, z, -f * PI / 2), k.use('marble', MARBLE):
                k.box(0, 0.4, 0, 2.2, 0.12, 0.6); k.box(-0.8, 0, 0, 0.2, 0.4, 0.5); k.box(0.8, 0, 0, 0.2, 0.4, 0.5)
        with k.fine():
            for (x, z) in BEDS:
                with trimc(k): k.lathe([(2.9, 0), (2.9, 0.15), (2.7, 0.15)], f * x, 0, z, 16)
                for j in range(5): bloom(k, f * x + math.cos(j * 1.26) * 1.3, 0.3, z + math.sin(j * 1.26) * 1.3, 0.6, FLOWERS if x > 45 else ('#e060a0', '#ffffff', '#c04080'), 8)
    # lamps along the edges of the square, outside the band used for grandstands
    lamps = []
    for f in (-1, 1):
        for z in (-24, -8, 10, 36, 56, 74): candelabrum(k, f * 31, z); lamps.append([f * 31, 5.8, z])
        for x in (18, 28): candelabrum(k, f * x, -27); lamps.append([f * x, 5.8, -27])
    k.extras['lamps'] = lamps

    # enclosing walls and wings
    with k.obj('outer', noao=True), k.shaded(weather(0, 5, 0.15, 0.04, 0.12)):
        for f in (-1, 1):
            with k.at(f * 72, 0, 20, -f * PI / 2):
                range_(k, 0, 0, -6, 36, 12, 18, 10, 6, 3, False, 2)
                Q.near = False
                for s in (-1, 1): range_(k, s * 37, 0, -7, 38, 10, 12, 7, 6, 2, False, 3, arcade=True)
                great_tower(k, 19, 0, -1, 3, 22, 12, False, BLUE, 3, rich=False); great_tower(k, -19, 0, -1, 3, 22, 12, False, YEL, 3, rich=False)
            great_tower(k, f * 68, 0, 78, 4.5, 24, 16, True, BLUE, 4, -f * 2.2, rich=False); great_tower(k, f * 68, 0, -36, 4.5, 26, 16, False, YEL, 4, -f * 0.8, rich=False)
            Q.near = True
            with k.at(f * 42, 0, 92, PI):
                holes = [lancet(k, -21 + i * 7, 2, 2.6, 5.5, 'round', False, 0.5) for i in range(7)]
                with stone(k): skin(k, -26, 26, 0, 10.5, holes, 0.5); k.box(0, 0, -3.3, 52, 10.5, 5.4, b=0, skip='sb')
                with trimc(k): course(k, -26, 26, 0, 1.2, 0.35, 0, 'base')
                for i in range(8): buttress(k, -24.5 + i * 7, 8.5, 0, 1.2, 1.2, False)
                machicolation(k, -26, 26, 10.1, 0, 0.8, 2, False); battlements(k, -26, 26, 10.6, 0.4, 2.2)
                for i in (1, 3, 5): cloth_banner(k, -24.5 + i * 7, 8.6, 1.3, 1.6, 5.5, kind='royal' if i != 3 else 'gold', wave=0.08)
            great_tower(k, f * 16, 0, 94, 4, 20, 14, True, YEL if f > 0 else BLUE, 4, PI - f * 0.4, rich=False)
        with k.at(0, 0, 91, PI):
            o = opening(0, 0, 14, 12, 'seg', 12)
            with stone(k): wall(k, 26, 16, 6, [o])
            with trimc(k):
                mould(k, o, [(1.2, 0), (1.1, 0.5), (0.6, 0.5), (0.4, 0.3), (0, 0.3), (0, -0.5)]); keystone(k, 0, 12.5, 0.3, 1.2, 0.5)
            machicolation(k, -13, 13, 15.6, 0, 0.8, 2, False); battlements(k, -13, 13, 16.1, 0.4, 2)
            for s in (-1, 1): cloth_banner(k, s * 10, 13, 0.2, 2, 8, kind='royal', wave=0.08)
        with stone(k, STONE, 2): k.box(0, -2, -100, 200, 16, 8, b=0)

    # festive pavilions for the day crowd and the gala, kept off the open square
    with k.obj('festive', noao=True):
        for i, (x, z) in enumerate(((-24, 48), (24, 48), (-24, 64), (26, 66), (-26, -22), (26, -22))):
            with k.at(x, 0, z, math.atan2(-x, 20 - z)): tent(k, 3.2, *((BLUE, YEL) if i % 2 == 0 else ('#a83a3a', '#f0e0c0')))
        for f in (-1, 1):
            for z in (-16, 1, 46): bunting(k, (f * 31, 5.5, z), (f * 31, 5.5, z + 16 if z < 40 else z + 10), 1.0, (BLUE, YEL, '#f0f0f0'), 0.6)
            for i, z in enumerate((-16, 1, 19, 46, 65)): standard(k, f * 32.5, z, PI if f > 0 else 0, 'royal' if i % 2 == 0 else 'gold')
