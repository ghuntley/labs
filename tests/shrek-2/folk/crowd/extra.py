"""Outfits, hats and heads made only for crowds. Built with the folk toolkit into a scratch folder.
  CAST_OUT=/tmp/folk/crowd/extra CAST_WORK=/tmp/folk/crowd/xw python3 extra.py [men women stout kids]"""
import os, sys, glob, shutil, subprocess
HERE_ = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE_, '..', 'lib'))
from roles import *

A1, B1, C1 = '#8a6a5a', '#b0a48c', '#6a6a78'   # reference tones of slots a, b, c
LIN = '#d4c8ae'


def pbelt(o, y=0.2, col='#4a3222', w=0.022, buckle=BRASS):
    """Painted belt: survives simplification cleanly."""
    yy = o.Y(y); out = [torso_only(hband(col, yy, w * o.k))]
    if buckle: out.append(where(lambda t: ((np.abs(t.x) < 0.028 * o.k) & (np.abs(t.y - yy) < w * 1.2 * o.k) & (t.z > 0)) * 1.0, buckle, 1, 0.6))
    return out


def laced(o, y0, y1, w=0.02, col='#3a2a20', bg=None, dm=0):
    a, b = o.Y(y0), o.Y(y1); k = o.k; out = []
    if bg: out.append(panel(bg, w * k, a, b, dm=dm))
    out.append(where(lambda t: ((np.abs(t.x) < w * k) & (t.z > 0) & (t.y > a) & (t.y < b) & (np.abs(t['part']) < 0.5) & (np.abs(((t.y + np.abs(t.x) * np.sign(t.x)) / (0.045 * k)) % 1 - 0.5) < 0.16)) * 1.0, col))
    return out


def tone(k=0.75): return shade_of(A1, k)


def body(o, col=A1, slot='a', col2=B1, slot2='b', cls='cloth', extra=(), sleeve=0.96, ease=0.01, bottom=0.16, neck=None, gap=0.01, hang=0.4, pat=None, **sk):
    return o.top(GB(o.c, col, slot, cls, (slot2, col2) if slot2 else None, extra=extra, pat=pat), bottom, neck=neck or o.high(0.02), sleeves=o.sleeve(sleeve, ease, **sk), gap=gap, hang=hang)


def sl(col=B1): return sleeves_only(all_(col, 2))


def capelet(o, col, low=0.62, dm=2, point=0.0, edgec=None, arm=0.22):
    """Painted shoulder cape or shawl: stays clean when arms go up."""
    u, h = o.b['upperarm'][0], o.b['hand'][0]; xa = lerp(u, h, arm)
    def d(t):
        ax = np.abs(t.x)
        y0 = o.Y(low) - point * o.k * np.clip(1 - ax / (o.cw * 1.1), 0, 1)
        return np.minimum(xa - ax, t.y - y0)
    out = [where(lambda t: sstep(-0.004, 0.004, d(t)), col, dm=dm)]
    if edgec is not None: out.append(where(lambda t: sstep(-0.004, 0.004, d(t)) * sstep(0.03, 0.022, d(t)), edgec, dm=3 if edgec is not LIN else 0))
    return out


def cowl(o, col, slot=None, grow=0.03, low=-0.17, open_=58, brow=0.06, flare=0.05, peak=0.0, cls='cloth'):
    """Single-skinned hood that survives simplification."""
    fp = o.fp; G, _ = helm_shell(fp, grow, low, 24, 9, open_, brow, flare, peak, 0.0)
    c = A(0, 0, fp.I['zc']); m = shell_from(G, True, 0.0)
    if ((m.v - c) * m.n).sum() < 0: m.flip()
    m.a['u'] = m.a['uv'][:, 0]
    w = to_world(fp, m); L = w.a['lp']
    hw = sstep(fp.I['chin'] - 0.06, fp.I['chin'] + 0.03, L[:, 1])
    o.sk.blend(w, {'head': hw, 'neck': (1 - hw) * 0.4, 'upperchest': (1 - hw) * 0.6}); w.meta['nohelp'] = True
    return o.add(w, FB(col, slot, cls, extra=[folds(0.003, 60, (0.3, 1, 0.2), 2, 1, 0.08)]), name='hood')


