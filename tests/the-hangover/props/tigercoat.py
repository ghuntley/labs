"""Paints the tiger's coat as a function of position on the body."""
import math
import numpy as np
from sculpt import *
import tigerhead as HD

ORANGE = rgb('#c07c38'); DEEP = rgb('#a2622a'); PALE = rgb('#d4a46c'); CREAM = rgb('#e0d2ba'); WHITE = rgb('#e4ded4'); BLACK = rgb('#1a1410'); BROWN = rgb('#4a2e1c')
SP = (.25, .9, 1, .8, .5, .1)       # spindle
TP = (.9, 1, .7, .15)               # taper
DT = (.2, 1, .9, .15)


def stripes(seed=4):
    """Body stripes in side projection (z, y), shifted over the back. One list per side."""
    rng = np.random.default_rng(seed); out = {}
    zs = [-.74]
    while zs[-1] < .66: zs.append(zs[-1] + rng.uniform(.065, .105))
    for sd in (1, -1):
        L = []
        for i, z0 in enumerate(zs):
            z0 += rng.uniform(-.015, .015)
            hind = float(ss(-.15, -.5, z0)); fore = float(ss(.15, .45, z0))
            y0 = 1.06; y1 = rng.uniform(.48, .64) - .22 * hind + .04 * fore
            if rng.random() < .25: y0 = rng.uniform(.85, .95)
            lean = rng.uniform(-.02, .06) + .16 * hind - .05 * fore
            w = rng.uniform(.009, .0145) * (1 + .3 * hind)
            n = 7; u = np.linspace(0, 1, n)
            wig = np.cumsum(rng.normal(0, .009, n)); wig -= np.linspace(wig[0], wig[-1] * .5, n)
            pts = np.c_[z0 + lean * u ** 1.5 + wig, y0 + (y1 - y0) * u]
            kind = rng.random()
            if kind < .3:
                a = pts.copy(); b = pts.copy(); sp = np.sin(np.clip((u - .15) / .7, 0, 1) * PI) * rng.uniform(.013, .02)
                a[:, 0] += sp; b[:, 0] -= sp
                L += [(a, w * .85, (.5, 1, .9, .8, .1)), (b[1:6], w * .7, SP)]
            elif kind < .6:
                L.append((pts, w, (.6, 1, 1, .7, .1)))
                k = int(rng.integers(2, 4)); f = pts[k:].copy(); f[:, 0] += np.linspace(0, rng.choice([-1, 1]) * rng.uniform(.04, .07), len(f)); f[:, 1] = pts[k, 1] + (f[:, 1] - pts[k, 1]) * .85
                L.append((f, w * .8, TP))
            elif kind < .8:
                L.append((pts[:4], w, (.6, 1, .9, .2))); L.append((pts[4:] + [rng.uniform(-.02, .02), -.01], w * .9, SP))
            else:
                L.append((pts, w * 1.1, (.6, 1, 1, .6, .1)))
            if rng.random() < .6:
                zz = z0 + .05 + lean * .5; yy = rng.uniform(.62, .9); ln = rng.uniform(.06, .16)
                L.append((np.array([(zz, yy), (zz + .008, yy - ln / 2), (zz + .01 + lean * .3, yy - ln)]), w * .65, SP))
        for k, (zz, ya, yb) in enumerate(((.30, .98, .62), (.38, .90, .55), (.46, .95, .66), (.22, .80, .55), (.52, .86, .64))):
            zz += rng.uniform(-.02, .02)
            L.append((np.array([(zz, ya), (zz + .01, (ya + yb) / 2 + .03), (zz - .03, (ya + yb) / 2 - .04), (zz - .06, yb)]), rng.uniform(.009, .013), SP))
        out[sd] = L
    return out


def leg_stripes(seed=9):
    """(around, y) in metres; around 0 = outside, positive = front."""
    rng = np.random.default_rng(seed); out = {}
    for sd in (1, -1):
        F, H = [], []
        y = .17
        while y < .50:
            c = rng.uniform(.14, .26) * rng.choice([1, 1, -1]); ln = rng.uniform(.08, .16); tl = rng.uniform(-.03, .03)
            F.append((np.array([(c - ln / 2, y - tl), (c, y + .008), (c + ln / 2, y + tl)]), rng.uniform(.007, .011), SP))
            if rng.random() < .4: F.append((np.array([(-.09, y + .02), (-.05, y + .01), (-.01, y + .015)]), .007, SP))
            y += rng.uniform(.05, .09)
        y = .16
        while y < .52:
            c = rng.uniform(-.12, .12); ln = rng.uniform(.12, .24); tl = rng.uniform(.02, .05)
            H.append((np.array([(c - ln / 2, y + tl), (c, y), (c + ln / 2, y - tl * .6)]), rng.uniform(.008, .013) * (.7 + y), SP))
            c2 = c + .25; H.append((np.array([(c2 - .07, y + .02), (c2, y + .01), (c2 + .07, y + .03)]), .009, SP))
            y += rng.uniform(.045, .075)
        out[sd] = (F, H)
    return out


