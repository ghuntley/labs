"""Trees, plants and rocks."""
from common import *

def nat(name, variants=None, **kw): return model(name, 'nature', variants, **kw)

def rdir(M, up=0.):
    a = M.rnd(0, TAU); y = M.rnd(-1, 1); r = math.sqrt(1 - y * y); return V((math.cos(a) * r, y + up, math.sin(a) * r)).normalized()

UP = V((0, 1, 0))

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


class Canopy:
    """Collects leaf masses, then fills them with cards shaded by how buried each one is."""
    def __init__(s, M, cell, col, size=1.2, dens=1., wind=1., blend=.5, tilt=.7, lift=.2, floor=None, dome=0.):
        s.dome = dome
        s.M, s.cell, s.size, s.dens, s.wind, s.blend, s.tilt, s.lift, s.floor = M, cell, size, dens, wind, blend, tilt, lift, floor
        base, _, fl = col.partition(':'); s.base = base; s.fl = (':' + fl if fl else '') + ':x'
        s.pads = []
    def pad(s, c, r, sq=(1, .7, 1), k=1.):
        if isinstance(sq, (int, float)): sq = (1, sq, 1)
        s.pads.append((V(c), r, V(sq), k)); return V(c)

    def build(s):
        M = s.M; outer = M.r; M.r = random.Random(outer.random())
        try: s._build()
        finally: M.r = outer

    def _build(s):
        M = s.M; P = s.pads
        C = sum((p[0] for p in P), V()) / len(P)
        ext = V([max(.3, max(abs(p[0][i] - C[i]) + p[1] * p[2][i] for p in P)) for i in range(3)])
        size = s.size * (1 if M.hi else 1.55); dens = s.dens * (1 if M.hi else .36)
        # precompute inverse extents for the occlusion test
        inv = [(c, V((1 / (r * q.x), 1 / (r * q.y), 1 / (r * q.z)))) for c, r, q, _ in P]
        reach = max(ext) * .9
        def buried(p, n):
            occ = 0.
            for c, iv in inv:
                d = (p - c) * iv; l = d.length
                if l < 1.0: occ += (1.0 - l) * .9
                # masses overhead and outward block the sky
                o = c - p; ol = o.length
                if ol < 1e-3 or ol > reach + 1 / iv.x: continue
                o /= ol; rad = 1 / iv.x
                cover = min(1., (rad / max(ol, rad * .6)) ** 2)
                occ += cover * (max(0., o.y) * .4 + max(0., o.dot(n)) * .25)
            return occ
        for pi, (c, r, q, k) in enumerate(P):
            area = r * r * (q.x * q.z + q.x * q.y + q.y * q.z) / 3
            n = max(5 if M.hi else 4, int(round(area * 30 / (s.size * s.size) * dens * k)))
            hue = M.rnd(-1, 1); cbase = mixc(s.base, '#a09a40' if hue > 0 else '#24402c', abs(hue) * .2)
            a0 = M.rnd(0, 6)
            def shade(v, fn, c=c, r=r, q=q):
                ln = (v - c); ln = V((ln.x / q.x, ln.y / q.y, ln.z / q.z)).normalized()
                g = (v - C); g = V((g.x / ext.x, g.y / ext.y + .25, g.z / ext.z)).normalized()
                nn = (ln * (1 - s.blend) + g * s.blend + UP * s.lift).normalized()
                occ = buried(v, nn) + max(0., -ln.y) * .35
                return nn, min(.7, occ * .5)
            for i in range(n):
                y = 1 - 2 * (i + .5) / n; a = a0 + i * 2.39996 + M.rnd(0, .6); rr = math.sqrt(max(0, 1 - y * y)); d = V((math.cos(a) * rr, y, math.sin(a) * rr))
                depth = M.rnd(.55, 1.0) if i % 3 else M.rnd(.3, .6)
                p = c + d * q * r * depth
                if s.floor is not None and p.y < s.floor + size * .3: p.y = s.floor + size * .3
                # skip cards swallowed by a neighbour
                if any(((p - c2) * iv).length < .6 for j, (c2, iv) in enumerate(inv) if j < pi): continue
                sn = V((d.x / q.x, d.y / q.y, d.z / q.z)).normalized()
                fn = (sn + rdir(M) * s.tilt + UP * .15).normalized()
                tint = mixc(cbase, '#c8c070', M.rnd(0, .07) + max(0, d.y) * .1)
                M.leafcard(p, fn, size * M.rnd(.75, 1.2), f'leaf:{s.cell}:{tint}{s.fl}', wind=s.wind * M.rnd(.7, 1.2), shade=shade, dome=s.dome if M.hi else 0.)


