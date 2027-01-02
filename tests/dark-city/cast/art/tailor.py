"""Garments of the 1940s, each a function of a few measurements. Zones: 0 main cloth, 1 second cloth, 2 trim or leather,
3 buttons, 4 lining, 5 skin or a fifth cloth; painted tints 6 and 7."""
import numpy as np
from scipy import ndimage
from cut import *
from bake import folds, Canvas
from skin import bare, hands, shoe, regions, fitted

PI = np.pi


def G_(c, x, w): return np.exp(-((c - x) / w) ** 2)


# ------------------------------------------------------------------ painters
def chain(*fns):
    fns = [f for f in fns if f]
    def paint(c):
        for f in fns: f(c)
    return paint


def coords(c):
    """Adds body-relative coordinates: ax (abs x), ang (0 front .. pi back), sang (signed), fr (1 on the front)."""
    f = c.f; u = f.u
    c.ax = np.abs(c.X) / u; c.sx = c.X / u; c.sang = wrap(np.arctan2(c.X, c.Z - f.cz)); c.ang = np.abs(c.sang)
    c.fr = (c.ang < PI / 2).astype(float); c.bk = 1 - c.fr
    c.r = np.hypot(c.X, c.Z - f.cz); c.arcx = c.ang * .16 * u   # rough metres round from the front
    c.yy = c.Y
    return c


def cloth(rumple=1., seams=True, hem=True, seed=0, darts=False, vent=0.):
    """The common finish of a tailored body: seams, soft folds, a stitched hem."""
    def paint(c):
        coords(c); f = c.f; u = f.u; R = .16 * u
        if seams:
            c.seam((c.ang - PI / 2) * R, .8)
            c.seam((c.ang - PI) * R, .7 * (1 if seams is True else .5))
            # shoulder seam
            sh = (c.Y > f.sh[1]) & (c.ax > .07)
            c.seam(np.where(sh, c.Z - f.sh[2] + .01 * u, 1.), .7)
        if darts:
            m = G_(c.Y, f.waist, .12 * u); c.seam(np.where(m > .2, (c.ax - .09) * u, 1.), .6 * m)
        if rumple:
            # drag from the armpits, gathers at the waist, long folds below
            folds(c, c.Y + c.ax * .5 * u, c.x, G_(c.ang, 1.3, .5) * G_(c.Y, f.pit - .08 * u, .1 * u), 1.6 * rumple, .045, seed)
            folds(c, c.arcx * 1.0 + c.Y * .2, c.y, G_(c.Y, f.waist, .07 * u), 1.3 * rumple, .05, seed + 1)
            folds(c, c.arcx + .1 * c.Y, c.y, sstep(f.hip, f.hip - .3 * u, c.Y), 2.2 * rumple, .11, seed + 2)
            folds(c, c.Y * .7 + c.arcx * .7, c.y, .6, .5 * rumple, .12, seed + 3)
        if hem and hasattr(c, 't'):
            d = (1 - c.v) * c.size[1]; c.stitch(d - .02 * u, c.x, .8); c.wear += sstep(.03, 0, d) * .5
        if vent:
            m = sstep(vent, vent - .02, c.Y); d = (c.ang - PI) * R
            c.shade *= 1 - .6 * c.line(d, .004) * m; c.hgt -= 2 * c.line(d, .005) * m
        c.wear += .4 * sstep(.5, 1.5, c.noise(.05, seed + 7)) * G_(c.Y, f.sh[1] + .05, .05)
    return paint


def sleeve_paint(rumple=1., seed=0, cuff=0., btn=0, seam=True):
    def paint(c):
        u = c.f.u; L = c.f.armL.l1; s = c.s; a = wrap(c.a); R = .055 * u
        end = s.max()
        if seam: c.seam((wrap(a - 2.4)) * R, .7)
        folds(c, s * L + .02 * np.sin(a * 2), a, G_(s, 1.05, .3) * (.5 + .5 * np.cos(a - .3)), 2.4 * rumple, .035, seed)
        folds(c, s * L, a, G_(s, end - .25, .2), 1.6 * rumple, .04, seed + 1)
        folds(c, s * L + a * .03, a, G_(s, .45, .2), 1.5 * rumple, .05, seed + 2)
        c.wear += .5 * G_(s, 1., .15) * (np.cos(a - PI) > .3)
        if cuff:
            d = (s - (end - cuff)) * L; c.seam(d, 1.); c.raise_(c.inside(-d), 1.)
        for i in range(btn):
            d = np.hypot((s - (end - .08 - i * .07)) * L, wrap(a - 2.2) * R) - .006 * u
            m = c.inside(d); c.raise_(m, 1.5, .002); c.shade *= 1 - .5 * m
    return paint


def leg_paint(rumple=1., seed=0, crease=True, cuff=0.):
    def paint(c):
        u = c.f.u; L = c.f.legL.l1; s = c.s; a = wrap(c.a); R = .08 * u; end = s.max()
        c.seam(wrap(a - PI / 2) * R, .7)
        if crease:
            for k in (0, PI):
                d = wrap(a - k) * R; m = sstep(.35, .6, s); c.hgt += 1.5 * np.exp(-(d / .004) ** 2) * m; c.shade *= 1 + .06 * np.exp(-(d / .006) ** 2) * m
        folds(c, s * L + .02 * np.sin(a), a, G_(s, 1.02, .16) * (.4 + .6 * (np.cos(a - PI) * .5 + .5)), 2.2 * rumple, .04, seed)
        folds(c, s * L + .015 * np.sin(a * 2), a, G_(s, end - .12, .12), 2.6 * rumple, .04, seed + 1)
        folds(c, s * L - a * .04, a, G_(s, .45, .12), 2. * rumple, .05, seed + 2)
        if cuff: d = (s - (end - cuff)) * L; c.seam(d, 1.2); c.raise_(c.inside(-d), 1.5)
        c.wear += .4 * G_(s, 1., .1) * (np.cos(a) > .5)
    return paint


def edge_stitch(k=1., inset=.006, sides='r'):
    def paint(c):
        w, h = c.size
        for sd, d, al in (('l', c.x, c.y), ('r', w - c.x, c.y), ('t', c.y, c.x), ('b', h - c.y, c.x)):
            if sd in sides: c.stitch(d - inset, al, k); c.wear += sstep(.012, 0, d) * .5
    return paint


