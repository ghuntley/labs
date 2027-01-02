"""The cast. python cast.py [name ...]"""
import sys
from multiprocessing import Pool
import numpy as np
from figure import *

CAST = {}
def who(f): CAST[f.__name__] = f; return f


def specs(f, col='#1a1a1a', r=.0022, w=.026, h=.018, round_=False):
    """Open wire spectacles."""
    k = f.k; V = f.head.V
    e0 = (f.J['eyeL'] + f.J['eyeR']) / 2
    near = V[(np.abs(V[:, 0]) < .012) & (np.abs(V[:, 1] - e0[1]) < .01)]
    z = min(e0[2] + .024 * k, max(e0[2] + .02 * k, near[:, 2].max() + .002 if len(near) else 0))
    for s, g in (('L', 1), ('R', -1)):
        c = np.array([f.J['eye' + s][0] * 1.05, e0[1] - .002, z])
        a = np.linspace(0, 2 * np.pi, 21)
        p = 2 if round_ else 4
        cx = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / p); cy = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / p)
        path = c + np.stack([cx * w * k, cy * h * k, -np.maximum(0, cx * g) * .008], 1)
        Vt, T, UV = tube(path, r, 5, cap=False); f.gear.add(Vt, T, UV, col, 'head', .3)
        o = c + [g * w * k, .006, -.008]
        Vt, T, UV = tube([o, o + [g * .012, .002, -.03], np.array([g * .074 * k, e0[1] + .004, e0[2] - .09 * k])], r * .9, 4, up=(0, 1, 0))
        f.gear.add(Vt, T, UV, col, 'head', .3)
    x = f.J['eyeL'][0] * 1.05 - w * k
    Vt, T, UV = tube([[-x, e0[1] + .004, z], [0, e0[1] + .008, z + .004], [x, e0[1] + .004, z]], r * .9, 4); f.gear.add(Vt, T, UV, col, 'head', .3)


def badge(f, stripe='#e8641c', cord='#20242c'):
    k = f.k; y = f.J['chest'][1] - .02
    z = f.surf(0, y) + .008
    t = np.ones((64, 64, 3), np.float32) * .92
    yy, xx = np.mgrid[0:64, 0:64]
    t[np.abs(xx - yy) < 9] = hexc(stripe); t[(np.abs(xx - yy - 12) < 3)] = hexc(stripe) * .6
    t[8:26, 36:56] = .35
    f.box((0, y, z), (.048, .068, .005), '#ffffff', 'chest', .002, .4, tex=t)
    n = f.J['neck']
    for g in (1, -1):
        pts = []
        for u in np.linspace(0, 1, 7):
            px, py = g * (.008 + .06 * k * u), y + .03 + (n[1] - .03 - y - .04) * u
            try: pz = f.surf(px, py) + .008
            except ValueError: pz = z
            pts.append([px, py, max(pz, z - .06)])
        Vt, T, UV = tube(pts, .004, 4, .4); f.gear.add(Vt, T, UV, cord, 'upper', .7)


def clothes(f):
    C = f.coords(); return C, C['legs'] | ((C['torso'] | C['arms']) & ((f.skinmask() < .5) | (C['y'] < 1.38)))


def dark(f, m, col, lim=.4): f.dye(m & (lum(f.body.tex[..., :3]) < lim), col, 1, flat=.4)


