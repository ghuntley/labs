"""The supporting cast and the generic people who fill the world. Imported by roster.py."""
import zlib
import numpy as np
from lib import *
from human import *
from mesh import *
from closet import *
import roster as R
import groom


def jitter(name, k=.45):
    """A repeatable set of small reshaping values, so that no two faces built from one source match."""
    r = np.random.default_rng(zlib.crc32(name.encode()))
    d = {n: round(float(r.uniform(-1, 1) * k), 2) for n in ('jaw', 'chin', 'chinw', 'cheek', 'full', 'nose', 'nosew', 'noseb', 'length', 'asym', 'brow')}
    d['mirror'] = bool(r.random() < .5); return d


def cast(name, sex, height, age, src, skin=None, hair=None, mix_=None, age_=None, stubble=0., beard=None, makeup=None, wig=None, hat=None, extra=None,
         weight=0., muscle=0., race=(1, 0, 0), bulk=0., tier=0, body=None, variants=('',), frame=None, grey=0., ruddy=.15, cut=None, **fm):
    """Registers a person from a short description. extra(h, variant) adds whatever is particular to them.
    cut grows combed hair in the given colour, with options for groom.combed."""
    spec = {**macro(sex, age, race, weight, muscle, .5), **shape(**(body or {}))}
    form = {**jitter(name), **fm}
    if age_ is None: age_ = float(np.clip((age - 30) / 35, 0, 1))

    @R.person(name, sex, height, spec, src, False, frame, bulk, tier, **form)
    def _(h, v):
        h.skin(skin, .6 if skin else 1.)
        if hair or grey: h.hair(hair, grey)
        if h.quick: return
        if mix_: h.blend(mix_, .35)
        h.weather(ruddy=ruddy, age=age_, tired=.15 * age_)
        if hair and sex == 'male': h.brows(mix(h.haircol, hexc('#3a3028'), .3), .4)
        if stubble: h.stubble(mix(h.haircol, hexc('#2a201a'), .4), stubble)
        if beard: h.whiskers(beard[0], **(beard[1] if len(beard) > 1 else {}))
        if makeup: h.makeup(**makeup)
        if wig: h.wig(wig, hair)
        if extra: extra(h, v)
        if cut is not None: groom.wear(h, *groom.combed(h, h.seed, **cut), h.haircol, shade=.85)
        elif wig or getattr(h, 'nohair', False): h.haircol = (lum(h.haircol) + (h.haircol - lum(h.haircol)) * .8).astype(np.float32) * .9
        if hat: h.wearhat(*hat[:2], **(hat[2] if len(hat) > 2 else {}))
    R.heads(name, *variants)


def dress_(name, look, *steps, head='', who=None, **meta):
    R.outfit(name, look, head, who, **meta)(lambda o: [f(o) for f in steps])


def do(fn, *a, **k): return lambda o: fn(o, *a, **k)


M, F = 'male', 'female'
ASIAN, AFRICAN, MIXED = (0, 1, 0), (0, 0, 1), (.6, 0, .4)
FULL = dict(bulk=.005, drop=.006, fill_=.8)
TRIM = dict(bulk=.002, fill_=.5)
GOATEE = dict(only='goatee', fill_=1., bulk=.003)
STACHE = dict(only='stache', fill_=1., bulk=.004)
SOFT = dict(lip='#b06a64', amt=.4, blush=.4, liner=.3)
GLAM = dict(lip='#a02a30', amt=.7, blush=.5, liner=.7, shadow='#6a4a40')
FEDORA = ('fedora01', '#1e1e22', dict(band='#0e0e10'))
BLACK = do(shoes, 'shoes04')
BROWN = do(shoes, 'brown')
TUX = do(suit, '#17171b', '#eeeeea', '#121214', 'tux')

# ================================================================== family
TRACY = '#3e2a1e'


def tracy_hair(h, v):
    if v == 'rollers': h.unpin().nocards(); h.rollers()
    elif v == 'bride': h.unpin().bun(); h.bloom('#f6f2ea', 2.3, .05, .042); h.earrings('#f0ece4', .01, .005)
    else: h.wig('elvs_ashley_may_hair', TRACY)