def pocket(x, y, w=.15, h=.05, kind='flap', both=True, back=False, tilt=0.):
    """Pockets painted on the front. x, y in adult metres across and frame metres up."""
    def paint(c):
        if not hasattr(c, 'ax'): coords(c)
        u = c.f.u; X = (c.ax if both else c.sx) - x; Y = (c.Y - y) / u - X * tilt; side = c.bk if back else c.fr
        if kind == 'flap':
            d = c.rect(X, Y, 0, -h / 2, w, h, .008); m = c.inside(d) * side
            c.raise_(m, 2.2, .005, .35); c.stitch((d + .005) + (1 - side), X, .8)
        elif kind == 'welt':
            d = c.rect(X, Y, 0, 0, w, .022, .003); m = c.inside(d) * side; c.raise_(m, 1.5, .003, .3)
            c.shade *= 1 - .5 * c.line(c.rect(X, Y, 0, .012, w, .001), .003) * side
        elif kind == 'patch':
            d = c.rect(X, Y, 0, -h / 2, w, h, .02); m = c.inside(d) * side
            c.raise_(m, 1.6, .005, .3); c.stitch(d + .006 + (1 - side), X + Y, .9); c.seam(np.where(np.abs(X) < w / 2, Y + .02, 1) + (1 - side), .6)
        elif kind == 'slit':
            d = c.rect(X, Y, 0, 0, w, .004); c.shade *= 1 - .6 * c.inside(d) * side; c.hgt -= 2 * c.inside(d) * side
            c.raise_(c.inside(c.rect(X, Y, 0, 0, w + .01, .025)) * side, 1., .004, .1)
    return paint


def placket(x=0., y0=0., y1=9., w=.03, btn=.08, k=1.):
    def paint(c):
        if not hasattr(c, 'ax'): coords(c)
        u = c.f.u; X = c.sx - x; m = ((c.Y > y0) & (c.Y < y1)) * c.fr
        d = np.abs(X) - w / 2; c.raise_(c.inside(d) * m, 1. * k, .003, .2); c.stitch(np.abs(X) - w / 2 + .004 + (1 - m), c.Y, .7)
        if btn:
            yy = ((c.Y - y0) / u) % btn - btn / 2; b = c.inside(np.hypot(X, yy) - .0055) * m
            c.raise_(b, 1.5, .002, .3); c.shade *= 1 + .15 * b
    return paint


def overlap(x=.02, y1=9., y0=0.):
    """The edge where one front lies over the other."""
    def paint(c):
        if not hasattr(c, 'ax'): coords(c)
        m = ((c.Y < y1) & (c.Y > y0)) * c.fr; d = (c.sx - x) * c.f.u
        c.hgt += 2. * ndimage.gaussian_filter((c.inside(d) * m * (c.sx > x - .2)).astype(np.float32), 1)
        c.shade *= 1 - .55 * c.line(d, .004) * m; c.stitch(d + .008 + (1 - m), c.Y, .7)
    return paint


def stripes(pitch=.02, w=.002, k=.6, ch='z1', check=0., ang=0.):
    def paint(c):
        X = c.x * np.cos(ang) + c.y * np.sin(ang); Y = c.y * np.cos(ang) - c.x * np.sin(ang)
        m = c.line((X % pitch) - pitch / 2, w)
        if check: m = np.maximum(m, c.line((Y % pitch) - pitch / 2, w) * check)
        setattr(c, ch, np.maximum(getattr(c, ch), m * k))
    return paint


def plaid(pitch=.08, k=.7):
    def paint(c):
        a = ((c.x % pitch) < pitch * .4).astype(float); b = ((c.y % pitch) < pitch * .4).astype(float)
        c.z1 = np.maximum(c.z1, (a + b) * .5 * k)
        l = np.maximum(c.line((c.x % pitch) - pitch * .7, .006), c.line((c.y % pitch) - pitch * .7, .006)); c.z2 = np.maximum(c.z2, l * k)
    return paint


def dots(pitch=.03, r=.005, k=1., ch='z1'):
    def paint(c):
        row = np.floor(c.y / pitch); X = (c.x + row * pitch / 2) % pitch - pitch / 2; Y = c.y % pitch - pitch / 2
        setattr(c, ch, np.maximum(getattr(c, ch), c.inside(np.hypot(X, Y) - r) * k))
    return paint


def floral(k=1., scale=.05, seed=3):
    """A scattered print of small five-petalled flowers and leaves."""
    def paint(c):
        p = scale * 1.3; row = np.floor(c.y / p); X = c.x / p + row * .5; col = np.floor(X)
        h = np.sin(col * 12.9898 + row * 78.233 + seed) * 43758.5453; h = h - np.floor(h); h2 = (h * 7.31) % 1
        x = (X - col - .5 - (h - .5) * .35) * p; y = (c.y / p - row - .5 - (h2 - .5) * .35) * p
        r = np.hypot(x, y); a = np.arctan2(y, x) + h * 6
        R = p * (.2 + .08 * h2) * (.72 + .28 * np.cos(a * 5))
        m = c.inside(r - R) * (1 - .8 * c.inside(r - R * .3))
        lx, ly = x * np.cos(h * 6) - y * np.sin(h * 6) - p * .3, x * np.sin(h * 6) + y * np.cos(h * 6)
        leaf = c.inside((np.hypot(lx / 1.8, ly) - p * .07))
        c.z1 = np.maximum(c.z1, m * k); c.z2 = np.maximum(c.z2, leaf * k * (1 - m))
    return paint


def ribs(pitch=.008, k=1., mask=None):
    def paint(c):
        m = 1. if mask is None else mask(c); w = np.sin(c.x / pitch * TAU); c.hgt += w * .8 * k * m; c.shade *= 1 + .06 * w * k * m
    return paint


def tint(fn, ch='z1'):
    def paint(c):
        if not hasattr(c, 'ax'): coords(c)
        setattr(c, ch, np.maximum(getattr(c, ch), fn(c)))
    return paint


def shabby(k=1., seed=5):
    def paint(c):
        n = c.noise(.1, seed, 3); c.shade *= 1 - .1 * k * sstep(.3, 2., n); c.wear += .35 * k * sstep(.8, 2.2, c.noise(.06, seed + 1))
        c.shade *= 1 + .02 * k * c.noise(.02, seed + 2, 2)
    return paint


