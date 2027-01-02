"""Reusable architecture, furniture and clutter for the act 3 builders."""
import math, os
from mathutils import Vector
import kit as K
from kit import at, box, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, jit

TEX = '/tmp/bal-tex'


# ------------------------------------------------------------------ materials
def shared(name, rough=0.7, **kw):
    """Material whose texture lives in assets/ball/tex and is bound by the view."""
    key = 'shared:' + name
    if key not in K.S['mats']:
        K.S['mats'][key] = K.tex('tex_' + name, '#ffffff', rough, noshade=True, shared=name, **kw)
    return K.S['mats'][key]


def painted(name, rough=0.7, emit=0, **kw):
    key = 'tex:' + name + str(emit) + str(sorted(kw.items()))
    if key in K.S['mats']:
        return K.S['mats'][key]
    p = f'{TEX}/{name}.png'
    if emit:
        m = K.tex(name + ('_lit' if emit else ''), p, rough, emit=p, glow=emit, **kw)
    else:
        m = K.tex(name, p, rough, **kw)
    K.S['mats'][key] = m
    return m


def leafmat(name='leaves'):
    key = 'leaf:' + name
    if key not in K.S['mats']:
        m = K.tex(name, '#ffffff', 0.7, double=True, noshade=True, vertexColors=True, leaves=True)
        K.S['mats'][key] = m
    return K.S['mats'][key]


def stuff(kind='matte'):
    """Shared vertex-coloured materials for small clutter."""
    if kind == 'matte':
        return K.M('paint', '#ffffff', tag='vc', vc=True, rough=0.6, wear=0.2, noEdges=True)
    if kind == 'gloss':
        return K.M('ceramic', '#ffffff', tag='vc', vc=True, noEdges=True)
    if kind == 'cloth':
        return K.M('fabric', '#ffffff', tag='vc', vc=True, noEdges=True)
    if kind == 'food':
        return K.M('icing', '#ffffff', tag='vc', vc=True, noEdges=True)
    if kind == 'metal':
        return K.M('steel', '#ffffff', tag='vc', vc=True, noEdges=True)
    if kind == 'wood':
        return K.M('wood_light', tag='vc', vc=True, noEdges=True)


def gold(): return K.M('gold')
def iron(): return K.M('iron', '#4a4848')
def brass(): return K.M('brass')
def wax(): return K.M('wax')
def flame(): return K.lamp('flame', 6.0)


# ------------------------------------------------------------------ architecture
def column(m, x, y, z, r, h, n=12, cap=None, base=True):
    cap = cap or m
    p = [(r * 1.35, 0), (r * 1.35, r * 0.4), (r * 1.15, r * 0.5), (r * 1.2, r * 0.7), (r, r * 0.9)] if base else [(r, 0)]
    lathe(m, p + [(r * 0.92, h - r * 1.2), (r * 1.05, h - r * 1.1), (r * 0.95, h - r)], x, y, z, n)
    lathe(cap, [(r * 0.95, h - r), (r * 1.1, h - r * 0.6), (r * 1.4, h - r * 0.3), (r * 1.45, h), (0, h)], x, y, z, n)


def baluster(m, x, y, z, h=0.8, r=0.08, n=6):
    if n < 6:
        lathe(m, [(r, 0), (r * 1.15, h * .35), (r * .5, h * .78), (r * .9, h)], x, y, z, n, sharp=90)
    else:
        lathe(m, [(r, 0), (r * .65, h * .15), (r * 1.15, h * .38), (r * .5, h * .78), (r * .9, h)], x, y, z, n, sharp=90)


def balustrade(m, a, b, h=1.0, gap=0.36, w=0.3, posts=3.0, n=6):
    """Balustrade from a to b (points on the floor); may slope."""
    a, b = Vector(a), Vector(b); d = b - a; L = math.hypot(d.x, d.z)
    if L < 0.1:
        return
    yaw = math.atan2(d.x, d.z); rise = d.y / L
    # rails as swept profiles
    K.sweep(m, [(-w / 2, 0), (w / 2, 0), (w / 2, 0.1), (w * 0.4, 0.14), (-w * 0.4, 0.14), (-w / 2, 0.1)], [a, b])
    t = Vector((0, h - 0.14, 0))
    K.sweep(m, [(-w * .4, 0), (w * .4, 0), (w * .6, 0.06), (w * .6, 0.11), (w * .45, 0.15), (-w * .45, 0.15), (-w * .6, 0.11), (-w * .6, 0.06)], [a + t, b + t])
    k = max(1, int(L / gap))
    for i in range(k):
        p = a + d * ((i + 0.5) / k); baluster(m, p.x, p.y + 0.12, p.z, h - 0.24, w * 0.27, n)
    if posts:
        k = max(1, round(L / posts))
        for i in range(k + 1):
            p = a + d * (i / k); box(m, p.x, p.y + h / 2 - 0.05, p.z, w * 1.5, h + 0.15, w * 1.5, 0.03, yaw=yaw)
            box(m, p.x, p.y + h + 0.06, p.z, w * 1.8, 0.1, w * 1.8, 0.03, yaw=yaw)


def stairs(m, w, h, run, n, x=0, y=0, z=0, yaw=0, nose=0.03):
    """Flight rising toward -Z from (x,y,z), the middle of its foot."""
    with at(x, y, z, yaw):
        sh, sr = h / n, run / n
        for i in range(n):
            K.slab(m, -w / 2, 0 if i == 0 else max(0, i * sh - sh), -(i + 1) * sr, w / 2, (i + 1) * sh, -i * sr + nose, 0.025, skip='bn')


def window(frame, x, y, w, h, z=0, glass=None, depth=0.25, t=0.22, mull=True, sill=True, kind='arch', bars=None, n=10, key=True):
    """Window applied to a wall in the local XY plane facing +Z, foot at (x, y)."""
    shape = (lambda ww, hh, yy=0: K.arch(ww, hh, n, y + yy, x)) if kind == 'arch' else (lambda ww, hh, yy=0: K.gothic(ww, hh, 6, y + yy, x)) if kind == 'gothic' else (lambda ww, hh, yy=0: K.rect(x - ww / 2, y + yy, x + ww / 2, y + yy + hh))
    inner = shape(w, h); outer = shape(w + 2 * t, h + 2 * t, -t)
    K.frame(frame, outer, inner, z - 0.02, z + depth)
    if glass is not None:
        prism(glass, inner, z + 0.03, z + 0.03, uvfit=(x - w / 2, y, x + w / 2, y + h))
    if sill:
        box(frame, x, y - t - 0.05, z + depth * 0.6, w + 2 * t + 0.3, 0.16, depth * 1.5 + 0.1, 0.03)
    if key and kind == 'arch':
        prism(frame, [(x - t * 0.5, y + h - 0.05), (x + t * 0.5, y + h - 0.05), (x + t * 0.75, y + h + t + 0.12), (x - t * 0.75, y + h + t + 0.12)], z, z + depth + 0.08, back=False)
    bm = bars or frame
    if mull:
        top = y + h - (0.05 if kind != 'rect' else 0)
        box(bm, x, (y + top) / 2, z + 0.08, 0.07, top - y, 0.08, 0)
        sp = y + h - w / 2 if kind == 'arch' else y + h * 0.6
        box(bm, x, sp, z + 0.08, w, 0.07, 0.08, 0)
        if h > 3:
            box(bm, x, (y + sp) / 2, z + 0.08, w, 0.06, 0.08, 0)


