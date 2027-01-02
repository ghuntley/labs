# The leads' other costumes and their stunt doubles.
import math
import numpy as np
from scipy import ndimage
import geo
from wardrobe import *
from leads import *

RES = .75


def starr_(head='Male_Adult_06'):
    f = Person('Business_Male_06', head); starr_head(f); f.meta['style'] = 'starr'; return f


def keep_hair(f):
    """Leave the hair whole under a helmet that comes off."""
    f.tuck = lambda y: None


# ------------------------------------------------------------------ Lone Starr
@role('starr_guard', RES, q=78)
def starr_guard():
    f = starr_(); keep_hair(f)
    armour(f); bubble(f, '#0e0e12', mic=False, k=1.05)
    return f


@role('starr_prince', RES, q=78)
def starr_prince():
    f = starr_(); f.set_face(smile=.2)
    ivory = '#ece6d6'; t = f.cloth(.5)
    b = brocade(t.pu, t.pv, .08)
    t.put(t.top, mixc(ivory, '#d8ccb0', b * .6), 'silk', h=b * .001, grain=.03)
    trousers(t, ivory, 'silk'); side_stripe(t, GOLD, .008)
    shoes(t, '#e4dcc8', .3)
    v = vee(t, .12, .4) * t.torso
    t.put(v, f.skin * .92, 'skin', grain=.02, fold=.3)
    t.put(line(vee_d(t, .12, .4), .006) * t.fr * t.above(t.nk - .12), GOLD, 'metal', h=.002)
    piping(t, [(0, t.hy), (0, t.nk - .12)], GOLD, .005, mirror=False)
    frogs(t, GOLD, t.hy + .18, t.nk - .16, 4, .06)
    # embroidered shoulders
    emb = scroll(t.pu, t.pv, .07) * np.clip(t.above(t.sh_y - .08) * t.torso * (t.ax > .08) + t.sleeve(-1, .3), 0, 1)
    t.put(emb * .9, GOLD, 'metal', h=.002)
    f.neckline(ivory, -.03, .12)
    medallion(f, .1)
    f.gown(regal(ivory, '#d0b878', .08, 'silk', .5, lambda q: q.put(np.maximum(q.y < f.hy - .07, line(q.x, .01) * (q.z > 0)), GOLD, 'metal')), 'silk',
           f.hy + .12, f.hy - .1, .05, .3, 12, .006, rows=6, cols=44, follow=.7, sway=.2)
    f.girdle('#d8ccb0', f.hy + .12, .04, GOLD, 'silk', .012, .06)
    cuffs(f, GOLD, 'gold', .12, .006, 1.05)
    f.epaulet(GOLD, True, .06)
    stand_collar(f, ivory, 'silk', .045, GOLD, .5)
    return f


@role('starr_stunt', .5, lean=1)
def starr_stunt():
    f = person('Gardener_Male_01', 'Male_Adult_03', morph=dict(nose=.8, bulb=.6, chin=.8, jaw=.8, ears=.8, jowl=.6), face=dict(age=.6, ruddy=.6),
               build=dict(chest=1.1, waist=1.15, belly=.05, limbs=1.1), style='stunt')
    f.wig('short02', '#8a6440', vol=1.6, hang=False); f.tache('#8a6440', .034, .012, .007, .006)
    armour(f, cheap=True)
    f.prop = dict(head=1.08)
    return f


# ------------------------------------------------------------------ Barf
@role('barf_guard', RES, q=78)
def barf_guard():
    f = barf_body(); barf_head(f, covered=True)
    armour(f, k=1.2, neck=False)
    f.fpaint(sstep(-.17, -.19, f.fxyz()[1]), WHITE, 1, .3, True, 'cloth')
    f.turtle(WHITE, .04, ribs=False, pad=.015)
    bubble(f, '#0e0e12', mic=False, k=1.15, open_=.65)
    barf_tail(f)
    return f


