"""Sculpting vocabulary for individual faces, built on sculpt.Sculptor.

`visage(**spec)` returns a sculpt for face3(). The spec lays out the masses of one head (skull, jaw,
chin, cheeks, brow, nose); `more(S)` and `pre(S)` let each character add strokes of its own."""
import math
import numpy as np
from sculpt import *
from sculpt import head as sculpt_head

# Topology for close-up faces: enough for lids, lips and the nose, lean over the crown.
FINE = dict(r_mid=10, c_ew=10, c_side=10, r_top=8, r_nk=4, r_ch=6, c_m=10, c_ei=2, r_m=8, r_e=8, m_rings=6, e_rings=4, even=16, e_share=0.6)
LEAN = dict(r_mid=8, c_ew=8, c_side=8, r_top=6, r_nk=4, r_ch=4, c_m=8, c_ei=2, r_m=6, r_e=6, m_rings=5, e_rings=4, even=12, e_share=0.6)

BASE = dict(
    W=0.075, crown=0.104, chin=-0.120, zf=0.091, zb=-0.104, neck=0.056, neckz=-0.012, neckk=0.026, neckd=1.05, cords=0.6, adam=0.0,
    ex=0.0335, er=0.0172, browy=0.022, my=-0.070, mw=0.030,
    # silhouette: widths relative to W, heights as fractions of the chin depth
    cheekw=1.04, cheeky=0.24, midw=None, jaw=0.95, jawy=0.70, chinw=0.55, taper=0.72, sq=2.3, jsq=2.4,
    chinz=0.006, facez=0.004, fore=0.002, jawback=None, soft=0.024,
    # masses
    muzzle=0.008, muzw=1.45, muzh=0.031,
    chinpad=0.006, chinr=1.0, chinh=1.0, chine=None, crease=0.0028, cleft=0.0,
    cheek=0.006, cheekx=0.58, cheekdy=0.0, cheekr=1.0, bone=0.003, hollow=0.0, jowl=0.0, dchin=0.0, temple=0.0015,
    brow=0.006, browr=1.0, browtilt=0.0,
    depth=0.8, sink=0.0, bed=1.0, fill=1.0,
    nose=dict(ny=-0.038, out=0.024, nw=0.019, tip=0.0115, bridge=0.0085, root=0.005, under=0.9),
    fold=0.5, foldk={},
    eye={}, mouth={}, jawd={}, rig={}, topo={}, lids={},
    uneven=1.0, seed=1,
)


def uneven(seed, amt, p):
    """Small, repeatable differences between the two sides of a face."""
    r = np.random.default_rng(seed); s = 1 if r.random() < 0.5 else -1; u = lambda a=1.0: r.uniform(0.5, 1.0) * a * amt
    mw, my, ny, W, ch = p['mw'], p['my'], p['nose']['ny'], p['W'], p['chin']
    return [((s * mw, my, 0.09), 0.02, (0, u(0.0014), 0)), ((0, ny, 0.12), 0.022, (-s * u(0.0015), 0, 0)),
            ((-s * W * 0.62, -0.034, 0.09), 0.03, (0, u(0.001), u(0.0012))), ((0, ch + 0.015, 0.09), 0.03, (s * u(0.0012), 0, 0)),
            ((s * W * 0.85, ch * 0.7, 0.03), 0.035, (s * u(0.0015), 0, 0))]


