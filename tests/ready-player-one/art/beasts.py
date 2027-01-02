"""Creatures, built on beast.py. Paint slots: 1 hide, 2 belly or accent, 3 glow."""
import math, random
from mathutils import Vector, noise
from beast import *
from kit import R as ROT, T as TR

rnd = random.uniform
HORNM = mat('#c8b898', 0.5, kind=HORN); DHORN = mat('#3a3028', 0.45, kind=HORN); TOOTH = mat('#d8ccb0', 0.35); CLAW = mat('#2a2420', 0.35)
GUM = mat('#5a1414', 0.35); DARK = mat('#0c0a0a', 0.5); EYEW = mat('#d8d0c0', 0.2)
GLOW = paint(3, 1, 0.4, 0, 0.6)

def counter(lo=-0.5, hi=0.1, top=0.75, mottle=0.15, f=1.0):
    """Darker along the back, blending to the belly colour underneath."""
    def fn(p, n):
        m = noise.noise(Vector(p) * f)
        return lerp(1.0, top, sstep(0.2, 0.9, n.y)) * (1 + mottle * m), sstep(hi, lo, n.y + m * 0.2)
    return fn

def eye(m, at, r, glow=GLOW, side=1, slit=True, look=(0.8, 0.1, 0.6)):
    at = V(at); d = V(look[0] * side, look[1], look[2]).normalized()
    m.blob(DARK, *(at - d * r * 0.3), r * 1.35, seg=10, rings=6)
    m.blob(glow, *at, r, seg=10, rings=8)
    if slit: m.blob(DARK, *(at + d * r * 0.82), r * 0.28, r * 0.8, r * 0.28, seg=6, rings=6)

def teeth(m, a, b, n, r, l, down=True, mt=TOOTH):
    a, b = V(a), V(b)
    for i in range(n):
        p = a.lerp(b, i / max(1, n - 1)); k = rnd(0.7, 1.2) * (1.5 if i == n - 2 else 1)
        m.rod(mt, p, p + V(0, (-1 if down else 1) * l * k, l * 0.1), r, r * 0.1, 5)

def claws(m, at, fwd, n, spread, l, r, mt=CLAW, toe=None, tl=0):
    at, fwd = V(at), V(fwd).normalized(); side = V(0, 1, 0).cross(fwd).normalized()
    for i in range(n):
        o = (i - (n - 1) / 2) / max(1, (n - 1) / 2); d = (fwd + side * o * spread).normalized(); p = at + side * o * r * 2.2
        if toe:
            q = p + d * tl; m.sweep(toe, [(*p, r * 1.7), (*p.lerp(q, 0.5) + V(0, r * 0.6, 0), r * 1.5), (*q, r * 1.2)], 6, 1); p = q
        m.spike(CLAW if mt is None else mt, p, p + d * l + V(0, -l * 0.45, 0), r, (0, l * 0.25, 0), 5, n=2)

def wing(m, s, L, root, elbow, wrist, tips, back, skin, bone, r, claw=CLAW, sag=0.22):
    """Two-boned bat wing. `back` is where the trailing edge meets the body."""
    root, elbow, wrist, back = V(root), V(elbow), V(wrist), V(back); tips = [V(t) for t in tips]
    m.bone('wing' + L, root, 'chest' if 'chest' in m.bi else 'body'); m.bone('wing2' + L, wrist, 'wing' + L)
    nrm = (tips[0] - wrist).cross(back - wrist).normalized()
    if nrm.y < 0: nrm = -nrm
    a, b, c = m.bi['wing' + L], m.bi['wing2' + L], m.bones[m.bi['wing' + L]][1]
    span = (wrist - root).length
    def w(p):
        p = V(*p); d = (p - root).length / span; o = (p - root).dot((wrist - root).normalized()) / span
        f = sstep(0.75, 1.25, o); g = sstep(0.0, 0.5, d)
        return [(c, 1 - g), (a, g * (1 - f)), (b, g * f)]
    m.on(w)
    m.sweep(bone, [(*root, r * 1.3), (*root.lerp(elbow, 0.5), r * 1.1), (*elbow, r * 0.9), (*elbow.lerp(wrist, 0.5), r * 0.75), (*wrist, r * 0.7)], 8, 2)
    m.blob(bone, *elbow, r * 1.05, seg=8, rings=6); m.blob(bone, *wrist, r * 1.0, seg=8, rings=6)
    up = (wrist - elbow).normalized()
    m.spike(claw, wrist, wrist + up * r * 5 + V(0, 0, r * 3), r * 0.6, (0, 0, r))
    for i, t in enumerate(tips):
        mid = wrist.lerp(t, 0.5) + nrm * r * 1.5 + (t - tips[min(i + 1, len(tips) - 1)]) * 0.08
        m.sweep(bone, [(*wrist, r * (0.7 if i == 0 else 0.45)), (*mid, r * (0.5 if i == 0 else 0.32)), (*t, r * 0.06)], 6, 3)
    m.web(skin, wrist, tips, sag, r * 1.6, 5, 6, nrm)
    # inner panel between the last finger, the arm and the body
    last = tips[-1]; grid = []
    for i in range(7):
        g = i / 6; top = wrist.lerp(elbow, min(1, g * 2)) if g < 0.5 else elbow.lerp(root, g * 2 - 1)
        bot = last.lerp(back, g); bot = bot.lerp(elbow, sag * 1.3 * math.sin(math.pi * g))
        grid.append([top.lerp(bot, j / 6) + nrm * r * 1.2 * math.sin(math.pi * g) * math.sin(math.pi * j / 6) for j in range(7)])
    m.sheet(skin, grid)
    m.sheet(skin, [[root, root.lerp(wrist, 0.5) - V(0, r, -r)], [elbow, elbow.lerp(wrist, 0.5)], [wrist, wrist + V(0, 0.001, 0)]])

