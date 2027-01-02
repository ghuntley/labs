"""Dwarves: the royal coachman and the smiths of the forge."""
from roles import *

GREY, CRIMSON = '#5e5a5c', '#8a1e24'


def driver(o):
    top = tunic(o, GREY, None, drop=0.30, cls='cloth', trimc=CRIMSON, tw=0.022, front=CRIMSON, belt='#3a2a22', buckle_=BRASS, cuffc=CRIMSON, collar='trim', ease=0.014, gap=0.012, flare=0.06,
                extra=[vee(o, CRIMSON, 0.7, 0.09), studs(o, BRASS, 0.3, 0.65, 3, r=0.016)], pat=('#6e6a6c', 0.06, 0.4))
    trews(o, '#4a4446', None, '#3a2a22', 0.7, ease=0.012, cuff=0.06)


def driver_cap(o):
    under(o, 0.06, 0.012)
    H, m = hat_cap(o.fp, 0.11, 0.95, 0.055, 10, 0.018, 0.03, lean=0.02)
    o.head(m, fabric(GREY, 'felt', extra=[hatrow(CRIMSON, 0.5, 2.8)]), name='cap')
    o.head(gem(H.W((0, 0.02, H.rz + 0.008)), (0, 0, 1), 0.014), metal(GOLD, 0.3))


def smith(o):
    top = workshirt(o, '#8a7a60', 'a', sleeve=0.45, drop=0.3, extra=[dirt(0.4, '#2a2420'), *bib(o, '#5a3e2a', 0.85)], belt=None, ease=0.016)
    bibapron(o, '#5a3e2a', o.knee - 0.04, 1.1, [stains('#1e1814', 0.5, 10, 0.35), edge_wear('#8a6a48', 0.02, 0.5)], 'leather', gap=0.04)
    o.gloves(leather('#4a3626', 0.6, dens=0.6))
    o.cuff(leather('#4a3626', 0.6), 0.8, 0.2, 0.012, 0.012)
    trews(o, '#4e463c', 'c', '#2e241e', 0.6, ease=0.014)


def miner(o):
    top = workshirt(o, '#7a6a58', 'a', sleeve=0.9, drop=0.25, extra=[dirt(0.4), braces(o, '#4a3424', 0.12, 0.022)], belt='#3a2a20')
    trews(o, '#4e463c', 'c', '#2e241e', 0.6, ease=0.014)


def lamp_helm(o):
    under(o, 0.05)
    H = brimhat(o, '#a8843a', 'metal', h=0.09, brim=0.03, top=0.7, off=0.02)
    p = H.W((0, 0.05, H.rz + 0.01))
    o.head(lathe([(0.02, 0), (0.028, 0.03), (0.001, 0.03)], 10, c=p, rot=rotm(90, 0, 0)), metal(BRASS, 0.3))
    o.head(sphere(p + A(0, 0, 0.032), (0.022, 0.022, 0.008), 8, 4), M('glow', '#ffd890', emit=1.0))


c = dwarf().pack('dwarves', 1024)
c.common()
bushy = dict(w=0.0065, th=0.004, arch=0.003)
c.head('coach', dict(jaw=0.96, chinw=0.5, nz=0.034, ntip=0.017, jowl=0.3, dchin=0.0), brows=bushy, skin=dict(blushA=0.45),
       extra=lambda fp, o: (goatee(fp, 0.012, 0.04, 0.8, stache=False), moustache(fp, 1.4, 0.008, 0.006, curl_=0.01, fat=1.2)))
c.head('smith1', dict(), brows=bushy, skin=dict(blushA=0.5, noseA=1.0), extra=lambda fp, o: beard(fp, 0.018, 0.14, 1.1, cheek=0.7, point=0.35, fwd=0.55, locks=8, fat=1.5, w=1.5))
c.head('smith2', dict(jaw=1.08, ntip=0.021, nw=0.03, bags=1.0), age=0.8, brows=bushy, line=None, extra=lambda fp, o: beard(fp, 0.02, 0.11, 1.15, cheek=0.7, point=0.1, fork=0.5, fwd=0.55, locks=8, fat=1.6, w=1.6))
c.head('smith3', dict(jaw=0.98, cheek=2.2, ntip=0.02, nup=0.004), brows=bushy, skin=dict(blushA=0.6), extra=lambda fp, o: beard(fp, 0.018, 0.08, 1.1, cheek=0.7, point=0.2, fwd=0.5, fat=1.4, w=1.5))
c.part('driver', driver); c.part('smith', smith); c.part('miner', miner)
c.wear('cap', driver_cap); c.wear('lamp', lamp_helm)
c.wear('shag', lambda o: hair(o, h_bob(o.fp, 0.09, 0.018, 0.016, flip=0.015, wave=0.005)))
c.wear('kerchief', lambda o: (under(o, 0.07), kerchief(o, '#7a3a2a', 'a')))
c.wear('fringe', lambda o: hair(o, h_fringe(o.fp, 0.022)))
c.emit()
