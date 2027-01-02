"""The wardrobe: every garment, hat and accessory, by name. `<frame>_<name>`. Only what someone in roster.py wears is built."""
import numpy as np
from garb import *
import hats

WEAR = {}


def wear(name, res=512, **opt):
    def deco(fn): WEAR[name] = (name[0], res, fn, opt); return fn
    return deco
def W(name, fn, res=512, **opt): WEAR[name] = (name[0], res, fn, opt)
def HAT(name, fn, res=256): W(name, fn, res, on='head', head=1, reach=.08)
def FACE(name, fn): W(name, fn, 128, on='face')


def hair_list():
    import roster
    return sorted({c['hair'][0] for c in roster.CAST.values() if c.get('hair')})


def used():
    import roster
    want = {w for c in roster.CAST.values() for w, _ in c['wear']}
    missing = want - set(WEAR)
    if missing: raise KeyError(f'not in the wardrobe: {sorted(missing)}')
    return [n for n in WEAR if n in want]


def both(*fns): return lambda g: [f(g) for f in fns]


# ------------------------------------------------------------------ bodies
for fr in 'mfk':
    W(f'{fr}_hands', lambda g: hands(g), 256, skin=1)
    W(f'{fr}_arms', lambda g: hands(g, start=.2, n=1400), 256, skin=1)
    W(f'{fr}_forearms', lambda g: hands(g, start=.9, n=1100), 256, skin=1)
    W(f'{fr}_shoes', lambda g: shoe(g, 'oxford'), 256)
    W(f'{fr}_barelegs', lambda g: bare(g, lambda R: (R['leg'] > .5) & (R['l'] > .6) & (R['y'] > .06 * g.u), tris_=1000), 256, skin=1)
    W(f'{fr}_shins', lambda g: bare(g, lambda R: (R['leg'] > .5) & (R['l'] > .7), tris_=1200, border=True), 256, skin=1)
    W(f'{fr}_feet', lambda g: bare(g, lambda R: (R['leg'] > .5) & (R['l'] > 1.8), tris_=700), 256, skin=1)
W('m_gloves', lambda g: hands(g, 0, 'leather', 1.7, grow=.0015), 256)
W('k_gloves', lambda g: hands(g, 0, 'leather', 1.7, grow=.0015), 256)
W('f_gloves', lambda g: hands(g, 0, 'satin', 1.6, grow=.0015), 256)
W('f_pumps', lambda g: shoe(g, 'heel'), 256)
W('f_flats', lambda g: shoe(g, 'flat'), 256)
W('k_flats', lambda g: shoe(g, 'flat'), 256)
W('m_boots', lambda g: shoe(g, 'boot'), 256)
W('f_legs', lambda g: bare(g, lambda R: (R['leg'] > .5) & (R['l'] > .7) & (R['y'] > .06), 0, 'satin', 1000, paint=lambda c: c.seam(np.where(c.n[..., 2] < -.8, (np.abs(c.X) - g.f.J['shinL'][0]), 1.), .8)), 256)
W('k_socks', lambda g: bare(g, lambda R: (R['leg'] > .5) & (R['l'] > .7) & (R['y'] > .04), 0, 'knit', 800, grow=.002), 256)


@wear('k_kneesocks', 256)
def _(g):
    bare(g, lambda R: (R['leg'] > .5) & (R['l'] > .6) & (R['l'] < 1.35), tris_=500)
    bare(g, lambda R: (R['leg'] > .5) & (R['l'] > 1.25) & (R['y'] > .04), 0, 'knit', 600, grow=.004, paint=lambda c: setattr(c, 'hgt', c.hgt + np.sin(np.arctan2(c.n[..., 0], c.n[..., 2]) * 20)))


