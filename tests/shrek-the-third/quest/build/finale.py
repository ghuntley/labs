"""Hero pieces of the finale theatre, imported by stage.py: Rapunzel's tower, the clamshell, the stump house,
carved masks for the stage front, crags, footlights and the crown."""
import math, random
from qb import *
from mathutils import Vector as V, noise
import bmesh

PI = math.pi
GOLD = M('gold')
rnd = random.uniform


def nz(x, y, z, f=1.): return noise.noise(V((x * f + 11.3, y * f + 3.1, z * f + 7.7)))
def wrapa(a): return math.atan2(math.sin(a), math.cos(a))


def block(m, w, h, d, x, y, z, mat, ry=0, bev=.04, jit=.02, **k):
    return m.box(w, h, d, x, y, z, mat, bev=bev, jit=jit, ry=ry, **k)


# ---------------------------------------------------------------- Rapunzel's tower
# Window sill top at y=5.23, floor inside at 4.45, facing +Z.
def tower():
    m = Model('stagetower', ao=1.0, aomin=.3)
    SILL, TOP = 5.23, 8.3
    rad = lambda y: 1.95 - .055 * y + .07 * math.sin(y / TOP * PI) + .25 * max(0, 1 - y / 1.2) ** 2
    tones = ['#b3a48c', '#a89a84', '#bcae96', '#9e917e', '#b0a08a', '#a3968a']
    ST = [M('trim', t, scale=.8) for t in tones]
    MORT = M('rubble', '#5e554c')
    TRIM = M('trim', '#c8bba2')
    W, SPR, APEX = .78, 6.35, 7.35  # half width, springing, apex of the pointed window

    def half(y):  # half width of the opening at height y
        if y < SILL - .2 or y > APEX: return 0
        if y < SPR: return W
        t = (y - SPR) / (APEX - SPR); return W * math.sqrt(max(0, 1 - t * t)) * (1 - .25 * t)

    # mortar core, open at the window
    def core(u, v):
        a = u * TAU; y = v * TOP; r = rad(y) - .06
        return (math.sin(a) * r, y, math.cos(a) * r)
    def hole(u, v):
        a = wrapa(u * TAU); y = v * TOP
        return abs(a) < 1.2 and half(y) > 0 and abs(math.sin(a) * rad(y)) < half(y) + .02
    m.grid(72, 60, core, MORT, skip=hole, out=(0, 4, 0))

    # courses of big hand-cut blocks
    y = 0.
    while y < TOP - .2:
        h = min(rnd(.42, .56), TOP - y)
        if TOP - y - h < .25: h = TOP - y
        yc = y + h / 2; r = rad(yc); n = max(8, round(TAU * r / rnd(.75, .95)))
        a = rnd(0, 1)
        end = a + TAU
        while a < end - .05:
            da = min(TAU / n * rnd(.75, 1.25), end - a)
            if end - a - da < .15: da = end - a
            a0, a1 = wrapa(a), wrapa(a) + da; a += da
            hw = max(half(y + .05), half(yc), half(y + h - .05))
            spans = [(a0, a1)]
            if hw > 0:
                e = math.asin(min(1, (hw + .12) / r))
                spans = [(a0, min(a1, -e)), (max(a0, e), a1)]
            for b0, b1 in spans:
                if (b1 - b0) * r < .12: continue
                ac = (b0 + b1) / 2; w = (b1 - b0) * r
                proud = rnd(0, .05) + (.06 if random.random() < .08 else 0)
                rr = r - .1 + proud
                block(m, w - .035, h - .035, .3, math.sin(ac) * rr, y + .017, math.cos(ac) * rr, random.choice(ST), ry=ac, bev=.045, jit=.018, rz=rnd(-.015, .015))
        y += h

    # window surround: jambs, voussoirs and a deep sill
    zf = rad(6.2)
    def onwall(part):  # bend a flat piece onto the curve of the wall
        bmesh.ops.transform(part.bm, matrix=part.local, verts=part.bm.verts); part.local = part.world = Matrix()
        return deform(part, lambda c: V((c.x, c.y, c.z - (zf - math.sqrt(max(.1, zf * zf - c.x * c.x))))))
    for s in (-1, 1):
        yy = SILL
        for i in range(3):
            hh = (SPR - SILL) / 3; ww = .32 if i % 2 else .44
            onwall(block(m, ww, hh - .03, .6, s * (W + ww / 2 - .02), yy, zf - .18, TRIM, bev=.04))
            yy += hh
    N = 9
    def archpt(t, off=0):  # t 0..1 from right springing over the apex to the left
        s = 1 if t < .5 else -1; q = (t if t < .5 else 1 - t) * 2
        x = W * math.sqrt(max(0, 1 - q * q)) * (1 - .25 * q); yy = SPR + q * (APEX - SPR)
        nx, ny = x / W, (yy - SPR) / (APEX - SPR); l = math.hypot(nx, ny) or 1
        return (s * (x + nx / l * off), yy + ny / l * off)
    for i in range(N):
        t0, t1 = i / N + .004, (i + 1) / N - .004; tm = (t0 + t1) / 2; o = .5 if i == N // 2 else .36
        pts = [archpt(t0), archpt(tm), archpt(t1), archpt(t1, o), archpt(tm, o), archpt(t0, o)]
        onwall(m.extrude(pts, .6, 0, 0, zf - .18, TRIM if i % 2 else ST[2], bev=.035))
    for i in range(4):
        block(m, .56, .24, .95, (i - 1.5) * .58, SILL - .24, zf - .02, TRIM, bev=.04, jit=.01)
    for s in (-1, 1):
        m.box(.3, .45, .4, s * .75, SILL - .68, zf + .12, TRIM, bev=.04, taper=(1.2, 1.5))

    # inside: a dim room with a warm glow
    ri = rad(6) - .45
    m.cyl(ri + .2, .1, 0, 4.35, 0, M('plank', '#5a4030'), seg=20)
    m.lathe([(ri, 7.8), (ri, 4.4)], mat=M('plaster', '#6a4a48'), seg=20, a0=.75, a1=TAU - .75)
    m.lathe([(ri + .1, 7.8), (0, 7.8)], mat=M('wood', '#3a2a20'), seg=16)
    m.lathe([(ri - .05, 4.4), (ri - .05, 7.6)], mat=M('velvet', '#6a2a50'), seg=8, a0=2.3, a1=4.0, wob=lambda a, h, i: math.sin(a * 30) * .04)

    # corbelled band under the window storey and under the eaves
    def band(y, n=18, out=.28):
        r = rad(y)
        m.lathe([(r - .1, y), (r + out * .6, y + .08), (r + out, y + .2), (r + out, y + .38), (r + out - .06, y + .44), (r - .1, y + .44)], mat=TRIM, seg=36)
        for i in range(n):
            a = (i + .5) / n * TAU
            with m.at(math.sin(a) * r, y - .5, math.cos(a) * r, ry=a):
                m.extrude([(-.1, .52), (out - .02, .52), (out - .02, .4), (out * .5, .3), (out * .4, .12), (-.1, 0)], .2, 0, 0, 0, TRIM, bev=.02, ry=-PI / 2)
    band(3.75); band(TOP - .1, 20, .36)
    r = rad(TOP) + .3
    m.lathe([(r, TOP + .3), (r, TOP + .7), (0, TOP + .7)], mat=ST[1], seg=36)
    # flared conical roof in overlapping courses
    roof = [M('shingle', c) for c in ('#54485e', '#4a4256', '#5c4e66')]
    R0, H0, y0 = r + .35, 4.6, TOP + .55
    prof = lambda t: R0 * (1 - t) ** 1.35
    K = 11
    for i in range(K):
        t0, t1 = i / K, (i + 1.25) / K
        ra, rb = prof(t0) + .07, prof(min(1, t1))
        m.lathe([(ra - .12, y0 + t0 * H0 + .02), (ra, y0 + t0 * H0), (rb, y0 + min(1, t1) * H0)], mat=roof[i % 3], seg=32, wob=lambda a, h, j, i=i: (math.sin(a * 16 + i) * .012) if j < 2 else 0)
    m.lathe([(0, y0 + .1), (R0 - .1, y0 + .02)], mat=M('wood', '#3a2a20'), seg=24)
    m.lathe([(0, y0 + H0 - .3), (.12, y0 + H0 - .2), (.05, y0 + H0 + .1), (.16, y0 + H0 + .3), (.05, y0 + H0 + .5), (0, y0 + H0 + 1.3)], mat=GOLD, seg=10)
    # a narrow door low on the side and arrow slits
    with m.at(0, 0, 0, ry=-1.1):
        z = rad(1.2)
        m.extrude(arch(1.0, 2.0, pointed=True), .3, 0, 0, z - .02, M('plank', '#5a3a26'), bev=.02)
        for s in (-1, 1):
            for i in range(4): block(m, .28, .3, .4, s * .62, i * .32, z, TRIM, bev=.03)
        m.tube([(-.62, 1.25, z + .1), (-.45, 1.8, z + .1), (0, 2.18, z + .1), (.45, 1.8, z + .1), (.62, 1.25, z + .1)], .14, TRIM, seg=6)
        for yy in (.5, 1.3): m.box(.9, .08, .05, 0, yy, z + .14, 'iron', bev=.01)
    for a, yy in ((1.3, 2.2), (2.6, 5.6), (-2.2, 6.0), (1.6, 6.4)):
        with m.at(0, 0, 0, ry=a):
            z = rad(yy)
            m.extrude(arch(.22, .9, pointed=True), .2, 0, yy, z + .02, 'dark', bev=0)
            block(m, .5, .12, .3, 0, yy - .1, z + .05, TRIM, bev=.02)
    # ivy climbing one flank
    for k in range(2):
        a = 1.5 + k * .45; pts = []
        for i in range(9):
            yy = i * .5 * (1 - k * .2); aa = a + math.sin(i * 1.3 + k) * .12
            pts.append((math.sin(aa) * (rad(yy) + .1), yy, math.cos(aa) * (rad(yy) + .1)))
        m.tube(pts, lambda t: .05 * (1 - t * .8), M('bark', '#4a3a2a'), seg=5)
        for i in range(1, 9):
            for j in range(2):
                p = pts[i]; m.blob(rnd(.12, .22), p[0] + rnd(-.2, .2), p[1] + rnd(-.2, .2), p[2] + rnd(-.2, .2), M('leaf', random.choice(['#4a6a30', '#5a7a34', '#3e5a2c'])), s=(1, .8, 1), sub=1, amp=.4)


