"""Hero pieces of the shared forest: the great oak, boulders, the seat rock, the log and a few landmarks."""
from wild import *


def great_oak(m, x, z):
    r = random.Random(77); m.use('oakbark', (1.05, 1.0, .95))
    face = atan2(-x, -z)  # toward the clearing
    F = V((sin(face), 0, cos(face))); Sd = V((F.z, 0, -F.x)); O = V((x, 0, z))
    # trunk: radius 1.75 where the P is carved, slimmer above
    ys = [-1, -.3, 0, .3, .6, .95, 1.3, 1.75, 2.2, 2.7, 3.2, 3.8, 4.5, 5.2, 6, 6.8, 7.5, 8.3, 9.2]
    def rad(y):
        K = [(-1, 2.3), (0, 2.05), (.6, 1.85), (1.3, 1.76), (2.2, 1.72), (3.2, 1.62), (4.5, 1.45), (6, 1.3), (7.5, 1.15), (9.2, .85)]
        return float(np.interp(y, [k[0] for k in K], [k[1] for k in K]))
    path = [O + V((0, y, 0)) - F * (max(0, y - 2.5) ** 1.5) * .06 for y in ys]
    def keep(a, y):
        da = abs((a - face + pi) % (2 * pi) - pi)
        k = min(1, max(0, (da - .3) / .5))
        return k if y < 3 else k + (1 - k) * min(1, (y - 3) / 1.5)
    bole(m, path, [rad(y) for y in ys], n=48, seed=5, furrows=16, depth=.05, roots=9, reach=.55, rootH=1.1, twist=.06, rough=.07, keep=keep,
         shade=lambda y: .7 + .3 * min(1, max(0, y) / 2.5))
    # surface roots creeping out between the buttresses, kept clear of the carved face
    for i in range(8):
        a = face + .75 + i * (2 * pi - 1.5) / 7 + r.uniform(-.12, .12); d = V((sin(a), 0, cos(a))); L = r.uniform(3.6, 5.2)
        w = V((d.z, 0, -d.x)) * r.uniform(-.7, .7)
        pts = spline([O + d * 1.3 + V((0, 1.6, 0)), O + d * 2.1 + V((0, .55, 0)), O + d * (L * .7) + w + V((0, .12, 0)), O + d * L + w * .5 + V((0, -.3, 0))], 4)
        limb(m, pts, .6, .1, n=9, rough=.18, collar=1, c0=.9, c1=.7)
        if i % 2: limb(m, crook(r, pts[7], d + w * 2 - UP * .1, 1.4, 3, .2, -.05), .2, .05, n=6, c0=.8, c1=.7)
    # the perch limb: top at y=6 under (7.5, -7.5), running on over the clearing
    perch = V((7.5, 5.56, -7.5))
    arm = spline([O + V((0, 4.6, 0)), O + F * 1.2 + V((0, 5.3, 0)), perch, perch + F * 2.5 + Sd * .8 + V((0, .5, 0)), perch + F * 5 + Sd * 2.2 + V((0, 1.6, 0)), perch + F * 7 + Sd * 3 + V((0, 3.2, 0))], 4)
    m.tube(arm, [.62 - .5 * (k / len(arm)) ** 1.2 if k > 6 else .62 - .24 * k / 8 for k in range(len(arm))], n=14, cap=False, rough=.08)
    tips = [(arm[-1], F, .1)]
    for k, sgn in ((12, -1), (16, 1), (14, 1)):
        branchwork(m, r, arm[k], F + Sd * sgn + V((0, .7, 0)), 3.5, .2, 1, tips, 3, .8, .15, .3, 6)
    # a few bare, crooked twigs off the arm, as in an old tree
    for k, sgn in ((11, 1), (18, -1)):
        branchwork(m, r, arm[k], Sd * sgn + F * .3 + UP * .1, 2.2, .1, 1, [], 2, .8, .1, .45, 4)
    for i in range(7):
        a = face + .9 + i * .75; d = V((sin(a), r.uniform(.45, 1.1), cos(a)))
        branchwork(m, r, path[14 + (i % 3) * 2], d, r.uniform(5.5, 7.5), .62, 2, tips, 3, .8, .1, .3, 10, 4)
    branchwork(m, r, path[-1] - V((0, .5, 0)), (.1, 1, 0), 6, .8, 2, tips, 4, .9, .15, .3, 10, 4)
    cr = Crown(O + V((0, 12.5, 0)), 10, 6, .55); m.use('leaf2')
    for i, (t, d, _) in enumerate(tips):
        leafmass(m, r, cr, t + V((0, .4, 0)), 2.2, 10, 'oak', 2.5, core=2 if i % 2 else 1)
    # hanging ivy on the far side
    for i in range(9):
        a = face + 1.3 + i * .42 + r.uniform(-.1, .1); d = V((sin(a), 0, cos(a))); s = V((d.z, 0, -d.x)); y = r.uniform(3.2, 5.2)
        m.card(O + d * (rad(y) + .22) - F * (max(0, y - 2.5) ** 1.5) * .06 + V((0, y, 0)), s * .9, V((0, 1.3, 0)), 'vine', nfix=d, shade=.85, shade0=.6)
    # ferns and toadstools at the foot
    for i in range(9):
        a = face + .8 + i * (2 * pi - 1.6) / 8 + r.uniform(-.15, .15); d = V((sin(a), 0, cos(a))); p = O + d * r.uniform(2.9, 3.8)
        with m.at(p.x, 0, p.z, r.uniform(0, 360)):
            if i % 3 == 0: toadstools(m, i, 8, '#c0ac94', 1.3)
            elif i % 3 == 1: fern2(m, i, 1.1, 9)
            else: dock(m, i, .7, 6)


