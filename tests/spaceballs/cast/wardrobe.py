# Shared outfits and fittings for the supporting cast and the leads' other costumes.
import math
import numpy as np
from scipy import ndimage
import geo
from garb import *
from garb import extend
from roster_reg import R, who, lead

MAN, WOMAN = 'Male_Adult_14', 'Female_Adult_07'
DYE = '#9a9a9a'   # neutral cloth that the roster dyes


def role(name, res=.5, **o):
    """Register a builder under a name, with its own output settings."""
    def reg(fn):
        R[name] = lambda: (fn(), {'res': res, **o}); return fn
    return reg


def person(body, head=None, hair=None, fair=False, face=None, morph=None, build=None, style=None, **meta):
    f = Person(body, head)
    f.unjewel(); f.clean_neck()
    if fair: f.fair_hair()
    elif hair: f.tidy_hair()
    if face: f.face(**face)
    if hair: f.dye_hair(hair)
    if f.raw is not f.hraw: f.match_skin(False)
    if morph: f.morph(**morph)
    if build: f.build(**build)
    if style: f.meta['style'] = style
    f.meta.update(meta)
    return f


def cross_eyes(f, k=.012):
    """Slide both irises in toward the nose."""
    c = np.repeat(f.hisle == 2, 3); P = f.hP.copy()
    for sg in (1, -1):
        m = c & (P[:, 0] * sg > 0)
        if not m.any(): continue
        o = (P[m].min(0) + P[m].max(0)) / 2; w = np.ptp(P[m][:, 0]) / 2
        u = (P[m, 0] - o[0]) / w
        P[m, 0] -= sg * k * np.clip(1 - u ** 2, 0, 1)
    f.hP = P


def mouth_y(f): return f.rel('mouth')[1]


# ------------------------------------------------------------------ painted clothes
def vee(t, depth, spread=.45):
    """Opening of a shirt or coat, `depth` below the neck."""
    return sstep(.003, -.003, t.ax - (t.y - (t.nk - depth)) * spread) * t.fr


def vee_d(t, depth, spread=.45): return t.ax - (t.y - (t.nk - depth)) * spread


def shoes(t, col='#1c1816', h=.13, kind='leather'):
    t.put(np.clip(t.feet + t.below(h) * t.legs, 0, 1), col, kind)


def trousers(t, col, kind='cloth', crease=True, dye=0, **k):
    t.put(t.legs, col, kind, dye=dye, **k)
    if crease: t.seam(t.lx, t.legs * t.below(t.hy - .12) * (t.z > t.cz), .002, .0008, .88)


def shirt(t, col, kind='cloth', sleeve=9, depth=0., under=None, buttons='#e8e4dc', placket=True, pockets=False, dye=0, spread=.45):
    m = np.clip(t.torso + (t.arms if sleeve >= 1 else t.sleeve(-1, sleeve)), 0, 1)
    if sleeve < 1: skin_on(t, t.sleeve(sleeve))
    t.put(m, col, kind, dye=dye)
    if depth:
        t.put(vee(t, depth, spread) * t.torso, t.f.skin * .92 if under is None else under, 'skin' if under is None else 'cloth', grain=.02, fold=.3)
        t.seam(vee_d(t, depth, spread), t.fr * t.above(t.nk - depth))
    low = t.fr * t.below(t.nk - depth) * t.torso
    if placket: t.seam(t.x - .012, low); t.seam(t.x + .012, low, dark=.85)
    if buttons:
        for y in np.arange(t.hy + .12, t.nk - max(depth, .03), .085): t.button(0, y, .006, buttons, t.fr, kind='plain')
    if pockets:
        for sg in (1, -1): t.pocket(sg * .1, t.sh_y - .13, .1, .11, t.fr, .3, btn=buttons)
    return m


def waistband(t, col=BLACK, buckle=SILVER, y=None, h=.04):
    y = t.hy + .08 if y is None else y
    t.put(t.band(y, h), col, 'leather', h=.003)
    if buckle: t.put(rect(t.x, t.y, 0, y, .06, h * 1.15, .006) * t.fr, buckle, 'metal', h=.003)


def plaid(u, v, s=.06):
    a = (u / s) % 1; b = (v / s) % 1
    return (sstep(.3, .27, np.abs(a - .5)) * .5 + sstep(.3, .27, np.abs(b - .5)) * .5)


def stripes(u, s=.02, w=.5): return sstep(w / 2 + .04, w / 2 - .04, np.abs((u / s) % 1 - .5))


def dots(u, v, s=.03, r=.22):
    a, b = u / s, v / s; a = a + (np.floor(b) % 2) * .5
    return sstep(r + .04, r - .04, np.hypot(a % 1 - .5, b % 1 - .5))


def formal(t, coat, shirt_='#eceae4', depth=.3, kind='cloth', lapel=None, dye=0, buttons='#151515', spread=.38):
    """A painted suit jacket with shirt front and lapels."""
    t.put(t.top, coat, kind, dye=dye)
    d = vee_d(t, depth, spread); up_ = t.fr * t.above(t.nk - depth)
    t.put(sstep(.003, -.003, d) * t.fr, shirt_, 'cloth')
    lap = sstep(0, .004, d) * sstep(.004, 0, d - (.02 + .05 * sstep(t.nk - depth, t.nk - .12, t.y))) * up_
    t.put(lap, lapel or (shade(coat, .8) if not dye else coat), 'silk' if lapel else kind, h=.003, dye=0 if lapel else dye)
    if dye and not lapel: t.mul(lap, .8)
    t.seam(t.x, t.fr * t.below(t.nk - depth))
    for i in range(2): t.button(.012, t.nk - depth - .03 - i * .09, .009, buttons, t.fr, kind='plain')
    for sg in (1, -1): t.pocket(sg * .12, t.hy + .1, .12, .03, t.fr, 0)
    t.put(t.sleeve(.95), shirt_, 'cloth')


def frogs(t, col, y0, y1, n=4, w=.07):
    """Braid fastenings across the chest."""
    for y in np.linspace(y0, y1, n):
        t.put(line(t.y - y, .006) * (t.ax < w) * t.fr, col, 'metal', h=.003)
        for sg in (1, -1): t.button(sg * w, y, .011, col, t.fr)


