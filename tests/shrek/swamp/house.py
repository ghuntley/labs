"""Shrek's house: a broad shaggy mound under the hollow stump of a giant tree."""
from craft import *

PALE = lit('wood_rough', (1.9, 2.15, 2.7), var=.12, wear=.6, weather=.5, pom=1.3)
BARK = lit('bark', (1.5, 1.5, 1.6), var=.04, uv=.5, moss=.2, pom=1.2)
ROOT = lit('bark', (1.6, 1.55, 1.55), var=.05, uv=.8, moss=.15)
HEART = lit('wood_beam', (2.6, 2.4, 2.5), var=.08, uv=.7)
TURF = lit('moss', (1.1, 1.15, .7), var=0, uv=.7, sss=.3)
EARTH = lit('dirt', (1.25, 1.15, 1.05), var=0, uv=.8, pom=1.4)
DAUB = lit('plaster', (.62, .58, .55), var=0, uv=.8, weather=.8, pom=2)
ROCK = lit('rock', (1.05, 1.0, .95), var=.1, moss=.25)

FZ = 5.4          # facade plane
SX, SZ = .4, -.2  # stump axis


def ang(a): return math.atan2(math.sin(a), math.cos(a))
def bump(a, c, w): return math.exp(-(ang(a - c) / w) ** 2)


# ---------------------------------------------------------------- the mound
def opening(a):
    """1 over the open front."""
    a = ang(a)
    return smooth((a + .62) / .22) * smooth((1.12 - a) / .25)


def foot(a):
    """Footprint radius of the mound in direction a."""
    a = ang(a)
    r = 1 / math.hypot(math.sin(a) / 10.5, math.cos(a) / 8.2)
    r += 5.0 * bump(a, -1.15, .4) + 2.4 * bump(a, 1.6, .5) + 1.2 * bump(a, 3.0, .7)
    r += .8 * nz(math.cos(a) * 1.3, math.sin(a) * 1.3, 4.0)
    return r


def wallr(a):
    """Distance from the centre to the front wall."""
    a = ang(a)
    flat = FZ / max(.3, math.cos(a))
    return min(flat, 6.6 + 1.2 * smooth((a - .3) / .8)) if a > 0 else min(flat, 6.4)


def crown_h(x, z):
    """Height of the mound's body before the front is cut away."""
    def lobe(cx, cz, rx, rz, h, p=2.4):
        q = math.hypot((x - cx) / rx, (z - cz) / rz)
        return h * max(0, 1 - q ** p) ** .6
    h = lobe(0, -.8, 11.5, 9.6, 4.5)
    for L in ((7.6, -.5, 5.4, 5.6, 7.0), (5.0, 2.6, 4.2, 4.4, 5.3), (-1.6, 2.4, 4.6, 4.6, 4.9), (-10.0, 4.0, 6.0, 4.2, 2.4), (-6.6, 2.4, 4.4, 4.4, 3.4), (1, -6, 8, 5, 4.2), (11, -3.5, 4.5, 5, 3.8)):
        o = lobe(*L); k = .8
        d = max(k - abs(h - o), 0) / k; h = max(h, o) + d * d * k * .25
    return h


def mound(a, v):
    """v 0 at the outer foot (or the lip over the front) .. 1 at the crown."""
    w = opening(a)
    r_out = lerp(foot(a), wallr(a) + .75, w)
    lip = 3.0 * w + .3 * w * math.sin(a * 5 + 1)
    # over the front the section starts tucked under the lip and rolls out and up
    q = v
    rr = r_out * (1 - q) ** .92
    d = ring(a)
    x, z = d.x * rr, d.z * rr
    body = crown_h(x, z)
    # closed flank: ease into the ground
    closed = body * smooth(q / .16) - .35 * (1 - smooth(q / .1))
    # open front: a fat rolled brow
    roll = math.sin(min(1, q / .2) * PI / 2)
    top = max(body, lip + 1.0 * smooth(q / .3))
    opened = lerp(lip, top, roll ** .8)
    out = .7 * math.sin(min(1, q / .16) * PI) * w
    y = lerp(closed, opened, w)
    rr2 = rr + out - .25 * w * (1 - smooth(q / .05))
    x, z = d.x * rr2, d.z * rr2
    lump = .45 * fbm(x * .28, z * .28, 3.0, 1, 3) + .12 * nz(x * 1.1, z * 1.1, 8)
    y += lump * smooth(q / .12 + .3 * w)
    return V((x, y, z))