def broadleaf(M, H, W, col, cell='oak', bark='bark', tr=.4, split=.34, limbs=5, cr=None, sub=3, sq=.6, size=1.25, dens=1.3, spread=1., lean=.5):
    """A trunk forking into spreading limbs, each ending in layered pads of leaves."""
    cr = cr or W * .19; ln = (M.rnd(-lean, lean), M.rnd(-lean, lean))
    path = trunk(M, H * split + .5, tr, bark, ln, wobble=.3, flare=1.8)
    top = path[-1]; ch = H * (1 - split); C = V((top.x * .7, H * split + ch * .55, top.z * .7))
    ry = ch / 2 - cr * sq * .8; rx = W / 2 - cr * .9
    K = Canopy(M, cell, col, size=size, dens=dens, blend=.45, tilt=.85, dome=.12)
    spots = []
    def mass(p, r): spots.append(K.pad(p, r, (1.15, sq * M.rnd(.85, 1.2), 1.15)))
    lead = C + V((M.rnd(-.5, .5), ry * .85, M.rnd(-.5, .5)))
    limb(M, [path[-3], top, top.lerp(lead, .5) + V((.3, 0, .1)), lead], tr * .6, tr * .1, bark, n=7, res=6)
    mass(lead, cr * 1.05)
    a0 = M.rnd(0, 6)
    for i in range(limbs):
        a = a0 + i / limbs * TAU + M.rnd(-.35, .35); h = lerp(-.6, .5, (i * .618 + M.rnd(0, .2)) % 1); k = math.sqrt(1 - h * h * .8)
        d = V((math.cos(a), 0, math.sin(a))); e = C + V((d.x * rx * k, h * ry, d.z * rx * k)) * M.rnd(.85, 1.08) * spread
        st = path[4 + (i * 3) % 5]
        mid = st.lerp(e, .5) + V((0, ch * .06, 0)) + V((-d.z, 0, d.x)) * M.rnd(-.4, .4)
        mid2 = st.lerp(e, .25) + V((0, ch * .04, 0))
        limb(M, [st - V((0, .4, 0)), mid2, mid, e], tr * .48, tr * .1, bark, n=6, res=6)
        mass(e, cr * M.rnd(.95, 1.2))
        for j in range(sub - 1):
            side = 1 if j % 2 == 0 else -1
            b = a + side * M.rnd(.5, .9); hh = max(-.8, min(.95, h + (.6 if j % 2 == 0 else -.4) + M.rnd(-.15, .15)))
            kk = math.sqrt(1 - hh * hh * .8) * M.rnd(.7, 1.12)
            f = C + V((math.cos(b) * rx * kk, hh * ry, math.sin(b) * rx * kk))
            s0 = mid.lerp(e, .1 + j * .35)
            if M.hi: limb(M, [s0, s0.lerp(f, .5) + V((0, .25, 0)), f], tr * .22, .03, bark, n=4, res=3)
            mass(f, cr * M.rnd(.75, 1.0))
    K.build()
    return spots, C


