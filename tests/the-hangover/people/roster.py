"""Who is in the cast: builds, faces, hair and every outfit."""
import json, os, zlib
import numpy as np
from lib import *
from human import *
from mesh import *
from head import Head
from wear import Outfit, label, NEUTRAL
import groom
from closet import *
import build

JOBS = {}
CAST = {}
PEOPLE = {}
REAL = {}   # people whose heads are built from portraits (leads.py)


def manifest():
    m = dict(bones=BONES, par=PAR, cast=CAST)
    json.dump(m, open(f'{OUT}/cast.json', 'w'), separators=(',', ':'))
    import credits
    credits.prune(CAST); credits.write(JOBS)


_cache = {}
def body(name):
    key = PEOPLE[name]['frame']; P = PEOPLE.get(key, PEOPLE[name])
    if key not in _cache: _cache.clear(); _cache[key] = Body(P['spec'], P['height'], (bulk_warp(**P['bulk']) if isinstance(P['bulk'], dict) else bulk_warp(P['bulk'])) if P['bulk'] else None)
    return _cache[key]


def person(name, sex, height, spec, src, hero=False, frame=None, bulk=0., tier=0, **kw):
    """Registers someone. The decorated function dresses the head: fn(h, variant). tier 1 gives a supporting player more detail."""
    def deco(fn):
        if tier: kw.setdefault('res', 768); kw['tier'] = tier
        PEOPLE[name] = dict(sex=sex, height=height, spec=spec, src=src, hero=hero, kw=kw, fn=fn, seed=zlib.crc32(name.encode()) % 1000, frame=frame or name, bulk=bulk, tier=tier); return fn
    return deco


def make(name, variant='', quick=False):
    P = PEOPLE[name]; kw = dict(P['kw'])
    if name in REAL: return REAL[name](name, variant, quick)
    if quick: kw['res'] = 256
    h = Head(body(name), name + ('_' + variant if variant else ''), P['src'], P['hero'] and not quick, P['sex'], P['seed'], **kw)
    h.quick = quick; P['fn'](h, variant); return h


def heads(name, *variants):
    for v in variants or ('',):
        def run(v=v):
            h = make(name, v); return h.used, build.save_head(h)
        JOBS['h_' + name + ('_' + v if v else '')] = run


def garment(name, bid, fn, head=''):
    """Registers a body worn on `name`'s frame."""
    bid = f'{name}_{bid}'
    def run():
        P = PEOPLE[name]; h = make(name, head, True); o = Outfit(h.b, bid, h.full, P['hero'], zlib.crc32(bid.encode()) % 1000 if not P['hero'] else h.seed); o.head = h
        if P['tier']: o.A, o.q, o.S = 896, 1.5, 768
        fn(o)
        return o.used, build.save_body(o)
    JOBS['b_' + bid] = run
    return bid


def outfit(name, look, head='', who=None, **meta):
    """Registers a body for one look. `look` may list several looks that share it."""
    looks = look.split()
    def deco(fn):
        bid = garment(name, looks[0], fn, head)
        for l in looks: wear(who or name, l, name + ('_' + head if head else ''), bid, **meta)
        return fn
    return deco


def wear(who, look, h, b, **meta):
    CAST.setdefault(who, {})[look] = dict(h=h, b=b, **meta)


# ================================================================== the four friends
BLUE = '#8fb0d4'
PHIL_HAIR = '#5c4330'

@person('phil', 'male', 1.85, {**macro('male', 34, weight=-.05, muscle=.55, ideal=.7), **shape(measure_shoulder_dist=.3)}, 'Male_Adult_06', True,
        jaw=.45, chin=.4, chinw=.3, cheek=.5, full=-.2, nose=.25, noseb=.4, brow=.3, asym=.5, scale=.97)
def _(h, v):
    rough = v in ('rough', 'cut')
    h.skin('#c08a6c', .5).eyes('#5a7a8c', .6)
    if h.quick: return
    h.blend('Male_Adult_01', .25).brows('#4a3424', .5)
    groom.shave(h)
    h.weather(ruddy=.35, tired=.8 if rough else .15, age=.2, blotch=.3 if rough else 0, grime=.15 if rough else 0)
    h.stubble('#3a2a1e', .8 if rough else .5)
    style = dict(full=1.2, wave=1.6, mess=1.5, loose=6, lift=.7, nape=-.105) if rough else {}
    groom.wear(h, *groom.swept(h, h.seed, **style), PHIL_HAIR)
    if v == 'cut': h.pad()
heads('phil', '', 'rough', 'cut')
PH = dict(shades='aviator')


