"""Grooms grown for single characters (see strands.py).
    python grooms.py [name ...] [atlas]
Writes groom/<name>.bin, groom/<name>.hi.bin and the roots that portrait.py paints into that person's skin."""
import os, sys, pickle
import numpy as np
from scipy.spatial import cKDTree
from geo import *
import gnm, faces
from strands import *
from beard import lip_dist, tache_line, jaw_y


def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def az(P): return np.arctan2(np.abs(P[..., 0]), P[..., 2] - 0.02)
def one(x): return np.ones_like(x)
def col(v): return np.asarray(v)[:, None]
def hairline(**k):
    from hairstyles import hairline as h
    return h(**k)


def outward(S, c=(0, 0.30, 0.015)):
    """Away from the skull, and from the neck below it."""
    q = S - np.array(c); q[..., 1] = np.maximum(q[..., 1], 0)
    return norm(q)


def lods(i, n, keep1=0.45, keep2=0.18):
    r = (i * 0.618034) % 1
    return 1 | (2 if r < keep1 else 0) | (4 if r < keep2 else 0)


def cut_at(S, y):
    """Arc length at which each strand first falls below height y."""
    A = arclen(S); out = A[:, -1].copy()
    for i in range(len(S)):
        k = np.where(S[i, :, 1] < y[i])[0]
        if len(k) and k[0] > 0:
            j = k[0]; f = (S[i, j - 1, 1] - y[i]) / max(S[i, j - 1, 1] - S[i, j, 1], 1e-6)
            out[i] = A[i, j - 1] + f * (A[i, j] - A[i, j - 1])
    return out


