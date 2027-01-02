"""Named women: the red carpet reporter, the three maidens, Priscilla, Sleeping Beauty and the witches."""
from roles import *


def reporter(o):
    """Invented flamboyant socialite: sequinned magenta column gown, feather stole, big jewels."""
    mag, gold = '#b0206a', '#e0b44a'
    top = o.top(sequin(mag, '#e0508a', extra=[edge(gold, 0.014)]), 0.24, cut=o.cut(0.84, 0.88, 0.10, shape='v', bshape='scoop'), n=36, sleeves=o.sleeve(0.95, 0.006), hang=0.5)
    G, rig = o.skirt(sequin(mag, '#e0508a', extra=[edge(gold, 0.04, 'hem'), vfolds(0.003, 30, 0.08)]), 0.28, 0.03, 0.1, 8, 0.015, prof=[(0, 0), (0.5, 0.03), (0.75, 0.06), (1, 0.2)], back=0.15)
    o.belt(metal(gold, 0.3), 0.28, 0.04, 0.022, buckle_=None)
    o.jewel(top, 0, 0.8, 0.016, '#20a0c0')
    o.cuff(fur_trim('#f0d8e4', p1=0.3), 0.8, 0.16, 0.02, 0.01)
    o.puff(fur_trim('#f0d8e4', p1=0.3), 0.0, 0.26, 0.045, 0.012)
    o.necklace(0.07, gold, '#20a0c0', r=0.006, pearls=True, size=0.016)
    o.under('#c89a40')


def reporter_hair(o):
    hair(o, h_updo(o.fp, 0.13, (0.085, 0.10, 0.09), -0.03, -10))
    P, up = head_ring(o.fp, 0.075, 16, 0.03, 24)
    o.head(sweep(P, 0.007, 5, closed=True), metal(GOLD, 0.3))
    o.head(gem(P[12] + A(0, 0.005, 0.01), (0, 0.3, 1), 0.016), M('gem', '#20a0c0'))
    for i, c in enumerate(('#e0408a', '#f0c040', '#30b0c0')):
        dx = 0.05 + i * 0.015
        o.head(feather([(dx, 0.14, 0.0), (dx + 0.03, 0.24, -0.02 - i * 0.03), (dx + 0.05, 0.32 - i * 0.03, -0.08 - i * 0.04), (dx + 0.05, 0.34 - i * 0.05, -0.16 - i * 0.04)], 0.025, up=(1, 0, 0.3)), plume_mat(c))


def jill(o):
    kirtle(o, '#6a7a80', None, '#cfc6b0', None, '#4e5a60', None, apron_='#c8bca0', sleeve=0.7, y1=0.08, flare=0.15, puff=0.012, cut=0.84, extra=[dirt(0.15)], sextra=[grime(0.05, 0.3, '#5a4a38', 0.3)])


def molly(o):
    kirtle(o, '#7a7448', None, '#d0c4a4', None, '#6a5a34', None, sleeve=0.85, y1=0.08, flare=0.15, puff=0.0, cut=0.84, trimc='#b8a070', sextra=[grime(0.05, 0.3, '#5a4a38', 0.3)])


def bess(o):
    kirtle(o, '#8a5a44', None, '#d4c8b0', None, '#5a3a2c', None, apron_='#b8aa90', sleeve=0.6, y1=0.1, flare=0.16, puff=0.018, cut=0.84, sextra=[plaid('#6a4030', None, 0.08, 0.4)])


def jill_hair(o):
    hair(o, h_bun(o.fp, 0.012, (180, 5), 0.045, 0.006))
    # braided crown
    P, up = head_ring(o.fp, 0.07, 18, 0.022, 20)
    Q = resample(np.vstack([P, P[:1]]), 61)[:-1]; r = 0.016 * (1 + 0.18 * np.sin(np.arange(60) * 2.1))
    m = sweep(Q, r, 6, closed=True, up=up); m.fill('seed', 0.3); m.fill('t', 0.5); o.head(groom_merge([m]), hairmat())


def molly_hair(o):
    under(o, 0.05, 0.012, a0=55)
    hooded(o, '#a89c80', '#8a8068', vol=0.025, peak=0.01, open_=(0.078, 0.115), drop=0.10, fwd=0.01, drape_=0.05)


def bess_hair(o):
    hair(o, h_bob(o.fp, 0.13, 0.016, 0.016, wave=0.006, open_=62, flip=0.01))


def priscilla(o):
    """Drive-through uniform: laced bodice, white blouse, little cap."""
    kirtle(o, '#3a3a48', None, '#dcd6c8', None, '#2e2c36', None, apron_='#d8d0c0', sleeve=0.5, y1=0.25, flare=0.14, lace='#c8a040', trimc='#c8a040', puff=0.025, cut=0.84)


def priscilla_hair(o):
    hair(o, h_bun(o.fp, 0.012, (180, -10), 0.045, 0.008))
    skullcap(o, '#c8a040', 'cloth', h=0.07, y=0.065, tilt=12, off=0.026, extra=[hatrow('#8a2a2a', 0.5, 2.0)])


