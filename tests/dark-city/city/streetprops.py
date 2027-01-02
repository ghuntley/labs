"""Street furniture. Origin on the ground at centre, front toward +Z."""
import math, random
from bl import *
import bl

W1 = 0xffffff
IRON = ('paint', W1)          # painted cast iron, tinted per instance
BARE = ('iron', 0x2a2a2a)
WARM = 0xffc890


def fluted(m, r0, r1, y0, y1, n=12, depth=.12, at=(0, 0)):
    """A fluted column."""
    if not hi(): return m.cyl((at[0], y0, at[1]), r0, y1 - y0, 10, r2=r1)
    k = n * 2
    ring = lambda r, y: [(at[0] + math.sin(2 * PI * i / k) * r * (1 - depth * (i % 2)), y, at[1] + math.cos(2 * PI * i / k) * r * (1 - depth * (i % 2))) for i in range(k)]
    m.skin([ring(r0, y0), ring(r1, y1)], close=True, out=(at[0], (y0 + y1) / 2, at[1]), smooth=30)


def post_base(m, h=1.0, r=.2):
    m.lathe([(r * 1.25, 0), (r * 1.25, .08), (r * 1.1, .12), (r, .2), (r * .95, h * .55), (r * 1.05, h * .6), (r * 1.05, h * .66), (r * .8, h * .72), (r * .6, h * .9), (r * .55, h), (0, h)] if hi()
            else [(r * 1.2, 0), (r, h * .6), (r * .55, h)], 16 if hi() else 10, smooth=40)


def scroll(m, c, r, a0, turns, plane='zy', t=.015, n=14):
    pts = []
    for i in range(n + 1):
        u = i / n; a = a0 + u * turns * 2 * PI; rr = r * (1 - .75 * u)
        p, q = math.cos(a) * rr, math.sin(a) * rr
        pts.append((c[0], c[1] + q, c[2] + p) if plane == 'zy' else (c[0] + p, c[1] + q, c[2]))
    m.tube(pts, t, 4)


def globe(m, at, r=.2, h=.5, col=WARM, hang=True):
    """Acorn lantern. `at` is its centre."""
    x, y, z = at
    m.mat('lamp', col, '')
    m.lathe([(0, -h / 2), (r * .45, -h * .42), (r * .85, -h * .15), (r, h * .12), (r * .9, h * .32), (r * .6, h / 2)] if hi() else [(r * .3, -h / 2), (r, 0), (r * .6, h / 2)], 14 if hi() else 10, at, smooth=80)
    m.mat(*IRON)
    m.lathe([(r * .6, h / 2 - .02), (r * 1.25, h / 2), (r * 1.2, h / 2 + .04), (r * .6, h / 2 + .14), (r * .25, h / 2 + .2), (0, h / 2 + .22)] if hi() else [(r * 1.2, h / 2), (0, h / 2 + .2)], 14 if hi() else 10, at)
    if hi(): m.lathe([(0, -h / 2 - .08), (.03, -h / 2 - .03), (.05, -h / 2 + .01)], 8, at)


# ------------------------------------------------------------------ lamps
def lamp(name='lamp'):
    """Bishop's crook standard; the lantern hangs out over the road."""
    m = Model(name); m.mat(*IRON)
    post_base(m, 1.1, .19)
    fluted(m, .1, .07, 1.05, 3.9)
    m.lathe([(.07, 0), (.11, .04), (.11, .1), (.07, .14), (.09, .2), (.06, .26)], 12, (0, 3.85, 0))
    if hi(): m.hoop((0, 2.4, 0), .09, .02, 12, m=4)
    reach = .75
    arc = [(0, 4.05, 0)] + [(0, 4.75 + math.sin(a) * reach / 2, reach / 2 - math.cos(a) * reach / 2) for a in lin(0, PI * 1.05, 10 if hi() else 4)]
    m.tube(arc, lambda t: .06 - .025 * t, 8)
    if hi():
        scroll(m, (0, 4.72, .36), .26, PI, 1.3, t=.016)
        m.rod((0, 3.6, -.3), (0, 3.6, .3), .02); m.ball((0, 3.6, .3), .035, 6); m.ball((0, 3.6, -.3), .035, 6)
    globe(m, (0, 4.35, reach), .19, .46)
    m.meta.update(light=dict(pos=[0, 4.3, reach], color=0xffb870, intensity=60, range=20), size=[.5, 5.1, 1.2])
    return m


def lamp2(name='lamp2'):
    """Upright standard carrying a single globe."""
    m = Model(name); m.mat(*IRON)
    post_base(m, 1.2, .2)
    fluted(m, .1, .065, 1.15, 3.9)
    m.lathe([(.065, 0), (.12, .05), (.12, .1), (.08, .14), (.1, .3), (.16, .38), (.16, .42)], 12, (0, 3.85, 0))
    if hi():
        m.rod((-.35, 3.5, 0), (.35, 3.5, 0), .02); m.ball((.35, 3.5, 0), .04, 6); m.ball((-.35, 3.5, 0), .04, 6)
        for i in range(4):
            a = i * PI / 2; m.tube([(math.sin(a) * r, y, math.cos(a) * r) for r, y in ((.15, 4.25), (.24, 4.4), (.25, 4.6), (.2, 4.8))], .012, 4)
    m.mat('lamp', WARM, '')
    m.lathe([(.13, 0), (.22, .15), (.23, .35), (.17, .55), (.1, .6)] if hi() else [(.13, 0), (.23, .3), (.12, .6)], 14 if hi() else 10, (0, 4.25, 0), smooth=80)
    m.mat(*IRON); m.lathe([(.2, 0), (.22, .03), (.1, .12), (.03, .2), (.04, .26), (0, .36)], 12, (0, 4.83, 0))
    m.meta.update(light=dict(pos=[0, 4.55, 0], color=0xffb870, intensity=60, range=20), size=[.5, 5.2, .5])
    return m