# ------------------------------------------------------------------ trousers
def trousers(g, zone=0, mat='wool', top=None, end=2.02, ease=.012, width=.012, loose=.85, cuff=.1, rumple=1., taper=0., paint=None, high=.0, belt_=None, seed=0, blouse=0., crease=.06):
    f = g.f; u = f.u; y = (top or f.waist - .02 * u) + high * u
    b = Bodice(f, f.hip - .2 * u, ease=ease * .8, drape=.3, skirt=0)
    W = lambda p: seat_w(f, p)
    def sp(c):
        coords(c); c.seam((c.ang - PI / 2) * .16, .7); c.seam(c.sx * u * 1. + (c.bk > 0) * 0, .8)
        c.stitch(np.where((c.sx > 0) & (c.Y > f.hip - .06 * u), (c.sx - .035) * u, 1) + c.bk, c.Y)
        d = c.Y - (y - .04 * u); c.seam(d, 1.); c.raise_(c.inside(-d), 1.)
        for k in (.07, .1): c.hgt -= 1.2 * G_(c.ax, k, .003) * c.fr * sstep(f.hip - .1, y, c.Y)   # pleats
        folds(c, c.Y + c.ax * .6, c.x, .7, 1. * rumple, .07, seed)
        pocket(.09, f.hip + .04 * u, .12, kind='welt', back=True)(c)
    p = dress(g, b, zone, mat, top=lambda a: b.arc_at(y, a), W=W, paint=chain(sp, paint), edges='t', cols=40, thick=.004,
              hem=lambda a: f.hip - (.15 + .03 * (1 - np.abs(np.sin(a)))) * u, off=lambda t, a: -.012 * u * sstep(.8, 1, t) * np.abs(np.sin(a)) - .07 * u * sstep(.72, 1, t) * (1 - np.abs(np.sin(a))) ** 2)
    leg(g, zone, mat, ease, end, .15, loose, width, taper, folds=.004 * rumple, seed=seed, paint=chain(leg_paint(rumple, seed, crease > 0, cuff), paint), crease=crease, top=b, blouse=blouse, wfn_=W)
    if belt_ is not None: belt(g, b, y - .02 * u, .035, belt_)
    return b


def seat_w(f, p):
    p = np.asarray(p).reshape(-1, 3); u = f.u
    W = f.weights(p, ['hips', 'spine', 'thighL', 'thighR'], k=10)
    k = sstep(f.hip + .08 * u, f.hip - .1 * u, p[:, 1])[:, None]
    return W * k + onehot('hips') * (1 - k) * .999 + W * .001


# ------------------------------------------------------------------ shirts
def tie(g, b, y0, y1, zone=2, mat='satin', w=.045, loose=0., x=0., paint=None, loop=0.):
    """A four-in-hand: a tapered knot under the collar and a broad blade."""
    f = g.f; u = f.u; n = 14; t = np.linspace(0, 1, n)
    y0 = y0 - loose * .025 * u
    ys = mix(y0 - .012 * u, y1, t); xs = x * u + loose * u * .015 * np.sin(t * 3)
    P, N = b.onto(b.front(xs, ys), .005 * u)
    wd = np.interp(t, [0, .08, .92, 1], [.018, .022, w * 1.7, .004])
    ribbon(g, P, wd, zone, mat, nrm=N, paint=paint or stripes(.035, .007, .6, ang=.7), thick=.0025)
    c, nn = b.onto(b.front(x * u, y0 - .002 * u), .006 * u)
    nn = norm(nn + [0, .3, .3]); e1 = norm(np.cross([0, 1, 0], nn)); e2 = np.cross(nn, e1)
    # knot: a soft wedge, wide at the top and narrow below
    k = np.linspace(0, 1, 9)[:, None]; a = np.linspace(0, TAU, 15)[None]
    hw = np.interp(k, [0, .08, .2, .35, 1], [.004, .014, .0165, .0155, .0095]) * u; hd = np.interp(k, [0, .1, .3, .6, 1], [.002, .007, .0085, .008, .0045]) * u
    ca, sa = np.cos(a), np.sin(a); sq = lambda v: np.sign(v) * np.abs(v) ** .75
    G = c + e2 * ((.015 - .034 * k) * u)[..., None] + e1 * (sq(ca) * hw)[..., None] + nn * (sq(sa) * hd + .003 * u)[..., None]
    g.grid(G, wfn(g)(c[None])[0], zone, mat, True, out=c + nn * .003 * u, dens=1., paint=stripes(.03, .006, .5, ang=.5))
    if loop:   # a loosened tie: both ends run up from the knot and in under the collar
        for sg in (1, -1):
            s = np.linspace(0, 1, 6)[:, None]; a = c + e2 * .006 * u + e1 * sg * .004 * u
            e = f.collar(sg * loop, .003 * u, .006 * u)
            Q = np.concatenate([mix(a, e, s) + [0, 0, .002 * u] * np.sin(s * np.pi), f.collar(sg * (loop + np.array([.2, .4])), .004 * u, .0055 * u)])
            ribbon(g, Q, .013, zone, mat, nrm=norm((Q - f.nc) * [1, 0, 1] + [0, .3, 0]), thick=.002, W=lambda p: wfn(g)(c[None])[0])


def bowtie(g, b, y, zone=2, mat='satin'):
    u = g.f.u; c, n = b.onto(b.front(0, y), .014 * u); w = wfn(g)(c[None])[0]
    g.blob(c, np.array([.01, .012, .01]) * u, w, zone, mat, 8, 4)
    for sg in (1, -1): g.blob(c + [sg * .03 * u, 0, -.004 * u], np.array([.026, .02, .008]) * u, w, zone, mat, 8, 5, sq=.6)


def chest_skin(g, low, w=.09):
    """The skin that shows in an open neck, below where the head's own neck ends."""
    f = g.f; u = f.u
    bare(g, lambda R: (R['y'] > low - .03 * u) & (R['x'] < w * u) & (R['fr'] > .2) & (R['arm'] < .3), tris_=300, tuck=lambda R: .004 * sstep(.05 * u, w * u, R['x']), border=True)


