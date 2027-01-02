"""Modular kit for the boulevard. Buildings are 12 m wide, front on z=0 facing +Z, 12 m deep."""
import castle as C
from town import *

AO = dict(rays=10, dist=2.5, strength=0.65)
BLUE, YEL = C.BLUE, C.YEL


def mansion(k, i):
    S = [dict(wall=st('#f0e4d0'), trim=tr('#fff8ec'), roof=('roof', '#b0603e'), acc='#2e5a4a', win='round', head='key', shut='#4a7a6a', floors=2, bloom=BLOOMS[0]),
         dict(wall=ms('#e4d6c0'), trim=tr('#f6eedf'), roof=('scales', '#5a6480'), acc='#6a1e2a', win='gothic', head='point', floors=2, sash=('trim', '#f6eedf')),
         dict(wall=st('#ecc8b0'), trim=tr('#fff4e8'), roof=('scales', '#4e7a70'), acc='#2c4a8a', win='flat', head='ped', floors=2, bloom=BLOOMS[1])][i]
    with k.obj(f'lib_mansion{i}', solo=True, aodist=3), k.shaded(weather(0, 3, 0.2, 0.05, 0.4)):
        w, d, h = 20, 12, 10
        holes = [casement(k, x, y, 1.6, 3.0, S, f, j) for j, x in enumerate((-8, -5.4, 5.4, 8)) for f, y in enumerate((1.2, 5.9))]
        door = opening(0, 0.8, 2.4, 3.8, 'round', 10); holes += [door, casement(k, 0, 5.6, 1.8, 3.2, S)]
        with k.use(*S['wall']): skin(k, -w / 2, w / 2, 0, h, holes, 0.3); k.box(0, 0, -d / 2 - 0.2, w, h, d - 0.4, b=0, skip='sb')
        with k.use('painted', S['acc']): k.shape(door, -0.3)
        with k.use(*S['trim']):
            architrave(k, door, 0.25, 0.15); course(k, -w / 2, w / 2, 0, 0.8, 0.2, 0, 'base'); course(k, -w / 2, w / 2, 5.0, 0.35, 0.25, 0, 'band'); course(k, -w / 2, w / 2, h - 0.7, 0.75, 0.7)
            for s in (-1, 1): quoin_strip(k, s * w / 2, 0.8, h - 0.7, -s, s=0.6)
            k.box(0, 0, 1.6, 8, 0.8, 3.2, b=0.04)
            for j in range(4): k.box(0, 0, 3.2 + (4 - j) * 0.2, 5, 0.2 * (j + 1), (4 - j) * 0.4, b=0, skip='nb')
            for x in (-3.3, -1.5, 1.5, 3.3): column(k, x, 2.7, 4.4 if i != 1 else 8.4, 0.3, 0.8, 12)
            top = 5.2 if i != 1 else 9.2
            k.box(0, top, 1.6, 8, 0.6, 3.2, b=0.04)
            if i != 1:
                balusters(k, (-3.9, top + 0.6, 3.0), (3.9, top + 0.6, 3.0), 1.0, 0.4, 0.25)
                for s in (-1, 1): balusters(k, (s * 3.9, top + 0.6, 0), (s * 3.9, top + 0.6, 3.0), 1.0, 0.4, 0.25)
            else: pediment(k, 8.2, 2.6, 3.2, 0, top + 0.6, 3.2)
        with k.use(*S['roof']): curved_roof(k, w, d, 5.5 if i != 1 else 8, 0, h, -d / 2, 0.7, 0.3)
        for x in (-6.5, 6.5): lucarne(k, x, h + 0.9, -0.6, S, kind='round' if i != 1 else 'gothic')
        if i == 0:
            with k.at(-w / 2, 0, -3, -0.8): round_turret(k, 0, 3, 0, 3, 10, S, 7)
            with k.use(*S['wall']): k.cyl(-w / 2, 0, -3, 3, 3.2, n=16, cap=False)
        elif i == 1:
            C.great_tower(k, w / 2, 0, -2, 2.8, 15, 11, True, '#b03a3a', 3, rich=False)
            for x in (-2.5, 2.5): stack(k, x, h, -7, 10, '#d8c8b0', 'masonry')
        else:
            with k.use(*S['wall']): k.cyl(0, h + 3, -d / 2, 3, 4, n=16, cap=False)
            for a in range(8):
                with k.at(math.sin(a * TAU / 8) * 3, h + 4.6, -d / 2 + math.cos(a * TAU / 8) * 3, a * TAU / 8): pane(k, opening(0, 0, 1.1, 1.9, 'round', 6), 0.05)
            with k.use(*S['roof']): k.lathe([(3.4, 0), (3.2, 1.2), (2.4, 2.6), (1.0, 3.5), (0.6, 3.7)], 0, h + 7, -d / 2, 16, hard=60)
            with k.use('gold', GILT): finial(k, 0, h + 10.6, -d / 2, 2)
            lucarne(k, 0, h + 0.9, -0.6, S, 2.4, 2.6)
        for s in (-1, 1):
            for x in (5.4, 8): bloom(k, s * x, 0.6, 0.8, 0.9, S.get('bloom', BLOOMS[3]), 8, sc=(1.4, 0.8, 0.8))