# ---------------------------------------------------------------- clamshell
def clam():
    N = 11

    def pt(R, depth, sign, u, v, off=0., ribk=1.):
        a = lerp(-1.45, 1.45, u)
        ph = (u * N) % 1; rib = math.sin(ph * PI) ** .7
        env = math.sin(min(1, v) * PI * .5)
        r = R * v * (.78 + .22 * math.cos(a * .9)) * (1 + .045 * rib * v * v)
        dome = depth * math.sin(v * PI) ** .75 * (.45 + .55 * math.cos(a * .75))
        y = sign * (dome + rib * .2 * env * ribk + .1 * v ** 4) + off
        return (math.sin(a) * r * 1.12, y, math.cos(a) * r * .95 + .05)

    def shell(m, R, depth, sign, inner):
        out = m.grid(N * 8, 14, lambda u, v: pt(R, depth, sign, u, v), M('gloss', flags=4), out=(0, -sign * 6, 1.2))
        def outer(c):
            a = math.atan2(c.x / 1.12, (c.z - .05) / .95); u = (a + 1.45) / 2.9; rib = math.sin(((u * N) % 1) * PI)
            d = math.hypot(c.x / 1.12, (c.z - .05) / .95) / R
            return mixc(mixc('#b8a898', '#f2e6d4', rib), '#d8b8a8', .3 * math.sin(d * 40) ** 2 + max(0, d - .8) * 2)
        paint(out, outer)
        ins = m.grid(N * 4, 16, lambda u, v: pt(R, depth, sign, u, v * .985, -sign * .06, .35), M('gloss'), out=(0, sign * 6, 1.2, -1))
        paint(ins, inner)
        m.tube([pt(R, depth, sign, i / 110, 1) for i in range(111)], .085, GOLD, seg=8, n=160)
        # ears at the hinge
        for s in (-1, 1): m.extrude([(0, 0), (s * .9, .1), (s * .7, .6), (0, .7)], .1, 0, 0, 0, M('gloss', '#e0d0c0'), rx=PI / 2, bev=.02)

    def swirl(c):
        x, z = c.x, c.z - 1.5; d = math.hypot(x, z); a = math.atan2(z, x)
        s = .5 + .5 * math.sin(a * 7 + d * 3.2)
        col = mixc('#8a9ad8', '#c8b8ec', s * .8)
        col = mixc('#e8e0f8', col, smooth(d / 1.6))
        return mixc(col, '#6a78c0', smooth((d - 1.6) / 1.4))

    m = Model('clambase', ao=.8, sharp=70)
    with m.at(0, 1.3, -1.6): shell(m, 3.4, .95, -1, lambda c: mixc('#a8b0e0', '#d8d0f0', .5 + .5 * math.sin(c.x * 3 + c.z * 2)))
    # a cushioned floor for the horse
    m.lathe([(0, 1.0), (1.75, 1.0), (1.85, 1.06), (1.75, 1.12), (0, 1.12)], 0, 0, .25, M('velvet', '#5a5aa8'), seg=32, s=(1.15, 1, .8))
    # plinth of curling waves
    SEA = M('paint')
    def sea(u, v):
        a = u * TAU; w = math.sin(a * 10 + v * 3); r = lerp(2.5, 1.5, smooth(v)) + .18 * w * (1 - v * .5) + .25 * math.sin(v * PI)
        return (math.sin(a) * r * 1.1, v * .95, math.cos(a) * r * .85 + .1)
    paint(m.grid(100, 8, sea, SEA, out=(0, .4, .1)), lambda c: mixc('#1e4a8a', '#5a9ad0', .5 + .5 * math.sin(math.atan2(c.x, c.z) * 10 + c.y * 3.2) * (.4 + c.y * .6)))
    for i in range(10):
        a = (i + .25) / 10 * TAU
        with m.at(math.sin(a) * 2.45, 0, math.cos(a) * 1.95 + .1, ry=a):
            crest = [(-.7, 0), (.7, 0), (.55, .25), (.2, .45), (.25, .7), (.5, .72), (.45, .9), (.1, 1.0), (-.35, .8), (-.6, .4)]
            m.extrude(crest, .08, mat=M('paint', '#2e62a8'), bev=.015)
            m.tube([(-.6, .4, .05), (-.35, .8, .05), (.1, 1.0, .05), (.45, .9, .05), (.5, .72, .05), (.3, .68, .05)], .035, GOLD, seg=5)
    m = Model('clamlid', ground=False, ao=.8, sharp=70)  # hinge at origin
    shell(m, 3.4, 1.5, 1, swirl)
    random.seed(5)
    for i in range(34):  # pearls scattered over the lining
        u, v = rnd(.12, .88), rnd(.3, .9); p = pt(3.4, 1.5, 1, u, v, -.1, .35)
        m.ball(rnd(.04, .1), *p, M('gloss', '#fbf4ff', glow=.25), seg=8, rings=6)
    random.seed(77)