def lamp3(name='lamp3'):
    """Twin-armed boulevard standard."""
    m = Model(name); m.mat(*IRON)
    post_base(m, 1.3, .22); fluted(m, .11, .075, 1.25, 4.3)
    m.lathe([(.075, 0), (.14, .06), (.14, .14), (.08, .2), (.1, .4), (.03, .6), (0, .8)], 12, (0, 4.25, 0))
    m.both()
    m.tube(spline([(.05, 4.0, 0), (.4, 4.0, 0), (.65, 4.15, 0), (.7, 4.4, 0)], 4 if hi() else 1), .035, 6)
    if hi(): scroll(m, (.35, 3.82, 0), .16, PI / 2, -1.2, 'xy')
    m.lathe([(.04, 0), (.12, .1), (.13, .14)], 10, (.7, 4.36, 0))
    m.mat('lamp', WARM, ''); m.ball((.7, 4.68, 0), .21, 14 if hi() else 10, (1, 1.1, 1))
    m.mat(*IRON); m.both(False)
    m.meta.update(light=dict(pos=[0, 4.7, 0], color=0xffb870, intensity=70, range=22), size=[1.8, 5.0, .5])
    return m


# ------------------------------------------------------------------ kerbside
def hydrant(name='hydrant'):
    m = Model(name); m.mat(*IRON)
    m.lathe([(.17, 0), (.17, .04), (.13, .06), (.12, .12), (.115, .5), (.15, .52), (.15, .56), (.12, .58), (.11, .64), (.06, .71), (0, .73)] if hi() else [(.15, 0), (.12, .1), (.12, .55), (.05, .72), (0, .72)], 16)
    m.mat('paint2', W1); m.lathe([(.125, .575), (.112, .64), (.062, .712), (0, .735)], 16); m.cyl((0, .72, 0), .03, .06, 5)
    for ax, r, d in (('z', .07, .2), ('x', .05, .19), ('-x', .05, .19)):
        m.mat(*IRON); m.cyl((0, .4, 0), r, d, 12, axis=ax)
        v = {'z': (0, 0, 1), 'x': (1, 0, 0), '-x': (-1, 0, 0)}[ax]; at = lambda k: (v[0] * k, .4, v[2] * k)
        m.mat('paint2', W1); m.cyl(at(d - .02), r * 1.15, .05, 12, axis=ax); m.cyl(at(d + .03), .02, .03, 5, axis=ax)
        if hi(): m.mat(*BARE); m.tube(spline([at(d), (v[0] * .17, .28, v[2] * .17), (v[0] * .12, .3, v[2] * .12)], 3), .006, 3)
    if hi():
        m.mat(*BARE)
        for i in range(6): a = i * PI / 3; m.cyl((math.sin(a) * .15, .04, math.cos(a) * .15), .012, .02, 6)
    m.meta.update(size=[.45, .78, .45]); return m


def mailbox(name='mailbox'):
    m = Model(name); m.mat(*IRON)
    w, d = .52, .5
    prof = [(-d / 2, .3), (d / 2, .3), (d / 2, 1.0)] + [(math.cos(a) * d / 2, 1.0 + math.sin(a) * .25) for a in lin(0, PI, 10 if hi() else 4)][1:]
    m.prism(prof, -w / 2, w / 2, 'zy', bevel=.015)
    m.both(); m.box((w / 2 - .03, .15, d / 2 - .04), (.05, .3, .05)); m.box((w / 2 - .03, .15, -d / 2 + .04), (.05, .3, .05)); m.both(False)
    # hopper
    m.mat('paint', 0xc8c8c8); m.prism([(math.cos(a) * .268, 1.0 + math.sin(a) * .268) for a in lin(.1, 1.25, 6)] + [(.1, 1.0)], -w / 2 + .05, w / 2 - .05, 'zy')
    m.mat('dark', 0x080808); m.box((0, 1.0 + math.sin(.95) * .268, math.cos(.95) * .268), (.36, .07, .012), rx=-.95 + 0)
    m.mat(*CH); m.box((0, 1.0 + math.sin(.6) * .29, math.cos(.6) * .29), (.3, .025, .03), rx=-.6)
    m.mat('paint', 0xd8d8d8); m.box((0, .62, d / 2 + .005), (.4, .5, .015), bevel=.005)
    m.mat('enamel', 0xd8d4c8); m.box((0, .78, d / 2 + .014), (.2, .12, .005))
    m.label('MAIL', (0, .55, d / 2 + .016), .32, .09, 0, color=0xe8e8e0, font='sans')
    m.meta.update(size=[.55, 1.27, .55]); return m


CH = ('chrome', 0xb8b8b8)


def trash(name='trash'):
    m = Model(name); m.mat(*IRON)
    r0, r1, h = .22, .29, .85
    if hi():
        for i in range(18):
            m.push(T(0, 0, 0, ry=i * 2 * PI / 18)); m.box((0, (h + .05) / 2, (r0 + r1) / 2), (.06, h - .05, .012), rx=math.atan2(r1 - r0, h)); m.pop()
        for y in (.08, .45, h): m.hoop((0, y, 0), mix(r0, r1, y / h) + .005, .015, 18, m=4)
        m.mat('steel', 0x55554f); m.lathe([(0, .04), (r0 - .02, .04), (r1 - .02, h - .05), (r1 - .03, h - .05), (r0 - .03, .06), (0, .06)], 16)
        rnd = random.Random(3)
        for i in range(7):
            m.mat('news' if i % 2 else 'paper', rnd.choice([0xb8b0a0, 0x9a9080, 0x8a6a50]))
            m.ball((rnd.uniform(-.14, .14), h - .1 + rnd.uniform(0, .1), rnd.uniform(-.14, .14)), rnd.uniform(.06, .1), 6, (1, .7, 1.1))
    else:
        m.lathe([(r0, 0), (r1, h), (0, h - .1)], 12)
    m.meta.update(size=[.6, .9, .6]); return m