@outfit('phil', 'day', **PH)
def _(o):
    c = casual(o, '#7f9fc4', '#3a3d44', crease=.5)
    c.stripes('#6f8fb4', .012, .4, True, 1 - o.piece(c, lambda i: i.lo[1] < .5), .35)
    o.belt('#2a201a', y=.085); shoes(o, 'shoes04'); o.watch()


@outfit('phil', 'night', **PH)
def _(o):
    suit(o, '#1b1c22', '#a9c3e0', None, 'open', legs='#1e1f25'); shoes(o, 'shoes04')


@outfit('phil', 'rough', 'rough', **PH)
def _(o):
    l = trousers(o, '#1e1f25', crease=.9, rumple=.5, wear=.6, dust=.5)
    s = shirt(o, BLUE, neck=.1, loose=.05, rumple=.8, crease=.8, wear=.6, stains=2); s.sweat(.5)
    shoes(o, 'shoes04'); o.watch()
wear('phil', 'scratched', 'phil_cut', 'phil_rough', **PH)


@outfit('phil', 'tux', **PH)
def _(o):
    suit(o, '#17171b', '#eeeeea', '#121214', 'tux'); pocket_square(o); shoes(o, 'shoes04')


@person('stu', 'male', 1.80, macro('male', 35, weight=.05, muscle=-.1, ideal=.3), 'Business_Male_03', True,
        jaw=-.2, chin=-.3, length=.5, nose=.5, nosew=.2, full=.2, cheek=-.2, asym=-.5, scale=.97, mirror=True)
def _(h, v):
    rough = v == 'rough'
    h.skin('#c99a80', .4).hair('#3e2c20', contrast=.8)
    if h.quick: return
    h.blend('Male_Adult_13', .3).brows('#3a2a1e', .5)
    h.weather(ruddy=.3, tired=.9 if rough else .2, age=.25, pale=.3 if rough else 0, blotch=.4 if rough else 0)
    h.stubble('#3a2a20', .45 if rough else .12)
    if rough: h.tousle(.7, .5)
    h.gap().nocards()
heads('stu', '', 'rough')
ST = dict(glasses='rect', shades='rect')
ST2 = dict(ST, marks=dict(tooth=1))


@outfit('stu', 'day', **ST)
def _(o):
    def pat(c, m): c.stripes('#8c8474', .035, .18, True, m, .7); c.stripes('#b9ae98', .035, .3, True, m, .5)
    casual(o, '#d9d2c2', '#b3a283', short=True, pattern=pat); o.belt('#5a3c26', y=.085); shoes(o, 'brown'); o.watch()


def stu_polo(o, rough):
    l = trousers(o, '#a89878', crease=.9 if rough else .5, rumple=.5 if rough else 0, wear=.6 if rough else .2, dust=.4 if rough else None)
    t = polo(o, '#c9c2b2', [(.33, .35, '#2c2a2a'), (.375, .382, '#2c2a2a')], crease=.9 if rough else .4, rumple=1. if rough else 0, wear=.6 if rough else .2, stains=2 if rough else 0, tucked=not rough)
    if rough: t.sweat(.5); o.lift(t, l, .006)
    else: o.tuck(t, l, .004); o.belt('#4a3222', y=.1)
    shoes(o, 'brown'); o.watch()
outfit('stu', 'night', **ST)(lambda o: stu_polo(o, False))
outfit('stu', 'rough', 'rough', **ST2)(lambda o: stu_polo(o, True))


@outfit('stu', 'gambler', 'rough', **ST2)
def _(o):
    c = casual(o, '#b8652a', '#3a3028', crease=.6, rumple=.3, wear=.4)
    o.belt('#3a281c', y=.085); shoes(o, 'brown'); o.watch()


@outfit('stu', 'tux', **ST2)
def _(o):
    suit(o, '#17171b', '#eeeeea', '#121214', 'tux'); flower(o); shoes(o, 'shoes04')


ALAN_HAIR = '#523828'
@person('alan', 'male', 1.75, {**macro('male', 36, weight=1., muscle=-.2), **shape(stomach_pregnant=.35, measure_waist_circ=1., measure_hips_circ=.6, torso_scale_depth=.6, upperarm_fat=1., lowerarm_fat=.6, upperleg_fat=.6,
        measure_neck_circ=1., neck_double=1., measure_underbust_circ=.7, torso_muscle_pectoral=.5, torso_scale_horiz=.4)},
        'Sports_Male_01', True, bulk=dict(k=1.05, belly=.65, chest=.8, girth=1., spread=.5), heavy=.9, face=shape(head_fat=.5, cheek_volume=.6), full=2., jowl=1.4, jaw=1.2, width=1.5, neck=1.6, nosew=1., nose=.2, chin=-.5, length=-.5, asym=.4, scale=1.07)