def dagged(amp=0.05, n=12): return lambda a: amp * np.abs(((a * n / 6.283) % 1) - 0.5) * 2


# ------------------------------------------------------------------ men
def yeoman(o):
    """Long belted tunic with a contrasting yoke and cuffs."""
    ex = [torso_only(where(lambda t: sstep(o.Y(0.80), o.Y(0.82), t.y + 0.04 * np.cos(t.x * 30)), B1, dm=2)), cuffband(o, B1, 0.82, 2), *laced(o, 0.72, 1.05, 0.015), *pbelt(o, 0.2)]
    body(o, extra=ex, sleeve=0.95, ease=0.014)
    o.hem(SK(A1, 'a', b=('b', B1), extra=[trim(B1, 0.05, 0.0, 'hem', dm=2), *pbelt(o, 0.2)]), 0.24, 0.42, 0.08, famp=0.014, gap=0.014)
    trews(o, C1, 'c', '#4a3426', 0.6, ease=0.006)


def tradesman(o):
    """Shirt, leather apron, rolled sleeves."""
    ex = [*bib(o, A1, 0.8, 0.11, dm=2), vee(o, '#a89878', 0.86, 0.04)]
    body(o, B1, 'b', A1, 'a', extra=ex, sleeve=0.62, ease=0.016, bottom=0.1)
    o.bare_arms(0.55)
    o.skirt(SK(A1, 'a', extra=[dirt(0.3), pocket(o, tone(0.7), 0.0, -0.1, 0.07, 0.05)]), 0.24, o.knee - 0.08, 0.06, 5, 0.01, n=14, gap=0.03, a=(-1.1, 1.1), closed=False, chains=3, segs=2, follow=0.8, name='apron', inner=0.4)
    trews(o, C1, 'c', '#3e2e24', 0.35, ease=0.012)


def merchant(o):
    """Knee-length gown with wide sleeves and a fur collar."""
    ex = [vstripe('#5a4434', 0, 0.028), vstripe(GOLD, 0.033, 0.006, both_=True, metal=0.5), cuffband(o, '#5a4434', 0.84), *pbelt(o, 0.22, '#3a2618', 0.025, GOLD)]
    body(o, cls='velvet', slot2=None, extra=ex, ease=0.014, bell=0.03, pat=(hx(tone(1.2)), 0.1, 0.5, 0.1))
    o.skirt(SK(A1, 'a', 'velvet', extra=[vstripe('#5a4434', 0, 0.028), trim('#5a4434', 0.06, 0.0, 'hem'), *pbelt(o, 0.22, '#3a2618', 0.025, GOLD)]), 0.26, o.knee - 0.22, 0.17, 9, 0.025, gap=0.016, follow=0.8)
    o.mantle(fabric('#6a5440', 'fur', extra=[vary(0.2, 30)]), 0.06, 0.03, thick=0.02, puff=0.015)
    trews(o, C1, 'c', '#2e2420', 0.2)


def parti(o):
    """Parti-coloured doublet and hose."""
    ex = [half(B1, 2), *pbelt(o, 0.2, '#2e2420', 0.018, GOLD), cuffband(o, GOLD, 0.9, 0, 0.5)]
    body(o, cls='velvet', extra=ex, ease=0.01, puff=0.02)
    o.hem(SK(A1, 'a', 'velvet', ('b', B1), extra=[half(B1, 2), edge(GOLD, 0.02, 'hem'), *pbelt(o, 0.2, '#2e2420', 0.018, GOLD)]), 0.24, 0.26, 0.09, famp=0.016, gap=0.014, hem=dagged(0.04, 14))
    trews(o, C1, 'c', '#2e2420', 0.15, cls='knit', extra=[half('#a8844a', 0)])


def traveller(o):
    """Tunic under a short shoulder cape."""
    body(o, col2=C1, slot2='c', extra=[*capelet(o, C1, 0.66, 2, 0.06, hx(shade_of(C1, 0.7))), *pbelt(o, 0.2), cuffband(o, '#5a4030', 0.8)], ease=0.014)
    o.hem(SK(A1, 'a', extra=[*pbelt(o, 0.2), dirt(0.25)]), 0.24, 0.34, 0.06, famp=0.012, gap=0.014)
    o.mantle(SK(C1, 'c'), 0.05, 0.03, thick=0.015, puff=0.012)
    trews(o, '#5a4a3a', None, '#3e2c20', 0.85, cuff=0.05, ease=0.006)