def soft(col, kind='cloth', fn=None, amp=.0025, grain=.05, dye=0):
    def f(q):
        if dye: q.dye = q.dye + dye
        q.creases(amp, 7, (3, .6, 3))
        if fn: fn(q)
    return fabric(col, kind, grain, f)


def girth(q, r=.25): return np.arctan2(q.x, q.z) * r


def coat_tails(f, paint, kind='cloth', bot=.5, gap=.06, open_=.2, flare=.06, top=None, **k):
    return f.gown(paint, kind, f.hy + .1 if top is None else top, bot, flare, 0., 10, .008, rows=10, cols=48, follow=.7, sway=.35, gap=gap, open_=open_, **k)


def long_skirt(f, paint, kind='cloth', bot=.05, flare=.14, top=None, follow=.6, **k):
    G = f.gown(paint, kind, f.hy + .14 if top is None else top, bot, flare, k.pop('bell', .3), k.pop('folds', 12), k.pop('amp', .016), rows=k.pop('rows', 12), cols=k.pop('cols', 56), follow=follow, **k)
    f.hide_legs(bot + .2 if bot < .3 else bot + .12)
    return G


def bell_sleeves(f, mat, flare=2., pad=.015, kind='cloth'):
    f.sleeve('ua', 'fa', 0, 1, mat, pad, lambda u: 1.05 + .15 * u, 6, 14, kind=kind)
    f.sleeve('fa', 'hand', -.05, .95, mat, pad, lambda u: 1.2 + (flare - 1.2) * u ** 1.5, 8, 16, cap=(True, False), two=True, kind=kind)


def puff_sleeves(f, mat, r=.075, at=.06, gathers=9):
    for sd, sg in (('L', 1), ('R', -1)):
        o = f.J[B['ua' + sd]]; W = mixw(**{'ua' + sd: .6, 'clav' + sd: .4})
        f.mesh(geo.ball(o + [sg * at, 0, 0], (r, r, r * 1.05), 24, 12, mod=lambda G, D: G * (1 + .06 * np.sin(np.arctan2(D[..., 1], D[..., 2]) * gathers))[..., None]), mat, W)


def apron(f, col=WHITE, bot=.55, bib=True, w=.9, top=None, frill=False):
    top = f.hy + .15 if top is None else top
    H = f.hull(f.hy - .2, f.nk, 20, 48, True)
    G = f.loft(bot, top, (col, 'cloth'), pad=.02, rows=10, cols=16, a0=-w, a1=w, hang=1., flare=.05, hull=H, two=True, follow=.6, loose=True)
    if frill: f.frill(G[-1], (0, 0, 1), .03, (col, 'cloth'), W=f.drape_w(.6), waves=12, amp=.008)
    if bib:
        sh = f.J[B['uaL']]
        f.patch(0, (top + sh[1] - .06) / 2, .2, sh[1] - .06 - top, (col, 'cloth'), off=.012, shape=lambda u, v: (u * (1 - .15 * (v + 1)), v))
        for sg in (1, -1): f.strap_over(sg * .07, sg * .06, sh[1] - .08, .025, (col, 'cloth'))
    f.girdle(col, top, .025, None, 'cloth', .022)


# ------------------------------------------------------------------ headwear
def skullcap(f, col, kind='cloth', dy=.045, pad=.01, puff=.0, back=0., n=32, tilt=0.):
    c, R = f.cranium(); b0, a, b = f.brimline(dy, pad); f.tuck(b0[1] + .01)
    H = c[1] + R[1] - b0[1] + pad + puff
    with f.hat(tilt, at=b0):
        prof = [(a * math.cos(t) * (1 + puff * 6 * math.sin(t * 2)), H * math.sin(t) ** .8) for t in np.linspace(0, math.pi / 2, 9)]
        f.mesh(revolve(prof, b0, 1, b / a, n, (lambda A, Rr, Y, t: (Rr * (1 + back * np.maximum(-np.cos(A), 0) * np.sin(t * 3.1)), Y)) if back else None), (col, kind))
        f.mesh(geo.tube(ring_pts(b0, a, b, n, .004), .006, 5, closed=True), (col, kind))
    return b0, a, b, H


def ballcap(f, col, front=None, peak=None, tilt=-6, back=False):
    c, R = f.cranium(); b0, a, b = f.brimline(.04, .012); f.tuck(b0[1] + .01)
    H = c[1] + R[1] - b0[1] + .025
    with f.hat(tilt, at=b0):
        prof = [(a * math.cos(t) ** .7, H * math.sin(t)) for t in np.linspace(0, math.pi / 2, 9)]
        m = revolve(prof, b0, 1, b / a, 32)
        C = mixc(col, front or col, sstep(.3, .5, (m[0][:, 2] - b0[2]) / b * (-1 if back else 1)))
        f.mesh(m, ('#ffffff', 'cloth'), col=C)
        f.mesh(geo.ball(b0 + [0, H, 0], .01, 8, 4), (col, 'cloth'))
        t, u = np.meshgrid(np.linspace(0, 1, 4), np.linspace(-1.1, 1.1, 15), indexing='ij')
        ext = .075 * np.cos(u / 1.1 * 1.4) ** .6; s = -1 if back else 1
        G = np.stack([np.sin(u) * (a + ext * t * .3), -.012 * t - .015 * (u / 1.1) ** 2 * t, s * np.cos(u) * (b + ext * t)], -1) + b0
        f.mesh(geo.outward(geo.grid(G), b0 - [0, 1, 0]), (peak or col, 'cloth'), two=True)


