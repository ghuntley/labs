"""Things Shrek made himself: stick furniture, staved buckets, stumps and warning boards."""
from craft import *
from house import PALE, ROOT, BARK, ROCK, HEART

STICK = lit('bark', (1.5, 1.4, 1.3), var=.1, uv=1.4)
OAK = lit('wood_beam', (1.5, 1.4, 1.3), var=.1, wear=.5)
DARKWOOD = lit('wood_rough', (1.0, .95, .9), var=.12, wear=.5)
MUD = lit('mud', (1.1, 1.0, .9), var=0, wet=1, rough=.3)
SIGNPAINT = tex('signs', alpha=1, rough=.8, sss=.01)
WICKER = lit('wicker', (1.3, 1.2, 1.1), var=.08, uv=.6)


def stick(s, a, b, r=.04, m=STICK, bend=.04, n=6):
    a, b = V(a), V(b); L = (b - a).length; o = rv(bend * L)
    s.tube(m, curve([a, a.lerp(b, .35) + o, a.lerp(b, .7) - o * .6, b], 2), [r * (1 - .2 * i / 6) for i in range(7)], n, wob=.1)


def signcell(i):
    x, y = i % 4, i // 4; e = .004
    return (x / 4 + e, .5 - y / 2 + e, (x + 1) / 4 - e, 1 - y / 2 - e)


def signboard(s, i, w=1.3, h=1.2, m=None, n=5):
    """Ragged upright boards with paint on the front. Origin at bottom centre."""
    m = m or (DARKWOOD if i in (1, 2, 4) else PALE)
    ws = [rnd(.8, 1.25) for _ in range(n)]; k = w / sum(ws); x = -w / 2
    for j in range(n):
        bw = ws[j] * k; hh = h * rnd(.94, 1.08); tilt = jit(.08)
        hewn(s, m, x + bw / 2, rnd(-.06, .02), 0, bw - .01, hh, .07, 1.5, top=lambda u, hh=hh, tilt=tilt: hh + u * tilt - abs(u) * .03, seg=3, bow=.004)
        x += bw
    for y in (.25, .75): spar(s, m.k(.8), (-w * .45, h * y, -.06), (w * .45, h * y + jit(.04), -.06), .12, .05)
    if i is not None: s.quad(SIGNPAINT, 0, h * .5, .05, w * .92, h * .9, uvr=signcell(i))


def warning(s, i, k=1.0, y=1.0):
    with s.at(s=k, rz=jit(.07)):
        stick(s, (0, -.4, -.14), (jit(.05), y + 1.1, -.14), .08, bend=.02, n=7)
        stick(s, (.5, -.3, -.6), (.05, y + .5, -.16), .05)
        with s.at(0, y, 0, rz=jit(.1)): signboard(s, i)
        lash(s, (0, y + .3, -.14), UP, .08, 3, .02)
    tussock(s, (0, 0, -.1), .6, 3)


def stave_bucket(s, r=.3, h=.5, n=12, m=OAK, fill=None, handle=True):
    for i in range(n):
        a = i / n * TAU; w = TAU * r / n
        with s.at(yaw=a):
            with s.at(0, 0, r * .82, rx=.2 * r / h):
                hewn(s, m, 0, 0, 0, w * .98, h * rnd(.97, 1.03), r * .12, .5, seg=1, taper=-.2, bow=0)
    s.cyl(m.k(.7), 0, .02, 0, r * .85, .04, n=n, b=0)
    for t in (.2, .78):
        rr = r * (.82 + .2 * t) + r * .07
        s.lathe(IRON, [(rr, h * t - .025 * h / .5), (rr + .008, h * t + .025 * h / .5)], n=n)
    if fill: s.cyl(fill, 0, h * .8, 0, r * .95, .02, n=n, b=0)
    if handle:
        for sg in (-1, 1): s.box(IRON, sg * r * 1.05, h * .85, 0, .03, h * .3, .06, b=0)
        s.tube(IRON, [(math.cos(a) * r * 1.05, h * 1.05 + math.sin(a) * r * .9, 0) for a in [PI * i / 10 for i in range(11)]], max(.012, r * .04), 5)