def visage(more=None, pre=None, fem=False, **spec):
    q = D(BASE, spec); g = q.get
    eye = D(dict(up=22 if fem else 21, lo=18, tilt=4 if fem else 2, yaw=10, thick=0.10 if fem else 0.12,
                 wrap=D(dict(lid=0.40 if fem else 0.36, fold=0.06 if fem else 0.05, hood=0.04 if fem else 0.06, roll=0.03 if fem else 0.05), g('lids'))), g('eye'))
    mouth = D(dict(lip_u=0.0072, lip_l=0.0098, full_u=0.0034, full_l=0.0044, bow=0.2) if fem else dict(lip_u=0.006, lip_l=0.0092, full_u=0.0028, full_l=0.0042, bow=0.12), g('mouth'))
    keep = {k: q[k] for k in ('W', 'crown', 'chin', 'zf', 'zb', 'neck', 'neckz', 'ex', 'er', 'browy', 'my', 'mw', 'jawd', 'rig', 'jaw', 'tilt') if k in q}
    keep.update(eye=eye, mouth=mouth, topo=D(FINE, g('topo')), jawy=g('chin') * g('jawy'))
    if g('uneven'): keep['asym'] = uneven(g('seed'), g('uneven'), q) + list(g('asym', []))

    def build(S):
        c = S.c; W, ch, zf = g('W'), g('chin'), g('zf'); my, mw, ex, er = g('my'), g('mw'), g('ex'), g('er')
        cw, jw, kw_ = W * g('cheekw'), W * g('jaw'), W * g('chinw'); cy, jy = ch * g('cheeky'), ch * g('jawy')
        midw = W * g('midw') if g('midw') else lerp(cw, jw, 0.4); sq, jsq = g('sq'), g('jsq'); cz, fz = g('chinz'), g('facez')
        rows = [(ch - 0.03, kw_ * 0.75, zf + cz - 0.016, jsq), (ch - 0.003, kw_ * 0.95, zf + cz - 0.005, jsq),
                (lerp(ch, jy, 0.35), lerp(kw_, jw, g('taper') * 0.68), zf + cz, jsq), (lerp(ch, jy, 0.7), lerp(kw_, jw, g('taper') + (1 - g('taper')) * 0.4), zf + cz * 0.8 + fz * 0.3, jsq),
                (jy, jw, zf + cz * 0.5 + fz * 0.7, lerp(jsq, sq, 0.4)), (lerp(jy, cy, 0.5), midw, zf + fz, lerp(jsq, sq, 0.8)),
                (cy, cw, zf + fz * 0.6, sq), (0.0, lerp(cw, W, 0.55), zf, sq), (0.028, W, zf + g('fore'), min(sq, 2.25))]
        if g('rows'): rows = g('rows')
        jb = g('jawback') if g('jawback') is not None else jy - 0.014
        S.skull(rows, jaw=((ch - 0.004, zf + cz - 0.02), (jb, -0.01)), soft=g('soft'))
        S.neck(k=g('neckk'), d=g('neckd'))
        if g('dchin'):
            d = g('dchin'); c.ell((0, ch + 0.004, zf - 0.058), (jw * 0.78, 0.012 + 0.012 * d, 0.044), k=0.03)
        if g('cords') or g('adam'): S.cords(g('cords'), g('adam'))
        if pre: pre(S)
        S.muzzle(g('muzzle'), g('muzw'), g('muzh'), 0.004, 0.028)
        # chin
        chy = lerp(ch, my, 0.30); pr = max(kw_ * 0.72, 0.016) * g('chinr'); ph = (my - ch) * 0.36 * g('chinh')
        if g('chinpad'): S.pad(0, chy, (pr, ph, 0.026), g('chinpad'), k=0.022, sym=False, e=g('chine'))
        if g('cleft'): S.groove([(0, chy + ph * 0.5), (0, chy), (0, chy - ph * 0.6)], [0.004, 0.005, 0.004], [0.0005, 0.0028 * g('cleft'), 0.0015 * g('cleft')], k=0.009, sym=False)
        if g('crease'): S.dig(0, lerp(my, chy, 0.52), (mw * 0.58, 0.007, 0.012), g('crease'), k=0.02, sym=False)
        # cheeks, bone and flesh
        kx, ky, kr = W * g('cheekx'), cy - 0.004 + g('cheekdy'), g('cheekr')
        if g('cheek'): S.bump(kx, ky, (0.029 * kr, 0.025 * kr, 0.04), g('cheek'))
        if g('bone'): S.bump(W * 0.80, cy + 0.011, (0.029, 0.021, 0.04), g('bone'))
        if g('hollow'): S.bump(W * 0.70, lerp(cy, my, 0.95), (0.027, 0.025, 0.045), -g('hollow'))
        if g('jowl'):
            j = g('jowl'); jx, jyy = jw * 0.62, lerp(my, jy, 0.8) - 0.004
            S.pad(jx, jyy, (0.024, 0.026, 0.03), 0.005 * j, k=0.028)
            c.bump(S.side(jyy, 0.03), (0.03, 0.03, 0.035), 0.003 * j, sym=True)
        if g('temple'): c.bump((W * 0.96, 0.024, 0.035), (0.025, 0.03, 0.035), -g('temple'), sym=True)
        b, br, by, bt = g('brow'), g('browr'), g('browy'), g('browtilt')
        if b > 0: S.ridge([(ex * 0.4, by - 0.001 - bt), (ex, by + 0.004), (ex + er * 1.2, by + 0.001 + bt)], [0.011 * br, 0.013 * br, 0.010 * br], [b * 0.75, b, b * 0.75], k=0.022)
        S.orbit(depth=g('depth'), sink=g('sink'), bed=g('bed'), fill=g('fill'))
        S.nose(**g('nose'))
        S.folds(g('fold'), **g('foldk'))
        if more: more(S)
        return S.info((kx, ky), ear=g('ear'))
    return sculpt_head(**keep)(build)