def brimmed(f, col, band=BLACK, brim=.06, H=.11, kind='cloth', pinch=.25, curl=.0, droop=0., tilt=-6, roll=0., dy=.04, top=.85, flat=False, pad=.01):
    """Any hat with a crown and a brim: fedora, boater, sombrero."""
    c, R = f.cranium(); b0, a, b = f.brimline(dy, pad); f.tuck(b0[1] + .01); sz = b / a
    H = max(H, c[1] + R[1] - b0[1] + .015)
    with f.hat(tilt, roll, at=b0):
        if flat: prof = [(a, 0), (a, H * .95), (a * .97, H), (0, H)]
        else: prof = [(a, 0), (a * .99, H * .5), (a * top, H * .92), (a * top * .7, H), (a * .3, H - pinch * .06), (0, H - pinch * .08)]
        mod = None if flat else (lambda A, Rr, Y, t: (Rr * (1 - pinch * .5 * t * np.exp(-((np.abs(np.angle(np.exp(1j * A))) - .7) / .35) ** 2)), Y))
        f.mesh(revolve(prof, b0, 1, sz, 36, mod, k=None if flat else 12), (col, kind), sharp=50 if flat else None)
        if band: f.mesh(revolve([(a * 1.012, .004), (a * 1.01, .03)], b0, 1, sz, 36), (band, 'silk'))
        t, u = np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, 2 * math.pi, 41), indexing='ij')
        y = curl * np.abs(np.sin(u)) * t ** 2 - droop * t ** 1.5
        G = np.stack([np.sin(u) * (a + brim * t), y, np.cos(u) * (b + brim * t)], -1) + b0
        f.mesh(geo.outward(geo.grid(G), b0 - [0, 1, 0]), (col, kind), two=True)
        f.mesh(geo.tube(G[-1], .004, 5, closed=True), (col, kind))
    return b0, a, b, H, G


def beret(f, col, pom=None, k=1.5, roll=12, kind='velvet', pomcol='#a01820', plume=None):
    c, R = f.cranium(); b0, a, b = f.brimline(.05, .01); f.tuck(b0[1] + .01)
    H = c[1] + R[1] - b0[1] + .02
    with f.hat(-4, roll, at=b0):
        prof = [(a, 0), (a * 1.02, .015), (a * k, H * .6), (a * k * .9, H * .95), (a * .6, H * 1.15), (0, H * 1.15)]
        f.mesh(revolve(prof, b0, 1, 1 + (b / a - 1) * .7, 40, lambda A, Rr, Y, t: (Rr * (1 + .12 * np.sin(A) * t), Y), k=12), (col, kind))
        if pom:
            o = b0 + [a * .7, H * 1.1 + pom * .3, .02]
            sc = geo.Sculpt(); sc.ball(o, pom, .01)
            f.blob(sc, pom / 8, 700, lambda P, N: hexc(pomcol) * (1 + n3(P, 120, 3, 2) * .3)[:, None], 'fur', disp=lambda p: n3(p, 60, 3, 2) * pom * .12, amp=pom * .3)
        if plume:
            o = b0 + [a * 1.1, H * .7, .02]
            f.mesh(geo.tube([o, o + [.04, .05, -.03], o + [.06, .08, -.12], o + [.05, .06, -.22]], [.006, .028, .026, .005], 8, .35, (0, 1, 0), n=10), (plume, 'fur'))
            f.mesh(geo.ball(o, .012, 8, 6), (GOLD, 'gold'))


def mitre(f, col='#e8e4d8', trim=GOLD, H=.3):
    b0, a, b = f.brimline(.04, .01); f.tuck(b0[1] + .01)
    with f.hat(-5, at=b0):
        t, u = np.meshgrid(np.linspace(0, 1, 14), np.linspace(-math.pi, math.pi, 41), indexing='ij')
        # two pointed leaves meeting at the sides
        x = np.sin(u); w = a * (1 + .45 * np.sin(t * 2.4)) * (1 - t ** 3 * .97)
        d = b * (1 - t) ** 1.1 + .006
        G = np.stack([x * w, t * H, np.cos(u) * d], -1) + b0
        def deco(q):
            l = q.P - b0
            q.put(np.maximum(line(l[:, 0], .018), sstep(.035, .03, l[:, 1])), trim, 'metal', h=.002)
            q.put(scroll(l[:, 0], l[:, 1], .06) * .5 * (np.abs(l[:, 0]) > .025), '#b8b0a0', h=.001)
        f.baked(geo.outward(geo.grid(G), b0 + [0, H / 3, 0]), fabric(col, 'silk', .03, deco), 'silk', 'head')
        for sg in (1, -1):
            f.mesh(geo.tube([b0 + [sg * .03, .01, -b], b0 + [sg * .04, -.15, -b - .03], b0 + [sg * .05, -.3, -b - .04]], .02, 6, .15, (0, 0, 1), n=6), (col, 'silk'))


def headphones(f, col='#1c1c20', r=.04, mic=False, on_neck=False):
    c, R = f.cranium(); e = f.e0
    if on_neck:
        n, a, b = f.neckring(.0)
        f.mesh(geo.tube(ring_pts(n - [0, .01, 0], a + .03, b + .03, 20, 0, .8, 2 * math.pi - .8), .01, 6), (col, 'leather'), 'chest2')
        for sg in (1, -1):
            o = n + [sg * (a + .03) * .72, -.03, (b + .03) * .75]; d = norm(V(sg * .6, .3, 1))
            f.mesh(geo.cyl(o, o + d * .03, r, r * .9, 16, .006), (col, 'rubber'), 'chest2', sharp=40)
        return
    z = e[2] - .095; y = e[1] - .02; x = R[0] + .02
    an = np.linspace(-1.6, 1.6, 20)
    f.mesh(geo.tube(np.stack([np.sin(an) * (x + .01), y + np.cos(an) * (c[1] + R[1] - y + .025), np.full(20, z)], 1), .016, 6, .5, (0, 0, 1)), (col, 'leather'))
    for sg in (1, -1):
        o = V(sg * x, y, z); f.mesh(geo.cyl(o - [sg * .01, 0, 0], o + [sg * .025, 0, 0], r, r * .85, 18, .008), (col, 'rubber'), sharp=40)
    if mic: headset_mic(f, V(x, y - .01, z))


def headset_mic(f, o):
    m = f.lm['mouth'] + [.03, -.005, .03]
    f.mesh(geo.tube([o, o + [-.005, -.05, .05], m + [.02, -.005, 0], m], .003, 5, n=10), ('#151515', 'rubber'))
    f.mesh(geo.ball(m, (.012, .009, .009), 8, 6), ('#101010', 'cloth'))