@wear('m_overcoat', 1024)
def _(g):
    """John's long dark overcoat, worn open over a rumpled suit."""
    f = g.f
    inner = Bodice(f, .78, ease=.012, drape=.7, neck=(0, .008), skirt=.5)
    g.W = lambda p: body_w(f, p)
    ytop = f.collar(0., 0, 0)[1]
    gp = opening(inner, [(.6, .03), (1.0, 0), (1.2, 0), (ytop, .06), (9, .06)])
    sh = Bodice(f, 1.0, ease=.005, drape=.5, neck=(0, .006), skirt=0)
    dress(g, sh, 1, 'cotton', a0=-1.2, a1=1.2, cols=16, rows=16, edges='', main=False, W=g.W, paint=chain(cloth(1.4, hem=False), placket(0, 0, 9)))
    tie(g, sh, ytop + .01, 1.08, 2, loose=.8, loop=.16)
    shirt_collar(g, sh, 1, 'cotton', gap=.12, soft=.4, spread=.6, C=24)
    for sg in (1, -1):
        dress(g, inner, 5, 'wool', a0=(lambda t: gp(t)) if sg > 0 else -1.5, a1=1.5 if sg > 0 else (lambda t: -gp(t)), cols=12, rows=22, edges='l' if sg > 0 else 'r', main=False, W=g.W,
              paint=chain(cloth(1.5, seed=3), edge_stitch(1, .006, 'lr')))
    buttons(g, inner, [0], [1.19, 1.08], r=.01)
    coat(g, .36, ease=.036, over=inner, open_=.075, v=1.2, vw=.085, lapel=.1, kind='wide', col=(.04, .07), flare=.08, pad=.018, rumple=1.4, nbtn=3, seed=1, half=True, paint=shabby(.5))


@wear('m_trench', 1024)
def _(g):
    b = coat(g, .4, mat='cotton', db=True, kind='wide', lapel=.1, v=1.24, vw=.075, belt_=0, strap=True, epaulet=True, flap=True, pockets='slit', breast=False, col=(.04, .075),
             flare=.08, cinch=.012, nbtn=3, stance=1.0, ease=.03, br=.014)
    buttons(g, b, [-.075, .075], [.93], r=.014)
    front(g, b, g.V, g.vw)


@wear('f_coat', 1024)
def _(g):
    b = coat(g, .4, ease=.022, drape=.7, flare=.11, cinch=.02, pad=.016, v=1.25, vw=.065, lapel=.085, kind='wide', belt_=0, nbtn=2, stance=1.2, col=(.035, .065), cuffs=.2, vent=0, breast=False, hipw=.01, cut=-.02, split=.3)
    front(g, b, g.V, g.vw, 1, tie_=None, scarf=None)



# ------------------------------------------------------------------ men's tailoring
W('m_trousers', lambda g: trousers(g, belt_=2), 512)
W('m_trousers_worn', lambda g: trousers(g, rumple=1.6, paint=shabby(.8), seed=3, belt_=2), 512)
W('m_trousers_work', lambda g: trousers(g, mat='denim', crease=0, cuff=0, rumple=1.5, width=.016, paint=chain(shabby(1), stains(.6)), seed=7, belt_=2), 512)
W('m_trousers_stripe', lambda g: trousers(g, mat='cotton', crease=0, cuff=0, rumple=1.3, width=.015, paint=vstripes(.03, .35, .7)), 512)
W('m_trousers_pin', lambda g: trousers(g, paint=vstripes(.025, .08, .22)), 512)
W('m_breeches', lambda g: trousers(g, end=1.55, taper=.03, cuff=0, belt_=2), 512)

W('m_shirt', lambda g: shirt(g, tie_=2), 512)
W('m_shirt_open', lambda g: shirt(g, open_=.8, rumple=1.5, seed=2), 512)
W('m_shirt_rolled', lambda g: shirt(g, sleeves=1.25, rolled=True, open_=.8, rumple=1.4, seed=4), 512)


@wear('m_shirt_braces', 512)
def _(g):
    b = shirt(g, open_=.7, rumple=1.3, sleeves=1.25, rolled=True, seed=5, paint=vstripes(.02, .15, .35)); braces(g, b, 2)


@wear('m_shirt_wild', 512)
def _(g):
    """Walenski's shirt, half untucked and slept in."""
    b = shirt(g, open_=1.3, rumple=2.2, sleeves=1.3, rolled=True, tucked=False, ease=.016, seed=9, paint=chain(shabby(1.2), stains(.8)))
    tie(g, b, g.f.collar(0., 0, 0)[1] - .07, g.f.waist - .05, 2, loose=1.5, x=.01)


