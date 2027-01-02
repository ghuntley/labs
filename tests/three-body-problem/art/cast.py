"""The cast. python cast.py [name ...]"""
import sys, zlib
from multiprocessing import Pool
import numpy as np
from figure import *
from wardrobe import *
import faces as F
import groom as H
import portrait as PT

CAST = {}
def who(f): CAST[f.__name__] = f; return f

# heads
M9, M10, MB2 = 'Male_Adult_09', 'Male_Adult_10', 'Business_Male_02'
# heads whose hair is dyed dark: a low bun, a high bun, a ponytail, a bob, a short tail
BUN, KNOT, TAIL, BOB, TIED = 'Female_Adult_09', 'Female_Adult_07', 'Business_Female_04', 'Female_Adult_05', 'Medical_Female_02'
CREW, THIN = 'Male_Adult_08', 'Male_Adult_14'  # cropped and receding
DYED = (BUN, KNOT, TAIL, BOB, TIED, CREW, THIN)
# plain bodies to dress
SHIRT, KNIT, JACKET, SUIT, FATIGUE, OVERALL, GOWN = 'Male_Adult_14', 'Male_Adult_02', 'Male_Adult_07', 'Business_Male_02', 'Military_Male_05', 'Gardener_Male_01', 'Male_Adult_15'
FSHIRT, FCARD, FJACK, FSUIT, FCOAT = 'Female_Adult_09', 'Female_Adult_14', 'Female_Adult_07', 'Business_Female_01', 'Medical_Female_02'
WORK, FWORK = 'Medical_Male_02', 'Medical_Female_03'  # a loose work suit with modelled pockets
OLIVE = '#4f5a36'


def seed(n): return zlib.crc32(n.encode()) % 10000


# The invented face each person wears (src/faces). A leading ~ mirrors it; options follow.
FACES = {
    'wang': 'wang', 'wanggame': 'wang', 'wanglab': 'wang', 'shi': 'shi', 'ding': 'ding', 'chang': 'chang', 'major': 'major', 'shen': 'shen',
    'wei': 'wei', 'pan': 'pan', 'sha': ('sha', {'shape': 1.1}), 'wife': 'wife', 'cop': 'cop', 'xu': 'xu', 'labdir': ('~cadre', {'tone': .5}), 'interrogator': 'interrogator',
    'ye': 'ye', 'yecorps': 'ye', 'yebase': 'ye', 'yemid': 'yemid', 'yeold': 'yeold', 'zhetai': 'zhetai', 'shao': 'shao', 'shaoold': ('shao', {'age': .6}),
    'ruan': ('~lihua', {}), 'guard': 'guard', 'guardm': 'guardm', 'yang': 'yang', 'lei': ('lei', {'shape': 1.1}), 'bai': 'bai', 'magang': 'magang', 'cadre': 'cadre',
    'cmdr': 'cmdr', 'lihua': 'lihua', 'soldier67': ('~major', {}), 'corpsf': ('~xu', {}), 'hunter': 'hunter', 'feng': 'feng',
    'rg1': 'rg1', 'rg2': ('rg2', {'tone': .35}), 'rg3': ('~guard', {'age': .5}), 'chief': ('~hunter', {}),
    'evans': 'evans', 'evans2': 'evans', 'stanton': 'stanton',
    'philo': ('~zhetai', {}), 'writer': 'writer', 'coder': 'coder', 'exec_': ('~lei', {'age': .3}), 'journo': 'journo', 'maiden': 'maiden',
    'civm': ('~coder', {}), 'civm2': ('~interrogator', {}), 'civf': ('~maiden', {}), 'civf2': ('~wife', {}), 'agent': 'wang2',
    'wen': 'wen', 'follower': 'follower', 'zhou': 'pan', 'fuxi': ('~abbot', {}), 'mozi': 'mozi', 'pope': 'pope', 'aristotle': 'aristotle',
    'galileo': 'galileo', 'vinci': 'vinci', 'abbot': ('abbot', {'clear': True}), 'newton': 'newton', 'neumann': 'neumann', 'qin': 'qin',
    'astro': ('~cmdr', {}), 'qinsoldier': ('~guardm', {}), 'einstein': 'einstein', 'envoy': ('~wang2', {}),
}
NOW = [None]


def man(head, body=SHIRT, size=640, scale=1.0, years=0., vary=None, race='asian', tone=None, short=False, **kw):
    return person(Fig(body, head, size, scale=scale, facefirst=NOW[0] in FACES), years, vary, race, tone, kw, short)


def woman(head, body=FSHIRT, size=640, scale=1.0, years=0., vary=None, race='asian', tone=None, short=False, **kw):
    return person(Fig(body, head, size, female=True, scale=scale, facefirst=NOW[0] in FACES), years, vary, race, tone, kw, short)


def person(f, years, vary, race, tone, kw, short=False):
    dyed = f.h.name in DYED and race == 'asian'
    if dyed: H.tidy(f)
    if dyed or race != 'asian': f._hm = H.any_hair(f)
    else: F.hairmask(f)
    f.years = years
    spec = F.random_face(seed(vary), .5) if vary else {}
    spec.update(kw)
    if years: spec.setdefault('old', years * .5); spec.setdefault('bags', years * .4)
    worn = FACES.get(NOW[0])
    if worn:
        name, opt = (worn, {}) if isinstance(worn, str) else worn
        opt = dict(opt); age = opt.pop('age', 0.)
        # the portrait brings its own proportions; the hand shaping adds depth and bulk
        spec = {k: v * (.9 if k in ('fat', 'full', 'round', 'jowl', 'nosed', 'nosel', 'chin') else .5) for k, v in spec.items() if k not in ('eyes', 'tilt', 'browup')}
        if spec or years: F.shape(f, spec, years * .3, race)
        PT.wear(f, name.lstrip('~'), flip=name.startswith('~'), **opt)
        if age: F.age(f, age, race)
        if dyed: F.hair(f, '#1e1a18')
    elif spec or years: F.shape(f, spec, years * .6, race)
    if short and f.h.name == M9: H.crop(f)
    if tone: F.tone(f, *tone) if isinstance(tone[0], tuple) else F.tone(f, tone)
    return f