def paint_list(p, L, soft=.35, wob=None, k=1.):
    m = np.zeros(len(p))
    for e in L:
        pts, w = e[0], e[1]; prof = e[2] if len(e) > 2 else SP
        m = np.maximum(m, brush(p, pts, w * k, prof, soft, wob))
    return m


# Face markings in source coordinates, for the +X side. Front projection (x, y); eye at (.083, 1.27), nose at y 1.165.
FACE_FRONT = [
    # forehead: flames rising outward from the midline
    ([(.004, 1.296), (.012, 1.318), (.026, 1.336), (.046, 1.344)], .0045, (.3, 1, .9, .2)),
    ([(.004, 1.322), (.016, 1.344), (.040, 1.358), (.070, 1.356), (.090, 1.344)], .0065, (.4, 1, 1, .8, .2)),
    ([(.006, 1.352), (.024, 1.370), (.055, 1.378), (.090, 1.370), (.112, 1.352)], .007, (.4, 1, 1, .8, .2)),
    ([(.010, 1.384), (.04, 1.396), (.08, 1.394), (.11, 1.382)], .0065, SP),
    ([(.030, 1.300), (.036, 1.318), (.050, 1.330), (.066, 1.334)], .004, SP),
    ([(.018, 1.270), (.020, 1.290), (.026, 1.306)], .0026, SP),
    ([(.034, 1.262), (.036, 1.280), (.042, 1.296)], .0026, SP),
    ([(.008, 1.262), (.009, 1.284)], .0022, (1, .5)),
    # marks breaking the brow patch
    ([(.070, 1.326), (.086, 1.330), (.104, 1.322)], .005, SP),
    ([(.096, 1.300), (.110, 1.306), (.122, 1.302)], .0065, (.4, 1, .5)),
    ([(.060, 1.306), (.064, 1.318)], .0035, (1, .6)),
    # over the brow and down the temple
    ([(.085, 1.344), (.112, 1.334), (.132, 1.312), (.140, 1.286)], .0075, (.3, 1, 1, .3)),
    ([(.122, 1.352), (.146, 1.322), (.160, 1.284), (.164, 1.246), (.158, 1.214)], .0095, (.3, 1, 1, .9, .2)),
    ([(.128, 1.276), (.138, 1.256), (.138, 1.232), (.128, 1.214)], .0075, (.4, 1, .9, .3)),
    ([(.168, 1.300), (.184, 1.262), (.190, 1.220), (.184, 1.180)], .010, SP),
    # tear and under-eye
    ([(.060, 1.258), (.054, 1.244), (.055, 1.226), (.062, 1.214)], .0045, TP),
    ([(.076, 1.236), (.098, 1.236), (.118, 1.248), (.130, 1.264)], .0055, (.3, 1, 1, .3)),
    ([(.100, 1.216), (.118, 1.206), (.140, 1.204), (.152, 1.190)], .0075, (.3, 1, 1, .3)),
    ([(.150, 1.200), (.160, 1.176), (.158, 1.150)], .009, (.5, 1, .9, .3)),
    ([(.112, 1.186), (.128, 1.176), (.138, 1.156), (.136, 1.134)], .0075, (.3, 1, .9, .3)),
    ([(.176, 1.196), (.178, 1.166), (.170, 1.136), (.160, 1.116)], .009, SP),
    ([(.118, 1.150), (.124, 1.134), (.122, 1.118)], .006, SP),
]
# Side projection (z, y)
FACE_SIDE = [
    ([(.83, 1.290), (.80, 1.300), (.772, 1.290), (.752, 1.262)], .008, (.3, 1, 1, .2)),
    ([(.835, 1.246), (.808, 1.240), (.784, 1.220), (.768, 1.186)], .009, (.3, 1, 1, .2)),
    ([(.848, 1.212), (.820, 1.204), (.798, 1.182), (.788, 1.150)], .0095, (.3, 1, 1, .2)),
    ([(.852, 1.180), (.830, 1.170), (.814, 1.150), (.808, 1.126)], .009, (.3, 1, 1, .2)),
    ([(.79, 1.36), (.778, 1.338), (.772, 1.314)], .008, SP),
    ([(.748, 1.31), (.734, 1.276), (.732, 1.240), (.740, 1.214)], .010, SP),
    ([(.746, 1.196), (.742, 1.166), (.752, 1.130)], .010, SP),
    ([(.70, 1.29), (.690, 1.25), (.694, 1.212)], .010, SP),
    ([(.700, 1.186), (.706, 1.15), (.720, 1.116)], .010, SP),
    ([(.772, 1.160), (.770, 1.134), (.778, 1.112)], .007, SP),
    ([(.660, 1.27), (.650, 1.21), (.664, 1.15)], .011, SP),
]


