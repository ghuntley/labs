"""Jerome, the clerk at the potion factory's front desk."""
from hero import *

SKIN, HAIR, HAIR2 = '#d8a084', '#4e3020', '#664430'
LINE = hairline(front=42, temple=40, side=14, back=-46, burn=6)


def more(S):
    # pinched cheeks and a pointed, slightly jutting chin
    S.bump(0.0, -0.108, (0.02, 0.015, 0.04), 0.003, sym=False)
    S.stroke([(0.05, -0.03), (0.058, -0.022), (0.066, -0.012)], 0.012, 0.003)


HEAD = visage(more, W=0.076, crown=0.106, chin=-0.120, zf=0.091, neck=0.050, neckz=-0.012, cords=0.5, adam=0.5,
              ex=0.034, er=0.0185, browy=0.025, my=-0.072, mw=0.026,
              cheekw=1.06, cheeky=0.24, midw=1.0, jaw=0.93, jawy=0.70, chinw=0.50, taper=0.8, sq=2.25, jsq=2.3, chinz=0.006, facez=0.003,
              muzzle=0.008, chinpad=0.006, cheek=0.007, bone=0.004, hollow=0.001, brow=0.005, depth=0.7,
              nose=dict(ny=-0.041, out=0.030, nw=0.017, tip=0.0115, bridge=0.008, root=0.005, hump=0.002, lift=0.002, shape=(1.1, 0.95, 1.1)),
              fold=0.5, eye=dict(up=22, lo=18, tilt=3, thick=0.11), lids=dict(lid=0.38, hood=0.06, bag=0.05),
              mouth=dict(lip_u=0.0055, lip_l=0.0085, full_u=0.0028, full_l=0.004, curve=-0.0005), seed=21)

FACE = face_of(HEAD, SKIN, HAIR, HAIR2, line=LINE, skin=dict(blushA=0.5, noseA=1.0, creaseK=0.7),
               look=dict(seed=21, stubble='#6a5048', stubbleA=0.12, freckles=0.15, underA=0.4),
               brows=dict(w=0.0032, pts=[(0.013, 0.024), (0.028, 0.030), (0.044, 0.032), (0.060, 0.025)], taper=(0.9, 1.0, 0.35), asym=(0.0015, 0)),
               ears=1.15, ear=dict(out=24, tilt=-18, point=0.6))


def cap(o):
    """A soft mauve forage cap: a pinched crown inside a folded cuff that dips to a V in front."""
    H = Hat(o.fp, 0.052, 8, 0.010, 40, roll_=-5)
    mauve, dark, gold = '#7a5a78', '#3a2838', '#b89a58'
    # the crown narrows to a ridge from front to back
    def pinch(i, a, r, hh):
        f = max(0, (i - 1) / 5); return r * (1 - 0.45 * f ** 1.3 * np.abs(np.sin(a))) * (1 + 0.015 * np.sin(a * 5 + i)), hh + 0.006 * np.cos(a) * f
    crown = H.lathe([(0.8, 0.01), (1.0, 0.0), (1.0, 0.03), (0.96, 0.058), (0.86, 0.080), (0.66, 0.094), (0.01, 0.098)], pinch)
    o.head(crown, fabric(mauve, 'felt', extra=[folds(0.002, 90, (0.4, 1, 0.3), 3, 2, 0.08), stitched([lambda t: t['lp'][:, 0]])]), name='cap')
    def mod(i, a, r, hh):
        dip = np.maximum(1 - np.abs(a - 0.2) / 0.9, 0) ** 1.3; f = [0, 0.2, 1, 1, 0.3][i]
        return r + 0.004 * dip * f, hh - 0.034 * dip * f + 0.012 * np.sin(a + 0.3) * f
    brim = H.lathe([(1.0, -0.004), (('+', 0.008), 0.0), (('+', 0.016), 0.046), (('+', 0.011), 0.048), (0.98, 0.02)], mod)
    def trim_(t):
        v = t['row']; m = ((v > 1.45) & (v < 3.2)) * 1.0; t.mix(dark, m)
        g = np.maximum(sstep(0.09, 0.05, np.abs(v - 1.93)), sstep(0.07, 0.04, np.abs(v - 1.47))); t.mix(gold, g); t.mask = np.maximum(t.mask, g * 0.6); t.h = t.h + g * 0.001
    o.head(brim, fabric(mauve, 'felt', extra=[trim_]), name='brim')
    return H