@role('barf_tux', RES, q=78)
def barf_tux():
    """His coveralls again, in evening black with gold piping."""
    f = barf_body(); barf_head(f)
    col = '#1c1c22'; t = f.cloth(.6); sh = f.J[B['uaL']]
    t.put(t.all, col, 'silk', grain=.05)
    shoes(t, '#0c0c0c', .14, 'lacquer')
    t.put(line(t.x, .005) * t.fr * t.above(f.hy - .1), GOLD, 'metal', h=.002)
    t.put(t.band(f.hy + .16, .06), '#101014', 'silk', h=.002)
    for d in (-.03, .03): t.put(line(t.y - (f.hy + .16 + d), .004) * t.trunk, GOLD, 'metal')
    for sg in (1, -1):
        for cx, cy, w, h, m in ((sg * .13, sh[1] - .17, .13, .14, t.fr), (sg * .13, f.hy - .05, .14, .16, t.bk)):
            t.pocket(cx, cy, w, h, m, .3, btn=GOLD); t.put(line(srect(t.x, t.y, cx, cy, w, h, .008), .004) * m, GOLD, 'metal')
    side_stripe(t, GOLD, .006)
    nametag(t, 'Barf', .13, sh[1] - .065)
    t.put(vee(t, .1, .6), '#e8e4dc', 'cloth')
    f.shirt_collar(col, .45, .03, .035, 'silk', .025, .012)
    f.fpaint(sstep(-.17, -.19, f.fxyz()[1]), '#e8e4dc', 1, .3, True, 'cloth')
    f.bowtie('#101014', 1.3)
    cuffs(f, GOLD, 'gold', .06, .006)
    barf_tail(f)
    return f


@role('barf_stunt', .5, lean=1)
def barf_stunt():
    f = barf_body('Male_Adult_16'); f.meta['style'] = 'stunt'
    f.morph(fat=1.2, jowl=.8, double=.8, cheek=.8, nose=.6, bulb=.6)
    f.face(ruddy=.6)
    x, y, z = f.fxyz()
    f.fpaint(oval(x, y, .035, .006, .03, .034, .1) * (z > -.03), '#f4f0e8', .9, .3, True)   # greasepaint patch
    wig = '#c8a060'
    def mop(sc, c, R):
        sc.ball(c + [0, R[1] * .9, .02], (.09, .06, .09), .03)
        for sg in (1, -1): sc.ball(c + [sg * R[0], -.02, -.01], (.03, .06, .06), .02)
        sc.ball(c + [0, -.04, -.07], (.09, .08, .05), .03)
    hair_mass(f, wig, mop, curl=1., tris=1400, amp=.01)
    c, R = f.cranium()
    # felt ears on a headband, one flopped over
    f.ear(c + V(.05, .1, 0), c + V(.1, .2, .02), .045, (wig, 'cloth'), '#e0a0a0', bend=(.03, -.03, .03), flat=.3, fur=0, kind='cloth')
    n = f.onface(0, f.rel('MNose')[1] - .008)
    f.mesh(geo.ball(n + [0, 0, -.004], (.018, .014, .012), 10, 6), ('#151515', 'rubber'), 'head')
    armour(f, k=1.2, cheap=True)
    barf_tail(f)
    return f


# ------------------------------------------------------------------ Vespa
@role('vespa_jacket', RES, q=78)
def vespa_jacket():
    f = vespa_body(); vespa_head(f); bridal(f, sleeves=False)
    t = f.tex; t.put(t.arms, JACKET, 'leather')
    hem = f.hy + .08; sh = f.J[B['uaL']]
    def deco(q):
        fr = (q.z > .03) & (q.ax < sh[0])
        q.seam(q.y - (sh[1] - .06) + q.ax * .1, q.ax < sh[0] + .02)
        q.seam(q.ax - (sh[0] + .02), 1.)
        for sg in (1, -1): q.pocket(sg * .1, sh[1] - .13, .08, .09, fr, .3, btn='#8a7040')
        q.put(q.y < hem + .045, shade(JACKET, .7), 'cloth', h=.001 * np.sin(q.x * 900 + q.z * 900))
    f.jacket(leather(JACKET, .35, 3, deco), 'leather', hem, .04, .12, .02, .99, .025, .02, sub=0)
    f.sleeve('fa', 'hand', .86, 1.0, (shade(JACKET, .7), 'cord'), pad=.02, rows=4)
    f.shirt_collar(JACKET, .55, .035, .05, 'leather', .03, .015)
    f.meta['style'] = 'vespa'
    return f


