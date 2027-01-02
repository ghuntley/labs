"""Street decals: oil, tyre marks, gum, manholes, drains, patches, road markings, litter."""
import math
import numpy as np
from decalkit import *
from decals_wear import blob, stain_col, side_fade, crack_paths, draw_cracks, crack_decal
from decals_hard import Plate, grate, hatch


def oil():
    S = 320
    for i in range(2):
        rng = np.random.default_rng(700 + i)
        f = blob(S, 700 + i, 0.5, 0.4)
        g = fbm(S, S, 710 + i, 6, 6)
        core = sstep(-0.1, 0.25, f)
        cv = Canvas(S, S)
        for _ in range(40):
            a_, d_ = rng.uniform(0, 6.28), abs(rng.normal(0, 0.35)) * S / 2 + S * 0.12
            if d_ < S * 0.46:
                cv.ell(S / 2 + math.cos(a_) * d_, S / 2 + math.sin(a_) * d_, rng.uniform(2, 9), c=rng.uniform(0.5, 1))
        drops = blur(cv.out(), 1.2)
        a = np.clip(np.maximum(core * (0.6 + 0.5 * g), drops * (0.9 if i else 0.5)), 0, 1) * edge(S)
        # faint thin-film tint
        film = fbm(S, S, 720 + i, 5, 4) * 9
        tint = np.dstack([np.sin(film), np.sin(film + 2.1), np.sin(film + 4.2)]) * 0.5 + 0.5
        col = np.array([0.1, 0.095, 0.09], np.float32) + tint * 0.06 * sstep(0.1, 0.4, f)[..., None]
        add(f'oil{i + 1}', D(to_srgb(col), a, nrm(blur(a, 4), 1.5), mix(np.full_like(a, 0.6), np.full_like(a, 0.18), sstep(0.3, 0.9, a))), 'city', 1.6 - 0.5 * i, 'floor', 'gloss', 256, gloss=0.7)
    # standing water
    f = blob(S, 730, 0.6, 0.35, 3)
    wet = sstep(-0.12, 0.05, f); pool = sstep(0.04, 0.1, f)
    add('puddle', D(stain_col((0.5, 0.5, 0.5)), np.clip(wet * 0.6 + pool * 0.4, 0, 1) * edge(S), nrm(fbm(S, S, 731, 8, 3), 0.6), mix(np.full_like(f, 0.4), np.full_like(f, 0.04), pool)), 'city', 2.4, 'floor', 'gloss', 256, gloss=1.0)


def tyres():
    t = acg('TireTracks001'); tr = norm01(t['h'] if t['h'] is not None else luma(t['c']))
    tread = 1 - sstep(0.35, 0.6, tr)  # 256 x 1024, runs along x
    for i, bend in enumerate([0.0, 0.22]):
        w, h = 640, 256 if bend else 160
        x, y = grid(h, w)
        g = fbm(h, w, 740 + i, 10, 5, aniso=(4, 1))
        a = np.zeros((h, w), np.float32)
        lanes = [(0.5, 0.3)] if not bend else [(0.5, 0.16)]
        for cy, wd in lanes:
            c = cy + bend * np.sin(x * 2.6) - bend * 0.5
            v = (y - c) / wd + 0.5
            inside = sstep(0, 0.08, v) * sstep(0, 0.08, 1 - v)
            ti = (np.clip(v, 0, 0.999) * 255).astype(int); tj = ((x * 1.6 % 1) * 1023).astype(int)
            pat = tread[ti, tj]
            streak = noise1(h, 60, 5 + i)[:, None]
            a = np.maximum(a, inside * (0.45 + 0.35 * pat + 0.3 * streak))
        a = a * sstep(0, 0.3, x) * sstep(0, 0.25, 1 - x) * (0.5 + 0.7 * g)
        add(f'tyre{i + 1}', D(stain_col((0.15, 0.15, 0.15)), np.clip(a, 0, 0.95), None, 0.6), 'city', 4.5, 'floor', 'stain', 448, op=0.8)


