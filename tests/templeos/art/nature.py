"""Trees, shrubs, rocks and camp scenery."""
from kit import *

BARK = S('#5e4a3a', .95, d=3, v=.18)

def rv(rng, a=1): return Vector((rng.uniform(-a, a), rng.uniform(-a, a), rng.uniform(-a, a)))
def tintc(c, rng, k=.12):
    c = hexc(c); f = 1 + rng.uniform(-k, k); g = rng.uniform(-.05, .05)
    return tuple(min(1, max(0, x * f + (g if i == 0 else 0))) for i, x in enumerate(c))

def cluster(m, rng, c, R, n, size, col, layer, centre, flat=1.0):
    for _ in range(n):
        d = rv(rng).normalized(); p = Vector(c) + Vector((d.x, d.y * flat, d.z)) * R * rng.uniform(.3, 1)
        up = (d + rv(rng, .8) + Vector((0, .3, 0))).normalized(); rt = up.cross(rv(rng)).normalized()
        s = size * rng.uniform(.75, 1.25); sh = .55 + .45 * min(1, (p - Vector(centre)).length / (R * 2.2))
        card(m, p - up * s * .4, rt * s, up * s, tintc(col, rng), layer, centre, flip=rng.random() < .5, shade=sh)

def branch(m, rng, a, d, L, r, depth, tips, spread=.7, up=.25, surf=BARK, kids=3):
    a = Vector(a); d = Vector(d).normalized(); pts = [a]; p = a.copy()
    for i in range(3):
        d = (d + rv(rng, .25) + Vector((0, up * .4, 0))).normalized(); p = p + d * L / 3; pts.append(p.copy())
    m.add(tube(pts, [r, r * .8, r * .6, r * .4 if depth else r * .15], 7 if r > .1 else 5 if r > .04 else 3, cap=False), surf, sharp=80)
    if depth == 0: tips.append(p); tips.append(pts[2]); return
    for k in range(kids):
        t = 1 + (k % 3); o = pts[t]; ang = rng.uniform(0, 2 * PI)
        side = d.orthogonal().normalized(); side.rotate(Matrix.Rotation(ang, 3, d))
        branch(m, rng, o, d + side * spread * 1.3, L * rng.uniform(.55, .75), r * .55, depth - 1, tips, spread, up, surf, max(2, kids - 1))

def roots(m, r, bark, n=5):
    for i in range(n):
        a = i * 2 * PI / n + .4 * (i % 2); d = Vector((math.cos(a), 0, math.sin(a)))
        m.add(tube([d * r * .5 + Vector((0, r * 1.6, 0)), d * r * 1.3 + Vector((0, r * .4, 0)), d * r * 2.6 + Vector((0, -r * .3, 0))], [r * .45, r * .35, r * .1], 5, cap=False), bark, sharp=80)

def broadleaf(name='oak', seed=1, H=7, col='#7c8a48', n=7, size=1.7, spread=.7, flat=1.0, trunk=.35, layer=LEAF, depth=2, kids=4, bark=BARK, up=.25):
    rng = random.Random(seed); m = Model(name, ao=.6); tips = []
    top = Vector((rng.uniform(-.3, .3), H * trunk, 0))
    m.add(sweep([(0, -.3, 0), (.05, H * trunk * .5, 0), top], [H * .06, H * .04, H * .035], 9, 2, cap=False), bark, sharp=80)
    roots(m, H * .05, bark)
    for k in range(kids):
        a = k * 2 * PI / kids + rng.uniform(0, 1)
        branch(m, rng, top - Vector((0, .2, 0)), (math.cos(a) * spread, 1, math.sin(a) * spread), H * .36, H * .028, depth, tips, spread, up, bark)
    c = sum(tips, Vector()) / len(tips)
    for t in tips: cluster(m, rng, t, size * .7, n, size, col, layer, c - Vector((0, .8, 0)), flat)
    return m

def acacia():
    rng = random.Random(7); m = Model('acacia', ao=.6); tips = []; bk = S('#4e4036', .95, d=3, v=.2)
    m.add(sweep([(0, -.3, 0), (.2, 1.2, 0), (.1, 2.2, .1)], [.3, .22, .2], 8, 2, cap=False), bk, sharp=80); roots(m, .25, bk, 4)
    for k in range(4):
        a = k * 1.6 + .3; branch(m, rng, (.1, 2.1, .1), (math.cos(a), 1.1, math.sin(a)), 2.6, .15, 2, tips, .9, -.05, bk)
    for t in tips:
        cluster(m, rng, t + Vector((0, .2, 0)), 1.2, 6, 1.8, '#7a7c40', LEAF, (0, 2.5, 0), .35)
    return m

