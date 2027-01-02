"""Per-model projection and painted markings."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from fetch import CACHE

FONT = f'{CACHE}/fonts/Barlow-SemiBold.ttf'


def text_mask(txt, h=128):
    f = ImageFont.truetype(FONT, h)
    b = f.getbbox(txt); im = Image.new('L', (b[2] - b[0] + 8, b[3] - b[1] + 8)); ImageDraw.Draw(im).text((4 - b[0], 4 - b[1]), txt, 255, f)
    return np.asarray(im, np.float32) / 255


def stamp(c, sel, a, b, mask, height, color):
    """Paint mask centred at a=b=0 with given height in metres."""
    H, W = mask.shape; width = height * W / H
    x = ((a / width + .5) * W).astype(int); y = ((.5 - b / height) * H).astype(int)
    ok = sel & (x >= 0) & (x < W) & (y >= 0) & (y < H)
    i = np.nonzero(ok)[0]; t = mask[y[i], x[i]][:, None]
    c['alb'][i] = c['alb'][i] * (1 - t) + np.array(color, np.float32) * t


def is_(c, *names): return np.isin(c['mid'], [c['mats'].index(n) for n in names if n in c['mats']])


def cyl_y(p, n, u, v, ax, part, r0=3.0):
    side = np.abs(n[:, 1]) < .8
    return np.where(side, np.arctan2(p[:, 0], p[:, 2]) * r0, u), np.where(side, p[:, 1], v), np.where(side, 5, ax)


def cyl_z(p, n, u, v, ax, part, r0=4.0):
    side = np.abs(n[:, 2]) < .8
    return np.where(side, np.arctan2(p[:, 0], p[:, 1]) * r0, u), np.where(side, p[:, 2], v), np.where(side, 5, ax)


proj_mav = proj_mavtop = cyl_y
proj_booster = lambda *a: cyl_y(*a, r0=2.6)
proj_probe = lambda *a: cyl_z(*a, r0=2)
proj_hermes = lambda p, n, u, v, ax, part: tuple(np.where(part == 0, q, o) for q, o in zip(cyl_z(p, n, u, v, ax, part, 5), (u, v, ax)))


def proj_hab(p, n, u, v, ax, part):
    r = np.hypot(p[:, 0], p[:, 2]); on = (r < 6.6) & (part == 0)
    return np.where(on, np.arctan2(p[:, 0], p[:, 2]) * 5.0 + 0.98, u), np.where(on, p[:, 1] * 1.3 + (6.2 - r) * .6, v), np.where(on, 5, ax)


def around(c, ang, y0, r):
    p = c['p']; a = np.arctan2(p[:, 0], p[:, 2]) - math.radians(ang); a = (a + math.pi) % (2 * math.pi) - math.pi
    return a * r, p[:, 1] - y0


def decal_mav(c):
    s = is_(c, 'hull') & (np.hypot(c['p'][:, 0], c['p'][:, 2]) < 3.4)
    for ang in (45, -45, 135, -135):
        a, b = around(c, ang, 6.4 + 7.0, 3.2)
        stamp(c, s, -b, a, text_mask('ARES'), 1.0, (.03, .06, .2))
        a, b = around(c, ang, 6.4 + 14.4, 2.6)
        flag(c, s, a, b, .5)


def flag(c, s, a, b, h):
    w = h * 1.8; m = s & (np.abs(a) < w / 2) & (np.abs(b) < h / 2)
    i = np.nonzero(m)[0]; x = a[i] / w + .5; y = b[i] / h + .5
    col = np.where(((y * 13).astype(int) % 2 == 0)[:, None], [.4, .03, .03], [.7, .7, .7])
    col = np.where(((x < .42) & (y > .46))[:, None], [.03, .05, .2], col); c['alb'][i] = col


def decal_rover(c):
    p, n = c['p'], c['n']
    for sgn in (1, -1):
        s = is_(c, 'hull') & (n[:, 0] * sgn > .9) & (np.abs(p[:, 0]) > 1.1) & (c['part'] == 0)
        stamp(c, s, -sgn * (p[:, 2] + .75), p[:, 1] - 1.85, text_mask('02'), .36, (.04, .04, .05))
        stamp(c, s, -sgn * (p[:, 2] - .95) , p[:, 1] - 1.62, text_mask('ARES III'), .09, (.04, .04, .05))


def decal_trailer(c):
    p, n = c['p'], c['n']
    for sgn in (1, -1):
        s = is_(c, 'hull') & (n[:, 0] * sgn > .9) & (np.abs(p[:, 0]) > 1.1)
        stamp(c, s, -sgn * (p[:, 2] - .95), p[:, 1] - 1.9, text_mask('01'), .36, (.04, .04, .05))


def decal_hab(c):
    s = is_(c, 'canvas') & (c['part'] == 0)
    for ang in (30, 150, 270):
        a, b = around(c, ang, 2.75, 5.3); stamp(c, s, a, b, text_mask('ARES 3'), .55, (.05, .07, .16))


def decal_hermes(c):
    p = c['p']; s = is_(c, 'hull', 'white') & (c['part'] == 0) & (np.hypot(p[:, 0], p[:, 1]) > 5.5)
    ang = np.arctan2(p[:, 1], p[:, 0])
    for a0 in (0.6, math.pi - .6):
        d = ((ang - a0 + math.pi) % (2 * math.pi) - math.pi) * 6
        sg = 1 if a0 < 1.5 else -1
        stamp(c, s, -sg * (p[:, 2] - 43.5), sg * d, text_mask('HERMES'), 1.1, (.03, .05, .15))


def decal_booster(c):
    s = is_(c, 'hull'); a, b = around(c, 0, 54, 2.9); stamp(c, s, -b, a, text_mask('EAGLE EYE 3'), .9, (.05, .05, .08))


# ------------------------------------------------------------------ suit skinning
def pack_suit(V, N, UV, P, names, gl, path):
    import json, os
    from rig import BONES, BI
    from pack import Pack, weld
    from cast import skin_attrs
    rig = json.load(open(os.path.join(os.path.dirname(__file__), 'suit_rig.json')))
    J = {k: np.array(v) for k, v in rig['P'].items()}
    pos, nr, uv, part = V.reshape(-1, 3), N.reshape(-1, 3), UV.reshape(-1, 2), np.repeat(P, 3)
    first, idx = weld(pos, nr, uv, part[:, None])
    pos, nr, uv, part, g = pos[first], nr[first], uv[first], part[first], np.repeat(gl, 3)[first]
    W = np.zeros((len(pos), len(BONES)), np.float32)

    def seg(a, b):
        a, b = J[a] if isinstance(a, str) else np.array(a), J[b] if isinstance(b, str) else np.array(b)
        d = b - a; t = np.clip(((pos - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(pos - (a + t[:, None] * d), axis=1), t
    sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    y = pos[:, 1]
    # torso chain
    torso = np.zeros_like(W)
    chain = [('Pelvis', .93), ('Spine', 1.06), ('Spine1', 1.2), ('Spine2', 1.3)]
    for i, (b, c) in enumerate(chain):
        lo = sm(chain[i - 1][1], c, y) if i else 1; hi = 1 - sm(c, chain[i + 1][1], y) if i < 3 else 1
        torso[:, BI[b]] = lo * hi
    W[:] = torso
    for s, g_ in ((1, 'L'), (-1, 'R')):
        side = pos[:, 0] * s > 0
        d1, t1 = seg(f'{g_} UpperArm', f'{g_} Forearm'); d2, t2 = seg(f'{g_} Forearm', f'{g_} Hand')
        u = np.where(d1 <= d2, t1, 1 + t2)  # 0..2 along the arm
        onarm = side & (np.minimum(d1, d2) < .13) & (np.abs(pos[:, 0]) > .17) & (y > .98)
        A = np.zeros_like(W); e = sm(.85, 1.15, u); c = sm(-.05, .3, u)
        A[:, BI[f'{g_} UpperArm']] = (1 - e) * (.4 + .6 * c); A[:, BI[f'{g_} Clavicle']] = (1 - e) * (.6 - .6 * c); A[:, BI[f'{g_} Forearm']] = e
        W[onarm] = A[onarm]
        d1, t1 = seg(f'{g_} Thigh', f'{g_} Calf'); d2, t2 = seg(f'{g_} Calf', f'{g_} Foot')
        u = np.where(d1 <= d2, t1, 1 + t2)
        k = sm(.85, 1.15, u); h = sm(.97, .80, y) * sm(-.0, .05, np.abs(pos[:, 0]) + (y < .8))
        Lg = np.zeros_like(W); Lg[:, BI[f'{g_} Thigh']] = 1 - k; Lg[:, BI[f'{g_} Calf']] = k
        on = side & ~onarm & (y < 1.0)
        W[on] = torso[on] * (1 - h[on, None]) + Lg[on] * h[on, None]
    for i, n in enumerate(names):
        if n in BI: W[part == i] = 0; W[part == i, BI[n]] = 1
    ex = skin_attrs(W); ex['g'] = ((g * 255).astype(np.uint8), 'u1')
    pk = Pack(P=[c for b in BONES for c in rig['P'][b]], Q=rig['Q'], solid=len(idx), normal=True, suit=True)
    pk.meta['mesh'] = pk.mesh('m', pos, nr, uv, idx, ex); pk.save(path)


def decal_suit(c):
    p, n = c['p'], c['n']
    s = is_(c, 'grey') & (n[:, 2] < -.9) & (p[:, 2] < -.39)
    stamp(c, s, -p[:, 0], p[:, 1] - 1.5, text_mask('ARES III'), .07, (.8, .8, .8))
