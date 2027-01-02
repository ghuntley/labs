"""Technical decals: vents, grilles, hatches, seams, rivets, stencils, hazard stripes, signs."""
import math
import numpy as np
from decalkit import *
from decals_wear import blob, stain_col
from decals_hard import Plate, louvre, grate, hatch, round_hatch
from decals_city import worn


def fixtures():
    K = dict(hard=1, spin=0, layer=1)
    add('vent1', louvre(320, 200, 8, '#7c7e78', 11, grime=0.6), 'tech', 0.6, 'wall', metal=0.3, px=256, **K)
    add('vent2', louvre(256, 256, 10, '#a8a69c', 12, grime=0.4, wear=0.3), 'tech', 0.45, 'any', metal=0.1, px=224, **K)
    add('vent3', louvre(384, 128, 22, '#55585a', 13, frame=12, vertical=True, grime=0.7, rust=0.3), 'tech', 0.9, 'wall', metal=0.5, px=320, **K)
    # ceiling diffuser
    S = 256; P = Plate(S, S, '#a9a79e', 0.5); c = S / 2
    P.set(P.box(8, 8, S - 8, S - 8, 3), 4, 3)
    for i in range(4):
        o = 26 + i * 24
        P.hole(P.box(o, o, S - o, S - o, 2), 8, '#1a1a1a')
        P.set(P.box(o + 9, o + 9, S - o - 9, S - o - 9, 2), 5, 6, '#a9a79e', 0.5); P.void *= 1 - P.m(P.box(o + 9, o + 9, S - o - 9, S - o - 9, 2))
    add('diffuser', P.finish(14, grime=0.5, wear=0.1), 'tech', 0.6, 'ceil', metal=0.2, px=224, **K)
    # round fan grille
    P = Plate(S, S, '#5c5f60', 0.5)
    P.set(P.box(8, 8, S - 8, S - 8, 10), 4, 3); P.hole(P.circ(c, c, 100), 10)
    ang = np.arctan2(P.y - c, P.x - c); rr = np.hypot(P.x - c, P.y - c)
    blade = ((np.sin(ang * 5 + rr * 0.03) > 0.2) & (rr < 96)).astype(np.float32)
    P.c = mix(P.c, hexc('#2c2e30'), blur(blade, 1))
    ring = np.minimum(np.abs((rr % 16) - 8) - 1.6, 99); ring = np.maximum(ring, rr - 100)
    spoke = np.maximum(np.minimum(np.abs(P.x - c), np.abs(P.y - c)) - 2.5, rr - 102)
    g = np.minimum(np.minimum(ring, spoke), P.circ(c, c, 18))
    P.set(g, 6, 1.5, '#6a6c6c', 0.45); P.void *= 1 - P.m(g)
    for sx in (24, S - 24):
        for sy in (24, S - 24):
            P.screw(sx, sy, 5, kind=1)
    add('fan', P.finish(15, grime=0.6), 'tech', 0.6, 'any', metal=0.5, px=224, group='vent', **K)
    add('grate1', grate(320, 320, 12, 3, '#5a5c5c', 16, bar=6, grime=0.7), 'tech', 0.9, 'floor', metal=0.6, px=256, **K)
    add('grate2', grate(384, 128, 24, 1, '#6a6a66', 17, frame=10, bar=5, grime=0.7), 'tech', 1.2, 'floor', metal=0.6, px=320, **K)
    add('hatch1', hatch(256, 320, '#8a8c84', 18, 0, grime=0.5), 'tech', 0.6, 'wall', metal=0.2, px=288, **K)
    add('hatch2', hatch(288, 288, '#5e6466', 19, 1, grime=0.7, rust=0.25), 'tech', 0.8, 'any', metal=0.6, px=256, **K)
    add('hatch3', hatch(256, 320, '#6c7468', 20, 3, grime=0.6), 'tech', 0.55, 'wall', metal=0.3, px=288, **K)
    add('hatch4', round_hatch(288, '#62666a', 21, grime=0.7, rust=0.2), 'tech', 0.9, 'any', metal=0.6, px=256, **K)
    # small access panel, plain
    P = Plate(192, 192, '#b0aea4', 0.6)
    P.set(P.box(8, 8, 184, 184, 3), 2, 2); P.groove(np.abs(P.box(20, 20, 172, 172, 2)) - 1.2, 4, 0.7); P.screw(150, 96, 7)
    add('access', P.finish(22, grime=0.3, wear=0.2, shadow=0.3), 'tech', 0.4, 'any', px=160, **K)


