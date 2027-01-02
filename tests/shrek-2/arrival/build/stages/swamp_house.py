from more import *

AO = dict(rays=14, dist=2.0, strength=0.72)
EARTH, WOOD, DARK, BARK = '#9a8468', '#7e664c', '#5a4634', '#6e5a48'


def shell_pt(a, t):
    """Organic inner wall around the 12 x 10 box. a=0 faces +Z."""
    ca, sa = math.cos(a), math.sin(a)
    e = 0.32; x = 6.35 * math.copysign(abs(sa) ** e, sa); z = 5.4 * math.copysign(abs(ca) ** e, ca)
    y = t * 4.8; pull = 1 - 0.5 * max(0, (t - 0.62) / 0.38) ** 1.5
    n = noise3((x, y, z), 0.5) * 0.3 + 0.12 * math.sin(a * 23)
    if z > 0 and abs(x) < 3.2:  # flat plank front
        f = min(1, max(0, (3.2 - abs(x)) / 0.8)) * min(1, max(0, (4.2 - y) / 0.8)); z = z + (5.35 - z) * f; n *= 1 - f
    return (x * pull + sa * n, y - 0.05, z * pull + ca * n)


def build(k):
    k.wear = 0.1
    k.m('dirt', '#8a7256'); k.shade = grime(0, 0.01, 0, 3, 0.5); k.face((-7.5, 0, 6), (15, 0, 0), (0, 0, -12.5), 0.6); k.shade = None
    flagstones(k, [(0.1, 4.5), (-0.5, 3.8), (0.4, 3.6), (-0.1, 2.9), (0.7, 2.6), (-0.8, 2.8), (0.2, 2.0), (1.2, 1.8), (-0.5, 1.6), (0.6, 1.0)], '#8c8478', 0.42)
    # braided oval rug
    for i, c in enumerate(('#6e5a44', '#7a6c50', '#66503e', '#80745a', '#6e5a44')):
        r = 1.7 - i * 0.3; k.m('wool', c); k.lathe([(r, 0), (r, 0.015 + i * 0.004), (0, 0.015 + i * 0.004)], -0.6, 0, -1.0, 28, sz=0.75)

    # shell
    n, rows = 96, 16; G = np.array([[shell_pt(j / n * TAU, i / rows) for j in range(n + 1)] for i in range(rows + 1)])
    du = np.gradient(G, axis=1); dv = np.gradient(G, axis=0); N = -nrm(np.cross(du, dv)); I = []
    for i in range(rows):
        for j in range(n):
            mx, my, mz = (G[i, j] + G[i + 1, j + 1]) / 2
            if mz > 4.5 and abs(mx) < 1.5 and my < 3.0: continue
            a, b, c, d = i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j
            I += [(a, c, b), (a, d, c)]
    P = G.reshape(-1, 3); u = np.concatenate([np.zeros((rows + 1, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1)
    C = np.array([[0.75 + 0.3 * (noise3(p, 0.8, 4) + 0.5)] * 3 for p in P]) * np.clip(0.7 + P[:, 1:2] * 0.3, 0.7, 1)
    k.m('daub', EARTH, uv=1.3); k.emit(P, N.reshape(-1, 3), I, np.stack([u.reshape(-1), P[:, 1]], 1), C)
    k.m('bark', '#4e3e30'); k.face((-4.5, 4.74, -4), (9, 0, 0), (0, 0, 8), 1.5)

    # roots
    for a in (0.62, 1.05, 1.75, 2.2, 2.72, 3.5, 3.62, 4.25, 4.75, 5.2, 5.7):
        pts = [V(shell_pt(a + 0.04 * math.sin(t * 8 + a), t)) * [0.985, 1, 0.985] for t in np.linspace(0, 1, 7)] + [V(0.8 * math.sin(a + 0.5), 4.55, 0.6 * math.cos(a + 0.5))]
        pts[0] = pts[0] * [0.97, 1, 0.97] - (0, 0.3, 0)
        root(k, pts, k.r.uniform(0.3, 0.45), 0.12, BARK)
        m = pts[3]; b = a + 0.25; q = V(shell_pt(b, 0.75)) * [0.98, 1, 0.98]; root(k, [m, (m + q) / 2 * [0.97, 1, 0.97], q, V(shell_pt(b + 0.1, 1.0))], 0.14, 0.05, BARK, 6)
    for i in range(14):
        a = k.r.uniform(0, TAU); r = k.r.uniform(1.5, 4.2); x, z = math.sin(a) * r, math.cos(a) * r * 0.8
        root(k, [(x, 4.8, z), (x + 0.1, 4.4, z), (x - 0.05, 4.0 + k.r.uniform(-0.2, 0.2), z + 0.1)], 0.05, 0.005, BARK, 5)

    # plank front and doorway
    o = [(-1, 0), (-1, 2.3), (-0.5, 2.8), (0.5, 2.8), (1, 2.3), (1, 0)]
    with k.at(0, 0, 5.12, PI):
        k.m('boards', '#7a6a58'); k.prism([(-2.8, 0)] + o + [(2.8, 0), (2.8, 3.0), (1.6, 4.0), (0, 4.4), (-1.6, 4.0), (-2.8, 3.0)], -0.2, -0.05)
        top = lambda x: 4.3 - abs(x) * 0.45
        plank_wall(k, -2.8, -1.05, 0, 0, '#80705c', top=top); plank_wall(k, 1.05, 2.8, 0, 0, '#80705c', top=top)
        for i in range(7):
            x = -0.9 + i * 0.3; y0 = 2.85 if abs(x) < 0.6 else 2.5
            k.m('rough', k.vary('#80705c', 0.14)); k.box(x, y0, 0, 0.29, top(x) - y0, 0.06, b=0.012)
        for (a, b) in (((-1.14, 0), (-1.14, 2.4)), ((1.14, 0), (1.14, 2.4)), ((-1.25, 2.35), (-0.55, 2.95)), ((-0.6, 2.95), (0.6, 2.95)), ((0.55, 2.95), (1.25, 2.35))):
            k.m('rough', k.vary(DARK, 0.1)); k.beam((a[0], a[1], -0.05), (b[0], b[1], -0.05), 0.28, 0.45, 0.04, up=(0, 0, 1), ext=0.08)
        root(k, [(-3, -0.2, 0.1), (-2.9, 2.8, 0.15), (-1.7, 4.0, 0.2), (0, 4.4, 0.2), (1.7, 4.0, 0.2), (2.9, 2.8, 0.15), (3, -0.2, 0.1)], 0.3, 0.3, BARK)
        # coat pegs and a hanging cloak
        timber(k, (1.5, 2.0, 0.08), (2.6, 2.0, 0.08), 0.08, 0.14, DARK)
        k.m('wool', '#6a5a40'); k.lathe([(0.25, 1.0), (0.2, 1.6), (0.05, 2.0), (0, 2.02)], 2.1, 0, 0.2, 10, sz=0.5, hard=80)
    with k.obj('prop_door', solo=True, aodist=0.5):
        k.m('boards', '#8c7c6a'); k.prism(o, -0.06, 0.06, b=0.02)
        for f in (1, -1):
            k.m('rough', '#6a5844')
            for y in (0.5, 1.9): k.box(0, y, f * 0.08, 1.9, 0.16, 0.06)
            k.beam((-0.8, 0.65, f * 0.08), (0.8, 1.9, f * 0.08), 0.14, 0.05, 0.01, up=(0, 0, 1))
            k.m('wood', '#5a4632')
            with k.at(0.62, 1.25, f * 0.16, rx=PI / 2): k.torus(0, 0, 0, 0.2, 0.045, 16, 6)

    # outside the door
    with k.obj('outside', noao=True):
        k.m('dirt', '#a88a62'); k.face((-30, -0.01, 50), (60, 0, 0), (0, 0, -44.8), 10)
        k.m('rough', '#7a6a58', jit=0.15)
        for i in range(10): k.box(-1.6 + i * 0.35, 0, 6.1, 0.32, 0.05, 1.6, b=0.01)
        k.jit = 0; k.m('grass', '#6f7a34')
        for s in (-1, 1): k.blob(s * 14, -1, 22, 10, (1, 0.25, 1.6), 0.2)
        fence(k, [(-7, 0, 26), (-9, 0, 20)], 1.0, '#6e5e4c'); rock(k, 6, 0.3, 16, 1.0, moss='#5e7a2e'); rock(k, -5, 0.2, 13, 0.6)
        for s in (-1, 1): root(k, [(s * 3, 5, 5.5), (s * 3.6, 2, 6.5), (s * 4.5, -0.3, 7.5)], 0.5, 0.3, BARK)

    # hearth
    with k.at(0, 0, -4.7):
        stone_pile(k, -1.2, 0, 0.1, 0.6, 1.7, 0.9); stone_pile(k, 1.2, 0, 0.1, 0.6, 1.7, 0.9)
        for i in range(9):
            a = PI * i / 8; k.m('rock', k.vary('#7a7064', 0.15), uv=0.3)
            with k.at(math.cos(a) * 1.15, 1.75 + math.sin(a) * 0.4, 0.25, rz=a): k.cushion(0, -0.2, 0, 0.45, 0.4, 0.7, 0.4, 10)
        k.m('rubble', '#6e645a'); k.lathe([(1.6, 1.9), (1.2, 2.7), (0.8, 3.5), (0.7, 4.9)], 0, 0, -0.35, 12, sz=0.6, hard=60)
        timber(k, (-1.7, 2.3, 0.62), (1.7, 2.32, 0.62), 0.4, 0.2, DARK)
        k.m('brick', '#2e2824'); k.box(0, 0, -0.35, 2.4, 2.3, 0.2, b=0); k.m('flag', '#5a544c'); k.box(0, 0, 0.3, 3.2, 0.06, 1.5, b=0.02)
        logs(k, 0, 0.06, 0.25, 1.1)
        k.m('metal', '#3a3634'); k.rod((-0.9, 1.5, 0.15), (0.9, 1.5, 0.15), 0.02); k.rod((0.3, 1.5, 0.15), (0.3, 1.25, 0.15), 0.012, n=4)
        cauldron(k, 0.3, 0.6, 0.15, 0.3)
        candle(k, -1.2, 2.4, 0.62, 0.25, 0.05); candle(k, -1.0, 2.4, 0.65, 0.15, 0.04); jug(k, 1.1, 2.4, 0.62, '#7a6a50', 0.9); jar(k, 0.7, 2.4, 0.62)
        k.m('bark', '#6e5a46', jit=0.15)
        for i in range(5): k.rod((1.75 + (i % 3) * 0.0, 0.1 + (i // 3) * 0.17, -0.1 + (i % 3) * 0.2 + (i // 3) * 0.1), (2.15, 0.1 + (i // 3) * 0.17, -0.1 + (i % 3) * 0.2 + (i // 3) * 0.1), 0.1, n=6)
        k.jit = 0

    # table (long axis along Z). The fishbowl sits at (3.2, 0.8).
    with k.at(3.5, 0, 0, PI / 2):
        rustic_table(k, 2.4, 1.6, 0.9, WOOD)
        bowl(k, 0.5, 0.9, -0.35, 0.16, '#8a6a48', '#6a7a30', 'wood'); bowl(k, 0.1, 0.9, 0.4, 0.16, '#8a6a48', None, 'wood')
        jug(k, 0.85, 0.9, 0.3, '#8a6040'); mug(k, 0.0, 0.9, -0.45, foam=False); mug(k, 0.75, 0.9, -0.1, foam=False)
        k.m('wood', '#5a4030'); k.cyl(0.35, 0.9, 0.05, 0.09, 0.03, n=8); candle(k, 0.35, 0.93, 0.05, 0.22, 0.04)
        bread(k, -0.6, 0.9, 0.45, 1.3)
        k.m('paper', '#c84a6a'); k.box(-0.15, 0.9, 0.05, 0.22, 0.015, 0.3, b=0, yaw=0.4); k.m('paper', '#4a8ac8'); k.box(-0.1, 0.915, 0.1, 0.22, 0.015, 0.3, b=0, yaw=-0.2)
    for (x, z, yaw) in ((4.85, -0.4, -PI / 2), (3.5, -1.75, 0.1)):
        with k.at(x, 0, z, yaw): rustic_chair(k, WOOD)

    # bed
    with k.at(-4.5, 0, -3.0):
        k.m('rough', DARK); k.box(0, 0.1, 0, 2.3, 0.25, 2.7, b=0.04)
        for i in range(8): k.m('rough', k.vary(WOOD, 0.12)); k.box(-1.05 + i * 0.3, 0, -1.38, 0.29, 1.2 + 0.3 * math.sin(i / 7 * PI), 0.1, b=0.02)
        for sx in (-1, 1):
            for sz in (-1, 1): k.m('bark', BARK); k.cyl(sx * 1.18, 0, sz * 1.38, 0.11, 1.6 if sz < 0 else 0.8, 0.09, 8)
        k.m('fabric', '#c8b898'); k.cushion(0, 0.33, 0, 2.2, 0.25, 2.6, 0.25)
        k.m('wool', '#7a6a3e'); k.cushion(0, 0.36, 0.4, 2.3, 0.27, 1.9, 0.2)
        for i, c in enumerate(('#8a4a30', '#5a6a4a', '#a08050', '#6a4a50', '#8a6a30')): k.m('wool', c); k.box(-0.8 + i * 0.4, 0.622, 0.0 + (i % 2) * 0.7, 0.36, 0.012, 0.4, b=0, yaw=0.15 * (i - 2))
        k.m('fabric', '#d8ccb0')
        for s in (-1, 1): k.cushion(s * 0.55, 0.55, -0.95, 0.9, 0.2, 0.5, 0.5)

    # shelves
    with k.at(5.75, 0, -3, -PI / 2):
        for s in (-1, 1): timber(k, (s * 1.25, 0, 0.2), (s * 1.25, 2.5, 0.2), 0.1, c=DARK); timber(k, (s * 1.25, 0, -0.2), (s * 1.25, 2.5, -0.2), 0.1, c=DARK)
        for i in range(4):
            y = 0.35 + i * 0.62; k.m('rough', WOOD, rot=True); k.box(0, y - 0.06, 0, 2.65, 0.06, 0.5)
            if i == 2:
                for j in range(11): candle(k, -1.05 + j * 0.21, y, 0.05, 0.12 + j * 0.025, 0.045) if j % 3 else jar(k, -1.05 + j * 0.21, y, 0.05, '#d8b060')
            else: crockery(k, 2.4, y, 0.02)
    # mail stool and shelf above
    with k.at(5.5, 0, 3): rustic_table(k, 0.7, 0.7, 0.6, WOOD)
    with k.at(6.2, 0, 3, -PI / 2):
        k.m('boards', '#6e5e4c'); k.box(0, 0, -0.05, 2.2, 3.0, 0.1, b=0)
        shelf(k, 1.6, 1.75, 0.4, WOOD); basket(k, -0.4, 1.75, 0.2, 0.18, 0.2, False); jar(k, 0.2, 1.75, 0.2); jug(k, 0.55, 1.75, 0.2, s=0.8)
    stump(k, 2.6, -4.4, 0.36, 0.7)
    with k.obj('fern', solo=True, origin=(2.6, 0.7, -4.4), aodist=0.4): potted(k, 0, 0, 0, 1.1)
    # wash bucket
    k.m('boards', '#7a5a3a'); k.lathe([(0, 0), (0.36, 0), (0.45, 1.0), (0.41, 1.0), (0.38, 0.8)], -5.5, 0, 4.3, 14)
    k.m('metal', '#444'); k.cyl(-5.5, 0.25, 4.3, 0.39, 0.05, n=14, cap=False); k.cyl(-5.5, 0.75, 4.3, 0.435, 0.05, n=14, cap=False)
    k.m('water', '#4a5a40'); k.cyl(-5.5, 0.85, 4.3, 0.4, 0.01, n=12)
    k.m('wood', '#a08060'); k.rod((-5.5, 0.8, 4.3), (-5.2, 1.35, 4.2), 0.02); k.m('fabric', '#d8d0b0'); k.box(-5.22, 1.25, 4.2, 0.05, 0.12, 0.06, b=0)
    with k.at(-5.75, 0, -0.5, PI / 2): cabinet(k, 1.4, 1.0, 0.55, WOOD, 2, 1, knob='#555'); candle(k, 0.4, 1.0, 0, 0.25, 0.045); jug(k, -0.3, 1.0, 0); books(k, 0.3, 0.05, 1.0, -0.1)

    # earwax floor lamp
    with k.at(1.95, 0, -4.3):
        root(k, [(0, 0, 0), (0.06, 1.0, 0.03), (0, 2.0, 0)], 0.06, 0.04, BARK, 6); k.m('bark', BARK); k.cyl(0, 0, 0, 0.25, 0.08, 0.1, 8)
        k.m('glow', '#b08858'); k.lathe([(0.26, 1.85), (0.2, 2.3)], n=10); k.lathe([(0.19, 2.3), (0.25, 1.85)], n=10)
        k.m('leather', '#4a3424')
        for i in range(10): a = i * TAU / 10; k.rod((math.cos(a) * 0.265, 1.85, math.sin(a) * 0.265), (math.cos(a) * 0.205, 2.3, math.sin(a) * 0.205), 0.008, n=3, cap=False)
        k.torus(0, 1.85, 0, 0.26, 0.015, 12, 4); k.torus(0, 2.3, 0, 0.2, 0.015, 12, 4)

    # slatted window on the east wall, round window west
    with k.at(6.15, 2.0, 0.4, -PI / 2):
        k.m('boards', '#6e5e4c'); k.prism(rrect(2.2, 2.0, 0.1, 2), -0.4, -0.02, [rrect(1.4, 1.2, 0.05, 1)])
        k.m('rough', DARK); k.frame(rrect(1.4, 1.2, 0.05, 1), 0.14, -0.1, 0.12, b=0.02)
        for i in range(5): k.box(0, -0.5 + i * 0.24, 0.0, 1.4, 0.1, 0.05, b=0)
    with k.at(-6.2, 2.2, 2.0, PI / 2):
        k.m('boards', '#6e5e4c'); k.prism(circle(1.2, 16), -0.4, -0.02, [circle(0.6, 16)])
        k.m('rough', DARK)
        with k.at(rx=PI / 2): k.torus(0, 0.05, 0, 0.62, 0.12, 20, 6)
        k.box(0, -0.6, 0, 0.07, 1.2, 0.07, b=0); k.box(0, -0.035, 0, 1.2, 0.07, 0.07, b=0)
    for name, c in (('daylight', '#c8a878'), ('moonlight', '#40588a')):
        with k.obj(name, noao=True, noshadow=True):
            k.m('glow', c)
            with k.at(6.15, 2.0, 0.4, -PI / 2): k.shape(rrect(1.5, 1.3, 0.05, 1), -0.1)
            with k.at(-6.2, 2.2, 2.0, PI / 2): k.shape(circle(0.65, 16), -0.1)

    # wall dressing
    with k.at(4.3, 0, -5.2):
        k.m('boards', '#6e5e4c'); k.box(0, 0, -0.1, 2.0, 2.8, 0.1, b=0)
        cabinet(k, 1.5, 0.95, 0.5, WOOD, 2, 1, 'rough', '#555'); shelf(k, 1.6, 1.7, 0.35, WOOD); crockery(k, 1.5, 1.7, 0.18)
        k.m('metal', '#555')
        for i in range(3):
            with k.at(-0.5 + i * 0.5, 2.3, 0.05, rx=PI / 2): k.cyl(0, 0, 0, 0.16 - i * 0.02, 0.05, n=12)
            k.rod((-0.5 + i * 0.5, 2.45, 0.07), (-0.5 + i * 0.5, 2.7, 0.07), 0.015, n=4)
        bowl(k, 0.3, 0.95, 0.05, 0.2, '#8a6a48', '#8a9a40', 'wood'); bread(k, -0.4, 0.95, 0.05, 1.5)
    with k.at(-4.5, 0, -5.25):
        k.m('boards', '#6e5e4c'); k.box(0, 0, -0.1, 2.6, 3.0, 0.1, b=0)
        k.m('wool', '#8a3a30'); k.drape(-0.9, 0.9, 1.6, 2.8, 0.03, 8, 0.03, rows=3, both=False)
        k.m('wool', '#c8b090')
        for i in range(6): k.box(-0.75 + i * 0.3, 1.62, 0.07, 0.06, 1.16, 0.01, b=0)
        timber(k, (-1.1, 2.85, 0.05), (1.1, 2.85, 0.05), 0.06, c=DARK)
    with k.at(-6.25, 0, -0.5, PI / 2):
        k.m('boards', '#6e5e4c'); k.box(0, 0, -0.1, 2.0, 2.9, 0.1, b=0); picture(k, 0, 1.9, 0.9, 0.7, -0.04, frame=DARK, fam='rough', cell=2)
    with k.at(-2.6, 0, -5.25):
        k.m('boards', '#6e5e4c'); k.box(0, 0, -0.1, 1.3, 2.8, 0.1, b=0); picture(k, 0, 2.1, 0.6, 0.75, -0.04, frame=DARK, fam='rough', cell=3)
    # heavy cross beams
    for z in (-2.2, 1.8): timber(k, (-6.3, 3.75, z), (6.3, 3.8, z + 0.2), 0.3, 0.34, DARK, wob=0.06)
    timber(k, (0.4, 4.05, -5), (0.2, 4.05, 5), 0.3, 0.3, DARK)
    onion_string(k, 4.4, 2.6, -2.05, 6, top=3.7); onion_string(k, -2.9, 2.6, -2.15, 6, '#c8a0a0', 3.7); onion_string(k, 5.2, 2.6, 1.98, 5, top=3.7)
    sack(k, 4.3, 0, 4.9, 1.0); sack(k, 3.7, 0, 5.0, 0.75)
    with k.at(-3.9, 0, 4.95, PI): chest(k, 1.1, 0.6, 0.55, WOOD)
    for (x, z) in ((-5.9, 1.0), (5.9, -1.2), (-2.2, -5.1)):
        for i in range(4): mushroom(k, x + k.r.uniform(-0.2, 0.2), 0, z + k.r.uniform(-0.2, 0.2), k.r.uniform(0.8, 1.8), '#b08858')

    # movable props: the crocodile-hide armchair
    with k.obj('prop_armchair', solo=True, aodist=0.5):
        hide, sc = '#a8a088', '#8a846c'
        for sx in (-1, 1):
            for sz in (-1, 1): timber(k, (sx * 0.55, 0, sz * 0.42), (sx * 0.55, 0.75 if sz > 0 else 1.5, sz * 0.42), 0.13, c=DARK)
            timber(k, (sx * 0.56, 0.78, -0.45), (sx * 0.56, 0.78, 0.52), 0.16, 0.1, DARK)
        k.m('rough', DARK); k.box(0, 0.22, 0, 1.1, 0.12, 0.9)
        k.m('leather', hide); k.cushion(0, 0.32, 0.03, 1.0, 0.22, 0.95, 0.4)
        with k.at(0, 0.4, -0.4, rx=-0.12):
            k.m('leather', hide); k.cushion(0, 0, 0, 1.1, 1.25, 0.26, 0.4)
            for i in range(4):
                for j in range(5): k.m('leather', k.vary(sc, 0.12)); k.cushion(-0.36 + i * 0.24 + (j % 2) * 0.05, 0.12 + j * 0.21, 0.11, 0.2, 0.17, 0.07, 0.5, 8)
        for i in range(3):
            for j in range(3): k.m('leather', k.vary(sc, 0.12)); k.cushion(-0.28 + i * 0.28, 0.52, -0.2 + j * 0.25, 0.22, 0.04, 0.2, 0.5, 8)
        for sx in (-1, 1): k.m('leather', hide); k.cushion(sx * 0.56, 0.82, 0.05, 0.2, 0.1, 0.8, 0.5, 8)
    with k.obj('prop_couch', solo=True, aodist=0.5):
        k.m('rough', DARK); k.box(0, 0.2, 0, 2.6, 0.12, 0.95, b=0.03); k.box(0, 0.3, -0.46, 2.6, 0.85, 0.1, b=0.03)
        for sx in (-1, 1):
            for sz in (-1, 1): timber(k, (sx * 1.25, 0, sz * 0.42), (sx * 1.25, 0.75, sz * 0.42), 0.14, c=DARK)
            timber(k, (sx * 1.27, 0.78, -0.5), (sx * 1.27, 0.78, 0.52), 0.18, 0.1, DARK)
        for i in (-1, 0, 1): k.m('wool', k.vary('#7a7048', 0.1)); k.cushion(i * 0.78, 0.3, 0.05, 0.78, 0.22, 0.85, 0.35); k.cushion(i * 0.78, 0.5, -0.33, 0.76, 0.62, 0.2, 0.4)
        k.m('wool', '#8a4a30')
        with k.at(0.8, 0.5, -0.15, 0.3, rx=-0.3): k.cushion(0, 0, 0, 0.4, 0.4, 0.15, 0.5)
    with k.obj('prop_fishbowl', noao=True):
        k.m('glass', '#c8e0d0'); k.lathe([(0, 0), (0.1, 0), (0.19, 0.1), (0.2, 0.2), (0.14, 0.32), (0.15, 0.35)], n=20, hard=90)
        k.m('sand', '#a89878'); k.cyl(0, 0.01, 0, 0.12, 0.04, n=10); k.m('leaf', '#4a7a30'); k.rod((0.05, 0.04, 0), (0.07, 0.2, 0.02), 0.015, 0.003, 4)

    # party dressing
    with k.obj('party', noao=True, noshadow=True):
        cols = ['#e04a4a', '#f0c040', '#4a90d0', '#60b050', '#e070b0']
        bunting(k, (-5.5, 3.5, -3.5), (5.5, 3.5, 3.5), 0.6); bunting(k, (-5.5, 3.5, 3.5), (5.5, 3.5, -3.5), 0.6); bunting(k, (-6, 3.3, 0), (6, 3.3, 0), 0.5)
        for i, (x, z) in enumerate(((-5.3, 0.8), (5.3, 1.8), (-2.5, 4.5), (2.8, 4.6), (-2.8, -4.6), (4.3, -4.6), (-5.3, 3.4), (5.4, -1.3))):
            for j in range(2):
                bx, by = x + j * 0.3, 2.5 + j * 0.3 + (i % 3) * 0.1
                k.m('gloss', cols[(i + j) % 5]); k.ball(bx, by, z, 0.22, 1.2, n=10); k.m('fabric', '#fff'); k.rod((bx, by - 0.25, z), (x, 1.0, z), 0.006, n=3, cap=False)
        cake3(k, 3.7, 0.9, 0.1, 1.3)
        k.m('steel', '#c0c0d0'); k.blob(0, 3.6, 0, 0.35, amp=0, sub=1, facet=True); k.rod((0, 3.9, 0), (0, 4.8, 0), 0.01, n=3)
        for i in range(90):
            k.m('paper', cols[i % 5]); k.box(k.r.uniform(-4.5, 4.5), 0.04, k.r.uniform(-3, 4), 0.07, 0.005, 0.05, b=0, yaw=i, skip='bnsew')
