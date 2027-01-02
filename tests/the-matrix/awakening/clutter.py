"""Procedural clutter and small architectural detail for act 1 sets.

`Scatter` drops small objects inside rectangles while keeping clear of a set's anchors, props, solid
colliders and any paths given to it. Everything uses flat colours, so one dressing group costs one draw call.
Call it inside `with b.extra(tier):` to leave the result out on cheaper tiers.
"""
import math, random
from kit import M, PI, layout


def pal():
    c = dict(paper=('#b4b0a2', .9), news=('#8e8a7c', .9), card=('#7a6044', .9), tape=('#9a8c70', .5), black=('#18191a', .5), grey=('#5a5c5c', .5),
             pale=('#a4a49c', .5), red=('#7a2420', .45), blue=('#26406a', .45), green=('#2c4a34', .5), ochre=('#9a7a30', .5), tin=('#8a8c8c', .35),
             glassg=('#24361e', .2), glassb=('#3a2410', .2), wood=('#5a4632', .8), grit=('#6e6a62', .95), brickc=('#6a3a2c', .95), plaster=('#9a9484', .95),
             iron=('#2a2c2c', .6), leaf=('#5a4a2a', .9), leaf2=('#6e4a24', .9), filter=('#b08a58', .9), bag=('#141516', .35), white=('#b8b8b0', .4),
             cloth=('#3a4048', .95), cloth2=('#5a3a34', .95), wax=('#c8c0a4', .6), brass=('#8a7040', .4), cone=('#b8541c', .6))
    return {k: M('cl_' + k, v, r, 0.9 if k in ('tin', 'brass') else 0.7 if k == 'iron' else 0.0) for k, (v, r) in c.items()}


# ---------------------------------------------------------------- items: f(b, C, R) at the origin. Radius in RADIUS.
def sheet(b, C, R, m=None):
    """A sheet of paper with one corner lifted."""
    m = m or R.choice([C['paper'], C['news'], C['paper']]); w, d = 0.105 * R.uniform(.7, 1.1), 0.14 * R.uniform(.7, 1.1); l = R.uniform(0, 0.03)
    b.add(m, [(-w, .004, d), (w, .004, d), (w, .004 + l, -d), (-w, .004, -d), (0, .006, 0)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])


def ball(b, C, R, m=None):
    r = R.uniform(.025, .045); b.ball(m or C['paper'], 0, r * .8, 0, r, 5, .85, .9)


def newspaper(b, C, R):
    b.on(C['news'], 0, 0, 0, .3, .012, .22); b.on(C['grey'], -.06, .012, -.05, .14, .002, .02); b.on(C['grey'], .07, .012, .02, .1, .002, .1)


def butt(b, C, R):
    b.box(C['filter'], 0, .005, 0, .035, .009, .009, skip='y')


def can(b, C, R):
    m = R.choice([C['red'], C['blue'], C['tin'], C['green'], C['ochre']])
    if R.random() < .6:
        with b.at(0, .033, 0, rx=PI / 2): b.cyl(m, 0, -.06, 0, .033, .12, 7)
    else: b.cyl(m, 0, 0, 0, .033, .12, 7)


def cup(b, C, R):
    if R.random() < .5:
        with b.at(0, .04, 0, rx=PI / 2 - .1): b.cyl(C['white'], 0, -.05, 0, .03, .11, 7, .043)
    else: b.cyl(C['white'], 0, 0, 0, .03, .11, 7, .043); b.cyl(C['card'], 0, .04, 0, .038, .035, 7, .041, caps=False)


def bottle(b, C, R):
    m = R.choice([C['glassg'], C['glassb'], C['glassb']])
    prof = [(.001, 0), (.034, 0), (.034, .15), (.014, .2), (.013, .25), (.001, .25)]
    if R.random() < .5:
        with b.at(0, .034, -.12, rx=PI / 2): b.lathe(m, prof, n=7)
    else: b.lathe(m, prof, n=7)


def carton(b, C, R):
    b.cyl(C['white'], 0, 0, 0, .05, .1, 4, .07)


