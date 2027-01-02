"""blender -b -P garb.py -- [-p] [names]
Costume and armour pieces skinned to the shared 26-bone rig, plus six sway bones (26-31)
the engine drives for coat tails and capes. Built for the male frame; female variants are refitted."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

B = {n: i for i, n in enumerate('hips spine chest chest2 neck head clavL uaL faL handL fingL fing2L clavR uaR faR handR fingR fing2R thL shL ftL toeL thR shR ftR toeR swL swR swB cape1 cape2 cape3'.split())}
REG = {}
def reg(f): REG[f.__name__] = f; return f

ZC = 0.015  # torso centre
HC = (0, 1.70, 0.03)  # head centre


def W(*pairs):
    pairs = [(B[b] if isinstance(b, str) else b, w) for b, w in pairs if w > 1e-3][:4]
    j = [p[0] for p in pairs] + [0] * (4 - len(pairs)); w = [p[1] for p in pairs] + [0] * (4 - len(pairs))
    return j, w


def torso_w(p):
    y = p[1]
    ks = [(0.95, 'hips'), (1.08, 'spine'), (1.22, 'chest'), (1.36, 'chest2')]
    if y <= ks[0][0]: return W(('hips', 1))
    for (a, na), (b, nb) in zip(ks, ks[1:]):
        if y <= b: t = (y - a) / (b - a); return W((na, 1 - t), (nb, t))
    return W(('chest2', 1))


def skirt_w(top=1.0, bot=0.3, follow=0.75):
    def f(p):
        x, y, z = p; t = sm(top, bot, y) ** 0.8
        side = sm(-0.12, 0.12, x); back = sm(0.05, -0.15, z - ZC)
        leg = t * follow * (1 - 0.6 * back); sw = t * (1 - follow * (1 - 0.6 * back)) * 0.9
        hip = max(0, 1 - leg - sw)
        if back > 0.5: return W(('hips', hip), ('swB', sw + leg * .3), ('thL', leg * .7 * side), ('thR', leg * .7 * (1 - side)))
        return W(('hips', hip), ('thL', leg * side), ('thR', leg * (1 - side)), ('swL' if side > .5 else 'swR', sw))
    return f


def cape_w(p):
    y = p[1]
    ks = [(1.45, 'chest2'), (1.2, 'cape1'), (0.85, 'cape2'), (0.45, 'cape3')]
    if y >= ks[0][0]: return W(('chest2', 1))
    for (a, na), (b, nb) in zip(ks, ks[1:]):
        if y >= b: t = (a - y) / (a - b); return W((na, 1 - t), (nb, t))
    return W(('cape3', 1))


def ring(y, rx, rz, a0=0, a1=360, n=24, zc=ZC, fold=0, nf=9, ph=0):
    pts = []
    full = a1 - a0 >= 360
    for i in range(n if full else n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n); k = 1 + fold * math.sin(a * nf + ph)
        pts.append((math.sin(a) * rx * k, y, zc + math.cos(a) * rz * k))
    return pts


# torso profile (y, rx, rz)
TP = [(0.95, .205, .165), (1.05, .2, .16), (1.15, .2, .158), (1.25, .21, .16), (1.35, .215, .155), (1.43, .2, .135), (1.49, .13, .105), (1.53, .085, .085)]


def tp(y):
    for a, b in zip(TP, TP[1:]):
        if y <= b[0]: t = max(0, (y - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t
    return TP[-1][1:]


def shell(m, y0, y1, mat, pad=.015, a0=0, a1=360, n=20, rows=6, wfn=torso_w, **k):
    rings = [ring(y, tp(y)[0] + pad, tp(y)[1] + pad, a0, a1, n) for y in np.linspace(y0, y1, rows)]
    m.loft(rings, mat, closed=a1 - a0 >= 360, cap=False, smooth=180, wfn=wfn, **k)


def skirt(m, mat, top=1.04, bot=.32, flare=.13, gap=8, gap2=40, folds=.05, n=28, rows=8, trim=None, follow=.75, back_split=False):
    wf = skirt_w(top, bot, follow); n = max(n, 40); rows = max(rows, 9)
    def fold(a, t): return 1 + folds * t * (.65 * math.sin(a * 11) + .35 * math.sin(a * 17 + 1.3 + t * 2))
    def pt(a, t, off=0):
        y = top + (bot - top) * t; k = fold(a, t)
        rx = .205 + flare * t ** 1.1 + off; rz = .168 + flare * .9 * t ** 1.1 + off
        return (math.sin(a) * rx * k, y, ZC + math.cos(a) * rz * k)
    full = gap == 0 and gap2 == 0
    def rings(off=0, t0=0, t1=1, rr=rows):
        out = []
        for t in np.linspace(t0, t1, rr):
            g = gap + (gap2 - gap) * t
            out.append([pt(math.radians(g + (360 - 2 * g) * i / n), t, off) for i in range(n if full else n + 1)])
        return out
    # valleys of the folds sit in shade
    def shade_f(p, nn):
        t = min(1, max(0, (top - p[1]) / (top - bot))); a = math.atan2(p[0], p[2] - ZC)
        return shade(mat, (1 + (fold(a, t) - 1) * 4) * (1 - .2 * t))
    m.loft(rings(), shade_f, closed=full, cap=False, smooth=180, wfn=wf)
    if trim:
        m.loft(rings(.004, .94, 1, 2), trim, closed=full, cap=False, smooth=180, wfn=wf)
        if gap2 > 0:
            for s in (1, -1):
                e = []
                for t in np.linspace(0, 1, rows):
                    g = gap + (gap2 - gap) * t
                    e.append([pt(math.radians(g + d if s > 0 else 360 - g - d), t, .004) for d in (0, 5)])
                m.loft(e, trim, closed=False, cap=False, smooth=180, wfn=wf)


def limb(m, a, b, r0, r1, mat, bone, n=10, sq=1.0, bulge=0.0):
    a, b = Vector(a), Vector(b)
    pts = [a.lerp(b, t) for t in (0, .15, .5, .85, 1)]
    rs = [r0 * .92, r0, (r0 + r1) / 2 * (1 + bulge), r1, r1 * .92]
    m.tube(pts, rs, mat, n, sq=sq, bone=B[bone], smooth=60)


def both(fn):
    for s, L in ((1, 'L'), (-1, 'R')): fn(s, L)


def pauldron(m, s, L, mat, trim=GOLD, size=1.0, lames=2):
    c = (s * .215, 1.455, -.02)
    wf = lambda p: W(('ua' + L, .65), ('clav' + L, .35))
    with m.at(*c, rz=-s * 28, s=size):
        prof = [(math.cos(a) * .12, math.sin(a) * .095) for a in np.linspace(0, math.pi / 2, 7)]
        m.lathe([(.118, -.035), (.124, -.02)] + prof, mat, 18, sz=1.1, cap=False, solid=.01, wfn=wf, smooth=70)
        m.lathe([(.12, -.045), (.13, -.04), (.131, -.022), (.123, -.016)], trim, 18, sz=1.1, cap=False, wfn=wf)
        m.tube([(0, .02 + math.sin(a) * .078, math.cos(a) * .125) for a in np.linspace(.3, 2.84, 9)], .007, trim, 5, wfn=wf)
        for i in range(lames):
            y = -.055 - i * .038; r = .116 - i * .01
            m.lathe([(r + .006, y - .035), (r + .008, y - .028), (r - .004, y + .02)], shade(mat, .85 - .08 * i), 12, arc=220, a0=(90 if s > 0 else -90) - 110, sz=1.08, cap=False, bone=B['ua' + L])


def belt(m, mat=LEATH, buckle=GOLD, y=1.02):
    m.loft([ring(y - .03, .215, .178), ring(y + .03, .212, .175)], mat, cap=False, bone=0, smooth=60)
    m.box((0, y, ZC + .18), (.07, .065, .02), buckle, b=.006, bone=0)


# ------------------------------------------------------------------ chains, tatters and fitted cloth
def chain(m, pts, link=.03, r=.006, mat=STEEL, **k):
    c = [Vector(p) for p in pts]; acc = [0]
    for a, b in zip(c, c[1:]): acc.append(acc[-1] + (b - a).length)
    n = max(2, int(acc[-1] / (link * 1.25)))
    def at(d):
        i = max(0, min(len(c) - 2, int(np.searchsorted(acc, d)) - 1)); return c[i].lerp(c[i + 1], (d - acc[i]) / max(acc[i + 1] - acc[i], 1e-6))
    for i in range(n):
        p, q = at(acc[-1] * (i + .5) / n), at(acc[-1] * min(1, (i + 1) / n))
        d = q - at(acc[-1] * i / n)
        with m.at(mat=T(*p) @ look(d) @ R(y=90 * (i % 2)) @ R(x=90) @ S(.62, 1, 1)): m.torus((0, 0, 0), link * .5, r, mat, 6, 3, **k)


def tatters(m, mat, top, length, rx, rz, n=12, flare=.1, a0=0, a1=360, wf=None, var=.3, zc=ZC, point=.7):
    wf = wf or skirt_w(top, top - length, .6)
    for i in range(n):
        c = math.radians(a0 + (a1 - a0) * (i + .5) / n); L = length * (1 - var * random.random()); w = math.radians(a1 - a0) / n * .68; off = .012 * (i % 2); ph = random.random() * 6
        def strip(u, v, c=c, L=L, w=w, off=off, ph=ph):
            a = c + (u - .5) * 2 * w * (1 - point * v ** 2.5) + .06 * math.sin(v * 4 + ph) * v; r = flare * v ** 1.2 + off + .012 * math.cos((u - .5) * 3) * v
            return (math.sin(a) * (rx + r), top - L * v, zc + math.cos(a) * (rz + r))
        m.grid(strip, 2, 7, shade(mat, random.uniform(.7, 1.05)), wfn=wf)


def talons(m, s, L, mat=None, n=.1):
    mat = mat or M('#2a201c', .3, 0, 'bone')
    for i in range(4):
        z = -.058 + i * .021; o = (.012 if i in (1, 2) else 0)
        horn(m, [(s * .925, 1.432, z), (s * (.925 + n * .5 + o), 1.43, z), (s * (.925 + n + o), 1.395, z + (i - 1.5) * .006)], .0085, mat, 5, 6, bone=B['fing2' + L])


def bigpauldron(m, s, L, A, trim, kind, size=1.0):
    wf = lambda p: W(('ua' + L, .45), ('clav' + L, .55))
    with m.at(s * .285, 1.475, -.02, rz=-s * 24, s=size):
        prof = [(.185, -.13), (.2, -.08), (.205, -.02)] + [(math.cos(a) * .205, -.02 + math.sin(a) * .17) for a in np.linspace(.25, math.pi / 2, 7)]
        m.lathe(prof, A, 20, sz=1.08, cap=False, wfn=wf, smooth=70)
        m.lathe([(.17, -.12), (.18, .0), (.1, .1)], DARK, 12, sz=1.08, cap=False, wfn=wf)
        m.lathe([(.18, -.145), (.2, -.14), (.214, -.1), (.214, -.075), (.204, -.068)], trim, 20, sz=1.08, cap=False, wfn=wf)
        m.lathe([(.19, .045), (.196, .05), (.186, .068), (.178, .066)], shade(A, .75), 20, sz=1.08, cap=False, wfn=wf)
        for i in range(10):
            a = i / 10 * TAU; m.ball((math.sin(a) * .214, -.105, math.cos(a) * .214 * 1.08), .011, shade(trim, .8), 5, 3, wfn=wf)
        if kind == 'chaos':
            for i in range(5):
                a = math.radians(-70 + i * 35) * 1; x, z = s * math.cos(a) * .12, math.sin(a) * .13; h = .2 if i == 2 else .13
                horn(m, [(x, .08, z), (x * 1.25, .08 + h * .6, z * 1.2), (x * 1.6, .08 + h, z * 1.35)], .026, trim, 6, 7, wfn=wf)
            # fanged lower edge
            for i in range(7):
                a = math.radians(s * 90 - 75 + i * 25); x, z = math.sin(a) * .2, math.cos(a) * .215
                m.spike((x, -.13, z), (x * 1.08, -.2, z * 1.08), .018, trim, 4, wfn=wf)
        elif kind == 'quixos':
            if s < 0:
                m.weightfn = wf
                with m.at(-.2, -.01, 0, ry=-90, rx=-12): m.rosette((0, 0, 0), .15, GOLD, .15)
                m.weightfn = None
            else:
                for i in range(3): horn(m, [(.1, .08, (i - 1) * .09), (.14, .18, (i - 1) * .12), (.2, .24 - .05 * abs(i - 1), (i - 1) * .15)], .025, M('#6a5c4c', .5, 0, 'bone'), 6, 7, wfn=wf)
        else:
            m.weightfn = wf
            with m.at(s * .205, -.01, 0, ry=s * 90, rx=-12):
                if kind == 'inq': m.rosette((0, 0, 0), .14, trim, .15)
                else: m.skull((0, 0, 0), .09, trim)
            m.weightfn = None


@reg
def quixos(m):
    """Quixos: filthy ornate plate, warp-signs, a stolen rosette, antlers and a dirty head-cloth."""
    A = M('#ffffff', .5, .6, 'tintm'); trim = M('#7a6440', .5, 1, 'metal')
    powerarmour(m, A, trim, 'quixos')
    rag = cloth('#4a4036')
    tatters(m, rag, 1.0, .7, .255, .24, 12, .1, wf=skirt_w(1.0, .3, .7), var=.45)
    # cables at the throat
    for i in range(7):
        a = math.radians(-120 + i * 40); x, z = math.sin(a), math.cos(a)
        c = curve([(x * .07, 1.6, z * .08 + .01), (x * .12, 1.56, z * .13), (x * .17, 1.5, z * .17)], 10)
        m.tube(c, [.014 + .004 * (j % 2) for j in range(10)], RUBBER if i % 2 else BRONZE, 6, wfn=lambda p: W(('neck', sm(1.5, 1.6, p[1])), ('chest2', 1 - sm(1.5, 1.6, p[1]))))
    m.bone = B['head']
    # head-cloth
    rs = []
    for t in np.linspace(0, 1, 8):
        e = t * 1.5; y = 1.725 + math.sin(e) * .115 - (0 if t else .0); r = math.cos(e)
        rs.append([(x, yy + (.02 * math.cos(k / 20 * TAU) * (1 - t)) - .03 * max(0, -math.cos(k / 20 * TAU)) * (1 - t), z) for k, (x, yy, z) in enumerate(ring(y, .108 * r + .004, .132 * r + .004, 0, 360, 20, zc=.018, fold=.03, nf=7))])
    m.loft(rs, rag, cap=False, smooth=180)
    m.loft([[(x, yy + d + .02 * math.cos(k / 20 * TAU) - .03 * max(0, -math.cos(k / 20 * TAU)), z) for k, (x, yy, z) in enumerate(ring(1.725, .113, .137, 0, 360, 20, zc=.018))] for d in (-.005, .02)], shade(rag, .6), cap=False)
    for i in range(4):
        x = (i - 1.5) * .045
        m.grid(lambda u, v, x=x, i=i: (x + (u - .5) * .06 * (1 - .6 * v), 1.7 - v * (.2 + .05 * (i % 2)), -.11 - .06 * v), 1, 4, shade(rag, .8 + .1 * i))
    # rudimentary antlers
    H = grad(M('#8a7a64', .55, 0, 'bone'), 1.76, 2.0, .5, 1.2)
    for s in (-1, 1):
        horn(m, [(s * .05, 1.76, .09), (s * .08, 1.83, .1), (s * .14, 1.9, .07), (s * .17, 1.99, .02), (s * .16, 2.06, -.02)], .026, H, 7, 12, 1)
        horn(m, [(s * .1, 1.855, .09), (s * .1, 1.91, .14), (s * .09, 1.96, .16)], .015, H, 6, 6)
        horn(m, [(s * .155, 1.94, .05), (s * .22, 1.98, .06), (s * .26, 2.04, .05)], .014, H, 6, 6)
    m.cyl((.034, 1.688, .1), (.034, 1.688, .128), .024, .022, IRON, 10)
    m.ball((.034, 1.688, .128), .015, (*TINTG[:6], 1.0), 8, 4)
    m.bone = 0


def feather(m, L, w, mat, **k):
    """A leaf-shaped blade hanging down -Y from the origin."""
    V = [(0, 0, 0), (-w, -L * .3, 0), (w, -L * .3, 0), (0, -L * .35, w * .35), (-w * .7, -L * .65, 0), (w * .7, -L * .65, 0), (0, -L, w * .1), (0, -L * .35, -w * .2)]
    m.add(V, [(0, 1, 3), (0, 3, 2), (1, 4, 3), (3, 4, 6), (3, 6, 5), (3, 5, 2), (0, 7, 1), (0, 2, 7), (1, 7, 4), (7, 6, 4), (7, 5, 6), (7, 2, 5)], mat, flat=True, **k)


def bracer(m, s, L, mat, trim=None, x0=.57, x1=.74, r=.06):
    bn = B['fa' + L]; ln = x1 - x0
    with along(m, (s * x0, 1.412, -.024), (s * x1, 1.42, -.026)):
        f = Form([(0, r, r, 0), (ln * .3, r * 1.02, r, 0), (ln, r * .84, r * .84, 0)], 2.5)
        f.plate(m, 0, ln, mat, 0, rows=3, n=12, lip=.006, bone=bn)
        if trim:
            for y in (.012, ln - .03): f.plate(m, y, y + .016, trim, .004, rows=1, n=12, lip=.003, bone=bn)


HOST = [  # radius of the daemonhost bodies from y=.85 in 5 cm steps, every 15 degrees from the front
    (.146, .145, .150, .158, .178, .188, .195, .192, .192, .174, .164, .154, .154),
    (.148, .143, .150, .153, .177, .186, .194, .191, .191, .169, .165, .154, .156),
    (.150, .144, .149, .159, .174, .183, .193, .189, .189, .168, .163, .153, .154),
    (.151, .147, .149, .160, .171, .184, .193, .186, .185, .166, .159, .152, .151),
    (.149, .146, .149, .159, .168, .177, .185, .184, .181, .163, .159, .149, .146),
    (.146, .145, .150, .156, .162, .169, .185, .183, .180, .163, .155, .143, .141),
    (.144, .144, .149, .154, .161, .168, .183, .182, .181, .165, .157, .146, .142),
    (.142, .142, .149, .150, .163, .166, .183, .184, .186, .172, .161, .147, .144),
    (.137, .138, .147, .148, .168, .174, .191, .193, .196, .182, .167, .155, .150),
    (.132, .130, .139, .151, .175, .188, .201, .218, .209, .193, .175, .164, .156),
    (.122, .127, .134, .149, .180, .209, .220, .230, .230, .211, .184, .168, .159),
    (.098, .106, .118, .135, .167, .203, .214, .226, .230, .216, .186, .167, .159),
    (.080, .078, .100, .101, .138, .201, .209, .230, .229, .196, .178, .157, .152),
    (.066, .065, .065, .078, .093, .140, .184, .207, .192, .171, .141, .135, .130),
    (.105, .101, .072, .057, .061, .077, .098, .112, .114, .109, .104, .100, .101),
]


def fit(y, a, off=0):
    """Point on the surface of the bodies daemonhosts use."""
    a = (a + 180) % 360 - 180
    fy = min(len(HOST) - 1.001, max(0, (y - .85) / .05)); i = int(fy); t = fy - i
    fa = min(11.999, abs(a) / 15); j = int(fa); u = fa - j
    r = (HOST[i][j] * (1 - u) + HOST[i][j + 1] * u) * (1 - t) + (HOST[i + 1][j] * (1 - u) + HOST[i + 1][j + 1] * u) * t + off
    return (math.sin(math.radians(a)) * r, y, ZC + math.cos(math.radians(a)) * r)


def fitring(y, off, n=24, a0=0, a1=360):
    return [fit(y, a0 + (a1 - a0) * i / n, off) for i in range(n if a1 - a0 >= 360 else n + 1)]


# ------------------------------------------------------------------ garments
@reg
def greatcoat(m):
    """Eisenhorn's long black leather storm coat."""
    m.ao = .6
    skirt(m, LEATHB, 1.05, .3, .14, 6, 34, .06, trim=M('#3a2a20', .5, 0, 'leather'))
    shell(m, 1.03, 1.5, LEATHB, .012, 14, 346)
    for s in (1, -1):  # lapels
        e = [[(s * .05, 1.05, .19), (s * .09, 1.05, .185)], [(s * .06, 1.3, .185), (s * .13, 1.32, .16)], [(s * .07, 1.47, .13), (s * .15, 1.44, .12)]]
        m.loft(e, M('#241c18', .45, 0, 'leather'), closed=False, wfn=torso_w)
        for i in range(4): m.ball((s * .1, 1.1 + i * .07, .178 - i * .004), .011, GOLD, 6, 4, wfn=torso_w)
    # high collar
    m.loft([ring(1.47, .13, .115, 40, 320, 16), ring(1.56, .115, .11, 50, 310, 16), ring(1.62, .13, .125, 60, 300, 16)], LEATHB, closed=False, smooth=180, bone=B['chest2'])
    m.loft([ring(1.61, .132, .127, 60, 300, 16), ring(1.625, .133, .128, 60, 300, 16)], GOLD, closed=False, bone=B['chest2'])
    belt(m)
    m.tube([(-.17, 1.44, .1), (0, 1.25, .19), (.17, 1.05, .13)], .018, LEATHR, 6, sq=.4, up=(0, 0, 1), wfn=torso_w)
    m.bone = B['chest2']; m.rosette((.1, 1.37, .168), .1, GOLD, .2); m.seal((-.12, 1.33, .16), .05); m.bone = 0
    m.box((.2, .93, .06), (.05, .16, .1), LEATHR, b=.01, bone=0)


