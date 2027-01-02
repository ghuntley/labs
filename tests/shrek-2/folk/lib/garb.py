"""Costume recipes shared across families. Colours given as dye slots can be changed per figure."""
from bases import *

CREAM, LINEN, BROWN, DARK = '#d8ccb0', '#b8ab90', '#5a3e28', '#2e2622'


def edge(col=GOLD, w=0.014, key='edge', metal_=0.5, pat='diamond', at=0.0, dm=0):
    return braid_trim(col, shade_of(col, 0.6), w, at, key, metal_, pat, dm)


def tunic(o, col=DA, slot='a', shirt=None, sslot='b', drop=0.28, flare=0.05, cls='cloth', trimc=None, tw=0.014, sleeve=0.97, puff=0.0, neck='high', cut=None,
          belt=BROWN, buckle_=BRASS, extra=(), hextra=(), pat=None, amt=1.0, ease=0.008, cuffc=None, collar=True, waist=0.2, front=None, famp=0.008, gap=0.008, hang=0.3, bell=0.0, spuff=0.0):
    """One-piece tunic or doublet. shirt: colour of contrasting sleeves."""
    b = (sslot, shirt) if shirt and sslot else None
    ex = list(extra)
    if shirt: ex.insert(0, sleeves_only(all_(shirt, 2 if sslot else 0)))
    if front: ex.append(vstripe(front, 0, 0.008, metal=0.3))
    if trimc: ex.append(edge(trimc, tw))
    nk = o.high() if neck == 'high' else o.neck(0.03) if neck is None else neck
    top = o.top(GB(o.c, col, slot, cls, b, amt=amt, extra=ex, pat=pat), waist - 0.04, cut=cut, neck=nk, sleeves=o.sleeve(sleeve, ease, bell=bell, puff=spuff) if sleeve else None, gap=gap, hang=hang)
    if collar and cut is None and neck == 'high': o.collar(FB(trimc if trimc and collar == 'trim' else col, None if trimc and collar == 'trim' else slot, cls), 0.028, 0.004)
    if drop:
        hx_ = list(hextra) + ([vstripe(front, 0, 0.008, metal=0.3)] if front else []) + ([edge(trimc, tw * 1.4, 'hem')] if trimc else [])
        o.hem(SK(col, slot, cls, amt=amt, extra=hx_, pat=pat), waist + 0.02, drop, flare, famp=famp)
    if belt: o.belt(leather(belt, 0.45) if isinstance(belt, str) else belt, waist, 0.035, gap + 0.014, buckle_=buckle_)
    if puff: o.puff(FB(col, slot, cls, extra=[stripes(trimc or shirt or CREAM, 0.05, 0.3, 0)]), 0.0, 0.26, puff, 0.012, pleats=7)
    if cuffc and sleeve: o.cuff(FB(cuffc, None, cls), sleeve - 0.09, 0.1, 0.016, 0.008)
    if sleeve and sleeve < 0.9: o.bare_arms(sleeve - 0.08)
    return top


def jerkin(o, col=DA, slot='a', shirt=CREAM, sslot='b', cls='cloth', drop=0.26, sdrop=None, trimc=None, tw=0.014, cut=0.82, shape='v', cw=0.07, extra=(), sextra=(), pat=None,
           belt=BROWN, buckle_=BRASS, sleeve=0.97, opening=None, waist=0.2, flare=0.05, collar=True, ease=0.008, puff=0.0, spuff=0.0, bottom=None, hextra=(), neck=None):
    """Sleeveless over-garment on a shirt."""
    nk = neck or o.high()
    sh = o.top(GB(o.c, shirt, sslot, amt=1.2, extra=sextra), waist - 0.08, neck=nk, sleeves=o.sleeve(sleeve, ease, puff=spuff))
    if collar and neck is None: o.collar(FB(shirt, sslot), 0.026, 0.004, opening=0.3)
    sd = drop + 0.04 if sdrop is None else sdrop
    if sd: o.hem(SK(shirt, sslot, extra=sextra), waist, sd, flare * 0.8, famp=0.007)
    ex = list(extra) + ([edge(trimc, tw)] if trimc else [])
    v = o.vest(GB(o.c, col, slot, cls, amt=0.6, extra=ex, pat=pat), waist - 0.03 if bottom is None else bottom, cut=o.cut(cut, None, cw, shape=shape) if cut else None, gap=0.02, opening=opening)
    if drop: o.hem(SK(col, slot, cls, extra=list(extra) + list(hextra) + ([edge(trimc, tw * 1.3, 'hem')] if trimc else []), pat=pat), waist, drop, flare, gap=0.024, famp=0.007, rig=getattr(o, 'rig', None) if sd else None)
    if belt: o.belt(leather(belt, 0.45) if isinstance(belt, str) else belt, waist, 0.035, 0.034, buckle_=buckle_)
    if puff: o.puff(FB(col, slot, cls), 0.0, 0.24, puff, 0.014)
    if sleeve < 0.9: o.bare_arms(sleeve - 0.08)
    return v