def courtier(o):
    """Doublet with slashed sleeves, sash and a half cape."""
    ex = [sleeves_only(stripes(B1, 0.05, 0.4, 1, dm=2)), vstripe(GOLD, 0, 0.008, metal=0.5), sash(o, B1, 0.035, dm=2), *pbelt(o, 0.2, GOLD, 0.015, None), cuffband(o, LIN, 0.9)]
    body(o, cls='velvet', extra=ex, ease=0.01, puff=0.03, pat=(hx(tone(1.2)), 0.09, 0.5, 0.2))
    o.hem(SK(A1, 'a', 'velvet', extra=[edge(GOLD, 0.025, 'hem'), vstripe(GOLD, 0, 0.008, metal=0.5)]), 0.24, 0.2, 0.08, famp=0.012, gap=0.014)
    o.cape(SK(C1, 'c', 'velvet', extra=[lining(hx(shade_of(C1, 0.6)), dm=3), edge(GOLD, 0.025)]), 0.75, gap=0.04, spread=1.3)
    trews(o, '#d0c6b0', None, '#2a2220', 0.2, breech=A1, bslot='a', puff=0.045)


def friar(o):
    """Robed scholar or monk."""
    ex = [*capelet(o, hx(tone(0.72)), 0.7, 3, 0.08), cuffband(o, tone(0.75), 0.85, 3), *pbelt(o, 0.25, '#c8b890', 0.014, None), vstripe('#c8b890', 0.06, 0.01, y1=o.Y(0.25))]
    body(o, slot2=None, extra=ex, ease=0.016, bell=0.04)
    o.skirt(SK(A1, 'a', extra=[*pbelt(o, 0.25, '#c8b890', 0.014, None), vstripe('#c8b890', 0.06, 0.012, y0=o.knee - 0.1)]), 0.28, 0.06, 0.15, 10, 0.025, gap=0.016)
    o.mantle(SK(A1, 'a', extra=[lambda t: t.mul(0.75)]), 0.05, 0.03, thick=0.015, puff=0.015)
    o.under()


# ---- men's hats
def bycocket(o):
    under(o, 0.07)
    H = brimhat(o, C1, 'felt', None, 'c', h=0.11, brim=0.07, top=0.55, extra=[hatrow(B1, 3.8, 4.6)], up=lambda a: 0.05 * np.clip(-np.cos(a), 0, 1) + 0.01 * np.sin(a) ** 2)
    o.head(feather(H.W([(0.08, 0.03, 0.0), (0.1, 0.1, -0.06), (0.1, 0.15, -0.16)]), 0.02, up=(1, 0.2, 0)), plume_mat('#d8c8a0'))


def chaperon(o):
    under(o, 0.05)
    H = Hat(o.fp, 0.05, 8, 0.02, 24)
    o.head(H.lathe([(0.95, 0.0), (1.1, -0.01), (1.32, 0.02), (1.3, 0.06), (1.1, 0.08), (1.25, 0.11), (1.0, 0.15), (0.5, 0.16), (0.01, 0.15)], lambda i, a, r, h: (r * (1 + 0.06 * np.sin(a * 6 + i)), h)),
           FB(C1, 'c', extra=[lambda t: t.mul(0.85 + 0.15 * np.sin(t['ang'] * 6 + t['row']))]), name='hat')
    p = H.W((H.rx * 1.2, 0.03, -0.02))
    o.head(sweep(curve([p, p + A(0.03, -0.1, 0), p + A(0.04, -0.24, 0.02)], 6), np.array([[0.03, 0.012]] * 6) * np.linspace(1, 0.7, 6)[:, None], 6), FB(C1, 'c'))


def tallhat(o):
    under(o, 0.08)
    H, m = hat_cap(o.fp, 0.17, 1.2, 0.055, 6, 0.018, 0.02, 0.02)
    o.head(m, FB(A1, 'a', 'velvet', extra=[hatrow(GOLD, 0.5, 2.6, metal_=0.5)]), name='hat')


def floppy(o):
    under(o, 0.07)
    conehat(o, C1, 'felt', B1, 'c', h=0.2, bend=0.14, brim=0.035, side=0.04, r1=0.15)