@reg
def mantle(m):
    """Fur mantle over the shoulders."""
    m.ao = .6
    fur = M('#3a302a', .95, 0, 'fur')
    wf = lambda p: W(('chest2', .7), ('clavL' if p[0] > 0 else 'clavR', .3))
    def at(a, t, o=0):
        front = max(0, math.cos(a))
        y = 1.565 - t * (.17 + .08 * front); e = math.sin(min(1, t * 1.15) * 1.75)
        rx = .115 + .185 * e + o; rz = .105 + .105 * e + o
        return (math.sin(a) * rx, y + .03 * math.sin(t * 3.1) , ZC - .01 + math.cos(a) * rz)
    m.grid(lambda u, v: at(math.radians(28 + 304 * u), v), 28, 6, shade(fur, .8), wfn=wf, solid=.025)
    # tufts break up the outline
    for i in range(90):
        a = math.radians(random.uniform(30, 330)); t = random.uniform(.2, .95)
        p = Vector(at(a, t, .0)); o = Vector((p.x, 0, p.z)).normalized(); L = random.uniform(.05, .08)
        q = Vector(at(a, t + .3, .012)) + Vector((0, -L * .4, 0)); mid = Vector(at(a, t + .15, .022))
        m.tube([tuple(p - o * .01), tuple(mid), tuple(q)], [.035, .03, .006], shade(fur, random.uniform(.85, 1.3)), 4, sq=.45, up=tuple(o), wfn=wf)