def umbrella(M, H, W, col, lean):
    """A crooked trunk under a broad, flat-topped crown, as in the woods around Merlin's camp."""
    bark = 'bark:#6a4c3a'
    path = trunk(M, H * .5, .46, bark, lean, flare=1.8, wobble=.6, top=.62)
    top = path[-1]; K = Canopy(M, 'oak', col + ':t', size=1.3, dens=1.3, blend=.45, tilt=.85, dome=.12, lift=.25)
    C = top + V((lean[0] * .4, H * .3, lean[1] * .4)); R = W / 2 - 1.2
    limb(M, [path[-2], top, C], .3, .07, bark, n=7, res=4)
    K.pad(C + V((0, .6, 0)), 1.8, (1.3, .58, 1.3))
    a0 = M.rnd(0, 6)
    for i in range(6):
        a = a0 + i / 6 * TAU + M.rnd(-.3, .3); d = V((math.cos(a), 0, math.sin(a)))
        st = path[4 + (i * 2) % 5]; e = C + d * R * M.rnd(.8, 1.08) + V((0, M.rnd(-1.5, 0), 0)); mid = st.lerp(e, .45) + V((0, .7, 0)) + V((-d.z, 0, d.x)) * M.rnd(-.5, .5)
        limb(M, [st - V((0, .3, 0)), mid, e], .22, .05, bark, n=6, res=5)
        K.pad(e, M.rnd(1.35, 1.7), (1.3, .58, 1.3))
        b = a + .55; f = C + V((math.cos(b), 0, math.sin(b))) * R * .62 + V((0, .4, 0))
        g = C + V((math.cos(a - .5), 0, math.sin(a - .5))) * R * .85 + V((0, -1.5 + M.rnd(-.3, .4), 0))
        if M.hi:
            limb(M, [mid, mid.lerp(f, .5), f], .1, .03, bark, n=4, res=2); limb(M, [mid, mid.lerp(g, .5) + V((0, .2, 0)), g], .09, .03, bark, n=4, res=2)
        K.pad(f, 1.3, (1.25, .58, 1.25)); K.pad(g, 1.05, (1.3, .55, 1.3))
    K.build()


@nat('oak', ['a', 'b', 'c', 'umbrella', 'umbrella2'], tree=1, r=3)
def oak(M, v):
    if v == 'umbrella': umbrella(M, 9.5, 10, '#5e7230', (.9, .3))
    elif v == 'umbrella2': umbrella(M, 11, 9, '#667a34', (-.7, .6))
    elif v == 'a': broadleaf(M, 9.2, 8, '#5a7230:t', tr=.42, limbs=5, cr=1.35)
    elif v == 'b': broadleaf(M, 8.4, 8.8, '#667a32:t', tr=.5, split=.3, limbs=6, cr=1.4, sq=.55)
    else: broadleaf(M, 10, 6.6, '#4e6c34:t', tr=.38, split=.4, limbs=5, cr=1.3, sq=.72)

@nat('birch', ['a', 'b'], tree=1)
def birch(M, v):
    stems = [(0, 0, 8)] if v == 'a' else [(-.15, 0, 8), (.2, .1, 6.5)]
    K = Canopy(M, 'birch', '#6c8436:t', size=1.05, dens=1.2, wind=1.4, blend=.4)
    for k, (x, z, H) in enumerate(stems):
        lean = V((x * 5 + M.rnd(-.3, .3), 0, z * 5 + M.rnd(-.3, .3)))
        pts = [V((x, -.2, z)), V((x, H * .3, z)) + lean * .3, V((x, H * .6, z)) + lean * .8, V((x, H * .9, z)) + lean]
        path = spline(pts, 8); limb(M, pts, .17 if k == 0 else .13, .03, 'bark_birch', n=8, res=8)
        N = 14 if v == 'a' else 9
        for i in range(N):
            u = i / N; f = 3.2 + u * 4.3; j = int(f); st = path[j].lerp(path[j + 1], f - j); a = i * 2.4 + k
            d = (1.4 - u * .85) * M.rnd(.8, 1.1); e = st + V((math.cos(a) * d, .7, math.sin(a) * d))
            if M.hi or i % 2: limb(M, [st, st.lerp(e, .5) + V((0, .2, 0)), e], .045, .012, 'bark_birch:#8a8078', n=4, res=3)
            K.pad(e, .75 - u * .2, (1, 1.0, 1))
        K.pad(path[8], .65, (1, 1.1, 1))
    K.build()