def ashcan(name='ashcan'):
    m = Model(name); m.mat('steel', 0x7a7a76)
    if hi():
        k = 40; ring = lambda r, y, d: [(math.sin(2 * PI * i / k) * (r - d * (i % 2)), y, math.cos(2 * PI * i / k) * (r - d * (i % 2))) for i in range(k)]
        m.skin([ring(.23, 0, 0), ring(.235, .1, 0), ring(.24, .14, .012), ring(.27, .66, .012), ring(.275, .7, 0), ring(.28, .76, 0)], close=True, out=(0, .4, 0), smooth=20)
        m.hoop((0, .76, 0), .28, .012, 20, m=4)
        m.both(); m.tube([(.27, .62, -.06), (.32, .6, -.04), (.32, .6, .04), (.27, .62, .06)], .01, 4); m.both(False)
    else: m.cyl((0, 0, 0), .23, .76, 12, r2=.28)
    m.push(T(.02, .77, 0, rz=.06))
    m.lathe([(.3, -.02), (.3, .02), (.2, .06), (.08, .08), (0, .08)], 18)
    if hi(): m.tube([(-.06, .08, 0), (-.05, .12, 0), (.05, .12, 0), (.06, .08, 0)], .01, 4)
    m.pop()
    m.meta.update(size=[.6, .88, .6]); return m


def bench(name='bench'):
    m = Model(name); L = 1.8
    WOOD = ('wood', 0x5a3a24)
    seat = [(.26, .40), (.22, .44), (.1, .45), (-.05, .44), (-.16, .43), (-.22, .47)]
    back = [(-.245, .55), (-.275, .65), (-.305, .75), (-.335, .85)]
    m.mat(*WOOD)
    if hi():
        pts = seat + back
        for i, (z, y) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            ang = math.atan2(b[1] - a[1], -(b[0] - a[0]))
            m.box((0, y, z), (L, .03, .088 if i < 6 else .09), bevel=.008, rx=ang)
    else:
        m.box((0, .43, .03), (L, .04, .46)); m.box((0, .68, -.28), (L, .4, .04), rx=-.28)
    m.mat(*IRON)
    for x in (-.75, 0, .75) if hi() else (-.75, .75):
        fr = [(x, .0, .25), (x, .2, .2), (x, .40, .22), (x, .41, -.1), (x, .45, -.22), (x, .86, -.35)]
        m.tube(spline(fr, 3) if hi() else fr, .022, 5)
        m.tube([(x, 0, -.3), (x, .2, -.2), (x, .41, -.12)], .022, 5)
        if x != 0:
            m.tube(spline([(x, .42, .2), (x, .6, .24), (x, .66, .15), (x, .64, -.1), (x, .66, -.29)], 3) if hi() else [(x, .42, .2), (x, .64, .2), (x, .64, -.28)], .02, 5)
            if hi(): scroll(m, (x, .6, .2), .06, PI / 2, -1.1, t=.012, n=10)
    m.meta.update(size=[L, .9, .65], seats=[[-.45, .5, 0], [.45, .5, 0]]); return m


def bollard(name='bollard'):
    m = Model(name); m.mat(*IRON)
    m.lathe([(.14, 0), (.14, .06), (.11, .1), (.09, .7), (.12, .74), (.12, .78), (.08, .82), (.1, .9), (.06, .98), (0, 1.0)] if hi() else [(.13, 0), (.09, .75), (.1, .9), (0, 1)], 14)
    m.meta.update(size=[.3, 1, .3]); return m


def callbox(name='callbox'):
    """Police and fire alarm post."""
    m = Model(name); m.mat(*IRON)
    post_base(m, .6, .13); fluted(m, .06, .05, .55, 2.3, 8)
    m.box((0, 1.35, .06), (.3, .45, .24), bevel=.03, bseg=2)
    m.prism([(-.17, 1.57), (.17, 1.57), (0, 1.7)], -.08, .2, bevel=.01)
    m.mat('brass', 0xb08a40); m.box((0, 1.35, .185), (.16, .2, .01))
    m.mat(*IRON); m.lathe([(.05, 0), (.1, .06), (.1, .1)], 10, (0, 2.28, 0))
    m.mat('lamp', 0xff3018, ''); m.ball((0, 2.5, 0), .13, 12)
    m.meta.update(size=[.35, 2.65, .4], light=dict(pos=[0, 2.5, .2], color=0xff3018, intensity=3, range=5)); return m


def signal(name='signal'):
    m = Model(name); m.mat(*IRON)
    post_base(m, .8, .16); fluted(m, .08, .065, .75, 2.7, 10)
    m.lathe([(.065, 0), (.12, .05), (.12, .1), (0, .1)], 10, (0, 2.68, 0))
    y0 = 2.78
    m.mat('paint2', W1); m.box((0, y0 + .45, 0), (.34, .9, .34), bevel=.03)
    m.push(T(0, y0 + .9, 0, ry=PI / 4)); m.lathe([(.28, 0), (.28, .04), (.05, .2), (0, .3)], 4 if hi() else 8, smooth=0); m.pop()
    for i in range(4):
        m.push(T(0, y0, 0, ry=i * PI / 2))
        for j, (col, ch) in enumerate(((0xff2010, 'a'), (0xffa010, 'b'), (0x20ff90, 'c'))):
            y = .74 - j * .29
            m.mat('dark', 0x0c0c0c); m.cyl((0, y, .16), .125, .02, 14, axis='z')
            m.mat('lamp', col, ch); m.lathe([(.105, 0), (.07, .02), (0, .03)], 14 if hi() else 10, (0, y, .18), 'z', smooth=80)
            if hi():
                m.mat('paint2', 0xc0c0c0)
                m.surf(lambda a, b: (math.cos(mix(-.3, PI + .3, a)) * .13, y + math.sin(mix(-.3, PI + .3, a)) * .13, .17 + b * (.2 - .12 * abs(a - .5) * 2)), 8, 1, out=(0, y, .25), two=('dark', 0x101010))
        m.pop()
    m.meta.update(size=[.5, 4.0, .5], light=dict(pos=[0, 3.2, .5], color=0xff2010, intensity=4, range=7)); return m