def youth(body, size=512, scale=1.08, female=False, **kw):
    """A teenager, from a child's body grown a little in the limbs."""
    f = Fig(body, None, size, female=female, scale=scale)
    f._hm = H.scalp_mask(f); H.dye_scalp(f, '#1a1614')
    F.lineage(f, amt=.7); eyes(f, '#6a4a34', gain=1.5)
    if kw: F.shape(f, kw)
    f.grown = dict(limb=1.06, thin=1, trunk=1.02, hand=1, neck=1.05)
    return f


def tiezone(f):
    g = G(f); return g['front'] & g['body'] & (g['ax'] < .035 + np.maximum(0, .8 - g['t']) * .02) & (g['t'] > .35)


def original(f, col=None, lim=.4, tie=None):
    """Recolour the dark cloth of a suit, leaving shirt and tie."""
    g = G(f); c = f.body.tex[..., :3]
    m = (g['top'] | g['legs']) & (lum(c) < lim)
    tz = tiezone(f) & (lum(c) < .6) & (g['ax'] < .03)
    f.dye(m & ~tz if tie else m, col, 1, flat=.4)
    if tie: cloth_on(f, tz, tie, .6, .5, .01)


HEMS = {SHIRT: .27, KNIT: .08, JACKET: -.06, 'Male_Adult_20': .03, FCARD: -.07, 'Male_Adult_08': -.02, 'Male_Adult_11': .02}


def upper(f, hem=-.1):
    """Texels of the top garment, told from the trousers by colour where the two meet."""
    if hasattr(f, '_upper'): return f._upper
    g = G(f); c = f.body.tex[..., :3]; hem = HEMS.get(f.b.name, hem)
    ch = c / (c.sum(-1, keepdims=True) + .05); feat = np.dstack([ch[..., 0] * 3, ch[..., 2] * 3, lum(c)])
    a = np.median(feat[g['body'] & g['back'] & (np.abs(g['t'] - (hem + .25)) < .08)], 0)
    b = np.median(feat[g['body'] & (np.abs(g['t'] - (hem - .4)) < .1)], 0)
    near = np.linalg.norm(feat - a, axis=-1) < np.linalg.norm(feat - b, axis=-1)
    band = .3 if f.b.name == FCARD else .12
    m = g['body'] & ((g['t'] > hem + band) | ((g['t'] > hem - band) & near))
    k = np.ones((5, 5), np.uint8)
    m = cv2.morphologyEx(cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, k), cv2.MORPH_CLOSE, k) > 0
    f._upper = (m & g['body']) | g['arms']
    return f._upper


def shoes(f, col='#1e1a18'):
    g = G(f); f.dye(g['feet'] | (g['body'] & (g['leg'] < .02)), col, .8, rough=.5, flat=.6)


def legs(f, col, hem=-.1, shoe='#1e1a18'):
    g = G(f); cloth_on(f, g['body'] & ~upper(f, hem), col, .8)
    if shoe: shoes(f, shoe)


def top(f, col, hem=-.1, keep=.8, rough=.85):
    cloth_on(f, upper(f, hem), col, keep, rough)