def shirt(g, zone=0, mat='cotton', hem=None, sleeves=1.97, tie_=None, bow=False, open_=0., rumple=1., ease=.01, paint=None, tucked=True, seed=0, rolled=False, under=None, collar_=True):
    """hem None: tucked in at the waist."""
    f = g.f; u = f.u; hem = hem or (f.waist - .08 * u if tucked else f.hip - .1 * u)
    if tucked: b = Bodice(f, hem, ease=ease, drape=.55, neck=(0, .006), skirt=0, tuck=(Bodice(f, f.hip - .2 * u, ease=.0096, drape=.3, skirt=0), f.waist - .02 * u))
    else: b = Bodice(f, hem, ease=lambda Y, A: ease + .024 * sstep(f.waist + .12 * u, f.waist, Y), drape=.6, neck=(0, .006), skirt=1.)
    gap = opening(b, [(f.neck - .02 * u - open_ * .12 * u, 0), (f.neck + .05 * u, .05 * open_ + .001)]) if open_ else 0.
    W = lambda p: body_w(f, p)
    dress(g, b, zone, mat, gap=gap, W=W, cols=48, edges=('lr' if tucked else 'lrb') if open_ else ('b' if not tucked else ''),
          paint=chain(cloth(rumple * 1.2, seed=seed, hem=not tucked), placket(0, hem, f.neck - open_ * .12 * u), pocket(.09, f.chest - .02 * u, .1, .11, 'patch', both=False), paint),
          off=(lambda t, a: .006 * u * G_(t, .76, .06)) if tucked else 0.)
    if open_ and not under: chest_skin(g, f.neck - .06 * u - open_ * .12 * u)
    if sleeves:
        sl = sleeve(g, zone, mat, ease * 1.1, sleeves, loose=.6, folds=.004 * rumple, seed=seed, paint=chain(sleeve_paint(rumple * 1.2, seed, 0 if rolled else .2), paint), gather=.004)
        if rolled: band(g, sleeves - .22, sleeves + .01, .012, zone, mat, prof=[(0, -.3), (.1, .8), (.3, 1), (.5, .7), (.7, 1.1), (.9, .9), (1, -.3)])
    if collar_: shirt_collar(g, b, zone, mat, gap=.06 + open_ * .45, soft=open_ * .6, spread=.5 + open_ * .3)
    if tie_ is not None: tie(g, b, f.collar(0., 0, 0)[1] + .004 * u - open_ * .05 * u, f.waist - .02 * u, tie_, loose=rumple - .8 if rumple > 1 else 0)
    if bow: bowtie(g, b, f.collar(0., 0, 0)[1] + .002 * u)
    return b


def front(g, b, y0, w1, zone=1, mat='cotton', vest=None, tie_=2, bow=False, depth=.012, collar_=True, vy=None, scarf=None):
    """What shows in the V of a fastened coat: shirt front, waistcoat, tie and collar, without a whole shirt beneath."""
    f = g.f; u = f.u; i = Bodice(f, y0 - .06 * u, ease=.006, drape=.5, neck=(0, .006), skirt=0)
    # keep it just inside the coat
    W0 = wfn(g); W = lambda p: trunk_w(f, p)
    ytop = f.collar(0., 0, 0)[1]
    span = 1.3
    def sp(c):
        coords(c); placket(0, 0, 9, .028, .07)(c); folds(c, c.Y + c.ax, c.x, 1., 1., .05, 3)
    g.W = W
    if scarf is not None:   # a muffler fills the whole V
        zone, mat = scarf, 'knit'; sp = chain(lambda c: coords(c), ribs(.008, 1.4), lambda c: folds(c, c.Y + c.sx * .8, c.x, 1., 2.5, .03, 4))
    dress(g, i, zone, mat, a0=-span, a1=span, cols=20, W=W, paint=sp, edges='', main=False, rows=14)
    if vest is not None:
        v = Bodice(f, y0 - .06 * u, ease=.011, drape=.6, neck=(-.01, .02), skirt=0); vy = vy or mix(y0, ytop, .45)
        gp = opening(v, [(vy, 0), (ytop + .02 * u, .055)])
        def vp(c):
            coords(c); overlap(.012, vy)(c); edge_stitch(1, .006, 'lr')(c)
        for sg in (1, -1):
            dress(g, v, vest, 'wool', a0=(lambda t: gp(t)) if sg > 0 else -span, a1=span if sg > 0 else (lambda t: -gp(t)), cols=10, W=W, paint=vp, edges='l' if sg > 0 else 'r', main=False, rows=14, thick=.003)
        buttons(g, v, [.0], [vy - .01 * u - k * .05 * u for k in range(4) if vy - k * .05 * u > y0], r=.007)
    if collar_: shirt_collar(g, i, zone, mat, C=24, **(collar_ if isinstance(collar_, dict) else {}))
    if bow: bowtie(g, i, ytop + .002 * u, tie_ if tie_ is not None else 2)
    elif tie_ is not None: tie(g, i, ytop + .004 * u, y0 - .03 * u, tie_)
    if scarf is not None:
        # a muffler wound once about the neck, its ends crossed in the V
        t = np.linspace(0, 1, 12); P, N = i.onto(i.front(mix(.035, -.03, t) * u, mix(ytop + .005 * u, y0 - .03 * u, t)), .006 * u)
        ribbon(g, P, mix(.07, .06, t), scarf, 'knit', nrm=N, thick=.004, paint=chain(ribs(.007), lambda c: folds(c, c.x, c.y, 1., 2., .02, 4)))
        a = np.linspace(0, TAU, 25)[:-1]; P = f.collar(a, .008 * u, .012 * u)
        g.tube(P, (.014 + .004 * np.maximum(np.cos(a), 0)) * u, lambda p: trunk_w(f, p, arms=0, neck=.3), scarf, 'knit', 8, closed=True, up=(0, 1, 0), flat=1.2, paint=ribs(.012), dens=1.)
    g.W = W0
    return i


