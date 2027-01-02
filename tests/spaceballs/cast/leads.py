# The nine leads and their costumes.
import math
import numpy as np
from scipy import ndimage
import geo
from garb import *
from garb import extend
from roster_reg import who, lead


def gingham_shirt(t, m, a='#d8d2c4', b='#3c4a66', s=.014):
    g = gingham(t.pu, t.pv, s)
    t.put(m, mixc(a, b, g * .85), 'cloth', grain=.04)


def leather(col, wear=.25, seed=0, fn=None):
    def f(t):
        t.creases(.0025, 12)
        t.tint(sstep(.2, 1, t.n(10, 3, 2)) * wear, shade(col, 1.6))
        t.gl = t.gl + t.n(15, 2, 4) * .15
        if fn: fn(t)
    return fabric(col, 'leather', .07, f, seed)


def medallion(f, drop=.15, r=.019):
    S = f.trunk(); y = f.nk - drop
    for sg in (1, -1):
        f.cord(f.on_trunk([(sg * .045, f.nk - .015), (sg * .03, f.nk - drop * .55), (0, y + r)], .005, 1, S, 10), .0018, (GOLD, 'gold'), seg=4)
    c, R = S.frame(0, y, 1, .006); W = f.rigid(c)
    f.mesh(geo.cyl(c, c + R[:, 2] * .005, r, r * .92, 20, .002), (GOLD, 'gold'), W, sharp=40)
    f.mesh(geo.torus(c + R[:, 2] * .005, r * .68, .002, 16, 4, R @ rx(90)), ('#a87a28', 'gold'), W)
    f.mesh(geo.ball(c + R[:, 2] * .006, (r * .3, r * .3, .003), 8, 6, R), ('#e8c860', 'gold'), W)
    f.sock['medal'] = ['chest2', *(c + [0, 0, .01])]


def starr_head(f):
    f.clean_neck(); f.tidy_hair()
    f.face('#c89478', .4, ruddy=.3)
    f.dye_hair('#6e5034', .5, .6)
    f.morph(jaw=.5, chin=.4, nose=.2, cheek=.2, brow=.3)
    f.fluff(.006, .008, .004)
    f.stubble('#5a4030', .1)


JACKET = '#6a4630'


def bomber(f, col=JACKET, gap=.045, lining='#3a2a20'):
    """Lone Starr's worn leather flight jacket."""
    hem = f.hy + .06; sh = f.J[B['uaL']]
    def deco(t):
        fr = (t.z > .03) & (t.ax < sh[0])
        t.seam(t.y - (sh[1] - .06) + t.ax * .1, t.ax < sh[0] + .02)
        t.seam(t.ax - (sh[0] + .03), 1.)
        for sg in (1, -1):
            t.pocket(sg * .115, sh[1] - .14, .085, .1, fr, .3, btn='#8a7040')
            d = seg_d(t.x, t.y, [(sg * .1, hem + .08), (sg * .14, hem + .2)]); t.seam(d, fr, .003)
        t.put(t.y < hem + .045, shade(col, .7), 'cloth', h=.001 * np.sin(t.x * 900 + t.z * 900))
        t.seam(t.ax - gap - .012 - np.maximum(t.y - (f.nk - .3), 0) * .12, fr, .002, dark=.6)
        t.put(line(t.ax - gap - .006 - np.maximum(t.y - (f.nk - .3), 0) * .12, .002) * fr, '#8a7a60', 'metal')
    f.jacket(leather(col, .35, 3, deco), 'leather', hem, gap, .12, .012, .97, .012, .012)
    f.sleeve('fa', 'hand', .84, .97, (shade(col, .7), 'cord'), pad=.014, rows=4)
    f.shirt_collar(col, .55, .03, .045, 'leather', .03)


def starr_shirt(f, t):
    gingham_shirt(t, t.top, s=.022)
    v = sstep(.003, -.003, t.ax - (t.y - (f.nk - .14)) * .4) * t.fr
    t.put(v, f.skin * .9, 'skin', grain=.02, fold=.3)
    t.seam(t.x - .012, t.fr * (t.y < f.nk - .14))
    for y in np.arange(f.hy + .16, f.nk - .14, .08): t.button(0, y, .006, '#e8e4dc', t.fr, kind='plain')


def starr_legs(f, t):
    t.put(t.legs, '#b5a585', 'cloth', grain=.05)
    t.seam(t.z - f.J[B['shL'], 2], t.legs * (t.lx > .03), .0015, dark=.85)
    t.grime(.12)
    t.put(np.clip(t.feet + t.below(.17) * t.legs, 0, 1), '#3a2a1e', 'leather')


@lead
def starr():
    f = Person('Business_Male_06', 'Male_Adult_06'); starr_head(f)
    t = f.cloth(.6); starr_shirt(f, t); starr_legs(f, t)
    f.neckline('#9a9ca4', -.04, .1)
    medallion(f)
    bomber(f)
    f.girdle('#3a2a1e', f.hy + .07, .04, '#a08a60', pad=.006)
    f.meta['style'] = 'starr'
    return f