# ------------------------------------------------------------------ dragon
@beast('dragon', dist=2.5, sharp=85)
def _(m):
    m.extra.update(pat=0.55, top=5.6, shift=(0, 0, -1.3))
    S1, S2 = paint(1, 1, 0.5, 0.05, kind=SCALES), paint(2, 1, 0.55, kind=SCUTES)
    MEM = paint(2, 0.75, 0.6, kind=MEMBRANE); BONEW = paint(1, 0.8, 0.5, kind=HIDE)
    spine = [(0, 0.5, -9.5), (0.3, 0.55, -7.6), (-0.2, 0.8, -5.8), (0, 1.3, -4.0), (0, 1.9, -2.4), (0, 2.15, -1.0), (0, 2.3, 0.6), (0, 2.7, 1.7), (0, 3.3, 2.4), (0, 3.95, 2.8), (0, 4.4, 3.4)]
    m.bone('body', (0, 2.1, -0.6)); m.bone('chest', (0, 2.25, 0.4), 'body')
    m.bone('neck1', (0, 2.7, 1.7), 'chest'); m.bone('neck2', (0, 3.3, 2.4), 'neck1'); m.bone('neck3', (0, 3.95, 2.8), 'neck2'); m.bone('head', (0, 4.4, 3.4), 'neck3')
    m.bone('jaw', (0, 4.22, 3.65), 'head')
    tails = [(0, 1.9, -2.2), (0, 1.45, -3.6), (0, 1.0, -5.0), (-0.1, 0.7, -6.5), (0.25, 0.55, -8.0)]
    for i, t in enumerate(tails): m.bone(f'tail{i + 1}', t, f'tail{i}' if i else 'body')
    tw = m.chain([f'tail{i + 1}' for i in range(5)], (0, 0.5, -9.8), 0.6); nw = m.chain(['chest', 'neck1', 'neck2', 'neck3', 'head'], (0, 4.4, 5.5), 0.6)
    def sw(p):
        z = p[2]
        if z < -2.6: return tw(p)
        if z < -1.8: return m.mix('body', 'tail1', sstep(-1.8, -2.6, z))
        if z < 1.2: return m.mix('body', 'chest', sstep(-0.8, 0.8, z))
        return nw(p)
    m.on(sw)
    rad = [(0.04, 0.04), (0.16, 0.18), (0.3, 0.34), (0.48, 0.55), (0.72, 0.8), (1.0, 1.0), (1.2, 1.25), (0.95, 1.05), (0.7, 0.78), (0.56, 0.62), (0.5, 0.54)]
    m.painted(counter(-0.6, -0.1, 0.7, 0.18, 0.8))
    m.sweep(S1, [(*p, *r) for p, r in zip(spine, rad)], 20, 4, shape=lambda u, a: 1 + 0.06 * max(0, math.sin(a)) ** 8)
    F = m.last; m.painted(None)
    # belly scutes
    m.sweep(S2, [(*F[i][0] - F[i][3] * F[i][5] * 0.42, F[i][4] * 0.72, F[i][5] * 0.66) for i in range(8, len(F) - 1, 2)], 12, 2)
    # dorsal spines
    for i in range(3, len(F) - 1, 2):
        p, t, A, B, rx, ry = F[i]; h = 0.25 + ry * 0.75
        b = p + B * ry * 0.9; m.spike(DHORN, b, b + B * h - t * h * 0.7, 0.06 + ry * 0.16, t * h * 0.15, 6, 0.5)
        if 14 < i < 30:
            for s in (-1, 1): q = p + (B * 0.8 + A * s * 0.55) * ry * 0.95; m.spike(DHORN, q, q + (B + A * s * 0.5) * h * 0.4 - t * h * 0.4, 0.1, seg=5, n=2)
    m.on('tail5'); m.spike(DHORN, (0.1, 0.5, -9.2), (0, 0.5, -10.6), 0.4, seg=6, flat=0.25)
    for s in (-1, 1): m.spike(DHORN, (0.15, 0.52, -8.9), (s * 0.8, 0.55, -9.6), 0.14)

    # skull
    m.on('head'); H = V(0, 4.4, 3.4)
    hp = lambda x, y, z: (H.x + x, H.y + y, H.z + z)
    m.push(*H, s=1.0); m.push(*(-H))
    m.painted(counter(-0.7, -0.3, 0.75, 0.15, 2))
    m.sweep(S1, [(*hp(0, 0.02, -0.3), 0.4, 0.42), (*hp(0, 0.1, 0.2), 0.62, 0.55), (*hp(0, 0.1, 0.7), 0.6, 0.48), (*hp(0, 0.0, 1.2), 0.42, 0.34), (*hp(0, -0.06, 1.9), 0.33, 0.26), (*hp(0, -0.06, 2.4), 0.3, 0.24), (*hp(0, -0.12, 2.65), 0.16, 0.12)], 16, 3, power=2.6)
    m.painted(None)
    m.sweep(GUM, [(*hp(0, -0.3, 0.4), 0.4, 0.1), (*hp(0, -0.28, 1.4), 0.3, 0.08), (*hp(0, -0.27, 2.4), 0.2, 0.06)], 8, 1)
    m.blob(GLOW, *hp(0, -0.3, 0.5), 0.25, 0.15, 0.3, seg=8, rings=6)
    for s in (-1, 1):
        eye(m, hp(s * 0.5, 0.22, 0.95), 0.11, GLOW, s)
        m.sweep(S1, [(*hp(s * 0.3, 0.36, 1.35), 0.08), (*hp(s * 0.52, 0.42, 0.95), 0.14), (*hp(s * 0.6, 0.45, 0.4), 0.14)], 8, 2)  # brow
        m.sweep(HORNM, [(*hp(s * 0.42, 0.45, 0.3), 0.2), (*hp(s * 0.75, 0.85, -0.4), 0.16), (*hp(s * 0.95, 1.05, -1.3), 0.1), (*hp(s * 0.85, 1.45, -2.0), 0.01)], 8, 4)
        m.sweep(HORNM, [(*hp(s * 0.55, 0.1, 0.2), 0.13), (*hp(s * 1.0, 0.15, -0.5), 0.09), (*hp(s * 1.25, 0.35, -1.1), 0.01)], 6, 3)
        m.spike(HORNM, hp(s * 0.55, -0.15, 0.3), hp(s * 1.0, -0.4, -0.4), 0.1)
        m.blob(DARK, *hp(s * 0.17, 0.1, 2.45), 0.06, 0.04, 0.08, seg=6, rings=4)
        m.spike(HORNM, hp(s * 0.2, 0.14, 2.2), hp(s * 0.3, 0.42, 2.0), 0.07)
        teeth(m, hp(s * 0.36, -0.28, 1.0), hp(s * 0.22, -0.26, 2.4), 7, 0.045, 0.2)
    for i in range(4): m.spike(DHORN, hp(0, 0.3 - i * 0.04 + (0.25 if i < 2 else 0), 0.2 + i * 0.5), hp(0, 0.75 - i * 0.1, -0.05 + i * 0.5), 0.09, flat=0.6)
    m.mouth('head', H + V(0, -0.4, 2.6))
    m.on('jaw')
    m.painted(counter(-0.3, 0.3, 0.9, 0.1, 2))
    m.sweep(S1, [(*hp(0, -0.3, 0.1), 0.45, 0.2), (*hp(0, -0.42, 0.8), 0.42, 0.16), (*hp(0, -0.42, 1.7), 0.28, 0.12), (*hp(0, -0.38, 2.45), 0.16, 0.08)], 12, 3, power=2.5)
    m.painted(None)
    m.sweep(GUM, [(*hp(0, -0.3, 0.5), 0.3, 0.06), (*hp(0, -0.3, 2.2), 0.14, 0.05)], 8, 1)
    for s in (-1, 1):
        teeth(m, hp(s * 0.32, -0.32, 1.0), hp(s * 0.17, -0.32, 2.3), 6, 0.04, 0.16, False)
        m.spike(HORNM, hp(s * 0.3, -0.5, 0.7), hp(s * 0.5, -0.85, 0.2), 0.08)
    m.spike(HORNM, hp(0, -0.45, 2.1), hp(0, -0.8, 1.8), 0.08)
    m.pop(); m.pop()

    # legs
    for s, L in ((1, 'L'), (-1, 'R')):
        hip, knee, ank, toe = V(s * 0.85, 2.0, -1.3), V(s * 1.35, 1.25, -0.5), V(s * 1.3, 0.55, -1.5), V(s * 1.3, 0.15, -1.1)
        m.bone('th' + L, hip, 'body'); m.bone('sh' + L, knee, 'th' + L); m.bone('ft' + L, ank, 'sh' + L)
        m.on(m.chain(['th' + L, 'sh' + L, 'ft' + L], toe, 0.35)); m.painted(counter(-0.8, -0.4, 0.8, 0.15, 1))
        m.sweep(S1, [(*(hip - V(s * 0.4, -0.2, 0)), 0.6, 0.7), (*hip, 0.62, 0.8), (*hip.lerp(knee, 0.6), 0.45, 0.55), (*knee, 0.32, 0.36), (*knee.lerp(ank, 0.4), 0.28, 0.32), (*ank, 0.2, 0.22), (*toe, 0.24, 0.16)], 12, 3, up=(0, 0, 1))
        m.painted(None); m.on('ft' + L); m.blob(S1, *(toe + V(0, 0, 0.15)), 0.36, 0.17, 0.45, seg=10, rings=6)
        claws(m, toe + V(0, 0, 0.35), (0, 0, 1), 3, 0.45, 0.45, 0.1, CLAW, S1, 0.35)
        m.on('sh' + L); m.spike(DHORN, ank + V(0, 0.1, -0.1), ank + V(0, 0.3, -0.6), 0.1)
        sh, el, wr, pw = V(s * 0.95, 2.2, 1.2), V(s * 1.5, 1.2, 0.8), V(s * 1.4, 0.35, 1.4), V(s * 1.4, 0.14, 1.7)
        m.bone('ua' + L, sh, 'chest'); m.bone('fa' + L, el, 'ua' + L); m.bone('hd' + L, wr, 'fa' + L)
        m.on(m.chain(['ua' + L, 'fa' + L, 'hd' + L], pw, 0.35)); m.painted(counter(-0.8, -0.4, 0.8, 0.15, 1))
        m.sweep(S1, [(*(sh - V(s * 0.4, -0.3, 0)), 0.5, 0.6), (*sh, 0.5, 0.6), (*sh.lerp(el, 0.5), 0.38, 0.42), (*el, 0.28, 0.3), (*el.lerp(wr, 0.4), 0.26, 0.28), (*wr, 0.18, 0.2), (*pw, 0.22, 0.14)], 12, 3, up=(0, 0, 1))
        m.painted(None); m.on('hd' + L); m.blob(S1, *(pw + V(0, 0, 0.1)), 0.32, 0.15, 0.38, seg=10, rings=6)
        claws(m, pw + V(0, 0, 0.3), (0, 0, 1), 4, 0.5, 0.4, 0.08, CLAW, S1, 0.3)
        m.on('fa' + L); m.spike(DHORN, el, el + V(s * 0.2, 0.2, -0.7), 0.12)
        m.on('ua' + L)
        for i in range(3): m.spike(DHORN, sh + V(s * 0.35, 0.3 - i * 0.3, 0.1 - i * 0.1), sh + V(s * 0.75, 0.5 - i * 0.3, -0.3 - i * 0.1), 0.12)
        # wings, half raised
        wing(m, s, L, (s * 0.8, 3.1, 0.9), (s * 2.6, 4.6, 0.2), (s * 4.4, 6.0, 1.0),
             [(s * 8.6, 5.6, -0.6), (s * 7.8, 4.2, -2.6), (s * 6.0, 3.2, -3.6), (s * 3.9, 2.7, -3.6)], (s * 0.9, 2.6, -1.6), MEM, BONEW, 0.24)