@role('vespa_night', RES, q=78)
def vespa_night():
    f = vespa_body(); vespa_head(f)
    f.tease(.006, .004, 1.15, .004)
    col, lc_ = '#efe6d8', '#d8c8b0'; t = f.tex; sh = f.J[B['uaL']]
    def fn(q, m):
        u, v = uv(q); l = lace(u, v, .06)
        q.put(l * m * .7, lc_, 'silk', h=.0012)
        q.put((l > .85) * m * .5, '#fff8f0', 'sparkle')
    G = gown_body(f, col, 'silk', fn, .08, .1, .1, .06, follow=.8, amp=.012, folds=12, cols=56)
    t.put(line(t.ax - .09, .012) * t.torso * t.above(t.sh_y - .08), col, 'silk')
    t.put(t.feet, col, 'silk')
    edge = sh[1] - .06 + .015 * np.exp(-((t.ax - .07) / .05) ** 2)
    t.put(line(t.y - edge + .012, .012) * t.trunk, '#f8f2e8', 'silk', h=.002)
    ring = G[-1]; f.frill(ring, norm((ring - [0, 0, f.cz]) * [1, 0, 1]) * .5, .06, ('#f6f0e6', 'silk'), W=f.drape_w(.8), waves=16, amp=.01, rows=3, sway=.4)
    f.girdle('#e0c8c0', f.hy + .15, .02, None, 'silk', .01)
    f.meta['style'] = 'vespa'
    return f


@role('vespa_stunt', .5, lean=1)
def vespa_stunt():
    """A lanky, moustached fellow in a wig and a wedding dress."""
    f = bare_body('Sports_Male_01', 'Male_Adult_13', morph=dict(long=.8, gaunt=.8, chin=.6, hook=.6, nose=.5), build=dict(chest=.95, waist=.9, limbs=.9), style='stunt')
    f.makeup('#c02040', .9, .8, '#4a60c0', .8)
    f.stubble('#2a201a', .5); f.tache('#2a201a', .036, .013, .008, .012)
    f.wig('long01', '#5a3420', vol=1.4, length=.6, warp=wavy(.012, 80, .02), sway=.4)
    col = '#f1ece2'; t = f.tex
    fn = lambda q, m: q.put(lace(*uv(q), .06) * m * .7, '#d9d0c0', 'silk', h=.001)
    gown_body(f, col, 'silk', fn, .1, .16, .4, .07, follow=.6, cols=48)
    t.put(line(t.ax - .1, .015) * t.torso * t.above(t.sh_y - .09), col, 'silk')
    shoes(t, col, .1, 'silk')
    puff_sleeves(f, (col, 'silk'), .07, .06)
    f.girdle('#d9d0c0', f.hy + .15, .03, None, 'silk', .01)
    return f


