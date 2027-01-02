"""Painted and carved detail for the hero props of Merlin's retreat (see hero_wilds.py)."""
import numpy as np
from skin import fbm, ss, hexc, mix, luma


def spiral(x, y, cx, cy, R, turns=3., w=.018):
    dx, dy = x - cx, y - cy; d = np.hypot(dx, dy); a = np.arctan2(dy, dx) / (2 * np.pi)
    pitch = R / turns; f = (d / pitch - a) % 1
    return (1 - ss(w * .5, w, np.minimum(f, 1 - f) * pitch)) * (1 - ss(R * .9, R, d))


def ring(d, r, w): return 1 - ss(w * .5, w, np.abs(d - r))


def carve(c, k, g, depth=.012, dark=.45):
    c['H'][k] -= g * depth; c['C'][k] *= (1 - g * dark)[:, None]; c['R'][k] = np.minimum(1, c['R'][k] + g * .1)


def dolmen(c):
    P, N = c['P'], c['N']
    k = (c['mat'] == 'jamb') & (N[:, 2] > .3) & (P[:, 2] > 0)
    x, y = P[k][:, 0], P[k][:, 1]
    g = np.maximum.reduce([spiral(x, y, 1.75, .95, .26), spiral(x, y, 1.3, .62, .14, 2.5, .014), spiral(-x, y, 1.5, 1.5, .3, 3.5), spiral(-x, y, 1.75, .95, .15, 2.5, .014),
                           spiral(x, y, -.9, 2.85, .2, 3, .016), spiral(-x, y, -.9, 2.85, .2, 3, .016), ring(np.hypot(x, y - 2.85), .16, .02), ring(np.hypot(x, y - 2.85), .07, .02)])
    carve(c, k, g * (.5 + .5 * fbm(P[k] * 8, 2)), .012, .3)
    # lichen in pale rosettes
    k = c['obj'] == 'dolmen'
    l = ss(.66, .72, fbm(P[k] * 6, 3)) * ss(.4, .6, fbm(P[k] * 1.3 + 9, 2))
    c['C'][k] = mix(c['C'][k], hexc('#b0a888'), l * .35)
    # a burnt emblem on the door: a ring, a crescent and rays
    k = (c['mat'] == 'door') & (N[:, 2] > .5)
    x, y = P[k][:, 0] - .7, P[k][:, 1] - 1.72; d = np.hypot(x, y); a = np.arctan2(y, x)
    moon = (1 - ss(.15, .16, d)) * ss(.12, .13, np.hypot(x - .06, y - .04))
    rays = (1 - ss(.1, .25, np.abs(((a / (2 * np.pi) * 12) % 1) - .5))) * ss(.2, .21, d) * (1 - ss(.27, .28, d))
    g = np.maximum.reduce([ring(d, .31, .022), ring(d, .19, .014), moon * .8, rays])
    carve(c, k, g * (.7 + .3 * fbm(P[k] * 20, 2)), .006, .4)