# ------------------------------------------------------------------ four legs
def quad(m, L=1.2, h=0.75, w=0.28, head='dog', tail=0.6, kind=FUR, leg=1.0, chest=1.0, neck=1.0):
    """Built in wolf units and scaled by the transform stack."""
    S1, S2 = paint(1, 1, 0.85 if kind == FUR else 0.6, kind=kind), paint(2, 1, 0.85, kind=kind)
    k = h / 0.75; m.extra['pat'] = 3.2 / k
    # all coordinates below are for a wolf 0.75 tall; proportions vary by factors
    lz, bw = L / 1.2 / k, w / 0.28 / k
    Y = lambda y: y * k
    P = lambda x, y, z: (x * k * bw, Y(y), z * k * lz)
    r = lambda a: a * k * (bw + 1) / 2
    cat = head in ('cat', 'lion')
    nk = [(0, 0.78, 0.42), (0, 0.78 + 0.12 * neck, 0.6), (0, 0.78 + 0.22 * neck, 0.72)]
    m.bone('body', P(0, 0.72, -0.1)); m.bone('chest', P(0, 0.74, 0.2), 'body'); m.bone('neck1', P(*nk[0]), 'chest'); m.bone('neck2', P(*nk[1]), 'neck1'); m.bone('head', P(*nk[2]), 'neck2')
    hx, hy, hz = nk[2]
    Q = lambda x, y, z: (x * k * (bw + 1) / 2, Y(hy) + y * k, hz * k * lz + z * k)
    m.bone('jaw', Q(0, -0.06, 0.08), 'head')
    if cat: tp = [(0, 0.76, -0.6), (0, 0.62, -0.6 - tail * 0.4), (0, 0.6, -0.6 - tail * 0.8), (0, 0.85, -0.6 - tail * 1.05)]
    else: tp = [(0, 0.78, -0.6), (0, 0.7, -0.6 - tail * 0.4), (0, 0.55, -0.6 - tail * 0.75), (0, 0.42, -0.6 - tail)]
    for i in range(3): m.bone(f'tail{i + 1}', P(*tp[i]), f'tail{i}' if i else 'body')
    nw = m.chain(['chest', 'neck1', 'neck2', 'head'], Q(0, 0, 0.4), 0.6)
    def sw(p):
        z = p[2] / (k * lz)
        return m.mix('body', 'chest', sstep(-0.25, 0.2, z)) if z < 0.3 else nw(p)
    m.on(sw); m.painted(counter(-0.5, 0.0, 0.7, 0.2, 6 / k))
    c = chest
    body = [((0, 0.74, -0.68), 0.06, 0.07), ((0, 0.73, -0.58), 0.17, 0.18), ((0, 0.72, -0.4), 0.2, 0.21), ((0, 0.75, -0.12), 0.16 if head == 'dog' else 0.2, 0.16 if head == 'dog' else 0.2),
            ((0, 0.71, 0.15), 0.2 * c, 0.25 * c), ((0, 0.73, 0.36), 0.19 * c, 0.25 * c), (nk[0], 0.16 * c, 0.2 * c), (nk[1], 0.12, 0.15), (nk[2], 0.1, 0.12)]
    m.sweep(S1, [(*P(*p), a * k * bw, b * k) for p, a, b in body], 16, 3)
    m.painted(None)
    if head == 'dog':  # ruff
        m.painted(counter(-0.5, 0.0, 0.65, 0.25, 8 / k))
        m.sweep(S1, [(*P(0, 0.74, 0.2), 0.2 * k * bw, 0.24 * k), (*P(0, 0.77, 0.38), 0.23 * k * bw, 0.27 * k), (*P(*nk[1]), 0.16 * k, 0.19 * k), (*P(*nk[2]), 0.1 * k, 0.12 * k)], 14, 3, shape=lambda u, a: 1 + 0.12 * math.sin(a * 7 + u * 9) * (1 - u))
        m.painted(None)
    m.on(m.chain(['tail1', 'tail2', 'tail3'], P(*tp[3]), 0.6))
    tr = [0.05, 0.09, 0.08, 0.01] if head == 'dog' else [0.035, 0.03, 0.028, 0.02]
    m.sweep(S1, [(*P(*p), r(a)) for p, a in zip(tp, tr)], 8, 3)
    if head == 'lion': m.on('tail3'); m.blob(paint(2, 0.6, 0.9, kind=FUR), *P(*tp[3]), r(0.06), r(0.08), r(0.06), seg=8, rings=6)
    # head
    m.on('head')
    sn, drop, hw = {'dog': (0.36, 0.07, 0.13), 'cat': (0.17, 0.04, 0.15), 'lion': (0.26, 0.07, 0.16)}[head]
    m.painted(counter(-0.6, -0.1, 0.8, 0.1, 8 / k))
    m.sweep(S1, [(*Q(0, 0.0, -0.1), r(hw * 0.7), r(0.1)), (*Q(0, 0.03, 0.03), r(hw), r(0.13)), (*Q(0, 0.01, 0.13), r(hw * 0.85), r(0.11)), (*Q(0, -drop * 0.6, 0.1 + sn * 0.6), r(hw * (0.6 if head == 'lion' else 0.48)), r(0.075)), (*Q(0, -drop, 0.1 + sn), r(hw * 0.36), r(0.05)), (*Q(0, -drop * 1.05, 0.13 + sn), r(0.02), r(0.02))], 14, 3)
    m.painted(None)
    m.blob(DARK, *Q(0, -drop + 0.025, 0.12 + sn), r(0.035 if not cat else 0.025), r(0.028), r(0.025), seg=8, rings=6)
    for s in (-1, 1):
        eye(m, Q(s * hw * 0.55, 0.06, 0.17), r(0.022 if not cat else 0.03), GLOW, s, cat, (0.5, 0.1, 0.85))
        m.sweep(S1, [(*Q(s * hw * 0.3, 0.1, 0.19), r(0.02)), (*Q(s * hw * 0.65, 0.1, 0.14), r(0.03)), (*Q(s * hw * 0.8, 0.08, 0.06), r(0.02))], 6, 1)
        if head == 'lion': m.blob(S1, *Q(s * 0.12, 0.13, -0.02), r(0.045), r(0.045), r(0.02), seg=8, rings=6)
        else: m.spike(S1, Q(s * hw * 0.6, 0.1, -0.01), Q(s * hw * 0.85, 0.27 if head == 'dog' else 0.24, -0.03), r(0.06), flat=0.45)
        m.rod(TOOTH, Q(s * hw * 0.3, -drop - 0.03, 0.06 + sn * 0.85), Q(s * hw * 0.3, -drop - 0.1, 0.07 + sn * 0.85), r(0.014), r(0.002), 5)
    if head == 'lion':
        m.on('neck2'); bm = m.blob(paint(2, 0.55, 0.95, kind=FUR), *Q(0, -0.04, -0.06), r(0.27), r(0.3), r(0.2), seg=16, rings=12); m.displace(bm, r(0.05), 9 / k)
    m.mouth('head', Q(0, -drop, 0.12 + sn))
    m.on('jaw')
    m.sweep(S2, [(*Q(0, -0.07, 0.04), r(hw * 0.6), r(0.04)), (*Q(0, -0.08 - drop * 0.5, 0.1 + sn * 0.5), r(hw * 0.4), r(0.03)), (*Q(0, -drop - 0.06, 0.08 + sn * 0.9), r(hw * 0.25), r(0.02))], 8, 2)
    m.sweep(GUM, [(*Q(0, -0.05, 0.08), r(hw * 0.35), r(0.02)), (*Q(0, -drop - 0.035, 0.08 + sn * 0.8), r(hw * 0.2), r(0.015))], 6, 1)
    # legs
    for s, N in ((1, 'L'), (-1, 'R')):
        x = s * 0.11; z = 0.7 if cat else 1.0
        g = leg
        for (a, b, c, par, pts, rr) in (('th', 'sh', 'ft', 'body', [(x, 0.68, -0.42), (x * 1.1, 0.46, -0.42 + 0.12 * z), (x, 0.24, -0.42 - 0.1 * z), (x, 0.04, -0.42 - 0.05 * z)], [0.12, 0.08, 0.042, 0.04]),
                                        ('ua', 'fa', 'hd', 'chest', [(x, 0.66, 0.32), (x * 1.05, 0.44, 0.32 - 0.06 * z), (x, 0.14, 0.32), (x, 0.04, 0.35)], [0.09, 0.062, 0.04, 0.04])):
            J = [V(P(*p)) for p in pts]
            m.bone(a + N, J[0], par); m.bone(b + N, J[1], a + N); m.bone(c + N, J[2], b + N)
            m.on(m.chain([a + N, b + N, c + N], J[3] + V(0, 0, 0.05 * k), 0.35))
            m.painted(lambda p, n: (0.85, sstep(0.4 * k, 0.1 * k, p.y) * 0.7))
            m.sweep(S1, [(*(J[0] + V(-s * 0.06 * k, 0.12 * k, 0)), r(rr[0] * 0.5 * g), r(rr[0] * 0.7 * g)), (*J[0], r(rr[0] * 0.8 * g), r(rr[0] * 1.3 * g)), (*J[0].lerp(J[1], 0.5), r(rr[0] * 0.75 * g), r(rr[0] * 1.05 * g)), (*J[1], r(rr[1] * g), r(rr[1] * 1.15 * g)), (*J[1].lerp(J[2], 0.5), r(rr[1] * 0.8 * g)), (*J[2], r(rr[2] * g)), (*J[3], r(rr[3] * g))], 10, 3, up=(0, 0, 1))
            m.painted(None); m.on(c + N)
            m.blob(S2, J[3].x, 0.035 * k, J[3].z + 0.03 * k, r(0.055 * g), 0.038 * k, 0.075 * k, seg=8, rings=6)
            if not cat or head == 'lion': claws(m, (J[3].x, 0.03 * k, J[3].z + 0.09 * k), (0, 0, 1), 3, 0.3, 0.04 * k, r(0.012))

