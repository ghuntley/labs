"""Trees, plants and rocks."""
from common import *

def nat(name, variants=None, **kw): return model(name, 'nature', variants, **kw)

def rdir(M, up=0.):
    a = M.rnd(0, TAU); y = M.rnd(-1, 1); r = math.sqrt(1 - y * y); return V((math.cos(a) * r, y + up, math.sin(a) * r)).normalized()

def limb(M, pts, r0, r1, m='bark', n=8, res=6, wind=0.):
    P = M.tube(pts, lambda t: lerp(r0, r1, t ** .8), m, n=n, res=res, caps=r1 > .03)
    if wind: P.wind = [wind * min(1, p.y / 8) for p in P.v]
    return P

def trunk(M, h, r, m='bark', lean=(0, 0), flare=1.7, roots=5, wobble=.15, n=10, top=.55):
    ph = M.rnd(0, 9)
    pts = [V((lean[0] * t * t + math.sin(t * 4 + ph) * wobble * t, h * t - .3 * (1 - t), lean[1] * t * t + math.cos(t * 3 + ph) * wobble * t)) for t in (0, .25, .5, .75, 1)]
    path = spline(pts, 8)
    # flared, buttressed base
    def fn(u, v):
        i = v * 8; k = min(7, int(i)); c = path[k].lerp(path[k + 1], i - k); a = u * TAU
        rr = r * lerp(1, top, v) * (1 + (flare - 1) * max(0, 1 - v * 4.5) ** 2)
        rr *= 1 + .28 * max(0, 1 - v * 3.5) * math.cos(a * roots + ph) + .05 * math.sin(a * 3 + v * 9 + ph)
        return c + V((math.sin(a) * rr, 0, math.cos(a) * rr))
    M.grid(fn, n + 4, 8, m, uvk=(round(TAU * r / 1.6 + .5) * 1.6 or 1.6, h))
    return path

def clump(M, c, R, cell, col, n=26, size=None, sq=(1, .8, 1), centre=None, core=True, wind=1., inner=.55, cr=None):
    """A rounded mass of leaf cards around a darker core."""
    # own random stream, so the far version keeps the same layout as the near one
    outer = M.r; M.r = random.Random(outer.random())
    try: _clump(M, c, R, cell, col, n, size, sq, centre, core, wind, inner, cr)
    finally: M.r = outer

def _clump(M, c, R, cell, col, n, size, sq, centre, core, wind, inner, cr):
    c = V(c); size = size or R * 1.15; base, _, fl = col.partition(':'); fl = ':' + fl if fl else ''
    if M.lod: n = max(7, int(n * .45)); size *= 1.3
    cc = V(centre) if centre is not None else c
    if core:
        P = M.blob(R * (.5 if M.hi else .62), c.x, c.y, c.z, f'leaves:{mixc(base, "#1a2a10", .25)}{":t" if ":t" in fl else ""}:n:u0.7', sq=sq, amp=.3, sub=1, noao=True)
        P.ao = [.3] * len(P.v); P.wind = [wind * .4] * len(P.v)
    hue = M.rnd(-1, 1); cbase = mixc(base, '#a8b040' if hue > 0 else '#1e4a30', abs(hue) * .18)
    for i in range(n):
        y = 1 - 2 * (i + .5) / n; a = i * 2.39996 + M.rnd(0, .5); rr = math.sqrt(max(0, 1 - y * y)); d = V((math.cos(a) * rr, y, math.sin(a) * rr))
        k = M.rnd(.62, 1.0); p = c + V((d.x * sq[0], d.y * sq[1], d.z * sq[2])) * R * k
        depth = (1 - min(1, (p - cc).length / cr)) if cr else 0
        ao = max(0, min(.75, inner * (1 - k) * 1.6 + max(0, -d.y) * .3 + depth * .9))
        tint = mixc(cbase, '#d0d070', M.rnd(0, .08) + max(0, d.y) * .1)
        M.leafcard(p, (d + rdir(M) * (.75 if M.hi else .55)).normalized(), size * M.rnd(.75, 1.25), f'leaf:{cell}:{tint}{fl}', centre=c.lerp(cc, .55), ao=ao, wind=wind * M.rnd(.7, 1.2))