# ------------------------------------------------------------------ long hair
def long_hair(hd, seed=3, n=1000, part=0.008, sweep=0.55, vol=0.014, hem=(0.17, 0.15), wave=0.010, wavelen=0.10, layer=0.05, line=None,
              width=0.028, clumpk=0.65, nclump=60, open_=1.05, flick=0.012, mess=1.0, K=16, fly=70, lift=0.006, sun=0.6, tiles=None,
              fall=0.0, flare=0.01, tuck=0.0, crown=-0.03, loose=0.0, fclump=0.8, under=0.45, bulge=0.0, back=0.5, tousle=0.0, cover_ears=True, puff=0.0, wander=1.0, frame=0.0, ragged=0.0, rake=0.0, locks=()):
    """Shoulder-length hair parted near the middle. Each strand runs over the skull to a bearing of its own and falls from there."""
    rng = np.random.default_rng(seed)
    F = hd.field(ears=True, smooth_=1.5)
    line = line or hairline(soft=0.7, recede=0.004, ear=-0.012, burn=-0.012)
    e = line(hd.Q)
    w = ss(-0.002, 0.006, e)
    idx = hd.roots(w, n, rng, even=0.6)
    # a denser row along the parting and the front hairline
    px = lambda Q: part + (0.006 * np.sin(Q[:, 2] * 70) * mess + 0.004 * np.sin(Q[:, 2] * 23 + 1)) * wander - (wander - 1) * 0.15 * np.maximum(Q[:, 2], 0)
    near = (np.abs(hd.Q[:, 0] - px(hd.Q)) < 0.015) & (hd.Q[:, 2] > crown) | (e < 0.02) & (hd.Q[:, 2] > 0.03)
    idx = np.concatenate([idx, hd.roots(w * near, n // 5, rng)])
    P, N, Q = hd.P[idx], hd.PN[idx], hd.Q[idx]; n = len(P)
    C0 = np.array([0, 0.30, 0.015])
    # strands cross the parting here and there, which keeps it from opening into a trench
    sg = np.where(Q[:, 0] + rng.normal(0, 0.014 * mess * wander, n) > px(Q), 1.0, -1.0)
    a0 = np.arctan2(np.maximum((Q[:, 0] - part) * sg, 0.004), Q[:, 2] - C0[2])
    el = np.arcsin(np.clip(norm(Q - C0)[:, 1], -1, 1))
    # where each strand ends up: the front is swept back, the rest falls where it grows
    a1 = open_ + (np.pi - open_) * np.clip(a0 / np.pi, 0, 1) ** (1 - 0.5 * sweep)
    a1 = lerp(np.maximum(a0, open_), a1, ss(0.2, 0.9, el) * 0.7 + 0.3)
    a1 = np.clip(a1 + rng.normal(0, 0.06, n), open_ * 0.95, np.pi + 0.25)
    # some locks from the front fall forward beside the face
    fwdl = (rng.random(n) < loose) & (a0 < 1.4) & (el < 1.1)
    if frame: fwdl &= ((Q[:, 0] - px(Q)) * sg > 0.005) & (a0 > 0.25)
    a1 = np.where(fwdl, open_ - rng.uniform(-0.25, 0.15, n) - frame * rng.uniform(0.3, 1.0, n), a1)
    # the heavier side of an off-centre part lets more locks fall forward
    if frame:
        fwdl &= (sg * part < 0) | (rng.random(n) < 0.6)
        a1 = np.where(fwdl, np.maximum(a1, 0.92), np.maximum(a1, open_ * 0.95))
    # higher roots lie on top
    depth = ss(0.24, 0.405, Q[:, 1]) * 0.6 + 0.4 * rng.random(n)
    depth = np.argsort(np.argsort(depth)) / n
    # groups of neighbours
    key = np.c_[sg * 1.0, a1 * 0.1, depth * 0.05]
    key = np.c_[key, fwdl * 5.0]
    cen = rng.choice(n, nclump, replace=False)
    if fwdl.any(): cen = np.concatenate([cen[~fwdl[cen]], rng.choice(np.where(fwdl)[0], min(8, fwdl.sum()), replace=False)]); nclump = len(cen)
    _, gi = cKDTree(key[cen]).query(key)
    g = rng.normal(0, 1, (nclump, 8)); gu = rng.random((nclump, 6))

    # 1. over the skull
    M = 14; u = np.linspace(0, 1, M)
    d0 = norm(P - C0)
    eq = 0.0 - 0.25 * ss(1.6, 3.0, a1)  # elevation at which hair leaves the skull
    eq = np.minimum(eq, np.arcsin(d0[:, 1]) - 0.05)
    A_ = sg * a1
    d1 = V3(np.sin(A_) * np.cos(eq), np.sin(eq), np.cos(A_) * np.cos(eq))
    # bend the way back over the top first
    mid = norm(d0 + d1 + V3(sg * 0.1, 0.25 + 8 * puff * one(a1), -back * sweep * ss(1.5, 0.2, a0) * ~fwdl) + g[gi, 3:6] * (0.12 + 4 * puff) * mess)
    uu = u[None, :, None]
    D = norm((1 - uu) ** 2 * d0[:, None] + 2 * uu * (1 - uu) * mid[:, None] + uu ** 2 * d1[:, None])
    if rake:
        # raked back off the forehead first, and only then turned aside, so that no band lies across the brow
        fr = (ss(1.5, 0.3, a0) * ~fwdl * rake)[:, None]
        m1 = d0 + V3(sg * 0.12, 0.5 * one(a1), -0.75 * one(a1)) * fr + g[gi, 3:6] * 0.06 * mess
        m2 = mid + V3(0 * a1, 0.15 * one(a1), -0.3 * one(a1)) * fr
        m1 = lerp((d0 + 2 * mid) / 3, m1, np.minimum(fr, 1)); m2 = lerp((d1 + 2 * mid) / 3, m2, np.minimum(fr, 1))
        D = norm((1 - uu) ** 3 * d0[:, None] + 3 * uu * (1 - uu) ** 2 * m1[:, None] + 3 * uu ** 2 * (1 - uu) * m2[:, None] + uu ** 3 * d1[:, None])
    # radius of the skull along each direction
    r = np.full(D.shape[:2], 0.16)
    for _ in range(12):
        dd, _n = F((C0 + D * r[..., None]).reshape(-1, 3)); r -= dd.reshape(r.shape) * 0.9
    r0 = np.linalg.norm(P - C0, axis=1)
    thick = 0.003 + vol * (0.2 + 0.8 * depth)
    # volume over the crown, uneven from lock to lock
    high = ss(0.5, 1.2, el)
    crownv = puff * (0.35 + 0.65 * high) * (0.3 + 0.7 * depth) * (0.4 + 1.2 * gu[gi, 2])
    rise = ss(0.0, 0.18, u)[None]
    front = ss(1.2, 0.0, a0)[:, None]
    off = thick[:, None] * rise + lift * (0.3 + 0.7 * front) * np.sin(np.pi * np.minimum(u * 1.3, 1) ** 0.8)[None] * (0.4 + 0.6 * depth[:, None]) * (0.7 + 0.6 * gu[gi, 1])[:, None]
    off = off + crownv[:, None] * (ss(0.0, 0.25, u) * (1 - 0.6 * ss(0.5, 1.0, u)))[None]
    S1 = C0 + D * (r + off)[..., None]
    S1 = S1 + ((P - S1[:, 0])[:, None]) * (1 - ss(0, 0.4, u))[None, :, None]

    # 2. the fall
    y0 = S1[:, -1, 1]
    y_end = lerp(hem[0], hem[1], ss(1.0, 2.8, a1)) + 0.012 * mess * g[gi, 0] + rng.normal(0, 0.005, n)
    y_end += layer * depth * (gu[gi, 0] < 0.45) * (0.4 + gu[gi, 1])
    if ragged: y_end += ragged * (gu[gi, 3] - 0.3) + rng.normal(0, ragged * 0.3, n)
    if frame: y_end = np.where(fwdl, y_end + 0.03 * gu[gi, 0] + 0.01, y_end)
    M2 = 22; v = np.linspace(0, 1, M2)[1:]
    S2 = np.zeros((n, M2 - 1, 3)); p = S1[:, -1].copy(); d = norm(S1[:, -1] - S1[:, -3])
    step = (y0 - y_end) / (M2 - 1) * 1.08
    rad0 = np.hypot(p[:, 0], p[:, 2] - C0[2])
    if cover_ears:
        ear = np.abs(hd.V[hd.ears][:, 0]).max()
        over_ear = ss(0.8, 1.15, a1) * ss(2.5, 2.0, a1)
        rad0 = np.maximum(rad0, lerp(rad0, ear + 0.010 + thick * 0.6, over_ear))
    drift = (0.10 * g[gi, 1] * mess)
    for j, t in enumerate(v):
        ang = A_ + drift * t
        out = V3(np.sin(ang), 0 * ang, np.cos(ang))
        # hang from the widest point, drawing in a little toward the neck
        want_r = rad0 - fall * t + flare * t ** 2 + thick * 0.3 + bulge * np.sin(np.pi * min(t * 1.1, 1)) * (0.4 + 0.6 * depth) * (0.5 + gu[gi, 4])
        tgt = C0 + out * want_r[:, None]; tgt[:, 1] = p[:, 1] - step
        want = norm(tgt - p)
        d = norm(lerp(d, want, 0.35))
        q = p + d * step[:, None]
        q = F.push(q, 0.004 + thick * np.where(fwdl & (frame > 0), 0.4, 0.8))
        d = norm(q - p); p = q; S2[:, j] = p
    S = relax(np.concatenate([S1, S2], 1), 4)
    if rake:
        # keep the forehead clear: hair over it stays above the hairline
        brow = ss(0.075, 0.045, np.abs(S[..., 0])) * ss(0.04, 0.08, S[..., 2]) * (~fwdl)[:, None]
        low = 0.362 - 0.02 * ss(0.03, 0.07, np.abs(S[..., 0]))
        S[..., 1] += np.maximum(low - S[..., 1], 0) * brow * (np.arange(S.shape[1]) > 1)[None]
    if frame:
        # nothing crosses in front of the eyes
        face = (S[..., 2] > 0.06) & (S[..., 1] < 0.345)
        lim = 0.072 * ss(0.35, 0.31, S[..., 1]) * ss(0.05, 0.08, S[..., 2])
        S[..., 0] = np.where(face, sg[:, None] * np.maximum(S[..., 0] * sg[:, None], lim), S[..., 0])
        S = relax(S, 3)
    S[:, 0] = P
    S = resample(S, 28)
    t = np.linspace(0, 1, 28)
    # clumping
    C = S[cen][gi]; O = outward(S); dlt = C - S; dr = (dlt * O).sum(-1, keepdims=True) * O
    wgt = (clumpk * ss(0.25, 0.95, t))[None, :, None] * rng.uniform(0.7, 1.2, (n, 1, 1))
    S = S + (dlt - dr * 0.7) * np.clip(wgt, 0, 0.95)
    O = outward(S)
    ph = gu[gi, 2] * 6.28 + rng.normal(0, 0.3, n)
    S = waves(S, O, wave * (0.5 + 0.9 * gu[gi, 3]) * (0.6 + 0.6 * depth), wavelen * (0.8 + 0.4 * gu[gi, 4]), ph, 0.7, 0.3)
    S = S + O * ((flick * (0.2 + g[gi, 2]))[:, None] * ss(0.7, 1.0, t)[None] ** 2)[..., None]
    if puff:
        # locks that arch off the crown
        arch = np.sin(np.pi * np.clip((t - 0.03 - 0.15 * gu[gi, 1][:, None]) / (0.3 + 0.2 * gu[gi, 4][:, None]), 0, 1))
        S = S + O * (arch * (puff * 0.7 * np.maximum(g[gi, 5], -0.3) * depth * high)[:, None])[..., None]
    if tousle:
        # locks that cross over their neighbours
        _, sd, _o = frames(S, O)
        S = S + sd * ((tousle * g[gi, 6])[:, None] * np.sin(np.pi * np.clip((t - 0.1) * 1.1, 0, 1))[None])[..., None]
        S = S + O * ((tousle * 0.25 * np.minimum(np.abs(g[gi, 7]), 1.5))[:, None] * np.sin(np.pi * np.clip((t - 0.05) * 1.6, 0, 1))[None])[..., None]
    S = F.push(S, (0.002 + 0.6 * thick)[:, None] * ss(0, 0.15, t)[None])
    S = resample(relax(S, 1, 0.4), K)
    t = np.linspace(0, 1, K)

    cards = Cards(); O = outward(S); edge = line(Q) + (Q[:, 2] < 0.0)
    _, FN = F(S.reshape(-1, 3)); FN = FN.reshape(S.shape)
    NN = norm(lerp(O, FN, 0.35))
    tiles = tiles or dict(base=('base0', 'base1'), mid=('lock0', 'lock1', 'lock2'), top=('thin0', 'thin1', 'lock2'), wisp=('wisp',))
    for i in range(n):
        dp = depth[i]
        kind = 'base' if dp < 0.3 else 'mid' if dp < 0.75 else 'top'
        wd = width * {'base': 1.5, 'mid': 1.05, 'top': 0.85}[kind] * rng.uniform(0.8, 1.25)
        prof = (0.7 + 0.3 * ss(0, 0.3, t)) * (1 - 0.3 * ss(0.6, 1, t))
        tint = np.clip(sun * (0.2 + 1.1 * gu[gi[i], 5]) * (0.3 + 0.7 * dp) * (0.5 + 0.5 * t), 0, 1)
        tw = 0.0 if kind == 'base' else rng.normal(0, 0.3) + 0.35 * mess * np.sin(t * 6 + ph[i]) * ss(0.2, 0.6, t)
        cards.add(S[i], wd * prof, NN[i], str(rng.choice(tiles[kind])), NN[i], tw, 3 if kind == 'mid' else 2, 0.12 if kind == 'mid' else 0,
                  tint, 0.7 + 0.3 * ss(0.0, 0.1, t), rng.random(), lods(i, n, 0.4 if kind != 'top' else 0.15, 0.3 if kind == 'base' else 0.08 if kind == 'mid' else 0) & (0 if kind == 'top' and i % 2 else 7),
                  dp, -1, (0, 1), rng.random() < 0.5, cover={'base': 0.8, 'mid': 0.6, 'top': 0.35}[kind],
                  fib=({'base': 0.6, 'mid': 1.2, 'top': 1.0}[kind], {'base': 0.7, 'mid': 0.9, 'top': 1.0}[kind], fclump * rng.uniform(0.8, 1.1), {'base': 0.3, 'mid': 0.5, 'top': 0.8}[kind]),
                  under=(kind == 'base' or (kind == 'mid' and dp < under) or (abs(Q[i, 0] - part) < 0.02 and dp < 0.8)) and edge[i] > 0.012)
    for (lx, lz, path, wd, cnt) in locks:
        # single locks that have come loose and hang beside the face
        from scipy.interpolate import splprep, splev
        k0 = np.argmin(((hd.Q[:, 0] - lx) ** 2 + (hd.Q[:, 2] - lz) ** 2) + 9 * (hd.Q[:, 1] < 0.33))
        pts = np.array([hd.P[k0]] + [list(p) for p in path], float)
        tck, _ = splprep(pts.T, s=0, k=3); C1 = np.array(splev(np.linspace(0, 1, 40), tck)).T
        C1 = resample(C1[None], K)[0]
        O1 = outward(C1[None]); _, sd, o1 = frames(C1[None], O1)
        for j in range(cnt):
            ox, oy = rng.normal(0, 0.5, 2)
            spread = wd * (1.3 - 0.9 * ss(0.1, 0.9, t))
            s = C1 + sd[0] * (ox * spread)[:, None] + o1[0] * (oy * spread * 0.5)[:, None]
            s = s + rng.normal(0, 0.0015, 3) * t[:, None]
            end = rng.uniform(0.8, 1.0); s = resample(s[None], K, [arclen(s[None])[0, -1] * end])[0]
            r0 = np.argmin(((hd.P - s[0]) ** 2).sum(1) + 9 * (line(hd.Q) < 0.003))
            s = s + (hd.P[r0] - s[0]) * (1 - ss(0, 0.3, t))[:, None]
            s[1:] = F.push(s[1:], 0.003)
            cards.add(s, width * 0.5 * (1 - 0.4 * t), o1[0], 'thin1', o1[0], rng.normal(0, 0.3), 2, 0, sun * 0.6, 0.9, rng.random(), 1 if j % 2 == 0 else 0, 1.05, -1, (0, 1), rng.random() < 0.5,
                      cover=0.4, fib=(1.3, 0.8, 0.8, 0.6))
    top = np.where(depth > 0.6)[0]
    # a few strands laid across the parting
    cross = np.where((np.abs(Q[:, 0] - part) < 0.02) & (Q[:, 2] > crown) & ~fwdl)[0]
    for j in rng.choice(cross, min(len(cross), 40), replace=False):
        s = S[j].copy(); s[:, 0] -= sg[j] * 0.012 * (1 - ss(0.0, 0.3, t)); s[:, 1] += 0.004 * np.sin(np.pi * np.clip(t * 3, 0, 1))
        cards.add(s, width * 0.8, NN[j], 'lock2', NN[j], 0, 2, 0, sun * 0.5, 1.0, rng.random(), 1, 0.7, cover=0.4, fib=(1.0, 1.0, fclump * 0.6, 0.5), under=edge[j] > 0.012)
    for j in rng.choice(top, fly, replace=False):
        s = S[j].copy(); o = O[j]; T1, sd, _ = frames(s[None], o[None])
        off = rng.uniform(0.002, 0.008)
        s = s + o * (off * np.sin(np.pi * np.clip(t * rng.uniform(0.6, 1.1), 0, 1)))[:, None] + sd[0] * (rng.normal(0, 0.02) * t ** 1.5)[:, None]
        cards.add(s, 0.02 * rng.uniform(0.7, 1.3), o, str(rng.choice(tiles['wisp'])), NN[j], rng.normal(0, 0.8), 2, 0, sun, 0.8, rng.random(), 1, 1.1, -1, (0.2, 1), cover=0.1, fib=(0.2, 1.0, 0.3, 0.8, 0.6))
    cards.bake_ao(F, 0.006, 0.07, floor=0.22, bend=0.5)
    return cards, S, F, line


def swing(S, y0=0.28, **kw):
    from hairstyles import swing as sw
    return sw(S.reshape(-1, 3), y0=y0, **kw)


# ------------------------------------------------------------------ beards
def beard_fields(hd, cheek=0.0, neck=0.0, burn=1.0, tache=1.0, tw=0.035, ttop=0.2525, droop=0.014, feather=0.014, seed=5, fade=None, join=0.0):
    """Cover of a full beard and of its moustache at every vertex, from fields laid out on the template."""
    Q = hd.T0; x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]; th = az(Q)
    wob = (fbm3(Q, 90, 2, seed) - 0.5) * 0.010
    top = np.interp(th, [0, 0.2, 0.3, 0.45, 0.7, 0.95, 1.15, 1.28, 1.4], [0.236, 0.236, 0.237, 0.238, 0.243, 0.254, 0.270, 0.292, 0.298]) + cheek
    top = top - (1 - burn) * 0.04 * ss(0.9, 1.3, th)
    bot = np.interp(th, [0, 0.4, 0.8, 1.2, 1.4], [0.172, 0.174, 0.182, 0.2, 0.218]) - neck
    f = np.minimum(np.minimum(top - y, y - bot), (1.40 - th) * 0.07) + wob
    f = np.minimum(f, np.maximum((x - 0.022) * 2.5, (0.226 - y + 0.004 * ss(0.012, 0.0, x)) * 3))
    clear = ss(0.0, 0.004, lip_dist(Q)) * hd.ext * ~hd.ears
    body = ss(-feather * 0.5, feather, f) * clear
    tl = tache_line(Q, tw, ttop, droop)
    if fade:
        # the beard thins out gradually up the cheeks
        low = np.minimum(y - bot, (1.40 - th) * 0.07) + wob
        body = ss(-fade * 0.6, fade * 0.7, top - y + wob * 1.5) ** 1.4 * ss(-feather * 0.5, feather, low) * clear
        body *= ss(-0.004, 0.006, np.maximum((x - 0.022) * 2.5, (0.226 - y + 0.004 * ss(0.012, 0.0, x)) * 3))
    if join:
        # beside the corners of the mouth beard and moustache run together
        j = np.exp(-(((x - 0.036) / 0.012) ** 2 + ((y - 0.230) / 0.016) ** 2)) * (z > 0.09) * ss(0.024, 0.030, x)
        body = np.maximum(body, np.clip(j * 1.6 * join, 0, 1) * clear)
        tl = np.maximum(tl, tache_line(Q, tw + 0.006 * join, ttop, droop + 0.01 * join) - 0.002)
    mus = ss(-0.003 - 0.002 * join, 0.003, np.minimum(tl, z - 0.10 + 0.01 * join) + wob * 0.2) * ss(-0.001, 0.002, lip_dist(Q)) * hd.ext * tache
    return body, mus


def goatee_fields(hd, seed=3, wide=1.0, feather=0.004, link=1.0, low=0.0):
    """A trimmed circle beard: moustache joined round the corners of the mouth to the chin."""
    Q = hd.T0; x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    wob = (fbm3(Q, 150, 2, seed) - 0.5) * 0.003
    # an oval over the chin, ending just beneath it
    half = (0.016 + 0.008 * ss(0.222, 0.204, y)) * wide
    chin = np.minimum(np.minimum(half - x, 0.2185 - 0.003 * (x / 0.02) ** 2 - y), (z - 0.098 + low) * 0.8 + (y - 0.19) * 0.3)
    soul = np.minimum(np.minimum(0.005 + 0.007 * ss(0.223, 0.213, y) - x, y - 0.205), 0.223 - y)
    cx = 0.0285 - np.maximum(0.232 - y, 0) * 0.4
    lk = np.minimum(0.0038 + 0.003 * ss(0.224, 0.205, y) - np.abs(x - cx), np.minimum(y - 0.198, 0.242 - y))
    clear = ss(0.0, 0.0025, lip_dist(Q)) * hd.ext * (z > 0.07)
    body = np.maximum(ss(-feather, feather, np.maximum(chin, soul) + wob), link * ss(-feather, feather, lk + wob)) * clear
    mf = max(0.0025, feather * 0.6)
    mus = ss(-mf, mf, tache_line(Q, 0.033, 0.2505, 0.011) + wob * 0.3) * ss(-0.001, 0.002, lip_dist(Q)) * hd.ext * (z > 0.1)
    return body, mus


def beard(hd, body, mus, length, seed=5, n=900, nm=160, width=0.011, vol=0.006, out=0.5, grav=1.0, inward=0.25, clumpk=0.5, nclump=90,
          wave=0.0015, K=7, tint=None, mlen=0.012, msweep=0.8, mout=0.35, tiles=('tuft0', 'tuft1', 'tuft2'), thin=('tuft3', 'tuft4', 'wiry1'),
          edge=('stub1', 'stub2'), mtiles=('tuft2', 'tuft3', 'crop2'), fly=40, mess=0.2, fwd=0.1, hold=0.5, stiff=0.6, mwidth=0.007, floor=0.3, twist=0.45, fclump=0.6, under=0.3, mfib=1.0, mvol=0.0018, side_out=0.1, hug=None, drop=None, thin_edge=0.0, ragged=0.0, mjoin=0.0, bend=0.3, wavelen=0.02, edge_len=0.45, mfeather=0.0, curve=9.0, lean=0.35, lift=0.4):
    """A beard of tufts grown from the skin. length(Q) in metres."""
    rng = np.random.default_rng(seed)
    F = hd.field(lo=(-0.14, 0.08, -0.06), hi=(0.14, 0.36, 0.22), cell=0.003, smooth_=1.0, ears=False)
    cb, cm = hd.at(body), hd.at(mus)
    idx = hd.roots(cb ** (1.5 - 0.5 * thin_edge) * (cm < 0.3 + 0.4 * mjoin), n, rng, even=0.5); n = len(idx)
    P, N, Q, c = hd.P[idx], hd.PN[idx], hd.Q[idx], cb[idx]
    L = length(Q) * (edge_len + (1 - edge_len) * c) * rng.uniform(0.75, 1.2, n)
    cen = rng.choice(n, nclump, replace=False); _, gi = cKDTree(P[cen]).query(P)
    g = rng.normal(0, 1, (nclump, 6)); gu = rng.random((nclump, 4))
    L = L * (0.85 + 0.3 * gu[gi, 0])
    depth = rng.random(n)
    jit = g[gi, :3] * mess + rng.normal(0, mess * 0.5, (n, 3))
    sg = np.sign(Q[:, 0])

    # beside the mouth the beard takes up the sweep of the moustache
    sw = mjoin * np.exp(-(((np.abs(Q[:, 0]) - 0.036) / 0.014) ** 2 + ((Q[:, 1] - 0.236) / 0.016) ** 2)) * (Q[:, 2] > 0.09)
    def comb(p, s, dist):
        return V3(sg * (side_out + 0.6 * sw), -one(sg), 0.15 * one(sg) - 0.4 * sw) + N * (out * (1 - 0.4 * sw))[:, None] + jit

    def extra(p, s, dist):
        return V3(-p[:, 0] * inward * 12, 0 * p[:, 0], fwd * one(p[:, 0])) + jit * 0.6

    gap = lambda p, s, dist: 0.0008 + vol * (0.3 + 0.7 * depth) * (0.4 + 0.6 * c) * ss(0, 0.5, s)
    S = grow(F, P, N, L, K, comb, gap, grav=grav, stiff=stiff, hold=hold, lift=lift, sub=3, extra=extra, hug=hug)
    t = np.linspace(0, 1, K)
    if drop is not None:
        # trimmed round beneath the chin, each lock a little differently
        low = hd.V[hd.ext & (hd.T0[:, 2] > 0.09)][:, 1].min() - drop + curve * S[..., 0] ** 2 + ((0.004 + ragged) * g[gi, 4] + rng.normal(0, 0.002 + ragged * 0.4, n))[:, None]
        over = np.maximum(low - S[..., 1] + 0.008, 0); S[..., 1] += over - 0.008 * (1 - np.exp(-over / 0.008))
    C = S[cen][gi]; dlt = (C - C[:, :1]) - (S - S[:, :1]) + (C[:, :1] - S[:, :1])
    S = S + dlt * (clumpk * ss(0.1, 1.0, t))[None, :, None] * rng.uniform(0.6, 1.2, (n, 1, 1))
    O = norm(np.broadcast_to(N[:, None], S.shape) + [0, 0.1, lean])
    S = waves(S, O, wave * (0.5 + gu[gi, 1]), wavelen, gu[gi, 2] * 6.28 + rng.normal(0, 0.6, n), 0.7, 0.2)
    S[:, 1:] = F.push(S[:, 1:], 0.0008)
    anc = hd.anchor(P)
    tv = tint(Q) if tint else np.zeros(n)
    cards = Cards()
    for i in range(n):
        sparse = c[i] < 0.6 or L[i] < 0.012
        outer = depth[i] > 0.7
        tl = str(rng.choice(edge if sparse else thin if outer else tiles))
        wd = width * rng.uniform(0.75, 1.3) * np.clip(L[i] / 0.03, 0.6, 1.3)
        cards.add(S[i], wd * (0.7 + 0.3 * ss(0, 0.3, t)) * (1 - 0.3 * t), O[i], tl, O[i], rng.normal(0, twist), 2, 0,
                  np.clip(tv[i] * (0.5 + gu[gi[i], 3]), 0, 1), lerp(0.6, 0.3, thin_edge) * (1 - c[i]) + c[i], rng.random(),
                  lods(i, n, 0.45, 0.2), depth[i] + (1 if sparse else 0) * 0.0, int(anc[i]), (0, 1), rng.random() < 0.5, cover=0.3 if sparse or outer else 0.6,
                  fib=((lerp(0.25, 0.1, thin_edge) * (1 - c[i]) + c[i]) * np.clip(L[i] / 0.02, 0.6, 1.4), 1.1, fclump * rng.uniform(0.7, 1.2), 0.8 if outer or sparse else 0.5,
                       lerp(1.0, 0.6 + 0.4 * c[i], thin_edge)),
                  under=not sparse and depth[i] < under)
    for j in rng.choice(np.where(c > 0.7)[0], min(fly, (c > 0.7).sum()), replace=False):
        s = S[j] + (S[j] - S[j, 0]) * 0.25 + O[j] * (0.006 * t)[:, None] + rng.normal(0, 0.004, 3) * t[:, None]
        cards.add(s, width, O[j], 'fly', O[j], rng.normal(0, 1), 2, 0, tv[j], 0.8, rng.random(), 1, 1.2, int(anc[j]), cover=0.05, fib=(0.3, 1.0, 0.1, 1.0, 0.8))
    # moustache
    if nm and cm.max() > 0:
        mi = hd.roots(cm, nm, rng, even=0.4); m = len(mi)
        P2, N2, Q2 = hd.P[mi], hd.PN[mi], hd.Q[mi]; s2 = np.where(Q2[:, 0] >= 0, 1.0, -1.0); u = np.clip(np.abs(Q2[:, 0]) / 0.033, 0, 1.2)
        L2 = mlen * (0.7 + 0.6 * u + 1.4 * mjoin * ss(0.5, 1.0, u)) * rng.uniform(0.7, 1.3, m) * (0.6 + 0.4 * cm[mi]); j2 = rng.normal(0, 0.18, (m, 3)); d2 = rng.random(m)
        comb2 = lambda p, s, dist: V3(s2 * (0.3 + msweep * u) * (1 - 0.5 * mjoin * ss(0.6, 1.1, u) * s), -one(u), 0.1 - 0.5 * u) + N2 * mout + j2
        mv = mvol * (1 + mjoin * 2.5 * ss(0.5, 1.0, u))
        S2 = grow(F, P2, N2, L2, 5, comb2, lambda p, s, dist: 0.0008 + mv * (0.4 + 0.8 * d2) * ss(0, 0.5, s), grav=0.6, stiff=0.5, hold=1.0, lift=0.3, sub=3)
        a2 = hd.anchor(P2); t2 = np.linspace(0, 1, 5); tv2 = tint(Q2) if tint else np.zeros(m)
        for i in range(m):
            o = norm(N2[i] + [0, 0.3 - 0.2 * mjoin, 0.4 - 0.15 * mjoin])
            cards.add(S2[i], mwidth * rng.uniform(0.8, 1.3) * (1 - 0.3 * t2), o, str(rng.choice(mtiles)), o, rng.normal(0, 0.3), 2, 0, tv2[i], 1.0 - mfeather * (1 - cm[mi[i]]), rng.random(),
                      lods(i, m, 0.5, 0.25), 1.0 + rng.random() * 0.1, int(a2[i]), (0.1, 1), rng.random() < 0.5, cover=0.4, fib=(mfib * (0.4 + 0.6 * cm[mi[i]]), 1.1, fclump * 0.7, 0.4, 0.85))
    cards.bake_ao(F, 0.003, 0.03, floor=floor, bend=bend)
    return cards


def brows(hd, seed=2, n=260, L=0.008, width=0.0035, lift=0.0012, bushy=1.0):
    """A few strands standing off the brows in the picture."""
    import portrait
    rng = np.random.default_rng(seed)
    b = np.load(f'{CACHE}/brow_{hd.name}.npy')
    bv = smooth(portrait.vertex_mean(b, 1024), faces.head_adj(), 1)
    w = hd.at(bv); w = ss(0.25, 0.7, w) * (hd.Q[:, 2] > 0.07)
    idx = hd.roots(w, n, rng); P, N, Q = hd.P[idx], hd.PN[idx], hd.Q[idx]
    sg = np.sign(Q[:, 0]); u = np.clip((np.abs(Q[:, 0]) - 0.012) / 0.045, 0, 1)
    ang = np.radians(50 - 45 * np.clip(u / 0.3, 0, 1) - 15 * u + rng.normal(0, 9 * bushy, n))
    d = V3(sg * np.cos(ang), np.sin(ang), -0.3 * u)
    d = norm(d - N * (d * N).sum(1, keepdims=True))
    t = np.linspace(0, 1, 4); l = L * rng.uniform(0.7, 1.3, n)
    S = P[:, None] + d[:, None] * (t[None, :, None] * l[:, None, None]) + N[:, None] * (0.0004 + lift * bushy * np.sin(t * 2.6))[None, :, None]
    q, nn = hd.snap(S.reshape(-1, 3)); S = q.reshape(S.shape) + nn.reshape(S.shape) * (0.0005 + lift * bushy * np.sin(t * 2.6))[None, :, None]
    anc = hd.anchor(P); cards = Cards()
    for i in range(n):
        cards.add(S[i], width * rng.uniform(0.8, 1.3), N[i], 'brow0', N[i], rng.normal(0, 0.3), 2, 0, 0, 0.7, rng.random(), lods(i, n, 0.4, 0), rng.random(), int(anc[i]), (0.3, 1), rng.random() < 0.5, ao=0.8, fib=(0.5 + w[idx[i]], 1.2, 0.4, 0.5))
    return cards


def short_hair(hd, line, length, flow, seed=7, n=1800, width=0.011, lift=0.8, stiff=0.6, hold=0.6, grav=0.3, clumpk=0.4, nclump=250, mess=0.15,
               K=5, tiles=('crop0', 'crop1'), thin=('crop2', 'crop3'), edge=('crop3', 'stub2'), feather=0.008, tint=0.3, flat=None, floor=0.35, vol=0.004, twist=0.5, where=None, hug=None, alpha=1.0, fclump=0.4, under=0.0, wobble=0.006, baby=0, dens=None, bend=0.2, edge_a=0.5):
    """Short hair of many small tufts. length(Q), flow(Q, N)."""
    rng = np.random.default_rng(seed)
    F = hd.field(lo=(-0.14, 0.18, -0.16), hi=(0.14, 0.48, 0.18), cell=0.004, smooth_=1.0, ears=True)
    e = line(hd.Q) + (fbm3(hd.Q, 80, 2, seed) - 0.5) * wobble
    cov = ss(-feather * 0.4, feather, e)
    if dens: cov = cov * dens(hd.Q)
    Lq = length(hd.Q)
    idx = hd.roots(cov * (0.5 + Lq / Lq.max()) * (where(hd.Q) if where else 1), n, rng, even=0.55); n = len(idx)
    P, N, Q, c = hd.P[idx], hd.PN[idx], hd.Q[idx], cov[idx]
    cen = rng.choice(n, nclump, replace=False); _, gi = cKDTree(P[cen]).query(P)
    g = rng.normal(0, 1, (nclump, 3)); gu = rng.random((nclump, 3))
    L = Lq[idx] * (0.5 + 0.5 * c) * (0.85 + 0.3 * gu[gi, 0]) * rng.uniform(0.85, 1.15, n)
    lf = (lift(Q) if callable(lift) else lift) * np.ones(n)
    fl = norm(flow(Q, N) + g[gi] * mess + rng.normal(0, mess * 0.6, (n, 3)))
    comb = lambda p, s, dist: fl + N * (lf * (1 - s))[:, None]
    S = grow(F, P, N, L, K, comb, lambda p, s, dist: 0.0008 + vol * ss(0, 0.6, s) * c, grav=grav, stiff=stiff, hold=hold, lift=lf, sub=3, hug=hug)
    if flat is not None: S = flat(S)
    t = np.linspace(0, 1, K)
    C = S[cen][gi]
    S = S + (C - S) * (clumpk * ss(0.2, 1.0, t))[None, :, None] * rng.uniform(0.6, 1.2, (n, 1, 1))
    S[:, 1:] = F.push(S[:, 1:], 0.0008)
    cards = Cards(); depth = rng.random(n)
    for i in range(n):
        sparse = c[i] < 0.7
        tl = str(rng.choice(edge if sparse else thin if depth[i] > 0.7 else tiles))
        wd = width * rng.uniform(0.8, 1.25) * np.clip(0.5 + L[i] / 0.03, 0.6, 1.3)
        cards.add(S[i], wd * (1 - 0.25 * t), N[i], tl, N[i], rng.normal(0, twist), 2, 0, tint * gu[gi[i], 1] * 1.5 * t, (edge_a + (1 - edge_a) * c[i]) * alpha, rng.random(),
                  lods(i, n, 0.4, 0.15), depth[i], -1, (0, 1), rng.random() < 0.5, cover=0.5,
                  fib=((0.2 + 0.8 * c[i]) * np.clip(L[i] / 0.015, 0.6, 1.5), 0.7 + 0.5 * c[i], fclump * rng.uniform(0.7, 1.3), 0.5, 0.7 + 0.3 * c[i]), under=not sparse and depth[i] < under)
    if baby:
        # fine short hairs scattered along the hairline, drawn only as single fibres
        bi = hd.roots(ss(-feather * 0.6, 0.2 * feather, e) ** 2 * ss(feather * 1.5, feather * 0.3, e), baby, rng)
        Pb, Nb, Qb = hd.P[bi], hd.PN[bi], hd.Q[bi]
        fb = norm(flow(Qb, Nb) + rng.normal(0, 0.3, (baby, 3)))
        Sb = grow(F, Pb, Nb, rng.uniform(0.003, 0.006, baby), 3, lambda p, s, dist: fb, lambda p, s, dist: 0.0004 * np.ones(baby), grav=0.1, stiff=0.5, hold=1.0, lift=0.2, sub=2)
        for i in range(baby):
            cards.add(Sb[i], 0.008, Nb[i], 'crop3', Nb[i], 0, 2, 0, 0.1, 0.6, rng.random(), 0, 0, cover=0, fib=(0.4, 0.8, 0.1, 0.3, 0.6))
    cards.bake_ao(F, 0.004, 0.03, floor=floor, bend=bend)
    return cards, S, F


def vertex_cover(hd, w):
    """Spread a per-sample value back onto the vertices."""
    acc = np.zeros(len(hd.V)); cnt = np.zeros(len(hd.V))
    for k in range(3):
        acc += np.bincount(hd.tri[:, k], hd.bw[:, k] * w, len(hd.V)); cnt += np.bincount(hd.tri[:, k], hd.bw[:, k], len(hd.V))
    return acc / np.maximum(cnt, 1e-6)


def shade_of(hd, vol, k=0.5, reach=0.06):
    """Shadow the hair casts on the skin around it."""
    idx = np.where(hd.ext)[0]; out = np.ones(len(hd.V))
    P = hd.V[idx] + hd.N[idx] * 0.004
    inside = ((P > vol.lo) & (P < vol.lo + vol.dim * vol.cell)).all(1)
    G0 = vol.G; vol.G = np.where(G0 > 2.9, 0, G0)
    occ = vol.G[vol.G > 1e-3]; sig = 2.0 / max(np.mean(occ) * reach / vol.cell * 0.4, 1e-3)
    v, _ = vol.ao(P[inside], hd.N[idx][inside], reach, sig); vol.G = G0
    out[idx[inside]] = 1 - k * (1 - v)
    return smooth(out, faces.head_adj(), 3)


def paint_roots(R, hd, w, flow, L, n, color, color2, rng, tint=0.0, fill=0.8, wid=0.8, alpha=0.7, haze=0.6, most=0.95, soft=4, inner=0.3):
    idx = hd.roots(w, n, rng)
    l = (L(hd.Q[idx]) if callable(L) else L) * rng.uniform(0.6, 1.3, n)
    S = on_skin(hd, idx, lambda p, i: flow(hd.Q[i], hd.PN[i]), l, rng)
    tv = tint(hd.Q[idx]) if callable(tint) else tint
    # the solid ground beneath the strokes begins a little inside the edge
    R.add(S, color, color2, tv, wid, alpha, rng, haze, ss(inner, 1.0, smooth(vertex_cover(hd, w), faces.head_adj(), soft)) * fill, most)


def cloth_of(S, **kw):
    c = swing(S, **kw)
    if c is None: return None
    c = dict(c); c['rows'], c['cols'] = c['P'].shape[:2]
    c['P'] = np.round(c['P'].ravel(), 4).tolist(); c['free'] = np.round(np.clip(c['free'], 0, 1).ravel() * 255).astype(int).tolist()
    return c


def hexof(c): return '#' + ''.join(f'{int(np.clip(v, 0, 1) * 255):02x}' for v in c)


def brow_part(hd, **k):
    if not os.path.exists(f'{CACHE}/browc_{hd.name}.npy'):
        import portrait; portrait.build(hd.name, roots=False)
    c = np.load(f'{CACHE}/browc_{hd.name}.npy')
    return (brows(hd, **k), dict(name='brow', kind='brow', look=dict(c=hexof(c * 0.9), rough=0.6, shine=0.4, root=0.2, through=0.3, fibreAlpha=0.8),
            fibre=dict(total=800, seg=5, width=0.00013, vary=0.3, subs=1, flat=0.4, frizz=0.0004, freq=4, stray=0.05, taper=0.8, pull=0.2, scatter=1.5, fringe=1.0)))


def down(Q, N): return V3(np.sign(Q[:, 0]) * 0.15, -one(Q[:, 0]), 0.1 * one(Q[:, 0]))
def tache_flow(Q, N): return V3(np.sign(Q[:, 0]) * 0.7, -one(Q[:, 0]), 0 * Q[:, 0])


DUDE = dict(hair='#6a5644', hair2='#82705c', beard='#7c6650', beard2='#92806c')


def dude():
    hd = Head('dude', 'm_dude'); rng = np.random.default_rng(11); R = Roots(hd)
    part = 0.022
    # locks that have slipped forward: (root x, z, way down, width, guides)
    locks = [
        (0.005, 0.10, [(-0.012, 0.395, 0.118), (-0.048, 0.376, 0.118), (-0.070, 0.338, 0.108), (-0.075, 0.298, 0.104), (-0.082, 0.258, 0.098), (-0.080, 0.218, 0.096)], 0.007, 26),
        (-0.025, 0.10, [(-0.042, 0.386, 0.114), (-0.068, 0.356, 0.106), (-0.080, 0.316, 0.098), (-0.079, 0.276, 0.100), (-0.088, 0.242, 0.092)], 0.006, 18),
        (0.035, 0.10, [(0.050, 0.386, 0.112), (0.070, 0.356, 0.104), (0.078, 0.316, 0.098), (0.078, 0.280, 0.098), (0.084, 0.236, 0.092), (0.082, 0.208, 0.090)], 0.006, 20),
    ]
    hair, S, F, line = long_hair(hd, n=1050, part=part, sweep=0.5, back=0.7, vol=0.014, hem=(0.185, 0.165), wave=0.014, wavelen=0.12, layer=0.06, open_=1.0,
                                 flick=-0.002, mess=1.3, lift=0.013, clumpk=0.8, nclump=52, fall=0.016, flare=0.0, bulge=0.006, tousle=0.012, loose=0.25,
                                 puff=0.010, wander=1.5, frame=0.08, ragged=0.02, rake=0.6, locks=locks,
                                 width=0.026, sun=0.35, fly=30, fclump=0.75, under=0.0, line=hairline(front=-0.002, soft=0.9, recede=0.002, ear=-0.012, burn=-0.012))
    body, mus = beard_fields(hd, cheek=0.004, burn=0.9, feather=0.02, fade=0.036, join=1.0, tw=0.034, ttop=0.251, neck=-0.002)
    chin = lambda Q: ss(0.228, 0.19, Q[:, 1]) * ss(0.06, 0.02, np.abs(Q[:, 0]))
    blen = lambda Q: 0.010 + 0.011 * ss(0.27, 0.21, Q[:, 1]) + 0.011 * chin(Q)
    grey = lambda Q: np.clip(0.06 + 0.14 * chin(Q), 0, 1)
    bd = beard(hd, body, mus, blen, n=1500, nm=260, width=0.011, vol=0.009, out=0.45, tint=grey, mlen=0.010, mout=0.2, msweep=0.7, inward=0.12, clumpk=0.4, nclump=140,
               floor=0.6, fly=10, fclump=0.45, mfib=0.85, grav=0.85, hold=0.7, drop=0.022, curve=13.0, fwd=0.08, side_out=0.12, under=0.2, mess=0.14, wave=0.001, wavelen=0.035,
               thin=('tuft2', 'tuft3', 'tuft4'), edge=('tuft4', 'stub1'), thin_edge=1.0, ragged=0.005, mjoin=1.0, bend=0.15, edge_len=0.35, mvol=0.0024, mfeather=0.5, lean=0.25, lift=0.25)
    # roots
    w = ss(-0.004, 0.012, line(hd.Q))
    paint_roots(R, hd, w, lambda Q, N: V3(np.sign(Q[:, 0] - part), -0.2 * one(Q[:, 0]), -0.8 * one(Q[:, 0])), 0.010, 30000, '#4a3a2e', DUDE['hair'], rng, 0.1, fill=0.92, alpha=0.6, inner=0.2)
    paint_roots(R, hd, hd.at(body), down, 0.007, 45000, '#76604a', '#8e7c66', rng, grey, fill=0.6, haze=0.8, most=0.85, alpha=0.5, soft=6, inner=0.4)
    paint_roots(R, hd, hd.at(mus), tache_flow, 0.006, 6000, '#76604a', '#8e7c66', rng, 0.1, fill=0.55, most=0.82, alpha=0.5, soft=2, inner=0.1)
    R.save(shade_of(hd, hair.vol, 0.4))
    return hd, [(hair, dict(name='hair', kind='hair', skip=[1, 2, 3, 2], cloth=cloth_of(S, y0=0.29, maxD=0.035, stiff=0.14), look=dict(c=DUDE['hair'], c2=DUDE['hair2'], rough=0.5, shine=0.6, root=0.3, vary=0.5, through=0.6),
                    fibre=dict(total=8000, seg=14, K=14, width=0.00065, vary=0.22, subs=3, flat=0.45, frizz=0.002, freq=8, stray=0.015, taper=0.6, pull=0.4, rootIn=0.05, fringe=0.3))),
                (bd, dict(name='beard', kind='beard', skip=[1, 1, 2], look=dict(c=DUDE['beard'], c2=DUDE['beard2'], rough=0.55, shine=0.5, root=0.12, through=0.5, vary=0.3),
                    fibre=dict(total=10000, seg=6, width=0.00032, vary=0.35, subs=2, flat=0.7, frizz=0.0004, freq=3.5, stray=0.015, taper=0.8, pull=0.12, scatter=1.0, fringe=0.55, soft=1, fade=0.4))),
                brow_part(hd)]


WALTER = dict(hair='#6e5642', hair2='#846a52', beard='#70583f', beard2='#86705a')


def walter():
    hd = Head('walter', 'm_walter'); rng = np.random.default_rng(12); R = Roots(hd)
    line = hairline(front=0.0, recede=0.008, nape=0.004, burn=0.004, soft=0.6)
    top = lambda Q: ss(0.335, 0.375, Q[:, 1])
    front = lambda Q: ss(0.03, 0.10, Q[:, 2])
    length = lambda Q: (0.005 + 0.017 * top(Q) + 0.004 * front(Q) * top(Q)) * (0.6 + 0.4 * ss(0.26, 0.33, Q[:, 1]))
    # clippered short on the sides, fading out toward the ears and nape
    fade = lambda Q: 0.4 + 0.6 * ss(0.30, 0.36, Q[:, 1] + 0.015 * ss(0.0, -0.06, Q[:, 2]))

    def flow(Q, N):
        x, y, z = Q.T; t = top(Q)[:, None]
        side = V3(x * 2, -one(x), 0.35 * one(x) - 0.6 * ss(0.0, -0.05, z))
        # cropped short: brushed forward over the crown and lifted at the forehead
        fr = ss(0.05, 0.11, z)
        up = V3(x * 3 + 0.25, 0.35 + 0.5 * fr, 1.0 - 1.2 * fr - 2.0 * ss(-0.03, -0.07, z))
        return lerp(norm(side), norm(up), t)
    # a squared-off cut: the top is clipped level and the sides straight
    ytop = hd.V[hd.ext][:, 1].max() + 0.008
    xmax = np.abs(hd.V[hd.ext & ~hd.ears & (hd.T0[:, 1] > 0.3)][:, 0]).max() + 0.003
    def flat(S):
        S = S.copy(); lim = ytop - 0.05 * np.maximum(-S[..., 2], 0) - 0.002 * ss(0.05, 0.075, np.abs(S[..., 0]))
        over = np.maximum(S[..., 1] - lim + rng.normal(0, 0.0005, (len(S), 1)), 0); S[..., 1] -= over * 0.95
        ax = np.abs(S[..., 0]); lim2 = xmax - 0.2 * np.maximum(S[..., 1] - 0.34, 0)
        S[..., 0] -= np.sign(S[..., 0]) * np.maximum(ax - lim2, 0) * 0.7
        return S
    hair, S, F = short_hair(hd, line, length, flow, n=2600, width=0.010, lift=lambda Q: 0.05 + 0.4 * top(Q) + 0.15 * front(Q) * top(Q), grav=0.05, hold=1.0, vol=0.0015, tint=0.2,
                            mess=0.07, clumpk=0.4, nclump=350, twist=0.3, floor=0.62, flat=flat, where=lambda Q: 0.1 * ss(0.29, 0.34, Q[:, 1]) + top(Q), K=4, feather=0.010, wobble=0.005, baby=200,
                            tiles=('crop0', 'crop1', 'crop2'), thin=('crop2', 'crop3'), under=0.0, fclump=0.4, dens=fade, bend=0.1, edge_a=0.3)
    body, mus = goatee_fields(hd, wide=1.0, link=0.9, feather=0.006)
    blen = lambda Q: 0.0045 + 0.002 * ss(0.215, 0.19, Q[:, 1])
    bd = beard(hd, body, mus, blen, n=900, nm=220, width=0.006, vol=0.0010, out=0.12, K=4, nclump=120, mlen=0.006, mwidth=0.0055, mout=0.1, tint=lambda Q: 0.1 + 0 * Q[:, 0],
               hug=lambda p, s: 0.3, mfib=0.8, thin_edge=0.8, mfeather=0.5, bend=0.1, lift=0.1, lean=0.15, mess=0.12,
               tiles=('stub0', 'stub1', 'crop2'), thin=('stub1', 'stub2'), edge=('stub2', 'crop3'), mtiles=('stub0', 'stub1', 'crop2'), fly=0, wave=0.0002, clumpk=0.2, floor=0.62, twist=0.25,
               under=0.0, fclump=0.25)
    w = ss(-0.005, 0.012, line(hd.Q) + (fbm3(hd.Q, 80, 2, 7) - 0.5) * 0.006) * (0.5 + 0.5 * ss(0.25, 0.35, hd.Q[:, 1]))
    paint_roots(R, hd, w, flow, 0.006, 90000, '#54422f', WALTER['hair'], rng, 0.2, fill=0.85, haze=0.9, wid=0.8, alpha=0.5, soft=5, inner=0.2)
    paint_roots(R, hd, hd.at(body), down, 0.004, 20000, '#604a36', WALTER['beard2'], rng, 0.1, fill=0.7, haze=1.2, most=0.82, soft=4, inner=0.2, alpha=0.5)
    paint_roots(R, hd, hd.at(mus), tache_flow, 0.004, 6000, '#604a36', WALTER['beard2'], rng, 0.1, fill=0.6, haze=0.9, most=0.8, soft=3, inner=0.2, alpha=0.55)
    R.save()
    return hd, [(hair, dict(name='hair', kind='hair', skip=[1, 1, 2], look=dict(c=WALTER['hair'], c2=WALTER['hair2'], rough=0.55, shine=0.45, root=0.2, vary=0.35, through=0.7),
                    fibre=dict(total=17000, seg=4, width=0.0004, vary=0.15, subs=2, flat=0.5, frizz=0.0002, freq=4, stray=0.004, taper=0.5, pull=0.15, scatter=0.8, fringe=0.4, soft=1))),
                (bd, dict(name='beard', kind='beard', skip=[1, 1, 2], look=dict(c=WALTER['beard'], c2=WALTER['beard2'], rough=0.6, shine=0.35, root=0.1, through=0.3, vary=0.25, alpha=0.95, fibreAlpha=0.9),
                    fibre=dict(total=7000, seg=4, width=0.00026, vary=0.3, subs=1, flat=0.4, frizz=0.0002, freq=4, stray=0.005, taper=0.7, pull=0.15, scatter=0.8, fringe=0.6, soft=1))),
                brow_part(hd, bushy=1.2)]


GROOMS = {'dude': dude, 'walter': walter}


def main(names):
    if 'atlas' in names or not os.path.exists(f'{OUT}/groom/strands.hi.webp'): atlas()
    for n in [n for n in names if n != 'atlas'] or ([] if names else list(GROOMS)):
        print(n); hd, parts = GROOMS[n](); save(n, hd, parts)
        import portrait; portrait.dress(n)


if __name__ == '__main__': main(sys.argv[1:])