cast('tracy', F, 1.68, 31, 'Female_Adult_07', '#c89478', TRACY, 'Female_Adult_02', makeup=SOFT, extra=tracy_hair, tier=1, variants=('', 'rollers', 'bride'), weight=-.1, cheek=.4, jaw=-.2)
dress_('tracy', 'day', do(trousers, '#3a4a66', 'punkduck_female_tight_jeans', kind='denim'), do(top, 'elvs_ruffle_sleeve_peasant_blouse_1', '#e4dccb'), do(flats, '#7a5a40'))
dress_('tracy', 'robe', do(robe, '#ece8e2', '#d8d0c4', to=.4, under='#e8c8cc'), do(flats, '#d8d0c8'), head='rollers')
dress_('tracy', 'pool', do(frock, 'toigo_camisole_dress_with_full_skirt', '#e8a040', to=.42, pattern=lambda c: blooms(c, ['#f6eedc', '#d86a40'], .08, leaf='#7a8a40')), do(flats, '#c8a070'))
dress_('tracy', 'bride', do(ballgown), do(flats, '#f0ece4'), head='bride')

cast('sid', M, 1.80, 64, 'Business_Male_07', '#c08c70', '#9a968f', 'Business_Male_04', extra=lambda h, v: h.bald(), cut=dict(recede=.012, full=1.2, part=None, lift=.8), weight=.25, ruddy=.35, jowl=.6, jaw=.4)
dress_('sid', 'day', do(jacket, '#2a2c34', '#2a8a88', '#cfc6b0'), BROWN)
dress_('sid', 'tux', TUX, do(flower), BLACK)

cast('linda', F, 1.68, 60, 'Female_Adult_14', '#cc9a80', '#9a6a48', 'Female_Adult_09', makeup=dict(lip='#a85a50', amt=.5, blush=.4), wig='elvs_short_daisy_hair', weight=.15, age_=.8)
dress_('linda', 'day', do(trousers, '#6a5a50', 'toigo_wool_pants'), do(top, 'janexx_old_female_sweater', '#b8502e', kind='knit'), do(flats, '#5a3a28'))
dress_('linda', 'gown', do(womansuit, '#d8c8a8', '#efe6d4', skirt=True), do(flower, '#f4f0e8', .1, .42), do(flats, '#c8b898'))

cast('melissa', F, 1.68, 34, 'Female_Adult_08', '#d0a088', '#6a4a34', 'Female_Adult_12', makeup=dict(lip='#b07068', amt=.3), wig='elvs_adrienne_hair', weight=-.15, tier=1, jaw=-.3, length=.3)
dress_('melissa', 'home', do(trousers, '#8a8478', 'toigo_wool_pants'), do(top, 'toigo_fisherman_sweater', '#b4a8b8', kind='knit', long=.06), do(flats, '#6a5a50'), glasses='cat')
dress_('melissa', 'party', do(frock, 'toigo_shift_dress', '#3a3c44', pattern=lambda c: c.dots('#b8b8bc', .018, .28, amt=.8)), do(flats, '#1c1c1e'), glasses='cat')

cast('stephanie', F, 1.70, 34, 'Female_Adult_01', '#c89478', '#b08a58', 'Female_Adult_15', makeup=GLAM, wig='elvs_ashley_may_hair', weight=-.1)
dress_('stephanie', 'party', do(frock, 'mindfront_f_dress_01', '#1a1a1e', kind='satin', to=.45), do(flats, '#1a1a1a'))

# ================================================================== Vegas
JADE = '#c0a070'
cast('jade', F, 1.70, 32, 'Female_Adult_15', '#c8947a', JADE, 'Sports_Female_01', makeup=dict(lip='#b0605a', amt=.5, blush=.5, liner=.5), wig='elvs_adrienne_hair', weight=-.1, tier=1, variants=('', 'glam'),
     extra=lambda h, v: v == 'glam' and (h.makeup(**GLAM), h.earrings('#e0e0e8', .02, .006)))
dress_('jade', 'day', do(trousers, '#4a5a78', 'punkduck_female_tight_jeans', kind='denim'), do(top, 'elvs_ruffle_sleeve_peasant_blouse_1', '#7fb0b8', pattern=lambda c: blooms(c, ['#f4f0e6'], .05, amt=.8)), do(flats, '#8a6a50'))
dress_('jade', 'glamour', do(frock, 'toigo_halter_dress_midi', '#a01c28', kind='satin', to=.08, flare=.5, stiff=.5), do(flats, '#1a1a1a'), head='glam')

