"""Cars, vans and a coach, lofted from cross-sections. Nose points +Z."""
import math
import numpy as np
from kit import *


def wheel(m, r=.31, w=.2, seg=20):
    with m.at(R=rotZ(math.pi / 2)):
        m.m('rubber', '#1c1c1c')
        h = w / 2
        m.lathe([(r * .62, -h), (r * .9, -h), (r * .98, -h * .8), (r, -h * .4), (r, h * .4), (r * .98, h * .8), (r * .9, h), (r * .62, h)], seg)
        m.m('metal', '#9a9a9a')
        for sg in (1, -1):
            p = [(0, h * .75), (r * .12, h * .75), (r * .16, h * .6), (r * .5, h * .55), (r * .6, h * .9), (r * .64, h * .95)]
            if sg > 0: m.lathe(p[::-1], seg, smooth=False)
            else: m.lathe([(a, -b) for a, b in p], seg, smooth=False)
            m.m('matte', '#151515')
            for i in range(5):
                a = i * 1.2566
                with m.at(math.cos(a) * r * .33, sg * h * .6, math.sin(a) * r * .33, ry=-a): m.box(-r * .1, -.01, -r * .07, r * .1, .012, r * .07)
            m.m('metal', '#9a9a9a')


def car(*a, kind=None, **k):
    """Returns (body mesh, wheel positions). kind names a builder in motors.py."""
    if not kind: return _car(*a, **k)
    import motors
    wheels = k.pop('wheels', True); wr = k.get('wr', .31); k['wr'] = wr
    body, wp = motors.KINDS[kind](**k)
    if wheels:
        wm = Mesh(); wheel(wm, wr, wr * .64)
        for p in wp:
            with body.at(*p): body.merge(wm)
    return body, wp