def jacket(f, col, shirt=None, rough=.5, hem=-.15):
    """An open jacket over a shirt, on the jacket body."""
    g = G(f); c = f.body.tex[..., :3]
    up = upper(f, hem)
    inner = up & g['front'] & (g['ax'] < .09) & ((c[..., 0] - c[..., 2]) > .06)
    inner = cv2.morphologyEx(inner.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    cloth_on(f, up & ~inner, col, .9, rough, .02)
    if shirt: cloth_on(f, inner, shirt, .8, .85, .02)
    return g


TAN = ((.9, .86, .82), .95)


# ---------------------------------------------------------------- the present
WANG = dict(long=.25, chin=.2, cheek=.3, fat=-.2, years=.2)


@who
def wang():
    f = man(MB2, JACKET, 1024, 1.0, **WANG)
    jacket(f, '#3b4250', '#c8ccd0', .8); legs(f, '#2e3036', -.15)
    return f


def traveller(f, col='#6a5a48', trim='#2e2620'):
    robe(f, col, trim, '#3a2c22', sleeve=.025, length=.6, flare=.08, inner='#b8b0a0', wear=.15)
    g = G(f); f.dye(g['body'] & (g['leg'] < .45), '#2a2018', .7, rough=.5, flat=.6)
    f.grime(.2)


@who
def wanggame():
    f = man(MB2, SHIRT, 768, 1.0, **WANG)
    traveller(f, '#5c6470', '#262a32'); return f


@who
def wanglab():
    f = man(MB2, 'Medical_Male_03', 768, 1.0, **WANG); return f


@who
def shi():
    f = man(M10, JACKET, 1024, 1.02, square=.6, fat=.5, jaw=.6, nose=.5, years=.45)
    f.bulk(1.14, .035, 1.25)
    jacket(f, '#3e2c22', '#55554e', .5); legs(f, '#2c3240', -.15, '#2a2018'); f.grime(.15)
    return f


@who
def ding():
    f = man(M10, 'Male_Adult_08', 768, 1.01, long=.35, fat=-.5, full=-.5, cheek=.5, years=.2)
    f.bulk(.95, 0, .9)
    top(f, '#74706a', -.2); legs(f, '#34363a', -.2)
    return f


def officer(f, col='#3c4a34', gold='#c0a048', tabs='#8a1c18'):
    original(f, col, .45, shade(col, .6)); g = G(f); fr = g['front'] & g['body']
    mark(f, fr & (np.abs(g['ax'] - .07) < .01) & (np.abs(g['t'] - 1.02) < .025), tabs, lift=.5)
    bar = rect(g, .1, .74, .08, .06) & fr
    mark(f, bar, '#8a2a20'); mark(f, bar & ((g['x'] * 70) % 1 < .4), '#c8a840')
    pocket(f, -.1, .66, .09, .16, button=gold)
    epaulettes(f, gold); buttons(f, gold, 3, 0, .45, .05, .011, MET(.35))


@who
def chang():
    f = man(CREW, SUIT, 768, 1.01, short=True, rect=.6, jaw=.5, chin=.4, years=.75)
    F.hair(f, '#6e6c68', .8, .6); f.bulk(1.06, .02, 1.1); officer(f); return f


@who
def major():
    f = man(CREW, SUIT, 512, 1.0, vary='major'); officer(f, '#44503a'); return f


@who
def shen():
    f = woman(TAIL, FSUIT, 768, 1.0, long=.5, fat=-.8, full=-.6, cheek=.6, chin=-.2)
    f.bulk(.93, 0, .9); original(f, '#2a2c34'); specs(f, '#1a1414', .002, .027, .02); return f


@who
def wei():
    f = man(MB2, KNIT, 768, .98, round=.5, full=.4, chin=-.3, years=.25)
    top(f, '#7a6e58', -.15); legs(f, '#4a4640', -.15, '#3a2c22')
    return f


PAN = dict(short=True, cheek=.6, full=-.4, jaw=.4, chin=.4, nosed=.3, long=.25, years=.35)


@who
def pan():
    f = man(M9, SUIT, 768, 1.02, **PAN); original(f, '#1c1d22'); return f


@who
def sha():
    f = man(M10, JACKET, 640, .99, vary='sha', round=.6, fat=.5, full=.5)
    jacket(f, '#5a6a4a', '#a8a090', .8); shoes(f, '#3a3430'); specs(f, '#2a2420', .002, .025, .02, True); return f


@who
def wife():
    f = woman(BOB, FCARD, 640, 1.0, vary='wife', years=.2); top(f, '#8a5a50', -.2, .9); return f


def police(f, col='#1e2636', shirt='#8aa4c4'):
    g = dress(f, shirt, col, keep=.6, hem=.12)
    mark(f, g['front'] & g['body'] & (g['ax'] < .016 + (.95 - g['t']) * .02) & (g['t'] > .3), '#141a28', lift=.8)
    for s in (-1, 1): pocket(f, s * .085, .68, .1, .18, button='#b0b0b0')
    epaulettes(f, col); belt(f, '#111111', '#a0a0a0', .045, .12)


@who
def cop():
    f = man(CREW, SHIRT, 512, 1.0, vary='cop'); police(f); return f


@who
def xu():
    f = woman(KNOT, FSHIRT, 640, 1.0, vary='xu'); police(f); specs(f, '#3a3030', .0014); return f


@who
def labdir():
    f = man(THIN, 'Medical_Male_01', 512, .99, vary='labdir', short=True, years=.4, fat=.4); f.bulk(1.08, .03); specs(f); return f


@who
def interrogator():
    f = man(MB2, SUIT, 640, 1.0, vary='officer', years=.45); original(f, '#2c3036'); return f


# ---------------------------------------------------------------- 1967 to 1985
YE = dict(oval=.6, long=.3, fat=-.4, cheek=.3, chin=-.2)


@who
def ye():
    f = woman(BUN, FWORK, 1024, .99, **YE); f.bulk(.92, 0, .88)
    tunic(f, '#3e4a5c', '#343c4a', 2); braids(f); return f


@who
def yecorps():
    f = woman(BUN, FWORK, 1024, .99, **YE)
    tunic(f, '#5a5e40', '#4a4e38', 4); quilt(f, '#5a5e40', .1, .06); belt(f, '#3a2c20', '#8a7a50', .045, .22, .015)
    braids(f); f.grime(.25); return f


@who
def yebase():
    f = woman(BUN, FWORK, 1024, .99, **{**YE, 'years': .15}); f.bulk(.93, 0, .9)
    tunic(f, '#4a5468', '#3a4050', 2); return f


@who
def yemid():
    f = woman(BUN, FCARD, 768, .99, **{**YE, 'years': .45})
    F.hair(f, '#5a5856', .35, .8); top(f, '#6a5a4c', -.25, .9); legs(f, '#34343a', -.25); return f


@who
def yeold():
    f = woman(BUN, FCARD, 1024, .97, **{**YE, 'years': 1.0}); f.bulk(.95, 0, .92)
    F.hair(f, '#8e8c88', .95, .3); top(f, '#5c5e66', -.25, .9); legs(f, '#2e2e34', -.25)
    specs(f, '#8a8478', .0013, .024, .016); return f


@who
def zhetai():
    f = man(MB2, WORK, 768, 1.0, long=.45, fat=-.5, full=-.5, cheek=.5, chin=.3, years=.9)
    F.hair(f, '#7c7a76', .9, .4); f.bulk(.95)
    tunic(f, '#6a6c70', '#4a4c50', 4); f.grime(.3); return f


SHAO = dict(cheek=.8, chin=.4, long=.4)


@who
def shao():
    f = woman(TIED, FWORK, 640, 1.0, years=.6, **SHAO); tunic(f, '#56603c', '#4a5434', 4); return f


@who
def shaoold():
    f = woman(TIED, FSUIT, 512, .99, years=1.0, **SHAO); F.hair(f, '#77746f', .7, .5); original(f, '#4a3a44'); return f


@who
def ruan():
    f = woman(BUN, FCARD, 512, 1.0, vary='ruan', years=.6); F.hair(f, '#4a4846', .5, .6); top(f, '#3a3448', -.25, .9); return f


def redguard(f, col=OLIVE):
    tunic(f, col, shade(col, .92), 4); belt(f, '#4a3020', '#a08a50', .05, .2); armband(f)


@who
def guard():
    f = woman(BUN, FWORK, 512, .98, vary='guard'); redguard(f); braids(f, length=.26); softcap(f, OLIVE, '#c01818'); return f


@who
def guardm():
    f = man(M10, WORK, 512, 1.0, vary='guardm'); redguard(f); return f


def pla(f, col=OLIVE, coat=False):
    tunic(f, col, shade(col, .95), 4, '#8a7a48', tabs='#b01818')
    if coat: skirt(f, col, .62, .07, split=True, grow=.02, top=at(f, .3), folds=.01, follow=.6)


@who
def yang():
    f = man(M10, WORK, 768, 1.0, oval=.6, long=.25, fat=-.3, chin=-.2)
    f.bulk(.95, 0, .92); pla(f); specs(f, '#1c1816', .0024, .025, .02, True); return f


@who
def lei():
    f = man(MB2, WORK, 768, 1.02, square=.5, fat=.8, full=.5, jaw=.5, jowl=.5, years=.45)
    f.bulk(1.1, .04, 1.12); pla(f); return f


@who
def bai():
    f = man(M9, WORK, 640, .98, short=True, oval=.6, fat=-.5, long=.2, chin=-.2)
    f.bulk(.92, 0, .85); tunic(f, '#6a6a4c', '#55563e', 4); specs(f, '#4a3a2a', .0016, .024, .021, True); return f


@who
def magang():
    f = man(CREW, OVERALL, 512, 1.02, vary='magang', square=.6, jaw=.5); f.bulk(1.12, 0, 1.25)
    dress(f, '#4c5236', '#40452e', '#2a2018', .6); f.grime(.35); return f


@who
def cadre():
    f = man(THIN, WORK, 512, 1.0, vary='cadre', short=True, years=.55, fat=.4); f.bulk(1.08, .03); tunic(f, '#3a4250', '#343a46', 4); return f


@who
def cmdr():
    f = man(CREW, WORK, 512, 1.0, vary='cmdr', years=.6); tunic(f, '#565c3c', '#4c5236', 4); softcap(f, '#565c3c'); return f


@who
def lihua():
    f = woman(BOB, FWORK, 640, 1.0, vary='lihua', years=.5)
    pla(f, coat=True); specs(f, '#141010', .0036, .027, .021); return f


@who
def soldier67():
    f = man(CREW, WORK, 512, 1.0, vary='s67'); pla(f); softcap(f, OLIVE, '#c01818'); return f


@who
def corpsf():
    f = woman(BUN, FWORK, 512, .99, vary='corpsf'); tunic(f, '#5a5e40', '#4a4e38', 2); braids(f, length=.26, tie=None); return f


def villager(f, col, legs_='#2e3038', hat=None):
    TL.relax(f, .8, 20); TL.straighten(f, .8); loosen(f, .016); g = dress(f, col, legs_, '#1a1816', keep=.3, hem=-.25)
    quilt(f, col, .07, .07); placket(f, -.25, 1.1, -.04); buttons(f, '#1a1816', 5, -.04, .85, -.1, .007)
    mark(f, g['body'] & (np.abs(g['t'] + .25) < .015), k=.6, lift=-1)
    standcollar(f, col)
    if hat: furhat(f, hat)


@who
def hunter():
    f = man(CREW, SHIRT, 640, .99, vary='hunter', short=True, years=.9, square=.4); H.stache(f, '#5a5650', .28, .009, .01, .003, n=28)
    villager(f, '#4a4034', hat='#6a5440'); return f


@who
def feng():
    f = woman(KNOT, FSHIRT, 640, 1.0, vary='feng', round=.7, full=.5, years=.15)
    villager(f, '#8a2e26', '#2a3040'); return f


@who
def pupil():
    f = youth('Male_Child_01', 512, 1.07); villager(f, '#34405a', hat='#4a3c30'); return f


@who
def pupil2():
    f = youth('Female_Child_01', 512, 1.04, True); H.crop(f); villager(f, '#6a3a4a'); braids(f); return f


@who
def rg1():
    f = woman(TIED, FWORK, 512, .96, vary='rg1', years=.5, fat=-1, full=-1); F.hair(f, '#3a2e24', .7)
    f.bulk(.92, 0, .85); tunic(f, '#7c8066', '#70745c', 4); f.grime(.2); return f


@who
def rg2():
    f = woman(BOB, FWORK, 512, 1.0, vary='rg2', years=.5, fat=1, full=.8)
    f.bulk(1.12, .05, 1.15); tunic(f, '#80846a', '#70745c', 4); f.grime(.2); return f


@who
def rg3():
    f = woman(BUN, FWORK, 512, .99, vary='rg3', years=.5, tone=TAN); tunic(f, '#787c64', '#6c705a', 4); f.grime(.2); return f


@who
def chief():
    f = man(CREW, WORK, 512, .98, vary='chief', years=.8); F.hair(f, '#777570', .6, .7)
    tunic(f, '#3c4454', '#30343e', 4); f.grime(.3)
    towel(f, '#c0bcae'); return f


EVANS = dict(long=.4, cheek=.6, full=-.5, years=.3)


@who
def evans():
    f = man('Male_Adult_16', JACKET, 768, 1.03, race='caucasian', **EVANS)
    f.iris = hexc('#4a5a40'); F.hair(f, '#6e5434')
    jacket(f, '#7a5c3c', '#6a7a8a', .85); legs(f, '#5a5444', shoe='#3a2a1c'); f.grime(.3); return f


@who
def evans2():
    f = man('Male_Adult_16', SUIT, 640, 1.03, race='caucasian', **{**EVANS, 'years': .5})
    f.iris = hexc('#4a5a40'); F.hair(f, '#6e5434'); original(f, '#3a3c40'); return f


# ---------------------------------------------------------------- foreigners and officials
@who
def stanton():
    f = man(CREW, 'Business_Male_03', 640, 1.03, race='caucasian', jaw=.6); F.hair(f, '#5a4c40'); f.bulk(1.08, 0, 1.15); officer(f, '#4a4a3a', '#b0a080', '#b0a080'); return f


@who
def cia():
    return Fig('Business_Male_01', 'Male_Adult_08', 512)


@who
def brit():
    f = Fig('Business_Male_03', 'Male_Adult_14', 512); officer(f, '#5a5440', '#a08850'); return f


@who
def rafael():
    f = man('Male_Adult_20', JACKET, 512, 1.0, race='caucasian'); jacket(f, '#2a2a2e', '#5a2a2a'); shoes(f); return f


@who
def secgen():
    f = Fig('Business_Male_05', 'Male_Adult_12', 512); g = G(f); c = f.body.tex[..., :3]
    cloth_on(f, g['body'] & (c[..., 2] > c[..., 1] * 1.15) & (g['t'] > .35), '#b8bcc4', .7); original(f, '#22252c'); return f


@who
def advisor():
    f = man('Male_Adult_06', 'Business_Male_01', 512, 1.02, race='caucasian'); f.bulk(.92); specs(f); return f


@who
def trooper():
    f = Fig('Police_Male_02', size=512, keep=('helmet', 'equipment')); return f


# ---------------------------------------------------------------- the café and the canteen
@who
def philo():
    f = man(THIN, KNIT, 512, .98, vary='philo', years=1.0, long=.4, short=True); F.hair(f, '#a09e9a'); H.whiskers(f, '#a09e9a', .06, 30, chin_only=True, droop=.015, full=.006)
    top(f, '#5a5048', -.15); shoes(f); specs(f, '#6a5a40', .0015, .023, .021, True); return f


@who
def writer():
    f = woman(BOB, FCARD, 512, 1.01, vary='writer', years=.2)
    g = G(f); P = g['P']
    q = np.sin(P[..., 0] * 90 + 2 * np.sin(P[..., 1] * 50)) * np.sin(P[..., 1] * 90 + 2 * np.sin(P[..., 2] * 60))
    col = np.where((q > .45)[..., None], hexc('#c8742c'), np.where((q < -.5)[..., None], hexc('#7a2a4a'), hexc('#1e4a5a')))
    dress(f, col, '#1a1a1e', keep=.6, hem=-.3, neck=False)
    towel(f, '#c89a30', .34, .03); return f


@who
def coder():
    f = man(THIN, 'Male_Adult_20', 512, 1.0, vary='coder', years=.35, fat=.3); top(f, '#4a4e54', -.2, .9); shoes(f); specs(f, '#222222', .0015); return f


@who
def exec_():
    f = man(THIN, SUIT, 512, 1.0, vary='exec', years=.55, fat=.6); f.bulk(1.12, .05); original(f, '#3a3a3e'); return f


@who
def journo():
    f = man(M9, JACKET, 512, 1.0, vary='journo'); jacket(f, '#6a6450', '#2a2a2e', .8); shoes(f); return f


@who
def maiden():
    f = woman(TAIL, FSHIRT, 640, 1.02, cheek=.6, chin=.2)
    g = dress(f, '#1c1c20', '#1c1c20', keep=.5, rough=.6); belt(f, '#6a1414', None, .06, .2); standcollar(f, '#1c1c20'); return f


@who
def civm():
    f = man(MB2, KNIT, 512, 1.0, vary='civm', years=.3); top(f, '#5a3a34', -.15); shoes(f); return f


@who
def civm2():
    f = man(M10, SUIT, 512, 1.01, vary='civm2', years=.4); original(f, '#4a4c52'); return f


@who
def civf():
    f = woman(BOB, FJACK, 512, 1.0, vary='civf'); return f


@who
def civf2():
    f = woman(KNOT, FSUIT, 512, 1.0, vary='civf2', years=.3); original(f, '#5a5048'); return f


@who
def agent():
    """Another observer, seen in live play."""
    f = man(M10, SHIRT, 512, 1.0, vary='agent'); g = dress(f, '#3a4450', '#2a3038', keep=.4, rough=.5)
    mark(f, (g['arms'] & (np.abs(g['arm'] - .5) < .015)) | (g['body'] & (np.abs(g['ax'] - .13) < .006)), '#e8a040', rough=GLOW); return f


# ---------------------------------------------------------------- inside the game
@who
def wen():
    f = man(M9, SHIRT, 768, 1.0, short=True, years=1.0, long=.4, cheek=.6, full=-.6)
    F.hair(f, '#8a8680', .9, .4); H.whiskers(f, '#9a968e', .2)
    robe(f, '#5a4c3c', '#3a3028', '#2e261e', .04, .85, .1, inner='#8a7c68', kind='coarse', wear=.3)
    pelt(f, '#6a5640', .24); topknot(f, '#7a766e'); f.grime(.35)
    p = pack(f, '#4a3420', (.2, .36, .16), .62)
    f.box(p + [0, 0, -.085], (.12, .26, .01), '#c8a860', 'upper', .004, .3)
    return f


@who
def follower():
    f = man(M10, SHIRT, 512, .97, vary='follower', years=.3, fat=-.4)
    robe(f, '#6e6048', '#4a3e2e', '#3a3024', 0, .6, .08, inner='#8a7c68', kind='coarse', wear=.35); pelt(f, '#7a6a54', .18, 5); topknot(f); f.grime(.4); return f


@who
def zhou():
    f = man(M9, SHIRT, 768, 1.06, tone=((1.08, 1.1, 1.14), .7), **PAN)
    robe(f, '#1a181c', '#4a1616', '#2a2024', .09, .95, .16, inner='#2a1414', seated=True, kind='silk', pattern=('#3a2a2a', brocade(n=8)), border='#8a6a30')
    topknot(f, '#121010', '#a88840', '#1a1410'); H.whiskers(f, '#1a1614', .1, 30, chin_only=True, droop=.03, full=.006); return f


@who
def fuxi():
    f = man(MB2, SHIRT, 512, 1.0, vary='fuxi', years=1.0); F.hair(f, '#b0aca4'); H.whiskers(f, '#b0aca4', .26, 60)
    robe(f, '#4e5a4a', '#2a3028', '#6a5a3a', .06, kind='coarse', wear=.2); pelt(f, '#5a4a38', .24); return f


@who
def mozi():
    f = man(M10, SHIRT, 768, 1.06, years=.6, long=.5, fat=-.6, full=-.5, cheek=.6)
    f.bulk(.92, 0, .9); H.whiskers(f, '#2a2624', .16, 36, chin_only=True, droop=.04, full=.007); topknot(f)
    robe(f, '#1e1d1e', '#3a3630', '#4a4034', .08, .92, .14, inner='#5a544a', kind='coarse', wear=.12); return f


@who
def pope():
    f = man('Business_Male_07', SHIRT, 640, 1.0, race='caucasian', fat=.6); f.bulk(1.12, .05)
    robe(f, '#8a1614', '#c8a040', '#c8a040', .08, .95, .16, inner='#d8d0c0', seated=True, kind='silk', pattern=('#b08030', TL.damask(n=12)), crossed=False)
    mantle(f, '#a01c18', .3, drape_tex('#a01c18', None, '#c8a040')); mitre(f); return f


@who
def aristotle():
    f = man(CREW, SHIRT, 512, 1.0, race='caucasian'); F.hair(f, '#5a5048'); H.whiskers(f, '#6a5e54', .09, 60)
    robe(f, '#cfc6b0', '#a89c84', None, 0, .9, .1, crossed=None)
    cl = TL.Cloth('#c4bba4', 'plain', 7); r = np.sin(cl.u * 20 + TL.n2(256, 3, 8, 30)); cl.h += r * 3; cl.dim(1 + .1 * r); cl.lay(np.abs(cl.u - .5) > .44, '#8a7a60')
    TL.wrap(f, '#c4bba4', cl, .1, .012); return f


@who
def galileo():
    f = man(THIN, SHIRT, 512, 1.0, race='caucasian', fat=.5); F.hair(f, '#5a4a3c'); H.whiskers(f, '#5a4a3c', .12, 60)
    robe(f, '#3a2a24', '#1a1412', '#1a1412', .05, crossed=False); standcollar(f, '#d8d4c8', h=.04); return f


@who
def vinci():
    f = man('Male_Adult_03', SHIRT, 512, 1.01, race='caucasian'); H.dye_scalp(f, '#b8b4ac'); H.whiskers(f, '#c0bcb4', .28, 70)
    H.fall(f, '#c0bcb4', .22); robe(f, '#5a3a4a', '#2a1c24', '#2a1c24', .07, crossed=False); beret(f, '#2a1a20'); return f


@who
def knight():
    f = man('Male_Adult_11', SHIRT, 512, 1.03, race='caucasian')
    g = dress(f, '#6e7278', '#5a5e64', '#3a3c40', .4, MET(.5), gloves='#4a4038')
    P = g['P']; m = g['body'] | g['arms']
    mail = np.sin(P[..., 0] * 500) * np.sin(P[..., 1] * 500) * np.sin(P[..., 2] * 500 + P[..., 0] * 200)
    f.body.tex[..., :3] *= (1 + .25 * mail * m)[..., None]; f.bump(mail * m, .8)
    # a surcoat over the mail
    def coat(rows):
        cl = TL.Cloth('#7a1a16', 'plain', 9)
        for c in (.5, 0., 1.):
            d = np.abs(cl.u - c)
            if rows: cl.lay(((d < .018) & (cl.v > .15) & (cl.v < .85)) | ((d < .07) & (np.abs(cl.v - .4) < .06)), '#d0c8b4', 1)
            else: cl.lay(d < .018, '#d0c8b4', 1)
        return cl
    TL.cuirass(f, at(f, .15), at(f, 1.0), '#7a1a16', coat(True), .01, .85, cut=.08)
    skirt(f, '#7a1a16', .5, .06, tex=coat(False), split=True, grow=.02, top=at(f, .2), follow=.6)
    for s, sg in (('L', 1), ('R', -1)):
        for i in range(3):
            V, T, UV = blob(f.J['ua' + s] + [sg * (.0 + .025 * i), .035 - .03 * i, 0], np.array([.075 - .008 * i, .045, .078 - .006 * i]), 14, 8)
            f.gear.add(V, T, UV, '#8a8e94', {'ua' + s: .5 + .2 * i, 'clav' + s: .5 - .2 * i}, MET(.4))
    mark(f, g['body'] & (g['leg'] < .48) & (g['leg'] > .08) & g['front'], '#8a8e94', lift=.5, rough=MET(.35))
    belt(f); hide_hair(f); c, rx, rz, up = dome(f, '#8a8e94', .02, .02, 1.3, MET(.4))
    f.box(c + [0, -.01, rz + .004], (.014, .07, .008), '#8a8e94', 'head', .003, MET(.4))
    mantle(f, '#5e6268', .08, TL.Cloth('#5e6268', 'mail', 3), .012, rough=MET(.5)); return f


@who
def abbot():
    f = man(MB2, SHIRT, 640, .98, vary='abbot', years=1.0, round=.6); bald(f)
    robe(f, '#8a7a5a', '#5a4a34', None, .07, .9, .12, inner='#b8ac90')
    cl = TL.Cloth('#9a4a1c', 'plain', 7); cl.lay(((cl.u * 4) % 1 < .05) | ((cl.v * 6) % 1 < .03), '#c89a40', 1)
    TL.wrap(f, '#9a4a1c', cl, .11, .014); return f


@who
def newton():
    f = man(CREW, 'Business_Male_01', 640, .96, race='caucasian', nosed=.8, nosel=.6, chin=.5)
    original(f, '#5a1c1c', tie='#d8d4c8'); g = G(f)
    # a lace cravat over the tie, wide turned cuffs, flared coat skirts
    cloth_on(f, tiezone(f) | (g['front'] & g['body'] & (g['ax'] < .05) & (g['t'] > .55)), '#d8d4c8', .5)
    z = TL.surface(f); y = at(f, 1.02)
    lace = TL.Cloth('#dcd8cc', 'plain', 5, 128, .04); pl = np.sin(lace.u * 40); lace.h = lace.h + pl * 2; lace.dim(1 + .08 * pl)
    for i in range(3):  # three falls of pleated lace
        rows = []
        for t in np.linspace(0, 1, 6):
            yy = y - .03 * i - t * .075; q = np.linspace(-1, 1, 17); xx = q * (.018 + (.02 + .006 * i) * t)
            zz = z(xx, np.full_like(xx, yy)) + .016 - .004 * i + .008 * t + .004 * np.sin(q * 14) * t
            rows.append(np.stack([xx, yy - .008 * (1 - q ** 2) * t, zz], 1))
        V, T, UV = grid(np.array(rows)); T = outward(V, T, np.array([0, y, -1]))
        TL.put(f, V, T, UV, '#dcd8cc', .8, lace, f.skin_to(V, n=8), inner=.8)
    cl = drape_tex('#5a1c1c', '#b08a40', '#b08a40', kind='plain')
    skirt(f, '#5a1c1c', .45, .1, tex=cl, split=True, grow=.02, folds=.012, follow=.55)
    for s in 'LR': f.guard('fa' + s, 'hand' + s, .55, .95, '#5a1c1c', .016, .8, cloth('#6a2424', 3, 64, .08))
    cuffs(f, '#b08a40', .8, .012)
    cloth_on(f, g['body'] & (g['leg'] < .5), '#b8b0a0', .3, .85, .02); TL.slim(f, f.J['shL'][1], .8); shoes(f)
    H.periwig(f, '#b0aca4'); return f


@who
def neumann():
    f = man(THIN, 'Business_Male_03', 640, .98, race='caucasian', fat=1, round=1, jowl=.8); F.hair(f, '#2e2620')
    f.bulk(1.15, .06, 1.2); original(f, '#4a4640', tie='#4a2424'); return f


@who
def qin():
    f = man(MB2, SHIRT, 768, 1.05, years=.5, square=.6, jaw=.6, nosed=.4, chin=.4)
    f.bulk(1.08, .01, 1.1); H.whiskers(f, '#1a1614', .12, 36, chin_only=True, droop=.035, full=.007)
    robe(f, '#1a181e', '#7a1a14', '#7a1a14', .1, .98, .18, inner='#6a1410', kind='silk', pattern=('#9a7a34', brocade(n=8)), border='#b08a3a')
    mian(f)
    y = at(f, .2); V, T, UV = tube([[.2, y + .1, .12], [.26, y - .4, -.15], [.32, .05, -.5]], [.02, .018, .012], 6); f.gear.add(V, T, UV, '#2a1a10', 'hips', .4)
    V, T, UV = tube([[.19, y + .25, .2], [.2, y + .1, .12]], .014, 6); f.gear.add(V, T, UV, '#a8842c', 'hips', MET(.35))
    return f


@who
def astro():
    f = man(M10, SHIRT, 512, 1.0, vary='astro', years=.5); H.whiskers(f, '#7a7874', .1, 26, chin_only=True, droop=.03, full=.006); robe(f, '#2e3a4e', '#14161c', '#6a5a3a', .08); guan(f); return f


@who
def qinsoldier():
    f = man(M9, SHIRT, 512, 1.0, vary='qs', short=True); f.mustache(amt=.7); lamellar_armour(f); topknot(f, pin=None); return f


@who
def einstein():
    f = man('Male_Adult_03', JACKET, 768, .97, race='caucasian', years=.8, bags=1, nose=.8, full=.3)
    H.mane(f); H.stache(f, '#948f88', .36, .016, .01, .008, n=60)
    jacket(f, '#5e564c', '#8a8478', .9); legs(f, '#3e3a36', -.15, '#2e2620'); f.grime(.3); return f


@who
def envoy():
    f = man(M9, SHIRT, 512, 1.02, vary='envoy', short=True); g = dress(f, '#c4c8d0', '#a0a4ac', '#55585e', .3, .4)
    mark(f, g['body'] & (np.abs(g['ax'] - (.04 + (1 - g['t']) * .1)) < .005) & g['front'], '#60c0ff', rough=GLOW)
    cuffs(f, '#60c0ff', .85, .01); standcollar(f, '#c4c8d0')
    skirt(f, '#c4c8d0', .7, .1, '#60a0d0', split=True, grow=.02, rough=.5, follow=.65); return f


# ---------------------------------------------------------------- Trisolaris, as its readers imagine it
def trisolaran(size, hide, glow, scale=1.1, crest=3, cl=1., robed=None, plate=None, limb=1.15):
    f = Fig(SHIRT, 'Business_Male_04', size, scale=scale)
    P, N, R = f.head.g(); S = P.shape[0]; vv, uu = np.mgrid[0:S, 0:S] / S
    # a longer skull and a narrower jaw
    o = (f.J['eyeL'] + f.J['eyeR']) / 2; V = f.head.V; Q = V - o
    up = ss(0, .1, Q[:, 1]); dn = ss(-.02, -.12, Q[:, 1]) * ss(-.2, -.14, Q[:, 1])
    V[:, 1] += up * .05; V[:, 2] -= up * .05 * ss(0, -.15, Q[:, 2]); V[:, 0] *= 1 - .3 * dn + .08 * up
    nose = np.exp(-(Q[:, 0] / .02) ** 2 - ((Q[:, 1] + .035) / .025) ** 2) * (Q[:, 2] > 0); V[:, 2] -= nose * .018
    Fc = f.face()
    cloth_on(f, (R >= 0) & ~faces.inner(uu, vv), hide, .5, MET(.45), .08, part=f.head)
    f.head.nrm = f.head.nrm * .5 + np.float32([.25, .25, .5])
    eyes(f, glow, True, True)
    sock = np.hypot((Fc['ax'] - .034) / .024, (Fc['y'] - (Fc['ax'] - .034) * .4) / .013)
    f.paint(ss(1.25, 1.0, sock) * Fc['front'], '#08080c', f.head, 0, .1)
    f.paint(ss(.8, .6, sock) * Fc['front'], glow, f.head, 0, GLOW)
    f.paint((np.abs(Fc['y'] - Fc['lip'] + .006) < .003) * (Fc['ax'] < .018) * Fc['front'], '#101014', f.head)
    line = (np.abs(Fc['ax'] - (.012 + np.maximum(Fc['y'], 0) * .5)) < .0025) & (Fc['y'] > .02) & Fc['ok']
    f.paint(line, glow, f.head, 0, GLOW)
    g = dress(f, shade(hide, .55), shade(hide, .5), shade(hide, .4), .4, MET(.5), gloves=hide)
    f.dye(g['hands'], hide, .6, rough=MET(.45), flat=.5)
    rib = g['body'] & (g['t'] > .35) & (g['t'] < .95) & (((g['t'] * 9 + g['ax'] * 6) % 1) < .12) & (g['ax'] > .03)
    mark(f, rib, shade(hide, .3), lift=-1)
    mark(f, g['body'] & g['front'] & (g['ax'] < .005) & (g['t'] > .1) & (g['t'] < 1), glow, rough=GLOW)
    mark(f, g['arms'] & (np.abs(g['arm'] - .5) < .012), glow, rough=GLOW)
    c = o + [0, .1, -.1]
    for i in range(crest):
        u = (i - (crest - 1) / 2) / max(1, (crest - 1) / 2)
        ts = np.linspace(0, 1, 8); L = (.16 - .05 * abs(u)) * cl
        b = c + [u * .05, .03 - abs(u) * .04, .04]
        path = np.array([b + [u * .06 * t * cl, L * (.6 * t - .1 * t * t), -L * t] for t in ts])
        Vc, T, UV = tube(path, .022 * (1 - ts) + .002, 6, .5, up=(1, 0, 0)); f.gear.add(Vc, T, UV, hide, 'head', MET(.35))
    if robed:
        tx = drape_tex(robed, None, shade(hide, .7), pattern=(shade(hide, .6), TL.damask(n=10) * .5))
        tx.lay(np.abs(tx.u - .5) < .012, shade(hide, .9))
        skirt(f, robed, .95, .18, tex=tx, grow=.02)
        f.band(at(f, .2), hide, .06, grow=.028, rough=MET(.4))
        mantle(f, robed, .24, drape_tex(robed, None, shade(hide, .8)))
    if plate:
        tx = cloth(plate, 4, 128, .05); tx[60:66] = hexc(glow)
        f.shell(plate, at(f, .5), at(f, .98), .02, MET(.35), tx, keel=.015)
        for s, sg in (('L', 1), ('R', -1)):
            Vb, T, UV = blob(f.J['ua' + s] + [sg * .02, .04, 0], np.array([.11, .06, .1]), 12, 8); f.gear.add(Vb, T, UV, plate, {'ua' + s: .6, 'clav' + s: .4}, MET(.35))
    f.stretch = dict(limb=limb, thin=.85, trunk=1.05)
    return f


@who
def listener(): return trisolaran(768, '#8a94a0', '#70c8ff', 1.0, 3, .7, robed='#3a4048', limb=1.08)


@who
def princeps():
    f = trisolaran(768, '#b0a898', '#ffb040', 1.2, 7, 1.6, robed='#2a1c24', plate='#6a5a48')
    cape(f, '#2a1c24', '#120c10', 1.4, .5, '#a08a50'); return f


@who
def consul(): return trisolaran(768, '#9aa8a8', '#60ffc0', 1.05, 5, .9, robed='#34404a', limb=1.1)


@who
def warlord(): return trisolaran(640, '#8a8480', '#ff5030', 1.15, 3, 1.3, plate='#4a4444')


def build(n):
    NOW[0] = n; f = CAST[n](); f.save(n.rstrip('_'), 78 if f.size > 640 else 70, detail=True)


if __name__ == '__main__':
    with Pool(4) as p: p.map(build, sys.argv[1:] or list(CAST), 1)