# ------------------------------------------------------------------ the Spaceball forces
def bubble(f, col=WHITE, kind='lacquer', k=1., mic=True, visor=False, open_=.6, low=-.135, flutes=0):
    """The great round helmet of the Spaceball ranks, open at the face."""
    c0, R0 = f.cranium(); e = f.e0
    c = V(0, e[1] + .012, c0[2] + .02); r = V(.148, .165, .168) * k
    f.tuck(e[1] + .05)
    rows, cols = 16, 36
    brow = .052 * k
    def op(y):
        y = np.asarray(y, float)
        return open_ * np.sqrt(np.clip((brow - y) / .03, 0, 1)) ** .8 * (1 + .12 * sstep(-.02, low, y))
    ys = np.concatenate([r[1] * np.sin(np.linspace(math.pi / 2, math.asin(brow / r[1]), 7)), brow - np.array([.004, .012, .024]), np.linspace(brow - .04, low, rows - 9)])
    def at(y, u, s=1.):
        y, u = np.broadcast_arrays(y, u); q = np.sqrt(np.clip(1 - (y / r[1]) ** 2, 0, 1))
        # the cheeks hang a little straighter than a true ball
        q = np.where(y < 0, np.sqrt(np.clip(1 - (y / r[1]) ** 2 * .8, 0, 1)), q)
        if flutes: q = q * (1 + .025 * np.abs(np.cos(u * flutes / 2)) * sstep(.0, .1, y))
        return c + np.stack([np.sin(u) * q * r[0], y, np.cos(u) * q * r[2]], -1) * s
    G = np.array([at(y, np.linspace(float(op(y)), 2 * math.pi - float(op(y)), cols)) for y in ys])
    mat = (col, kind)
    with f.hat(at=c):
        f.mesh(geo.outward(geo.grid(G), c), mat)
        m = geo.outward(geo.grid(c + (G - c) * .93), c); f.mesh((m[0], m[1][:, ::-1], m[2]), ('#2a2a2e', 'rubber'), ao=.5)
        edge = np.concatenate([G[6:, 0], G[-1, 1:-1], G[:6:-1, -1]])
        f.mesh(geo.tube(c + (edge - c) * .968, .0075, 5, closed=True), mat)
        # padding that fills the gap round the face
        f.mesh(geo.ball(c + [0, -.01, -.05], (.128 * k, .14 * k, .115 * k), 12, 8), ('#1a1a1c', 'rubber'), ao=.5)
        if mic: headset_mic(f, G[-3, 1] * [.85, 1, 1] + [0, 0, -.03])
    if visor:
        vb = f.bone('visor', 'hat', c); f.meta['visorRig'] = [1, -.95, 0, 0, .06]
        t, u = np.meshgrid(np.linspace(brow + .03, -.035, 8), np.linspace(-1, 1, 15), indexing='ij')
        V_ = at(t, u * (open_ + .15), .965)
        f.mesh(geo.outward(geo.grid(V_), c), (col, kind), vb, two=True)
        f.mesh(geo.tube(V_[-1], .005, 5), (col, kind), vb)
    f.meta['faceK'] = 1.25
    return c, r


def jumpsuit(f, col='#e4e2dc', under=BLACK, belt=BLACK, boots=None, gloves=None, depth=.16, kind='cloth'):
    """The crew's one-piece fatigues."""
    t = f.tex or f.cloth(.6)
    t.put(t.all, col, kind, grain=.04)
    shirt(t, col, kind, depth=depth, under=under, buttons=None, pockets=True, spread=.5)
    t.put(line(t.x, .0015) * t.fr * t.below(t.nk - depth) * t.above(t.hy - .1), '#8a8a8a', 'metal')
    for sg in (1, -1): t.pocket(sg * .11, t.hy - .04, .12, .13, t.bk, 0)
    t.seam(t.y - (t.sh_y - .03), t.bk)
    t.pocket(0, 0, .08, .1, t.arms * (t.x > 0) * (t.y > t.sh_y), .3, x=t.z - f.J[B['uaL'], 2], y=-(t.ax - f.J[B['uaL'], 0] - .13))
    t.put(t.band(t.hy + .1, .05), belt, 'leather', h=.004)
    t.put(rect(t.x, t.y, 0, t.hy + .1, .06, .055, .005) * t.fr, SILVER, 'metal', h=.004)
    shoes(t, boots or '#1a1a1a', .2)
    if gloves: t.put(t.hands, gloves, 'leather')
    f.neckline(under, .03, 0); f.turtle(under, .04, ribs=False)
    f.shirt_collar(col, .5, .035, .035, kind, .035, .022)
    return t