def estate_gate(k, i):
    """Garden wall 30 m long with a gateway in the middle. The name board face is at (0, 5.32, 0.12), 4.4 x 0.9."""
    wc = ('#f0e6d6', '#e6d4c0')[i]
    with k.obj(f'lib_gatewall{i}', solo=True, aodist=1.5), k.shaded(weather(0, 1.5, 0.2, 0.06, 0.6)):
        for f in (-1, 1):
            xs = np.linspace(3.4, 15, 13)
            top = [(x, 2.0 + 0.4 * math.cos((x - 3.4) / 11.6 * TAU * (1.5 if i else 1)) + 0.8 * max(0, 1 - (x - 3.4) / 3)) for x in xs]
            out = [(f * 3.4, 0), (f * 15, 0)] + [(f * x, y) for x, y in reversed(top)]
            with k.use('stucco', wc): k.prism(out, -0.3, 0.3)
            with k.use('trim', CREAM):
                k.sweep([(-0.42, 0), (0.42, 0), (0.42, 0.12), (0.2, 0.25), (-0.2, 0.25), (-0.42, 0.12), (-0.42, 0)], [(f * x, y, 0) for x, y in top])
                course(k, min(f * 3.4, f * 15), max(f * 3.4, f * 15), 0, 0.5, 0.1, 0.3, 'base')
            for x in (7.5, 11.3, 15):
                y = float(np.interp(x, xs, [t[1] for t in top]))
                with k.use('masonry', '#e0d4c0'): k.box(f * x, 0, 0, 0.8, y + 0.5, 0.8, b=0.03)
                with k.use('trim', CREAM): k.box(f * x, y + 0.5, 0, 1.0, 0.15, 1.0, b=0.02); k.lathe([(0.2, 0), (0.12, 0.15), (0.3, 0.4), (0.22, 0.6), (0, 0.8)], f * x, y + 0.65, 0, 8, hard=70)
            with k.use('masonry', '#e4d8c4'): k.box(f * 3.2, 0, 0, 1.2, 4.6, 1.2, b=0.05)
            with k.use('trim', CREAM):
                k.box(f * 3.2, 0, 0, 1.45, 0.6, 1.45, b=0.04); k.box(f * 3.2, 4.6, 0, 1.6, 0.3, 1.6, b=0.04)
                with k.at(f * 3.2, 0, 0.6): relief(k, opening(0, 1.2, 0.6, 2.6, 'round', 6), 0, 0.06)
            with k.use('metal', IRON): k.lathe([(0.25, 0), (0.1, 0.3), (0.3, 0.45)], f * 3.2, 4.9, 0, 8); k.lathe([(0.4, 0), (0.1, 0.35), (0, 0.6)], f * 3.2, 6.0, 0, 8)
            with k.use('lamp', '#ffc878'): k.lathe([(0.2, 0), (0.32, 0.65)], f * 3.2, 5.35, 0, 8)
            cols = BLOOMS[2] if i == 0 else BLOOMS[0]
            ivy(k, f * 9.4, 0.3, 3.2, 2.6, 0.32, cols=cols, dens=0.8)
            for x in (5.6, 13.2): bloom(k, f * x, 0.5, 0.8, 0.75, cols, 7, sc=(1.6, 0.8, 0.7))
            with k.use('leaf', '#3e6a2c'):
                G = np.array([[(f * x, y, -1.8 + dz) for x in np.linspace(4, 15, 8)[::f]] for dz, y in ((0.9, 0), (0.9, 2.6), (0.5, 3.3), (-0.5, 3.3), (-0.9, 2.6), (-0.9, 0))])
                G[1:-1, :, 1] += np.sin(G[1:-1, :, 0] * 1.3) * 0.3; k.grid(G)
            with foliage(k) as F:
                for j in range(26):
                    x = f * k.r.uniform(4.2, 14.8); a = k.r.uniform(-0.5, 0.5)
                    F.add((x, k.r.uniform(2.2, 3.3), -1.8 + k.r.uniform(-0.3, 1.0)), (math.cos(a) * 0.7, math.sin(a) * 0.7, 0), (-math.sin(a) * 0.6, math.cos(a) * 0.6, -0.2), 'leaf', k.vary('#4a7030', 0.2), n=(0, 0.7, 0.7))
        if i == 0:
            with k.use('wood', '#6a4a30'):
                for s in (-1, 1):
                    o = [(0, 0), (s * 2.6, 0), (s * 2.6, 3.0)] + [(s * 2.6 * t, 3.0 + 0.9 * math.cos(t * PI / 2)) for t in np.linspace(0.8, 0, 5)]
                    k.prism(o, -0.1, 0.1)
            with k.use('gold', GILT):
                for s in (-1, 1):
                    for y in (0.6, 2.5): fbox(k, s * 1.3, y, 0.1, 2.4, 0.12, 0.04)
                    mould(k, circle(0.6, 12, s * 1.3, 1.6), [(0.08, 0), (0, 0.06), (-0.08, 0)], 0.1, True)
        else:
            with k.use('metal', IRON):
                for j in range(-8, 9):
                    x = j * 0.31; hh = 3.0 + 0.8 * math.cos(x / 2.6 * PI / 2); k.box(x, 0.1, 0, 0.05, hh, 0.05, b=0, skip='tb')
                    with k.use('gold', GILT): k.lathe([(0.07, 0), (0, 0.25)], x, hh + 0.1, 0, 4)
                for y in (0.3, 1.2, 2.7): k.box(0, y, 0, 5.2, 0.08, 0.08, b=0)
            with k.use('gold', GILT):
                for s in (-1, 1): scroll(k, s * 1.2, 1.95, 0, 1.3, s, 0.05)
        with k.use('metal', IRON):
            k.tube([(px, 4.0 + py * 0.3, 0) for px, py in arc(0, 0, 2.7, 0, PI, 12)], 0.07, 5)
            for s in (-1, 1): k.rod((s * 1.5, 4.6, 0), (s * 1.5, 4.9, 0), 0.04, n=4)
        with k.use('painted', '#2e3a2e' if i else '#5a2a24'): k.box(0, 4.8, 0, 4.6, 1.05, 0.2, b=0.03)
        with k.use('gold', GILT): mould(k, [(-2.25, 4.85), (-2.25, 5.79), (2.25, 5.79), (2.25, 4.85)], [(0.1, 0), (0.06, 0.16), (0, 0.12)], 0, True)
        if i == 1:
            C.Q.near = False; C.great_tower(k, 17.5, 0, -3, 1.8, 11, 7, False, YEL, 3); C.Q.near = True