def fence(name='fence'):
    """Two metres of spear-topped railing along x."""
    m = Model(name); m.mat(*IRON); L, H = 2.0, 1.3
    for y in (.15, H - .2): m.box((0, y, 0), (L, .04, .03))
    n = 16 if hi() else 8
    for i in range(n):
        x = -L / 2 + (i + .5) * L / n
        m.box((x, H / 2, 0), (.022, H - .1, .022))
        if hi(): m.push(T(x, H - .1, 0, ry=PI / 4)); m.lathe([(0, 0), (.035, .05), (0, .16)], 4, smooth=0); m.pop()
    m.box((-L / 2, H / 2 + .05, 0), (.08, H + .1, .08), bevel=.01); m.ball((-L / 2, H + .16, 0), .06, 8)
    if hi():
        for i in range(0, n - 1, 2): m.hoop((-L / 2 + (i + 1) * L / n, H - .3, 0), .05, .008, 8, 'z', 3)
    m.meta.update(size=[L, H + .2, .1], span=L); return m


def hoarding(name='hoarding'):
    """Plank fence pasted with bills."""
    m = Model(name); L, H = 3.0, 2.4; rnd = random.Random(7)
    m.mat('planks', 0x5a4a3a); m.box((0, H / 2, 0), (L, H, .06))
    m.mat('wood', 0x3a2e24); m.box((0, H, 0), (L, .08, .12)); m.box((-L / 2, H / 2, 0), (.12, H, .12))
    # bills sit on the grid the shader prints them on
    for i in (-2, -1, 0, 1):
        if i == 1 and hi(): continue
        m.mat('poster', rnd.choice([0xb8a888, 0xa86a50, 0x6a8090, 0xc0b090, 0x8a9a70]))
        m.box(((i + .5) * .7, 1.5, .034), (.66, .96, .006))
    if hi():
        m.mat('poster', 0xa89878); m.box((1.05, .5 + .0, .034), (.66, .9, .006))
        m.mat('wood', 0x3a2e24)
        for x in (-.7, .7): m.bar((x, 0, -1.0), (x, 1.9, -.04), .08)
    m.meta.update(size=[L, H, .12], span=L); return m


# ------------------------------------------------------------------ booths
def phoneBooth(name='phoneBooth'):
    m = Model(name); w = .48; H = 2.35
    FR = ('paint', W1); IN = ('wood', 0x6a4a30, 'in'); G = ('glass', 0x101414)
    m.mat('stone', 0x555550); m.box((0, .04, 0), (1.04, .08, 1.04), bevel=.01)
    m.mat(*FR)
    for x in (-1, 1):
        for z in (-1, 1): m.box((x * (w - .04), 1.1, z * (w - .04)), (.08, 2.1, .08), bevel=.01)
    m.box((0, 2.2, 0), (1.0, .26, 1.0), bevel=.02)
    m.box((0, 2.36, 0), (1.08, .07, 1.08), bevel=.02)
    m.loft([[(x * k, y, z * k) for x, z in ((1, 1), (-1, 1), (-1, -1), (1, -1))] for k, y in ((.5, 2.39), (.4, 2.47), (.15, 2.52))], smooth=50)
    for i in range(4):
        m.push(T(0, 0, 0, ry=i * PI / 2))
        m.mat('lamp', 0x6a88c0, 'cabin'); m.box((0, 2.2, .502), (.8, .17, .01))
        m.pop()
        a = i * PI / 2; m.label('TELEPHONE', (math.sin(a) * .512, 2.2, math.cos(a) * .512), .72, .11, a, color=0x101830, font='sans')
    def side(i, door=False):
        m.push(T(0, 0, 0, ry=i * PI / 2))
        z = w - .03
        if i == 2:
            m.mat(*FR); m.box((0, 1.08, z), (.82, 2.0, .04)); m.mat(*IN); m.box((0, 1.08, z - .025), (.8, 1.98, .01))
        else:
            m.mat(*FR); m.box((0, .3, z), (.82, .44, .04), bevel=.01); m.box((0, 2.04, z), (.82, .07, .05))
            for x in (-.39, .39): m.box((x, 1.28, z), (.05, 1.52, .05))
            if hi():
                for y in (1.02, 1.52): m.box((0, y, z), (.76, .03, .035))
                m.box((0, 1.28, z), (.03, 1.5, .035))
            m.mat(*G); m.poly([(-.38, .52, z), (.38, .52, z), (.38, 2.02, z), (-.38, 2.02, z)], out=away((0, 0, 1)))
            if door: m.mat(*CH); m.box((.36, 1.1, z + .05), (.025, .2, .03))
        m.pop()
    for i in (1, 2, 3): side(i)
    if hi(): m.part('door', (-.4, 1, w - .03), kind='door', side=-1, open=1.6)
    side(0, True); m.part('body')
    # payphone, shelf, directory
    m.inside = True
    m.mat('enamel', 0x151515); m.box((0, 1.45, -.36), (.24, .5, .14), bevel=.02)
    m.mat(*CH); m.cyl((0, 1.42, -.29), .06, .01, 12, axis='z'); m.box((0, 1.6, -.285), (.14, .06, .01))
    m.mat('enamel', 0x101010); m.box((-.17, 1.48, -.33), (.06, .24, .07), bevel=.02)
    if hi(): m.tube(spline([(-.17, 1.36, -.33), (-.2, 1.1, -.3), (-.1, 1.05, -.32), (-.05, 1.2, -.34)], 4), .008, 4)
    m.mat('wood', 0x5a3a24); m.box((0, 1.0, -.28), (.7, .04, .3))
    m.mat('paper', 0xa89870); m.box((.15, 1.05, -.28), (.24, .07, .2), ry=.2)
    m.mat('dark', 0x2a2622); m.box((0, .085, 0), (.9, .01, .9))
    m.inside = False
    m.mat('lamp', 0xffe0b0, 'cabin'); m.cyl((0, 2.03, 0), .12, .04, 10)
    m.meta.update(size=[1.0, 2.5, 1.0], glow=[1.2, 0xffd8a8], light=dict(pos=[0, 1.9, .1], color=0xffd8a8, intensity=5, range=5)); return m