def armour(f, shell=('#121216', 'lacquer'), suit=WHITE, trim='#d8d8d8', k=1., cheap=False, neck=True):
    """The guards' glossy black shell over a pale undersuit."""
    t = f.tex or f.cloth(.4); sh = f.J[B['uaL']]; dark = '#16161a'
    t.put(t.all, suit, 'cloth', grain=.04)
    t.put(t.arms, dark, 'leather', gl=.6)
    t.put(t.hands, dark, 'leather', gl=.6)
    t.h = t.h + np.abs(np.sin(t.ax * 220)) * .0015 * t.arms
    for a in (.1, .17, .24): t.put(t.sleeve(a, a + .03) * (t.y > t.sh_y - .02), trim, 'cloth')
    # black panels down the outer thigh and round pads behind
    t.put(sstep(.03, .04, t.lx) * t.legs * t.below(t.hy - .02), dark, 'leather', gl=.6, h=.002)
    t.put(oval(t.ax, t.y, .09, t.hy - .03, .065, .075) * t.bk, dark, 'leather', gl=.6, h=.003)
    t.put(t.below(.5) * t.legs, dark, 'leather')
    for a in (.56, .6, .64): t.put(t.band(a, .018), dark, 'leather', h=.002)
    if neck: f.neckline(suit, .04, 0); f.turtle(suit, .05, ribs=False)
    y0 = t.hy + .1
    H = f.hull(f.hy - .1, f.nk, 20, 40, lim=.4)
    c, a, b = f.neckring(.02)
    cols = 28 if cheap else 40
    an = np.linspace(-math.pi, math.pi, cols + 1); sn, cs = np.sin(an), np.cos(an)
    def ring(y, hw, fr, bk, p=2.6, zc=H.cz):
        hd = np.where(cs > 0, fr, bk); r = 1 / ((np.abs(sn) / hw) ** p + (np.abs(cs) / hd) ** p) ** (1 / p)
        return np.stack([sn * r, np.full(len(sn), y), zc + cs * r], 1)
    def meas(y): return H(np.full(3, y), np.array([0, math.pi / 2, math.pi]))
    m0 = np.maximum(meas(sh[1] - .1), meas(sh[1] - .16))
    hw0 = sh[0] * 1.08
    G = [np.stack([sn * (a + .02), np.full(len(sn), f.nk - .005) - .02 * np.maximum(cs, 0), c[2] + cs * (b + .02)], 1)]
    top = ring(sh[1] + .045, hw0 * .95, m0[0] * .8 + .025, m0[2] * .85 + .025, 3.2)
    for u in (.35, .7): G.append(G[0] + (top - G[0]) * u + [0, .015, 0])
    G.append(top)
    for u in np.linspace(.08, 1, 9 if cheap else 12):
        y = sh[1] + .045 + (y0 + .13 - sh[1] - .045) * u; mm = meas(y)
        w = sstep(.35, 1, u)
        hw = hw0 * (1 - w) + (mm[1] + .025) * w
        fr = (m0[0] + .05 + .012 * math.sin(min(u * 2, 1) * 3.14)) * (1 - w) + (mm[0] + .03) * w
        bk = (m0[2] + .045) * (1 - w) + (mm[2] + .03) * w
        R_ = ring(y, max(hw, mm[1] + .02), max(fr, mm[0] + .02), max(bk, mm[2] + .02), 3.2 - .8 * w)
        # broad pectoral swell and a keel down the breastbone
        pec = np.exp(-(((np.abs(R_[:, 0]) - .09 * k) / .07) ** 2 + ((u - .35) / .2) ** 2)) * .016
        keel = np.exp(-(R_[:, 0] / .025) ** 2) * .012
        R_[:, 2] += (pec + keel) * np.maximum(cs, 0) ** 2
        G.append(R_)
    G = np.array(G); G[-1, :, 1] -= .04 * np.maximum(cs, 0) ** 4
    dw = f.drape_w(.4)
    def W(P):
        w = dw(P); q = sstep(.08, sh[0] + .02, np.abs(P[:, 0])) * sstep(sh[1] - .15, sh[1], P[:, 1]) * .5
        w = w * (1 - q)[:, None]; w[:, B['clavL']] += q * (P[:, 0] > 0); w[:, B['clavR']] += q * (P[:, 0] <= 0); return w
    m = geo.outward(geo.grid(G), (0, sh[1] - .15, H.cz))
    f.mesh(m, shell, W, two=True)
    f.keep &= ~((wsum(f.tW, TORSO) > .6) & (f.tP[:, 1] > y0 + .17) & (f.tP[:, 1] < f.nk - .03) & (np.abs(f.tP[:, 0]) < sh[0] - .05))
    S = Surf(m[0][m[1].ravel()])
    f.mesh(geo.tube(G[-1], .008, 5, closed=True), shell, W)
    # pale wedges let into the upper chest
    for sg in (1, -1):
        x0, yy = sg * .13 * k, sh[1] - .06
        f.patch(x0, yy, .06, .08, (trim, 'vinyl'), off=.004, nx=3, ny=3, surf=S, W=W, rim=False, shape=lambda u, v, sg=sg: (u * (v + 1) / 2 * .9 + sg * (1 - v) * .3, v))
    p, Rm = S.frame(0, sh[1] - .1, -1, -.012)
    f.mesh(geo.rbox(p, (.2 * k, .2, .07), .5, 2, Rm), shell, 'chest2')
    # ribbed belly plate
    def ribs(q):
        fr = (q.z > H.cz) & (q.ax < .12 * k) & (q.ax > .018)
        q.put(fr & (((q.y - y0 + q.ax * .15) / .034) % 1 < .5), dark, 'rubber', h=-.003)
        q.put(q.ax > .14 * k, dark, 'rubber')
    f.loft(y0 - .03, y0 + .17, fabric(suit, 'vinyl', .02, ribs), 'vinyl', pad=.022, rows=6, cols=28, hull=H, hang=.5, big=False)
    f.girdle(dark, y0 - .04, .05, SILVER, 'lacquer', .03, .07, True)
    for sd, sg in (('L', 1), ('R', -1)):
        o = f.J[B['ua' + sd]] + [sg * .015, .005, 0]; SW = mixw(**{'ua' + sd: .75, 'clav' + sd: .25})
        for i in range(2 if cheap else 3):
            r = (.1 - i * .01) * k
            f.mesh(geo.xf(geo.lathe([(r, -.035), (r * .95, .02), (r * .6, .065), (0, .078)], 14 if cheap else 20, n=6), o + [sg * (.02 + i * .05), 0, 0], rz(-sg * (55 + i * 12))), shell, SW, two=True)
    f.sleeve('fa', 'hand', .3, 1.02, shell, .012, lambda u: 1.15 + .15 * u, 5, 12 if cheap else 16)
    f.boot(dark, .46, 'lacquer', .014)
    for sd, sg in (('L', 1), ('R', -1)):
        kn = f.J[B['sh' + sd]]
        f.mesh(geo.ball(kn + [0, .0, .06 * k], (.06, .07, .045), 10, 6), shell, mixw(**{'sh' + sd: .7, 'th' + sd: .3}))
    return S


# ------------------------------------------------------------------ more fittings
def bare_body(body, head, **k):
    """A person whose skin shows wherever no cloth is painted."""
    f = person(body, head, **k); f.reskin(); f.match_skin(True); return f




def skin_on(t, m): t.put(m, t.f.skin * .93, 'skin', grain=.02, fold=.4)


