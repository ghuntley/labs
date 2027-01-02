"""Giant robots and machines, plus the creatures in beasts.py.
Paint slots: 1 main armour, 2 trim, 3 lights."""
import math, random
from kit import *
from beast import *
from beast import V, lerp, sstep
rnd = random.uniform

A1, A2, A3 = paint(1, 1, 0.38, 0.55, kind=PLATE), paint(2, 1, 0.36, 0.6, kind=PLATE), paint(3, 1, 0.3, 0.2, 0.7)
A1D = paint(1, 0.6, 0.42, 0.55, kind=PLATE)
J = mat('#2c2e33', 0.5, 0.8, kind=PLATE); JD = mat('#1a1b1e', 0.6, 0.6); CHR = mat('#c8ccd2', 0.2, 1); GLD = mat('#d8a848', 0.3, 1); WHT = mat('#c8c8c4', 0.4, 0.3, kind=PLATE)

def vents(m, x, y, z, w, h, n=4, glow=None, **k):
    m.box(JD, x, y, z, w, h, 0.12, **k)
    for i in range(n): m.box(glow or J, x, y - h / 2 + h * (i + 0.5) / n, z + 0.06, w * 0.85, h / n * 0.45, 0.08, **k)

def nozzle(m, at, r, l, d=(0, -1, 0), glow=A3):
    at, d = V(at), V(d).normalized()
    m.sweep(J, [(*at, r * 0.6), (*(at + d * l * 0.4), r * 0.7), (*(at + d * l), r)], 12, 1, cap=False)
    m.rod(glow, at + d * l * 0.5, at + d * l * 0.8, r * 0.7, seg=10)

def fist(m, at, s, k=1.0, mt=J):
    x, y, z = at
    m.box(mt, x, y - 0.3 * k, z, 0.7 * k, 0.6 * k, 0.8 * k, 0.1 * k)
    for i in range(4): m.box(mt, x - s * 0.05 * k, y - 0.72 * k, z + (i - 1.5) * 0.2 * k, 0.5 * k, 0.35 * k, 0.17 * k, 0.04 * k)
    m.box(mt, x - s * 0.38 * k, y - 0.4 * k, z + 0.3 * k, 0.18 * k, 0.45 * k, 0.2 * k, 0.04 * k)