def landmark(k, i):
    """Taller silhouettes behind the shopfronts."""
    with k.obj(f'lib_mark{i}', noao=True):
        C.Q.near = False
        if i == 0:  # clock tower
            with C.stone(k): k.box(0, -2, 0, 9, 32, 9, b=0, skip='b')
            with C.trimc(k):
                for y in (12, 22, 29.5): k.box(0, y, 0, 10, 0.8, 10, b=0)
            for s in range(4):
                with k.at(yaw=s * PI / 2), k.at(0, 0, 4.5):
                    with k.use('lamp', '#f0dcb0'): k.shape(circle(2.6, 16, 0, 26), 0.1)
                    with k.use('gold', GILT): mould(k, circle(2.6, 16, 0, 26), [(0.5, 0), (0.3, 0.4), (0, 0.3)], 0, True)
                    with k.use('metal', IRON): flat_bar(k, (0, 26), (0, 28), 0.3, 0.2); flat_bar(k, (0, 26), (1.4, 25.4), 0.3, 0.2)
                    for x in (-2, 2): C.applied(k, x, 15, 1.6, 5, 'gothic')
            with C.roofc(k, '#4e7a70'): curved_roof(k, 9, 9, 14, 0, 30.3, 0, 0.8, 0.4, 4)
            with k.use('gold', GILT): finial(k, 0, 44, 0, 3)
            for sx in (-1, 1):
                for sz in (-1, 1): C.bartizan2(k, sx * 4.5, 26, sz * 4.5, 1.2, 6)
        elif i == 1:  # domed hall
            with C.stone(k): k.box(0, -2, 0, 22, 18, 22, b=0, skip='b'); k.cyl(0, 16, 0, 8, 8, n=16, cap=False)
            with C.trimc(k): k.box(0, 15.4, 0, 23, 1, 23, b=0); k.lathe([(8, 0), (8.6, 0.4), (8.6, 1), (8, 1)], 0, 23.5, 0, 16)
            for a in range(12):
                with k.at(math.sin(a * TAU / 12) * 8, 18, math.cos(a * TAU / 12) * 8, a * TAU / 12): C.applied(k, 0, 0, 1.8, 4)
            with k.use('scales', '#5a8a80', uv=2): k.lathe([(8.3, 0), (8.1, 3), (7, 6), (5, 8.5), (2, 10)], 0, 24.5, 0, 16, hard=60)
            with k.use('gold', GILT):
                for a in range(8): k.tube([(math.cos(a * TAU / 8) * r, 24.5 + y, math.sin(a * TAU / 8) * r) for r, y in ((8.4, 0), (8.2, 3), (7.1, 6), (5.1, 8.5), (2, 10.1))], 0.15, 4, cap=False)
                finial(k, 0, 37.5, 0, 4)
            with C.trimc(k): k.cyl(0, 34, 0, 1.8, 3.6, n=8)
        else:  # grand hotel
            C.range_(k, 0, 0, 0, 24, 14, 26, 10, 5, 5, False, 2, True)
            C.great_tower(k, 12, 0, 7, 3, 30, 12, False, BLUE, 3); C.great_tower(k, -12, 0, 7, 3, 28, 11, False, YEL, 3)
        C.Q.near = True