def stand_collar(f, col, kind='cloth', h=.04, trim=None, open_=.12, pad=.01):
    reg = f.swatch(col, kind); c, a, b = f.collar(reg, h, pad, open_, .004, .015)
    if trim:
        u = np.linspace(open_, 2 * math.pi - open_, 33); fr = np.maximum(np.cos(u), 0)
        P = np.stack([np.sin(u) * (a + pad + .004), f.nk - .005 + h - .015 * fr ** 2, c[2] + np.cos(u) * (b + pad + .004) + h * .15], 1)
        f.mesh(geo.tube(P, .004, 5), (trim, 'metal'), f.neck_w(k=.4))


def cuffs(f, col, kind='cloth', L=.2, pad=.008, flare=1.08):
    f.sleeve('fa', 'hand', 1 - L, 1.0, (col, kind), pad, lambda u: flare, 3, 14)


def shawl(f, col, kind='cloth', depth=.3, w=.05, spread=.5, thick=.012):
    """Rolled lapels of a dressing gown or dinner jacket."""
    S = f.trunk(); c, a, b = f.neckring(.0)
    ys = np.linspace(f.nk - .01, f.nk - depth, 10)
    for sg in (1, -1):
        xs = sg * (.012 + (ys - (f.nk - depth)) * spread * .8)
        P = f.on_trunk(np.stack([xs, ys], 1), .006, 1, S)
        P = np.vstack([[sg * (a + .005), f.nk + .01, c[2] - b * .3], P])
        r = np.interp(np.linspace(0, 1, len(P)), [0, .2, .5, 1], [w * .5, w * .7, w * .6, w * .15])
        f.mesh(geo.tube(P, r, 8, thick / w * 1.6, (0, 0, 1), n=14), (col, kind), f.bw())


def tie_belt(f, col, y=None, kind='cloth', L=.3):
    y = f.hy + .14 if y is None else y
    G = f.girdle(col, y, .045, None, kind, .015)
    o = G[2, 3] + [0, 0, .012]
    f.mesh(geo.ball(o, (.03, .025, .02), 10, 6), (col, kind), 'hips')
    for d in (-.03, .04):
        f.mesh(geo.tube([o, o + [d, -L * .5, .03], o + [d * 1.5, -L, .05]], .02, 6, .3, (0, 0, 1), n=6), (col, kind), f.drape_w(.5), sway=lambda P: sstep(y, y - L, P[:, 1]) * .5)


def robe(f, col, kind='cloth', fn=None, trim=None, bot=.25, flare=.08, sleeves=1.5, dye=0, follow=.7, pad=.012):
    """A long loose garment: painted body, hanging skirt, full sleeves."""
    t = f.tex or f.cloth(.5)
    t.put(t.top, col, kind, dye=dye)
    if fn: fn(t, t.top)
    def deco(q):
        if trim: q.put(np.maximum(sstep(bot + .04, bot + .035, q.y), line(q.x, .02) * (q.z > 0)), trim, 'silk', h=.002)
        if fn: fn(q, 1.)
    f.inflate(.008, TORSO + ARMS)
    long_skirt(f, soft(col, kind, deco, dye=dye), kind, bot, flare, follow=follow, bell=.1, amp=.012, folds=10)
    if sleeves > 1:
        mat = f.swatch(col, kind, dye=dye) if dye else (col, kind)
        f.sleeve('fa', 'hand', .0, .95, mat, pad, lambda u: 1.05 + (sleeves - 1) * u ** 1.3, 6, 14, cap=(True, False), two=True)
        if trim: cuffs(f, trim, 'silk', .1, pad + .004, sleeves)
    return t


def gown_body(f, col, kind='silk', fn=None, bot=.04, flare=.2, bell=.5, neck=.0, dye=0, sleeves=0., tiers=0, follow=.5, **k):
    """A woman's dress: bodice painted on the skin, skirt below. neck drops the neckline below the shoulders."""
    t = f.tex or f.cloth(.4); sh = f.J[B['uaL']]
    if neck:
        edge = sh[1] - neck + .015 * np.exp(-((t.ax - .07) / .05) ** 2)
        m = t.trunk * sstep(.003, -.003, t.y - edge)
    else: m = t.torso.copy()
    if sleeves < 1: skin_on(t, t.sleeve(sleeves if sleeves else -1))
    if sleeves: m = np.clip(m + (t.arms if sleeves >= 1 else t.sleeve(-1, sleeves)), 0, 1)
    t.put(m, col, kind, dye=dye, grain=.03)
    if fn: fn(t, m)
    t.put(t.legs * t.above(bot + .1), col, kind, dye=dye)
    def deco(q):
        if fn: fn(q, 1.)
    return long_skirt(f, soft(col, kind, deco, dye=dye), kind, bot, flare, follow=follow, bell=bell, tiers=tiers, **k)


def straps(f, col, kind='silk', x=.09, y=None, w=.03):
    y = f.J[B['uaL'], 1] - .07 if y is None else y
    for sg in (1, -1): f.strap_over(sg * x, sg * x, y, w, (col, kind), .004, .004)


def necklace(f, col='#f0ece4', n=17, drop=.07, r=.007, kind='lacquer'):
    S = f.trunk(); c, a, b = f.neckring(0); ms = []
    t = np.linspace(-1, 1, n); P = f.on_trunk(np.stack([t * (a + .005), f.nk - .01 - drop * (1 - t ** 2)], 1), .006, 1, S)
    f.mesh(geo.merge([geo.ball(p, r, 6, 4) for p in P]), (col, kind), 'chest2')


def badge(t, x, y, r, bg, fg, txt=None, m=None):
    m = t.fr if m is None else m
    t.put(disc(t.x, t.y, x, y, r) * m, bg, 'cloth', h=.0015); t.put(line(np.hypot(t.x - x, t.y - y) - r * .88, r * .08) * m, fg, h=.001)
    if txt: t.text(txt, x, y, r * 1.4, r * .6, fg, m)


def label(t, txt, x, y, w, h, bg, fg, font='sans', m=None):
    m = t.fr if m is None else m
    t.put(rect(t.x, t.y, x, y, w, h, h * .2) * m, bg, 'cloth', h=.0015); t.text(txt, x, y, w * .88, h * .75, fg, m, font)


