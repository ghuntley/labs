# The supporting cast.
import math
import numpy as np
from scipy import ndimage
import geo
from wardrobe import *
from leads import officer_suit, suit, leather, nametag, regal, gingham_shirt

FAT = dict(chest=1.12, waist=1.3, hips=1.15, depth=1.25, belly=.1, limbs=1.2)


def heavy(f, k=1.1):
    f.prop = {**(f.prop or {}), 'width': k, 'depth': 1 + (k - 1) * .8, 'thick': 1 + (k - 1) * .8}; f.meta['wideK'] = k; return f


# ------------------------------------------------------------------ Spaceball ranks
def crewman_(head, **k):
    f = person(MAN, head, style='trooper', **k); jumpsuit(f); return f


@role('crew', .5, lod=.25, lean=1)
def crew():
    f = crewman_('Male_Adult_08', morph=dict(jaw=.4, nose=.3)); bubble(f); return f


@role('crew2', .5, lod=.25, lean=1)
def crew2():
    f = crewman_('Male_Adult_10', morph=dict(chin=-.3, cheek=.4)); bubble(f); return f


@role('rico', .625)
def rico():
    f = crewman_('Business_Male_02', face=dict(ruddy=.4), morph=dict(nose=.6, chin=.4, cheek=.6, wide=.4, brow=.4))
    f.meta['style'] = 'eager'; bubble(f); return f


@role('radar', .625)
def radar():
    f = crewman_('Male_Adult_12', morph=dict(long=.4, cheek=.3, chin=.3, gaunt=.3))
    f.tache('#151210', .03, .01, .005, .008); f.goatee('#151210', .02, .04, .006)
    bubble(f); f.meta['style'] = 'eager'; return f


@role('gunner', .625)
def gunner():
    f = crewman_('Male_Adult_11', morph=dict(nose=.5, chin=-.5, cheek=.5, ears=.6))
    cross_eyes(f); f.set_face(wide=.5)
    bubble(f, visor=True); return f


@role('corporal')
def corporal():
    f = crewman_('Male_Adult_02', morph=dict(wide=.4, jaw=.3))
    t = f.tex
    for i in range(2): t.put(line(t.ax - (f.J[B['uaL'], 0] + .2 + i * .025) + np.abs(t.z - f.J[B['uaL'], 2]) * .6, .006) * t.arms * (t.y > t.sh_y), '#202024')
    bubble(f); return f


def officer(head, cap=True, **k):
    o = {n: k.pop(n) for n in ('tunic', 'ribbons', 'trim', 'studs', 'wide', 'deco', 'under', 'hem') if n in k}
    f = person(MAN, head, style='officer', **k); officer_suit(f, **{'ribbons': False, 'studs': 2, **o})
    if cap: f.peaked_cap('#2c2c30', '#18181a', piping='#8a8c94')
    return f


@role('officer')
def officer_(): return officer('Male_Adult_01', hair='#4a3424', morph=dict(jaw=.5, nose=.3))


@role('major', .625)
def major():
    f = officer('Male_Adult_07', hair='#1c1612', morph=dict(nose=.6, chin=.6, jaw=.4, brow=.4), ribbons=True, studs=3)
    cross_eyes(f); f.set_face(wide=.5); return f


@role('captain', .625)
def captain():
    f = officer('Business_Male_06', hair='#2a201a', morph=dict(long=.6, face=.4, chin=.3, gaunt=.4, hook=.5), studs=3)
    f.set_face(smirk=.3); return f


def guard(head, body=MAN, cheap=True, k=1., **kw):
    f = person(body, head, style='trooper', **kw)
    armour(f, k=k, cheap=cheap); bubble(f, '#0e0e12', mic=False, k=1.05 * (1 + (k - 1) * .5)); return f


@role('trooper', .5, lod=.25, lean=1)
def trooper(): return guard('Male_Adult_01', morph=dict(jaw=.5, nose=.4))


@role('trooper3', .5, lod=.25, lean=1)
def trooper3(): return guard('Male_Adult_09', morph=dict(jaw=.3, chin=.3))


@role('trooper2', .5, lod=.25)
def trooper2():
    f = guard('Male_Adult_12', 'Gardener_Male_01', k=1.2, morph=dict(jowl=.7, cheek=.5, double=.5, fat=.5), build=FAT)
    f.meta['style'] = 'heavy'; return heavy(f)


