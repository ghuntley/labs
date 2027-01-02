from parts import *

AO = dict(rays=12, dist=3.0, strength=0.7, ground=0.0)
BARK, MOSS, PLANK = '#8a7660', '#56621f', '#8a7a68'


def trunk_r(a, y):
    """Radius of the stump at angle a (0 = +Z) and height y."""
    base = 5.6 - 0.2 * min(y, 4) - 1.9 * min(1, max(0, (y - 3.5) / 5)) ** 0.8 - 0.06 * max(0, y - 8.5)
    return base * (1 + 0.07 * math.sin(a * 7 + y * 0.15) + 0.04 * math.sin(a * 13 - y * 0.4))


def build(k):
    cx, cz = 0, -14
    # --- the stump
    n, rows = 56, 26; G = np.zeros((rows + 1, n, 3)); C = np.ones((rows + 1, n, 3))
    tops = [12 + 5 * max(0, math.sin(a * 2 + 1)) ** 2 + 1.5 * math.sin(a * 5) + k.r.uniform(-0.8, 0.8) for a in [i * TAU / n for i in range(n)]]
    for i in range(rows + 1):
        for j in range(n):
            a = j * TAU / n; t = i / rows; y = -0.5 + t * (tops[j] + 0.5); r = trunk_r(a, y)
            # flatten the front for the doorway
            fa = abs((a + PI) % TAU - PI)
            if fa < 0.5 and y < 4.2: r = min(r, 5.75 / max(0.3, math.cos(fa))) - 0.6 * (1 - fa / 0.5) * min(1, (4.2 - y))
            x, z = cx + math.sin(a) * r + 0.6 * (y / 14) ** 2, cz + math.cos(a) * r
            nz = noise3((x, y, z), 0.5); G[i, j] = (x + nz * 0.25, y, z + nz * 0.25)
            m = max(0, min(1, (1 - abs(y - 5) / 3) + nz)); C[i, j] = mixc(np.ones(3), np.array([0.75, 1.0, 0.45]), m * 0.6)
    k.m('bark', BARK, uv=1.5); k.grid(G, wrap=True, C=C)
    # hollow top
    inner = G[-6:].copy(); inner[:, :, 0] = cx + 0.6 + (inner[:, :, 0] - cx - 0.6) * 0.8; inner[:, :, 2] = cz + (inner[:, :, 2] - cz) * 0.8
    k.m('bark', '#3a2e24'); k.grid(inner, wrap=True, flip=True); k.grid(np.stack([G[-1], inner[-1]]), wrap=True)
    # splinters
    k.m('bark', '#8a7864')
    for a, h in ((0.3, 4), (2.2, 3), (4.0, 3.5)):
        r = trunk_r(a, 11) * 0.9; k.rod((cx + 0.4 + math.sin(a) * r, 11, cz + math.cos(a) * r), (cx + 0.6 + math.sin(a) * r * 1.05, 14 + h, cz + math.cos(a) * r * 1.05), 0.8, 0.08, 6)

    # --- mossy shoulders
    k.m('grass', MOSS, uv=0.6)
    # one continuous shaggy mantle around the shoulders
    prof = [(6.6, 2.4), (7.0, 3.4), (6.6, 4.8), (5.4, 5.9), (4.0, 6.5), (2.8, 7.4)]
    pr = spline(prof, 3); M = np.zeros((len(pr), 49, 3)); anchors = []
    for j in range(49):
        a = j / 48 * TAU; fa = abs((a + PI) % TAU - PI); lift = 1.9 * max(0, 1 - fa / 0.75) ** 1.5
        for i, (r, y) in enumerate(pr):
            t = i / (len(pr) - 1); wob = 0.9 * math.sin(a * 4 + 1) + 0.5 * math.sin(a * 9 + 2) + 0.25 * math.sin(a * 17); rr = r + wob * (1 - t * 0.7) - lift * 0.6 * (1 - t); yy = y + lift * (1 - t) + wob * 0.7 * (1 - abs(t - 0.4))
            M[i, j] = (cx + math.sin(a) * rr, yy, cz + math.cos(a) * rr)
            if i % 3 == 1 and j < 48: anchors.append([round(float(v), 2) for v in M[i, j]] + [round(t, 2)])
    k.grid(M); k.extras['moss'] = anchors

    # --- roots
    k.m('bark', '#85705c')
    roots = [((1.6, 6.5, 3.2), (2.6, 4.2, 6.2), (3.0, 1.5, 7.0), (3.8, -0.3, 7.6), 0.55), ((2.4, 5.5, 3.5), (4.2, 3.6, 5.6), (5.2, 1.2, 6.0), (6.4, -0.3, 6.6), 0.45),
             ((-1.8, 6.2, 3.4), (-2.4, 4.0, 6.0), (-2.5, 1.6, 6.3), (-3.2, -0.3, 6.9), 0.5), ((3.0, 3.0, 6.6), (4.0, 2.2, 7.4), (4.4, -0.3, 8.2), None, 0.22)]
    for i in range(7):
        a = 1.3 + i * 0.6; ca, sa = math.cos(a), math.sin(a)
        roots.append(((sa * 4.5, 3.5, ca * 4.5), (sa * 6.3, 1.6, ca * 6.3), (sa * 7.5, 0.3, ca * 7.5), (sa * 9, -0.4, ca * 9), 0.6))
    for *pts, r in roots:
        P_ = [(cx + p[0], p[1], cz + p[2]) for p in pts if p]; k.tube(spline(P_, 5), lambda t, r=r: r * (1 - 0.6 * t) * (1 + 0.1 * math.sin(t * 20)), 9)

    # --- plank front with door and window
    with k.at(0, 0, -8.15):
        front = [(-2.6, 0), (-0.9, 0)] + [(-0.9, 2.3), (-0.4, 2.8), (0.4, 2.8), (0.9, 2.3), (0.9, 0), (2.6, 0), (2.7, 2.6), (1.6, 3.9), (0, 4.3), (-1.7, 3.8), (-2.7, 2.5)]
        k.m('boards', PLANK); k.prism(front, -0.3, 0)
        k.m('bark', BARK); k.prism([(-2.9, -0.2), (-2.4, -0.2), (-2.4, 2.5), (-1.5, 3.6), (0, 4.0), (1.5, 3.6), (2.4, 2.5), (2.4, -0.2), (2.9, -0.2), (3.1, 2.8), (1.9, 4.3), (0, 4.8), (-2, 4.2), (-3.1, 2.7)], -2.5, -0.1)
        k.tube(spline([(-2.8, 0, 0), (-2.9, 2.6, 0.05), (-1.8, 4.0, 0.1), (0, 4.5, 0.1), (1.8, 4.1, 0.1), (2.9, 2.7, 0.05), (2.8, 0, 0)], 5), 0.32, 8)
        k.m('wood', '#6a5844', jit=0.1)
        for (a, b) in (((-1.05, 0), (-1.05, 2.4)), ((1.05, 0), (1.05, 2.4)), ((-1.15, 2.35), (-0.45, 2.95)), ((-0.5, 2.95), (0.5, 2.95)), ((0.45, 2.95), (1.15, 2.35))):
            k.beam((a[0], a[1], 0.05), (b[0], b[1], 0.05), 0.28, 0.3, 0.04, up=(0, 0, 1), ext=0.08)
        k.jit = 0
        k.m('paint', '#1a120c'); k.box(0, 0, -0.9, 2.4, 3.2, 0.1, b=0)
        k.m('boards', '#4a3c30')
        for s in (-1, 1): k.box(s * 1.0, 0, -0.6, 0.1, 3, 0.8, b=0)
        # porch boards
        k.m('boards', '#7a6a58', jit=0.15)
        for i in range(11):
            x = -1.75 + i * 0.35; L = 1.5 - abs(x) * 0.25 + k.r.uniform(-0.1, 0.1); k.box(x, 0, L / 2, 0.32, 0.07, L, b=0.015, yaw=k.r.uniform(-0.03, 0.03))
        k.jit = 0
    with k.obj('prop_door', solo=True, aodist=0.5):
        o = [(-0.9, 0), (0.9, 0), (0.9, 2.3), (0.4, 2.8), (-0.4, 2.8), (-0.9, 2.3)]
        k.m('boards', '#8c7c6a'); k.prism(o, -0.06, 0.06, b=0.02)
        k.m('wood', '#6a5844')
        for y in (0.5, 1.9): k.box(0, y, 0.08, 1.7, 0.16, 0.06)
        k.beam((-0.7, 0.65, 0.08), (0.7, 1.9, 0.08), 0.14, 0.05, 0.01, up=(0, 0, 1))
        k.m('wood', '#5a4632')
        with k.at(0.55, 1.2, 0.16, rx=PI / 2): k.torus(0, 0, 0, 0.2, 0.045, 16, 6)
    # round window to the west
    with k.at(-3.75, 1.9, -9.75, -0.72):
        k.m('wood', '#6a5844')
        with k.at(rx=PI / 2): k.torus(0, 0.1, 0, 0.62, 0.13, 20, 8)
        k.m('boards', PLANK); k.prism(circle(1.1, 14), -0.8, 0.05, [circle(0.6, 14)])
        k.m('wood', '#5a4632'); k.box(0, -0.6, 0, 0.07, 1.2, 0.07, b=0); k.box(0, -0.035, 0, 1.2, 0.07, 0.07, b=0)
    with k.obj('windowglow', noao=True, noshadow=True):
        with k.at(-3.75, 1.9, -9.75, -0.72): k.m('glow', '#c88a40'); k.shape(circle(0.62, 16), -0.05)
    # chimney pipe
    k.m('rubble', '#7a7068'); k.cyl(4.2, 4, -15, 0.45, 5.3, 0.35, 10); k.cyl(4.2, 9.2, -15, 0.45, 0.25, n=10)

    # --- outhouse
    with k.at(-12, 0, -6, 0.15):
        k.m('boards', '#7a6a58', jit=0.12)
        for i in range(4):
            with k.at(yaw=i * PI / 2):
                for j in range(7): k.box(-0.84 + j * 0.28, 0, 0.95, 0.27, 2.5 + k.r.uniform(-0.05, 0.1), 0.06, b=0.01)
        k.jit = 0; k.m('boards', '#5e5044')
        with k.at(0, 2.6, 0, rx=0.18): k.box(0, 0, 0, 2.4, 0.08, 2.5, b=0.02)
        k.m('boards', '#8a7a66'); k.box(0, 0.05, 1.0, 1.0, 2.1, 0.06)
        k.m('paint', '#15100c'); moon_ = arc(0, 1.75, 0.16, 0.6, TAU - 0.6, 12) + arc(0.09, 1.75, 0.13, TAU - 1.1, 1.1, 10); k.shape(moon_, 1.035)
        k.m('wood', '#4a3a2a'); k.ball(0.35, 1.0, 1.06, 0.04, n=6)

    # --- warning sign
    with k.obj('prop_sign', solo=True, aodist=0.4):
        k.m('bark', '#6a5844'); k.rod((0, -0.2, -0.06), (0.05, 2.1, -0.06), 0.07, 0.05, 7)
        k.m('boards', '#b8a888'); k.prism([(-0.75, 1.0), (-0.6, 0.85), (0.5, 0.9), (0.75, 1.1), (0.7, 1.9), (0.3, 2.05), (-0.5, 2.0), (-0.78, 1.7)], -0.03, 0.03, b=0.01)

    # --- woodpile, stumps, fence, rocks
    k.m('bark', '#6e5a46', jit=0.15)
    for row in range(4):
        for i in range(6 - row):
            z = -6.2 + i * 0.36 + row * 0.18; k.rod((9.2, 0.18 + row * 0.31, z), (10.4 + k.r.uniform(-0.1, 0.1), 0.18 + row * 0.31, z), 0.17, n=7)
    k.jit = 0
    k.m('bark', '#6e5a46'); k.cyl(9.6, 0, -3.2, 0.4, 0.55, 0.35, 10); k.m('wood', '#b89870'); k.cyl(9.6, 0.55, -3.2, 0.34, 0.01, n=10)
    k.m('wood', '#7a5a3a'); k.rod((9.6, 0.55, -3.2), (9.9, 1.2, -3.0), 0.025); k.m('metal', '#777'); k.box(9.6, 0.52, -3.2, 0.2, 0.12, 0.03, b=0)
    fence(k, [(-7, 0, 18), (-9, 0, 14), (-10.5, 0, 10)], 1.0, '#6e5e4c'); fence(k, [(7, 0, 19), (6.5, 0, 23), (7, 0, 27)], 1.0, '#6e5e4c')
    for x, z, r in ((-7.5, 9, 0.7), (13, -1, 0.9), (-14, 14, 1.1), (6.5, -9.5, 0.8), (-6, 30, 1)): rock(k, x, r * 0.3, z, r * 1.15, (1, 0.8, 1), '#7a7466', moss='#5e7a2e')
    for i in range(26):
        x, z = k.r.uniform(-9, 10), k.r.uniform(-6, 24)
        if abs(x) < 1.5: continue
        rock(k, x, 0.02, z, k.r.uniform(0.08, 0.22), (1.2, 0.5, 1), '#8a8070', sub=1)
    # mud bath rim and a little jetty
    for i in range(16):
        a = i * TAU / 16; rock(k, 19.6 + math.cos(a) * 3.1, -0.15, -6.6 + math.sin(a) * 3.1, k.r.uniform(0.35, 0.6), (1.2, 0.7, 1), '#6e6458', sub=1, moss='#5e6a2e')
    barrel(k, -6.8, 0, -8.2, 0.45, 1.1); barrel(k, -7.6, 0, -7.6, 0.35, 0.8)
    with k.at(-10.2, 0, -6.5, 0.4): crate(k, 0, 0, 0, 0.7, c='#7a6448')
    # mushrooms
    for (mx, mz) in ((-6.5, -10.5), (5.5, -11), (-13.5, -4.5), (7.5, 21)):
        for i in range(5):
            x, z, s = mx + k.r.uniform(-0.6, 0.6), mz + k.r.uniform(-0.6, 0.6), k.r.uniform(0.6, 1.6)
            k.m('icing', '#e8dcc0'); k.cyl(x, 0, z, 0.03 * s, 0.15 * s, n=6); k.m('gloss', k.r.choice(['#b0402a', '#c89050', '#a06a40'])); k.lathe([(0.1 * s, 0.13 * s), (0.08 * s, 0.19 * s), (0, 0.22 * s)], x, 0, z, 8, hard=90)
