"""The people whose heads are fitted to portraits (faces/<name>/). Each entry gives the Portrait's settings
and a function that dresses the head for one of its variants."""
import numpy as np
from lib import *
import roster

SPEC = {}


def lead(name, base='', **kw):
    def deco(fn):
        SPEC[name] = (kw, fn, base); roster.REAL[name] = make; return fn
    return deco


def make(name, variant='', quick=False):
    from portrait import Portrait
    kw, fn, base = SPEC[name]; P = roster.PEOPLE[name]; kw = dict(kw)
    per = kw.pop('per', {}).get(variant, {}); kw.update(per)
    h = Portrait(roster.body(name), name + ('_' + variant if variant else ''), kw.pop('src', name), P['sex'], P['seed'], quick=quick, **kw)
    if quick: return h
    if variant != base: h.base = name + ('_' + base if base else '')
    fn(h, variant); return h


def groom():
    import styles, strands
    return styles, strands


@lead('phil', tone='#c08a6c', amt=.35, eye='#56697a', eye2='#6e6650', haircol='#4a3a2e')
def _(h, v):
    st, S = groom(); rough = v in ('rough', 'cut')
    if rough: h.tired(.8).stubble('#3a2a1e', .4); h.weather(blotch=.3, grime=.1)
    S.brows(h)
    st.swept(h, '#4a3a2e', **(dict(full=1.05, wave=1.2, mess=1.15, loose=4, lift=.8) if rough else {}))
    if rough: h.pad()
    if v == 'rough': h.hidden = True
    if v == 'cut': h.colof = h.fibof = 'phil_rough'


@lead('stu', tone='#c99a80', amt=.3, eye='#5a3c26', adj=dict(ears=-1.), haircol='#3d322b')
def _(h, v):
    st, S = groom(); rough = v == 'rough'
    if rough: h.tired(.9).stubble('#3a2a20', .4); h.weather(pale=.25, blotch=.3)
    S.brows(h)
    st.short(h, '#3d322b', part=None, lean=-.5, back=.3, fwd=.45, lift=.4, recede=.008, piece=.35, **(dict(mess=.8, full=1.1) if rough else {}))


@lead('doug', tone='#b9805f', amt=.6, sat=1.08, expo=.93, delight=.6, clarity=.7, relief=1.25, rough=.52, eye='#5e4028', haircol='#3f3129')
def _(h, v):
    st, S = groom()
    h.lived(1.)
    if v != 'burnt': h.stubble('#3a2c24', .16)
    if v == 'burnt': h.burn(.6).tired(.7).stubble('#2a1e18', .4)
    if v == 'pink': h.burn(.35); h.fibof = 'doug'
    S.brows(h)
    st.short(h, '#3f3129', part=.035, back=.7, lift=1.1, recede=.004, full=1.2, length=1.1, piece=.8, mess=1. if v == 'burnt' else .8)


@lead('alan', tone='#c99478', amt=.3, eye='#6a5a38', eye2='#8a6a30', haircol='#5e4a3b', bearded=True, scale=1.12, settle=0., lid=(.001, .0006),
      adj=dict(cheek=1.5, jowl=1.5, width=1., neckw=1.5, dblchin=1.5), form_=dict(heavy=.6, neck=.8))
def _(h, v):
    st, S = groom(); hat = v == 'hat'
    S.beard(h, '#6c5749', thick=.012, drop=.016, length=.04, cheek=-.002, soft=.022, fill_=.15, width=.016, n=850, keep=.7, clear=.005, stache=.8, real=dict(n=6000, grey=.03))
    S.brows(h, amt=.8, length=.009)
    st.shaggy(h, '#5e4a3b', **(dict(full=.8, fringe=.05, hat=True) if hat else dict(full=1., fringe=.016, part=.02)))
    if hat: h.wearhat('elvs_male_trilby_hat', '#8d8478', '#3a3028', size=.95, lift=-.03, tilt=-.08, snug=True)


# ------------------------------------------------------------------ supporting cast
def support(name, base='', **kw):
    """A supporting player: the same kind of head, a little lighter, with hair on cards unless `real` is set."""
    return lead(name, base, **{'nres': 1024, 'lod': (9000, 3600, 1100), 'real': False, 'q': 84, 'even': 0. if kw.get('bearded') else .7, **kw})