@reg
def coat(m):
    m.ao = .6
    skirt(m, TINTC, 1.04, .42, .11, 8, 30, .05, trim=shade(TINTC, .55))
    shell(m, 1.03, 1.49, TINTC, .012, 10, 350, 24, 7)
    for s in (1, -1):
        e = [[(s * .04, 1.12, .188), (s * .06, 1.12, .186)], [(s * .045, 1.3, .188), (s * .12, 1.33, .165)], [(s * .06, 1.47, .135), (s * .13, 1.45, .125)]]
        m.loft(e, shade(TINTC, .7), closed=False, wfn=torso_w)
        for i in range(3): m.ball((s * .085, 1.12 + i * .07, .18), .009, BRASS, 6, 4, wfn=torso_w)
    m.loft([ring(1.47, .125, .11, 35, 325, 16), ring(1.53, .112, .105, 40, 320, 16), ring(1.58, .118, .112, 48, 312, 16)], shade(TINTC, .8), closed=False, smooth=180, bone=B['chest2'])
    belt(m, LEATH, BRASS)
    both(lambda s, L: bracer(m, s, L, shade(TINTL, .7), None, .66, .75, .058))


@reg
def robe(m):
    m.ao = .6
    skirt(m, TINTC, 1.06, .06, .16, 0, 0, .07, trim=shade(TINTC, .6), follow=.55)
    shell(m, 1.04, 1.5, TINTC, .015, n=24, rows=7)
    cord = M('#7a6444', .9, 0, 'cloth')
    m.tube(ring(1.03, .222, .186, n=24), .016, cord, 6, closed=True, bone=0)
    for dx, L in ((.1, .4), (.13, .32)): m.tube([(.11, 1.03, .18), (.12 + dx * .2, .9, .21), (.1 + dx * .4, 1.03 - L, .25)], .01, cord, 5, wfn=skirt_w(1.06, .06, .55))
    # stole
    st = cloth('#a89c80')
    for s in (1, -1):
        a0, a1 = (9, 24) if s > 0 else (-24, -9)
        shell(m, 1.05, 1.47, st, .022, a0, a1, 2, 6)
        wf = skirt_w(1.06, .06, .55)
        def band(t0, t1, o, rr, a0=a0, a1=a1): return [ring(1.06 - t, .212 + .16 * t ** 1.1 + o, .185 + .144 * t ** 1.1 + .012 * t + o, a0, a1, 2) for t in np.linspace(t0, t1, rr)]
        m.loft(band(0, .7, 0, 8), st, closed=False, wfn=wf)
        m.loft(band(.62, .7, .004, 2), BRASS, closed=False, wfn=wf)
    # shoulder cape
    m.loft([ring(1.53, .11, .105, n=24), ring(1.49, .2, .15, n=24), ring(1.42, .27, .2, n=24, fold=.02, nf=12), ring(1.36, .285, .215, n=24, fold=.04, nf=12)], shade(TINTC, .8), cap=False, smooth=180,
           wfn=lambda p: W(('chest2', .75), ('clavL' if p[0] > 0 else 'clavR', .25)))
    def arm(s, L):
        with along(m, (s * .5, 1.415, -.025), (s * .73, 1.415, -.025)):
            m.loft([[(math.sin(a) * r * (1 + .06 * t * math.sin(a * 6)), t * .23, math.cos(a) * r * (1 + .06 * t * math.sin(a * 6))) for a in np.linspace(0, TAU, 14, endpoint=False)] for t, r in ((0, .066), (.4, .075), (.8, .095), (1, .105))], TINTC, cap=False, smooth=180, bone=B['fa' + L])
            m.lathe([(.103, .205), (.108, .232)], shade(TINTC, .6), 14, cap=False, bone=B['fa' + L])
    both(arm)


@reg
def gown(m):
    m.ao = .6
    skirt(m, TINTC, 1.08, .04, .2, 0, 0, .08, trim=GOLD, follow=.5)
    m.loft([ring(1.05, .212, .178), ring(1.1, .208, .172)], GOLD, cap=False, bone=0)


@reg
def hood(m):
    m.ao = .5; m.bone = B['head']
    rs = []
    for t in np.linspace(0, 1, 9):
        y = 1.56 + t * .32; r = .135 * math.sin(min(1, (1 - t) * 1.25 + .02) * math.pi / 2) + .0
        r = max(r, .01) * (1 + .15 * (1 - t)); g = max(1.5, 62 * (1 - sm(.6, .9, t)))
        rs.append(ring(y, r * .98, r * 1.15, g, 360 - g, 16, zc=.0 - .05 * t))
    m.loft(rs, TINTC, closed=False, smooth=180)
    m.loft([ring(1.6, .12, .13, 40, 320, 16, zc=.01), ring(1.52, .17, .15, 20, 340, 16), ring(1.43, .27, .2, 10, 350, 16, fold=.04)], TINTC, closed=False, smooth=180, bone=B['chest2'])


@reg
def cape(m):
    m.ao = .5
    rs = []
    for t in np.linspace(0, 1, 10):
        y = 1.5 - t * 1.25; w = .2 + .2 * t; d = .13 + .12 * t
        rs.append([(math.sin(a) * w * (1 + .05 * t * math.sin(a * 9)), y, -.02 - .1 * t + math.cos(a) * d * (1 + .12 * t * math.sin(a * 9))) for a in np.linspace(math.radians(100 + 15 * t), math.radians(260 - 15 * t), 19)])
    m.loft(rs, TINTC, closed=False, smooth=180, wfn=cape_w)
    for s in (1, -1): m.ball((s * .15, 1.47, .09), .025, GOLD, 8, 5, bone=B['chest2'])


