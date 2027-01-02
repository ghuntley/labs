"""The scrambler: a flattened nine-armed body sculpted as parametric surfaces, baked to a unique atlas and rigged.
   python tests/blindsight/alien/scrambler.py [texsize]
Faces +Z, arms in the XY plane, origin at the body centre."""
import sys, math, json
import numpy as np
from alib import *

N_ARM, N_J = 9, 10
R0, LEN = 0.20, 1.08          # arm root radius and length
TEX = int(sys.argv[1]) if len(sys.argv) > 1 else 2048

# vertebra boundaries along the arm (fraction of length)
_w = np.linspace(1.35, 0.75, 20); SEG = np.concatenate([[0], np.cumsum(_w) / _w.sum()])
N_SEG = len(_w)
# joints sit on vertebra boundaries
JB = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]
JF = SEG[JB]


def arm_dir(i):
    a = 2 * math.pi * i / N_ARM + math.pi / 2; return np.array([math.cos(a), math.sin(a), 0.0])


def arm_r(f):
    f = np.clip(f, 0, 1)
    return 0.060 * (1 - f) ** 0.85 + 0.0075 + 0.012 * ss(0.12, 0.0, f)


def seg_of(f):
    k = np.clip(np.searchsorted(SEG, f, side='right') - 1, 0, N_SEG - 1)
    return k, (f - SEG[k]) / (SEG[k + 1] - SEG[k])


def arm_shape(i, f, th, fine=False):
    """Cross-section radius multiplier and masks. th=0 faces +Z, th=pi/2 the +side."""
    k, u = seg_of(f)
    c, s = np.cos(th), np.sin(th)
    face = np.abs(c)                       # 1 on front and back
    side = np.abs(s)
    # shingled shield: chevron leading edge, raised distal lip
    uu = u + 0.22 * side ** 1.5 - 0.05
    plate = ss(0.02, 0.16, uu) * ss(1.02, 0.9, uu)
    plate_side = ss(0.98, 0.72, side)      # shields cover front and back, flanks stay softer
    sh = plate * (0.35 + 0.65 * plate_side)
    ramp = 0.80 + 0.30 * ss(0.0, 0.85, uu) * sh + 0.10 * sh
    keel = 0.16 * np.exp(-(s / 0.16) ** 2) * plate
    rib = 0.07 * np.exp(-((np.abs(s) - 0.5) / 0.1) ** 2) * plate
    # pneumatic bladder in each flank
    blad = np.exp(-((u - 0.5) / 0.28) ** 2) * ss(0.6, 0.95, side) * 0.22
    # knuckle where spines root
    kn = np.exp(-((u - 0.62) / 0.16) ** 2) * np.exp(-((np.abs(c) - 0.0) / 0.3) ** 2) * 0.12
    m = ramp + keel + rib + blad + kn
    m = m * (1 - 0.0 * f)
    # the root blends into a smooth collar
    root = ss(0.10, 0.02, f); m = m * (1 - root) + (1.0 + 0.08 * np.cos(th * 6)) * root
    tip = ss(0.93, 1.0, f); m = m * (1 - tip) + 0.9 * tip
    soft = np.clip(1 - sh * 1.3, 0, 1) * (1 - root * 0.5)
    return m, soft, k, uu


def arm_pos(i, f, th):
    d = arm_dir(i); sd = np.array([-d[1], d[0], 0.0]); up = np.array([0, 0, 1.0])
    m, soft, k, uu = arm_shape(i, f, th)
    r = arm_r(f) * m
    r = r * (1 - 0.85 * ss(0.975, 1.0, f))
    along = R0 + f * LEN
    return d * along[..., None] + sd * (np.sin(th) * r * 1.12)[..., None] + up * (np.cos(th) * r * 0.82)[..., None]


# ------------------------------------------------------------------ core
RC = 0.30


def core_outline(phi):
    a = (phi - math.pi / 2) * N_ARM
    lobe = (0.5 + 0.5 * np.cos(a)) ** 1.6
    return 0.235 + 0.075 * lobe


