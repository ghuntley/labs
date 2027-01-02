"""Large pieces of the finale theatre, imported by stage.py: Rapunzel's tower, the stump house, carved masks for the
stage front, crags and footlights. The clamshell, door, machinery and crown are in hero_stage.py."""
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


# ---------------------------------------------------------------- the stump house
# Door at z=2.3, 2.0 wide and 2.7 high, facing +Z.
def door_half(y, W=1.0, H=2.75):
    if y > H: return 0
    sp = 1.5
    if y < sp: return W
    t = (y - sp) / (H - sp); return W * (1 - t ** 1.7) ** .8


def stump():
    """A towering flared trunk. Its bark is one surface ('bark') that the view dresses in a high-resolution scan;
    vertex colours around mid grey carry the broad variation."""
    random.seed(21)
    m = Model('swamphouse', ao=1.6, sharp=80, aomin=.35)
    WOOD = M('bark', flags=8)
    lobes = [(a + rnd(-.12, .12), rnd(.8, 1.25)) for a in (.8, 1.6, 2.45, 3.2, 3.95, 4.75, 5.5)]
    H = 7.0

    def flute(a, y):
        tw = a + y * .09 + nz(0, y * .4, 0) * .2
        return math.sin(tw * 11) * .55 + math.sin(tw * 19 + 1.3) * .3 + nz(math.cos(a) * 2.5, y * .35, math.sin(a) * 2.5) * .9

    def rad(a, y):
        # broad skirt sweeping up into a leaning shaft
        base = 1.35 + 1.2 * math.exp(-max(0, y) / 2.8) + .35 * max(0, 1 - y / 1.5) ** 2
        if y > 5.6: base += (y - 5.6) ** 2 * .3
        f = 0
        for la, k in lobes: f += k * math.exp(-((wrapa(a - la - y * .06)) / (.26 + .1 * max(0, 1 - y / 3))) ** 2)
        r = base + f * 1.7 * max(0, 1 - y / 4.2) ** 1.7
        r += flute(a, y) * .13 * (1.25 - min(y, 7) / 10)
        d = abs(wrapa(a)); k = 1 - smooth((d - .45) / .55)
        if k > 0 and y < 4.2:
            flat = 2.42 / max(.5, math.cos(a)) + flute(a, y) * .03
            kk = k * (1 - smooth((y - 3.0) / 1.2))
            r = lerp(r, min(flat, 3.4), kk)
        return r

    def lean(y): return (-.16 * y * y / 6, -.1 * y * y / 6)
    def skin(u, v):
        a = u * TAU; y = (v ** 1.25) * H; r = rad(a, y); lx, lz = lean(y)
        return (math.sin(a) * r + lx, y - .05, math.cos(a) * r + lz)
    def hole(u, v):
        a = wrapa(u * TAU); y = (v ** 1.25) * H
        return abs(a) < 1.2 and abs(math.sin(a) * rad(a, y)) < door_half(y) + .05 and door_half(y) > 0

    grey = lambda k, w=0.: (min(1, .5 * k * (1 + w)), min(1, .5 * k), min(1, .5 * k * (1 - w)))
    def bark(c):
        lx, lz = lean(c.y); a = math.atan2(c.x - lx, c.z - lz); f = flute(a, c.y)
        k = .92 + f * .2 + .22 * nz(c.x, c.y * .4, c.z, .7) - .25 * smooth((c.y - 4.5) / 2)
        k *= .62 + .38 * smooth(c.y / 1.4)
        return grey(k, .08 * nz(c.z, c.y * .5, c.x, .5))

    body = m.grid(144, 44, skin, WOOD, skip=hole, out=(0, 2.5, 0), uv=lambda c: (math.atan2(c.x, c.z) * 2.2 + c.y * .25, c.y * .8)); body.span = TAU * 2.2
    paint(body, bark)

    def limb(pts, r, seg=12, n=20, flat=1., k=1.):
        p = m.tube(pts, r, WOOD, seg=seg, n=n, flat=flat); p.grain = .9
        deform(p, lambda c: c + V((nz(c.x, c.y, c.z, 2.2), nz(c.y, c.z, c.x, 2.2), nz(c.z, c.x, c.y, 2.2))) * .05)
        paint(p, lambda c: grey(k * (.95 + .3 * nz(c.x, c.y, c.z, 1.3)) * (.62 + .38 * smooth(c.y / 1.4)), .05))
        return p

    # rolled lip around the doorway and the reveal behind it
    edge = [(1.0, -.05)] + [(door_half(y), y) for y in [i / 16 * 2.74 for i in range(1, 17)]]
    edge = edge + [(-x, y) for x, y in edge[-2::-1]]
    limb([(x * 1.08, y * 1.03 + .02, 2.42) for x, y in edge], lambda t: .22 + .06 * math.sin(t * 23) + .12 * abs(t - .5) * 2, seg=10, n=60, k=1.1)
    m.loft([[(x * 1.02, y, 2.45) for x, y in edge], [(x * 1.1, y * 1.03, 1.7) for x, y in edge], [(x * 1.4, y * 1.05, .9) for x, y in edge]], M('wood', '#4a3024'), closed=False, cap=False, out=(0, 1.2, 1.5, -1))
    m.lathe([(1.1, 3.3), (1.6, 2.2), (1.75, -.05)], mat=M('wood', '#3a261c'), seg=18, a0=.95, a1=TAU - .95)
    m.lathe([(1.3, 3.2), (0, 3.2)], mat='dark', seg=14)

    P = lambda a, r, y: (math.sin(a) * r + lean(y)[0], y, math.cos(a) * r + lean(y)[1])
    taper = lambda r0, r1=.08: (lambda t: lerp(r0, r1, t ** .8) * (1 + .07 * math.sin(t * 19)))
    # arching roots that leave gaps of sky beneath them
    for a, reach, top in ((1.3, 4.4, 3.0), (-1.35, 4.3, 2.7), (2.15, 4.0, 2.3), (-2.25, 3.9, 2.6), (3.05, 3.6, 2.0)):
        limb([P(a, 1.2, top + 1.4), P(a + .05, 2.5, top + .2), P(a + .1, reach * .86, top * .62), P(a + .12, reach, .4), P(a + .2, reach + .8, -.2)], taper(.8, .16), 14, 24, .8)
        limb([P(a + .1, reach * .86, top * .6), P(a + .35, reach, .6), P(a + .45, reach + .4, -.2)], taper(.32, .1), 8, 12)
    for a, k in lobes:
        limb([P(a, 2.2, 1.5), P(a + .1, 3.3, .55), P(a - .05, 4.1 + k * .3, .12), P(a + .15, 4.7 + k * .4, -.15)], taper(.5 * k, .1), 10, 16)
    # knots
    for a, y, s in ((.95, 3.3, .34), (-.95, 2.2, .28), (2.0, 4.0, .3)):
        r = rad(a, y)
        with m.at(*P(a, r, y), ry=a):
            t = m.torus(s, s * .42, 0, 0, 0, WOOD, seg=16, tube=8, rx=PI / 2, s=(1, 1, 1.3)); paint(t, lambda c: grey(1.05))
            m.ball(s * .8, 0, 0, -.05, 'dark', s=(1, 1.3, .4))
    # boughs that carry the willow mantles, low over the shoulders and high at the crown
    for i, (a, y, L) in enumerate(((1.5, 3.6, 4.6), (-1.5, 3.8, 4.4), (2.6, 4.4, 3.6), (-2.6, 4.6, 3.6), (.6, 5.6, 3.4), (2.2, 5.8, 3.6), (3.8, 5.6, 3.4), (5.2, 5.9, 3.2))):
        limb([P(a, .6, y - .6), P(a, L * .45, y + .5), P(a + .15, L * .8, y + .7), P(a + .25, L, y + .2)], taper(.6 if y < 5 else .5, .1), 10, 16, k=.85)
    m.lathe([(1.9, H - .3), (0, H + .2)], lean(H)[0], 0, lean(H)[1], mat=M('wood', '#3a261c'), seg=12)
    random.seed(77)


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


def build():
    tower(); stump(); mask(); crags(); footlight()
