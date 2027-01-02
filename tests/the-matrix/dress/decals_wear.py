"""Wear decals: cracks, stains, leaks, damp, peeling, scuffs, soot, moss, rust."""
import math
import numpy as np
from decalkit import *


def blob(n, seed, r=0.62, rough=0.35, base=3, m=None):
    """Signed field of an irregular blob: >0 inside."""
    m = m or n
    f = fbm(n, m, seed, base, 6, 0.55)
    g = fbm(n, m, seed + 101, base * 5, 4, 0.6)
    return (r - radial(n, m)) + (f - 0.5) * rough * 2 + (g - 0.5) * rough * 0.5


def crack_paths(rng, w, h, start, ang, length, width, depth=0, out=None, wander=0.35, branch=0.06):
    out = [] if out is None else out
    x, y = start; pts = [(x, y)]; step = max(w, h) / 60; t = 0; a0 = ang
    seg = []
    while t < length:
        ang += rng.normal(0, wander) + (a0 - ang) * 0.12
        if rng.random() < 0.08:
            ang += rng.choice([-1, 1]) * rng.uniform(0.5, 1.0)
        s = step * rng.uniform(0.5, 1.5)
        x += math.cos(ang) * s; y += math.sin(ang) * s; t += s
        if not (w * 0.04 < x < w * 0.96 and h * 0.04 < y < h * 0.96):
            break
        u = t / length
        wd = max(0.7, width * (1 - u * 0.85) * rng.uniform(0.7, 1.3))
        out.append((pts[-1], (x, y), wd)); pts.append((x, y))
        if depth < 3 and rng.random() < branch:
            crack_paths(rng, w, h, (x, y), ang + rng.choice([-1, 1]) * rng.uniform(0.5, 1.2), (length - t) * rng.uniform(0.3, 0.7) + step * 3, wd * 0.7, depth + 1, out, wander, branch)
    return out


def draw_cracks(w, h, segs):
    cv = Canvas(w, h, ss=3)
    for a, b, wd in segs:
        cv.line([a, b], 1, wd)
    return cv.out()


def crack_decal(m, seed, halo=0.25, k=3.0, dark=0.12):
    h, w = m.shape
    nz = fbm(h, w, seed, 24, 4)
    core = np.clip(m * 1.3, 0, 1)
    lip = np.clip(blur(m, 1.6) * 2.2, 0, 1)
    halo_m = np.clip(blur(m, 7) * 5, 0, 1) * (0.4 + nz) * halo
    a = np.clip(np.maximum(core, np.maximum(lip * 0.55, halo_m)), 0, 1)
    mult = mix(np.ones_like(m) * 0.8, np.ones_like(m) * dark, core)
    mult = mix(np.ones_like(m), mult, np.clip(lip * 1.5 + core, 0, 1)) * (1 - 0.25 * halo_m * (1 - core))
    c = np.dstack([mult, mult * 0.98, mult * 0.95])
    hgt = -blur(core, 0.9) - blur(m, 3) * 0.6
    return D(to_srgb(c), a * edge(h, w, 0.03), nrm(hgt, k), 0.95)


def cracks():
    S = 384
    for i, (ang, st, wd, br) in enumerate([(1.2, (0.3, 0.06), 4.5, 0.07), (0.5, (0.08, 0.25), 5, 0.1), (1.75, (0.6, 0.05), 3.5, 0.05)]):
        rng = np.random.default_rng(10 + i)
        segs = crack_paths(rng, S, S, (st[0] * S, st[1] * S), ang, S * 1.25, wd, branch=br)
        add(f'crack{i + 1}', crack_decal(draw_cracks(S, S, segs), i), 'wear', 1.6 + i * 0.3, 'any', 'stain', 320, relief=1)
    # long hairline
    rng = np.random.default_rng(21)
    segs = crack_paths(rng, 512, 160, (20, 80), 0.0, 560, 3.5, wander=0.25, branch=0.04)
    add('crack_long', crack_decal(draw_cracks(512, 160, segs), 5), 'wear', 3.0, 'any', 'stain', 448, group='crack', relief=1)
    # alligator / crazing
    f1, f2, _ = worley(S, 7, 4); g1, g2, _ = worley(S, 16, 5)
    dx, dy = (fbm(S, S, 1, 6, 5) - 0.5) * 40, (fbm(S, S, 2, 6, 5) - 0.5) * 40
    e1 = warp(1 - sstep(0.0, 0.05, f2 - f1), dx, dy); e2 = warp(1 - sstep(0.0, 0.06, g2 - g1), dx, dy)
    mask = sstep(-0.05, 0.25, blob(S, 7, 0.6, 0.3))
    m = np.clip(e1 + e2 * 0.6 * sstep(0.1, 0.4, blob(S, 7, 0.6, 0.3)), 0, 1) * mask
    add('crack_web', crack_decal(m, 8, halo=0.35), 'wear', 1.8, 'any', 'stain', 320, group='crack', relief=1)
    # impact star
    rng = np.random.default_rng(33); segs = []
    for j in range(9):
        a = j / 9 * 6.283 + rng.uniform(-0.25, 0.25)
        crack_paths(rng, S, S, (S / 2 + math.cos(a) * 8, S / 2 + math.sin(a) * 8), a, S * rng.uniform(0.25, 0.5), 4, wander=0.25, branch=0.08, out=segs)
    m = draw_cracks(S, S, segs)
    m = np.maximum(m, sstep(0, 0.03, blob(S, 3, 0.09, 0.08, 8)))
    add('crack_impact', crack_decal(m, 9, halo=0.5, k=4), 'wear', 1.4, 'any', 'stain', 320, group='impact', relief=1)