def broadleaf(M, H, W, col, cell='oak', bark='bark', tr=.4, split=.36, limbs=5, cr=None, droop=0., dens=16, sq=(1, .8, 1), sub=3):
    """Trunk forking into limbs, each carrying a few leaf masses."""
    cr = cr or W * .2; lean = (M.rnd(-.5, .5), M.rnd(-.5, .5))
    path = trunk(M, H * split + .6, tr, bark, lean, wobble=.25)
    top = path[-1]; ch = H * (1 - split); C = V((top.x * .6, H * split + ch * .52, top.z * .6)); ry = ch / 2 - cr * .75; rx = W / 2 - cr * .85
    spots = []
    crown_r = max(rx, ry) + cr
    def mass(p, r): spots.append(p); clump(M, p, r, cell, col, dens, sq=sq, centre=C - V((0, ry * .3, 0)), cr=crown_r)
    lead = C + V((M.rnd(-.3, .3), ry, M.rnd(-.3, .3)))
    limb(M, [path[-3], top, top.lerp(lead, .5) + V((.2, 0, 0)), lead], tr * .62, tr * .12, bark)
    mass(lead, cr * 1.05)
    a0 = M.rnd(0, 6)
    for i in range(limbs):
        a = a0 + i / limbs * TAU + M.rnd(-.3, .3); h = M.rnd(-.55, .45); k = math.sqrt(1 - h * h * .7)
        d = V((math.cos(a), 0, math.sin(a))); e = C + V((d.x * rx * k, h * ry, d.z * rx * k)) * M.rnd(.85, 1.05)
        st = path[5 + (i * 2) % 4] if i % 2 else path[-2]
        mid = st.lerp(e, .45) + V((0, .25 * ch * .3 + droop, 0)) - d * .1
        limb(M, [st - V((0, .3, 0)), mid, e], tr * .45, tr * .1, bark, n=7, res=6)
        mass(e, cr * M.rnd(.95, 1.15))
        for j in range(sub - 1):
            b = a + (j - (sub - 2) / 2 + .5 * (1 if j % 2 else -1)) * .75; hh = max(-.8, min(.85, h + (.55 if j % 2 == 0 else -.35) + M.rnd(-.15, .15)))
            kk = math.sqrt(1 - hh * hh * .7) * M.rnd(.8, 1.05)
            f = C + V((math.cos(b) * rx * kk, hh * ry, math.sin(b) * rx * kk))
            s0 = mid.lerp(e, .3 + j * .3)
            if M.hi: limb(M, [s0, s0.lerp(f, .5) + V((0, .2, 0)), f], tr * .2, .03, bark, n=5, res=3)
            mass(f, cr * M.rnd(.75, .95))
    return spots, C


@nat('oak', ['a', 'b', 'c'], tree=1)
def oak(M, v):
    if v == 'a': broadleaf(M, 9, 7, '#4c7a24:t', tr=.42, limbs=5, cr=1.45)
    elif v == 'b': broadleaf(M, 8.4, 7.6, '#587f26:t', tr=.5, split=.3, limbs=6, cr=1.5, sq=(1.15, .75, 1.15))
    else: broadleaf(M, 9.6, 6, '#3f6e2a:t', tr=.38, split=.36, limbs=5, cr=1.35, sq=(1, .95, 1))

@nat('birch', ['a', 'b'], tree=1)
def birch(M, v):
    stems = [(0, 0, 8)] if v == 'a' else [(-.15, 0, 8), (.2, .1, 6.5)]
    for k, (x, z, H) in enumerate(stems):
        lean = V((x * 5 + M.rnd(-.3, .3), 0, z * 5 + M.rnd(-.3, .3)))
        pts = [V((x, -.2, z)), V((x, H * .3, z)) + lean * .3, V((x, H * .6, z)) + lean * .8, V((x, H * .9, z)) + lean]
        path = spline(pts, 8); limb(M, pts, .17 if k == 0 else .13, .03, 'bark_birch', n=8, res=8)
        C = path[6]
        N = 13 if v == 'a' else 8
        for i in range(N):
            u = i / N; f = 3.2 + u * 4.3; j = int(f); st = path[j].lerp(path[j + 1], f - j); a = i * 2.4 + k
            d = (1.35 - u * .8) * M.rnd(.8, 1.1); e = st + V((math.cos(a) * d, .8, math.sin(a) * d))
            if M.hi or i % 2: limb(M, [st, st.lerp(e, .5) + V((0, .2, 0)), e], .045, .012, 'bark_birch:#8a8078', n=4, res=3)
            clump(M, e, .8 - u * .2, 'birch', '#6e922c:t', 13, size=1.15, sq=(1, 1.15, 1), centre=C, core=False, wind=1.4, cr=2.2)
        clump(M, path[8], .7, 'birch', '#78982e:t', 12, size=1.1, centre=C, core=False, wind=1.4)

