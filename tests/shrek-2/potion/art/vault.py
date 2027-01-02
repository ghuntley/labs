"""pot-vault: the round tower of potion shelves."""
from arch import *
from furn import *

OAK = ('wood', '#8a6a34'); STONE = ('wall', '#9a8c70')


def build(B):
    L = B.layout('vault'); T = L.TOWER; R, H, base, row, rows, bays, dep = T['r'], T['h'], T['base'], T['row'], T['rows'], T['bays'], T['depth']
    CR = R - dep - .18
    ang = lambda u: pi - u / CR
    P = lambda a, y, r: (sin(a) * r, y, cos(a) * r)
    m = B.mesh('main', ao=1.0, rays=8); sh = B.mesh('shell', ao=1.5, rays=8)
    r = random.Random(7)
    # floor of concentric setts
    sh.use('cobble', '#8a8070'); sh.lathe([(R + .3, 0), (R * .6, 0), (R * .3, 0), (0, 0)], n=40)
    m.use('trim', '#7a7060')
    for rr in (1.5, 3.2): m.lathe([(rr + .1, .01), (rr - .1, .01)], n=40)
    # inner wall, leaving the doorway
    gap = .27; top = base + rows * row
    def drum(mm, r_, y0, y1, a0=0, a1=360, n=48):
        mm.lathe([(r_, y1), (r_, (y0 + y1) / 2), (r_, y0)], n=n, a0=a0, a1=a1)
    g = math.degrees(gap)
    sh.use(*STONE); drum(sh, R - dep + .1, 0, base, g, 360 - g); drum(sh, R - dep + .1, top, H - 3); sh.use('planks', '#5a4424'); drum(sh, R + .05, base, top, 0, 360); sh.use(*STONE)
    sh.lathe([(2.2, H), (3.6, H - .6), (4.8, H - 1.8), (R - dep + .1, H - 3)], n=32)
    sh.use('lamp', '#fff4dc'); sh.lathe([(0, H + .3), (2.3, H + .3)], n=24)
    m.use('metal', '#3a3632')
    for i in range(8): a = i * pi / 4; m.rod(P(a, H + .2, 0), P(a, H + .2, 2.3), .05, 4); m.tube([P(a, H, 2.2), P(a, H - .7, 3.6), P(a, H - 1.9, 4.75), P(a, H - 3.1, R - dep)], .08, 4, cap=False)
    m.torus(0, H + .1, 0, 1.2, .05, 16, 4)
    m.use('trim', '#8a8070')
    for i in range(8):
        a = (i + .5) * pi / 4
        with m.at(*P(a, top + 1.2, R - dep + .05), math.degrees(a) + 180):
            O = hole(0, 0, 1.2, 2.2, 'point', 8); m.use('trim', '#8a8070'); frame(m, O, .15, .1); pane(m, O, .02, 'lattice', 'decolit')
    # ledges
    m.use(*OAK)
    m.lathe([(R + .1, base - .25), (R - dep - .05, base - .2), (R - dep - .05, base), (R + .1, base)], n=64, a0=g, a1=360 - g)
    m.lathe([(R + .1, top - .1), (R - dep - .15, top - .1), (R - dep - .2, top + .3), (R + .1, top + .4)], n=64)

    # bottle prototypes, tinted per instance
    for k in range(5):
        b = B.part(f'b{k}', ao=0, ground=None, noshadow=True); bottle(b, 0, 0, 0, .5, '#ffffff', k, 7, label=k in (1, 3))
    busy = [(q[0], q[1]) for q in L.JARS + L.STOPS] + [(L.PRIZE['row'], L.PRIZE['u'])]
    circ = 2 * pi * CR; bw = circ / bays
    def free(i, u):
        if any(q[0] == i and q[1] - .1 < u < q[2] + .1 for q in L.GAPS): return False
        if abs(u) > circ / 2 - 2.2 and base + i * row < 4.2: return False
        return True
    # uprights
    for j in range(bays):
        u = (j + .5) * bw - circ / 2; a = ang(u); y0 = base if abs(u) < circ / 2 - 2.2 else base + 3 * row
        m.use(*OAK)
        if abs(u - L.PRIZE['u']) < .8:  # leave the prize cabinet clear
            cy = base + L.PRIZE['row'] * row
            m.box(*P(a, y0, R - dep / 2), .16, cy - .1 - y0, dep + .1, ry=math.degrees(a), bev=.02)
            m.box(*P(a, cy + row - .1, R - dep / 2), .16, top - cy - row + .1, dep + .1, ry=math.degrees(a), bev=.02)
            continue
        m.box(*P(a, y0, R - dep / 2), .16, top - y0, dep + .1, ry=math.degrees(a), bev=.02)
    # shelves in short runs
    step = .5; n = int(circ / step)
    for i in range(rows):
        y = base + i * row; seg = []
        def flush():
            if len(seg) < 2: return
            a0, a1 = math.degrees(ang(seg[-1])), math.degrees(ang(seg[0]))
            m.use(*OAK); m.lathe([(R + .1, y - .1), (R - dep, y - .1), (R - dep, y), (R + .1, y)], n=max(1, len(seg) // 2), a0=a0, a1=a1, sharp=30)
        for k in range(n + 1):
            u = -circ / 2 + circ * k / n
            if free(i, u): seg.append(u)
            else: flush(); seg = []
        flush()
        u = -circ / 2 + .2
        while u < circ / 2 - .2:
            near = any(q[0] == i and abs(q[1] - u) < (1.2 if q[0] == L.PRIZE['row'] else .85) for q in busy)
            climb = abs(u) < L.SPAN + 1
            if free(i, u) and free(i, u + .3) and free(i, u - .3) and not near:
                if climb or i < 8:
                    a = ang(u); x, _, z = P(a, 0, R - .22 - r.uniform(0, .15))
                    m.put(f'b{r.randrange(5)}', x, y, z, math.degrees(a) + 180 + r.uniform(-20, 20), round(r.uniform(.7, 1.4), 2), c=r.choice(POTC), tint=['potion'])
                    u += r.uniform(.2, .32) if climb else r.uniform(.3, .5)
                    continue
                elif free(i, u + 2.4):
                    a = ang(u + 1.2)
                    with m.at(*P(a, y, R - .2), math.degrees(a) + 180): m.decal(r.choice(('pots0', 'pots1')), 0, .38, 0, 2.6, .76, mat='decolit', tint=.45)
                    u += 2.7; continue
            u += .25
    # prize cabinet
    pu, py = L.PRIZE['u'], base + L.PRIZE['row'] * row; a = ang(pu)
    with m.at(*P(a, py, CR + .2), math.degrees(a) + 180):
        m.use('gold')
        for s in (-1, 1): m.box(s * .58, 0, -.3, .06, .82, .7, bev=.01)
        m.box(0, .8, -.3, 1.22, .05, .7, bev=.01); m.box(0, 0, -.62, 1.1, .8, .03, bev=0)
        m.use('velvet', '#2a3a7a'); m.box(0, 0, -.6, 1.05, .78, .02, bev=0); m.cyl(0, 0, -.25, .2, .03, 12)
    m.light(*P(a, py + .4, CR - .3), '#4090ff', 6, 6, kind='magic')
    # broken ends at gaps
    m.use(*OAK)
    for i, u0, u1 in L.GAPS:
        for u, s in ((u0, 1), (u1, -1)):
            a = ang(u)
            with m.at(*P(a, base + i * row, R - dep / 2), math.degrees(a) + 180):
                m.box(0, -.3, 0, .1, .3, dep, bev=0)

    # doorway
    D = hole(0, 0, 3, 3.6, 'seg')
    with m.at(0, 0, 5.25, 180):
        m.use(*STONE); wall(m, 4.4, 4.3, 1.5, [D]); m.use('trim', '#8a8070'); frame(m, D, .3, .12, open_bottom=True, steps=2)
    doors(B, 'door', 3, 3.6, True, -100, kind='seg', style='plank', t=.14, mat=('planks', '#6a4a2a'))
    gt = B.prop('gate', ao=0); gt.use('metal', '#4a4440')
    for i in range(11): gt.box(-1.5 + i * .3, .2, 0, .07, 3.4, .07, bev=0); gt.lathe([(0, 0), (.05, .22)], -1.5 + i * .3, 0, 0, 4)
    for j in range(7): gt.box(0, .4 + j * .5, 0, 3.1, .08, .1, bev=0)
    # corridor
    C = sides(-1.8, 6.7, 1.8, 20)
    sh.use('flag'); floor(sh, -1.9, 5, 1.9, 20.5)
    for k in 'we':
        with on(sh, C[k]): sh.use('rubble', '#8a8478'); wall(sh, 14, 3.2, .4)
    sh.use('rubble', '#7a746a'); A = vault(sh, -1.8, 1.8, 6.7, 20.2, 3.0, 1.2, 10, 3)
    sh.use('lamp', '#fff0d0'); sh.box(0, 0, 20.2, 4, 4.5, .1, bev=0)
    m.use('trim', '#8a8070')
    for z in (8, 11.5, 15, 18.5):
        m.sweep([(-.2, -.2), (.2, -.2), (.2, .05), (-.2, .05)], [(x, y, z) for x, y in A], up=(0, 0, 1))
        for s in (-1, 1): m.box(s * 1.75, 0, z, .25, 3, .4)
    for z in (9.7, 16.7):
        with m.at(1.8, 1.8, z, -90): torch(m, 8)
    m.light(0, 2.5, 18, '#fff0d0', 20, 14, kind='window')

    # light from the oculus
    m.rec('volumes', kind='shaft', pos=(2.5, H, 1.6), to=(-.6, -2, -.4), radius=2.0, radius2=3.2, density=.35, tag='sun')
    m.light(0, 9, 0, '#ffe8c0', 60, 26, kind='window', haze=.3, tag='fill')
    m.light(0, 3, 1, '#ffd8a0', 14, 12, kind='lamp', flicker=0, haze=0)
    for i in range(6): m.stain('stain' if i % 2 else 'cracks', r.uniform(-3, 3), 0, r.uniform(-3, 3), r.uniform(1.5, 3), opacity=.6)