def core_h(x, y, sgn):
    """Half thickness of the core and masks. sgn +1 front, -1 back."""
    r = np.hypot(x, y); phi = np.arctan2(y, x); a = (phi - math.pi / 2) * N_ARM
    R = core_outline(phi); q = r / R
    lobe = 0.5 + 0.5 * np.cos(a)
    # distance across the nearest arm axis
    la = (a + math.pi) % (2 * math.pi) - math.pi; across = la / N_ARM * r
    dome = 0.085 * np.sqrt(np.clip(1 - q ** 2.4, 0, 1)) + 0.0
    dome = dome * (0.85 + 0.25 * lobe)
    # navel: a puckered pit with a raised ring
    pit = 0.05 * np.exp(-(r / 0.030) ** 2)
    ring = 0.018 * np.exp(-((r - 0.052) / 0.014) ** 2)
    pucker = 0.006 * np.cos(phi * 27 + 0.6 * np.sin(r * 90)) * ss(0.11, 0.05, r) * ss(0.01, 0.03, r)
    # paired radial shields over each arm root, overlapping outward
    rr = (r - 0.07) / 0.055 + np.abs(across) * 9
    su = rr % 1.0
    width = 0.030 + 0.10 * r
    on = ss(width, width * 0.7, np.abs(across)) * ss(0.065, 0.085, r)
    shield = on * (0.006 + 0.012 * su) * ss(1.0, 0.92, su)
    groove = 0.008 * np.exp(-(across / 0.006) ** 2) * on
    # interradial bladders
    lb = (a) % (2 * math.pi) - math.pi; ab = lb / N_ARM * r
    blad = np.exp(-((r - 0.165) / 0.045) ** 2 - (ab / 0.026) ** 2)
    # the opening at each arm's base, on the front
    orf = np.exp(-((r - 0.205) / 0.026) ** 2 - (across / 0.010) ** 2) * (1.0 if sgn > 0 else 0.0)
    lip = np.exp(-((np.sqrt(((r - 0.205) / 0.036) ** 2 + (across / 0.019) ** 2) - 1) / 0.3) ** 2) * (1.0 if sgn > 0 else 0.0)
    h = dome - pit + ring + pucker + (shield - groove) * (1 - np.clip(orf * 2, 0, 1)) + 0.030 * blad - 0.035 * orf + 0.010 * lip
    h = h * ss(1.0, 0.93, q) if True else h
    soft = np.clip(0.25 + blad * 0.9 + orf + ss(0.05, 0.02, r) - on * 0.3, 0, 1)
    return h, soft, on, blad, orf


def core_pos(rho, phi, sgn):
    R = core_outline(phi); x = np.cos(phi) * R * rho; y = np.sin(phi) * R * rho
    h = core_h(x, y, sgn)[0]
    return np.stack([x, y, h * sgn], -1)


# ------------------------------------------------------------------ atlas layout (pixels in a 2048 frame, y down)
def arm_rect(i):
    # 9 strips in the lower part: 5 on the left column band and 4 ... use one band of 9 horizontal strips
    col, row = i % 2, i // 2
    return (col * 1024 + 6, 700 + row * 268 + 6, 1012, 256)


CORE_RECT = {1: (8, 8, 680), -1: (700, 8, 680)}
SPINE_RECT = (1396, 8, 640, 680)


def arm_uv(i, f, th):
    x, y, w, h = arm_rect(i)
    fu = f ** 0.8 if True else f
    return np.stack([(x + fu * w) / 2048, 1 - (y + (th / (2 * math.pi)) * h) / 2048], -1)


def core_uv(x, y, sgn):
    X, Y, S = CORE_RECT[sgn]; e = 0.33
    return np.stack([(X + (x * sgn / e * 0.5 + 0.5) * S) / 2048, 1 - (Y + (0.5 - y / e * 0.5) * S) / 2048], -1)


# ------------------------------------------------------------------ baking
BONE_C, DARK_C, FLESH_C, EDGE_C = '#8d8272', '#2a2523', '#4a2c2a', '#b8ad98'