# ------------------------------------------------------------------ the Spaceball officer's uniform
def officer_suit(f, tunic='#62656c', under='#1b1b1f', kind='vinyl', hem=.17, flare=.025, ribbons=True, wide=1., gloves=BLACK, belt=BLACK, boots=True, trim=None, studs=3, deco=None, skirt=True):
    """Black undersuit beneath a stiff, square-shouldered tunic."""
    t = f.tex or f.cloth(.4)
    t.put(t.body, under, 'cloth', grain=.04)
    t.put(t.hands, gloves, 'leather')
    f.neckline(under, .03, 0)
    f.turtle(under, .055)
    sh = f.J[B['uaL']]; wy = f.hy + .14; bot = f.hy - hem
    H = f.hull(f.hy - .15, f.nk)
    def paint(q):
        fr = q.z > H.cz
        q.creases(.0012, 8, (1, 2, 1))
        q.seam(q.x, fr, .002, .0015, .55)
        q.put(line(q.x, .0012) * fr * ((q.y / .006) % 1 < .5), '#a0a0a8', 'metal', k=.6)
        for sg in (1, -1):
            q.pocket(sg * .1, sh[1] - .13, .1, .11, fr, .32)
            if skirt: q.pocket(sg * .11, bot + .09, .11, .1, fr, .3)
            q.seam(q.ax - .165, fr * (q.y < sh[1] - .05), .0015, dark=.8)
        q.seam(q.y - (sh[1] - .04), ~fr)
        q.seam(q.x, ~fr, .0015, dark=.75)
        if trim: q.put(line(q.ax - .012, .006) * fr, trim, 'silk'); q.put(q.y < bot + .02, trim, 'silk')
        if deco: deco(q)
        q.gl = q.gl + q.n(12, 2, 1) * .1
    c, a, b = f.neckring(.02)
    rows, cols = 24, 48
    ang = np.linspace(-math.pi, math.pi, cols + 1); sn, cs = np.sin(ang), np.cos(ang)
    end = bot if skirt else wy - .03
    y_sh = sh[1] + .05
    # a superellipse section: squared at the shoulders, following the body below
    def sect(hw, hd, p=3.):
        return 1 / ((np.abs(sn) / hw) ** p + (np.abs(cs) / hd) ** p) ** (1 / p)
    def half(y):
        r = H(np.full(4, y), np.array([0, math.pi / 2, math.pi, -math.pi / 2])); return r
    G = []
    hw0 = sh[0] * 1.1 * wide
    r0 = np.maximum(half(sh[1] - .08), half(sh[1] - .02)); front0, back0 = r0[0] + .03, r0[2] + .03
    def ring(hw, fr_, bk_, p, y, zc):
        hd = np.where(cs > 0, fr_, bk_); R = sect(hw, hd, p)
        return np.stack([sn * R, y + 0 * sn, zc + cs * R], 1)
    top = ring(hw0, front0 * .72, back0 * .8, 4., y_sh, H.cz - .01)
    neck = np.stack([sn * (a + .018), f.nk - .005 - .015 * np.maximum(cs, 0), c[2] + cs * (b + .018)], 1)
    for u in np.linspace(0, 1, 7)[:-1]:
        q = neck + (top - neck) * u; q[:, 1] = neck[:, 1] + (top[:, 1] - neck[:, 1]) * u ** 1.2; G.append(q)
    G.append(top)
    edge = ring(hw0 * 1.015, front0 * .8, back0 * .86, 4., y_sh - .008, H.cz - .01); G.append(edge); G.append(edge - [0, .004, 0])
    ys = np.linspace(y_sh - .03, end, rows - 8)
    meas = np.array([half(max(y, f.hy - .08)) for y in ys])
    meas = ndimage.gaussian_filter1d(meas, 1.5, axis=0, mode='nearest')
    hwm = np.maximum.accumulate(np.where(ys < wy, meas[:, 1], 0)) 
    for y, r, hm in zip(ys, meas, hwm):
        k = sstep(sh[1] - .3, y_sh - .02, y)
        hw = max(r[1], hm) + .018; hw = hw + (hw0 * 1.0 - hw) * k ** 1.2
        lo = sstep(wy, end, y)
        pinch = .006 * math.exp(-((y - wy) / .05) ** 2)
        fr_ = max(r[0] + .025, front0 * (.8 + .2 * k)) if y > wy else r[0] + .022
        bk_ = max(r[2] + .025, back0 * (.85 + .15 * k)) if y > wy else r[2] + .022
        e = flare * lo - pinch
        G.append(ring(hw + e, fr_ + e, bk_ + e, 2.6 + 1.4 * k, y, H.cz - .01 * k))
    G = np.array(G); G[11:-1] = (G[10:-2] + 2 * G[11:-1] + G[12:]) / 4; ys = G[:, 0, 1]
    m = geo.outward(geo.grid(G), (0, 1.2, H.cz))
    dw = f.drape_w(.45)
    def W(P):
        w = dw(P); k = sstep(.08, sh[0] + .02, np.abs(P[:, 0])) * sstep(sh[1] - .15, sh[1], P[:, 1]) * .6
        w = w * (1 - k)[:, None]; w[:, B['clavL']] += k * (P[:, 0] > 0); w[:, B['clavR']] += k * (P[:, 0] <= 0); return w
    f.baked(m, fabric(tunic, kind, .03, paint), kind, W, two=True, inner=.5, N=None)
    f.keep &= ~((wsum(f.tW, TORSO) > .6) & (f.tP[:, 1] > f.hy) & (f.tP[:, 1] < f.nk - .03) & (np.abs(f.tP[:, 0]) < sh[0] - .05))
    S = Surf(m[0][m[1].ravel()])
    # belt
    i = np.argmin(np.abs(ys - wy)); ring = G[i]
    o = norm((ring - [0, wy, H.cz]) * [1, 0, 1])
    BG = np.stack([ring + [0, .028, 0] - o * .01, ring + [0, .026, 0] + o * .008, ring - [0, .026, 0] + o * .01, ring - [0, .028, 0] - o * .01])
    f.mesh(geo.outward(geo.grid(BG), (0, wy, H.cz)), (belt, 'lacquer'), W, sharp=50)
    bc = ring[cols // 2] + [0, 0, .012]
    f.mesh(geo.cyl(bc, bc + [0, 0, .012], .04, .037, 24, .004), (SILVER, 'gold'), W(bc[None])[0], sharp=40)
    f.mesh(geo.torus(bc + [0, 0, .012], .024, .004, 20, 5, rx(90)), ('#70747c', 'metal'), W(bc[None])[0])
    for sg in (1, -1):
        for j in range(studs):
            p = G[2 + j * 2 if j < 2 else 5, cols // 2 + sg * cols // 4]
            f.mesh(geo.ball(p + [0, .006, 0], (.011, .008, .011), 10, 6), (SILVER, 'gold'), W(p[None])[0])
    if ribbons: f.medal_row(.1, sh[1] - .055, 4, 2, S)
    if boots: f.boot('#141416', .4, 'lacquer', .012)
    f.sleeve('fa', 'hand', .78, 1.02, (gloves, 'leather'), .008, lambda u: 1.15 - .15 * u, 4, 16)
    return G, S


def sandurz_head(f):
    f.tidy_hair(); f.face('#c09078', .3, age=.3, ruddy=.3); f.dye_hair('#2a201a')
    f.morph(long=.5, chin=.5, gaunt=.5, brow=.4, face=.3)


@lead
def sandurz():
    f = Person('Male_Adult_14', 'Business_Male_03'); sandurz_head(f)
    f.build(chest=1.0, waist=.95)
    officer_suit(f)
    f.peaked_cap('#2c2c30', '#18181a', piping='#8a8c94')
    f.meta['style'] = 'sandurz'
    return f


# ------------------------------------------------------------------ Skroob
def suit(f, color, shirt=None, tie=None, dye=0):
    """Recolour a business suit, keeping or replacing shirt and tie."""
    im = f.bimg; L = lum(im); cloth = (f.skinm < .5) & (f.torso > .5)
    tieM = cloth & ((im.max(-1) - im.min(-1)) > .06) & (f.ax < .06) & (f.z > f.cz)
    white = (L > .42) & cloth & ~tieM
    f.paint(f.all * ~white * ~tieM, color, contrast=.8, flat=.2, dye=dye)
    if shirt: f.paint(white * 1., shirt, contrast=.6)
    if tie: f.paint(tieM * 1., tie, contrast=.6)
    f.boots('#161412', .1)
    return tieM, white


def skroob_head(f):
    f.tidy_hair(); f.face(age=.7, ruddy=.35, tired=.4); f.dye_hair('#5e4c40', .7)
    f.morph(nose=.9, bulb=.6, jowl=.8, ears=.6, brow=.6, chin=-.4, cheek=.4)
    f.tache('#4a3a2e', .03, .01, .004, .003)
    f.fluff(.01, .006, .01)
    f.tongue(.055, .019)


@lead
def skroob():
    f = Person('Business_Male_01', 'Male_Adult_20'); skroob_head(f)
    f.build(waist=1.08, belly=.03)
    tieM, white = suit(f, '#352e2a', '#dfe2e6', '#8a8c98')
    st = (((f.x + f.y) / .035) % 1 < .45) & tieM
    f.paint(st * 1., '#3a3e58', contrast=.5)
    f.layer(lambda x, y, z, fr: rect(x, y, .1, f.J[B['uaL'], 1] - .1, .05, .025) * fr, '#f0f0f0')
    f.prop = dict(head=1.1, legs=.93)
    f.meta['style'] = 'skroob'
    return f


# ------------------------------------------------------------------ Dark Helmet
LACQ = ('#0d0d10', 'lacquer')


def great_helm(f, k=1.12, col=LACQ):
    """The oversized bell helmet and its lifting mask."""
    e = f.e0; c0, R0 = f.cranium()
    c = V(0, e[1] + .02, c0[2] - .01)
    A, Bh, Cz = .185 * k, .215 * k, .2 * k     # half width, dome height, half depth
    drop = c[1] - (f.nk - .06)
    hb = f.bone('hat', 'head', c)
    brow = .075 * k
    def opening(y): return np.interp(y, [-drop, -.1, -.02, .04 * k, .065 * k, brow], [1.25, 1.12, 1.0, .82, .5, 0])
    def prof(y):
        """Radius factor at height y."""
        y = np.asarray(y, float); up_ = np.clip(y / Bh, 0, 1); dn = np.clip(-y / drop, 0, 1)
        return np.where(y > 0, (1 - up_ ** 2.3) ** (1 / 2.3), 1 + .1 * dn + .42 * dn ** 2.6)
    def S(an, y, o=0.):
        an, y = np.broadcast_arrays(an, y); r = prof(y); dn = np.clip(-y / drop, 0, 1)
        side = np.abs(np.sin(an)); back = np.maximum(-np.cos(an), 0); fr = np.maximum(np.cos(an), 0)
        rx_ = A * r * (1 + .1 * dn ** 2 * side) + o; rz_ = Cz * (r - .12 * dn ** 2) * (1 + .1 * back) + o
        return c + np.stack([np.sin(an) * rx_, y + .06 * dn ** 2 * fr, np.cos(an) * rz_], -1)
    rows, cols = 26, 56
    ys = np.concatenate([Bh * np.cos(np.linspace(0, math.pi / 2, 12)) ** .9, -drop * np.linspace(0, 1, 15)[1:]])
    ys[np.argmin(np.abs(ys - brow))] = brow
    u = np.linspace(0, 1, cols)
    G = np.array([S(opening(y) + (2 * math.pi - 2 * opening(y)) * u, y) for y in ys])
    i0 = int(np.argmax(ys <= brow))
    with f.on(hb):
        f.mesh(geo.outward(geo.grid(G), c), col, hb)
        inner = G + (c - G) * [.06, .03, .06]
        mi = geo.outward(geo.grid(inner), c); f.mesh((mi[0], mi[1][:, ::-1], mi[2]), ('#0a0a0c', 'rubber'), hb, ao=.5)
        edge = np.concatenate([G[i0:, 0], G[-1, 1:-1], G[:i0 - 1:-1, -1]])
        f.mesh(geo.tube(edge, .008, 6, closed=True), col, hb)
        # brow lip over the opening
        an = np.linspace(-.75, .75, 15); yb = np.interp(np.abs(an), [0, .5, .82], [brow, .065 * k, .04 * k])
        f.mesh(geo.tube(S(an, yb + .004, .004), .011, 6), col, hb)
        crest = np.concatenate([S(np.zeros(8), np.linspace(brow + .01, Bh, 8), .002), S(np.full(10, math.pi), np.linspace(Bh, -.05, 10), .002)])
        f.mesh(geo.tube(crest, np.interp(np.linspace(0, 1, 18), [0, .2, .8, 1], [.004, .014, .014, .004]), 6, .5), col, hb)
        # lining that closes the dark behind the head
        f.mesh(geo.ball(c + [0, -.07, -.06], (.16 * k, .2, .12), 16, 10), ('#0a0a0c', 'rubber'), hb, ao=.4)

    piv = c + V(0, .0, .0)
    vb = f.bone('visor', hb, piv)
    f.meta['visorRig'] = [1, -1.45, -.01, .03, .25]
    top, bot = brow + .01, -.165 * k
    def M(x, y, o=0.):
        """A point on the mask: x across -1..1, y 0 brow .. 1 chin."""
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        yy = top + (bot - top) * y
        w = np.interp(y, [0, .3, .6, .85, 1], [1.0, 1.02, .98, .8, .55])
        an = x * np.maximum(opening(yy), .55) * w * 1.04
        r = .93 + .0 * yy
        depth = Cz * np.interp(y, [0, .3, .6, .8, 1], [.9, .97, 1.0, 1.02, .92])
        keel = .028 * k * np.clip(1 - np.abs(x) * 1.3, 0, 1) ** 1.2 * sstep(0, .4, y)
        cheek = -.012 * np.exp(-(((np.abs(x) - .55) / .3) ** 2 + ((y - .62) / .2) ** 2))
        rad = A * .95
        px = np.sin(an) * rad * (1 + .1 * sstep(.5, 1, y)); pz = np.cos(an) * depth + keel + cheek
        n = norm(np.stack([px / rad ** 2, 0 * px, pz / depth ** 2], -1))
        return c + np.stack([px, yy - .02 * (1 - np.abs(x)) * sstep(.7, 1, y), pz], -1) + n * np.asarray(o)[..., None]
    with f.on(vb):
        yy, xx = np.meshgrid(np.linspace(0, 1, 20), np.linspace(-1, 1, 25), indexing='ij')
        rec = sstep(1.2, .6, np.hypot((np.abs(xx) - .5) / .3, (yy - .36) / .13)) * .018
        Gm = M(xx, yy, -rec)
        f.mesh(geo.outward(geo.grid(Gm), c), col, vb, two=True)
        chin = np.stack([Gm[-1], c + (Gm[-1] - c) * [.8, 1.02, .5]]); f.mesh(geo.outward(geo.grid(chin), c), col, vb, two=True)
        ridge = ('#17171c', 'lacquer')
        def bar(pts, w=.01, h=.012, mat=ridge, o=.0):
            pts = np.asarray(pts, float); q = spline(pts, 10) if len(pts) > 2 else np.linspace(pts[0], pts[1], 6)
            P = M(q[:, 0], q[:, 1], o)
            f.mesh(geo.tube(P, np.interp(np.linspace(0, 1, len(P)), [0, .3, 1], [w * .7, w, w * .6]) * k, 4, h / w, (0, 0, 1)), mat, vb, sharp=30)
        bar([(0, .0), (0, .3), (0, .58)], .014, .026)
        for sg in (1, -1):
            bar([(sg * .3, .04), (sg * .2, .3), (sg * .1, .55)], .009, .016)
            bar([(sg * .1, .52), (sg * .5, .5), (sg * .98, .36)], .011, .014)
            bar([(sg * .28, .2), (sg * .6, .22), (sg * .95, .33)], .009, .012)
            gy, gx = np.meshgrid(np.linspace(0, 1, 5), np.linspace(0, 1, 7), indexing='ij')
            # a wedge-shaped lens between brow and cheek
            xa = .3 + .55 * gx; ya = (.27 + .07 * gx) + ((.46 - .1 * gx) - (.27 + .07 * gx)) * gy
            f.mesh(geo.outward(geo.grid(M(sg * xa, ya, -.008 + .006 * np.sin(gx * 3.14) * np.sin(gy * 3.14))), c), ('#3a424c', 'glass'), vb)
            bar([(sg * .97, .45), (sg * .95, .75), (sg * .9, 1.0)], .012, .016)
            for i in range(4):
                y = .63 + i * .075; bar([(sg * .42, y), (sg * .8, y - .04)], .006, .008, ('#2a2a30', 'metal'))
        g0 = M(0, .76, -.004); n = norm(V(0, -.2, 1)); R = face_frame(n)
        f.mesh(geo.cyl(g0 - n * .03, g0 + n * .014, .046 * k, .043 * k, 24, .005), ('#18181c', 'lacquer'), vb, sharp=40)
        def holes(q):
            l = (q.P - g0) @ R; a, b = l[:, 0] / .011, l[:, 1] / .0095
            a = a + (np.floor(b) % 2) * .5; d = np.hypot(a % 1 - .5, (b % 1 - .5) * .87)
            q.put(sstep(.36, .28, d), '#050505', 'rubber', h=-.003)
        dm = geo.lathe([(.037 * k, 0), (.028 * k, .004), (.014 * k, .007), (0, .008)], 24, g0 + n * .014, geo.aim(n))
        f.baked(dm, fabric('#8a8c94', 'metal', .02, holes), 'metal', vb, big=False)
    f.sock['top'] = ['head', *(c + [0, Bh + .1, 0])]
    f.sock['head'] = ['head', *(c + [0, Bh, 0])]
    f.meta['faceK'] = 1.6
    return c


def helmet_head(f):
    f.tidy_hair(); f.face('#d0a48c', .6, sat=.85, age=.2); f.dye_hair('#1e1814')
    f.morph(nose=.5, wide=.5, cheek=.6, chin=-.3, lips=.3, eyes=.3)
    f.specs('#0c0c0c', .026, .0042)
    f.tongue(.06, .02)
    # black cowl around the face
    x, y, z = f.fxyz()
    m = sstep(.97, 1.03, np.hypot(x / .07, (y + .04) / .098)); m = np.maximum(m, sstep(-.035, -.05, z))
    f.fpaint(m, '#111114', 1, .2, hair=True, cls='cloth'); f.hairm = f.hairm * (1 - m); f.hair = None


def helmet_armour(f):
    t = f.cloth(.5)
    t.put(t.body, '#141418', 'leather', grain=.05, gl=.6)
    t.h += (np.abs(np.sin(t.ax * 160)) * .0015) * t.arms
    t.put(t.hands, '#101012', 'leather', gl=.6)
    sh = f.J[B['uaL']]
    f.neckline('#111114', .05, 0); f.turtle('#111114', .06)
    # breastplate
    y0, y1 = sh[1] - .2, sh[1] + .07
    def plate(q):
        q.gl = q.gl + .1
    d = lambda P, W: np.minimum.reduce([P[:, 1] - (y0 + np.abs(P[:, 0]) * .25), (sh[0] + .02) - np.abs(P[:, 0]), .5 - wsum(W, ARMS)])
    f.shell(d, LACQ, 'lacquer', .018, 24, TORSO, lambda P: .01 + 0 * P[:, 0], sub=1, hide=.05, hem=(('#2a2a30', 'metal')), hemr=.006)
    S = f.trunk()
    for sg in (1, -1):
        c, R = S.frame(sg * .085, sh[1] - .07, 1, .0); W = f.rigid(c); n = R[:, 2]
        f.mesh(geo.lathe([(.062, -.01), (.06, .012), (.045, .022), (0, .026)], 28, c, geo.aim(n)), LACQ, W)
        a = np.linspace(0, 4.5 * math.pi, 40); r = .008 + .042 * a / a[-1]
        P = c + (np.stack([np.cos(a) * r * sg, np.sin(a) * r, .027 - r * .15], 1) @ R.T)
        f.mesh(geo.tube(P, .0045, 5), ('#8c9098', 'metal'), W)
        f.mesh(geo.torus(c + n * .012, .058, .005, 28, 5, geo.aim(n)), ('#6c7078', 'metal'), W)
        # shoulder bells
        sd = 'L' if sg > 0 else 'R'; o = f.J[B['ua' + sd]] + [sg * .01, .0, 0]
        for i in range(3):
            f.mesh(geo.xf(geo.lathe([(.085 - i * .008, -.03), (.08 - i * .008, .02), (.05, .06), (0, .07)], 20, n=8), o + [sg * (.02 + i * .045), .0, 0], rz(-sg * (60 + i * 10))), LACQ, mixw(**{'ua' + sd: .8, 'clav' + sd: .2}), two=True)
    # the armoured necktie
    def tie(q):
        q.put(((q.y / .03) % 1 < .5) * (q.ax < .02), '#3a3a42', 'metal', h=.002)
        q.put(line(np.abs((q.y / .05) % 1 - .5) * .05 - q.ax * .6, .003), '#55555e', 'metal', h=.002)
    ys = np.linspace(sh[1] - .02, f.hy + .2, 12); P = f.on_trunk(np.stack([0 * ys, ys], 1), .012, 1, S)
    P[:, 2] = np.maximum(P[:, 2], ndimage.maximum_filter1d(P[:, 2], 5) - .01)
    w = np.interp(np.linspace(0, 1, 12), [0, .1, .85, 1], [.02, .018, .045, .003])
    G = np.stack([P + np.stack([-w, 0 * w, 0 * w], 1), P + [0, 0, .01], P + np.stack([w, 0 * w, 0 * w], 1)], 1)
    f.baked(geo.outward(geo.grid(G), (0, 1.2, -1)), fabric('#1a1a1e', 'lacquer', .02, tie), 'lacquer', f.bw(), big=False, two=True)
    for j in (0, 2): f.cord(G[:, j], .004, ('#8c9098', 'metal'))
    f.mesh(geo.ball(P[0] + [0, .01, .005], (.03, .025, .02), 12, 8), LACQ, 'chest2')
    f.girdle('#111114', f.hy + .13, .06, SILVER, 'lacquer', .015, .08, True)
    f.skirt(f.swatch('#141418', 'leather', big=True, pattern='quilt'), 1.02, .68, .05, .015, gap=.08, open_=.15, amp=.006)
    f.boot('#111114', .42, 'lacquer', .014)
    f.sleeve('fa', 'hand', .55, 1.02, LACQ, .012, lambda u: 1.3 - .3 * u, 5, 16)


@lead
def helmet():
    f = Person('Male_Adult_14', 'Male_Adult_07'); helmet_head(f)
    f.build(chest=1.05, waist=1.1, belly=.03, limbs=1.08)
    helmet_armour(f)
    f.cape(f.swatch('#121216', 'silk', big=True, pattern='folds', rough=.45), .15, .08, 1.6, 9)
    great_helm(f)
    f.prop = dict(legs=.86, torso=.95, arms=.95)
    f.meta.update(style='helmet', glow=0x40ff60, hover=.1)
    return f


# ------------------------------------------------------------------ Vespa
VHAIR = '#4c3022'


def frizz(f):
    """The scorched fright wig that `singed` swaps in."""
    c, R = f.skull(); b = f.bone('frizz', 'head', c); rng = np.random.default_rng(4)
    with f.on(b, ghost=True):
        sc = geo.Sculpt(); sc.ball(c + [0, .02, .005], R * [1.3, 1.2, 1.2], .02)
        sc.ball(f.e0 + [0, -.06, .08], (.072, .115, .12), .02, sub=True)
        f.blob(sc, .012, 500, '#1c1816', 'hair', b, disp=lambda p: n3(p, 40, 1) * .012, amp=.02)
        ms = []
        for i in range(70):
            d = norm(rng.normal(size=3) + [0, .5, -.4])
            if d[2] > .5 and d[1] < .6: continue
            o = c + d * R * 1.1; L = rng.uniform(.06, .14); k = norm(rng.normal(size=3)) * .03
            ms.append(geo.tube([o, o + d * L * .4 + k, o + d * L * .7 - k, o + d * L + k * .5], [.012, .009, .006, .001], 4))
        f.mesh(geo.merge(ms), ('#2a2420', 'hair'), b)


def feathered(f, vol=1., length=1.):
    """Big, feathered eighties hair: lift at the crown, a side-swept fringe, waves and flicked ends."""
    c, R = f.skull(); e = f.e0; piv = e[1] - .02
    def shape(P):
        D = P - c; Q = P.copy(); h = P[:, 1] - e[1]
        hz = np.hypot(D[:, 0], D[:, 2]) + 1e-6; ux, uz = D[:, 0] / hz, D[:, 2] / hz
        # fullest beside the temples and cheeks, drawn in a little at the jaw, flicked out at the ends
        prof = np.interp(h, [-.24, -.17, -.11, -.04, .03, .09, .14], [.04, .032, .012, .024, .028, .016, 0]) * vol
        # the hairline stays where it grows
        prof = prof * (.55 + .45 * np.abs(ux)) * np.maximum(sstep(.0, -.1, P[:, 2] - e[2]), sstep(-.02, -.1, h) * sstep(.05, .1, np.abs(D[:, 0])))
        an = np.arctan2(D[:, 0], D[:, 2]); low = sstep(.03, -.08, h)
        wv = np.sin(h * 70 + an * 2.5) * .007 * low * vol
        Q[:, 0] += ux * (prof + wv); Q[:, 2] += uz * (prof + wv) * .8
        Q[:, 0] += -uz * np.cos(h * 70 + an * 2.5) * .006 * low; Q[:, 2] += ux * np.cos(h * 70 + an * 2.5) * .006 * low
        Q[:, 1] += sstep(.04, .13, h) * sstep(.02, -.06, P[:, 2] - e[2]) * .016 * vol
        Q[:, 1] = np.where(h < -.02, piv + (h + .02) * length, Q[:, 1])
        return Q
    f.hair[0] = shape(f.hair[0])
    loose = np.repeat(f.hisle == 3, 3)
    f.hP = np.where(loose[:, None], shape(f.hP), f.hP)
    # deeper shading between the waves
    x, y, z = f.fx, f.fy, f.fz
    an = np.arctan2(x, z + .075); band = np.sin(y * 70 + an * 2.5 + .8) * sstep(.05, -.06, y)
    f.himg = np.where((f.hisle_map() == 3)[..., None], np.clip(f.himg * (1 + .15 * band)[..., None], 0, 1), f.himg).astype(np.float32)


def fringe(f, seed=3):
    """Loose locks over the styled mass, and a fringe swept across the brow."""
    c, R = f.skull(); e = f.e0; rng = np.random.default_rng(seed)
    mass = np.concatenate([f.hair[0], f.hP[np.repeat(f.hisle == 3, 3)]])
    rb = radial(mass, c, 32, 16)
    face = dense(f.hP[np.repeat(f.hisle == 0, 3)], 3); face = face[(face[:, 1] > e[1] - .02) & (face[:, 2] > c[2])]
    ft = cKDTree(face[:, :2])
    def onbrow(P, lift):
        P = P.copy()
        for i, p in enumerate(P):
            ids = ft.query_ball_point(p[:2], .008)
            if ids: P[i, 2] = max(p[2], face[ids, 2].max() + lift[i])
        return P
    def over_(P, lift):
        D = P - c; r = np.linalg.norm(D, axis=1, keepdims=True); return c + D / r * (np.maximum(r[:, 0], rb(P)) + lift)[:, None]
    paths, widths = [], []
    # fringe from a parting on her right, across to her left
    for i in range(20):
        k = rng.uniform(0, 1); j = rng.normal(0, .005, (5, 3)); L_ = rng.uniform(.75, 1.1)
        pts = np.array([[-.028, .11, -.045 - .02 * k], [-.01 + .012 * k, .092 - .008 * k, .0], [.03 + .012 * k, .076 - .022 * k, .0], [.062 + .012 * k, .05 - .025 * k, -.008], [.085 + .01 * k, .01 - .04 * k * L_, -.03 - .01 * k]]) + e + j
        P = spline(pts, 10); t = np.linspace(0, 1, 10)
        P = onbrow(P, .005 + .009 * np.sin(t * math.pi) * (1 - .5 * k) + rng.uniform(0, .005))
        P[:3] = over_(P[:3], np.array([-.012, -.002, .004]))
        paths.append(spline(P[::2].tolist() + [P[-1]], 10)); widths.append(rng.uniform(.016, .026))
    for i in range(12):
        k = rng.uniform(0, 1); j = rng.normal(0, .005, (4, 3))
        P = spline(np.array([[-.032, .11, -.045 - .02 * k], [-.048, .088 - .01 * k, .0], [-.068 - .006 * k, .05 - .02 * k, -.005], [-.09 - .01 * k, .0 - .03 * k, -.03 - .01 * k]]) + e + j, 8)
        P = onbrow(P, .006 + .01 * np.sin(np.linspace(0, 1, 8) * math.pi))
        P[:3] = over_(P[:3], np.array([-.012, -.002, .004]))
        paths.append(spline(P[::2].tolist() + [P[-1]], 8)); widths.append(rng.uniform(.016, .026))
    # waves down the sides and back
    low = mass[mass[:, 1] < e[1] + .1]; rel = low - c
    for i in range(70):
        a = rng.uniform(1.15, 2 * math.pi - 1.15); top = rng.uniform(-.02, .05); bot = rng.uniform(-.19, -.11)
        hs = np.linspace(top, bot, 7); ph = rng.uniform(0, 6); rs, ds = [], []
        for n, h in enumerate(hs):
            aa = a + .1 * math.sin(h * 60 + ph)
            d = V(math.sin(aa), 0, math.cos(aa)); ds.append(d)
            sel = np.abs(low[:, 1] - (e[1] + h)) < .025
            rr = rel[sel] @ d; rr = rr[np.abs(rel[sel] @ V(d[2], 0, -d[0])) < .03]
            rs.append(np.percentile(rr, 85) if len(rr) > 3 else (rs[-1] if rs else .1))
        rs = ndimage.gaussian_filter1d(np.array(rs), 1., mode='nearest') + np.linspace(-.012, .012, 7) + .005 * np.sin(hs * 60 + ph)
        rs[-1] += rng.uniform(.0, .015)
        P = [V(c[0], e[1] + h, c[2]) + d * r for h, d, r in zip(hs, ds, rs)]
        paths.append(spline(P, 10)); widths.append(rng.uniform(.025, .04))
    return paths, widths, c


def vespa_head(f, hair=True):
    f.unjewel(); f.fair_hair()
    f.makeup('#b04a50', .6, .5, '#7a5a6a', .5)
    f.morph(cheek=.3, chin=-.2, eyes=.2, lips=.3)
    f.dye_hair(VHAIR, 1, 1.1)
    feathered(f, 1., 1.15)
    paths, widths, c = fringe(f)
    b = 'head'
    if hair:
        b = f.bone('locks', 'head', c); f.hairbone = b
        loose = np.repeat(f.hisle == 3, 3)
        def fix(P, W):
            W = widen(W, nbones()).copy(); W[loose] = 0; W[loose, bidx(b)] = 1; return W
        f.headfix = fix
        frizz(f)
    f.locks(paths, widths, shade(VHAIR, 1.08), 6, .15, b, .15, out=c, twist=.25, seed=5, contrast=.9)
    f.earrings('#f0ece4', .012, .006)


def bridal(f, col='#f1ece2', sleeves=True, lace_col='#d9d0c0'):
    t = f.tex; sh = f.J[B['uaL']]; wy = f.hy + .17
    neck = lambda x, z: sh[1] - .045 + .03 * np.exp(-((np.abs(x) - .07) / .05) ** 2) * (z > f.J[0, 2] - .03) - .01
    bod = sstep(.003, -.003, t.y - neck(t.x, t.z)) * t.trunk
    lc = lace(t.u, t.y, .045)
    t.put(t.legs, col, 'silk')
    t.put(bod, mixc(col, lace_col, lc * .7), 'silk', h=lc * .0012, grain=.02, fold=.5)
    for x in (-.09, -.045, 0, .045, .09): t.seam(t.x - x * (1 + (t.y - wy) * 1.5), bod * t.fr, .0015, .001, .85)
    t.put(line(t.x, .004) * bod * t.fr * ((t.y / .02) % 1 < .5), '#c8b890', 'sparkle', h=.002)
    t.put(line(t.x, .012) * bod * t.bk * (np.abs(((t.y + t.ax) / .025) % 1 - .5) < .15), '#cfc6b4', h=.002)
    # a fitted bodice over the skin keeps the neckline crisp
    d = lambda P, W: np.minimum(neck(P[:, 0], P[:, 2]) - P[:, 1], P[:, 1] - (wy - .06 + np.abs(P[:, 0]) * .5 * (P[:, 2] > 0)))
    def deco(q):
        a = np.arctan2(q.x, q.z) * .14; l = lace(a, q.y, .04)
        q.put(l * .8, lace_col, h=.0015); q.put((l > .8) * .8, '#fff8e8', 'sparkle')
        for x in (-.08, -.04, 0, .04, .08): q.seam(q.x - x * (1 + (q.y - wy) * 1.2), q.z > 0, .0015, .0012, .85)
    f.shell(d, fabric(col, 'silk', .02, deco), 'silk', .006, 12, TORSO, sub=1, hide=.03, hem=(col, 'silk'), hemr=.006, big=False)
    def skirt(q):
        a = np.arctan2(q.x, q.z); r = np.hypot(q.x, q.z); u = a * .35
        l = lace(u, q.y, .07)
        scal = .16 + .04 * np.abs(np.sin(a * 8))
        q.put(l * sstep(scal + .02, scal - .02, q.y) * .9, lace_col, h=.002)
        q.put(line(q.y - scal, .006), '#e6dccb', h=.003)
        # an overskirt gathered up at the sides
        ov = .55 + .25 * np.abs(np.sin(a)) ** 2
        q.put(l * sstep(.1, .0, q.y - ov) * (q.y > ov) * .8, lace_col, h=.002)
        q.seam(q.y - ov, 1, .004, .004, .8)
        q.put(sstep(.75, .9, l) * (q.y > ov) * .5, '#ffffff', 'sparkle')
        q.creases(.004, 6, (3, .5, 3))
    f.gown(fabric(col, 'silk', .02, skirt), 'silk', wy, .02, .26, .5, 13, .02, train=.1, shape=1.4)
    f.hide_legs(.15, f.hy + .1)
    t.put(t.feet, col, 'silk')
    if sleeves:
        for sd, sg in (('L', 1), ('R', -1)):
            o = f.J[B['ua' + sd]]; W = mixw(**{'ua' + sd: .55, 'clav' + sd: .45})
            # great gathered puffs sitting off the shoulder
            ctr = o + [sg * .07, -.005, 0]
            f.mesh(geo.ball(ctr, (.085, .085, .09), 28, 14, mod=lambda G, D: G * (1 + .07 * np.sin(np.arctan2(D[..., 1], D[..., 2]) * 9))[..., None]), (col, 'silk'), W)
            for i, (dx, w) in enumerate(((.03, .07), (.08, .075), (.125, .05))):
                an = np.linspace(0, 2 * math.pi, 25); ring = np.stack([np.full(25, o[0] + sg * dx), o[1] + np.cos(an) * .06, o[2] + np.sin(an) * .06], 1)
                out = norm(np.stack([np.full(25, sg * .8), np.cos(an), np.sin(an)], 1))
                f.frill(ring, out, w, ('#f6f2ea', 'silk'), waves=9, amp=.014, W=W, droop=(0, -.6, 0))
            f.sleeve('ua', 'fa', .5, .62, (col, 'silk'), .008, None, 3, 16, sd)


def vespa_body(head='Female_Party_01'):
    f = Person('Sports_Female_01', head); f.reskin(); f.unjewel(); f.clean_neck(-.15); f.match_skin(False); f.graft(); return f


@lead
def vespa():
    f = vespa_body(); vespa_head(f); bridal(f)
    f.meta['style'] = 'vespa'
    return f


# ------------------------------------------------------------------ Roland
def regal(col, gold='#b08a3a', s=.09, kind='velvet', amt=.6, fn=None):
    def f(q):
        a = np.arctan2(q.x, q.z) * .25 + q.ax * .5
        b = brocade(a, q.y + q.ax * .3, s) * amt
        q.put(b, gold, 'metal', h=.0015, gl=.6); q.creases(.003, 7, (3, .6, 3))
        if fn: fn(q)
    return fabric(col, kind, .05, f)


def ermine_fur(q):
    a = np.arctan2(q.x, q.z) * .25
    q.put(ermine(a + q.z * .3, q.y + q.ax * .5, .06), '#151515', h=.001)
    q.h = q.h + n3(q.P * [4, 1, 4], 40, 3) * .002


def roland_head(f, crown=True):
    f.face(age=.6, ruddy=.6); f.morph(jowl=.8, double=.7, nose=.5, bulb=.5, cheek=.6, chin=-.2)
    f.set_face(smile=.15)
    f.wig('long01', '#4e3828', vol=1.6, length=.36, lift=.006, sway=.2, hang=False,
          warp=lambda Q: Q + np.stack([np.sign(Q[:, 0]) * (.008 * np.sin(Q[:, 1] * 110) + .035 * sstep(-.05, -.2, Q[:, 1])), 0 * Q[:, 1], .008 * np.cos(Q[:, 1] * 100 + Q[:, 0] * 30) - .05 * sstep(-.06, -.2, Q[:, 1])], 1))
    if crown: f.crown(h=.07, pad=.02); f.tuck(f.e0[1] + .07)


@lead
def roland():
    f = Person('Business_Male_07', 'Male_Adult_14')
    f.build(chest=1.08, waist=1.15, belly=.06, limbs=1.1)
    roland_head(f)
    red = '#7a1420'
    t = f.cloth(.5)
    b = brocade(t.pu, t.pv, .08)
    t.put(t.top, mixc(red, '#b08a3a', b * .6), 'velvet', h=b * .0015)
    t.put(t.legs, '#5a1018', 'velvet')
    t.put(np.clip(t.feet + t.below(.2) * t.legs, 0, 1), '#2a1a14', 'leather')
    f.neckline(red, .0, .02)
    sh = f.J[B['uaL']]
    def front(q):
        a = np.abs(np.arctan2(q.x, q.z))
        q.put(sstep(.3, .27, a), '#e8e0d0', 'fur'); q.put(ermine(q.x, q.y, .06) * (a < .28), '#151515')
        q.put(line(a - .33, .04), GOLD, 'metal', h=.002)
    f.gown(regal(red, fn=front), 'velvet', f.hy + .12, .04, .16, .3, 12, .018, follow=.6)
    f.hide_legs(.3)
    f.girdle(GOLD, f.hy + .13, .05, '#c02030', 'gold', .02, .07)
    f.sleeve('ua', 'fa', .0, .9, regal(red), .02, lambda u: 1 + .5 * math.sin(u * 3.14), 10, 20, kind='velvet')
    f.sleeve('fa', 'hand', .1, .8, regal(red), .015, lambda u: 1.1 + .2 * u, 6, 16, kind='velvet')
    f.sleeve('fa', 'hand', .72, .95, (WHITE, 'fur'), .03, lambda u: 1 + .15 * math.sin(u * 3.14), 5, 16)
    f.cape(f.swatch('#5e0f1a', 'velvet', big=True, pattern='folds', trim=GOLD, edge=(GOLD, .03)), .06, .14, 1.7, 9)
    f.mantle(fabric('#ece8e0', 'fur', .06, ermine_fur), 'fur', .2, 1.08, .04, .3, mod=lambda t, A: .01 * np.sin(A * 14) * t + .02 * np.sin(t * 3.14))
    f.chain_of_office(GOLD, 9, .2, .024, .045)
    f.meta['style'] = 'roland'
    return f


# ------------------------------------------------------------------ Barf
BFUR, BFUR2 = '#b07a44', '#d8b080'


def barf_head(f, ears=True, covered=False):
    f.hair = None; f.strip()
    f.face('#c89878', .4, ruddy=.3)
    f.morph(fat=1.3, skull=1., jowl=.8, double=.8, cheek=.7, muzzle=.5, wide=1., nose=.3, noears=1., mouth=.3)
    x, y, z = f.fxyz(); ax = np.abs(x); Q = np.stack([x, y, z], -1)
    nz = up(n3(Q[::2, ::2] * [5, 1.5, 5], 70, 3, 2), HS)
    big = up(n3(Q[::4, ::4], 30, 4, 2), HS)
    # fur over the scalp, down the sideburns and round the back, leaving the face bare
    edge = np.hypot(x / .066, (y + .04) / .12)
    fur = sstep(.95, 1.1, edge + big * .06 + nz * .04)
    fur = np.maximum(fur, sstep(-.05, -.07, z + big * .01))
    fur = np.maximum(fur, sstep(.055, .068, y + big * .008 - ax * .3))
    fur = fur * sstep(-.2, -.16, y + np.maximum(z + .08, 0) * 1.5)
    fur = (fur * ~f.inner).astype(np.float32)
    tone = mixc(BFUR, BFUR2, sstep(-.3, .6, big) * .6) * (1 + nz * .16)[..., None]
    f.hairm = f.hairm * 0
    f.fpaint(fur, tone, 1, .25, True, 'fur', nz * .0012 * fur)
    # the white patch round his left eye
    ang = np.arctan2(y - .004, x - .036)
    blaze = sstep(1.04, .94, np.hypot((x - .035) / .029, (y - .006) / .034) + .08 * np.sin(ang * 3 + 1) + big * .06) * sstep(-.035, -.015, z)
    f.fpaint(blaze * ~f.inner, '#f0e8da', .92, .45, True)
    f.fpaint(oval(x, y, .034, .0, .021, .015, .4) * (z > -.03), '#5a3a24', .8, .6, True)
    f.fpaint(oval(x, y, 0, -.036, .02, .013, .3) * (z > .0), '#3a2620', .9, .3)
    f.pelt(fur * (1 - blaze), 1.)
    f.furcoat = [.016, 420, .6]
    n = f.onface(0, f.rel('MNose')[1] - .008)
    S = lambda P: f.follow(P, 6, .8)
    f.mesh(geo.ball(n + [0, .002, -.006], (.02, .013, .011), 16, 10, mod=lambda G, D: G * np.concatenate([1 - .35 * np.maximum(-D[..., 1:2], 0), np.ones_like(D[..., 1:])], -1)), ('#33221c', 'leather'), 'head', S=S)
    for sg in (1, -1): f.mesh(geo.ball(n + [sg * .008, -.002, .0045], (.004, .003, .003), 8, 4), ('#0a0606', 'rubber'), 'head', S=S)
    c, R = f.cranium()
    # a shaggy mop on top
    sc = geo.Sculpt(); sc.ball(c + [0, .015, -.01], R + [.008, .014, .008], .02)
    sc.ball(c + [0, R[1] * .95, .03], (.065, .04, .06), .03)
    for sg in (1, -1): sc.ball(c + [sg * R[0] * .98, -.06, -.01], (.018, .06, .04), .02)
    sc.ball(c + [0, -.07, -.06], (.075, .07, .05), .03)
    sc.fn(lambda p: (p[..., 1] - (f.e0[1] + np.interp(p[..., 2] - f.e0[2], [-.2, -.13, -.09, -.05, 0, .05], [-.16, -.15, -.07, .01, .065, .075]))), c - 1, c + 1, .012, sub=True)
    mop = f.bone('under', 'head', c) if covered else 'head'
    f.clay(sc, .007, 1800, furpaint(BFUR, BFUR2, 60, (5, 2, 2)), 'fur', mop, disp=lambda p: n3(p * [3, 1, 1.5], 35, 2, 2) * .007, amp=.012, fur=1.)
    if ears: barf_ears(f)
    if covered: f.meta['hideEars'] = 1
    f.tongue(.07, .024, '#d0606c')


def barf_ears(f, k=1.):
    c, R = f.cranium()
    f.ear(c + V(.05, .07, -.005), c + V(.085, .07 + .125 * k, .0), .05 * k, furpaint(BFUR, BFUR2), '#c89880', bend=(.02, -.02, .04), flat=.45, face=(.35, 0, 1), fur=1.,
          prof=lambda u: np.interp(u, [0, .2, .5, .8, 1], [.85, 1, .9, .6, .2]))


def barf_tail(f):
    o = V(0, f.hy + .02, f.trunk().z(0, f.hy + .02, -1) + .03)
    f.tail([o, o + [0, -.06, -.14], o + [0, -.04, -.3], o + [0, .08, -.42], o + [0, .24, -.46]], [.035, .055, .07, .055, .012],
           furpaint(BFUR, BFUR2, fn=lambda q: q.put(sstep(o[1] + .1, o[1] + .18, q.y), '#efe6d6')), 4)


def barf_body(head='Male_Adult_14'):
    f = Person('Gardener_Male_01', head)
    f.build(chest=1.15, waist=1.3, hips=1.15, depth=1.25, belly=.1, limbs=1.25)
    f.prop = dict(head=1.08, neck=.75, hands=1.15, width=1.15, depth=1.1, thick=1.1)
    f.meta.update(style='barf', wideK=1.15)
    return f


def nametag(t, txt, x, y, w=.1, h=.05, bg='#f0ece4', fg='#a02020', m=None):
    cv = Canvas(256, 128); cv.oval(4, 4, 252, 124, bg, fg, 10); cv.text(txt, 40, 30, 216, 98, fg, 'italic')
    t.decal(cv.arr(), x, y, w, h, t.fr if m is None else m, kind='cloth', lift=.0015)


@lead
def barf():
    f = barf_body(); barf_head(f)
    tan = '#a8946c'; t = f.cloth(.7); sh = f.J[B['uaL']]
    t.put(t.all, tan, 'cloth', grain=.06); t.grime(.18)
    t.put(t.feet, '#4a3828', 'leather'); t.put(t.below(.14) * t.legs, '#4a3828', 'leather')
    t.seam(t.x, t.fr * (t.y > f.hy - .1), .003); t.put(line(t.x, .0015) * t.fr * (t.y > f.hy - .1), '#8a8478', 'metal')
    t.seam(t.y - (f.hy + .16), t.trunk, .003); t.mul(t.band(f.hy + .16, .05), .92)
    for sg in (1, -1):
        t.pocket(sg * .13, sh[1] - .17, .13, .14, t.fr, .3, btn='#6a5a40')
        t.pocket(sg * .13, f.hy - .05, .14, .16, t.bk, .3, x=t.x)
    t.pocket(0, 0, .1, .12, t.arms * (t.x > 0) * (t.z > sh[2]), .3, x=t.y - sh[1], y=-(t.ax - sh[0] - .14))
    nametag(t, 'Barf', .13, sh[1] - .065)
    v = sstep(.003, -.003, t.ax - (t.y - (f.nk - .1)) * .6) * t.fr
    t.put(v, '#6a6a60', 'cloth')
    f.shirt_collar(tan, .45, .03, .035, 'cloth', .025, .012)
    f.fpaint(sstep(-.17, -.19, f.fxyz()[1]), '#6a6a60', 1, .3, True, 'cloth')
    barf_tail(f)
    return f


# ------------------------------------------------------------------ Yogurt
@lead
def yogurt():
    f = Person('Male_Adult_14', 'Male_Adult_14')
    gold = '#9c7a4c'
    f.hair = None; f.strip()
    f.face(age=1.); f.morph(skull=.6, tall=.2, brow=1.4, nose=1.1, wide=1., bulb=.7, jowl=1., cheek=.9, chin=.5, noears=.8, face=.5, gaunt=.3)
    x, y, z = f.fxyz(); ax = np.abs(x); Q = np.stack([x, y, z], -1)
    L = lum(f.himg); det = np.clip(L / (ndimage.gaussian_filter(L, 20) + .02), .5, 1.4)
    big = up(n3(Q[::4, ::4], 25, 4, 3), HS)
    # deep creases: rings over the brow, folds down the cheeks
    wob = big * 1.2 + up(n3(Q[::4, ::4], 70, 9, 2), HS) * .5
    brow = np.sin((y * 260 + ax * 60 + wob * 3)) * sstep(.02, .04, y) * sstep(.13, .09, y) * sstep(-.1, -.03, z)
    r = np.hypot(ax - .033, y)
    crow = np.sin(np.arctan2(y, ax - .033) * 22 + wob * 2) * np.exp(-((r - .035) / .012) ** 2) * (ax > .045)
    bags = np.sin(r * 700 + wob * 2) * np.exp(-((r - .028) / .01) ** 2) * (y < 0)
    folds = np.sin((ax * 420 - y * 150) + wob * 4) * sstep(-.03, -.06, y) * sstep(.02, .035, ax) * sstep(-.12, -.05, z)
    wr = (brow * .9 + crow * .9 + bags + folds * .6) * sstep(-.16, -.1, z) * ~f.inner * (.6 + .6 * sstep(-.5, .5, big))
    f.hairm = f.hairm * 0
    base = mixc(gold, '#7a5a30', sstep(-.2, .8, big) * .6)
    col = base * (det ** 1.3)[..., None] * (1 - .18 * sstep(.3, 1, -wr))[..., None]
    m = (~f.inner).astype(np.float32)
    f.himg = (f.himg * (1 - m[..., None]) + col * m[..., None]).astype(np.float32)
    f.fbump(wr * .0018); f.hgloss = np.clip(f.hgloss + .25, 0, 1)
    f.skin = hexc(gold)
    # long pointed ears
    c, R = f.cranium()
    for sg in (1, -1):
        o = f.e0 + V(sg * .085, -.02, -.1)
        o = f.e0 + V(sg * .072, -.02, -.095)
        P = [o - [sg * .015, 0, 0], o + [sg * .025, .005, -.01], o + [sg * .05, .014, -.02], o + [sg * .062, .02, -.026]]
        G = geo.sweep_grid(spline(P, 8), np.interp(np.linspace(0, 1, 8), [0, .3, .7, 1], [.034, .042, .036, .012]), 12, .3, (0, 0, 1))
        f.mesh(geo.outward(geo.grid(G), o - [0, 0, .05]), (gold, 'skin'), 'head', two=True)
        f.mesh(geo.torus(o + [sg * .012, -.035, .005], .012, .003, 12, 5, rx(90)), (GOLD, 'gold'))
    # wisps of white hair
    rng = np.random.default_rng(3); paths = []
    for i in range(80):
        an = rng.uniform(1.4, 2 * math.pi - 1.4); el = rng.uniform(.3, 1.0)
        d = V(math.sin(an) * math.cos(el), math.sin(el), math.cos(an) * math.cos(el)); o = c + d * R * .93
        out = norm(d * [1, 0, 1]); L_ = rng.uniform(.13, .2)
        o2 = c + out * R * 1.06 + [0, .03, -.01]; o3 = c + out * R * [1.05, 1, 1.12] + [0, 0, -.06 if abs(math.cos(an)) < .5 else -.02]
        paths.append(spline([o, (o + o2) / 2 + out * .02 + [0, .01, 0], o3 + [0, -L_ * .4, -.01], o3 + out * .015 + [rng.normal(0, .01), -L_ * 1.1, -.02]], 8))
    f.locks(paths, .04, '#b8b4ac', 6, .2, wfun(lambda P: (lambda k: {'head': 1 - k, 'chest2': k})(sstep(f.nk + .05, f.nk - .1, P[:, 1]) * .6)), .3, out=c)
    f.fpaint(oval(ax, y + (ax - .035) * .2, .036, .024, .022, .006, .5) * (z > -.02), '#c8c4bc', .8, .5, True)
    green, trim = '#34482c', '#a08050'
    t = f.cloth(.4); t.put(t.all, green, 'velvet'); t.put(t.hands, gold, 'skin', fold=.6); t.put(t.feet, '#4a3a28', 'leather')
    f.build(waist=1.2, belly=.05, chest=1.05)
    def hem(q):
        q.creases(.004, 6, (3, .5, 3)); a = np.abs(np.arctan2(q.x, q.z))
        q.put(np.maximum(line(q.y - .1, .015), line(a - .25, .05)), trim, 'silk', h=.002)
    f.gown(fabric(green, 'velvet', .06, hem), 'velvet', f.hy + .15, .05, .14, .2, 11, .02, follow=.6)
    f.hide_legs(.3)
    f.girdle(trim, f.hy + .16, .025, None, 'silk', .02)
    S = f.trunk(); k0 = S.at(.05, f.hy + .16, 1, .03)
    f.mesh(geo.tube([k0, k0 + [.02, -.2, .04], k0 + [.03, -.45, .08]], .01, 6, n=8), (trim, 'silk'), f.drape_w(.5))
    f.sleeve('ua', 'fa', 0, 1, (green, 'velvet'), .02, lambda u: 1.1 + .2 * u, 6, 16)
    def cuff(q): q.put(sstep(f.J[B['handL'], 0] - .06, f.J[B['handL'], 0] - .05, q.ax), trim, 'silk')
    f.sleeve('fa', 'hand', -.05, .95, fabric(green, 'velvet', .06, cuff), .02, lambda u: 1.3 + 1.3 * u ** 1.5, 8, 20, cap=(True, False), two=True, kind='velvet')
    f.mantle(fabric(green, 'velvet', .06, lambda q: q.creases(.003, 10)), 'velvet', .13, 1.0, .018, .12, trim=((trim, 'silk'), .008))
    f.prop = dict(head=1.6, legs=.55, torso=.72, arms=.68, width=1.05, depth=1.05, thick=1.15, hands=1.1, neck=.6)
    f.meta.update(style='yogurt', glow=0xffc860)
    return f


# ------------------------------------------------------------------ Dot Matrix
BRASS = '#c8a060'


def dot_body(f, col=BRASS, dark='#7a5c30', pale='#c8ccd0', kind='gold', stunt=False):
    G = (col, kind); D = (dark, 'metal'); J = f.J; at = f.at
    sh = at('uaL'); hy = f.hy; cz = J[2, 2]
    # torso as one turned form: (height, half width, half depth)
    y0 = hy - .1; top = f.nk - .03
    prof = np.array([(0, .06, .05), (.06, .12, .09), (.16, .145, .105), (.3, .108, .082), (.4, .09, .072), (.5, .1, .078), (.6, .125, .095), (.7, .145, .11), (.8, .15, .105), (.88, .148, .09), (.95, .1, .07), (1, .055, .055)])
    pr = spline(prof, 40)
    an = np.linspace(-math.pi, math.pi, 49)
    def T(t, a, o=0., busty=1.):
        t, a = np.broadcast_arrays(t, a); w = np.interp(t, pr[:, 0], pr[:, 1]); d = np.interp(t, pr[:, 0], pr[:, 2])
        x = np.sin(a) * w; z = np.cos(a) * d
        bust = .03 * busty * np.exp(-(((np.abs(x) - .065) / .05) ** 2 + ((t - .68) / .07) ** 2)) * (z > 0)
        ribs = .005 * np.sin(t * 130) * span(t, .36, .56, .03)
        y = y0 + (top - y0) * t; zc = cz - .03 * sstep(.6, 1, t)
        k = 1 + (o + ribs) / .1
        return np.stack([x * k, y, zc + (z + bust) * k], -1)
    tt, aa = np.meshgrid(np.linspace(1, 0, 48), an, indexing='ij')
    def deco(q):
        t = (q.y - y0) / (top - y0); a = np.arctan2(q.x, q.z - cz)
        q.seam(np.abs(((t - .36) / .0483) % 1 - .5) * .03 - .015, span(t, .36, .56, .01), .002, .002, .45)
        for s_ in (.5, 1.0, 2.2): q.seam((np.abs(a) - s_ * (1 + (t - .5) * .5)) * .1, t < .36, .0015, .0015, .6)
        q.seam(q.x, (q.z < cz) & (t > .56), .0015, .0015, .6)
        fan = np.abs(np.sin(np.arctan2(q.x, t - .6) * 9)); q.h = q.h + (fan > .8) * .001 * ((q.z < cz) & (t > .62) & (t < .85))
        q.gl = q.gl + q.n(20, 2) * .1
    W = f.spine_w
    f.baked(geo.outward(geo.grid(T(tt, aa)), (0, 1.2, cz)), fabric(col, kind, .03, deco), kind, W)
    # the pale bib with its little screen: two rounded lobes
    bt, ba = np.meshgrid(np.linspace(0, 1, 16), np.linspace(-1, 1, 33), indexing='ij')
    lower = .6 + .1 * np.exp(-(ba / .16) ** 2) + .1 * sstep(.6, 1, np.abs(ba)) ** 1.5
    upper = .87 - .03 * np.exp(-(ba / .3) ** 2)
    tq = upper + (lower - upper) * bt; aq = ba * (.92 - .08 * bt)
    f.mesh(geo.outward(geo.grid(T(tq, aq, .008)), (0, 1.2, cz)), (pale, 'gold' if not stunt else 'plain'), W, rough=.3)
    edge = np.concatenate([T(tq[:, 0], aq[:, 0], .008), T(tq[-1], aq[-1], .008), T(tq[::-1, -1], aq[::-1, -1], .008), T(tq[0, ::-1], aq[0, ::-1], .008)])
    f.mesh(geo.tube(edge, .005, 6), G, W)
    sc_ = T(.775, 0., .01); sw, shh = .066, .024
    f.mesh(geo.rbox(sc_ + [0, 0, .002], (sw * 2 + .02, shh * 2 + .02, .03), .25, 2), G, 'chest2')
    q4 = np.array([[[-sw, shh, 0], [sw, shh, 0]], [[-sw, -shh, 0], [sw, -shh, 0]]]) + sc_ + [0, 0, .0175]
    f.mesh(geo.outward(geo.grid(q4), sc_), ('#101418', 'screen'), 'chest2')
    f.meta['scr'] = [0, round(float(sc_[1]), 4), sw, shh]
    f.sock['chest'] = ['chest2', *(sc_ + [0, 0, .03])]
    # ringed neck and rayed collar
    n0 = V(0, top - .02, cz - .03); n1 = V(0, f.e0[1] - .075, f.e0[2] - .085)
    NW = wfun(lambda P: (lambda k: {'chest2': (1 - k) * .8, 'neck': .2 + 0 * k, 'head': k * .8})(sstep(n0[1], n1[1], P[:, 1])))
    f.mesh(limbseg(n0, n1, [(i / 32, .05 + .005 * math.sin(i / 4 * math.pi) - .008 * i / 32) for i in range(33)], 20), G, NW)
    for i in range(16):
        a = i / 16 * 2 * math.pi; d = V(math.sin(a), 0, math.cos(a))
        f.mesh(geo.rbox(n0 + d * [.075, 0, .07] + [0, .03, 0], (.017, .012, .045), .3, 1, ry(math.degrees(a)) @ rx(28)), (pale if i % 2 else col, 'gold' if not stunt else 'plain'), 'chest2')
    # fluted skirt
    def fl(a, r, y, t): return r * (1 + .03 * np.cos(a * 12) * t), y
    sk = geo.lathe([(.1, .0), (.16, -.035), (.22, -.11), (.255, -.2), (.27, -.28), (.268, -.29)], 96, (0, hy + .13, cz), sz=.85, mod=fl, n=10)
    sk = geo.outward(sk, (0, hy, cz))
    f.mesh(sk, G, f.drape_w(.35), two=True)
    f.mesh(geo.torus((0, hy + .13, cz), .102, .012, 32, 6, sz=.85), D, 'hips')
    f.mesh(geo.xf(geo.torus((0, 0, 0), .267, .008, 64, 6), (0, hy + .13 - .285, cz), s=(1, 1, .85)), G, f.drape_w(.35))
    for sd, sg in (('L', 1), ('R', -1)):
        ua, fa, ha = at('ua' + sd), at('fa' + sd), at('hand' + sd)
        # great round deco shoulders with concentric rings facing forward
        c = ua + [sg * .02, .02, 0]; SW = mixw(**{'ua' + sd: .6, 'clav' + sd: .4})
        f.mesh(geo.ball(c, (.095, .095, .09), 24, 14), G, SW)
        ax = norm(V(sg * .45, .1, 1)); R = geo.aim(ax)
        for r in (.075, .052, .03):
            f.mesh(geo.torus(c + ax * math.sqrt(.093 ** 2 - r ** 2) * .97, r, .008, 28, 6, R), G, SW)
        f.mesh(geo.ball(c + ax * .09, (.016, .01, .016), 10, 6, R), (pale, 'gold' if not stunt else 'plain'), SW)
        f.mesh(limbseg(ua, fa, [(.1, .042), (.4, .044), (.8, .036), (.95, .032)], 16, n=8), G, 'ua' + sd)
        f.mesh(geo.ball(fa, .038, 14, 10), D, 'fa' + sd)
        f.mesh(limbseg(fa, ha, [(.05, .032), (.25, .042), (.7, .032), (.92, .028), (1, .032)], 16, n=10), G, 'fa' + sd)
        for t_ in (.2, .85): f.mesh(geo.torus(fa + (ha - fa) * t_, .042 if t_ < .5 else .032, .006, 18, 5, rz(90)), G, 'fa' + sd)
        th, kn, ft, to = at('th' + sd), at('sh' + sd), at('ft' + sd), at('toe' + sd)
        f.mesh(limbseg(th, kn, [(0, .07), (.5, .064), (.95, .047)], 16, n=6), G, 'th' + sd)
        f.mesh(geo.ball(kn, .05, 14, 10), D, 'sh' + sd)
        f.mesh(geo.ball(kn + [0, 0, .03], (.036, .046, .026), 12, 8), G, 'sh' + sd)
        f.mesh(limbseg(kn, ft, [(.05, .044), (.3, .054), (.8, .034), (1, .032)], 16, n=10), G, 'sh' + sd)
        f.mesh(geo.ball(ft, .036, 12, 8), D, 'ft' + sd)
        sc = geo.Sculpt(); sc.ball(ft + [0, -.05, .0], (.042, .05, .055), .02); sc.ball(V(ft[0], .035, to[2] + .0), (.044, .035, .075), .04)
        sc.limb(ft + [0, -.04, 0], V(ft[0], .04, to[2]), .036, .03, .03); sc.cut(lambda p: -p[..., 1], .004)
        f.blob(sc, .008, 400, col, kind, wfun(lambda P, sd=sd, to=to: (lambda k: {'toe' + sd: k, 'ft' + sd: 1 - k})(sstep(to[2] - .04, to[2] + .02, P[:, 2]))))


def dot_head(f, col=BRASS, hair='#b8945a'):
    f.morph(noears=1., nose=.1, lips=.5, cheek=.4, long=.2)
    f.gild(col, 'gold', .3, 5); f.hrough = {'gold': .3}
    T = f.hP.reshape(-1, 3, 3).mean(1); f.hkeep &= T[:, 1] > f.e0[1] - .13
    f.hkeep &= f.hisle != 2
    f.himg[f.inner] = hexc('#3a2a14')
    x, y, z = f.fxyz(); my = f.rel('mouth')[1] / f.fscale
    f.fpaint(oval(x, y, 0, my, .024, .009, .3) * (z > 0), '#a06a30', .7, .3)
    for sg in (1, -1):
        c = f.eye * [sg, 1, 1] + [0, .002, .011]
        f.mesh(geo.cyl(c - [0, 0, .016], c + [0, 0, .006], .019, .018, 20), ('#2a2014', 'metal'), sharp=40)
        f.mesh(geo.torus(c + [0, 0, .007], .0165, .0035, 20, 6, rx(90)), (col, 'gold'))
        f.mesh(geo.ball(c + [0, 0, .006], (.0105, .0105, .004), 16, 8), ('#ffd890', 'lamp'), noocc=True)
        f.mesh(geo.torus(c + [0, 0, .0095], .0055, .0013, 14, 4, rx(90)), ('#5a4020', 'metal'))
        for i in range(5):
            a = math.radians(40 + i * 25); d = V(math.cos(a) * sg, math.sin(a), .3)
            f.mesh(geo.tube([c + d * .019 + [0, 0, .006], c + d * .027 + [0, 0, .01]], [.0018, .0008], 4), ('#4a3418', 'metal'))
    c, R = f.cranium()
    # a bob of spun brass
    sc = geo.Sculpt(); e = f.e0
    sc.ball(c + [0, .015, -.005], R + [.024, .022, .022], .02)
    for sg in (1, -1): sc.ball(c + [sg * .09, -.04, -.015], (.055, .07, .075), .03)
    sc.ball(c + [0, -.05, -.07], (.11, .075, .065), .03)
    sc.ball(c + [.03, .09, .06], (.07, .03, .04), .03, rot=rz(-12))
    sc.ball(e + [0, -.05, .07], (.07, .112, .11), .015, sub=True)
    sc.cut(lambda p: (e[1] - .11) - p[..., 1], .01)
    def strands(p, n):
        q = p - c; a = np.arctan2(q[:, 0], q[:, 2])
        w = np.sin(a * 70 + np.sin(q[:, 1] * 70 + a * 3) * 2 + n3(p, 25, 2) * 4)
        fine = n3(p * [8, 1.2, 8], 70, 5, 2); clump = n3(p * [3, 1, 3], 25, 7, 2)
        return {'col': hexc(hair) * (1 + .12 * w + .22 * fine + .15 * clump)[:, None], 'h': w * .0012 + fine * .0012, 'gloss': .5 + .3 * fine}
    f.clay(sc, .007, 2400, strands, 'metal', 'head', disp=lambda p: n3(p * [2, 1, 2], 30, 3, 2) * .006, amp=.01, rough=.42)
    # the beacon that pops up in alarm
    b = f.bone('beacon', 'head', c + [0, R[1] + .02, 0]); o = c + [0, R[1] + .03, 0]
    with f.on(b, ghost=True):
        f.mesh(geo.cyl(o, o + [0, .02, 0], .035, .035, 16), ('#555555', 'metal'), b)
        f.mesh(geo.lathe([(.03, .02), (.03, .05), (.02, .07), (0, .075)], 16, o), ('#ff3020', 'lamp2'), b)
        f.mesh(geo.rbox(o + [0, .045, .03], (.012, .04, .01), .3, 1), ('#ffffff', 'glow'), b)


@lead
def dot():
    f = Person('Female_Adult_09', 'Female_Adult_07')
    f.keep &= wsum(f.tW, HANDS) > .5
    t = f.cloth(.2); t.put(1., BRASS, 'gold', grain=.02, fold=.3); f.glove = 'gold'
    dot_head(f); dot_body(f)
    f.meta.update(style='dot', lamp=[1, .7, .32, 1.1], lamp2=[1, .1, .05, 0], lampTalk=1, glow=0xffc860)
    return f