@wear('m_waistcoat', 512)
def _(g):
    b = shirt(g, 1, tie_=2); vest(g, 0, chain_=True, over=b)


@wear('m_waistcoat_rolled', 512)
def _(g):
    b = shirt(g, 1, tie_=2, sleeves=1.25, rolled=True, rumple=1.3); vest(g, 0, paint=shabby(.6), over=b)


W('m_suit', lambda g: suit(g), 512)
W('m_suit3', lambda g: suit(g, vest_=5, v=1.13, nbtn=2), 512)
W('m_suit_db', lambda g: suit(g, db=True, kind='peak', lapel=.095, nbtn=3, stance=1.0, v=1.2, pad=.018, paint=vstripes(.025, .08, .22), spaint=vstripes(.025, .08, .22)), 512)
W('m_suit_worn', lambda g: suit(g, vest_=5, v=1.12, rumple=1.7, pad=.006, ease=.03, hem=.74, paint=shabby(1.2), spaint=shabby(1.2), seed=5, lapel=.075), 1024)
W('m_tweed', lambda g: suit(g, 'tweed', vest_=5, bow=True, v=1.15, pockets='patch', rumple=1.2, pad=.008, seed=3), 512)
W('m_tux', lambda g: suit(g, kind='shawl', lzone=5, lmat='satin', bow=True, nbtn=1, v=1.12, vest_=5), 512)
W('m_whitejacket', lambda g: suit(g, 'cotton', hem=.86, kind='shawl', bow=True, nbtn=1, v=1.15, vest_=5, pockets=None, breast=False, flare=0, skirt=.4, bmat='metal'), 512)


@wear('m_suit_open', 512)
def _(g):
    """A jacket hanging open over shirt and loosened tie."""
    i = shirt(g, 1, open_=.5, rumple=1.6, sleeves=0, seed=6, paint=shabby(.8))
    tie(g, i, g.f.collar(0., 0, 0)[1] - .03, g.f.waist - .03, 2, loose=1.2)
    suit(g, over=i, open_=.07, ease=.02, rumple=1.8, paint=shabby(1.), spaint=shabby(1.), seed=8, v=1.2)


@wear('m_chesterfield', 512)
def _(g):
    b = coat(g, .45, ease=.03, v=1.25, lapel=.085, czone=5, cmat='velvet', nbtn=3, flare=.05, col=(.035, .06), cinch=.008)
    front(g, b, g.V, g.vw, 1)


@wear('m_ulster', 512)
def _(g):
    b = coat(g, .4, mat='tweed', db=True, kind='wide', lapel=.1, v=1.25, belt_=0, ease=.034, flare=.07, col=(.04, .075), pockets='patch', breast=False, cuffs=.25, rumple=1.3, seed=4)
    front(g, b, g.V, g.vw, 1, tie_=None, scarf=5)


@wear('m_raincoat', 512)
def _(g):
    b = coat(g, .45, mat='cotton', v=1.36, vw=.06, lapel=.06, nbtn=4, ease=.03, flare=.06, pockets='slit', breast=False, strap=True, col=(.035, .06), rumple=1.3, seed=2, kind='notch')
    front(g, b, g.V, g.vw, 1)


@wear('m_mackinaw', 512)
def _(g):
    b = coat(g, .72, db=True, kind='shawl', lapel=.09, v=1.22, nbtn=3, ease=.034, flare=.02, pockets='patch', breast=False, lzone=5, lmat='fur', paint=plaid(.12, .8), spaint=plaid(.12, .8), col=(.04, .07), vent=0)
    front(g, b, g.V, g.vw, 1, mat='knit', tie_=None, collar_=False)