@beast('wolf', sharp=85, dist=0.4)
def _(m): quad(m, 1.25, 0.78, 0.27, 'dog', 0.6, chest=1.1)
@beast('cat', sharp=85, dist=0.15)
def _(m): quad(m, 0.42, 0.25, 0.1, 'cat', 0.9, leg=1.0)
@beast('lion', sharp=85, dist=0.5)
def _(m): quad(m, 1.8, 1.0, 0.42, 'lion', 0.9, leg=1.25, chest=1.1)
@beast('horse', sharp=85, dist=0.6)
def _(m):
    """A saddled spectral steed in real metres. The seat is at (0, 1.6, 0)."""
    m.extra['pat'] = 2.2; m.extra['top'] = 1.6
    COAT = paint(1, 1, 0.5); MANE = paint(3, 1, 0.6, 0, 0.22); MANE2 = paint(2, 1, 0.7, 0, 0.08)
    HIDE_ = mat('#3a2416', 0.5); CLOTHM = mat('#1c2c5a', 0.9, kind=CLOTH); TRIM = mat('#c8a048', 0.35, 0.9); HOOF = mat('#2a3448', 0.35, 0.3, 0.1)
    nk = [(0, 1.38, 0.62), (0, 1.72, 0.9), (0, 2.02, 1.12)]
    m.bone('body', (0, 1.28, -0.15)); m.bone('chest', (0, 1.28, 0.3), 'body'); m.bone('neck1', nk[0], 'chest'); m.bone('neck2', nk[1], 'neck1'); m.bone('head', nk[2], 'neck2')
    H0 = V(nk[2]); D = V(0, -0.72, 0.69).normalized(); U = V(0, 0.69, 0.72).normalized()
    Q = lambda x, u, d: H0 + V(x, 0, 0) + U * u + D * d
    m.bone('jaw', Q(0, -0.08, 0.12), 'head')
    tp = [(0, 1.5, -0.86), (0, 1.42, -1.05), (0, 1.1, -1.14), (0, 0.55, -1.18)]
    for i in range(3): m.bone(f'tail{i + 1}', tp[i], f'tail{i}' if i else 'body')
    nw = m.chain(['chest', 'neck1', 'neck2', 'head'], Q(0, 0, 0.5), 0.6)
    sw = lambda p: m.mix('body', 'chest', sstep(-0.3, 0.3, p[2])) if p[2] < 0.45 else nw(p)
    m.on(sw); m.painted(counter(-0.7, 0.0, 0.8, 0.12, 3))
    body = [(0, 1.4, -0.93, 0.05, 0.06), (0, 1.36, -0.86, 0.17, 0.2), (0, 1.32, -0.68, 0.26, 0.29), (0, 1.3, -0.45, 0.27, 0.3), (0, 1.25, -0.15, 0.27, 0.3), (0, 1.24, 0.12, 0.28, 0.32),
            (0, 1.27, 0.38, 0.25, 0.34), (0, 1.36, 0.6, 0.2, 0.3), (0, 1.55, 0.77, 0.15, 0.25), (0, 1.74, 0.91, 0.12, 0.2), (0, 1.9, 1.03, 0.1, 0.15), (0, 2.02, 1.12, 0.08, 0.1)]
    m.sweep(COAT, body, 20, 3); F = m.last
    m.painted(None)
    # mane: locks falling to one side
    m.on(nw)
    for i in range(16):
        u = 0.6 + 0.38 * i / 15; b = m.surf(u, 90, 0.95, F); L = rnd(0.22, 0.34)
        m.sweep(MANE if i % 3 else MANE2, [(*b, 0.012, 0.04), (*(b + V(0.07, 0.03, -0.03)), 0.02, 0.05), (*(b + V(0.15, -L * 0.5, -0.08)), 0.018, 0.045), (*(b + V(0.17, -L, -0.14)), 0.003, 0.005)], 6, 2, up=(0, 0, 1))
    m.on(m.chain(['tail1', 'tail2', 'tail3'], tp[3], 0.6))
    m.sweep(COAT, [(*tp[0], 0.05), (*tp[1], 0.05), (0, 1.3, -1.1, 0.03)], 8, 2)
    for i in range(9):
        a = i * 2.4; o = V(math.cos(a) * 0.06, 0, math.sin(a) * 0.05); L = rnd(0.85, 1.1)
        m.sweep(MANE if i % 2 else MANE2, [(*(V(tp[0]).lerp(V(tp[1]), 0.5) + o * 0.3), 0.03), (*(V(tp[1]) + o * 0.7), 0.05), (*(V(tp[2]) + o), 0.06), (*(V(tp[2]) + o * 1.4 + V(0, -0.55 * L, -0.05)), 0.04), (*(V(tp[2]) + o * 1.5 + V(0, -0.7 * L, -0.07)), 0.005)], 6, 2, up=(0, 0, 1))
    # head
    m.on('head'); m.painted(counter(-0.8, -0.2, 0.85, 0.08, 5))
    m.sweep(COAT, [(*Q(0, 0.0, -0.08), 0.05, 0.06), (*Q(0, 0.0, 0.02), 0.1, 0.12), (*Q(0, -0.03, 0.14), 0.11, 0.15), (*Q(0, -0.01, 0.28), 0.085, 0.11), (*Q(0, 0.0, 0.42), 0.065, 0.08), (*Q(0, -0.005, 0.54), 0.07, 0.08), (*Q(0, -0.01, 0.6), 0.05, 0.055), (*Q(0, -0.01, 0.62), 0.015, 0.015)], 16, 3, up=U)
    m.painted(None)
    for s in (-1, 1):
        m.blob(COAT, *Q(s * 0.06, -0.09, 0.13), 0.05, 0.1, 0.1, seg=10, rings=8)
        eye(m, Q(s * 0.1, 0.03, 0.17), 0.022, GLOW, s, False, (1, 0.1, 0.3))
        m.blob(DARK, *Q(s * 0.045, 0.03, 0.585), 0.014, 0.022, 0.014, seg=6, rings=4)
        m.spike(COAT, Q(s * 0.055, 0.06, -0.01), Q(s * 0.08, 0.17, -0.13), 0.035, flat=0.5)
        m.sweep(HIDE_, [(*Q(s * 0.08, 0.02, 0.0), 0.008), (*Q(s * 0.118, -0.03, 0.2), 0.008), (*Q(s * 0.075, -0.03, 0.47), 0.008)], 5, 2)
        m.torus(TRIM, *Q(s * 0.075, -0.04, 0.5), 0.025, 0.006, 10, 4, rz=90)
    m.sweep(HIDE_, [(*Q(0, -0.005, 0.44), 0.074, 0.088), (*Q(0, -0.005, 0.47), 0.075, 0.088)], 16, 1, up=U)
    m.sweep(HIDE_, [(*Q(0, 0.0, 0.07), 0.112, 0.14), (*Q(0, 0.0, 0.1), 0.114, 0.145)], 16, 1, up=U)
    m.sweep(MANE, [(*Q(0, 0.1, -0.02), 0.04, 0.015), (*Q(0, 0.135, 0.08), 0.04, 0.015), (*Q(0, 0.13, 0.2), 0.005, 0.005)], 6, 2, up=U)
    m.mouth('head', Q(0, -0.03, 0.62))
    # reins
    m.on(lambda p: m.mix('chest', 'head', sstep(0.45, 1.3, p[2])))
    for s in (-1, 1): m.sweep(HIDE_, [(*Q(s * 0.075, -0.04, 0.5), 0.008), (s * 0.17, 1.62, 0.95, 0.008), (s * 0.14, 1.8, 0.5, 0.008), (s * 0.1, 1.9, 0.36, 0.008)], 4, 3)
    # tack
    m.on(sw)
    def band(mt, z0, z1, k, a0, a1, n=6):
        def u_at(z):
            for i in range(len(F) - 1):
                if F[i][0].z <= z <= F[i + 1][0].z: return (i + (z - F[i][0].z) / (F[i + 1][0].z - F[i][0].z)) / (len(F) - 1)
        m.sheet(mt, [[m.surf(u_at(lerp(z0, z1, i / n)), lerp(a0, a1, j / 12), k, F) for j in range(13)] for i in range(n + 1)])
    band(CLOTHM, -0.36, 0.34, 1.04, -15, 195); band(TRIM, -0.36, 0.34, 1.05, -15, -8); band(TRIM, -0.36, 0.34, 1.05, 188, 195)
    band(HIDE_, 0.1, 0.17, 1.06, 180, 360, 1)
    m.sweep(HIDE_, [(0, 1.6, -0.3, 0.1, 0.04), (0, 1.6, -0.24, 0.2, 0.07), (0, 1.56, -0.08, 0.2, 0.05), (0, 1.57, 0.1, 0.17, 0.05), (0, 1.63, 0.24, 0.12, 0.06), (0, 1.64, 0.3, 0.05, 0.03)], 14, 3)
    for s in (-1, 1):
        m.sweep(HIDE_, [(s * 0.15, 1.58, 0.02, 0.2, 0.02), (s * 0.28, 1.42, 0.04, 0.18, 0.02), (s * 0.31, 1.2, 0.08, 0.12, 0.015)], 8, 2, up=(1, 0, 0))
        m.sweep(HIDE_, [(s * 0.2, 1.56, 0.08, 0.012), (s * 0.32, 1.3, 0.12, 0.012), (s * 0.34, 1.0, 0.16, 0.012)], 4, 2)
        m.torus(TRIM, s * 0.34, 0.95, 0.16, 0.06, 0.01, 10, 4, rx=90)
    # legs
    for s, N in ((1, 'L'), (-1, 'R')):
        x = s * 0.15
        for (a, b, c, par, pts, path) in (
            ('th', 'sh', 'ft', 'body', [(x, 1.3, -0.62), (x * 1.05, 0.98, -0.5), (x, 0.58, -0.74), (x, 0.08, -0.68)],
             [((x * 0.6, 1.5, -0.62), 0.08, 0.14), ((x, 1.3, -0.62), 0.13, 0.24), ((x * 1.05, 1.02, -0.56), 0.1, 0.17), ((x, 0.8, -0.66), 0.065, 0.1), ((x, 0.58, -0.74), 0.05, 0.075), ((x, 0.38, -0.72), 0.035, 0.045), ((x, 0.2, -0.72), 0.045, 0.055), ((x, 0.09, -0.68), 0.04, 0.045)]),
            ('ua', 'fa', 'hd', 'chest', [(x, 1.25, 0.48), (x, 0.92, 0.44), (x, 0.52, 0.47), (x, 0.08, 0.5)],
             [((x * 0.6, 1.5, 0.42), 0.07, 0.12), ((x, 1.25, 0.5), 0.11, 0.18), ((x, 0.95, 0.46), 0.08, 0.11), ((x, 0.72, 0.46), 0.06, 0.075), ((x, 0.52, 0.47), 0.05, 0.06), ((x, 0.36, 0.47), 0.035, 0.042), ((x, 0.2, 0.47), 0.045, 0.055), ((x, 0.09, 0.51), 0.04, 0.045)])):
            J = [V(p) for p in pts]
            m.bone(a + N, J[0], par); m.bone(b + N, J[1], a + N); m.bone(c + N, J[2], b + N)
            ch = m.chain([a + N, b + N, c + N], J[3], 0.3)
            m.on(lambda p, ch=ch, par=par, top=J[0].y: [(j, w * (1 - sstep(top - 0.15, top + 0.15, p[1]))) for j, w in ch(p)] + [(m.bi[par], sstep(top - 0.15, top + 0.15, p[1]))])
            m.painted(lambda p, n: (lerp(0.7, 1.0, sstep(0.2, 1.0, p.y)), sstep(0.9, 0.2, p.y) * 0.8))
            m.sweep(COAT, [(*p, r0, r1) for p, r0, r1 in path], 12, 3, up=(0, 0, 1))
            m.painted(None); m.on(c + N)
            m.cyl(HOOF, J[3].x, 0.05, J[3].z + 0.02, 0.07, 0.1, 0.05, seg=12)
            for i in range(5):  # feathering of light at the fetlocks
                an = i * 1.256; o = V(math.cos(an) * 0.04, 0, math.sin(an) * 0.04); b0 = V(J[3].x, 0.24, J[3].z - 0.03) + o
                m.spike(MANE, b0, b0 + o * 1.2 + V(0, -0.16, -0.06), 0.025, n=2, seg=4)

