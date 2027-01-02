# Torn hull and half-melted debris, sharing one atlas. Each piece is built apart and split out on export.
import math
import numpy as np
from yard import *
from yard import REG
from tex import ss, mix, fbm, vnoise

PIECES = ['wreck1', 'wreck2', 'wreck3', 'shard', 'shard2']
GAP = 30.0


def shell(m, r, R, arc, L, t=0.25, nu=14, nv=10, bend=0.3):
    """A curved plate of hull with ragged ends, ribs inside and a molten rim."""
    a = np.linspace(-arc / 2, arc / 2, nu)
    e0 = np.cumsum(r.normal(0, 0.5, nu)); e0 -= e0.mean(); e1 = np.cumsum(r.normal(0, 0.5, nu)); e1 -= e1.mean()
    ph = r.uniform(0, 6, 3)
    def P(i, j, d=0.0):
        u = j / (nv - 1); z = -L / 2 + e0[i] * (1 - u) + L * u + e1[i] * u
        rr = R - d + bend * math.sin(z * 0.7 + ph[0]) + bend * 0.6 * math.sin(a[i] * 3 + z + ph[1]) + 0.6 * (abs(u - 0.5) * 2) ** 3
        return np.array([math.cos(a[i]) * rr - R * 0.75, math.sin(a[i]) * rr, z])
    G = np.array([[P(i, j) for j in range(nv)] for i in range(nu)]); I = np.array([[P(i, j, t) for j in range(nv)] for i in range(nu)])
    v = np.concatenate([G.reshape(-1, 3), I.reshape(-1, 3)]); o = nu * nv; f, mt = [], []
    ix = lambda i, j: i * nv + j
    for i in range(nu - 1):
        for j in range(nv - 1):
            q = (ix(i, j), ix(i + 1, j), ix(i + 1, j + 1), ix(i, j + 1)); f.append(q); mt.append('hull'); f.append(tuple(k + o for k in q[::-1])); mt.append('trench')
    rim = [(ix(i, 0), ix(i + 1, 0)) for i in range(nu - 1)] + [(ix(nu - 1, j), ix(nu - 1, j + 1)) for j in range(nv - 1)] + [(ix(i + 1, nv - 1), ix(i, nv - 1)) for i in range(nu - 1)] + [(ix(0, j + 1), ix(0, j)) for j in range(nv - 1)]
    for p, q in rim: f.append((q, p, p + o, q + o)); mt.append('molten')
    part = Part(v, f, mt, 50)
    if volume(part) < 0: part.f = [q[::-1] for q in part.f]
    m.add(part)
    return G, I


def lump(m, r, c, s, n=10, mat='molten'):
    prof = [(math.sin(a), max(0, math.cos(a))) for a in np.linspace(-math.pi / 2, math.pi / 2, n // 2 + 3)]
    prof[0] = (-1, 0); prof[-1] = (1, 0)
    p = m.lathe(prof, mat, seg=n, smooth=80)
    k = r.normal(size=(4, 3)) * 2.5; ph = r.uniform(0, 6, 4)
    d = 1 + 0.22 * np.sin(p.v @ k.T + ph).sum(1)
    p.v = apply(m.M, p.v * 0) + (p.v - m.M[:, 3]) * d[:, None] * np.array(s) + np.array(c)
    return p


@ship('wrecks', res=1024, ao=2.0, bevel=0.08, cell=(1.6, 1.0), scale=0.8, capital=False, grime=1.5, cull=False, split=PIECES, spec=dict(wreck=1, detail=0),
      base={'hull': ((0.22, 0.22, 0.23), 0.55, 0.6, 1.0, 1.0)})
def wrecks():
    m = Yard(1)
    for k, name in enumerate(PIECES):
        r = np.random.default_rng(k + 3)
        with m.at((k * GAP, 0, 0)), m.grp(k):
            if k < 3:
                R, arc, L = [(4, 1.8, 8), (3, 2.8, 7), (5, 1.3, 9)][k]
                G, I = shell(m, r, R, arc, L)
                c = np.array([-R * 0.75, 0, 0])
                for j in (2, 5, 8):  # frames
                    pts = [p + norm(c + [0, 0, p[2]] - p) * 0.25 for p in I[:, j]]
                    m.tube(pts, 0.22, 'char', 5)
                for i in (3, 9):  # girders torn out past the edge
                    a, b = I[i, 1], I[i, -2]; d = norm(b - a)
                    m.beam(a - d * r.uniform(0.5, 2.5) + r.normal(0, 0.4, 3), b + d * r.uniform(1, 3) + r.normal(0, 0.6, 3), 0.3, 0.4, 'char', 1)
                for _ in range(5):
                    p = G[r.integers(1, 13), r.integers(1, 9)]; out = norm(p - c - [0, 0, p[2]])
                    m.blk(p, r.uniform(0.6, 1.6, 3) * [0.8, 0.8, 1.4], r.choice(['grey', 'char', 'hull']), 0.8, bottom=True)
                for _ in range(4):
                    p = I[r.integers(2, 12), r.integers(2, 8)]; lump(m, r, p + norm(c + [0, 0, p[2]] - p) * 0.4, r.uniform(0.5, 1.1, 3), 8)
                for _ in range(3):
                    p = I[r.integers(14), 0]; m.tube(bez([p, p + [0.3, 0.2, -1], p + r.normal(0, 1, 3) - [0, 0, 2.5]], 3), 0.07, 'copper', 4)
            elif k == 3:
                lump(m, r, (0, 0, 0), (1.3, 0.7, 0.9), 14)
                lump(m, r, (0.8, 0.2, 0.3), (0.6, 0.5, 0.5), 8)
            else:
                m.prism([(-1.4, -0.5), (0.6, -0.9), (1.5, 0.1), (0.4, 0.4), (0.1, 1.0), (-1.1, 0.6)], 0.2, 'hull', M=RT(rot('x', 80)), bev=0.03, side='molten')
                m.beam((-1, 0.1, -0.8), (1, 0.3, 0.9), 0.25, 0.25, 'char')
    return m


def markings(g, c):
    p = g.p; k = np.round(p[:, 0] / GAP); q = p - np.column_stack([k * GAP, p[:, 1] * 0, p[:, 2] * 0])
    n1, n2 = fbm(p * 0.6, 4), fbm(p * 2.5 + 9, 4)
    crack = 1 - ss(0.0, 0.05, np.abs(fbm(p * 1.3 + 4, 4) - 0.5))
    mol = g.is_('molten').astype(np.float32)
    burn = ss(0.4, 0.65, n1)
    c['alb'] = mix(c['alb'], np.array([0.03, 0.028, 0.026], np.float32), np.clip(burn * 0.85 + mol, 0, 1))
    c['rough'] = mix(c['rough'], 0.75, burn); c['metal'] = c['metal'] * (1 - burn * 0.6)
    c['H'] = c['H'] + (n2 - 0.5) * (0.05 + mol * 0.4)
    hot = ss(0.45, 0.6, fbm(p * 0.9 + 31, 3)); c['heat'] = np.clip(mol * (0.2 + 0.9 * hot * (0.5 + n2)) + crack * (0.3 + burn * 0.6) + g.is_('trench') * 0.35 * n2 + burn * 0.25 * n2 + (k == 4) * -0.3, 0, 1)
    c['E'][:] = 0