def stump(s, r=.4, h=.6, hollow=0.0, m=ROOT, roots=5):
    sd = rnd(0, 20)
    prof = [(r * 1.45, -.15), (r * 1.12, h * .25), (r, h * .6), (r * 1.02, h)]
    fl = lambda a, y, rr: rr * (1 + .1 * math.sin(a * roots + sd) * (1.3 - y / h) + .04 * nz(math.cos(a) * 3 + sd, y * 3, math.sin(a) * 3))
    s.lathe(m, prof, n=20, rfn=fl, sharp=80)
    if hollow:
        s.lathe(HEART, [(r * 1.0, h), (r * .9, h + .02), (r * .78, h - .01), (r * .7, h - hollow), (0, h - hollow)], n=20, rfn=fl, sharp=60, cols=[1, 1, .8, .5, .4])
    else:
        s.lathe(HEART, [(r * 1.0, h), (r * .7, h + .015), (0, h + .01)], n=20, rfn=fl, cols=[.9, 1, .8])
    for i in range(roots):
        d = ring((i + .25) / roots * TAU - sd / roots)
        s.limb(m, [d * r * .8 + UP * h * .35, d * r * 1.4 + UP * .08, d * r * 2.1 - UP * .12], r * .28, r * .08, n=6, k=2)


def twig_chair(s):
    """A high-backed chair woven from bent sticks. Seat at 0.55, facing +Z."""
    for sx in (-1, 1):
        stick(s, (sx * .55, -.1, .5), (sx * .5, 1.0, .45), .06)
        gnarl(s, STICK, [(sx * .55, -.1, -.5), (sx * .5, .6, -.45), (sx * .52, 1.5, -.6), (sx * .3, 2.1, -.68), (0, 2.25, -.7)], .06, .05, n=6, depth=.08, step=.3)
        gnarl(s, STICK, [(sx * .5, 1.05, -.5), (sx * .6, 1.05, 0), (sx * .52, 1.0, .5), (sx * .5, .85, .62)], .05, .04, n=6, depth=.08, step=.3)
        stick(s, (sx * .52, .5, -.48), (sx * .52, .5, .48), .05)
        for i in range(4): stick(s, (sx * .52, .5, -.3 + i * .2), (sx * .57, 1.03, -.25 + i * .2 + jit(.05)), .022, n=4)
    for z in (-.48, .48): stick(s, (-.55, .5, z), (.55, .5, z), .05)
    for i in range(9):
        x = -.4 + i * .1; top = 2.22 - abs(x) * .5
        stick(s, (x, .5, -.46), (x * .95, top, -.68), .025, n=5)
    for j in range(6):
        y = .8 + j * .24; z = -.46 - (y - .5) * .13
        s.tube(STICK, [(-.5 + i * .125, y, z + .03 * math.sin(i * PI + j * PI)) for i in range(9)], .018, 4, cap=False)
    s.box(WICKER, 0, .48, 0, 1.0, .08, .95, b=.02)
    cushion(s, M('cloth', '#8a6a48'), 0, .6, .02, .85, .14, .8, sag=.3)


def low_table(s, r=.6, h=.5):
    s.lathe(OAK, [(0, h - .1), (r * .95, h - .1), (r, h - .05), (r * .97, h), (0, h)], n=18, wob=.06)
    for i in range(3):
        d = ring(i * TAU / 3); stick(s, d * r * .8 - UP * .05, d * r * .55 + UP * (h - .08), .07)


def jug(s, k=1.0, c='#8a5a3a'):
    with s.at(s=k):
        s.lathe(lit('terracotta', (1, 1, 1)) if c is None else gloss(c, rough=.55), [(0, 0), (.1, 0), (.17, .1), (.18, .2), (.12, .3), (.07, .35), (.09, .4), (.07, .4), (.05, .34)], n=14, sharp=80)
        s.tube(gloss(c or '#8a5a3a', rough=.55), [(.07, .34, 0), (.2, .33, 0), (.22, .24, 0), (.17, .18, 0)], .02, 5)