@nat('apple_tree', ['a', 'b'], tree=1)
def apple_tree(M, v):
    spots, C = broadleaf(M, 5, 4.6, '#5a7630:t', cell='bush', tr=.22, split=.3, limbs=5, cr=.95, sub=2, sq=.7, size=.95)
    for i in range(34 if M.hi else 10):
        s = spots[i % len(spots)]; d = rdir(M, -.3); d.y = min(d.y, .4); d.normalize(); p = s + V((d.x, d.y * .7, d.z)) * 1.0
        M.ball(.09 if M.hi else .12, p.x, p.y, p.z, 'flesh:' + ('#c0201a' if v == 'a' else M.pick(['#d8a020', '#c8b030', '#d86a20'])) + ':w0.8', n=7 if M.hi else 5, noao=True)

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
    H, R, col = {'a': (11, 2.1, '#36563a'), 'b': (10, 2.4, '#3e5e3a'), 'c': (11.5, 1.7, '#33503f')}[v]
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

def baldcypress(M, H, broken=False):
    """A swamp cypress: a wide fluted foot, a tall bare trunk and hanging moss."""
    bark = 'bark:#6e6258'; ph = M.rnd(0, 9); top = H * (.62 if broken else .95)
    def rad(t): return .75 * (1 - t * (.4 if broken else .8)) + 1.9 * max(0, 1 - t * (2.6 if broken else 3.8)) ** 2.2
    def fn(u, v):
        t = v ** 1.5; a = u * TAU; fl = max(0, 1 - t * (2.4 if broken else 3.4))
        r = rad(t) * (1 + .32 * fl * math.cos(a * 7 + ph + t * 2) + .06 * math.sin(a * 3 + t * 8))
        y = -.4 + t * (top + .4)
        if broken and v > .99: y += .9 * math.sin(a * 3 + ph) + .5 * math.sin(a * 5)
        return V((math.sin(a) * r + math.sin(t * 3 + ph) * .25 * t, y, math.cos(a) * r))
    M.grid(fn, 21, 12, bark + ':u1.5', uvk=(8, top))
    if broken:
        M.grid(lambda u, v: (lambda p: V((p.x * (1 - v * .5), p.y - v * 1.2, p.z * (1 - v * .5))))(fn(u, 1)), 21, 1, 'wood_light:#8a7458', two=True)
    # knees around the foot
    for i in range(7 if M.hi else 3):
        a = i * 2.4 + ph; d = M.rnd(2.8, 4.0); h = M.rnd(.5, 1.2)
        M.lathe([(.28, -.3), (.2, h * .4), (.1, h * .9), (0, h)], math.cos(a) * d, 0, math.sin(a) * d, bark, n=7)
    K = Canopy(M, 'birch', '#5a6c34:t', size=1.4, dens=1.1, blend=.5)
    moss = []
    N = 4 if broken else 9
    for i in range(N):
        u = i / N; y = lerp(top * (.55 if broken else .5), top * .95, u); a = i * 2.4 + ph; d = V((math.cos(a), 0, math.sin(a)))
        L = (4.4 - u * 2.2) * M.rnd(.8, 1.15); st = V((0, y, 0)); mid = st + d * L * .5 + V((0, .5, 0)); e = st + d * L + V((0, .9 + M.rnd(-.3, .5), 0))
        limb(M, [st, mid, e], .32 - u * .12, .06, bark, n=6, res=4)
        if not broken or i % 2: K.pad(e + V((0, .25, 0)), 1.7 - u * .5, (1.3, .55, 1.3)); K.pad(mid + V((0, .5, 0)), 1.2, (1.3, .5, 1.3))
        moss += [(mid, d), (mid.lerp(e, .6), d), (e, d)]
    if not broken: K.pad((0, top, 0), 1.2, (1.2, .7, 1.2))
    K.build()
    for k, (p, d) in enumerate(moss):
        if not M.hi and k % 2: continue
        L = M.rnd(1.6, 3.4); w = 1.2 if M.hi else 1.9; side = (V((-d.z, 0, d.x)) + d * M.rnd(-1.2, 1.2)).normalized()
        M.grid(lambda u, vv, p=p, side=side, L=L, w=w: p + side * (u - .5) * w + V((0, .15 - (1 - vv) * L, 0)), 1, 2, f'leaf:hangmoss:{mixc("#7c8458", "#5a6440", M.rnd(0, 1))}:f',
               nrm=lambda u, vv, d=d: (d + V((0, .5, 0))).normalized(), wind=lambda u, vv: .2 + (1 - vv) * 1.2, ao=lambda u, vv: .25 * vv + .1, noao=True)