@reg
def carapace(m):
    """Flak / carapace armour for soldiers and arbitrators."""
    m.ao = .7
    A = M('#ffffff', .48, .3, 'tint'); A2 = shade(A, .75)
    F = Form([(y, rx + .005, rz + .005, ZC, .012 if 1.2 < y < 1.45 else 0) for y, rx, rz in TP], 2.3)
    F.plate(m, 1.2, 1.47, A, lambda t: .018 + .012 * math.sin(t * 3), -72, 72, 12, 5, wfn=torso_w)
    F.plate(m, 1.15, 1.47, A2, .022, 108, 252, 10, 4, wfn=torso_w)
    for i in range(3):
        y = 1.04 + i * .055; F.plate(m, y, y + .058, A2 if i % 2 else shade(A, .88), lambda t: .03 - .012 * t, -55, 55, 8, 1, lip=.006, wfn=torso_w)
    for s in (-1, 1):
        m.tube(curve([F.pt(1.44, s * 35, .02), (s * .14, 1.52, .0), F.pt(1.44, s * 145, .02)], 8), .025, LEATHB, 6, sq=.4, wfn=torso_w)
        F.plate(m, 1.2, 1.3, LEATHB, .015, *((70, 110) if s > 0 else (-110, -70)), n=3, rows=1, wfn=torso_w)
    m.loft([ring(1.46, .15, .13, 0, 360, 16), ring(1.5, .13, .12, 0, 360, 16), ring(1.535, .118, .112, 0, 360, 16)], A2, cap=False, bone=B['chest2'])
    m.bone = B['chest2']
    with F.on(m, 1.35, 0, .034): m.aquila((0, 0, 0), .085, GOLD, .15)
    m.bone = 0
    belt(m, LEATHB, BRASS, 1.0)
    for a in (-60, -30, 30, 60, 150, 210):
        r = math.radians(a)
        with m.at(math.sin(r) * .23, .99, ZC + math.cos(r) * .19, ry=a):
            m.box((0, 0, 0), (.07, .09, .04), LEATH, b=.008, bone=0); m.box((0, .028, .004), (.074, .036, .042), LEATHB, b=.005, bone=0)
    def side(s, L):
        pauldron(m, s, L, A, shade(A, .6), .85, 1)
        bracer(m, s, L, A, A2, .56, .73, .066)
        with m.at(s * .09, .5, .085): m.prism([(-.055, .05), (0, .075), (.055, .05), (.05, -.04), (0, -.07), (-.05, -.04)], .04, A, b=.012, bone=B['sh' + L])
        f = Form([(.15, .07, .075, -.03), (.33, .082, .09, -.035, .01), (.45, .075, .08, -.02)], 2.4, s * .09)
        f.plate(m, .16, .44, shade(A, .85), 0, -110, 110, 10, 3, bone=B['sh' + L])
    both(side)


@reg
def helmet(m):
    m.ao = .5; m.bone = B['head']
    A = M('#ffffff', .45, .35, 'tint')
    with m.at(0, 1.71, .025):
        m.lathe([(.128, -.06), (.13, 0)] + [(math.cos(a) * .13, math.sin(a) * .14) for a in np.linspace(.3, math.pi / 2, 6)], A, 16, sz=1.18, cap=False, smooth=70)
        m.lathe([(.15, -.03), (.13, -.01)], shade(A, .8), 16, sz=1.18, cap=False)
        m.box((0, .06, .15), (.03, .04, .01), GOLD, b=0)


@reg
def visorhelm(m):
    """Enclosed janissary / arbitrator helm."""
    m.ao = .5; m.bone = B['head']
    A = M('#ffffff', .4, .4, 'tint')
    with m.at(0, 1.69, .03):
        m.lathe([(.1, -.14), (.125, -.08), (.132, 0)] + [(math.cos(a) * .132, math.sin(a) * .15) for a in np.linspace(.3, math.pi / 2, 6)], A, 16, sz=1.2, smooth=70)
        m.lathe([(.136, -.01), (.134, .035)], TINTG, 10, arc=120, a0=-60, sz=1.2, cap=False)
        m.box((0, -.08, .15), (.08, .07, .05), DARK, b=.012)
        for s in (-1, 1): m.cyl((s * .04, -.09, .15), (s * .07, -.11, .19), .022, .022, IRON, 8)


@reg
def mask(m):
    m.ao = .4; m.bone = B['head']
    with m.at(0, 1.64, .1):
        m.ball((0, 0, .02), (.075, .06, .06), RUBBER, 10, 6)
        m.cyl((0, -.02, .06), (0, -.05, .12), .03, .035, IRON, 10)
        for s in (-1, 1): m.cyl((s * .035, .05, .0), (s * .035, .05, .035), .024, .024, TINTG, 10)


@reg
def pauldrons(m):
    m.ao = .5
    both(lambda s, L: pauldron(m, s, L, TINTM, GOLD, 1.0, 2))


@reg
def inquisitor(m):
    """Ornate single pauldron, gorget and seals."""
    m.ao = .5
    pauldron(m, 1, 'L', TINTM, GOLD, 1.15, 2)
    m.weightfn = lambda p: W(('uaL', .65), ('clavL', .35))
    with m.at(.215, 1.455, -.02, rz=-28, s=1.15):
        with m.at(.118, .01, 0, ry=90, rx=-15): m.rosette((0, 0, 0), .09, GOLD, .2)
    m.weightfn = None
    m.bone = B['chest2']; m.seal((-.13, 1.4, .155), .06, 10); m.bone = 0
    both(lambda s, L: bracer(m, s, L, TINTM, GOLD, .58, .74, .062))


@reg
def halo(m):
    m.ao = 0; m.bone = B['chest2']
    with m.at(0, 1.72, -.16):
        with m.at(rx=90): m.torus((0, 0, 0), .2, .012, GOLD, 28, 5)
        for i in range(18):
            a = i / 18 * TAU; L = .32 if i % 2 else .26
            m.spike((math.cos(a) * .2, math.sin(a) * .2, 0), (math.cos(a) * L, math.sin(a) * L, 0), .014, GOLD, 4)
    m.cyl((0, 1.4, -.16), (0, 1.53, -.16), .015, .015, GOLD, 6)


@reg
def mitre(m):
    m.ao = .4; m.bone = B['head']
    with m.at(0, 1.76, .02):
        m.lathe([(.105, -.03), (.11, .05), (.1, .2), (.05, .32), (0, .36)], CREAM, 12, sz=1.15, smooth=60)
        m.lathe([(.112, -.03), (.114, .03)], GOLD, 12, sz=1.15, cap=False)
        m.box((0, .15, .118), (.025, .22, .02), GOLD, b=0)


@reg
def cap(m):
    m.ao = .4; m.bone = B['head']
    with m.at(0, 1.77, .025):
        m.lathe([(.105, -.02), (.108, .03), (.14, .08), (.0, .1)], TINTC, 14, sz=1.15)
        m.lathe([(.109, -.02), (.111, .015)], DARK, 14, sz=1.15, cap=False)
        m.lathe([(.17, -.03), (.105, -.01)], RUBBER, 8, arc=120, a0=-60, sz=1.2, cap=False)
        m.box((0, .05, .14), (.03, .03, .01), GOLD, b=0)


@reg
def goggles(m):
    """Aemos's heavy augmetic spectacles."""
    m.ao = 0; m.bone = B['head']
    for s in (-1, 1):
        m.cyl((s * .034, 1.688, .118), (s * .034, 1.688, .14), .024, .022, BRASS, 10)
        m.cyl((s * .034, 1.688, .139), (s * .034, 1.688, .143), .017, .017, glow('#7fd0ff', .5), 10)
    m.loft([ring(1.68, .095, .125, 30, 330, 14, zc=.03), ring(1.70, .095, .125, 30, 330, 14, zc=.03)], LEATHB, closed=False)


@reg
def augmetic(m):
    """An augmetic eye set into a fitted plate over the left temple."""
    m.ao = .3; m.bone = B['head']
    def pl(u, v):
        a = math.radians(8 + 95 * u); y = 1.665 + v * (.085 - .03 * u) + .01 * u
        r = 1 - .12 * (v - .3) ** 2 * 3
        return (math.sin(a) * .1 * r + .004, y, .025 + math.cos(a) * (.118 - .012 * v) * r)
    m.grid(pl, 8, 4, IRON)
    m.grid(lambda u, v: tuple(c * (1.03 if i != 1 else 1) for i, c in enumerate(pl(u, .1 + .15 * v))), 8, 1, BRASS)
    m.cyl((.034, 1.688, .115), (.034, 1.688, .15), .021, .018, STEEL, 12)
    m.cyl((.034, 1.688, .148), (.034, 1.688, .153), .019, .019, DARK, 12)
    m.ball((.034, 1.688, .153), (.012, .012, .006), glow('#ff3020', 1), 10, 5)
    m.cyl((.09, 1.69, .02), (.112, 1.69, .02), .028, .024, STEEL, 10)
    for i in range(2): m.tube(curve([(.105, 1.68 - i * .02, .0), (.11, 1.62, -.05 - i * .02), (.07, 1.53, -.1)], 8), .007, RUBBER if i else BRASS, 5)


@reg
def braces(m):
    """The crude walking frame of Eisenhorn's last hunt."""
    m.ao = .4
    def side(s, L):
        x = s * .19
        m.cyl((x, .92, 0), (x * .95, .52, 0), .018, .018, STEEL, 6, bone=B['th' + L])
        m.cyl((x * .95, .5, 0), (x * .9, .1, -.02), .018, .016, STEEL, 6, bone=B['sh' + L])
        m.cyl((x * .85, .5, 0), (x * 1.1, .5, 0), .045, .045, IRON, 10, bone=B['sh' + L])
        for y, bn in ((.72, 'th'), (.3, 'sh')):
            m.lathe([(.095, y - .02), (.095, y + .02)], IRON, 10, c=(s * .09, 0, -.01 if y < .5 else .0), cap=False, bone=B[bn + L])
    both(side)
    m.box((0, 1.05, -.2), (.2, .16, .1), IRON, b=.02, bone=0)
    for i in range(4):
        x = (i - 1.5) * .025
        m.tube([(x, 1.76, -.07), (x, 1.66, -.14), (x, 1.5, -.19), (x * 2, 1.1, -.22)], .009, STEEL, 5, wfn=lambda p: W(('head', sm(1.5, 1.65, p[1])), ('chest2', 1 - sm(1.5, 1.65, p[1]))))


