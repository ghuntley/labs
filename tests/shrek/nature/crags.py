"""Volcanic crags: bundles of leaning, fractured slabs of layered rock with chisel tips.
aWind.x carries how exposed a crest is, so glow can catch the edges."""
import math, random
import numpy as np
from kit import Model, V, UP, nz


def slab(P, base, axis, across, H, W, T, lod, seed, lean_tip=.5):
    """One slab: a flattened prism `W` wide along `across` and `T` thick, cut off by a slanted fracture."""
    g = random.Random(seed)
    axis = nz(axis); t1 = nz(across - axis * np.dot(across, axis)); t2 = np.cross(axis, t1)
    K = 12
    # cross-section: a lens with deep notches along both faces
    ang = np.array([k / K * 6.2832 + g.uniform(-.12, .12) for k in range(K)])
    prof = np.array([g.uniform(.95, 1.25) if k % 2 == 0 else g.uniform(.6, .85) for k in range(K)])
    prof[0] = prof[6] = 1.15
    cut = g.uniform(.25, .5) * lean_tip * 2 * (1 if g.random() < .7 else -1)
    top = np.array([1 - abs(cut) * (.5 - .5 * math.copysign(1, cut) * math.cos(a)) - g.uniform(0, .08) for a in ang])
    L = 5; cuts = [0] + sorted(g.uniform(.15, .85) for _ in range(L - 1)) + [1]
    lay = [[g.uniform(.86, 1.14) for _ in range(K)] for _ in range(L)]
    off = [V(g.uniform(-.08, .08), g.uniform(-.15, .15), 0) for _ in range(L)]
    taper = g.uniform(.35, .7); bow = g.uniform(-.08, .08)
    idx = [list(range(K)), [0, 1, 2, 4, 5, 6, 7, 8, 10, 11], [0, 2, 4, 6, 8, 10]][lod]
    S = len(idx)
    rings = []
    for l in range(L):
        a, b = cuts[l], cuts[l + 1]
        if lod == 0: rings += [(a, l, .94), (a + (b - a) * .55, l, 1.0), (b, l, 1.08 if l < L - 1 else .9)]
        elif lod == 1:
            if l in (0, 2, 4): rings += [(a, l, .94), (cuts[min(L, l + 2)], l, 1.06 if l < 4 else .92)]
        elif l % 2 == 0: rings.append((a, l, 1.))
    if lod == 2: rings.append((1, L - 1, 1.))
    grid = []
    for u, l, lip in rings:
        c = base + axis * H * u + t1 * (bow * H * u * u + off[l][0] * W) + t2 * off[l][1] * T
        k_ = (1 - taper * u ** 1.3) * (1 + .35 * (1 - u) ** 4)
        row = []
        for k in idx:
            a = ang[k]; f = (prof[k] if lod < 2 else 1.) * (lay[l][k] if lod < 2 else 1.) * lip * k_
            d = t1 * math.cos(a) * W + t2 * math.sin(a) * T
            # the fracture plane shears the upper rings
            row.append(c + d * f - axis * (1 - top[k]) * H * u ** 2)
        grid.append(row)
    cen = sum(grid[-1]) / S
    apex = cen + axis * H * .02
    circ = 2 * (W + T) * 1.6
    cr = [1. if k % 2 == 0 else .1 for k in idx]

    def face(q, uv, c4, oc):
        n = nz(np.cross(q[2] - q[0], q[3] - q[1]) if len(q) == 4 else np.cross(q[1] - q[0], q[2] - q[0]))
        b = [P.v(q[m], n, uv[m], (.8 + .2 * c4[m],) * 3, (c4[m], 0, 0, oc[m] * (.6 + .4 * c4[m]))) for m in range(len(q))]
        P.i += [b[0], b[1], b[2]] + ([b[0], b[2], b[3]] if len(q) == 4 else [])
    occ = lambda u: .45 + .55 * min(1, u * 2.2)
    for i in range(len(rings) - 1):
        u0, u1 = rings[i][0], rings[i + 1][0]; ledge = u0 == u1
        v1 = u1 * H + (.25 if ledge else 0)
        for j in range(S):
            j2 = (j + 1) % S; a0, a1 = j / S * circ, (j + 1) / S * circ
            c0, c1 = (1, 1) if ledge else (cr[j], cr[j2])
            face([grid[i][j], grid[i][j2], grid[i + 1][j2], grid[i + 1][j]], [(a0, -u0 * H), (a1, -u0 * H), (a1, -v1), (a0, -v1)], [c0, c1, c1, c0], [occ(u0)] * 2 + [occ(u1)] * 2)
    for j in range(S):
        j2 = (j + 1) % S
        face([grid[-1][j], grid[-1][j2], apex], [(j / S * circ, -H), ((j + 1) / S * circ, -H), ((j + .5) / S * circ, -H * 1.05)], [1, 1, 1], [1, 1, 1])


def spire(name, seed, H, lod, mat='basalt', n=7, lean=.3):
    m = Model(name); m.meta.update(r=H * .22, h=H); r = random.Random(seed); P = m.part(mat)
    a0 = r.uniform(0, 6.28); main = V(math.cos(a0), 0, math.sin(a0)); side = V(-main[2], 0, main[0])
    for k in range(n + 3):
        small = k >= n
        # slabs stack behind one another like tilted strata, all leaning the same way
        j = (k + 1) // 2 * (1 if k % 2 else -1)
        back = j * H * .1 + r.uniform(-.03, .03) * H; lat = r.uniform(-.22, .22) * H * min(1, k / 2)
        h = H if k == 0 else H * r.uniform(.5, .9) * (1 - abs(j) * .08)
        if small:
            a = r.uniform(0, 6.28); d = V(math.cos(a), 0, math.sin(a)); pos = d * H * r.uniform(.22, .34); h = H * r.uniform(.15, .3)
        else: pos = main * back + side * lat
        axis = nz(UP + main * (lean + r.uniform(-.12, .15)) + side * r.uniform(-.15, .15) + (pos / H) * (.8 if small else .3))
        across = nz(side + main * r.uniform(-.5, .5))
        W = h * r.uniform(.17, .26) + H * .03; T = W * r.uniform(.35, .55)
        if lod == 2 and (small or k > 4): continue
        if lod == 1 and k > n: continue
        slab(P, pos - UP * H * .08, axis, across, h * 1.08, W, T, lod if k < 4 else min(2, lod + 1) if lod == 0 else lod, seed * 20 + k)
    return m