def spire(roof, x, y, z, r, h, n=16, trim=None, flare=1.18, finial=True):
    """Concave fairy-tale cone."""
    p = [(r * 0.9, -0.1), (r * flare, 0)]
    for i in range(1, 9):
        t = i / 8; p.append((r * flare * (1 - t) ** 1.45 + 0.02, h * t))
    p.append((0, h * 1.01))
    lathe(roof, p, x, y, z, n)
    if trim is not None and finial:
        s = max(0.5, r * 0.35)
        lathe(trim, [(0.12 * s, h * 0.93), (0.1 * s, h), (0.3 * s, h + 0.3 * s), (0.1 * s, h + 0.6 * s), (0.05 * s, h + 1.6 * s), (0, h + 2 * s)], x, y, z, 6)


def merlons(m, a, b, h=1.0, w=1.0, gap=0.7, t=0.6):
    a, b = Vector(a), Vector(b); d = b - a; L = d.length; k = max(1, int((L + gap) / (w + gap))); yaw = math.atan2(d.x, d.z)
    step = L / k
    for i in range(k):
        p = a + d * ((i + 0.5) / k); box(m, p.x, p.y + h / 2, p.z, t, h, min(w, step * 0.8), 0.05, yaw=yaw)


def ring_merlons(m, x, y, z, r, k, h=1.0, t=0.6):
    for i in range(k):
        a = TAU * i / k; box(m, x + math.sin(a) * r, y + h / 2, z + math.cos(a) * r, TAU * r / k * 0.6, h, t, 0.04, yaw=a)


def corbels(m, x, y, z, r, k, d=0.6, h=1.2):
    for i in range(k):
        a = TAU * (i + 0.5) / k
        with at(x + math.sin(a) * r, y, z + math.cos(a) * r, a):
            with at(yaw=-PI / 2):
                prism(m, [(-0.1, 0), (-0.1, -h), (d * 0.4, -h * 0.85), (d * 0.5, -h * 0.5), (d, -h * 0.35), (d, 0)], -max(0.15, d * 0.3), max(0.15, d * 0.3))


def tower(wall, roof, x, y, z, r, h, trim=None, rh=None, n=20, win=None, wins=6, lit=0.6, dark=None, crown=True, top='spire'):
    trim = trim or wall
    lathe(wall, [(r * 1.12, 0), (r * 1.04, h * 0.08), (r, h * 0.1), (r * 0.97, h)], x, y, z, n)
    for f in (0.1, 0.55):
        lathe(trim, [(r * 0.97, h * f), (r * 1.06, h * f + 0.1), (r * 1.06, h * f + 0.4), (r * 0.97, h * f + 0.5)], x, y, z, n)
    if crown:
        lathe(trim, [(r * 0.96, h - r * 0.35), (r * 1.08, h - r * 0.15), (r * 1.15, h), (r * 1.15, h + r * 0.25), (r * 0.95, h + r * 0.25)], x, y, z, n)
        corbels(trim, x, y + h - r * 0.02, z, r * 0.97, max(10, int(r * 5)), r * 0.17, r * 0.32)
    ty = h + (r * 0.25 if crown else 0)
    if top == 'spire':
        spire(roof, x, y + ty, z, r * 1.05, rh or r * 3, n, gold() if r > 1.5 else trim)
    else:
        ring_merlons(trim, x, y + ty, z, r * 1.05, max(8, int(r * 2.5)), max(0.8, r * 0.25), r * 0.2)
        K.disc(wall, x, y + ty - 0.3, z, r, n)
    if win is not None:
        for i in range(wins):
            a = TAU * i / wins * 2.618 + i; f = 0.3 + 0.6 * ((i * 0.37) % 1)
            with at(x + math.sin(a) * r * 0.97, y + h * f, z + math.cos(a) * r * 0.97, a):
                ww = max(0.6, r * 0.28)
                window(trim, 0, 0, ww, ww * 2.4, -0.1, win if R.random() < lit or dark is None else dark, 0.25, ww * 0.18, mull=False, sill=False, key=False, n=6)


def gable_roof(roof, w, d, h, y, over=0.4, t=0.15, wall=None, x=0, z=0):
    """Gable roof with the ridge along Z."""
    with at(x, y, z):
        hw = w / 2 + over; drop = over * h / (w / 2)
        for s in (-1, 1):
            prof = [(0, h), (s * hw, -drop), (s * hw, -drop - t), (0, h - t)]
            prism(roof, prof, -d / 2 - over, d / 2 + over)
        if wall is not None:
            prism(wall, [(-w / 2, -0.01), (w / 2, -0.01), (0, h - t * 0.5)], -d / 2, d / 2)


def roof_uv_gable(roof, w, d, h, y, over=0.4, x=0, z=0, wall=None, t=0.15, sagk=0.0):
    """Gable roof whose tiles run down the slope. Ridge along Z."""
    with at(x, y, z):
        hw = w / 2 + over; drop = over * h / (w / 2); L = math.hypot(hw, h + drop); D = d + 2 * over
        for s in (-1, 1):
            def f(u, v, s=s):
                return (s * hw * (1 - v), -drop + (h + drop) * v - sagk * math.sin(u * PI) * (0.5 + v) - 0.08 * math.sin(v * PI), (u - 0.5) * D * s)
            K.grid(roof, f, 4, 4, uv=(D, L), flip=True)
            K.grid(roof, lambda u, v, f=f: (lambda p: (p[0], p[1] - t, p[2]))(f(u, v)), 1, 1, uv=(D, L), flip=False)
            for e in (-1, 1):
                beam(wall or roof, (s * hw, -drop - t / 2, e * D / 2), (0, h - t / 2, e * D / 2), 0.12, t * 1.4)
        if wall is not None:
            prism(wall, [(-w / 2, -0.01), (w / 2, -0.01), (0, h - t * 0.5)], -d / 2, d / 2)


def hip_roof(roof, w, d, h, y, over=0.4, x=0, z=0):
    hw, hd = w / 2 + over, d / 2 + over; r = max(0, hw - hd); rz = max(0, hd - hw)
    A = [(x - hw, y, z + hd), (x + hw, y, z + hd), (x + hw, y, z - hd), (x - hw, y, z - hd)]
    T = [(x - r, y + h, z + rz), (x + r, y + h, z + rz), (x + r, y + h, z - rz), (x - r, y + h, z - rz)]
    for i in range(4):
        a, b, c, e = A[i], A[(i + 1) % 4], T[(i + 1) % 4], T[i]
        L = math.dist(a, b); S = math.hypot(h, min(hw, hd)); o = (L - math.dist(c, e)) / 2
        if math.dist(c, e) < 1e-3:
            K.emit(roof, [a, b, c], [(0, 1, 2)], None, [(0, 0), (L, 0), (L / 2, S)])
        else:
            K.quad(roof, a, b, c, e, [(0, 0), (L, 0), (L - o, S), (o, S)])
    K.quad(roof, A[3], A[2], A[1], A[0])


def quoins(m, x, y, z, h, s=0.5, yaw=0):
    k = int(h / s)
    for i in range(k):
        l = s * (1.8 if i % 2 else 1.2)
        with at(x, y + i * s, z, yaw):
            box(m, l / 2 - 0.04, s / 2, -s * 0.5 + 0.04, l, s * 0.92, s, 0.03)