def _car(L=4.4, W=1.75, H=1.42, belt=.92, clear=.2, hood=1.25, boot=.9, rake=.6, rear=.5, paint='#6a1c1c', wr=.31, wb=None, boxy=.5, van=False, chrome=False, wheels=True, seg=28):
    m = Mesh(); hl, hw = L / 2, W / 2
    wb = wb or L * .6; zf, zr = wb / 2 + .05, -wb / 2 + .05
    zc0, zc1 = hl - hood, -hl + boot  # windscreen base, rear window base
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))

    def width(z):
        e = min(hl - abs(z), 9); k = .5 * (1 - boxy) + .25
        return hw * (1 - (1 - boxy * .5) * .16 * (1 - ss(0, k, e)) ** 2) * (1 - .03 * (abs(z) / hl) ** 2)

    def top(z):  # deck height
        y = belt
        if z > zc0: y -= .13 * ((z - zc0) / hood) ** 1.5
        if z < zc1 and boot > .3: y -= .04 * ((zc1 - z) / boot)
        e = hl - abs(z); y -= .1 * (1 - ss(0, .18, e)) ** 2
        return y

    def bot(z):
        y = clear + .12 * (1 - ss(0, .5, hl - abs(z)))
        for wz in (zf, zr):
            d = abs(z - wz); R = wr + .06
            if d < R: y = max(y, wr + math.sqrt(R * R - d * d) * .95)
        return y

    zs = sorted(set(np.round(np.concatenate([np.linspace(-hl, hl, seg), [wz + (wr + .06) * math.cos(a) for wz in (zf, zr) for a in np.linspace(0, math.pi, 11)]]), 3)))
    # lower body section (right half, bottom to top centre)
    def sec(z):
        w, t, b = width(z), top(z), bot(z); sh = .06 + .08 * (1 - boxy)
        mid = max(b, clear + .25)
        pts = [(w * .86, b), (w * .97, b + .05), (w, max(b + .1, min(mid + .1, t - .25))), (w * .995, max(b + .12, t - .16)), (w - sh * .4, t - .04), (w - sh, t), (w * .5, t + .035), (0, t + .045)]
        return pts
    S = np.array([[(x, y, z) for x, y in sec(z)] for z in zs])
    full = np.concatenate([S, S[:, -2::-1] * [-1, 1, 1]], 1)
    m.m('carpaint', paint)
    m.sheet(full, lambda c: c * [1, 1, 0] - [0, .5, 0])
    for i, sg in ((0, -1), (-1, 1)):
        m.face(full[i], (0, 0, sg))
    # shut lines round the bonnet and boot lid
    m.m('matte', '#0e0e0e')
    def deck(z, f):
        P = sec(z); w = P[5][0]; x = abs(f) * w
        y = P[7][1] + (P[6][1] - P[7][1]) * (x / P[6][0]) if x < P[6][0] else P[6][1] + (P[5][1] - P[6][1]) * ((x - P[6][0]) / (w - P[6][0]))
        return (math.copysign(x, f), y + .004, z)
    for za, zb in ((zc0 + .12, hl - .16), (zc1 - .1, -hl + .14)):
        if abs(zb - za) < .3: continue
        for f in (-.9, .9): m.tube([deck(za + (zb - za) * i / 8, f) for i in range(9)], .005, 3)
        for z in (za, zb): m.tube([deck(z, -1 + 2 * i / 10) for i in range(1, 10)], .005, 3)
    # underbody & arches
    m.m('matte', '#0c0c0c'); m.box(-hw * .8, clear, -hl + .3, hw * .8, belt - .15, hl - .3)
    # greenhouse
    r0, r1 = zc0 - rake, zc1 + rear
    gw = hw - .1 - .06 * (1 - boxy); tw = gw - .12 - .08 * (1 - boxy)
    def cab(z):
        if z >= zc0 or z <= zc1: k = 0
        elif z > r0: k = (zc0 - z) / rake
        elif z < r1: k = (z - zc1) / max(rear, .01)
        else: k = 1
        k = min(1, k * 1.08) if boxy < .7 else k
        k = k if boxy > .7 else math.sin(k * math.pi / 2) * .35 + k * .65
        b = top(z) - .01; y = b + (H - b) * k; w = gw + (tw - gw) * k
        return [(gw, b, z), (w + .01, y - .05 * k, z), (w - .06 * k, y, z), (0, y + .03 * k + .01, z)]
    cz = sorted(set(np.round(np.concatenate([np.linspace(zc1, r1, 6), np.linspace(r1, r0, 8), np.linspace(r0, zc0, 7)]), 3)))
    C = np.array([cab(z) for z in cz]); CF = np.concatenate([C, C[:, -2::-1] * [-1, 1, 1]], 1)
    m.m('window', '#20262c'); m.sheet(CF, lambda c: c * [1, 1, 0] - [0, .6, 0])
    # roof skin and pillars
    m.m('carpaint', paint)
    idx = [i for i, z in enumerate(cz) if r1 - 1e-3 <= z <= r0 + 1e-3]
    roof = CF[idx][:, 1:6].copy(); roof[..., 1] += .012; roof[:, [0, 4], 0] *= 1.01
    m.sheet(roof, (0, 1, 0))
    zm = (r0 + r1) / 2 + .1
    for sg in (1, -1):
        f = lambda p: (p[0] * sg, p[1], p[2])
        m.beam(f((gw, top(zc0), zc0)), f((tw, H - .03, r0)), .06, .07)
        m.beam(f((gw, top(zc1), zc1)), f((tw, H - .03, r1)), .07, .16 if not van else .3)
        m.beam(f((gw + .005, top(zm), zm)), f((tw + .005, H - .03, zm)), .03, .1)
        m.beam(f((gw, top(zc1), zc1)), f((gw, top(zc0), zc0)), .03, .03)
        if van:
            zz = [z for z in cz if z <= zm]
            P = np.array([[(c[0] * sg * 1.012 + sg * .006, c[1] + .004, c[2]) for c in cab(z)] for z in zz])
            m.sheet(P, (sg, 1, 0))
    if van:  # rear doors with small windows
        zb, zt = zc1 - .012, r1 - .012; yb = top(zc1)
        m.face([(-gw, yb, zb), (gw, yb, zb), (tw, H - .02, zt), (-tw, H - .02, zt)], (0, 0, -1))
        zr_ = lambda y: zb + (zt - zb) * (y - yb) / (H - yb) - .008
        for sg in (1, -1):
            m.m('window', '#20262c'); y0, y1 = yb + .3, H - .14
            m.face([(sg * .1, y0, zr_(y0)), (sg * (tw - .08), y0, zr_(y0)), (sg * (tw - .1), y1, zr_(y1)), (sg * .1, y1, zr_(y1))], (0, 0, -1))
            m.m('rubber', '#222222'); m.box(sg * .04, yb + .08, zr_(yb + .1) - .02, sg * .08, yb + .2, zr_(yb + .1))
            for y in (yb + .15, H - .25): m.box(sg * (tw - .04), y, zr_(y) - .02, sg * (tw + .04), y + .08, zr_(y) + .01)
        m.m('matte', '#111111'); m.beam((0, yb - .45, zb - .06), (0, yb, zb - .004), .015, .015); m.beam((0, yb, zb - .004), (0, H - .04, zt - .004), .015, .015)
    # bumpers, lights, grille
    trim = ('chrome', '#c8c8c8') if chrome else ('rubber', '#222222')
    for sg in (1, -1):
        z = sg * hl; w = width(z * .97)
        m.m(*trim)
        path = [(-w - .03, .42, z - sg * .35), (-w, .42, z - sg * .08), (-w * .8, .42, z + sg * .03), (w * .8, .42, z + sg * .03), (w, .42, z - sg * .08), (w + .03, .42, z - sg * .35)]
        for a, b in zip(path, path[1:]): m.beam(a, b, .08, .13)
        py, pz = (.5, z - .02) if sg < 0 else (.36, z + .075)
        m.m('paint', '#d8a820' if sg < 0 else '#d8d8d4'); m.box(-.26, py, z, .26, py + .11, pz)
        m.m('matte', '#151515')
        for i in range(7): x = -.2 + i * .058 + (.03 if i > 3 else 0); m.box(x, py + .025, pz, x + .035, py + .085, pz + sg * .003)
    ytop = top(hl - .05)
    for sx in (1, -1):
        w = width(hl - .05)
        m.m('headlamp', '#fff2d8'); m.box(sx * w * .45, ytop - .17, hl - .06, sx * w * .92, ytop - .04, hl + .005)
        m.m('headlamp', '#c01008'); yb = top(-hl + .05); m.box(sx * w * .5, yb - .2, -hl - .005, sx * w * .95, yb - .12, -hl + .06); m.box(sx * w * .72, yb - .12, -hl - .005, sx * w * .95, yb - .05, -hl + .06)
        m.m('gloss', '#c86a10'); m.box(sx * w * .5, yb - .12, -hl - .005, sx * w * .62, yb - .05, -hl + .06)
        m.m('gloss', '#b8b8b8'); m.box(sx * w * .62, yb - .12, -hl - .005, sx * w * .72, yb - .05, -hl + .06)
        m.m('gloss', '#c86a10'); m.box(sx * w * .92, ytop - .17, hl - .12, sx * (w + .012), ytop - .06, hl - .01)
        m.m('carpaint', paint); m.cbox(sx * (hw + .06), belt + .02, zc0 - .2, .14, .1, .08, bev=.02)
        m.m('matte', '#111111')
        for dz in (zc0 - .05, zm, zm - .95):
            if dz > zc1 - .1: m.box(sx * (hw - .005), clear + .12 if abs(dz - zr) > wr + .1 else .7, dz - .006, sx * (hw + .004), belt - .08, dz + .006)
        m.m(*trim)
        for dz in (zm + .15, zm - .8):
            if dz > zc1: m.box(sx * hw, belt - .14, dz - .07, sx * (hw + .015), belt - .11, dz + .07)
        m.box(sx * hw, belt - .32, zr + wr + .1, sx * (hw + .012), belt - .29, zf - wr - .1)
        m.m('rubber', '#1a1a1a')  # arch lips and sill
        for wz in (zf, zr):
            R = wr + .07; ww = width(wz)
            m.tube([(sx * (ww - .01), wr + math.sin(a) * R * .95, wz + math.cos(a) * R) for a in np.linspace(.1, math.pi - .1, 11)], .018, 4)
        m.box(sx * (hw - .06), clear - .01, zr + wr + .08, sx * (hw - .01), clear + .06, zf - wr - .08)
    yb = top(-hl + .05); wb_ = width(-hl + .05)
    if not van:  # tailgate seam, badge and wiper
        m.m('matte', '#101010'); m.box(-wb_ * .5, yb - .14, -hl - .004, wb_ * .5, yb - .11, -hl + .02); m.box(-wb_ * .48, yb - .3, -hl - .003, wb_ * .48, yb - .29, -hl + .02)
        m.m('chrome', '#c8c8c8'); m.cbox(0, yb - .1, -hl - .004, .09, .04, .01)
        if boot < .6: m.m('rubber', '#151515'); m.beam((0, top(zc1) + .05, zc1 + rear * .08 - .02), (.4, top(zc1) + .12, zc1 + rear * .25 - .02), .02, .02)
    m.m('metal', '#777777'); m.rod((hw * .5, clear + .06, -hl + .3), (hw * .5, clear + .06, -hl - .04), .03, 8)
    m.m('matte', '#151515'); m.rod((.2, H - .02, r1 + .15), (.2, H + .35, r1 - .1), .006, 4, .003)
    m.m('rubber', '#151515')
    for sx in (-.35, .25): m.beam((sx * gw, top(zc0) + .04, zc0 - .06), (sx * gw + .45, top(zc0) + .1, zc0 - .06 - rake * .14), .02, .02)
    m.m('matte', '#101010'); m.box(-hw * .36, ytop - .17, hl - .05, hw * .36, ytop - .05, hl + .008)
    m.m(*trim)
    for i in range(3): m.box(-hw * .36, ytop - .15 + i * .035, hl, hw * .36, ytop - .14 + i * .035, hl + .015)
    wp = [(sx * (hw - .13), wr, z) for z in (zf, zr) for sx in (1, -1)]
    if wheels:
        wm = Mesh(); wheel(wm, wr)
        for p in wp:
            with m.at(*p): m.merge(wm)
    return m, wp


