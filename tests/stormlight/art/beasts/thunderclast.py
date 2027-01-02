"""Thunderclast: a skeletal giant torn out of the bedrock. Long limbs hang from granite shoulders,
stone ribs cage a burning heart, and two red eyes smoulder in an arrowhead face."""
from build import Beast
from sculpt import *
import paint as pt

HEART = V3(0, 13.6, 1.6)
JOINTS = []


def heat(X):
    d = np.linalg.norm((X.p - HEART) * [1, 1.0, 0.9], axis=1); h = sstep(3.6, 1.0, d)
    q = np.stack([X.ax, X.y, X.z], 1)
    for j, r in JOINTS: h = np.maximum(h, sstep(r, r * 0.3, np.linalg.norm(q - j, axis=1)) * 0.55)
    return h


def crag(res, bone, tris, seed, amp=0.12, **kw):
    s = Sculpt(res, 'stone', bone, tris, **kw)
    def f(p):
        d1, d2, _ = cells(p, 0.55, seed)
        return amp * (fbm(p, 0.5, 2, seed) * 0.8 - 0.5 * sstep(0.3, 0, d2 - d1))
    s.rough(f, amp * 2); return s


def make():
    B = Beast('thunderclast', 2048, ao=4.0, low=0.35, nsize=1536, nq=78); JOINTS.clear()
    B.mat('stone', **pt.stone('#6a625a', '#2c2826', '#9a9084', 1.6, '#ff3a10', heat))
    B.mat('slate', **pt.stone('#4e4846', '#201d1c', '#857a70', 1.3, '#ff3a10', heat, strata=1.5))
    def core(X):
        m = fbm(X.p, 1.5, 3, 5); d1, d2, _ = cells(X.p, 1.6, 6); crust = sstep(0.1, 0.35, d2 - d1) * sstep(-0.6, 0.6, m)
        g = (0.55 + 0.45 * sstep(-1, 1, m)) * (1 - 0.8 * crust)
        return dict(col=cmix(cmix('#d02a08', '#ff9040', sstep(0, 1.5, m)), '#1a1210', crust), rough=0.7, glow=g)
    B.mat('core', 'stone', core); B.mat('eye', **pt.eye('#ff2a10', 1.0))
    B.mat('joint', **pt.stone('#3a3230', '#161212', '#5a4c46', 1.0, '#ff3a10', lambda X: X.full(0.75)))

    hip, knee, ank, toe = V3(2.0, 9.2, 0), V3(2.9, 5.2, 1.6), V3(3.1, 1.3, 0.2), V3(3.1, 0, 0.9)
    sh, el, wr = V3(4.6, 15.2, 1.0), V3(6.6, 10.4, 1.4), V3(6.9, 5.6, 3.6)
    JOINTS.extend([(sh, 2.0), (V3(0, 11.2, 0), 1.8), (V3(0, 16.2, 2.2), 1.4), (knee, 1.1), (el, 1.1)])
    B.bone('root', None, (0, 9.4, 0)); B.bone('spine', 'root', (0, 10.6, 0.1)); B.bone('chest', 'spine', (0, 12.4, 0.6)); B.bone('neck', 'chest', (0, 15.8, 1.8)); B.bone('head', 'neck', (0, 16.8, 2.8)); B.bone('jaw', 'head', (0, 16.6, 3.0))

    # ---- pelvis
    s = crag(0.1, 'root', 2600, 1)
    s.add(hull(mir([(0, 10.4, -0.8), (0, 10.2, 1.0), (2.6, 10.8, 0.2), (2.4, 10.3, 1.3), (2.2, 9.0, 0.6), (1.2, 8.2, 0.3), (0, 7.8, 0.6), (0, 8.6, -1.2), (1.8, 10.0, -1.2)]), 0.15))
    s.add(shard((1.6, 10.0, 0), (3.4, 11.6, -0.6), 0.8, 0.1, 3, flat=0.5), 0.2, 'slate', both=True)
    s.sub(ell((1.1, 9.2, 1.2), (0.55, 0.6, 0.8)), 0.15, both=True)
    s.add(shard((0, 9.6, -0.8), (0, 7.4, -2.4), 0.7, 0.1, 4), 0.2, 'slate'); B.add(s)

    # ---- spine of stacked vertebrae round a burning cord
    s = crag(0.09, 'spine', 2200, 2, 0.08)
    s.add(cone((0, 9.8, -0.2), (0, 12.8, 0.2), 0.8, 0.95), 0, 'joint')
    for i in range(4):
        y = 10.3 + i * 0.68; w = 1.25 - 0.12 * (i % 2) + (0.3 if i == 3 else 0)
        s.add(rock((0, y, 0.0 + i * 0.08), (w, 0.3, w * 0.85), 10 + i, 12, rad=0.05), 0.05)
        s.add(shard((0, y, -0.6), (0, y + 0.5, -2.3 + i * 0.1), 0.35, 0.05, 20 + i, flat=0.6, up=(1, 0, 0)), 0.1, 'slate')
        s.add(shard((0.8, y, -0.2), (2.0 + 0.2 * i, y + 0.2, -0.7), 0.28, 0.05, 30 + i), 0.1, both=True)
    B.add(s)

    # ---- chest: a hunched yoke of rock over an open ribcage
    s = crag(0.1, 'chest', 9000, 3, 0.13)
    s.add(ell(HEART - (0, -0.1, 0.1), (1.25, 1.6, 1.2)), 0, 'core')
    s.add(ell((0, 14.0, -0.2), (2.5, 2.3, 1.5)), 0.3, 'joint')
    s.add(chain([(0, 12.2, -0.6), (0, 14, -1.3), (0, 15.8, -0.8), (0, 16.4, 1.2)], [0.9, 1.1, 1.2, 0.9], 8), 0.2)
    s.add(hull(mir([(0, 17.0, -0.6), (0, 16.6, 1.8), (2.5, 16.9, 0.2), (4.6, 16.2, 0.8), (4.4, 15.0, 1.4), (2.6, 15.2, 2.6), (0, 15.0, 3.0), (2.8, 15.0, -1.6), (0, 14.6, -2.0)]), 0.2), 0.3)
    s.add(rock((2.3, 14.6, -1.5), (1.5, 1.9, 0.6), 40, R=eul(10, -20, -15), rad=0.08), 0.2, 'slate', both=True)  # shoulder blades
    for i in range(5):  # ribs sweeping down and forward
        y = 15.0 - i * 0.72; w = [3.0, 3.5, 3.5, 3.1, 2.5][i]; fz = [3.0, 3.4, 3.4, 3.1, 2.6][i]
        pts = [(0.5, y + 0.2, -1.2), (w * 0.8, y + 0.1, -0.6), (w, y - 0.4, 1.0), (w * 0.7, y - 1.0, fz * 0.85), (0.5 + 0.25 * i, y - 1.5 - 0.1 * i, fz)]
        s.add(chain(pts, [0.5, 0.55, 0.52, 0.42, 0.12], 12, (0.8, 1.0)), 0.12, both=True)
        s.add(shard((w * 0.95, y - 0.4, 0.8), (w + 1.0, y - 0.2, -0.4), 0.3, 0.04, 50 + i), 0.1, 'slate', both=True)
    s.add(hull(mir([(0, 15.6, 3.1), (0.9, 15.0, 3.0), (0.6, 13.6, 3.6), (0, 12.4, 3.7), (0, 14.5, 3.9), (0, 14.5, 2.9)]), 0.1), 0.15, 'slate')  # sternum
    for i in range(6):  # dorsal crags
        t = i / 5; b0 = V3(0, 12.6 + t * 4.0, -1.4 - 0.6 * math.sin(t * PI) + t * 0.6); L = 1.6 + 1.8 * math.sin(t * 2.6 + 0.3)
        s.add(shard(b0, b0 + (0.2 * (i % 2 * 2 - 1), L * 0.6, -L), 0.6, 0.05, 60 + i, 5, 0.55, (1, 0, 0)), 0.15, 'slate')
    for i, (x, L) in enumerate(((1.6, 3.4), (2.9, 2.6), (3.9, 1.8))):
        b0 = V3(x, 16.3 - i * 0.2, -0.4); s.add(shard(b0, b0 + (0.8 + i * 0.4, L, -1.6), 0.75 - i * 0.1, 0.05, 70 + i, 5), 0.2, 'slate', both=True)
    s.add(chain([(0.6, 15.6, 2.8), (2.4, 16.0, 2.4), (4.2, 15.8, 1.6)], [0.4, 0.45, 0.5], 6), 0.15, both=True)  # clavicles
    B.add(s)

    # ---- neck and arrowhead skull
    s = crag(0.08, 'neck', 900, 4, 0.07); s.add(cone((0, 15.6, 1.4), (0, 16.9, 3.0), 0.65, 0.55), 0, 'joint')
    for i in range(3): s.add(rock(V3(0, 15.9, 1.8) + V3(0, 0.4, 0.45) * i, (0.95, 0.3, 0.8), 80 + i, 10, R=eul(-45)), 0.05)
    B.add(s)
    s = crag(0.06, 'head', 4500, 5, 0.06, tex=1.5)
    s.add(hull(mir([(0, 16.3, 6.6), (0, 17.5, 4.8), (0, 18.3, 3.0), (0.7, 16.9, 5.2), (1.5, 17.3, 3.6), (2.3, 18.0, 1.9), (1.0, 18.2, 2.2), (0, 16.0, 6.2), (0.8, 16.5, 4.6), (1.1, 16.8, 3.2), (0, 16.6, 2.4)]), 0.08))
    s.add(hull(mir([(0, 18.9, 2.4), (0, 18.0, 4.4), (0, 16.6, 6.4), (0.35, 17.6, 4.4), (0.5, 18.0, 3.0)]), 0.05), 0.1, 'slate')
    s.add(hull([(0.3, 17.55, 5.3), (1.3, 17.75, 4.2), (1.9, 18.1, 2.9), (0.9, 18.0, 3.6), (1.0, 17.4, 4.2)], 0.05), 0.08, 'slate', both=True)
    s.sub(ell((0.95, 17.1, 4.8), (0.42, 0.24, 0.6), eul(15, -35, -15)), 0.06, 'joint', both=True)
    s.add(shard((2.0, 17.9, 2.3), (3.0, 19.3, 0.6), 0.45, 0.04, 90, 5, 0.6), 0.1, 'slate', both=True)
    for i in range(5):
        t = i / 4; b0 = V3(0.15 + 0.75 * t, 16.25 + 0.4 * t, 6.0 - 1.9 * t); s.add(cone(b0, b0 + (0, -0.6 + 0.2 * (i % 2), 0.05), 0.14, 0.02), 0.03, both=True)
    B.add(s); B.both(orb((0.86, 17.1, 4.72), (0.2, 0.15, 0.36), eul(15, -35, 0), mat='eye', bone='head'))
    s = crag(0.06, 'jaw', 1200, 6, 0.05)
    s.add(chain([(0.9, 16.6, 3.1), (0.85, 15.9, 4.3), (0.3, 15.6, 5.6), (0, 15.6, 5.9)], [0.3, 0.3, 0.22, 0.2], 8, (0.7, 1.2)), 0.1, both=True)
    for i in range(4):
        t = i / 3; b0 = V3(0.2 + 0.6 * t, 15.75 + 0.2 * t, 5.6 - 1.3 * t); s.add(cone(b0, b0 + (0, 0.5, 0), 0.12, 0.02), 0.03, both=True)
    s.add(shard((0, 15.6, 5.4), (0, 14.8, 5.0), 0.3, 0.03, 91), 0.1, 'slate'); B.add(s)

    # ---- arms
    n = ['arm0a.L', 'arm0b.L', 'arm0c.L', 'arm0d.L']
    hd = norm(wr - el); R = basis(hd, (1, 0, 0.25)); L = lambda x, y, z: wr + R @ V3(x, y, z); tx = 1 if R[2, 0] > 0 else -1
    B.bone(n[0], 'chest', sh); B.bone(n[1], n[0], el); B.bone(n[2], n[1], wr); B.bone(n[3], n[2], L(0, 0, 1.9))
    s = crag(0.09, n[0], 3600, 7)
    s.add(rock(sh + (0.4, 0.5, 0), (1.9, 1.5, 1.9), 100, 16, rad=0.1))
    s.add(rock(sh + (1.0, 1.2, -0.2), (1.5, 0.6, 1.7), 101, 12, R=eul(0, 0, -25), rad=0.06), 0.1, 'slate')
    s.add(rock(sh + (1.5, 0.2, 0), (1.1, 0.45, 1.4), 102, 12, R=eul(0, 0, -50), rad=0.06), 0.1, 'slate')
    for i in range(3): s.add(shard(sh + (0.6 + i * 0.5, 1.3 - i * 0.3, 0.8 - i * 0.9), sh + (1.6 + i * 0.8, 3.6 - i * 0.5, 0.4 - i * 1.5), 0.55, 0.04, 103 + i, 5), 0.15, 'slate')
    bonerock(s, sh, el, 0.95, 0.7, 110); B.both(s)
    s = crag(0.09, n[1], 3600, 8)
    s.add(ell(el, 0.75), 0, 'joint'); bonerock(s, el, wr, 0.8, 1.15, 120, twin=True)
    s.add(shard(el, el + (0.5, 1.6, -1.8), 0.7, 0.05, 121, 5), 0.15, 'slate')
    for i in range(3):
        b0 = el + (wr - el) * (0.3 + 0.22 * i) + (0.8, 0, 0); s.add(shard(b0, b0 + (1.3 - i * 0.2, 0.9, -0.9), 0.45, 0.04, 122 + i, 5), 0.12, 'slate')
    B.both(s)
    s = crag(0.07, n[2], 1800, 9, 0.07); s.add(ell(wr, 0.8), 0, 'joint')
    s.add(rock(L(0, 0, 1.1), (1.35, 0.75, 1.2), 130, 14, R=R, rad=0.08), 0.1)
    for i in (-1, 0, 1): s.add(rock(L(i * 0.85, 0.2, 1.9), (0.45, 0.5, 0.45), 131 + i, 10, R=R), 0.08, 'slate')
    s.add(chain([L(tx * 1.0, -0.2, 0.8), L(tx * 1.7, -0.7, 1.7), L(tx * 1.6, -1.3, 2.6)], [0.45, 0.36, 0.06], 7), 0.1); B.both(s)
    s = crag(0.07, n[3], 1800, 10, 0.06)
    for i in (-1, 0, 1):
        k = 1.15 if i == 0 else 1.0; x = i * 0.85
        p0, p1, p2, p3 = L(x, 0.1, 1.9), L(x * 1.25, 0.1, 1.9 + 1.3 * k), L(x * 1.3, -0.5, 1.9 + 2.4 * k), L(x * 1.2, -1.5, 1.9 + 3.0 * k)
        s.add(shard(p0, p1, 0.42, 0.36, 140 + i), 0.05); s.add(shard(p1, p2, 0.38, 0.3, 143 + i), 0.05); s.add(shard(p2, p3, 0.32, 0.03, 146 + i), 0.05, 'slate')
    B.both(s)

    # ---- legs
    m = ['leg0a.L', 'leg0b.L', 'leg0c.L']; B.bone(m[0], 'root', hip); B.bone(m[1], m[0], knee); B.bone(m[2], m[1], ank)
    s = crag(0.09, m[0], 2800, 11); s.add(ell(hip, 0.95), 0, 'joint'); bonerock(s, hip, knee, 1.25, 0.85, 150); B.both(s)
    s = crag(0.09, m[1], 2800, 12); s.add(ell(knee, 0.8), 0, 'joint'); bonerock(s, knee, ank, 0.95, 0.8, 160, twin=True)
    s.add(hull([knee + q for q in [(-0.8, 0.6, 0.6), (0.8, 0.6, 0.6), (0, 1.6, 1.0), (0, -1.2, 0.9), (0, 0.2, 1.6), (-0.6, -0.5, 0.6), (0.6, -0.5, 0.6)]], 0.08), 0.1, 'slate'); B.both(s)
    s = crag(0.08, m[2], 2000, 13, 0.08); s.add(ell(ank, 0.75), 0, 'joint')
    s.add(rock(toe + (0, 0.75, -0.5), (1.3, 0.85, 1.5), 170, 14, rad=0.1), 0.1)
    for i in (-1, 0, 1): s.add(shard(toe + (i * 0.8, 0.6, 0.3), toe + (i * 1.35, 0.1, 2.6 - abs(i) * 0.5), 0.6, 0.15, 171 + i, 5, 0.8, (0, 1, 0), mid=(0.5, 0.5)), 0.1, 'slate' if i else 'stone')
    s.add(shard(toe + (0, 0.7, -1.2), toe + (0, 0.2, -2.8), 0.6, 0.1, 175), 0.1, 'slate')
    s.keep(plane((0, 0, 0), (0, -1, 0))); B.both(s)

    B.meta.update(legs=[dict(b=m, toe=toe.tolist(), ph=0.0)], arms=[dict(b=n, tip=L(0, 0, 4).tolist(), curl=R[:, 0].round(4).tolist())], glow=[1.0, 0.36, 0.14])
    return B