# ------------------------------------------------------------------ crawlers
@beast('spider', sharp=85, dist=0.5)
def _(m):
    m.extra['pat'] = 2.5
    S1, S2 = paint(1, 1, 0.4, 0.1, kind=SHELL), paint(2, 1, 0.7, kind=FUR)
    m.bone('body', (0, 0.62, 0.2)); m.bone('tail1', (0, 0.68, -0.15), 'body')
    m.on('body'); m.sweep(S1, [(0, 0.62, -0.15, 0.15, 0.1), (0, 0.64, 0.1, 0.36, 0.22), (0, 0.64, 0.4, 0.32, 0.22), (0, 0.62, 0.62, 0.2, 0.16), (0, 0.6, 0.7, 0.1, 0.08)], 14, 3)
    m.on('tail1')
    m.painted(lambda p, n: (0.8 + 0.5 * (0.5 + 0.5 * math.sin(p.z * 22 + abs(p.x) * 8)) * sstep(0.3, 0.8, n.y), sstep(0.0, -0.6, n.y)))
    m.sweep(S1, [(0, 0.66, -0.1, 0.12, 0.1), (0, 0.8, -0.4, 0.5, 0.42), (0, 0.88, -0.8, 0.62, 0.52), (0, 0.82, -1.2, 0.45, 0.4), (0, 0.7, -1.45, 0.1, 0.1)], 18, 4)
    F = m.last; m.painted(None)
    for i in range(5):
        for s in (60, 120):
            p = m.surf(0.25 + i * 0.13, s, 0.97, F); m.spike(S1, p, p + V(0.12 if s < 90 else -0.12, 0.18, -0.1), 0.05)
        p = m.surf(0.3 + i * 0.12, 90, 0.98, F); m.blob(GLOW, *p, 0.07 - abs(i - 2) * 0.012, 0.03, 0.06, seg=8, rings=4)
    m.on('body')
    for i, (x, y, z, r) in enumerate(((0.07, 0.68, 0.66, 0.05), (0.17, 0.7, 0.58, 0.035), (0.1, 0.78, 0.56, 0.03), (0.22, 0.76, 0.46, 0.025))):
        for s in (-1, 1): m.blob(GLOW, s * x, y, z, r, seg=8, rings=6)
    m.mouth('body', (0, 0.55, 0.8))
    for s, N in ((1, 'L'), (-1, 'R')):
        m.bone('jaw' + N, (s * 0.1, 0.56, 0.62), 'body')
        m.sweep(S2, [(s * 0.1, 0.58, 0.6, 0.08), (s * 0.13, 0.48, 0.76, 0.08), (s * 0.12, 0.38, 0.8, 0.05)], 8, 2)
        m.spike(TOOTH, (s * 0.12, 0.4, 0.8), (s * 0.04, 0.22, 0.78), 0.035, (0, 0, 0.06))
        m.on('body'); m.sweep(S2, [(s * 0.2, 0.58, 0.55, 0.04), (s * 0.32, 0.62, 0.85, 0.04), (s * 0.3, 0.35, 1.0, 0.03)], 6, 2)
    for i in range(4):
        for s, N in ((1, 'L'), (-1, 'R')):
            a = 0.75 - i * 0.5; d = V(s * math.cos(a), 0, math.sin(a)); o = V(s * 0.25, 0.62, 0.42 - i * 0.14); ln = 1.5 if i in (0, 3) else 1.3
            m.bone(f'leg{i}{N}', o, 'body')
            k1, k2, k3 = o + d * 0.3 + V(0, 0.25, 0), o + d * 0.65 + V(0, 0.62, 0), o + d * (ln * 0.82) + V(0, 0.05, 0); ft = o + d * ln; ft.y = 0
            m.sweep(S2, [(*o, 0.07), (*k1, 0.075), (*k2, 0.06)], 8, 2); m.blob(S1, *k2, 0.075, seg=8, rings=6)
            m.sweep(S1, [(*k2, 0.06), (*k3, 0.045), (*ft, 0.008)], 8, 2)
            m.spike(CLAW, k2, k2 + V(0, 0.16, 0) + d * 0.05, 0.03)

@beast('snake', sharp=85, dist=0.3)
def _(m):
    m.extra['pat'] = 2.2
    S1 = paint(1, 1, 0.4, 0.1, kind=SCALES)
    pts = [V(0.45 * math.sin(i * 1.1) * min(1, i / 2), 0.13 - i * 0.008, -i * 0.42) for i in range(7)]
    m.bone('body', pts[0])
    for i in range(6): m.bone(f'tail{i + 1}', pts[i], f'tail{i}' if i else 'body')
    nk = [V(0, 0.13, 0), V(0, 0.35, 0.3), V(0, 0.7, 0.32), V(0, 0.98, 0.42)]
    m.bone('neck1', nk[0], 'body'); m.bone('neck2', nk[1], 'neck1'); m.bone('neck3', nk[2], 'neck2'); m.bone('head', nk[3], 'neck3'); m.bone('jaw', (0, 0.97, 0.5), 'head')
    tw = m.chain([f'tail{i + 1}' for i in range(6)], pts[6], 0.6); nw = m.chain(['neck1', 'neck2', 'neck3', 'head'], (0, 1, 0.9), 0.6)
    m.on(lambda p: tw(p) if p[2] < 0 else nw(p))
    m.painted(lambda p, n: (0.65 + 0.5 * sstep(0.2, 0.6, abs(math.sin((p.z + p.y) * 9))), sstep(0.2, -0.5, n.y - max(0, n.z) * 0.8 * (p.y > 0.3))))
    rr = [0.015, 0.06, 0.1, 0.13, 0.14, 0.14, 0.14, 0.13, 0.12, 0.1]
    path = [(*p, r, r * 0.9) for p, r in zip(pts[::-1] + nk[1:], rr)]
    m.sweep(S1, path, 12, 4)
    m.painted(lambda p, n: (0.9, sstep(-0.2, 0.5, n.z)))
    m.sweep(S1, [(0, 0.45, 0.3, 0.12, 0.07), (0, 0.7, 0.29, 0.36, 0.07), (0, 0.9, 0.34, 0.32, 0.07), (0, 1.02, 0.42, 0.1, 0.06)], 12, 3, up=(0, 0, 1))
    m.painted(None); m.on('head')
    m.sweep(S1, [(0, 1.0, 0.38, 0.1, 0.08), (0, 1.03, 0.52, 0.15, 0.09), (0, 1.02, 0.7, 0.1, 0.065), (0, 1.0, 0.84, 0.05, 0.035)], 12, 3, power=2.5)
    for s in (-1, 1): eye(m, (s * 0.11, 1.06, 0.62), 0.028, GLOW, s); m.rod(TOOTH, (s * 0.05, 0.98, 0.76), (s * 0.05, 0.86, 0.74), 0.015, 0.002, 5)
    m.mouth('head', (0, 0.98, 0.85)); m.on('jaw')
    m.sweep(paint(2, 1, 0.5, kind=SCALES), [(0, 0.95, 0.48, 0.12, 0.04), (0, 0.95, 0.66, 0.09, 0.035), (0, 0.96, 0.8, 0.04, 0.02)], 8, 2)
    m.rod(GUM, (0, 0.975, 0.6), (0, 0.975, 0.95), 0.012, 0.004, 4)

