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


@lead('alan', tone='#c99478', amt=.3, eye='#6a5a38', eye2='#8a6a30', haircol='#5e4a3b', bearded=True, scale=1.12, settle=0., lid=(.0006, .0004),
      adj=dict(cheek=1.5, jowl=1.5, width=1., neckw=1.5, dblchin=1.5), form_=dict(heavy=.6, neck=.8))
def _(h, v):
    st, S = groom(); hat = v == 'hat'
    S.beard(h, '#6c5749', thick=.012, drop=.016, length=.04, cheek=-.002, soft=.022, fill_=.15, width=.016, n=850, keep=.7, clear=.005, stache=.8, real=dict(n=6000, grey=.03))
    S.brows(h, amt=.8, length=.009)
    st.shaggy(h, '#5e4a3b', **(dict(full=.8, fringe=.05, hat=True) if hat else dict(full=1., fringe=.016, part=.02)))
    if hat: h.wearhat('elvs_male_trilby_hat', '#8d8478', '#3a3028', size=.95, lift=-.03, tilt=-.08, snug=True)