@role('trooper_desert', .5, lod=.25, lean=1)
def trooper_desert():
    # the combing detail keeps its black armour; a neck cloth and sand on the boots
    f = person(MAN, 'Male_Adult_16', style='trooper', morph=dict(nose=.4, chin=-.2))
    armour(f, suit='#d8d0c0', trim='#c8bca4', cheap=True)
    f.tex.tint(sstep(.8, .3, f.tex.y) * .35 * f.tex.legs, '#a08a68')
    c, r = bubble(f, '#141416', mic=False, k=1.05)
    with f.hat(at=c):
        t, u = np.meshgrid(np.linspace(0, 1, 5), np.linspace(1.3, 2 * math.pi - 1.3, 17), indexing='ij')
        R = .8 + .35 * t + .05 * np.sin(u * 9) * t
        G = np.stack([np.sin(u) * r[0] * R, -.09 - t * .16, np.cos(u) * r[2] * R - .02], -1) + c
        f.mesh(geo.outward(geo.grid(G), c), ('#b8a888', 'cloth'), two=True)
    return f


def undies(head, boxer, stripe, build=None, morph=None):
    f = bare_body('Sports_Male_01', head, style='trooper', build=build, morph=morph); t = f.tex
    # a ribbed vest
    cz = f.J[0, 2]
    def d(P, W):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        scoop = np.where(z > cz, t.nk - .15, t.nk - .07)
        neck = np.hypot(x / .075, np.maximum(scoop + .1 - y, 0) / .1) - 1
        arm = np.hypot((x - .24) / .11, (y - (t.sh_y - .03)) / .14) - 1
        return np.minimum.reduce([neck * .08, arm * .1, y - (t.hy + .04)])
    def knit(q):
        q.creases(.002, 12); q.h = q.h + np.sin(q.x * 600 + q.z * 600) * .0004
        q.put(line(sling_d(f, q.x, q.y), .018), '#151515', 'leather', h=.004)
    f.shell(d, fabric('#ecebe6', 'cloth', .03, knit), 'cloth', .006, 12, TORSO, sub=1, hide=.03)
    sling(t)
    bx = t.trunk * t.below(t.hy + .08) * t.above(t.hy - .24)
    pat = lambda u: mixc(boxer, stripe, stripes(u, .025, .3) * .8)
    t.put(bx, pat(t.pu), 'cloth', fold=.5)
    t.put(t.band(t.hy + .07, .03), '#d8d8d8', 'cloth', h=.002)
    f.inflate(.012, ('thL', 'thR', 'hips'), lambda P: sstep(f.hy - .27, f.hy - .22, P[:, 1]) * sstep(f.hy + .08, f.hy, P[:, 1]))
    f.sleeve('th', 'sh', .25, .55, f.swatch(boxer, 'cloth', pattern='stripes', c2=stripe), .012, lambda u: 1 + .25 * u, 5, 16, cap=(False, False), two=True)
    t.put(t.hands, '#16161a', 'leather'); t.put(t.sleeve(.93), '#16161a', 'leather')
    f.boot('#16161a', .36, 'lacquer', .012)
    return f


@role('trooper_undies')
def trooper_undies(): return undies('Male_Adult_01', '#e8e8f0', '#5070b0', morph=dict(jaw=.5, nose=.4))


@role('trooper2_undies')
def trooper2_undies():
    f = undies('Male_Adult_12', '#f0e8e8', '#c04050', FAT, dict(jowl=.7, cheek=.5, double=.5, fat=.5))
    f.meta['style'] = 'heavy'; return heavy(f)


@role('zircon', .625)
def zircon():
    f = person(WOMAN, 'Female_Adult_13', hair='#8a5434', fair=True, morph=dict(cheek=.5, chin=.2, long=.2), style='prim')
    f.makeup('#b03040', .7, .5, '#6a5a70', .6); f.fluff(.025, .012, .016)
    grey = '#8a8e96'
    officer_suit(f, grey, studs=3, ribbons=False, flare=.04, hem=.14)
    stand_collar(f, grey, 'vinyl', .05, pad=.022, open_=.05)
    c, a, b = f.neckring(.03)
    for i in range(3): f.mesh(geo.ball((0, f.nk + .03 - i * .02, c[2] + b + .03), .006, 8, 6), (GOLD, 'gold'), 'chest2')
    f.earrings(); return f


@role('snotty', .625)
def snotty():
    f = officer('Male_Adult_16', cap=False, hair='#7a5a38', fair=True, morph=dict(nose=.5, ears=.7, chin=-.2, cheek=.3), face=dict(ruddy=.4))
    beret(f, '#1e1e24', pom=.055, k=1.6, roll=12, kind='cloth'); f.meta['style'] = 'eager'; return f