def trews(o, col=DC, slot='c', boot=BROWN, top=0.7, cuff=0.0, ease=0.0, cls='cloth', extra=(), breech=None, bslot='a', puff=0.03, point=0.2, **kw):
    """Hose or trousers with boots. breech: colour of puffed breeches over the hose."""
    if breech:
        o.legs(FB(breech, bslot, 'velvet' if cls == 'cloth' else cls, extra=[folds(0.003, 50, (0, 1, 0.3), 3, 3, 0.1), *extra]), to=0.56, ease=lambda t: puff * np.sin(np.pi * np.clip(t * 0.9 + 0.1, 0, 1)), thick=0.005, rows=7)
        o.legs(hose(col, slot, 'knit'), frm=0.5, to=0.97 if top < 0.3 else 0.97 - top * 0.4, gap=0.002, seat=False, rows=6)
    else:
        o.legs(hose(col, slot, cls, extra), to=0.97 - max(top - 0.15, 0) * 0.45, ease=ease, **({'thick': 0.005} if not np.isscalar(ease) or ease > 0.01 else {}))
    if boot: o.boots(boot, top, cuff=cuff, point=point, **kw)


def gown(o, col=DA, slot='a', col2=DB, slot2='b', cls='velvet', cut=0.80, shape='square', cw=0.11, back=0.86, trimc=GOLD, tw=0.016, sleeve=0.97, scol=None, flare=0.17, bell=1.2,
         y1=0.03, panel_=True, puff=0.0, pcol=None, hangsl=0.0, pat=None, extra=(), sextra=(), waist=0.28, girdle=None, bands=2, prof=None, over=None, folds_=9, famp=0.022, train=0.0, neck=None, vdrop=0.05):
    """Fitted bodice and long skirt."""
    b = (slot2, col2) if slot2 else None; d2 = 2 if slot2 else 0
    ex = list(extra)
    if scol: ex.insert(0, sleeves_only(all_(scol, d2 if scol == col2 else 0)))
    if trimc: ex.append(edge(trimc, tw))
    w = o.vwaist(waist, vdrop) if vdrop else waist
    yb = (lambda a: w(a) - 0.03) if callable(w) else waist - 0.05
    ct = o.cut(cut, back, cw, shape=shape, bshape='scoop' if shape == 'v' else None) if cut else None
    top = o.top(GB(o.c, col, slot, cls, b, amt=0.5, extra=ex, pat=pat), yb, cut=ct, n=36 if cut else 28, neck=neck or (o.neck() if cut else o.high()), sleeves=o.sleeve(sleeve, 0.006) if sleeve else None, hang=0.5)
    sx = list(sextra)
    if panel_: sx += [panel(col2, lambda y: 0.03 + 0.10 * np.clip((o.Y(waist) - y) / o.Y(waist), 0, 1), dm=d2)]
    if trimc and panel_: sx.append(vstripe(trimc, lambda y: 0.03 + 0.10 * np.clip((o.Y(waist) - y) / o.Y(waist), 0, 1), 0.008, both_=True, metal=0.5))
    if trimc:
        for i in range(bands): sx.append(edge(trimc, 0.035, 'hem', at=0.03 + i * 0.07))
    G, rig = o.skirt(SK(col, slot, cls, b, extra=sx, pat=pat), w, y1, flare, folds_, famp, bell=bell, prof=prof, back=train)
    if over: o.overskirt(over, w, y1 + 0.02, 0.15, 0.7, rig=rig, flare=flare + 0.02, gap=0.03)
    if girdle: o.belt(girdle if not isinstance(girdle, str) else metal(girdle, 0.35), (lambda a: w(a) + 0.005) if callable(w) else waist, 0.022, 0.02, buckle_=None)
    if puff: o.puff(FB(pcol or col2, slot2 if not pcol else None, cls), 0.0, 0.25, puff, 0.01)
    if hangsl: o.bell(FB(col, slot, cls, extra=[lining(col2, dm=d2)] + ([edge(trimc, 0.015, 'hem')] if trimc else []), b=b), 0.4, 0.92, hangsl, 0.2)
    if not sleeve: o.bare_arms(0.0)
    elif sleeve < 0.9: o.bare_arms(sleeve - 0.08)
    o.under()
    return top