# ---------------------------------------------------------------- the stump house
# Door at z=2.3, 2.0 wide and 2.7 high, facing +Z.
def door_half(y, W=1.0, H=2.75):
    if y > H: return 0
    sp = 1.5
    if y < sp: return W
    t = (y - sp) / (H - sp); return W * (1 - t ** 1.7) ** .8


def stump():
    m = Model('swamphouse', ao=1.4, sharp=80, aomin=.3)
    WOOD = M('bark', scale=2.5, flags=8)
    lobes = [(a + rnd(-.15, .15), rnd(.7, 1.3)) for a in (.75, 1.55, 2.4, 3.2, 4.0, 4.8, 5.55)]

    def flute(a, y):
        tw = a + y * .12
        return math.sin(tw * 17) * .5 + math.sin(tw * 29 + 1.3) * .3 + nz(math.cos(a) * 3, y * .5, math.sin(a) * 3) * .8

    def rad(a, y):
        base = 2.35 - .13 * y + .6 * max(0, 1 - y / 3.4) ** 2
        if y > 4.4: base *= max(.45, 1 - (y - 4.4) * .55)
        f = 0
        for la, k in lobes: f += k * math.exp(-((wrapa(a - la - y * .05)) / .32) ** 2)
        r = base + f * 1.5 * max(0, 1 - y / 2.8) ** 1.8
        r += flute(a, y) * .11 * (1.2 - min(y, 5) / 8)
        # flatten toward the door so the leaf sits in its frame
        d = abs(wrapa(a)); k = 1 - smooth((d - .45) / .5)
        if k > 0 and y < 3.6:
            flat = 2.42 / max(.5, math.cos(a)) + flute(a, y) * .03
            kk = k * (1 - smooth((y - 2.9) / .7))
            r = lerp(r, min(flat, 3.4), kk)
        return r

    def lean(y): return (-.12 * y * y / 5, -.08 * y * y / 5)
    H = 5.4
    def skin(u, v):
        a = u * TAU; y = v * H; r = rad(a, y); lx, lz = lean(y)
        return (math.sin(a) * r + lx, y - .05, math.cos(a) * r + lz)
    def hole(u, v):
        a = wrapa(u * TAU); y = v * H
        return abs(a) < 1.2 and abs(math.sin(a) * rad(a, y)) < door_half(y) + .05 and door_half(y) > 0

    def bark(c):
        a = math.atan2(c.x, c.z); f = flute(a, c.y)
        col = mixc('#74543e', '#c09a7a', .55 + f * .45)
        col = mixc(col, '#a87c64', .4 + .6 * nz(c.x, c.y * .3, c.z, .8))
        return mixc('#4e382a', col, .45 + smooth(c.y / 1.2) * .55)

    def grain(scale=1.):
        def uv(c): return (math.atan2(c.x, c.z) * 2.4 * scale, c.y * .4 * scale)
        return uv

    body = m.grid(128, 36, skin, WOOD, skip=hole, out=(0, 2.5, 0), uv=grain()); body.span = TAU * 2.4
    paint(body, bark)

    # rolled lip around the doorway and the reveal behind it
    edge = [(1.0, -.05)] + [(door_half(y), y) for y in [i / 16 * 2.74 for i in range(1, 17)]]
    edge = edge + [(-x, y) for x, y in edge[-2::-1]]
    lip = m.tube([(x * 1.08, y * 1.03 + .02, 2.42) for x, y in edge], lambda t: .24 + .07 * math.sin(t * 23) + .1 * abs(t - .5) * 2, WOOD, seg=10, n=60)
    paint(lip, lambda c: mixc('#9a7254', '#c8a07c', .5 + nz(c.x, c.y, c.z, 3)))
    rev = m.loft([[(x * 1.02, y, 2.45) for x, y in edge], [(x * 1.1, y * 1.03, 1.7) for x, y in edge], [(x * 1.5, y * 1.1, .9) for x, y in edge]], M('wood', '#4a3024'), closed=False, cap=False, out=(0, 1.2, 1.5, -1))
    m.lathe([(1.75, 3.4), (1.75, -.05)], mat=M('wood', '#3a261c'), seg=18, a0=.95, a1=TAU - .95)
    m.lathe([(1.9, 3.3), (0, 3.3)], mat='dark', seg=14)

    # arching roots that leave gaps of sky beneath them
    def root(pts, r0, r1=.08, seg=12):
        p = m.tube(pts, lambda t: lerp(r0, r1, t ** .8) * (1 + .08 * math.sin(t * 19)), WOOD, seg=seg, n=20, flat=.8)
        deform(p, lambda c: c + V((nz(c.x, c.y, c.z, 2.5), nz(c.y, c.z, c.x, 2.5), nz(c.z, c.x, c.y, 2.5))) * .06)
        paint(p, lambda c: mixc('#664a36', '#b49070', .45 + .4 * nz(c.x, c.y, c.z, 1.7) + smooth(c.y / 2) * .2))
        return p
    P = lambda a, r, y: (math.sin(a) * r, y, math.cos(a) * r)
    for a, reach, top in ((1.25, 4.3, 2.7), (-1.3, 4.2, 2.4), (2.1, 4.0, 2.1), (-2.2, 3.9, 2.5), (3.0, 3.7, 1.9)):
        root([P(a, 1.5, top + .9), P(a + .05, 2.6, top + .1), P(a + .1, reach * .86, top * .6), P(a + .12, reach, .4), P(a + .2, reach + .8, -.2)], .75, .16)
        root([P(a + .1, reach * .86, top * .6), P(a + .35, reach, .6), P(a + .45, reach + .4, -.2)], .32, .1, 8)
    for a, k in lobes:
        root([P(a, 2.0, 1.4), P(a + .1, 3.1, .5), P(a - .05, 3.9 + k * .3, .12), P(a + .15, 4.5 + k * .4, -.15)], .5 * k, .1, 10)
    # knots and a broken limb
    for a, y, s in ((.95, 2.6, .32), (-.9, 1.7, .26), (2.0, 3.2, .3)):
        r = rad(a, y)
        with m.at(*P(a, r, y), ry=a):
            m.torus(s, s * .4, 0, 0, 0, M('wood', '#9a7058', scale=2), seg=16, tube=8, rx=PI / 2, s=(1, 1, 1.3))
            m.ball(s * .8, 0, 0, -.05, 'dark', s=(1, 1.3, .4))
    # boughs that carry the willow canopy
    for i in range(6):
        a = i / 6 * TAU + .3
        root([P(a, .6, 4.0), P(a, 1.5, 4.8), P(a + .2, 2.4, 5.0), P(a + .3, 3.0, 4.7)], .55, .12, 8)
    # dark heart of the canopy, hidden behind painted fronds
    core = m.blob(2.0, 0, 5.0, 0, M('leaf'), s=(1.4, .4, 1.0), amp=.2, sub=2)
    paint(core, lambda c: mixc('#262c16', '#44482a', .5 + c.y))

    # the door: upright boards cut to the arch, hinged at its foot
    m = Model('swampdoor', ground=False, ao=.4)
    n = 7
    for i in range(n):
        x0, x1 = -1 + 2 * i / n + .008, -1 + 2 * (i + 1) / n - .008
        def top(x):
            y = 2.75
            while y > 0 and door_half(y) < abs(x): y -= .01
            return y
        xs = [lerp(x0, x1, j / 4) for j in range(5)]
        m.extrude([(x0, 0), (x1, 0)] + [(x, top(x)) for x in xs[::-1]], .1, 0, 0, rnd(-.01, .01), M('wood', random.choice(['#7a5a40', '#6e5038', '#84624a'])), bev=.015)
    for y in (.55, 1.6):
        m.box(1.9, .16, .05, 0, y, .07, M('wood', '#4e3626'), bev=.015)
        m.box(1.1, .07, .03, -.42, y + .045, .1, M('iron', '#3a3a3e'), bev=.01)
        for j in range(5): m.ball(.025, -.9 + j * .24, y + .08, .12, M('iron', '#3a3a3e'), seg=6, rings=4)
    m.torus(.11, .022, .62, 1.15, .1, M('iron', '#3a3a3e'), seg=14, tube=6, rx=PI / 2)
    m.cyl(.06, .06, .62, 1.26, .05, M('iron', '#3a3a3e'), seg=10, rx=PI / 2)