@nat('apple_tree', ['a', 'b'], tree=1)
def apple_tree(M, v):
    spots, C = broadleaf(M, 5, 4.4, '#5a8a2a:t', cell='bush', tr=.22, split=.3, limbs=5, cr=.95, dens=14, sub=2)
    for i in range(34 if M.hi else 10):
        s = spots[i % len(spots)]; d = rdir(M, -.3); d.y = min(d.y, .4); p = s + V((d.x, d.y * .8, d.z)).normalized() * 1.12
        M.ball(.1 if M.hi else .13, p.x, p.y, p.z, 'flesh:' + ('#c8201a' if v == 'a' else M.pick(['#d8a020', '#c8b030', '#d86a20'])) + ':w0.8', n=7 if M.hi else 5, noao=True)

def bough(M, base, d, L, w, m, droop=.3, segs=3, fold=.25, centre=None, ao=.2, roll=0.):
    """A folded, drooping spray of needles or a frond."""
    d = V(d).normalized(); side = d.cross(V((0, 1, 0))); side = side.normalized() if side.length > .01 else V((1, 0, 0)); up = side.cross(d)
    if roll: side, up = side * math.cos(roll) + up * math.sin(roll), up * math.cos(roll) - side * math.sin(roll)
    segs = segs if M.hi else max(1, segs - 1)
    def fn(u, v):
        x = (u - .5) * 2; return V(base) + d * L * v + side * x * w * .5 * (1 - v * .3) - up * abs(x) * w * fold * .5 + V((0, -droop * L * v * v, 0))
    c = V(centre) if centre is not None else V(base) - d
    M.grid(fn, 2 if M.hi else 1, segs, m, nrm=lambda u, v: ((fn(u, v) - c) * V((1, .3, 1)) + V((0, .8, 0))).normalized(), wind=lambda u, v: .2 + v, ao=lambda u, v: ao * (1 - v) + .1, noao=True)

@nat('pine', ['a', 'b', 'c'], tree=1)
def pine(M, v):
    H, R, col = {'a': (11, 2.1, '#2f5a34'), 'b': (10, 2.4, '#3a6236'), 'c': (11.5, 1.7, '#2c5040')}[v]
    limb(M, [(0, -.3, 0), (0, H * .5, 0), (.05, H * .9, 0)], .34, .03, 'bark:#6a4a38', n=8, res=4)
    tiers = 13 if M.hi else 10; y0 = H * (.14 if v != 'c' else .2)
    P = M.lathe([(0, y0 + .2), (R * .45, y0 + .3), (R * .22, H * .55), (0, H * .9)], m=f'leaves:{mixc(col, "#102018", .2)}:n', n=7, noao=True); P.ao = [.35] * len(P.v)
    for i in range(tiers):
        t = i / tiers; y = lerp(y0, H * .9, t); L = R * (1 - t) ** .9 + .4; n = max(5, int(lerp(11, 6, t) * (1 if M.hi else .7)))
        for k in range(n):
            a = k / n * TAU + i * 1.3 + M.rnd(-.25, .25); d = V((math.cos(a), .05 + t * .45 + M.rnd(-.1, .1), math.sin(a)))
            m = f'leaf:pine:{mixc(col, "#6a8a40", M.rnd(0, .3))}:t:f'; l = L * 1.15 * M.rnd(.85, 1.1); b = (0, y + .3 + M.rnd(-.15, .15), 0)
            bough(M, b, d, l, l * (1.05 if M.hi else 1.3) + .35, m, droop=.42, centre=(0, y - 1, 0), ao=.45, fold=.45, roll=M.rnd(-.5, .5) if M.hi else (.7 if k % 2 else -.7), segs=3 if M.hi else 2)
    for k in range(8):
        a = k * 2.4; u = k / 8; bough(M, (0, H * (.88 + u * .07), 0), (math.cos(a), 1.2 + u * 2, math.sin(a)), .9 - u * .3, .7, f'leaf:pine:{col}:t:f', droop=.1, segs=1, centre=(0, H * .8, 0))

