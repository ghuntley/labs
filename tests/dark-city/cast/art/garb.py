"""Further garments: knitwear, uniforms, workwear, day dresses and the odds worn with them."""
import numpy as np
from tailor import *
from skin import fine


# ------------------------------------------------------------------ painters
def hstripes(pitch=.05, k=.9, duty=.5, ch='z1', mask=None):
    def paint(c):
        m = (((c.Y / c.f.u) % pitch) < pitch * duty).astype(float) * k
        if mask is not None: m = m * mask(c)
        setattr(c, ch, np.maximum(getattr(c, ch), m))
    return paint


def vstripes(pitch=.03, duty=.4, k=.8, ch='z1'):
    """Stripes that run down the body."""
    def paint(c):
        if not hasattr(c, 'ax'): coords(c)
        limb = hasattr(c, 's') and not hasattr(c, 't'); n = round((.5 if limb else 1.) / pitch)
        x = (c.a if limb else c.sang) / TAU * n
        m = ((x % 1) < duty).astype(float) * k
        setattr(c, ch, np.maximum(getattr(c, ch), m))
    return paint


def cables(pitch=.05, k=1.):
    def paint(c):
        if not hasattr(c, 'ax'): coords(c)
        x = c.arcx / c.f.u; y = c.Y / c.f.u
        cell = (x / pitch) % 1 - .5; w = np.sin(y / pitch * 5) * .22
        r = G_(cell, w, .1) + G_(cell, -w, .1); m = sstep(.17, .13, c.ax) * (c.fr + c.bk * .5)
        c.hgt += r * 2.2 * k * m + np.sin(x / .012 * TAU) * .6 * (1 - m); c.shade *= 1 - .12 * (1 - np.clip(r, 0, 1)) * m * k
    return paint


def argyle(pitch=.09, k=.8):
    def paint(c):
        if not hasattr(c, 'ax'): coords(c)
        x = c.sx / pitch; y = c.Y / c.f.u / (pitch * 1.4)
        a, b = x + y, x - y; m = ((np.floor(a) + np.floor(b)) % 2) * (c.fr + c.bk)
        c.z1 = np.maximum(c.z1, m * k)
        l = np.maximum(c.line(((a + .5) % 1 - .5) * pitch, .004), c.line(((b + .5) % 1 - .5) * pitch, .004)); c.z2 = np.maximum(c.z2, l * .8)
    return paint


def quilt(pitch=.05, k=1.):
    def paint(c):
        a = ((c.x + c.y) / pitch) % 1 - .5; b = ((c.x - c.y) / pitch) % 1 - .5
        d = .5 - np.maximum(np.abs(a), np.abs(b)); c.hgt += np.sqrt(d) * 4 * k; c.shade *= 1 - .25 * sstep(.08, 0, d) * k
    return paint


def band_y(y0, y1, ch='z1', k=1.):
    """A painted band between two heights in adult metres."""
    def paint(c):
        a, b = c.f.Y(y0), c.f.Y(y1); m = sstep(a - .002, a + .002, c.Y) * sstep(b + .002, b - .002, c.Y)
        setattr(c, ch, np.maximum(getattr(c, ch), m * k))
    return paint


def band_s(s0, s1, ch='z1', k=1.):
    def paint(c):
        m = sstep(s0 - .01, s0 + .01, c.s) * sstep(s1 + .01, s1 - .01, c.s); setattr(c, ch, np.maximum(getattr(c, ch), m * k))
    return paint


def ribbed(where, pitch=.01, k=1.):
    """Ribbing wherever where(c) holds."""
    def paint(c):
        if not hasattr(c, 'ax'): coords(c)
        m = where(c); x = c.a * .05 if hasattr(c, 's') and not hasattr(c, 't') else c.sang * .16
        w = np.sin(x / pitch * TAU); c.hgt += w * 1.2 * k * m; c.shade *= 1 - (.06 + .05 * w) * k * m
    return paint


def trim_edge(w=.03, ch='z1', sides='lrb'):
    def paint(c):
        W_, H_ = c.size; d = np.full_like(c.x, 9.)
        for s_, e in (('l', c.x), ('r', W_ - c.x), ('t', c.y), ('b', H_ - c.y)):
            if s_ in sides: d = np.minimum(d, e)
        m = c.inside(d - w * c.f.u); setattr(c, ch, np.maximum(getattr(c, ch), m)); c.seam(d - w * c.f.u, .8)
    return paint