def kettle(o):
    under(o, 0.07)
    brimhat(o, A1, 'felt', '#4a3424', 'a', h=0.1, brim=0.09, top=0.7, droop=0.025)


def hoodm(o):
    cowl(o, C1, 'c', grow=0.03, peak=0.04, open_=62, brow=0.065, flare=0.07)


def bald(o): hair(o, h_fringe(o.fp, 0.02))


def men_():
    c = man().pack('xmen', 1024)
    for f in (yeoman, tradesman, merchant, parti, traveller, courtier, friar): c.part(f.__name__, f)
    for f in (bycocket, chaperon, tallhat, floppy, kettle, hoodm, bald): c.wear(f.__name__, f)
    c.emit()


# ------------------------------------------------------------------ women
def gown_(o, cut=0.84, shape='scoop', cw=0.09, **kw):
    d = dict(col=A1, slot='a', col2=B1, slot2='b', cls='cloth', cut=cut, shape=shape, cw=cw, trimc=None, panel_=False, bands=0, vdrop=0, flare=0.17, y1=0.06)
    d.update(kw); return gown(o, **d)


def goodwife(o):
    """Plain cote with a linen kerchief over the shoulders."""
    gown_(o, cut=0.9, sleeve=0.95, extra=[*capelet(o, '#cfc3aa', 0.8, 0, 0.1, None, 0.12), cuffband(o, B1, 0.86, 2), *pbelt(o, 0.28, '#5a4030', 0.015, None)],
          sextra=[trim(hx(tone(0.7)), 0.08, 0.0, 'hem', dm=3), trim(B1, 0.025, 0.1, 'hem', dm=2), *pbelt(o, 0.28, '#5a4030', 0.015, None)])


def milkmaid(o):
    """Laced bodice painted on, puffed sleeves, striped overskirt."""
    ex = [sl(), torso_only(where(lambda t: sstep(o.Y(0.78), o.Y(0.76), t.y), tone(0.6), dm=3)), *laced(o, 0.3, 0.74, 0.022, '#e0d4b8')]
    o.top(GB(o.c, A1, 'a', 'cloth', ('b', B1), extra=ex), 0.26, cut=o.cut(0.84, 0.9, 0.09, shape='square'), sleeves=o.sleeve(0.5, 0.012, puff=0.025), n=32)
    o.bare_arms(0.42)
    o.skirt(SK(A1, 'a', b=('b', B1), extra=[stripes(hx(tone(1.25)), 0.12, 0.35, 0, 1.0, dm=3), trim(B1, 0.03, 0.08, 'hem', dm=2), trim(tone(0.6), 0.05, 0.0, 'hem', dm=3)]), 0.32, 0.16, 0.2, 11, 0.03, gap=0.016, bell=1.4)
    o.under('#4a3426', '#c8bca8')


def lady(o):
    """High-waisted houppelande with wide sleeves."""
    ex = [*pbelt(o, 0.55, GOLD, 0.02, None), vee_edge(o, B1, 0.8, 0.08, 0.02, 2), cuffband(o, B1, 0.82, 2)]
    o.top(GB(o.c, A1, 'a', 'velvet', ('b', B1), amt=0.5, extra=ex, pat=(hx(tone(1.2)), 0.1, 0.5, 0.15)), 0.5, cut=o.cut(0.8, 0.86, 0.08, shape='v', bshape='scoop'), n=36, neck=o.neck(), sleeves=o.sleeve(0.93, 0.008, bell=0.045), hang=0.5)
    o.skirt(SK(A1, 'a', 'velvet', ('b', B1), extra=[trim(B1, 0.06, 0.0, 'hem', dm=2), edge(GOLD, 0.02, 'hem', at=0.07), *pbelt(o, 0.55, GOLD, 0.02, None)], pat=(hx(tone(1.2)), 0.1, 0.5, 0.15)), 0.55, 0.03, 0.26, 10, 0.03, bell=1.1, back=0.12)
    o.under()