@reg
def horns(m):
    """The nub horns a daemon grows in its host."""
    m.ao = .3; m.bone = B['head']
    H = grad(M('#cdbfa4', .35, 0, 'bone'), 1.75, 1.88, .35, 1.1)
    for s in (-1, 1):
        horn(m, [(s * .042, 1.745, .085), (s * .055, 1.79, .108), (s * .066, 1.835, .1), (s * .07, 1.87, .07)], .02, H, 8, 10, 1)


@reg
def bighorns(m):
    m.ao = .3; m.bone = B['head']
    H = grad(M('#4a3a30', .4, 0, 'bone'), 1.75, 2.0, .5, 1.8)
    for s in (-1, 1):
        horn(m, [(s * .05, 1.75, .05), (s * .13, 1.8, .0), (s * .2, 1.86, -.06), (s * .22, 1.97, -.04), (s * .19, 2.05, .04)], .036, H, 8, 16, 1)


@reg
def chains(m):
    """Cherubael's binding chains, manacles and wards."""
    m.ao = .3
    G = (*TINTG[:6], .7)
    for sgn in (1, -1):
        pts = [fit(1.27 + .16 * math.cos(math.radians(a)) * sgn, a + 25, .016) for a in np.linspace(0, 360, 48)]
        chain(m, pts, .04, .007, IRON, wfn=torso_w)
    chain(m, [fit(1.06 + .015 * math.sin(a * .05), a, .045) for a in np.linspace(0, 362, 40)], .04, .007, IRON, bone=0)
    for a, L in ((40, .5), (-55, .38), (160, .55)):
        p = Vector(fit(1.05, a, .05)); o = Vector((p.x, 0, p.z)).normalized()
        chain(m, [tuple(p + o * (.01 + .12 * t) + Vector((0, -L * t, 0))) for t in np.linspace(0, 1, 6)], .038, .0065, IRON, wfn=skirt_w(1.03, .3, .5))
    with m.at(*fit(1.27, 25, .03), ry=25):
        m.weightfn = torso_w
        with m.at(rx=90): m.torus((0, 0, 0), .035, .01, BRASS, 12, 5); m.cyl((0, -.005, 0), (0, .008, 0), .026, .026, G, 10)
        m.weightfn = None
    m.lathe([(.085, 1.515), (.1, 1.52), (.098, 1.56), (.085, 1.565)], IRON, 16, c=(0, 0, -.012), cap=False, bone=B['neck'])
    for i in range(6):
        a = i / 6 * TAU; m.box((math.sin(a) * .1, 1.54, -.012 + math.cos(a) * .1), (.012, .022, .012), G, b=0, bone=B['neck'])
    m.weightfn = torso_w; m.seal(fit(1.36, -35, .02), .05, 8); m.seal(fit(1.2, 40, .02), .045, -12); m.weightfn = None
    def arm(s, L):
        with along(m, (s * .66, 1.415, -.025), (s * .73, 1.42, -.025)):
            m.lathe([(.055, 0), (.066, .006), (.062, .064), (.052, .07)], IRON, 12, cap=False, bone=B['fa' + L])
            m.lathe([(.0665, .03), (.0655, .04)], G, 12, cap=False, bone=B['fa' + L])
        chain(m, [(s * .7, 1.36, -.02), (s * .76, 1.32, -.02), (s * .86, 1.3, -.01), (s * .95, 1.3, 0)], .036, .006, IRON, bone=B['fa' + L])
    both(arm)


@reg
def host(m):
    """What a daemonhost wears: a wrapped girdle, long tatters of dark silk, a sash, gilt bands and talons."""
    m.ao = .5
    G = (*TINTG[:6], .8)
    m.loft([fitring(y, o) for y, o in ((.86, .0), (.9, .012), (1.0, .012), (1.1, .008), (1.12, -.005))], shade(TINTC, .8), cap=False, smooth=180, wfn=torso_w)
    for i in range(3):
        y = .98 + i * .042
        m.loft([[(x, yy + .012 * math.sin(k * .8 + i * 2), z) for k, (x, yy, z) in enumerate(fitring(y + d, o))] for d, o in ((0, .01), (.022, .028), (.048, .014))], shade(TINTC, 1.3 - i * .15), cap=False, smooth=180, bone=0)
    m.loft([fitring(1.105, .012), fitring(1.112, .02), fitring(1.125, .02), fitring(1.13, .005)], GOLD, cap=False, bone=0)
    with m.at(*fit(1.04, 0, .035)):
        m.prism([(0, .07), (.05, 0), (0, -.09), (-.05, 0)], .02, GOLD, b=.005)
        m.prism([(0, .035), (.022, 0), (0, -.045), (-.022, 0)], .03, G)
    wf = skirt_w(1.0, .1, .55)
    m.loft([ring(.99 - t * .72, .2 + .07 * t, .165 + .07 * t, 0, 360, 24, fold=.07 * t, nf=12) for t in np.linspace(0, 1, 7)], shade(TINTC, .6), cap=False, smooth=180, wfn=wf)
    tatters(m, TINTC, 1.0, 1.05, .212, .18, 14, .15, wf=wf, var=.3)
    for a in (0, 180):
        def fall(u, v, a=a, w=1.0, o=0):
            an = math.radians(a + (u - .5) * 34 * w * (1 - .5 * v ** 3)); r = .03 + .16 * v ** 1.2 + o
            return (math.sin(an) * (.212 + r), 1.0 - 1.08 * v, ZC + math.cos(an) * (.18 + r))
        m.grid(lambda u, v: fall(u, v, w=1.12), 4, 8, BRASS, wfn=wf)
        m.grid(lambda u, v: fall(u, v * .97, o=.006), 4, 8, shade(TINTC, 1.3), wfn=wf)
    # a sash from the left shoulder to the right hip
    sw = lambda p: W(('clavL', .5), ('chest2', .5)) if p[1] > 1.46 else torso_w(p)
    path = [fit(1.1 + .36 * t, -50 + 100 * t, .014) for t in np.linspace(0, 1, 9)] + [(.13, 1.515, -.02)] + [fit(1.46 - .36 * t, 130 + 100 * t, .014) for t in np.linspace(0, 1, 9)]
    path = [Vector(p) for p in curve(path, 28)]
    def sash(u, v, w=.075, o=0):
        f = v * (len(path) - 1.001); i = int(f); p = path[i].lerp(path[i + 1], f - i); d = (path[i + 1] - path[i]).normalized()
        n = Vector((p.x, max(0, p.y - 1.4) * 2.5, p.z - ZC)).normalized(); sd = d.cross(n).normalized()
        return tuple(p + sd * (u - .5) * w + n * (o + .006 * math.sin(u * 9 + v * 20)))
    m.grid(lambda u, v: sash(u, v, .1, .004), 4, 27, BRASS, wfn=sw)
    m.grid(lambda u, v: sash(u, v, .084, .01), 4, 27, shade(TINTC, 1.2), wfn=sw)
    # collar of gilt
    m.loft([[(math.sin(a) * rx, y - dr * max(0, math.cos(a)) ** 2, -.015 + math.cos(a) * rz) for a in np.linspace(0, TAU, 24, endpoint=False)] for rx, rz, y, dr in ((.085, .09, 1.535, 0), (.1, .1, 1.52, .01), (.125, .108, 1.5, .035), (.14, .112, 1.485, .06))], GOLD, cap=False, smooth=180, bone=B['chest2'])
    m.bone = B['chest2']
    with m.at(0, 1.415, .112, rx=-25):
        m.prism([(0, .03), (.022, 0), (0, -.05), (-.022, 0)], .015, GOLD, b=.004); m.ball((0, -.005, .01), (.009, .016, .008), G, 8, 5)
    m.bone = 0
    def arm(s, L):
        bracer(m, s, L, shade(TINTL, 1.1), GOLD, .6, .74, .058)
        with along(m, (s * .36, 1.41, -.025), (s * .4, 1.41, -.025)): m.lathe([(.062, 0), (.07, .01), (.07, .03), (.062, .04)], GOLD, 14, cap=False, bone=B['ua' + L])
        talons(m, s, L)
    both(arm)


@reg
def spikes(m):
    m.ao = .3
    H = M('#8a7c66', .5, 0, 'bone')
    for i in range(6):
        y = 1.1 + i * .07; _, rz = tp(y); L = .12 + .05 * math.sin(i * 1.3)
        horn(m, [(0, y, -rz + .03), (0, y + .03, -rz - L * .5), (0, y + .1, -rz - L)], .026, H, 6, 7, bone=B['chest' if y < 1.3 else 'chest2'])
    both(lambda s, L: [horn(m, [(s * (.2 + .05 * i), 1.47, -.02), (s * (.22 + .07 * i), 1.56, -.03), (s * (.27 + .09 * i), 1.64 - .04 * i, -.06)], .024, H, 6, 7, bone=B['ua' + L]) for i in range(2)])