def stains(k=1., seed=3):
    def paint(c):
        c.shade *= 1 - .14 * k * sstep(.6, 2., c.noise(.09, seed, 3))
    return paint


# ------------------------------------------------------------------ trimmings
def braces(g, b, zone=2, mat='cotton', w=.035, x=.1):
    """Braces over both shoulders, crossing at the back."""
    f = g.f; u = f.u; i0 = len(g.pieces); W0 = g.W; g.W = lambda p: trunk_w(f, p, arms=.2)
    P, N = over_shoulder(b, x * u, f.waist - .03 * u, f.waist - .03 * u, .006, 28, x1=.05 * u)
    ribbon(g, P, w, zone, mat, nrm=N, thick=.003)
    c, n = b.onto(b.front(x * u, f.chest - .08 * u), .01 * u); g.blob(c, np.array([.022, .012, .004]) * u, g.W(c[None])[0], 3, 'metal', 8, 4, sq=.4)
    g.mirror_from(i0); g.W = W0


def sash(g, b, zone=2, mat='leather', w=.05, bag=False, off=.012):
    """A strap from the right shoulder to the left hip, with a satchel if asked."""
    f = g.f; u = f.u
    t = np.linspace(0, 1, 14); x = mix(-.11, .15, t) * u; y = mix(f.sh[1] + .05 * u, f.hip + .02 * u, t)
    W0 = g.W; g.W = lambda p: trunk_w(f, p, arms=.2)
    for back in (False, True):
        P, N = b.onto(b.front(x, y, 0, back), off * u); ribbon(g, P, w, zone, mat, nrm=N, thick=.004, paint=edge_stitch(.8, .006, 'lr'))
    P, N = over_shoulder(b, -.11 * u, f.sh[1] + .03 * u, f.sh[1] + .03 * u, off, 10); ribbon(g, P, w, zone, mat, nrm=N, thick=.004)
    g.W = W0
    if bag:
        c = b.on(f.hip - .02 * u, 1.35, .06 * u); R = rot([0, 1, 0], 77)
        w_ = blend(hips=.8, thighL=.2)
        g.blob(c, np.array([.16, .13, .045]) * u, w_, zone, mat, 12, 8, R=R, sq=.35, dens=1.)
        g.blob(c + R @ np.array([0, .05, .012]) * u, np.array([.165, .085, .045]) * u, w_, zone, mat, 12, 6, R=R, sq=.35)
        g.blob(c + R @ np.array([0, -.02, .058]) * u, np.array([.015, .015, .005]) * u, w_, 3, 'metal', 8, 4, R=R, sq=.4)


def badge(g, b, x=.1, y=None, zone=3, r=.025):
    f = g.f; u = f.u; c, n = b.onto(b.front(x * u, y or f.chest + .02 * u), .006 * u)
    e1 = norm(np.cross([0, 1, 0], n)); e2 = np.cross(n, e1); R = np.stack([e1, e2, n], 1)
    g.blob(c, np.array([r, r * 1.2, .005]) * u, wfn(g)(c[None])[0], zone, 'metal', 10, 6, R=R, sq=.6)


def bow(g, c, n, zone=2, mat='satin', s=1., tails=0.):
    u = g.f.u * s; w = wfn(g)(np.asarray(c)[None])[0]
    e1 = norm(np.cross([0, 1, 0], n)); e2 = np.cross(n, e1); R = np.stack([e1, e2, n], 1)
    g.blob(c, np.array([.014, .016, .012]) * u, w, zone, mat, 8, 4, R=R)
    for sg in (1, -1):
        g.blob(c + e1 * sg * .04 * u, np.array([.036, .026, .01]) * u, w, zone, mat, 8, 5, R=R, sq=.7)
        if tails: g.tube([c, c + e1 * sg * .02 * u - e2 * tails * .5 * u, c + e1 * sg * .035 * u - e2 * tails * u], .016 * u, w, zone, mat, 6, up=e1, flat=.2)


