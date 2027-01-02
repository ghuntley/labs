"""Inside the Fairy Godmother's carriage: quilted plum velvet, a gathered silk ceiling and a grey sofa."""
from more import *

AO = dict(rays=14, dist=1.2, strength=0.65)
X, Z, H = 2.4, 2.9, 2.6
PLUM, PLUM2, WOOD, GILT, SOFA, SHELL = '#8a3a5a', '#a04a6c', '#5e2e2a', '#d0a848', '#a094a0', '#d8a0bc'
# windows per side: (centre, y0, w, h)
WINS = {'e': [(0, 0.95, 2.6, 1.3), (-2.15, 1.2, 0.8, 1.0), (2.15, 1.2, 0.8, 1.0)], 'w': [(0, 1.05, 2.0, 1.15), (-2.15, 1.2, 0.8, 1.0), (2.15, 1.2, 0.8, 1.0)]}


def quilt(k, x0, x1, y0, y1, z=0.0, cell=0.36, depth=0.05, c=PLUM):
    """Diamond-tufted panel facing +Z."""
    w, h = x1 - x0, y1 - y0
    if w < 0.1 or h < 0.1: return
    nx, ny = max(2, round(w / cell * 6)), max(2, round(h / cell * 6))
    u, v = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1))
    a, b = (u + v) / cell, (u - v) / cell
    fa, fb = np.abs(a - np.round(a)), np.abs(b - np.round(b))
    puff = np.minimum(1, np.minimum(fa, fb) * 3.2) ** 0.6
    edge = np.clip(np.minimum.reduce([u - x0, x1 - u, v - y0, y1 - v]) / 0.08, 0, 1)
    G = np.dstack([u, v, z + depth * puff * edge]); C = np.repeat((0.6 + 0.4 * puff)[..., None], 3, 2)
    k.m('cloth', c); k.grid(G, np.dstack([u, v]), C=C)


def panel(k, x0, x1, y0, y1):
    quilt(k, x0, x1, y0, y1)
    k.m('gold', GILT)
    if x1 - x0 > 0.5 and y1 - y0 > 0.4:
        for i in range(int((x1 - x0 - 0.2) / 0.12)): k.box(x0 + 0.15 + i * 0.12, y1 - 0.12, 0.05, 0.025, 0.025, 0.02, b=0, skip='n')


def pillow(k, x, y, z, kind, yaw=0, rz=0):
    with k.at(x, y, z, yaw, rx=-0.25, rz=rz):
        n = 14; u, v = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1))
        t = (1 - np.abs(u) ** 2.5) * (1 - np.abs(v) ** 2.5)
        G = np.dstack([u * 0.3 * (1 - 0.1 * (1 - v ** 2)), v * 0.28 * (1 - 0.1 * (1 - u ** 2)), 0.11 * t ** 0.6])
        if kind == 'zebra':
            s = (np.sin(u * 13 + np.sin(v * 4) * 1.6) > 0.1).astype(float); C = np.repeat((0.08 + 0.92 * (1 - s))[..., None], 3, 2); k.m('fabric', '#f0e8e0')
        else:
            C = np.repeat((0.8 + 0.2 * np.sin(u * 8) * np.sin(v * 8))[..., None], 3, 2); k.m('cloth', '#e08aa8')
        k.grid(G, C=C); k.grid(G * (1, 1, -1), C=C, flip=True)


