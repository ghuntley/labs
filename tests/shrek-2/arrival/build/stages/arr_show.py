"""The Fairy Godmother's dream stage: a checkered dais ringed by floating furniture and gilded arches."""
from more import *

AO = dict(rays=8, dist=1.5, strength=0.6)
GILT = '#e0b860'


def gown(k, c):
    k.m('gold', GILT); k.cyl(0, 0, 0, 0.25, 0.04, n=10); k.rod((0, 0, 0), (0, 1.7, 0), 0.02, n=5); k.ball(0, 1.72, 0, 0.06, n=8)
    G = np.zeros((8, 24, 3))
    for i in range(8):
        t = i / 7; r = [0.6, 0.55, 0.45, 0.32, 0.18, 0.14, 0.17, 0.15][i]
        for j in range(24):
            a = j / 24 * TAU; rr = r * (1 + 0.08 * math.sin(a * 8) * (1 - t)); G[i, j] = (math.cos(a) * rr, 0.25 + t * 1.3, -math.sin(a) * rr * 0.9)
    k.m('cloth', c); k.grid(G, wrap=True); k.cyl(0, 1.54, 0, 0.15, 0.01, n=12)
    k.m('gold', GILT); k.torus(0, 1.18, 0, 0.15, 0.02, 14, 4)


def build(k):
    k.minbevel = 0.3
    k.m('check', '#e8c8d8', uv=1.5); k.poly([(12 * math.cos(a), 0, -12 * math.sin(a)) for a in np.linspace(0, TAU, 65)[:-1]])
    k.m('marble', '#c8a8d8'); k.lathe([(0, -6), (4, -4), (9, -1.8), (12, -0.6), (12.3, -0.5), (12.3, 0), (12, 0)], n=64)
    k.m('gold', GILT); k.torus(0, 0, 0, 12.15, 0.12, 64, 6); k.torus(0, 0.0, 0, 7.2, 0.05, 64, 4)
    k.m('glow', '#ff90d0')
    for i in range(48): a = i / 48 * TAU; k.ball(math.cos(a) * 12.3, -0.25, math.sin(a) * 12.3, 0.1, n=6)
    # grand stair and arches on the north side
    for i in range(5):
        r = 12.2 + i * 1.2
        k.m('marble', '#d8c0e8' if i % 2 else '#b898d0'); k.lathe([(r, -1), (r, i * 0.4 + 0.4), (r + 1.2, i * 0.4 + 0.4)], n=32, a0=PI * 0.2, a1=PI * 0.8)
        k.m('glow', '#c080ff'); k.lathe([(r - 0.02, i * 0.4 + 0.3), (r - 0.02, i * 0.4 + 0.36)], n=32, a0=PI * 0.2, a1=PI * 0.8)
    for i in range(7):
        a = PI * (0.2 + 0.6 * i / 6); x, z = math.cos(a) * 17.6, -math.sin(a) * 17.6
        k.m('marble', '#e8d8f0'); column(k, x, z, 9, 0.4, 1.6, 12)
        k.m('glow', '#ffd0f0'); k.ball(x, 11.2, z, 0.5, n=10)
        if i < 6:
            b = PI * (0.2 + 0.6 * (i + 1) / 6); x2, z2 = math.cos(b) * 17.6, -math.sin(b) * 17.6
            k.m('gold', GILT); k.tube([(x + (x2 - x) * t, 10.6 + 2.5 * math.sin(t * PI), z + (z2 - z) * t) for t in np.linspace(0, 1, 12)], 0.15, 6)
            with k.at((x + x2) / 2, 1.6, (z + z2) / 2, math.atan2(-x - x2, -z - z2)):
                k.m('cloth', '#6a3a9a'); w = math.hypot(x2 - x, z2 - z) / 2
                k.drape(-w, -w + 1.8, 0, 9, 0, 5, 0.12, tie=(0.35, -1, 0.6)); k.drape(w - 1.8, w, 0, 9, 0, 5, 0.12, tie=(0.35, 1, 0.6))
    with k.at(0, 2, -17.4):
        k.m('gold', GILT); k.frame(star(4, 5, 0.45, 0, 6), 0.4, -0.2, 0.2, b=0.05)
        k.m('glow', '#80306a'); k.shape(star(3.6, 5, 0.45, 0, 6), 0)
        k.m('glow', '#ffd080'); k.prism(star(1.6, 5, 0.45, 0, 6), 0, 0.2)
    for i, c in enumerate(('#f08ac0', '#80b0f0', '#c090f0', '#f0d080', '#90e0c0', '#f0a090')):
        a = PI * (0.25 + 0.1 * i)
        with k.at(math.cos(a) * 15.2, 1.2, -math.sin(a) * 15.2, sc=1.3): gown(k, c)
    # floating pieces
    with k.obj('lib_f0', solo=True, aodist=0.6): bookcase(k, 1.8, 2.6, 0.45, '#8a5a3a')
    with k.obj('lib_f1', solo=True, aodist=0.6): chair(k, '#e8dcc8', '#c060a0', 0.5, 1.3, 0.6, True)
    with k.obj('lib_f2', solo=True, aodist=0.6): cabinet(k, 1.4, 1.1, 0.6, '#c8a0c0', 2, 1); table_lamp(k, 0.3, 1.1, 0)
    with k.obj('lib_f3', solo=True, aodist=0.6):
        mirror_frame(k, 0, 1.6, 1.2, 2.4, 0, GILT, True, 'window')
        k.m('gold', GILT)
        for s in (-1, 1): k.rod((s * 0.75, 0, 0), (s * 0.75, 1.8, 0), 0.04); k.box(s * 0.75, 0, 0, 0.1, 0.08, 0.8)
    with k.obj('lib_f4', noao=True):
        k.m('gold', GILT); k.prism(star(0.8, 5, 0.45), -0.1, 0.1, b=0.05)
    with k.obj('lib_f5', solo=True, aodist=0.6): wardrobe(k, 1.6, 2.4, 0.7, '#a07050')