def piping(t, pts, col=GOLD, w=.004, m=None, mirror=True):
    m = t.fr if m is None else m
    t.put(line(seg_d(t.ax if mirror else t.x, t.y, pts), w) * m, col, 'metal' if col == GOLD else 'silk', h=.002)


def side_stripe(t, col, w=.012):
    t.put(line(t.z - t.f.J[B['shL'], 2], w) * (t.lx > .02) * t.legs, col, 'silk')


def hair_mass(f, col, build, curl=0., tris=1600, cell=.007, amp=.005, W='head', **k):
    """A sculpted head of hair. build(sc, c, R) adds to the cap over the skull."""
    f.hair = None; f.strip(); f.scalp(shade(col, .8))
    c, R = f.cranium(); e = f.e0
    sc = geo.Sculpt(); sc.ball(c + [0, .01, -.006], R + [.012, .014, .012], .02)
    build(sc, c, R)
    sc.ball(e + [0, -.05, .075], (.068 * f.fscale, .108, .1), .015, sub=True)
    return f.mane(sc, col, cell, tris, W, curl, amp=amp, **k)


def wavy(amp=.012, freq=90, spread=0.):
    """A warp for wigs: waves down the length."""
    def w(Q):
        g = sstep(-.02, -.1, Q[:, 1])
        return Q + np.stack([np.sign(Q[:, 0]) * (amp * np.sin(Q[:, 1] * freq) + spread * sstep(-.05, -.2, Q[:, 1])) * g, 0 * g, amp * np.cos(Q[:, 1] * freq * .9 + Q[:, 0] * 30) * g], 1)
    return w


def nurse_cap(f, col=WHITE, stripe='#c02030'):
    c, R = f.cranium(); o = c + [0, R[1] * .85, .03]
    with f.hat(-20, at=o):
        t, u = np.meshgrid(np.linspace(0, 1, 4), np.linspace(-1.2, 1.2, 15), indexing='ij')
        G = np.stack([np.sin(u) * (.08 + .015 * t), t * .06 * (1 - .3 * np.abs(u)), np.cos(u) * (.07 + .01 * t) - .05], -1) + o
        f.mesh(geo.outward(geo.grid(G), o - [0, 0, .05]), (col, 'cloth'), two=True)
        f.mesh(geo.tube(G[2] + [0, 0, .002], .004, 4), (stripe, 'cloth'))
        f.mesh(geo.ball(o + [0, .01, -.04], (.075, .035, .07), 12, 6), (col, 'cloth'))


def paper_hat(f, col=WHITE, stripe='#c02030'):
    b0, a, b = f.brimline(.06, .008)
    with f.hat(-8, 6, at=b0):
        f.mesh(geo.tube([b0 + [0, .03, -b], b0 + [0, .045, 0], b0 + [0, .03, b]], [.03, .06, .03], 8, .5, (1, 0, 0), n=8), (col, 'cloth'))
        f.mesh(revolve([(a * .95, 0), (a * .97, .045)], b0, .8, b / a, 20), (col, 'cloth'), two=True)
        f.mesh(revolve([(a * .975, .03), (a * .98, .04)], b0, .8, b / a, 20), (stripe, 'cloth'))


def surgical_cap(f, col):
    b0, a, b, H = skullcap(f, col, 'cloth', .035, .015, .012, .15)
    with f.hat(at=b0): f.mesh(revolve([(a * 1.03, -.005), (a * 1.06, .025)], b0, 1, b / a, 32), (shade(col, .9), 'cloth'))


def mask_down(f, col='#a8c8d0'):
    """A surgical mask pulled down under the chin."""
    c, a, b = f.neckring(.02)
    t, u = np.meshgrid(np.linspace(0, 1, 6), np.linspace(-1.3, 1.3, 13), indexing='ij')
    r = .015 + .02 * np.sin(t * 3.14)
    G = np.stack([np.sin(u) * (a + r), -.05 + t * .07, np.cos(u) * (b + r + .01)], -1) + c
    f.mesh(geo.outward(geo.grid(G), c), (col, 'cloth'), f.neck_w(), two=True)


def stethoscope(f, col='#202024'):
    c, a, b = f.neckring(.0); S = f.trunk()
    L = f.on_trunk([(.07, f.nk - .08), (.08, f.nk - .2), (.06, f.nk - .3)], .012, 1, S)
    Rr = f.on_trunk([(-.07, f.nk - .08), (-.08, f.nk - .18), (-.07, f.nk - .24)], .012, 1, S)
    back = ring_pts(c, a + .015, b + .015, 10, 0, 1.2, 2 * math.pi - 1.2)
    f.cord(spline(np.vstack([L[::-1], back, Rr]), 30), .006, (col, 'rubber'))
    f.mesh(geo.cyl(L[-1], L[-1] + [0, 0, .012], .022, .022, 14), (SILVER, 'gold'), f.rigid(L[-1]), sharp=40)
    f.mesh(geo.tube([Rr[-1], Rr[-1] + [.02, -.05, .005], Rr[-1] - [0, .05, 0]], .004, 4), (SILVER, 'metal'), f.rigid(Rr[-1]))


def braces(f, col='#3a2a20', w=.03, y=None):
    y = f.hy + .1 if y is None else y
    for sg in (1, -1): f.strap_over(sg * .09, sg * .05, y, w, (col, 'cloth'), .006, .004)


def sling_d(f, x, y, sg=1):
    sh = f.J[B['uaL']]; a = np.array([sg * sh[0] * .55, sh[1] + .06]); b = np.array([-sg * .17, f.hy + .1])
    d = norm(b - a); return (x - a[0]) * -d[1] + (y - a[1]) * d[0]


def sling(t, col='#151515', w=.035, sg=1, kind='leather'):
    """A strap or sash painted across the chest."""
    t.put(line(sling_d(t.f, t.x, t.y, sg), w / 2) * t.torso, col, kind, h=.004)