def gum():
    for i, sid in enumerate(['ChewingGum001', 'ChewingGum002']):
        d = scan(sid).crop((100, 100, 700, 700))
        h, w = d.shape
        m = sstep(-0.1, 0.2, blob(h, 750 + i, 0.8, 0.3, m=w))
        l = norm01(luma(d.c))
        c = mix(hexc('#2b2a28'), hexc('#6e6a62'), l * (0.5 if i == 0 else 0.9))
        add(f'gum{i + 1}', D(c, d.a * m, d.n, 0.55), 'city', 1.1, 'floor', 'over', 256, op=0.9)


def covers():
    for i, (sid, k) in enumerate([('ManholeCover001', 1.0), ('ManholeCover006', 1.5), ('ManholeCover009', 0.8)]):
        d = scan(sid).crop()
        d.c = np.clip(desat(d.c, 0.3) * k, 0, 1)
        d.r = np.clip(d.r * 0.9 + 0.1, 0.3, 1)
        add(f'manhole{i + 1}', d, 'city', 0.85, 'floor', 'over', 288, metal=0.5, hard=1, layer=1)
    d = scan('ManholeCover011').crop(); d.c = d.c * 0.8
    add('manhole_sq', d, 'city', 1.0, 'floor', 'over', 256, group='cover', metal=0.2, hard=1, spin=0, layer=1)
    add('drain1', grate(320, 200, 9, 2, '#4a4744', 3, rust=0.5, grime=0.8), 'city', 0.8, 'floor', 'over', 256, metal=0.5, hard=1, spin=0, layer=1)
    add('drain2', grate(224, 224, 6, 6, '#55524c', 4, round_=True, rust=0.4, grime=0.8, bar=7), 'city', 0.4, 'floor', 'over', 192, metal=0.5, hard=1, layer=1)
    add('grate_walk', grate(384, 256, 16, 6, '#4c4a46', 5, frame=14, bar=5, rust=0.5, grime=0.7), 'city', 1.5, 'floor', 'over', 320, group='grate', metal=0.5, hard=1, spin=0, layer=1)
    add('cover_plate', hatch(320, 224, '#5a5650', 6, kind=2, rust=0.45, grime=0.7), 'city', 1.2, 'floor', 'over', 256, group='cover', metal=0.6, hard=1, spin=0, layer=1)


def patches():
    for i, p in enumerate(pieces('AsphaltDamageSet001', 3, 8000, 10)):
        p.c = desat(p.c, 0.5) * 0.55
        add(f'patch{i + 1}', p, 'city', [2.2, 1.6, 1.2][i], 'floor', 'over', [320, 256, 224][i], op=0.9)
    for i, p in enumerate(pieces('AsphaltDamageSet002', 2, 8000, 10)):
        p.c = desat(p.c, 0.45) * 0.7
        add(f'pothole{i + 1}', p, 'city', 1.1 - 0.2 * i, 'floor', 'over', 256, hard=0.8)
    # tar snakes
    rng = np.random.default_rng(760)
    segs = crack_paths(rng, 512, 256, (20, 128), 0.0, 600, 9, wander=0.3, branch=0.03)
    m = blur(draw_cracks(512, 256, segs), 1.5)
    add('tar', D('#1c1c1c', sstep(0.2, 0.6, m) * 0.92, nrm(blur(m, 2), 3), 0.35), 'city', 3.5, 'floor', 'over', 384, group='patch')


def worn(a, seed, k=0.5):
    h, w = a.shape
    g = fbm(h, w, seed, 6, 6, 0.6); f = fbm(h, w, seed + 1, 48, 3)
    return a * sstep(0.25, 0.45, g * 0.6 + f * 0.4 + (0.5 - k) * 0.6 + 0.1)


def paint(a, col, seed, k=0.45):
    h, w = a.shape
    asp = lib('asphalt'); n = tile(asp['n'], h, w, max(h, w) / 300)
    g = fbm(h, w, seed + 5, 8, 5)
    m = worn(a, seed, k)
    c = solid(h, w, col) * (0.75 + 0.3 * g)[..., None]
    return D(c, m * 0.92, nblend(nrm(blur(m, 1), 1.5), nscale(n, 0.8)), 0.7)


WHITE, YELLOW = '#c4c1b6', '#b08f40'