# ------------------------------------------------------------------ coats and jackets
def coat(g, hem=.42, zone=0, mat='wool', ease=.028, drape=.85, flare=.07, cinch=.0, pad=.015, v=1.2, vw=.075, lapel=.085, kind='notch',
         db=False, nbtn=3, open_=0., stance=None, col=(.028, .048), collar_up=0., belt_=None, lining=4, rumple=1., sleeves=1.93, sease=None,
         pockets='flap', breast=True, cuffs=0., vent=.3, paint=None, spaint=None, lpaint=None, lzone=None, lmat=None, czone=None, cmat=None,
         seed=0, fold=.012, btn=3, bmat='gloss', br=.013, split=None, over=None, skirt=1., strap=False, epaulet=False, flap=False, boxy=.2, cols=48,
         half=False, chest=.005, sflare=0., rows=None, back=None, neck=(-.008, .018), shut=False, cut=None, **kw):
    """A tailored coat or jacket. Heights in adult-male metres. v: where the fronts meet. open_: how far the fronts hang apart."""
    f = g.f; u = f.u; H = f.Y(hem); V = f.Y(v); ytop = f.collar(0., neck[0], neck[1])[1]
    b = Bodice(f, H, ease=ease, drape=drape, flare=flare, cinch=cinch, pad=pad, neck=neck, over=over, skirt=skirt, boxy=boxy, chest=chest, **kw)
    long = H < f.knee + .15 * u
    W = lambda p: body_w(f, p, split=(1. if open_ or long else .6) if split is None else split)
    gorge = ytop - .04 * u
    if open_:
        gap = opening(b, [(H - .1, open_ * 1.5), (f.hip, open_), (V, open_ * .8), (gorge, max(vw, open_)), (ytop + .1, max(vw, open_))])
    else:
        cut = cut if cut is not None else .05 if not long and not db else .012
        gap = opening(b, [(H - .1, 0), (V, 0), (gorge, vw), (ytop + .1, vw)]) if shut else opening(b, [(H - .1, cut + (.03 if long else .02)), (H + .12 * u if not long else f.hip - .15 * u, .0 if not long else .004), (V, 0), (gorge, vw), (ytop + .1, vw)])
    lzone = zone if lzone is None else lzone; lmat = lmat or mat; czone = lzone if czone is None else czone; cmat = cmat or lmat
    pk = []
    py = f.hip + .0 * u
    if pockets == 'flap': pk.append(pocket(.125, py, .16, .06))
    elif pockets == 'patch': pk.append(pocket(.125, py + .03 * u, .16, .18, 'patch'))
    elif pockets == 'slit': pk.append(pocket(.13, py - .02 * u, .16, kind='slit', tilt=1.2))
    if breast: pk.append(pocket(.115, f.chest + .0 * u, .1, kind='welt', both=False, tilt=.1))
    if not open_: pk.append(overlap(-.075 if db else -.018, V))
    body = dress(g, b, zone, mat, gap=gap, W=W, cols=cols, rows=rows, inner=lining, imat='satin' if mat != 'leather' else 'leather', thick=.006,
                 folds=pleats(8, fold, seed=seed) if fold and long else None,
                 paint=chain(cloth(rumple, seed=seed, vent=H + vent * u if vent else 0, darts=cinch > .005), *pk, edge_stitch(.8, .008, 'lr'), paint))
    # lining, so that an open coat is never hollow
    if open_ or long:
        G = body.G; N = body.N; r0 = int(len(G) * (.25 if open_ else .55))
        L = (G - N * .006 * u)[r0::2, ::2]
        idx = (np.arange(len(G))[:, None] * G.shape[1] + np.arange(G.shape[1]))[r0::2, ::2]
        q = g.grid(L, body.W[idx.ravel()], lining, 'satin', flip=True, dens=.25, ao=.6); q.occ = False
    se = sease if sease is not None else ease * .75
    sleeve(g, zone, mat, se, sleeves, loose=.75, folds=.003 * rumple, seed=seed, head=.006 if pad else 0, flare=sflare, thick=.006, inner=lining,
           paint=chain(sleeve_paint(rumple, seed, cuffs, 0 if cuffs or strap else 3), spaint))
    if strap: band(g, sleeves - .2, sleeves - .08, .005, zone, mat)
    g.gorge = None
    if kind:
        w0 = (open_ * .8 if open_ else 0.)
        lapels(g, b, V, gorge, w0 if not db or open_ else -.0, max(vw, open_ if open_ else 0) - .004, lapel, lzone, lmat, kind, paint=chain(edge_stitch(1, .007, 'tr'), lpaint))
    if collar_up:
        collar(g, b, czone, cmat, lambda c: collar_up * (.75 + .25 * np.sin(c * PI)), up=True, a0=.75, flare=.03, thick=.007, paint=chain(edge_stitch(1, .008, 't'), lpaint))
    elif col:
        collar(g, b, czone, cmat, col[0], col[1], .008, a0=.95 if g.gorge else .5, tip=0 if g.gorge else .02, to=g.gorge, thick=.005, paint=chain(edge_stitch(1, .007, 't'), lpaint))
    if nbtn and not open_:
        lo = stance and f.Y(stance) or (f.hip + .02 * u if not long else f.hip - .06 * u)
        ys = np.linspace(V - .01 * u, lo, nbtn) if nbtn > 1 else [V - .01 * u]
        buttons(g, b, [-.075, .075] if db else [.0], ys, r=br, zone=btn, mat=bmat)
    elif nbtn and open_:
        for k in range(nbtn): button(g, b, -(open_ + .03) * u, V - k * .11 * u, br, btn, bmat)
    if belt_ is not None: belt(g, b, f.waist, .05, belt_, 'leather' if belt_ == 2 else (lmat if shut else mat), None if shut else btn, .008)
    if epaulet:
        i0 = len(g.pieces); xs = np.linspace(.09, f.sh[0] / u + .01, 6) * u
        P = np.stack([xs, np.full(6, f.sh[1] + .1 * u), np.full(6, f.sh[2])], 1); P, N = b.onto(P, .004 * u)
        ribbon(g, P, .045, zone, mat, nrm=N); g.stud(P[1] + N[1] * .003, N[1], .008 * u, wfn(g)(P[1:2])[0], btn, bmat); g.mirror_from(i0)
    if flap:   # storm flap over the right breast
        P2 = quad((-.19 * u, f.sh[1] + .02 * u), (-.09 * u, gorge - .06 * u), (-.1 * u, f.chest - .1 * u), (-.2 * u, f.chest - .06 * u), 6, 6)
        patch(g, b, P2, zone, mat, .004, .004, paint=edge_stitch(1, .007, 'blr'))
        wrapon(g, b, f.sh[1] + .06 * u, f.chest - .1 * u, PI - 1.25, PI + 1.25, zone, mat, .006, .004, R=6, paint=edge_stitch(1, .007, 'b'), edges='blr')
    if half: wrapon(g, b, f.waist + .025 * u, f.waist - .025 * u, PI - .8, PI + .8, zone, mat, .006, .004, R=2)
    g.V = V; g.vw = vw
    return b


def vest(g, zone=0, mat='wool', back=1, v=1.3, paint=None, chain_=False, over=None):
    """Waistcoat. `over` is the bodice of the shirt beneath, whose body is drawn in under it."""
    f = g.f; u = f.u; V = f.Y(v); ytop = f.collar(0., 0, 0)[1]
    b = Bodice(f, f.hip - .02 * u, ease=.008 if over else .02, drape=.6, neck=(-.015, .03), skirt=.3, cinch=.004, over=over)
    if over is not None: tuck_under(g.body, b, lambda p: sstep(.05 * u, .09 * u, np.abs(p[:, 0])) + (p[:, 2] < f.cz) + (p[:, 1] < V))
    gap = opening(b, [(f.hip - .2, .05), (f.hip + .02 * u, 0), (V, 0), (ytop, .06), (ytop + .1, .06)])
    def vp(c):
        coords(c); c.z1 = sstep(1.75, 1.85, c.ang)   # satin back
        c.seam((np.hypot((c.ang - PI / 2) * .16 / u, (c.Y - f.sh[1]) / u * .8) - .1), 1)
        if chain_:
            x = c.sx; y = (c.Y - (f.waist - .03 * u)) / u + .03 * np.sin(np.clip(x / .1, 0, 1) * PI)
            m = c.line(y, .004) * (x > 0) * (x < .1) * c.fr; c.z2 = m; c.hgt += m * 2
    dress(g, b, zone, mat, gap=gap, W=(lambda p: body_w(f, p)) if over else (lambda p: trunk_w(f, p, arms=.15)), hem=lambda a: f.hip + (.0 + .05 * sstep(0, 1.2, np.abs(wrap(a)))) * u - .03 * u,
          paint=chain(cloth(.6, hem=False), vp, pocket(.09, f.waist - .03 * u, .09, kind='welt'), pocket(.09, f.chest - .06 * u, .08, kind='welt'), overlap(-.012, V), edge_stitch(1, .006, 'lrb'), paint), thick=.004)
    buttons(g, b, [0], np.linspace(V - .01 * u, f.hip + .05 * u, 5), r=.007)
    return b