def blonde(f, col='#d8b070', length=.75, vol=1.6):
    f.wig('long01', col, vol=vol, length=length, warp=wavy(.014, 70, .02), sway=.4)
    # a feathered fringe
    c, R = f.cranium(); paths = []
    for i in range(10):
        u = i / 9 * 2 - 1; sg = 1 if u > 0 else -1
        o = c + [u * .02, R[1] + .01, R[2] * .3]
        paths.append(spline([o, c + [u * .05, R[1] * .8, R[2] * .95], c + [u * .07 + sg * .015, R[1] * .35 - abs(u) * .03, R[2] * 1.12 - abs(u) * .02], c + [u * .08 + sg * .03, R[1] * .1 - abs(u) * .06, R[2] * 1.05 - abs(u) * .04]], 8))
    f.locks(paths, .045, col, out=c)


@role('twin', .625)
def twin():
    f = person(WOMAN, 'Female_Adult_17', style='prim')
    f.makeup('#d05070', .7, .6, '#5a70b0', .6); f.morph(lips=.4, cheek=.3, eyes=.3)
    jumpsuit(f, '#eceae6', depth=.2, kind='silk')
    blonde(f)
    return f


@role('drummer', .5, lean=1)
def drummer():
    f = person('Business_Male_01', 'Male_Adult_03', style='clergy')
    suit(f, '#141416', '#f0f0f0', '#f0f0f0')
    f.bowtie(WHITE, 1.1); bubble(f, mic=False); return f


# ------------------------------------------------------------------ the court of Druidia
@role('valium', .625)
def valium():
    f = person(MAN, 'Male_Adult_02', morph=dict(chin=-.6, cheek=.5, nose=-.2, lips=.3), face=dict(tired=.6), style='valium')
    f.set_face(smile=.35)
    f.wig('toigo_curled_under_bob', '#d8b468', vol=1.3, length=1.0, hang=False)
    cream, wine = '#e8e0cc', '#7a2c48'
    t = f.cloth(.5)
    b = brocade(t.pu, t.pv, .07)
    t.put(t.top, mixc(cream, '#c8b080', b * .7), 'silk', h=b * .001)
    trousers(t, wine, 'silk', False)
    shoes(t, '#5a1428', .14)
    for y in np.arange(t.hy + .15, t.nk - .05, .05): t.button(0, y, .007, GOLD, t.fr)
    piping(t, [(0, t.hy + .1), (0, t.nk)], GOLD, .003, mirror=False)
    # slashed puffs and a short flared skirt
    f.gown(regal(cream, '#c0a060', .07, 'silk', .6, lambda q: q.put(q.y < f.hy - .1, GOLD, 'metal')), 'silk', f.hy + .12, f.hy - .13, .09, .6, 16, .012, rows=8, cols=48, follow=.6, sway=.3)
    f.girdle(GOLD, f.hy + .12, .035, '#a01828', 'gold', .015, .05)
    puff_sleeves(f, (cream, 'silk'), .085)
    f.sleeve('ua', 'fa', .3, .9, (wine, 'silk'), .012, lambda u: 1 + .35 * math.sin(u * 3.14), 6, 16, mod=lambda u, a: 1 + .1 * np.cos(a * 8))
    cuffs(f, cream, 'silk', .25, .01, 1.3)
    f.mantle(fabric(wine, 'velvet', .05, lambda q: q.creases(.003, 10)), 'velvet', .05, 1.0, .012, .1, trim=((GOLD, 'gold'), .005))
    f.ruff(WHITE, .025, .012, 20, .02)
    beret(f, wine, k=1.3, roll=16)
    return f


@role('minister', .625)
def minister():
    f = person(MAN, 'Male_Adult_03', face=dict(age=.8, brows='#c8c4bc'), morph=dict(nose=.7, hook=.6, jowl=.6, brow=.6, gaunt=.3), style='clergy')
    f.set_face(frown=.3)
    silver, wine = '#c8ccd0', '#7a1840'
    fig = figured(silver, '#e8ecf0', brocade, .09, .8, 'sparkle')
    t = robe(f, silver, 'silk', both_fn(fig, stole(wine)), GOLD, .03, .14, 0)
    shoes(t)
    bell_sleeves(f, (silver, 'silk'), 2.2)
    cuffs(f, GOLD, 'gold', .12, .02, 2.2)
    f.neckline(wine, .02, 0)
    f.mantle(regal(wine, '#a03060', .08, 'velvet', .5), 'velvet', .14, 1.02, .02, .0, trim=((GOLD, 'gold'), .006))
    f.turtle(wine, .05, 'velvet', ribs=False)
    mitre(f, '#c4c8cc', '#f0f0f0', .27)
    f.meta['hover'] = .08
    return f