def apron(g, b, hem=.55, zone=1, mat='cotton', bib=True, span=1.15, off=.018, paint=None, over=None):
    f = g.f; u = f.u; H = f.Y(hem); y = f.waist
    a = Bodice(f, H, ease=off, drape=.9, flare=.03, over=over or b, skirt=1)
    W = lambda p: body_w(f, p)
    p = dress(g, a, zone, mat, top=lambda q: a.arc_at(y + .02 * u, q), a0=-span, a1=span, cols=24, W=W, main=False, edges='blr', thick=.003, inner=zone,
          folds=pleats(10, .006, f.hip, 3), paint=chain(cloth(.8, seams=False), pocket(.09, f.hip, .13, .14, 'patch'), edge_stitch(1, .008, 'lrb'), paint))
    lining(g, p, zone, mat, 0)
    belt(g, a, y + .01 * u, .03, zone, mat, None, .004)
    c, n = a.onto(a.on(y, PI), .01 * u); bow(g, c, n, zone, mat, 1., .18)
    if bib:
        W0 = g.W; g.W = lambda p: trunk_w(f, p, arms=.2)
        P2 = quad((-.1 * u, f.chest + .05 * u), (.1 * u, f.chest + .05 * u), (.13 * u, y), (-.13 * u, y), 8, 8)
        patch(g, b, P2, zone, mat, .012, .003, paint=chain(edge_stitch(1, .008, 'tlr'), pocket(0, f.chest - .02 * u, .1, .09, 'patch', both=False), paint), edges='tlr')
        i0 = len(g.pieces); P, N = b.onto(np.array([b.front(.09 * u, f.chest + .04 * u), b.front(.075 * u, f.sh[1]), f.collar(.9, .0, .015 * u), f.collar(1.8, .0, .015 * u), f.collar(PI, -.005 * u, .015 * u)]))
        P = spline(P, 12); P, N = b.onto(P, .012 * u); ribbon(g, P, .025, zone, mat, nrm=N); g.mirror_from(i0); g.W = W0
    return a


def scarf(g, b, zone=2, mat='knit', paint=None, long=.35):
    f = g.f; u = f.u; W0 = g.W; g.W = lambda p: trunk_w(f, p, arms=.1)
    a = np.linspace(0, TAU, 25)[:-1]; P = f.collar(a, .004 * u, .028 * u)
    g.tube(P, .024 * u, g.W, zone, mat, 8, closed=True, up=(0, 1, 0), flat=1.1, paint=paint or ribs(.01), dens=1.)
    for sg, L in ((1, long), (-1, long * .8)):
        t = np.linspace(0, 1, 10); P, N = b.onto(b.front(sg * mix(.04, .07, t) * u, mix(f.Y(1.5), f.Y(1.5) - L * u, t)), .02 * u)
        ribbon(g, P, .09, zone, mat, nrm=N, thick=.008, paint=paint or ribs(.01))
    g.W = W0


def pearls(g, b, zone=3, drop=.06, n=30, mat='gloss'):
    """A string of beads lying on the cloth about the neck."""
    f = g.f; u = f.u; a = np.linspace(0, TAU, 200, endpoint=False)
    P, N = b.onto(b._col((.012 + drop * np.maximum(np.cos(a), 0) ** 2.5) * u, a), .006 * u)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    for s in np.linspace(0, L[-1], n, endpoint=False):
        p = np.array([np.interp(s, L, P[:, k]) for k in range(3)])
        g.blob(p, np.full(3, .006 * u), wfn(g)(p[None])[0], zone, mat, 6, 4)


def stole(g, zone=2, mat='fur'):
    """A fur stole about the shoulders."""
    f = g.f; u = f.u; b = Bodice(f, f.hip, ease=.01, drape=.6)
    t = np.linspace(0, 1, 24); a = mix(.35, TAU - .35, t); e = np.minimum(t, 1 - t)
    y = mix(f.waist + .05 * u, f.sh[1] + .0 * u, sstep(0, .25, e))
    P, N = b.onto(b.on(y, a), .04 * u); P = spline(P, 30); r = (.05 + .015 * np.sin(np.linspace(0, PI, 30))) * u
    r = r * sstep(-.05, .1, np.minimum(np.linspace(0, 1, 30), np.linspace(1, 0, 30)))
    g.tube(P, r, lambda p: trunk_w(f, p, arms=.3), zone, mat, 10, flat=.7, up=(0, 0, 1), dens=1., paint=lambda c: setattr(c, 'hgt', c.hgt + c.noise(.02, 2) * 2))


def lining(g, p, zone, mat='cotton', r0=.3):
    G, N = p.G, p.N; i = int(len(G) * r0); L = (G - N * .004 * g.f.u)[i::2, ::2]
    idx = (np.arange(len(G))[:, None] * G.shape[1] + np.arange(G.shape[1]))[i::2, ::2]
    q = g.grid(L, p.W[idx.ravel()], zone, mat, flip=True, dens=.2, ao=.6); q.occ = False