def mech(m, style='hero', b=1.0):
    """About 10.5 m tall; scaled up in game."""
    m.extra.update(pat=0.75, wear=0.35, top=10.5)
    heavy, hero, slim, archer = style == 'heavy', style == 'hero', style == 'slim', style == 'archer'
    LEG = WHT if hero else A1
    m.bone('body', (0, 5.3, 0)); m.bone('chest', (0, 6.2, 0), 'body'); m.bone('head', (0, 8.5, 0.1), 'chest')
    # pelvis
    m.on('body')
    m.armor(A1D, [(4.9, 0, 0, 0.9 * b, 0.6), (5.3, 0, 0, 1.15 * b, 0.75), (5.8, 0, 0, 1.0 * b, 0.7)], bev=0.04)
    m.slab(A2, [(-0.45, 5.8), (0.45, 5.8), (0.3, 4.7), (0, 4.5), (-0.3, 4.7)], 0.4, 0, 0, 0.8, 0.06)
    for s in (-1, 1):
        m.slab(A1, [(s * 0.5, 0), (s * 1.4 * b, 0), (s * 1.5 * b, -1.0), (s * 0.6, -1.2)], 0.22, 0, 5.6, 0.8, 0.05, rx=-10)
        m.slab(A1, [(s * 0.4, 0), (s * 1.4 * b, 0), (s * 1.5 * b, -1.1), (s * 0.5, -1.1)], 0.22, 0, 5.6, -0.8, 0.05, rx=10)
        m.slab(A2, [(-0.7, 5.7), (0.7, 5.7), (0.6, 4.6), (0, 4.3), (-0.6, 4.6)], 0.25, s * 1.75 * b, 0, 0, 0.06, axis='x')
        m.box(J, s * 1.4 * b, 5.4, 0, 0.6, 0.3, 0.4)
    # waist and torso
    m.on('chest')
    m.cyl(J, 0, 6.1, 0, 0.75 * b, 0.9, seg=14)
    for i in range(3): m.armor(A2 if i % 2 == 0 else A1D, [(5.85 + i * 0.27, 0, 0.25, 0.72 * b + i * 0.06, 0.6), (6.08 + i * 0.27, 0, 0.28, 0.78 * b + i * 0.06, 0.64)], bev=0.03)
    for s in (-1, 1): m.piston(J, CHR, (s * 0.8 * b, 5.8, 0.1), (s * 1.0 * b, 6.8, 0.1), 0.13)
    m.armor(A1, [(6.6, 0, 0, 1.1 * b, 0.8), (7.1, 0, 0.1, 1.6 * b, 1.05), (8.0, 0, 0.1, 1.85 * b, 1.15), (8.45, 0, 0, 1.4 * b, 0.9)], bev=0.06)
    for s in (-1, 1):
        m.slab(A2, [(s * 0.35, 7.0), (s * 1.5 * b, 7.2), (s * 1.75 * b, 8.1), (s * 0.5, 8.3)], 0.4, 0, 0, 1.2, 0.08)
        vents(m, s * 1.05 * b, 7.65, 1.42, 0.7 * b, 0.55, 3, A3 if heavy else GLD if hero else None)
        m.slab(A1D, [(-0.9, 8.4), (0.8, 8.4), (0.5, 8.9), (-0.7, 9.0)], 0.3, s * 0.95, 0, 0, 0.05, axis='x')
    m.cyl(J, 0, 7.5, 1.3, 0.5, 0.3, seg=6, rx=90); m.cyl(A3, 0, 7.5, 1.45, 0.36, 0.12, seg=6, rx=90); m.torus(CHR, 0, 7.5, 1.48, 0.42, 0.06, 16, 5, rx=90)
    m.mouth('chest', (0, 7.5, 2.2))
    # backpack
    m.armor(J, [(6.6, 0, -1.4, 0.9, 0.4), (7.2, 0, -1.5, 1.2 * b, 0.55), (8.3, 0, -1.5, 1.2 * b, 0.55), (8.6, 0, -1.4, 0.9, 0.4)], bev=0.05)
    for s in (-1, 1):
        nozzle(m, (s * 0.7, 6.7, -1.6), 0.45, 0.8, (s * 0.15, -1, -0.3))
        if hero or slim:
            m.slab(A2 if hero else A1, [(0, 0), (s * 3.4, 2.6), (s * 3.0, 1.2), (s * 2.2, 0.6), (s * 2.4, -0.4), (s * 1.2, -1.0)], 0.16, s * 0.8, 7.7, -2.0, 0.04)
            m.slab(A3, [(s * 0.4, 0.2), (s * 2.9, 2.1), (s * 2.6, 1.6), (s * 0.4, -0.1)], 0.2, s * 0.8, 7.7, -2.0, 0)
        if heavy:
            m.armor(A2, [(-2.2, s * 1.4, 9.1, 0.6, 0.6), (-1.8, s * 1.4, 9.1, 0.75, 0.75), (0.2, s * 1.4, 9.1, 0.75, 0.75)], 'z', bev=0.05)
            m.box(JD, s * 1.4, 9.1, 0.2, 1.2, 1.2, 0.1)
            for i in range(9): m.cyl(A3, s * 1.4 + (i % 3 - 1) * 0.38, 9.1 + (i // 3 - 1) * 0.38, 0.27, 0.13, 0.1, seg=8, rx=90)
            m.box(J, s * 1.2, 8.5, -1.3, 0.5, 0.6, 0.8)
        if archer:
            m.slab(A2, [(0, 0), (s * 1.2, 3.6), (s * 1.8, 3.2), (s * 1.0, -0.8)], 0.3, s * 0.7, 7.6, -2.0, 0.06)
            m.cyl(GLD, s * 1.3, 9.0, -2.2, 0.35, 3.2, 0.2, seg=8, rz=-s * 18)
    # head
    m.on('head'); m.cyl(J, 0, 8.6, 0.1, 0.35, 0.6)
    if heavy:
        m.armor(A1, [(8.7, 0, 0.2, 0.7, 0.7), (9.2, 0, 0.2, 0.8, 0.8), (9.7, 0, 0.1, 0.55, 0.6)], bev=0.05)
        m.box(JD, 0, 9.2, 0.98, 1.2, 0.3, 0.15); m.box(A3, 0, 9.2, 1.05, 1.0, 0.12, 0.08)
        for s in (-1, 1): m.sweep(CHR, [(s * 0.6, 9.4, 0.2, 0.2), (s * 1.2, 9.7, 0.4, 0.15), (s * 1.4, 10.6, 0.7, 0.02)], 8, 3)
        m.box(A2, 0, 8.85, 0.95, 0.7, 0.3, 0.3, 0.06)
    else:
        m.armor(A1 if not hero else WHT, [(8.75, 0, 0.1, 0.45, 0.55), (9.1, 0, 0.1, 0.62, 0.7), (9.6, 0, 0.05, 0.58, 0.65), (9.9, 0, 0, 0.35, 0.45)], bev=0.04)
        m.box(JD, 0, 9.3, 0.75, 0.95, 0.36, 0.2, 0.05)
        for s in (-1, 1):
            m.slab(A3, [(s * 0.08, 9.22), (s * 0.42, 9.3), (s * 0.42, 9.42), (s * 0.1, 9.34)], 0.1, 0, 0, 0.85, 0)
            m.slab(A2, [(-0.4, 9.0), (0.5, 8.9), (0.6, 9.3), (-0.3, 9.6)], 0.16, s * 0.66, 0, 0.1, 0.03, axis='x')
        m.slab(A2 if not hero else A1, [(-0.22, 9.15), (0.22, 9.15), (0.12, 8.75), (-0.12, 8.75)], 0.3, 0, 0, 0.8, 0.03)
        m.slab(A2, [(-0.6, 9.8), (0.7, 9.6), (0.5, 10.0), (-0.5, 10.3)], 0.22, 0, 0, 0, 0.04, axis='x')
        if archer:
            m.spike(GLD, (0, 9.8, 0.6), (0, 11.0, 0.9), 0.18, seg=4)
            for s in (-1, 1): m.spike(GLD, (s * 0.3, 9.7, 0.6), (s * 1.1, 10.5, 0.4), 0.12, seg=4)
        else:
            for s in (-1, 1): m.slab(GLD, [(0, 0), (s * 1.5, 1.0), (s * 1.2, 0.45), (s * 0.3, -0.05), (0, -0.25)], 0.1, 0, 9.7, 0.8, 0.02)
            m.box(A3, 0, 9.72, 0.86, 0.2, 0.2, 0.1)
    # arms
    for s, N in ((1, 'L'), (-1, 'R')):
        x = s * 2.45 * b; sh, el, wr = V(x, 7.9, 0), V(x + s * 0.15, 6.4, -0.1), V(x + s * 0.2, 4.8, 0.2)
        m.bone('ua' + N, sh, 'chest'); m.bone('fa' + N, el, 'ua' + N); m.bone('hd' + N, wr, 'fa' + N)
        m.on('ua' + N); m.ball(J, *sh, 0.55, seg=12, rings=8); m.strut(J, sh, el, 0.35, 0.38)
        m.strut(A1D, sh.lerp(el, 0.35), sh.lerp(el, 0.85), 0.45 * b, 0.48)
        k = 1.25 if heavy else 0.9 if slim else 1.05
        px = x + s * 0.25
        m.armor(A1, [(7.6, px, 0, 0.85 * k, 0.95 * k), (8.3, px, 0, 0.95 * k, 1.05 * k), (8.9, px - s * 0.1, 0, 0.7 * k, 0.85 * k), (9.1, px - s * 0.15, 0, 0.5 * k, 0.6 * k)], bev=0.06)
        m.armor(A2, [(7.45, px + s * 0.05, 0, 0.95 * k, 1.05 * k), (7.75, px + s * 0.05, 0, 0.95 * k, 1.05 * k)], bev=0.04)
        m.box(A3, px, 8.3, 1.06 * k, 0.7 * k, 0.1, 0.06)
        if hero or archer: m.slab(A2, [(0, 0), (s * 1.3, 0.9), (s * 1.0, -0.3), (0, -0.6)], 0.5, px + s * 0.3, 8.8, 0, 0.06)
        if heavy:
            for i in (-1, 0, 1): m.spike(CHR, (px + s * 0.7, 8.6, i * 0.6), (px + s * 1.6, 9.3, i * 0.7), 0.22, seg=6, n=1)
        m.on('fa' + N); m.joint(J, el, 0.4, 0.9)
        m.strut(A2 if not heavy else A1, el.lerp(wr, 0.1), wr, 0.48 * b, 0.52, 0.58 * b, 0.62, bev=0.04)
        m.box(A3, el.x + s * 0.6 * b + s * 0.03, 5.6, 0.05, 0.06, 0.9, 0.18, rx=-10)
        m.slab(A1, [(-0.5, 6.9), (0.3, 6.3), (0.4, 5.2), (-0.5, 5.4)], 0.2, el.x + s * 0.62 * b, 0, -0.1, 0.04, axis='x')
        m.on('hd' + N); fist(m, wr, s)
        hx, hy, hz = wr.x, wr.y - 0.45, wr.z
        if s < 0 and (hero or slim):
            m.rod(J, (hx, hy, hz - 1.0), (hx, hy, hz + 0.8), 0.13, seg=8); m.ball(GLD, hx, hy, hz - 1.05, 0.2, seg=8, rings=6)
            m.slab(GLD, [(-0.15, -1.0), (0.25, -0.7), (0.3, 0.7), (-0.15, 1.0), (0, 0)], 0.36, hx, hy, hz + 0.9, 0.04, axis='x')
            m.hull(CHR, [(hz + 1.0, hx, hy, 0.09, 0.42, 1.2), (hz + 6.2, hx, hy + 0.1, 0.08, 0.36, 1.2), (hz + 7.8, hx, hy + 0.35, 0.01, 0.02)], 4, smooth=False)
            for o in (-1, 1): m.box(A3, hx + o * 0.085, hy + 0.05, hz + 3.5, 0.03, 0.1, 4.4)
        if s > 0 and (hero or slim):
            m.on('fa' + N)
            m.slab(A2, [(-1.2, 7.0), (1.2, 7.0), (1.3, 4.6), (0, 3.0), (-1.3, 4.6)], 0.25, x + 1.05, 0, 0.2, 0.07, axis='x')
            m.slab(A1, [(-0.85, 6.6), (0.85, 6.6), (0.9, 4.8), (0, 3.7), (-0.9, 4.8)], 0.2, x + 1.2, 0, 0.2, 0.05, axis='x')
            m.cyl(GLD, x + 1.35, 5.6, 0.2, 0.5, 0.15, seg=8, rz=90); m.cyl(A3, x + 1.44, 5.6, 0.2, 0.25, 0.06, seg=8, rz=90)
        if heavy:
            m.on('fa' + N); m.armor(J, [(-0.6, x + s * 0.75, 5.4, 0.4, 0.5), (1.2, x + s * 0.75, 5.4, 0.4, 0.5)], 'z', bev=0.04)
            for o in (-0.22, 0.22): m.rod(J, (x + s * 0.75, 5.4 + o, 1.0), (x + s * 0.75, 5.4 + o, 3.4), 0.17, seg=10); m.rod(A3, (x + s * 0.75, 5.4 + o, 3.4), (x + s * 0.75, 5.4 + o, 3.45), 0.12, seg=8)
        if archer and s > 0:
            m.sweep(GLD, [(hx, hy - 3.4, hz - 0.6, 0.05), (hx, hy - 1.8, hz + 0.5, 0.16, 0.2), (hx, hy, hz + 0.6, 0.2, 0.25), (hx, hy + 1.8, hz + 0.5, 0.16, 0.2), (hx, hy + 3.4, hz - 0.6, 0.05)], 8, 3, up=(0, 0, 1))
            m.rod(A3, (hx, hy - 3.4, hz - 0.6), (hx, hy + 3.4, hz - 0.6), 0.03, seg=4)
    # legs
    for s, N in ((1, 'L'), (-1, 'R')):
        x = s * 1.05 * b; hip, kn, an = V(x, 5.1, 0), V(x * 1.1, 3.2, 0.15), V(x * 1.15, 0.9, -0.05)
        m.bone('th' + N, hip, 'body'); m.bone('sh' + N, kn, 'th' + N); m.bone('ft' + N, an, 'sh' + N)
        m.on('th' + N); m.ball(J, *hip, 0.5, seg=10, rings=8); m.strut(LEG, hip.lerp(kn, 0.1), hip.lerp(kn, 0.9), 0.55 * b, 0.62, 0.48 * b, 0.55, bev=0.04)
        m.on('sh' + N); m.joint(J, kn, 0.45, 1.05)
        m.slab(A2, [(-0.45, 2.9), (0.45, 2.9), (0.5, 3.5), (0, 4.0), (-0.5, 3.5)], 0.45, kn.x, 0, 0.85, 0.07)
        m.armor(LEG, [(1.0, an.x, 0, 0.72 * b, 0.85), (1.6, an.x, -0.05, 0.78 * b, 0.95), (2.9, kn.x, 0.1, 0.55 * b, 0.65)], bev=0.06)
        m.slab(A2, [(-0.3, 1.3), (0.3, 1.3), (0.38, 2.7), (-0.38, 2.7)], 0.2, an.x, 0, 0.85, 0.04)
        m.box(J, an.x + s * 0.8 * b, 1.9, -0.2, 0.25, 1.1, 0.9, 0.05); m.box(A3, an.x + s * 0.93 * b, 1.9, -0.2, 0.04, 0.7, 0.15)
        nozzle(m, (an.x, 2.2, -0.9), 0.3, 0.6, (0, -1, -0.5))
        m.on('ft' + N); m.joint(J, an, 0.35, 0.9)
        m.armor(A2, [(-1.1, an.x, 0.35, 0.6 * b, 0.35), (-0.3, an.x, 0.45, 0.8 * b, 0.45), (0.8, an.x, 0.35, 0.85 * b, 0.35), (1.8, an.x, 0.18, 0.6 * b, 0.18)], 'z', bev=0.05)
        m.box(JD, an.x, 0.06, 0.3, 1.6 * b, 0.12, 2.7, 0.03)

@beast('mech', dist=3, sharp=35)
def _(m): mech(m, 'hero')
@beast('mech2', dist=3, sharp=35)
def _(m): mech(m, 'slim', 0.9)
@beast('mech3', dist=3, sharp=35)
def _(m): mech(m, 'heavy', 1.2)
@beast('mech4', dist=3, sharp=35)
def _(m): mech(m, 'archer', 1.05)

@beast('titan', dist=4, sharp=35)
def _(m):
    """An original siege colossus: a hunched iron giant with a furnace heart, a siege claw, a cannon arm and batteries on its back."""
    m.extra.update(pat=0.5, wear=0.8, top=14.5)
    H, H2, D, BR = mat('#5c626c', 0.42, 0.75, kind=PLATE), mat('#3c4250', 0.45, 0.75, kind=PLATE), mat('#24262c', 0.5, 0.8, kind=PLATE), mat('#8a6a3a', 0.38, 0.9)
    NAVY = mat('#1e2c58', 0.4, 0.6, kind=PLATE); E = lit('#ff5a14', 0.8); E2 = lit('#ffb040', 0.6)
    m.bone('body', (0, 6.4, 0)); m.bone('chest', (0, 7.8, 0.2), 'body'); HP = V(0, 11.6, 2.6); HO = V(0, 12.5, 2.4); hk = 1.25
    m.bone('head', HO, 'chest'); m.bone('jaw', HO + (V(0, 11.3, 3.2) - HP) * hk, 'head'); m.bone('gun', (0, 14.6, -2.2), 'chest')
    # hips
    m.on('body')
    m.armor(D, [(5.6, 0, 0, 1.8, 1.4), (6.4, 0, 0, 2.6, 1.8), (7.3, 0, 0, 2.3, 1.7)], bev=0.1)
    m.slab(H, [(-1.2, 7.2), (1.2, 7.2), (0.9, 5.4), (0, 4.8), (-0.9, 5.4)], 0.6, 0, 0, 1.9, 0.12)
    m.slab(E, [(-0.15, 6.9), (0.15, 6.9), (0.1, 5.5), (-0.1, 5.5)], 0.1, 0, 0, 2.22, 0)
    for s in (-1, 1): m.slab(NAVY, [(s * 1.3, 0), (s * 2.9, 0), (s * 3.1, -2.0), (s * 1.5, -2.4)], 0.4, 0, 7.1, 1.9, 0.08, rx=-12); m.slab(H2, [(s * 0.8, 0), (s * 2.8, 0), (s * 3.0, -2.2), (s * 1.0, -2.2)], 0.4, 0, 7.1, -1.9, 0.08, rx=12)
    # torso, leaning forward
    m.on('chest')
    m.cyl(D, 0, 7.8, 0.2, 1.7, 1.6, seg=16)
    for i in range(4): m.armor(H2 if i % 2 else H, [(7.3 + i * 0.45, 0, 0.6 + i * 0.12, 1.7 + i * 0.2, 1.3 + i * 0.1), (7.7 + i * 0.45, 0, 0.7 + i * 0.12, 1.85 + i * 0.2, 1.4 + i * 0.1)], bev=0.06)
    for s in (-1, 1):
        for z in (-0.8, 0.8): m.piston(D, CHR, (s * 1.9, 7.0, z), (s * 2.6, 9.2, z + 0.3), 0.28)
    m.armor(H, [(8.8, 0, 0.8, 2.6, 2.0), (9.8, 0, 1.0, 3.8, 2.6), (11.6, 0, 1.0, 4.3, 2.8), (12.6, 0, 0.6, 3.6, 2.4), (13.1, 0, 0.2, 2.4, 1.8)], bev=0.15)
    # furnace heart behind a cage
    m.cyl(D, 0, 10.5, 3.6, 1.5, 0.6, seg=20, rx=90); m.cyl(E, 0, 10.5, 3.92, 1.15, 0.1, seg=20, rx=90); m.torus(BR, 0, 10.5, 3.95, 1.3, 0.2, 24, 6, rx=90)
    for i in range(-2, 3): m.box(D, i * 0.45, 10.5, 4.05, 0.14, 2.4 - abs(i) * 0.4, 0.16)
    m.mouth('chest', (0, 10.5, 4.6))
    for s in (-1, 1):
        m.slab(NAVY, [(s * 1.7, 9.4), (s * 3.6, 9.9), (s * 4.1, 11.9), (s * 1.9, 12.3)], 0.6, 0, 0, 3.6, 0.12)
        vents(m, s * 2.8, 10.9, 3.92, 1.3, 1.4, 5, E2)
        m.slab(H2, [(-1.5, 12.4), (2.6, 12.4), (2.0, 13.6), (-1.2, 13.9)], 0.6, s * 2.2, 0, 0, 0.1, axis='x')
        # missile batteries
        m.armor(H2, [(-2.4, s * 3.3, 13.9, 0.9, 0.8), (-1.8, s * 3.3, 13.9, 1.15, 1.0), (1.0, s * 3.3, 13.9, 1.15, 1.0)], 'z', bev=0.08)
        m.box(JD, s * 3.3, 13.9, 1.02, 1.9, 1.6, 0.1); m.box(D, s * 3.2, 12.9, -0.6, 0.9, 0.8, 1.4)
        for i in range(12): m.cyl(E, s * 3.3 + (i % 4 - 1.5) * 0.45, 13.9 + (i // 4 - 1) * 0.5, 1.1, 0.16, 0.12, seg=8, rx=90)
        # exhaust stacks
        for i in range(2):
            x, z = s * (1.3 + i * 1.1), -2.6 + i * 0.3
            m.rod(D, (x, 10.5, z + 0.6), (x, 15.2 - i, z - 0.6), 0.5, 0.42, 12); m.rod(BR, (x, 14.4 - i, z - 0.4), (x, 14.8 - i, z - 0.5), 0.52, seg=12); m.rod(E, (x, 15.2 - i, z - 0.6), (x, 15.26 - i, z - 0.61), 0.32, seg=10)
        m.sweep(D, [(s * 1.5, 9.0, -1.6, 0.3), (s * 2.8, 9.6, -2.4, 0.3), (s * 3.6, 11.0, -1.6, 0.3)], 8, 3)
    m.armor(D, [(8.6, 0, -1.8, 1.8, 0.8), (9.6, 0, -2.2, 2.6, 1.1), (12.4, 0, -2.2, 2.6, 1.1), (13.0, 0, -1.8, 1.8, 0.8)], bev=0.1)
    for i in range(6): m.box(E2, 0, 9.8 + i * 0.42, -3.32, 2.6, 0.14, 0.1)
    # dorsal siege gun
    m.on('chest'); m.cyl(D, 0, 13.8, -2.2, 0.9, 2.4, seg=12)
    m.on('gun'); m.push(0, 1.4, -0.6); m.cyl(D, 0, 13.4, -1.6, 1.2, 0.8, seg=16)
    m.armor(H, [(-3.6, 0, 14.4, 0.8, 0.7), (-3.0, 0, 14.4, 1.1, 0.95), (0.6, 0, 14.4, 1.0, 0.85), (1.2, 0, 14.4, 0.7, 0.6)], 'z', bev=0.1)
    for s in (-1, 1):
        m.rod(D, (s * 0.42, 14.4, 1.0), (s * 0.42, 14.4, 8.5), 0.32, 0.26, 12); m.rod(E, (s * 0.42, 14.4, 8.5), (s * 0.42, 14.4, 8.56), 0.2, seg=10)
    for i in range(6): m.box(BR if i % 2 else H2, 0, 14.4, 2.0 + i * 1.2, 1.7, 0.8, 0.3, 0.06)
    m.box(E, 0, 14.4, 4.8, 0.2, 0.2, 6.5); m.pop()
    # head, sunk between the shoulders
    m.on('head'); m.push(*HO, s=hk); m.push(*(-HP))
    m.armor(H, [(2.2, 0, 12.0, 1.1, 0.8), (3.2, 0, 12.1, 1.4, 1.0), (4.6, 0, 11.95, 1.1, 0.7), (5.5, 0, 11.8, 0.6, 0.4)], 'z', bev=0.1)
    m.slab(NAVY, [(-1.5, 12.5), (1.5, 12.5), (1.1, 12.95), (-1.1, 12.95)], 1.6, 0, 0, 4.0, 0.08)
    for s in (-1, 1):
        m.slab(E, [(s * 0.25, 12.05), (s * 1.15, 12.3), (s * 1.15, 12.45), (s * 0.3, 12.3)], 0.9, 0, 0, 4.55, 0)
        m.sweep(D, [(s * 1.1, 12.6, 3.2, 0.4), (s * 2.0, 13.2, 3.0, 0.3), (s * 2.4, 14.4, 3.6, 0.03)], 6, 3, smooth=False)
        m.slab(H2, [(2.6, 11.2), (4.6, 11.3), (4.8, 12.0), (2.8, 12.4)], 0.3, s * 1.4, 0, 0, 0.06, axis='x')
    m.slab(BR, [(2.4, 12.9), (5.0, 12.6), (3.6, 13.8), (2.2, 13.9)], 0.3, 0, 0, 0, 0.05, axis='x')
    m.on('jaw'); m.armor(D, [(3.0, 0, 11.1, 1.0, 0.35), (4.4, 0, 11.1, 0.9, 0.3), (5.3, 0, 11.25, 0.5, 0.2)], 'z', bev=0.06)
    m.box(E, 0, 11.45, 4.2, 1.2, 0.1, 1.6)
    for i in range(7): x = (i - 3) * 0.24; m.rod(CHR, (x, 11.35, 5.1 - abs(x) * 0.6), (x, 11.8, 5.15 - abs(x) * 0.6), 0.1, 0.01, 4)
    m.pop(); m.pop()
    # arms
    for s, N in ((1, 'L'), (-1, 'R')):
        sh, el, wr = V(s * 5.0, 11.4, 0.8), V(s * 5.8, 8.4, 0.6), V(s * 5.9, 5.6, 1.8)
        m.bone('ua' + N, sh, 'chest'); m.bone('fa' + N, el, 'ua' + N); m.bone('hd' + N, wr, 'fa' + N)
        m.on('ua' + N); m.ball(D, *sh, 1.3, seg=14, rings=10); m.strut(D, sh, el, 0.8, 0.9); m.strut(H2, sh.lerp(el, 0.3), sh.lerp(el, 0.85), 1.0, 1.1, bev=0.08)
        m.piston(D, CHR, sh + V(0, -0.5, -1.1), el + V(0, 0.3, -0.9), 0.25)
        px = s * 5.5
        for i in range(3):  # layered pauldron
            y = 12.6 - i * 0.9; o = s * i * 0.35
            m.armor(H if i != 1 else NAVY, [(y - 0.6, px + o, 0.8, 2.0 - i * 0.1, 2.3 - i * 0.15), (y + 0.3, px + o, 0.8, 1.8 - i * 0.1, 2.1 - i * 0.15), (y + 0.8, px + o - s * 0.2, 0.8, 1.1, 1.5 - i * 0.1)], bev=0.1)
        for i in (-1, 0, 1): m.spike(D, (px + s * 0.6, 13.1, 0.8 + i * 1.1), (px + s * 1.8, 14.8 - abs(i) * 0.5, 0.8 + i * 1.4), 0.4, seg=6, n=1)
        m.box(E, px, 12.4, 3.08, 2.0, 0.16, 0.1)
        m.on('fa' + N); m.joint(D, el, 0.95, 2.2); m.joint(BR, el, 0.5, 2.4)
        if s > 0:  # siege claw
            m.strut(H, el.lerp(wr, 0.1), wr, 1.15, 1.25, 1.45, 1.5, bev=0.1)
            m.strut(NAVY, el.lerp(wr, 0.25) + V(1.2, 0, 0), el.lerp(wr, 0.9) + V(1.4, 0, 0), 0.3, 1.1, bev=0.06)
            m.spike(D, el + V(0.3, 0.3, -0.8), el + V(0.6, 1.8, -2.6), 0.5, seg=6, n=1)
            m.on('hd' + N); m.armor(D, [(4.4, wr.x, wr.z + 0.2, 1.2, 1.3), (5.6, wr.x, wr.z, 1.1, 1.2)], bev=0.1)
            for i, (dx, dz) in enumerate(((0.9, 0.7), (0.9, -0.7), (-0.9, 0.0))):
                o = V(wr.x + dx, 4.6, wr.z + 0.2 + dz); d = V(dx, 0, dz).normalized()
                m.sweep(H2, [(*o, 0.45), (*(o + d * 0.7 - V(0, 1.2, 0)), 0.4), (*(o + d * 0.5 - V(0, 2.4, 0)), 0.25), (*(o - d * 0.3 - V(0, 3.2, 0)), 0.03)], 6, 2, smooth=False)
            m.ball(E, wr.x, 4.4, wr.z + 0.2, 0.5, seg=10, rings=6)
        else:  # cannon
            m.strut(H, el.lerp(wr, 0.05), wr, 1.3, 1.4, 1.2, 1.3, bev=0.1)
            d = (wr - el).normalized()
            m.rod(D, wr - d * 0.5, wr + d * 3.2, 0.85, 0.7, 16)
            for i in range(4): c = wr + d * (0.4 + i * 0.75); m.rod(BR if i % 2 else H2, c, c + d * 0.3, 1.05 - i * 0.05, seg=16)
            for i in range(3): c = wr + d * (0.8 + i * 0.75); m.rod(E, c, c + d * 0.15, 0.88, seg=16)
            m.rod(E, wr + d * 3.2, wr + d * 3.26, 0.55, seg=14)
            m.armor(NAVY, [(6.0, wr.x - 1.5, 1.2, 0.4, 1.0), (8.0, wr.x - 1.5, 0.8, 0.4, 1.0)], bev=0.06)
    # legs
    for s, N in ((1, 'L'), (-1, 'R')):
        hip, kn, an = V(s * 2.4, 6.3, 0), V(s * 3.0, 3.9, 1.0), V(s * 3.2, 1.3, 0)
        m.bone('th' + N, hip, 'body'); m.bone('sh' + N, kn, 'th' + N); m.bone('ft' + N, an, 'sh' + N)
        m.on('th' + N); m.joint(D, hip, 1.1, 2.0); m.strut(H2, hip, kn, 1.1, 1.3, 1.0, 1.1, bev=0.1)
        m.strut(H, hip.lerp(kn, 0.1) + V(s * 1.0, 0, 0), hip.lerp(kn, 0.8) + V(s * 0.95, 0, 0), 0.3, 1.1, bev=0.06)
        m.on('sh' + N); m.joint(D, kn, 0.95, 2.3)
        m.slab(NAVY, [(-1.1, 3.3), (1.1, 3.3), (1.2, 4.4), (0, 5.4), (-1.2, 4.4)], 0.8, kn.x, 0, 2.2, 0.12)
        m.armor(H, [(1.4, an.x, 0.1, 1.5, 1.7), (2.2, an.x, 0.2, 1.6, 1.8), (3.7, kn.x, 0.8, 1.15, 1.3)], bev=0.12)
        m.piston(D, CHR, kn + V(0, 0, -1.0), an + V(0, 0.3, -1.7), 0.3)
        for i in range(3): m.box(E2, an.x + s * 1.58, 1.9 + i * 0.4, 0.2 + i * 0.1, 0.1, 0.16, 1.4)
        m.on('ft' + N); m.joint(D, an, 0.8, 2.0)
        m.armor(H2, [(0, an.x, 0.4, 1.9, 2.4), (0.7, an.x, 0.4, 1.8, 2.2), (1.3, an.x, 0.1, 1.2, 1.4)], bev=0.1)
        for i in (-1, 0, 1): m.strut(D, (an.x + i * 1.2, 0.5, 2.2), (an.x + i * 1.5, 0.3, 4.0 - abs(i) * 0.5), 0.5, 0.5, 0.3, 0.25)
        m.strut(D, (an.x, 0.5, -1.6), (an.x, 0.3, -3.0), 0.7, 0.45, 0.4, 0.25)

@beast('drone', ground=False, dist=0.4, sharp=40)
def _(m):
    m.extra.update(pat=3, top=0.4)
    H = mat('#3a3e46', 0.4, 0.7, kind=PLATE)
    m.bone('body', (0, 0, 0)); m.blob(H, 0, 0, 0, 0.36, 0.3, 0.4, seg=16, rings=10)
    m.cyl(JD, 0, 0, 0.33, 0.17, 0.14, seg=14, rx=90); m.blob(paint(3, 1, 0.3, 0, 0.45), 0, 0, 0.4, 0.1, 0.1, 0.06, seg=10, rings=6); m.mouth('body', (0, 0, 0.5))
    m.rod(J, (0.1, 0.25, -0.1), (0.18, 0.6, -0.25), 0.015, seg=4)
    m.bone('ring', (0, 0, 0), 'body'); m.torus(CHR, 0, 0, 0, 0.58, 0.035, 28, 6)
    for i in range(3): a = i * 2.094; m.box(paint(3, 1, 0.3, 0, 0.3), math.sin(a) * 0.58, 0, math.cos(a) * 0.58, 0.07, 0.07, 0.07)
    for s, N in ((1, 'L'), (-1, 'R')):
        m.bone('ua' + N, (s * 0.3, -0.1, 0), 'body'); m.armor(H, [(-0.2, s * 0.42, -0.25, 0.08, 0.1), (0.3, s * 0.42, -0.25, 0.08, 0.1)], 'z')
        m.rod(J, (s * 0.42, -0.25, 0.3), (s * 0.42, -0.25, 0.65), 0.04, seg=8); m.rod(J, (s * 0.25, -0.1, 0), (s * 0.42, -0.2, 0), 0.04, seg=6)

@mdl('bot')
def _(m):
    G = M('#8a8478', 0.5, 0.7)
    for s in (-1, 1): m.ext(RUBBER, [(-0.5, 0), (0.5, 0), (0.6, 0.2), (0.1, 0.6), (-0.2, 0.6), (-0.6, 0.2)], 0.25, s * 0.4, axis='x', bev=0.03)
    m.box(G, 0, 0.6, 0, 0.55, 0.5, 0.5, 0.05); m.cyl(IRON, 0, 1.0, 0, 0.1, 0.4); m.box(G, 0, 1.35, 0, 0.7, 0.45, 0.45, 0.06, taper=(1.2, 1))
    m.cyl(IRON, 0, 1.7, 0, 0.06, 0.3); m.box(G, 0, 1.95, 0.05, 0.5, 0.25, 0.4, 0.05)
    for s in (-1, 1): m.cyl(BLACK, s * 0.14, 1.97, 0.27, 0.09, 0.1, rx=90); m.cyl(glow('#ffb020', 1), s * 0.14, 1.97, 0.33, 0.05, 0.02, rx=90); m.tube(IRON, [(s * 0.4, 1.45, 0), (s * 0.6, 1.1, 0.1), (s * 0.5, 1.0, 0.5)], 0.05, 6); m.box(G, s * 0.5, 1.0, 0.58, 0.12, 0.12, 0.15)
@mdl('bird', ao=0.7, ground=False)
def _(m):
    m.ball(PAINT(1, 1, 0.55, 0.1), 0, 0, 0, 0.12, (1, 1, 2.2), 8, 6)
    for s, t in ((1, 1), (-1, 2)): m.part(t, (s * 0.08, 0, 0)); m.two(m.poly(PAINT(1, 1, 0.55, 0.1), [(s * 0.08, 0, 0.12), (s * 0.7, 0.05, -0.05), (s * 0.08, 0, -0.15)], [(0, 1, 2)]))

import beasts  # noqa: E402,F401