def vest_on(f, col, kind='cloth', depth=.2, gap=.0, hem=None, fn=None, pad=.01, dye=0):
    """A waistcoat or jerkin over the trunk."""
    hem = f.hy + .04 if hem is None else hem; sh = f.J[B['uaL']]; cz = f.J[0, 2]
    def d(P, W):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        o = gap + np.maximum(y - (f.nk - depth), 0) * .5
        fr = np.where(z > cz + .02, x - o if (gap or depth) else 1., 1.)
        hole = np.hypot((x - sh[0] - .03) / 1., (y - sh[1] + .06) / 1.3) - .09
        return np.minimum.reduce([y - hem + .0 * x, fr, hole])
    return f.shell(d, soft(col, kind, fn, .0015, dye=dye) if (fn or dye) else (col, kind), kind, pad, 12, TORSO + ('thL', 'thR'), sub=0, big=False)


def wide_hat(f, col, band=GOLD, brim=.13, H=.1, kind='velvet', droop=.03, tilt=-8, roll=8, plume=None, poms=None, flat=False):
    b0, a, b, H, G = brimmed(f, col, band, brim, H, kind, .1, 0, droop, tilt, roll, flat=flat, top=.8)
    with f.hat(tilt, roll, at=b0):
        if plume:
            o = b0 + [a, .04, .02]
            f.mesh(geo.tube([o, o + [.06, .07, -.02], o + [.12, .1, -.12], o + [.14, .07, -.24]], [.008, .04, .04, .008], 8, .35, (0, 1, 0), n=10), (plume, 'fur'))
        if poms:
            ring = G[-1][:-1:2]
            f.mesh(geo.merge([geo.ball(p - [0, .02, 0], .014, 6, 4) for p in ring]), (poms, 'fur'))
    return b0


def chaperon(f, col, band=GOLD):
    """A medieval rolled hat with a tail of cloth."""
    c, R = f.cranium(); b0, a, b = f.brimline(.045, .012); f.tuck(b0[1] + .01)
    with f.hat(-8, 8, at=b0):
        f.mesh(geo.tube(ring_pts(b0, a + .01, b + .01, 28, .015), .028, 8, closed=True, shape=lambda t, A: 1 + .12 * np.sin(t * 60 + A)), (band, 'silk'))
        H = c[1] + R[1] - b0[1] + .05
        f.mesh(revolve([(a, .02), (a * 1.25, H * .7), (a * 1.1, H), (0, H * .9)], b0, 1, b / a, 28, lambda A, Rr, Y, t: (Rr * (1 + .08 * np.sin(A * 7) * t), Y + .02 * np.sin(A) * t), k=8), (col, 'velvet'))
        f.mesh(geo.tube([b0 + [a * .8, .02, -b * .5], b0 + [a * .95, -.1, -b * .7], b0 + [a, -.22, -b * .75]], [.03, .04, .03], 6, .3, (1, 0, -.5), n=8), (col, 'velvet'))


def circlet(f, col=GOLD, jewel='#b01020', h=.012):
    b0, a, b = f.brimline(.055, .006)
    with f.hat(-8, at=b0):
        f.mesh(revolve([(a, 0), (a * 1.01, h)], b0, 1, b / a, 32), (col, 'gold'), two=True)
        f.mesh(geo.ball(b0 + [0, h / 2, b + .004], (.008, .01, .006), 8, 6), (jewel, 'glass'))


def stole(col, trim=GOLD, x=.08, w=.035):
    """Two bands down the front of a robe, for robe(fn=...)."""
    def fn(q, m):
        fr = (q.z > .02) * (q.ax < .2) * m; d = np.abs(q.ax - x)
        q.put(sstep(w, w - .003, d) * fr, col, 'velvet', h=.003); q.put(line(d - w + .006, .004) * fr, trim, 'metal', h=.002)
    return fn


def both_fn(*fns):
    return lambda q, m: [fn(q, m) for fn in fns]


def flower(f, at, col='#d02030', r=.02, W='chest2'):
    f.mesh(geo.ball(at, (r, r, r * .6), 10, 6, mod=lambda G, D: G * (1 + .2 * np.cos(np.arctan2(D[..., 1], D[..., 0]) * 5))[..., None]), (col, 'velvet'), W)
    f.mesh(geo.ball(V(at) + [r * .8, -r * .8, -.005], (r * .8, r * .4, r * .2), 6, 4), ('#2a5a2a', 'cloth'), W)


def tux(f, col='#141416', shirt_='#f0eee8', tie=BLACK, lapel='#0c0c0e', depth=.3, k=1.1):
    t = f.tex or f.cloth(.5)
    trousers(t, col); shoes(t, '#0c0c0c', .12, 'lacquer'); side_stripe(t, lapel)
    formal(t, col, shirt_, depth, lapel=lapel)
    t.put(stripes(t.x, .012, .3) * vee(t, depth, .38) * t.torso, '#d8d6d0', h=.001)
    f.neckline(shirt_, -.01, .02)
    f.shirt_collar(shirt_, .2, .03, .02, 'cloth', .015, .01)
    f.bowtie(tie, k)
    return t


def quiff(f, col, h=.05, back=.0):
    """A swept-up wave of hair over the brow."""
    c, R = f.cranium(); sc = geo.Sculpt()
    sc.ball(c + [0, .012, -.008], R + [.008, .012, .008], .02)
    sc.ball(c + [.01, R[1] * .85 + h * .3, R[2] * .45], (.07, h, .07), .03, rot=rx(-20))
    sc.ball(c + [0, R[1] * .9 + h * .1, -R[2] * .2], (.07, h * .8, .08 + back), .03)
    e = f.e0
    sc.fn(lambda p: p[..., 1] - (e[1] + hairline(p - e, f.fscale) + .004), c - 1, c + 1, .01, sub=True)
    f.mane(sc, col, .006, 1400, flow=(0, 0, 1), amp=.003, streak=.6)


def uv(q):
    """Pattern coordinates on either the body or a made garment."""
    return (q.pu, q.pv) if hasattr(q, 'pu') else (girth(q), q.y)


def figured(col, col2, pat=brocade, s=.08, amt=.6, kind='silk', hem=None):
    def fn(q, m):
        u, v = uv(q); p = pat(u, v, s) * amt
        q.put(p * m, col2, kind, h=.0012)
        if hem and not hasattr(q, 'pu'): q.put(q.y < hem[0], hem[1], 'silk', h=.002)
    return fn