def stain_col(mult, var=None):
    """Multiplier colour in linear -> sRGB storage."""
    m = np.asarray(mult, np.float32)
    return to_srgb(m if var is None else m * var[..., None])


def stains():
    S = 256
    # water stain with tide lines
    for i, col in enumerate([(0.5, 0.38, 0.24), (0.42, 0.4, 0.33)]):
        f = blob(S, 40 + i, 0.6, 0.32)
        body = sstep(0, 0.02, f)
        ring = np.exp(-((f - 0.015) / 0.018) ** 2)
        ring2 = np.exp(-((f - 0.16) / 0.015) ** 2) * 0.6 + np.exp(-((f - 0.3) / 0.02) ** 2) * 0.4
        inner = fbm(S, S, 50 + i, 5, 6)
        a = np.clip(body * (0.35 + 0.45 * inner) + ring * 0.9 + ring2 * body * 0.6, 0, 1) * edge(S)
        add(f'stain{i + 1}', D(stain_col(col), a, None, 0.85), 'wear', 1.3 + 0.5 * i, 'any', 'stain', 224)
    # grime patch
    for i in range(2):
        f = blob(S, 60 + i, 0.55, 0.45, 3)
        g = fbm(S, S, 70 + i, 8, 6, 0.65)
        a = sstep(-0.25, 0.45, f) * (0.35 + 0.9 * g) * edge(S, m=0.15)
        add(f'grime{i + 1}', D(stain_col((0.32, 0.29, 0.24)), np.clip(a * 1.2, 0, 0.95), None, 0.9), 'wear', 2.2, 'any', 'stain', 192)
    # coffee ring and spill
    x, y = cgrid(S); r = radial(S)
    nz = fbm(S, S, 81, 6, 4)
    ring = np.exp(-((r - 0.6 + (nz - 0.5) * 0.05) / 0.025) ** 2) * sstep(0.25, 0.6, fbm(S, S, 82, 3, 3))
    ring2 = np.exp(-((np.hypot(x - 0.25, y - 0.15) - 0.5) / 0.02) ** 2) * 0.6 * sstep(0.3, 0.6, nz)
    add('stain_ring', D(stain_col((0.5, 0.36, 0.22)), np.clip(ring + ring2, 0, 1) * 0.9, None, 0.8), 'wear', 0.14, 'floor', 'stain', 128, group='spill')
    f = blob(S, 90, 0.45, 0.4, 3)
    rng = np.random.default_rng(9); cv = Canvas(S, S)
    for _ in range(26):
        a_, d_ = rng.uniform(0, 6.28), rng.uniform(0.55, 0.9) * S / 2
        cv.ell(S / 2 + math.cos(a_) * d_, S / 2 + math.sin(a_) * d_, rng.uniform(1.5, 6))
    a = np.maximum(sstep(0, 0.03, f) * (0.55 + 0.45 * np.exp(-(f / 0.05) ** 2)), cv.out() * 0.8)
    add('spill', D(stain_col((0.45, 0.36, 0.26)), a, None, 0.5), 'wear', 0.6, 'floor', 'stain', 192)
    # dust / pale bloom (over, light)
    f = blob(S, 95, 0.55, 0.4); g = fbm(S, S, 96, 10, 6, 0.7)
    add('dust', D('#8f897c', sstep(-0.2, 0.5, f) * g * 0.7 * edge(S, m=0.15), None, 0.95), 'wear', 1.8, 'floor', 'over', 160, op=0.6)
    # contact shadow used under props
    r = radial(128)
    add('contact', D(stain_col((0.05, 0.05, 0.05)), (1 - sstep(0.25, 1.0, r)) ** 1.5, None, 1), 'wear', 1.0, 'any', 'stain', 96, group='contact', layer=0)
    x, y = cgrid(128); q = np.maximum(np.abs(x), np.abs(y)) * 0.7 + np.hypot(x, y) * 0.3
    add('contact_box', D(stain_col((0.05, 0.05, 0.05)), (1 - sstep(0.45, 1.0, q)) ** 1.3, None, 1), 'wear', 1.0, 'any', 'stain', 96, group='contact', layer=0)