def steps_path(t):
    """Stepping stones climbing the left flank."""
    a = lerp(-.72, -.55, t) - .22 * math.sin(t * PI)
    v = lerp(.06, .5, t)
    return a, v


def build_mound(s):
    f0 = len(s.p.f)
    def col(p, n, u, v):
        k = .62 + .3 * clamp(n.y) + .15 * nz(p.x * .4, p.z * .4, 2)
        return (k * 1.0, k, k * .8)
    skin(s, TURF, lambda u, v: mound((u - .5) * TAU, v), 120, 26, col)
    S = Surface(s, f0)
    # underside of the brow
    A0, A1 = -.7, 1.2
    def under(u, v):
        a = lerp(A0, A1, u); p = mound(a, 0); d = ring(a)
        back = d * (wallr(a) - .3); back.y = p.y - .15
        q = p.lerp(back, v); q.y -= .18 * math.sin(PI * v); return q
    skin(s, EARTH, under, 40, 4, lambda p, n, u, v: .7 - .3 * v, flip=True)
    return S


def shag_mound(s, S, avoid):
    """Long grass combed down over the whole mound."""
    warm, cool = (1.0, 1.0, .8), (.8, .95, .78)
    def tint(p):
        k = clamp(.5 + nz(p.x * .25, p.z * .25, 5) * 1.2)
        return mulc(mixc(cool, warm, k), rnd(.85, 1.0))
    path = [mound(*steps_path(i / 14)) for i in range(15)]
    def clear(p, k=1.0):
        if math.hypot(p.x - SX, p.z - SZ) < 2.8: return False
        if any((p - q).length < .8 for q in path): return False
        return not any((p - q).length < r * k for q, r in avoid)
    n = 0; tries = 0
    while n < 1500 and tries < 12000:
        tries += 1
        a = rnd(-PI, PI); v = .03 + .8 * rnd() ** 1.2
        front = abs(a) < 2.0
        if not front and R.random() < .65: continue
        p = mound(a, v)
        if p.y < 0 or not clear(p): continue
        e = .01; du = mound(a + e, v) - p; dv = mound(a, min(1, v + e)) - p
        nr = du.cross(dv).normalized()
        if nr.y < -.2: nr = -nr
        L = rnd(1.0, 1.6) * (1 if front else 1.3)
        swirl = ring(a + .5 * nz(p.x * .2, p.z * .2, 1))
        shag(s, p, nr, L, L * .5, tint(p), droop=rnd(.4, .8), rise=rnd(.5, .8), out=swirl)
        n += 1
    # the heavy fringe over the brow
    for row, (v, L, dr) in enumerate(((.015, 1.2, 1.0), (.05, 1.4, .9), (.09, 1.4, .75), (.14, 1.3, .6))):
        a = -.62 + row * .017
        while a < 1.12:
            p = mound(a, v); w = opening(a)
            if w > .25 and clear(p, .8):
                d = ring(a); l = L * rnd(.75, 1.25) * (.5 + .5 * w)
                if abs(p.x) < 1.4: l *= .72
                side = d.cross(UP); o = .5 - row * .04
                pts = [p - d * .15 - UP * .05, p + d * o * .6 * l + UP * .16, p + d * o * l - UP * .2 * l * dr, p + d * (o + .08) * l - UP * .7 * l * dr]
                ribbon(s, pts, l * .5, (side + UP * jit(.3)).normalized(), LOCKS[R.randrange(2)], tint(p), SHAG, (0, .7), (.45, 1), (d + UP * .8).normalized(), flip=R.random() < .5)
            a += .05
    # long single blades breaking the outline
    for _ in range(120):
        a = rnd(-1.8, 1.8); v = rnd(.02, .5); p = mound(a, v)
        if p.y > .2 and clear(p): blades(s, p - UP * .1, 5, rnd(1.0, 1.6), .03, '#3a5418', '#a8b450', lean=1.1, seg=4, spread=.3)
    for _ in range(60):
        a = rnd(-PI, PI); p = mound(a, rnd(.2, .6))
        if clear(p): tussock(s, p - UP * .1, rnd(.8, 1.3), 2, tint(p), lean=.5)
    # skirt where the mound meets the ground
    a = 1.1
    while a < TAU - .6:
        p = mound(a, .07)
        if clear(p): shag(s, p, (ring(a) + UP).normalized(), rnd(1.0, 1.5), .65, tint(p), droop=.5, out=ring(a))
        a += .045