@nat('cypress', ['a', 'b', 'swamp', 'snag'], tree=1, r=2)
def cypress(M, v):
    """A slim flame of upward-sweeping sprays."""
    if v == 'swamp': M.meta['moss'] = .5; return baldcypress(M, 16)
    if v == 'snag': M.meta['moss'] = .5; return baldcypress(M, 15, True)
    H = 8 if v == 'a' else 7; R = .72 if v == 'a' else .66; col = '#34502c' if v == 'a' else '#3a5630'; ph = M.rnd(0, 6)
    M.cyl(.17, 1.5, 0, -.2, 0, 'bark', n=6, r2=.1)
    prof = lambda t: R * max(0, math.sin(PI * (.1 + t * .9))) ** .65 * (1 - t * .55) + .02
    lump = lambda a, t: 1 + .13 * math.sin(a * 3 + t * 11 + ph) + .08 * math.sin(a * 5 - t * 17)
    y_ = lambda t: .55 + t * (H - .55)
    P = M.lathe([(0, .6)] + [(prof(i / 8) * .55, y_(i / 8 * .95) + .1) for i in range(9)], m=f'leaves:{mixc(col, "#101c14", .3)}:n', n=8, noao=True); P.ao = [.5] * len(P.v)
    def shade(q, fn):
        o = V((q.x, 0, q.z)); t = min(1, max(0, (q.y - .55) / (H - .55))); depth = o.length / max(.1, prof(t))
        nn = (o.normalized() + UP * (.35 + t * .3)).normalized()
        return nn, min(.6, max(0., 1.05 - depth) * .8 + max(0, .15 - t) * 1.5)
    n = 230 if M.hi else 70
    for i in range(n):
        t = (i + M.r.random()) / n * .97; a = i * 2.39996 + M.rnd(0, .4); d = V((math.cos(a), 0, math.sin(a)))
        r = prof(t) * lump(a, t) * (M.rnd(.75, 1.0) if i % 4 else M.rnd(.5, .7))
        size = lerp(1.15, .55, t) * (1 if M.hi else 1.5) * M.rnd(.85, 1.15)
        side = V((-d.z, 0, d.x))
        # sprays lean out from the stem; every third stands edge-on to fill the silhouette
        fn = (d + UP * M.rnd(-.55, -.1) + side * M.rnd(-.6, .6)) if i % 3 else (side * (1 if i % 2 else -1) + d * .35)
        tint = mixc(col, '#6a7a3a', M.rnd(0, .18) + t * .12)
        M.leafcard(d * r + V((0, y_(t) + size * .25, 0)), fn.normalized(), size, f'leaf:cypress:{tint}:t:f', spin=M.rnd(-.25, .25), aspect=.75, shade=shade, wind=.15 + t * .5)

