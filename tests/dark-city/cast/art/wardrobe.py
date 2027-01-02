"""The wardrobe: every garment, hat and accessory, by name. `<frame>_<name>`."""
import numpy as np
from tailor import *
import hats, hair

WEAR = {}
HAIR = {}


def wear(name, res=512, **opt):
    def deco(fn): WEAR[name] = (name[0], res, fn, opt); return fn
    return deco
def W(name, fn, res=512, **opt): WEAR[name] = (name[0], res, fn, opt)


def hair_list():
    import roster
    return sorted({c['hair'][0] for c in roster.CAST.values() if c.get('hair')})


# ------------------------------------------------------------------ bodies
for fr in 'mfk':
    W(f'{fr}_hands', lambda g: hands(g), 256, skin=1)
    W(f'{fr}_arms', lambda g: hands(g, start=-.3, n=1400), 256, skin=1)
    W(f'{fr}_forearms', lambda g: hands(g, start=.9, n=1100), 256, skin=1)
    W(f'{fr}_shoes', lambda g: shoe(g, 'oxford'), 256)
W('m_gloves', lambda g: hands(g, 0, 'leather', 1.7, grow=.0015), 256)
W('f_gloves', lambda g: hands(g, 0, 'satin', .7, 1200, grow=.0015), 256)
W('f_pumps', lambda g: shoe(g, 'heel'), 256)
W('m_boots', lambda g: shoe(g, 'boot'), 256)


# bare shoulders and chest for low necklines
W('f_decolletage', lambda g: bare(g, lambda R: (R['v'][:, 1] > g.f.Y(1.18)) & (R['leg'] < .5), tris_=2600), 512, skin=1)
W('f_chest', lambda g: bare(g, lambda R: (R['v'][:, 1] > g.f.Y(1.3)) & (R['arm'] < .3), tris_=700), 256, skin=1)
W('m_chest', lambda g: bare(g, lambda R: (R['v'][:, 1] > g.f.Y(1.36)) & (R['arm'] < .3) & (np.abs(R['v'][:, 0]) < .13), tris_=500), 256, skin=1)
W('f_legs', lambda g: bare(g, lambda R: (R['leg'] > .5) & (R['l'] > .7) & (R['v'][:, 1] > .06), 0, 'satin', 1200), 256)

# ------------------------------------------------------------------ men
W('m_trousers', lambda g: trousers(g, belt_=2), 512)
W('m_trousers_worn', lambda g: trousers(g, rumple=1.6, paint=shabby(.8), seed=3, belt_=2), 512)
W('m_shirt', lambda g: shirt(g, tie_=2), 512)
W('m_shirt_open', lambda g: shirt(g, open_=.8, rumple=1.5, seed=2), 512)
W('m_suit', lambda g: suit(g), 512)
W('m_suit3', lambda g: suit(g, vest_=4, v=1.13, nbtn=2), 512)
W('m_suit_worn', lambda g: suit(g, vest_=4, v=1.12, rumple=1.7, pad=.006, ease=.03, hem=.74, paint=shabby(1.2), spaint=shabby(1.2), seed=5, lapel=.075), 1024)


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
    tie(g, sh, ytop - .005, 1.08, 2, loose=1.)
    shirt_collar(g, sh, 1, 'cotton', gap=.25, soft=.5, spread=.7, C=24)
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


W('m_fedora', lambda g: hats.fedora(g), 256, on='head', head=1, reach=.08)
W('m_fedora2', lambda g: hats.fedora(g, .068, .115, .012, .016, tilt=6, roll=-3), 256, on='head', head=1, reach=.08)
W('m_specs', lambda g: hats.glasses(g, 'wire'), 128, on='face')
W('m_rounds', lambda g: hats.glasses(g, 'round', r=.02, th=.0032, mat='gloss'), 128, on='face')

# ------------------------------------------------------------------ Strangers
W('m_carapace', lambda g: stranger_coat(g), 1024, grime=.1)
W('m_widehat', lambda g: hats.wideawake(g), 256, on='head', head=1, reach=.08)

# ------------------------------------------------------------------ women
@wear('f_coat', 1024)
def _(g):
    b = coat(g, .4, ease=.022, drape=.7, flare=.11, cinch=.02, pad=.016, v=1.25, vw=.065, lapel=.085, kind='wide', belt_=0, nbtn=2, stance=1.2, col=(.035, .065), cuffs=.2, vent=0, breast=False, hipw=.01)
    front(g, b, g.V, g.vw, 1, tie_=None, scarf=None)


W('f_gown', lambda g: evening(g), 1024, grime=0)
W('m_undershirt', lambda g: undershirt(g), 512, grime=0)
