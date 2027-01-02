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


@lead('phil', tone='#c08a6c', amt=.35, eye='#56697a', eye2='#6e6650', haircol='#4a3626')
def _(h, v):
    st, S = groom(); rough = v in ('rough', 'cut')
    if rough: h.tired(.8).stubble('#3a2a1e', .4); h.weather(blotch=.3, grime=.1)
    S.brows(h)
    st.swept(h, '#4a3626', **(dict(full=1.05, wave=1.2, mess=1.15, loose=4, lift=.8) if rough else {}))
    if rough: h.pad()
    if v == 'rough': h.hidden = True
    if v == 'cut': h.colof = 'phil_rough'


@lead('stu', tone='#c99a80', amt=.3, eye='#5a3c26', adj=dict(ears=-1.), haircol='#3a2a20')
def _(h, v):
    st, S = groom(); rough = v == 'rough'
    if rough: h.tired(.9).stubble('#3a2a20', .4); h.weather(pale=.25, blotch=.3)
    S.brows(h)
    st.short(h, '#3a2a20', part=None, lean=-.5, back=.3, fwd=.45, lift=.4, recede=.008, **(dict(mess=.8, full=1.1) if rough else {}))


@lead('doug', tone='#c49074', amt=.3, eye='#5e4028', haircol='#2e221b')
def _(h, v):
    st, S = groom()
    if v == 'burnt': h.burn(.6).tired(.7).stubble('#2a1e18', .4)
    if v == 'pink': h.burn(.35)
    S.brows(h)
    st.short(h, '#2e221b', part=.035, back=.7, lift=1., recede=.004, full=1.2, mess=.9 if v == 'burnt' else .5)


@lead('alan', tone='#c99478', amt=.3, eye='#6a5a38', eye2='#8a6a30', haircol='#4e3828', bearded=True, scale=1.12,
      adj=dict(cheek=1.5, jowl=1.5, width=1., neckw=1.5, dblchin=1.5), form_=dict(heavy=.6, neck=.8))
def _(h, v):
    st, S = groom(); hat = v == 'hat'
    S.beard(h, '#54402f', thick=.011, drop=.016, length=.04, cheek=-.004, soft=.022, fill_=.3, width=.014, n=1100, keep=.7)
    S.brows(h, amt=.8, length=.009)
    st.shaggy(h, '#4e3828', **(dict(full=.8, fringe=.05, hat=True) if hat else dict(full=.9, fringe=.018, part=.02)))
    if hat: h.wearhat('elvs_male_trilby_hat', '#8d8478', '#3a3028', size=.95, lift=-.03, tilt=-.08, snug=True)