def powerarmour(m, A, trim, kind='loyal'):
    m.ao = .7
    chaos = kind in ('chaos', 'quixos'); G = (*TINTG[:6], .8)
    A2, A3, J = shade(A, .78), shade(A, .55), M('#1c1b1c', .6, .3, 'metal')
    # undersuit
    F = Form([(.84, .17, .14, .0, 0), (.95, .215, .175, .0, 0), (1.08, .205, .17, .01, 0), (1.18, .225, .185, .015, .01), (1.3, .275, .215, .02, .03), (1.4, .285, .21, .015, .03), (1.48, .24, .18, .0, .01), (1.54, .15, .14, .0, 0)], 2.6)
    F.body(m, J, 16, 10, wfn=torso_w)
    # breastplate and backplate
    F.plate(m, 1.2, 1.53, A, lambda t: .012 + .018 * math.sin(min(1, t * 1.3) * 1.6), -100, 100, 18, 7, wfn=torso_w)
    F.plate(m, 1.15, 1.53, A2, .015, 95, 265, 12, 5, wfn=torso_w)
    F.plate(m, 1.19, 1.225, trim, .03, -100, 100, 18, 1, lip=.006, wfn=torso_w)
    F.plate(m, 1.27, 1.4, A2, .036, 48, 92, 6, 3, wfn=torso_w); F.plate(m, 1.27, 1.4, A2, .036, -92, -48, 6, 3, wfn=torso_w)
    # abdominal lames
    for i in range(3):
        y = 1.06 + i * .048; F.plate(m, y, y + .055, A2 if i % 2 else A3, lambda t: .03 - .015 * t, -62, 62, 10, 1, lip=.006, wfn=torso_w)
    # ribbed cables at the flanks
    for s in (-1, 1):
        for j in range(2):
            c = curve([F.pt(1.24, s * (70 + j * 14), .02), F.pt(1.14, s * (78 + j * 12), .045), F.pt(1.04, s * (60 + j * 14), .02)], 12)
            m.tube(c, [.017 + .004 * (i % 2) for i in range(12)], RUBBER, 6, wfn=torso_w)
    # gorget
    m.loft([sring(1.49, .2, .185, 2.4, 50, 310, 14, .0), sring(1.56, .185, .175, 2.4, 55, 305, 14, .0), sring(1.6, .17, .165, 2.4, 60, 300, 14, -.005)], A2, closed=False, bone=B['chest2'])
    m.loft([sring(1.595, .176, .171, 2.4, 60, 300, 14, -.005), sring(1.615, .172, .168, 2.4, 60, 300, 14, -.005)], trim, closed=False, bone=B['chest2'])
    m.loft([sring(1.5, .19, .18, 2.4, -55, 55, 8, .0), sring(1.55, .15, .15, 2.4, -55, 55, 8, .0)], A3, closed=False, bone=B['chest2'])
    # belt, buckle, codpiece, tassets
    F.plate(m, .99, 1.06, LEATHB, .025, rows=1, bone=0)
    F.plate(m, 1.055, 1.07, trim, .03, rows=1, lip=.004, bone=0)
    m.bone = 0
    with F.on(m, 1.025, 0, .035):
        m.box((0, 0, 0), (.11, .09, .03), trim, b=.01)
        if chaos: m.skull((0, 0, .02), .06, BONE)
        else: m.box((0, 0, .018), (.05, .05, .01), A3, b=.005)
    with m.at(0, .9, .17, rx=-8):
        m.prism([(-.09, .09), (.09, .09), (.07, -.04), (0, -.12), (-.07, -.04)], .05, A, b=.012)
        m.prism([(-.012, .07), (.012, .07), (.012, -.06), (0, -.09), (-.012, -.06)], .065, trim)
    for a in (55, -55, 125, -125):
        with F.on(m, 1.02, a, .04): m.box((0, 0, 0), (.07, .08, .045), LEATH, b=.01); m.box((0, .025, .004), (.074, .035, .048), LEATHB, b=.006)
    m.bone = B['chest2']
    if kind == 'chaos':
        with F.on(m, 1.35, 0, .04):
            for i in range(8):
                with m.at(rz=i * 45): m.prism([(-.012, .03), (.012, .03), (.012, .1), (.03, .1), (0, .15 if i % 2 == 0 else .12), (-.03, .1), (-.012, .1)], .015, trim)
            m.skull((0, 0, .02), .1, BONE)
            for s in (-1, 1): m.ball((s * .017, -.002, .058), .008, G, 5, 3)
        for s in (-1, 1):
            with F.on(m, 1.335, s * 70, .04):
                for i in range(3):
                    with m.at((i - 1) * .035, 0, 0, rz=20 * (i - 1)): m.box((0, 0, 0), (.008, .06 - .015 * (i % 2), .008), G, b=0)
    elif kind == 'quixos':
        with F.on(m, 1.35, 0, .04):
            with m.at(rx=90):
                for i in range(3):
                    with m.at(ry=i * 120): m.torus((0, 0, 0), .075, .007, G, 8, 4, arc=85)
            m.prism([(0, .1), (.03, 0), (0, -.1), (-.03, 0)], .012, trim)
            m.ball((0, 0, .008), (.016, .03, .01), G, 8, 5)
            for s in (-1, 1): m.box((s * .06, 0, 0), (.07, .008, .01), G, b=0)
    else:
        with F.on(m, 1.365, 0, .035, rx=-6): m.aquila((0, 0, 0), .17, trim, .14)
        with F.on(m, 1.3, -30, .04): m.seal((0, 0, 0), .06, 8)
    # power plant
    with m.at(0, 1.36, -.3):
        m.box((0, 0, 0), (.36, .4, .18), A2, b=.035, seg=2, taper=(1.15, 1))
        m.box((0, .05, -.1), (.2, .22, .05), A3, b=.015)
        for i in range(4): m.box((0, .12 - i * .045, -.128), (.15, .018, .01), glow('#ff8a40', .35) if kind != 'quixos' else G, b=0)
        m.cyl((0, -.2, -.02), (0, -.27, -.02), .07, .05, J, 10)
        for s in (-1, 1):
            m.ball((s * .2, .17, -.02), .085, A, 12, 8)
            d = Vector((s * .5, .8, -.25)).normalized(); o = Vector((s * .2, .17, -.02))
            with along(m, o, o + d * .2):
                m.lathe([(.06, 0), (.055, .1), (.075, .17), (.08, .2), (.065, .2), (.05, .15)], A2, 12, cap=False)
                m.lathe([(.078, .165), (.084, .175), (.085, .195), (.08, .2)], trim, 12, cap=False)
                m.cyl((0, .15, 0), (0, .16, 0), .05, .05, glow('#ff7a30', .5), 10)
            if kind == 'chaos':
                horn(m, [(s * .08, .18, -.05), (s * .1, .4, -.1), (s * .16, .62, -.12)], .022, IRON, 6, 8)
                m.skull((s * .12, .45, -.1), .09, BONE, s * 20)
    m.bone = 0

    def side(s, L):
        bigpauldron(m, s, L, A, trim, kind)
        ua, fa, hd = B['ua' + L], B['fa' + L], B['hand' + L]
        with along(m, (s * .24, 1.43, -.025), (s * .5, 1.43, -.025)):
            f = Form([(0, .085, .085, 0), (.13, .09, .09, 0), (.26, .075, .075, 0)], 2.4)
            f.body(m, J, 10, 3, bone=ua); f.plate(m, .06, .22, A, .012, rows=3, n=14, bone=ua)
        m.ball((s * .5, 1.43, -.025), .078, J, 10, 6, bone=fa)
        m.ball((s * .5, 1.43, -.09), (.06, .06, .03), A2, 10, 6, bone=fa)
        with along(m, (s * .5, 1.43, -.025), (s * .77, 1.43, -.025)):
            f = Form([(0, .08, .08, 0), (.08, .098, .095, 0), (.2, .085, .082, 0), (.27, .078, .075, 0)], 2.6)
            f.body(m, A, 14, 6, bone=fa)
            f.plate(m, .22, .27, trim, .008, rows=1, n=14, lip=.005, bone=fa)
            f.plate(m, .05, .2, A2, .012, -60, 60, 6, 3, bone=fa)
            if kind == 'chaos':
                for i in range(2): horn(m, [(0, .08 + i * .08, -.09), (0, .06 + i * .08, -.14), (0, .0 + i * .08, -.18)], .018, trim, 5, 5, bone=fa)
        # gauntlet
        m.box((s * .815, 1.43, -.025), (.1, .075, .115), A2, b=.02, seg=2, bone=hd)
        m.box((s * .815, 1.47, -.025), (.08, .02, .1), A, b=.008, bone=hd)
        for i in range(4):
            z = -.068 + i * .029
            m.box((s * .885, 1.425, z), (.05, .04, .026), A3, b=.008, bone=B['fing' + L])
            m.box((s * .93, 1.42, z), (.045, .034, .024), A3, b=.008, bone=B['fing2' + L])
        m.box((s * .82, 1.41, .045), (.06, .035, .03), A3, b=.008, bone=hd)
        # legs
        th, sh, ft = B['th' + L], B['sh' + L], B['ft' + L]; x = s * .115
        f = Form([(.5, .09, .1, 0), (.7, .115, .125, .005, .01), (.92, .12, .13, 0)], 2.5, x)
        f.body(m, J, 10, 4, bone=th)
        f.plate(m, .56, .9, A, .012, -130, 130, 14, 4, bone=th)
        f.plate(m, .6, .88, A2, .008, 125, 235, 6, 2, bone=th)
        with f.on(m, .86, s * 80, .03, rx=-10):
            m.prism([(-.09, .1), (.09, .1), (.08, -.08), (0, -.13), (-.08, -.08)], .025, A2, b=.008, bone=th)
            m.prism([(-.09, .1), (.09, .1), (.09, .075), (-.09, .075)], .035, trim, bone=th)
        m.ball((x, .5, 0), .095, J, 10, 6, bone=sh)
        with m.at(x, .51, .1):
            m.prism([(-.075, .06), (0, .1), (.075, .06), (.065, -.05), (0, -.1), (-.065, -.05)], .06, A, b=.018, bone=sh)
            m.prism([(-.03, .03), (0, .05), (.03, .03), (0, -.05)], .08, trim, bone=sh)
        f = Form([(.1, .105, .12, -.01, .01), (.2, .1, .115, -.01, .015), (.36, .115, .13, -.015, .02), (.47, .1, .11, 0, .01)], 2.5, x)
        f.body(m, A, 14, 6, bone=sh)
        f.plate(m, .1, .16, trim, .01, rows=1, n=14, lip=.006, bone=sh)
        f.plate(m, .2, .42, A2, .01, -35, 35, 5, 3, bone=sh)
        m.hull([(-.14, .07, .05, .06, x), (-.1, .095, .075, .075, x), (.02, .1, .075, .075, x), (.14, .1, .055, .055, x), (.22, .085, .04, .04, x), (.25, .05, .025, .03, x)], A2, 12, 3, bone=ft)
        m.hull([(.1, .104, .06, .058, x), (.16, .103, .056, .055, x), (.23, .088, .043, .042, x), (.262, .05, .026, .03, x)], A, 12, 3, bone=ft)
        m.box((x, .012, .05), (.2, .025, .38), J, b=.008, bone=ft)
    both(side)


