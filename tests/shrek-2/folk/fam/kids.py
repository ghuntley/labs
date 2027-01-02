"""Children: Red Riding Hood, Hansel and Gretel."""
from roles import *

HOOD = '#a81c20'


def redhood(o):
    o.top(garb(o.c, '#8e1a1e', amt=1.0, extra=[sleeves_only(all_('#d8ccb4', 0)), vstripe('#d8ccb4', 0, 0.006)]), 0.25, neck=o.high(0.03), sleeves=o.sleeve(0.95, 0.012))
    o.skirt(drape_mat('#8e1a1e', extra=[edge('#d8ccb4', 0.025, 'hem', 0, 'zig', at=0.03)]), 0.3, o.knee - 0.12, 0.14, 9, 0.02, gap=0.016)
    o.under('#4a3024', '#c8bca8')
    red = drape_mat(HOOD, 'velvet', extra=[lining('#6a1014')])
    o.cape(red, 0.95, gap=0.045, spread=2.3, flare=0.14, width=1.1)
    zc, rx, rz, y = o.neck_r()
    o.collar(fabric(HOOD, 'velvet'), 0.04, 0.03, gap=0.02, thick=0.012)
    ribbon(o, A(0, y - 0.03 * o.k, zc + rz + 0.05 * o.k), '#8a1418', 0.07, cls='velvet')


def red_hood(o):
    under(o, 0.1, 0.012, a0=58)
    hooded(o, HOOD, '#6a1014', 'velvet', grow=0.035, low=-0.18, open_=60, brow=0.065, flare=0.07, peak=0.015, fwd=0.01)


def hansel(o):
    top = workshirt(o, '#d0c4a8', sleeve=0.75, drop=0.0, extra=[braces(o, '#5a3a24', 0.08, 0.02), panel('#5a3a24', 0.08 * o.k, o.Y(0.7), o.Y(0.78))], belt=None)
    o.vest(garb(o.c, '#4e6a3e', extra=[edge('#c8a040', 0.012)]), 0.18, opening=lambda t: 0.55 + 0.2 * t, gap=0.022)
    o.legs(fabric('#6a4a30', 'leather', extra=[vary(0.1, 10), edge('#c8a040', 0.01)]), to=0.5, ease=0.012, thick=0.005)
    o.legs(fabric('#d8d0c0', 'knit', extra=[hband('#8a2a2a', o.knee - 0.03, 0.01)]), frm=0.55, to=0.97, gap=0.004, seat=False, rows=5)
    o.legs(o.c.skinmat, frm=0.45, to=0.6, gap=0.0, seat=False, rows=3)
    o.boots('#3a2a20', 0.1)


def hansel_hat(o):
    under(o, 0.05, 0.012)
    H = brimhat(o, '#3e5a34', 'felt', '#8a2a2a', h=0.09, brim=0.05, top=0.75, pinch=0.15)
    o.head(feather(H.W([(0.09, 0.02, -0.02), (0.11, 0.08, -0.06), (0.11, 0.14, -0.12)]), 0.015, up=(1, 0, 0)), plume_mat('#c83a2a'))


def gretel(o):
    kirtle(o, '#3e5a8a', None, '#dcd4c4', None, '#8a2a30', None, apron_='#d8d0bc', sleeve=0.5, y1=o.knee - 0.14, flare=0.15, lace='#c8a040', trimc='#c8a040', puff=0.025, cut=0.9)
    o.legs(fabric('#d8d0c0', 'knit'), frm=0.4, to=0.97, gap=0.006, seat=False, rows=5)


c = small().pack('kids', 1024)
c.head('girl', dict(cheek=1.9, er=0.0205), fem=True, lash=0.35, skin=dict(lip=SKIN, lipA=0.0, lidA=0.1, linerA=0.4, blushA=0.5), paints=[lambda fp: freckles(fp, '#9a5a3a', 0.4, 200)])
c.head('boy', dict(jaw=0.9, chinw=0.44, nw=0.017, ntip=0.0115, brow=0.8), skin=dict(blushA=0.45), brows=dict(w=0.0032), paints=[lambda fp: freckles(fp, '#9a5a3a', 0.5, 200)])
c.part('redhood', redhood); c.wear('hood', red_hood)
c.part('hansel', hansel); c.wear('hat', hansel_hat)
c.part('gretel', gretel); c.wear('braids', lambda o: pigtails(o, 0.22, 0.026, 'braid', tiec='#3e5a8a'))
c.emit()