# ------------------------------------------------------------------ Dot
@role('dot_stunt', .5, lean=1)
def dot_stunt():
    """A stagehand in a gold-painted suit that does not quite fit."""
    f = Person('Gardener_Male_01', 'Male_Adult_09')
    f.keep &= wsum(f.tW, HANDS) > .5
    gold = '#b89048'
    t = f.cloth(.2); t.put(1., gold, 'vinyl', grain=.03, fold=.3); f.glove = 'vinyl'
    f.morph(noears=1., nose=.6, chin=.6, jaw=.6)
    f.gild(gold, 'vinyl', .8, 1)
    T = f.hP.reshape(-1, 3, 3).mean(1); f.hkeep &= T[:, 1] > f.e0[1] - .13
    x, y, z = f.fxyz(); my = f.rel('mouth')[1] / f.fscale
    f.fpaint(oval(x, y, 0, my, .026, .01, .3) * (z > 0), '#a03030', .8, .3)
    f.stubble('#3a2a14', .6)
    for sg in (1, -1):
        c = f.eye * [sg, 1, 1] + [0, .002, .012]
        f.mesh(geo.torus(c + [0, 0, .006], .02, .005, 16, 5, rx(90)), (gold, 'vinyl'))
        f.mesh(geo.ball(c + [0, 0, .006], (.012, .012, .004), 10, 6), ('#ffd890', 'lamp'), noocc=True)
    def bob(sc, c, R):
        for sg in (1, -1): sc.ball(c + [sg * .095, -.04, -.015], (.06, .075, .08), .03)
        sc.ball(c + [0, -.05, -.07], (.11, .08, .065), .03)
        sc.ball(c + [.03, .1, .05], (.08, .04, .05), .03, rot=rz(-15))
        sc.cut(lambda p: (f.e0[1] - .11) - p[..., 1], .01)
    hair_mass(f, '#a8844a', bob, tris=1400, kind='metal', amp=.006)
    dot_body(f, gold, '#6a5030', '#c0c0b8', 'vinyl', stunt=True)
    f.meta.update(style='stunt', lamp=[1, .7, .32, .8], lampTalk=1)
    return f


# ------------------------------------------------------------------ the desert
KHAKI = '#a8946c'


def safari(f, col=KHAKI):
    t = f.cloth(.6); sh = t.sh_y
    shirt(t, col, sleeve=.4, depth=.12, under='#2a2420', buttons='#4a3c28', pockets=True)
    for sg in (1, -1): t.pocket(sg * .11, f.hy + .02, .12, .12, t.fr, .3, btn='#4a3c28')
    t.put(t.sleeve(.33, .41), shade(col, .9), 'cloth', h=.004)
    trousers(t, shade(col, .95)); t.grime(.15, '#c8b088')
    t.put(line(t.z - f.J[B['uaL'], 2], .02) * t.torso * t.above(sh + .02) * (t.ax > .08), shade(col, .85), 'cloth', h=.003)
    shoes(t, '#5a4028', .3)
    f.inflate(.01, TORSO + LEGS)
    f.neckline('#2a2420', .02, 0)
    f.shirt_collar(col, .45, .035, .04, 'cloth', .03, .012)
    f.gown(soft(col, 'cloth', lambda q: [q.pocket(sg * .11, f.hy, .12, .1, q.z > 0, .3) for sg in (1, -1)]), 'cloth', f.hy + .12, f.hy - .14, .03, 0, 10, .005,
           rows=6, cols=40, follow=.7, sway=.2, gap=.02, open_=.05)
    f.girdle('#d8ccb0', f.hy + .12, .05, '#3a3a3a', 'cloth', .015, .06)
    f.boot('#5a4028', .3, 'leather', .012)
    return t