# ------------------------------------------------------------------ knitwear, workwear, uniforms
W('m_jumper', lambda g: knit(g, neck='v', shirt_=1, tie_=2, paint=argyle(.07, .55)), 512)
W('m_jumper_plain', lambda g: knit(g, neck='v', shirt_=1, tie_=None, paint=cables()), 512)
W('m_cardigan', lambda g: knit(g, cardigan=True, shirt_=1, tie_=2, hem=.9, paint=chain(cables(.06, .7), pocket(.11, g.f.hip + .06, .13, .12, 'patch'))), 512)
W('m_cardigan_open', lambda g: knit(g, cardigan=True, shirt_=1, tie_=None, hem=.9, ease=.024, paint=chain(shabby(.8), pocket(.11, g.f.hip + .06, .13, .12, 'patch'))), 512)


@wear('m_workjacket', 512)
def _(g):
    b = jacket(g, mat='denim', paint=shabby(1.), spaint=shabby(1.), seed=3); front(g, b, g.V, g.vw, 1, tie_=None, collar_=dict(gap=.3, soft=.5))


@wear('m_leatherjacket', 512)
def _(g):
    b = jacket(g, mat='leather', hem=.92, v=1.32, pockets='slit', belt_=None, nbtn=3, lzone=5, lmat='fur', kind='wide', lapel=.08, col=(.04, .07))
    front(g, b, g.V, g.vw, 1, tie_=None, scarf=2)


@wear('m_overalls', 512)
def _(g):
    b = shirt(g, 0, sleeves=1.25, rolled=True, open_=.5, rumple=1.4, paint=plaid(.06, .6)); overalls(g, 1, b=b)


@wear('m_police', 512)
def _(g):
    b = tunic(g, badge_=True, cuff=None); sash(g, b, 2, w=.04, off=.01)


@wear('m_postman', 512)
def _(g):
    b = suit(g, nbtn=4, v=1.3, stance=1.0, lapel=.07, pockets='patch', epaulet=True, bmat='metal', hem=.8); badge(g, b, .11, g.f.chest + .05); sash(g, b, 5, w=.06, bag=True)


@wear('m_fireman', 512)
def _(g):
    tunic(g, mat='cotton', hem=.62, db=True, nbtn=4, belt_=2, stand=.05, ease=.04, flare=.06, cinch=.005, epaulet=False, cuff=None,
          paint=chain(band_y(.66, .69, k=.7), band_y(1.22, 1.245, k=.7)), spaint=band_s(1.6, 1.7, k=.7))


@wear('m_soda', 512)
def _(g):
    """Ice-cream seller's white jacket and apron."""
    b = tunic(g, mat='cotton', hem=.85, belt_=None, epaulet=False, pockets=False, ease=.02, bmat='gloss', stand=.03, spaint=band_s(1.75, 1.8))
    bowtie(g, b, g.f.collar(0., 0, 0)[1] + .005); apron(g, b, .55, 1, bib=False, off=.015)


@wear('m_dressinggown', 512)
def _(g):
    b = robe(g, .4, mat='wool', tmat='satin', paint=plaid(.1, .5), spaint=plaid(.1, .5), sflare=.01)
    front(g, b, g.V, g.vw, 2, tie_=None, collar_=dict(gap=.3, soft=.6))


@wear('m_bathrobe', 512)
def _(g):
    b = robe(g, .45, mat='felt', tmat='felt', sflare=.015, ease=.03); front(g, b, g.V, g.vw, 2, mat='knit', tie_=None, collar_=False)


W('m_undershirt', lambda g: undershirt(g), 512, grime=0)
W('m_swimsuit', lambda g: swimsuit(g), 512, grime=0)
W('m_cage', lambda g: cage(g), 256)