cast('chow', M, 1.68, 38, 'Male_Adult_10', '#c09070', '#141210', 'Business_Male_02', race=ASIAN, weight=-.25, tier=1, stubble=.1, cheek=.5, jaw=.2, ruddy=0)
CHOW = dict(shades='aviator')


def chow_suit(o):
    c = suit(o, '#b08a3a', '#1c1a1c', None, 'open', legs='#e8e2d4'); c.dye('#b08a3a', c.roles['coat'], .7, rough=.55); pocket_square(o, '#a01c28'); shoes(o, 'shoes04', '#e8e2d4')


def chow_robe(o):
    shorts(o, '#2a3a6a', long=.16)
    robe(o, '#ecebe6', '#b89a50', to=.55, flare=.2, under='#f4f4f0', rumple=.6, crease=.8, wear=.5, stains=1)
    shoes(o, 'toigo_mj_cloth_shoes', '#f0f0f0', None, 'knit')


dress_('chow', 'suit', chow_suit, **CHOW)
dress_('chow', 'robe', chow_robe, **CHOW)

cast('thug1', M, 1.80, 38, 'Male_Adult_09', '#b88868', '#141210', 'Male_Adult_10', race=ASIAN, weight=.5, muscle=.8, bulk=.3, stubble=.3, jaw=.8, full=.6, neck=.8, ruddy=0)
dress_('thug1', 'suit', do(suit, '#1c1c20', '#1e1e22', None, 'open'), BLACK, shades='wayfarer')
cast('thug2', M, 1.78, 42, 'Business_Male_02', '#c09474', '#1a1614', 'Male_Adult_09', race=ASIAN, weight=.1, muscle=.6, beard=('#1a1614', GOATEE), ruddy=0)
dress_('thug2', 'suit', do(suit, '#2a2c32', '#6a1c24', None, 'open'), BLACK, shades='wayfarer')

cast('otherdoug', M, 1.80, 36, 'Male_Adult_12', None, '#141210', 'Business_Male_05', race=AFRICAN, beard=('#141210', TRIM), tier=1, ruddy=0, muscle=.3)
od = R.garment('otherdoug', 'casual', lambda o: (jeans(o, '#2c3444'), polo(o, '#e8e8e4', tucked=False), o.lift(o.cloth[-1], o.cloth[0], .006), sneakers(o, '#eeeeee')))
R.wear('otherdoug', 'casual', 'otherdoug', od); R.wear('otherdoug', 'hooded', 'otherdoug', od, marks=dict(hood=1))

# The Champ is invented: a broad, grizzled ex-heavyweight in velour.
cast('champ', M, 1.80, 50, 'Business_Male_05', '#a87858', '#6a6662', 'Male_Adult_12', race=(.5, 0, .5), weight=.5, muscle=1., bulk=.45, tier=1,
     body=dict(measure_shoulder_dist=.6, torso_muscle_pectoral=.6, measure_neck_circ=.8, torso_vshape=.5), beard=('#8a8682', dict(bulk=.006, drop=.008, fill_=.9)),
     jaw=1., brow=1., nosew=.8, nose=-.3, neck=1.2, width=.6, ruddy=.1, extra=lambda h, v: h.hair('#8a8682'))
dress_('champ', 'track', do(tracksuit, '#5a1a3a', '#e0c070'), do(sneakers, '#eeeeee'), lambda o: o.necklace('#e0b850', .14, .006, '#e0b850'))

cast('leonard', M, 1.88, 48, 'Male_Adult_12', '#6a4632', '#141210', 'Male_Adult_04', race=AFRICAN, weight=.6, muscle=.7, bulk=.5, tier=1, beard=('#141210', GOATEE), hat=FEDORA, jaw=.8, full=.6, neck=.8, ruddy=0, mirror=True)
dress_('leonard', 'suit', do(suit, '#1e1e22', '#e8e8e4', '#1a1a1e', 'double'), BLACK)
cast('bodyguard', M, 1.95, 40, 'Business_Male_04', '#c89880', mix_='Business_Male_06', extra=lambda h, v: (h.bald(), h.whiskers('#4a3a2c', **GOATEE)), weight=.6, muscle=1., bulk=.5, jaw=1., neck=1.2, brow=.8)
dress_('bodyguard', 'suit', do(suit, '#18181c', '#18181c', '#18181c', 'tie'), BLACK, shades='wayfarer', marks=dict(shades=1))