def tuck_under(p, b, where, depth=.012):
    """Draws an inner layer in beneath the bodice b wherever where(points) holds."""
    c, n = b.onto(p.v, -depth * b.u); d = ((p.v - c) * n).sum(1)
    k = np.clip(where(p.v), 0, 1) * (d > 0)
    p.v = p.v - n * (np.maximum(d, 0) * k)[:, None]


def suit(g, mat='wool', vest_=None, tie_=2, bow=False, **kw):
    o = dict(hem=.76, ease=.024, drape=.8, flare=.015, cinch=.008, pad=.014, v=1.17, vw=.07, lapel=.085, nbtn=2, vent=.18, fold=0, br=.011, stance=1.02)
    o.update(kw); b = coat(g, mat=mat, **o)
    if not o.get('open_'): front(g, b, g.V, g.vw, 1, vest=vest_, tie_=tie_, bow=bow)
    return b


# ------------------------------------------------------------------ dresses, skirts, gowns
def neckline(b, front_, back_=None, side=None, v=0.):
    """top(a) for a neckline cut down to given heights (frame metres)."""
    back_ = front_ if back_ is None else back_; side = b.f.sh[1] + .2 if side is None else side
    def top(a):
        c = np.cos(a)
        y = np.where(c > 0, mix(side, front_, np.abs(c) ** (.8 + 4 * v)), mix(side, back_, np.abs(c) ** .8))
        return b.arc_at(y, a)
    return top


def skirt(g, hem=.42, zone=0, mat='wool', top=None, ease=.012, flare=.08, fold=.012, n=10, paint=None, sharp=1., W=None, cols=48, **kw):
    f = g.f; u = f.u; y = top or f.waist; H = f.Y(hem)
    b = Bodice(f, H, ease=ease, drape=.5, flare=flare, **kw)
    dress(g, b, zone, mat, top=lambda a: b.arc_at(y, a), W=W or (lambda p: body_w(f, p)), cols=cols, folds=pleats(n, fold, seed=2, sharp=sharp),
          paint=chain(cloth(.6, seed=4), lambda c: (c.seam(c.Y - (y - .035 * u), 1)), paint), edges='b')
    return b


def dress_(g, hem=.42, zone=0, mat='cotton', ease=.01, flare=.1, fold=.014, n=11, neck_f=1.42, neck_b=1.47, v=0., sleeves=.5, puff=0., sease=.01, cinch=.006,
           belt_=None, paint=None, spaint=None, drape=.45, collar_=None, czone=1, seed=0, sflare=0., straps=False, sweetheart=0., cols=52, hang=None, **kw):
    f = g.f; u = f.u; H = f.Y(hem)
    b = Bodice(f, H, ease=ease, drape=drape, flare=flare, cinch=cinch, neck=kw.pop('neck', (-.005, .012)), hang=hang, **kw)
    if straps:
        def top(a):
            c = np.cos(a); y = f.Y(neck_f) * (c > 0) + f.Y(neck_b) * (c <= 0)
            y = mix(f.pit + .0 * u, y, np.abs(c) ** .7) + sweetheart * u * (np.exp(-((np.abs(wrap(a)) - .45) / .3) ** 2) - .6 * np.exp(-(wrap(a) / .15) ** 2))
            return b.arc_at(y, a)
    else: top = neckline(b, f.Y(neck_f), f.Y(neck_b), v=v)
    dress(g, b, zone, mat, top=top, cols=cols, folds=pleats(n, fold, f.hip + .05 * u, seed), edges='tb', thick=.003,
          paint=chain(cloth(.6, seed=seed, darts=True), lambda c: c.seam(c.Y - f.waist, .8), edge_stitch(.7, .006, 't'), paint))
    if straps:
        i0 = len(g.pieces); P, N = over_shoulder(b, .085 * u, f.Y(neck_f) - .01, f.Y(neck_b) - .01, .0)
        ribbon(g, P, .018, zone, mat, nrm=N, W=lambda p: f.weights(p, TRUNK)); g.mirror_from(i0)
    if sleeves: sleeve(g, zone, mat, sease, sleeves, loose=.3, puff=puff, folds=.002, seed=seed, paint=chain(sleeve_paint(.6, seed), spaint or paint), flare=sflare, gather=.006 if puff else 0)
    if collar_: collar(g, b, czone, 'cotton', .012, collar_, .004, a0=.15, point=.01, thick=.003)
    if belt_ is not None: belt(g, b, f.waist, .035, belt_, 'leather' if belt_ == 2 else mat)
    return b


def gown(g, zone=0, mat='satin', **kw):
    """Bias-cut evening gown to the floor."""
    f = g.f; u = f.u
    def gp(c):
        coords(c); folds(c, c.Y + c.sx * .8, c.x, G_(c.Y, f.chest - .05 * u, .06 * u) * c.fr, 1.8, .03, 3)   # gathered bodice
        folds(c, c.Y * .6 - c.sx, c.x, G_(c.Y, f.hip, .1), 1.2, .06, 5)
    o = dict(hem=.03, ease=.006, flare=lambda a: .1 + .06 * np.maximum(-np.cos(a), 0), fold=.02, n=9, neck_f=1.36, neck_b=1.25, sleeves=0, straps=True, sweetheart=.03, drape=.25, cinch=.004, hang=f.hip - .12 * u, paint=gp)
    o.update(kw); return dress_(g, zone=zone, mat=mat, **o)