def bonerock(s, a, b, ra, rb, seed, twin=False):
    """A long bone of stacked, fractured stone, knotted at both ends."""
    a, b = A(a), A(b); d = b - a; R = basis(d, (0, 0, 1)); g = np.random.default_rng(seed)
    s.add(shard(a + d * 0.08, a + d * 0.92, ra, rb, seed, 7, 0.85, mid=(0.4, (ra + rb) * 0.42), twist=0.4), 0.2)
    s.add(rock(a + d * 0.14, (ra * 1.05, ra * 0.95, ra * 0.9), seed + 1, 12, R=R, rad=0.08), 0.2)
    s.add(rock(a + d * 0.88, (rb * 1.1, rb, rb * 0.8), seed + 2, 12, R=R, rad=0.08), 0.2)
    if twin: o = R[:, 0] * ra * 0.75; s.add(shard(a + d * 0.15 + o, a + d * 0.9 + o * 0.8, ra * 0.4, rb * 0.4, seed + 3, 5), 0.1, 'slate')
    for i in range(2):  # splinters sheathing the shaft
        an = g.uniform(0, 6.28); o = (R[:, 0] * math.cos(an) + R[:, 1] * math.sin(an)); t = 0.25 + 0.2 * i; r = ra + (rb - ra) * t
        s.add(shard(a + d * t + o * r * 0.5, a + d * (t + 0.4) + o * r * 0.95, r * 0.5, r * 0.12, seed + 5 + i, 5, 0.6, o), 0.1, 'slate')