def box(b, C, R, s=None):
    s = s or R.uniform(.25, .45); h = s * R.uniform(.6, 1); d = s * R.uniform(.7, 1)
    b.on(C['card'], 0, 0, 0, s, h, d)
    if R.random() < .5:
        b.box(C['tape'], 0, h + .001, 0, s + .002, .003, .05)
    else:
        b.flat(C['wood'], 0, h + .002, 0, s * .94, d * .94, None)
        for k in (-1, 1):
            with b.at(0, h, k * d / 2, rx=k * R.uniform(.3, 2.2)): b.box(C['card'], 0, 0, k * d * .25, s, .006, d * .5)
    b.box(C['paper'], s * .15, h * .55, d / 2 + .002, s * .3, h * .25, .003)


def flatbox(b, C, R):
    for i in range(R.randint(1, 3)): b.box(C['card'], R.uniform(-.05, .05), .006 + i * .012, R.uniform(-.05, .05), .6, .01, .45, yaw=R.uniform(-.3, .3))


def bag(b, C, R):
    r = R.uniform(.2, .32)
    b.lathe(C['bag'], [(.001, 0), (r * .85, .01), (r, r * .5), (r * .85, r * 1.05), (r * .35, r * 1.45), (r * .1, r * 1.6), (r * .25, r * 1.8), (.001, r * 1.85)], n=8)


def leaves(b, C, R):
    for _ in range(R.randint(4, 8)):
        x, z, a, s = R.uniform(-.3, .3), R.uniform(-.3, .3), R.uniform(0, 6), R.uniform(.03, .06); c, n = math.cos(a) * s, math.sin(a) * s
        b.add(R.choice([C['leaf'], C['leaf2']]), [(x - c, .004, z - n), (x - n * .6, .008, z + c * .6), (x + c, .012, z + n), (x + n * .6, .008, z - c * .6)], [(0, 1, 2, 3)])


def chips(b, C, R, m=None, s=.06, n=7):
    m = m or R.choice([C['grit'], C['grit'], C['brickc']])
    for _ in range(n):
        k = s * R.uniform(.4, 1.3)
        with b.at(R.gauss(0, s * 2.5), k * .25, R.gauss(0, s * 2.5), R.uniform(0, 6), R.uniform(-.3, .3), R.uniform(-.3, .3)):
            b.add(m, [(-k, -k * .4, -k * .7), (k, -k * .4, -k * .6), (k * .8, -k * .4, k * .7), (-k * .9, -k * .4, k * .6), (-k * .5, k * .4, -k * .3), (k * .6, k * .3, -k * .2), (k * .3, k * .5, k * .4), (-k * .6, k * .3, k * .3)],
                  [(0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0), (4, 7, 6, 5)])


def plaster(b, C, R): chips(b, C, R, C['plaster'], .05, 9)
def bricks(b, C, R):
    for _ in range(R.randint(1, 4)): b.on(C['brickc'], R.uniform(-.2, .2), 0, R.uniform(-.2, .2), R.choice([.21, .12]), .065, .1, yaw=R.uniform(0, 3))
    chips(b, C, R, C['brickc'], .04, 4)


def plank(b, C, R):
    L = R.uniform(.5, 1.2); b.on(C['wood'], 0, 0, 0, L, .025, R.uniform(.08, .14))
    if R.random() < .5: b.on(C['wood'], .05, .025, 0, L * .7, .025, .1, yaw=R.uniform(-.5, .5))


def pipe(b, C, R):
    L = R.uniform(.4, 1.0); b.rod(C['iron'], (-L / 2, .03, 0), (L / 2, .03, 0), .03, 6, True)


def bucket(b, C, R):
    m = R.choice([C['pale'], C['tin'], C['blue']])
    b.lathe(m, [(.001, 0), (.12, 0), (.15, .3), (.14, .3), (.11, .02), (.001, .02)], n=10); b.cyl(C['black'], 0, .2, 0, .13, .005, 10)


def paintcan(b, C, R):
    b.cyl(C['tin'], 0, 0, 0, .085, .19, 9); b.cyl(R.choice([C['red'], C['blue'], C['pale']]), 0, .04, 0, .087, .1, 9, caps=False)