def street_lamp(k, h=5.2):
    with k.use('metal', '#2a3034'):
        k.lathe([(0.32, 0), (0.32, 0.25), (0.24, 0.35), (0.2, 1.0), (0.24, 1.05), (0.12, 1.3), (0.09, 1.5), (0.07, h - 0.6), (0.14, h - 0.5), (0.08, h - 0.4), (0.06, h)], n=8, hard=60)
        for s in (-1, 1):
            k.tube(spline([(0, h - 1.3, 0), (s * 0.3, h - 1.25, 0), (s * 0.6, h - 1.0, 0), (s * 0.65, h - 0.7, 0)], 2), 0.035, 4, cap=False)
            with k.fine(): k.tube([(s * (0.32 + 0.16 * (1 - t * 0.7) * math.cos(t * 8)), h - 1.05 + 0.16 * (1 - t * 0.7) * math.sin(t * 8), 0) for t in np.linspace(0, 1, 10)], 0.02, 3, cap=False)
        k.rod((0, 3.6, 0), (0.95, 3.6, 0), 0.03, n=4)
    for x, y in ((-0.65, h - 0.7), (0.65, h - 0.7), (0, h)):
        with k.use('metal', '#2a3034'): k.lathe([(0.04, -0.1), (0.14, 0.05)], x, y, 0, 6); k.lathe([(0.27, 0.5), (0.1, 0.65), (0, 0.85)], x, y, 0, 6)
        with k.use('lamp', '#ffc878'): k.lathe([(0.13, 0.05), (0.22, 0.5)], x, y, 0, 6)
    cloth_banner(k, 0.52, 3.58, 0, 0.7, 1.4, BLUE, YEL, 'royal', 0.03, False)