# ====================================================================== paint
def makeup(shadow=None, amt=0.7, reach=1.0, wing=0.0, liner='#1a1010', linerA=0.9, lower=0.0, rouge=None, rougeA=0.3, contour=0.0, glow=None, shadow2=None):
    """Stage makeup: eyeshadow, a winged liner, rouge and contour. For dress_face(post=...)."""
    def late_(fp):
        Lm = landmarks(fp); k = Lm['k']; ex, ey, er = Lm['ex'], Lm['ey'], Lm['er']
        def f(t, Q, L):
            fr = sstep(Lm['z0'] - 0.02, Lm['z0'] + 0.01, L[:, 2]); q = (Q[:, :2] - A(ex, ey)) / er
            if shadow is not None:
                d = np.hypot((q[:, 0] - 0.15) / (1.5 * reach), (q[:, 1] - 0.15) / (1.25 * reach))
                m = sstep(1.15, 0.45, d) * sstep(-0.05, 0.3, q[:, 1] + 0.25 * np.clip(q[:, 0], 0, 1)) * fr
                col = rgb(shadow) if shadow2 is None else lerp(rgb(shadow), rgb(shadow2), sstep(-0.6, 1.2, q[:, 0])[:, None])
                t.mix(col, m * amt); t.rough = lerp(t.rough, 0.45, m * 0.5)
            if lower: t.mix(liner, np.exp(-((np.hypot(q[:, 0] / 1.05, q[:, 1] / 0.48) - 1.0) / 0.16) ** 2) * (q[:, 1] < 0) * sstep(-0.8, 0.2, q[:, 0]) * lower * fr)
            if wing:
                # a flick leaving the outer corner
                sd, par = sline(q, [(0.55, 0.22), (0.95, 0.12), (1.0 + 0.55 * wing, 0.18 + 0.4 * wing)], 10)
                t.mix(liner, sstep(0.13, 0.06, np.abs(sd) / np.maximum(1 - par * 0.85, 0.1)) * sstep(1.0, 0.9, par) * linerA * fr)
            if rouge is not None: t.mix(rouge, g2(Q, Lm['cheek'] + A(0.006 * k, -0.002 * k, 0), (0.026 * k, 0.018 * k)) * fr * rougeA * 0.7)
            if contour:
                sd, par = sline(Q[:, :2], [(Lm['W'] * 0.95, -0.035 * k), (Lm['W'] * 0.75, -0.048 * k), (Lm['mw'] * 1.6, Lm['my'] + 0.006 * k)], 8)
                t.mul(1 - contour * 0.06 * np.exp(-(sd / (0.02 * k)) ** 2) * sstep(1.0, 0.3, par) * fr)
            if linerA: t.mix(liner, np.clip(t['lin'] * 1.3, 0, 1) * linerA)
            if glow is not None: t.mix(glow, g2(Q, Lm['cheek'] + A(0.012 * k, 0.012 * k, 0), (0.014 * k, 0.006 * k)) * fr * 0.25)
        return f
    return late(late_)


def lipstick(col, amt=0.9, edge=0.0, gloss=0.36):
    """Painted lips that ignore any skin dye."""
    def late_(fp):
        def f(t, Q, L):
            lip = sstep(0.3, 0.7, t['lipm']) * (1 - sstep(0.1, 0.4, t['cav'])); wob = fbm(L * A(1, 0.15, 1), 1200, 2, 3)
            c = rgb(col) * (1 - 0.12 * np.clip(wob + 0.3, 0, 1) - 0.25 * sstep(0.3, 1.0, t['seam']))[:, None]
            t.mix(c, lip * amt); t.rough = lerp(t.rough, gloss, lip)
            if edge: t.mix(rgb(col) * 0.6, np.exp(-((t['lipm'] - 0.4) / 0.12) ** 2) * edge * (1 - t['cav']))
        return f
    return late(late_)