def markings():
    # lines run along x; the placer turns them along the road
    w, h = 512, 48; x, y = grid(h, w)
    ln = sstep(0.1, 0.16, y) * sstep(0.1, 0.16, 1 - y) * sstep(0, 0.01, x) * sstep(0, 0.01, 1 - x)
    add('line_white', paint(ln, WHITE, 800), 'city', 3.0, 'floor', 'over', 448, group='line', spin=0, strip=1)
    add('line_yellow', paint(ln, YELLOW, 801), 'city', 3.0, 'floor', 'over', 448, group='line', spin=0, strip=1)
    w, h = 512, 112; x, y = grid(h, w)
    two = (sstep(0.06, 0.09, y) * (1 - sstep(0.36, 0.39, y)) + sstep(0.61, 0.64, y) * (1 - sstep(0.91, 0.94, y))) * sstep(0, 0.01, x) * sstep(0, 0.01, 1 - x)
    add('line_double', paint(two, YELLOW, 802), 'city', 3.0, 'floor', 'over', 448, group='line', spin=0, strip=1)
    # zebra crossing: bars across x
    w, h = 512, 256; cv = Canvas(w, h)
    for i in range(6):
        cv.rect(12 + i * 84, 8, 12 + i * 84 + 52, h - 8)
    add('crosswalk', paint(cv.out(), WHITE, 803, 0.5), 'city', 6.0, 'floor', 'over', 448, group='crossing', spin=0)
    cv = Canvas(160, 400); cv.poly([(80, 8), (150, 150), (104, 150), (104, 392), (56, 392), (56, 150), (10, 150)])
    add('arrow', paint(cv.out(), WHITE, 804), 'city', 1.1, 'floor', 'over', 320, spin=0)
    cv = Canvas(384, 192); cv.text(192, 96, 'STOP', 190, kind='bold', fit=360, squeeze=0.62)
    add('road_stop', paint(cv.out(), WHITE, 805), 'city', 2.6, 'floor', 'over', 320, group='roadtext', spin=0)
    cv = Canvas(384, 128); cv.text(192, 64, 'NO PARKING', 110, kind='bold', fit=370, squeeze=0.6)
    add('road_noparking', paint(cv.out(), YELLOW, 806), 'city', 3.0, 'floor', 'over', 320, group='roadtext', spin=0)
    # hatched keep-clear box
    w, h = 384, 256; x, y = grid(h, w); X, Y = x * w, y * h
    border = ((np.minimum(np.minimum(X, w - X), np.minimum(Y, h - Y)) < 16) & (np.minimum(np.minimum(X, w - X), np.minimum(Y, h - Y)) > 4)).astype(np.float32)
    diag = (((X + Y) % 64) < 14).astype(np.float32) * ((X > 10) & (X < w - 10) & (Y > 10) & (Y < h - 10))
    add('keep_clear', paint(blur(np.maximum(border, diag), 0.7), YELLOW, 807), 'city', 3.0, 'floor', 'over', 320, group='roadbox', spin=0)
    # utility spray marks
    cv = Canvas(256, 256); rng = np.random.default_rng(8)
    cv.line([(40, 150), (210, 140)], 1, 9); cv.line([(180, 115), (212, 140), (182, 168)], 1, 9)
    cv.line(spline([(70, 60), (60, 100), (85, 70), (95, 105), (120, 65)]), 1, 8); cv.ell(160, 85, 20, outline=1, width=7)
    m = blur(cv.out(), 2.2)
    add('spray_mark', D('#b5532e', np.clip(m * 1.2, 0, 0.85) * (0.6 + 0.4 * fbm(256, 256, 9, 20, 3)), None, 0.8), 'city', 1.0, 'floor', 'over', 192, group='spraymark')