@nat('cypress', ['a', 'b'], tree=1)
def cypress(M, v):
    H = 8 if v == 'a' else 7; R = .8 if v == 'a' else .7; col = '#2e4a26'
    M.cyl(.2, 1.5, 0, -.2, 0, 'bark', n=6, r2=.12)
    prof = lambda t: R * 1.25 * max(0, math.sin(PI * (.12 + t * .88))) ** .7 * (1 - t * .5)
    P = M.lathe([(0, .7)] + [(prof(i / 8) * .78, .8 + i / 8 * (H - .8)) for i in range(9)], m=f'leaves:{col}:n', n=10, noao=True); P.ao = [.4] * len(P.v)
    n = 90 if M.hi else 36
    for i in range(n):
        t = (i + .5) / n; a = i * 2.4; r = prof(t) * .85; y = .8 + t * (H - 1.2); d = V((math.cos(a), 0, math.sin(a)))
        M.leafcard(d * r + V((0, y, 0)), (d + V((0, .5, 0)) + rdir(M) * .5).normalized(), (1.5 - t * .8) * (1 if M.hi else 1.4), f'leaf:cypress:{mixc(col, "#5a7a30", M.rnd(0, .3))}:t:f', centre=(0, y - .3, 0), spin=M.rnd(-.3, .3), ao=.25 * (1 - t), wind=.3 + t * .5, aspect=.8)

@nat('willow', ['a', 'swamp'], tree=1)
def willow(M, v):
    sw = v == 'swamp'; col = '#5e6e30' if sw else '#648a32'; bark = 'bark:#5a5048' if sw else 'bark'
    path = trunk(M, 3.6, .55, bark, (.5, .2), flare=2.1, roots=6, wobble=.4)
    top = path[-1]; C = top + V((0, 2, 0))
    for i in range(6):
        a = i / 6 * TAU + M.rnd(0, .5); d = V((math.cos(a), 0, math.sin(a)))
        e = top + d * 2.3 + V((0, 2.6 + M.rnd(-.4, .5), 0)); mid = top + d * 1.1 + V((0, 2.4, 0))
        limb(M, [path[-2], mid, e], .28, .07, bark)
        clump(M, e + V((0, .3, 0)), 1.5, 'birch', col + ':t', 22, size=1.6, sq=(1.1, .65, 1.1), centre=C)
        outer = M.r; M.r = random.Random(outer.random())
        for k in range(16 if M.hi else 7):
            b = a + M.rnd(-.7, .7); o = V((math.cos(b), 0, math.sin(b))); p = e + o * M.rnd(.5, 1.7) + V((0, M.rnd(0, .7), 0)); L = M.rnd(1.8, 4.4) * (.8 if sw else 1); w = 1.1 if M.hi else 2.0
            side = (V((-o.z, 0, o.x)) + o * M.rnd(-.8, .8)).normalized()
            fn = lambda u, vv, p=p, o=o, side=side, L=L, w=w: p + side * (u - .5) * w * (.6 + .4 * vv) + o * (.7 * math.sin(min(1, (1 - vv) * 2.2) * 1.57) - .2 * (1 - vv)) + V((0, .3 - (1 - vv) * L, 0))
            M.grid(fn, 1, 3, f'leaf:{"hangmoss" if sw and k % 2 else "willow"}:{mixc(col, "#98a858" if k % 3 else "#3a5a28", M.rnd(0, .3))}:t', nrm=lambda u, vv, o=o: (o + V((0, .5, 0))).normalized(), wind=lambda u, vv: .3 + (1 - vv) * 1.5, ao=lambda u, vv: .3 * vv + .15, noao=True)
        M.r = outer
    clump(M, C + V((0, 1.3, 0)), 1.8, 'birch', col + ':t', 24, size=1.8, sq=(1.2, .6, 1.2), centre=C)

@nat('dead_tree', ['a', 'b', 'swamp'], tree=1)
def dead_tree(M, v):
    bark = 'bark:#6e665e' if v != 'swamp' else 'bark:#4e463c'
    path = trunk(M, 3.4, .42, bark, (M.rnd(-.6, .6), M.rnd(-.6, .6)), flare=1.9, wobble=.5)
    def grow(p, d, L, r, depth):
        pts = [p]; q = p.copy(); dd = d.copy()
        for i in range(3): dd = (dd + rdir(M) * .45 + V((0, .12, 0))).normalized(); q = q + dd * L / 3; pts.append(q.copy())
        limb(M, pts, r, r * .45 if depth < 2 else .012, bark, n=[7, 5, 4][depth], res=[5, 4, 3][depth])
        if v == 'swamp' and depth == 1 and M.hi:
            for k in range(2): M.leafcard(pts[1 + k] - V((0, .7, 0)), rdir(M) * V((1, 0, 1)) + V((.1, 0, 0)), 1.6, 'leaf:hangmoss:#7a8050', spin=0, wind=1.2, ao=.2)
        if depth < (2 if M.hi else 1):
            for k in range(3 if depth == 0 else 2):
                s = pts[3 - (k % 2)]; grow(s, (dd + rdir(M) * .9 + V((0, .3, 0))).normalized(), L * .62, r * .5, depth + 1)
        elif M.hi: M.leafcard(q, rdir(M), 1.3, 'leaf:twigs:#4a4038', wind=.5)
    for i in range(4 if v != 'b' else 3):
        a = i * 1.7 + M.rnd(0, .6); grow(path[-1 - i % 3], V((math.cos(a) * .8, 1, math.sin(a) * .8)).normalized(), 2.4, .2, 0)