# ------------------------------------------------------------------ tops
def knit(g, zone=0, mat='knit', neck='crew', hem=.95, sleeves=1.95, ease=.018, paint=None, spaint=None, shirt_=None, tie_=None, bow_=False, collar_=None, cardigan=False, v=1.28, trim=None, seed=0):
    """Jumpers, cardigans and slipovers. shirt_ shows a collar and tie at the neck."""
    f = g.f; u = f.u; H = f.Y(hem); ytop = f.collar(0., 0, 0)[1]
    b = Bodice(f, H, ease=ease, drape=.6, neck=(-.005, .014 if sleeves else .025), skirt=.5 if H < f.hip else 0)
    W = (lambda p: body_w(f, p)) if H < f.hip - .05 else (lambda p: trunk_w(f, p, arms=.5 if sleeves else .15))
    rb_ = ribbed(lambda c: sstep(H + .06 * u, H + .05 * u, c.Y))
    pn = chain(cloth(.7, seams=False, hem=False, seed=seed), paint, rb_)
    off = lambda t, a: -.006 * u * sstep(.9, 1, t) + .005 * u * G_(t, .82, .08)
    if neck == 'v' or cardigan:
        V = f.Y(v); gap = opening(b, [(H - .1, 0), (V, 0), (ytop - .01 * u, .06), (ytop + .1, .06)])
        dress(g, b, zone, mat, gap=gap, W=W, cols=48, off=off, paint=chain(pn, trim_edge(.025, 'z2', 'l') if trim else None, trim_edge(.025, 'z2', 'r') if trim else None, overlap(-.012, V) if cardigan else None), thick=.005)
        if cardigan: buttons(g, b, [0], np.linspace(V - .015 * u, H + .04 * u, 5), r=.009)
        if shirt_ is not None: front(g, b, V, .06, shirt_, tie_=tie_, bow=bow_)
    else:
        dress(g, b, zone, mat, W=W, cols=48, off=off, paint=pn, thick=.005)
        if neck == 'roll': collar(g, b, zone, mat, .06, up=True, a0=.0, flare=.0, thick=.012, paint=ribs(.01))
        elif shirt_ is not None: shirt_collar(g, b, shirt_, 'cotton', stand=.028, fall=.04, kind=collar_ or 'point', C=24)
        else: collar(g, b, zone, mat, .012, up=True, a0=.0, flare=-.004, thick=.006, paint=ribs(.008), C=24)
    if sleeves:
        sleeve(g, zone, mat, ease * .9, sleeves, loose=.6, folds=.004, seed=seed, gather=.008, paint=chain(sleeve_paint(1.1, seed, seam=False), spaint, ribbed(lambda c: sstep(sleeves - .22, sleeves - .2, c.s))))
    return b


def tunic(g, zone=0, mat='wool', hem=.8, db=False, nbtn=5, belt_=2, stand=.035, paint=None, spaint=None, epaulet=True, pockets=True, badge_=False, ease=.024, flare=.03, cinch=.01, pad=.012, cuff=None, bmat='metal', seed=0, cols=48, **kw):
    """A uniform jacket buttoned to a standing collar."""
    f = g.f; u = f.u; H = f.Y(hem)
    b = Bodice(f, H, ease=ease, drape=.8, flare=flare, cinch=cinch, pad=pad, neck=(0, .012), boxy=.2, chest=.006, **kw)
    pk = [pocket(.1, f.chest + .03 * u, .11, .045), pocket(.12, f.hip - .02 * u, .15, .055)] if pockets else []
    dress(g, b, zone, mat, cols=cols, thick=.006, paint=chain(cloth(.8, seed=seed, vent=H + .15 * u), *pk, overlap(-.07 if db else -.015), paint))
    sleeve(g, zone, mat, ease * .7, 1.94, loose=.7, folds=.003, head=.006, seed=seed, paint=chain(sleeve_paint(.9, seed, .25), spaint))
    if cuff is not None: band(g, 1.7, 1.93, .004, cuff, mat)
    collar(g, b, zone, mat, stand, up=True, a0=.04, flare=-.004, thick=.006, paint=edge_stitch(1, .008, 't'))
    ys = np.linspace(f.Y(1.44), f.waist + .06 * u, nbtn)
    buttons(g, b, [-.065, .065] if db else [0], ys, r=.011, mat=bmat)
    if belt_ is not None: belt(g, b, f.waist, .05, belt_, 'leather', 3, .008)
    if epaulet:
        i0 = len(g.pieces); xs = np.linspace(.09, f.sh[0] / u + .01, 6) * u
        P, N = b.onto(np.stack([xs, np.full(6, f.sh[1] + .1 * u), np.full(6, f.sh[2])], 1), .004 * u)
        ribbon(g, P, .045, zone, mat, nrm=N); g.stud(P[1] + N[1] * .003, N[1], .008 * u, wfn(g)(P[1:2])[0], 3, bmat); g.mirror_from(i0)
    if badge_: badge(g, b, .1, f.chest + .07 * u)
    return b