def furniture(k):
    with k.obj('lib_lamp', noao=True): street_lamp(k)
    with k.obj('lib_planter', noao=True):
        with k.use('masonry', '#d8ccb8'): k.lathe([(0.95, 0), (0.95, 0.3), (1.02, 0.34), (1.02, 0.45), (0.8, 0.45), (0.8, 0.35)], n=12)
        with k.use('paint', '#4a3428'): k.lathe([(0.8, 0.4), (0, 0.42)], n=12)
        for j in range(6):
            a = j * TAU / 6; bloom(k, math.cos(a) * 0.55, 0.5, math.sin(a) * 0.55, 0.28, BLOOMS[j % 2], 4)
    with k.obj('lib_cafe', noao=True):
        with k.use('metal', IRON): k.lathe([(0.3, 0), (0.25, 0.04), (0.05, 0.12), (0.04, 0.72)], n=8)
        with k.use('gloss', '#f0e8e0'): k.cyl(0, 0.72, 0, 0.5, 0.04, n=16)
        for f in (-1, 1):
            with k.at(f * 0.8, 0, 0, -f * PI / 2 + 0.2 * f):
                with k.use('paint', '#a07a48'): k.cyl(0, 0.42, 0, 0.22, 0.05, n=10); k.lathe([(0.22, 0.6), (0.24, 0.9)], n=6, a0=0.3, a1=PI - 0.3); k.lathe([(0.23, 0.9), (0.21, 0.6)], n=6, a0=0.3, a1=PI - 0.3)
                with k.use('metal', IRON):
                    for a in range(4):
                        c, s = math.cos(a * 1.57 + 0.78), math.sin(a * 1.57 + 0.78); k.rod((c * 0.22, 0, s * 0.22), (c * 0.2, 0.42 if s > 0 else 0.8, s * 0.2), 0.015, n=4, cap=False)
        for s in (-1, 1):
            with k.use('gloss', '#ffffff'): k.lathe([(0.03, 0), (0.05, 0.08), (0, 0.07)], s * 0.25, 0.76, 0.1 * s, 8)
        with k.use('wood', '#8a6a40'): k.rod((0, 0.76, 0), (0, 2.75, 0), 0.03, n=5)
        for j in range(8):
            a0, a1 = j * TAU / 8, (j + 1) * TAU / 8
            with k.use('fabric', '#c84a4a' if j % 2 else '#f4ecdc'):
                G = np.array([[(math.cos(a0 + (a1 - a0) * u) * 1.45 * t, 2.75 - 0.55 * t ** 1.3 - 0.06 * math.sin(u * PI) * t, -math.sin(a0 + (a1 - a0) * u) * 1.45 * t) for u in (0, 0.5, 1)] for t in (1, 0.6, 0.25, 0.02)])
                k.grid(G); k.grid(G, flip=True)
                V_ = np.array([[G[0, q] - (0, 0.18 if q != 1 else 0.24, 0) for q in range(3)], G[0]]); k.grid(V_); k.grid(V_, flip=True)
    # pavement dressing, backs to the wall at z=0
    with k.obj('lib_stall', solo=True, aodist=0.8):
        with k.use('painted', '#4a6a4a'):
            for j in range(3): k.box(0, 0, 0.9 - j * 0.35, 2.4, 0.4 + j * 0.35, 0.36, b=0.02)
        for j in range(3):
            for i in range(5):
                x, y, z = -0.95 + i * 0.48, 0.4 + j * 0.35, 0.9 - j * 0.35
                with k.use('metal', '#8a9098'): k.cyl(x, y, z, 0.13, 0.25, 0.17, 8, cap=False)
                bloom(k, x, y + 0.4, z, 0.24, BLOOMS[(i + j) % 4][:2], 5)
    with k.obj('lib_kiosk', solo=True, aodist=0.8):
        with k.use('painted', '#2e4a3a'): k.lathe([(0.75, 0), (0.75, 0.3), (0.62, 0.4), (0.62, 0.5)], n=14); k.lathe([(0.62, 2.7), (0.8, 2.8), (0.8, 2.95), (0.6, 3.1), (0.3, 3.5), (0, 3.7)], n=14, hard=60)
        for j in range(7):
            with k.use('paint', k.r.choice(['#e8c070', '#d87a6a', '#8ab0d0', '#e8e0c8', '#a8c890', '#d8a0c0'])): k.lathe([(0.62, 0.5), (0.62, 2.7)], n=2, a0=j * TAU / 7, a1=(j + 1) * TAU / 7)
            with k.use('paint', k.r.choice(['#8a2a2a', '#2a3a6a', '#3a5a2a'])): k.lathe([(0.63, 1.2 + (j % 3) * 0.2), (0.63, 2.0 + (j % 2) * 0.3)], n=2, a0=j * TAU / 7 + 0.12, a1=(j + 1) * TAU / 7 - 0.12)
        with k.use('gold', GILT): finial(k, 0, 3.65, 0, 0.6)
    with k.obj('lib_bench', noao=True):
        with k.use('wood', '#8a5a34'):
            for j in range(3): k.box(0, 0.45, 0.18 + j * 0.17, 1.8, 0.04, 0.14, b=0)
            for j in range(3): k.box(0, 0.62 + j * 0.14, 0.1 - j * 0.03, 1.8, 0.1, 0.04, b=0)
        with k.use('metal', IRON):
            for s in (-0.75, 0.75): k.tube([(s, 0, 0.6), (s, 0.44, 0.55), (s, 0.44, 0.13), (s, 1.0, 0.03)], 0.03, 4); k.rod((s, 0, 0.1), (s, 0.44, 0.15), 0.03, n=4); k.tube([(s, 0.44, 0.57), (s, 0.68, 0.55), (s, 0.68, 0.1)], 0.025, 4)
    with k.obj('lib_post', noao=True):
        with k.use('gloss', '#a82a2a'): k.lathe([(0.3, 0), (0.3, 0.15), (0.26, 0.2), (0.26, 1.2), (0.32, 1.25), (0.3, 1.35), (0.15, 1.5), (0, 1.52)], n=12)
        with k.use('gold', GILT): k.torus(0, 1.1, 0, 0.27, 0.02, 12, 4); k.ball(0, 1.56, 0, 0.06, n=6)
        with k.use('metal', '#111111'): k.box(0, 0.95, 0.26, 0.25, 0.04, 0.02, b=0)
    with k.obj('lib_goods', solo=True, aodist=0.6):
        for j, (x, y, z) in enumerate(((-0.5, 0, 0.4), (0.4, 0, 0.45), (0, 0.45, 0.35))):
            with k.at(x, y, z, 0.1 * (j - 1)):
                with k.use('wood', '#b08a5a'): k.box(0, 0, 0, 0.8, 0.45, 0.55, b=0)
                with k.use('gloss', ('#c83a2a', '#e8a020', '#7aa030')[j], jit=0.15):
                    for q in range(6): k.ball(-0.24 + (q % 3) * 0.24, 0.47, -0.1 + (q // 3) * 0.2, 0.12, n=5)
        with k.use('wood', '#7a5434'): k.lathe([(0.25, 0), (0.31, 0.4), (0.25, 0.8), (0, 0.8)], 1.2, 0, 0.4, 10)
        with k.use('metal', IRON):
            for y in (0.15, 0.6): k.lathe([(0.29, 0), (0.3, 0.05)], 1.2, y, 0.4, 10)
    with k.obj('lib_board', noao=True):
        for s in (-1, 1):
            with k.at(0, 0, s * 0.25, 0 if s > 0 else PI, rx=-0.22):
                with k.use('wood', '#7a5030'): k.box(0, 0, 0, 0.65, 1.1, 0.04, b=0)
                with k.use('paint', '#2a302c'): k.box(0, 0.3, 0.02, 0.52, 0.7, 0.01, b=0, skip='n')
                with k.use('paint', '#e8e0d0'):
                    for j in range(4): flat_bar(k, (-0.18, 0.85 - j * 0.13), (0.18 - (j % 2) * 0.1, 0.85 - j * 0.13), 0.03, 0.03)
    with k.obj('lib_blade', noao=True):  # faces at x=+-0.06, centred (0, 5.0, 1.5)
        with k.use('metal', IRON):
            k.rod((0, 5.7, 0), (0, 5.7, 2.6), 0.035, n=5); k.tube(spline([(0, 4.9, 0), (0, 5.4, 0.2), (0, 5.7, 0.6)], 3), 0.025, 4)
            for z in (0.9, 2.1): k.rod((0, 5.5, z), (0, 5.7, z), 0.015, n=3, cap=False)
            with k.at(0, 5.95, 0.5, -PI / 2): scroll(k, 0, 0, 0, 0.5, 1, 0.05)
        with k.use('gold', GILT): k.ball(0, 5.7, 2.65, 0.07, n=6)
        with k.use('wood', '#4a3020'): k.box(0, 4.47, 1.5, 0.1, 1.06, 2.02, b=0)
    with k.obj('lib_trough', noao=True):
        with k.use('masonry', '#d8ccb8'): k.box(0, 0, 0.35, 2.4, 0.55, 0.7, b=0.04)
        for x in (-0.75, 0, 0.75): bloom(k, x, 0.75, 0.35, 0.42, BLOOMS[1 if x else 0], 6, sc=(1.1, 0.8, 0.8))


def gate(k):
    """City gate at the origin, 16 m opening. The inscription sits at (0, 15.5, +-3.62), 9 x 1.4."""
    C.Q.near = True; H = 19
    for f in (-1, 1):
        with k.obj('gate_e' if f > 0 else 'gate_w', solo=True, aodist=3), k.shaded(weather(0, 5, 0.2, 0.05, 0.2)):
            with C.stone(k): k.box(f * 11, 0, 0, 6, H, 8, b=0.1); k.box(f * 60, -1, 0, 92, 11, 4, b=0, skip='b')
            for yaw in (0, PI):
                s = f if yaw == 0 else -f; sg = 1 if yaw == 0 else -1
                with k.at(0, 0, 4 * sg, yaw):
                    with C.trimc(k):
                        for dx in (-2.0, 2.0):
                            k.box(s * 11 + dx, 0, 0.4, 1.5, 1.4, 1.2, b=0.05); column(k, s * 11 + dx, 0.5, 11.5, 0.48, 1.4, 14)
                        k.box(s * 11, 12.9, 0.5, 6.2, 1.2, 1.4, b=0.05)
                        with k.fine(): rusticate(k, s * 11 - 1.2, s * 11 + 1.2, 1.5, 12.5, 0, 10, 0.08, 2.4)
                        architrave(k, opening(s * 11, 14.6, 2.4, 2.0, 'flat'), 0.25, 0.2, closed=True)
                    cloth_banner(k, s * 11, 12.4, 0.3, 2.2, 8, BLUE, YEL)
                    C.machicolation(k, s * 11 - 3, s * 11 + 3, H - 0.4, 0, 0.8, 1.5); C.battlements(k, s * 11 - 3, s * 11 + 3, H + 0.1, 0.4)
                with k.at(0, 0, 2 * sg, yaw):
                    a, b = sorted((s * 20, s * 100))
                    C.machicolation(k, a, b, 9.6, 0, 0.7, 2, False)
                    if yaw == 0:
                        C.battlements(k, a, b, 10.1, 0.3, 2.4)
                        for x in range(28, 100, 11):
                            if abs(x - 50) > 5 and abs(x - 90) > 5: C.buttress(k, s * x, 8.5, 0, 1.4, 1.4, False)
                        with C.trimc(k): course(k, a, b, 0, 1.5, 0.4, 0, 'base')
            C.great_tower(k, f * 17.5, 0, 1.5, 4.2, 21, 14, True, BLUE, 4, f * 0.3)
            C.Q.near = False
            for x in (50, 90): C.great_tower(k, f * x, -1, 0, 3.4, 14, 10, False, YEL, 3, 0, rich=False)
            C.Q.near = True
    with k.obj('gate_arch', solo=True, aodist=3):
        o = opening(0, 0, 16, 12.5, 'seg', 16)
        with C.stone(k): k.prism([(-8.1, 9.6)] + o[1:-1] + [(8.1, 9.6), (8.1, H), (-8.1, H)], -3.2, 3.2)
        for yaw in (0, PI):
            with k.at(0, 0, 3.2 * (1 if yaw == 0 else -1), yaw):
                with C.trimc(k):
                    mould(k, o[1:-1], [(1.2, 0), (1.1, 0.4), (0.75, 0.45), (0.55, 0.25), (0.2, 0.3), (0, 0.1), (0, -1)])
                    keystone(k, 0, 12.9, 0.2, 1.2, 0.5)
                    course(k, -8, 8, 14.2, 0.4, 0.5); fbox(k, 0, 14.7, 0, 9.6, 1.6, 0.4)
                    mould(k, [(-4.6, 14.75), (-4.6, 16.25), (4.6, 16.25), (4.6, 14.75)], [(0.25, 0.3), (0.15, 0.55), (0, 0.45)], 0, True)
                with C.stone(k): k.box(0, 17.4, 0.4, 16, H - 17.4, 0.8, b=0)
                C.machicolation(k, -8, 8, H - 0.4, 0.8, 0.8, 1.6); C.battlements(k, -8, 8, H + 0.1, 1.2)
                for s in (-1, 1):
                    with k.use('gold', GILT): mould(k, circle(0.9, 14, s * 6.4, 12.9), [(0.2, 0), (0.1, 0.25), (0, 0.2)], 0, True)
                    with k.use('paint', BLUE): k.shape(circle(0.9, 14, s * 6.4, 12.9), 0.08)
        with C.stone(k): k.box(0, H, 3.6, 4.4, 1.8, 1.2, b=0)
        crest(k, 0, 21.6, 4.25, 2.8, BLUE)
        with k.use('metal', '#3a3a40'):
            for j in range(-6, 7):
                y = 10.9 - (j / 7) ** 2 * 1.2; k.box(j, y, 0, 0.14, 2.4, 0.14, b=0); k.lathe([(0, -0.4), (0.1, 0)], j, y, 0, 4)
            for y in (11.3, 12.0): k.box(0, y, 0, 12 if y < 12 else 8, 0.14, 0.16, b=0)


def build(k):
    k.minbevel = 0.6
    for i in range(len(STYLES)): house(k, i)
    for i in range(3): mansion(k, i)
    for i in range(2): estate_gate(k, i)
    # dressing for exposed side walls at corners: 12 m wide, 13.8 m tall, facing +Z
    with k.obj('lib_side', solo=True, aodist=2):
        S = {**STYLES[7], 'wall': st('#e0ccb0'), 'base': ms('#d4c4ac'), 'acc': '#2a5a4a', 'room': 'cafe', 'awn': ('#2a5a4a', '#f4ecdc'), 'wawn': None, 'balc': None, 'boxes': 1, 'bloom': BLOOMS[1]}
        with k.at(0, 0, 0.75):
            storefront(k, S)
            holes = [casement(k, x, G0 + f * 4 + 0.8, 1.5, 2.6, S, f, i) for f in range(2) for i, x in enumerate((-3.7, 0, 3.7))]
            with k.use(*S['wall']): skin(k, -W / 2, W / 2, G0, 13.8, holes, 0.28); k.box(0, 0, -0.6, W, 13.8, 0.6, b=0, skip='sbn')
            with k.use(*S['trim']):
                course(k, -W / 2, W / 2, G0 + 3.9, 0.25, 0.18, 0, 'band'); course(k, -W / 2, W / 2, 13.2, 0.65, 0.7)
                for s in (-1, 1): quoin_strip(k, s * W / 2, G0, 13.2, -s)
    for i in range(3): landmark(k, i)
    furniture(k); gate(k)
    with k.obj('lib_verge', noao=True):  # 10 m of low wall along X
        with k.use('masonry', '#d8ccb4'): k.box(0, -0.5, 0, 10, 1.3, 0.6, b=0, skip='b')
        with k.use('trim', CREAM): k.box(0, 0.8, 0, 10, 0.15, 0.8, b=0); k.box(-5, -0.5, 0, 0.9, 1.9, 0.9, b=0.03); k.ball(-5, 1.65, 0, 0.3, n=8)
    with k.obj('welcome', solo=True, aodist=1):
        with k.use('wood', '#6a4a30'):
            k.box(0, -0.5, -0.15, 0.36, 6.9, 0.36, b=0.04); k.box(0, 6.25, -0.15, 4.2, 0.3, 0.3, b=0.04)
        with k.use('gold', GILT):
            finial(k, 0, 6.5, -0.15, 0.8)
            for s in (-1, 1): k.ball(s * 2.15, 6.4, -0.15, 0.16, n=8); k.rod((s * 1.1, 5.7, 0.1), (s * 1.1, 6.3, -0.1), 0.03, n=4)
        sh = [(0, 2.2), (0.7, 2.55), (1.25, 3.1), (1.55, 3.8), (1.6, 4.6), (1.7, 5.9), (1.1, 5.7), (0.6, 5.75), (0, 6.05)]
        sh = sh + [(-x, y) for x, y in reversed(sh[1:-1])]
        with k.use('wood', '#9a6434'): k.prism(sh, 0.05, 0.2, b=0.04)
        with k.use('gold', '#d8b050'): mould(k, sh, [(0.14, 0.05), (0.12, 0.24), (0.04, 0.3), (-0.04, 0.22)], 0, True); mould(k, offset2(sh, -0.22), [(0.03, 0.2), (0, 0.23), (-0.03, 0.2)], 0, True)
        with k.use('masonry', '#cfc4b0'): k.cyl(0, -0.3, -0.15, 0.6, 0.7, 0.5, 8)
        for a in range(5): bloom(k, math.cos(a * 1.26) * 0.8, 0.3, -0.15 + math.sin(a * 1.26) * 0.8, 0.45, BLOOMS[a % 4], 5)