def skin(P, soft, cav, edge, segid, f, extra_dark=0.0):
    """Colour and response of the cuticle at points P."""
    n1 = noise(P, 5, 4, 11); n2 = noise(P, 22, 4, 12); n3 = noise(P, 90, 3, 13)
    c1 = cells(P, 260, 5)          # pinhole eyes
    c2 = cells(P, 70, 6)           # ossicle granules
    eye = ss(0.30, 0.12, c1[..., 0]) * (c1[..., 2] > 0.35)
    gran = ss(0.75, 0.2, c2[..., 0])
    # mottling and banding
    band = 0.5 + 0.5 * np.sin(f * 38 + n1 * 5)
    mott = ss(-0.25, 0.3, n1 + 0.5 * n2)
    base = mix(BONE_C, '#5d5148', mott * 0.8)
    base = mix(base, '#6e4a3c', ss(0.55, 0.95, band) * 0.55)
    base = base * (0.85 + 0.3 * segid)[..., None]
    base = mix(base, EDGE_C, np.clip(edge, 0, 1) * 0.7)
    # magnetite: dark metallic veining
    vein = ss(0.05, 0.0, np.abs(noise(P, 14, 3, 21))) * ss(-0.1, 0.2, n2)
    fleck = ss(0.25, 0.1, cells(P, 140, 9)[..., 0]) * ss(0.0, 0.3, n1)
    mag = np.clip(vein * 0.8 + fleck, 0, 1)
    base = mix(base, DARK_C, mag * 0.85)
    base = mix(base, '#1c1817', eye * 0.75)
    flesh = mix(FLESH_C, '#2b1a1c', ss(-0.3, 0.3, n2)) * (0.8 + 0.4 * gran)[..., None]
    col = mix(base, flesh, soft)
    col = col * (1 - extra_dark)[..., None] if np.ndim(extra_dark) else col
    col = col * (0.45 + 0.55 * cav)[..., None]
    rough = 0.42 + 0.18 * n2 + 0.1 * gran - 0.12 * edge - 0.2 * mag
    rough = rough * (1 - soft) + (0.30 + 0.1 * n3) * soft
    rough = rough * (1 - eye) + 0.12 * eye
    micro = (gran * 0.0009 * (1 - soft * 0.5) - eye * 0.0007 + n3 * 0.0006 + n2 * 0.0015 - vein * 0.0006)
    chroma = np.clip((1 - soft * 0.6) * (1 - mag * 0.7) * (0.55 + 0.45 * ss(-0.3, 0.3, n2)) + eye * 0.3, 0, 1)
    return col, np.clip(rough, 0.08, 0.95), micro, chroma, mag


def normals_from(P, H, wrap_v=False):
    """Tangent normals from a position grid P[rows, cols, 3] displaced by H along its normal. u right, v up."""
    if wrap_v:
        dPv = (np.roll(P, -1, 0) - np.roll(P, 1, 0)) / 2; dHv = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / 2
    else: dPv = np.gradient(P, axis=0); dHv = np.gradient(H, axis=0)
    dPu = np.gradient(P, axis=1); dHu = np.gradient(H, axis=1)
    lu = np.maximum(np.linalg.norm(dPu, axis=-1), 2e-4); lv = np.maximum(np.linalg.norm(dPv, axis=-1), 2e-4)
    return norm(np.stack([-dHu / lu, dHv / lv, np.ones_like(H)], -1)), lu, lv