def pine(name='pine', seed=3, H=10, snow=False, col='#4a6444', lod=1.0):
    rng = random.Random(seed); m = Model(name, ao=.5)
    m.add(tube([(0, -.3, 0), (0, H * .5, 0), (0, H, 0)], [H * .03, H * .018, .02], 7, cap=False), BARK, sharp=80)
    levels = int(13 * lod) if lod < 1 else 13
    for i in range(levels):
        t = i / levels; y = H * (.18 + .8 * t); R = H * .27 * (1 - t) ** .9 + .3; k = max(4, int((9 - 4 * t) * lod))
        for q in range(k):
            a = q * 2 * PI / k + i * 1.3 + rng.uniform(-.2, .2); d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x))
            L = R * rng.uniform(.85, 1.15); up = d * L + Vector((0, -L * .28 + L * .3 * t, 0))
            c = tintc(col, rng, .15); w = max(.7, L * .75)
            tilt = (side + Vector((0, rng.uniform(-.5, .5), 0))).normalized()
            card(m, Vector((0, y, 0)), tilt * w, up, c, NEEDLE, (0, y - .5, 0), bend=-.15 * L * (1 if tilt.cross(up).y > 0 else -1), seg=2, shade=.8 + .2 * t)
            if snow: card(m, Vector((0, y + .12, 0)) + d * L * .1, tilt * w * .8, up * .8, '#f4f8ff', NEEDLE, (0, y - 2, 0), bend=-.12 * L * (1 if tilt.cross(up).y > 0 else -1), seg=2, shade=1.0)
    for q in range(3):
        a = q * PI / 3; card(m, (0, H * .9, 0), (math.cos(a) * .9, 0, math.sin(a) * .9), (0, H * .14, 0), col, NEEDLE, (0, H * .9, 0))
    return m

def palm():
    rng = random.Random(5); m = Model('palm', ao=.5); H = 8
    pts = [(.9 * (i / 8) ** 2, H * i / 8 - .2, 0) for i in range(9)]
    m.add(tube(pts, [.32 - .14 * i / 8 + (.03 if i % 2 else 0) for i in range(9)], 9, cap=False), S('#7a6650', .95, d=3, v=.2), sharp=80)
    top = Vector(pts[-1]); m.add(ball(.35, 8, 6), S('#5a4630', .9), p=top)
    for i in range(5): a = i * 1.26; m.add(ico(.13, 1), S('#6a4a24', .7, d=3), p=tuple(top + Vector((math.cos(a) * .32, -.3, math.sin(a) * .32))))
    for i in range(14):
        a = i * 2.4; el = .9 - i * .1; d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x)); L = rng.uniform(3.2, 4.2)
        # fronds droop: build manually as a bent strip
        V = []; c = tintc('#7a8a48' if i < 11 else '#8a7a40', rng)
        for k in range(6):
            t = k / 5; p = top + d * L * t * math.cos(el * .6) + Vector((0, L * (math.sin(el) * t - .75 * t * t), 0))
            for s_ in (0, 1):
                q = p + side * (s_ - .5) * 1.5 + Vector((0, -.1, 0)); V.append((tuple(q), tuple((d + Vector((0, 1.2, 0))).normalized()), s_, t))
        if not hasattr(m, 'cards'): m.cards = []
        m.cards.append((V, c, FROND, 0, 1.0))
    return m

def deadtree():
    rng = random.Random(11); m = Model('deadtree', ao=.5); tips = []; bk = S('#4a403a', .95, d=3, v=.2)
    m.add(sweep([(0, -.3, 0), (.1, 1.5, 0), (-.1, 3, .1)], [.3, .2, .16], 8, 2, cap=False), bk, sharp=80)
    for k in range(4):
        a = k * 1.7; branch(m, rng, (-.1, 2.6 + k * .15, .1), (math.cos(a) * .8, 1, math.sin(a) * .8), 2.4, .12, 2, tips, .8, .2, bk)
    for t in tips[::2]: cluster(m, rng, t, .3, 1, 1.6, '#4a403a', TWIG, (0, 3, 0))
    return m

def bush(name='bush', seed=2, col='#74864a', R=.9, n=26, layer=LEAF):
    rng = random.Random(seed); m = Model(name, ao=0)
    for k in range(4): m.add(rod((0, 0, 0), rv(rng, .4) + Vector((0, R * .8, 0)), .03, 3, .01), BARK)
    cluster(m, rng, (0, R * .7, 0), R * .75, n, R * 1.15, col, layer, (0, R * .3, 0), .8)
    return m