@nat('palm', ['a', 'b'], tree=1)
def palm(M, v):
    H = 7.2; bend = 1.0 if v == 'a' else .4
    pts = [V((bend * t * t, H * t - .2, 0)) for t in (0, .3, .6, 1)]
    path = spline(pts, 16 if M.hi else 6)
    M.tube(path, lambda t: (.3 - .13 * t ** .5) * (1 + (.06 if int(t * 16.01) % 2 else 0)), 'bark:#8a7860:u0.6', n=9)
    top = path[-1]; M.ball(.32, top.x, top.y, top.z, 'bark:#6a5a40', sq=(1, 1.3, 1), n=8)
    if M.hi:
        for i in range(4): a = i * 1.6; M.ball(.14, top.x + math.cos(a) * .28, top.y - .3, top.z + math.sin(a) * .28, 'matte:#5a4028', n=7)
    n = 16 if M.hi else 10
    for i in range(n):
        a = i * 2.4; el = lerp(.9, -.1, i / n); d = V((math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)))
        bough(M, top, d, M.rnd(2.8, 3.5), 1.9, f'leaf:palm:{mixc("#4e7a2a", "#8a9a3a", M.rnd(0, .5))}:t:f', droop=.55, segs=5, fold=.35, centre=top - V((0, 1, 0)), ao=.25)

# ------------------------------------------------------------------ shrubs
@nat('bush', ['a', 'b', 'flowering', 'berry'])
def bush(M, v):
    col = {'a': '#4a7a28', 'b': '#5e8a2c', 'flowering': '#46722a', 'berry': '#3e6a2c'}[v]
    spots = [((0, .55, 0), .62), ((.38, .4, .15), .45), ((-.35, .42, -.1), .48), ((.05, .4, -.38), .42)] if v != 'b' else [((0, .5, 0), .7), ((.3, .65, .2), .4)]
    for c, r in spots: clump(M, c, r, 'bush' if v != 'b' else 'broad', col + ':t', 26, size=r * 1.25, centre=(0, .2, 0), wind=.5)
    if v in ('flowering', 'berry'):
        for i in range(22 if M.hi else 8):
            c, r = spots[i % len(spots)]; d = rdir(M, .5); p = V(c) + d * r * 1.05
            if v == 'berry': M.ball(.035, p.x, p.y, p.z, 'gloss:#c01828:w0.4', n=5, noao=True)
            else: blossom(M, p.x, p.y, p.z, .07, M.pick(['#f4f0f0', '#f08ab0', '#e85a8a']), up=d)

def hedge_block(M, w, h, d, x=0, y=0, z=0, col='#3e6a26', dens=1.):
    P = M.box(w - .08, h - .06, d - .08, x, y, z, f'leaves:{col}:t:u0.7', b=.12, seg=2)
    P.wind = [.08] * len(P.v)
    area = 2 * (w + d) * h + w * d; n = int(area * 14 * dens * (1 if M.hi else .3))
    for i in range(n):
        f = M.rnd(0, area)
        if f < w * d: p, nn = V((M.rnd(-w, w) / 2, h, M.rnd(-d, d) / 2)), V((0, 1, 0))
        elif f < w * d + 2 * w * h: s = M.pick((-1, 1)); p, nn = V((M.rnd(-w, w) / 2, M.rnd(.1, h), s * d / 2)), V((0, 0, s))
        else: s = M.pick((-1, 1)); p, nn = V((s * w / 2, M.rnd(.1, h), M.rnd(-d, d) / 2)), V((s, 0, 0))
        p = p + V((x, y, z)) - nn * .1
        M.leafcard(p, (nn + rdir(M) * .7).normalized(), .42 if M.hi else .7, f'leaf:bush:{mixc(col, "#7a9a3a", M.rnd(.1, .35))}:t', centre=p - nn - V((0, .5, 0)), ao=.15, wind=.15)

@nat('hedge', ['a', 'low', 'tall'])
def hedge(M, v): hedge_block(M, 3, {'a': 1.4, 'low': .8, 'tall': 2.4}[v], 1)