def jacket(g, **kw):
    """A short work jacket."""
    o = dict(hem=.9, ease=.026, drape=.8, flare=0., cinch=.01, pad=.006, v=1.3, vw=.06, lapel=.07, nbtn=4, vent=0, fold=0, br=.011, stance=1.0, pockets='patch', breast=False, cuffs=.2, skirt=.3, lining=0)
    o.update(kw); return coat(g, **o)


def overalls(g, zone=1, mat='denim', b=None):
    """Bib and brace over a shirt."""
    f = g.f; u = f.u
    o = Bodice(f, f.hip - .2 * u, ease=.024, drape=.7, neck=(0, .02), skirt=.3, over=b)
    W = lambda p: trunk_w(f, p, arms=.15)
    def top(a):
        c = np.cos(a); y = np.where(c > 0, mix(f.waist + .02 * u, f.chest + .04 * u, sstep(.45, .62, c)), mix(f.waist + .02 * u, f.chest - .02 * u, sstep(.7, .9, -c)))
        return o.arc_at(y, a)
    W0 = g.W; g.W = W
    dress(g, o, zone, mat, top=top, hem=f.hip - .08 * u, W=W, cols=56, edges='t', main=False, thick=.004,
          paint=chain(cloth(1., hem=False), pocket(0, f.chest - .02 * u, .14, .12, 'patch', both=False), edge_stitch(1.2, .008, 't'), stains(.8)))
    i0 = len(g.pieces); P, N = over_shoulder(o, .085 * u, f.chest + .02 * u, f.chest - .05 * u, .006, 20, x1=.03 * u)
    ribbon(g, P, .04, zone, mat, nrm=N, thick=.004); button(g, o, .085 * u, f.chest + .02 * u, .01, 3, 'metal', .012); g.mirror_from(i0)
    g.W = W0
    return o


def nightwear(g, b):
    """What shows at the throat of a dressing gown."""
    f = g.f; u = f.u; i = Bodice(f, g.V - .06 * u, ease=.006, drape=.5, neck=(0, .006), skirt=0)
    dress(g, i, 2, 'satin', a0=-1.3, a1=1.3, cols=20, rows=12, W=lambda p: trunk_w(f, p), edges='t', main=False, thick=.002,
          top=neckline(i, f.collar(0., 0, 0)[1] - .012 * u, 9), paint=chain(trim_edge(.012, 'z1', 't'), lambda c: folds(c, coords(c).arcx, c.y, 1., 1., .02, 3)))


# ------------------------------------------------------------------ dresses
def frock(g, collar_='round', cuffs=None, **kw):
    """A day dress with a proper collar."""
    f = g.f; u = f.u; cz = kw.pop('czone', 1)
    o = dict(hem=.42, flare=.1, fold=.014, sleeves=.6, neck_f=1.7, neck_b=1.7, neck=(0, .008))
    o.update(kw); b = dress_(g, **o)
    if collar_ == 'round': shirt_collar(g, b, cz, 'cotton', .012, .045, .03, .05, .3, 28, soft=.8, kind='round')
    elif collar_ == 'point': shirt_collar(g, b, cz, 'cotton', .016, .04, .022, .12, .45, 28, soft=.5)
    if cuffs is not None and o['sleeves']: band(g, o['sleeves'] - .12, o['sleeves'] + .01, .004, cuffs, 'cotton')
    return b


