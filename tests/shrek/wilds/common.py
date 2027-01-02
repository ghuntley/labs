"""Shared pieces for the wilds sets: crags, gothic ruins, treasure, sycamores and flowers."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'swamp'))
from arch import *
from props import campfire, blossom, stump_seat, woodpile
from lands import seg_d, scatter

BASALT = M('basalt', uv=.5)
CLIFF = M('cliff', uv=.5)
KEEP = M('stone_castle', '#8a8ca0', uv=.7)
KEEP2 = M('stone_block', '#7c7e90', uv=.7)
SLATE = M('roof_slate', '#5a5a70', uv=.6)
FLAG = M('flagstone', '#8a8ea0', uv=.6)
STEEL = M('steel', '#a8a8b0')
HOT = glow('#ff5a14', 3)


def crag(s, m, x, y, z, r, h, n=9, k=7, lean=(0, 0), jag=.35, top=.08, sd=None, sm=False):
    """A jagged rock spire standing on (x, y, z)."""
    sd = rnd(0, 50) if sd is None else sd
    rings, cols = [], []
    ph = rnd(0, TAU)
    for j in range(k + 1):
        t = j / k; base = r * lerp(1.0, top, t ** .85) * (1 + .25 * (1 - t) ** 4)
        cx, cz = x + lean[0] * t * t, z + lean[1] * t * t
        ring = []
        for i in range(n):
            a = ph + TAU * i / n
            q = base * (1 + jag * nz(math.cos(a) * 1.7 + sd, t * 2.5, math.sin(a) * 1.7) * 1.6 + jag * .5 * math.sin(a * 3 + sd))
            ring.append((cx + math.sin(a) * q, y + h * t + (jit(h * .03) if 0 < j < k else 0), cz + math.cos(a) * q))
        rings.append(ring); cols.append(lerp(.7, 1.05, t))
    s.loft(m, rings, cap=True, sm=sm, cols=cols)


def mesa(s, m, x, y, z, r, depth, n=18, k=6, jag=.2, top=None, waist=.7):
    """A rock pillar with a flat top at y, reaching down `depth`."""
    sd = rnd(0, 50); rings = []
    for j in range(k + 1):
        t = j / k; base = r * (waist + (1 - waist) * t ** 2 + .5 * (1 - t) ** 3)
        ring = []
        for i in range(n):
            a = TAU * i / n
            q = base * (1 + jag * (1 - t * .6) * nz(math.cos(a) * 1.5 + sd, t * 3, math.sin(a) * 1.5) * 1.8)
            ring.append((x + math.sin(a) * q, y - depth * (1 - t), z + math.cos(a) * q))
        rings.append(ring)
    s.loft(m, rings, cap=False, sm=False)
    c = (x, y, z); ring = rings[-1]
    s.mesh(top or m, [c] + ring, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)])


def gothic_tower(s, x, y, z, r, h, rh=None, m=KEEP, roof=SLATE, n=12, lit=None, broken=False, detail=True):
    """Slender dark tower with buttress fins, a machicolated crown and a needle spire."""
    rh = rh or r * 4.5
    s.lathe(m, [(r * 1.25, -2), (r * 1.05, h * .12), (r * .92, h * .85), (r * 1.18, h * .93), (r * 1.2, h)], x, y, z, n=n)
    if broken:
        s.lathe(m, [(r * 1.2, h), (r * .9, h), (r * .9, h - r)], x, y, z, n=n)
        for i in range(n):
            a = TAU * i / n; hh = r * rnd(.2, 1.6) * (.5 + .5 * math.sin(a + x))
            s.box(m, x + math.sin(a) * r * 1.05, y + h - .2, z + math.cos(a) * r * 1.05, TAU * r / n, hh, r * .3, yaw=a, b=0, top=(.6, 1))
    else:
        s.lathe(m, [(r * 1.2, h), (r * 1.2, h + r * .3), (r * .8, h + r * .3)], x, y, z, n=n)
        spire(s, roof, x, y + h + r * .2, z, r * .95, rh, n=n, flare=.12, finial=IRON)
        if detail:
            for i in range(4):
                a = TAU * i / 4 + .4; px, pz = x + math.sin(a) * r * 1.1, z + math.cos(a) * r * 1.1
                s.cyl(m, px, y + h - r * .3, pz, r * .22, r * .9, n=6, b=0); s.cyl(roof, px, y + h + r * .6, pz, r * .26, r * 1.4, 0, n=6)
    if detail:
        for i in range(6):
            a = TAU * i / 6
            s.box(m, x + math.sin(a) * r * 1.05, y - 2, z + math.cos(a) * r * 1.05, r * .22, h * .55, r * .7, yaw=a, b=0, top=(.8, .2), skew=(0, -r * .25))
        for i in range(n):
            a = TAU * (i + .5) / n; s.box(m, x + math.sin(a) * r, y + h * .85, z + math.cos(a) * r, r * .18, h * .08, r * .3, yaw=a, b=0)
        for i in range(3):
            a = i * 2.1 + x * .3; yy = h * (.45 + .13 * i)
            with s.at(x + math.sin(a) * r * .95, y + yy, z + math.cos(a) * r * .95, a):
                s.extrude(lit or BLACK, arch_pts(r * .3, r * .7, 6, 1), .4, b=0)


def buttress(s, m, a, b, w=.8, rise=3):
    """Flying buttress from a low pier top a to a high wall point b."""
    a, b = V(a), V(b); mid = a.lerp(b, .5) + V((0, rise, 0))
    c = curve([a, mid, b], 5)
    s.tube(m, c, w * .5, 4, sm=False, twist=0)
    s.beam(m, a + V((0, w, 0)), b + V((0, w * .6, 0)), w * .8, w * .6, bev=0)


def pinnacle(s, m, x, y, z, r, h):
    s.box(m, x, y, z, r * 2, h * .4, r * 2, b=0); s.cyl(m, x, y + h * .4, z, r * 1.3, h * .6, 0, n=4, yaw=PI / 4, sm=False)


def ruin_wall(s, m, x0, x1, h, d=1.2, z=0, y=0, step=2.0, var=.4, sd=0):
    """A broken-topped wall along X."""
    n = max(2, int((x1 - x0) / step)); w = (x1 - x0) / n
    pts = [(x0, y), (x1, y)]
    for i in range(n, -1, -1):
        x = x0 + i * w; hh = h * (1 - var * (.5 + .5 * nz(x * .08 + sd, sd)) * 1.6) + jit(h * .05)
        pts.append((x, y + max(h * .2, hh)))
        if 0 < i < n and R.random() < .5: pts.append((x - w * .4, y + max(h * .2, hh - rnd(.5, 2))))
    s.extrude(m, pts, d, z=z, b=0)


def cracks(s, x, y, z, r, n=5, w=.06, m=HOT):
    """Glowing fissures across a floor."""
    for i in range(n):
        a = TAU * i / n + jit(.5); p = V((x, y, z)); d = r / 6
        for j in range(6):
            a += jit(.6); q = p + V((math.sin(a) * d, 0, math.cos(a) * d))
            side = V((math.cos(a), 0, -math.sin(a))); w0, w1 = w * (1 - j / 6), w * (1 - (j + 1) / 6)
            s.mesh(m, [p - side * w0, p + side * w0, q + side * w1, q - side * w1], [(0, 1, 2, 3), (3, 2, 1, 0)])
            p = q


def flags(s, m, x0, x1, z0, z1, y=0, size=1.6, cover=.25, skip=None):
    """Lifted, chipped flagstones scattered over a floor."""
    x = x0
    while x < x1:
        z = z0 + rnd(0, size)
        while z < z1:
            if R.random() < cover and not (skip and skip(x, z)):
                s.box(m, x, y - .05, z, size * .95, .09, size * .95, b=.03, rx=jit(.03), rz=jit(.03))
            z += size
        x += size


def skeleton(s, k=1.0):
    """The bleached skeleton of some great beast, lying along Z."""
    B = M('bone', '#c8c0b0')
    with s.at(s=k):
        sp = [(0, .5, -4), (.3, 1.4, -1.5), (.2, 1.6, 1), (0, .8, 3)]
        c = curve(sp, 5); s.tube(B, c, [.08] + [.2] * (len(c) - 2) + [.15], 6)
        for i, p in enumerate(c[3:-3]):
            s.ball(B, p.x, p.y, p.z, .26, (1, 1, .6), n=6, rings=3)
            if i % 2 == 0 and i < 9:
                L = 1.6 * math.sin(PI * (i + 1) / 11) + .4
                for sg in (-1, 1):
                    if R.random() < .15: continue
                    s.limb(B, [p, p + V((sg * L * .8, .1, 0)), p + V((sg * L, -L * .6, .2)), p + V((sg * L * .7, -p.y + .05, .4))], .09, .04, n=5, k=3)
        with s.at(0, .6, 3.6, .4):
            s.blob(B, 0, .2, 0, .7, (1, .8, 1.1), sub=2, rough=.1); s.blob(B, 0, .05, 1.0, .5, (.8, .6, 1.9), sub=2, rough=.08)
            s.blob(B, 0, -.45, .9, .4, (.8, .3, 2.0), sub=2, rough=.08, rx=.15)
            for sg in (-1, 1):
                s.ball(BLACK, sg * .45, .3, .5, .2, n=8)
                s.limb(B, [(sg * .4, .5, -.3), (sg * 1.0, 1.0, -.9), (sg * 1.1, 1.8, -1.0)], .18, .02, n=6)
                for i in range(4): s.rod(B, (sg * .25, -.1, .7 + i * .25), (sg * .25, -.4, .7 + i * .25), .06, .0, n=4)


def helmet(s, k=1.0, m=STEEL):
    with s.at(s=k):
        s.lathe(m, [(.2, 0), (.24, .12), (.25, .3), (.2, .45), (.08, .54), (0, .56)], n=14, sharp=70)
        s.lathe(m, [(.2, 0), (0, 0)][::-1], n=10)
        s.box(BLACK, 0, .3, .22, .3, .06, .06, b=0)
        for i in range(5): s.box(BLACK, (i - 2) * .05, .1, .235 - abs(i - 2) * .012, .018, .14, .03, b=0)
        s.box(m, 0, .05, .25, .03, .25, .04, b=0); s.box(m, 0, .5, 0, .04, .1, .4, b=.01)


def sword(s, L=1.1):
    """Along +Y from the grip."""
    s.rod(M('leather'), (0, -.12, 0), (0, .1, 0), .025, n=6); s.ball(BRASS, 0, -.14, 0, .04, n=6)
    s.box(BRASS, 0, .1, 0, .3, .04, .05, b=.01)
    s.extrude(STEEL, [(-.04, 0), (.04, 0), (.03, L * .85), (0, L)], .015, y=.14, b=0)


def shield(s, c='#8a1c20', r=.4):
    with s.at(rx=PI / 2):
        s.lathe(paint(c), [(0, -.03), (r, -.03), (r, .02), (r * .6, .06), (0, .08)], n=14)
        s.torus(IRON, 0, 0, 0, r, .03, n=14, k=4); s.ball(IRON, 0, .08, 0, r * .2, n=8, half=True)


def fallen_knight(s, helm=True):
    """Empty armour of an earlier rescuer."""
    with s.at(0, .18, 0, rx=-PI / 2 + .1):
        s.lathe(STEEL, [(.18, .85), (.2, 1.0), (.26, 1.25), (.27, 1.45), (.14, 1.58), (0, 1.6)], n=10, s=(1, 1, .7))
        s.lathe(M('chainmail'), [(.24, .65), (.19, .95)], n=10, s=(1, 1, .7))
        s.box(M('cloth', pick(['#7a1c20', '#2a3a7a', '#2a5a3a'])), 0, .7, .15, .3, .7, .03, b=0)
        if helm:
            with s.at(0, 1.6, 0): helmet(s, .7)
        for sg in (-1, 1):
            s.ball(STEEL, sg * .3, 1.48, 0, .14, (1, .8, 1), n=8, rings=4)
            e = (sg * .5, 1.2, jit(.1)); s.rod(STEEL, (sg * .32, 1.42, 0), e, .07, .06, n=6); s.rod(STEEL, e, (sg * rnd(.5, .75), rnd(.9, 1.3), .05), .06, .05, n=6)
            kn = (sg * .18, .5, .05); s.rod(STEEL, (sg * .12, .9, 0), kn, .09, .07, n=6); s.rod(STEEL, kn, (sg * rnd(.2, .35), .05, 0), .07, .06, n=6)
            s.ball(STEEL, *kn, .08, n=6, rings=3)


def knight_debris(s, r=2.0, n=3):
    for i in range(n):
        a, d = rnd(0, TAU), rnd(0, r)
        with s.at(math.sin(a) * d, 0, math.cos(a) * d, rnd(0, TAU)):
            k = i % 3
            if k == 0: fallen_knight(s)
            elif k == 1:
                with s.at(0, .06, 0, rx=-PI / 2 + .15): shield(s, pick(['#7a1c20', '#2a3a7a', '#6a5a20']))
                with s.at(.6, .03, 0, .7, rx=PI / 2): sword(s)
            else:
                with s.at(0, .15, 0, rz=1.3): helmet(s, .7)
                bones(s, 4, .5)


def treasure(s, r=5.0, h=2.0, n=120):
    """A dragon-sized heap of coins and loot."""
    G = tex('coins', dir='wilds', n=1, r=1, metal=.8, kind='metal', pom=.03, glow=.05)
    def at_(q): q = clamp(q); return h * (1 - q * q * (3 - 2 * q)) * .6 + h * .4 * (1 - q) ** 1.5
    sd = rnd(0, 9)
    def P(u, v):
        a = u * TAU; q = 1.08 * (1 - v); rr = r * q * (1 + .12 * math.sin(a * 3 + sd) + .06 * math.sin(a * 7 + sd * 2))
        return (math.sin(a) * rr, at_(q) - .08 + .08 * h * nz(math.cos(a) * 2 + sd, q * 3, math.sin(a) * 2) * (1 - q * .8), math.cos(a) * rr)
    # planar UVs so the coins keep their size
    nu, nv = 28, 8; vs = [V(P(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]; fs, uvs = [], []
    for j in range(nv):
        for i in range(nu):
            f = (j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i); fs.append(f); uvs.append([(vs[k].x * .7, vs[k].z * .7) for k in f])
    s.mesh(G, vs, fs, uvs, True, [.6 + .4 * (k // (nu + 1)) / nv for k in range(len(vs))])
    for i in range(n):
        a, q = rnd(0, TAU), rnd(.15, 1.2); x, z, y = math.sin(a) * r * q, math.cos(a) * r * q, at_(q)
        k = R.random()
        if k < .72:
            if q > .95: s.cyl(GOLD, x, .01, z, .08, .015, n=6, b=0, rx=jit(.2), rz=jit(.2))
        elif k < .8:
            with s.at(x, y - .05, z, rx=jit(.6), rz=jit(.6)): s.lathe(GOLD, [(0, 0), (.12, 0), (.03, .08), (.03, .25), (.15, .35), (.17, .5), (.14, .5), (0, .38)], n=8)
        elif k < .88: s.blob(gloss(pick(['#d01030', '#1050d0', '#10b050', '#a020c0'])), x, y + .05, z, .12, sub=1, rough=.1, sm=False)
        elif k < .94:
            with s.at(x, y, z, rx=jit(.5)):
                s.lathe(GOLD, [(.25, 0), (.27, .15), (.25, .15)], n=10)
                for j in range(6): s.cyl(GOLD, math.sin(j) * .26, .14, math.cos(j) * .26, .05, .12, 0, n=4)
        else:
            with s.at(x, y, z, rnd(0, 6), rx=jit(.4)): shield(s, pick(['#8a1c20', '#c09030', '#2a3a7a']), .5)


def big_chain(s, pts, link=.6, m=IRON, sag=0.0):
    """Heavy chain through points."""
    c = sagline(pts[0], pts[1], sag, 12) if len(pts) == 2 else curve(pts, 6)
    L = sum((b - a).length for a, b in zip(c, c[1:])); n = max(2, int(L / (link * .75)))
    acc = [0.0]
    for a, b in zip(c, c[1:]): acc.append(acc[-1] + (b - a).length)
    j = 0
    for i in range(n):
        d = (i + .5) * L / n
        while j < len(c) - 2 and acc[j + 1] < d: j += 1
        t = (d - acc[j]) / max(1e-6, acc[j + 1] - acc[j]); p = c[j].lerp(c[j + 1], t)
        with s.at(m=s._along(p, c[j + 1] - c[j])):
            s.torus(m, 0, 0, 0, link * .3, link * .1, n=8, k=4, rx=PI / 2, yaw=(i % 2) * PI / 2, s=(1, 1, 1.6))


def great_chandelier(s, r=3.0, drop=0.0):
    s.torus(IRON, 0, 0, 0, r, .16, n=32, k=6); s.torus(IRON, 0, .5, 0, r * .98, .08, n=32, k=4); s.torus(IRON, 0, 1.4, 0, r * .5, .1, n=20, k=5)
    for i in range(12):
        a = TAU * i / 12; x, z = math.sin(a) * r, math.cos(a) * r
        s.rod(IRON, (x, 0, z), (x, .5, z), .05, n=4, cap=False)
        s.cyl(IRON, x, .5, z, .2, .1, .25, n=8, b=0)
        with s.at(x, .6, z): candle(s, .5, .1)
        s.ball(glow('#ffb347', 5), x, 1.25, z, .1, (1, 1.8, 1), n=6, rings=3)
        s.rod(IRON, (x, 0, z), (x, -.6, z), .08, 0, n=4)
        if i % 3 == 0:
            s.rod(IRON, (x, .4, z), (0, r * 1.1, 0), .06, n=4, cap=False); s.rod(IRON, (x, 0, z), (x * .5, 1.4, z * .5), .06, n=4, cap=False)
    s.lathe(IRON, [(0, -1.4), (.3, -.8), (.15, 0), (.2, 1.5), (.1, r * 1.1), (0, r * 1.2)], n=8)
    if drop: big_chain(s, [(0, r * 1.1, 0), (0, r * 1.1 + drop, 0)], .5)


def sycamore(s, x, y, z, h=16, r=1.0, m=None, lean=(0, 0), arms=3, leaf=None, solid=True, spread=None, detail=1):
    """Pale, smooth, twisting plane tree of the old forest."""
    m = m or M('bark_birch', '#d8d4c4', uv=.45, var=.06)
    spread = spread or h * .3; b = V((x, y, z)); sd = rnd(0, 9)
    w = V((math.sin(sd), 0, math.cos(sd))) * r * 1.4
    fork = b + V((lean[0], h * .4, lean[1]))
    pts = [b - V((0, 1, 0)), b + V((lean[0] * .3, h * .13, lean[1] * .3)) + w, b + V((lean[0] * .7, h * .27, lean[1] * .7)) - w * .7, fork]
    trunk(s, m, pts, r, r * .75, n=12 if detail else 8, k=4 if detail else 3, roots=5 if detail else 3, rootlen=r * 2.2, flare=.7, wob=.08, sd=sd)
    for i in range(arms):
        a = sd + TAU * i / arms + jit(.4); d = V((math.sin(a), 0, math.cos(a))); L = spread * rnd(.7, 1.15)
        mid = fork + d * L * .55 + V((0, h * .18, 0)); end = fork + d * L + V((0, h * rnd(.4, .55), 0))
        s.limb(m, [fork - V((0, r, 0)), mid, end], r * .62, r * .15, n=8 if detail else 6, k=4 if detail else 2, wob=.08)
        if detail:
            e2 = mid + V((d.z, .9, -d.x)) * L * .5
            s.limb(m, [mid, mid.lerp(e2, .5) + V((0, -.3, 0)), e2], r * .28, r * .08, n=6, k=2)
            crown(s, e2, spread * .5, m=leaf, n=14, core=False)
        crown(s, end + V((0, 1, 0)), spread * rnd(.6, .8), m=leaf, n=22 if detail else 14)
    if solid: s.post(x, y - 1, z, r * 1.15, 7)


def flower(s, x, y, z, h=.5, c='#3a6ae0', r=.09, thorns=None, n=5):
    G = paint('#3f6a2a'); top = V((x + jit(.06), y + h, z + jit(.06)))
    s.rod(G, (x, y - .05, z), top, .012 + r * .05, n=3, cap=False)
    vs, fs = [], []
    for i in range(n):
        a = TAU * i / n; d = V((math.cos(a), .35, math.sin(a))); w = V((-math.sin(a), 0, math.cos(a))) * r * .4
        k = len(vs); vs += [top, top + d * r * .6 + w, top + d * r * 1.2, top + d * r * .6 - w]; fs.append((k, k + 1, k + 2, k + 3))
    s.mesh(M('leaf', c, two=1, var=.1), vs, fs, [[(0, 0)] * 4] * n, True, None, [(0, 1, 0)] * len(vs))
    s.ball(paint('#f0c020'), top.x, top.y + r * .15, top.z, r * .28, n=5, rings=2)
    if thorns:
        for i in range(6):
            p = V((x, y, z)).lerp(top, .2 + i * .12); a = i * 2.4
            s.rod(gloss(thorns), p, p + V((math.cos(a) * r * .9, r * .3, math.sin(a) * r * .9)), r * .18, 0, n=4)


def shrub(s, x, y, z, r=1.0, leaf=None, bloom=None, n=14):
    crown(s, (x, y + r * .45, z), r, n=int(8 + r * 6), m=leaf, sq=.7, size=r * .6)
    if bloom:
        for i in range(n):
            a = rnd(0, TAU); e = rnd(.1, 1.3); p = V((x + math.sin(a) * math.cos(e) * r, y + r * .45 + math.sin(e) * r * .75, z + math.cos(a) * math.cos(e) * r))
            s.blob(paint(bloom, var=.15), p.x, p.y, p.z, r * .13, sub=1, rough=.4)


def fern(s, x, y, z, r=.9, n=7, c='#4f7a2c'):
    m = M('leaf', c, two=1, var=.15); vs, fs, cl = [], [], []
    for i in range(n):
        a = TAU * i / n + jit(.3); d = V((math.sin(a), 0, math.cos(a))); w = V((d.z, 0, -d.x)); L = r * rnd(.7, 1.1); b = V((x, y, z))
        k0 = len(vs)
        for j in range(5):
            t = j / 4; p = b + d * L * t + V((0, L * (.9 * t - .6 * t * t) * 1.1, 0)); ww = L * .16 * math.sin(PI * min(.98, t * .9 + .08))
            vs += [p - w * ww, p + w * ww]; cl += [.5 + t * .5] * 2
            if j: k = k0 + j * 2; fs.append((k - 2, k - 1, k + 1, k))
    s.mesh(m, vs, fs, [[(0, 0)] * 4] * len(fs), True, cl, [(0, 1, 0)] * len(vs))
