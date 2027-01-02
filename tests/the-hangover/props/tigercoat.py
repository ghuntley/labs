"""Paints the tiger's coat as a function of position on the body. The white markings on the body follow
the layout of the source texture; the face and every stripe are drawn here."""
import math
import numpy as np
from sculpt import *
import tigerhead as HD

ORANGE = rgb('#c47a30'); DEEP = rgb('#a85c22'); PALE = rgb('#d6a062'); CREAM = rgb('#e2d4bc'); WHITE = rgb('#e8e2d8'); BLACK = rgb('#1e1612'); BROWN = rgb('#5a3820')
SP = (.12, .8, 1, .8, .45, .08)      # spindle
TP = (.8, 1, .9, .65, .35, .06)    # taper
ROOT = (.8, 1, 1, .9, .7, .4, .08)


class Lookup:
    """Channels sampled from a surface, spread through a voxel grid."""
    def __init__(s, P, C, lo, hi, cell, blur=.8):
        s.lo, s.cell = V(lo), cell; n = np.ceil((V(hi) - s.lo) / cell).astype(int) + 1
        i = np.round((P - s.lo) / cell).astype(int); ok = ((i >= 0) & (i < n)).all(1); i, C = i[ok], C[ok]
        f = np.ravel_multi_index(i.T, n); cnt = np.bincount(f, minlength=n.prod()).reshape(n)
        hit = cnt > 0
        idx = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True)
        s.G = []
        for k in range(C.shape[1]):
            g = (np.bincount(f, C[:, k], minlength=n.prod()).reshape(n) / np.maximum(cnt, 1)).astype(np.float32)
            g = g[tuple(idx)]
            s.G.append(ndimage.gaussian_filter(g, blur) if blur else g)

    def __call__(s, p):
        g = ((p - s.lo) / s.cell).T
        return np.stack([ndimage.map_coordinates(G, g, order=1, mode='nearest') for G in s.G], 1).astype(float)


SRC_LOOK = {}


def learn(d):
    """Read the layout of the white markings off the source texture."""
    P, U = points_on(d['v'], d['t'], 700000, 1, d['uv']); C = sample(d['img']['diffuse'], U)
    mx, mn = C.max(1), C.min(1); sat = (mx - mn) / np.maximum(mx, 1e-3); ok = mx > .4
    SRC_LOOK['body'] = Lookup(P[ok], (1 - ss(.2, .5, sat[ok]))[:, None], d['v'].min(0) - .05, d['v'].max(0) + .05, .015, 1.3)