def wcoat(g, **kw):
    """A woman's coat or suit jacket."""
    f = g.f; inner = kw.pop('inner', {}); fill_ = kw.pop('fill', True)
    o = dict(hem=.42, ease=.02, drape=.7, flare=.09, cinch=.016, pad=.014, v=1.26, vw=.06, lapel=.08, nbtn=3, stance=1.08, col=(.03, .055), cuffs=0, vent=0, breast=False, hipw=.008, boxy=.1, cut=-.02, split=.3)
    o.update(kw); b = coat(g, **o)
    if fill_ and not o.get('open_'): front(g, b, g.V, g.vw, 1, **{'tie_': None, **inner})
    return b


# ------------------------------------------------------------------ the restraint
def cage(g):
    """The metal frame that holds Schreber: hoops about the trunk, a spine, struts over the shoulders and cuffs."""
    f = g.f; u = f.u; b = Bodice(f, f.hip - .1, ease=.07, drape=.9, pad=.02, neck=(0, .04))
    W = lambda p: trunk_w(f, p, arms=0, neck=0)
    def hoop(y, r=.011, off=0., zone=0):
        a = np.linspace(0, TAU, 33)[:-1]; P = b.on(np.full(32, y), a, off); g.tube(P, r * u, W, zone, 'metal', 6, closed=True, up=(0, 1, 0), flat=1.6)
    ys = [f.hip + .04, f.waist + .02, f.chest - .08, f.chest + .03]
    for y in ys: hoop(y)
    for a in (0, .7, -.7, 1.57, -1.57, 2.4, -2.4, PI):
        P = b.on(np.linspace(ys[0] - .03, ys[-1] + .02, 10), np.full(10, a), .004); g.tube(P, .008 * u, W, 1 if a in (0, PI) else 0, 'metal', 6)
        for y in ys:
            c, n = b.onto(b.on(y, a), .012); g.stud(c, n, .014 * u, W(c[None])[0], 1, 'metal')
    # struts over the shoulders to a collar
    i0 = len(g.pieces); P, N = over_shoulder(b, .1, ys[-1], ys[-1], .01, 16); g.tube(P, .01 * u, W, 0, 'metal', 6); g.mirror_from(i0)
    a = np.linspace(0, TAU, 25)[:-1]; g.tube(f.collar(a, .0, .045), .014, W, 1, 'metal', 6, closed=True, up=(0, 1, 0), flat=1.4)
    # a mast up the back and over the head
    e = f.F.eye; top = f.F.h
    back = b.on(ys[-1], PI, .01); mast = spline([back, back + [0, .12, -.07], [0, e[1] - .05, e[2] - .26], [0, e[1] + .07, e[2] - .21]], 12)
    g.tube(mast, .013, 'upperChest', 0, 'metal', 6)
    c = np.array([0, e[1] + .07, e[2] - .085]); ring = c + np.stack([np.sin(a) * .105, 0 * a, np.cos(a) * .125], 1)
    g.tube(ring, .008, 'head', 1, 'metal', 6, closed=True, up=(0, 1, 0), flat=1.8)
    for sg in (1, -1):
        g.tube(spline([ring[6 if sg > 0 else 18], c + [sg * .1, .08, 0], c + [0, .12, 0]], 8), .006, 'head', 0, 'metal', 5)
    g.tube(spline([ring[12], c + [0, .08, -.12], c + [0, .12, 0]], 8), .008, 'head', 0, 'metal', 5)
    g.blob(c + [0, 0, .135], [.02, .025, .012], 'head', 1, 'metal', 8, 5, sq=.5)
    # lock on the breast
    c, n = b.onto(b.on(ys[2], 0), .02); g.blob(c, [.05, .06, .02], W(c[None])[0], 1, 'metal', 10, 6, sq=.4)
    g.stud(c + [0, 0, .02], [0, 0, 1], .025, W(c[None])[0], 2, 'gloss')
    # cuffs on the arms
    L = f.armL
    for s in (.6, 1.6):
        i0 = len(g.pieces); aa = np.linspace(0, TAU, 17)[:-1]; r = L.rad(s, aa).mean() + .045
        P = L.at(np.full(16, s), aa, np.full(16, r)); g.tube(P, .009, 'upperArmL' if s < 1 else 'foreArmL', 0, 'metal', 6, closed=True, up=L.d, flat=1.6); g.mirror_from(i0)
    i0 = len(g.pieces); r = L.rad(1., 1.57) + .05; g.tube(L.at(np.linspace(.6, 1.6, 6), np.full(6, 1.57), np.full(6, r)), .006, lambda p: limb_w(f, L, p, ('upperArmL', 'foreArmL')), 1, 'metal', 5); g.mirror_from(i0)