def scatter_pieces(ps, S, n, seed, scale=(0.15, 0.3), spread=0.3, grade=None):
    """Compose a loose cluster of cut-out pieces."""
    rng = np.random.default_rng(seed)
    out = D('#000000', np.zeros((S, S), np.float32), None, 0.9)
    for i in range(n):
        p = ps[int(rng.integers(len(ps)))].fit(int(S * rng.uniform(*scale)))
        ang = rng.uniform(0, 360)
        def R(a, order=1):
            return ndimage.rotate(a, ang, reshape=True, order=order, mode='constant')
        c = dilate(p.c, p.a)
        if grade:
            c = grade(c, rng)
        a = np.clip(R(p.a), 0, 1); c = R(c); nn = R(p.n); r = R(p.r)
        t = math.radians(ang); cs, sn = math.cos(t), math.sin(t)
        nn = np.dstack([nn[..., 0] * cs - nn[..., 1] * sn, nn[..., 0] * sn + nn[..., 1] * cs, np.maximum(nn[..., 2], 0.3)])
        ph_, pw_ = a.shape
        cx = int(np.clip(S / 2 + rng.normal(0, spread * S * 0.6), pw_ / 2 + 2, S - pw_ / 2 - 2)); cy = int(np.clip(S / 2 + rng.normal(0, spread * S * 0.6), ph_ / 2 + 2, S - ph_ / 2 - 2))
        y0, x0 = cy - ph_ // 2, cx - pw_ // 2
        sl = (slice(y0, y0 + ph_), slice(x0, x0 + pw_))
        sub = D(out.c[sl], out.a[sl], out.n[sl], out.r[sl])
        sh = D('#0a0908', blur(np.roll(a, (2, 2), (0, 1)), 2) * 0.5, None, 0.9)
        sub = sub.over(sh).over(D(c, a, nn, r))
        out.c[sl], out.a[sl], out.n[sl], out.r[sl] = sub.c, sub.a, sub.n, sub.r
    return out


def litter():
    leaves = pieces('LeafSet030', 8, 2000, 2) + pieces('LeafSet011', 4, 2000, 2)
    for p in leaves:
        p.r = np.full_like(p.r, 0.75)
    g = lambda c, rng: np.clip(desat(c, 0.45) * rng.uniform(0.55, 0.9), 0, 1)
    add('leaves1', scatter_pieces(leaves, 384, 26, 1, (0.1, 0.17), 0.4, g), 'city', 1.6, 'floor', 'over', 320, layer=2)
    add('leaves2', scatter_pieces(leaves, 320, 9, 2, (0.16, 0.24), 0.4, g), 'city', 1.0, 'floor', 'over', 256, layer=2)
    card = pieces('CardboardSet001', 10, 3000, 2)
    for p in card:
        p.r = np.full_like(p.r, 0.9)
    g2 = lambda c, rng: np.clip(desat(c, 0.3) * rng.uniform(0.7, 1.0), 0, 1)
    add('scraps', scatter_pieces(card, 320, 7, 3, (0.14, 0.3), 0.4, g2), 'city', 1.2, 'floor', 'over', 256, group='litter', layer=2)
    # grit and cigarette ends along a kerb
    rng = np.random.default_rng(4); S = 320
    cv = Canvas(S, S, '#000000'); al = Canvas(S, S)
    for _ in range(420):
        x, y = rng.normal(S / 2, S * 0.17, 2)
        if 6 < x < S - 6 and 6 < y < S - 6:
            r = rng.uniform(0.6, 2.6) * (2 if rng.random() < 0.05 else 1); v = rng.uniform(0.15, 0.5)
            cv.ell(x, y, r, r * rng.uniform(0.6, 1), (v, v * 0.95, v * 0.88)); al.ell(x, y, r, r * 0.8)
    for _ in range(9):
        x, y = rng.normal(S / 2, S * 0.14, 2); a = rng.uniform(0, 6.28); dx, dy = math.cos(a) * 7, math.sin(a) * 7
        cv.line([(x, y), (x + dx, y + dy)], '#b9b3a5', 3.2); cv.line([(x, y), (x + dx * 0.5, y + dy * 0.5)], '#a8743c', 3.4); al.line([(x, y), (x + dx, y + dy)], 1, 3.2)
    a = al.out()
    add('grit', D(cv.out(), a, nrm(blur(a, 1), 2), 0.9), 'city', 1.2, 'floor', 'over', 256, group='litter', layer=2)


def build():
    oil(); tyres(); gum(); covers(); patches(); markings(); litter()