def tankard(s, k=1.0):
    with s.at(s=k):
        s.lathe(OAK, [(0, 0), (.1, 0), (.09, .24), (.075, .24), (.075, .2), (0, .2)], n=12)
        for y in (.04, .18): s.lathe(IRON, [(.103, y), (.1, y + .025)], n=12)
        s.tube(OAK, [(.09, .2, 0), (.17, .18, 0), (.17, .08, 0), (.1, .05, 0)], .018, 5)
        s.cyl(gloss('#6a7a2a', rough=.2), 0, .205, 0, .075, .01, n=10, b=0)


def chest_box(s, w=1.2, h=.7, d=.7):
    for i in range(3):
        y = i * h / 3
        s.box(DARKWOOD, 0, y, 0, w, h / 3 - .01, d, b=.02)
    s.box(OAK, 0, h, 0, w + .06, .1, d + .06, b=.03)
    for x in (-.35, .35): s.box(IRON, x * w, 0, 0, .07, h + .11, d + .08, b=0)


def woodstack(s, n=6, rows=4):
    for row in range(rows):
        for i in range(n - row):
            x = (i - (n - 1 - row) / 2) * .3; r = rnd(.12, .16); y = .15 + row * .26
            a, b = V((x, y, -.5 + jit(.06))), V((x + jit(.03), y, .5 + jit(.08)))
            s.tube(STICK, [a, b], r, 7, cap=False, wob=.1)
            for e, sg in ((a, -1), (b, 1)): s.rod(HEART, e, e + V((0, 0, .01 * sg)), r * .95, n=7)
    for sg in (-1, 1): stick(s, (sg * n * .16, -.2, 0), (sg * n * .16, 1.1, 0), .05)


def stake(s, x, z, h=1.2, r=.08, y=0.0):
    with s.at(x, y, z, rx=jit(.15), rz=jit(.15)):
        s.lathe(DARKWOOD, [(r, -.3), (r, h * .5), (r * .9, h), (r * .5, h + r * 1.5), (0, h + r * 3)], n=7, wob=.15, sharp=70)


def cattails(s, p, n=5, h=1.8):
    p = V(p)
    blades(s, p, n + 3, h, .035, '#34481c', '#8a9440', lean=.35, seg=4, spread=.25)
    for _ in range(n // 2 + 1):
        o = p + rv(.25); o.y = p.y; top = o + V((jit(.2), h * rnd(.9, 1.2), jit(.2)))
        stalk(s, [o, o.lerp(top, .5), top], .012, '#5a6a2a')
        d = (top - o).normalized()
        s.tube(paint('#6a4424', var=.15), [top - d * .42, top - d * .4, top - d * .14, top - d * .12], [.02, .045, .045, .02], 6)


def towel(s, a, b, drop=1.1, c='#b8742c', c2='#7a4a1c'):
    """A striped cloth thrown over a branch from a to b."""
    a, b = V(a), V(b); T = (b - a).normalized(); sd = T.cross(UP).normalized()
    def f(u, v):
        w = (v - .5) * 2; p = a.lerp(b, u)
        fall = max(0, abs(w) - .08) * drop * (1.1 if w > 0 else .8)
        off = math.copysign(.16 + .1 * abs(w), w) * min(1, abs(w) / .1 + .2)
        fold = .05 * math.sin(u * 16 + w * 2) * abs(w) + .03 * nz(u * 5, v * 4)
        return p + sd * (off + fold) + UP * (.17 - fall - .08 * math.sin(u * PI) * abs(w))
    for i in range(8):
        m = M('cloth', c if i % 3 else c2, var=.05)
        s.grid(m, lambda u, v, i=i: f(u, (i + v) / 8), 10, 2, two=True)