# ------------------------------------------------------------------ hats and spectacles
HAT('m_fedora', lambda g: hats.fedora(g))
HAT('m_fedora2', lambda g: hats.fedora(g, .068, .115, .012, .016, tilt=6, roll=-3))
HAT('m_homburg', lambda g: hats.homburg(g))
HAT('m_bowler', lambda g: hats.bowler(g))
HAT('m_tophat', lambda g: hats.tophat(g))
HAT('m_flatcap', lambda g: hats.cap(g))
HAT('m_newsboy', lambda g: hats.cap(g, 'newsboy'))
HAT('m_policecap', lambda g: hats.cap(g, 'police', 'wool', badge=True))
HAT('m_cap', lambda g: hats.cap(g, 'uniform', 'wool', badge=True))
HAT('m_firehat', lambda g: hats.firehelmet(g))
HAT('m_sodahat', lambda g: hats.sodahat(g))
FACE('m_specs', lambda g: hats.glasses(g, 'wire'))
FACE('m_rounds', lambda g: hats.glasses(g, 'round', r=.021, th=.0022, mat='gloss'))
FACE('f_specs', lambda g: hats.glasses(g, 'wire', r=.02))
FACE('f_earrings', lambda g: hats.earrings(g))

# ------------------------------------------------------------------ Strangers
W('m_carapace', lambda g: stranger_coat(g), 1024, grime=.1)
W('m_carapace2', lambda g: stranger_coat(g, .2, .7, .09, 5, .08), 512, grime=.1)
W('m_carapace3', lambda g: stranger_coat(g, .14, 1.1, .13, 8, .11, mantle=True), 512, grime=.1)
W('m_bookrobe', lambda g: book_robe(g), 1024, grime=.1)
W('k_carapace', lambda g: stranger_coat(g, .2, .8, .1, 2, .09), 512, grime=.1)
HAT('m_widehat', lambda g: hats.wideawake(g))
HAT('m_widehat2', lambda g: hats.wideawake(g, .075, .1))
HAT('k_widehat', lambda g: hats.wideawake(g, .08, .11))

# ------------------------------------------------------------------ women
@wear('f_plaincoat', 512)
def _(g):
    wcoat(g, hem=.4, mat='cotton', kind='notch', lapel=.07, v=1.3, nbtn=4, stance=1.0, belt_=0, pockets='patch', flare=.07, pad=.008, inner=dict(collar_=dict(kind='round', soft=.6)))


@wear('f_furcoat', 512)
def _(g):
    wcoat(g, hem=.38, lzone=5, lmat='fur', kind='shawl', lapel=.1, nbtn=2, belt_=0, flare=.12, cuffs=.3, inner=dict(tie_=None, collar_=False, mat='satin'))


@wear('f_swingcoat', 512)
def _(g):
    wcoat(g, hem=.45, mat='tweed', cinch=0, flare=.16, drape=.95, v=1.36, nbtn=3, stance=1.15, lapel=.07, pockets='patch', paint=plaid(.1, .6), spaint=plaid(.1, .6), inner=dict(scarf=5))


@wear('f_suit', 512)
def _(g):
    skirt(g, .42, 5, flare=.03, fold=.004, ease=.01)
    wcoat(g, hem=.86, flare=.05, cinch=.02, pad=.018, v=1.24, nbtn=3, stance=1.08, skirt=.6, fold=0, lining=0, cuffs=0, cut=.05, split=None)


@wear('f_robe', 1024, grime=0)
def _(g):
    b = robe(g, .18, v=1.3, vw=.055, paint=floral(.35, .06), spaint=floral(.35, .06)); nightwear(g, b)


@wear('f_robe2', 512, grime=0)
def _(g):
    b = robe(g, .3, mat='velvet', tmat='satin', v=1.3, vw=.055, paint=quilt(.06, .6), spaint=quilt(.06, .6)); nightwear(g, b)


W('f_gown', lambda g: evening(g), 1024, grime=0)
W('f_gown2', lambda g: evening(g, mat='velvet', neck_f=1.42, neck_b=1.38, strap=(.08, .14), flare=.14, seed=3), 512, grime=0)


@wear('f_evening', 512, grime=0)
def _(g):
    b = frock(g, None, hem=.05, mat='satin', sleeves=1.9, flare=.13, fold=.02, neck_f=1.47, neck_b=1.7, belt_=2, n=10)
    pearls(g, b)


def buttons_down(g): return chain(placket(0, g.f.waist, 9, .028, .06))