def leafy_ball(M, c, r, col='#3e6a26', sq=(1, 1, 1)):
    P = M.ball(r * .93, *c, f'leaves:{col}:t:u0.6', sq=sq, n=16); P.wind = [.05] * len(P.v)
    n = int(40 * r * r * 4 + 10) if M.hi else 10
    for i in range(n):
        d = rdir(M); p = V(c) + V((d.x * sq[0], d.y * sq[1], d.z * sq[2])) * r * .95
        M.leafcard(p, (d + rdir(M) * .6).normalized(), .32 + r * .2, f'leaf:bush:{mixc(col, "#7a9a3a", .25)}:t', centre=c, ao=.1, wind=.1)

def planter(M, r=.4, h=.5, m=TRIM):
    M.lathe([(0, 0), (r * .6, 0), (r * .6, h * .1), (r * .45, h * .18), (r * .8, h * .5), (r * .95, h * .85), (r * 1.08, h * .88), (r * 1.08, h), (r * .9, h), (r * .9, h * .9), (0, h * .9)], m=m, n=16)

@nat('topiary', ['balls', 'cone', 'spiral'])
def topiary(M, v):
    planter(M); M.cyl(.36, .02, 0, .45, 0, 'dirt', n=10); M.cyl(.04, 1.2, 0, .4, 0, 'bark', n=6)
    if v == 'balls': leafy_ball(M, (0, 1.15, 0), .5); leafy_ball(M, (0, 2.0, 0), .34)
    elif v == 'cone':
        for i in range(5): leafy_ball(M, (0, .85 + i * .36, 0), .52 - i * .1, sq=(1, 1.1, 1))
    else:
        for i in range(12): t = i / 11; a = t * 9; leafy_ball(M, (math.cos(a) * .22 * (1 - t), .75 + t * 1.5, math.sin(a) * .22 * (1 - t)), .3 - t * .15)

@nat('fern', ['a', 'b'])
def fern(M, v):
    n = 11 if M.hi else 6
    for i in range(n):
        a = i * 2.4; el = M.rnd(.7, 1.2)
        bough(M, (0, 0, 0), (math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)), M.rnd(.7, .95), .5, f'leaf:fern:{"#4a8a2a" if v == "a" else "#6a8a2a"}:t', droop=.6, segs=4, fold=.2, centre=(0, -.5, 0))

def tuft(M, x, y, z, w, h, m, k=3, wind=1.):
    a0 = M.rnd(0, 3)
    for i in range(k if M.hi else 2):
        a = a0 + i * PI / k; d = V((math.cos(a), 0, math.sin(a))) * w / 2; o = V((x, y, z)); lean = V((-d.z, 0, d.x)) * .3
        M.grid(lambda u, v: o + d * (u * 2 - 1) + V((0, h * v, 0)) + lean * v, 1, 1, m, nrm=lambda u, v: V((d.x * (u - .5), 1, d.z * (u - .5))).normalized(), wind=lambda u, v: v * wind, ao=lambda u, v: .5 * (1 - v), noao=True)

@nat('flowers', ['mixed', 'red', 'yellow', 'blue', 'white'])
def flowers(M, v):
    pal = {'mixed': ['#f0f0f0', '#f0c030', '#e85a8a', '#9a6ae0'], 'red': ['#d8202a', '#f05a3a'], 'yellow': ['#f4c020', '#f8e070'], 'blue': ['#5a7ae8', '#9a6ae0'], 'white': ['#ffffff', '#f8e0ea']}[v]
    for i in range(5):
        a = i * 1.26; r = .28 if i else 0; tuft(M, math.cos(a) * r, 0, math.sin(a) * r, .6, M.rnd(.4, .55), f'leaf:flowers:{pal[i % len(pal)]}:f', 2, .6)
    if M.hi:
        for i in range(7): a = M.rnd(0, TAU); r = M.rnd(.05, .4); flower(M, math.cos(a) * r, 0, math.sin(a) * r, M.rnd(.3, .5), M.pick(pal), .055, (M.rnd(-.06, .06), M.rnd(-.06, .06)))

@nat('reeds', ['a', 'b'])
def reeds(M, v):
    for i in range(4):
        a = i * 1.7; tuft(M, math.cos(a) * .2, -.05, math.sin(a) * .2, .9, M.rnd(1.2, 1.6), f'leaf:reeds:{"#6a8a3a" if v == "a" else "#8a8a48"}:t', 3, 1.)
    if M.hi:
        for i in range(5):
            x, z = M.rnd(-.3, .3), M.rnd(-.3, .3); h = M.rnd(1.1, 1.5); t = (x * 1.3, h, z * 1.3)
            P = M.tube([(x, 0, z), t], .008, 'matte:#5a7a30', n=3, caps=False, noao=True); P.wind = [p.y / h for p in P.v]
            M.cyl(.025, .18, t[0], h - .25, t[2], 'matte:#5a3420:w0.9', n=6, noao=True)