def newsstand(name='newsstand'):
    m = Model(name); rnd = random.Random(11)
    hw, hd, H = 1.25, .7, 2.3
    FR = ('paint', W1)
    m.mat(*FR)
    m.box((0, .45, hd - .15), (hw * 2, .9, .3), bevel=.02)                     # counter front
    m.box((0, H / 2, -hd + .04), (hw * 2, H, .08))                              # back
    m.both(); m.box((hw - .04, H / 2, 0), (.08, H, hd * 2)); m.box((hw - .06, 1.6, hd - .04), (.12, 1.4, .1)); m.both(False)
    m.box((0, H + .05, .1), (hw * 2 + .3, .12, hd * 2 + .5), bevel=.03)          # roof
    m.box((0, H + .3, hd + .3), (hw * 2 + .2, .42, .08), bevel=.02)              # fascia
    m.mat('paint2', W1); m.box((0, H + .3, hd + .345), (hw * 2, .32, .01))
    m.label('NEWS  MAGAZINES', (0, H + .3, hd + .355), 2.3, .2, 0, color=0x1a1a1a, font='cond', key='sign')
    # awning
    m.mat('cloth', 0x5a2420)
    m.surf(lambda a, b: (mix(-hw - .1, hw + .1, a), H + .02 - b * .28 - .03 * math.sin(b * PI), hd + .35 + b * .6), 6 if hi() else 1, 3 if hi() else 1, out=away((0, 1, .5)), two=('cloth', 0x3a1814, 'in'))
    m.surf(lambda a, b: (mix(-hw - .1, hw + .1, a), H - .26 - b * (.14 + .03 * math.sin(a * 60)), hd + .95), 40 if hi() else 1, 1, out=away((0, 0, 1)), two=('cloth', 0x3a1814))
    m.inside = True
    m.mat('wood', 0x4a3424); m.box((0, .92, hd - .2), (hw * 2 + .06, .05, .5), bevel=.01); m.box((0, 1.6, -hd + .09), (hw * 2 - .16, 1.4, .02))
    m.both(); m.box((hw - .09, 1.6, 0), (.02, 1.4, hd * 2 - .2)); m.both(False)
    cols = [0xa83a2a, 0x2a5a8a, 0xc8a040, 0x3a7a5a, 0xb8b0a0, 0x7a4a7a, 0xc86a30, 0xd8d0c0]
    # magazines racked on the back wall
    rows, per = (4, 10) if hi() else (2, 4)
    for r in range(rows):
        y = 1.12 + r * (1.1 / rows)
        m.mat('wood', 0x3a2818); m.box((0, y - .14, -hd + .16), (hw * 2 - .2, .03, .14))
        for i in range(per):
            x = mix(-hw + .25, hw - .25, i / (per - 1)); c = rnd.choice(cols)
            m.mat('poster', c, 'mag'); m.box((x, y, -hd + .17), ((hw * 2 - .3) / per - .02, 1.0 / rows, .02), rx=-.15)
    # papers stacked on the counter and hung in front
    for i in range(6 if hi() else 3):
        x = mix(-.95, .95, i / (5 if hi() else 2)); h = rnd.uniform(.05, .16)
        m.mat('news', rnd.choice([0xc8c0b0, 0xb8b0a0, 0xc0b098])); m.box((x, .945 + h / 2, hd - .18), (.34, h, .4), ry=rnd.uniform(-.08, .08))
    m.inside = False
    for i in range(5 if hi() else 2):
        x = mix(-.95, .95, i / (4 if hi() else 1))
        m.mat('news', 0xc0b8a8); m.box((x, .55, hd + .01), (.4 if hi() else .9, .55, .01), rz=rnd.uniform(-.04, .04))
    if hi():
        m.mat(*BARE); m.rod((-hw, .84, hd + .03), (hw, .84, hd + .03), .008, 4)
        m.mat('news', 0xb0a898)
        for k in range(3): m.box((hw + .25, .1 + k * .2, .2 - k * .03), (.36, .19, .45), ry=k * .2)
        for sd in (1, -1):
            m.mat('poster', cols[sd + 2]); m.box((sd * (hw + .005), 1.4, 0), (.01, 1.1, .8))
    m.mat('lamp', 0xfff0d8, 'cabin'); m.box((0, H - .04, .3), (1.6, .05, .08))
    m.meta.update(size=[2.5, 2.8, 1.5], glow=[0.9, 0xffe0b8], light=dict(pos=[0, 2.0, .9], color=0xffe8c8, intensity=10, range=7)); return m


def subwayEntrance(name='subwayEntrance', real=False):
    """Stair down from the pavement, entered from -Z. The well is drawn by the shader unless `real`."""
    m = Model(name); hw, z0, z1 = 1.0, -1.9, 1.9
    m.mat('stone', 0x6a6862)
    m.both(); m.box((hw + .1, .1, 0), (.2, .2, 4.2), bevel=.02); m.both(False); m.box((0, .1, z1 + .1), (2.4, .2, .2), bevel=.02)
    if real:
        m.mat('stone', 0x5a5854); n = 14
        for i in range(n):
            z = z0 + .3 + i * .26; y = -(i + 1) * .18
            m.box((0, y - .1, z + .13), (hw * 2, .2, .26))
        m.mat('enamel', 0xa8a898); m.both(); m.box((hw + .05, -1.3, 0), (.1, 2.8, 3.8)); m.both(False)
        m.mat('dark', 0x050505); m.box((0, -1.3, z1), (2, 2.8, .05))
    else:
        m.mat('well', W1); m.poly([(-hw, .02, z0 - .2), (hw, .02, z0 - .2), (hw, .02, z1), (-hw, .02, z1)], out=away((0, 1, 0)))
    m.mat(*IRON)
    top = 1.15
    def run(a, b, n):
        a, b = Vector(a), Vector(b)
        m.bar(a + Vector((0, top, 0)), b + Vector((0, top, 0)), .06, .05); m.bar(a + Vector((0, .35, 0)), b + Vector((0, .35, 0)), .03, .03)
        if hi(): m.bar(a + Vector((0, top - .2, 0)), b + Vector((0, top - .2, 0)), .03, .03)
        n = n if hi() else n // 3
        for i in range(n + 1):
            p = a.lerp(b, i / n); m.box((p.x, (top + .2) / 2, p.z), (.025, top - .2, .025))
    x = hw + .1
    run((x, 0, z0), (x, 0, z1 + .1), 26); run((-x, 0, z0), (-x, 0, z1 + .1), 26); run((-x, 0, z1 + .1), (x, 0, z1 + .1), 13)
    for sx in (-1, 1):
        for z in (z0, 0, z1 + .1):
            tall = z == z0
            m.mat(*IRON); m.box((sx * x, .7 if not tall else 1.2, z), (.1, 1.4 if not tall else 2.4, .1), bevel=.015)
            if tall:
                m.lathe([(.05, 0), (.1, .05), (.06, .1), (.12, .18)], 10, (sx * x, 2.4, z))
                m.mat('lamp', 0x2c7a4c, ''); m.ball((sx * x, 2.74, z), .18, 14 if hi() else 10)
            else: m.ball((sx * x, 1.45, z), .07, 8)
        # name boards on the railings
        m.mat('enamel', 0x101410); m.box((sx * x, .75, -.6), (.05, .34, 1.9))
        m.label('SUBWAY', (sx * (x + .03), .75, -.6), 1.6, .2, sx * PI / 2, color=0xe8e8e0, font='sans', key='sign')
        m.label('SUBWAY', (sx * (x - .03), .75, -.6), 1.6, .2, -sx * PI / 2, color=0xe8e8e0, font='sans', key='sign')
    m.mat(*IRON); m.tube([(-x, 2.3, z0), (-.6, 2.42, z0), (.6, 2.42, z0), (x, 2.3, z0)], .025, 5)
    m.mat('enamel', 0x101410); m.box((0, 2.2, z0), (1.5, .32, .05), bevel=.01)
    for s in (1, -1): m.label('SUBWAY', (0, 2.2, z0 + s * .03), 1.3, .2, 0 if s > 0 else PI, color=0xf0f0e0, glow=.8, font='sans', key='sign')
    m.meta.update(size=[2.4, 2.9, 4.2], light=dict(pos=[0, 2.6, -2.3], color=0xb8e0b0, intensity=6, range=7), entry=[0, 0, -2.6]); return m