def weathered(amt=1.0, ruddy=None, grime=0.0, scar=None, col='#6a5040'):
    """Sun, wind and dirt: broken veins on nose and cheeks, grime in the hollows, an optional scar [(x,y),...]."""
    def late_(fp):
        Lm = landmarks(fp); k = Lm['k']; base = rgb(fp.S['col']); red = rgb(ruddy) if ruddy is not None else base * A(1.05, 0.72, 0.70)
        def f(t, Q, L):
            fr = sstep(Lm['z0'] - 0.03, Lm['z0'] + 0.01, L[:, 2])
            reg = np.maximum(g2(Q, Lm['nose'], (Lm['nw'] * 1.3, 0.016 * k)), g2(Q, Lm['cheek'], (0.025 * k, 0.018 * k))) * fr
            v = np.abs(fbm(L, 260 / k, 3, 61)); t.mix(red, reg * amt * (0.35 + 0.4 * sstep(0.08, 0.0, v)))
            if grime: t.mix(col, grime * np.clip(0.4 + fbm(L, 30 / k, 3, 62), 0, 1) * (0.5 + 0.5 * sstep(0.0, -0.08, L[:, 1])))
            if scar:
                sd, par = sline(L[:, :2], scar, 8); m = np.exp(-(sd / (0.0016 * k)) ** 2) * sstep(0, 0.15, par) * sstep(1, 0.85, par) * fr
                t.mix(np.clip(base * A(1.08, 0.95, 0.95), 0, 1), m * 0.7); t.h = t.h - m * 0.0008
        return f
    return late(late_)


def wrinkles3(amt=1.0, fore=1.0, crow=1.0, bags=1.0, marion=0.0, neck=0.0):
    """Lines of age beyond the expression creases."""
    def late_(fp):
        Lm = landmarks(fp); k = Lm['k']; ex, ey, er, my, mw, by = (Lm[q] for q in ('ex', 'ey', 'er', 'my', 'mw', 'by'))
        def f(t, Q, L):
            fr = sstep(Lm['z0'] - 0.03, Lm['z0'] + 0.01, L[:, 2]); x, y = Q[:, 0], Q[:, 1]; h = np.zeros(t.n); wob = fbm(L, 60 / k, 2, 91)
            if fore:
                for i in range(4):
                    yy = by + (0.013 + i * 0.0095) * k + wob * 0.002 * k - (x / (0.05 * k)) ** 2 * 0.005 * k
                    h += fore * np.exp(-((y - yy) / (0.0018 * k)) ** 2) * sstep((0.048 - 0.006 * i) * k, 0.015 * k, x) * np.clip(0.7 + fbm(L, 50, 1, 90 + i), 0, 1)
            if crow:
                q = Q[:, :2] - A(ex + er * 0.95, ey); an = np.arctan2(q[:, 1], q[:, 0]); d = np.hypot(q[:, 0], q[:, 1])
                h += crow * np.maximum(np.sin(an * 11 + wob * 1.5), 0) ** 4 * sstep(0.003 * k, 0.008 * k, d) * sstep(0.024 * k, 0.012 * k, d) * sstep(1.2, 0.6, np.abs(an))
            if bags:
                q = (Q[:, :2] - A(ex, ey)) / er; d = np.hypot(q[:, 0] / 1.3, q[:, 1] / 1.05)
                h += bags * np.exp(-((d - 1.2) / 0.09) ** 2) * sstep(-0.3, -0.7, q[:, 1])
            if marion:
                sd, par = sline(Q[:, :2], [(mw * 1.05, my - 0.002 * k), (mw * 1.1, my - 0.014 * k), (mw * 1.05, my - 0.028 * k)], 8)
                h += marion * np.exp(-(sd / (0.0028 * k)) ** 2) * sstep(0, 0.2, par) * sstep(1, 0.6, par)
            h = h * fr
            if neck:
                for i in range(2): h += neck * np.exp(-((y - (Lm['chin'] - (0.03 + 0.02 * i) * k) - wob * 0.002) / (0.002 * k)) ** 2) * sstep(0.0, 0.03, L[:, 2])
            h = np.clip(h, 0, 1.2) * amt; t.h = t.h - h * 0.0007 * k; t.mul(1 - h * 0.16)
        return f
    return late(late_)