def side_fade(h, w, m=0.15, seed=0):
    x, y = grid(h, w)
    n = noise1(w, 9, seed)[None, :]
    return sstep(0, m, np.minimum(x, 1 - x) + (n - 0.5) * m * 0.6) * sstep(0, 0.03, np.minimum(x, 1 - x))


def leaks():
    for i, sid in enumerate(['Leaking001', 'Leaking003', 'Leaking004']):
        s = acg(sid); a = s['a']; h, w = a.shape
        x, y = grid(h, w)
        a = np.clip(a * 1.9, 0, 1) * side_fade(h, w, 0.2, i) * sstep(0, 0.02, y) * (1 - sstep(0.75, 1, y))
        add(f'leak{i + 1}', D(stain_col((0.36, 0.33, 0.27)), a, nscale(s['n'], 0.5), 0.6), 'wear', 2.4, 'wall', 'stain', 384, anchor='top')
    # single drip run
    s = acg('Leaking006'); a = s['a']; h, w = a.shape
    l = norm01(luma(s['c']))
    x, y = grid(h, w); g = fbm(h, w, 77, 6, 5, 0.6, aniso=(1, 5))
    a = np.clip(blur(a, 2) * (0.35 + 0.9 * g), 0, 1) * (1 - 0.6 * sstep(0.3, 1, y))
    add('leak_drip', D(stain_col((0.5, 0.45, 0.36), 0.8 + 0.3 * l), a * edge(h, w, 0.04), s['n'], 0.45), 'wear', 0.45, 'wall', 'stain', 384, group='drip', anchor='top')
    # wet streaks: glossy
    s = acg('Leaking013C'); g = norm01(1 - luma(s['c']), 50, 99.7)
    g = resize(g[:700, 100:612], 384, 280); h, w = g.shape
    x, y = grid(h, w)
    m = side_fade(h, w, 0.3, 4) * (1 - sstep(0.4, 1, y + (noise1(w, 12, 3)[None] - 0.5) * 0.4))
    add('leak_wet', D(stain_col((0.45, 0.45, 0.43)), np.clip(g * 1.6, 0, 1) * m, nrm(blur(g, 1), 2), 0.12), 'wear', 1.4, 'wall', 'gloss', 320, group='drip', anchor='top', gloss=0.8)
    # efflorescence: pale mineral runs
    s = acg('Leaking004'); a = s['a'][:, ::-1]; h, w = a.shape
    a = np.clip((a - 0.12) * 2.5, 0, 1) * side_fade(h, w, 0.25, 8)
    add('leak_salt', D('#b8b4a6', a * 0.8, None, 0.95), 'wear', 1.8, 'wall', 'over', 320, group='salt', anchor='top', op=0.7)