def astartes_helm(m, A, trim, chaos=False):
    m.bone = B['head']
    with m.at(0, 1.7, .03):
        f = Form([(-.15, .09, .11, 0), (-.08, .125, .15, .005), (.02, .135, .16, 0), (.1, .12, .145, -.005), (.15, .08, .1, -.01), (.175, .02, .03, -.01)], 2.3)
        f.body(m, A, 18, 9, smooth=70)
        # brow
        f.plate(m, .035, .075, shade(A, .85), lambda t: .016 - .01 * t, -75, 75, 12, 1, lip=.006)
        # snout
        m.hull([(.08, .085, .07, -.06), (.15, .07, .065, -.07), (.2, .045, .05, -.085), (.225, .03, .035, -.095)], A, 12, 3.2, smooth=50)
        for i in range(4):
            x = (i - 1.5) * .016
            m.box((x, -.09, .222 - abs(x) * .3), (.008, .05, .02), DARK, b=0)
        m.box((0, -.02, .17), (.03, .07, .05), shade(A, .85), b=.008, taper=(.7, .6))
        for s in (-1, 1):
            with m.at(s * .058, .012, .15, ry=s * 22, rz=s * 14):
                m.prism([(-.04, -.016), (.04, -.012), (.035, .016), (-.035, .014)], .03, DARK)
                m.prism([(-.03, -.008), (.03, -.006), (.026, .009), (-.026, .008)], .036, TINTG)
            # cheek hoses
            c = curve([(s * .05, -.1, .17), (s * .11, -.11, .12), (s * .135, -.07, .03)], 10)
            m.tube(c, [.016 + .004 * (i % 2) for i in range(10)], RUBBER if not chaos else trim, 6)
            m.cyl((s * .125, -.01, 0), (s * .15, -.01, 0), .048, .042, trim, 12); m.cyl((s * .15, -.01, 0), (s * .156, -.01, 0), .025, .025, DARK, 10)
            if chaos:
                H = grad(M('#b8a888', .45, 0, 'bone'), 1.78, 2.1, .45, 1.1)
                horn(m, [(s * .09, .1, .0), (s * .19, .15, -.02), (s * .26, .27, .03), (s * .24, .38, .12), (s * .2, .42, .17)], .042, H, 8, 16, 1)
                m.spike((s * .03, -.12, .2), (s * .035, -.19, .22), .012, BONE, 5)
        # crest
        m.tube(curve([(0, .07, .165), (0, .15, .11), (0, .182, 0), (0, .15, -.11), (0, .05, -.165)], 12), .016, trim, 6, sq=.7)
        if chaos:
            for i in range(4): m.spike((0, .17 - i * .012, .08 - i * .07), (0, .27 - i * .02, .06 - i * .09), .016, trim, 5)
        else: m.ball((0, .1, .15), (.02, .022, .015), trim, 8, 5)
    m.bone = 0


@reg
def astartes(m):
    A = M('#ffffff', .42, .35, 'tint'); powerarmour(m, A, GOLD); astartes_helm(m, A, GOLD)


@reg
def traitor(m):
    A = M('#ffffff', .36, .45, 'tint'); powerarmour(m, A, GOLD, 'chaos'); astartes_helm(m, A, GOLD, True)
    tatters(m, cloth('#5a1838'), 1.0, .62, .25, .235, 5, .1, -32, 32, skirt_w(1.0, .4, .8), .35)
    tatters(m, cloth('#3a1030'), 1.0, .7, .25, .22, 6, .1, 140, 220, skirt_w(1.0, .3, .6), .35)


@reg
def warplate(m):
    """Heavy inquisitorial plate with an open face."""
    A = M('#ffffff', .4, .75, 'tintm'); powerarmour(m, A, GOLD, 'inq')
    tatters(m, cloth('#5a1210'), 1.0, .6, .25, .235, 3, .08, -22, 22, skirt_w(1.0, .4, .8), .1, point=.3)


@reg
def khanjar(m):
    """Pontius Glaw's machine body: burnished chrome over dark workings, and a cloak of blades."""
    m.ao = .7
    C = M('#c4c8ce', .24, 1, 'metal'); C2 = M('#8e939b', .32, 1, 'metal'); J = M('#26282c', .45, .8, 'metal'); G = (*TINTG[:6], .8)
    F = Form([(.84, .13, .11, 0, 0), (.95, .18, .14, 0, 0), (1.08, .15, .125, .01, 0), (1.2, .19, .15, .015, .01), (1.33, .25, .185, .02, .025), (1.43, .25, .17, .01, .015), (1.5, .17, .13, 0, 0), (1.56, .075, .08, 0, 0), (1.64, .06, .065, .02, 0)], 2.3)
    F.body(m, J, 16, 12, wfn=lambda p: W(('neck', 1)) if p[1] > 1.55 else torso_w(p))
    for s in (-1, 1):
        a0, a1 = (4, 88) if s > 0 else (-88, -4)
        F.plate(m, 1.27, 1.49, C, lambda t: .01 + .016 * math.sin(t * 3.1), a0, a1, 10, 5, wfn=torso_w)
        F.plate(m, 1.2, 1.5, C2, .012, *((100, 172) if s > 0 else (188, 260)), n=8, rows=4, wfn=torso_w)
        for i in range(4):
            y = 1.07 + i * .05; sp = 30 + i * 9
            F.plate(m, y, y + .042, C if i % 2 else C2, .012, *((3, sp) if s > 0 else (-sp, -3)), n=6, rows=1, lip=.006, wfn=torso_w)
        for j in range(3):
            m.tube(curve([F.pt(1.28, s * (60 + j * 12), .0), F.pt(1.15, s * (70 + j * 10), .012), F.pt(1.0, s * (55 + j * 12), .0)], 8), .011, C2 if j % 2 else BRASS, 5, wfn=torso_w)
        F.plate(m, .88, 1.03, C, .015, *((15, 150) if s > 0 else (-150, -15)), n=10, rows=3, bone=0)
        m.tube(curve([(s * .05, 1.62, .05), (s * .08, 1.55, .06), (s * .14, 1.5, .08)], 6), .01, C2, 5, wfn=lambda p: W(('neck', sm(1.5, 1.6, p[1])), ('chest2', 1 - sm(1.5, 1.6, p[1]))))
    m.tube([F.pt(y, 0, .012) for y in np.linspace(1.28, 1.46, 6)], .007, G, 5, wfn=torso_w)
    for i in range(9): m.box(F.pt(1.05 + i * .055, 180, .015), (.05, .035, .04), C2, b=.008, wfn=torso_w)
    with m.at(0, .93, .15): m.prism([(-.06, .08), (.06, .08), (0, -.1)], .04, C, b=.01, bone=0)
    m.lathe([(.13, 1.49), (.12, 1.52), (.09, 1.545)], C2, 16, cap=False, bone=B['chest2'])
    m.lathe([(.122, 1.515), (.118, 1.53)], GOLD, 16, cap=False, bone=B['chest2'])
    for i in range(3): m.lathe([(.07, 1.55 + i * .025), (.078, 1.56 + i * .025), (.07, 1.572 + i * .025)], C2 if i % 2 else C, 12, c=(0, 0, .01 + i * .005), cap=False, bone=B['neck'])

    def side(s, L):
        ua, fa, hd = B['ua' + L], B['fa' + L], B['hand' + L]
        wf = lambda p: W(('ua' + L, .6), ('clav' + L, .4))
        m.ball((s * .25, 1.44, -.02), .08, J, 10, 6, wfn=wf)
        with m.at(s * .26, 1.45, -.02, rz=-s * 30):
            for i in range(3):
                r = .14 - i * .012; y = -i * .05
                m.lathe([(r, y - .05), (r * 1.02, y - .03)] + [(math.cos(a) * r, y + math.sin(a) * r * .75) for a in np.linspace(0, 1.5 if i == 0 else .5, 5)], C if i != 1 else C2, 16, cap=False, wfn=wf, smooth=70)
            m.lathe([(.128, -.16), (.132, -.145)], GOLD, 16, cap=False, wfn=wf)
        with along(m, (s * .26, 1.43, -.025), (s * .5, 1.43, -.025)):
            f = Form([(0, .06, .06, 0), (.12, .068, .07, 0), (.24, .05, .05, 0)], 2.4)
            f.body(m, J, 8, 3, bone=ua); f.plate(m, .04, .21, C, .01, -120, 120, 10, 3, bone=ua)
            m.cyl((0, .03, -.065), (0, .22, -.055), .012, .012, C2, 6, bone=ua)
        m.cyl((s * .5, 1.37, -.025), (s * .5, 1.49, -.025), .045, .045, J, 10, bone=fa)
        with along(m, (s * .5, 1.43, -.025), (s * .77, 1.43, -.025)):
            f = Form([(0, .055, .055, 0), (.07, .075, .072, 0, .01), (.27, .048, .045, 0)], 2.6)
            f.body(m, C, 12, 6, bone=fa); f.plate(m, .06, .22, C2, .008, 120, 240, 6, 2, bone=fa)
            m.box((0, .14, .085), (.008, .12, .01), G, b=0, bone=fa)
            with m.at(0, .2, -.06, rx=180 + 12, ry=0): feather(m, .3, .03, C, bone=fa)
        m.box((s * .815, 1.43, -.025), (.1, .05, .1), C2, b=.015, bone=hd)
        for i in range(4):
            z = -.062 + i * .025
            m.box((s * .885, 1.428, z), (.045, .03, .02), C, b=.006, bone=B['fing' + L])
        talons(m, s, L, C, .12)
        th, sh, ft = B['th' + L], B['sh' + L], B['ft' + L]; x = s * .11
        f = Form([(.5, .065, .07, 0), (.75, .1, .11, .005, .01), (.93, .1, .11, 0)], 2.4, x)
        f.body(m, J, 10, 4, bone=th); f.plate(m, .56, .9, C, .01, -110, 110, 12, 4, bone=th); f.plate(m, .6, .86, C2, .008, 130, 230, 6, 2, bone=th)
        m.cyl((x - .06, .5, 0), (x + .06, .5, 0), .06, .06, J, 10, bone=sh)
        with m.at(x, .51, .08): m.prism([(0, .09), (.055, 0), (0, -.09), (-.055, 0)], .04, C, b=.01, bone=sh)
        f = Form([(.1, .055, .065, -.02), (.34, .085, .1, -.02, .015), (.48, .07, .08, 0)], 2.5, x)
        f.body(m, C, 12, 6, bone=sh); f.plate(m, .16, .42, C2, .008, 130, 230, 6, 3, bone=sh)
        m.hull([(-.12, .05, .04, .05, x), (-.06, .07, .07, .07, x), (.05, .075, .055, .055, x), (.18, .07, .035, .035, x), (.25, .03, .02, .02, x)], C2, 10, 3, bone=ft)
    both(side)
    # the cloak: a dark backing under rows of overlapping blades
    def cp(a, t, o=0):
        w = .3 + .16 * t + o; d = .24 + .2 * t ** .8 + o
        return (math.sin(a) * w, 1.52 - t * 1.2, -.02 - .06 * t + math.cos(a) * d)
    m.grid(lambda u, v: cp(math.radians(80 + 200 * u), v * .95, -.01), 14, 8, J, wfn=cape_w)
    rows = 13
    for r in range(rows):
        t = r / rows; n = 16 + r // 2
        for i in range(n):
            a = math.radians(78 + 204 * (i + .5 * (r % 2) + .25) / n)
            with m.at(*cp(a, t * .97, .012 + .004 * (r % 2)), ry=math.degrees(a), rx=-14 + 8 * t):
                feather(m, .2 + .06 * t + random.uniform(-.02, .02), .036, shade(C if random.random() < .7 else C2, random.uniform(.8, 1.05)), wfn=cape_w)


