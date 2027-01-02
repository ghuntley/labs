"""Split a body texture into garments that can be recoloured: top, legs and accent."""
import numpy as np
from scipy import ndimage
from scipy.cluster.vq import kmeans2
from texmap import lab, dilate, to_lin, lum

# attribute channels: 0-2 position, 3-5 normal, 6.. bone groups, 15 island
G = dict(hips=6, torso=7, head=8, uarm=9, farm=10, hand=11, thigh=12, shin=13, foot=14)


def cdist(A, c, wl=0.5):
    d = A - c
    return np.sqrt((d[..., 0] * wl) ** 2 + d[..., 1] ** 2 + d[..., 2] ** 2)


def clusters(X, k=4, wl=0.6):
    if len(X) < k * 10: return np.array([np.median(X, 0)]) if len(X) else np.zeros((0, 3)), np.array([1.0])
    Y = X * [wl, 1, 1]
    sub = Y[:: max(1, len(Y) // 4000)]
    C, lb = kmeans2(sub.astype(float), k, minit='++', seed=3)
    w = np.bincount(lb, minlength=k) / len(lb)
    o = np.argsort(-w)
    return C[o] / [wl, 1, 1], w[o]


def clean(m, r=1):
    m = ndimage.binary_opening(m, iterations=r)
    return ndimage.binary_closing(m, iterations=r)


def skin_like(L, ref, tol=1.0):
    """Distance-based skin test against a reference skin colour in Lab."""
    da, db = L[..., 1] - ref[1], L[..., 2] - ref[2]
    ch = np.hypot(da, db)
    dl = L[..., 0] - ref[0]
    return (ch < 9 * tol) & (dl > -28 * tol) & (dl < 18 * tol) & (L[..., 1] > 4)


def segment(col, A, cov, skin, o):
    """col: sRGB float image. Returns dict of float masks top, legs, acc, skin, shoe."""
    L = lab(col)
    Ls = np.stack([ndimage.uniform_filter(L[..., i], 3) for i in range(3)], -1)
    x, y, z = A[..., 0], A[..., 1], A[..., 2]
    g = {k: A[..., i] for k, i in G.items()}
    isl = np.round(A[..., 15]).astype(int)
    hand = g['hand'] > 0.5
    arm = g['uarm'] + g['farm']
    leg = g['thigh'] + g['shin']

    # skin reference from the hands when they are bare
    ref = skin
    hs = cov & hand
    if hs.sum() > 50 and not o.get('gloves'):
        hr = np.median(Ls[hs], 0)
        if np.hypot(hr[1] - skin[1], hr[2] - skin[2]) < 14: ref = hr
    tol = o.get('skintol', 1.0)
    sk = cov & skin_like(Ls, ref, tol) & ((hand | (arm > 0.3) | (leg > 0.3) | (g['head'] > 0.1) | (y > 1.2) | bool(o.get('bare'))))
    if o.get('noskin'): sk = cov & hand & skin_like(Ls, ref, tol)
    elif o.get('skinonly'):
        allow = hand.copy()
        for k in o['skinonly']: allow |= g[k] > 0.3
        sk &= allow
    else:
        sk &= hand | (g['farm'] > 0.3) | (g['uarm'] > 0.5) | (g['shin'] > 0.3) | (g['thigh'] > 0.4) | (g['head'] > 0.2)
    sk = clean(sk) | (cov & hand & ~np.bool_(o.get('gloves', False)) & skin_like(Ls, ref, tol * 1.8))
    # keep only sizeable patches
    lb, n = ndimage.label(sk)
    if n:
        sz = ndimage.sum(sk, lb, range(1, n + 1))
        sk = np.isin(lb, 1 + np.nonzero(sz > 40)[0])

    shoe = cov & ((g['foot'] > 0.6) | (y < o.get('shoey', 0.11))) & ~sk
    if 'boots' in o: shoe |= cov & (y < o['boots']) & (leg + g['foot'] > 0.5) & ~sk
    cloth = cov & ~sk & ~shoe

    # dominant colours of the upper and lower garment
    up_s = cloth & (((g['torso'] > 0.6) & (y > 1.12) & (y < 1.42)) | ((g['uarm'] > 0.7) & (not o.get('sleeves'))))
    if up_s.sum() < 200: up_s = cloth & (y > 1.05)
    lo_s = cloth & (leg > 0.6) & (y > o.get('loy0', 0.3)) & (y < o.get('loy1', 0.72))
    if lo_s.sum() < 150: lo_s = cloth & (leg > 0.4)
    Ct, wt = clusters(Ls[up_s], 4)
    Cl, wl_ = clusters(Ls[lo_s], 3)
    top_c = Ct[0] if len(Ct) else np.array([30, 0, 0.])
    leg_c = Cl[0] if len(Cl) else top_c
    if 'topc' in o: top_c = lab(np.array(o['topc']) / 255.)
    if 'legc' in o: leg_c = lab(np.array(o['legc']) / 255.)
    tolc = o.get('tol', 16)
    same = cdist(top_c, leg_c) < 7 or o.get('one')

    dt, dl = cdist(Ls, top_c), cdist(Ls, leg_c)
    # secondary clusters close to the main one belong to the same garment (shading, pattern)
    for c, w in zip(Ct[1:], wt[1:]):
        if w > 0.12 and (cdist(c, top_c) < tolc * 0.8 or o.get('pattern')): dt = np.minimum(dt, cdist(Ls, c))
    for c, w in zip(Cl[1:], wl_[1:]):
        if w > 0.15 and cdist(c, leg_c) < tolc * 0.8: dl = np.minimum(dl, cdist(Ls, c))

    top = np.zeros_like(cov); legs = np.zeros_like(cov)
    split = o.get('split', 0.98)
    for i in np.unique(isl[cov]):
        m = cloth & (isl == i)
        if m.sum() < 4: continue
        ym = y[m].mean()
        upper = (g['torso'][m] + arm[m] + g['head'][m]).mean()
        lower = leg[m].mean()
        if o.get('one'):
            top |= m & (dt < tolc * 1.6); continue
        ft, fl = (dt[m] < tolc).mean(), (dl[m] < tolc).mean()
        if same:
            is_top = upper > lower if abs(upper - lower) > 0.3 else ym > split
            if upper > 0.25 and lower > 0.25 and np.ptp(y[m]) > 0.5:
                top |= m & (y >= split) & (dt < tolc * 1.5); legs |= m & (y < split) & (dl < tolc * 1.5)
            elif is_top: top |= m & (dt < tolc * 1.5)
            else: legs |= m & (dl < tolc * 1.5)
            continue
        if upper > 0.6 or (ft > 0.6 and fl < 0.3 and lower < 0.5):
            top |= m & ((dt < tolc * 1.4) | (o.get('alltop', False)))
            if lower > 0.15: legs |= m & (dl < dt) & (dl < tolc) & (y < split); top &= ~(m & legs)
        elif lower > 0.6 or (fl > 0.6 and ft < 0.3):
            t2 = m & (dt < dl) & (dt < tolc) & (y > 0.6)
            if t2.sum() > 0.1 * m.sum(): top |= t2
            legs |= m & ~t2 & (dl < tolc * 1.6)
        else:
            top |= m & (dt <= dl) & (dt < tolc * 1.4)
            legs |= m & (dl < dt) & (dl < tolc * 1.4)
    top = clean(top) & cloth; legs = clean(legs) & cloth & ~top
    # close pinholes and take in stray texels of an island that is nearly all one garment
    for i in np.unique(isl[cov]):
        m = cloth & (isl == i); n = m.sum()
        if n < 4: continue
        for A_, B_ in ((top, legs), (legs, top)):
            fr = A_[m].mean()
            if fr > o.get('fill', 0.8) and B_[m].mean() < 0.05: A_ |= m
    top = (ndimage.binary_fill_holes(top) if o.get('solid') else top) & cloth & ~legs
    legs = ndimage.binary_closing(legs, iterations=2) & cloth & ~top
    if o.get('sleeves'):
        # a waistcoat: the sleeves belong to the shirt beneath
        top &= arm < 0.5

    # accent: whatever else is worn on the chest (tie, inner shirt)
    rest = cloth & ~top & ~legs
    acc = np.zeros_like(cov)
    mode = o.get('acc', 'auto')
    if mode != 'none':
        zone = rest & (y > 0.95) & (np.abs(x) < 0.2) & (g['torso'] + g['hips'] + g['head'] > 0.4)
        if mode == 'rest': zone = rest
        if zone.sum() > 60:
            Ca, wa = clusters(Ls[zone], 3, 0.8)
            if mode == 'tie':
                # the most saturated or the darker of the two, never the white shirt
                cand = [c for c, w in zip(Ca, wa) if w > 0.08]
                cand.sort(key=lambda c: -(np.hypot(c[1], c[2]) * 2 - c[0] * 0.5))
                ac = cand[0]
            else:
                ac = Ca[0]
            if 'accc' in o: ac = lab(np.array(o['accc']) / 255.)
            acc = clean(zone & (cdist(Ls, ac, 0.8) < o.get('atol', 18)))
            if acc.sum() < 80: acc[:] = False
    f = lambda m: ndimage.gaussian_filter(m.astype(np.float32), 0.7)
    return dict(top=f(top), legs=f(legs), acc=f(acc), skin=f(sk), shoe=f(shoe))


def head_masks(col, A, cov, o):
    """Skin and hair on the head texture."""
    L = lab(col)
    Ls = np.stack([ndimage.uniform_filter(L[..., i], 3) for i in range(3)], -1)
    S = col.shape[0]
    v, u = np.mgrid[0:S, 0:S] / S
    x, y, z = A[..., 0], A[..., 1], A[..., 2]
    # cheeks and forehead
    face = cov & (np.abs(u - 0.5) > 0.07) & (np.abs(u - 0.5) < 0.13) & (v > 0.36) & (v < 0.44)
    ref = np.median(Ls[face], 0)
    mouth = ((u < 0.2) & (v > 0.62)) | ((u < 0.33) & (v > 0.86))
    # the central face is skin whatever its shading
    core = (((u - 0.5) / 0.16) ** 2 + ((v - 0.40) / 0.15) ** 2 < 1) & ~mouth
    # hair colour from the crown and the back of the head
    crown = cov & (((v < 0.08) & (np.abs(u - 0.5) > 0.2)) | ((u > 0.45) & (v > 0.8)))
    hc = np.median(Ls[crown], 0) if crown.sum() > 50 else ref
    ds, dh = cdist(Ls, ref, 0.6), cdist(Ls, hc, 0.6)
    distinct = cdist(hc, ref, 0.6) > 10
    hair = cov & (dh < ds) & (dh < 22) & ~core & ~mouth & distinct
    if o.get('bald'): hair[:] = False
    hair = clean(hair, 2)
    skin = cov & ~hair & ~mouth & (core | (ds < 20))
    return ref, ndimage.gaussian_filter(skin.astype(np.float32), 1), ndimage.gaussian_filter(hair.astype(np.float32), 1)