@nat('willow', ['a', 'swamp'], tree=1)
def willow(M, v):
    sw = v == 'swamp'; col = '#5e6a36' if sw else '#6a8238'; bark = 'bark:#5a5048' if sw else 'bark'
    path = trunk(M, 3.6, .55, bark, (.5, .2), flare=2.1, roots=6, wobble=.4)
    top = path[-1]; C = top + V((0, 2, 0))
    K = Canopy(M, 'birch', col + ':t', size=1.4)
    for i in range(6):
        a = i / 6 * TAU + M.rnd(0, .5); d = V((math.cos(a), 0, math.sin(a)))
        e = top + d * 2.3 + V((0, 2.6 + M.rnd(-.4, .5), 0)); mid = top + d * 1.1 + V((0, 2.4, 0))
        limb(M, [path[-2], mid, e], .28, .07, bark)
        K.pad(e + V((0, .3, 0)), 1.5, (1.1, .65, 1.1))
        outer = M.r; M.r = random.Random(outer.random())
        for k in range(16 if M.hi else 7):
            b = a + M.rnd(-.7, .7); o = V((math.cos(b), 0, math.sin(b))); p = e + o * M.rnd(.5, 1.7) + V((0, M.rnd(0, .7), 0)); L = M.rnd(1.8, 4.4) * (.8 if sw else 1); w = 1.1 if M.hi else 2.0
            side = (V((-o.z, 0, o.x)) + o * M.rnd(-.8, .8)).normalized()
            fn = lambda u, vv, p=p, o=o, side=side, L=L, w=w: p + side * (u - .5) * w * (.6 + .4 * vv) + o * (.7 * math.sin(min(1, (1 - vv) * 2.2) * 1.57) - .2 * (1 - vv)) + V((0, .3 - (1 - vv) * L, 0))
            M.grid(fn, 1, 3, f'leaf:{"hangmoss" if sw and k % 2 else "willow"}:{mixc(col, "#98a858" if k % 3 else "#3a5a28", M.rnd(0, .3))}:t', nrm=lambda u, vv, o=o: (o + V((0, .5, 0))).normalized(), wind=lambda u, vv: .3 + (1 - vv) * 1.5, ao=lambda u, vv: .3 * vv + .15, noao=True)
        M.r = outer
    K.pad(C + V((0, 1.3, 0)), 1.8, (1.2, .6, 1.2)); K.build()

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

@nat('palm', ['a', 'b', 'tall'], tree=1, r=2)
def palm(M, v):
    if v == 'tall':  # the lanky palms lining the boulevards of Far Far Away
        H = 15.
        path = spline([V((0, -.2, 0)), V((.15, H * .4, 0)), V((.1, H * .75, .1)), V((0, H, .1))], 20 if M.hi else 6)
        M.tube(path, lambda t: (.36 - .14 * t ** .4 + .12 * max(0, 1 - t * 12)) * (1 + (.04 if int(t * 20.01) % 2 else 0)), 'bark:#8c7c68:u0.7', n=10)
        top = path[-1]; M.lathe([(.22, -1.6), (.5, -.9), (.55, -.2), (.3, .3), (0, .4)], top.x, top.y, top.z, 'thatch:#6e5a3c', n=10)
        n = 20 if M.hi else 12
        for i in range(n):
            a = i * 2.4; el = lerp(1.1, -.5, i / n); d = V((math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)))
            col = mixc('#4e6a30', '#8a8a44', M.rnd(0, .4)) if i < n * .8 else '#8a7448'
            bough(M, top, d, M.rnd(2.6, 3.2), 2.1, f'leaf:palm:{col}:t:f', droop=.45, segs=4, fold=.3, centre=top - V((0, 1, 0)), ao=.3)
        return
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
        bough(M, top, d, M.rnd(2.8, 3.5), 1.9, f'leaf:palm:{mixc("#52702e", "#868e3e", M.rnd(0, .5))}:t:f', droop=.55, segs=5, fold=.35, centre=top - V((0, 1, 0)), ao=.25)