# ---------------------------------------------------------------- the great stump
def stump_r(a, y):
    t = clamp((y - 4) / 10)
    r = 2.15 + 2.3 * (1 - t) ** 4.5 + .5 * (1 - t) ** 1.3
    ca, sa = math.cos(a), math.sin(a)
    butt = math.sin(a * 5 + .6 + y * .12) ; butt = math.copysign(abs(butt) ** .8, butt)
    r *= 1 + (.06 + .2 * (1 - t) ** 2) * butt
    r *= 1 + .1 * fbm(ca * 1.6, y * .3, sa * 1.6, 1, 3) + .025 * math.sin(a * 19 + y * .4 + 2 * nz(ca, sa, y * .3))
    return r


def stump_c(y):
    t = clamp((y - 4) / 10)
    return V((SX + .3 * math.sin(t * 2.8) - .1, y, SZ - .3 * t))


def rim(a):
    """Broken top of the stump: tall on the left, torn down toward the right."""
    a = ang(a)
    h = 13.0 + 1.0 * math.cos(a + 1.9) + .6 * nz(math.cos(a) * 2.2, math.sin(a) * 2.2, 7)
    h += .45 * abs(math.sin(a * 7 + 1)) ** 3 + .9 * bump(a, -.9, .12) + .7 * bump(a, 2.4, .15)
    h -= 1.6 * bump(a, .75, .22)
    return h


def stump_p(a, y, k=1.0):
    return stump_c(y) + ring(a) * stump_r(a, y) * k


def build_stump(s):
    def outer(u, v):
        a = (u - .5) * TAU; top = rim(a)
        y = lerp(3.0, top, v ** 1.15)
        return stump_p(a, y, 1 - .04 * smooth((v - .9) / .1))
    def col(p, n, u, v):
        k = .72 + .28 * smooth((p.y - 4) / 4)
        g = smooth((nz(p.x * .5, p.y * .18, p.z * .5) + .05) * 2.5) * .6
        return mulc(mixc((1, .97, .95), (.62, .78, .45), g), k)
    skin(s, BARK, outer, 84, 30, col)
    # torn heartwood inside
    def inner(u, v):
        a = (u - .5) * TAU; top = rim(a)
        if v < .2:
            k = lerp(1.0, .78, v / .2); return stump_p(a, top - .1 * v / .2 - .05, k * .95)
        w = (v - .2) / .8
        return stump_p(a, lerp(top - .15, 9.5, w), .74 - .1 * w + .05 * nz(a * 4, w * 3))
    skin(s, HEART, inner, 84, 8, lambda p, n, u, v: 1 - .75 * smooth(v * 1.3))
    s.cyl(BLACK, SX, 9.6, SZ, 1.8, .1, n=16, b=0)
    # splinters standing off the rim
    for a, L, w in ((-1.9, 1.3, .6), (-1.2, .9, .5), (2.6, 1.2, .6), (.2, .7, .4)):
        y = rim(a) - .8; b = stump_p(a, y, .88); d = ring(a)
        gnarl(s, HEART, [b, b + UP * L * .6 + d * .05, b + UP * (L + .8) - d * .12], w * .6, .03, n=6, depth=.25, flutes=3, flat=.5, up=d)
    # sheets of peeled bark and bare scars on the face
    for a, y0, y1, w in ((-.7, 10.4, 13.6, .36), (.6, 9.4, 11.8, .3), (-.35, 7.0, 9.2, .2), (1.3, 8, 11, .3), (-1.6, 7.5, 11, .3)):
        def scar(u, v, a=a, y0=y0, y1=y1, w=w):
            ww = w * math.sin(PI * clamp(v * .96 + .02)) ** .6 * (1 + .4 * nz(v * 5, a * 3))
            return stump_p(a + (u - .5) * 2 * ww + .05 * math.sin(v * 6), lerp(y0, y1, v), 1.035)
        skin(s, HEART, scar, 4, 10, lambda p, n, u, v: .75 + .25 * math.sin(u * PI))
    # snapped branch stubs
    for a, y, L, r in ((1.3, 10.0, .9, .45), (2.7, 8.6, 1.4, .5)):
        b = stump_p(a, y, .8); d = (ring(a) + UP * .7).normalized()
        gnarl(s, BARK, [b, b + d * L * .6, b + d * (L + .4) + UP * .2], r * 1.3, r * .7, n=10, jag=1.2, flare=.3)
    # a beard of moss down the front
    for i in range(30):
        a = rnd(-.4, .5) if i < 18 else rnd(-PI, PI)
        y = rnd(8.5, rim(a) - .4)
        if abs(a + .7) < .25 and y > 10.5: continue
        p = stump_p(a, y, 1.06); L = rnd(1.8, 3.8)
        q = stump_p(a, y - L, 1.12)
        beard(s, p, L, rnd(1.2, 2.0), (.75, .85, .6), yaw=a + jit(.4), n=1, lean=V((q.x - p.x, 0, q.z - p.z)))
    for i in range(6):
        a = rnd(-.2, .3); y = rnd(10, 12.5); p = stump_p(a, y, 1.12); L = rnd(3.5, 5)
        q = stump_p(a, y - L, 1.15)
        beard(s, p, L, 2.0, (.7, .8, .55), yaw=a + .5, n=2, lean=V((q.x - p.x, 0, q.z - p.z)))
    with s.only('empty', no=True): s.fx('chimney', SX, 13, SZ, 1.0)