def coach(paint='#d8d4c8'):
    m = Mesh(); L, W, H = 11, 2.5, 3.3
    m.m('carpaint', paint); m.rbox(-W / 2, .4, -L / 2, W / 2, 1.6, L / 2, .15, 2); m.rbox(-W / 2, 2.9, -L / 2, W / 2, H, L / 2 - .1, .18, 2)
    m.m('carpaint', '#2c4a6e'); m.box(-W / 2 - .01, 1.0, -L / 2 + .2, W / 2 + .01, 1.3, L / 2 - .2)
    m.m('window', '#1c2228'); m.box(-W / 2 + .03, 1.55, -L / 2 + .05, W / 2 - .03, 2.95, L / 2 - .12)
    m.m('carpaint', paint)
    for z in np.linspace(-L / 2 + .1, L / 2 - .2, 8):
        for sx in (1, -1): m.cbox(sx * (W / 2 - .04), 1.5, z, .1, 1.5, .14)
    m.box(-W / 2 + .05, 1.5, -L / 2 + .02, W / 2 - .05, 3, -L / 2 + .15)
    m.m('matte', '#111111'); m.box(-1, .3, -L / 2 + .5, 1, .5, L / 2 - .5)
    for sx in (1, -1):  # luggage bay seams and vents
        for z in np.arange(-1.8, 2.6, 1.1): m.box(sx * W / 2 - .005, .6, z, sx * W / 2 + .015, 1.4, z + .015, bev=-1)
        m.box(sx * W / 2 - .005, .6, -1.8, sx * W / 2 + .015, .615, 2.6, bev=-1)
        for i in range(5): m.box(sx * W / 2 - .005, .65 + i * .06, -5, sx * W / 2 + .015, .68 + i * .06, -3.8, bev=-1)
        m.box(sx * 1.2, 2.3, L / 2 - .3, sx * 1.5, 2.34, L / 2 - .26, bev=-1); m.box(sx * 1.45, 2.0, L / 2 - .32, sx * 1.55, 2.34, L / 2 - .24)
    m.box(-.8, .7, L / 2 - .01, .8, 1.1, L / 2 + .01, bev=-1)
    m.m('carpaint', paint); m.rbox(-.8, H - .05, -1.5, .8, H + .25, 1.5, .08)
    for sx in (1, -1):
        m.m('glow', '#fff2d8'); m.cbox(sx * .9, .7, L / 2, .4, .15, .04); m.m('glow', '#c01008'); m.cbox(sx * 1.05, .8, -L / 2, .15, .4, .04)
    wm = Mesh(); wheel(wm, .5, .3)
    for z in (3.4, -2.8):
        for sx in (1, -1):
            with m.at(sx * 1.13, .5, z): m.merge(wm)
    return m