def build(B):
    L = B.layout('forest'); m = B.mesh('main', ao=2.0)
    great_oak(m, L.OAK[0], L.OAK[1])
    r = random.Random(3)
    for i, (x, z, rad, h) in enumerate(L.BOULDERS):
        y = L.h(x, z); t = (.92 + r.random() * .16,) * 3
        stone(m, i, x, y, z, rad * 2.25, h * 1.05, rad * 2.0, r.uniform(0, 360), .1, t, tris=1400 if i % 7 == 6 else 900)
        a0 = r.uniform(0, 6.3)
        for k in range(4):
            a = a0 + k * r.uniform(.5, 1.4); s = rad * r.uniform(.35, .75); d = rad * r.uniform(1.05, 1.35)
            px, pz = x + cos(a) * d, z + sin(a) * d
            stone(m, i * 3 + k, px, L.h(px, pz), pz, s * 1.3, s * .6, s, r.uniform(0, 360), .2, t, tris=220, small=True)
    # seat rock: flat top at 0.55
    sx, sz = L.SEAT
    stone(m, 0, sx, 0, sz, 2.1, .75, 1.35, 0, .1, (1.05, 1.0, .95), top=.54)
    stone(m, 3, sx - 1.35, 0, sz - .5, 1.1, .6, .9, 30, .15, small=True)
    stone(m, 5, sx + .9, 0, sz - .95, .7, .35, .6, 80, .2, small=True, tris=200)
    lx, lz, ll, lr = L.LOG
    with m.at(lx, 0, lz):
        fallen(m, 5, ll, lr, n=18)
    with m.at(lx + .65, 0, lz + 1): toadstools(m, 3, 9, '#c8a888', 1.4)
    with m.at(lx + .7, 0, lz - 1.2): fern2(m, 7, .9, 8)
    with m.at(lx + .2, 0, lz + 2.6): dock(m, 8, .6, 6)
    with m.at(-12.4, 0, -4):
        shrub(m, 8, 1.8, 'beech', 44, 1.0, lobes=4, bark=True, stems=7)
        with m.at(-.8, 0, 1.3): shrub(m, 9, 1.25, 'shrub', 26)
        with m.at(-.5, 0, -1.4): shrub(m, 10, 1.15, 'oak', 24)
    # landmarks around the clearing, each on its own collision post
    for i, (kind, x, z, s) in enumerate(L.LANDMARKS):
        y = L.h(x, z)
        with m.at(x, y, z, i * 97):
            if kind == 'snag': snag(m, 40 + i, 10 * s, .6 * s, 4)
            elif kind == 'stump': broken_stump(m, 50 + i, .6 * s, 1.5 * s)
            elif kind == 'oldstump': oldstump(m, 0, 0, 0, 2.6 * s, 1.3 * s, i)
            elif kind == 'rock':
                stone(m, i + 3, 0, 0, 0, 2.6 * s, 1.7 * s, 2.2 * s, 0, .1)
                stone(m, i, 1.5 * s, 0, .6 * s, 1.2 * s, .6 * s, 1.0 * s, 40, .2, small=True, tris=250)
    # stepping stones and bank pebbles
    for i in range(7):
        stone(m, i, 15.6 + i * .8 + r.uniform(-.1, .1), -.1, 2 + r.uniform(-.5, .5), r.uniform(.8, 1.0), .3, .8, r.uniform(0, 360), .2, small=True, tris=120, top=.1)
    for bx, bz in L.brook:
        if abs(bz) > 38: continue
        for k in range(2):
            s = r.choice((-1, 1)); d = r.uniform(1.0, 2.8); q = r.uniform(.3, .9)
            stone(m, r.randrange(7), bx + s * d, L.h(bx + s * d, bz), bz + r.uniform(-1, 1), q, q * .45, q * .8, r.uniform(0, 360), .25, small=True, tris=80)
    # flat stones and low growth gathered round the seat and the rim of the clearing
    for i, (x, z, s) in enumerate([(-7.9, 3.6, .9), (-8.3, 4.6, .6), (-7.6, 2.7, .7), (-6.6, 2.9, .55), (-4.4, 3.3, .6), (-8.6, 5.6, .5), (-4.0, 3.9, .4)]):
        stone(m, i + 1, x, 0, z, s * 1.2, s * .32, s, r.uniform(0, 360), .25, small=True, tris=90)
    with m.at(-7.7, 0, 3.0): fern2(m, 21, .8, 8)
    with m.at(-5.2, 0, 3.0): toadstools(m, 22, 6, '#c0ac94', 1.2)