def seams():
    # a single groove running along x, fading at the ends only slightly
    w, h = 512, 32; x, y = grid(h, w); Y = (y - 0.5) * h
    prof = -np.exp(-(Y / 2.2) ** 2) * 3 - np.exp(-(Y / 7) ** 2) * 0.8
    ends = sstep(0, 0.01, x) * sstep(0, 0.01, 1 - x)
    a = np.clip(np.exp(-(Y / 6) ** 2) * 1.3, 0, 1) * ends
    mult = 1 - 0.8 * np.exp(-(Y / 1.8) ** 2)
    dirt = fbm(h, w, 5, 30, 3)
    add('seam', D(to_srgb(np.dstack([mult] * 3)), a * (0.8 + 0.2 * dirt), nrm(prof, 1.6), 0.8), 'tech', 2.0, 'any', 'stain', 512, relief=1, spin=0, strip=1)
    # riveted lap seam
    w, h = 512, 64; P = Plate(w, h, '#77797a', 0.45)
    P.set(P.box(-10, 10, w + 10, 54), 3, 3); P.groove(P.box(-10, 31, w + 10, 33), 3, 0.7)
    for i in range(16):
        P.screw(16 + i * 32, 20, 4.5, kind=2); P.screw(16 + i * 32, 44, 4.5, kind=2)
    add('seam_rivet', P.finish(6, grime=0.6, shadow=0.3), 'tech', 2.0, 'any', metal=0.6, px=512, group='seam', spin=0, strip=1)
    # weld bead
    w, h = 512, 40; x, y = grid(h, w); X, Y = x * w, (y - 0.5) * h
    bead = np.exp(-(Y / 6) ** 2); rip = 0.5 + 0.5 * np.sin((X + np.abs(Y) * 0.8) * 0.9)
    hgt = bead * (4 + rip * 1.5)
    heat = np.exp(-(Y / 13) ** 2)
    c = mix(hexc('#4a4038'), hexc('#77736c'), bead * (0.7 + 0.3 * rip))
    add('weld', D(c, np.clip(bead * 2 + heat * 0.35, 0, 1) * sstep(0, 0.02, x) * sstep(0, 0.02, 1 - x), nrm(hgt, 1.2), 0.5), 'tech', 1.5, 'any', metal=0.6, px=512, group='seam', spin=0, strip=1)
    # panel outline
    for i, (w, h) in enumerate([(384, 256), (256, 384)]):
        P = Plate(w, h)
        d = P.box(10, 10, w - 10, h - 10, 10)
        if i == 1:
            d = np.minimum(P.box(10, 10, w - 10, 150, 8), P.box(10, 160, w - 10, h - 10, 8))
        z = -np.exp(-(d / 1.8) ** 2) * 3
        a = np.clip(np.exp(-(d / 5) ** 2) * 1.3, 0, 1); mult = 1 - 0.8 * np.exp(-(d / 1.5) ** 2)
        for cx in (26, w - 26):
            for cy in ((26, h - 26) if i == 0 else (26, 134, 176, h - 26)):
                r = np.hypot(P.x - cx, P.y - cy); b = np.sqrt(np.clip(1 - (r / 5) ** 2, 0, 1))
                z = z + b * 4; ring = np.exp(-((r - 5.5) / 1.2) ** 2)
                a = np.maximum(a, sstep(8, 6, r)); mult = np.minimum(mult, 1 - 0.7 * ring)
        add(f'panel{i + 1}', D(to_srgb(np.dstack([mult] * 3)), a, nrm(z, 1.6), 0.7), 'tech', 1.2 if i == 0 else 0.8, 'any', 'stain', 384, relief=1, spin=0, hard=1)