# ================================================================== officials and staff
cast('franklin', M, 1.88, 45, 'Business_Male_06', '#a87a5c', '#1a1614', 'Male_Adult_14', race=(.7, 0, .3), weight=.8, muscle=.6, bulk=.6, tier=1, beard=('#1a1614', STACHE), full=.8, jowl=.6, jaw=.8, neck=.8)
dress_('franklin', 'uniform', do(uniform, '#1c2230', '#181c28', '#14161c'))
cast('garden', F, 1.70, 40, 'Female_Adult_09', '#b08468', '#2a1e18', 'Business_Female_04', race=(.7, .1, .2), weight=.15, muscle=.5, tier=1, jaw=.4, makeup=dict(lip='#9a5a54', amt=.3))
dress_('garden', 'uniform', do(uniform, '#1c2230', '#181c28', '#14161c'))
cast('foltz', M, 1.80, 45, 'Police_Male_07', '#c89880', '#2a201a', 'Male_Adult_13', weight=.3)
dress_('foltz', 'uniform', do(uniform, '#1c2230', '#181c28', None, short=True))

cast('eddie', M, 1.78, 45, 'Male_Adult_07', '#b88868', '#2a201a', 'Male_Adult_05', weight=.3, tier=1, beard=('#2e241c', dict(bulk=.004, drop=.004, fill_=.7)), full=.4)
dress_('eddie', 'suit', do(casual, '#c8b898', '#4a4038', short=True, pattern=lambda c, m: (c.stripes('#6a4a34', .03, .3, True, m, .8), c.stripes('#8a3a2a', .06, .12, True, m, .7))), lambda o: o.belt('#3a281c', y=.085), BROWN)

cast('assistant', F, 1.68, 27, 'Female_Adult_12', '#c89880', '#4a3022', 'Female_Adult_03', makeup=SOFT)
dress_('assistant', 'dress', do(frock, 'mindfront_f_dress_11', '#8a6a9a'), do(tag, -.09, .42), do(flats, '#3a2a30'))

cast('valsh', M, 1.80, 52, 'Medical_Male_03', '#c89880', '#5a4232', 'Male_Adult_13', weight=.2, grey=.1, cut=dict(recede=.02, full=1.1))
dress_('valsh', 'coat', do(labcoat), do(stethoscope), BLACK)
cast('felix', M, 1.72, 68, 'Male_Adult_03', '#c89888', None, 'Male_Adult_05', weight=.3, age_=1.)
dress_('felix', 'gown', do(patient), do(shoes, 'toigo_mj_cloth_shoes', '#c8d0d8', None, 'knit'), marks=dict(bracelet=1))

cast('lisa', F, 1.68, 28, 'Female_Adult_03', '#b88868', '#1e1814', 'Female_Adult_05', race=(.6, .2, .2), makeup=dict(lip='#a04848', amt=.5, liner=.5, blush=.3), weight=-.1)
dress_('lisa', 'uniform', do(womansuit, '#1e2438', '#a8c0dc', skirt=True), do(tag, -.09, .42), do(flats, '#141416'))
cast('valet', M, 1.78, 30, 'Male_Adult_02', '#c09070', '#2a201a', 'Sports_Male_02', stubble=.2)
dress_('valet', 'uniform', do(trousers, '#1e1e22'), do(vest, '#7a1c22', '#ecece8', bow='#141416'), do(tag, -.1, .38), BLACK)
cast('tailor', M, 1.70, 50, 'Male_Adult_13', '#c89880', '#6a5a50', 'Male_Adult_14', weight=.1, grey=.5)
dress_('tailor', 'vest', do(trousers, '#4a4a50'), do(vest, '#5a5048', '#e8e4dc', tie='#6a2a2a'), do(tape), BROWN, glasses='wire')