# ------------------------------------------------------------------ shrubs
@nat('bush', ['a', 'b', 'flowering', 'berry'])
def bush(M, v):
    col = {'a': '#4e6c2c', 'b': '#5c7830', 'flowering': '#4a682c', 'berry': '#42622e'}[v]
    spots = [((0, .58, 0), .58), ((.4, .42, .15), .44), ((-.38, .44, -.1), .46), ((.05, .42, -.4), .42), ((-.1, .4, .4), .38)] if v != 'b' else [((0, .55, 0), .62), ((.35, .62, .2), .42), ((-.35, .45, -.1), .42)]
    K = Canopy(M, 'broad' if v != 'b' else 'oak', col + ':t', size=.7 if v != 'b' else .95, dens=1.9 if v != 'b' else 2.6, wind=.5, blend=.55, floor=-.05, lift=.3, tilt=.8)
    for c, r in spots: K.pad(c, r, (1, .85, 1))
    K.build()
    if v in ('flowering', 'berry'):
        for i in range(22 if M.hi else 8):
            c, r = spots[i % len(spots)]; d = rdir(M, .5); p = V(c) + d * r * 1.05
            if v == 'berry': M.ball(.035, p.x, p.y, p.z, 'gloss:#c01828:w0.4', n=5, noao=True)
            else: blossom(M, p.x, p.y, p.z, .07, M.pick(['#f4f0f0', '#f08ab0', '#e85a8a']), up=d)

def hedge_block(M, w, h, d, x=0, y=0, z=0, col='#44642c', dens=1.):
    P = M.box(w - .2, h - .1, d - .2, x, y, z, f'leaves:{mixc(col, "#101808", .45)}:t:u0.7', b=.12, seg=2)
    P.wind = [.08] * len(P.v)
    area = 2 * (w + d) * h + w * d; n = int(area * 16 * dens * (1 if M.hi else .35))
    for i in range(n):
        f = M.rnd(0, area)
        if f < w * d: p, nn = V((M.rnd(-w, w) / 2, h, M.rnd(-d, d) / 2)), V((0, 1, 0))
        elif f < w * d + 2 * w * h: s = M.pick((-1, 1)); p, nn = V((M.rnd(-w, w) / 2, M.rnd(.1, h), s * d / 2)), V((0, 0, s))
        else: s = M.pick((-1, 1)); p, nn = V((s * w / 2, M.rnd(.1, h), M.rnd(-d, d) / 2)), V((s, 0, 0))
        hgt = p.y / h; p = p + V((x, y, z)) - nn * .12
        M.leafcard(p, (nn + rdir(M) * .6).normalized(), .55 if M.hi else .85, f'leaf:broad:{mixc(col, "#7a8a3e", M.rnd(.05, .3))}:t:x', centre=p - nn - V((0, .5, 0)), ao=.1 + .35 * (1 - hgt), wind=.15)

@nat('hedge', ['a', 'low', 'tall'])
def hedge(M, v): hedge_block(M, 3, {'a': 1.4, 'low': .8, 'tall': 2.4}[v], 1)

def leafy_ball(M, c, r, col='#44642c', sq=(1, 1, 1)):
    P = M.ball(r * .86, *c, f'leaves:{mixc(col, "#101808", .4)}:t:u0.6', sq=sq, n=12); P.wind = [.05] * len(P.v)
    n = int(40 * r * r * 4 + 12) if M.hi else 10
    for i in range(n):
        d = rdir(M); p = V(c) + V((d.x * sq[0], d.y * sq[1], d.z * sq[2])) * r * .92
        M.leafcard(p, (d + rdir(M) * .5).normalized(), (.3 + r * .3) * (1 if M.hi else 1.5), f'leaf:broad:{mixc(col, "#7a8a3e", .25)}:t:x', centre=c, ao=.1 + max(0, -d.y) * .4, wind=.1)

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