def ballgown(o):
    """Wide bell skirt with a scalloped overskirt."""
    sc = lambda t: t.y - (0.2 + 0.12 * np.abs(np.cos(np.arctan2(t.x, t.z) * 4)) ** 0.7)
    gown_(o, cls='silk', cut=0.8, shape='square', cw=0.11, sleeve=0.3, puff=0.045, vdrop=0.06, trimc=GOLD, bands=1, prof=[(0, 0), (0.12, 0.12), (0.45, 0.3), (1, 0.4)], y1=0.03, girdle=GOLD,
          extra=[panel(B1, lambda y: 0.02 + 0.05 * np.clip((y - o.Y(0.3)) / 0.3, 0, 1), dm=2)],
          sextra=[motif(hx(tone(1.3)), 0.14, 0.8, 0, 'quatre', dm=3), where(lambda t: sstep(0.004, -0.004, sc(t)), hx(tone(0.68)), 1, dm=3), where(lambda t: sstep(0.016, 0.01, np.abs(sc(t))), GOLD, 1, 0.5)])


def flowergirl(o):
    gown_(o, cut=0.84, sleeve=0.8, scol=B1, y1=0.1, flare=0.2, sextra=[motif(hx(tone(1.35)), 0.11, 0.9, 0, 'flower', dm=3), trim(B1, 0.04, 0.0, 'hem', dm=2)], extra=[*pbelt(o, 0.3, '#6a8a4a', 0.02, None)])


def hennin(o):
    under(o, 0.03, 0.01, a0=70)
    H = conehat(o, A1, 'velvet', GOLD, 'a', h=0.3, bend=0.0, r1=0.14, tilt=32, y=0.06, off=0.008, extra=[stripes(GOLD, 0.1, 0.08, 1, 0.6)])
    tip = H.W((0, 0.29, 0)); G = []
    for t in np.linspace(0, 1, 7):
        w = 0.012 + 0.13 * t ** 0.6
        G.append([tip + A(u * w, -0.5 * t + 0.04 * abs(u) * t, -0.06 * t ** 0.7 + 0.07 * u * u * t + 0.018 * np.sin(u * 7) * t) for u in np.linspace(-1, 1, 9)])
    m = shell_from(np.array(G), False, 0.0)
    if m.n[:, 2].mean() > 0: m.flip()
    o.head(m, fabric('#cfc6b8', 'silk', extra=[vfolds(0.003, 60, 0.12)]))


def escoffion(o):
    """Padded heart-shaped roll over netted cauls."""
    under(o, 0.03, 0.01, a0=70)
    H = skullcap(o, A1, 'velvet', 'a', 0.09, 0.05, 18, 0.02, extra=[hatrow(GOLD, 0.5, 1.8, metal_=0.5)])
    t = np.linspace(-1, 1, 13)
    P = np.stack([t * 0.15, 0.03 + 0.09 * np.sin(np.abs(t) * 2.4) - 0.02 * t ** 2, 0.0 - 0.03 * t ** 2], 1)
    r = 0.03 + 0.022 * np.sin(np.abs(t) * 2.6)
    o.head(sweep(H.W(P), np.stack([r, r * 0.8], 1), 8, up=(0, 0, 1)), FB(A1, 'a', 'velvet', extra=[quilt(0.05, 1.2)]))


def wimple(o):
    cowl(o, '#d4ccba', None, grow=0.028, low=-0.16, open_=54, brow=0.055, flare=0.06)


def scarf(o):
    under(o, 0.06, 0.012, a0=60)
    kerchief(o, C1, 'c', extra=[dots(LIN, 0.05, 0.18, 0.5)])


def sunhat(o):
    under(o, 0.12, 0.014, a0=60)
    H = brimhat(o, '#c8aa68', 'straw', None, h=0.08, brim=0.15, top=0.85, droop=0.03, tilt=12, extra=[hatrow(A1, 3.8, 4.7)])
    o.head(merge([sphere(H.W((0.09 + 0.01 * i, 0.04, 0.04 - 0.04 * i)), 0.025, 6, 4) for i in range(3)]), FB(C1, 'c'))


def garland(o):
    hair(o, h_bob(o.fp, 0.26, 0.016, 0.02, wave=0.008, open_=66, rows=20))
    P, up = head_ring(o.fp, 0.065, 12, 0.035, 12)
    o.head(merge([sphere(p, 0.022, 6, 4) for p in P]), FB(C1, 'c', extra=[dots('#f0d060', 0.03, 0.3)]))


def ringlets(o):
    hair(o, h_curls(o.fp, 0.03, 30, 0.036, low=-40, line=soft_line(40, 32, 6, -45)))