cast('neeco', M, 1.80, 26, 'Sports_Male_02', '#c89880', '#6a4a30', 'Male_Adult_16', stubble=.3, hat=('toigo_maga_hat', '#3a4a6a', dict(contrast=.15, lift=.012)))
dress_('neeco', 'casual', do(pair, '#5a6a4a', '#8a7a60', 'male_casualsuit04'), do(sneakers, '#5a5a60'))
cast('minister', M, 1.80, 68, 'Male_Adult_05', '#c89880', None, 'Male_Adult_03', weight=.2, age_=.9)
dress_('minister', 'suit', do(suit, '#2a2a2e', '#eeeeea', '#8a8a90', 'tie'), do(flower), BLACK, glasses='wire')

cast('dealer', M, 1.78, 35, 'Sports_Male_04', '#c09070', '#2a201a', 'Police_Male_06', mirror=True)
dl = R.garment('dealer', 'vest', lambda o: (trousers(o, '#1a1a1e'), vest(o, '#1e1e24', '#eeeeea', bow='#7a1a20'), tag(o, -.1, .38), shoes(o, 'shoes04')))
cast('dealer2', M, 1.78, 40, 'Business_Male_05', None, '#141210', race=MIXED, frame='dealer')
cast('dealer3', M, 1.78, 30, 'Male_Adult_11', None, '#6a4a30', frame='dealer')
R.CAST['dealer'] = {'vest': [dict(h=h, b=dl) for h in ('dealer', 'dealer2', 'dealer3')]}

cast('pitboss', M, 1.82, 48, 'Male_Adult_01', '#c09078', '#3a3430', 'Business_Male_06', weight=.3, grey=.4, jaw=.5)
dress_('pitboss', 'suit', do(suit, '#3a3a40', '#e8e8e4', '#8a6a2a', 'tie2'), do(tag, .1, .4), BLACK)

cast('oddball', M, 1.85, 45, 'Male_Adult_14', '#d0a088', '#7a5a40', 'Sports_Male_01', weight=1., muscle=-.2, bulk=.9, body=dict(stomach_pregnant=.8, measure_waist_circ=.8),
     beard=('#7a5a40', STACHE), full=1.5, jowl=1.4, width=1., neck=1.2, ruddy=.6, hat=('mindfront_fishing_hat_01', '#c8b890', dict(lift=.012)))
dress_('oddball', 'tourist', do(shorts, '#a89878', long=.08), do(shirt, '#2a8a7a', short=True, loose=.08, pattern=lambda c: blooms(c, ['#f0c040', '#f07050', '#f4f0e0'], .09, leaf='#1e5a4a')),
       do(fannypack, '#c04a30'), do(sneakers, '#eeeeee'), glasses='thick')


# ================================================================== everyone else
# Generic people share a frame per build. Heads, bodies and dyes mix at runtime by seed.
def extra_(name, sex, src, frame=None, **k):
    base_ = dict(m1=(1.80, 35), f1=(1.68, 32), k1=(1.30, 9), t1=(1.65, 16), t2=(1.65, 16))[frame or name]
    cast(name, sex, base_[0], k.pop('age', base_[1]), src, frame=frame or name, **k)


def many(who, look, *groups):
    """groups: (heads, bodies, meta)."""
    R.CAST.setdefault(who, {})[look] = [dict(h=h.split(), b=b if isinstance(b, list) else [b], **m) for h, b, m in groups]


MEN = 'm1 m2 m3 m4 m5 m6'
extra_('m1', M, 'Male_Adult_08', hair='#5a4030', stubble=.3)
extra_('m2', M, 'Male_Adult_04', 'm1', beard=('#141210', TRIM), ruddy=0)
extra_('m3', M, 'Male_Adult_11', 'm1', hair='#8a5a34', beard=('#7a4a2a', FULL))
extra_('m4', M, 'Business_Male_02', 'm1', skin='#c09878', hair='#1a1614', ruddy=0, mirror=True)
extra_('m5', M, 'Male_Adult_16', 'm1', hair='#a88858')
extra_('m6', M, 'Business_Male_05', 'm1', skin='#9a6c50', stubble=.4, mirror=True)
OLDM = 'o1 o2 o3'
extra_('o1', M, 'Male_Adult_03', 'm1', age=68, mirror=True)
extra_('o2', M, 'Business_Male_07', 'm1', age=66, extra=lambda h, v: (h.bald(), h.whiskers('#a8a49e', **STACHE)), mirror=True)
extra_('o3', M, 'Gardener_Male_01', 'm1', age=64, hair='#8a8680', mirror=True)