# ---------------------------------------------------------------- carved sun mask for the stage front, 1.5 tall, facing +Z
def mask():
    m = Model('stagemask', ground=False, ao=.4, sharp=60)
    OAK = M('wood', '#8a6444', scale=1.2); DARK = M('wood', '#4a3224'); GILT = M('wood', '#b08a50')
    for i in range(18):
        a = (i + .5) / 18 * TAU; L = (1.0 if i % 2 else .8) * (.8 + 1.5 * abs(math.sin(a)) ** 2)
        w = .16
        pts = [(.4, -w), (L * .7, -w * .8), (L, .05), (L * .72, w * .7), (.4, w)]
        m.extrude(pts, .1, 0, 0, -.05 - (i % 2) * .05, OAK if i % 2 else GILT, bev=.03, rz=PI / 2 - a)
    face = m.sculpt([(0, 0, .05, .5, (1, 1.15, .5)), (0, -.05, .3, .13, (.8, 1.5, 1)), (-.25, -.15, .2, .2), (.25, -.15, .2, .2), (0, -.5, .15, .2, (1.2, .8, .8)),
                     (-.2, .1, .3, -.1), (.2, .1, .3, -.1), (0, -.32, .3, -.1, (1.6, .6, 1))], OAK, res=.06, decimate=.35)
    for s in (-1, 1):
        m.tube([(s * .06, .2, .3), (s * .22, .3, .3), (s * .4, .2, .2)], .05, DARK, seg=6)
        m.ball(.06, s * .2, .1, .24, 'dark', seg=8, rings=6)
        m.tube([(0, -.2, .36), (s * .2, -.22, .34), (s * .4, -.3, .26), (s * .5, -.2, .2)], lambda t: .07 * (1 - t * .7), DARK, seg=6)
    m.ball(.12, 0, -.33, .22, 'dark', s=(1.4, .7, .5))
    for i in range(5):
        x = (i - 2) * .13; m.tube([(x, -.5, .2), (x * 1.2, -.7, .2), (x * 1.3, -.85 + abs(i - 2) * .07, .12)], lambda t: .08 * (1 - t * .8), DARK, seg=6)