def head(fp, o):
    beards.moustache(fp, w=1.15, h=0.65, th=0.003, droop=0.013, point=0.6, n=7, lift=-0.001)
    beards.goatee(fp, w=0.75, th=0.003, length=0.005, point=0.5, patch_=0.3, ring=0.8, n=14)
    beards.sideburns(fp, low=0.012, w=0.75, th=0.003, fwd=0.7, point=0.8, az=70, n=8)
    H = cap(o)
    o.hair(grooms.beneath(fp, 0.085, 0.010, a0=62, hat=H, n=16, w=0.015, over=0.004, hug=True, short_=0.0, sweep_=22, rows=7))


BODY_ = D(SMALL, dict(H=1.25, head=0.245, hair=0.04, neck=0.055, leg=0.45, sh=0.14, chest=(0.122, 0.088, 0.08), waist=(0.108, 0.082, 0.072), hip=(0.118, 0.085, 0.085),
                      arm=0.38, armr=(0.035, 0.030, 0.022), hand=0.135, handw=0.066, handt=0.024))


def tunic_(o):
    plum, mauve, gold = '#3a2834', '#6a4c62', '#b89a58'
    pat = ('#8a6a80', 0.07, 0.7, 0.1)
    sl = sleeves_only(chain_(all_(mauve, 0), brocade(*pat, coord=body_uv(o.c))))
    top = o.top(cloth_(o, plum, 'velvet', amt=0.8, seam=dict(front=False), extra=[sl, plain(gold, 0.008, metal=0.5)]), 0.15, neck=o.high(0.03), sleeves=o.sleeve(0.97, 0.012, puff=0.006), gap=0.01, hang=0.5, drape=0.004)
    yoke_trim(o, top, metal(gold, 0.4), 0.13, 0.08, 0.13, 0.014, 0.005, pw=0.6)
    o.piping(top, fabric(gold, 'silk'), 0.005, pick=lambda P: abs(P[:, 0].mean()) < 0.05)
    # name badge
    Q, N = on_mesh(top, [(0.10 * o.k, o.Y(0.66), 0)], (0, 0, -1), 0.003)
    o.on(rbox(Q[0], A(0.026, 0.011, 0.003) * o.k, 0.002 * o.k, 1, rot=frame(norm(A(0.3, 0.1, 1)))), top, metal('#d8c8a0', 0.35, [stripes('#5a4a40', 0.006, 0.3, 1, 0.7)]))
    o.hem(fall_(plum, 'velvet', amt=0.8, extra=[plain(gold, 0.014, 0.012, 'hem', 0.5)]), 0.22, 0.36, 0.06, gap=0.014)
    o.belt(hide('#2a2024', 0.4, '#8a6a50'), 0.2, 0.035, 0.02, buckle_=BRASS)
    o.cuff(fabric(plum, 'velvet', extra=[plain(gold, 0.006, metal=0.5)]), 0.88, 0.1, 0.016, 0.006)
    o.legs(legwear(o, '#2e2630', 'knit', 0.6), to=0.97, gap=0.003, fold=0)
    o.boots('#2a2226', 0.15, point=0.7)


def build():
    h = Hero('jerome', BODY_, FACE, dict(iris='#3e6e78', iris2='#7a9c98', size=0.6), hand=dict(flen=1.08, fr=0.95), faceSize=0.36)
    h.head(head, dict(frownL=0.15, frownR=0.2, browUpL=0.25, lid=0.15))
    h.wear('tunic', tunic_)
    h.done()