def _(h, v):
    h.skin('#c99478', .4)
    if h.quick: return
    h.blend('Male_Adult_14', .3).brows(ALAN_HAIR, .7, 1.)
    h.weather(ruddy=.6, tired=.4, blotch=.4)
    hat = v == 'hat'
    groom.full_beard(h, '#47311f', h.seed)
    groom.wear(h, *groom.shaggy(h, h.seed, **(dict(full=.85, fringe=.04, hat=True) if hat else {})), ALAN_HAIR)
    if hat: h.wearhat('elvs_male_trilby_hat', '#8d8478', '#3a3028', size=.95, lift=-.018, tilt=-.08, snug=True)
heads('alan', '', 'hat')
AL = dict(shades='round')


@outfit('alan', 'day', **AL)
def _(o):
    tee(o, '#d8d6d0', art_forecast(), (0, .33), .24, loose=.03); trousers(o, '#7d6c54', loose=.05); shoes(o, 'shoes05', '#6a6258', '#e0e0e0', 'cloth')


@outfit('alan', 'rough night', **AL)
def _(o):
    l = trousers(o, '#dcd8cc', loose=.05, crease=.7, wear=.4, dust=.25)
    t = tee(o, '#a9abb0', art_sunset(), (0, .3), .3, tucked=True, crease=.7, rumple=.4, wear=.5, stains=1, fade=.25)
    raise_waist(o, l, .1)
    o.tuck(t, l, .004); o.belt('#5a3a24', y=.1, h=.04); shoes(o, 'brown')


@outfit('alan', 'fitting', **AL)
def _(o):
    shorts(o, '#9a8a6c'); suit(o, '#1a1a1e', '#eeeeea', '#121214', 'tux', only='top'); shoes(o, 'shoes05', '#5a5a60', '#f0f0f0', 'cloth')


@outfit('alan', 'gambler', 'hat', **AL)
def _(o):
    suit(o, '#9a9084', '#e8e4da', None, 'open', crease=.6, rumple=.3, wear=.4); shoes(o, 'brown')


@outfit('alan', 'tux', **AL)
def _(o):
    suit(o, '#17171b', '#eeeeea', '#121214', 'tux'); flower(o); shoes(o, 'shoes04')


@person('doug', 'male', 1.78, macro('male', 33, weight=.0, muscle=.3, ideal=.6), 'Male_Adult_20', True,
        jaw=.5, chinw=.4, chin=.2, full=.3, nose=-.2, nosew=.3, length=-.3, cheek=.3, asym=-.4, scale=.97)
def _(h, v):
    h.skin('#c49074', .4).hair('#2a1e18', contrast=.8)
    if h.quick: return
    h.blend('Sports_Male_04', .3).brows('#2a1e18', .5)
    h.weather(ruddy=.25, age=.1, burn={'burnt': 1., 'pink': .45}.get(v, 0), tired=.7 if v == 'burnt' else 0)
    h.stubble('#2a1e18', .4 if v == 'burnt' else .1)
    if v == 'burnt': h.tousle(.8, .6)
heads('doug', '', 'burnt', 'pink')
DG = dict(shades='wayfarer')


@outfit('doug', 'day', **DG)
def _(o):
    casual(o, '#a894b4', '#4a4448', crease=.5); o.belt('#2a201a', y=.085); shoes(o, 'shoes04'); o.watch()


@outfit('doug', 'night', **DG)
def _(o):
    suit(o, '#2a2b31', '#b4a2c0', None, 'open'); shoes(o, 'shoes04')


@outfit('doug', 'sunburnt', 'burnt', marks=dict(sunburn=.7), **DG)
def _(o):
    l = trousers(o, '#2a2b31', crease=.9, rumple=.5, wear=.6, dust=.5)
    t = top(o, 'elvs_male_tankshirt1', '#e4e0d6', 'knit', crease=.8, rumple=.6, wear=.6, stains=1); t.sweat(.6)
    o.expose('arms', 'shoulders', 'chest', 'upper'); o.belt('#1a1a1a', y=.1); shoes(o, 'shoes04')


@outfit('doug', 'tux', 'pink', **DG)
def _(o):
    suit(o, '#17171b', '#eeeeea', '#121214', 'tux'); flower(o, '#e8a0b0'); shoes(o, 'shoes04')


import others  # noqa: E402  the supporting cast and generic people
import leads  # noqa: E402  fitted heads for the leads
import crowd  # noqa: E402
JOBS['crowd'] = crowd.build