def cone(b, C, R):
    b.on(C['black'], 0, 0, 0, .34, .03, .34); b.cyl(C['cone'], 0, .03, 0, .13, .6, 9, .025); b.cyl(C['white'], 0, .33, 0, .08, .12, 9, .058, caps=False)


def pallet(b, C, R):
    for z in (-.4, 0, .4): b.on(C['wood'], 0, 0, z, 1.1, .09, .08)
    for i in range(6): b.on(C['wood'], -.5 + i * .2, .09, 0, .12, .02, 1.0)


def milkcrate(b, C, R):
    m = R.choice([C['red'], C['blue'], C['black']]); s = .17
    for y in (.02, .14, .27):
        for k in (-1, 1): b.box(m, 0, y, k * s, 2 * s, .03, .015); b.box(m, k * s, y, 0, .015, .03, 2 * s)
    for x in (-s, 0, s):
        for z in (-s, 0, s):
            if x or z: b.on(m, x, 0, z, .02, .28, .02)
    b.on(m, 0, 0, 0, 2 * s, .015, 2 * s)


def books(b, C, R):
    y = 0
    for _ in range(R.randint(2, 5)):
        h = R.uniform(.025, .05); w, d = R.uniform(.16, .24), R.uniform(.22, .3); a = R.uniform(-.3, .3)
        with b.at(0, y, 0, a): b.on(R.choice([C['red'], C['green'], C['blue'], C['ochre'], C['black'], C['wood']]), 0, 0, 0, w, h, d); b.box(C['paper'], .004, h / 2, 0, w, h * .75, d * .95)
        y += h


def files(b, C, R):
    y = 0
    for _ in range(R.randint(2, 5)):
        h = R.uniform(.02, .06); b.on(R.choice([C['paper'], C['paper'], C['ochre'], C['tape']]), R.uniform(-.01, .01), y, R.uniform(-.01, .01), .22, h, .3, yaw=R.uniform(-.1, .1)); y += h


def binders(b, C, R):
    n = R.randint(3, 6)
    for i in range(n):
        x = (i - n / 2) * .065; b.on(R.choice([C['blue'], C['black'], C['red'], C['grey']]), x, 0, 0, .06, .3, .26); b.box(C['paper'], x, .18, .131, .035, .12, .003)


def mug(b, C, R):
    m = R.choice([C['white'], C['red'], C['blue'], C['black']])
    b.lathe(m, [(.001, 0), (.04, 0), (.042, .095), (.037, .095), (.036, .07)], n=9); b.cyl(C['glassb'], 0, .07, 0, .036, .002, 9); b.box(m, .052, .05, 0, .025, .05, .01)


def pens(b, C, R):
    for _ in range(R.randint(1, 3)): b.box(R.choice([C['blue'], C['black'], C['ochre']]), R.uniform(-.05, .05), .005, R.uniform(-.05, .05), .14, .009, .009, yaw=R.uniform(0, 3))


def floppies(b, C, R):
    for i in range(R.randint(2, 5)): b.on(R.choice([C['black'], C['blue'], C['red'], C['grey']]), R.uniform(-.03, .03), i * .004, R.uniform(-.03, .03), .09, .004, .093, yaw=R.uniform(-.5, .5))


