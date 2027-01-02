"""pot-barn: inside the old barn, with the farmyard beyond the doors."""
from rural import *
import palace


def build(B):
    L = B.layout('barn'); X, Z, H, DW, DH = (L.BARN[k] for k in ('x', 'z', 'h', 'door', 'doorH')); LY, LZ = L.LOFT['y'], L.LOFT['z']
    r = random.Random(18); t = .6; rise = 4.5
    m = B.mesh('main', ao=1.6, rays=10); sh = B.mesh('shell', ao=1.6, rays=8)
    # shell: outer faces at x=±6.6, z=±8.6. East wall local x = -z.
    wins = [('e', -5.5, 3.2, 1.0, 1.3), ('e', 1.2, 3.2, 1.0, 1.3), ('e', 6.5, 3.8, .9, 1.0), ('w', -6.5, 3.6, .9, 1.1), ('s', -4.4, 1.8, .9, 1.2), ('s', 4.4, 1.8, .9, 1.2)]
    barn_shell(sh, 2 * (X + t), 2 * (Z + t), H, DW, DH, t, rise, wins, True)
    sh.use('hay', 1.0)
    G_ = [[(-X + 2 * X * i / 24, 0, Z + t - (2 * Z + t) * j / 32) for i in range(25)] for j in range(33)]
    def cc(p):
        k = noise.noise(V((p[0] * .35, 0, p[2] * .35))) * .5 + .5; k = min(1, max(0, (k - .35) * 2.5 + (1.2 if p[2] > 5 else 0) * (p[2] - 5) / 3))
        return (1 - .55 * k, 1 - .62 * k, 1 - .6 * k)
    sh.grid(G_, C=[[cc(p) for p in row] for row in G_], smooth=False)
    for s, x, y, a, b in wins:
        if s == 'e': m.rec('volumes', kind='shaft', pos=(X + .3, y + .6, -x), to=(X + .3 - 5.5, y + .6 - 4.5, -x - 3.5), radius=.6, radius2=1.1, density=.35, tag='sun')
    m.rec('volumes', kind='shaft', pos=(0, 3, Z + .5), to=(-2.5, -.5, 1), radius=1.8, radius2=2.4, density=.18, tag='sun')

    # inner timber frame
    S = sides(-X, -Z, X, Z)
    for k, f in S.items():
        with on(m, f):
            hw = f[4] / 2; m.use(*TIM); run(m, [(0, 0), (.25, 0), (.25, .35), (0, .35)], -hw, hw, H - .35)
            n = round(f[4] / 2.7)
            for i in range(n + 1):
                x = -hw + f[4] * i / n
                if k == 's' and abs(x) < 3: continue
                m.box(x, 0, .12, .3, H - .3, .24, bev=.02)
                if i < n and k != 's': m.beam((x, H - 1.6, .1), (x + 1.2, H - .3, .1), .18, .14, bev=0, up=(0, 0, 1))
            if k != 's':
                m.use(*ST); m.span(-hw, 0, 0, hw, 2.0, .08, bev=0, skip='zy'); m.use(*TIM); m.span(-hw, 2.0, 0, hw, 2.2, .3, bev=.01)
    # roof structure
    m.use(*TIM)
    for z in (-7.6, -4, 1.5, 5, 7.7):
        truss(m, 2 * X, H - .2, rise, z, .3, TIM)
        for s in (-1, 1): m.beam((s * 3.4, H - .2, z), (s * 3.4, H + rise * (1 - 3.4 / X) - .2, z), .2, .2, bev=0)
    for x, z in L.POSTS:
        m.use(*TIM); m.box(x, .5, z, .38, H - .6, .38, bev=.03)
        m.use(*ST); m.box(x, 0, z, .6, .6, .6, bev=.04, taper=.85); m.use(*TIM)
        for s in (-1, 1): m.beam((x, H - 1.5, z), (x + s * 1.2, H - .3, z), .18, .18, bev=0); m.beam((x, H - 1.5, z), (x, H - .3, z + s * 1.2), .18, .18, bev=0)
    for s in (-1, 1): m.box(s * 3.4, H - .45, 0, .3, .3, 2 * Z, bev=.02); m.box(s * 3, H + rise / 2 - .4, 0, .25, .25, 2 * Z, bev=0)
    for z in np.arange(-7.5, 8, 1.25):
        for s in (-1, 1): m.beam((s * X, H - .05, z), (0, H + rise - .35, z), .12, .16, bev=0)
    m.use('boards', '#5e4e3e')
    for s in (-1, 1): m.grid([[(s * X, H, -Z), (s * X, H, Z)], [(0, H + rise - .2, -Z), (0, H + rise - .2, Z)]], smooth=False, flip=s < 0)

    # loft
    m.use(*BD); m.span(-X, LY - .2, -Z, X, LY, LZ, bev=.02)
    m.use(*TIM); m.span(-X, LY - .5, LZ - .2, X, LY, LZ + .1, bev=.02)
    for x in range(-5, 6, 2): m.box(x, LY - .45, (LZ - Z) / 2, .2, .25, Z + LZ, bev=0)
    railing(m, (-X, LY, LZ), (1.5, LY, LZ), .9, 1.5, .05, 1, sq=True)
    with m.at(2.4, 0, LZ + .9): ladder(m, 4.3, .6, 13)
    for i, (x, hh) in enumerate(((-4.5, 1.0), (-2.2, .5), (4.3, 1.0), (0, .5))):
        with m.at(x, LY, -6.8): haystack(m, 2.2, hh, 1.8, 20 + i)
    m.use('hay'); m.blob(-3.5, LY, -5.6, 1.2, (1.4, .4, .6), 1)
    rope(m, (0, H + 2.5, -2), (0, 3.2, -2), 0, .025); m.use(*TIM); m.box(0, H + 2.5, -2, .2, .2, 4.5, bev=0)

    # stalls on the west
    m.use(*BD)
    for z in (-1.8, 3.0):
        m.box(-4.9, .2, z, 2.2, 1.3, .08, bev=.01); m.use(*TIM); m.box(-3.8, 0, z, .2, 1.8, .2); m.use(*BD)
    # contents
    for i, (x, z, sx, sy, sz) in enumerate(L.HAY):
        with m.at(x, 0, z): haystack(m, sx, sy, sz, i)
    with m.at(5.2, 0, -1.5, 90): trough(m)
    with m.at(-5.2, 0, .5): barrel(m, .45, 1.1)
    with m.at(-5.2, 0, 1.6): barrel(m, .42, 1.0)
    with m.at(-5.2, 1.1, .5): bucket(m)
    with m.at(-5.6, 0, 2.4, rz=-12): pitchfork(m)
    with m.at(5.7, 1.0, 6.2, -90, rz=8): wheel(m, .9, .1, 10)
    with m.at(0, 0, -7.5):
        m.use(*BD); m.box(0, .8, 0, 2.4, .1, .8)
        for s in (-1, 1): m.box(s * 1, 0, 0, .1, .8, .7, bev=0)
        with m.at(-.6, .9, 0): crate(m, .5, mark=False)
        with m.at(.6, .9, 0): sack(m, .6)
    for x, z in ((-3, -7.4), (3.1, -7.3), (5.4, .6)):
        with m.at(x, 0, z, r.uniform(0, 360)): sack(m, 1.1)
    with m.at(5.9, 2.0, 1.2, -90):
        m.use('leather', '#5a3a24'); m.torus(0, 0, .1, .3, .07, 12, 5, rx=90, sc=(.8, 1, 1.2)); m.use('rope'); m.torus(1.2, .2, .08, .25, .04, 12, 4, rx=90)
        m.use(*TIM); m.box(.6, .35, .05, 2.2, .15, .1)
    with m.at(-3.4, 2.6, 1.75): lantern(m, 1.0, '#ffb060', 0)
    m.light(-3.2, 2.8, 2.2, '#ffb060', 10, 10, kind='lantern', only='storm')
    m.decal('web', -5.3, 4.6, -7.7, 1.4, ry=45); m.decal('web', 5.3, 4.6, 7.7, 1.4, ry=225)
    # straw on the floor
    straw(m, 5.5, 7, 120, r, 0, .5)
    for i in range(8): m.stain('puddle', r.uniform(-2, 2), .01, r.uniform(4, 8), r.uniform(1, 2), only='storm', opacity=.8)
    barn_doors(B, 'doors', DW, DH, -105)

    # yard
    fence(m, [(-6.8, 8.4), (-20.3, 8.4), (-20.3, 34.3), (20.3, 34.3), (20.3, 8.4), (6.8, 8.4)], 1.2, 2.6, TIM)
    with m.at(12, 0, 24): haystack(m, 2.4, 1.2, 1.4, 40)
    with m.at(-13, 0, 27): haystack(m, 2.6, 1.4, 1.6, 41)
    with m.at(-14, 0, 14, 50): broadleaf(m, 77, H=12, R=.8, kind='oak', spread=1.2, leaf=1.6, per=10)
    with m.at(9, 0, 10, 20): cart(m)
    with m.at(-8.5, 0, 9.6): barrel(m)
    with m.at(-9.4, 0, 9.8): barrel(m, .35, .9)
    for i in range(3):
        with m.at(-3.6 - i * .5, 0, 9.0, rx=-10): sheaf(m)
    with m.at(16, 0, 31, 30): trough(m, 2.4, .8, .6)
    for x, z in ((-26, 40), (28, 22), (24, 44)):
        with m.at(x, 0, z): hayrick(m, 2.2, 3.8)
    for i in range(10): m.stain('hooves' if i % 2 else 'puddle', r.uniform(-10, 10), 0, r.uniform(11, 28), r.uniform(1.5, 3), opacity=.7, **({'only': 'storm'} if i % 2 == 0 else {}))

    # distant palace lights
    far = B.mesh('far', ao=0, ground=None, static=False, noshadow=True, noEdges=True)
    far.use('grass', '#3e5a2c'); far.blob(-40, -30, 330, 120, (1.6, .45, 1), 2, .1)
    palace.keep(far, -40, 18, 320, .9, True, 180)
    palace.town(far, -40, 300, 30, 110, 40, 8, 0, 360, True, 3)