def robe(g, hem=.2, zone=0, mat='satin', trim=1, tmat=None, **kw):
    f = g.f; u = f.u
    o = dict(hem=hem, ease=.022, drape=.7, flare=.07, cinch=.012, pad=0, v=1.2, vw=.06, lapel=.07, kind='shawl', nbtn=0, col=(.02, .05), belt_=trim, lining=zone,
             pockets='patch', breast=False, vent=0, shut=True, split=.3, lzone=trim, lmat=tmat or mat, sflare=.03, sleeves=1.85, boxy=0, cuffs=.25, fold=.016)
    o.update(kw); b = coat(g, zone=zone, mat=mat, **o)
    # knot and hanging ends
    c, n = b.onto(b.front(.04 * u, f.waist), .015 * u); w = wfn(g)
    g.blob(c, np.array([.02, .028, .012]) * u, w(c[None])[0], trim, tmat or mat, R=rot([0, 0, 1], 20), sq=.7)
    for sg in (-1, 1):
        t = np.linspace(0, 1, 8); P, N = b.onto(b.front(.04 * u + sg * .03 * u * t, f.waist - t * (.3 + .05 * sg) * u), .012 * u); ribbon(g, P, .04, trim, tmat or mat, nrm=N)
    return b


# ------------------------------------------------------------------ the Strangers
def carapace(k=1., seed=0):
    """Ridged, overlapping plates like the shell of an insect, worked into leather."""
    def paint(c):
        coords(c); f = c.f; u = f.u; y = (c.Y - f.hip) / u; x = c.ax
        # chevrons down the chest and back
        ch = (y - x * .9) / .055; cell = ch % 1; m = sstep(-.02, .05, y) * sstep(.5, .42, y) * sstep(.2, .15, x)
        c.hgt += (cell ** 1.5) * 4 * m * k; c.shade *= 1 - .45 * G_(cell, .02, .06) * m * k; c.wear += G_(cell, .9, .08) * m * .8
        # central keel
        c.hgt += 4 * G_(x, 0, .012) * k * sstep(-.1, 0, y); c.shade *= 1 - .4 * G_(x, .018, .004) * k
        # long flutes in the skirt
        fl = np.sin(c.ang * 14) ; lo = sstep(.0, -.15, y)
        c.hgt += fl * 2.5 * lo * k; c.shade *= 1 - .25 * sstep(.6, 1, -fl) * lo * k
    return paint


def ridges(k=1.):
    def paint(c):
        s = c.s; cell = (s * 7 + .3 * np.cos(c.a)) % 1; m = G_(s, .35, .3) + G_(s, 1.6, .25) * .7
        c.hgt += cell ** 1.5 * 3.5 * m * k; c.shade *= 1 - .4 * G_(cell, .02, .07) * m * k; c.wear += G_(cell, .9, .1) * m * .7
    return paint


def stranger_coat(g, hem=.16, ornate=1., collar_h=.11, seed=0, flare=.09, mantle=False):
    f = g.f; u = f.u; H = f.Y(hem)
    b = Bodice(f, H, ease=.026, drape=.8, flare=flare, cinch=.014, pad=.022, neck=(0, .016), boxy=.15, chest=.012)
    W = lambda p: body_w(f, p, split=.8)
    gap = opening(b, [(H - .1, .07), (f.hip - .1 * u, 0), (9, 0)])
    dress(g, b, 0, 'leather', gap=gap, W=W, cols=52, inner=0, thick=.007, folds=pleats(12, .014, seed=seed, sharp=.7), paint=chain(cloth(.5, seed=seed, seams=False), carapace(ornate, seed)))
    sleeve(g, 0, 'leather', .016, 1.95, loose=.5, folds=.002, head=.012, flare=.012, paint=chain(sleeve_paint(.6, seed), ridges(ornate)))
    band(g, 1.62, 1.93, .008, 1, 'leather', prof=[(0, 0), (.1, 1.6), (.5, 1), (1, .6)])
    # high flaring collar, open at the throat
    collar(g, b, 0, 'leather', lambda c: collar_h * (.55 + .45 * np.sin(c * PI) ** .7), up=True, a0=.55, flare=.045, thick=.008, paint=lambda c: ribs(.02, 2.)(c))
    collar(g, b, 1, 'leather', .06, up=True, a0=.02, flare=-.004, thick=.006, lift=-.005, C=16)   # stock about the throat
    if mantle:   # layered pauldrons
        for i in range(3 if ornate >= 1 else 2):
            i0 = len(g.pieces); L = f.armL; s = np.linspace(-.25 + i * .13, .12 + i * .13, 5)[:, None]; a = np.linspace(-.6, PI + .6, 11)[None]
            r = g.sleeve.rad(np.clip(s, .3, 1), a) + (.022 - .006 * i) * u + .012 * u * ((s - s[0]) / (s[-1] - s[0]))
            G = L.at(s, a, r)
            w = mix(trunk_w(f, G, arms=.5), onehot('upperArmL')[None], .3 + .25 * i)
            g.shell(G, w, 1 if i == 1 else 0, 'leather', .006 * u, edges='blr', out=L.axis(s), lip=.02); g.mirror_from(i0)
    belt(g, b, f.waist - .01 * u, .06, 1, 'leather', 3, .01)
    # clasps down the breast
    for i in range(4):
        y = f.chest + .06 * u - i * .065 * u
        for sg in (1, -1): button(g, b, sg * .035 * u, y, .009, 3, 'metal', .004)
    return b


def book_robe(g):
    f = g.f; u = f.u; H = .04
    b = stranger_coat(g, .1, 1.3, .15, 3, .09, mantle=False)
    o = Bodice(f, H, ease=.02, drape=.95, flare=.04, over=b, pad=.03, neck=(-.01, .04), skirt=1)
    gap = opening(o, [(0, .13), (f.hip, .1), (f.chest, .09), (f.neck + .1, .07)])
    W = lambda p: body_w(f, p, split=1.)
    dress(g, o, 2, 'velvet', gap=gap, W=W, cols=52, inner=2, imat='velvet', thick=.01, folds=pleats(10, .018, f.hip + .1, 5), main=False,
          paint=chain(cloth(.6, seed=8), tint(lambda c: sstep(.06, .05, np.minimum(c.x, c.size[0] - c.x)) * .9), lambda c: c.seam(np.minimum(c.x, c.size[0] - c.x) - .06, 1.5)))
    # heavy mantle over the shoulders
    g.W = W
    m = Bodice(f, f.chest - .1, ease=.035, drape=1, over=o, pad=.03, neck=(0, .05))
    gp = opening(m, [(0, .09), (9, .07)], f.chest - .05 * u)
    dress(g, m, 1, 'leather', gap=gp, W=lambda p: trunk_w(f, p, arms=.6), hem=lambda a: f.chest - (.02 + .1 * np.maximum(-np.cos(a), 0)) * u, main=False, thick=.01, cols=44,
          paint=chain(carapace(1.2), lambda c: setattr(c, 'hgt', c.hgt + 3 * np.sin(c.u * TAU * 24))))
    return b


# ------------------------------------------------------------------ close-fitting things
def smin(a, b, k=.01):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return mix(b, a, h) - k * h * (1 - h)