def damp():
    for i, sid in enumerate(['Leaking007', 'Leaking008']):
        s = acg(sid); a = s['a']; h, w = a.shape
        x, y = grid(h, w)
        base = (1 - sstep(0.0, 0.35, 1 - y + (noise1(w, 14, i)[None] - 0.5) * 0.2)) * 0.5
        a = np.clip(a * 2.2 + base, 0, 1) * side_fade(h, w, 0.18, i + 3)
        add(f'damp{i + 1}', D(stain_col((0.4, 0.4, 0.32)), a, None, 0.55), 'wear', 3.0, 'wall', 'stain', 448, anchor='bottom')
    # rising damp with a tide mark and mould speckle
    h, w = 192, 512; x, y = grid(h, w)
    top = 0.45 + (noise1(w, 7, 5) - 0.5) * 0.4 + (noise1(w, 40, 6) - 0.5) * 0.08
    f = y - top[None] + (fbm(h, w, 7, 12, 5) - 0.5) * 0.12
    body = sstep(0, 0.03, f); tide = np.exp(-(f / 0.02) ** 2)
    sp = sstep(0.62, 0.8, fbm(h, w, 8, 60, 3)) * sstep(0.3, 0.7, fbm(h, w, 9, 6, 4)) * sstep(0.05, 0.4, f)
    a = np.clip(body * (0.3 + 0.5 * sstep(0, 0.5, f)) + tide * 0.5 + sp * 0.6, 0, 1) * side_fade(h, w, 0.2, 2)
    col = mix(np.array([0.55, 0.48, 0.36], np.float32), np.array([0.2, 0.22, 0.17], np.float32), sp)
    add('damp3', D(to_srgb(col), a, None, 0.6), 'wear', 3.0, 'wall', 'stain', 448, anchor='bottom')
    # mould bloom
    S = 256; f = blob(S, 120, 0.5, 0.45)
    sp = fbm(S, S, 121, 40, 3); cl = fbm(S, S, 122, 8, 5)
    a = sstep(0.55, 0.75, sp * 0.6 + sstep(-0.2, 0.5, f) * 0.45 + (cl - 0.5) * 0.4) * edge(S)
    a = np.clip(a + sstep(0, 0.5, f) * 0.3 * cl, 0, 1)
    add('mould', D(stain_col((0.22, 0.25, 0.18)), a, nrm(a, 1.5), 0.9), 'wear', 1.2, 'any', 'stain', 224)
    # grime along a wall base, on the floor (top edge against the wall)
    h, w = 128, 512; x, y = grid(h, w)
    g = fbm(h, w, 130, 16, 6, 0.65)
    a = (1 - sstep(0.0, 0.9, y + (g - 0.5) * 0.7)) * (0.6 + 0.5 * g) * side_fade(h, w, 0.2, 5)
    add('grime_edge', D(stain_col((0.38, 0.35, 0.3)), np.clip(a, 0, 1), None, 0.9), 'wear', 3.0, 'floor', 'stain', 384, group='edge', anchor='top')


def peel():
    S = 384
    under = lib('plaster_dirty'); conc = lib('concrete_rough'); brick = lib('brick')
    for i in range(3):
        f = blob(S, 200 + i, 0.5, 0.42, 3)
        fl = fbm(S, S, 210 + i, 14, 5, 0.6)
        f1, f2, cid = worley(S, 12, 220 + i)
        cellv = np.random.default_rng(i).random(cid.max() + 1)[cid]
        field = f + (fl - 0.5) * 0.3 + (cellv - 0.5) * 0.12
        hole = sstep(0.0, 0.015, field)
        # flakes around the hole
        src_ = [under, conc, brick][i]
        sc = [1.0, 1.0, 0.8][i]
        uc = tile(src_['c'], S, S, sc, (i * 50, i * 90)); un = tile(src_['n'], S, S, sc, (i * 50, i * 90))
        if i == 0:
            uc = recolor(uc, '#6e685a', 0.5)
        elif i == 1:
            uc = recolor(uc, '#625e56', 0.5)
        else:
            uc = desat(uc, 0.35) * 0.85
        rim = np.exp(-((field + 0.01) / 0.02) ** 2)
        shadow = sstep(0.0, 0.08, field)
        inner_sh = blur(1 - hole, 4) * hole
        paint = solid(S, S, ['#a39c86', '#8e9484', '#a8a294'][i]) * (0.85 + 0.25 * fl[..., None])
        c = mix(paint, uc * (1 - 0.55 * inner_sh[..., None]), hole)
        c = c * (1 - 0.3 * rim * (1 - hole))[..., None]
        hgt = (1 - hole) * 1.0 + rim * 0.8 * (1 - hole)
        n = nblend(nrm(blur(hgt, 1.0), 3.0), nscale(un, 1.2) * np.dstack([hole, hole, np.ones_like(hole)]))
        a = np.maximum(hole, rim * 0.6)
        # chipped satellites
        sat = sstep(0.0, 0.02, field + 0.16 + (fl - 0.5) * 0.2) * sstep(0.72, 0.76, cellv) * sstep(0.03, 0.1, f2 - f1)
        a = np.maximum(a, sat) * edge(S, m=0.04)
        c = np.where((sat > hole)[..., None], uc * 0.9, c)
        add(f'peel{i + 1}', D(c, a, n, 0.9), 'wear', [1.3, 1.0, 1.5][i], 'wall', 'over', 320, group='peel' if i < 2 else 'exposed', hard=0.8)
    # spalled concrete / chipped plaster
    f = blob(S, 240, 0.55, 0.4, 4)
    hole = sstep(0, 0.02, f)
    uc = recolor(tile(conc['c'], S, S, 1.2), '#77736a', 0.4); un = tile(conc['n'], S, S, 1.2)
    depth = sstep(0, 0.25, f)
    c = uc * (1 - 0.5 * (blur(1 - hole, 6) * hole))[..., None]
    add('spall', D(c, hole, nblend(nrm(-blur(depth, 2), 8), nscale(un, 2)), 0.95), 'wear', 0.7, 'any', 'over', 224, hard=0.7)