def coat(q, s, n, n0, reg):
    """q final position, s source position, n/n0 normals, reg dict of region weights."""
    N = len(q); x, y, z = q[:, 0], q[:, 1], q[:, 2]; ax = np.abs(x); side = np.where(x >= 0, 1, -1)
    sx, sy, sz = np.abs(s[:, 0]), s[:, 1], s[:, 2]
    head, fleg, hleg, tail = reg['head'], reg['fleg'], reg['hleg'], reg['tail']
    jit = (fbm(q * [1, 1, .5], 60, 2, 1) - .5); fine = fbm(q * [1.6, 1.6, .35], 260, 2, 2) - .5
    broad = fbm(q, 5, 3, 3); mid = fbm(q, 18, 3, 4)

    # ---------------- white markings
    under = 1 - ss(-.7, -.2, n[:, 1] + (mid - .5) * .5)
    low = np.interp(z, [-.6, -.4, -.25, 0, .3, .5], [.52, .55, .60, .57, .55, .58])
    belly = np.maximum(under * (1 - ss(.62, .75, y)), (1 - ss(low - .07, low + .04, y + (mid - .5) * .12 + (broad - .5) * .08 + jit * .03)))
    throat = ss(.44, .56, z) * (1 - ss(.09, .16, ax + (mid - .5) * .05)) * (1 - ss(.74, .84, y - (z - .5) * .3)) * ss(.4, .5, y)
    inner = ss(.1, .6, -n[:, 0] * side + (mid - .5) * .6) * (1 - ss(.55, .7, y))
    legs = np.maximum(fleg, hleg)
    white = np.maximum.reduce([belly * (1 - fleg) * (1 - ss(.3, .7, hleg) * ss(.06, .12, ax)), throat, inner * legs * .95])
    white = np.maximum(white, (1 - ss(.04, .12, y + jit * .05)) * .55)
    white *= (1 - tail)

    F = np.c_[sx, sy]; S = np.c_[sz, sy]; e3 = np.c_[sx, sy, sz]
    Fj = F + np.c_[fbm(s, 90, 2, 5), fbm(s, 90, 2, 15)] * .008 - .004; Sj = S + np.c_[fbm(s, 90, 2, 6), fbm(s, 90, 2, 16)] * .01 - .005
    Fj = Fj + np.c_[fbm(s, 30, 2, 25), fbm(s, 30, 2, 26)] * .012 - .006
    fw = np.maximum.reduce([
        blob(Fj, (.094, 1.306), (.040, .026), .6, .45), blob(Fj, (.072, 1.318), (.016, .022), .6, -.2), blob(Fj, (.116, 1.296), (.018, .016), .6),   # over the eye
        blob(Fj, (.094, 1.247), (.034, .011), .55, .35),            # under the eye
        blob(Fj, (.056, 1.108), (.066, .034), .5, -.12),            # whisker pad
        blob(Fj, (.155, 1.170), (.062, .085), .5, .25),             # cheek
        blob(Fj, (.19, 1.19), (.05, .12), .4),                      # ruff
        1 - ss(1.080, 1.098, sy),                                   # chin
        blob(Sj, (.775, 1.165), (.10, .085), .45) * ss(.08, .12, sx),
    ])
    fw *= 1 - blob(Fj, (0, 1.225), (.046, .075), .6)
    fw = fw * ss(.62, .70, sz)
    white = white * (1 - head) + np.maximum(fw, throat * (1 - ss(.68, .74, sz))) * head

    # ---------------- base colour
    top = ss(.55, .95, y)
    base = mixc(PALE, ORANGE, ss(.25, .65, y + (broad - .5) * .2))
    base = mixc(base, DEEP, np.clip(top * .7 + (broad - .5) * .5, 0, 1))
    base = mixc(base, mixc(mixc(ORANGE, PALE, .25 * (1 - ss(1.12, 1.2, sy))), DEEP, np.clip(ss(1.20, 1.40, sy) * .7 + (mid - .5) * .4, 0, 1)), head)
    col = mixc(base, CREAM, ss(.1, .6, white + jit * .3)); col = mixc(col, WHITE, ss(.5, .95, white + jit * .3))

    # ---------------- body stripes
    wob = (fbm(q, 40, 2, 8) - .5) * .8 + fine * .7
    over = np.maximum(0, .16 - ax) * ss(.74, .88, y) * .6
    B = np.c_[z + jit * .01 + (mid - .5) * .035, y + over + (broad - .5) * .04]
    ST = stripes(); dark = np.zeros(N); body = (1 - head) * (1 - tail)
    LS = leg_stripes()
    for sd in (1, -1):
        m = (side == sd) & (body > .01)
        if m.any():
            d = paint_list(B[m], ST[sd], .3, wob[m])
            d *= ss(.03, .09, ax[m] + over[m]) * (1 - ss(.5, 1., fleg[m]) * (1 - ss(.4, .55, y[m]))) * ss(.34, .46, y[m])
            dark[m] = d
        for key, L, zc, rr in (('fleg', LS[sd][0], .43, .07), ('hleg', LS[sd][1], None, .08)):
            m = (side == sd) & (reg[key] > .05)
            if not m.any(): continue
            c = zc if zc is not None else np.interp(y[m], [.05, .26, .46, .72], [-.50, -.56, -.36, -.44])
            a = np.arctan2(z[m] - c, ax[m] - .14)
            P2 = np.c_[a * rr, y[m] + jit[m] * .012]
            d = np.maximum.reduce([paint_list(P2 + [o * 2 * PI * rr, 0], L, .3, wob[m]) for o in (-1, 0, 1)])
            dark[m] = np.maximum(dark[m], d * ss(.2, .7, reg[key][m]) * (1 - ss(.46, .58, y[m])))
    m = (z > .3) & (head < .99) & (y > .4)
    C2 = np.c_[ax[m], y[m] + jit[m] * .012]
    dark[m] = np.maximum(dark[m], paint_list(C2, [([(-.01, .60), (.06, .62), (.15, .70)], .013, (.8, 1, .8, .2)), ([(.03, .70), (.08, .715), (.15, .78)], .011, SP), ([(.04, .52), (.08, .535), (.13, .58)], .009, SP)], .3, wob[m]) * ss(.46, .54, z[m]))

    # ---------------- tail rings
    m = tail > .05
    if m.any():
        u = reg['tu'][m]; ph = u * 11 + .25 * np.sin(u * 23) + (mid[m] - .5) * .7 + fine[m] * .15
        ring = ss(.62, .78, np.abs((ph % 1) - .5) * 2 + u * .45); ring = np.maximum(ring, ss(.88, .92, u + jit[m] * .05))
        tc = mixc(mixc(ORANGE, PALE, ss(.1, .5, u)), CREAM, ss(.4, .8, u) * .8)
        col[m] = mixc(col[m], tc, tail[m]); dark[m] = dark[m] * (1 - tail[m]) + ring * tail[m] * ss(.05, .2, u)

    # ---------------- face
    m = head > .02
    rough = np.full(N, .78); fur = np.ones(N)
    if m.any():
        Fm, Sm, nm = Fj[m], Sj[m], n0[m]; X_, Y_, Z_ = sx[m], sy[m], sz[m]
        front = ss(.25, .65, nm[:, 2]) * ss(.74, .80, Z_)
        topf = ss(.3, .7, nm[:, 1])
        fw_ = (fbm(s[m], 120, 2, 11) - .5) * .7 + fine[m] * .6
        dF = paint_list(Fm, FACE_FRONT, .35, fw_) * np.maximum(front, topf * ss(1.30, 1.32, Y_) * ss(.74, .78, Z_))
        dS = paint_list(Sm, FACE_SIDE, .35, fw_) * (1 - front * .8) * ss(.08, .12, X_)
        T2 = np.c_[X_, Z_ + jit[m] * .006]
        dT = paint_list(T2, [([(.005, .775), (.04, .785), (.10, .765)], .008, SP), ([(.01, .74), (.05, .75), (.11, .735)], .009, SP), ([(0, .705), (.06, .715), (.12, .695)], .010, TP),
                             ([(.02, .67), (.07, .68), (.13, .66)], .011, SP), ([(0, .635), (.07, .645), (.13, .62)], .011, TP), ([(.03, .60), (.08, .61), (.14, .59)], .011, SP)], .35, fw_) * ss(1.30, 1.35, Y_) * (1 - ss(.76, .80, Z_))
        d = np.maximum.reduce([dF, dS, dT])
        er = (e3[m] - HD.EYE) @ HD.eye_frame(1)
        ed = np.linalg.norm(er[:, :2] / [.031, .0165], axis=1) + (er[:, 2] < -.03) * 9
        d = np.maximum(d, 1 - ss(1.0, 1.28, ed + jit[m] * .25))
        # rows of whisker spots, joined into fine lines toward the back
        W2 = np.c_[X_ + np.maximum(0, .92 - Z_) * .8, Y_]
        for r_ in range(4):
            y0 = 1.104 + r_ * .0105
            d = np.maximum(d, brush(W2, [(.03, y0 - .002), (.07, y0 + .004), (.12 - r_ * .006, y0 + .016)], .0022, (.4, 1, .5), .5) * ss(.86, .89, Z_) * .55)
            for c_ in range(7):
                cx = .026 + c_ * .012 + (r_ % 2) * .005; cyy = y0 - .002 + c_ * .0022
                d = np.maximum(d, blob(W2, (cx, cyy), (.0034, .0026), .5) * ss(.86, .89, Z_) * .85)
        cd = np.abs(Y_ - HD.lip(Z_, X_)) + (1 - ss(HD.CORNER - .01, HD.CORNER + .01, Z_)) * .1
        lipm = 1 - ss(.002, .009, cd + jit[m] * .004)
        d = np.maximum(d, lipm * .95)
        # dark flews at the corner of the mouth
        d = np.maximum(d, blob(Sm, (.835, 1.098), (.03, .014), .6, -.3) * .9)
        dark[m] = dark[m] * (1 - head[m]) + d * head[m]
        fur[m] = 1 - .75 * (1 - ss(.04, .11, np.hypot(X_, Y_ - 1.15))) * ss(.84, .9, Z_)
        fur[m] *= ss(1.1, 2.0, ed) * ss(.004, .02, cd)

    col = mixc(col, mixc(BROWN, BLACK, ss(.4, 1., dark)), ss(.1, .9, dark) * .95)

    # ---------------- ears, nose, mouth, pads
    m = np.nonzero(head > .02)[0]
    if len(m):
        e = s[m].copy(); e[:, 0] = sx[m]; rel = e - HD.EAR; X_, Y_, Z_ = e[:, 0], e[:, 1], e[:, 2]
        ear = reg['ear'][m]
        back = 1 - ss(-.1, .3, n0[m][:, 2])
        spot = blob(np.c_[X_, Y_], (.205, 1.385), (.026, .024), .5)
        rr = np.linalg.norm(rel[:, :2], axis=1)
        ec = mixc(mixc(BLACK, WHITE, spot), mixc(rgb('#b0a090'), rgb('#e2dcd2'), np.clip(ss(.02, .07, rr) * (.8 + .6 * fine[m]), 0, 1)), 1 - back)
        ec = mixc(ec, BROWN, ss(.13, .155, rr) * (1 - back) * .5)
        col[m] = mixc(col[m], ec, ear)
        nz = np.c_[X_, Y_]
        tri = X_ / (.010 + np.clip(Y_ - 1.138, 0, .04) * 1.0)
        cap = Y_ + X_ * .2
        inside = (1 - ss(.85, 1.05, tri)) * ss(1.136, 1.142, Y_) * (1 - ss(1.176, 1.182, cap)) * ss(.915, .925, Z_)
        rim = (1 - ss(1.0, 1.3, tri)) * ss(1.128, 1.136, Y_) * (1 - ss(1.18, 1.188, cap)) * ss(.91, .922, Z_)
        col[m] = mixc(col[m], BLACK, rim * .9)
        nostril = blob(nz, (.018, 1.156), (.010, .005), .5, .45)
        col[m] = mixc(col[m], mixc(mixc('#b8706a', '#9a5650', fbm(s[m], 200, 2)), '#2a1512', nostril), inside)
        rough[m] = rough[m] * (1 - inside) + .38 * inside; fur[m] *= 1 - rim
    mo = reg['mouth']
    col = mixc(col, mixc('#8a4c4a', '#2a0e0e', ss(.89, .80, sz)), ss(.3, .7, mo)); rough = rough * (1 - mo) + .3 * mo; fur *= 1 - ss(.1, .4, mo)
    pad = (1 - ss(-.75, -.5, n[:, 1])) * (1 - ss(.02, .04, y))
    col = mixc(col, '#2a2220', pad); fur *= 1 - pad
    col = col * (1 + fine[:, None] * .22 + (mid[:, None] - .5) * .16 + jit[:, None] * .10)
    return np.clip(col, 0, 1), rough, fur, white