@beast('blob', sharp=85, dist=0.4)
def _(m):
    m.extra['pat'] = 2
    G = paint(1, 1, 0.12, 0.1, 0.06)
    m.bone('body', (0, 0, 0)); m.bone('head', (0, 0.5, 0), 'body'); m.bone('jaw', (0, 0.3, 0.3), 'body')
    m.on(lambda p: m.mix('body', 'head', sstep(0.1, 0.8, p[1])))
    bm = m.lathe(G, [(0.7, 0), (0.86, 0.08), (0.84, 0.25), (0.72, 0.5), (0.55, 0.75), (0.32, 0.93), (0, 1.0)], seg=24); m.subsurf(bm, 1); m.displace(bm, 0.07, 2.2)
    for i in range(7): a = i * 0.9; m.blob(G, math.sin(a) * 0.78, 0.06, math.cos(a) * 0.78, 0.2, 0.09, 0.2, seg=8, rings=6)
    m.on('head')
    for s in (-1, 1): m.blob(EYEW, s * 0.2, 0.62, 0.56, 0.11, seg=10, rings=8); m.blob(DARK, s * 0.21, 0.62, 0.65, 0.05, seg=8, rings=6)
    m.on('jaw'); m.blob(DARK, 0, 0.36, 0.76, 0.22, 0.07, 0.06, seg=10, rings=6)

# ------------------------------------------------------------------ things in the dark
def tatters(m, mt, y, r, n, length, w, parent='body', pre='tent'):
    for i in range(n):
        a = i / n * 2 * math.pi + 0.3; d = V(math.sin(a), 0, math.cos(a)); o = d * r + V(0, y, 0); L = length * rnd(0.7, 1.2)
        m.bone(f'{pre}{i}', o, parent)
        m.sweep(mt, [(*o, w, 0.02), (*(o + d * 0.08 - V(0, L * 0.5, 0)), w * 0.8, 0.02), (*(o + d * 0.12 - V(0, L, 0)), 0.01, 0.01)], 4, 2, up=tuple(d))

def clawhand(m, at, d, r, l, skin, n=4):
    at, d = V(at), V(d).normalized(); side = d.cross(V(0, 1, 0)).normalized()
    m.blob(skin, *at, r * 1.3, r, r * 1.3, seg=8, rings=6)
    for i in range(n):
        o = (i - (n - 1) / 2) / 1.5; f = (d + side * o * 0.5).normalized()
        m.sweep(CLAW, [(*(at + side * o * r), r * 0.35), (*(at + side * o * r + f * l * 0.5), r * 0.28), (*(at + side * o * r + f * l - V(0, l * 0.35, 0)), r * 0.03)], 5, 2)

@beast('wraith', ground=False, sharp=85, dist=0.6)
def _(m):
    m.extra['pat'] = 2.0; m.extra['top'] = 2.2
    D, D2 = paint(1, 1, 0.95, kind=CLOTH), paint(1, 0.6, 0.95, kind=CLOTH)
    m.bone('body', (0, 1.0, 0)); m.bone('chest', (0, 1.3, 0), 'body'); m.bone('head', (0, 1.75, 0.05), 'chest')
    m.bone('tail1', (0, 0.9, -0.05), 'body'); m.bone('tail2', (0, 0.5, -0.25), 'tail1'); m.bone('tail3', (0, 0.2, -0.5), 'tail2')
    m.on(m.chain(['tail1', 'tail2', 'tail3'], (0, 0.0, -0.8), 0.6))
    fold = lambda u, a: 1 + 0.14 * math.sin(a * 9 + u * 3) * (0.4 + u)
    m.sweep(D, [(0, 1.2, 0, 0.26, 0.2), (0, 0.9, -0.05, 0.3, 0.24), (0, 0.5, -0.25, 0.22, 0.2), (0, 0.2, -0.5, 0.12, 0.12), (0, 0.05, -0.85, 0.01, 0.01)], 18, 3, up=(0, 0, 1), shape=fold)
    tatters(m, D2, 1.0, 0.26, 8, 0.75, 0.12)
    m.on(lambda p: m.mix('body', 'chest', sstep(1.0, 1.4, p[1])))
    m.sweep(D, [(0, 1.0, 0, 0.27, 0.21), (0, 1.3, 0, 0.25, 0.18), (0, 1.6, 0.02, 0.36, 0.22), (0, 1.75, 0.03, 0.2, 0.16)], 16, 3, up=(0, 0, 1), shape=lambda u, a: 1 + 0.06 * math.sin(a * 8))
    m.on('chest')
    m.two(m.sweep(D2, [(0, 1.82, 0.02, 0.16, 0.15), (0, 1.7, 0.02, 0.42, 0.28), (0, 1.45, 0, 0.5, 0.33)], 18, 3, up=(0, 0, 1), cap=False, shape=lambda u, a: 1 + 0.1 * math.sin(a * 11) * u))
    m.blob(GLOW, 0, 1.5, 0.27, 0.05, 0.07, 0.03, seg=8, rings=6)
    m.on('head')
    m.sweep(D, [(0, 1.72, -0.02, 0.2, 0.2), (0, 1.92, 0.04, 0.25, 0.27), (0, 2.1, 0.02, 0.2, 0.24), (0, 2.22, -0.1, 0.08, 0.12), (0, 2.26, -0.28, 0.01, 0.01)], 16, 3, up=(0, 0, 1))
    m.blob(DARK, 0, 1.92, 0.2, 0.16, 0.19, 0.13, seg=12, rings=8)
    m.blob(mat('#8a8478', 0.7), 0, 1.93, 0.27, 0.09, 0.11, 0.06, seg=10, rings=8)
    for s in (-1, 1): m.blob(DARK, s * 0.04, 1.95, 0.315, 0.03, 0.028, 0.02, seg=8, rings=6); m.blob(GLOW, s * 0.04, 1.95, 0.33, 0.016, seg=6, rings=4)
    m.blob(DARK, 0, 1.86, 0.315, 0.035, 0.02, 0.02, seg=6, rings=4)
    m.mouth('head', (0, 1.9, 0.4))
    for s, N in ((1, 'L'), (-1, 'R')):
        a, b, c = V(s * 0.32, 1.62, 0.02), V(s * 0.52, 1.3, 0.1), V(s * 0.55, 1.12, 0.45)
        m.bone('ua' + N, a, 'chest'); m.bone('fa' + N, b, 'ua' + N)
        m.on(m.chain(['ua' + N, 'fa' + N], c, 0.4))
        m.two(m.sweep(D, [(*a, 0.11), (*b, 0.1), (*b.lerp(c, 0.8), 0.15)], 10, 2, cap=False, shape=lambda u, an: 1 + 0.15 * math.sin(an * 5) * u))
        m.on('fa' + N); m.rod(HORNM, b, c, 0.03, seg=6); clawhand(m, c, (0, -0.4, 1), 0.05, 0.25, HORNM)

@beast('grue', ground=False, sharp=85, dist=0.8)
def _(m):
    """A hunched, long-armed horror that is mostly mouth."""
    m.extra['pat'] = 1.6; m.extra['top'] = 2.6
    S1, S2 = paint(1, 1, 0.45, 0.1, kind=HIDE), paint(1, 1.6, 0.5, kind=HIDE)
    m.bone('body', (0, 1.2, -0.2)); m.bone('chest', (0, 1.6, 0), 'body'); m.bone('head', (0, 2.05, 0.45), 'chest'); m.bone('jaw', (0, 1.95, 0.6), 'head')
    m.bone('tail1', (0, 1.0, -0.4), 'body'); m.bone('tail2', (0, 0.6, -0.8), 'tail1'); m.bone('tail3', (0, 0.3, -1.3), 'tail2')
    tw = m.chain(['tail1', 'tail2', 'tail3'], (0, 0.1, -1.9), 0.6)
    m.on(lambda p: tw(p) if p[1] < 1.0 else m.mix('body', 'chest', sstep(1.2, 1.7, p[1])))
    m.sweep(S1, [(0, 0.1, -1.9, 0.02), (0, 0.3, -1.3, 0.12), (0, 0.6, -0.8, 0.22), (0, 1.0, -0.4, 0.32, 0.3), (0, 1.35, -0.15, 0.36, 0.32), (0, 1.75, 0.05, 0.62, 0.48), (0, 2.0, 0.3, 0.5, 0.42), (0, 2.05, 0.5, 0.32, 0.3)], 18, 3, up=(0, 0.3, -1))
    F = m.last
    for i in range(6, len(F) - 2, 2):
        p, t, A, B, rx, ry = F[i]; b = p + B * ry * 0.9; m.spike(DHORN, b, b + B * (0.2 + ry * 0.6) - t * 0.2, 0.05 + ry * 0.12)
    m.on('head')
    m.sweep(S1, [(0, 2.1, 0.3, 0.35, 0.3), (0, 2.2, 0.7, 0.48, 0.32), (0, 2.15, 1.15, 0.4, 0.2), (0, 2.08, 1.5, 0.2, 0.1)], 16, 3, power=2.4)
    m.sweep(GUM, [(0, 1.98, 0.6, 0.38, 0.08), (0, 1.99, 1.4, 0.18, 0.05)], 10, 1); m.blob(GLOW, 0, 1.9, 0.6, 0.22, 0.15, 0.15, seg=8, rings=6)
    for s in (-1, 1):
        for i, (x, y, z, r) in enumerate(((0.25, 2.36, 1.0, 0.06), (0.38, 2.33, 0.82, 0.045), (0.14, 2.4, 1.08, 0.035))): eye(m, (s * x, y, z), r, GLOW, s, False, (0.5, 0.4, 0.8))
        teeth(m, (s * 0.4, 2.0, 0.8), (s * 0.15, 2.0, 1.45), 7, 0.035, 0.24)
        m.sweep(DHORN, [(s * 0.3, 2.4, 0.6, 0.1), (s * 0.6, 2.7, 0.3, 0.07), (s * 0.7, 2.8, -0.2, 0.01)], 6, 3)
    m.mouth('head', (0, 1.95, 1.5)); m.on('jaw')
    m.sweep(S1, [(0, 1.9, 0.55, 0.4, 0.14), (0, 1.82, 1.0, 0.38, 0.12), (0, 1.85, 1.45, 0.18, 0.07)], 12, 3)
    m.sweep(GUM, [(0, 1.93, 0.65, 0.3, 0.05), (0, 1.92, 1.35, 0.14, 0.04)], 8, 1)
    for s in (-1, 1): teeth(m, (s * 0.36, 1.92, 0.8), (s * 0.14, 1.92, 1.4), 6, 0.03, 0.2, False)
    for s, N in ((1, 'L'), (-1, 'R')):
        a, b, c = V(s * 0.55, 1.85, 0.1), V(s * 1.15, 1.5, 0.2), V(s * 1.1, 0.8, 0.8)
        m.bone('ua' + N, a, 'chest'); m.bone('fa' + N, b, 'ua' + N); m.on(m.chain(['ua' + N, 'fa' + N], c, 0.3))
        m.sweep(S1, [(*(a - V(s * 0.2, 0, 0)), 0.25), (*a, 0.26), (*b, 0.14), (*b.lerp(c, 0.4), 0.16), (*c, 0.09)], 10, 3)
        m.on('fa' + N); clawhand(m, c, (0, -0.7, 0.7), 0.12, 0.6, S1); m.spike(DHORN, b, b + V(s * 0.3, 0.3, -0.4), 0.08)
        m.on('ua' + N); m.spike(DHORN, a + V(0, 0.15, 0), a + V(s * 0.4, 0.7, -0.2), 0.1)
    tatters(m, S2, 1.05, 0.28, 6, 0.8, 0.1)