def bake():
    S = TEX; k = S / 2048
    A = np.zeros((S, S, 3)); Nm = np.zeros((S, S, 3)); Nm[...] = (0.5, 0.5, 0.5); M = np.zeros((S, S, 3)); M[...] = (1, 0.5, 0)
    filled = np.zeros((S, S), bool)
    rng = np.random.default_rng(3)
    segvar = rng.random((N_ARM, N_SEG))

    def put(x0, y0, col, n, rough, ao, chroma, mag, mask=None):
        h, w = rough.shape; sl = (slice(y0, y0 + h), slice(x0, x0 + w))
        nn = np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, rough], -1); mm = np.stack([ao, chroma, mag], -1)
        if mask is None: A[sl] = col; Nm[sl] = nn; M[sl] = mm; filled[sl] = True
        else: A[sl][mask] = col[mask]; Nm[sl][mask] = n_ = nn[mask]; M[sl][mask] = mm[mask]; filled[sl] |= mask

    for i in range(N_ARM):
        x, y, w, h = [int(round(v * k)) for v in arm_rect(i)]
        fu, tv = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
        f = fu ** 1.25; th = tv * 2 * math.pi
        m, soft, sk, uu = arm_shape(i, f, th)
        P = arm_pos(i, f, th); r = arm_r(f)
        H = (m - 1) * r
        sc = max(k, 0.5)
        Hb = ndimage.gaussian_filter(H, 6 * sc * 2, mode=('wrap', 'nearest'))
        Hb2 = ndimage.gaussian_filter(H, 20 * sc, mode=('wrap', 'nearest'))
        rel = (H - Hb) / (r * 0.25 + 0.002); rel2 = (H - Hb2) / (r * 0.3 + 0.002)
        cav = np.clip(1 + np.minimum(rel, 0) * 1.2 + np.minimum(rel2, 0) * 0.8, 0.15, 1) * (0.55 + 0.45 * ss(0.0, 0.12, f))
        edge = np.clip(rel * 1.5, 0, 1)
        col, rough, micro, chroma, mag = skin(P, soft, cav, edge, segvar[i][sk], f + i * 0.37)
        # growth striations across each shield, wrinkles in the membrane
        stri = np.sin(uu * 40 + noise(P, 30, 2, 4) * 4) * 0.00035 * (1 - soft)
        wr = np.sin(f * 900 + noise(P, 40, 2, 8) * 6) * 0.0006 * soft
        # keep only the finer half of the form in the normal map; the mesh carries the rest
        Hf = (H - ndimage.gaussian_filter(H, 5 * sc * 2, mode=('wrap', 'nearest'))) * 1.3 + micro * (0.4 + 0.6 * (1 - f)) + stri + wr
        n, _, _ = normals_from(P, Hf, True)
        # tips darken to horn
        col = mix(col, '#3a302a', ss(0.75, 1.0, f) * 0.6)
        put(x, y, col, n, rough, cav, chroma, mag)

    for sgn in (1, -1):
        X, Y, Sz = [int(round(v * k)) for v in CORE_RECT[sgn]]; e = 0.33
        g = ((np.arange(Sz) + 0.5) / Sz - 0.5) * 2 * e
        cx, cy = np.meshgrid(g * sgn, -g)
        h, soft, on, blad, orf = core_h(cx, cy, sgn)
        r = np.hypot(cx, cy); q = r / core_outline(np.arctan2(cy, cx))
        P = np.stack([cx, cy, h * sgn], -1)
        Hb = ndimage.gaussian_filter(h, 10 * k * 1.5); rel = (h - Hb) / 0.006
        cav = np.clip(1 + np.minimum(rel, 0) * 0.6, 0.2, 1) * (0.35 + 0.65 * ss(0.015, 0.05, r)) * (1 - 0.8 * orf)
        col, rough, micro, chroma, mag = skin(P, soft, cav, np.clip(rel, 0, 1), np.full_like(h, 0.5), r * 1.2)
        phi = np.arctan2(cy, cx)
        wr = np.sin(r * 700 + noise(P, 30, 2, 8) * 5) * 0.0007 * blad
        stri = np.sin(r * 900 + noise(P, 25, 2, 3) * 3) * 0.0003 * on
        Hf = (h - ndimage.gaussian_filter(h, 6 * k * 1.5)) * 1.2 + micro + wr + stri
        n, _, _ = normals_from(P, Hf)
        put(X, Y, col, n, rough, cav, chroma, mag, q < 1.03)

    # spines and claws: four variants side by side, v along the spine
    x, y, w, h = [int(round(v * k)) for v in SPINE_RECT]
    su, sv = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    var = np.floor(su * 4); lu = (su * 4) % 1
    P = np.stack([np.cos(lu * 6.283) * 0.01 + var, np.sin(lu * 6.283) * 0.01, sv * 0.12], -1)
    ridge = 0.5 + 0.5 * np.cos(lu * 6.283 * 7)
    n2 = noise(P, 60, 3, 31)
    col = mix('#4a3f38', '#a89c86', ss(0.0, 0.5, sv + n2 * 0.3)); col = mix(col, '#2a2220', ss(0.7, 1.0, sv + n2 * 0.2))
    col = col * (0.8 + 0.3 * ridge)[..., None] * (0.85 + 0.1 * var)[..., None]
    Hs = ridge * 0.0006 + n2 * 0.0005
    n = nmap(Hs, 900, False)
    put(x, y, col, n, 0.38 - 0.15 * sv + 0.1 * n2, 0.5 + 0.5 * ss(0, 0.3, sv), np.full_like(sv, 0.25), np.zeros_like(sv))

    A, Nm, M = dilate(A, filled), dilate(Nm, filled), dilate(M, filled)
    save_img(A, 'alien/scr_a.webp', q=86)
    save_img(Nm, 'alien/scr_n.webp', q=88)
    save_img(M, 'alien/scr_m.webp', q=85, size=min(1024, S))
    save_img(A, f'{W}/scr_a.jpg', size=1024); save_img(Nm, f'{W}/scr_n.jpg', size=1024)