def tuft(name='tuft', col='#7a8a40', s=.7):
    rng = random.Random(4); m = Model(name, ao=0)
    for k in range(3):
        a = k * PI / 3; card(m, (0, -.03, 0), (math.cos(a) * s, 0, math.sin(a) * s), (rng.uniform(-.1, .1), s * .8, 0), tintc(col, rng), TUFT, (0, -1, 0))
    return m

def rock(name, seed, s=(1, .7, .85), col='#8a7c6c', n=900, sub=5):
    m = Model(name, sharp=60); rng = random.Random(seed); bm = ico(1, sub)
    cuts = [(rv(rng).normalized(), rng.uniform(.55, .85)) for _ in range(9)]
    for v in bm.verts:
        for d, k in cuts:
            e = v.co.dot(d) - k
            if e > 0: v.co -= d * e * .92
    displace(bm, .22, 1.3, seed, 4); displace(bm, .06, 5, seed + 1, 2, True)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts); xf(bm, M((0, s[1] * .45, 0)))
    bm = decimate(bm, n); base = S(col, .9, d=2, v=.15); m.add(bm, base)
    return m

def log():
    m = Model('log', sharp=60)
    m.add(displace(subdiv(tube([(-1.5, .22, 0), (0, .25, .05), (1.5, .2, 0)], [.25, .23, .2], 10)), .03, 4), BARK)
    m.add(rod((.3, .3, 0), (.8, .7, .3), .07, 6, .03), BARK)
    for x, r in ((-1.51, .22), (1.51, .18)): m.add(cyl(r, .02, 10), S('#b08a5a', .8), p=(x, .22 if x < 0 else .2, 0), r=(0, 0, PI / 2))
    return m

def cactus():
    m = Model('cactus', sharp=70); g = S('#4f6e3c', .7, d=5, v=.1)
    def ribbed(pts, r):
        b = sweep(pts, [r] * (len(pts) - 1) + [r * .5], 16, 4); b.verts.index_update()
        c = [sum((v.co for v in b.verts[i:i + 16]), Vector()) / 16 for i in range(0, len(b.verts) - 15, 16)]
        for i, v in enumerate(b.verts):
            if i % 2 and i // 16 < len(c): v.co = c[i // 16] + (v.co - c[i // 16]) * .86
        return b
    m.add(ribbed([(0, -.1, 0), (0, 1.5, 0), (0, 3, 0), (0, 3.3, 0)], .25), g)
    m.add(ribbed([(0, 1.2, 0), (.7, 1.3, 0), (.8, 2.2, 0), (.8, 2.4, 0)], .17), g); m.add(ribbed([(0, 1.6, 0), (-.6, 1.7, .1), (-.65, 2.5, .1), (-.65, 2.7, .1)], .16), g)
    return m

def flowers():
    rng = random.Random(9); m = Model('flowers', ao=0)
    for k in range(5):
        a = k * 1.3; o = rv(rng, .3); o.y = 0
        card(m, o, (math.cos(a) * .6, 0, math.sin(a) * .6), (0, .55, 0), '#ffffff', BLOSSOM, (0, -1, 0))
    return m

ALL = [broadleaf, lambda: broadleaf('oak2', 8, 9, '#8a8a44', spread=.9, size=2.0), lambda: broadleaf('olive', 4, 4.5, '#7d8a5c', 6, 1.2, 1.1, .8, .3, bark=S('#6a6054', .95, d=3, v=.2)),
       acacia, pine, lambda: pine('snowpine', 6, 9, True), lambda: pine('pinefar', 3, 10, lod=.5), palm, deadtree,
       bush, lambda: bush('scrub', 5, '#8a8450', .7, 16), lambda: bush('drybush', 6, '#7a6448', .8, 14, TWIG), lambda: bush('burnbush', 12, '#4e5a2c', 1.3, 40),
       tuft, lambda: tuft('drytuft', '#b09a60', .6), flowers,
       lambda: rock('rock1', 1), lambda: rock('rock2', 2, (1.4, .8, 1), '#9a8068'), lambda: rock('rock3', 3, (.8, 1.3, .8), '#7c7a76'), lambda: rock('pebble', 4, (1, .6, .8), '#857868', 80, 3),
       lambda: rock('boulder', 5, (2.2, 2.0, 1.8), '#9a7a5c', 2500), log, cactus]