def pith_helm(f, col='#cbbd9c', k=1.):
    """An enormous sun helmet with a little window for the face."""
    e = f.e0; c0, _ = f.cranium(); c = V(0, e[1] + .0, c0[2])
    A, H, D = .19 * k, .22 * k, .19 * k; drop = c[1] - (f.nk - .02)
    mat, seam = (col, 'cloth'), (shade(col, .85), 'cloth')
    hb = f.bone('hat', 'head', c)
    top, bot, ow = .055, -.13, .52
    def prof(y):
        y = np.asarray(y, float); u = np.clip(y / H, 0, 1); d = np.clip(-y / drop, 0, 1)
        return np.where(y > 0, (1 - u ** 2.2) ** (1 / 2.2), 1 + .08 * d + .38 * sstep(.65, 1, d) ** 1.3)
    def S(an, y, o=0.):
        an, y = np.broadcast_arrays(an, y); r = prof(y)
        return c + np.stack([np.sin(an) * (A * r + o), y, np.cos(an) * (D * r + o)], -1)
    op = lambda y: ow * sstep(top + .012, top - .005, y) * sstep(bot - .012, bot + .005, y)
    ys = np.concatenate([H * np.cos(np.linspace(0, math.pi / 2, 12))[:-3], [top + .015, top + .005, top - .005], np.linspace(top - .03, bot + .03, 5), [bot + .005, bot - .005, bot - .015], np.linspace(bot - .03, -drop, 6)])
    ys = np.sort(ys)[::-1]
    G = np.array([S(np.linspace(float(op(y)), 2 * math.pi - float(op(y)), 48), y) for y in ys])
    with f.on(hb):
        f.mesh(geo.outward(geo.grid(G), c), mat, hb)
        mi = geo.outward(geo.grid(G + (c - G) * [.05, .03, .05]), c); f.mesh((mi[0], mi[1][:, ::-1], mi[2]), (shade(col, .6), 'cloth'), hb, ao=.5)
        f.mesh(geo.tube(G[-1], .01, 6, closed=True), seam, hb)
        i = np.nonzero([op(y) > .01 for y in ys])[0]
        f.mesh(geo.tube(np.concatenate([G[i, 0], G[i[::-1], -1]]), .008, 6, closed=True), seam, hb)
        for a in np.linspace(0, 2 * math.pi, 9)[1:-1]:
            f.mesh(geo.tube(S(np.full(16, a), np.concatenate([H * np.cos(np.linspace(.1, 1.57, 8)), np.linspace(-.02, -drop, 8)]), .002), .004, 4), seam, hb)
        f.mesh(geo.tube(S(np.zeros(8), H * np.cos(np.linspace(.1, 1.3, 8)), .002), .004, 4), seam, hb)
        f.mesh(geo.ball(c + [0, H, 0], (.025, .014, .025), 10, 6), seam, hb)
        for sg in (1, -1):
            for a in (1.4, 1.7):
                p = S(sg * a, .09); n = norm(p - c); f.mesh(geo.cyl(p - n * .005, p + n * .005, .013, .013, 10), ('#4a3e2c', 'rubber'), hb)
        f.mesh(geo.ball(c + [0, -.06, -.06], (.15, .17, .12), 12, 8), ('#1a1612', 'rubber'), hb, ao=.4)
    f.sock['top'] = ['head', *(c + [0, H + .1, 0])]; f.sock['head'] = ['head', *(c + [0, H, 0])]
    f.meta['faceK'] = 1.6


@role('helmet_desert', RES, q=78)
def helmet_desert():
    f = Person('Male_Adult_14', 'Male_Adult_07'); helmet_head(f)
    f.build(chest=1.05, waist=1.1, belly=.03, limbs=1.08)
    safari(f)
    t = f.tex; t.put(line(t.ax - .07, .01) * t.torso * t.above(f.hy + .14), '#2a2420', 'leather', h=.003)
    pith_helm(f)
    f.prop = dict(legs=.86, torso=.95, arms=.95)
    f.meta.update(style='helmet', glow=0x40ff60, hover=.1)
    return f


def goggles(f, at, r=.022, strap='#3a2a1c', lens='#3a4a50'):
    c, a, b = at
    with f.hat(-10, at=c):
        f.mesh(geo.tube(ring_pts(c, a * 1.06, b * 1.06, 28, .045), .007, 5, closed=True), (strap, 'leather'))
        for sg in (1, -1):
            o = c + [sg * .035, .048, b * 1.08 + .01]; n = norm(V(sg * .3, .3, 1))
            f.mesh(geo.cyl(o - n * .01, o + n * .012, r, r, 14, .003), ('#8a7a50', 'metal'), sharp=40)
            f.mesh(geo.cyl(o + n * .012, o + n * .014, r * .8, r * .8, 14), (lens, 'glass'))