def coil(b, C, R):
    r = R.uniform(.12, .25); m = R.choice([C['black'], C['black'], C['grey'], C['ochre']])
    b.tube(m, [(math.cos(a * .7) * (r + a * .004), .012 + (a // 9) * .012, math.sin(a * .7) * (r + a * .004)) for a in range(20)], .01, 4)


def clothes(b, C, R):
    m = R.choice([C['cloth'], C['cloth2'], C['black'], C['pale']]); r = R.uniform(.15, .28); ph = R.uniform(0, 6)
    b.grid(m, 6, 6, lambda u, v: ((u - .5) * r * 2, max(.004, r * .4 * (1 - ((u - .5) ** 2 + (v - .5) ** 2) * 4) + .02 * math.sin(u * 12 + ph) * math.sin(v * 10)), (v - .5) * r * 2), uv=False, flip=True)


def shoe(b, C, R):
    for k in (-1, 1):
        with b.at(k * .08, 0, R.uniform(-.05, .05), R.uniform(-.4, .4)): b.on(C['black'], 0, 0, 0, .09, .07, .26); b.on(C['black'], 0, .07, -.06, .085, .05, .12)


def candle(b, C, R):
    for _ in range(R.randint(1, 3)):
        x, z, h, r = R.uniform(-.08, .08), R.uniform(-.08, .08), R.uniform(.04, .18), R.uniform(.02, .04)
        b.cyl(C['wax'], x, 0, z, r * 1.5, .008, 7); b.cyl(C['wax'], x, 0, z, r, h, 7)


def vase(b, C, R):
    m = R.choice([C['green'], C['blue'], C['pale'], C['brass']])
    b.lathe(m, [(.001, 0), (.06, 0), (.1, .12), (.05, .26), (.065, .32), (.05, .32), (.001, .22)], n=10)


def candlestick(b, C, R):
    b.lathe(C['brass'], [(.001, 0), (.05, 0), (.015, .05), (.012, .2), (.03, .24), (.001, .25)], n=8); b.cyl(C['wax'], 0, .24, 0, .012, R.uniform(.05, .14), 6)


def frame_(b, C, R):
    """A picture frame leaning against a wall behind it."""
    w, h = R.uniform(.4, .7), R.uniform(.5, .8)
    with b.at(0, 0, .12, rx=-.18):
        b.frame(C['brass'] if R.random() < .5 else C['wood'], w, h, .05, .04, 0, .05, 0, bev=0); b.panel(R.choice([C['cloth'], C['green'], C['wood']]), 0, .05 + h / 2, .01, w, h, None)


def case(b, C, R):
    w = R.uniform(.4, .7); h = w * .7
    b.on(R.choice([C['black'], C['grey']]), 0, 0, 0, w, h, w * .7)
    for k in (-1, 1): b.box(C['tin'], k * w / 2, h / 2, 0, .02, h + .01, .04); b.box(C['tin'], k * w * .25, h * .7, w * .35 + .005, .05, .06, .01)
    b.box(C['tin'], 0, h, 0, w + .01, .02, w * .7 + .01)


def gear(b, C, R):
    y = 0
    for _ in range(R.randint(1, 3)):
        h = R.choice([.06, .09, .14]); w = R.uniform(.3, .45)
        b.on(R.choice([C['black'], C['grey'], C['iron']]), 0, y, 0, w, h, .3)
        for i in range(3): b.box(C['tin'], -w / 3 + i * w / 3, y + h / 2, .152, .03, .02, .01)
        y += h


def spool(b, C, R):
    r = R.uniform(.2, .35)
    for y in (0, r): b.cyl(C['wood'], 0, y, 0, r, .03, 10)
    b.cyl(C['black'], 0, .03, 0, r * .7, r - .03, 10, caps=False)


def wastebin(b, C, R):
    b.lathe(C['grey'], [(.001, 0), (.12, 0), (.15, .32), (.14, .32), (.11, .02), (.001, .02)], n=9); b.ball(C['paper'], .03, .28, 0, .06, 5)


def briefcase(b, C, R):
    b.on(R.choice([C['black'], C['wood']]), 0, 0, 0, .42, .32, .1); b.box(C['black'], 0, .335, 0, .12, .02, .02)


def umbrella(b, C, R):
    with b.at(0, 0, 0, rz=.2): b.cyl(R.choice([C['black'], C['blue']]), 0, .1, 0, .015, .6, 6, .05); b.rod(C['tin'], (0, 0, 0), (0, .85, 0), .008, 4); b.tube(C['wood'], [(0, .85, 0), (0, .9, 0), (.06, .9, 0), (.07, .85, 0)], .012, 4)


def plant(b, C, R):
    b.cyl(R.choice([C['brickc'], C['pale']]), 0, 0, 0, .1, .2, 8, .13)
    for i in range(9):
        a = i * 2.4; c, s = math.cos(a), math.sin(a); L = R.uniform(.2, .4); up = R.uniform(.3, .6)
        p = [(0, .2, 0), (c * L * .5 - s * .05, .2 + up * .7, s * L * .5 + c * .05), (c * L, .2 + up, s * L), (c * L * .5 + s * .05, .2 + up * .7, s * L * .5 - c * .05)]
        b.add(C['green'], p, [(0, 1, 2, 3), (3, 2, 1, 0)])


def weeds(b, C, R):
    for i in range(7):
        a = R.uniform(0, 6); c, s = math.cos(a), math.sin(a); L = R.uniform(.1, .3)
        b.add(C['green'], [(-s * .02, 0, c * .02), (s * .02, 0, -c * .02), (c * L * .6, L, s * L * .6)], [(0, 1, 2), (2, 1, 0)])


def glass_(b, C, R):
    b.cyl(C['pale'], 0, 0, 0, .03, .12, 7, .038); b.cyl(C['ochre'], 0, .12, 0, .034, .002, 7)


def tray(b, C, R):
    for i in range(R.randint(2, 3)): b.on(C['black'], 0, i * .07, 0, .26, .012, .33); b.on(C['paper'], 0, i * .07 + .012, 0, .21, .025, .29)


def extinguisher(b, C, R):
    b.lathe(C['red'], [(.001, 0), (.07, 0), (.07, .4), (.03, .47), (.001, .48)], n=8); b.box(C['black'], 0, .5, 0, .1, .04, .03)


RADIUS = dict(sheet=.15, ball=.05, newspaper=.2, butt=.03, can=.07, cup=.07, bottle=.12, carton=.08, box=.3, flatbox=.4, bag=.32, leaves=.3, chips=.2, plaster=.2, bricks=.3,
              plank=.6, pipe=.5, bucket=.16, paintcan=.1, cone=.2, pallet=.7, milkcrate=.25, books=.2, files=.2, binders=.25, mug=.06, pens=.08, floppies=.08, coil=.3,
              clothes=.28, shoe=.2, candle=.12, vase=.1, candlestick=.06, frame_=.4, case=.45, gear=.28, spool=.35, wastebin=.16, briefcase=.25, umbrella=.15, plant=.3,
              weeds=.2, glass_=.05, tray=.2, extinguisher=.1)
FLAT = {'sheet', 'butt', 'newspaper', 'leaves', 'pens', 'floppies', 'flatbox'}

THEMES = {
    'street': [(sheet, 5), (ball, 3), (butt, 6), (can, 2), (cup, 2), (leaves, 3), (newspaper, 1.5), (bottle, 1), (carton, .7)],
    'alley': [(bag, 3), (box, 2), (flatbox, 2), (milkcrate, 1), (bottle, 2), (can, 2), (sheet, 3), (plank, 1), (bucket, .6), (bricks, 1)],
    'roof': [(chips, 4), (bricks, 1.5), (can, 1.5), (bottle, 1), (sheet, 1.5), (plank, 1), (pipe, .8), (paintcan, .8), (bucket, .6), (weeds, 1.5), (coil, .4)],
    'ruin': [(plaster, 5), (chips, 3), (sheet, 2), (newspaper, 1), (candle, 1), (ball, 1), (books, .6)],
    'hotel': [(plaster, 4), (sheet, 2), (candle, 1.5), (books, 1), (newspaper, 1), (chips, 1)],
    'home': [(ball, 3), (can, 3), (books, 2), (floppies, 2), (clothes, 2), (carton, 1.5), (bottle, 1), (shoe, .7), (coil, 1), (box, .8)],
    'desk': [(mug, 1), (pens, 2), (floppies, 2), (can, 1), (ball, 1), (files, 1)],
    'office': [(wastebin, 2), (box, 1.5), (files, 2), (briefcase, 1), (binders, 1), (ball, 1), (plant, .8), (umbrella, .4)],
    'worktop': [(mug, 2), (pens, 3), (files, 2), (floppies, 1), (cup, 1), (tray, .7)],
    'tech': [(coil, 3), (gear, 2), (case, 1.5), (box, 1), (files, 1.5), (floppies, 1), (mug, 1), (can, 1), (spool, .6)],
    'club': [(bottle, 5), (can, 3), (cup, 3), (butt, 5), (glass_, 2), (sheet, 1.5)],
    'backstage': [(case, 3), (milkcrate, 2), (coil, 2), (spool, .7), (box, 1), (extinguisher, .5), (bottle, 2)],
    'mantel': [(candlestick, 2), (vase, 1), (books, 1), (candle, 1.5)],
}


def _seg(px, pz, a, c):
    dx, dz = c[0] - a[0], c[1] - a[1]; l = dx * dx + dz * dz
    t = max(0, min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l)) if l else 0
    return math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t)


class Scatter:
    """Places clutter for one set. `name` loads anchors, props and colliders of sets/<name>.js as keep-outs."""
    def __init__(s, b, name=None, seed=1, clear=.7, variant=None):
        s.b, s.R, s.C = b, random.Random(seed), pal()
        s.spots, s.rects, s.paths, s.taken = [], [], [], []
        s.count = 0
        if name:
            d = layout(name)['default']; v = (d.get('variants') or {}).get(variant, {}) if variant else {}
            for a in {**d.get('anchors', {}), **(v.get('anchors') or {})}.values(): s.keep(a[0], a[2], clear)
            for p in {**d.get('props', {}), **(v.get('props') or {})}.values():
                if p and p['pos'][1] > -4 and p.get('kind') != 'curtains': s.keep(p['pos'][0], p['pos'][2], max(p['size'][0], p['size'][2]) / 2 + .25)
            for c in d.get('colliders', []) + (v.get('colliders') or []):
                if 'box' in c: x, y, z, sx, sy, sz = c['box']; s.solid(x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2, y - sy / 2, y + sy / 2)
                elif 'cyl' in c: x, y, z, r, h = c['cyl']; s.solid(x - r, z - r, x + r, z + r, y, y + h)
                elif 'min' in c and c.get('tag') not in ('floor', 'ceiling'): s.solid(c['min'][0], c['min'][2], c['max'][0], c['max'][2], c['min'][1], c['max'][1])

    def keep(s, x, z, r=.7): s.spots.append((x, z, r)); return s
    def block(s, x0, z0, x1, z1): s.rects.append((min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1), -1e9, 1e9)); return s
    def solid(s, x0, z0, x1, z1, y0, y1): s.rects.append((x0, z0, x1, z1, y0, y1)); return s
    def path(s, pts, w=.8):
        """Keep a walking route clear. pts: [(x, z), ...]"""
        for a, c in zip(pts, pts[1:]): s.paths.append((a, c, w))
        return s

    def free(s, x, y, z, r, flat=False, loose=False):
        if not loose:
            k = .5 if flat else 1
            if any(math.hypot(x - a, z - c) < q * k + r for a, c, q in s.spots): return False
            if not flat and any(_seg(x, z, a, c) < w + r for a, c, w in s.paths): return False
            if any(x0 - r * .6 < x < x1 + r * .6 and z0 - r * .6 < z < z1 + r * .6 and y0 < y + .3 and y1 > y + .05 for x0, z0, x1, z1, y0, y1 in s.rects): return False
        return flat or not any(math.hypot(x - a, z - c) < q + r and abs(y - yy) < .5 for a, yy, c, q in s.taken)

    def put(s, item, x, y, z, yaw=None, **kw):
        f = globals()[item] if isinstance(item, str) else item
        with s.b.at(x, y, z, s.R.uniform(0, 2 * PI) if yaw is None else yaw), s.b.plain(): f(s.b, s.C, s.R, **kw)
        s.taken.append((x, y, z, RADIUS.get(f.__name__, .2))); s.count += 1

    def fill(s, theme, n, x0, z0, x1, z1, y=0, loose=False, edge=0, cluster=0):
        """Up to n items of a theme in a rectangle. loose ignores keep-outs (table tops). edge > 0 favours the
        border of the rectangle, `edge` metres deep. cluster > 0 gathers items around that many centres."""
        items = THEMES[theme] if isinstance(theme, str) else [(globals()[k] if isinstance(k, str) else k, w) for k, w in theme]
        fs, ws = [i[0] for i in items], [i[1] for i in items]; R = s.R
        cs = [(R.uniform(x0, x1), R.uniform(z0, z1)) for _ in range(cluster)]
        done = 0
        for _ in range(n * 12):
            if done >= n: break
            f = R.choices(fs, ws)[0]; r = RADIUS.get(f.__name__, .2)
            if x1 - x0 < 2 * r * .7 or z1 - z0 < 2 * r * .7: continue
            m = min(r * .7, (x1 - x0) / 2 - 1e-3, (z1 - z0) / 2 - 1e-3)
            if cs: cx, cz = R.choice(cs); x, z = R.gauss(cx, .6), R.gauss(cz, .6)
            elif edge:
                d = m + abs(R.gauss(0, edge * .5)); t = R.random()
                if R.random() < (x1 - x0) / ((x1 - x0) + (z1 - z0)): x, z = x0 + m + t * (x1 - x0 - 2 * m), (z0 + d if R.random() < .5 else z1 - d)
                else: x, z = (x0 + d if R.random() < .5 else x1 - d), z0 + m + t * (z1 - z0 - 2 * m)
            else: x, z = R.uniform(x0 + m, x1 - m), R.uniform(z0 + m, z1 - m)
            if not (x0 + m - 1e-6 <= x <= x1 - m + 1e-6 and z0 + m - 1e-6 <= z <= z1 - m + 1e-6): continue
            if not s.free(x, y, z, r, f.__name__ in FLAT, loose): continue
            s.put(f, x, y, z); done += 1
        return done


# ---------------------------------------------------------------- architectural detail, in a wall frame facing +Z
def vent(b, m, dark, x, y, w=.5, h=.3, n=6):
    b.frame(m, w, h, .03, .02, x, y - h / 2, 0, bev=0); b.panel(dark, x, y, .004, w, h, None)
    for i in range(n):
        with b.at(x, y - h / 2 + (i + .5) * h / n, .012, rx=.6): b.box(m, 0, 0, 0, w, .006, h / n)


def outlet(b, m, dark, x, y=.3):
    b.box(m, x, y, .006, .07, .11, .012)
    for k in (-1, 1): b.box(dark, x, y + k * .022, .013, .025, .025, .003)


def switch(b, m, x, y=1.2):
    b.box(m, x, y, .006, .07, .11, .012); b.box(m, x, y, .016, .015, .03, .012)


def conduit(b, m, pts, r=.015, every=1.0):
    """Pipe along a wall with brackets. pts in the wall frame."""
    b.tube(m, pts, r, 5)
    for a, c in zip(pts, pts[1:]):
        L = math.dist(a, c)
        for i in range(int(L / every)):
            t = (i + .5) / int(L / every); p = [a[k] + (c[k] - a[k]) * t for k in range(3)]
            b.box(m, p[0], p[1], p[2] / 2, r * 3, r * 3, p[2] + r * 2.4)


def junction(b, m, x, y, w=.3, h=.4, d=.12):
    b.box(m, x, y, d / 2, w, h, d); b.box(m, x, y, d + .005, w * .85, h * .88, .01)


def seams(b, m, x0, x1, y0, y1, step=1.2, z=.002, w=.012, rows=0):
    """Dark joints dividing a wall face into panels."""
    n = max(1, round((x1 - x0) / step))
    for i in range(1, n): b.panel(m, x0 + (x1 - x0) * i / n, (y0 + y1) / 2, z, w, y1 - y0, None)
    for j in range(1, rows): b.panel(m, (x0 + x1) / 2, y0 + (y1 - y0) * j / rows, z, x1 - x0, w, None)


def bolts(b, m, pts, r=.012):
    for x, y, z in pts:
        with b.at(x, y, z, rx=PI / 2): b.cyl(m, 0, 0, 0, r, r * .6, 6)
