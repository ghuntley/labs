"""Shared heads, hair and dresses for the women of Far Far Away."""
from garb import *

c = woman().pack('women', 1024)
c.common()
c.head('plain', FACES_F['plain'])
c.head('round', FACES_F['round'], skin=dict(blushA=0.5), paints=[lambda fp: freckles(fp, '#9a5a3a', 0.35, 200)])
c.head('long', FACES_F['long'], brows=dict(arch=0.006))
c.head('heart', FACES_F['heart'])
c.head('full', FACES_F['full'])
c.head('old', FACES_F['old'], age=1.0, lash=0.25)

c.wear('bun', lambda o: put_hair(o, h_bun(o.fp, at=(180, 15), r=0.048, puff=0.014)))
c.wear('lowbun', lambda o: put_hair(o, h_bun(o.fp, at=(180, -25), r=0.05, puff=0.01, side=0.012, seed=7)))
c.wear('bob', lambda o: put_hair(o, h_bob(o.fp, 0.10, 0.016, 0.016, curl_in=0.012, open_=64)))
c.wear('waves', lambda o: put_hair(o, h_bob(o.fp, 0.24, 0.016, 0.02, wave=0.008, open_=66, rows=26)))
c.wear('updo', lambda o: put_hair(o, h_updo(o.fp, 0.12, (0.07, 0.085, 0.08))))


def pony(o):
    st, r = gathered(o.fp, (180, 5)); put_hair(o, st); put_tail(o, r, (0, 0.2, -1), 0.28, 0.032, wave=0.006)


def plait(o):
    st, r = gathered(o.fp, (180, -28)); put_hair(o, st); put_tail(o, r, (0, -0.5, -1), 0.36, 0.03, 'braid')


c.wear('pony', pony); c.wear('plait', plait)


def gala(o):
    gown(o, '#7a3a5a', 'a', '#b0a8a0', 'b', 'velvet', cut=0.82, shape='scoop', cw=0.10, scol='#b0a8a0', flare=0.2, puff=0.03, pcol=None, girdle=GOLD, bands=3, pat=('#9a5a78', 0.09, 0.5, 0.2))
    o.necklace(0.08, GOLD, '#a01828')


def gala2(o):
    gown(o, '#4a6a7a', 'a', '#c0b090', 'b', 'silk', cut=0.80, shape='square', cw=0.11, flare=0.26, prof=[(0, 0), (0.15, 0.08), (0.5, 0.2), (1, 0.3)], hangsl=0.07, panel_=False, bands=2,
         girdle=GOLD, train=0.1, sextra=[motif(GOLD, 0.12, 0.6, 0.4, 'fleur')])


def noble_(o):
    gown(o, '#8a7a50', 'a', '#b8b0a0', 'b', 'brocade', cut=0.84, shape='scoop', cw=0.09, flare=0.16, panel_=False, bands=1, trimc='#c8b080', pat=('#a89868', 0.1, 0.6, 0.2),
         girdle=None, scol='#b8b0a0')
    o.belt(leather('#5a4030'), lambda a: o.vwaist(0.28, 0.05)(a) + 0.005, 0.025, 0.02, buckle_=BRASS)


def commoner(o):
    kirtle(o, '#6a7a5a', 'a', CREAM, None, '#7a5a48', 'c', apron_='#d0c8b4')


def commoner2(o):
    gown(o, '#7a6a80', 'a', CREAM, None, 'cloth', cut=0.82, shape='scoop', cw=0.09, trimc='#c8b898', tw=0.012, sleeve=0.75, flare=0.15, y1=0.10, panel_=False, bands=1, vdrop=0,
         sextra=[grime(0.1, 0.35, '#5a4a38', 0.35)])
    o.belt(fabric(CREAM), 0.28, 0.04, 0.02, buckle_=None)


def circlet_(o):
    S_ = scalp_of(o.fp); P = circlet(S_, 40, 0.024, 12, 28)
    o.head(sweep(P, 0.005, 5, closed=True), metal(GOLD, 0.3)); o.head(gem(P[14] + A(0, 0, 0.006), (0, 0.3, 1), 0.011), M('gem', '#a01828'))


def coif(o):
    put_hair(o, h_under(o.fp, 0.03, 0.01, a0=60))
    H = Hat(o.fp, 0.045, 28, 0.02)
    o.head(H.lathe([(0.97, 0.0), (1.04, -0.005), (1.08, 0.015), (1.25, 0.05), (1.2, 0.09), (0.8, 0.12), (0.01, 0.13)], lambda i, a, r, h: (r * (1 + 0.04 * np.sin(a * 8) * (i > 2)), h)), fabric('#d8d0c0', extra=[folds(0.002, 120, (1, 0, 0.5), 2, 1, 0.08)]))


c.pack('gowns', 1024)
for n, f in (('gala', gala), ('gala2', gala2), ('noble', noble_), ('commoner', commoner), ('commoner2', commoner2)): c.part(n, f)
c.wear('circlet', circlet_); c.wear('coif', coif)
c.emit()