# fits to these portraits run gaunt; soften them
WOMAN = dict(donor='young_caucasian_female', lash=1.3, liner=1.2, relief=.5, ao=.7, pores=.6, gain=.8, fem=.4, keep=.3, lid=(.0006, .0003), settle=.5,
             adj=dict(jaw=-.8, chinw=-.5, cheek=.8, lips=.5, corner=.6, nosew=-.3), form_=dict(full=.5, jaw=-.4, neck=-.3), rest={'lip_corner_puller': .12})


@support('jade', **WOMAN, eye='#6a6a50', eye2='#7a6038', haircol='#c4a678', sat=.92, real=True, lighthair=True, unhair=.8, per={'glam': dict(lash=1.5, liner=1.6)})
def _(h, v):
    import locks
    st, S = groom()
    if v == 'glam': h.makeup('#9a2228', .85, liner=.8, shadow='#5a4038', blush=.4); h.earrings('#d8d8e0', .018, .004); h.fibof = 'jade'
    else: h.makeup('#b06a60', .25, liner=.3, blush=.25)
    S.brows(h, amt=.5)
    locks.long(h, '#c4a678', length=.3, part=.035, wave=.016, wavelen=.14, full=1.3, lift=1.5, front=.7, mess=.7, layer=.3, sweep=.5, flare=.12)


@support('tracy', **WOMAN, eye='#5a3c26', haircol='#3a2a20')
def _(h, v):
    import locks
    st, S = groom(); col = '#3a2a20'
    if v == 'rollers':
        S.brows(h, amt=.5); locks.tied(h, col, r=0, n=260); h.rollers()
    elif v == 'bride':
        h.makeup('#b0605a', .5, liner=.5, shadow='#7a5a4a', blush=.4); S.brows(h, amt=.5)
        locks.tied(h, col, bun=(0, -.01, -.1), r=.042, full=1.6); h.bloom('#f6f2ea', 2.4, .05, .022); h.earrings('#f0ece4', .01, .004)
    else:
        h.makeup('#b06a64', .3, liner=.3, blush=.3); S.brows(h, amt=.5)
        locks.long(h, col, length=.24, part=-.025, wave=.012, wavelen=.13, full=1., front=.6, layer=.3, real=False, sweep=.3)


@support('melissa', **WOMAN, eye='#5e5a48', haircol='#5a4232')
def _(h, v):
    import locks
    st, S = groom()
    h.makeup('#b07068', .25, liner=.2, blush=.2); S.brows(h, amt=.5)
    locks.long(h, '#5a4232', length=.17, part=.03, wave=.006, wavelen=.14, full=1.1, lift=1.1, front=.6, curl=.012, layer=.1, real=False, sweep=.4, flare=.1)


@support('chow', eth=(0, 1, 0, 0), donor='young_asian_male', eye='#3a2618', haircol='#1e1c1b', real=True, unhair=1., relief=.7, even=.9)
def _(h, v):
    st, S = groom()
    h.stubble('#1e1c1b', .1); S.brows(h)
    st.short(h, '#1e1c1b', n=700, part=.03, back=.9, lift=1.4, recede=.002, full=1.35, length=1.2, mess=.3, piece=.2, side=1.6)


@support('sid', donor='old_caucasian_male', eye='#5a4030', haircol='#85817b', relief=1.1, unhair=1., lighthair=True)
def _(h, v):
    st, S = groom()
    st.short(h, '#85817b', n=650, part=None, lean=.3, back=.9, lift=.7, recede=.014, full=1.05, mess=.6, piece=.3)


@support('champ', eth=(0, 0, .5, .5), donor='middleage_african_male', eye='#3a2618', haircol='#77736f', bearded=True, lighthair=True, relief=.8, scale=1.05,
         adj=dict(jaw=1., neckw=1.5, width=.6), form_=dict(neck=.6))
def _(h, v):
    st, S = groom()
    S.beard(h, '#8e8a86', thick=.007, drop=.006, length=.016, cheek=-.004, soft=.012, fill_=.7, n=0, keep=.8, clear=.004, own=.35)
    st.crop(h, '#77736f', recede=.006)
