"""Props for the streets: the car Renton lands on, seen close enough to need an interior."""
import math
import numpy as np
import motors as MO
from shapes import *

P, CARS = {}, {}


def cabin(m, B, C, paint):
    """Opens the deck under the glass and furnishes the cabin."""
    v, n, uv, c, t = m.g['carpaint'][4]  # the deck, laid after the four flank sheets
    cen = v[t].mean(1); keep = ~((cen[:, 2] < C.zf - .12) & (cen[:, 2] > C.zr + .12) & (abs(cen[:, 0]) < C.w - .02))
    m.g['carpaint'][4] = (v, n, uv, c, t[keep])
    # lining: the inside of the greenhouse
    for v, n, uv, c, t in list(m.g['carpaint'][5:]):
        if v[:, 1].min() > B.top(0) - .05 and v[:, 1].max() > C.H - .1: m.add(v - n * .012, t[:, ::-1], -n, uv, np.broadcast_to(col('#8a857a'), v.shape), 'cloth')
    w = C.w - .03; y0 = .5; zf, zr = C.zf - .05, C.zr + .08; top = B.top(0)
    m.m('cloth', '#3a3836')
    m.quad((-w, y0, zf), (w, y0, zf), (w, y0, zr), (-w, y0, zr))
    for sg in (-1, 1): m.face([(sg * w, y0, zr), (sg * w, y0, zf), (sg * w, top + .01, zf), (sg * w, top + .01, zr)], (-sg, 0, 0))
    m.face([(-w, y0, zf), (w, y0, zf), (w, top, zf), (-w, top, zf)], (0, 0, -1)); m.face([(-w, y0, zr), (w, y0, zr), (w, top, zr), (-w, top, zr)], (0, 0, 1))
    # dashboard and wheel
    m.m('rubber', '#1e1e20'); slabx(m, [(zf + .1, top - .25), (zf + .1, top + .02), (zf - .3, top + .03), (zf - .42, top - .05), (zf - .4, top - .3)], -w, w, .03)
    rc(m, -.36, top, zf - .3, .36, .08, .16, .03)
    with m.at(-.36, top + .02, zf - .55, rx=-1.15):
        hoop(m, 0, 0, 0, .18, .016, 20, 6); m.cyl(0, -.02, 0, .05, .04, 10); m.box(-.18, -.01, -.02, .18, .01, .02, bev=-1); m.cyl(0, -.3, 0, .03, .3, 6)
    m.m('rubber', '#151515'); rc(m, 0, C.H - .12, C.tf - .02, .22, .06, .03, .01)
    # seats
    def seat(x, z, sw=.5):
        m.m('cloth', '#6a5e52'); rc(m, x, y0, z, sw, .14, .5, .05, 2)
        with m.at(x, y0 + .1, z - .25, rx=-.28):
            rc(m, 0, 0, 0, sw, .6, .13, .05, 2)
            for o in ((0,) if sw < .8 else (-.36, .36)): rc(m, o, .64, 0, .24, .17, .1, .04, 2); m.m('chrome', '#888888'); m.rod((o - .06, .58, 0), (o - .06, .66, 0), .008, 4); m.rod((o + .06, .58, 0), (o + .06, .66, 0), .008, 4); m.m('cloth', '#6a5e52')
    seat(-.36, zf - 1.0); seat(.36, zf - 1.0); seat(0, zf - 1.85, 1.25)
    m.m('cloth', '#222222'); m.box(-w, top - .04, zr, w, top - .02, zf - 2.3, bev=-1)
    # scuttle vents, badge, side repeaters and mud flaps
    m.m('chrome', '#c0c0c0'); yt = B.top(B.hl - .06)
    with m.at(0, yt - .12, B.hl + .012, rx=H90): m.cyl(0, 0, 0, .035, .01, 10)
    for sg in (-1, 1):
        m.m('carpaint', '#d87a10'); B.flank(m, B.zf - .55, B.zf - .47, .72, .76, .006, 2, sides=(sg,))
        m.m(*MO.DARK)
        for z in (B.zf, B.zr): m.box(sg * (B.hw - .25), .1, z - B.wr - .08, sg * (B.hw - .03), .4, z - B.wr - .07, bev=-1)


def _close(**k):
    zs = MO.Body.zs; MO.Body.zs = lambda s, n=26: zs(s, 48)
    try: return MO.motor(glass=('clear', None), extra=cabin, **k)
    finally: MO.Body.zs = zs


MO.KINDS['n_close'] = _close
CARS['n_motor'] = dict(kind='n_close', L=4.1, W=1.68, H=1.4, belt=.9, hood=1.2, boot=.35, rake=.62, rear=.5, paint='#3c4a52', wr=.29, doors=4, cpil=.1, rnd=.08)