# ------------------------------------------------------------------ rooftop and wall
def waterTower(name='waterTower'):
    m = Model(name); R, y0, H = 1.9, 3.0, 3.6
    ST = ('iron', 0x2e2c2a)
    m.mat(*ST)
    legs = [(math.sin(a) * 1.5, math.cos(a) * 1.5) for a in (PI / 4 + i * PI / 2 for i in range(4))]
    for i, (x, z) in enumerate(legs):
        m.box((x, y0 / 2, z), (.18, y0, .18)); m.box((x, .05, z), (.4, .1, .4))
        x2, z2 = legs[(i + 1) % 4]
        m.bar((x, .2, z), (x2, y0 - .3, z2), .05); m.bar((x2, .2, z2), (x, y0 - .3, z), .05); m.bar((x, 1.5, z), (x2, 1.5, z2), .06)
    m.cyl((0, 0, 0), .16, y0, 10)
    for z in (-1.06, 1.06): m.box((0, y0 - .1, z), (3.6, .22, .16))
    m.mat('wood', 0x3e3026)
    for x in lin(-1.5, 1.5, 5 if hi() else 1): m.box((x, y0 + .06, 0), (.16, .14, 3.8))
    m.cyl((0, y0 + .12, 0), R + .25, .06, 20)
    yb = y0 + .18
    # staves
    rnd = random.Random(5); n = 36 if hi() else 12
    for i in range(n):
        a0, a1 = 2 * PI * i / n, 2 * PI * (i + 1) / n; g = rnd.uniform(.8, 1.15)
        m.mat('wood', (min(1, .36 * g), min(1, .27 * g), min(1, .2 * g)))
        P = lambda a, y, r: (math.sin(a) * r, y, math.cos(a) * r)
        r1 = R * .95
        if hi(): m.skin([[P(a0, yb, R - .015), P(a0 + .012, yb, R), P(a1 - .012, yb, R), P(a1, yb, R - .015)], [P(a0, yb + H, r1 - .015), P(a0 + .012, yb + H, r1), P(a1 - .012, yb + H, r1), P(a1, yb + H, r1 - .015)]], out=(0, yb + 1, 0), smooth=20)
        else: m.poly([P(a0, yb, R), P(a1, yb, R), P(a1, yb + H, r1), P(a0, yb + H, r1)], out=(0, yb + 1, 0))
    m.mat(*ST)
    for t in ((.06, .16, .28, .42, .58, .78, .94) if hi() else (.15, .5, .85)): m.hoop((0, yb + H * t, 0), R * (1 - .05 * t) + .012, .018 if hi() else .04, 24 if hi() else 12, m=3)
    m.mat('matte', 0x3a3632); m.lathe([(R * .95, 0), (R + .12, -.05), (R + .12, .02), (.15, 1.5), (0, 1.55)], 20 if hi() else 12, (0, yb + H, 0), smooth=30)
    m.mat(*ST); m.lathe([(.08, 0), (.12, .15), (.04, .3), (0, .7)], 8, (0, yb + H + 1.45, 0))
    # ladder and catwalk rail
    for x in (-.22, .22): m.rod((x, 0, R + .35), (x, yb + H + .6, R + .2), .025, 4)
    for y in lin(.3, yb + H + .4, 22 if hi() else 6): m.rod((-.22, y, R + .35 - .15 * y / (yb + H + .6)), (.22, y, R + .35 - .15 * y / (yb + H + .6)), .015, 3, caps=False)
    if hi():
        m.hoop((0, yb + 1.0, 0), R + .22, .02, 24, m=3, arc=(.2, 2 * PI - .2))
        for i in range(12): a = .2 + i * (2 * PI - .4) / 11; m.rod((math.sin(a) * (R + .22), yb, math.cos(a) * (R + .22)), (math.sin(a) * (R + .22), yb + 1, math.cos(a) * (R + .22)), .02, 3, caps=False)
    m.meta.update(size=[4.3, yb + H + 2.1, 4.3]); return m