# ---------------------------------------------------------------- jagged stage crags
def crags():
    for k, (w, h) in enumerate(((3.0, 9.0), (2.4, 6.5), (3.4, 4.5))):
        random.seed(40 + k)
        m = Model(f'crag{k}', ao=2.0, sharp=35, aomin=.3)
        spires = [(0, 0, w * .7, h)] + [(rnd(-w, w) * .8, rnd(-.8, .8), w * rnd(.35, .55), h * rnd(.35, .75)) for _ in range(3)]
        for i, (x, z, r, hh) in enumerate(spires):
            lx, lz = rnd(-.25, .25) * hh * .5, rnd(-.1, .1) * hh * .3; seed = rnd(0, 50)
            def f(u, v, x=x, z=z, r=r, hh=hh, lx=lx, lz=lz, seed=seed):
                a = u * TAU; ca, sa = math.cos(a), math.sin(a)
                n1 = noise.fractal(V((ca * 1.1 + seed, v * 2.6, sa * 1.1)), 1, 2.1, 4)
                ridge = abs(math.sin(a * 2.5 + seed + v)) * .35
                q = v * 6 + n1 * .8 + ca * .4; shelf = .16 * (1 - (q % 1)) - .05
                rr = r * (1 - v ** 1.3) ** .7 * (1 + n1 * .7 + ridge + shelf) * (1 if v < .97 else .3) + .02
                return (x + sa * rr + lx * v * v, v * hh - .3, z + ca * rr * .7 + lz * v)
            p = m.grid(20, 22, f, M('rock', scale=1.2), out=(x, hh * .3, z))
            paint(p, lambda c, hh=hh: mixc('#3e3a40', '#7a6e6a', .3 + .5 * nz(c.x, c.y * 2, c.z, .7) + c.y / 12))
    random.seed(77)