# ---------------------------------------------------------------- roots
def stilt(s, top, foot_, r, bow=.5, **k):
    """A root that arches out and plants itself like a leg."""
    a, b = V(top), V(foot_); d = b - a; o = V((d.x, 0, d.z))
    side = o.cross(UP).normalized() * jit(.25) if o.length > .01 else V()
    pts = [a, a + o * .5 + V((0, d.y * .15 + bow * .3, 0)) + side * .6, a + o * .85 + V((0, d.y * .55, 0)) + side, b + o * .12 + V((0, -.4, 0))]
    return gnarl(s, ROOT, pts, r, r * .45, n=9, depth=.14, flutes=3, twist=1.0, knots=.14, col=mossy(amt=.4), step=.25, **k)


def build_roots(s, S):
    avoid = []
    tint = mossy(amt=.6)
    def on(x, z, lift=.2): return V((x, S.y(x, z) + lift, z))
    def keep(P, r):
        for i, p in enumerate(P[::2]): avoid.append((p, r * (1 - .5 * i * 2 / len(P))))
    K = dict(depth=.2, flutes=5, twist=1.0, knots=.18, col=tint, step=.4)
    # the great root right of the door
    main = [stump_p(.45, 8.4, .8), stump_p(.5, 6.4, 1.02), on(1.8, 3.5, .35), on(2.3, 4.9, .4), V((2.6, 4.0, 6.5)), V((2.85, 2.8, 7.0)), V((2.8, 1.5, 7.15)), V((3.0, -.5, 7.4))]
    P = gnarl(s, ROOT, main, 1.0, .26, n=18, pw=.75, **K); keep(P, .8)
    stilt(s, (2.8, 1.8, 7.1), (1.95, 0, 7.6), .27, .4); stilt(s, (2.85, 2.2, 7.05), (3.9, 0, 7.5), .28, .6); stilt(s, (2.9, 1.1, 7.25), (3.1, 0, 8.2), .18, .3)
    stilt(s, (2.3, 1.3, 7.4), (2.3, 0, 8.2), .12, .3); stilt(s, (3.6, 1.5, 7.4), (4.3, 0, 7.0), .12, .3)
    s.post(2.9, 0, 7.25, .55, 3, nocam=True); s.post(2.0, 0, 7.6, .25, 1.5, nocam=True); s.post(3.8, 0, 7.5, .25, 1.5, nocam=True)
    # the second root further right
    a = 1.0; d = ring(a)
    e = mound(a, .06)
    sec = [stump_p(1.05, 8.0, .8), stump_p(1.05, 6.4, 1.02), on(4.6, 1.8, .1), on(5.8, 3.4, .2), e + UP * .2 + d * .5, e + d * 1.0 - UP * 1.4, V((e.x, 1.4, e.z)) + d * 1.1, V((e.x, -.5, e.z)) + d * 1.5]
    P = gnarl(s, ROOT, sec, .75, .24, n=14, pw=.7, **K); keep(P[len(P) // 3:], .6)
    k1 = sec[6]; sd = d.cross(UP); g0 = V((k1.x, 0, k1.z))
    stilt(s, k1 + UP * .9, g0 + sd * 1.1 + d * .4, .25, .3); stilt(s, k1 + UP * .5, g0 - sd * .9 + d * .6, .2, .3); stilt(s, k1 + UP * .1, g0 + d * 1.2 - sd * .2, .16, .2)
    stilt(s, k1 + sd * .6 + UP * .4, g0 + sd * 1.0 + d * 1.1, .11, .2)
    s.post(k1.x + d.x * .3, 0, k1.z + d.z * .3, .8, 3, nocam=True)
    # a slimmer root framing the left of the door
    left = [stump_p(-.75, 7.4, .75), stump_p(-.8, 6.0, 1.0), on(-2.4, 3.0, .15), on(-3.1, 4.4, .15), on(-3.4, 5.4, .1), V((-3.5, 2.6, 6.1)), V((-3.35, 1.2, 6.0)), V((-3.8, -.4, 6.4))]
    P = gnarl(s, ROOT, left, .6, .18, n=12, **K); keep(P, .5)
    stilt(s, (-3.4, 1.5, 6.05), (-2.7, 0, 6.7), .15, .3)
    # roots running off over the flanks and back
    for a in (1.8, 2.4, 3.0, 3.6, 4.2, 4.7):
        pts = [stump_p(a, 7.8, .75), stump_p(a, 6.2, 1.0)]
        for i in range(1, 7):
            v = lerp(.6, .02, i / 6); aa = a + .14 * math.sin(i * 1.4 + a)
            pts.append(mound(aa, v) + UP * (.1 - .05 * i))
        pts.append(pts[-1] + ring(a) * 1.2 - UP * .6)
        P = gnarl(s, ROOT, pts, .65, .15, n=10, depth=.16, col=tint, step=.6); keep(P, .5)
    # fine rootlets dangling from the brow
    for _ in range(18):
        a = rnd(-.5, 1.0); p = mound(a, 0) - ring(a) * .3
        if abs(p.x) < 1.5: continue
        L = rnd(.5, 1.4)
        s.limb(ROOT, [p, p + V((jit(.1), -L * .5, .1)), p + V((jit(.2), -L, jit(.1)))], .035, .008, n=4, k=3)
    return avoid


# ---------------------------------------------------------------- the front
def brace(s, pts, r=.045, z=.1):
    gnarl(s, ROOT, [(x, y, z) for x, y in pts], r, r * .8, n=6, depth=.08, flutes=3, step=.12, knots=.1)


def front_door(s, w=2.1, h=2.75):
    """Plank door bound with wavy branches. Hinged on the left."""
    r = w / 2
    top = lambda x: h - .55 * ((x + r) / w) ** 1.6 - .25 * max(0, -x / r) ** 2
    n = 7; x = -r
    ws = [rnd(.8, 1.2) for _ in range(n)]; k = w / sum(ws)
    for i in range(n):
        bw = ws[i] * k; cx = x + bw / 2
        hewn(s, PALE, cx, .02, jit(.01), bw - .012, h, .1, 1.2, top=lambda u, cx=cx, bw=bw: top(cx + u * bw / 2) - rnd(0, .04), seg=5)
        x += bw
    for y in (.55, 1.25, 1.95):
        brace(s, [(-r + .05 + i * (w - .1) / 6, y + .07 * math.sin(i * 1.7 + y * 3)) for i in range(7)], .05, .09)
    brace(s, [(-r + .3, .1), (-r + .36, .9), (-r + .28, 1.7), (-r + .34, 2.5)], .05, .1)
    brace(s, [(r - .35, .15), (r - .3, 1.0), (r - .38, 2.1)], .045, .1)
    for y in (.55, 1.95): lash(s, (-r + .32, y, .1), (0, 1, 0), .05, 3, .018)
    s.torus(IRON, r - .3, 1.15, .16, .09, .018, n=12, k=5, rx=PI / 2)
    s.box(IRON, r - .3, 1.22, .07, .1, .12, .05, b=.01)
    for y in (.6, 2.0): s.box(PALE.k(.7), 0, y, -.08, w * .9, .16, .05)


def build_front(s):
    # earthen wall following the cut
    def wall(u, v):
        a = lerp(-.75, 1.25, u); d = ring(a); top = max(.2, mound(a, 0).y + .1)
        rr = wallr(a) - .12 - .1 * v + .08 * nz(a * 6, v * 3)
        return V((d.x * rr, lerp(-.3, top, v), d.z * rr))
    skin(s, DAUB, wall, 60, 8, lambda p, n, u, v: (.85 - .4 * v) * (.9 + .2 * nz(p.x, p.y, 1)), keep=lambda p: not (abs(p.x) < 1.0 and p.y < 2.5))
    # boarded front around the door
    z = FZ - .02
    hewnwall(s, PALE, -3.3, 2.5, -.1, 3.4, z, w=.34, t=.1, holes=[(-1.1, 1.1, 0, 2.9)], seg=5, col=lambda v, u: .7 + .3 * smooth(v * 3))
    # fill over the door
    for i in range(6):
        x = -.9 + i * .36; hewn(s, PALE, x, 2.75 - .5 * ((x + 1.05) / 2.1) ** 1.6 - .2 * max(0, -x) ** 2, z - .02, .35, 1.2, .08, seg=2)
    # dark passage behind the door, warm at its end
    s.box(BLACK, 0, -.1, z - 2.2, 3.2, 3.6, .1, b=0)
    for sg in (-1, 1): s.box(PALE.k(.35), sg * 1.25, -.1, z - 1.1, .1, 3.4, 2.2, b=0)
    s.box(PALE.k(.3), 0, 3.0, z - 1.1, 2.6, .1, 2.2, b=0)
    s.box(glow('#c86a20', .9), .3, 0, z - 2.1, 1.6, 2.4, .05, b=0)
    # posts and the slanting branch lintel
    gnarl(s, ROOT, [(-1.2, -.3, z + .12), (-1.25, 1.4, z + .14), (-1.18, 3.2, z + .1)], .15, .12, n=9, depth=.1)
    gnarl(s, ROOT, [(1.2, -.3, z + .12), (1.24, 1.2, z + .14), (1.2, 2.6, z + .12)], .14, .12, n=9, depth=.1)
    gnarl(s, ROOT, [(-1.9, 2.75, z + .2), (-1.2, 2.95, z + .24), (0, 2.85, z + .24), (1.2, 2.35, z + .24), (1.9, 2.0, z + .2)], .13, .09, n=9, depth=.1)
    gnarl(s, ROOT, [(-1.2, 2.9, z + .2), (-1.7, 3.3, z + .2)], .08, .04, n=6)
    lash(s, (-1.2, 2.9, z + .18), (1, .2, 0), .14, 4, .025); lash(s, (1.2, 2.35, z + .18), (1, -.4, 0), .13, 4, .025)
    gnarl(s, ROOT, [(-3.2, 1.0, z + .1), (-2.3, 1.1, z + .12), (-1.3, 1.05, z + .12)], .06, .05, n=6)
    gnarl(s, ROOT, [(2.55, -.3, z + .05), (2.5, 1.6, z + .08), (2.6, 3.3, z)], .16, .13, n=9)
    with s.prop('door', 0, 0, z + .02, size=(2.1, 2.75, .2), pivot=(-1.05, 0, 0), hinge=-1.75):
        front_door(s)
    # boardwalk threshold
    for i in range(9):
        x = -1.5 + i * .38
        with s.at(x, .03 + jit(.01), z + .75 + jit(.08), jit(.04)):
            s.box(PALE, 0, -.06, 0, .35, .1, 1.5 + jit(.2), b=.02)
    # arched niche window in the earth wall
    a = .72; d = ring(a); c = d * (wallr(a) - .12)
    with s.at(c.x, 0, c.z, a):
        niche = arch_pts(.95, .75, 10, .15)
        # a swelling of daub that the niche is sunk into
        s.blob(DAUB, 0, 1.5, -.75, 1.5, (1.1, 1.3, .55), sub=3, rough=.08, cols=lambda q: .85 - .3 * clamp(q.y))
        s.extrude(BLACK, niche, .1, y=1.05, z=.1, b=0)
        with s.part('only_night-camp__win'):
            s.extrude(glow('#ff9a38', 2.4), niche, .1, y=1.05, z=.13, b=0)
            s.light(0, 1.7, 1.3, '#ff9a40', 12, 10, flicker=.5)
        with s.part('not_night-camp__win'):
            s.extrude(glow('#c87828', .35), niche, .1, y=1.05, z=.13, b=0)
        rim_ = [(-.58, 1.0, .2)] + [(x * 1.22, 1.05 + y + .08 * (y > .7), .22) for x, y in [arch_at(.475, .75, 1 - i / 12, .15) for i in range(13)]] + [(.58, 1.0, .2)]
        gnarl(s, DAUB, rim_, .17, .17, n=8, depth=.1, knots=.2, step=.15)
        spar(s, PALE, (-.8, .98, .3), (.8, 1.0, .3), .16, .5)
        s.box(PALE.k(.4), 0, 1.05, .2, .06, 1.2, .05, b=0); s.box(PALE.k(.4), 0, 1.6, .2, .95, .06, .05, b=0)
    # little round window left, half hidden
    with s.at(-2.35, 1.9, z + .06):
        s.cyl(BLACK, 0, 0, -.02, .3, .06, n=14, rx=PI / 2, b=0)
        with s.part('only_night-camp__win'): s.cyl(glow('#ff9a38', 2.4), 0, 0, 0, .3, .06, n=14, rx=PI / 2, b=0)
        s.torus(ROOT, 0, 0, .06, .33, .07, n=16, k=6, rx=PI / 2, wob=.15)
        s.box(ROOT, 0, -.3, .07, .05, .6, .04, b=0)


def build_steps(s, S):
    # a worn track with flat stones up the left flank
    P = [mound(*steps_path(i / 16)) for i in range(17)]
    def track(u, v):
        i = v * 16; k = min(15, int(i)); p = P[k].lerp(P[k + 1], i - k); T = (P[k + 1] - P[k]); sd = T.cross(UP).normalized()
        q = p + sd * (u - .5) * 1.1; q.y = S.y(q.x, q.z, p.y) + .08 - .14 * abs(u - .5) * 2; return q
    skin(s, lit('path', (1.1, 1.05, 1.0), var=0), track, 6, 32)
    for i in range(11):
        p = mound(*steps_path(.04 + i / 11 * .92))
        flag(s, ROCK, p.x + jit(.08), S.y(p.x, p.z) + .14, p.z, rnd(.38, .46), .35, sc=1.2)


def house(s):
    S = build_mound(s)
    build_stump(s)
    build_front(s)
    avoid = build_roots(s, S)
    build_steps(s, S)
    shag_mound(s, S, avoid)
    # collars of grass and ferns round the stump's foot
    for i in range(44):
        a = i / 44 * TAU; p = stump_p(a, 5.0, 1.12); p.y = S.y(p.x, p.z, 5) - .05
        shag(s, p, (ring(a) * .5 + UP).normalized(), rnd(1.2, 1.7), .7, (.95, 1, .8), droop=.6, rise=.8, out=ring(a))
    for a, v in ((-.3, .3), (.2, .45), (1.3, .3), (-1.3, .35), (.7, .5), (-.9, .6)):
        p = mound(a, v); fern(s, p - UP * .1, rnd(1.0, 1.4), 7)
    for i in range(7):
        a = pick((-1, 1)) * rnd(.5, 1.6); p = mound(a, .06)
        if abs(a) > 1.1 or a < -.7: grow(s, 'mushrooms', (p.x * 1.04, 0, p.z * 1.04), rnd(1.5, 2.4))
    # colliders
    s.post(0, 0, -1.2, 6.4, 6)
    s.post(-5.5, 0, 0, 4.6, 4); s.post(5.8, 0, -.5, 4.8, 5); s.post(-10.5, 0, 3.2, 3.0, 2.5, nocam=True); s.post(-8, 0, 2.6, 3.2, 3, nocam=True)
    s.solid(-.3, 0, FZ - .7, 6.5, 4, 1.4)