def sofa(k, w=4.2, pillows=True):
    """Facing +Z, seat top 0.5, sitter at z=0."""
    k.m('wood', WOOD); k.box(0, 0, -0.1, w, 0.22, 1.0, b=0.03)
    k.m('gold', GILT); k.box(0, 0.16, 0.41, w, 0.04, 0.03, b=0.01)
    k.m('cloth', SOFA)
    n = 3 if not pillows else 2
    for i in range(n): k.cushion(-w / 2 + 0.2 + (w - 0.4) * (i + 0.5) / n, 0.2, 0.0, (w - 0.4) / n, 0.32, 0.95, 0.3, 16)
    with k.at(0, 0.4, -0.55, rx=-0.12):
        k.m('cloth', SOFA); k.cushion(0, 0, 0, w - 0.3, 1.0, 0.3, 0.3, 20)
        k.tube([(-w / 2 + 0.2, 0.98, 0.02), (w / 2 - 0.2, 0.98, 0.02)], 0.1, 10)
        k.m('gold', GILT); k.tube([(-w / 2 + 0.25, 0.86, 0.15), (w / 2 - 0.25, 0.86, 0.15)], 0.012, 5)
        k.m('cloth', '#807480')
        for i in range(9):
            for j in range(2): k.ball(-1.6 + i * 0.4 + j * 0.2 - 0.1, 0.35 + j * 0.28, 0.15, 0.025, n=6)
    for s in (-1, 1):
        k.m('cloth', SOFA); k.cushion(s * (w / 2 - 0.1), 0.2, -0.05, 0.3, 0.6, 1.05, 0.4, 12)
        k.tube([(s * (w / 2 - 0.1), 0.8, -0.55), (s * (w / 2 - 0.1), 0.8, 0.48)], 0.16, 12)
        k.m('gold', GILT)
        with k.at(s * (w / 2 - 0.1), 0.8, 0.49): k.tube([(px, py, 0) for px, py in [(0.13 * (1 - t * 0.8) * math.cos(t * 9), 0.13 * (1 - t * 0.8) * math.sin(t * 9)) for t in np.linspace(0, 1, 20)]], 0.015, 5)
    if pillows:
        pillow(k, -1.7, 0.78, -0.3, 'pink', 0.4, 0.15); pillow(k, 1.7, 0.78, -0.3, 'zebra', -0.4, -0.15); pillow(k, 0, 0.74, -0.33, 'pink', 0, 0.05)


def ceiling(k):
    """Gathered silk radiating from a central rosette."""
    na, nr = 96, 10; G = np.zeros((nr + 1, na, 3)); C = np.ones_like(G)
    for i in range(nr + 1):
        t = 0.04 + 0.96 * i / nr
        for j in range(na):
            a = j / na * TAU; ca, sa = math.cos(a), math.sin(a); m = max(abs(ca) / X, abs(sa) / Z)
            f = math.sin(a * 24)
            G[i, j] = (ca / m * t, H + 0.25 * (1 - t) - 0.12 * math.sin(t * PI) - 0.035 * f * t, sa / m * t); C[i, j] = 0.75 + 0.25 * f
    k.m('cloth', PLUM2); k.grid(G, C=C, wrap=True, flip=True)
    k.m('gold', GILT)
    for i in range(26):
        a, t = k.r.uniform(0, TAU), k.r.uniform(0.3, 0.9); ca, sa = math.cos(a), math.sin(a); m = max(abs(ca) / X, abs(sa) / Z)
        with k.at(ca / m * t, H + 0.25 * (1 - t) - 0.12 * math.sin(t * PI) - 0.04, sa / m * t, rx=PI / 2): k.shape(star(k.r.uniform(0.05, 0.1)), 0)
    k.lathe([(0, -0.1), (0.2, -0.06), (0.35, 0.02), (0.3, 0.1)], 0, H + 0.2, 0, 16)
    k.rod((0, H + 0.15, 0), (0, H - 0.1, 0), 0.02)
    k.m('glow', '#ffc890'); k.ball(0, H - 0.2, 0, 0.11, 1.1, n=12)
    k.m('gold', GILT); k.torus(0, H - 0.2, 0, 0.14, 0.015, 16, 5); k.lathe([(0.14, 0), (0.05, 0.08)], 0, H - 0.12, 0, 12)