def shroom(M, x, z, h, r, c, spots=True, y=0):
    with M.at(x, y, z, rx=M.rnd(-.15, .15), rz=M.rnd(-.15, .15)):
        M.lathe([(r * .35, 0), (r * .28, h * .5), (r * .25, h)], m='flesh:#efe6d0', n=8)
        M.lathe([(r * .2, h * .92), (r, h * .95), (r * .95, h + r * .3), (r * .6, h + r * .62), (0, h + r * .72)], m='satin:' + c + ':t', n=12, mats=['flesh:#d8c8a8', None, None, None], crease=80)
        if spots and M.hi:
            for i in range(7):
                a = i * 2.4; k = .25 + (i % 3) * .25; M.ball(r * .11, math.cos(a) * r * k, h + r * (.72 - k * k * .55), math.sin(a) * r * k, 'matte:#fff8f0', sq=.5, n=5)

@nat('mushrooms', ['red', 'brown', 'glow'])
def mushrooms(M, v):
    c = {'red': '#c8281e', 'brown': '#9a6a40', 'glow': '#40c8e0:e1.5'}[v]
    for x, z, h, r in ((0, 0, .2, .12), (.15, .08, .12, .08), (-.13, .1, .09, .07), (.03, -.16, .14, .07), (-.16, -.1, .06, .05)): shroom(M, x, z, h, r, c, v == 'red')

@nat('lilypad', ['a', 'flower'])
def lilypad(M, v):
    M.ground = False
    for x, z, r, a in ((0, 0, .3, 0), (.28, .2, .16, 2), (-.25, .22, .13, 4)):
        o = [(0, 0)] + arc(0, 0, r, a + .25, a + TAU - .25, 14 if M.hi else 7)
        M.slab(o, .015, x, 0, z, 'satin:#4a8a34:t', b=0)
    if v == 'flower':
        for k, (n, s, c) in enumerate(((8, .13, '#f8c8dc'), (6, .09, '#fff0f4'))):
            for i in range(n):
                a = i / n * TAU + k * .4
                with M.at(0, .02 + k * .02, 0, ry=a):
                    with M.at(rz=.5 + k * .5): M.ball(s * .5, s * .5, 0, 0, 'satin:' + c, sq=(1, .25, .5), n=6)
        M.ball(.03, 0, .07, 0, 'satin:#f0c020', n=6)

# ------------------------------------------------------------------ rocks and logs
def rock(M, r, x=0, y=0, z=0, sq=(1, .75, .9), m='rock', seed=0, sub=4, cuts=7):
    """A boulder: noise-displaced and sliced by random planes for chiselled facets."""
    import random as _r
    R = _r.Random(seed * 31 + 7); planes = []
    for i in range(cuts):
        d = V((R.uniform(-1, 1), R.uniform(-.3, 1), R.uniform(-1, 1))).normalized(); planes.append((d, R.uniform(.62, .85)))
    o = V((seed * 3.7, seed * 1.3, 0))
    def fn(q, d):
        p = d * (1 + .12 * noise.fractal(d * 1.3 + o, 1, 2, 3))
        for n, k in planes:
            e = p.dot(n) - k
            if e > 0: p = p - n * e * .92
        p = p + d * .025 * noise.fractal(d * 5 + o, 1, 2, 2)
        return V((p.x * sq[0], p.y * sq[1], p.z * sq[2])) * r
    return M.blob(r, x, y, z, m, sq=sq, amp=0, sub=sub, seed=seed, fn=fn, floor=-r * sq[1] * .45, crease=38)

@nat('boulder', ['a', 'b', 'c', 'mossy'], moss=.35)
def boulder(M, v):
    if v == 'mossy': rock(M, 1.6, 0, .75, 0, (1, .85, .85), 'rock', 9); M.meta['moss'] = 1
    elif v == 'a': rock(M, 1.6, 0, .7, 0, (1, .9, .85), seed=1)
    elif v == 'b': rock(M, 1.5, -.2, .7, 0, (1, 1, .8), seed=2); rock(M, .8, 1.0, .3, .5, seed=5, sub=3)
    else: rock(M, 1.7, 0, .6, 0, (1, .95, .8), 'rock:#8a8078', seed=3, cuts=5)