def camp(c):
    P, N, C, E = c['P'], c['N'], c['C'], c['E']
    r = np.hypot(P[:, 0], P[:, 2])
    # soot on the inner faces of the hearth stones
    k = c['mat'] == 'pitstone'
    inward = -(N[k][:, 0] * P[k][:, 0] + N[k][:, 2] * P[k][:, 2]) / np.maximum(r[k], .1)
    C[k] *= (1 - .7 * ss(-.2, .7, inward + (fbm(P[k] * 6, 2) - .5)))[:, None]
    # charred log ends with embers in the cracks; glow is switched on by the view while the fire burns
    k = c['mat'] == 'pitlog'
    ch = 1 - ss(.35, .7, r[k] + (fbm(P[k] * 10, 2) - .5) * .3)
    crack = ss(.55, .7, fbm(P[k] * 28, 3))
    C[k] = mix(C[k], hexc('#1c1612'), ch * .9); C[k] = mix(C[k], hexc('#6a2a14'), crack * ch * .8)
    E[k] = crack * ch * (1 - ss(.2, .55, r[k]))
    k = c['mat'] == 'ash'
    hot = (1 - ss(.15, .6, r[k])) * ss(.4, .65, fbm(P[k] * 14, 3))
    C[k] = mix(mix(C[k], hexc('#6a645e'), ss(.4, .8, r[k]) * .5), hexc('#5a2414'), hot); E[k] = hot
    k = c['mat'] == 'coal'
    hot = ss(.35, .6, fbm(P[k] * 20, 2)); C[k] = mix(C[k], hexc('#7a3016'), hot); E[k] = .3 + hot * .7
    k = c['mat'] == 'pot'
    C[k] *= (.45 + .55 * ss(.4, .9, P[k][:, 1]))[:, None]
    k = c['mat'] == 'stew'
    C[k] = mix(C[k], hexc('#4a4a20'), ss(.4, .7, fbm(P[k] * 12, 3)))
    # hammered gong: bright boss and rim, dark patina between
    k = c['mat'] == 'gong'
    d = np.hypot(P[k][:, 0], P[k][:, 1] - 1.15); ham = fbm(P[k] * 30, 2)
    dark = ss(.14, .22, d) * (1 - ss(.44, .5, d))
    C[k] = mix(C[k], hexc('#3a2c1c'), dark * (.55 + .3 * ham)); c['H'][k] += (ham - .5) * .004 + np.sin(d * 300) * .0003
    c['R'][k] = mix(c['R'][k], .6, dark * .6)
    # twin curls painted on the drum skin
    k = (c['mat'] == 'drum') & (N[:, 1] > .7)
    x, y = P[k][:, 0], P[k][:, 2]; d = np.hypot(x, y); R = .24
    top = np.hypot(x, y - R / 2) < R / 2; bot = np.hypot(x, y + R / 2) < R / 2
    half = np.where(top, True, np.where(bot, False, x > 0)) & (d < R)
    g = np.maximum(half * .75, ring(d, R, .014))
    g = np.maximum(g * (1 - spiral(x, y, 0, R / 2, R * .4, 2, .012)), spiral(x, y, 0, -R / 2, R * .4, 2, .012) * .8)
    g = np.maximum(g, ring(d, .3, .01))
    C[k] = mix(C[k] * (1 - .25 * ss(.2, .35, d))[:, None], hexc('#5a2a18'), g * (.7 + .3 * fbm(P[k] * 20, 2)))
    # woven rug
    k = c['mat'] == 'rug'
    d = r[k]; a = np.arctan2(P[k][:, 2], P[k][:, 0]); l = luma(C[k]) / max(luma(C[k]).mean(), .05)
    col = np.tile(hexc('#6e3448'), (len(d), 1))
    zig = np.abs(((a / (2 * np.pi) * 24) % 1) - .5) * .16
    col = mix(col, hexc('#b88a3c'), ((np.abs(d - .78 - zig) < .025) | (np.abs(d - 1.02) < .02) | (np.abs(d - .6) < .015)) * 1.)
    col = mix(col, hexc('#34506a'), ((d > .9) & (d < .99)) * 1.)
    col = mix(col, hexc('#c8b088'), ((d > .64) & (d < .72) & (((a / (2 * np.pi) * 40) % 1) < .5)) * .8)
    C[k] = np.clip(col * l[:, None], 0, 1)
    k = c['mat'] == 'rings'
    rr = np.sin(r[k] * 160 + fbm(P[k] * 8, 2) * 8) * .5 + .5; C[k] *= (.78 + .25 * rr)[:, None]; c['H'][k] += rr * .002
    k = c['mat'] == 'cap'
    sp = ss(.68, .74, fbm(P[k] * 40, 2)); C[k] = mix(C[k], hexc('#e8dcc0'), sp * .6)
    k = c['mat'] == 'pages'
    C[k] *= (.85 + .15 * np.sin(P[k][:, 1] * 900))[:, None]


def raid(c):
    P, N, C = c['P'], c['N'], c['C']
    k = (c['mat'] == 'score') & (N[:, 2] > .5)
    x = np.abs(P[k][:, 0]) - .152; y = P[k][:, 1] - .92; y = y / np.cos(.28)
    row = (y - .03) / .052; f = row % 1; inside = (np.abs(x) < .12) & (row > 0) & (row < 5)
    staff = (f < .5) & (((f * 10) % 1) < .3)
    cell = np.floor(x * 60); hsh = np.sin(cell * 12.9 + np.floor(row) * 78.2) * 43758.5; hsh -= np.floor(hsh)
    note = (np.abs((x * 60) % 1 - .5) < .3) & (np.abs(f - hsh * .45) < .07)
    ink = (inside & (staff | note)) * 1.
    C[k] = mix(C[k], hexc('#2a2018'), ink * .7)
    # soot toward the muzzle
    k = c['mat'] == 'barrel'
    C[k] *= (1 - .5 * ss(.9, 1.25, P[k][:, 2]))[:, None]
    k = c['mat'] == 'coins'
    q = P[k] * 14; i = np.floor(q); f = q - i - .5; d = np.hypot(f[:, 0], f[:, 2])
    coin = 1 - ss(.35, .45, d); C[k] *= (.55 + .5 * coin)[:, None]; c['H'][k] += coin * .01