# ------------------------------------------------------------------ mesh
def joints():
    J = [np.zeros(3)]; par = [-1]
    for i in range(N_ARM):
        d = arm_dir(i)
        for j in range(N_J):
            J.append(d * (R0 + JF[j] * LEN)); par.append(0 if j == 0 else len(J) - 2)
    return np.array(J), par


def arm_weights(i, f):
    """Rigid over each vertebra pair, blended across joints."""
    f = np.asarray(f); n = f.size; f = f.ravel()
    j = np.clip(np.searchsorted(JF, f, side='right') - 1, 0, N_J - 1)
    u = (f - JF[j]) / (JF[j + 1] - JF[j])
    b = 1 + i * N_J + j
    prev = np.where(j == 0, 0, b - 1); nxt = np.where(j == N_J - 1, b, b + 1)
    wp = 0.5 * ss(0.3, 0.0, u); wn = 0.5 * ss(0.7, 1.0, u) * (j < N_J - 1)
    other = np.where(wp > 0, prev, nxt); wo = np.where(wp > 0, wp, wn)
    idx = np.stack([b, other, np.zeros(n, int), np.zeros(n, int)], 1)
    w = np.stack([1 - wo, wo, np.zeros(n), np.zeros(n)], 1)
    return idx, w


def body_attr(v, soft, plump):
    r = np.hypot(v[:, 0], v[:, 1]); a = (np.arctan2(v[:, 1], v[:, 0]) / (2 * math.pi)) % 1
    return np.stack([np.clip(r / 1.3, 0, 1), a, np.clip(soft, 0, 1), np.clip(plump, 0, 1)], 1)