@role('usher', .625)
def usher():
    f = person(MAN, 'Business_Male_04', face=dict(age=.4), morph=dict(long=.6, chin=.4, ears=.5, brow=.3), build=dict(waist=1.1, belly=.03), style='officer')
    dark, gold = '#2a2420', '#b89448'
    t = f.cloth(.5)
    s = scroll(t.pu, t.pv, .12)
    t.put(t.top, mixc(dark, gold, s * .55), 'velvet', h=s * .0015)
    piping(t, [(.01, t.hy + .05), (.01, t.nk)], gold, .008)
    for y in np.arange(t.hy + .14, t.nk - .06, .07): piping(t, [(.01, y), (.1, y + .02)], gold, .004)
    trousers(t, dark); shoes(t, '#141210', .25)
    coat_tails(f, regal(dark, gold, .1, 'velvet', .5, lambda q: q.put(q.y < .62, gold, 'metal')), 'velvet', .58, .05, .15, .07)
    f.girdle(gold, f.hy + .11, .04, SILVER, 'gold', .015)
    puff_sleeves(f, (dark, 'velvet'), .07, .05)
    cuffs(f, gold, 'silk', .25)
    stand_collar(f, dark, 'velvet', .04, gold)
    f.chain_of_office(GOLD, 9, .16, .014, .03)
    chaperon(f, '#6a2a20', gold)
    return f


@role('organist', .5, lean=1)
def organist():
    f = person('Business_Male_02', 'Male_Adult_13', face=dict(age=.5), morph=dict(long=.8, gaunt=.5, chin=.5), style='clergy')
    suit(f, '#1a1a1e', '#f0f0f0', '#f0f0f0'); f.bowtie(WHITE)
    f.specs('#1a1a1a', .022, .0035)
    return f


def courtier(head, wig, hair, hat, **k):
    f = person(MAN, head, **k)
    t = f.cloth(.5)
    t.put(t.top, DYE, 'velvet', dye=1)
    b = brocade(t.pu, t.pv, .1); t.mul(b, .7); t.h = t.h + b * .001
    piping(t, [(.012, t.hy), (.012, t.nk)], GOLD, .006)
    trousers(t, '#2a2420'); shoes(t, '#1c1614', .3)
    f.neckline('#e8e0d0', 0, .02)
    f.gown(f.swatch(DYE, 'velvet', dye=1, trim=GOLD, trimw=.1, pattern='folds'), 'velvet', f.hy + .12, .62, .1, .3, 12, .012, rows=8, cols=40, follow=.7, sway=.3)
    f.girdle('#3a2a1c', f.hy + .12, .04, GOLD, 'leather', .015)
    puff_sleeves(f, f.swatch(DYE, 'velvet', dye=1, pattern='stripes', c2='#c8b080'), .075, .05)
    cuffs(f, '#e8e0d0', 'cloth', .15)
    f.mantle(('#5a4030', 'fur'), 'fur', .08, 1.0, .015, .3, rows=6, cols=28)
    if wig: f.wig(wig, hair, hang=False, vol=1.2)
    hat(f)
    return f


@role('guest', .5, lod=.25, lean=1)
def guest():
    f = courtier('Male_Adult_05', None, None, lambda f: beret(f, '#3a2a24', k=1.5, plume='#e8e0d0'))
    return f


@role('guest_b', .5, lod=.25, lean=1)
def guest_b():
    f = courtier('Male_Adult_11', 'toigo_blunt_bob', '#4a3020', lambda f: chaperon(f, '#5a3020', '#a08050'), morph=dict(nose=.5))
    f.tache('#4a3020'); f.goatee('#4a3020', .02, .05)
    return f


def lady_of_court(head, hair=None, fair=False, hat=None, sleeves=.3, **k):
    f = person('Female_Adult_15', head, hair=hair, fair=fair, **k)
    t = f.cloth(.4); shoes(t, '#3a2a20')
    def fn(q, m):
        u, v = uv(q); p = brocade(u, v, .1); q.mul(p * m, .72); q.h = q.h + p * m * .001
        if not hasattr(q, 'pu'):
            a = np.abs(np.arctan2(q.x, q.z)); q.put(np.maximum(sstep(.35, .3, a), sstep(.1, .09, q.y)), '#d8c8a0', 'silk')
        else: q.put(line(q.x, .03) * q.fr * m, '#d8c8a0', 'silk')
    gown_body(f, DYE, 'silk', fn, .04, .22, .6, .06, dye=1, sleeves=sleeves, cols=48, rows=10)
    t.put(t.torso * t.above(t.sh_y - .07), '#e0d4bc', 'silk')
    f.neckline('#e0d4bc', -.02, .03)
    puff_sleeves(f, f.swatch(DYE, 'silk', dye=1), .075, .05)
    f.girdle(GOLD, f.hy + .15, .025, None, 'gold', .012)
    necklace(f)
    if hat: hat(f)
    return f