W('f_dress', lambda g: frock(g, 'point', hem=.42, sleeves=1.5, belt_=2, paint=buttons_down(g), flare=.09), 512)
W('f_frock', lambda g: frock(g, 'round', 1, hem=.42, sleeves=.6, puff=.015, belt_=2, paint=floral(.8, .035), flare=.12), 512)
W('f_dots', lambda g: frock(g, 'round', 1, hem=.42, sleeves=.7, belt_=2, paint=dots(.035, .006), flare=.11, seed=2), 512)
W('f_daydress', lambda g: frock(g, 'point', hem=.4, sleeves=1.9, mat='wool', czone=0, belt_=2, paint=chain(buttons_down(g), pocket(.09, g.f.chest + .02, .08, .03)), flare=.07, seed=4), 512)


@wear('f_waitress', 512)
def _(g):
    b = frock(g, 'round', 1, hem=.42, sleeves=.55, puff=.012, flare=.08); apron(g, b, .55, 1, bib=True)


@wear('f_house', 512)
def _(g):
    b = frock(g, 'point', hem=.4, sleeves=1.2, paint=chain(plaid(.05, .5), shabby(.5)), spaint=plaid(.05, .5), flare=.08); apron(g, b, .5, 4, bib=True, paint=stains(.5))


@wear('f_cardigan', 512)
def _(g):
    skirt(g, .4, 5, flare=.07, fold=.012, n=14, sharp=.6, paint=plaid(.1, .6))
    knit(g, cardigan=True, shirt_=1, hem=1.0, ease=.02, v=1.3, paint=cables(.05, .6))


@wear('f_blouse', 512)
def _(g):
    shirt(g, 0, sleeves=.9, ease=.008); skirt(g, .42, 1, flare=.1, fold=.012, ease=.016, paint=dots(.04, .007, .8)); belt(g, g.bodice, g.f.waist - .01, .04, 2)


HAT('f_cloche', lambda g: hats.cloche(g))
HAT('f_ladyhat', lambda g: hats.ladyhat(g))
HAT('f_pillbox', lambda g: hats.pillbox(g))
HAT('f_beret', lambda g: hats.beret(g))
HAT('f_maidcap', lambda g: hats.maidcap(g))
HAT('f_fedora', lambda g: hats.fedora(g, .055, .1, tilt=4, roll=8, lift=.014))

# ------------------------------------------------------------------ children
W('k_shorts', lambda g: trousers(g, end=.85, cuff=.08, width=.01, belt_=2), 256)
W('k_trousers', lambda g: trousers(g, cuff=0, belt_=2), 256)


@wear('k_shirt', 512)
def _(g):
    b = shirt(g, sleeves=.75, open_=.4, paint=vstripes(.025, .3, .5)); braces(g, b, 2, w=.03, x=.115)


W('k_jumper', lambda g: knit(g, shirt_=1, paint=hstripes(.08, .8, .4), spaint=hstripes(.08, .8, .4)), 512)
W('k_knitvest', lambda g: knit(g, neck='v', shirt_=1, tie_=2, paint=argyle(.1, .7)), 512)
W('k_blazer', lambda g: suit(g, nbtn=3, v=1.2, pockets='patch', bmat='metal', pad=.006, lapel=.07), 512)
W('k_frock', lambda g: frock(g, 'round', 1, hem=.5, sleeves=.55, puff=.02, belt_=2, flare=.14, paint=floral(.7, .04)), 512)
W('k_pinafore', lambda g: frock(g, 'round', 1, hem=.5, sleeves=1.8, belt_=2, flare=.13, paint=plaid(.07, .7), mat='wool'), 512)
W('k_party', lambda g: frock(g, 'round', 1, hem=.48, sleeves=.55, puff=.03, belt_=2, flare=.18, mat='velvet', fold=.018), 512)
W('k_nightgown', lambda g: frock(g, 'round', 1, hem=.12, sleeves=1.9, flare=.12, ease=.02, cinch=0, drape=.9, paint=dots(.04, .004, .5)), 512, grime=0)
HAT('k_newsboy', lambda g: hats.cap(g, 'newsboy'))
W('k_bow', lambda g: hats.ribbonbow(g), 128, on='head')