def fronds(M, o, n, L, w, m, rise=1.):
    """A rosette of arching fronds."""
    o = V(o)
    for i in range(n):
        a = i * 2.4 + M.rnd(-.2, .2); u = i / n; d = V((math.cos(a), 0, math.sin(a))); side = V((-d.z, 0, d.x))
        l = L * M.rnd(.8, 1.15); el = lerp(1.35, .75, u) + M.rnd(-.1, .1); out = math.cos(el) * l * 1.1 + .15 * l; up = math.sin(el) * l * rise
        def fn(s, t, d=d, side=side, out=out, up=up, l=l):
            x = (s - .5) * 2; c = o + d * (out * t ** 1.3) + V((0, up * (1.5 * t - .85 * t * t), 0))
            return c + side * x * w * l * .5 + V((0, -abs(x) * w * l * .08, 0))
        M.grid(fn, 2 if M.hi else 1, 5 if M.hi else 3, m, nrm=lambda s, t, d=d: (d * (.3 + t * .5) + UP).normalized(), wind=lambda s, t: .1 + t * .8, ao=lambda s, t: .55 * (1 - t) ** 1.5, noao=True)

@nat('fern', ['a', 'b'])
def fern(M, v):
    fronds(M, (0, 0, 0), 13 if M.hi else 7, .85, .5, f'leaf:fern:{"#4c6e2e" if v == "a" else "#62762e"}:t')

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
        a = i * 1.7; tuft(M, math.cos(a) * .2, -.05, math.sin(a) * .2, .9, M.rnd(1.2, 1.6), f'leaf:reeds:{"#687c3c" if v == "a" else "#888448"}:t', 3, 1.)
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

def crag(M, w, h, d, x=0, z=0, seed=0, lean=(0, 0), m='cliff:#8a8078', n=18, rows=12, slant=.25):
    """A blocky mass of rock with sheared faces, vertical fluting and slanting strata."""
    R = random.Random(seed * 17 + 3); o = V((seed * 5.3, seed * 2.1, seed * .7))
    faces = [(R.uniform(0, TAU), R.uniform(.62, .85), R.uniform(-.05, .3)) for _ in range(6)]
    ta = R.uniform(0, TAU)
    def fn(u, v):
        a = u * TAU; c, s = math.sin(a), math.cos(a)
        top = 1 - slant * (.5 + .5 * math.cos(a - ta))
        r = 1.15 - v * .2
        for fa, k, tl in faces:
            cs = math.cos(a - fa)
            if cs > .1: r = min(r, (k - tl * v) / cs)
        flute = noise.fractal(V((c * 1.8, v * 1.1, s * 1.8)) + o, 1, 2.1, 3)
        ridge = abs(noise.noise(V((c * 3.2, v * 1.6 + c * .8, s * 3.2)) + o))
        strata = ((v * h * .45 + c * .8 + s * .4) % 1.) * .05
        cap = smooth((v - .82) / .18)
        k = max(0., r * (1 + flute * .4 - ridge * .35 + strata) * (1 - cap * .97))
        return V((x + c * w * k + lean[0] * v, v * h * lerp(top, 1 - slant * .3, cap) - .6, z + s * d * k + lean[1] * v))
    P = M.grid(fn, n, rows, m, crease=40)
    P.uv = None
    return P

@nat('boulder', ['a', 'b', 'c', 'mossy', 'crag', 'stack', 'slab'], moss=.35, r=4)
def boulder(M, v):
    if v in ('crag', 'stack', 'slab'):
        M.meta['moss'] = .1; M.meta['surface'] = 'stone'; M.aoR = 4
        if v == 'crag': crag(M, 4.5, 10, 3.6, seed=1, lean=(1, .3), slant=.4); crag(M, 3, 6, 2.8, 3.2, 1.2, seed=2, n=14, rows=8, slant=.4); crag(M, 2.6, 4, 2.4, -3.2, 1.6, seed=3, n=12, rows=7)
        elif v == 'stack': crag(M, 3, 13, 2.8, seed=5, lean=(-.8, 0), slant=.2); crag(M, 2.2, 7, 2.2, 2.4, -.8, seed=6, n=14, rows=8, slant=.35)
        else: crag(M, 7, 6, 4, seed=8, lean=(1.5, 0), n=20, rows=9, slant=.5); crag(M, 3.5, 4, 3, -4, 2.2, seed=9, n=14, rows=7, slant=.4)
        return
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