def wave(rng, a, b, n=7, bend=0., wig=.006):
    """A gently curving path from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float); u = np.linspace(0, 1, n)[:, None]
    d = b - a; side = nrm([-d[1], d[0]])
    w = np.cumsum(rng.normal(0, wig, n)); w -= np.linspace(w[0], w[-1], n)
    return a + d * u + side * (bend * np.sin(u * PI) + w[:, None])


_cache = {}


def stripes(seed=12):
    """Body stripes in side projection (z, y), carried over the back. One list per side."""
    if 'b' in _cache: return _cache['b']
    rng = np.random.default_rng(seed); out = {}
    zs = [-.66]
    while zs[-1] < .72: zs.append(zs[-1] + rng.uniform(.07, .10))
    for sd in (1, -1):
        L = []
        for i, z0 in enumerate(zs):
            z0 += rng.uniform(-.012, .012)
            hind = float(ss(-.15, -.45, z0)); fore = float(ss(.18, .45, z0))
            y0 = 1.10; y1 = rng.uniform(.50, .66) - .20 * hind + .06 * fore
            if rng.random() < .2: y0 = rng.uniform(.88, .98)
            lean = rng.uniform(-.01, .05) + .20 * hind - .06 * fore
            w = rng.uniform(.012, .017) * (1 + .15 * hind) * (1 - .15 * fore)
            pts = wave(rng, (z0, y0), (z0 + lean, y1), 8, rng.uniform(-.02, .02), .004)
            u = np.linspace(0, 1, 8); kind = rng.random()
            prof = ROOT if y0 > 1.05 else SP
            if kind < .25:      # a doubled stripe with a sliver of orange inside
                sp = np.sin(np.clip((u - .12) / .75, 0, 1) * PI) * rng.uniform(.016, .022)
                a = pts + np.c_[sp, 0 * sp]; b = pts - np.c_[sp, 0 * sp]
                L += [(a, w * .85, prof), (b[1:7], w * .7, SP)]
            elif kind < .45:    # forked
                L.append((pts, w, prof))
                k = int(rng.integers(2, 5)); f = wave(rng, pts[k], pts[-1] + [rng.choice([-1, 1]) * rng.uniform(.035, .06), rng.uniform(.02, .08)], 5, .01, .004)
                L.append((f, w * .8, TP))
            elif kind < .62:    # broken
                L.append((pts[:5], w, prof)); L.append((pts[4:] + [rng.uniform(-.025, .025), -.03], w * .9, SP))
            else:
                L.append((pts, w * 1.1, prof))
            if rng.random() < .4:
                zz = z0 + .04 + lean * .5; yy = rng.uniform(.64, .92); ln = rng.uniform(.07, .16)
                L.append((wave(rng, (zz, yy), (zz + lean * .3, yy - ln), 4, .006, .003), w * .6, SP))
        out[sd] = L
    _cache['b'] = out; return out


def leg_stripes(seed=9):
    """(around, y) in metres; around 0 = outside, positive = front."""
    if 'l' in _cache: return _cache['l']
    rng = np.random.default_rng(seed); out = {}
    for sd in (1, -1):
        F, H = [], []
        y = .2
        while y < .52:
            c = rng.uniform(.13, .26) * rng.choice([1, 1, -1]); ln = rng.uniform(.07, .15); tl = rng.uniform(-.04, .04)
            F.append((wave(rng, (c - ln / 2, y - tl), (c + ln / 2, y + tl), 5, rng.uniform(-.01, .012), .003), rng.uniform(.008, .012), SP))
            if rng.random() < .5: F.append((wave(rng, (-.11, y + .04), (-.02, y + .01), 4, .004, .002), .008, SP))
            y += rng.uniform(.06, .11)
        y = .15
        while y < .56:
            c = rng.uniform(-.10, .10); ln = rng.uniform(.14, .26); tl = rng.uniform(.02, .05)
            H.append((wave(rng, (c - ln / 2, y + tl), (c + ln / 2, y - tl * .6), 6, -.008, .003), rng.uniform(.010, .014) * (.7 + y), SP))
            c2 = c + .25; H.append((wave(rng, (c2 - .08, y + .02), (c2 + .08, y + .03), 4, -.008, .003), .009, SP))
            y += rng.uniform(.045, .07)
        out[sd] = (F, H)
    _cache['l'] = out; return out


def paint_list(p, L, soft=.5, wob=None, k=1.):
    m = np.zeros(len(p))
    for pts, w, prof in L: m = np.maximum(m, brush(p, pts, w * k, prof, soft, wob))
    return m


# Face markings for the +X side, in source coordinates. Front projection (x, y); eye at (.084, 1.11).
FACE_FRONT = [
    # forehead: paired flames rising from the midline and sweeping out
    ([(.006, 1.150), (.014, 1.170), (.030, 1.186), (.050, 1.192)], .0042, SP),
    ([(.004, 1.178), (.018, 1.200), (.042, 1.214), (.072, 1.214), (.094, 1.204)], .0060, (.5, 1, 1, .7, .05)),
    ([(.006, 1.208), (.026, 1.226), (.058, 1.234), (.092, 1.228), (.116, 1.212)], .0065, (.5, 1, 1, .7, .05)),
    ([(.010, 1.240), (.04, 1.252), (.08, 1.252), (.112, 1.240)], .0065, SP),
    ([(.034, 1.152), (.040, 1.166), (.052, 1.176)], .0036, SP),
    ([(.020, 1.122), (.023, 1.138), (.030, 1.150)], .0026, SP),
    # marks breaking up the white over the eye
    ([(.066, 1.160), (.084, 1.168), (.104, 1.162)], .0045, SP),
    ([(.100, 1.142), (.114, 1.148), (.126, 1.144)], .0050, SP),
    # tear line and under the eye
    ([(.064, 1.102), (.056, 1.090), (.056, 1.074), (.062, 1.062)], .0040, TP),
    ([(.080, 1.070), (.100, 1.070), (.120, 1.082), (.132, 1.100)], .0045, SP),
]
# Wrapped round the head: (arc length from the nose, y). Eye spans .06-.12, mouth corner at (.125, .962).
FACE_WRAP = [
    # over the brow and down the temple
    ([(.090, 1.196), (.125, 1.190), (.150, 1.168), (.160, 1.140)], .0065, SP),
    ([(.130, 1.215), (.162, 1.190), (.182, 1.150), (.188, 1.108), (.182, 1.075)], .0085, (.1, .9, 1, .8, .05)),
    ([(.128, 1.118), (.142, 1.100), (.146, 1.078), (.140, 1.060)], .0060, TP),
    # cheek stripes sweeping back and down
    ([(.108, 1.058), (.128, 1.054), (.150, 1.050), (.166, 1.030), (.170, 1.005)], .0070, SP),
    ([(.118, 1.036), (.136, 1.026), (.148, 1.006), (.150, .982)], .0060, SP),
    ([(.196, 1.150), (.214, 1.110), (.220, 1.060), (.214, 1.010), (.200, .960), (.188, .930)], .0105, (.1, .8, 1, 1, .7, .05)),
    ([(.214, 1.040), (.196, 1.030), (.184, 1.012)], .0065, TP),
    ([(.232, 1.170), (.250, 1.130), (.258, 1.085)], .0090, SP),
    ([(.262, 1.050), (.262, 1.010), (.252, .975)], .0090, SP),
    ([(.300, 1.150), (.306, 1.100), (.304, 1.050), (.296, 1.010)], .0100, SP),
    ([(.160, .962), (.164, .945)], .0045, (.5, 1, .3)),
    ([(.232, .985), (.228, .965)], .0050, (.5, 1, .3)),
    ([(.350, 1.160), (.356, 1.100), (.352, 1.040)], .0110, SP),
    ([(.345, 1.010), (.340, .970), (.330, .940)], .0090, SP),
]
FACE_TOP = [([(.005, z), (.05, z + .012), (.12 + i * .006, z - .012)], .007 + i * .0008, (.6, 1, .9, .5, .05)) for i, z in enumerate((.765, .735, .705, .672, .640, .608))]
CHEST = [([(-.01, .60), (.06, .615), (.15, .69)], .012, (.8, 1, .8, .4, .05)), ([(.03, .68), (.08, .695), (.15, .76)], .010, SP), ([(.04, .53), (.08, .545), (.13, .59)], .008, SP)]


def coat(q, s, n, n0, reg):
    """q final position, s source position, n/n0 normals, reg dict of region weights."""
    N = len(q); x, y, z = q[:, 0], q[:, 1], q[:, 2]; ax = np.abs(x); side = np.where(x >= 0, 1, -1)
    sx, sy, sz = np.abs(s[:, 0]), s[:, 1], s[:, 2]
    head, fleg, hleg, tail = reg['head'], reg['fleg'], reg['hleg'], reg['tail']
    # hair lies backward on the body, so edges fray along z
    fine = fbm(q * [1.8, 1.8, .3], 240, 2, 2) - .5; hair = fbm(q * [1.5, 1.5, .35], 90, 2, 1) - .5
    broad = fbm(q, 5, 3, 3); mid = fbm(q, 16, 3, 4)

    # ---------------- white markings
    legs = np.maximum(fleg, hleg)
    white = SRC_LOOK['body'](s)[:, 0]
    white = np.clip(white * 1.25, 0, 1)
    inner = ss(.2, .7, -n[:, 0] * side + (mid - .5) * .5) * (1 - ss(.5, .65, y))
    white = np.maximum(white, inner * legs * .9)
    white = np.maximum(white, (1 - ss(.03, .10, y + hair * .04)) * .5)
    white *= (1 - tail)

    e3 = np.c_[sx, sy, sz]
    F = np.c_[sx, sy]; Wr = np.c_[np.arctan2(sx, sz - .68) * .18, sy]
    fw = np.zeros(N); m = np.nonzero(head > .01)[0]
    if len(m):
        j = np.c_[fbm(s[m], 40, 2, 5), fbm(s[m], 40, 2, 15)] - .5
        Fm, Wm = F[m] + j * .008, Wr[m] + j * .010
        f = np.maximum.reduce([
            blob(Fm, (.096, 1.150), (.038, .024), .55, .40), blob(Fm, (.076, 1.162), (.014, .018), .55, -.2), blob(Fm, (.118, 1.138), (.016, .014), .55),
            blob(Fm, (.098, 1.084), (.036, .014), .5, .35),
            blob(Wm, (.045, .972), (.08, .030), .6, .12),               # whisker pad
            blob(Wm, (.19, 1.005), (.095, .072), .55, .35),             # cheek
            blob(Wm, (.28, 1.01), (.065, .10), .55),                    # ruff
            1 - ss(.935, .965, Wm[:, 1]),
        ])
        f *= 1 - blob(Fm, (0, 1.07), (.05, .075), .6)
        fw[m] = f
    white = white * (1 - head) + np.maximum(fw, white * (1 - ss(.66, .72, sz))) * head

    # ---------------- base colour
    base = mixc(PALE, ORANGE, ss(.2, .62, y + (broad - .5) * .2))
    base = mixc(base, DEEP, np.clip(ss(.6, 1.0, y) * .75 + (broad - .5) * .5, 0, 1))
    hb = mixc(mixc(ORANGE, PALE, .2 * (1 - ss(1.0, 1.08, sy))), DEEP, np.clip(ss(1.06, 1.26, sy) * .7 + (mid - .5) * .3, 0, 1))
    base = mixc(base, hb, head)
    we = white + hair * .25 + fine * .15
    col = mixc(base, CREAM, ss(.1, .6, we)); col = mixc(col, WHITE, ss(.5, .95, we))

    # ---------------- body stripes
    wob = (fbm(q, 30, 2, 8) - .5) * .3 + hair * .35 + fine * .3
    over = np.maximum(0, .17 - ax) * ss(.74, .88, y) * .7
    B = np.c_[z + hair * .006 + (mid - .5) * .025, y + over + (broad - .5) * .04]
    ST = stripes(); LS = leg_stripes(); dark = np.zeros(N); body = (1 - head) * (1 - tail)
    for sd in (1, -1):
        k = (side == sd) & (body > .01)
        if k.any():
            d = paint_list(B[k], ST[sd], .6, wob[k])
            d *= ss(.02, .08, ax[k] + over[k]) * (1 - ss(.5, 1., fleg[k]) * (1 - ss(.42, .56, y[k]))) * ss(.36, .48, y[k])
            dark[k] = d
        for key, L, rr in (('fleg', LS[sd][0], .07), ('hleg', LS[sd][1], .08)):
            k = (side == sd) & (reg[key] > .05)
            if not k.any(): continue
            c = .39 if key == 'fleg' else np.interp(y[k], [.05, .25, .45, .72], [-.54, -.56, -.44, -.42])
            a = np.arctan2(z[k] - c, ax[k] - .12)
            P2 = np.c_[a * rr, y[k] + hair[k] * .008]
            d = np.maximum.reduce([paint_list(P2 + [o * 2 * PI * rr, 0], L, .6, wob[k]) for o in (-1, 0, 1)])
            dark[k] = np.maximum(dark[k], d * ss(.2, .7, reg[key][k]) * (1 - ss(.48, .58, y[k])))
    k = (z > .45) & (head < .99) & (y > .45)
    if k.any(): dark[k] = np.maximum(dark[k], paint_list(np.c_[ax[k], y[k] + hair[k] * .008], CHEST, .5, wob[k]) * ss(.48, .55, z[k]))
    # a broken line down the spine
    dark = np.maximum(dark, (1 - ss(.004, .014, ax + (mid - .5) * .02)) * ss(.8, .9, y) * ss(.4, .6, fbm(q * [1, 1, .5], 12, 2, 40)) * body * .8)

    # ---------------- tail rings
    k = tail > .05
    if k.any():
        u = reg['tu'][k]; ph = u * 10 + .25 * np.sin(u * 23) + (mid[k] - .5) * .5 + fine[k] * .12
        ring = ss(.68, .92, np.abs((ph % 1) - .5) * 2 + u * .3); ring = np.maximum(ring, ss(.90, .94, u + hair[k] * .05))
        tc = mixc(mixc(ORANGE, PALE, ss(.1, .5, u)), CREAM, ss(.4, .8, u) * .8)
        col[k] = mixc(col[k], tc, tail[k]); dark[k] = dark[k] * (1 - tail[k]) + ring * tail[k] * ss(.05, .2, u)

    # ---------------- face
    rough = np.full(N, .8); fur = np.ones(N)
    if len(m):
        X_, Y_, Z_ = sx[m], sy[m], sz[m]
        fh = fbm(s[m] * [1, 1.6, .6], 160, 2, 11) - .5
        fwb = fh * .35 + fine[m] * .3
        front = ss(.74, .79, Z_)
        dF = paint_list(Fm, FACE_FRONT, .55, fwb, 1.15) * front
        dW = paint_list(Wm, FACE_WRAP, .55, fwb, 1.1) * ss(.06, .08, X_)
        dT = paint_list(np.c_[X_, Z_] + j * .008, FACE_TOP, .55, fwb, 1.2) * ss(1.17, 1.22, Y_)
        d = np.maximum.reduce([dF, dW, dT])
        er = (e3[m] - HD.EYE) @ HD.eye_frame(1)
        ed = HD.almond(er, *HD.OPEN) + (er[:, 2] < -.03) * 9
        d = np.maximum(d, 1 - ss(1.08, 1.36, ed + fh * .15))
        d = np.maximum(d, 1 - ss(HD.EYER * 1.0, HD.EYER * 1.08, np.linalg.norm(er, axis=1)))
        # rows of whisker spots
        W2 = np.c_[X_ + np.maximum(0, .92 - Z_) * .8, Y_]; pad = ss(.85, .88, Z_)
        for r_ in range(4):
            y0 = .964 + r_ * .0105
            d = np.maximum(d, brush(W2, [(.03, y0 - .002), (.07, y0 + .004), (.12 - r_ * .006, y0 + .016)], .0018, (.3, 1, .3), .6) * pad * .4)
            for c_ in range(7):
                d = np.maximum(d, blob(W2, (.026 + c_ * .012 + (r_ % 2) * .005, y0 - .002 + c_ * .0022), (.0028, .0022), .6) * pad * .7)
        cd = np.abs(Y_ - HD.lip(Z_, X_)) + (1 - ss(HD.CORNER - .01, HD.CORNER + .01, Z_)) * .1 + (ss(HD.jaw_half(Z_) + .03, HD.jaw_half(Z_) + .05, X_) * (Z_ < .84)) * .1
        d = np.maximum(d, (1 - ss(.002, .008, cd + fh * .003)) * .95)
        d = np.maximum(d, blob(Wm, (.128, .968), (.022, .011), .6, .3) * .85)     # dark flews at the corner
        dark[m] = dark[m] * (1 - head[m]) + d * head[m]
        fur[m] = 1 - .8 * (1 - ss(.04, .11, np.hypot(X_, Y_ - 1.0))) * ss(.84, .9, Z_)
        fur[m] *= ss(1.2, 2.2, ed) * ss(.004, .02, cd)

    col = mixc(col, mixc(BROWN, BLACK, ss(.3, .95, dark)), ss(.05, .95, dark) * .92)

    # ---------------- ears, nose, mouth, pads
    if len(m):
        e = e3[m]; rel = e - HD.EAR; X_, Y_, Z_ = e[:, 0], e[:, 1], e[:, 2]
        ear = reg['ear'][m]; back = 1 - ss(-.05, .35, n0[m][:, 2] - .3 * n0[m][:, 1])
        spot = blob(np.c_[X_, Y_], (.195, 1.262), (.024, .022), .45)
        rr = np.linalg.norm(rel[:, :2], axis=1)
        ec = mixc(mixc(BLACK, WHITE, spot), mixc(rgb('#8a7462'), rgb('#d8cfc2'), np.clip(ss(.02, .07, rr) * (.8 + .5 * fine[m]), 0, 1)), 1 - back)
        ec = mixc(ec, BROWN, ss(.085, .11, rr) * (1 - back) * .7)
        col[m] = mixc(col[m], ec, ear)
        nz = np.c_[X_, Y_]
        tri = X_ / (.008 + np.clip(Y_ - .984, 0, .04) * 1.35)
        cap = Y_ + X_ * .12
        inside = (1 - ss(.88, 1.02, tri)) * ss(.982, .987, Y_) * (1 - ss(1.020, 1.025, cap)) * ss(.915, .925, Z_)
        rim = (1 - ss(1.0, 1.3, tri)) * ss(.976, .982, Y_) * (1 - ss(1.022, 1.028, cap)) * ss(.91, .922, Z_)
        col[m] = mixc(col[m], BLACK, rim * .9)
        col[m] = mixc(col[m], BLACK, (1 - ss(.002, .005, X_)) * ss(.95, .955, Y_) * (1 - ss(.98, .99, Y_)) * ss(.88, .9, Z_) * .9)
        nostril = blob(nz, (.024, 1.002), (.012, .0045), .5, .35)
        col[m] = mixc(col[m], mixc(mixc('#c47c74', '#a85e58', fbm(s[m], 200, 2)), '#2a1512', nostril), inside)
        rough[m] = rough[m] * (1 - inside) + .38 * inside; fur[m] *= 1 - rim
    mo = reg['mouth']
    col = mixc(col, mixc('#9a5654', '#3a1414', ss(.88, .78, sz)), ss(.3, .7, mo)); rough = rough * (1 - mo) + .3 * mo; fur *= 1 - ss(.1, .4, mo)
    pad = (1 - ss(-.75, -.5, n[:, 1])) * (1 - ss(.02, .04, y))
    col = mixc(col, '#2a2220', pad); fur *= 1 - pad
    col = col * (1 + fine[:, None] * .16 + (mid[:, None] - .5) * .12 + hair[:, None] * .10)
    return np.clip(col, 0, 1), rough, fur, white
