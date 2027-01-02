"""A caged, floodlit five-a-side pitch behind the tenements."""
from _north import *

HX, HZ, GW, GB = 10, 16, 2.1, 1.95
ADS = [('031 554 0192', '031 554 7731'), ('LEITH PLUMBING', '24 HR CALL OUT'), ('WAVERLEY TAXIS', '031 229 6000'), ('DOCKERS CHIPPY', 'OPEN TILL LATE'), ('031 553 4410', 'SCRAP CARS WANTED'), ('KIRKGATE MOTORS', 'MOT WHILE U WAIT')]


def hoard(s, a, b, h=1.2, cage=4.5, ads=True, k=0):
    """Rebound boards with wire above, from a to b, lettered on the side to the left when looking along them."""
    L = math.hypot(b[0] - a[0], b[1] - a[1]); ang = math.atan2(-(b[1] - a[1]), b[0] - a[0])
    with s.at(a[0], 0, a[1], ry=ang):
        n = max(1, round(L / 4)); w = L / n
        for i in range(n):
            s.m('paint', '#1c3a30' if (i + k) % 3 else '#1a2a44'); s.box(i * w + .01, 0, -.08, (i + 1) * w - .01, h, 0, skip='d', bev=-1)
            if ads:
                t1, t2 = ADS[(i + k) % len(ADS)]; s.m('matte', '#d8a820')
                th = min(.3, (w - .5) / (max(len(t1), len(t2)) * .95))
                letters(s, t1, (i + .5) * w, h * .56, th, .008, th * .17); letters(s, t2, (i + .5) * w, h * .56 - th * 1.5, th, .008, th * .17)
        s.m('metal', '#7a8084')
        for i in range(n + 1): s.cyl(i * w, 0, -.12, .05, cage, 6, caps=False)
        s.rod((0, cage, -.12), (L, cage, -.12), .03, 4, caps=False); s.rod((0, h, -.1), (L, h, -.1), .03, 4, caps=False)
        if cage > h + .5:
            s.m('matte', '#3a4a44'); net(s, (0, h, -.12), (L, 0, 0), (0, cage - h, 0), int(L / .4), int((cage - h) / .4), .012)
        s.solid(0, -.2, L, 0, 1.2)


def goal(s, z, sg):
    with s.at(0, 0, z, ry=0 if sg > 0 else PI):  # net extends toward local +Z
        s.m('paint', '#d8dcd8')
        for x in (-GW, GW): s.cyl(x, 0, 0, .05, GB, 8); s.post(x, 0, .08, 2)
        s.rod((-GW, GB, 0), (GW, GB, 0), .05, 8)
        s.m('metal', '#8a9090')
        for x in (-GW, GW): s.rod((x, GB, 0), (x, GB, .7), .02, 4); s.rod((x, GB, .7), (x, 0, 1.3), .02, 4); s.rod((x, .02, 0), (x, .02, 1.3), .02, 4)
        s.rod((-GW, .02, 1.3), (GW, .02, 1.3), .02, 4)
        s.m('matte', '#3a9a8a'); sag = lambda a, b: .06 * math.sin(a * PI) * math.sin(b * PI)
        net(s, (-GW, GB, 0), (2 * GW, 0, 0), (0, 0, .7), 28, 5, .012)
        net(s, (-GW, GB, .7), (2 * GW, 0, 0), (0, -GB, .6), 28, 14, .012, sag)
        for x in (-GW, GW):
            net(s, (x, 0, 0), (0, 0, .7), (0, GB, 0), 5, 13, .012)
            for i in range(1, 12):
                y = GB * i / 12; d = 1.3 - .6 * y / GB; strip(s, (x, y, .7), (x, y, d), .012)
        s.solid(-GW, 1.0, GW, 1.3, 1.2)


def flood(s, x, z):
    ry = face_to(x, z, 0, z * .4)
    with s.at(x, 0, z, ry=ry):
        s.m('metal', '#6a7074'); s.cyl(0, 0, 0, .16, 11, 8, .09); s.post(0, 0, .2)
        s.box(-1.1, 10.8, -.05, 1.1, 10.9, .05, bev=-1)
        for i in (-.7, 0, .7):
            with s.at(i, 11.1, .1, rx=.6):
                s.m('metal', '#44484c'); s.box(-.3, -.22, -.2, .3, .22, .1, bev=-1); s.m('glow', '#fff0d8'); flat(s, -.26, -.18, .26, .18, .105)
        s.effect('glow', 0, 11, .5, s=7, i=.9, c='#fff0d8')
        s.effect('shaft', 0, 10.8, .6, d=[round(-x * .07, 2), -1, round(-z * .03, 2)], len=13, w=3.5, i=.06, c='#fff0d8')
    s.light(x * .7, 9, z * .8, '#fff0d8', 2.5, 26)