WOMEN = 'f1 f2 f3 f4 f5 f6'
extra_('f1', F, 'Female_Adult_05', makeup=SOFT)
extra_('f2', F, 'Business_Female_01', 'f1', makeup=dict(lip='#7a3a34', amt=.4, liner=.4), ruddy=0)
extra_('f3', F, 'Female_Party_01', 'f1', makeup=SOFT)
extra_('f4', F, 'Sports_Female_02', 'f1', makeup=SOFT, ruddy=0)
extra_('f5', F, 'Female_Party_02', 'f1', makeup=SOFT)
extra_('f6', F, 'Female_Adult_13', 'f1', hair='#a86a40', makeup=SOFT)
OLDW = 'w1 w2 w3'
extra_('w1', F, 'Business_Female_02', 'f1', age=66, hair='#b8b4ac', makeup=dict(lip='#a86a64', amt=.4), age_=1.)
extra_('w2', F, 'Female_Adult_09', 'f1', age=66, hair='#8c8884', wig='elvs_wavy_bob', makeup=dict(lip='#a05a5a', amt=.5), age_=1., mirror=True)
extra_('w3', F, 'Medical_Female_01', 'f1', age=64, skin='#8a6048', hair='#9a9692', wig='elvs_short_daisy_hair', age_=1., ruddy=0)

BRIGHT = ['#c8483a', '#3a78b0', '#e0a83a', '#4a9a6a', '#e07a9a', '#7a5aa8', '#e8e4dc', '#e87a3a']
MUTED = ['#5a6a7a', '#7a3a34', '#4a5a44', '#8a7a64', '#3a3e4a', '#a8a49a', '#6a5a7a', '#b08a5a']
LEGS = ['#2e3440', '#6a604e', '#a89878', '#3a3a3c', '#4a4036']
SUITS_ = ['#23262e', '#3a3e48', '#1e2a44', '#5a5a5e', '#6a5e50', '#2a2a2c']
TIES = ['#8a1e28', '#2a4a8a', '#c8a040', '#3a6a4a', '#7a4a8a', '#c87a8a']
PARTY = ['#8a2a3a', '#2a5a7a', '#3a7a6a', '#c88a9a', '#6a4a8a', '#d8a060', '#2a2c3a', '#e0c8b0']


def G(frame, bid, *steps): return R.garment(frame, bid, lambda o: [f(o) for f in steps])


def tucked(o, col, legs, tie=None, short=False, **k):
    l = trousers(o, legs); s = shirt(o, col, tucked=True, tie=tie, short=short, **k); o.tuck(s, l, .004); o.belt('#1e1a18', y=.09); return s


m_tee = G('m1', 'tee', do(pair, 1, None, 'male_casualsuit04'), do(sneakers, '#c8c8c8'))
m_long = G('m1', 'long', do(pair, 1, 2, 'male_casualsuit02'), do(sneakers, '#4a4a50'))
m_jack = G('m1', 'jack', do(jacket, 1, '#c8c4bc', None), BROWN)
m_tour = G('m1', 'tour', do(shorts, 2), do(shirt, 1, short=True, loose=.06, pattern=lambda c: blooms(c, ['#f4f0e4', '#e8c860'], .08, leaf='#3a6a4a')), do(sneakers, '#e0e0e0'))
m_tour2 = G('m1', 'tour2', do(shorts, 2), do(polo, 1, [(.3, .33, '#e8e8e8')], tucked=False), lambda o: o.lift(o.cloth[-1], o.cloth[0], .006), do(fannypack), do(sneakers, '#e0e0e0'))
m_gamb = G('m1', 'gamb', do(suit, 1, 2, None, 'open'), BLACK)
m_gamb2 = G('m1', 'gamb2', do(pair, 1, 2, 'male_casualsuit03', flat=.3, kind='cloth'), BROWN)
m_work = G('m1', 'work', do(pair, 1, '#3a4458', 'male_casualsuit04'), do(hivis), do(shoes, 'shoes03'))
m_work2 = G('m1', 'work2', do(pair, 1, '#6a6048', 'male_casualsuit03', kind='cloth', pattern=lambda c, m: c.plaid('#707070', '#a0a0a0', .08, m, .5)), do(shoes, 'shoes03'))
m_old = G('m1', 'old', do(trousers, 2), do(top, 'mindfront_knitted_sweater_01', 1, kind='knit'), BROWN)
m_old2 = G('m1', 'old2', do(casual, 1, 2, pattern=lambda c, m: c.plaid('#6a6a6a', '#a0a0a0', .07, m, .5)), BROWN)
m_guest = G('m1', 'guest', do(cheap_suit, 1, '#e8e8e4', 2), BLACK)
m_guest2 = G('m1', 'guest2', do(suit, 1, '#e8e8e4', 2, 'tie'), do(flower), BLACK)
m_clerk = G('m1', 'clerk', do(tucked, 1, '#2a2c32', '#2a3a5a'), do(tag, -.1, .4), BLACK)
m_clerk2 = G('m1', 'clerk2', do(trousers, '#2a2c32'), do(vest, 1, '#e8e8e4', tie='#3a3a44'), do(tag, -.1, .38), BLACK)