def build(lod):
    K = Kit(); rng = np.random.default_rng(7)
    per, around, cr, ca = [(6, 14, 26, 108), (3, 8, 12, 54), (1, 5, 6, 27)][lod]

    def add(v, t, uv, idx, w, attr, n=None):
        K.add(v, t, n=n, uv=uv, joints=idx.astype(float), weights=w, mask=attr)

    # core
    for sgn in (1, -1):
        rho = np.linspace(0.0, 1.0, cr + 1) ** 0.9; rho[0] = 0.004
        phi = np.linspace(0, 2 * math.pi, ca + 1)
        Rr, Pp = np.meshgrid(rho, phi, indexing='ij')
        P = core_pos(Rr, Pp, sgn); v, t, _ = grid(P)
        t = outward(v, t, (0, 0, -sgn))
        h, soft, on, blad, orf = core_h(v[:, 0], v[:, 1], sgn)
        n = len(v); idx = np.zeros((n, 4), int); w = np.zeros((n, 4)); w[:, 0] = 1
        # the lobes follow their arms a little
        a = ((np.arctan2(v[:, 1], v[:, 0]) - math.pi / 2) / (2 * math.pi) * N_ARM); ai = np.round(a).astype(int) % N_ARM
        wa = 0.45 * ss(0.7, 1.0, Rr.ravel()) * (0.5 + 0.5 * np.cos(a * 2 * math.pi))
        idx[:, 1] = 1 + ai * N_J; w[:, 0] = 1 - wa; w[:, 1] = wa
        add(v, t, core_uv(v[:, 0], v[:, 1], sgn), idx, w, body_attr(v, soft, 0.5 + 0.5 * blad))

    for i in range(N_ARM):
        d = arm_dir(i); sd = np.array([-d[1], d[0], 0.0]); up = np.array([0, 0, 1.0])
        # sample each vertebra so that its lip survives
        prof = {6: [0.0, 0.12, 0.3, 0.55, 0.78, 0.9], 3: [0.0, 0.4, 0.8], 1: [0.5]}[per]
        f = np.concatenate([SEG[k] + np.array(prof) * (SEG[k + 1] - SEG[k]) for k in range(N_SEG)] + [[0.985, 1.0]])
        f = np.unique(np.clip(f, 0, 1))
        th = np.linspace(0, 2 * math.pi, around + 1)
        F, T = np.meshgrid(f, th, indexing='ij')
        P = arm_pos(i, F, T); v, t, _ = grid(P)
        t = outward(v, t, d * (R0 + F.ravel()[:, None] * LEN))
        m, soft, _, _ = arm_shape(i, F.ravel(), T.ravel())
        idx, w = arm_weights(i, F.ravel())
        add(v, t, arm_uv(i, F.ravel(), T.ravel()), idx, w, body_attr(v, soft, (1 - F.ravel()) ** 1.5 * (0.5 + 0.5 * soft)))

        def spine(base, dirn, L, r0, bend, ff, sides=5, rings=4):
            dirn = norm(dirn); s = np.linspace(0, 1, rings)
            path = base + dirn * (s[:, None] * L) + bend * (s[:, None] ** 2 * L)
            rad = r0 * (1 - s) ** 0.8 + 0.0004
            v, t, uv = tube(path, rad, sides, up=up if abs(dirn[2]) < 0.9 else d)
            x, y, ww, hh = SPINE_RECT; var = rng.integers(4)
            tuv = np.stack([(x + (var + 0.1 + 0.8 * uv[:, 0]) / 4 * ww) / 2048, 1 - (y + (0.03 + 0.94 * uv[:, 1]) * hh) / 2048], -1)
            j = min(np.searchsorted(JF, ff, side='right') - 1, N_J - 1)
            idx = np.zeros((len(v), 4), int); idx[:, 0] = 1 + i * N_J + j; w = np.zeros((len(v), 4)); w[:, 0] = 1
            add(v, t, tuv, idx, w, body_attr(v, np.zeros(len(v)), np.zeros(len(v))))

        for k in range(1, N_SEG - 1):
            ff = SEG[k] + 0.62 * (SEG[k + 1] - SEG[k]); r = arm_r(ff); c = d * (R0 + ff * LEN)
            L = (0.085 * (1 - ff) ** 0.7 + 0.018) * (1.25 if k % 3 == 0 else 1.0)
            if lod == 2 and k % 2: continue
            sides, rings = [(5, 4), (4, 3), (3, 2)][lod]
            for sg in (-1, 1):
                jit = rng.uniform(0.85, 1.15)
                spine(c + sd * sg * r * 0.8, sd * sg + d * 0.45 + up * 0.18, L * jit, r * 0.26 + 0.002, d * 0.35, ff, sides, rings)
                if lod == 0 and k < 15:
                    spine(c + sd * sg * r * 0.75 - up * r * 0.3, sd * sg + d * 0.6 - up * 0.55, L * 0.6 * jit, r * 0.18 + 0.0015, d * 0.3, ff, 4, 3)
            if lod < 2 and k % 2 == 0 and k < 16:
                for sg in ((1, -1) if lod == 0 else (1,)):
                    spine(c + up * sg * r * 0.7, up * sg + d * 0.7, L * 0.55, r * 0.24 + 0.002, d * 0.3, ff, sides, rings)
        # three hooked digits at the tip
        tipc = d * (R0 + 0.975 * LEN)
        for q in range(3 if lod < 2 else 1):
            a = q * 2.094 + 0.5; o = sd * math.cos(a) + up * math.sin(a)
            spine(tipc, d + o * 0.45, 0.07, 0.006, -o * 0.4, 0.99, 5 if lod == 0 else 3, 5 if lod == 0 else 3)

    v, t, A = K.arrays()
    tan = tangents(v, A['nrm'], A['uv'], t)
    wq = A['weights']
    m = Mesh(v, t, 'skin', nrm=A['nrm'], uv=A['uv'], tan=tan, joints=A['joints'].astype(np.uint8), weights=wq, mask=A['mask'])
    print('lod', lod, len(v), 'verts', len(t), 'tris')
    return m


def main():
    if 'nobake' not in sys.argv: bake()
    J, par = joints()
    pk = Pack(kind='scrambler', arms=N_ARM, perArm=N_J, parents=par, r0=R0, len=LEN, jf=[float(x) for x in JF])
    pk.add('joints', J, 'f4')
    pk.meta['meshes'] = {f'lod{l}': bsgeo.encode(pk, build(l), f'l{l}') for l in range(3)}
    pk.save('alien/scrambler.bin')


if __name__ == '__main__':
    main()