def build():
    s = land('pitch', 160, (-14, -21, 15, 21), ('asphalt', 'astroturf', 'concretefloor', 'grass'), 71, 65, 'summer', grass=0, hills=10, gtint=[.45, .45, .45])
    s.shape(lambda x, z: 0 * x)
    # worn, sand-dressed turf
    u, v = np.meshgrid(np.linspace(-HX - .3, HX + .3, 23), np.linspace(-HZ - 1.6, HZ + 1.6, 37))
    wear = np.exp(-((u / 4) ** 2 + ((abs(v) - 14) / 3) ** 2)) + .6 * np.exp(-((u / 4) ** 2 + (v / 4) ** 2)) + .5 * fbm(u, v, .25, 3, 2)
    s.m('astroturf', (.62, .55, .5)); base = s.tint.copy(); sandy = np.array([1.5, .75, .6])
    k = np.clip(wear - .15, 0, 1)[..., None] * .7
    s.sheet(np.stack([u, np.full_like(u, .02), v], -1), (0, 1, 0), np.stack([u, v], -1) / 2, base * (1 - k) + sandy * k)
    y = .028; c = '#c8c8b8'
    for x in (-HX, HX): marking(s, x - .05, -HZ, x + .05, HZ, c, y)
    for z in (-HZ, 0, HZ): marking(s, -HX, z - .05, HX, z + .05, c, y)
    s.m('matte', c)
    def arcline(cx, cz, r, a0, a1, n=24):
        for i in range(n):
            p, q = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
            s.face([(cx + (r - .05) * math.cos(p), y, cz + (r - .05) * math.sin(p)), (cx + (r + .05) * math.cos(p), y, cz + (r + .05) * math.sin(p)), (cx + (r + .05) * math.cos(q), y, cz + (r + .05) * math.sin(q)), (cx + (r - .05) * math.cos(q), y, cz + (r - .05) * math.sin(q))], (0, 1, 0))
    arcline(0, 0, 3, 0, 2 * PI, 32); arcline(0, -HZ, 5, 0, PI); arcline(0, HZ, 5, PI, 2 * PI)
    for z in (-10, 10): marking(s, -.1, z - .1, .1, z + .1, c, y)

    # boards: the frame's +Z faces the pitch
    X, Z = HX + .25, HZ + 1.6
    hoard(s, (-X, Z), (-X, -Z), k=0)                 # west, faces +X
    hoard(s, (-X, -Z), (X, -Z), k=2)                 # north, faces +Z
    hoard(s, (X, Z), (-X, Z), cage=1.2, k=4)         # south: kept low for the high camera
    hoard(s, (X, -Z), (X, -5), 1.0, 4.5, k=1)        # east, faces -X
    hoard(s, (X, -5), (X, 5), .9, .9, False)         # low rail where the spectators stand
    hoard(s, (X, 6.6), (X, Z), 1.0, 4.5, k=3)
    goal(s, HZ, 1); goal(s, -HZ, -1)
    for x in (-12.5, 12.5):
        for z in (-12, 12): flood(s, x if not (x > 0) else 14, z)
    # spectators' side
    s.m('concretefloor', .5); ground(s, X, -8, 15, 9, .015)
    with s.at(14.3, 0, 0, ry=W_):
        s.m('planks', '#6a5040'); s.cbox(0, .42, 0, 3, .05, .4); s.m('metal', '#333333')
        for x in (-1.3, 1.3): s.cbox(x, 0, 0, .06, .42, .4, bev=-1)
    s.prop('g_bag', 13.6, 0, 5.5, .4, solid=False); s.prop('holdall', 13.8, 0, -5, 1.2, solid=False)
    heap(s, 11.2, 0, 7.5, .7, .25, .6, ('#2a3a5a', '#5a2a2a', '#3a3a3a'), 2)
    for i in range(4): fizzy(s, 10.8 + i * .15, 0, -6 - (i % 2) * .2, '#d87a10', .22, .035)
    # changing hut
    with s.at(24, 0, 4, ry=W_):
        s.m('breezeblock', '#6a665e'); s.box(-6, 0, -4, 6, 3, 0, skip='d'); s.m('concrete', '#555555'); s.box(-6.3, 3, -4.3, 6.3, 3.25, .4, bev=-1)
        for x in (-3, 0, 3): s.m('paint', '#2a4a6a'); flat(s, x - .45, 0, x + .45, 2.1, .02)
        s.m('lamp', '#ffe0b0'); flat(s, 4.2, 1.6, 5.4, 2.3, .02); s.m('glow', '#c8a070'); s.cbox(0, 2.4, .1, .3, .15, .15)
        sign(s, 'PILRIG PLAYING FIELDS', 0, 2.75, .03, 0, 4, .4, '#1c3a30', '#e8d8a8')
        s.light(0, 2.4, 1, '#ffc080', 1, 8)
    # the backs of tenements all round
    r = s.rng
    for (x, z, ry, n) in ((-40, -34, 0, 5), (40, 44, PI, 5), (-32, 30, E, 4), (40, -30, W_, 4)):
        with s.at(x, 0, z, ry=ry):
            o = 0
            for i in range(n):
                L = r.uniform(13, 18)
                with s.at(o, 0, r.uniform(-2, 2)): tenement(s, L, r.choice([4, 4, 5]), 10, (r.choice(['tenement', 'sootstone', 'sandstone']), (.3, .29, .28)), lit=.06, cheap=True)
                o += L
    for i in range(14):
        a = i / 14 * 2 * PI; farblock(s, math.cos(a) * 75, math.sin(a) * 75, 20, 12, r.uniform(12, 30), '#2a2826', ry=-a, lit=.04)
    s.m('tenement', (.7, .7, .7)); s.box(-22, 0, -26, 22, 2.4, -25.6, skip='d'); s.box(-22, 0, -26, -21.6, 2.4, 30, skip='d')
    for x, z in ((-18, -22), (16, -23), (-18, 10), (20, 18)): s.tree('sycamore', x, z, .8)
    for i, (x, z) in enumerate(((-20, -24), (18, -24.5), (-26, 20))): lamppost(s, x, z, face_to(x, z, 0, 0), 6, False)
    s.prop('van2_s', 22, 0, -14, .2); s.prop('car3_s', -17, 0, 24, 1.4)
    A(s, 'gate', 11.2, 5.8, ry=W_); A(s, 'huddle', 0, 8, ry=N); A(s, 'photo', 0, -14.5, ry=0); A(s, 'wall', 0, 9, ry=N); A(s, 'kick', 0, 1, ry=0)
    return planned(s)