def beauty(o):
    gown(o, '#7a8ac8', None, '#c8c0e0', None, 'silk', cut=0.82, shape='scoop', cw=0.10, trimc='#d8c8f0', flare=0.22, prof=[(0, 0), (0.2, 0.08), (0.6, 0.18), (1, 0.26)], hangsl=0.06, panel_=True, bands=1,
         girdle=SILVER, train=0.15, sextra=[motif('#e0e0f8', 0.14, 0.5, 0.2, 'star')])
    o.necklace(0.07, SILVER, '#6080e0')


def beauty_hair(o):
    hair(o, h_bob(o.fp, 0.32, 0.016, 0.022, wave=0.01, open_=68, rows=28))
    m, J = tiara_(o.hairmesh, o.fp, 0.09, 0.04, 0.05, 0.035)
    o.head(m, metal(GOLD, 0.3)); o.head(jewels(J[:3], 1.3), M('gem', '#6080e0'))


def witch(o):
    col = '#3a3040'
    top = o.top(GB(o.c, col, 'a', amt=1.2, extra=[dirt(0.3, '#1a1418'), vee(o, '#6a5a48', 0.7, 0.06, dm=0)]), 0.2, neck=o.high(0.03), sleeves=o.sleeve(0.9, 0.014), hang=0.5)
    o.bell(FB(col, 'a', extra=[lining('#5a2a4a')]), 0.5, 0.92, 0.06, 0.1, swing=False)
    o.skirt(SK(col, 'a', extra=[dirt(0.3, '#1a1418'), grime(0.0, 0.4, '#2a2018', 0.5)]), 0.26, 0.08, 0.16, 10, 0.025, hem=rag(0.06, 13))
    o.belt(fabric('#7a6a48'), 0.26, 0.03, 0.024, buckle_=None)
    pouch(o, leather('#4a3a2a')); pouch(o, M('gloss', '#4a8a3a', 0.2), -1.1, 0.12, (0.03, 0.04, 0.03))
    cloak(o, '#2a242c', 1.0, '#4a2a40', clasp=IRON, spread=1.3)
    o.under('#1e1a1a')


def witch_hat(o):
    hair(o, h_bob(o.fp, 0.2, 0.012, 0.012, wave=0.008, open_=70, rag=0.03))
    conehat(o, '#2a242c', 'felt', '#6a3a6a', h=0.30, bend=0.10, side=0.03, brim=0.13, y=0.065, off=0.03, tilt=10, floppy=0.8)


c = woman().pack('ladies', 1024)
c.head('reporter', D(FACES_F['long'], dict(bone=1.8, cheek=1.4, mouth=dict(lip_u=0.009, lip_l=0.012, full_u=0.005, full_l=0.006), mw=0.031)), lash=0.7,
       skin=dict(lip='#c01848', lipA=0.95, lid='#7a4a9a', lidA=0.7, blushA=0.55), brows=dict(arch=0.008, w=0.0028), extra=lambda fp, o: fp.add(earrings(fp, 0.025, 0.008), metal(GOLD, 0.3)))
c.head('jill', D(FACES_F['plain'], dict(cheekw=1.06, cheek=1.8)), paints=[lambda fp: freckles(fp, '#9a5a3a', 0.4, 200)], skin=dict(blushA=0.5))
c.head('molly', D(FACES_F['long'], dict(chin=-0.112, cheek=1.3)), ears=0)
for n, f in (('gown', reporter), ('dress1', jill), ('dress2', molly), ('dress3', bess)): c.part(n, f)
for n, f in (('updo', reporter_hair), ('crownbraid', jill_hair), ('wimple', molly_hair), ('loose', bess_hair)): c.wear(n, f)
c.pack('ladies2', 1024)
c.head('priscilla', D(FACES_F['round'], dict(nz=0.02)), skin=dict(blushA=0.55), paints=[lambda fp: freckles(fp, '#9a5a3a', 0.5, 200)])
c.head('witch', D(FACES_F['old'], dict(nz=0.045, ntip=0.013, nw=0.018, nbump=0.008, nup=-0.008, ny=-0.048, chin=-0.122, chinz=0.02, chinw=0.36, my=-0.076, hollow=1.2, bone=1.6, fold=1.6, bags=1.2)),
       age=1.3, lash=0, skin=dict(lip='#5a3a3a', lid='#4a3a4a', lidA=0.6, socketA=0.4), brows=dict(w=0.0035, tilt=0.004, arch=0.006), extra=lambda fp, o: wart(fp, 0.012, -0.035, 0.005))
for n, f in (('uniform', priscilla), ('royal', beauty), ('robe', witch)): c.part(n, f)
for n, f in (('cap', priscilla_hair), ('tiara', beauty_hair), ('hat', witch_hat)): c.wear(n, f)
c.emit()
