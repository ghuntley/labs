"""Clothes of the townsmen, servants and musicians."""
from garb import *


def livery(o):
    """Royal household: maroon tabard over grey sleeves."""
    red, grey, tan = '#6a2434', '#b4aa98', '#8a6a3a'
    jerkin(o, red, None, grey, None, 'velvet', drop=0.30, sdrop=0.0, trimc=tan, tw=0.012, cut=0.86, shape='v', cw=0.06, belt='#6a4a2a', buckle_=None, collar=False,
           extra=[vstripe(tan, 0, 0.006, y1=o.Y(0.86))], puff=0.022, flare=0.04, neck=o.high(0.02))
    trews(o, '#a89c88', None, '#4a3428', 0.55, cls='knit')


def livery_cap(o):
    put_hair(o, h_under(o.fp, 0.06, 0.012))
    H, m = hat_cap(o.fp, 0.11, 1.3, 0.05, 10, 0.018, 0.012, 0.01)
    o.head(m, fabric('#6a2434', 'velvet', extra=[where(lambda t: sstep(2.2, 1.9, t['row']), '#8a6a3a', 1, 0.3), lambda t: t.mul(1 - 0.12 * (np.abs(np.sin(t['ang'] * 4)) < 0.08))]), name='cap')


def gala(o):
    tunic(o, '#4a6a5a', 'a', '#8a8070', 'b', drop=0.24, cls='velvet', trimc=GOLD, tw=0.014, front=GOLD, puff=0.035, belt=metal('#b08a40', 0.35), buckle_=None, cuffc=None,
          pat=('#5e8068', 0.07, 0.6, 0.2), collar='trim', flare=0.06)
    o.cuff(FB('#8a8070', 'b', 'silk', extra=[edge(GOLD, 0.01)]), 0.86, 0.12, 0.018, 0.012)
    trews(o, '#b8b0a0', 'c', '#3a2c24', 0.3, breech='#4a6a5a', bslot='a', extra=[stripes(GOLD, 0.06, 0.15, 0, 0.7)])


def noble_(o):
    jerkin(o, '#5a6a7a', 'a', '#c8bca0', 'b', 'brocade', drop=0.16, sdrop=0.26, trimc='#c8a860', pat=('#7a8a98', 0.08, 0.6, 0.3), sextra=[quilt(0.035, 0.5)], belt='#4a3424')
    o.necklace(0.13, GOLD, '#2a6a8a', r=0.006, gap=0.03)
    trews(o, '#6a6458', 'c', '#4a3428', 0.85, cuff=0.05)


def commoner(o):
    jerkin(o, '#7a6a48', 'a', '#c0b498', 'b', 'cloth', drop=0.0, sdrop=0.24, cut=None, opening=lambda t: 0.18 + 0.25 * t, belt='#4a3424', buckle_=None, sleeve=0.7, ease=0.014,
           extra=[stains('#4a3a28', 0.25, 8, 0.25)], sextra=[stains('#8a7a60', 0.25, 8, 0.25)], collar=False, neck=o.neck(0.05), bottom=0.24)
    pouch(o, leather('#6a4a30'))
    trews(o, '#6a5e50', 'c', '#4a3a2c', 0.5, ease=0.008, extra=[grime(0.25, 0.5, '#4a3c2c', 0.4)])


def musician(o):
    tunic(o, '#4a5a58', 'a', None, drop=0.30, cls='cloth', trimc='#b8b0a0', tw=0.012, front='#b8b0a0', belt='#2e2a28', buckle_=SILVER, cuffc='#b8b0a0', flare=0.05,
          extra=[where(lambda t: sstep(0.006, 0.003, np.abs(((t.y - o.Y(0.4)) / 0.07) % 1 - 0.5) * 0.07) * (np.abs(t.x) < 0.06) * (t.z > 0) * (t.y > o.Y(0.36)) * (t.y < o.Y(0.9)), '#b8b0a0')])
    trews(o, '#b8b0a0', None, '#2a2624', 0.8, cls='knit')


def band_cap(o):
    put_hair(o, h_under(o.fp, 0.05, 0.01))
    H, m = hat_cap(o.fp, 0.08, 1.15, 0.055, 10, 0.016, 0.015)
    o.head(m, fabric('#3e4a4a', 'felt', extra=[where(lambda t: sstep(2.2, 1.9, t['row']), '#b8b0a0')]), name='cap')


def beret(o):
    put_hair(o, h_under(o.fp, 0.07, 0.012))
    H, m = hat_beret(o.fp, 1.55, 0.07, pleats=7)
    o.head(m, FB('#6a5a7a', 'a', 'velvet', extra=[where(lambda t: sstep(2.3, 2.0, t['row']), GOLD, 1, 0.5)]), name='beret')
    o.head(feather(H.W([(0.09, 0.02, 0.03), (0.14, 0.08, -0.02), (0.15, 0.13, -0.12), (0.13, 0.12, -0.2)]), 0.022, up=(1, 0.3, 0)), plume_mat('#e0d8c8'))


c = man().pack('town', 1024)
for n, f in (('livery', livery), ('gala', gala), ('noble', noble_), ('commoner', commoner), ('musician', musician)): c.part(n, f)
for n, f in (('cap', livery_cap), ('bandcap', band_cap), ('beret', beret)): c.wear(n, f)
c.emit()