def build(k):
    k.minbevel = 0.1; k.wear = 0.1
    R = Room(k, -X, -Z, X, Z, H)
    k.m('carpet', '#6a3a4a'); R.floor(0.5)
    rug(k, 0, 0, 3.0, 2.4, c='#e0c0d0')
    holes = {s: [opening(c, y, w, h, 'flat') for c, y, w, h in l] for s, l in WINS.items()}
    k.m('wood', WOOD); R.walls(holes, 0.12)
    ceiling(k)
    k.m('wood', WOOD); room_trim(k, -X, -Z, X, Z, H - 0.22, 0.25, 0.18, 'crown')
    k.m('gold', GILT); room_trim(k, -X, -Z, X, Z, H - 0.27, 0.05, 0.1, 'band')
    for sd in 'nsew':
        with R.side(sd) as w:
            if sd in 'ns':
                panel(k, -w / 2 + 0.25, w / 2 - 0.25, 1.1, H - 0.4)
                k.m('wood', WOOD); k.frame(opening(0, 1.1, w - 0.5, H - 1.5, 'flat'), 0.1, 0, 0.09, b=0.02)
                k.m('gold', GILT); k.frame(opening(0, 1.1, w - 0.5, H - 1.5, 'flat'), 0.025, 0.08, 0.11, b=0)
                k.prism(star(0.16, 5, 0.45, 0, 1.85), 0.04, 0.09, b=0.01)
                for f in (-1, 1): scroll(k, f * 0.4, 1.85, 0.07, 0.35, f, 0.05)
                continue
            ws = sorted(WINS[sd])
            for c, y, ww, hh in ws:
                o = opening(c, y, ww, hh, 'flat')
                k.m('wood', WOOD); k.frame(o, 0.12, -0.12, 0.08, b=0.02); k.box(c, y - 0.1, 0.06, ww + 0.3, 0.08, 0.22, b=0.02)
                k.m('gold', GILT); k.frame(o, 0.05, 0.07, 0.11, b=0.01)
                panel(k, c - ww / 2, c + ww / 2, 0.2, y - 0.14)
                if H - 0.3 - (y + hh + 0.14) > 0.15: panel(k, c - ww / 2, c + ww / 2, y + hh + 0.14, H - 0.3)
            for a, b in spans(w, [(c - ww / 2 - 0.14, c + ww / 2 + 0.14) for c, y, ww, hh in ws]):
                panel(k, a, b, 0.2, H - 0.3)
                if b - a > 0.25 and abs((a + b) / 2) < 2:
                    m = (a + b) / 2
                    k.m('gold', GILT); k.tube([(m, 1.7, 0.05), (m, 1.7, 0.16), (m, 1.8, 0.18)], 0.02, 6); k.cyl(m, 1.78, 0.18, 0.05, 0.05, 0.08, 10)
                    k.m('glow', '#ffc890'); k.lathe([(0.05, 0), (0.08, 0.08), (0.06, 0.18), (0.07, 0.2)], m, 1.82, 0.18, 10, hard=80)
    k.m('wood', WOOD)
    for sx in (-1, 1):
        for sz in (-1, 1): k.box(sx * (X - 0.08), 0, sz * (Z - 0.08), 0.2, H, 0.2, b=0.03)
    with k.at(0, 0, -2.05): sofa(k, 4.3, True)
    with k.at(0, 0, 2.05, PI): sofa(k, 4.4, False)
    # outside skin, seen in reverse shots through the hatch
    with k.obj('shell', noao=True):
        for sd in 'ew':
            with R.side(sd):
                k.m('gloss', SHELL); k.shape([(-Z - 0.2, -0.6), (Z + 0.2, -0.6), (Z + 0.2, H + 0.3), (-Z - 0.2, H + 0.3)], -0.13, holes[sd], back=True)
                k.m('gold', GILT)
                with k.at(0, 0, -0.13, PI):
                    for c, y, ww, hh in WINS[sd]: k.frame(opening(-c, y, ww, hh, 'flat'), 0.12, 0, 0.06, b=0.02)
                    k.box(0, H + 0.1, 0.03, 2 * Z + 0.4, 0.12, 0.1, b=0); k.box(0, 0.5, 0.03, 2 * Z + 0.4, 0.08, 0.08, b=0)
