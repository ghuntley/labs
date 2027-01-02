"""Outdoor wilds: the ash slope, the sycamore woods, the courtship meadow and the prop pack."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

PALE = M('bark', '#f0ece0', uv=.8, var=.05, moss=.3)
GREY = M('cliff', '#a8a4a0', uv=.6)


def slope():
    G = Ground('wilds-slope', -60, -110, 60, 110, 1)
    s = Scene('slope', reach=3, ground=None)
    # the volcano looming behind
    with s.part('far', noao=1, noshadow=1):
        s.lathe(M('basalt', uv=.1), [(300, -40), (190, 80), (100, 220), (55, 320), (45, 325), (35, 310)], 0, 40, -400, n=36, wob=.12, sharp=180,
                rfn=lambda a, h, r: r * (1 + .08 * math.sin(a * 11) + .05 * math.sin(a * 23 + h * .02)))
        for i in range(12):
            a = lerp(-1.3, 1.3, i / 11); crag(s, GREY, math.sin(a) * 170, -10, -math.cos(a) * 170 - 20, rnd(15, 25), rnd(40, 70), n=8, k=5, top=.2, sm=True)
    # fluted cliffs either side of the basin
    for sg in (-1, 1):
        for i in range(9):
            z = -30 + i * 6; x = sg * (19 + max(0, z - 10) * .8 + rnd(0, 4)) if z > -12 else sg * rnd(13, 16)
            crag(s, GREY, x, G(x * .9, z) - 6, z, rnd(4, 7), rnd(16, 30) * (1 - max(0, z) / 40), n=10, k=6, top=.25, sm=True, jag=.3)
    with s.at(8, G(8, 12), 12, .7): knight_debris(s, 1, 2)
    with s.at(-9, G(-9, 40), 40, 1.2):
        signpost(s, 1.6, .7, 1.5); s.sign('DULOC\nthis way', 0, 1.85, .07, 1.5, .6)
    s.export('assets/wilds/slope.glb')


def leafy_branch(s, a, b, r=.12, m=None, leaves=8):
    m = m or M('bark'); a, b = V(a), V(b)
    c = curve([a, a.lerp(b, .4) + V((0, .25, jit(.2))), a.lerp(b, .75) + V((0, .1, jit(.2))), b], 4)
    s.tube(m, c, [lerp(r, r * .25, i / (len(c) - 1)) for i in range(len(c))], 7, wob=.1)
    for i in range(leaves):
        p = c[int(rnd(.3, .99) * (len(c) - 1))]; d = V((jit(1), rnd(-.2, .8), jit(1))).normalized()
        e = p + d * rnd(.4, .8); s.rod(m, p, e, .02, .008, n=4, cap=False)
        t = d.cross(V((0, 1, 0))).normalized()
        s.card(LEAVES(), e, t * .4, (d + V((0, .3, 0))).normalized() * .4, centre=p - V((0, .5, 0)), lo=.8, hi=1)
    return c


def nest(s, eggs=True):
    W = M('wicker', '#c0a080')
    s.lathe(W, [(0, 0), (.14, .01), (.22, .1), (.21, .16), (.16, .15), (.1, .07), (0, .06)], n=12, wob=.1, sharp=120)
    for i in range(14):
        a = rnd(0, TAU); p = V((math.sin(a) * .2, rnd(.05, .16), math.cos(a) * .2)); t = V((math.cos(a), jit(.3), -math.sin(a))) * .12
        s.rod(WOOD, p - t, p + t, .008, n=3, cap=False)
    if eggs:
        for i in range(3): s.ball(gloss('#a8d0e8', sss=.5), math.sin(i * 2.1) * .06, .11, math.cos(i * 2.1) * .06, .045, (1, 1.3, 1), n=8)


def woods():
    G = Ground('wilds-woods', -40, -110, 50, 95, 1); L = G.L
    s = Scene('woods', reach=3, ground=None)
    # songbird's perch over the pond
    px, py, pz = L['perch']
    s.limb(PALE, [(12.5, 2.8, 39.5), (px + 1.2, 2.3, pz - 3.5), (px + .1, py - .08, pz - 1)], .35, .1, n=8)
    c = [V((px + .1, py - .08, pz - 1)), V((px, py - .07, pz)), V((px - .1, py - .05, pz + 1.2))]
    s.tube(PALE, c, [.1, .07, .03], 7)
    for i in range(7):
        p = c[0].lerp(c[2], rnd(0, 1)) if i > 2 else V((px + .8, 2.2, pz - 3.5)).lerp(c[0], i / 3)
        if abs(p.z - pz) < .5: p = p + V((.3, .1, .7))
        d = V((rnd(.2, 1), rnd(-.3, .6), jit(.6))).normalized(); e = p + d * .5
        s.rod(PALE, p, e, .02, .008, n=4, cap=False); s.card(LEAVES(), e, V((0, .1, .4)), V((.3, .25, 0)), centre=p, lo=.8, hi=1)
    nx, ny, nz_ = L['nest']
    s.limb(M('bark'), [(nx + .6, -.2, nz_ + 1.5), (nx + .3, .7, nz_ + .7), (nx, ny - .05, nz_)], .12, .06, n=6)
    for i in range(3): s.limb(M('bark'), [(nx, ny - .1, nz_), (nx + math.sin(i * 2) * .3, ny + .05, nz_ + math.cos(i * 2) * .3), (nx + math.sin(i * 2) * .5, ny + .3, nz_ + math.cos(i * 2) * .5)], .03, .01, n=4)
    with s.at(nx, ny - .04, nz_): nest(s, False)
    # Hood's bough arching over the trail
    bx, by, bz = L['bough']
    for sg in (-1, 1):
        s.limb(PALE, [(sg * 8, 2.2, bz + sg), (sg * 6, by - 1.0, bz + sg * .6), (sg * 3.5, by - .45, bz + sg * .2), (sg * 1.2, by - .38, bz), (-sg * 2, by - .5, bz - .3), (-sg * 4.5, by + .8, bz - 1)], .75, .15, n=10, k=5, wob=.12)
        for k in range(3):
            st = V((sg * (5 + k * 1.2), by - .5, bz)); e = st + V((sg * rnd(0, 1.5), rnd(1.5, 3), rnd(-2.5, 2.5)))
            s.limb(PALE, [st, st.lerp(e, .5) + V((0, .3, 0)), e], .18, .04, n=5, k=3); crown(s, e, 1.4, n=10, core=False)
    for i in range(8):
        x = rnd(-7, 7)
        if abs(x) < 4.5: continue
        s.card(LEAVES(), (x, by + rnd(.2, 1), bz + jit(.8)), (.8, 0, jit(.5)), (0, .7, 0), centre=(x, by - 1, bz), lo=.7, hi=1)
    # outlaws' hideout under arching roots
    cx, cz, yaw = L['cave']
    with s.at(cx, 0, cz, yaw):
        s.lathe(M('rock', '#6a645c'), [(0, 7), (3, 6.5), (4.5, 4.5), (5, 0)], 0, 0, 0, n=16, rx=-PI / 2, s=(1.3, 1, 1.1), wob=.1, cols=[.2, .3, .5, .8])
        for sg in (-1, 1): s.blob(M('rock', moss=.8), sg * 8.5, 2, -4, 1, (3.5, 5, 6), sub=3, rough=.2)
        s.blob(M('rock', moss=.8), 0, 7.5, -5, 1, (9, 2.5, 5.5), sub=3, rough=.2); s.blob(M('rock', moss=.8), 0, 3, -10, 1, (9, 6, 3), sub=3, rough=.2)
        for sg in (-1, 1):
            for i in range(3):
                x = sg * (5.6 + i * 1.6)
                s.limb(PALE, [(x + sg, -1, 2.5 - i), (x, 3, 1 - i), (sg * (3.5 - i), 6.2 + i * .4, .5 - i * 2), (0, 7.5 + i * .5, -2 - i * 2), (-sg * 2, 8.5, -6)], 1.0 - i * .15, .4, n=9, k=4, wob=.12)
        for sg in (-1, 1): s.solid(sg * 6.5, 0, -3, 4, 6, 8)
        s.solid(0, 0, -6, 12, 6, 3)
        with s.at(-3, 0, -2): barrel(s)
        with s.at(3, 0, -2.5, .4): chest(s)
        with s.at(2.2, 0, -3.5): sack(s)
    # rope swing and targets
    gx, gz = L['glade']
    with s.at(gx + 13, 0, gz + 8, -2.2):
        for sg in (-1, 1): s.rod(WOOD, (sg * .5, 0, 0), (0, 2, -.4), .05)
        with s.at(0, 1.3, -.1):
            for k, c in enumerate(('#e8dcc0', '#b02a20', '#e8dcc0', '#b02a20')): s.cyl(M('straw', c) if k == 0 else paint(c), 0, 0, k * .01, .7 - k * .17, .15, n=16, rx=PI / 2, b=0)
    for x, z in ((gx - 11, gz - 9), (gx + 12, gz - 9)):
        with s.at(x, 0, z): stump_seat(s, .5, .5)
    # a fallen trunk by the fork
    fx, fz = L['fork']
    log(s, M('bark_moss'), (fx - 9, .4, fz + 6), (fx - 5, .4, fz + 10), .5, 10, WOOD)
    s.solid(fx - 7, 0, fz + 8, 1, 1, 5.5, yaw=PI / 4, nocam=True)
    s.export('assets/wilds/woods.glb')


def fir(s, h=14, r=.45):
    """A slim fir that can be pushed over. Origin at the foot."""
    B = M('bark')
    s.tube(B, [(0, -.5, 0), (0, h * .5, .05), (0, h, 0)], [r * 1.2, r * .8, .05], 10, wob=.05)
    for i in range(14):
        t = i / 13; y = lerp(h * .72, h * .98, t); L = lerp(2.2, .4, t ** .9)
        for k in range(7):
            a = k / 7 * TAU + i * 1.3; d = V((math.sin(a), -.3 + jit(.1), math.cos(a))); w = V((d.z, .4, -d.x)).normalized(); l = L * rnd(.8, 1.15)
            s.rod(B, (0, y, 0), V((0, y, 0)) + d * l * .8, .04, .01, n=3, cap=False)
            for q in (.4, .8): s.card(NEEDLES(), V((0, y, 0)) + d * l * q, w * (l * .35 + .2), d * (l * .4 + .2), centre=(0, y - 1, 0), lo=.6, hi=1)
            s.card(NEEDLES(), V((0, y, 0)) + d * l * .55, V((0, l * .25 + .15, 0)), d * (l * .5 + .2), centre=(0, y - 1, 0), lo=.6, hi=1)


def web(s, r=1.0):
    m = glow('#f0f4ff', .6)
    pts = [(math.cos(TAU * i / 10) * r, math.sin(TAU * i / 10) * r, 0) for i in range(10)]
    for p in pts: s.rod(m, (0, 0, 0), p, .006, n=3, cap=False)
    for k in range(1, 7):
        q = [V(p) * (k / 6.5) for p in pts]; s.tube(m, q + [q[0]], .005, 3, cap=False)


def meadow():
    G = Ground('wilds-meadow', -40, -110, 40, 90, 1); L = G.L
    s = Scene('meadow', reach=2, ground=None)
    x, y, z = L['tree']
    with s.prop('fir', x, y, z, size=(1, 18, 1), surface='wood'): fir(s, 18, .5)
    for i in range(6):
        a = i / 6 * TAU; s.limb(M('bark'), [(x, .3, z), (x + math.sin(a) * .8, .1, z + math.cos(a) * .8), (x + math.sin(a) * 1.4, -.2, z + math.cos(a) * 1.4)], .25, .05, n=5)
    # spider web between two saplings by the grove
    with s.at(-9.6, 0, -41.2, 2.2):
        for sg in (-1, 1): s.limb(M('bark'), [(sg * 1.3, -.2, 0), (sg * 1.2, 1.5, 0), (sg * 1.4, 3.2, 0)], .1, .04, n=6)
    with s.prop('web', -9.6, 1.6, -41.2, 2.2, size=(2, 2, .1)): web(s, 1.25)
    # stepping stones downstream
    for i in range(5): s.rock(M('rock'), 9 + jit(.3), -.9, 20.5 + i * 1.8, .6, (1, .5, 1), sub=2)
    with s.at(4.5, 0, 60, -.4):
        signpost(s, 1.4, .6, 1.4); s.sign('DULOC\n2 leagues', 0, 1.7, .07, 1.3, .5, style='royal')
    s.export('assets/wilds/meadow.glb')


def pack():
    P = Pack('wilds')
    with P.model('wd_helmet'): helmet(P, 1.1)
    with P.model('wd_sword'):
        with P.at(0, 1.2, 0, rz=PI): sword(P, 1.1)
    with P.model('wd_link'):
        P.torus(IRON, 0, .1, 0, .35, .1, n=12, k=6, s=(1, 1, 1.6))
    with P.model('wd_rubble'):
        rubble(P, KEEP2, .8, 6, .7)
    with P.model('wd_block'): P.cbox(KEEP2, 0, .4, 0, 2.4, .8, .8, b=.06)
    with P.model('wd_pillar'):
        with P.at(-1.2, .5, 0, rz=-PI / 2): P.cyl(KEEP, 0, 0, 0, .5, 2.4, n=12)
    with P.model('wd_coins'):
        for i in range(8): P.cyl(GOLD, jit(.05), i * .03, jit(.05), .14, .03, n=10, b=0)
    with P.model('wd_fireball'):
        P.ball(glow('#ffb040', 6), 0, 0, 0, .35, n=10); P.ball(glow('#ff5010', 4), 0, 0, 0, .5, n=8, wob=.3)
    with P.model('wd_favour'):
        P.grid(M('silk', '#f4f0f8'), lambda u, v: ((u - .5) * .35, -v * .35, .03 * math.sin(u * 9)), 6, 4, two=True)
    with P.model('wd_nest'): nest(P)
    with P.model('wd_eggs'):
        P.lathe(M('leaf', '#5a8a30', two=1), [(0, 0), (.2, .01), (.28, .05)], n=10, s=(1, 1, .7))
        for i in (-1, 1):
            P.blob(gloss('#faf6ee', sss=.5), i * .1, .04, 0, .09, (1, .2, 1), sub=2, rough=.2); P.ball(gloss('#f4a818'), i * .1, .055, 0, .035, (1, .6, 1), n=8)
    with P.model('wd_feather'): P.ball(paint('#4a7ad0'), 0, 0, 0, .1, (.3, .05, 1.2), n=6, rings=3)
    with P.model('wd_arrow'):
        P.rod(WOOD, (0, 0, -.4), (0, 0, .4), .012, n=5); P.rod(STEEL, (0, 0, .4), (0, 0, .5), .03, 0, n=4)
        for k in range(3):
            with P.at(rz=k * TAU / 3): P.box(paint('#d8d0c0'), 0, 0, -.33, .005, .05, .14, b=0)
    for name, c, th in (('wd_blueflower', '#2a5af0', '#d01818'), ('wd_redflower', '#e03030', '#2a5af0'), ('wd_blueplain', '#3a7af0', None), ('wd_yellowflower', '#f0c020', '#d01818'), ('wd_pinkflower', '#f070b0', '#3a8a30')):
        with P.model(name):
            flower(P, 0, 0, 0, .7, c, .16, th, 6)
            for i in range(4):
                a = i * 1.6; d = V((math.sin(a), 0, math.cos(a))); w = V((d.z, 0, -d.x)) * .06
                P.mesh(M('leaf', '#4a7a2a', two=1), [(0, 0, 0), d * .15 + w + V((0, .12, 0)), d * .3 + V((0, .1, 0)), d * .15 - w + V((0, .12, 0))], [(0, 1, 2, 3)], [[(0, 0)] * 4])
    with P.model('wd_toad'):
        G_ = gloss('#8aa030', rough=.4, sss=.4)
        P.ball(G_, 0, .3, 0, .3, (1, .95, 1), n=16)
        for sg in (-1, 1):
            P.ball(G_, sg * .12, .55, .12, .08, n=8); P.ball(gloss('#f0e0a0'), sg * .13, .57, .17, .05, n=8); P.ball(BLACK, sg * .135, .57, .215, .025, n=6)
            P.ball(G_, sg * .27, .3, .1, .06, (1.3, .6, .6), n=6); P.ball(G_, sg * .15, .06, .05, .07, (.8, 1.2, .8), n=6)
        for i in range(12):
            a, e = rnd(0, TAU), rnd(-.5, 1); P.ball(gloss('#c04030'), math.sin(a) * math.cos(e) * .29, .3 + math.sin(e) * .28, math.cos(a) * math.cos(e) * .29, .04, n=6, rings=3)
        P.rod(paint('#e8e0d0'), (0, .02, 0), (0, -.8, 0), .006, n=3)
    with P.model('wd_snake'):
        S_ = gloss('#a08850', rough=.4, sss=.3)
        def seg(a, b, r=.07):
            a, b = V(a), V(b); P.tube(S_, [a, a.lerp(b, .15), a.lerp(b, .85), b], [r * .4, r, r, r * .4], 8)
        seg((0, .4, -.25), (0, .4, .25), .09)
        for sx in (-1, 1):
            for sz in (-1, 1): seg((sx * .05, .38, sz * .2), (sx * .1, .05, sz * .25), .05)
        seg((0, .42, .22), (0, .7, .32)); seg((0, .7, .3), (0, .72, .55), .08); seg((0, .42, -.25), (0, .6, -.45), .04)
        for sg in (-1, 1): P.ball(BLACK, sg * .06, .76, .45, .018, n=5)
        P.rod(paint('#e8e0d0'), (0, .35, 0), (0, -.8, 0), .006, n=3)
    with P.model('wd_webcandy'):
        P.rod(WOOD, (0, -.3, 0), (0, .3, 0), .015, n=5)
        P.blob(paint('#f0f0f4', sss=.8), 0, .45, 0, .2, (1, 1.2, 1), sub=3, rough=.25)
        for i in range(14):
            a, e = rnd(0, TAU), rnd(-1, 1); P.ball(BLACK, math.sin(a) * math.cos(e) * .2, .45 + math.sin(e) * .23, math.cos(a) * math.cos(e) * .2, .015, n=4, rings=2)
    with P.model('wd_bug'):
        P.ball(gloss('#202028'), 0, 0, 0, .05, (1, 1, 1.4), n=6, rings=3)
        for sg in (-1, 1): P.ball(glass('#e0f0ff', opacity=.6), sg * .07, .04, 0, .06, (1, .1, .6), n=6, rings=3)
    with P.model('wd_frog'):
        G_ = gloss('#6a8a30', sss=.4); P.ball(G_, 0, .1, 0, .13, (1, .75, 1.2), n=10)
        for sg in (-1, 1): P.ball(gloss('#f0e0a0'), sg * .06, .19, .08, .035, n=6); P.ball(G_, sg * .12, .06, -.06, .07, (.6, .7, 1.4), n=6)
    with P.model('wd_vine'):
        P.tube(M('bark_moss'), [(jit(.05), i * 2, jit(.05)) for i in range(7)], .04, 5)
    with P.model('wd_accordion'):
        for sg in (-1, 1): P.box(gloss('#8a1c20'), sg * .2, 0, 0, .1, .35, .2, b=.02)
        for i in range(7): P.box(paint('#e8dcc0' if i % 2 else '#302820'), -.13 + i * .043, .02, 0, .04, .31, .18, b=0)
    P.save()


if __name__ == '__main__':
    run({'slope': slope, 'woods': woods, 'meadow': meadow, 'props': pack})