def scuffs():
    rng = np.random.default_rng(300)
    h, w = 160, 384
    for i in range(2):
        cv = Canvas(w, h, ss=2)
        for _ in range(9 + i * 6):
            x, y = rng.uniform(40, w - 130), rng.uniform(40, h - 40); L = rng.uniform(25, 100); a = rng.normal(0, 0.15 if i == 0 else 0.4)
            bend = rng.normal(0, 8); k = rng.uniform(0.25, 0.8)
            pts = [(x + math.cos(a) * L * t, y + math.sin(a) * L * t + bend * math.sin(t * 3.1)) for t in np.linspace(0, 1, 10)]
            for j in range(rng.integers(2, 7)):
                o = j * rng.uniform(1.2, 2.6); t0 = int(rng.integers(0, 3)); t1 = 10 - int(rng.integers(0, 4))
                cv.line([(px, py + o) for px, py in pts[t0:t1]], k * rng.uniform(0.4, 1), rng.uniform(0.7, 2.2))
        m = blur(cv.out(), 0.7)
        brk = sstep(0.3, 0.7, fbm(h, w, 301 + i, 12, 4, 0.6, aniso=(3, 1)))
        m = np.clip(m * (0.3 + 1.1 * brk), 0, 1)
        m = np.clip(m + blur(m, 8) * 1.2, 0, 0.9) * edge(h, w, 0.12)
        add(f'scuff{i + 1}', D(stain_col((0.3, 0.29, 0.27)), m, None, 0.7), 'wear', 1.2, 'any', 'stain', 320)
    s = acg('Smear005'); a = resize(s['a'], 256, 256)
    a = norm01(a, 5, 99.5) * sstep(-0.2, 0.3, blob(256, 310, 0.7, 0.3)) * edge(256)
    add('smear', D(stain_col((0.38, 0.36, 0.32)), a, None, 0.5), 'wear', 1.2, 'any', 'stain', 224, group='scuff')
    s = acg('Scratches003'); a = resize(s['a'], 256, 256)
    a = np.clip(a * 2.5, 0, 1) * sstep(-0.1, 0.3, blob(256, 311, 0.75, 0.3))
    add('scratches', D('#a9a8a2', a * 0.8, nrm(-a, 2), 0.35), 'wear', 0.8, 'any', 'over', 256, metal=0.6, op=0.7)


def soot():
    S = 320
    f = blob(S, 400, 0.55, 0.4)
    g = fbm(S, S, 401, 6, 6, 0.6)
    x, y = cgrid(S); ang = np.arctan2(y, x)
    rays = noise1(720, 60, 4)[((ang + 3.1416) / 6.2832 * 719).astype(int)]
    a = sstep(-0.4, 0.5, f + (rays - 0.5) * 0.08 + (g - 0.5) * 0.3) * (0.75 + 0.35 * g) * edge(S, m=0.12)
    add('soot1', D(stain_col((0.06, 0.055, 0.05)), np.clip(a, 0, 1), None, 0.95), 'wear', 2.2, 'any', 'stain', 256)
    # plume rising from below
    h, w = 384, 256; x, y = grid(h, w)
    g = fbm(h, w, 410, 5, 6, 0.6, aniso=(1, 2.5))
    width = 0.12 + 0.38 * (1 - y)
    f = 1 - np.abs(x - 0.5 + (g - 0.5) * 0.25) / width
    a = sstep(0, 0.8, f + (g - 0.5) * 0.6) * sstep(0.0, 0.6, y) * (1 - sstep(0.85, 1.0, y)) * edge(h, w, 0.06)
    add('soot2', D(stain_col((0.08, 0.075, 0.07)), np.clip(a * 1.1, 0, 1), None, 0.95), 'wear', 1.6, 'wall', 'stain', 320, anchor='bottom')