@role('guestf', .5, lod=.25, lean=1)
def guestf():
    return lady_of_court('Female_Adult_14', hat=lambda f: wide_hat(f, '#d8ccb0', '#6a3a30', .12, .08, 'cloth', .02, plume='#f0e8e0'))


@role('guestf_b', .5, lod=.25, lean=1)
def guestf_b():
    f = lady_of_court('Female_Adult_11', sleeves=1., hat=lambda f: circlet(f))
    f.ruff(WHITE, .05, .015, 18)
    return f


# ------------------------------------------------------------------ the surgery
SCRUB = '#4e8a7a'


@role('schlotkin', .625)
def schlotkin():
    f = person(MAN, 'Male_Adult_13', face=dict(age=.5), morph=dict(nose=.9, long=.6, hook=.6, ears=.6, gaunt=.4, chin=.3), style='eager')
    f.specs('#3a2a20', .024, .003, .018, .6)
    t = robe(f, SCRUB, 'cloth', None, None, .35, .06, 0, follow=.75)
    trousers(t, SCRUB); shoes(t, '#e0e0dc', .15, 'cloth')
    t.put(t.sleeve(.9), '#d8dcd8', 'cloth')
    f.gloves('#d8c8a0', 'rubber')
    label(t, 'DR. S', .1, t.sh_y - .1, .08, .03, '#f0f0f0', '#203040')
    f.neckline(SCRUB, .0, .03)
    mask_down(f)
    surgical_cap(f, SCRUB)
    # the round mirror on his brow
    c, R = f.cranium(); o = c + [0, .07, R[2] + .03]
    f.mesh(geo.tube(ring_pts(c + [0, .05, 0], R[0] + .02, R[2] + .022, 24), .006, 4, closed=True), ('#202020', 'leather'))
    f.mesh(geo.cyl(o, o + [0, .005, .01], .035, .035, 20, .003), (SILVER, 'gold'), sharp=40)
    f.mesh(geo.cyl(o + [0, .005, .01], o + [0, .005, .012], .007, .007, 8), ('#101010', 'rubber'))
    return f


@role('nurse', .5, lean=1)
def nurse():
    f = person('Female_Adult_15', 'Female_Adult_01', style='prim')
    f.makeup('#c04050', .6, .4); f.tease(.02, .01)
    t = f.cloth(.4); w = '#eeeeea'
    t.put(t.legs, '#c8a088', 'silk', grain=.02, fold=.2); shoes(t, w, .1)
    gown_body(f, w, 'cloth', None, .55, .07, .2, 0, sleeves=.3, follow=.8, amp=.006)
    t.put(vee(t, .16, .5) * t.torso, f.skin * .93, 'skin', grain=.02, fold=.3)
    t.seam(t.x, t.fr * t.below(t.nk - .16))
    for y in np.arange(t.hy + .18, t.nk - .17, .06): t.button(.01, y, .006, '#c0c0c0', t.fr, kind='plain')
    t.put(rect(t.x, t.y, .09, t.sh_y - .1, .03, .01) * t.fr + rect(t.x, t.y, .09, t.sh_y - .1, .01, .03) * t.fr, '#c02030')
    f.shirt_collar(w, .6, .03, .04, 'cloth', .04, .015)
    f.girdle(w, f.hy + .15, .035, SILVER, 'cloth', .012, .05)
    nurse_cap(f)
    return f


@role('orderly', .5, lean=1)
def orderly():
    f = person(MAN, 'Male_Adult_08', morph=dict(jaw=1.2, chin=1., brow=.8, cheek=.3), build=dict(chest=1.25, waist=.95, depth=1.2, limbs=1.4), style='heavy')
    f.set_face(frown=.4)
    t = f.cloth(.4); col = '#dfe4e4'
    shirt(t, col, sleeve=.3, depth=.14, buttons=None, placket=False)
    t.pocket(.11, t.sh_y - .21, .11, .1, t.fr, 0)
    t.text('ARNOLD', .11, t.sh_y - .13, .12, .03, '#30507a', t.fr)
    trousers(t, col, crease=False); shoes(t, '#f0f0f0', .12, 'cloth')
    f.inflate(.01, TORSO + LEGS)
    f.prop = dict(width=1.2, depth=1.1, thick=1.15, hands=1.15, head=.95); f.meta['wideK'] = 1.15
    return f