# ------------------------------------------------------------------ lights
def candle(x, y, z, h=0.2, r=0.025, lit=True, n=6):
    cyl(wax(), x, y, z, r, h, n=n)
    if lit:
        lathe(flame(), [(0, 0), (r * 0.7, r * 0.8), (r * 0.5, r * 1.8), (0, r * 3.4)], x, y + h + r * 0.3, z, 5, '#ffb050')


def candelabra(x, y, z, h=3.2, m=None, arms=8, s=1.0):
    m = m or gold()
    with at(x, y, z, s=s):
        lathe(m, [(0.32, 0), (0.32, 0.06), (0.2, 0.12), (0.1, 0.3), (0.14, 0.45), (0.05, 0.7), (0.04, 1.4), (0.09, 1.5), (0.04, 1.6), (0.035, h - 0.5), (0.1, h - 0.4), (0.04, h - 0.3), (0.04, h - 0.1)], n=10)
        for tier, (rr, yy, k) in enumerate(((0.55, h - 0.45, arms), (0.32, h - 0.15, max(3, arms // 2)))):
            for i in range(k):
                a = TAU * (i + tier * 0.5) / k; ca, sa = math.sin(a), math.cos(a)
                tube(m, [(0, yy - 0.1, 0), (ca * rr * 0.5, yy - 0.22, sa * rr * 0.5), (ca * rr * 0.9, yy - 0.12, sa * rr * 0.9), (ca * rr, yy, sa * rr)], 0.018, 4)
                lathe(m, [(0.02, 0), (0.07, 0.04), (0.03, 0.05)], ca * rr, yy, sa * rr, 6)
                candle(ca * rr, yy + 0.04, sa * rr, 0.22, 0.025, n=5)
        candle(0, h - 0.1, 0, 0.26, 0.03)


def chandelier(x, y, z, r=1.0, drop=2.0, m=None, k=10, tiers=2):
    m = m or gold()
    rod(m, (x, y, z), (x, y + drop, z), 0.025, 4)
    lathe(m, [(0, -0.6 * r), (0.1 * r, -0.4 * r), (0.06 * r, -0.2 * r), (0.18 * r, 0), (0.08 * r, 0.2 * r), (0.12 * r, 0.5 * r), (0.04 * r, 0.8 * r), (0.03, r)], x, y, z, 8)
    for t in range(tiers):
        rr = r * (1 - t * 0.4); yy = y + t * 0.5 * r; kk = k - t * 3
        torus(m, x, yy, z, rr, 0.03 * r + 0.01, 20, 4)
        for i in range(kk):
            a = TAU * i / kk; px, pz = x + math.sin(a) * rr, z + math.cos(a) * rr
            if i % 2 == 0:
                tube(m, [(x, yy + 0.3 * r, z), (x + math.sin(a) * rr * 0.6, yy - 0.1 * r, z + math.cos(a) * rr * 0.6), (px, yy, pz)], 0.02, 4)
            candle(px, yy, pz, 0.2 * max(0.7, r), 0.025 * max(0.8, r), n=5)
            K.bulb(K.lamp('crystal', 1.2), px, yy - 0.15 * r, pz, 0.04 * r + 0.01, '#ffe8c0')


def lantern(x, y, z, s=1.0, c='#ffb050', hang=False):
    m = iron()
    with at(x, y, z, s=s):
        lathe(m, [(0, 0), (0.12, 0.02), (0.14, 0.06), (0.1, 0.08)], n=6)
        lathe(K.lamp('lantern', 4.0), [(0.1, 0.08), (0.14, 0.36)], n=6, col=c)
        for i in range(6):
            a = TAU * i / 6; rod(m, (math.sin(a) * 0.11, 0.06, math.cos(a) * 0.11), (math.sin(a) * 0.15, 0.37, math.cos(a) * 0.15), 0.012, 3, cap=False)
        lathe(m, [(0.1, 0.36), (0.19, 0.37), (0.05, 0.5), (0.02, 0.58), (0, 0.6)], n=6)
        if hang:
            rod(m, (0, 0.58, 0), (0, 0.58 + hang / s, 0), 0.01, 3, cap=False)


def torch(x, y, z, yaw=0, s=1.0):
    """Wall torch; the wall is behind local -Z. Returns the flame position."""
    with at(x, y, z, yaw, s):
        box(iron(), 0, 0, 0.03, 0.16, 0.4, 0.06, 0.01)
        rod(iron(), (0, -0.05, 0.03), (0, 0.05, 0.35), 0.025, 5)
        rod(K.M('wood_rough'), (0, -0.3, 0.28), (0, 0.3, 0.4), 0.035, 6, r2=0.06)
        lathe(iron(), [(0.05, 0.2), (0.1, 0.3), (0.11, 0.36)], 0, 0, 0.4, 8)
        lathe(flame(), [(0.08, 0), (0.11, 0.1), (0.06, 0.28), (0, 0.45)], 0, 0.33, 0.4, 7, '#ff9030')
        return K.W((0, 0.5, 0.4))


def brazier(x, y, z, s=1.0):
    with at(x, y, z, s=s):
        for i in range(3):
            a = TAU * i / 3; rod(iron(), (math.sin(a) * 0.4, 0, math.cos(a) * 0.4), (math.sin(a) * 0.2, 1.0, math.cos(a) * 0.2), 0.03, 5)
        lathe(iron(), [(0, 0.9), (0.3, 0.95), (0.5, 1.2), (0.52, 1.28), (0.46, 1.28), (0.3, 1.1), (0, 1.08)], n=12)
        K.blob(K.lamp('flame', 6.0), 0, 1.2, 0, 0.36, (1, 0.5, 1), 0.3, sub=1, col='#ff7020', under=1)
        for i in range(5):
            a = i * 1.3; lathe(flame(), [(0.12, 0), (0.1, 0.2), (0, 0.5 + 0.2 * (i % 2))], math.sin(a) * 0.18, 1.25, math.cos(a) * 0.18, 5, '#ffa040')


def festoon(a, b, drop=1.0, n=None, cols=('#ffc070',), r=0.07, mat=None, wire=True):
    pts = K.sag(a, b, drop, 10)
    if wire:
        tube(K.M('iron', '#2a2a2a', noEdges=True), pts, 0.012, 3)
    L = math.dist(a, b); n = n or max(2, int(L / 0.7)); mat = mat or K.lamp('fairy', 5.0)
    for i in range(n):
        t = (i + 0.5) / n
        p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - drop * 4 * t * (1 - t) - r, a[2] + (b[2] - a[2]) * t)
        K.bulb(mat, *p, r, cols[i % len(cols)])


# ------------------------------------------------------------------ cloth
def drape(m, x0, x1, y0, y1, z=0, folds=6, amp=0.08, col=None, tie=None, two=True, flare=0.0):
    """Hanging curtain in the XY plane. tie=(height 0..1, side -1|1) gathers it."""
    w, h = x1 - x0, y1 - y0; ph = R.random() * 6

    def f(u, v):
        xx = x0 + u * w; k = 1
        if tie:
            tv, side = tie; g = 0.35 + 0.65 * min(1, abs(v - tv) / (0.6 if v > tv else 0.5)) ** 0.8
            anchor = x0 if side < 0 else x1; xx = anchor + (xx - anchor) * g; k = 1 + (1 - g)
        xx += (u - 0.5) * flare * (1 - v)
        return (xx, y0 + v * h, z + amp * k * math.sin(u * folds * TAU + ph) * (0.6 + 0.4 * (1 - v)))
    K.grid(m, f, folds * 4, 6 if tie else 2, col, (w, h), two=two)


def swag(m, a, b, drop=0.6, depth=0.5, col=None, out=0.1):
    a, b = Vector(a), Vector(b); d = b - a; n = Vector((-d.z, 0, d.x)).normalized()

    def f(u, v):
        s = math.sin(u * PI); p = a + d * u + n * (out * s * math.sin(v * PI) + 0.03 * math.sin(v * 12))
        return (p.x, p.y - (drop * s) * (0.3 + 0.7 * v) - depth * v * (0.4 + 0.6 * s), p.z)
    K.grid(m, f, 10, 4, col, (d.length, depth), flip=True, two=True)


def banner(m, x, y, z, w, h, yaw=0, tail=0.25, pole=True, col=None, uv=(0, 0, 1, 1)):
    """Hanging banner, top centre at (x,y,z)."""
    with at(x, y, z, yaw):
        nu, nv = 6, 8; V, N, UV, F = [], [], [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu, j / nv
                cut = tail * h * (1 - abs(u - 0.5) * 2) * 0.5 if tail > 0 else -tail * h * abs(u - 0.5) * 2 * 0.5
                yy = -h + v * h + cut * (1 - v)
                zz = 0.04 * math.sin(u * 9 + v * 2) * (1 - v * 0.7)
                V.append(((u - 0.5) * w, yy, zz)); N.append((0, 0, 1)); UV.append((uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])))
        for j in range(nv):
            for i in range(nu):
                k = j * (nu + 1) + i; F.append((k, k + 1, k + nu + 2, k + nu + 1))
        K.emit(m, V, F, N, UV, col); K.emit(m, V, [f[::-1] for f in F], [(0, 0, -1)] * len(V), UV, col)
        if pole:
            rod(gold(), (-w / 2 - 0.15, 0.03, 0), (w / 2 + 0.15, 0.03, 0), 0.035, 6)
            for s in (-1, 1):
                ball(gold(), s * (w / 2 + 0.18), 0.03, 0, 0.07, n=6)


def flag(m, x, y, z, h=4, L=2.5, col=None, yaw=0):
    rod(iron(), (x, y, z), (x, y + h, z), 0.05, 5); ball(gold(), x, y + h, z, 0.12, n=6)
    with at(x, y + h - 0.1, z, yaw):
        K.grid(m, lambda u, v: (u * L, -0.5 * L * (1 - v) * (1 - u * 0.8) - 0.1 * L * u - 0.2 * L * u * 0.5, 0.12 * L * math.sin(u * 7) * u), 8, 2, col, (L, L / 2), flip=True, two=True)


# ------------------------------------------------------------------ furniture and clutter
def table_round(x, y, z, r=1.2, h=0.8, cloth=None, col=None, set_=True):
    cloth = cloth or K.M('linen', '#f0e8dc')
    n = 36; rings = []
    for rr, yy, k in ((r * 1.12, 0.04, 1), (r * 1.08, h * 0.5, 0.6), (r * 1.02, h - 0.03, 0.1), (r * 0.98, h, 0)):
        rings.append([(x + math.sin(TAU * i / n) * (rr + 0.05 * k * math.sin(i * TAU * 12 / n)), y + yy, z + math.cos(TAU * i / n) * (rr + 0.05 * k * math.sin(i * TAU * 12 / n))) for i in range(n)])
    K.loft(cloth, rings, col, cap1=True)
    if set_:
        g = stuff('gloss')
        for i in range(6):
            a = TAU * i / 6 + 0.3; px, pz = x + math.sin(a) * r * 0.75, z + math.cos(a) * r * 0.75
            lathe(g, [(0.08, 0), (0.14, 0.015), (0.1, 0.012), (0, 0.008)], px, y + h, pz, 8, '#f4f0e8')
            goblet(x + math.sin(a + 0.3) * r * 0.6, y + h, z + math.cos(a + 0.3) * r * 0.6)
        lathe(gold(), [(0.12, 0), (0.04, 0.1), (0.03, 0.35), (0.2, 0.45), (0.22, 0.55), (0, 0.55)], x, y + h, z, 8)
        bouquet(x, y + h + 0.62, z, 0.28)
        for i in range(3):
            a = TAU * i / 3; candle(x + math.sin(a) * 0.4, y + h, z + math.cos(a) * 0.4, 0.18, 0.03)


def goblet(x, y, z, s=1.0, m=None):
    lathe(m or gold(), [(0.035 * s, 0), (0.008 * s, 0.02 * s), (0.008 * s, 0.08 * s), (0.04 * s, 0.12 * s), (0.042 * s, 0.17 * s), (0, 0.15 * s)], x, y, z, 6)


def chair(m, x, y, z, yaw=0, seat=None, col=None, h=0.46):
    with at(x, y, z, yaw):
        for sx in (-1, 1):
            for sz in (-1, 1):
                box(m, sx * 0.2, h / 2, sz * 0.2, 0.045, h, 0.045, 0)
            box(m, sx * 0.2, h + 0.3, -0.2, 0.045, 0.6, 0.045, 0)
        box(seat or m, 0, h, 0, 0.46, 0.07, 0.46, 0.02, col)
        box(seat or m, 0, h + 0.36, -0.2, 0.36, 0.36, 0.04, 0.015, col)
        box(m, 0, h + 0.6, -0.2, 0.48, 0.07, 0.06, 0.015)


def table(m, x, y, z, w, d, h=0.85, yaw=0, t=0.07):
    with at(x, y, z, yaw):
        box(m, 0, h - t / 2, 0, w, t, d, 0.02)
        box(m, 0, h - t - 0.06, 0, w - 0.2, 0.12, d - 0.2, 0.01)
        for sx in (-1, 1):
            for sz in (-1, 1):
                lathe(m, [(0.04, 0), (0.06, 0.1), (0.04, 0.2), (0.07, h * 0.55), (0.05, h - t)], sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12), 6)


def barrel(x, y, z, r=0.4, h=1.0, m=None, n=12, lying=False, yaw=0):
    m = m or K.M('wood_worn')
    with at(x, y + (r if lying else 0), z, yaw, rx=PI / 2 if lying else 0):
        o = -h / 2 if lying else 0
        p = [(r * 0.82, 0), (r * 0.95, h * 0.25), (r, h * 0.5), (r * 0.95, h * 0.75), (r * 0.82, h)]
        lathe(m, p, 0, o, 0, n); K.disc(m, 0, o + h - 0.03, 0, r * 0.83, n)
        if lying:
            K.disc(m, 0, o + 0.03, 0, r * 0.83, n, down=True)
        for f, rr in ((0.12, 0.9), (0.3, 0.975), (0.7, 0.975), (0.88, 0.9)):
            lathe(iron(), [(r * rr + 0.012, h * f - 0.03), (r * rr + 0.012, h * f + 0.03)], 0, o, 0, n)


def crate(x, y, z, s=1.0, yaw=0, m=None, sy=None, sz=None):
    m = m or K.M('wood_worn'); e = K.M('wood_rough'); sy = sy or s; sz = sz or s
    with at(x, y, z, yaw):
        box(m, 0, sy / 2, 0, s * 0.96, sy * 0.96, sz * 0.96, 0.01)
        t = min(s, sy, sz) * 0.12
        for a in (-1, 1):
            for b in (-1, 1):
                box(e, a * (s - t) / 2, sy / 2, b * (sz - t) / 2, t, sy, t, 0.01)
                box(e, 0, sy / 2 + a * (sy - t) / 2, b * (sz - t) / 2, s, t, t * 1.02, 0.01)
                box(e, b * (s - t) / 2, sy / 2 + a * (sy - t) / 2, 0, t * 1.02, t, sz, 0.01)
        for b in (-1, 1):
            beam(e, (-s / 2 + t, t, b * sz * 0.485), (s / 2 - t, sy - t, b * sz * 0.485), t * 0.8, t * 0.4, bev=0)
            beam(e, (b * s * 0.485, t, -sz / 2 + t), (b * s * 0.485, sy - t, sz / 2 - t), t * 0.4, t * 0.8, bev=0)


def sack(x, y, z, s=1.0, yaw=0, col='#c8b088', lying=False):
    m = stuff('cloth')
    with at(x, y + (0.2 * s if lying else 0), z, yaw, s, rz=PI / 2 if lying else 0):
        o = -0.4 if lying else 0
        with at(0, o, 0, s=(1, 1, 0.7)):
            lathe(m, [(0, 0), (0.28, 0.02), (0.36, 0.2), (0.33, 0.5), (0.2, 0.7), (0.07, 0.78), (0.12, 0.9), (0, 0.88)], n=10, col=col, wob=0.08, sharp=80)
            torus(K.M('rope'), 0, 0.78, 0, 0.08, 0.02, 8, 4)


def pot(x, y, z, s=1.0, col='#b0603a', kind=0):
    g = stuff('gloss')
    P = [[(0.1, 0), (0.18, 0.12), (0.17, 0.25), (0.1, 0.32), (0.12, 0.36), (0.09, 0.36), (0, 0.3)],
         [(0.08, 0), (0.14, 0.2), (0.06, 0.4), (0.05, 0.5), (0.08, 0.55), (0, 0.5)],
         [(0.1, 0), (0.2, 0.08), (0.22, 0.14), (0.2, 0.14), (0, 0.05)]][kind % 3]
    lathe(g, [(r * s, h * s) for r, h in P], x, y, z, 10, col)


def bottle(x, y, z, s=1.0, col='#2a5a30'):
    lathe(stuff('gloss'), [(0.04 * s, 0), (0.045 * s, 0.18 * s), (0.015 * s, 0.24 * s), (0.015 * s, 0.32 * s), (0, 0.32 * s)], x, y, z, 6, col)


def books(x0, x1, y, z, d=0.22, hmax=0.32):
    """A row of books along X, spines facing +Z."""
    m = stuff('matte'); x = x0
    pal = ['#7a1e1e', '#1e4a3a', '#2a3a6a', '#6a4a1e', '#4a2a4a', '#8a6a3a', '#3a2a20', '#a08050']
    while x < x1 - 0.05:
        w = rnd(0.03, 0.08); h = hmax * rnd(0.7, 1.0)
        if R.random() < 0.06:
            x += 0.1; continue
        c = R.choice(pal); dd = d * rnd(0.8, 1)
        box(m, x + w / 2, y + h / 2, z - dd / 2, w * 0.95, h, dd, 0, c, skip='bn')
        box(m, x + w / 2, y + h * 0.75, z + 0.002, w * 0.8, 0.015, 0.004, 0, '#d0a850', skip='bn')
        x += w


def bookcase(m, x, y, z, w, h, yaw=0, d=0.4, rows=5):
    with at(x, y, z, yaw):
        box(m, 0, h / 2, -d / 2 + 0.02, w, h, 0.04, 0)
        for s in (-1, 1):
            box(m, s * w / 2, h / 2, 0, 0.08, h, d, 0.015)
        box(m, 0, h + 0.06, 0.03, w + 0.25, 0.14, d + 0.1, 0.03); box(m, 0, 0.08, 0.02, w + 0.15, 0.16, d + 0.05, 0.02)
        for i in range(rows):
            yy = 0.16 + i * (h - 0.2) / rows; box(m, 0, yy, 0, w, 0.04, d, 0.005)
            books(-w / 2 + 0.06, w / 2 - 0.06, yy + 0.02, d / 2 - 0.05, d * 0.7, min(0.4, (h - 0.2) / rows - 0.08))


def painting(x, y, z, w, h, k=0, yaw=0, frame=None):
    """Framed picture from the gallery atlas, centre at (x,y,z)."""
    frame = frame or gold(); u0, v0 = (k % 2) * 0.5, 0.5 - (k // 2) * 0.5
    with at(x, y, z, yaw):
        K.panel(painted('gallery', 0.5), -w / 2, -h / 2, w / 2, h / 2, 0.03, (u0 + 0.005, v0 + 0.005, u0 + 0.495, v0 + 0.495))
        t = max(0.06, w * 0.09)
        K.frame(frame, K.rect(-w / 2 - t, -h / 2 - t, w / 2 + t, h / 2 + t), K.rect(-w / 2, -h / 2, w / 2, h / 2), 0, 0.08)
        K.frame(frame, K.rect(-w / 2 - t * 0.6, -h / 2 - t * 0.6, w / 2 + t * 0.6, h / 2 + t * 0.6), K.rect(-w / 2 - t * 0.2, -h / 2 - t * 0.2, w / 2 + t * 0.2, h / 2 + t * 0.2), 0.08, 0.11)


def wheel(m, x, y, z, r, w=0.1, spokes=10, yaw=0, tyre=None):
    """Wheel in the local ZY plane (axle along X)."""
    with at(x, y, z, yaw, rz=PI / 2):
        lathe(m, [(r * 0.86, -w / 2), (r, -w / 2), (r, w / 2), (r * 0.86, w / 2), (r * 0.86, -w / 2)], n=20)
        if tyre:
            lathe(tyre, [(r + 0.012, -w / 2), (r + 0.012, w / 2)], n=20)
        cyl(m, 0, -w, 0, r * 0.14, w * 2, n=8, bot=True)
        for i in range(spokes):
            a = TAU * i / spokes; rod(m, (math.sin(a) * r * 0.1, 0, math.cos(a) * r * 0.1), (math.sin(a) * r * 0.88, 0, math.cos(a) * r * 0.88), w * 0.25, 4, cap=False)


def chain(a, b, link=0.12, m=None, drop=0.0):
    m = m or iron(); a, b = Vector(a), Vector(b); L = (b - a).length; n = max(2, int(L / (link * 0.8)))
    pts = [Vector(p) for p in K.sag(a, b, drop, n)]
    for i in range(n):
        p, q = pts[i], pts[i + 1]; c = (p + q) / 2; t = (q - p).normalized()
        s = t.orthogonal().normalized()
        if i % 2:
            s = t.cross(s)
        ring = [tuple(c + t * math.cos(TAU * k / 6) * link * 0.6 + s * math.sin(TAU * k / 6) * link * 0.32) for k in range(6)]
        tube(m, ring, link * 0.11, 3, closed=True)


def gear(m, x, y, z, r, teeth=12, t=0.15, yaw=0):
    with at(x, y, z, yaw):
        o = []
        for i in range(teeth):
            for f, rr in ((0, 0.85), (0.15, 1), (0.45, 1), (0.6, 0.85)):
                a = TAU * (i + f) / teeth; o.append((math.cos(a) * r * rr, math.sin(a) * r * rr))
        K.frame(m, o, K.circle(r * 0.62, teeth), -t / 2, t / 2, back=True)
        for i in range(4):
            a = TAU * i / 4; beam(m, (0, 0, 0), (math.cos(a) * r * 0.7, math.sin(a) * r * 0.7, 0), r * 0.14, t * 0.7, bev=0)
        prism(m, K.circle(r * 0.2, 10), -t * 0.8, t * 0.8)


# ------------------------------------------------------------------ greenery
LEAF_UV = [(0, 0.5, 0.5, 1), (0.5, 0.5, 1, 1), (0, 0, 0.5, 0.5), (0.5, 0, 1, 0.5)]


def leaves(c, r, n=30, size=0.8, col='#7aa040', kind=0, s=(1, 1, 1), core=True, lo=0.3, centre=None, span=None):
    """A cloud of leaf cards around c, shaded as one soft volume."""
    m = leafmat(); c = Vector(c); base = Vector(K.lin(col)); u0, v0, u1, v1 = LEAF_UV[kind]
    C0 = Vector(centre) if centre is not None else c; span = span or r
    if core:
        K.blob(K.M('foliage', '#34481e', tag='core', vc=True, noEdges=True), c.x, c.y, c.z, r * 0.55, s, 0.35, sub=1, under=0.5)
    V, N, UV, CC, F = [], [], [], [], []
    uvq = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    for i in range(n):
        d = Vector((R.gauss(0, 1), R.gauss(0.15, 1), R.gauss(0, 1))).normalized()
        k = r * rnd(0.55, 1.0); p = c + Vector((d.x * k * s[0], d.y * k * s[1], d.z * k * s[2]))
        nrm = (d + Vector((R.gauss(0, .6), R.gauss(0, .6), R.gauss(0, .6)))).normalized()
        t1 = nrm.orthogonal().normalized(); t2 = nrm.cross(t1); a = rnd(0, TAU); q = size * rnd(0.75, 1.25) / 2
        rt = (t1 * math.cos(a) + t2 * math.sin(a)) * q; up = nrm.cross(rt)
        var = rnd(0.85, 1.12); hue = rnd(-0.08, 0.1); b0 = len(V)
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            w = p + rt * sx + up * sy; o = w - C0; ol = o.length or 1
            nn = ((o / ol) * 0.6 + d * 0.4 + Vector((0, 0.25, 0))).normalized()
            g = lo + (1 - lo) * max(0, min(1, 0.45 + 0.4 * nn.y + 0.5 * (ol / span - 0.6)))
            g *= var
            V.append(tuple(w)); N.append(tuple(nn)); CC.append((min(1, base.x * g * (1 + hue)), min(1, base.y * g), min(1, base.z * g)))
        UV += uvq; F.append((b0, b0 + 1, b0 + 2, b0 + 3))
    K.emit(m, V, F, N, UV, None, CC)


def tree(x, y, z, h=8, r=3.5, col='#8ab050', n=90, kind=0, bark=None, lights=0, lcol=('#ffc070',), trunk=None, lean=0.0):
    bark = bark or K.M('bark'); tr = trunk or h * 0.045
    top = Vector((x + lean * h * 0.1 + rnd(-.3, .3), y + h * 0.5, z + rnd(-.3, .3)))
    path = K.spline([(x, y - 0.3, z), (x + rnd(-.2, .2) * tr * 3, y + h * 0.18, z + rnd(-.2, .2) * tr * 3), ((top.x + x) / 2, y + h * 0.36, (top.z + z) / 2), tuple(top)], 3)
    tube(bark, path, [tr * (1.5 if i == 0 else 1.15 - 0.55 * i / len(path)) for i in range(len(path))], 9)
    for i in range(5):
        a = i * 1.3 + rnd(0, 1); tube(bark, [(x + math.sin(a) * tr * 0.5, y + tr * 1.5, z + math.cos(a) * tr * 0.5), (x + math.sin(a) * tr * 1.6, y + 0.05, z + math.cos(a) * tr * 1.6), (x + math.sin(a) * tr * 2.4, y - 0.2, z + math.cos(a) * tr * 2.4)], [tr * 0.5, tr * 0.35, tr * 0.1], 5)
    clumps = []; k = 9 if n > 100 else 6
    for i in range(k):
        a = i * 2.4 + rnd(0, 0.5); f = i / k; dist = r * (0.68 - 0.3 * f)
        e = Vector((top.x + math.sin(a) * dist, y + h * (0.6 + 0.25 * f) + rnd(-.3, .3), z + math.cos(a) * dist))
        st = top - Vector((0, h * rnd(0.02, 0.12), 0)); mid = st.lerp(e, 0.5) + Vector((0, 0.12 * r, 0))
        tube(bark, K.spline([tuple(st), tuple(mid), tuple(e)], 3), [tr * (0.5 - 0.42 * j / 6) for j in range(7)], 5)
        clumps.append((e, r * rnd(0.42, 0.55)))
    clumps.append((Vector((top.x, y + h * 0.86, z)), r * 0.55))
    C0 = Vector((top.x, y + h * 0.7, z))
    per = max(8, int(n * 1.6) // len(clumps)); size = r * (0.5 if n > 100 else 0.75)
    for e, rr in clumps:
        leaves(e, rr, per, size, col, kind, (1, 0.8, 1), centre=C0, span=r * 1.1)
        for _ in range(lights // len(clumps)):
            d = Vector((R.gauss(0, 1), R.gauss(-0.3, 0.7), R.gauss(0, 1))).normalized()
            p = e + Vector((d.x, d.y * 0.8, d.z)) * rr * 1.08
            K.bulb(K.lamp('fairy', 5.0), p.x, p.y, p.z, 0.05 + r * 0.008, R.choice(lcol))
    return clumps


def dead_tree(x, y, z, h=8, bark=None, depth=3, s=1.0):
    bark = bark or K.M('bark', '#4a4038')

    def br(p, d, L, r, k):
        pts = [p]; cur = Vector(p); dd = Vector(d)
        for i in range(4):
            dd = (dd + Vector((rnd(-.5, .5), rnd(-.2, .35), rnd(-.5, .5)))).normalized(); cur = cur + dd * L / 4; pts.append(tuple(cur))
        tube(bark, pts, [r * (1 - 0.6 * i / 4) for i in range(5)], 6 if k > 1 else 4)
        if k > 0:
            for j in range(3 if k > 1 else 2):
                q = Vector(pts[2 + j % 3]); nd = (dd + Vector((rnd(-1, 1), rnd(-.1, .6), rnd(-1, 1)))).normalized()
                br(tuple(q), nd, L * 0.6, r * 0.5, k - 1)
    br((x, y - 0.3, z), (rnd(-.2, .2), 1, rnd(-.2, .2)), h * 0.55, h * 0.06, depth)


def pine(x, y, z, h=10, col='#5a8a60', n=7):
    tube(K.M('bark'), [(x, y - 0.3, z), (x, y + h, z)], [h * 0.03, 0.02], 6)
    m = leafmat(); base = Vector(K.lin(col))
    K.lathe(K.M('foliage', '#3a5020', tag='core', vc=True, noEdges=True), [(h * 0.16, h * 0.2), (0, h * 0.95)], x, y, z, 7, 0.6)
    for i in range(n):
        t = i / n; yy = y + h * (0.22 + 0.72 * t); L = h * 0.3 * (1 - t * 0.8); k = max(4, int(8 - t * 4))
        for j in range(k):
            a = TAU * (j + t) / k + rnd(0, .4); d = Vector((math.sin(a), -0.35, math.cos(a))).normalized(); side = Vector((math.cos(a), 0, -math.sin(a)))
            c = Vector((x, yy, z)) + d * L * 0.5
            K.card(m, c, side * L * 0.45, d * L * 0.55, (d + Vector((0, 1.2, 0))).normalized(), LEAF_UV[3], tuple(v * (0.6 + 0.4 * t) for v in base))


def bush(x, y, z, r=0.8, col='#7aa048', n=16, kind=1, flowers=None):
    leaves((x, y + r * 0.6, z), r, int(n * 1.5), r * 1.0, col, kind, (1.1, 0.8, 1.1))
    if flowers:
        for _ in range(int(n * 0.8)):
            d = Vector((R.gauss(0, 1), abs(R.gauss(0.3, 0.6)), R.gauss(0, 1))).normalized()
            K.bulb(stuff('matte'), x + d.x * r * 1.05, y + r * 0.6 + d.y * r * 0.8, z + d.z * r * 1.05, r * 0.09, R.choice(flowers))


def hedge(x0, z0, x1, z1, h=1.5, y=0, col='#6a9040', dens=1.0):
    m = K.M('foliage', '#4a6a28')
    K.slab(m, x0, y, z0, x1, y + h, z1, min(0.25, h * 0.2))
    L = max(x1 - x0, z1 - z0); n = int(L * h * 2.2 * dens)
    lm = leafmat(); base = K.lin(col)
    for _ in range(n):
        side = R.randrange(5); u, v = R.random(), R.random()
        if side == 0: p, nr = Vector((x0 + (x1 - x0) * u, y + h, z0 + (z1 - z0) * v)), Vector((0, 1, 0))
        elif side == 1: p, nr = Vector((x0 + (x1 - x0) * u, y + h * v, z1)), Vector((0, 0, 1))
        elif side == 2: p, nr = Vector((x0 + (x1 - x0) * u, y + h * v, z0)), Vector((0, 0, -1))
        elif side == 3: p, nr = Vector((x1, y + h * v, z0 + (z1 - z0) * u)), Vector((1, 0, 0))
        else: p, nr = Vector((x0, y + h * v, z0 + (z1 - z0) * u)), Vector((-1, 0, 0))
        nn = (nr + Vector((rnd(-.6, .6), rnd(-.6, .6), rnd(-.6, .6)))).normalized(); t1 = nn.orthogonal().normalized() * 0.35; t2 = nn.cross(t1)
        g = 0.5 + 0.5 * (p.y - y) / h
        K.card(lm, p + nr * 0.05, t1, t2, nr, LEAF_UV[1], tuple(c * g for c in base))


def topiary(x, y, z, h=2.5, kind=0, col='#6a9040'):
    if kind == 0:
        lathe(K.M('foliage', '#4a6a28'), [(0.5 * h / 2.5, 0), (0.55 * h / 2.5, h * 0.2), (0.3 * h / 2.5, h * 0.65), (0, h)], x, y, z, 10, wob=0.06)
        for i in range(14):
            t = i / 14; a = i * 2.4; rr = 0.5 * h / 2.5 * (1 - t)
            d = Vector((math.sin(a), 0.3, math.cos(a))).normalized(); t1 = d.orthogonal().normalized() * 0.3 * (1 - t * 0.6)
            K.card(leafmat(), Vector((x + math.sin(a) * rr, y + h * t, z + math.cos(a) * rr)), t1, d.cross(t1), d, LEAF_UV[1], col)
    else:
        rod(K.M('bark'), (x, y, z), (x, y + h * 0.7, z), 0.05, 5)
        leaves((x, y + h * 0.75, z), h * 0.25, 18, h * 0.3, col, 1)


def bouquet(x, y, z, r=0.3, cols=('#e04060', '#f080a0', '#f8f0e0', '#f0a040'), n=None):
    leaves((x, y, z), r, 8, r * 1.3, '#6a9040', 1, (1, 0.8, 1))
    for _ in range(n or int(10 + r * 30)):
        d = Vector((R.gauss(0, 1), abs(R.gauss(0.4, 0.6)) - 0.2, R.gauss(0, 1))).normalized()
        ball(stuff('matte'), x + d.x * r, y + d.y * r * 0.8, z + d.z * r, r * rnd(0.16, 0.24), (1, 0.8, 1), 5, R.choice(cols))


def urn(m, x, y, z, s=1.0, fill='flowers', cols=None):
    lathe(m, [(r * s, h * s) for r, h in ((0.3, 0), (0.3, 0.08), (0.14, 0.16), (0.12, 0.3), (0.3, 0.42), (0.45, 0.7), (0.42, 0.85), (0.5, 0.92), (0.5, 1.0), (0.4, 1.0), (0, 0.95))], x, y, z, 14)
    if fill == 'flowers':
        bouquet(x, y + 1.15 * s, z, 0.5 * s, **({'cols': cols} if cols else {}))
    elif fill == 'topiary':
        topiary(x, y + 0.95 * s, z, 1.8 * s, 0)


def rock(x, y, z, r, s=(1.2, 0.8, 1), m=None, sub=2):
    """Faceted boulder: an icosphere sliced by random planes."""
    import bmesh
    from mathutils import noise
    m = m or K.M('rock', '#6e6a66')
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub + 1, radius=1)
    cuts = [(Vector((R.gauss(0, 1), R.gauss(0.4, 1), R.gauss(0, 1))).normalized(), rnd(0.6, 0.85)) for _ in range(9)]
    off = Vector((rnd(0, 50), rnd(0, 50), 0)); yaw = rnd(0, TAU); ca, sa = math.cos(yaw), math.sin(yaw)
    for v in bm.verts:
        d = v.co.copy()
        for n, k in cuts:
            e = d.dot(n) - k
            if e > 0: d -= n * e
        d *= 1.15 + 0.08 * noise.noise(d * 3 + off)
        px, pz = d.x * ca - d.z * sa, d.x * sa + d.z * ca
        v.co = Vector((x + px * r * s[0], max(y - r * 0.3, y + r * s[1] * 0.35 + d.y * r * s[1]), z + pz * r * s[2]))
    bm.normal_update()
    V = [tuple(v.co) for v in bm.verts]; F = [tuple(v.index for v in f.verts) for f in bm.faces]
    C = [(lambda g: (g, g, g))(0.55 + 0.45 * min(1, max(0, (p[1] - y) / (r * s[1])))) for p in V]
    bm.free()
    K.emit(m, V, F, None, None, None, C)


# ------------------------------------------------------------------ food
def loaf(x, y, z, s=1.0, yaw=0, col='#c08040'):
    with at(x, y, z, yaw, s):
        ball(stuff('food'), 0, 0.07, 0, 0.12, (1.6, 0.8, 1), 8, col)


def cake(x, y, z, s=1.0, tiers=3, col='#f8f0e8', trim='#f080a0'):
    f = stuff('food'); yy = y
    for i in range(tiers):
        r = (0.5 - i * 0.13) * s; h = 0.35 * s
        lathe(f, [(r, 0), (r, h * 0.9), (r * 0.95, h), (0, h)], x, yy, z, 20, col)
        torus(f, x, yy + 0.03 * s, z, r, 0.035 * s, 20, 5, trim); torus(f, x, yy + h, z, r * 0.97, 0.03 * s, 20, 5, trim)
        for k in range(10):
            a = TAU * k / 10; ball(f, x + math.sin(a) * r * 0.85, yy + h + 0.04 * s, z + math.cos(a) * r * 0.85, 0.04 * s, n=6, col='#d02040')
        yy += h
    return yy


# ------------------------------------------------------------------ distance
def far_castle(x, y, z, s=1.0, yaw=0, wall=None, roof=None, lit=0.7, seed=3):
    """Low-detail fairy-tale palace for skylines, about 60 m tall at s=1."""
    import random
    rr = random.Random(seed); wall = wall or K.M('stone_castle', '#b0a49c', tag='far', noEdges=True, scale=4); roof = roof or K.M('roof_slate', '#4a5478', tag='far', noEdges=True, scale=4)
    L = K.lamp('farwin', 4.0)
    with at(x, y, z, yaw, s):
        box(wall, 0, 8, 0, 50, 16, 16, 0); hip_roof(roof, 50, 16, 8, 16, 0.5)
        box(wall, 0, 14, -6, 22, 28, 16, 0); hip_roof(roof, 22, 16, 10, 28, 0.5)
        T = [(0, -8, 6, 40), (-12, -2, 4, 32), (12, -2, 4, 34), (-25, 4, 3.5, 24), (25, 4, 3.5, 26), (-6, 6, 2.5, 26), (7, 6, 2.5, 24), (-18, -8, 2.5, 30), (18, -9, 3, 28)]
        for tx, tz, r, h in T:
            cyl(wall, tx, 0, tz, r, h, r * 0.95, 10, cap=False); cyl(wall, tx, h - 1.5, tz, r, 2.5, r * 1.2, 10, cap=False)
            lathe(roof, [(r * 1.3, h + 1), (r * 0.7, h + 1 + r * 1.5), (r * 0.25, h + 1 + r * 3), (0, h + 1 + r * 4.5)], tx, 0, tz, 10)
            for k in range(int(h / 3)):
                if rr.random() < lit:
                    a = rr.uniform(-1.3, 1.3); wy = rr.uniform(6, h - 3)
                    with at(tx + math.sin(a) * r, wy, tz + math.cos(a) * r, a):
                        K.panel(L, -0.6, 0, 0.6, 2.6, 0.15, col='#ffb050')
        for i in range(70):
            if rr.random() < lit:
                wx = rr.uniform(-23, 23); wy = rr.choice([4, 9, 12]) if abs(wx) > 10 else rr.choice([5, 10, 18, 23])
                K.panel(L, wx - 0.6, wy, wx + 0.6, wy + 2.4, 8.1 if wy < 16 else 2.1, col='#ffa848')


def far_house(x, y, z, w=6, d=6, h=6, yaw=0, wall='#c8b8a0', roof='#8a4a3a', lit=0.0):
    m = K.M('plaster', '#ffffff', tag='farvc', vc=True, noEdges=True)
    with at(x, y, z, yaw):
        box(m, 0, h / 2 - 1, 0, w, h + 2, d, 0, wall, skip='b')
        prism(m, [(-w / 2 - 0.3, h), (w / 2 + 0.3, h), (0, h + w * 0.45)], -d / 2 - 0.3, d / 2 + 0.3, roof)
        if lit and R.random() < lit:
            for i in range(2):
                K.panel(K.lamp('farwin', 4.0), -w / 4 + i * w / 2 - 0.4, h * 0.5, -w / 4 + i * w / 2 + 0.4, h * 0.5 + 1.2, d / 2 + 0.05, col='#ffb050')


def layout(name):
    """Stage constants dumped by dump.mjs, plus L['h'](x, z) for terrain height."""
    import json, subprocess
    p = f'{TEX}/{name}.json'
    if not os.path.exists(p):
        subprocess.run(['node', os.path.join(K.HERE, 'dump.mjs')], check=True)
    L = json.load(open(p)); g = L.get('grid')
    if g:
        def h(x, z):
            fx = min(max((x - g['x0']) / g['c'], 0), g['nx'] - 1.001); fz = min(max((z - g['z0']) / g['c'], 0), g['nz'] - 1.001)
            i, j = int(fx), int(fz); u, v = fx - i, fz - j; H = g['h']; k = j * g['nx'] + i
            return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + g['nx']] * (1 - u) + H[k + g['nx'] + 1] * u) * v
        L['h'] = h
    return L


def ginger_sdf(x, y):
    """Signed distance to a gingerbread man about 2 units tall, centred, head toward +y."""
    import numpy as np

    def un(a, b, k=0.08):
        h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
    ax = np.abs(x)
    d = np.hypot(x, y - 0.68) - 0.32
    d = un(d, _cap2(x, y, 0, 0.22, 0, -0.3, 0.27))
    d = un(d, _cap2(ax, y, 0.15, 0.24, 0.52, 0.33, 0.135))
    d = un(d, _cap2(ax, y, 0.12, -0.35, 0.3, -0.84, 0.155))
    return d


def _cap2(x, y, ax, ay, bx, by, r):
    import numpy as np
    px, py, dx, dy = x - ax, y - ay, bx - ax, by - ay
    t = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(px - dx * t, py - dy * t) - r


def pillow(m, sdf, box2, h, cell=0.03, edge=0.1, col=None, skirt=0.4):
    """Puffed slab over the inside of a 2D distance field. Local X = sdf x, local -Z = sdf y, rising in +Y."""
    import numpy as np
    x0, y0, x1, y1 = box2; nx, ny = int((x1 - x0) / cell) + 1, int((y1 - y0) / cell) + 1
    X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny)); D = sdf(X, Y)
    ins = D < 0
    near = ins.copy()
    n2 = near.copy(); n2[1:] |= near[:-1]; n2[:-1] |= near[1:]
    near = n2.copy(); near[:, 1:] |= n2[:, :-1]; near[:, :-1] |= n2[:, 1:]
    e = 1e-3; gx = (sdf(X + e, Y) - sdf(X - e, Y)) / (2 * e); gy = (sdf(X, Y + e) - sdf(X, Y - e)) / (2 * e)
    out = near & ~ins
    X2 = np.where(out, X - gx * D, X); Y2 = np.where(out, Y - gy * D, Y); D2 = np.where(out, 0, D)
    t = np.clip(-D2 / edge, 0, 1); H = h * (skirt + (1 - skirt) * np.sqrt(1 - (1 - t) ** 2))
    H = np.where(out, 0, H)
    hy, hx = np.gradient(H, cell)
    idx = -np.ones(D.shape, int); V, N, UV, F = [], [], [], []
    for j, i in zip(*np.nonzero(near)):
        idx[j, i] = len(V); V.append((X2[j, i], H[j, i], -Y2[j, i])); UV.append((X2[j, i], Y2[j, i]))
        N.append((gx[j, i], 0.5, -gy[j, i]) if out[j, i] else (-hx[j, i], 1, hy[j, i]))
    for j in range(ny - 1):
        for i in range(nx - 1):
            q = [idx[j, i], idx[j, i + 1], idx[j + 1, i + 1], idx[j + 1, i]]
            if not (ins[j, i] or ins[j, i + 1] or ins[j + 1, i + 1] or ins[j + 1, i]): continue
            q = [int(v) for v in q if v >= 0]
            if len(q) >= 3: F.append(tuple(q))
    K.emit(m, V, F, N, UV, col)