def stencil_text(lines, w, h, col, seed, kind='heavy', wear=0.35):
    cv = Canvas(w, h); n = len(lines); lh = h / n
    for i, (t, k) in enumerate(lines):
        px = lh * 1.05 * k; cy = lh * (i + 0.5)
        cv.text(w / 2, cy, t, px, 1, kind, fit=w - 16, squeeze=0.85)
    m = cv.out()
    # stencil bridges
    X = np.arange(w)[None, :]
    m = m * (1 - 0.0 * X)
    for i in range(n):
        yb = int(lh * (i + 0.5)); m[yb - 1:yb + 1] *= 0.15
    return D(col, worn(blur(m, 0.6), seed, wear) * 0.9, None, 0.7)


def markings():
    K = dict(spin=0, layer=2)
    add('st_danger', stencil_text([('DANGER', 1.0), ('HIGH VOLTAGE', 0.6)], 384, 160, '#b8962e', 31), 'tech', 0.9, 'wall', px=320, group='stencil_ind', **K)
    add('st_nostep', stencil_text([('NO STEP', 1.0)], 384, 96, '#c4c0b4', 32), 'tech', 0.8, 'any', px=320, group='stencil_ind', **K)
    add('st_bay', stencil_text([('BAY 07', 1.0)], 384, 128, '#c4c0b4', 33), 'tech', 1.4, 'any', px=320, group='stencil_ind', **K)
    add('st_coolant', stencil_text([('COOLANT', 1.0), ('LINE 4-B  >>', 0.7)], 384, 144, '#b9b6a8', 34, 'monob'), 'tech', 0.7, 'wall', px=320, group='stencil_ship', **K)
    add('st_deck', stencil_text([('DECK C', 1.0), ('MK III  No 34', 0.6)], 384, 160, '#bdb8a6', 35, 'monob'), 'tech', 0.8, 'wall', px=320, group='stencil_ship', **K)
    add('st_purge', stencil_text([('MANUAL PURGE', 0.8), ('VENT 12', 1.0)], 384, 144, '#a8452e', 36, 'monob'), 'tech', 0.7, 'wall', px=320, group='stencil_ship', **K)
    # hazard stripes
    w, h = 512, 64; x, y = grid(h, w); X, Y = x * w, y * h
    s = sstep(0.48, 0.52, np.abs(((X + Y) / 64) % 1 - 0.5) * 2)
    c = mix(hexc('#1c1b19'), hexc('#b8922a'), s)
    a = ((Y > 4) & (Y < h - 4) & (X > 2) & (X < w - 2)).astype(np.float32)
    g = fbm(h, w, 40, 12, 5)
    add('hazard', D(c * (0.75 + 0.3 * g)[..., None], worn(a, 41, 0.35), nrm(blur(a, 1), 1), 0.6), 'tech', 2.0, 'any', px=448, strip=1, **K)
    # floor tape
    w, h = 512, 32; x, y = grid(h, w)
    a = ((y > 0.15) & (y < 0.85) & (x > 0.005) & (x < 0.995)).astype(np.float32)
    add('tape_line', D(solid(h, w, '#b09030') * (0.8 + 0.25 * fbm(h, w, 42, 16, 4))[..., None], worn(a, 43, 0.3), nrm(blur(a, 1), 1), 0.55), 'tech', 2.5, 'floor', px=448, strip=1, **K)