def women_():
    c = woman().pack('xwomen', 1024)
    for f in (goodwife, milkmaid, lady, ballgown, flowergirl): c.part(f.__name__, f)
    for f in (hennin, escoffion, wimple, scarf, sunhat, garland, ringlets): c.wear(f.__name__, f)
    c.emit()


# ------------------------------------------------------------------ stout folk
def burgher(o):
    ex = [sl(), vstripe(GOLD, 0, 0.012, metal=0.5), where(lambda t: sstep(0.016, 0.01, np.abs(t.y - (o.Y(0.72) + 5 * t.x ** 2))) * (t.z > 0) * (np.abs(t['part']) < 0.5), GOLD, 1, 0.5), *pbelt(o, 0.18, '#3a2618', 0.03, GOLD), cuffband(o, GOLD, 0.88, 0, 0.5)]
    body(o, cls='velvet', extra=ex, ease=0.016, gap=0.012, hang=0.6, puff=0.03, pat=(hx(tone(1.2)), 0.1, 0.5, 0.2))
    o.hem(SK(A1, 'a', 'velvet', extra=[edge(GOLD, 0.03, 'hem'), vstripe(GOLD, 0, 0.01, metal=0.5), *pbelt(o, 0.18, '#3a2618', 0.03, GOLD)]), 0.22, 0.36, 0.07, gap=0.018)
    trews(o, C1, 'c', '#2e2420', 0.4, ease=0.01)


def innkeeper(o):
    ex = [*bib(o, LIN, 0.78, 0.14), cuffband(o, tone(0.8), 0.55, 3)]
    body(o, slot2=None, extra=ex, sleeve=0.62, ease=0.018, gap=0.012, hang=0.6)
    o.bare_arms(0.55)
    o.hem(SK(A1, 'a'), 0.22, 0.25, 0.05, gap=0.018)
    o.skirt(drape_mat(LIN, extra=[dirt(0.3, '#8a6a50')]), 0.26, o.knee - 0.1, 0.07, 5, 0.01, n=14, gap=0.045, a=(-1.15, 1.15), closed=False, chains=3, segs=2, follow=0.8, name='apron', inner=0.4)
    trews(o, C1, 'c', '#3e2e24', 0.4, ease=0.014)


def matron(o, fine=False):
    cls = 'velvet' if fine else 'cloth'
    ex = [sl(), vee(o, LIN, 0.8, 0.1), *(laced(o, 0.35, 0.78, 0.025, GOLD if fine else '#e0d4b8')), *pbelt(o, 0.3, GOLD if fine else '#5a4030', 0.02, None)]
    body(o, cls=cls, extra=ex, sleeve=0.9 if fine else 0.6, ease=0.014, gap=0.012, hang=0.6, puff=0.03, bottom=0.24)
    if not fine: o.bare_arms(0.52)
    sx = [edge(GOLD, 0.04, 'hem', at=0.04), panel(B1, lambda y: 0.05 + 0.12 * np.clip(1 - y, 0, 1), dm=2)] if fine else [panel(LIN, 0.2, o.knee - 0.2), trim(B1, 0.05, 0.02, 'hem', dm=2)]
    o.skirt(SK(A1, 'a', cls, ('b', B1), extra=sx), 0.32, 0.05 if fine else 0.1, 0.22 if fine else 0.15, 10, 0.028, gap=0.02, bell=1.3)
    o.under()


