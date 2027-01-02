"""Hero pieces of the shared forest: the great oak, boulders, the seat rock and the log."""
from flora import *


def great_oak(m, x, z):
    r = random.Random(77); m.use('bark', '#5e4c3c')
    face = atan2(-x, -z)  # toward the clearing
    F = V((sin(face), 0, cos(face))); Sd = V((F.z, 0, -F.x)); O = V((x, 0, z))
    # trunk: radius 1.75 where the P is carved, slimmer above
    ys = [-1, 0, .6, 1.3, 2.2, 3.2, 4.5, 6, 7.5, 9]
    rad = [2.3, 2.05, 1.85, 1.76, 1.72, 1.62, 1.45, 1.3, 1.15, .9]
    path = [O + V((0, y, 0)) - F * (max(0, y - 2.5) ** 1.5) * .06 for y in ys]
    trunk(m, path, rad, n=28, flare=.0, rough=.035, seed=5, twist=.03)
    # buttress roots, kept clear of the carved face
    for i in range(9):
        a = face + .55 + i * (2 * pi - 1.1) / 8 + r.uniform(-.1, .1); d = V((sin(a), 0, cos(a))); L = r.uniform(3.2, 5)
        pts = spline([O + d * 1.2 + V((0, 2.2, 0)), O + d * 1.9 + V((0, .7, 0)), O + d * (L * .7) + V((r.uniform(-.4, .4), .15, r.uniform(-.4, .4))), O + d * L + V((0, -.25, 0))], 4)
        m.tube(pts, [.75 * (1 - k / len(pts)) ** .8 + .08 for k in range(len(pts))], n=8, cap=False, rough=.15)
    # the perch limb: top at y=6 under (7.5, -7.5), running on over the clearing
    perch = V((7.5, 5.56, -7.5))
    limb = spline([O + V((0, 4.6, 0)), O + F * 1.2 + V((0, 5.3, 0)), perch, perch + F * 2.5 + Sd * .8 + V((0, .5, 0)), perch + F * 5 + Sd * 2.2 + V((0, 1.6, 0)), perch + F * 7 + Sd * 3 + V((0, 3.2, 0))], 4)
    m.tube(limb, [.62 - .5 * (k / len(limb)) ** 1.2 if k > 6 else .62 - .24 * k / 8 for k in range(len(limb))], n=10, cap=False, rough=.08)
    tips = [limb[-1]]
    for k, sgn in ((12, -1), (16, 1), (14, 1)):
        grow(m, r, limb[k], F + Sd * sgn + V((0, .6, 0)), 3.5, .2, 1, tips, .8, 3, .3, 6)
    for i in range(7):
        a = face + .9 + i * .75; d = V((sin(a), r.uniform(.5, 1.2), cos(a)))
        grow(m, r, path[7 + i % 3], d, r.uniform(5, 7), .65, 2, tips, .8, 3, .2, 8)
    grow(m, r, path[-1] - V((0, .5, 0)), (.1, 1, 0), 6, .8, 2, tips, .9, 4, .3, 8)
    c = O + V((0, 12, 0)); m.use('leaf')
    for t in tips: clump(m, t + V((0, .5, 0)), 2.6, 12, 1.8, 'oak', c, r, .6, .5)
    # hanging ivy on the far side
    for i in range(10):
        a = face + r.uniform(1.2, 5); d = V((sin(a), 0, cos(a))); s = V((d.z, 0, -d.x))
        m.card(O + d * 1.75 + V((0, r.uniform(2.5, 4.5), 0)), s * .9, V((0, 1.2, 0)), 'ivy', nfix=d, shade=.8)


def build(B):
    L = B.layout('forest'); m = B.mesh('main', ao=2.0)
    great_oak(m, L.OAK[0], L.OAK[1])
    r = random.Random(3)
    for i, (x, z, rad, h) in enumerate(L.BOULDERS):
        y = L.h(x, z); m.use('rock', (.95 + r.random() * .15,) * 3)
        m.rock(x, y + h * .3, z, rad * 1.05, (1.1, h / rad * .95, 1.0), sub=3, seed=i * 3.7 + 1, ry=r.uniform(0, 360), flat=-h * .5, amp=.22, cuts=4)
        for k in range(3):
            a = r.uniform(0, 6.3); s = rad * r.uniform(.2, .4)
            m.rock(x + cos(a) * rad * 1.15, y + s * .2, z + sin(a) * rad * 1.15, s, (1.2, .8, 1), sub=2, seed=i * 10 + k)
    # seat rock: flat top at 0.55
    sx, sz = L.SEAT; m.use('rock')
    m.rock(sx, .2, sz, 1.0, (1.05, .6, .68), sub=3, seed=9, top=.36, amp=.12, cuts=3)
    m.rock(sx - 1.3, .1, sz - .5, .5, (1.2, .8, 1), sub=2, seed=4)
    lx, lz, ll, lr = L.LOG
    with m.at(lx, 0, lz): log(m, 5, ll, lr, n=14)
    with m.at(lx + .6, 0, lz + 1): mushrooms(m, 3, 6, '#c89a60', 1.6)
    with m.at(-12.4, 0, -4):
        bush(m, 8, 1.7, 'beech', 30, 1.0)
        with m.at(-.8, 0, 1.3): bush(m, 9, 1.2, 'small', 18)
        with m.at(-.5, 0, -1.4): bush(m, 10, 1.1, 'oak', 16)
    # stepping stones and bank pebbles
    m.use('rock', .9)
    brook = {round(z): x for x, z in L.brook}
    for i in range(7):
        m.rock(15.6 + i * .8 + r.uniform(-.1, .1), -.02, 2 + r.uniform(-.5, .5), r.uniform(.35, .5), (1.2, .5, 1), sub=2, top=.12, seed=i)
    for bx, bz in L.brook:
        if abs(bz) > 38: continue
        for k in range(1):
            s = r.choice((-1, 1)); d = r.uniform(1.2, 2.8); q = r.uniform(.12, .45)
            m.rock(bx + s * d, L.h(bx + s * d, bz) - .02, bz + r.uniform(-1, 1), q, (1.3, .7, 1), sub=1, seed=r.random() * 99)
