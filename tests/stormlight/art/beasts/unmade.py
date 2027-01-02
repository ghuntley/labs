"""An Unmade: a towering mass of living oil that half remembers a human shape. A hollow face hangs
in its crown, eyes open across its hide, and tendrils pour out over the ground."""
from build import Beast, along
from sculpt import *
from parts import tendril
import paint as pt


def make():
    B = Beast('unmade', 1024, ao=1.6, low=0.4)
    def flow(p): return p + 0.6 * np.stack([noise(p, 0.5, 1), noise(p, 0.5, 2), noise(p, 0.5, 3)], 1)
    def oil(X):
        q = flow(X.p); m = fbm(q * [1, 0.5, 1], 1.2, 3, 4); d1, d2, _ = cells(q, 1.1, 5)
        vein = sstep(0.035, 0.0, d2 - d1) * sstep(0.4, 1.2, fbm(X.p, 0.6, 2, 6)) * sstep(0.3, 2.0, X.y)
        c = cmix('#0c0a10', '#2a2034', sstep(-1, 1.5, m)); c = cmix(c, '#b040ff', vein)
        return dict(col=c, rough=np.clip(0.2 + 0.1 * m, 0.1, 0.4), glow=vein * 0.6)
    B.mat('oil', 'ooze', oil, bump=lambda X, p: 0.05 * fbm(flow(p) * [1, 0.4, 1], 1.5, 3, 7) + 0.03 * ridge(flow(p), 2.5, 2, 8))
    B.mat('void', **pt.flat('#050307', 0.5, kind='ooze'))
    B.mat('eye', **pt.eye('#d070ff', 0.9))
    def maw(X):
        # light only deep inside; the lips stay black
        deep = np.maximum(sstep(0.75, 0.1, np.linalg.norm((X.p - (0, 3.0, 0.75)) * [1.6, 0.8, 1.5], axis=1)), sstep(0.5, 0.05, np.linalg.norm((X.p - (0, 4.6, 1.45)) * [1.6, 0.9, 1.5], axis=1)))
        g = deep * (0.6 + 0.4 * sstep(-1, 1, fbm(X.p, 4, 2, 9))); return dict(col=cmix('#08050c', '#9030e0', g), rough=0.3, glow=g * 0.8)
    B.mat('maw', 'ooze', maw)

    J = [(0, 0.6, 0), (0, 1.8, 0), (0, 3.0, 0.1), (0, 4.0, 0.3), (0, 4.7, 0.6)]; names = ['root', 'mid', 'chest', 'neck', 'head']
    for i, n in enumerate(names): B.bone(n, names[i - 1] if i else None, J[i])
    s = Sculpt(0.06, 'oil', 'root', 9000)
    s.add(body([(0.0, 0, 0, 3.0, 2.8, 2.8), (0.5, 0, 0, 2.3, 2.1, 2.2), (1.6, 0, 0, 1.45, 1.3, 1.4), (2.8, 0, 0.1, 1.25, 1.0, 1.1), (3.8, 0, 0.3, 1.6, 1.0, 1.1), (4.4, 0, 0.4, 1.0, 0.8, 0.8)], axis=1))
    s.add(ell((1.6, 3.9, 0.3), (0.9, 0.7, 0.8)), 0.5, both=True)  # shoulders
    s.add(cone((0, 4.0, 0.4), (0, 4.8, 0.9), 0.6, 0.5), 0.4)
    # a long gaunt face pushed out of the mass
    s.add(ell((0, 5.35, 1.0), (0.8, 1.0, 0.9), eul(10)), 0.3); s.add(ell((0, 4.6, 1.35), (0.5, 0.75, 0.55), eul(-8)), 0.3)
    s.add(chain([(0.08, 5.5, 1.95), (0.4, 5.62, 1.85), (0.72, 5.6, 1.5)], [0.13, 0.15, 0.12], 6), 0.12, both=True)
    s.add(chain([(0.3, 5.05, 1.85), (0.6, 5.1, 1.65), (0.75, 5.2, 1.3)], [0.1, 0.14, 0.12], 6), 0.12, both=True)
    s.add(cone((0, 5.5, 1.95), (0, 5.1, 2.08), 0.08, 0.11), 0.1)
    g = np.random.default_rng(12)
    for i in range(16):  # ropes of matter twisting up the trunk
        a = i / 16 * 2 * PI + g.uniform(-0.2, 0.2); tw = g.uniform(0.8, 1.6) * (1 if i % 2 else -1); top = g.uniform(2.5, 4.6)
        ys = np.linspace(0.1, top, 7); rad = np.interp(ys, [0, 0.5, 1.6, 2.8, 3.8, 4.6], [2.9, 2.2, 1.4, 1.15, 1.3, 0.7])
        pts = [(math.cos(a + tw * y / 4) * r, y, math.sin(a + tw * y / 4) * r * 0.92 + y * 0.08) for y, r in zip(ys, rad)]
        s.add(chain(pts, np.linspace(0.42, 0.12, 7) * g.uniform(0.7, 1.2), 12), 0.18)
    for i in range(9):  # a mane pouring back off the skull
        a = (i - 4) * 0.36; b0 = V3(math.sin(a) * 0.65, 5.5 + math.cos(a) * 0.6, 0.8); L = 1.3 + 0.5 * math.cos(i * 2.1)
        s.add(chain([b0, b0 + (math.sin(a) * 0.5, 0.5 * L, -0.6), b0 + (math.sin(a) * 1.0, 0.6 * L, -1.5), b0 + (math.sin(a) * 1.3, 0.2 * L - 0.4, -2.3)], [0.26, 0.2, 0.12, 0.04], 9), 0.12)
    s.sub(ell((0.36, 5.33, 1.9), (0.22, 0.17, 0.35), eul(0, 0, 15)), 0.07, 'void', both=True)
    s.sub(ell((0, 4.55, 1.85), (0.2, 0.42, 0.45)), 0.08, 'maw')  # a long open mouth
    s.sub(ell((0, 3.0, 1.2), (0.36, 0.85, 0.55)), 0.15, 'maw')  # and a second, in the chest
    eyes = []
    for i in range(16):
        a = g.uniform(-1.5, 1.5); y = g.uniform(1.0, 4.3); r = np.interp(y, [0.5, 1.6, 2.8, 3.8, 4.4], [2.2, 1.45, 1.2, 1.4, 1.0])
        if abs(a) < 0.45 and 2 < y < 4: a += 0.9 * (1 if a >= 0 else -1)
        eyes.append((V3(math.sin(a), 0, math.cos(a)), y, r, g.uniform(0.07, 0.16)))
    s.rough(lambda p: 0.07 * fbm(p * [1, 0.5, 1], 1.2, 2, 3) * (1 - 0.8 * sstep(1.2, 0.6, np.linalg.norm(p - (0, 5.1, 1.6), axis=1))), 0.15); s.keep(plane((0, -0.05, 0), (0, -1, 0)))
    s.weights = along(B, names, [(0, -0.5, 0)] + J[1:] + [(0, 6.5, 0.9)]); B.add(s)
    s.field()
    def surf(d, y):  # march inward to the skin
        for r in np.arange(3.5, 0.2, -0.03):
            p = d * r + (0, y, 0.1)
            if s.sample(p[None])[0] < 0: return p
    for d, y, r, e in eyes:
        p = surf(d, y)
        if p is None: continue
        n = s.grad(p[None], 0.15)[0]; bone = names[int(np.clip(np.searchsorted([1.2, 2.4, 3.5, 4.4], y), 0, 4))]
        B.add(orb(p - n * e * 0.2, (e * 1.5, e * 0.6, e * 0.6), basis(n) @ eul(0, 0, g.uniform(-40, 40)), 10, 6, mat='eye', bone=bone))
    B.both(orb((0.36, 5.33, 1.68), (0.12, 0.08, 0.1), mat='eye', bone='head'))
    for i in range(5):  # strands strung across the chest maw
        y = 2.45 + i * 0.27; k = 0.12 * (1 if i % 2 else -1); B.add(blade([(-0.5, y - k, 1.05), (0, y - 0.08, 1.12), (0.5, y + k, 1.05)], [0.07, 0.025, 0.07], None, 8, 5, mat='oil', bone='chest', tex=0.5))

    # tendrils over the ground and arms groping in the air
    for i in range(9):
        a = i / 9 * 2 * PI + 0.3; d = V3(math.cos(a), 0, math.sin(a)); sd = V3(-d[2], 0, d[0]); L = g.uniform(5.6, 7.0); wv = g.uniform(0.5, 1.0) * (1 if i % 2 else -1)
        pts = [d * 1.6 + (0, 1.0, 0), d * 3.0 + sd * wv * 0.5 + (0, 0.55, 0), d * (L * 0.65) - sd * wv * 0.6 + (0, 0.3, 0), d * (L * 0.85) + sd * wv * 0.5 + (0, 0.25, 0), d * L + sd * wv + (0, 0.5 + 0.5 * (i % 3 == 0), 0)]
        tendril(B, f'g{i}_', 'root', pts, [0.75, 0.5, 0.32, 0.18, 0.03], 5, 'oil', 10, 22, 'crawl', 0.7, mod=lambda s, t: 1 + 0.12 * np.sin(s * 16 + t * 3))
    for i, (a, y, L) in enumerate(((0.25, 3.9, 4.2), (PI - 0.25, 3.9, 4.2), (-0.7, 3.6, 3.6), (PI + 0.7, 3.6, 3.6), (-PI / 2, 3.4, 3.4), (0.9, 2.4, 3.0), (PI - 0.9, 2.4, 3.0))):
        d = V3(math.cos(a), 0, math.sin(a)); o = d * 1.0 + (0, y, 0.2); big = 1.0 if i < 2 else 0.7
        sd = V3(-d[2], 0, d[0]) * (0.6 if i % 2 else -0.6)
        pts = [o, o + d * L * 0.3 + sd * 0.5 + (0, 0.8, 0), o + d * L * 0.6 - sd * 0.6 + (0, 0.5 + 0.5 * (i % 2), 0.3), o + d * L * 0.85 + sd * 0.4 + (0, -0.4, 0.6), o + d * L + sd + (0, -0.6 - 0.5 * (i % 3 == 0), 1.0)]
        tendril(B, f'a{i}_', 'chest' if y > 3 else 'mid', pts, [0.6 * big, 0.36 * big, 0.24 * big, 0.13 * big, 0.02], 6, 'oil', 10, 26, 'reach', mod=lambda s, t: 1 + 0.14 * np.sin(s * 14 + t * 3))
    B.meta.update(glow=[0.75, 0.3, 1.0])
    return B