@role('sandurz_desert', RES, q=78)
def sandurz_desert():
    """Regulation grey, with goggles, a dust scarf and sand to the knees."""
    f = Person('Male_Adult_14', 'Business_Male_03'); sandurz_head(f)
    f.build(chest=1.0, waist=.95)
    dust = lambda q: q.tint(sstep(f.hy + .1, f.hy - .2, q.y + q.n(10, 2) * .08) * .45, '#b8a078')
    officer_suit(f, deco=dust)
    f.tex.tint(sstep(.9, .3, f.tex.y) * .4 * f.tex.legs, '#b8a078')
    f.peaked_cap('#2c2c30', '#18181a', piping='#8a8c94')
    goggles(f, f.brimline(.035))
    c, a, b = f.neckring(.0)
    f.mesh(geo.tube(ring_pts(c, a + .03, b + .03, 24, -.005), .025, 8, .8, closed=True, shape=lambda t, A: 1 + .1 * np.sin(t * 40)), ('#b8a47c', 'cloth'), 'chest2')
    o = c + [.05, -.02, b + .045]
    f.mesh(geo.ball(o, (.03, .025, .02), 10, 6), ('#b8a47c', 'cloth'), 'chest2')
    f.mesh(geo.tube([o, o + [.02, -.08, .06], o + [.04, -.16, .08]], [.02, .028, .03], 6, .3, (0, 0, 1), n=6), ('#b8a47c', 'cloth'), 'chest2', sway=lambda P: sstep(o[1], o[1] - .16, P[:, 1]) * .5)
    f.meta['style'] = 'sandurz'
    return f


# ------------------------------------------------------------------ Skroob
def skroob_(body='Business_Male_01'):
    f = Person(body, 'Male_Adult_20'); skroob_head(f)
    f.build(waist=1.08, belly=.03)
    f.prop = dict(head=1.1, legs=.93); f.meta['style'] = 'skroob'
    return f


@role('skroob_robe', RES, q=78)
def skroob_robe():
    f = skroob_(MAN)
    col, trim = '#2c4a8a', '#e8e8f0'
    fig = figured(col, '#4a6ab0', brocade, .1, .7, 'silk')
    t = robe(f, col, 'silk', fig, trim, .3, .08, 1.5)
    t.put(vee(t, .25, .4) * t.torso, '#8aa0d0', 'silk')
    t.put(stripes(t.x, .02, .3) * vee(t, .25, .4) * t.torso, '#e8e8f0')
    trousers(t, '#8aa0d0'); t.put(stripes(t.pu, .02, .3) * t.legs, '#e8e8f0')
    shoes(t, '#1c2a50', .1, 'velvet')
    label(t, 'S', .11, t.sh_y - .12, .05, .05, col, GOLD, 'serif')
    shawl(f, trim, 'silk', .28, .05, .45)
    tie_belt(f, trim)
    return f


@role('skroob_cap', RES, q=78)
def skroob_cap():
    """Dressed for command: the presidential tunic and an overdone cap."""
    f = skroob_(MAN); keep_hair(f)
    officer_suit(f, '#3c4250', '#15161c', ribbons=True, trim=GOLD, studs=3, wide=1.05)
    f.peaked_cap('#2a2e3a', '#141418', badge=GOLD, piping=GOLD, tall=.08, wide=1.55)
    c, a, b = f.brimline(.035)
    with f.hat(-10, at=c):
        u = np.linspace(-1.1, 1.1, 15); t = .8; ext = .06 * np.cos(u / 1.25 * 1.5) ** .7 * t
        f.mesh(geo.tube(np.stack([np.sin(u) * (a + ext * .5), .002 - .028 * t * np.cos(u / 1.3) + .004 * np.sin(t * 3), np.cos(u) * (b + ext)], 1) + c, .005, 5), (GOLD, 'gold'))
    return f


# ------------------------------------------------------------------ Roland
@role('roland_robe', RES, q=78)
def roland_robe():
    f = Person('Business_Male_07', 'Male_Adult_14')
    f.build(chest=1.08, waist=1.15, belly=.06, limbs=1.1)
    roland_head(f, crown=False)
    col, trim = '#5a1e3a', '#c8a050'
    fig = figured(col, '#8a3a5a', brocade, .1, .7, 'velvet')
    t = robe(f, col, 'velvet', fig, trim, .12, .1, 1.6)
    t.put(vee(t, .2, .45) * t.torso, '#ece4d4', 'silk')
    shoes(t, '#3a1424', .1, 'velvet')
    f.neckline('#ece4d4', -.01, .05)
    shawl(f, '#e8e0d0', 'fur', .26, .06, .5, .016)
    tie_belt(f, trim, kind='silk')
    f.meta['style'] = 'roland'
    return f