def fireEscape(name='fireEscape', floors=3):
    """Hangs on a wall in the plane z=0; the lowest landing is at y=0."""
    m = Model(name); m.mat(*IRON)
    hw, D, S = 2.2, 1.15, 3.4
    def landing(y, hole):
        for z in (.04, D): m.box((0, y - .05, z), (hw * 2, .1, .04))
        for x in (-hw, hw): m.box((x, y - .05, D / 2), (.04, .1, D))
        if hi():
            for i in range(9):
                z = .12 + i * .12
                if hole and z > .45: m.box((-hw + .5, y, z), (1.0, .02, .04)); m.box((hw - .5, y, z), (1.0, .02, .04))
                else: m.box((0, y, z), (hw * 2, .02, .04))
        else: m.box((0, y, D / 2), (hw * 2, .03, D))
        for h in (.95, .5):
            m.box((0, y + h, D), (hw * 2, .04, .04))
            for x in (-hw, hw): m.box((x, y + h, D / 2), (.04, .04, D))
        n = 28 if hi() else 6
        for x in lin(-hw, hw, n): m.box((x, y + .47, D), (.02, .95, .02))
        for x in (-hw, hw):
            for z in lin(.2, D - .15, 6 if hi() else 1): m.box((x, y + .47, z), (.02, .95, .02))
        for x in (-hw + .3, 0, hw - .3): m.bar((x, y - 1.0, .02), (x, y - .08, D - .1), .04, .06)
    for f in range(floors):
        y = f * S; landing(y, f > 0)
        if f < floors - 1:
            sg = 1 if f % 2 == 0 else -1
            a, b = Vector((-1.5 * sg, y, .8)), Vector((1.5 * sg, y + S, .8))
            for dz in (-.27, .27):
                o = Vector((0, 0, dz)); m.bar(a + o, b + o, .03, .16); m.bar(a + o + Vector((0, .85, 0)), b + o + Vector((0, .85, 0)), .03)
                for t in (.1, .5, .9): p = a.lerp(b, t) + o; m.box((p.x, p.y + .42, p.z), (.025, .85, .025))
            n = 15 if hi() else 7
            for i in range(1, n): p = a.lerp(b, i / n); m.box(tuple(p), (.2, .025, .54))
    # drop ladder
    if hi(): m.part('ladder', (hw - .5, 0, .8), kind='slide', move=[0, -1.6, 0])
    for x in (hw - .72, hw - .28): m.box((x, -.3, D - .12), (.03, 3.0, .04))
    for y in lin(-1.7, 1.1, 10 if hi() else 5): m.box((hw - .5, y, D - .12), (.44, .025, .025))
    m.part('body')
    m.meta.update(size=[hw * 2, floors * S, D], storey=S); return m


def billboard(name='billboard'):
    m = Model(name); w, h, y0 = 10.0, 4.0, 2.6
    ST = ('iron', 0x2c2a28)
    m.mat('planks', 0x4a3c30); m.box((0, y0 + h / 2, -.08), (w, h, .12))
    m.mat('poster', 0xb0a890); m.poly([(-w / 2, y0, 0), (w / 2, y0, 0), (w / 2, y0 + h, 0), (-w / 2, y0 + h, 0)], out=away((0, 0, 1)))
    m.mat(*IRON)
    for y in (y0 - .1, y0 + h + .1): m.box((0, y, 0), (w + .4, .22, .3), bevel=.03)
    for x in (-w / 2 - .1, w / 2 + .1): m.box((x, y0 + h / 2, 0), (.22, h + .4, .3), bevel=.03)
    m.prism([(-1.6, y0 + h + .2), (1.6, y0 + h + .2), (1.2, y0 + h + .6), (.5, y0 + h + .6), (0, y0 + h + 1.0), (-.5, y0 + h + .6), (-1.2, y0 + h + .6)], -.1, .1)
    m.mat(*ST)
    xs = lin(-4.2, 4.2, 4)
    for x in xs:
        m.box((x, (y0 + h) / 2, -.25), (.16, y0 + h, .16)); m.bar((x, 0, -2.6), (x, y0 + h - .6, -.3), .12); m.bar((x, y0 - .3, -.25), (x, y0 - .3, -1.6), .08)
        m.bar((x, .1, -.25), (x, .1, -2.6), .1)
    for a, b in zip(xs, xs[1:]):
        m.bar((a, .2, -.25), (b, y0 - .2, -.25), .06); m.bar((b, .2, -.25), (a, y0 - .2, -.25), .06)
    m.mat('planks', 0x4a3c30); m.box((0, y0 - .5, .5), (w, .06, 1.0))
    m.mat(*ST); m.box((0, y0 + .3, 1.0), (w, .04, .04))
    for x in xs: m.box((x, y0 - .1, 1.0), (.04, .8, .04)); m.bar((x, y0 - 1.2, -.2), (x, y0 - .55, .95), .06)
    for x in (-3.3, 0, 3.3):
        m.mat(*ST); m.tube(spline([(x, y0 + h, -.2), (x, y0 + h + .7, .2), (x, y0 + h + .7, 1.3), (x, y0 + h + .45, 1.6)], 3 if hi() else 1), .03, 5)
        m.push(T(x, y0 + h + .45, 1.6, rx=-.6))
        m.lathe([(.25, -.2), (.08, 0), (0, .02)], 10); m.mat('lamp', 0xffe0b0, ''); m.lathe([(0, -.12), (.2, -.14)], 10)
        m.pop()
    m.meta.update(size=[w + .4, y0 + h + 1, 3.6], face=[0, y0 + h / 2, .02, w, h], light=dict(pos=[0, y0 + h + .3, 2.5], color=0xffe0b0, intensity=60, range=16)); return m


def crates(name='crates'):
    m = Model(name); rnd = random.Random(2)
    for (x, y, z, s, a) in ((0, 0, 0, .8, .1), (.85, 0, .1, .7, -.2), (.1, .8, 0, .6, .5)):
        m.push(T(x, y, z, ry=a)); m.mat('planks', 0x7a6044); m.box((0, s / 2, 0), (s, s, s * .8))
        if hi():
            m.mat('wood', 0x5a4430)
            for sx in (-1, 1):
                for sz in (-1, 1): m.box((sx * s / 2, s / 2, sz * s * .4), (.07, s + .01, .07))
            for yy in (.03, s - .03): m.box((0, yy, 0), (s + .03, .07, s * .8 + .03))
        m.pop()
    m.meta.update(size=[2, 1.4, 1]); return m