def blouse(f, col, drop=.07):
    """A blouse with a modest neckline, painted across the chest of both textures."""
    from scipy.ndimage import distance_transform_edt
    n = f.J['neck']; col = hexc(col)
    C = f.coords(); c = f.body.tex[..., :3]
    zone = C['torso'] & (C['ax'] < .11) & (C['P'][..., 1] > f.J['chest'][1] + .03) & (C['z'] > -.06)
    old = zone & ((lum(c) > .3) | ((c[..., 0] - c[..., 2] > .08) & (lum(c) > .15)))
    old = cv2.morphologyEx(old.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    old = cv2.morphologyEx(old, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    old = cv2.GaussianBlur(cv2.dilate(old, np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1)
    # shade where the lapels overlap the blouse
    edge = cv2.GaussianBlur(old, (0, 0), f.size / 160)
    for part, where in ((f.body, old), (f.head, None)):
        P, N, R = part.g(); S = P.shape[0]
        dist, (iy, ix) = distance_transform_edt(R < 0, return_indices=True); P = P[iy, ix]; near = dist < S / 30
        x, y, z = P[..., 0], P[..., 1] - n[1], P[..., 2] - n[2]
        if where is None:
            vv = np.mgrid[0:S, 0:S][0] / S
            uu = np.mgrid[0:S, 0:S][1] / S
            where = (near & (vv > .5) & (vv < .9) & (uu > .15) & (uu < .85) & (y < .03) & (z > -.02)).astype(np.float32)
            # the necklace would hang over the cloth
            t8 = (part.tex[..., :3] * 255).astype(np.uint8); t = part.tex[..., :3]
            chain = (where > 0) & (y < .01) & ((t[..., 0] - t[..., 2]) < .17)
            chain = cv2.dilate(chain.astype(np.uint8), np.ones((7, 7), np.uint8))
            part.tex[..., :3] = cv2.inpaint(t8, chain, 5, cv2.INPAINT_TELEA) / 255.
            part.nrm = part.nrm * (1 - chain[..., None]) + np.float32([.5, .5, 1]) * chain[..., None]
        else:
            where = np.maximum(where, ((R < 0) & near & (cv2.dilate((where > .5).astype(np.uint8), np.ones((S // 40, S // 40), np.uint8)) > 0)).astype(np.float32))
        line = -drop + drop * 1.05 * np.clip(np.abs(x) / .062, 0, 1.3) ** 1.5
        d = line - y
        m = ss(-.001, .0015, d) * where
        fold = .06 * np.sin(x * 150 + 2 * np.sin(y * 40)) * ss(0, .08, d) + .05 * noise(P, 60, 4) + .025 * noise(P, 900, 1)
        hem = -.16 * np.exp(-((d - .009) / .0016) ** 2) + .05 * ss(.009, .004, d)
        sh = 1 + fold + hem - .1 * ss(.02, .06, np.abs(x))
        if part is f.body: sh = sh * (1 - .22 * (1 - ss(.5, .95, edge)) * ss(-.06, -.1, y))
        out = col * sh[..., None]
        t = part.tex[..., :3]
        t *= (1 - .25 * np.exp(-((d + .003) / .004) ** 2) * where * (d < .002))[..., None]
        part.tex[..., :3] = np.clip(t * (1 - m[..., None]) + out * m[..., None], 0, 1)
        part.rough = part.rough * (1 - m) + .8 * m
        mm = m[..., None] * .9
        part.nrm = part.nrm * (1 - mm) + np.float32([.5, .5, 1]) * mm
        f.bump((m * .5 + fold * 2 * m).astype(np.float32), 1.5, part)
    return old > .1


@who
def marie():
    f = Fig('Business_Female_04', size=1024, female=True, scale=.95)
    C, m = clothes(f)
    f.haircol('#3a3634', .85)
    shirt = blouse(f, '#4a6388')
    dark(f, m & ~shirt, '#2c2e33', .35)
    specs(f, '#3a5a8c', .0011, .022, .0135)
    badge(f)
    return f


@who
def mariehike():
    f = Fig('Female_Adult_15', 'Business_Female_04', 768, female=True, scale=.95)
    C, m = clothes(f); f.dye(m & (C['y'] > .9), '#a9adb0', .8, flat=.5); f.dye(m & (C['y'] <= .9), '#3a3d40', .8, flat=.5)
    f.haircol('#3a3634', .85); specs(f, '#3a5a8c', .0011, .022, .0135); return f


@who
def sheridan():
    f = Fig('Business_Female_04', size=768, female=True, scale=.96)
    C, m = clothes(f); f.haircol('#15110f')
    shirt = blouse(f, '#8a8478'); dark(f, m & ~shirt, '#23262e', .35); return f


@who
def adam():
    f = Fig('Business_Male_01', 'Male_Adult_05', 1024, scale=1.05)
    C, m = clothes(f); dark(f, m, '#1e2230', .4); f.haircol('#6d6862', .8); specs(f, '#9aa0a6', .0012); return f


@who
def adamrough():
    f = Fig('Male_Adult_07', 'Male_Adult_05', 768, scale=1.05)
    f.haircol('#6d6862', .8); f.grime(.3); return f


@who
def youngadam():
    f = Fig('Business_Male_01', size=768, scale=1.05); specs(f, '#9aa0a6', .0012); return f


@who
def lee():
    f = Fig('Male_Adult_14', 'Male_Adult_08', 768)
    C, m = clothes(f); f.dye(m & (C['y'] > .95), '#5d6f86', .8, flat=.4); f.dye(m & (C['y'] <= .95), '#33363c', .8, flat=.4); badge(f, '#3a7d5a'); return f


@who
def mahlo():
    f = Fig('Business_Male_04', size=768, scale=.95); badge(f, '#050505'); return f


@who
def levene():
    f = Fig('Business_Male_06', 'Male_Adult_06', 768)
    C, m = clothes(f); f.dye(m & C['legs'], '#2a2c33', .8, flat=.6); f.dye(m & ~C['legs'], '#8c96a3', .85, flat=.3); return f


@who
def rowland():
    f = Fig('Business_Female_03', size=512, female=True); badge(f, '#8a8f98'); return f


@who
def gage():
    f = Fig('Business_Male_03', size=768, scale=1.03)
    C, m = clothes(f); dark(f, m, '#6a6d73', .4); return f


@who
def hilton():
    f = Fig('Male_Adult_14', 'Male_Adult_03', 768, scale=1.1)
    C = f.coords(); f.dye(C['torso'] | C['arms'], '#9fb4c4', .6, flat=.7); f.dye(C['legs'], '#8ea3b3', .6, flat=.7)
    f.haircol('#a8a6a0', .9, scalp=True); f.skirt('#9fb4c4', .5, .05, split=False, rough=.9); return f


@who
def ives():
    f = Fig('Male_Adult_07', 'Male_Adult_11', 768)
    f.bulk(1.15, .02, 1.3); C, m = clothes(f); f.dye(m, '#2e3230', .8, flat=.5); f.beard('#3a2a1e', .45); badge(f, '#a02020'); return f


@who
def morgan():
    f = Fig('Female_Adult_05', size=768, female=True, scale=1.06)
    C, m = clothes(f); f.dye(m & (C['y'] > .9), '#7a5a3a', .8, flat=.5); specs(f, '#2a2420', .0022, .024, .018, True); badge(f, '#3a7d5a'); return f


@who
def red():
    f = Fig('Male_Adult_20', 'Male_Adult_06', 768, scale=1.0)
    f.bulk(.92, 0, .85); C, m = clothes(f); f.dye(m & (C['y'] > .92), '#4a4644', .8, flat=.6); f.grime(.35, '#2a1a16')
    C = f.coords(); d = np.hypot(C['x'] - .08, C['y'] - 1.4); f.paint(ss(.07, .02, d) * C['front'] * .85, '#1a0806')
    d = np.hypot(C['x'] + .07, C['y'] - 1.08); f.paint(ss(.08, .02, d) * C['front'] * .8, '#1a0806'); return f


@who
def hix():
    f = Fig('Medical_Male_03', size=768, scale=.95); specs(f, '#1e1a18', .0024, .025, .017); return f


@who
def lo(): return Fig('Business_Male_02', size=512)


@who
def devlin():
    f = Fig('Business_Male_05', 'Male_Adult_14', 512, scale=1.08); f.bulk(.9); return f


@who
def fletcher(): return Fig('Female_Adult_09', size=512, female=True)


@who
def lourenco():
    f = Fig('Business_Male_05', size=768); f.bulk(1.12, .05); C, m = clothes(f); dark(f, m, '#141416', .3); return f


@who
def bretton(): return Fig('Medical_Female_02', size=512, female=True)


@who
def nurse(): return Fig('Medical_Female_01', size=512, female=True)


@who
def tech():
    f = Fig('Construction_Male_02', 'Business_Male_07', 512); f.bulk(1.15, .06)
    C, m = clothes(f); f.dye(m, '#c8641c', .8, flat=.5); f.grime(.4); return f


@who
def exec1(): return Fig('Business_Female_01', size=512, female=True)


@who
def guard():
    f = Fig('Business_Male_01', 'Business_Male_06', 512, scale=1.04); f.glasses(); return f


@who
def civm(): return Fig('Male_Adult_02', size=512)


@who
def civf(): return Fig('Female_Adult_14', size=512, female=True)


@who
def civm2(): return Fig('Male_Adult_12', size=512)


@who
def tux():
    f = Fig('Business_Male_03', 'Male_Adult_07', 512); C, m = clothes(f); dark(f, m, '#121214', .4); return f


@who
def agent():
    """Field operative seen for other live players."""
    f = Fig('Male_Adult_07', 'Male_Adult_02', 512); C, m = clothes(f); f.dye(m, '#3b4048', .8, flat=.5); badge(f); return f


@who
def hiltonyoung():
    f = Fig('Business_Male_04', 'Male_Adult_03', 512, scale=1.1); C, m = clothes(f); dark(f, m, '#4a3a2a', .4); f.haircol('#4a3a2c', .9, scalp=True); return f


@who
def bess():
    f = Fig('Business_Male_07', 'Male_Adult_11', 512); C, m = clothes(f); dark(f, m, '#3a3f48', .4); return f


def build(n):
    f = CAST[n](); f.save(n, 78 if f.size > 512 else 70, detail=True)


if __name__ == '__main__':
    with Pool(3) as p: p.map(build, sys.argv[1:] or list(CAST), 1)