def stout_():
    c = stout().pack('xstout', 1024)
    c.head('jolly', dict(cheek=2.1, ntip=0.018, nw=0.026, nup=0.004, jaw=1.02, dchin=1.0), skin=dict(blushA=0.6, noseA=0.8), brows=dict(w=0.005, arch=0.006), extra=lambda fp, o: beard(fp, 0.008, 0.0, 1.0, cheek=0.6, fat=1.2))
    c.head('pomp', dict(cheek=1.8, dchin=1.2, jowl=1.2, ntip=0.015, nz=0.03, nbump=0.004), age=0.5, skin=dict(blushA=0.5), brows=dict(w=0.005, arch=0.007), extra=lambda fp, o: moustache(fp, 1.5, 0.008, 0.004, curl_=0.014, fat=1.4))
    c.head('dame', D(FH, dict(W=0.080, crown=0.102, chin=-0.114, cheekw=1.09, jaw=0.94, chinw=0.44, jawy=-0.084, taper=0.8, neck=0.062, neckz=-0.006, neckk=0.035, ex=0.036, er=0.0185, cheek=2.1, hollow=0.0, jowl=0.5, dchin=0.7, ny=-0.041, nz=0.022, nw=0.019, ntip=0.0125, my=-0.069, mw=0.031, fold=0.3)), fem=True, lash=0.5, skin=dict(blushA=0.6, lipA=0.8), brows=dict(w=0.0034, arch=0.006))
    c.part('burgher', burgher); c.part('innkeeper', innkeeper); c.part('matron', matron); c.part('dowager', lambda o: matron(o, True))
    c.wear('beret', lambda o: (under(o, 0.08), o.head(hat_beret(o.fp, 1.6, 0.08, pleats=7)[1], FB(A1, 'a', 'velvet', extra=[hatrow(GOLD, 0.5, 2.3, metal_=0.5)]))))
    c.wear('bald', bald); c.wear('cap', lambda o: (under(o, 0.05), skullcap(o, C1, 'cloth', 'c', 0.1, size=1.15)))
    c.wear('bun', lambda o: hair(o, h_bun(o.fp, at=(180, 30), r=0.06, puff=0.016)))
    c.wear('coif', lambda o: (under(o, 0.03, 0.01, a0=60), skullcap(o, '#dcd4c2', 'cloth', None, 0.12, 0.045, 26, 0.022, size=1.22)))
    c.wear('tower', lambda o: hair(o, h_updo(o.fp, 0.13, (0.09, 0.1, 0.095))))
    c.emit()


# ------------------------------------------------------------------ children
def boy(o):
    body(o, extra=[*pbelt(o, 0.2, '#5a4030', 0.025, None), cuffband(o, B1, 0.7, 2), vee(o, B1, 0.8, 0.06, dm=2)], sleeve=0.85, ease=0.014)
    o.hem(SK(A1, 'a', b=('b', B1), extra=[trim(B1, 0.04, 0.0, 'hem', dm=2), *pbelt(o, 0.2, '#5a4030', 0.025, None)]), 0.24, 0.3, 0.07, gap=0.014)
    trews(o, C1, 'c', '#4a3426', 0.4, ease=0.01)


def girl(o):
    body(o, extra=[sl(), torso_only(where(lambda t: sstep(o.Y(0.84), o.Y(0.86), t.y), B1, dm=2)), *laced(o, 0.35, 0.8, 0.025, '#e0d4b8')], sleeve=0.8, ease=0.014, puff=0.02, bottom=0.24)
    o.skirt(SK(A1, 'a', b=('b', B1), extra=[panel(LIN, 0.11, o.knee - 0.02), trim(B1, 0.05, 0.02, 'hem', dm=2)]), 0.32, o.knee - 0.2, 0.16, 10, 0.025, gap=0.016, bell=1.3)
    o.under('#4a3426', '#d0c8b8')


def kids_():
    c = small().pack('xkids', 512)
    c.part('boy', boy); c.part('girl', girl)
    c.wear('mop', lambda o: hair(o, h_crop(o.fp, 0.02, 0.014, seed=5, n=40, lift=0.01, over=0.02)))
    c.wear('cap', lambda o: (under(o, 0.05), conehat(o, C1, 'felt', None, 'c', h=0.16, bend=0.12, brim=0.03, r1=0.15)))
    c.wear('bob', lambda o: hair(o, h_bob(o.fp, 0.1, 0.018, 0.018, flip=0.012)))
    c.wear('tails', lambda o: pigtails(o, 0.18, 0.03, 'tail', tiec='#c8a040'))
    c.emit()


GROUPS = dict(men=men_, women=women_, stout=stout_, kids=kids_)

if __name__ == '__main__':
    names = sys.argv[1:]
    if len(names) == 1:
        GROUPS[names[0]]()
        for f in glob.glob(os.path.join(PARTDIR, '*.json')): shutil.copy(f, OUT)
    else:
        ps = [subprocess.Popen([sys.executable, __file__, n], env={**os.environ, 'OMP_NUM_THREADS': '2'}) for n in (names or GROUPS)]
        sys.exit(max(p.wait() for p in ps))