def moss():
    s = acg('Moss002'); S = 320
    c = desat(tile(s['c'], S, S, 1.5), 0.55) * 0.62; n = tile(s['n'], S, S, 1.5)
    hh = tile(s['h'], S, S, 1.5) if s['h'] is not None else luma(c)
    hh = norm01(hh)
    f = blob(S, 500, 0.55, 0.5)
    f = f + (fbm(S, S, 501, 10, 5) - 0.5) * 0.4
    a = sstep(-0.05, 0.2, f + (hh - 0.5) * 0.6) * edge(S, m=0.05)
    add('moss1', D(c * (0.7 + 0.3 * sstep(0, 0.3, f))[..., None], a, nblend(n, nrm(blur(a, 3), 4)), 0.95), 'wear', 1.2, 'any', 'over', 256)
    h, w = 160, 448; x, y = grid(h, w)
    c2 = desat(tile(s['c'], h, w, 2.5, (40, 10)), 0.55) * 0.62; n2 = tile(s['n'], h, w, 2.5, (40, 10)); h2 = norm01(tile(s['h'], h, w, 2.5, (40, 10)))
    g = fbm(h, w, 510, 8, 5)
    f = (y - 0.6) * 2 + (g - 0.5) * 1.0 + (h2 - 0.5) * 0.7
    a = sstep(-0.05, 0.35, f) * side_fade(h, w, 0.2, 9)
    add('moss2', D(c2, a, nblend(n2, nrm(blur(a, 3), 4)), 0.95), 'wear', 2.4, 'wall', 'over', 384, anchor='bottom')


def rust():
    s = acg('Rust007')
    # runs from a fixing point
    for i in range(2):
        h, w = 384, 192; rng = np.random.default_rng(600 + i); x, y = grid(h, w)
        a = np.zeros((h, w), np.float32)
        for _ in range(7 + i * 8):
            cx = rng.normal(0.5, 0.06 if i == 0 else 0.2); L = rng.uniform(0.3, 0.95); wd = rng.uniform(0.008, 0.035)
            wob = (noise1(h, 6, int(rng.integers(1e6))) - 0.5)[:, None] * 0.04
            y0 = 0.06 if i == 0 else rng.uniform(0.03, 0.1)
            t = (y - y0) / L
            prof = np.exp(-(((x - cx + wob) / (wd * (1 + t * 0.8))) ** 2)) * sstep(-0.02, 0.03, t) * (1 - sstep(0.3, 1.0, t))
            a = np.maximum(a, prof * rng.uniform(0.5, 1))
        g = fbm(h, w, 610 + i, 10, 5, aniso=(1, 4)); g2 = fbm(h, w, 615 + i, 8, 4)
        if i == 0:
            a = np.maximum(a, (1 - sstep(0.0, 0.1, np.hypot((x - 0.5) * 0.5, (y - 0.08)) + (g2 - 0.5) * 0.08)) * 0.8)
        else:
            a = np.maximum(a, (1 - sstep(0.0, 0.1, np.abs(y - 0.09) + (g2 - 0.5) * 0.08)) * sstep(0.05, 0.3, x) * sstep(0.05, 0.3, 1 - x) * 0.6)
        a = np.clip(a * (0.3 + 1.0 * g), 0, 1) * edge(h, w, 0.03)
        rc = tile(s['c'], h, w, 1.5)
        c = mix(hexc('#4a3324'), hexc('#6a4a32'), g) * (0.7 + 0.6 * norm01(luma(rc)))[..., None]
        add(f'rust{i + 1}', D(c, a * 0.9, None, 0.85), 'wear', 0.6 if i == 0 else 0.9, 'wall', 'over', 320, anchor='top')
    S = 256
    f = blob(S, 620, 0.55, 0.55, 4); g = fbm(S, S, 621, 20, 4)
    a = sstep(0, 0.12, f + (g - 0.5) * 0.3) * edge(S, m=0.05)
    c = desat(tile(s['c'], S, S, 1), 0.4) * 0.8; n = tile(s['n'], S, S, 1)
    halo = sstep(-0.25, 0, f) * 0.35 * edge(S)
    d = D('#5a3018', halo, None, 0.9).over(D(c, a, nblend(n, nrm(blur(a, 1.5), 3)), 0.9))
    add('rust_patch', d, 'wear', 0.7, 'any', 'over', 224, group='corrode')


def build():
    cracks(); stains(); leaks(); damp(); peel(); scuffs(); soot(); moss(); rust()