def tank(f, front_=1.40, back_=1.42, strap=(.07, .115), pit=.0, leg_=.4, v=0., low=None, heart=0., scoop=.6):
    """Field for a sleeveless top. Heights and strap edges in adult-male metres; strap None for a strapless top."""
    u = f.u; yf, yb = f.Y(front_), f.Y(back_); yp = f.pit + pit * u
    def field(R):
        x, y, c = R['x'] / u, R['y'], R['fr']
        w = strap[0] if strap else .1
        t = np.clip(x / w, 0, 1.5)
        rise = (t ** 2.5 * scoop * .05 + v * t) * u
        neck = mix(yb, yf, sstep(-.3, .3, c)) + rise * (1 if strap else 0) + heart * u * np.exp(-((x - .085) / .045) ** 2) * (c > 0)
        d = neck - y
        if strap:
            band_ = np.minimum(x - strap[0], strap[1] - x) * u
            # armhole: an ellipse about the shoulder
            hole = (np.hypot((x - strap[1] - .09) / .09, (y - yp - .12 * u) / (.12 * u)) - 1) * .1 * u
            d = smin(-smin(-d, -band_, .015 * u), hole, .015 * u)
        d = np.minimum(d, np.minimum((.6 - R['arm']) * .1, f.neck + .01 * u - y))
        bot = (y - low) if low is not None else np.where(R['leg'] > .3, (leg_ - R['l']) * .4, 1.)
        return np.minimum(d, bot)
    return field


def clad(g, field, zone=0, mat='cotton', grow=.006, paint=None, show=None, smooth_=6, tris_=3000, stris=2400, margin=.03, **kw):
    """A fitted garment together with the skin it leaves bare. show(R) bounds the skin (default: everything above the ankles)."""
    f = g.f; u = f.u
    fitted(g, field, zone, mat, grow, smooth_, tris_, paint, **kw)
    show = show or (lambda R: R['y'] - .05 * u)
    bare(g, lambda R: (field(R) < margin * u) & ((show(R) > 0) | (R['arm'] > .5)), tris_=stris, tuck=lambda R: .012 * sstep(.0, .02 * u, field(R)))


def knit_paint(k=1., seed=0):
    def paint(c):
        coords(c); f = c.f; u = f.u
        folds(c, c.Y + c.ax * .4, c.x, G_(c.Y, f.waist, .1 * u), 1.2 * k, .05, seed)
        folds(c, c.Y - c.ax * .6, c.x, G_(c.Y, f.hip - .05 * u, .06 * u), 1.2 * k, .04, seed + 1)
        w = np.sin(c.arcx / (.006 * u) * TAU); c.hgt += .25 * w
        binding()(c)
    return paint


def binding(w=.008, ch=None):
    """A bound edge round every opening of a fitted garment."""
    def paint(c):
        if not hasattr(c, 'edge'): return
        e = c.edge / c.f.u; m = c.inside(e - w)
        c.raise_(m, 1., .003, .25); c.stitch(e - w * .6, c.x + c.y, .8)
        if ch: setattr(c, ch, np.maximum(getattr(c, ch), m))
    return paint


def undershirt(g, zone=0, mat='cotton'):
    f = g.f; u = f.u
    fld = tank(f, 1.40, 1.47, (.075, .125), -.01, low=f.waist - .08 * u)
    clad(g, fld, zone, mat, .008, knit_paint(1.2), show=lambda R: R['y'] - (f.waist - .02 * u), tris_=2400, stris=3000)


def swimsuit(g, zone=0, mat='knit', stripes_=True):
    """A one-piece wool bathing suit of the 1920s."""
    f = g.f; u = f.u
    fld = tank(f, 1.40, 1.40, (.075, .125), -.02, leg_=.42)
    def paint(c):
        knit_paint(.3)(c)
        if stripes_: c.z1 = c.inside((np.abs((c.Y / (.06 * u)) % 1 - .5) - .25) * .06 * u, .003) * sstep(f.waist - .01, f.waist, c.Y) * .9
    clad(g, fld, zone, mat, .009, paint, tris_=3600, stris=3600, show=lambda R: np.where(R['leg'] > .5, R['l'] - .3, R['y'] - f.waist))
    # loose trunks and a short modesty skirt, as such suits had
    trousers(g, zone, mat, top=f.waist, end=.5, ease=.012, width=.004, loose=.3, cuff=0, rumple=.6, crease=0)
    b = Bodice(f, f.hip - .13 * u, ease=.022, drape=.8, flare=.012, skirt=1)
    dress(g, b, zone, mat, top=lambda a: b.arc_at(f.waist + .01 * u, a), W=lambda p: body_w(f, p, follow=.7), cols=44, edges='b', thick=.004, main=False, paint=cloth(.5, seams=False))
    g.W = lambda p: body_w(f, p); belt(g, b, f.waist, .035, 2, 'cotton', None, .005)


def evening(g, zone=0, mat='satin', neck_f=1.39, neck_b=1.33, flare=.1, hem=.03, strap=(.09, .125), heart=.015, seed=0):
    """Evening gown: a fitted bodice over a bias-cut skirt to the floor."""
    f = g.f; u = f.u; yj = f.waist
    fld = tank(f, neck_f, neck_b, strap, .0, low=yj - .06 * u, heart=heart, scoop=.4)
    def gp(c):
        coords(c); folds(c, c.Y + c.sx * .8, c.x, G_(c.Y, f.chest - .03 * u, .07 * u) * c.fr, 1.5, .035, 3)
        c.seam((c.ang - PI / 2) * .16, .7); binding(.006)(c)
    clad(g, fld, zone, mat, .009, gp, show=lambda R: R['y'] - (yj + .0 * u), smooth_=8, tris_=3000, stris=3200)
    b = Bodice(f, f.Y(hem), ease=lambda Y, A: .008 + .008 * sstep(yj - .15, yj - .03, Y), drape=.3, flare=lambda a: flare + .05 * np.maximum(-np.cos(a), 0), hang=f.hip - .15 * u, skirt=.8)
    dress(g, b, zone, mat, top=lambda a: b.arc_at(yj, a), cols=56, folds=pleats(9, .02, f.hip, seed), edges='b', thick=.003,
          paint=chain(cloth(.5, seed=seed), lambda c: folds(c, c.Y * .6 - c.sx, c.x, G_(c.Y, f.hip, .1), 1.2, .06, 5)))
    wrapon(g, b, yj + .025 * u, yj - .025 * u, 0, TAU, zone, mat, .012, .004, R=5, edges='', prof=[(0, -.9), (.2, .3), (.5, .5), (.8, .3), (1, -.1)], paint=lambda c: folds(c, c.Y, c.x, 1., 1.5, .015, 2))
    return b