def kirtle(o, col=DA, slot='a', blouse=CREAM, slot2='b', bodice=None, bslot='c', apron_=None, aslot=None, sleeve=0.6, y1=0.12, flare=0.16, lace=DARK, trimc=None, puff=0.02, cut=0.80, extra=(), sextra=(), cls='cloth'):
    """Working dress: blouse, laced bodice, full skirt, optional apron."""
    bodice = bodice or col; bs = bslot if bodice != col else slot
    o.top(GB(o.c, blouse, slot2, amt=1.3, extra=extra), 0.3, cut=o.cut(cut, 0.9, 0.10, shape='scoop'), sleeves=o.sleeve(sleeve, 0.012, puff=puff))
    if sleeve < 0.9: o.bare_arms(sleeve - 0.08)
    v = o.vest(GB(o.c, bodice, bs, cls, amt=0.5, extra=[edge(trimc or shade_of(bodice, 0.6), 0.012, metal_=0, pat='plain', dm=0 if trimc else 3)]), 0.25, cut=o.cut(cut - 0.08, 0.84, 0.10, shape='square'), gap=0.018)
    if lace: o.on(laces(v, o.Y(0.36), o.Y(cut - 0.14), 0.025 * o.k, 4, 0.0035 * o.k), v, M('leather', lace, 0.6, dens=0.4))
    sx = list(sextra) + ([edge(trimc, 0.03, 'hem', 0, 'zig', at=0.03)] if trimc else [])
    o.skirt(SK(col, slot, cls, extra=sx), 0.32, y1, flare, 10, 0.025, gap=0.016, bell=1.3)
    if apron_: apron(o, FB(apron_, aslot, extra=[folds(0.003, 40, (1, 0, 0.3), 2, 1, 0.06), stains('#a89878', 0.2, 8, 0.2)]), y1=max(y1 + 0.15 * o.k, o.knee - 0.2 * o.k), w=1.0)
    o.under()
    return v


def coat(o, col=DA, slot='a', vest=DB, slot2='b', cls='velvet', trimc=GOLD, y1=None, open_=(0.12, 0.3), tail=(0.3, 0.9), cuffc=None, lapel=None, buttons_=GOLD, flare=0.08, extra=(), pat=None, collar=0.04, shirt=CREAM, frill=True):
    """Long open coat over a waistcoat."""
    inner = o.top(GB(o.c, vest, slot2, 'silk', amt=0.6, pat=(shade_of(vest, 1.2), 0.06, 0.5)), 0.12, neck=o.high(), sleeves=None)
    o.hem(SK(vest, slot2, 'silk'), 0.16, 0.14, 0.02, famp=0.004)
    if buttons_: o.buttons(inner, metal(buttons_), 0.3, 0.8, 5, r=0.008)
    ex = list(extra) + ([edge(trimc, 0.014)] if trimc else [])
    c = o.top(GB(o.c, col, slot, cls, amt=0.7, extra=ex, pat=pat), 0.16, neck=o.neck(0.0), sleeves=o.sleeve(0.95, 0.012), gap=0.02, opening=lambda t: lerp(open_[0], open_[1], t), hem=False)
    if collar: o.collar(FB(lapel or col, None if lapel else slot, cls, extra=[edge(trimc, 0.01)] if trimc else []), collar, 0.012, o.neck(0.0), 0.02, opening=open_[1] + 0.1)
    coat_tails(o, SK(col, slot, cls, extra=list(extra) + ([edge(trimc, 0.02)] if trimc else []) + [lining(shade_of(col, 0.6), dm=3)], pat=pat), 0.2, y1, tail[0], tail[1], flare, gap=0.03)
    if cuffc: o.cuff(FB(cuffc, None, cls, extra=[edge(trimc, 0.01)] if trimc else []), 0.78, 0.18, 0.024, 0.012)
    if lapel: lapels(o, c, FB(lapel, None, cls), 0.5, 0.98, 0.05, 0.03, 0.07)
    if frill: jabot(o, inner, fabric(shirt, extra=[dots(shade_of(shirt, 0.8), 0.012, 0.3, 0.5)]))
    return c