@reg
def magos(m):
    """Mechadendrites and a cog."""
    m.ao = .4; m.bone = B['chest2']
    m.box((0, 1.35, -.22), (.3, .36, .14), BRONZE, b=.03)
    for i, (s, h) in enumerate(((1, .5), (-1, .45), (1, .1), (-1, .0))):
        pts = [(.1 * s, 1.4, -.25), (.25 * s, 1.5 + h * .5, -.4), (.4 * s, 1.55 + h, -.3), (.45 * s, 1.5 + h, -.05), (.42 * s, 1.42 + h, .15)]
        m.tube(pts, .022, IRON, 6)
        for p in pts[1:4]: m.ball(p, .032, BRASS, 6, 4)
        m.ball(pts[-1], .03, glow('#ff4020', 1) if i % 2 else STEEL, 6, 4)
    m.bone = 0


@reg
def servitor(m):
    m.ao = .4
    limb(m, (-.5, 1.43, -.025), (-.8, 1.43, -.025), .08, .07, IRON, 'faR')
    m.bone = B['faR']
    for s in (-1, 1): m.tube([(-.8, 1.43 + s * .05, -.02), (-.95, 1.43 + s * .08, -.02), (-1.05, 1.43 + s * .02, -.02)], [.025, .02, .005], STEEL, 5)
    m.bone = B['chest2']; m.box((0, 1.35, -.22), (.3, .35, .16), RUST, b=.02)
    for s in (-1, 1): m.cyl((s * .1, 1.5, -.24), (s * .12, 1.75, -.26), .03, .03, IRON, 8)
    m.bone = 0
    shell(m, 1.15, 1.42, IRON, .025, -60, 60, 8, 4)


@reg
def bandolier(m):
    m.ao = .3
    for s in (1, -1):
        m.tube([(s * .16, 1.47, .08), (0, 1.27, .185), (-s * .18, 1.05, .12)], .025, LEATHR, 6, sq=.35, up=(0, 0, 1), wfn=torso_w)
    belt(m, LEATH, BRASS)
    for i in range(5):
        t = i / 4; m.box((.12 - .24 * t, 1.42 - .32 * t, .15 + .05 * math.sin(t * 3.1)), (.03, .05, .03), BRASS, b=0, wfn=torso_w)


@reg
def scarf(m):
    m.ao = .3
    m.loft([ring(1.46, .16, .14, n=16, fold=.05), ring(1.52, .13, .125, n=16, fold=.08, ph=1), ring(1.58, .1, .11, n=16)], TINTC, cap=False, smooth=180, bone=B['chest2'])
    m.loft([[(.05, y, z), (.14, y, z - .02)] for y, z in ((1.5, .14), (1.35, .2), (1.15, .2))], TINTC, closed=False, wfn=torso_w)


@reg
def epaulettes(m):
    m.ao = .3
    def side(s, L):
        wf = lambda p: W(('ua' + L, .5), ('clav' + L, .5))
        m.ball((s * .21, 1.5, -.02), (.08, .025, .07), GOLD, 10, 4, wfn=wf)
        m.lathe([(.085, 1.44), (.08, 1.5)], shade(GOLD, .8), 10, c=(s * .22, 0, -.02), cap=False, wfn=wf)
    both(side)
    m.tube([(.15, 1.47, .1), (0, 1.27, .19), (-.18, 1.06, .12)], .04, TINTC, 6, sq=.25, up=(0, 0, 1), wfn=torso_w)


@reg
def crown(m):
    m.ao = 0; m.bone = B['head']
    m.lathe([(.1, 1.76), (.105, 1.8)], GOLD, 14, c=(0, 0, .025), sz=1.2, cap=False)
    for i in range(10):
        a = i / 10 * TAU; x, z = math.sin(a) * .1, .025 + math.cos(a) * .12
        m.spike((x, 1.79, z), (x * 1.1, 1.88 + .04 * (i % 2), z), .015, GOLD, 4)


@reg
def eldar(m):
    """Tall crested helm of an aspect warrior."""
    m.ao = .4; m.bone = B['head']
    A = M('#d8d0b8', .3, .1, 'paint')
    with m.at(0, 1.68, .03):
        m.lathe([(.07, -.13), (.11, -.05), (.12, .05), (.1, .18), (.05, .32), (0, .4)], A, 14, sz=1.25, smooth=180)
        for s in (-1, 1):
            with m.at(s * .045, 0, .135, rz=s * 25, ry=s * 20): m.ball((0, 0, 0), (.03, .012, .015), glow('#40c0ff', 1), 8, 4)
        m.tube([(0, .38, 0), (0, .5, -.08), (0, .45, -.25), (0, .2, -.35)], [.02, .05, .05, .01], TINTC, 8)


# ------------------------------------------------------------------ refit for the female frame
def refit(m):
    import copy
    f = copy.copy(m); f.name = m.name + '_f'; P = m.P.copy()
    x, y, z = P[:, 0].copy(), P[:, 1].copy(), P[:, 2].copy()
    dom = m.J[np.arange(len(P)), m.W.argmax(1)]
    arm = (dom >= 7) & (dom <= 11) | (dom >= 13) & (dom <= 17)
    head = dom == 5
    # torso: narrower, shifted back, shoulders lower
    ny = np.interp(y, [0, .9, 1.43, 1.52, 1.59, 3], [0, .92, 1.385, 1.455, 1.525, 2.935])
    k = np.interp(y, [.9, 1.2, 1.45], [.92, .78, .85])
    nx = x * k; nz = (z - ZC) * np.interp(y, [.9, 1.2], [.95, .85]) + np.interp(y, [.9, 1.45], [-.015, -.04])
    ax = np.abs(x); nax = np.interp(ax, [0, .21, .496, .767, 1.5], [0, .172, .425, .665, 1.398])
    nx = np.where(arm, np.sign(x) * nax, nx); ny = np.where(arm, 1.382 + (y - 1.429) * .85, ny); nz = np.where(arm, -.06 + (z + .025) * .85, nz)
    nx = np.where(head, x * .97, nx); ny = np.where(head, y - .073, ny); nz = np.where(head, z - .066, nz)
    f.P = np.stack([nx, ny, nz], 1).astype(np.float32)
    return f


FEM = ['coat', 'robe', 'gown', 'hood', 'cape', 'carapace', 'helmet', 'visorhelm', 'mask', 'pauldrons', 'inquisitor', 'halo', 'cap', 'augmetic', 'horns', 'bighorns', 'bandolier', 'scarf', 'epaulettes', 'crown', 'spikes', 'goggles']

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = [a for a in args if not a.startswith('-')]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    models = []
    for k, fn in REG.items():
        if only and k not in only: continue
        m = Model(k); random.seed(k); fn(m); models.append(m.build())
    allm = models + [refit(m) for m in models if m.name in FEM]
    if not only: write_pack(allm, 'garb.bin', skinned=True)
    if '-p' in args or only: preview(models, '/tmp/eh/prev_garb.png', cols=min(8, len(models)), cell=200 if len(models) > 8 else 360)