def bat(m, big=False):
    m.extra['pat'] = 5 if not big else 4; m.extra['top'] = 0.3
    S1, MEM = paint(1, 1, 0.9, kind=FUR), paint(2, 1, 0.6, kind=MEMBRANE)
    m.bone('body', (0, 0, 0)); m.bone('chest', (0, 0.05, 0.05), 'body'); m.bone('head', (0, 0.15, 0.18), 'chest'); m.bone('jaw', (0, 0.13, 0.27), 'head')
    m.bone('tail1', (0, -0.15, -0.15), 'body'); m.bone('tail2', (0, -0.3, -0.3), 'tail1')
    m.on('body'); m.painted(counter(-0.5, 0.2, 0.8, 0.2, 10))
    m.sweep(S1, [(0, -0.2, -0.18, 0.05), (0, -0.1, -0.08, 0.13, 0.12), (0, 0.05, 0.05, 0.18 if big else 0.16, 0.16), (0, 0.15, 0.16, 0.1, 0.1)], 12, 3)
    m.painted(None)
    m.on(m.chain(['tail1', 'tail2'], (0, -0.45, -0.5)))
    if big: m.sweep(S1, [(0, -0.15, -0.15, 0.05), (0, -0.3, -0.3, 0.03), (0, -0.45, -0.55, 0.01)], 6, 2); m.on('tail2'); m.spike(DHORN, (0, -0.43, -0.5), (0, -0.5, -0.68), 0.06, flat=0.3)
    else: m.sweep(S1, [(0, -0.15, -0.15, 0.04), (0, -0.3, -0.3, 0.01)], 6, 1)
    m.on('head')
    m.sweep(S1, [(0, 0.17, 0.12, 0.09), (0, 0.21, 0.22, 0.13, 0.12), (0, 0.2, 0.32, 0.09, 0.08), (0, 0.18, 0.42 if big else 0.38, 0.05, 0.045)], 12, 2)
    for s in (-1, 1):
        eye(m, (s * 0.065, 0.25, 0.32), 0.022, GLOW, s)
        m.spike(S1, (s * 0.07, 0.28, 0.2), (s * 0.17, 0.5, 0.14), 0.06, flat=0.35)
        m.rod(TOOTH, (s * 0.03, 0.16, 0.37), (s * 0.03, 0.08, 0.38), 0.012, 0.001, 4)
        if big: m.sweep(DHORN, [(s * 0.05, 0.3, 0.26, 0.03), (s * 0.1, 0.4, 0.2, 0.02), (s * 0.12, 0.44, 0.08, 0.002)], 6, 2)
    m.mouth('head', (0, 0.16, 0.42)); m.on('jaw'); m.sweep(S1, [(0, 0.13, 0.25, 0.07, 0.03), (0, 0.13, 0.38, 0.035, 0.02)], 6, 1)
    for s, N in ((1, 'L'), (-1, 'R')):
        m.bone('th' + N, (s * 0.08, -0.12, -0.1), 'body'); m.sweep(S1, [(s * 0.08, -0.12, -0.1, 0.05), (s * 0.13, -0.25, -0.08, 0.035), (s * 0.13, -0.36, -0.12, 0.02)], 6, 2)
        claws(m, (s * 0.13, -0.37, -0.11), (0, -0.5, 1), 3, 0.5, 0.08 if big else 0.05, 0.012)
        k = 1.15 if big else 1
        wing(m, s, N, (s * 0.12, 0.1, 0.05), (s * 0.42 * k, 0.25, -0.02), (s * 0.7 * k, 0.32, 0.15), [(s * 1.3 * k, 0.2, -0.1), (s * 1.1 * k, 0.05, -0.42), (s * 0.75 * k, -0.05, -0.55)], (s * 0.1, -0.15, -0.2), MEM, S1, 0.035)
@beast('bat', ground=False, sharp=85, dist=0.3)
def _(m): bat(m)
@beast('bytor', ground=False, sharp=85, dist=0.3)
def _(m): bat(m, True)

@beast('eye', ground=False, sharp=85, dist=0.6)
def _(m):
    m.extra['pat'] = 2.2; m.extra['top'] = 1.0
    S1, S2 = paint(1, 1, 0.45, kind=HIDE), paint(1, 0.7, 0.4, kind=SHELL)
    m.bone('body', (0, 0, 0)); m.bone('look', (0, 0.15, 0.45), 'body'); m.bone('jaw', (0, -0.25, -0.1), 'body')
    m.on('body')
    bm = m.lathe(S1, [(0.62, -0.3), (0.8, -0.2), (0.84, 0.1), (0.74, 0.45), (0.5, 0.72), (0, 0.85)], seg=24); m.subsurf(bm, 1); m.displace(bm, 0.04, 3)
    m.blob(GUM, 0, -0.3, 0.1, 0.6, 0.12, 0.6, seg=12, rings=6)
    m.torus(S2, 0, 0.15, 0.72, 0.36, 0.1, 20, 8, rx=90)
    m.sweep(S2, [(-0.5, 0.4, 0.6, 0.08), (0, 0.58, 0.78, 0.13), (0.5, 0.4, 0.6, 0.08)], 8, 3)
    for i in range(11): a = (i - 5) * 0.2; p = V(math.sin(a) * 0.74, -0.24, math.cos(a) * 0.74); m.rod(TOOTH, p, p + V(0, -rnd(0.12, 0.24), 0.02), 0.04, 0.004, 5)
    for i in range(9): a = math.pi + (i - 4) * 0.4; d = V(math.sin(a), 0.2 + (i % 2) * 0.5, math.cos(a)).normalized(); m.spike(DHORN, d * 0.78, d * 1.15, 0.08)
    m.mouth('body', (0, 0.15, 1.0))
    m.on('look'); m.blob(EYEW, 0, 0.15, 0.55, 0.36, seg=18, rings=12); m.blob(GLOW, 0, 0.15, 0.86, 0.19, 0.19, 0.08, seg=14, rings=8); m.blob(DARK, 0, 0.15, 0.93, 0.04, 0.15, 0.03, seg=8, rings=6)
    m.on('jaw'); m.lathe(S1, [(0, -0.8), (0.45, -0.7), (0.7, -0.5), (0.78, -0.36), (0.6, -0.36)], seg=20)
    m.blob(GUM, 0, -0.4, 0.1, 0.55, 0.1, 0.55, seg=10, rings=6)
    for i in range(10): a = (i - 4.5) * 0.2; p = V(math.sin(a) * 0.7, -0.38, math.cos(a) * 0.7); m.rod(TOOTH, p, p + V(0, rnd(0.1, 0.2), 0.02), 0.035, 0.004, 5)
    for i in range(6):
        a = (i - 2.5) * 0.75; d = V(math.sin(a), 0, math.cos(a) * 0.6 - 0.2).normalized(); o = d * 0.4 + V(0, 0.65, 0)
        m.bone(f'tent{i}', o, 'body'); e = o + d * 0.7 + V(0, 0.75 + (i % 2) * 0.2, 0.2)
        m.sweep(S1, [(*o, 0.09), (*(o + d * 0.2 + V(0, 0.4, 0)), 0.07), (*(o + d * 0.6 + V(0, 0.55, 0)), 0.055), (*e, 0.06)], 8, 3)
        m.blob(S2, *e, 0.12, seg=10, rings=8); m.blob(GLOW, *(e + V(0, 0, 0.08)), 0.07, seg=8, rings=6)