many('man', 'casual', (MEN, [m_tee, m_long, m_jack], dict(t1=MUTED + BRIGHT[:3], t2=LEGS)))
many('man', 'tourist', (MEN, [m_tour, m_tour2], dict(t1=BRIGHT, t2=['#b0a080', '#7a7466', '#4a5468', '#c8c0a8'])))
many('man', 'gambler', (MEN + ' o1', [m_gamb], dict(t1=SUITS_, t2=['#c8d4e4', '#e8e4dc', '#6a4a7a', '#2a2a2e', '#b88a8a'])), (MEN, [m_gamb2], dict(t1=MUTED, t2=LEGS)))
many('man', 'worker', (MEN, [m_work, m_work2], dict(t1=['#5a5e66', '#e0e0dc', '#3a4a6a', '#7a3a30'])))
many('man', 'old', (OLDM, [m_old, m_old2], dict(t1=['#7a6a58', '#5a6a7a', '#8a4a3a', '#a8a08a', '#4a5a4a'], t2=['#8a8070', '#4a4a50', '#b0a488'], manner='old')))
many('man', 'guest', (MEN + ' o1 o3', [m_guest, m_guest2], dict(t1=SUITS_, t2=TIES)))
many('man', 'clerk', (MEN, [m_clerk], dict(t1=['#e4e6ea', '#b8c8dc', '#d8d0c0'])), (MEN, [m_clerk2], dict(t1=['#2a2c34', '#5a1e24', '#2a3a30'])))


def ftee(o): pair(o, 1, None, 'female_casualsuit01')


f_tee = G('f1', 'tee', ftee, do(sneakers, '#d8d8d8'))
f_knit = G('f1', 'knit', do(trousers, 2, 'toigo_wool_pants'), do(top, 'toigo_fisherman_sweater', 1, kind='knit', long=.05), do(flats, '#4a3a30'))
f_blouse = G('f1', 'blouse', do(pair, 1, 2, 'female_elegantsuit01', kind='cloth'), do(flats, '#1e1c1c'))
f_tour = G('f1', 'tour', do(frock, 'toigo_camisole_dress_with_full_skirt', 1, to=.45, pattern=lambda c: c.dots('#f0f0f0', .05, .2)), do(flats, '#c8a070'))
f_tour2 = G('f1', 'tour2', do(pair, 1, None, 'female_casualsuit02'), do(sneakers, '#e8e8e8'))
f_gamb = G('f1', 'gamb', do(frock, 'punkduck_black_cocktail_dress', 1, kind='satin'), do(flats, '#1a1a1a'))
f_nurse = G('f1', 'nurse', do(scrubs, 1), do(sneakers, '#e8e8e8'))
f_old = G('f1', 'old', do(trousers, 2, 'toigo_wool_pants'), do(top, 'janexx_old_female_sweater', 1, kind='knit'), do(flats, '#5a4a40'))
f_old2 = G('f1', 'old2', do(womansuit, 1, '#ece6dc', skirt=True), do(flats, '#5a4a40'))
f_guest = G('f1', 'guest', do(frock, 'mindfront_f_dress_02', 1, kind='satin'), do(flats, '#2a2424'))
f_guest2 = G('f1', 'guest2', do(frock, 'toigo_keyhole_neck_dress', 1, to=.35, kind='satin'), do(flats, '#2a2424'))
f_maid = G('f1', 'maid', do(frock, 'toigo_halter_dress_midi', '#c8a0a8', kind='satin', to=.06, flare=.6, stiff=.5), do(flats, '#c8b0a0'))