def helicopter():
    m = Mesh(); m.m('carpaint', '#1e2428')
    with m.at(0, 1.5, 0):
        m.ball(0, 0, 0, 1.2, 16, sy=.95, sz=2.0)
        m.rod((0, .3, -1.5), (0, .5, -7), .5, 10, .18)
        with m.at(0, .4, -6.6, ry=math.pi / 2): m.extrude([(-.4, 0), (.5, 0), (1.1, 1.6), (.6, 1.6)], -.06, .06)
        m.box(-1.2, .4, -6.2, 1.2, .48, -5.6)
        m.ball(0, 1.05, -.5, .6, 10, sy=.7, sz=2.2)
        m.m('window', '#30383c'); m.ball(0, .2, 1.0, 1.08, 14, sy=.8, sz=1.35)
        m.m('metal', '#333333')
        for sx in (1, -1):
            m.rod((sx * 1.1, -1.45, -1.6), (sx * 1.1, -1.45, 1.8), .06)
            for z in (-.8, .8): m.rod((sx * 1.1, -1.45, z), (sx * .6, -.8, z), .05)
        m.rod((0, 1.2, -.3), (0, 1.8, -.3), .12)
    r = Mesh(); r.m('matte', '#151515')
    for i in range(4):
        with r.at(ry=i * math.pi / 2): r.box(0, -.02, -.15, 5.5, .02, .15)
    return m, r


def boat(L=9, W=3, hull='#3a3f44'):
    """Low open barge with benches."""
    m = Mesh(); n = 14
    def sec(t):
        z = (t - .5) * L; w = W / 2 * (math.sin(min(1, (1 - t) * 2.2) * math.pi / 2) * .98 + .02) * (.85 + .15 * min(1, t * 5))
        return [(0, 0, z), (w * .7, .05, z), (w * .95, .4, z), (w, .9, z)]
    S = np.array([sec(i / n) for i in range(n + 1)]); F = np.concatenate([S[:, ::-1] * [-1, 1, 1], S[:, 1:]], 1)
    m.m('planks', hull); m.sheet(F, (0, -1, 0), both=True)
    m.m('planks', '#6a5a48'); m.box(-W * .4, .35, -L / 2 + .3, W * .4, .4, L / 2 - 1.5)
    for z in np.arange(-L / 2 + 1, L / 2 - 1.8, 1.0): m.box(-W * .46, .7, z - .15, W * .46, .75, z + .15)
    m.m('wood', '#4a3a2a'); m.tube(F[:, 0], .06); m.tube(F[:, -1], .06); m.face(F[0], (0, 0, -1)); m.face(F[0], (0, 0, 1))
    return m