# ------------------------------------------------------------------ odd passengers
@role('crewman', .5, lean=1)
def crewman():
    f = person('Male_Adult_08', 'Male_Adult_05', style='man')
    t = f.cloth(.6)
    shirt(t, '#d8d4c8', sleeve=.3, buttons=None, placket=False)
    t.text('CREW', 0, t.sh_y - .12, .2, .07, '#202020', t.bk, x=-t.x)
    trousers(t, '#b8a888', crease=False); shoes(t, '#e0e0e0', .12, 'cloth')
    for sg in (1, -1): t.pocket(0, t.hy - .28, .12, .14, t.legs * (t.lx > .03) * (t.x * sg > 0), .3, x=t.z - f.J[B['shL'], 2])
    v = vest(t, '#6a6a50')
    for sg in (1, -1): t.pocket(sg * .11, t.hy + .2, .1, .1, v * t.fr, .3); t.pocket(sg * .11, t.sh_y - .14, .08, .08, v * t.fr, .3)
    waistband(t, '#202020', None)
    f.block(-.15, f.hy + .1, (.08, .12, .05), ('#202024', 'rubber'))
    headphones(f, '#303036', .05, True)
    return f


@role('pizzaguy')
def pizzaguy():
    f = person('Male_Adult_08', 'Male_Adult_16', morph=dict(ears=.8, nose=.4, chin=-.4, cheek=.4), face=dict(ruddy=.5), style='eager')
    t = f.cloth(.6)
    shirt(t, '#ececec', sleeve=.32, buttons=None, placket=False)
    t.put(t.sleeve(.28, .33), '#c02020')
    cv = Canvas(256, 256); cv.oval(8, 8, 248, 128, '#d03030'); cv.rect(8, 68, 248, 128, '#d03030'); cv.rect(8, 128, 248, 190, '#f0f0f0'); cv.oval(8, 128, 248, 248, '#2a8a40'); cv.rect(8, 128, 248, 160, '#f0f0f0')
    cv.text('GALAXY', 30, 60, 226, 120, '#ffffff', 'round'); cv.text('PIZZA', 40, 128, 216, 170, '#202020', 'round')
    t.decal(cv.arr(), 0, t.sh_y - .17, .24, .24, t.fr, kind='cloth')
    trousers(t, '#3a4a6a', crease=False); shoes(t, '#e8e8e8', .12, 'cloth')
    waistband(t, '#3a2a20', GOLD)
    ballcap(f, '#c02020', '#f0f0f0', '#c02020')
    return f


@role('lady', .625)
def lady():
    f = bare_body('Sports_Female_01', 'Female_Adult_14', hair='#7a4426', build=dict(chest=1.2, waist=1.45, hips=1.35, depth=1.35, belly=.12, limbs=1.4), morph=dict(fat=.8, jowl=.6, double=.6, cheek=.5), style='lady')
    f.makeup('#c01828', .9, .8, '#4a6ab0', .8)
    f.tease(.03, .02, 1.5, .01)
    f.stubble('#6a3a20', .8); f.tache('#6a3a20', .034, .012, .008, .012); f.goatee('#6a3a20', thick=.014, full=True)
    t = f.tex; red, orange = '#c8202a', '#f08a20'
    shoes(t, red, .1, 'lacquer')
    fn = lambda q, m: q.put(dots(*uv(q), .06, .18) * m, '#f0d060', 'sparkle')
    G = gown_body(f, red, 'silk', fn, .08, .22, .3, .07, tiers=3, follow=.6, amp=.02)
    t.put(line(t.ax - .1, .018) * t.torso * t.above(t.sh_y - .1), red, 'silk')
    for i in (5, 8, 11):
        ring = G[i]; out = norm((ring - [0, 0, f.cz]) * [1, 0, 1])
        f.frill(ring, out * .6, .08, (orange if i != 8 else red, 'silk'), W=f.drape_w(.6), waves=16, amp=.012, sway=.4, rows=3)
    ring = f.loft(t.sh_y - .1, t.sh_y - .07, (red, 'silk'), pad=.01, rows=2, cols=32, hull=f.hull(f.hy, f.nk, 16, 40, lim=.4))[0]
    f.frill(ring, norm((ring - [0, 0, f.cz]) * [1, 0, 1]) * .7, .07, (orange, 'silk'), W=f.bw(), waves=16, amp=.012, rows=3)
    f.earrings(GOLD, .02, .01)
    wide_hat(f, '#6a3a2a', orange, .2, .14, 'cloth', .0, -12, 10, poms=orange)
    f.prop = dict(width=1.15, depth=1.1, thick=1.1); f.meta['wideK'] = 1.15
    return f