@nat('rocks', ['a', 'b', 'c'], moss=.3)
def rocks(M, v):
    s = 'abc'.index(v) * 10
    rock(M, .5, 0, .2, 0, (1.1, .9, .9), seed=s + 1, sub=3)
    for i in range(5):
        a = i * 1.3 + s; r = M.rnd(.12, .3); d = M.rnd(.4, .6); rock(M, r, math.cos(a) * d, r * .35, math.sin(a) * d * .8, seed=s + i + 2, sub=2 if r < .2 else 3, cuts=4)

def endcap(M, r, x, y, z, rx=0, ry=0):
    n = 14 if M.hi else 7; mm = mat('pic:endgrain')
    v = [(0, 0, 0)] + [(math.cos(i / n * TAU) * r, math.sin(i / n * TAU) * r, 0) for i in range(n + 1)]
    M.add(v, [(0, i + 1, i + 2) for i in range(n)], mm, uv=[cell_uv(mm, .5 + p[0] / r * .5, .5 + p[1] / r * .5) for p in v], T=xform(x, y, z, rx, ry), smooth=False)

@nat('stump', ['a', 'b'], moss=.4)
def stump(M, v):
    r = .36; ph = 1 if v == 'a' else 4
    def fn(u, vv):
        a = u * TAU; y = vv * .75 - .08; k = max(0, 1 - vv * 1.6) ** 2; rr = r * (1 + .5 * k * (.6 + .4 * math.cos(a * 5 + ph))) * (1 + .03 * math.sin(a * 9))
        return (math.sin(a) * rr, y, math.cos(a) * rr)
    M.grid(fn, 20, 5, 'bark', uvk=(3.2, .8)); endcap(M, r * 1.02, 0, .665, 0, rx=-PI / 2)
    if v == 'b':
        for i in range(3): shroom(M, .42 + i * .03, .1 * i - .1, .08 + i * .03, .06, '#b08050', False)
        limb(M, [(.1, .6, .1), (.12, .8, .1), (.1, .9, .12)], .08, .01, 'wood_light', n=5, res=2)

def log(M, L, r, x=0, y=0, z=0, ry=0, m='bark', stubs=True):
    with M.at(x, y, z, ry=ry):
        ph = M.rnd(0, 6)
        M.lathe([(r, -L / 2), (r * 1.03, -L / 6), (r * .97, L / 6), (r * .93, L / 2)], m=m, n=14, rz=-PI / 2, wob=lambda a, h, rr: rr * (1 + .05 * math.sin(a * 3 + ph + h)))
        endcap(M, r * .97, -L / 2 + .005, 0, 0, ry=-PI / 2); endcap(M, r * .9, L / 2 - .005, 0, 0, ry=PI / 2)
        if stubs and M.hi:
            for i in range(2):
                px = M.rnd(-L / 3, L / 3); a = M.rnd(-1, 1); d = V((.3, math.cos(a), math.sin(a))); limb(M, [V((px, 0, 0)), V((px, 0, 0)) + d * r * 1.6], r * .25, r * .15, m, n=6, res=1)

@nat('log', ['a', 'pile'], moss=.4)
def log_(M, v):
    if v == 'a': log(M, 3, .3, 0, .27, 0)
    else:
        for i, (z, y) in enumerate(((-.32, .15), (0, .15), (.32, .15), (-.16, .42), (.16, .42))): log(M, 2.6 + M.rnd(-.3, .3), .16, M.rnd(-.1, .1), y, z, stubs=False)

@nat('haybale', ['square', 'round'])
def haybale(M, v):
    if v == 'round':
        M.cyl(.6, 1.2, -.6, .6, 0, 'hay', n=18, rz=-PI / 2, b=.08); return
    M.cushion(1.4, 1.0, 1.0, m='hay', puff=.05, n=6)
    if M.hi:
        for x in (-.35, .35): M.tube([(x, .5 + b * 1.0, a * 1.0) for a, b in rrect(1.0, 1.0, .2, 3)], .014, 'rope', n=4, closed=True)
    if M.hi:
        for i in range(40):
            p = V((M.rnd(-.7, .7), M.rnd(.05, 1), M.pick((-.5, .5)))); d = rdir(M) * .12
            if i % 3 == 0: p = V((M.rnd(-.7, .7), .99, M.rnd(-.5, .5)))
            M.tube([p - d * .3, p + d], .006, 'matte:#d8b860', n=3, caps=False, noao=True)