# ---------------------------------------------------------------- footlight, lantern dome with a hood toward the house (+Z)
def footlight():
    m = Model('footlight', ao=.2)
    BR = M('brass', '#b08a48')
    m.lathe([(0, 0), (.17, 0), (.17, .03), (.13, .05), (0, .05)], mat=BR, seg=16)
    m.lathe([(.1, .05), (.12, .12), (.1, .22), (.05, .28), (0, .3)], mat=M('glow', '#ffb860'), seg=14)
    m.lathe([(.15, .04), (.17, .13), (.15, .25), (.08, .33), (0, .35)], mat=BR, seg=12, a0=-1.7, a1=1.7)
    m.lathe([(0, .34), (.07, .32), (.14, .25), (.16, .13), (.14, .04)], mat=M('brass', '#d8b060'), seg=12, a0=-1.7, a1=1.7)
    for a in (2.4, 3.14, 3.9): m.tube([(math.sin(a) * .11, .05, math.cos(a) * .11), (math.sin(a) * .135, .14, math.cos(a) * .135), (math.sin(a) * .1, .25, math.cos(a) * .1), (0, .32, 0)], .01, BR, seg=4)


# ---------------------------------------------------------------- the crown: tall slender points
def crown():
    m = Model('bigcrown', ground=False, ao=.08)
    G2 = M('gold', '#e8b050')
    m.lathe([(.125, 0), (.135, .005), (.138, .02), (.134, .03), (.14, .06), (.148, .07), (.142, .078), (.128, .075), (.12, .005), (.125, 0)], mat=GOLD, seg=28)
    m.torus(.137, .006, 0, .012, 0, G2, seg=28, tube=4); m.torus(.146, .006, 0, .07, 0, G2, seg=28, tube=4)
    n = 10
    for i in range(n):
        a = i / n * TAU; tall = .17 if i % 2 == 0 else .11
        with m.at(math.sin(a) * .142, .07, math.cos(a) * .142, ry=a):
            with m.at(rx=.18):
                m.extrude([(-.04, 0), (.04, 0), (.018, .04), (.008, tall * .7), (0, tall), (-.008, tall * .7), (-.018, .04)], .012, mat=GOLD, bev=.004)
                m.ball(.011, 0, tall * .55, 0, G2, seg=8, rings=6)
                for s in (-1, 1): m.tube([(s * .03, .005, 0), (s * .045, .03, 0), (s * .035, .05, 0)], .005, G2, seg=5, n=6)
            m.ball(.016, 0, -.03, .002, M('gloss', ['#b01028', '#1840b0', '#10804a'][i % 3]), s=(1, 1.2, .6), seg=10, rings=6)
            m.torus(.018, .004, 0, -.03, 0, G2, seg=12, tube=4, rx=PI / 2, s=(1, 1, 1.2))


def build():
    tower(); clam(); stump(); mask(); crags(); footlight(); crown()