# ------------------------------------------------------------------ the diner
@role('waitress', .625)
def waitress():
    f = person('Female_Adult_15', 'Female_Adult_17', style='prim')
    f.makeup('#d04060', .8, .6, '#5a80c0', .7); f.morph(lips=.4, cheek=.4)
    f.wig('cortu_strawberry_cloud_hair', '#d8b070', vol=1.5, length=1.1, lift=.008)
    pink = '#e8a0b8'; t = f.cloth(.5)
    t.put(t.legs, '#c8a088', 'silk', grain=.02, fold=.2); shoes(t, '#f0f0f0', .1)
    gown_body(f, pink, 'cloth', None, .5, .1, .3, 0, sleeves=.28, follow=.8, amp=.01)
    t.put(vee(t, .18, .5) * t.torso, f.skin * .93, 'skin', grain=.02, fold=.3)
    t.put(t.sleeve(.24, .29), WHITE)
    for y in np.arange(t.hy + .18, t.nk - .19, .06): t.button(.01, y, .006, WHITE, t.fr, kind='plain')
    label(t, 'DOTTIE', .09, t.sh_y - .1, .07, .025, '#f0f0f0', '#a02040')
    f.shirt_collar(WHITE, .6, .03, .045, 'cloth', .04, .015)
    apron(f, WHITE, .62, False, .8, frill=True)
    f.earrings('#f0f0f0', .01, .008)
    return f


def spacer(t, col, under, patch='#c06020'):
    """A freighter hand's work shirt."""
    shirt(t, col, depth=.16, under=under, buttons='#6a6458', pockets=True)
    sh = t.f.J[B['uaL']]
    m = t.arms * (t.x < 0) * (t.y > sh[1] - .01)
    d = np.hypot(t.z - sh[2], t.ax - sh[0] - .12)
    t.put(sstep(.042, .04, d) * m, patch, 'cloth', h=.0015); t.put(sstep(.025, .022, d) * m, '#e8d8a0', 'cloth')
    trousers(t, shade(col, .85), crease=False); shoes(t, '#2a2420', .2)
    waistband(t, '#3a3028', '#8a8a80')


@role('kane', .625)
def kane():
    f = person('Male_Adult_08', 'Male_Adult_01', hair='#5a3c28', face=dict(pale=.4, tired=.5), morph=dict(long=.5, gaunt=.4, chin=.3, cheek=.2), style='patient')
    f.fluff(.01, .008, .008); f.stubble('#4a3424', .2)
    t = f.cloth(.7); spacer(t, '#d8d4c4', '#8a8a50')
    f.neckline('#8a8a50', -.02, .05)
    f.shirt_collar('#d8d4c4', .5, .03, .035)
    return f


@role('trucker')
def trucker():
    f = person('Gardener_Male_01', 'Male_Adult_12', morph=dict(wide=.4, cheek=.5, jowl=.4, chin=.3), build=dict(chest=1.1, waist=1.2, depth=1.15, belly=.06, limbs=1.15), style='heavy')
    f.stubble('#151210', .5)
    t = f.cloth(.6)
    shirt(t, mixc('#7a3a20', '#d8a040', scroll(t.pu, t.pv, .08) * .8), depth=.1, buttons='#e0c080')
    trousers(t, '#3a3440', crease=False); shoes(t, '#2a2018', .2)
    f.neckline('#7a3a20', -.01, .04)
    f.jacket(leather('#2a2624', .3, 2), 'leather', f.hy + .02, .06, .2, .014, .97, .012, .01, sub=0)
    f.shirt_collar('#2a2624', .7, .03, .04, 'leather', .03, .025)
    ballcap(f, '#2a4a2a', '#3a5a30', '#2a4a2a')
    c, a, b = f.brimline(.04, .012)
    with f.hat(-6, at=c): f.mesh(geo.ball(c + [0, .045, b + .002], (.025, .018, .006), 10, 6), ('#e0a020', 'cloth'))
    return heavy(f, 1.08)


@role('patron')
def patron():
    f = person('Female_Adult_15', 'Female_Adult_08', hair='#6a3a24', morph=dict(long=.3, cheek=.3, chin=.2), style='woman')
    f.makeup('#a05050', .4, .3); f.tease(.015, .01, .9, .006)
    t = f.cloth(.6); spacer(t, '#7a7a78', '#6a6a48', '#3a6a9a')
    f.neckline('#6a6a48', -.02, .05)
    f.shirt_collar('#7a7a78', .5, .03, .035)
    return f


# Background customers, who take the place of courtiers when guests sit in the diner.
@role('regular', .5, lod=.25, lean=1)
def regular():
    f = person(MAN, 'Male_Adult_17', morph=dict(jaw=.5, cheek=.4, nose=.3), build=dict(chest=1.08, waist=1.12, belly=.04, limbs=1.1))
    t = f.cloth(.5)
    shirt(t, DYE, depth=.08, under='#d8d4c8', buttons='#e0d8c8', pockets=True, dye=1)
    p = plaid(t.pu, t.pv, .07) * t.top * (1 - vee(t, .08)); t.mul(p, .55)
    trousers(t, '#34405a', crease=False); shoes(t, '#3a2a1c', .2); waistband(t, '#3a2a1c', '#b0a080')
    f.neckline('#d8d4c8', -.01, .04)
    f.shirt_collar('#6a5a50', .5, .03, .035)
    f.fluff(.01, .006, .006)
    return f