def barrel(name='barrel'):
    m = Model(name); m.mat(*IRON)
    m.lathe([(0, 0), (.28, 0), (.29, .02), (.29, .28), (.305, .3), (.29, .32), (.29, .58), (.305, .6), (.29, .62), (.29, .88), (.27, .9), (.27, .88), (0, .88)] if hi() else [(.29, 0), (.29, .9), (0, .9)], 16)
    m.meta.update(size=[.6, .9, .6]); return m


def cart(name='cart'):
    """Street vendor's cart under an umbrella."""
    m = Model(name); m.mat(*IRON); m.box((0, .8, 0), (1.6, .6, .8), bevel=.04)
    m.mat(*CH); m.box((0, 1.12, 0), (1.7, .05, .9), bevel=.01)
    for z in (-.45, .45):
        m.mat(*BARE); m.hoop((.3, .4, z), .38, .025, 18, 'z', 4)
        if hi():
            for i in range(8): a = i * PI / 4; m.rod((.3, .4, z), (.3 + math.cos(a) * .38, .4 + math.sin(a) * .38, z), .01, 3, caps=False)
    m.mat(*BARE); m.box((-.6, .25, 0), (.05, .5, .5)); m.rod((0, 1.1, 0), (0, 2.5, 0), .02); m.rod((-.8, 1.0, -.3), (-1.1, 1.05, -.3), .02); m.rod((-.8, 1.0, .3), (-1.1, 1.05, .3), .02); m.rod((-1.1, 1.05, -.3), (-1.1, 1.05, .3), .02)
    n = 8
    for i in range(n):
        a0, a1 = 2 * PI * i / n, 2 * PI * (i + 1) / n
        m.mat('paint2' if i % 2 else 'cloth', W1 if i % 2 else 0xc8c0a8)
        p = lambda a, r, y: (math.sin(a) * r, y, math.cos(a) * r)
        m.skin([[p(a0, .02, 2.55), p(a1, .02, 2.55)], [p(a0, .7, 2.38), p(a1, .7, 2.38)], [p(a0, 1.2, 2.1), p(a1, 1.2, 2.1)], [p(a0, 1.2, 1.95), p(a1, 1.2, 1.95)]], out=(0, 1.5, 0), smooth=0, two=('cloth', 0x6a6458, 'in'))
    m.mat('lamp', 0xffd090, ''); m.ball((0, 2.2, .1), .07, 8)
    m.label('HOT FOOD', (0, .8, .405), 1.2, .2, 0, color=0xf0e8d0, font='fat', key='sign')
    m.mat(*CH); m.box((.45, 1.25, -.1), (.5, .2, .45), bevel=.02); m.box((.45, 1.36, -.1), (.54, .03, .49))
    m.mat('wood', 0x5a4030); m.box((-.45, 1.19, .05), (.55, .09, .55))
    if hi():
        rnd = random.Random(4)
        for i in range(12): m.mat('matte', rnd.choice([0x8a2a1c, 0xa86a20, 0x6a7a2a])); m.ball((-.65 + (i % 4) * .13, 1.27, -.1 + (i // 4) * .14), .06, 6)
    m.meta.update(size=[2.4, 2.6, 2.4], glow=[.8, 0xffd090], light=dict(pos=[0, 2.0, .3], color=0xffd090, intensity=6, range=6)); return m


def clock(name='clock'):
    """Pavement clock."""
    m = Model(name); m.mat(*IRON); post_base(m, 1.0, .25); fluted(m, .13, .1, .95, 3.0)
    m.lathe([(.1, 0), (.2, .1), (.15, .2), (.3, .4)], 12, (0, 3.0, 0))
    m.cyl((0, 3.85, -.18), .55, .36, 24, axis='z', bevel=.03)
    m.lathe([(.2, 0), (.1, .15), (.12, .25), (0, .6)], 10, (0, 4.35, 0))
    for s in (1, -1):
        ax = 'z' if s > 0 else '-z'
        m.mat('lamp', 0xd8c8a0, 'cabin'); m.lathe([(.46, 0), (0, .01)], 24, (0, 3.85, s * .185), ax)
        m.mat('brass', 0xb08a40); m.hoop((0, 3.85, s * .19), .48, .03, 24, 'z', 4)
        m.mat('dark', 0x0a0a0a)
        if hi():
            for i in range(12): a = i * PI / 6; m.box((math.sin(a) * .39, 3.85 + math.cos(a) * .39, s * .2), (.025, .08, .01), rz=-a)
        m.box((0, 3.85 + .17, s * .205), (.03, .36, .01)); m.box((.01, 3.85 + .12, s * .21), (.045, .25, .01), rz=-.08)
    m.meta.update(size=[1.1, 4.9, .6], light=dict(pos=[0, 3.85, .8], color=0xffe0b0, intensity=6, range=7)); return m


S = dict(ao_dist=.5, lo=True)
B = dict(ao_dist=1.5, lo=True)
MODELS = {
    'lamp': (lamp, S), 'lamp2': (lamp2, S), 'lamp3': (lamp3, S),
    'hydrant': (hydrant, S), 'mailbox': (mailbox, S), 'trash': (trash, S), 'ashcan': (ashcan, S), 'bench': (bench, S),
    'bollard': (bollard, S), 'callbox': (callbox, S), 'signal': (signal, S), 'fence': (fence, S), 'hoarding': (hoarding, S),
    'phoneBooth': (phoneBooth, S), 'newsstand': (newsstand, dict(ao_dist=.8, lo=True)),
    'subwayEntrance': (subwayEntrance, dict(ao_dist=.8, lo=True)), 'subwayWell': (lambda: subwayEntrance('subwayWell', True), dict(ao_dist=1, ground=False)),
    'waterTower': (waterTower, B), 'fireEscape': (fireEscape, dict(ao_dist=.8, lo=True, ground=False)),
    'fireEscape1': (lambda: fireEscape('fireEscape1', 1), dict(ao_dist=.8, ground=False)),
    'billboard': (billboard, B),
    'crates': (crates, S), 'barrel': (barrel, S), 'cart': (cart, S), 'clock': (clock, S),
}