many('woman', 'casual', (WOMEN, [f_tee], dict(t1=BRIGHT + MUTED[:3])), (WOMEN, [f_knit, f_blouse], dict(t1=MUTED + BRIGHT[:5], t2=LEGS)))
many('woman', 'tourist', (WOMEN, [f_tour, f_tour2], dict(t1=BRIGHT)))
many('woman', 'gambler', (WOMEN, [f_gamb, f_guest], dict(t1=['#1e1e24', '#8a1a2a', '#2a3a7a', '#b08a40', '#2a6a5a'])), ('w1 w2', [f_old2], dict(t1=['#7a3a5a', '#3a4a7a'])))
many('woman', 'nurse', (WOMEN, [f_nurse], dict(t1=['#4a7aa8', '#3a8a8a', '#6a5a9a', '#a85a7a'])))
many('woman', 'old', (OLDW, [f_old, f_old2], dict(t1=['#8a6a8a', '#6a8a9a', '#b89a7a', '#8a4a4a', '#7a8a6a'], t2=['#6a645c', '#3a3a44', '#a89c88'], manner='old')))
many('woman', 'guest', (WOMEN + ' w1', [f_guest, f_guest2], dict(t1=PARTY)))
many('woman', 'bridesmaid', ('f1 f2 f3 f4', [f_maid], {}))

# children and students
extra_('k1', M, 'Male_Child_01', hair='#5e4630', ruddy=.2)
extra_('k2', M, 'Male_Child_02', 'k1', ruddy=0)
extra_('k3', F, 'Female_Child_01', 'k1', hair='#6a4a30')
extra_('k4', F, 'Female_Child_01', 'k1', skin='#a87858', hair='#1e1612', mirror=True, ruddy=0)
k_boy = G('k1', 'boy', do(shorts, 2), do(tee, 1, pattern=lambda c: c.stripes('#e8e8e8', .06, .4)), do(sneakers, '#c84a3a'))
k_girl = G('k1', 'girl', do(frock, 'mindfront_f_dress_11', 1, to=.45, flare=.2, pattern=lambda c: c.dots('#f0f0f0', .04, .22)), do(flats, '#e8e0e0'))
k_suit = G('k1', 'suit', do(cheap_suit, '#23283a', '#eeeeea', '#3a5a8a'), BLACK)
many('kid', 'boy', ('k1 k2', k_boy, dict(t1=BRIGHT, t2=LEGS)))
many('kid', 'girl', ('k3 k4', k_girl, dict(t1=['#d87a9a', '#7a9ad8', '#e0b84a', '#8a6ab8'], f=1)))
many('kid', 'suit', ('k1', k_suit, {}))

extra_('t1', M, 'Male_Adult_16', age=16, hair='#5a4030', age_=0, full=.4, jaw=-.4, nose=-.3)
extra_('t3', M, 'Male_Adult_12', 't1', age=16, age_=0, full=.4, jaw=-.4, ruddy=0, mirror=True)
extra_('t2', F, 'Female_Adult_17', age=16, age_=0, full=.3)
extra_('t4', F, 'Female_Adult_11', 't2', age=16, age_=0, ruddy=0, full=.3)
t_m = G('t1', 'school', do(pair, 1, None, 'male_casualsuit04'), do(backpack, '#3a5a8a'), do(sneakers, '#e0e0e0'))
t_m2 = G('t1', 'hood', do(jeans), do(top, 'elvs_hooded_sweat_jacket1', 1, kind='knit'), do(sneakers, '#3a3a40'))
t_f = G('t2', 'school', do(pair, 1, None, 'female_casualsuit01'), do(backpack, '#8a3a5a'), do(sneakers, '#e8e8e8'))
t_f2 = G('t2', 'knit', do(trousers, '#3a4a66', 'punkduck_female_tight_jeans', kind='denim'), do(top, 'toigo_fisherman_sweater', 1, kind='knit', long=.05), do(sneakers, '#e8e8e8'))
many('teen', 'school', ('t1 t3', [t_m, t_m2], dict(t1=BRIGHT + MUTED[:4])), ('t2 t4', [t_f, t_f2], dict(t1=BRIGHT + MUTED[:4], f=1)))