def sign(w, h, bg, draw, seed, r=8, screws=True):
    cv = Canvas(w, h, bg); draw(cv)
    P = Plate(w, h); d = P.box(4, 4, w - 4, h - 4, r)
    P.set(d, 2, 2)
    c = cv.out(); g = fbm(h, w, seed, 5, 5)
    c = desat(c, 0.2) * (0.85 + 0.18 * g)[..., None]
    P.c = c; P.r[:] = 0.4
    if screws:
        for sx, sy in ((14, 14), (w - 14, 14), (14, h - 14), (w - 14, h - 14)):
            P.screw(sx, sy, 3.5)
    return P.finish(seed, grime=0.35, wear=0.4, shadow=0.4)


def signs():
    K = dict(spin=0, hard=1, layer=2, group='sign')

    def warn(cv):
        cv.poly([(128, 22), (226, 190), (30, 190)], '#1c1b19'); cv.poly([(128, 44), (206, 178), (50, 178)], '#c9a02c')
        cv.poly([(138, 78), (104, 134), (126, 134), (116, 170), (154, 118), (132, 118)], '#1c1b19')
        cv.text(128, 222, 'HIGH VOLTAGE', 30, '#1c1b19', 'bold', fit=210, squeeze=0.85)
    add('sign_voltage', sign(256, 256, '#c9c5b8', warn, 51), 'tech', 0.3, 'wall', px=192, **K)

    def exit_(cv):
        cv.text(150, 64, 'EXIT', 84, '#d8d8cc', 'bold', fit=170); cv.poly([(250, 50), (280, 50), (280, 30), (310, 64), (280, 98), (280, 78), (250, 78)], '#d8d8cc')
    add('sign_exit', sign(320, 128, '#2f6a48', exit_, 52, screws=False), 'tech', 0.45, 'wall', px=256, **K)

    def noent(cv):
        cv.rect(4, 4, 316, 70, '#8e2a22'); cv.text(160, 38, 'RESTRICTED', 44, '#dcd8cc', 'bold', fit=270, squeeze=0.85)
        cv.text(160, 108, 'AUTHORISED', 36, '#1c1b19', 'bold', fit=270, squeeze=0.85); cv.text(160, 152, 'PERSONNEL ONLY', 36, '#1c1b19', 'bold', fit=270, squeeze=0.85)
    add('sign_restricted', sign(320, 192, '#cfcbbf', noent, 53), 'tech', 0.45, 'wall', px=256, **K)

    def nosmoke(cv):
        cv.rect(60, 118, 180, 138, '#1c1b19'); cv.rect(186, 118, 198, 138, '#1c1b19')
        cv.ell(128, 128, 88, outline='#9a2a22', width=18); cv.line([(68, 68), (188, 188)], '#9a2a22', 18, False)
    add('sign_nosmoking', sign(256, 256, '#cfcbbf', nosmoke, 54), 'tech', 0.25, 'wall', px=160, **K)

    def plate(cv):
        rng = np.random.default_rng(5)
        cv.text(128, 30, 'HOVERCRAFT SYSTEMS', 20, '#22252a', 'monob', fit=210); cv.rect(20, 46, 236, 48, '#22252a')
        for i, t in enumerate(['SER  7203-114', 'MAX  4.2 MPa', 'INSP 03 / 91', 'LOAD 850 kg']):
            cv.text(28, 66 + i * 22, t, 17, '#22252a', 'mono', 'lm', fit=200)
    add('sign_plate', sign(256, 160, '#9a9c9a', plate, 55, r=6), 'tech', 0.3, 'wall', px=192, metal=0.4, **{**K, 'group': 'plate'})

    # gaffer tape strips and a taped X
    ps = pieces('Tape005', 4, 3000, 2)
    p = ps[0]; p.c = desat(p.c, 0.8) * 0.9; p.r = np.full_like(p.r, 0.6)
    if p.shape[0] > p.shape[1]:
        p = p.rot(1)
    add('tape', p, 'tech', 0.3, 'any', px=192, layer=2)


def build():
    fixtures(); seams(); markings(); signs()
