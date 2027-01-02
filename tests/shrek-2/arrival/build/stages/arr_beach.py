"""Rocks, driftwood and beach clutter for the cove."""
from more import *

AO = dict(rays=10, dist=2, strength=0.6)


def build(k):
    for i in range(3):
        with k.obj(f'lib_rock{i}', solo=True, aodist=1.5):  # unit-radius rock
            rock(k, 0, 0.2, 0, 1.0, (1.15, 0.9, 1), '#6e6a66', sub=3)
            rock(k, 0.9, 0, 0.4, 0.5, (1, 0.7, 1), '#64605c', sub=1)
            rock(k, -0.7, -0.1, 0.7, 0.4, (1.2, 0.6, 1), '#7a746c', sub=1)
    with k.obj('lib_stack', solo=True, aodist=6):
        crag(k, 0, -4, 0, 9, 20, '#6a6662', 'rock', 20, 14, 0.35, 0.35)
        crag(k, 8, -4, 3, 5, 12, '#64605c', 'rock', 10, 8, 0.3, 0.4)
        with k.use('grass', '#6a8a40'): k.blob(0, 16, 0, 3.6, (1, 0.3, 1), 0.2, sub=2)
    with k.obj('lib_wood', solo=True, aodist=0.5):
        root(k, [(-1.8, 0.15, 0), (0, 0.2, 0.2), (1.8, 0.12, -0.1)], 0.2, 0.1, '#b8a890')
        root(k, [(0.5, 0.2, 0.1), (1.0, 0.5, 0.6), (1.3, 0.6, 0.9)], 0.08, 0.03, '#b8a890', 5)
    with k.obj('lib_star', noao=True):
        with k.use('icing', '#e07a40'): k.slab(star(0.18, 5, 0.4), 0, 0.03, b=0.01)
    with k.obj('lib_shell', noao=True):
        with k.use('gloss', '#f0d8c8'): k.lathe([(0.08, 0), (0.06, 0.04), (0, 0.06)], n=8, sz=0.8)
    with k.obj('lib_umbrella', solo=True, aodist=1):
        with k.at(rz=0.15):
            with k.use('wood', '#a08060'): k.rod((0, -0.3, 0), (0, 2.6, 0), 0.03)
            for j in range(10):
                with k.use('fabric', '#d84a4a' if j % 2 else '#f8f0e0'):
                    k.lathe([(1.6, 2.0), (0.9, 2.35), (0, 2.55)], n=2, a0=j * TAU / 10, a1=(j + 1) * TAU / 10, hard=60); k.lathe([(0, 2.53), (0.9, 2.33), (1.6, 1.98)], n=2, a0=j * TAU / 10, a1=(j + 1) * TAU / 10, hard=60)
    with k.obj('lib_castle', solo=True, aodist=0.5):
        with k.use('sand', '#d8b888', uv=0.3):
            k.box(0, -0.1, 0, 1.2, 0.6, 1.2, b=0.05, top=0.85); k.cyl(0, 0.5, 0, 0.3, 0.6, 0.25, 10); k.cyl(0, 1.1, 0, 0.3, 0.4, 0, 10)
            for sx in (-1, 1):
                for sz in (-1, 1): k.cyl(sx * 0.6, -0.1, sz * 0.6, 0.25, 0.8, 0.2, 10); k.cyl(sx * 0.6, 0.7, sz * 0.6, 0.24, 0.35, 0, 10)
        with k.use('cloth', '#d84a4a'): k.prism([(0, 1.7), (0.25, 1.62), (0, 1.55)], -0.01, 0.01)
        with k.use('wood', '#6a4a30'): k.rod((0, 1.4, 0), (0, 1.72, 0), 0.01, n=4)
    with k.obj('lib_boat', solo=True, aodist=1):
        G = np.zeros((9, 9, 3))
        for i in range(9):
            t = i / 8; w = 0.8 * math.sin(PI * (0.15 + 0.85 * t)) ** 0.7
            for j in range(9):
                a = PI * j / 8; G[i, j] = (math.cos(a) * w, 0.7 - math.sin(a) * 0.6 * (0.6 + 0.4 * math.sin(PI * t)) + 0.2 * t ** 3, -1.8 + 3.6 * t)
        with k.use('boards', '#8a6a48'): k.grid(G); k.grid(G, flip=True); k.box(0, 0.5, 0, 1.4, 0.05, 0.3, b=0); k.box(0, 0.5, -1, 1.2, 0.05, 0.3, b=0)
        with k.use('wood', '#a08060'): k.rod((-0.3, 0.6, -1.2), (0.4, 0.75, 1.2), 0.03)