# ------------------------------------------------------------------ kaiju
@beast('kaiju', sharp=85, dist=3)
def _(m):
    """An original armoured beast: upright, broad-shouldered, with a plated shell and a crown of horns."""
    m.extra.update(pat=0.4, top=12, shift=(0, 0, -1.0))
    S1, SH, BEL = paint(1, 1, 0.6, kind=HIDE), paint(2, 0.8, 0.4, 0.1, kind=SHELL), paint(2, 1.1, 0.6, kind=SCUTES)
    m.bone('body', (0, 5.0, 0)); m.bone('chest', (0, 6.5, 0.5), 'body')
    m.bone('neck1', (0, 9.0, 1.6), 'body'); m.bone('neck2', (0, 9.9, 2.5), 'neck1'); m.bone('head', (0, 10.5, 3.3), 'neck2'); m.bone('jaw', (0, 10.1, 3.8), 'head')
    tp = [(0, 4.6, -1.8), (0, 3.4, -4.2), (0, 2.0, -6.6), (0, 1.1, -9.0), (0, 0.8, -11.2)]
    for i, t in enumerate(tp): m.bone(f'tail{i + 1}', t, f'tail{i}' if i else 'body')
    tw = m.chain([f'tail{i + 1}' for i in range(5)], (0, 0.8, -13.5), 0.6); nw = m.chain(['body', 'neck1', 'neck2', 'head'], (0, 10.5, 6), 0.6)
    m.on(lambda p: tw(p) if p[2] < -2.6 else m.mix('body', 'tail1', sstep(-1.4, -2.6, p[2])) if p[2] < -1.4 and p[1] < 6.5 else nw(p) if p[1] > 8.3 else [(m.bi['body'], 1)])
    path = [(0, 0.8, -13.5, 0.15, 0.15), (0, 0.8, -11.2, 0.5, 0.5), (0, 1.1, -9, 0.85, 0.85), (0, 2.0, -6.6, 1.25, 1.3), (0, 3.4, -4.2, 1.7, 1.8), (0, 4.8, -1.2, 2.4, 2.3), (0, 6.2, 0.2, 2.8, 2.6), (0, 7.8, 0.9, 3.0, 2.5), (0, 9.0, 1.6, 2.0, 1.9), (0, 9.9, 2.5, 1.4, 1.4), (0, 10.5, 3.4, 1.2, 1.2)]
    m.painted(counter(-0.6, 0.0, 0.75, 0.2, 0.4))
    m.sweep(S1, path, 22, 4); F = m.last; m.painted(None)
    m.sweep(BEL, [(0, 4.2, 0.6, 1.6, 1.0), (0, 6.0, 1.9, 2.0, 1.2), (0, 7.8, 2.5, 2.0, 1.1), (0, 9.2, 3.0, 1.2, 0.8), (0, 10.0, 3.6, 0.8, 0.5)], 14, 3, up=(0, 0, 1))
    # overlapping shell plates down the back and tail
    for j, i in enumerate(range(6, 36, 3)):
        p, t, A, B, rx, ry = F[i]
        for a, w in ((90, 1.0), (50, 0.75), (130, 0.75)):
            c = m.surf(i / (len(F) - 1), a, 0.92, F); n = (c - p).normalized(); L = (0.8 + ry * 0.9) * w
            m.sweep(SH, [(*(c + t * L * 0.5), rx * 0.35 * w + 0.2, 0.2), (*(c + n * 0.25 * w), rx * 0.45 * w + 0.25, 0.35 * w + 0.1), (*(c - t * L + n * L * 0.45), 0.05, 0.05)], 8, 2, up=tuple(n))
        if 18 < i < 34 and j % 2 == 0:
            for a in (70, 110): c = m.surf(i / (len(F) - 1), a, 1.05, F); m.blob(GLOW, *c, 0.3, 0.3, 0.3, seg=8, rings=6)
    m.on('tail5'); m.blob(SH, 0, 0.9, -12.6, 1.0, 0.8, 1.3, seg=10, rings=8)
    for s in (-1, 1): m.spike(HORNM, (s * 0.7, 1.0, -12.6), (s * 2.2, 1.4, -13.2), 0.35); m.spike(HORNM, (s * 0.4, 1.4, -12.4), (s * 0.8, 2.6, -12.8), 0.3)
    m.on('body')
    for i in range(3): m.blob(GLOW, 0, 8.2 - i * 0.9, 3.55 - i * 0.25, 0.5 - i * 0.1, 0.22, 0.2, seg=8, rings=6)
    # head
    m.on('head')
    m.sweep(S1, [(0, 10.6, 2.8, 1.2, 1.2), (0, 10.9, 3.8, 1.6, 1.3), (0, 10.8, 5.0, 1.35, 0.95), (0, 10.5, 6.3, 1.0, 0.65), (0, 10.4, 7.0, 0.6, 0.4)], 16, 3, power=2.8)
    m.sweep(SH, [(0, 11.9, 3.0, 1.0, 0.3), (0, 12.1, 4.2, 1.5, 0.4), (0, 11.5, 5.6, 1.0, 0.3), (0, 11.0, 6.8, 0.4, 0.2)], 10, 3)
    m.sweep(GUM, [(0, 10.0, 4.0, 1.1, 0.2), (0, 10.0, 6.6, 0.6, 0.15)], 8, 1); m.blob(GLOW, 0, 9.95, 4.2, 0.7, 0.4, 0.5, seg=8, rings=6)
    m.spike(HORNM, (0, 11.0, 6.2), (0, 12.6, 7.0), 0.4, (0, 0, 0.4))
    for s in (-1, 1):
        eye(m, (s * 1.25, 11.0, 5.1), 0.24, GLOW, s); eye(m, (s * 1.05, 10.95, 5.75), 0.14, GLOW, s, False)
        m.sweep(HORNM, [(s * 1.1, 11.6, 3.8, 0.5), (s * 2.4, 12.0, 3.4, 0.4), (s * 3.2, 13.0, 3.8, 0.25), (s * 3.0, 14.0, 4.8, 0.03)], 8, 4)
        m.spike(HORNM, (s * 1.4, 10.6, 3.8), (s * 2.8, 10.4, 2.8), 0.3)
        teeth(m, (s * 1.05, 10.05, 4.8), (s * 0.6, 10.05, 6.7), 6, 0.12, 0.5)
    m.mouth('head', (0, 10.0, 7.0)); m.on('jaw')
    m.sweep(S1, [(0, 9.9, 3.6, 1.3, 0.5), (0, 9.6, 5.0, 1.15, 0.45), (0, 9.7, 6.6, 0.7, 0.3)], 12, 3, power=2.6)
    for s in (-1, 1): teeth(m, (s * 0.95, 9.95, 4.9), (s * 0.55, 9.95, 6.4), 5, 0.1, 0.4, False); m.spike(HORNM, (s * 0.7, 9.8, 6.2), (s * 1.1, 11.0, 6.8), 0.2, (s * 0.2, 0, 0.2))
    for s, N in ((1, 'L'), (-1, 'R')):
        hip, knee, ank, toe = V(s * 2.0, 5.0, -0.3), V(s * 2.7, 2.8, 1.0), V(s * 2.6, 0.9, -0.2), V(s * 2.6, 0.4, 1.0)
        m.bone('th' + N, hip, 'body'); m.bone('sh' + N, knee, 'th' + N); m.bone('ft' + N, ank, 'sh' + N)
        m.on(m.chain(['th' + N, 'sh' + N, 'ft' + N], toe, 0.35))
        m.sweep(S1, [(*(hip - V(s * 1, -0.5, 0)), 1.5, 1.7), (*hip, 1.6, 1.9), (*knee, 1.1, 1.2), (*ank, 0.9, 1.0), (*toe, 1.0, 0.5)], 14, 3, up=(0, 0, 1))
        m.on('th' + N); m.blob(SH, *(hip.lerp(knee, 0.4) + V(s * 1.0, 0, 0)), 0.6, 1.5, 1.3, seg=10, rings=8)
        m.on('ft' + N); m.blob(S1, s * 2.6, 0.5, 0.8, 1.3, 0.6, 1.7, seg=12, rings=8); claws(m, (s * 2.6, 0.45, 2.2), (0, 0, 1), 3, 0.5, 1.1, 0.3, HORNM)
        sh, el, wr = V(s * 2.9, 8.2, 1.2), V(s * 4.3, 6.4, 1.6), V(s * 4.2, 5.2, 3.6)
        m.bone('ua' + N, sh, 'body'); m.bone('fa' + N, el, 'ua' + N); m.on(m.chain(['ua' + N, 'fa' + N], wr, 0.35))
        m.sweep(S1, [(*(sh - V(s * 1, 0, 0)), 1.2), (*sh, 1.3), (*el, 0.85), (*el.lerp(wr, 0.5), 1.0), (*wr, 0.7)], 12, 3)
        m.on('ua' + N); m.blob(SH, *(sh + V(s * 0.4, 0.7, 0)), 1.6, 1.1, 1.7, seg=12, rings=8)
        for i in range(3): m.spike(HORNM, sh + V(s * (0.3 + i * 0.6), 1.4 - i * 0.3, -0.4 + i * 0.4), sh + V(s * (0.8 + i * 1.0), 3.2 - i * 0.6, -1.0 + i * 0.4), 0.4)
        m.on('fa' + N); m.blob(SH, *(el.lerp(wr, 0.55) + V(s * 0.6, 0.3, 0)), 0.6, 0.9, 1.3, seg=10, rings=8, rx=30)
        m.blob(S1, *wr, 0.85, 0.8, 0.9, seg=10, rings=8); clawhand(m, wr + V(0, -0.2, 0.5), (0, -0.5, 1), 0.6, 1.6, S1, 3)