@role('regularf', .5, lod=.25, lean=1)
def regularf():
    f = person('Female_Adult_15', 'Female_Adult_03', morph=dict(cheek=.3, chin=.2), style='woman')
    f.makeup('#a04040', .4, .3)
    t = f.cloth(.6)
    shirt(t, DYE, depth=.1, under='#e8e0d0', buttons='#c8c8c8', pockets=True, dye=1)
    trousers(t, '#4a4438', crease=False); shoes(t, '#2a2420', .2); waistband(t, '#2a2420')
    f.neckline('#e8e0d0', -.02, .05)
    v = vest(t, '#5a4a38', depth=.25); t.seam(((t.y / .06) % 1 - .5) * .06, v, .003, .002)
    f.shirt_collar('#5a5048', .5, .03, .035)
    return f


@role('newscaster', .625)
def newscaster():
    f = person('Business_Male_01', 'Business_Male_02', hair='#a8a8b0', face=dict(skin='#c88a60', k=.5, age=.3), morph=dict(chin=.8, jaw=.6, cheek=.4), style='anchor')
    f.set_face(smile=.4)
    quiff(f, '#a8a8b0', .04)
    t = f.cloth(.5); col = '#c8b8a8'
    formal(t, col, '#f0ece4', .3, 'silk', lapel='#d8c8b8', buttons=GOLD)
    t.put(stripes(t.pu, .03, .15) * t.top * (1 - vee(t, .3, .38)), '#e8dcc8', 'sparkle')
    trousers(t, col); shoes(t, '#e8e0d0', .12, 'lacquer')
    f.shirt_collar('#f0ece4', .2, .03, .025)
    f.necktie('#1a1a20', .3, .035)
    return f


# ------------------------------------------------------------------ stunt doubles for other players
def stuntman(f, t, num):
    """A padded jumpsuit with the job written across the back."""
    t.put(t.all, DYE, 'cloth', dye=1)
    t.put(line(t.z - f.J[B['shL'], 2], .02) * (t.lx > .02) * t.legs, '#f0f0f0', 'cloth')
    t.put(line(t.z - f.J[B['uaL'], 2], .015) * (t.y > t.sh_y) * t.arms, '#f0f0f0', 'cloth')
    t.put(t.band(t.sh_y - .1, .1), '#f0f0f0', 'cloth')
    t.text('STUNT', 0, t.sh_y - .1, .26, .07, '#151515', t.fr, 'round')
    t.text('DOUBLE', 0, t.sh_y - .1, .28, .07, '#151515', t.bk, 'round', x=-t.x)
    t.text(num, 0, t.sh_y - .25, .14, .12, '#f0f0f0', t.bk, 'round', x=-t.x)
    t.put(t.band(t.hy + .1, .06), '#1a1a1a', 'leather', h=.004)
    t.put(rect(t.x, t.y, 0, t.hy + .1, .07, .06, .008) * t.fr, SILVER, 'metal', h=.004)
    f.gloves('#1a1a1a', 'leather', .2)
    for sd in 'LR':
        kn, el = f.J[B['sh' + sd]], f.J[B['fa' + sd]]
        f.mesh(geo.ball(kn + [0, 0, .05], (.06, .075, .04), 10, 6), ('#1c1c20', 'rubber'), mixw(**{'sh' + sd: .6, 'th' + sd: .4}))
        f.mesh(geo.ball(el + [0, 0, -.04], (.05, .05, .035), 10, 6), ('#1c1c20', 'rubber'), mixw(**{'fa' + sd: .6, 'ua' + sd: .4}))
    f.boot('#1a1a1a', .3, 'leather', .012)
    f.neckline('#1a1a1a', .02, 0); f.turtle('#1a1a1a', .04, ribs=False)
    f.meta['style'] = 'stunt'


@role('extra', .5, lod=.25, lean=1)
def extra():
    f = person(MAN, 'Male_Adult_07', morph=dict(jaw=.8, chin=.6, brow=.4), build=dict(chest=1.08, limbs=1.1))
    stuntman(f, f.cloth(.5), '07')
    f.specs('#151515', .026, .003, .02, .6, lens='#15181c')
    return f


@role('extra_b', .5, lod=.25, lean=1)
def extra_b():
    f = person('Female_Adult_15', 'Female_Adult_12', morph=dict(jaw=.4, chin=.3))
    stuntman(f, f.cloth(.5), '12')
    f.specs('#151515', .025, .003, .019, .6, lens='#15181c')
    return f
