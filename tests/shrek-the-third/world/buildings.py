"""Houses, shops, towers, the distant castle and a sailing ship."""
from common import *
from nature import rock, tuft
from fixtures import door_frame, shield, pic_poly, lantern
from outdoor import awning

def bld(name, variants=None, **kw): return model(name, 'buildings', variants, **kw)

CREAMST = 'castle_stone:#d8c8a8'
PALE = 'stone_trim:#e4d6b8'
BEAM = 'timber:#4a3020'
COPPER = 'roof_tile:#9a5a3a'

def flat(M, o, x=0, y=0, z=0, m='window', **kw):
    """A single-sided polygon facing +Z."""
    o = [p for i, p in enumerate(o) if math.dist(p, o[i - 1]) > 1e-6]
    if area2(o) < 0: o = o[::-1]
    mm = mat(m); tris = tessellate_polygon([[V((a, b, 0)) for a, b in o]]); f = []
    for t in tris:
        a, b, c = (o[i] for i in t); f.append(tuple(t) if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 else tuple(t)[::-1])
    return M.add([(a, b, 0) for a, b in o], f, mm, uv=[(a / mm.uvs, b / mm.uvs) for a, b in o], T=Matrix.Translation((x, y, z)), smooth=False, **kw)

def rect(w, h): return [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]

def window(M, x, y, w=1., h=1.4, kind='rect', fr=PALE, glass='window', shut=None, box=False, bars=True, f=.12):
    """Window on the wall plane z=0, bottom centre at x, y."""
    with M.at(x, y, 0):
        if kind == 'round':
            flat(M, circle(w / 2, 14, 0, w / 2), z=.02, m=glass)
            if M.hi: M.frame(circle(w / 2 + f, 14, 0, w / 2), circle(w / 2, 14, 0, w / 2), .14, 0, 0, .05, fr, b=0)
            return
        pt = .7 if kind == 'gothic' else 0
        o = rect(w, h) if kind == 'rect' else arch(w, h, 6, pt)
        flat(M, o, z=.02, m=glass)
        if M.lod:
            M.box(w + f * 2, .1, .16, 0, -.1, .06, fr, b=0); return
        O = [(a, b - f * .5) for a, b in rect(w + f * 2, h + f * 1.5)] if kind == 'rect' else arch(w + f * 2, h + f, 6, pt)
        M.frame(O, o, .14, 0, 0, .05, fr, b=.02 if kind == 'rect' else 0)
        M.box(w + f * 2 + .16, .1, .26, 0, -.1, .1, fr, b=.02)
        if bars:
            bm = 'timber:#3a2818' if 'timber' in fr or 'wood' in fr else fr
            M.box(.05, h - .02, .05, 0, 0, .04, bm, b=0)
            for k in ((.5,) if h < 1.8 else (.36, .68)): M.box(w, .05, .05, 0, h * k, .04, bm, b=0)
        if kind != 'rect' and fr == PALE: M.box(.2, .3, .2, 0, h - .06, .08, fr, b=.02, taper=(1.3, 1))
        if shut:
            for s in (-1, 1):
                with M.at(s * (w / 2 + f), 0, .06, ry=-s * .25):
                    M.box(w * .48, h, .05, s * w * .24, 0, 0, shut, b=.01)
                    for k in (.2, .75): M.box(w * .44, .07, .03, s * w * .24, h * k, .035, shut, b=0)
        if box:
            M.box(w + .1, .22, .26, 0, -.34, .2, 'wood_painted:#5a3a24', b=.02)
            M.box(w, .12, .22, 0, -.14, .2, 'leaves', b=0)
            for i in range(7): blossom(M, (i / 6 - .5) * w * .95, -.02 + (i % 2) * .05, .22 + (i % 3) * .04, .09, ('#e83a4a', '#f0c040', '#f4f0f0')[i % 3], 5, (0, .8, .6), .1)

def doorway(M, x, w=1.3, h=2.5, m='wood_fine:#6a4024', fr=PALE, kind='arch', y=0, step=True):
    with M.at(x, y, 0):
        pt = .6 if kind == 'gothic' else 0; o = rect(w, h) if kind == 'rect' else arch(w, h, 8, pt)
        flat(M, o, z=.03, m=m)
        if M.hi:
            with M.at(0, 0, .06): door_frame(M, w, h, .18, .24, fr, pt, kind != 'rect')
            for i in range(1, 6): M.box(.02, h - (w * .5 if kind != 'rect' else 0), .01, -w / 2 + i * w / 6, 0, .035, 'matte:#1e140c', b=0)
            for k in (.22, .62): M.box(w * .8, .08, .02, -w * .08, h * k, .045, IRON, b=0)
            M.ball(.05, w * .3, h * .45, .08, BRASS, n=8)
        if step: M.box(w + .7, .18, .6, 0, 0, .3, fr if fr != BEAM else 'stone_rough', b=.03)

def gable(M, w, d, h, y, m='roof_tile', wall='plaster', over=.4, th=.16, sag=.0, edge=BEAM, flare=.12):
    """Pitched roof with its ridge along X. The slopes kick out a little at the eaves."""
    hw, hd = w / 2 + over, d / 2
    M.ext([(-hd, 0), (hd, 0), (0, h)], w, 0, y, 0, wall, ry=PI / 2, b=0)
    def prof(t):  # t 0 at ridge, 1 at the eave tip
        z = t * (hd + over); yy = h * (1 - z / hd); return z, yy + flare * h * max(0, t - .6) ** 2 * 4
    n = 5 if M.hi else 2
    for s in (-1, 1):
        def P(u, t, off=0., s=s):
            z, yy = prof(t); x = lerp(-hw, hw, u); return (x, y + yy + off - sag * math.sin(u * PI) * (1 - t * .5), s * z)
        L = math.hypot(hd + over, h)
        M.grid(lambda u, t: P(u, 1 - t, th) if s > 0 else P(1 - u, 1 - t, th), 4 if sag else 1, n, m, uvk=(hw * 2, L), crease=60)
        M.grid(lambda u, t: P(1 - u, 1 - t, 0) if s > 0 else P(u, 1 - t, 0), 4 if sag else 1, n, edge, crease=60)
        M.grid(lambda u, t: P(u if s > 0 else 1 - u, 1, t * th), 1, 1, edge)
        for e in (0, 1):
            o = [prof(i / n) for i in range(n + 1)]
            M.ext([(z * -s, yy - .06) for z, yy in o] + [(z * -s, yy + th + .04) for z, yy in reversed(o)], .1, (e * 2 - 1) * hw, y, 0, edge, ry=PI / 2, b=0)
    M.box(hw * 2 + .1, .16, .3, 0, y + h + th - .06, 0, edge if 'thatch' not in m else m, b=.04)

def hip(M, w, d, h, y, m='roof_tile', over=.4, x=0, z=0, ridge=None):
    """Hipped roof."""
    a, b = w / 2 + over, d / 2 + over; r = max(0, a - b) if ridge is None else ridge; rb = max(0, b - a) if ridge is None else 0
    c = [(-a, 0, b), (a, 0, b), (a, 0, -b), (-a, 0, -b)]; t = [(-r, h, rb), (r, h, rb), (r, h, -rb), (-r, h, -rb)]
    mm = mat(m)
    for i in range(4):
        j = (i + 1) % 4; q = [V(c[i]), V(c[j]), V(t[j]), V(t[i])]; L = (q[1] - q[0]).length; S = ((q[2] + q[3]) / 2 - (q[0] + q[1]) / 2).length; ax = (q[1] - q[0]).normalized()
        uv = [(0, 0), (L, 0), ((q[2] - q[0]).dot(ax), S), ((q[3] - q[0]).dot(ax), S)]
        M.add(q, [(0, 1, 2, 3)], mm, uv=uv, T=Matrix.Translation((x, y, z)), smooth=False)
    M.box(a * 2, .14, b * 2, x, y - .14, z, BEAM, b=0)

def spire(M, x, y, z, r, h, m=COPPER, n=16, finial=True, flag=None):
    """Concave fairy-tale cone."""
    prof = [(0, 0), (r * 1.18, 0)] + [(r * 1.18 * (1 - t) ** 1.7 + r * .02, h * t) for t in (.08, .2, .35, .5, .7, .85)] + [(0, h)]
    M.lathe(prof, x, y, z, m, n=n, crease=60, keep=True)
    if finial:
        k = max(.5, r * .5); M.cyl(.04 * k * 1.5, 1.6 * k, x, y + h - .3 * k, z, GOLD, n=5); M.ball(.16 * k, x, y + h + .2 * k, z, GOLD, n=6)
        if flag: M.grid(lambda u, v: (x + u * 2.2 * k, y + h + .7 * k + v * .7 * k * (1 - u * .9) + u * .3 * k, z + math.sin(u * 5) * .1 * k), 4, 1, f'linen:{flag}', two=True, wind=lambda u, v: u * 1.5, noao=True)

def chimney(M, x, y, z, h=3., m='brick', smoke=False):
    M.box(.8, h, .8, x, y, z, m, b=0); M.box(1.0, .2, 1.0, x, y + h, z, PALE, b=.03)
    if M.hi:
        for s in (-1, 1): M.cyl(.14, .4, x + s * .2, y + h + .2, z, CLAY, r2=.11, n=8)
    if smoke: M.mark('chimney', x, y + h + .7, z, scale=.8)

def dormer(M, x, y, z, wall='plaster', roof='roof_tile', w=1.4):
    with M.at(x, y, z):
        M.box(w, 1.5, 2., 0, -.3, -1., wall, b=0)
        with M.at(0, 0, -.9, ry=PI / 2): gable(M, 2.2, w, .9, 1.2, roof, wall, .15, .1, flare=0)
        window(M, 0, .1, w * .55, .9, 'rect', BEAM if wall != CREAMST else PALE, f=.08)

def sides(M, w, d, fn, which='fblr', z0=0):
    """Calls fn(side, width) in the frame of each wall (wall at z=0, facing +Z)."""
    for s, (x, z, a, ww) in {'f': (0, d / 2, 0, w), 'b': (0, -d / 2, PI, w), 'l': (w / 2, 0, PI / 2, d), 'r': (-w / 2, 0, -PI / 2, d)}.items():
        if s in which:
            with M.at(x, 0, z + z0, ry=a): fn(s, ww)

def framing(M, w, y0, h, bays=4, m=BEAM, braces=True, skip=()):
    """Half-timbering on a wall."""
    if M.lod: M.box(w, .2, .06, 0, y0, .03, m, b=0); return
    t = .18
    M.box(w + .04, t, .08, 0, y0, .03, m, b=.015); M.box(w + .04, t, .08, 0, y0 + h - t, .03, m, b=.015)
    for i in range(bays + 1):
        x = -w / 2 + t / 2 + i * (w - t) / bays; M.box(t, h, .07, x, y0, .03, m, b=.012)
    if braces:
        bw = (w - t) / bays
        for i in range(bays):
            if i in skip: continue
            x0 = -w / 2 + t / 2 + i * bw; s = 1 if i < bays / 2 else -1; xa, xb = (x0, x0 + bw) if s > 0 else (x0 + bw, x0)
            M.beam((xa + s * .05, y0 + .15, .025), (xb - s * .05, y0 + h - .15, .025), .13, .05, m, b=0)

def quoins(M, w, d, h, m=PALE, y=0):
    if M.lod: return
    for sx in (-1, 1):
        for sz in (-1, 1):
            for i in range(int(h / .5)):
                a, b = (.6, .35) if i % 2 else (.35, .6); M.box(a, .46, b, sx * (w / 2 - a / 2 + .04), y + i * .5, sz * (d / 2 - b / 2 + .04), m, b=0)

def balustrade(M, w, x, y, z, m=PALE, h=.8):
    M.box(w, .12, .24, x, y + h - .12, z, m, b=.02); M.box(w, .1, .24, x, y, z, m, b=0)
    if M.lod: M.box(w, h - .2, .08, x, y + .1, z, m, b=0); return
    n = max(2, int(w / .3))
    for i in range(n): M.lathe([(.05, 0), (.08, h * .3), (.04, h * .6), (.06, h - .22)], x - w / 2 + (i + .5) * w / n, y + .1, z, m, n=5)

def merlons(M, r, y, n=12, m=CREAMST, x=0, z=0, s=1.):
    for i in range(n):
        a = i / n * TAU; M.box(TAU * r / n * .55, .9 * s, .5 * s, x + math.sin(a) * r, y, z + math.cos(a) * r, m, ry=a, b=.04 * s if M.hi else 0)

def warp(M, lean=.0, bulge=0., H=8., start=0):
    """Storybook wonkiness."""
    if not lean and not bulge: return
    def f(p):
        t = max(0, p.y) / H; k = 1 + bulge * math.sin(min(1, t) * PI)
        return (p.x * k + lean * t * t, p.y, p.z * k)
    M.deform(f, start)

def ivy(M, x, y, w, h, n=5):
    for i in range(n if M.hi else 2):
        t = i / n; M.leafcard((x + M.rnd(-.5, .5) * w * (1 - t * .5), y + .6 + t * (h - 1), .14 + i * .01), (M.rnd(-.15, .15), .1, 1), 1.5 - t * .4, 'leaf:ivy:#3e6a26:t', spin=M.rnd(-.3, .3), wind=.1, ao=.2)

# ------------------------------------------------------------------ houses
def tudor(M, w, d, floors, wall, roof, shut, jetty=.35, front_gable=False, lean=.25, door_x=0., smoke=True):
    g, u = 3.0, 2.7
    M.box(w + .1, .5, d + .1, m='stone_rough', b=.04); M.box(w, g, d, m=wall, b=0)
    def ground(s, ww):
        framing(M, ww, .5, g - .5, 4 if ww > 5 else 3, skip=(1, 2) if s == 'f' else (1,))
        if s == 'f':
            doorway(M, door_x, 1.2, 2.3, 'wood_painted:' + shut.split(':')[1] if ':' in shut else OAK, BEAM, 'arch')
            for k in (-1, 1):
                if abs(k * ww * .3 - door_x) > 1.4: window(M, k * ww * .3, 1.2, 1.1, 1.2, 'rect', BEAM, box=True, f=.1)
        elif s != 'b' or M.hi: window(M, 0, 1.2, 1., 1.2, 'rect', BEAM, shut=shut, f=.1)
    sides(M, w, d, ground)
    y = g; W, D = w, d
    for fl in range(floors - 1):
        W += jetty; D += jetty * 1.4
        M.box(W + .1, .2, D + .1, 0, y - .1, 0, BEAM, b=.03); M.box(W, u, D, 0, y, 0, wall, b=0)
        if M.hi:
            for i in range(7):
                for s in (-1, 1): M.box(.14, .16, .5, -W / 2 + .3 + i * (W - .6) / 6, y - .26, s * (D / 2 - .2), BEAM, b=0)
        def up(s, ww, y=y, fl=fl):
            n = 4; framing(M, ww, y + .1, u - .1, n, skip=(1, 2) if s in 'fb' else ())
            bw = ww / n
            for i in ((1, 2) if s == 'f' else (1,) if s == 'b' else ()):
                window(M, -ww / 2 + bw * (i + .5), y + .8, min(1.1, bw - .5), 1.3, 'rect', BEAM, shut=None, box=(s == 'f' and fl == 0), f=.09)
            if s in 'lr': window(M, 0, y + .8, 1., 1.3, 'rect', BEAM, shut=shut, f=.09)
        sides(M, W, D, up); y += u
    if front_gable:
        rh = W * .55
        with M.at(ry=PI / 2): gable(M, D, W, rh, y, roof, wall, .4, sag=.12)
        for s in (1, -1):
            with M.at(0, y, s * D / 2, ry=0 if s > 0 else PI):
                window(M, 0, .5, .9, 1.2, 'arch', BEAM, f=.1)
                if M.hi:
                    for k in (-1, 1): M.box(.16, rh * .55, .07, k * W * .2, 0, .03, BEAM, b=0); M.beam((k * W * .2, .1, .03), (k * .7, 1.9, .03), .12, .05, BEAM, b=0)
                    M.box(.16, rh - 1.9, .07, 0, 1.85, .03, BEAM, b=0)
        chimney(M, W * .28, y, -D * .2, rh * .8 + .6, smoke=smoke)
    else:
        rh = D * .55; gable(M, W, D, rh, y, roof, wall, .4, sag=.15)
        for k in (-1, 1): dormer(M, k * W * .22, y + .5, D / 2 - .5, wall, roof)
        chimney(M, -W / 2 + .2, 0, -.8, y + rh + .8, 'stone_rough', smoke)
    warp(M, lean, .012, y + rh)
    return y

def cottage(M):
    w, d, g = 6.6, 5.2, 3.0; wall = 'plaster:#e8d8b8'
    M.box(w + .1, 1.0, d + .1, m='stone_rough', b=.05); M.box(w, g, d, m=wall, b=0)
    def f(s, ww):
        framing(M, ww, 1.0, g - 1.0, 4, braces=False)
        if s == 'f':
            doorway(M, -.8, 1.2, 2.3, 'wood_painted:#3a6a4a:t', 'stone_rough'); window(M, 1.5, 1.3, 1.3, 1.1, 'rect', BEAM, shut='wood_painted:#3a6a4a:t', box=True, f=.1)
        else: window(M, 0, 1.3, 1., 1.1, 'rect', BEAM, shut='wood_painted:#3a6a4a:t', f=.1)
    sides(M, w, d, f)
    gable(M, w, d, 3.6, g, 'thatch', wall, .6, .4, sag=.25, edge='thatch', flare=.05)
    with M.at(1.4, g + .6, d / 2 - .9):
        M.box(1.5, 1.3, 1.6, 0, -.3, -.8, wall, b=0); window(M, 0, .1, .8, .8, 'arch', BEAM, f=.08)
        with M.at(0, 0, -.8, ry=PI / 2): gable(M, 1.8, 1.5, 1.0, 1.0, 'thatch', wall, .25, .25, edge='thatch', flare=0)
    chimney(M, -w / 2, 0, 0, g + 4.4, 'stone_rough', True)
    with M.at(0, 0, d / 2): ivy(M, -2.6, .2, 1.4, 2.6)
    warp(M, .15, .02, 7)

def villa(M, w, d, floors, roof=COPPER, turret=True, awn=None, wall=CREAMST):
    """Pale stone town house in the Far Far Away manner."""
    g, u = 3.6, 3.2; H = g + u * (floors - 1)
    M.box(w + .2, .6, d + .2, m=PALE, b=.05); M.box(w, H, d, m=wall, b=0); quoins(M, w, d, H)
    for i in range(1, floors): M.box(w + .24, .2, d + .24, 0, g + (i - 1) * u - .1, 0, PALE, b=.04)
    M.box(w + .5, .3, d + .5, 0, H - .1, 0, PALE, b=.06)
    def f(s, ww):
        n = 3 if ww > 5.5 else 2; bw = ww / n
        for i in range(n):
            x = -ww / 2 + bw * (i + .5)
            if s == 'f' and i == n // 2: doorway(M, x, 1.4, 2.8, 'wood_fine:#5a3420', PALE, 'arch')
            elif s != 'b' or i == 1: window(M, x, 1.0, 1.2, 2.0, 'arch')
            for fl in range(1, floors):
                if s == 'b' and i != 1: continue
                window(M, x, g + (fl - 1) * u + .7, 1.0, 1.9, 'gothic' if fl == floors - 1 else 'arch')
                if awn and s == 'f' and fl == 1: dome_awning(M, x, g + 2.75, 1.5, awn)
    sides(M, w, d, f)
    if floors > 1 and M.hi:
        M.box(2.4, .18, .9, 0, g - .05, d / 2 + .45, PALE, b=.03); balustrade(M, 2.4, 0, g + .13, d / 2 + .8, h=.7)
        for s in (-1, 1): M.box(.2, .5, .7, s * .9, g - .5, d / 2 + .3, PALE, b=.03)
    hip(M, w, d, 3.0, H + .3, roof, .3)
    if turret: turret_(M, w / 2 - .3, H * .45, d / 2 - .3, 1.1, H * .55 + 1.6, roof, wall)
    return H

def turret_(M, x, y, z, r, h, roof=COPPER, wall=CREAMST):
    M.lathe([(0, -r * 1.4), (r * .4, -r), (r * .7, -r * .5), (r, 0), (r, h), (r * 1.12, h + .1), (r * 1.12, h + .3), (0, h + .3)], x, y, z, wall, n=14)
    for a in (0, .8, 1.6):
        with M.at(x + math.sin(a) * r * .98, y + h - 2.0, z + math.cos(a) * r * .98, ry=a): window(M, 0, 0, .45, 1.2, 'gothic', bars=False, f=.07)
    spire(M, x, y + h + .3, z, r * 1.05, r * 4.2, roof, 14)

def dome_awning(M, x, y, w, c):
    m = f'canvas:{c}:t'
    with M.at(x, y, 0):
        M.grid(lambda u, v: (math.cos(u * PI) * -w / 2 * math.cos(v * PI / 2) ** .8, math.sin(v * PI / 2) * w * .45 - .3, math.sin(u * PI) * w * .5 * math.cos(v * PI / 2) ** .8), 8, 4, m, two=True)
        M.grid(lambda u, v: (-math.cos(u * PI) * w / 2, -.3 - (1 - v) * (.12 + .06 * abs(math.sin(u * PI * 6))), math.sin(u * PI) * w * .5), 12, 1, m, two=True)

@bld('house', ['tudor', 'gable', 'cottage', 'villa'], relief=1, surface='wood')
def house(M, v):
    M.aoR = 2.5; M.bev = .03
    if v == 'tudor': tudor(M, 6.4, 5.6, 2, 'plaster', 'roof_tile', 'wood_painted:#7a2a24:t')
    elif v == 'gable': tudor(M, 5.6, 6.2, 2, 'plaster:#e0c8a0', 'roof_slate', 'wood_painted:#2e5a7a:t', front_gable=True, lean=-.3, door_x=-1.2)
    elif v == 'cottage': cottage(M)
    else: M.meta['surface'] = 'stone'; villa(M, 6.6, 6.2, 2, awn='#7a4a9a')

@bld('house_tall', ['tudor', 'tower', 'manor', 'crooked'], relief=1, surface='wood')
def house_tall(M, v):
    M.aoR = 3; M.bev = .03
    if v == 'tudor': tudor(M, 6., 5.6, 3, 'plaster:#ecdcc0', 'roof_tile:#8a4a3a', 'wood_painted:#3a5a3a:t', .3, True, .35)
    elif v == 'crooked': tudor(M, 5.8, 5.4, 3, 'plaster:#c8b8c8', 'roof_slate:#4a4a6a', 'wood_painted:#6a3a7a:t', .4, False, .9, 1.2)
    elif v == 'manor': M.meta['surface'] = 'stone'; villa(M, 6.6, 6.4, 3, 'roof_slate:#5a6a80', True, '#8a2a34')
    else:
        M.meta['surface'] = 'stone'; w, d, H = 6.4, 6.2, 8.4
        M.box(w + .2, .6, d + .2, m=PALE, b=.05); M.box(w, H, d, m=CREAMST, b=0); quoins(M, w, d, H)
        for y in (3.6, H - .1): M.box(w + .4, .28, d + .4, 0, y, 0, PALE, b=.05)
        def f(s, ww):
            for i, x in enumerate((-1.9, 0, 1.9)):
                if s == 'f' and i == 1: doorway(M, x, 1.4, 2.9, 'wood_painted:#2a4a6a:t', PALE, 'gothic')
                elif s != 'b': window(M, x, 1.0, 1.1, 2.1, 'arch')
                if s != 'b' or i == 1: window(M, x, 4.6, 1.0, 2.6, 'gothic')
        sides(M, w, d, f)
        for s in (-1, 1):
            balustrade(M, w, 0, H + .18, s * (d / 2 - .05))
            with M.at(ry=PI / 2): balustrade(M, d - .4, 0, H + .18, s * (w / 2 - .05))
        M.lathe([(1.7, H), (1.7, H + 2.6), (1.9, H + 2.7), (1.9, H + 3), (0, H + 3)], m=CREAMST, n=16)
        for i in range(6):
            a = i / 6 * TAU
            with M.at(math.sin(a) * 1.68, H + .9, math.cos(a) * 1.68, ry=a): window(M, 0, 0, .5, 1.3, 'arch', bars=False, f=.08)
        M.lathe([(1.9, H + 3)] + [(1.85 * math.cos(t * PI / 2) ** .8, H + 3 + 2.4 * math.sin(t * PI / 2)) for t in (.15, .3, .45, .6, .75, .9)] + [(0, H + 5.45)], m='copper:#8a5a3a:m', n=16, crease=70, keep=True)
        M.cyl(.06, 1.2, 0, H + 5.3, 0, GOLD, n=6); M.ball(.18, 0, H + 5.7, 0, GOLD, n=8)

SHOPS = {'bakery': ('sign_bread', '#c88a2a', 'plaster:#f0dcc0', 'tudor'), 'apothecary': ('sign_potion', '#6a3a9a', CREAMST, 'stone'), 'tavern': ('sign_mug', '#8a2a24', 'plaster', 'tudor'),
         'boutique': ('sign_crown', '#b04a7a', 'stucco:#ecd0c0', 'stone'), 'smithy': ('sign_sword', '#3a5a7a', 'stone_rough', 'tudor')}

@bld('shopfront', list(SHOPS), relief=1, surface='wood')
def shopfront(M, v):
    M.aoR = 2.5; M.bev = .03
    sign, c, wall, style = SHOPS[v]; w, d, g, u = 6.8, 6.2, 3.8, 3.0; paint = f'wood_painted:{c}:t'
    stone = style == 'stone'; fr = PALE if stone else BEAM; roof = 'roof_slate' if stone else 'roof_tile'
    M.box(w, g + u, d, m=wall if v != 'smithy' else 'plaster:#c8b8a0', b=0)
    if v == 'smithy': M.box(w + .06, g, d + .06, m='stone_rough', b=0)
    M.box(w + .16, .4, d + .16, m='stone_rough' if not stone else PALE, b=.03)
    M.box(w + .3, .25, d + .3, 0, g - .1, 0, fr, b=.04); M.box(w + .4, .25, d + .4, 0, g + u - .1, 0, fr, b=.04)
    with M.at(0, 0, d / 2 + (.03 if v == 'smithy' else 0)):
        doorway(M, 2.1, 1.3, 2.7, paint, fr, 'arch' if stone else 'rect')
        # display window
        with M.at(-1.0, 0, 0):
            M.box(3.6, .8, .5, 0, 0, .2, paint, b=.03); M.box(3.8, .1, .65, 0, .8, .25, fr, b=.02)
            if stone: window(M, 0, .95, 3.2, 2.2, 'rect', fr, f=.14)
            else: window(M, 0, .95, 3.3, 1.9, 'rect', paint, f=.12)
            if M.hi:
                for k in (-1, 1): M.box(.06, 1.9 if not stone else 2.2, .06, k * .85, .95, .05, fr if stone else paint, b=0)
        if stone:
            for x in (-1.9, -.1): dome_awning(M, x, 3.55, 1.8, c)
        else: awning(M, 4.2, 1.5, 3.55, 2.95, .02, c, n=8, x=-1.0)
        # fascia board
        M.box(w - .4, .5, .12, 0, g + .2, .08, paint, b=.03)
        if M.hi:
            M.box(w - .6, .04, .14, 0, g + .26, .09, GOLD, b=0); M.box(w - .6, .04, .14, 0, g + .6, .09, GOLD, b=0)
            for i in range(9): M.box(.22 + (i * 7 % 3) * .06, .2, .03, -2 + i * .5, g + .35, .15, GOLD, b=0)
        # bracket sign
        with M.at(-w / 2 + .15, g + .9, 0, ry=-PI / 2):
            M.box(1.3, .05, .05, .65, .5, 0, BLACK, b=0); M.beam((0, 0, 0), (.5, .5, 0), .03, .03, BLACK, b=0)
            M.box(.95, .8, .06, .75, -.4, 0, DARK, b=.02)
            M.card(.85, .7, .75, 0, .035, 'pic:' + sign); M.card(.85, .7, .75, 0, -.035, 'pic:' + sign, ry=PI)
            for x in (.45, 1.05): M.box(.02, .12, .02, x, .4, 0, BLACK, b=0)
        if M.hi: lantern(M, 3.1, 2.3, .2, .9)
    def f(s, ww):
        if not stone and s != 'f': framing(M, ww, g + .15, u - .25, 4, skip=(1, 2))
        if not stone and s == 'f': framing(M, ww, g + .75, u - .85, 4, skip=(0, 1, 2, 3))
        for x in ((-2.1, 0, 2.1) if s == 'f' else (0,)):
            window(M, x, g + (1.0 if not stone else .95), 1.0, 1.4 if not stone else 1.7, 'rect' if not stone else 'arch', fr, shut=None if stone or s != 'f' else paint, f=.1)
            if s in 'lr': window(M, x, 1.2, 1.1, 1.6, 'rect' if not stone else 'arch', fr, f=.1)
    sides(M, w, d, f)
    y = g + u
    if stone:
        quoins(M, w, d, y)
        # shaped parapet gable
        o = [(-w / 2, 0), (w / 2, 0), (w / 2, .8), (2.2, .9), (1.8, 1.6), (1.2, 1.9), (.8, 2.6), (0, 3.0), (-.8, 2.6), (-1.2, 1.9), (-1.8, 1.6), (-2.2, .9), (-w / 2, .8)]
        M.ext(o, .4, 0, y + .1, d / 2 - .2, wall, b=.04)
        M.tube([(a, y + .1 + b, d / 2) for a, b in o[2:]], .12, PALE, n=5)
        with M.at(0, y + .1, d / 2): window(M, 0, .7, 1.0, 1.0, 'round')
        for s in (-1, 1): M.lathe([(0, 0), (.2, 0), (.12, .2), (.25, .5), (.1, .8), (0, 1.1)], s * (w / 2 - .25), y + .9, d / 2 - .2, PALE, n=8)
        hip(M, w - .4, d - .8, 2.2, y + .2, roof, 0, z=-.3)
    else:
        with M.at(ry=PI / 2): gable(M, d, w, 3.0, y + .1, roof, 'plaster' if v == 'smithy' else wall, .4, sag=.12)
        with M.at(0, y + .1, d / 2):
            window(M, 0, .5, .9, 1.1, 'arch', BEAM, f=.1)
            if M.hi:
                for k in (-1, 1): M.box(.16, 1.9, .07, k * 1.2, 0, .03, BEAM, b=0)
        chimney(M, 2., y, -1.5, 3.4, smoke=v in ('bakery', 'smithy', 'tavern'))
        warp(M, .2, .01, 10)

# ------------------------------------------------------------------ outhouse
@bld('outhouse', ['swamp', 'plain'])
def outhouse(M, v):
    m = 'planks_worn:#6a5a44' if v == 'swamp' else 'planks:#8a6440'; w, d, h = 1.4, 1.4, 2.3
    M.box(w + .1, .12, d + .1, m=ROUGH)
    for s in (-1, 1):
        with M.at(s * w / 2, 0, 0, ry=PI / 2): planks(M, d, h + .1, .05, 6, 0, .1, 0, m, jitter=.04)
    planks(M, w, h - .1, .05, 6, 0, .1, -d / 2, m, jitter=.04)
    for s in (-1, 1): M.box(.25, h, .06, s * (w / 2 - .12), .1, d / 2, m)
    M.box(w, .25, .06, 0, h - .15, d / 2, m)
    for sx in (-1, 1):
        for sz in (-1, 1): M.box(.1, h + (.15 if sz > 0 else 0), .1, sx * w / 2, 0, sz * d / 2, ROUGH)
    M.box(w - .1, .45, .5, 0, .12, -.4, PLANK); M.cyl(.14, .01, 0, .57, -.4, 'matte:#100c08', n=10, b=0)
    moon = arc(0, 0, .13, PI * .3, PI * 1.7, 10) + arc(.07, 0, .11, PI * 1.55, PI * .45, 8)
    with M.moving('door', (-.45, 0, d / 2 + .02), axis='y', angle=-1.9):
        M.ext(rect(.9, 2.02), .05, 0, .13, d / 2 + .02, m, holes=[[(a, b + 1.65) for a, b in moon]], b=.01, grain='y')
        if M.hi:
            for i in range(1, 4): M.box(.012, 1.4, .01, -.45 + i * .225, .15, d / 2 + .047, 'matte:#1e140c', b=0)
            for y in (.4, 1.4): M.box(.86, .1, .03, 0, y, d / 2 + .06, ROUGH, b=.005)
            M.beam((-.38, .5, d / 2 + .06), (.38, 1.4, d / 2 + .06), .09, .03, ROUGH, b=0)
        M.ball(.035, .35, 1.1, d / 2 + .08, IRON, n=6)
    with M.at(0, h + .2, 0, rx=-.14):
        for i in range(7 if M.hi else 1):
            n = 7 if M.hi else 1; M.box(1.9 / n - .01, .06, 2.0 + M.rnd(-.08, .08), -.95 + (i + .5) * 1.9 / n, M.rnd(0, .02), 0, 'shingles' if v == 'plain' else WORN, b=.01)
    M.cyl(.06, .6, .4, h + .1, -.4, IRON, n=8); M.cone(.12, .1, .4, h + .72, -.4, IRON, n=8)
    if v == 'swamp':
        M.meta['moss'] = .3; warp(M, .12, .02, 2.8)
        if M.hi:
            for x, z in ((-.8, .6), (.8, .3), (-.8, -.5), (.3, -.8), (.75, -.7)): tuft(M, x, 0, z, .5, .5, 'leaf:grass:#5a7a2a:t', 2, .5)

# ------------------------------------------------------------------ towers
def tower(M, x, y, z, r, h, wall=CREAMST, roof=COPPER, sh=None, n=16, wins=3, flag=None, trim=PALE, corbel=True):
    k = r / 4
    M.lathe([(r * 1.12, 0), (r, h * .12), (r * .96, h), (r * 1.12, h + r * .18), (r * 1.12, h + r * .5), (0, h + r * .5)], x, y, z, wall, n=n, mats=[None, None, trim, trim, trim])
    if corbel and M.hi:
        c = max(8, int(n * .75))
        for i in range(c): a = i / c * TAU; M.box(r * .14, r * .22, r * .16, x + math.sin(a) * r * 1.02, y + h - r * .08, z + math.cos(a) * r * 1.02, trim, ry=a, b=0)
    for i in range(wins):
        a = i * 2.4 + x; yy = y + h * (.35 + .5 * i / max(1, wins - 1))
        with M.at(x + math.sin(a) * r * .975, yy, z + math.cos(a) * r * .975, ry=a):
            flat(M, arch(r * .22, r * .6, 4, .6), z=.03 * k + .02, m='window')
            if M.hi and k > .6: M.frame(arch(r * .3, r * .66, 4, .6), arch(r * .22, r * .6, 4, .6), .2, 0, -.05, .05, trim, b=0)
    if roof: spire(M, x, y + h + r * .5, z, r * 1.0, sh or r * 3.6, roof, n, True, flag)
    else: merlons(M, r * 1.05, y + h + r * .5, 12, trim, x, z, max(.6, k * 1.2))

@bld('keep_tower', ['spire', 'battlement', 'watch', 'dark'], relief=1, surface='stone')
def keep_tower(M, v):
    M.aoR = 4; M.bev = .05
    if v == 'watch':
        M.lathe([(4.2, 0), (3.3, 6), (3.0, 13), (3.6, 13.6), (3.6, 14.4), (0, 14.4)], m='stone_rough', n=18)
        for i in range(8): a = i / 8 * TAU; M.cyl(.2, 3.2, math.sin(a) * 3.1, 14.4, math.cos(a) * 3.1, ROUGH, n=6)
        M.lathe([(3.5, 14.4), (3.5, 15.4), (3.3, 15.4), (3.3, 14.4)], m='stone_rough', n=18)
        M.lathe([(0, 17.4), (4.6, 17.4), (3.0, 18.6), (1.2, 20.4), (0, 22)], m='thatch', n=18, crease=60)
        M.lathe([(0, 14.4), (1, 14.6), (1.3, 15.4), (0, 15.4)], m=IRON, n=10); M.mark('fire', 0, 15.4, 0, scale=1.6)
        with M.at(0, 0, 4.05): doorway(M, 0, 1.5, 2.6, OAK, 'stone_rough')
        return
    dark = v == 'dark'; wall = 'castle_stone:#6a6470' if dark else CREAMST; trim = 'stone_trim:#7a7480' if dark else PALE
    H = 14 if v == 'battlement' else 11.5
    tower(M, 0, 0, 0, 3.8, H, wall, None if v == 'battlement' else ('roof_slate:#3a3448' if dark else COPPER), 8.5, 20, 6, '#8a1a2a' if dark else '#2a4a90', trim)
    for y in (4.5, 9): M.lathe([(3.7, y), (3.9, y + .1), (3.9, y + .35), (3.6, y + .45)], m=trim, n=20)
    M.box(3.2, 4.2, 1.6, 0, 0, 3.6, wall, b=.05); M.box(3.5, .3, 1.9, 0, 4.2, 3.6, trim, b=.05)
    with M.at(0, 0, 4.4): doorway(M, 0, 1.7, 3.0, 'wood_fine:#4a2c1a', trim, 'gothic')
    if v == 'battlement':
        M.cyl(.1, 6, 0, H + 1.9, 0, ROUGH, n=6); M.mark('cloth', .1, H + 7.8, 0, kind='flag', size=[3, 2], color='#2a4a90', emblem='crown')
        with M.moving('cloth', kind='none'): M.grid(lambda u, t: (.1 + u * 3, H + 5.8 + t * 2, math.sin(u * 6) * .15 * u), 6, 1, 'linen:#2a4a90:t', two=True, wind=lambda u, t: u * 1.5, noao=True)
        turret_(M, 3.3, 8, -1.5, 1.3, 9, COPPER, wall)
    else:
        with M.at(0, 0, 3.85): shield(M, 0, 7, .1, 1.8, 'crest1' if not dark else 'crest2')

# ------------------------------------------------------------------ the far castle
@bld('castle_far', ['hill', 'plain'], noshadow=1, surface='stone')
def castle_far(M, v):
    """Fairy-tale castle for the horizon. The gate faces +Z."""
    M.aoR = 14; M.bev = 0
    wall, trim, roof = 'castle_stone:#e0d0b4:u4', 'stone_trim:#ece0c8:u4', 'roof_tile:#8a6044:u4'
    win = 'glow:#ffc070:l2.5'
    base = 0.
    if v == 'hill':
        base = 30.
        def hf(u, t):
            a = u * TAU; r = 1 - t; k = smooth(min(1, t * 2.3)); n = noise.fractal(V((math.cos(a) * 1.5 * (1 + r), math.sin(a) * 1.5 * (1 + r), r * 2)), 1, 2, 3)
            R = 78 * r * (1 + .12 * n); return (math.sin(a) * R * 1.1, -8 + (base + 8) * k + n * 7 * math.sin(min(1, t * 2.3) * PI), math.cos(a) * R * .85)
        M.grid(hf, 40, 10, 'grass:#56683a:u6')
        for i in range(7 if M.hi else 3):
            a = i * .9 + .3; p = hf((a / TAU) % 1, .22); rock(M, 10, p[0], p[1] - 3, p[2], (1.4, .9, 1), 'cliff:#9a8c78:u2', seed=i, sub=2)
        for i in range(70 if M.hi else 20):
            a = M.rnd(0, 1); t = M.rnd(.1, .42); p = hf(a, t)
            if abs(p[0]) < 10 and p[2] > 0: continue
            s = M.rnd(3, 5.5)
            if i % 4 == 0: M.lathe([(0, 0), (s * .4, s * .6), (s * .3, s * 1.8), (0, s * 3)], p[0], p[1] - 1, p[2], 'leaves:#34482c:u3', n=6)
            else: M.blob(s, p[0], p[1] + s * .5, p[2], 'leaves:' + M.pick(['#46602e', '#566a32', '#3e5630']) + ':t:u3', sq=(1, .85, 1), amp=.25, sub=2 if M.hi else 1)
        # winding road
        M.grid(lambda u, t: V(hf(.06 * math.sin(t * 7) + (u - .5) * .012, lerp(.02, .43, t))) + V((0, .8, 0)), 1, 14, 'dirt:#b8a080:u3', two=True)
    def W(x, y, z, w, h, a=0, kind=.5):
        with M.at(x, y, z, ry=a): flat(M, arch(w, h, 3, kind), z=.15, m=win if M.r.random() < .6 else 'gloss:#3a3440', noao=True)
    def T(x, z, r, h, sh=None, flag=None, y=0):
        y += base
        M.lathe([(r * 1.1, -6), (r, h * .2), (r, h), (r * 1.15, h + r * .25), (r * 1.15, h + r * .6), (0, h + r * .6)], x, y, z, wall, n=14, mats=[None, None, trim, trim, trim])
        for i in range(3 if M.hi else 1):
            a = (i - 1) * 1.1; W(x + math.sin(a) * r, y + h * (.55 + .2 * (i % 2)), z + math.cos(a) * r, r * .3, r * .8, a)
        spire(M, x, y + h + r * .6, z, r * 1.05, (sh or r * 4.5) * .9, roof, 14, M.hi, flag)
    def block(x, z, w, h, d, rh=0, rows=2, y=0):
        y += base; M.box(w, h + 6, d, x, y - 6, z, wall, b=0); M.box(w + 1.2, 1.2, d + 1.2, x, y + h - .6, z, trim, b=0)
        if rh: hip(M, w, d, rh, y + h + .6, roof, .6, x, z)
        n = max(1, int(w / 6))
        for r in range(rows):
            for i in range(n): W(x - w / 2 + (i + .5) * w / n, y + h * (.25 + .4 * r) if rows > 1 else y + h * .4, z + d / 2, 2.2, min(6, h * .28))
        if M.hi and not rh:
            for i in range(int(w / 3)): M.box(1.6, 1.8, 1, x - w / 2 + 1.5 + i * 3, y + h + .6, z + d / 2, trim, b=0)
    # curtain and gate front
    block(0, 14, 64, 16, 10, 0, 1); block(-30, -4, 8, 14, 40, 0, 0); block(30, -4, 8, 14, 40, 0, 0); block(0, -24, 64, 16, 8, 0, 0)
    for x in (-9, 0, 9):
        with M.at(x, base, 19.2):
            flat(M, arch(7, 10, 6), m='matte:#3a2e2a'); M.frame(arch(8.6, 10.8, 6), arch(7, 10, 6), 1.2, m=trim, b=0)
    # central palace
    block(0, 0, 40, 30, 20, 9, 2); block(0, 6, 14, 40, 12, 0, 2)
    with M.at(0, base + 40, 12):
        o = [(-7, 0), (7, 0), (7, 4), (5, 5), (5, 9), (3, 10), (3, 14), (0, 19), (-3, 14), (-3, 10), (-5, 9), (-5, 5), (-7, 4)]; M.ext(o, 2, 0, 0, -1, wall, b=0)
        flat(M, circle(2.2, 12, 0, 6), z=.2, m='stained_glass:u2')
        for s in (-1, 1): spire(M, s * 7, 3, -1, .9, 7, trim, 6, False); spire(M, s * 5, 8, -1, .8, 6, trim, 6, False)
        spire(M, 0, 18, -1, .9, 7, trim, 6, False)
        for s in (-1, 1): flat(M, arch(4, 9, 4), s * 3.2, -14, .3, f'velvet:{RED}')
    block(0, -12, 22, 44, 16, 10, 2)
    T(0, -12, 6, 56, 26, '#2a4a90')
    for s in (-1, 1):
        T(s * 20, 10, 4.2, 36, 20, '#2a4a90'); T(s * 32, 16, 4.6, 26, 16); T(s * 32, -24, 4, 28, 15); T(s * 12, -18, 3.4, 50, 17); T(s * 13, 20, 2.6, 22, 11)
        T(s * 44, 4, 3, 18, 12); block(s * 38, 4, 12, 11, 6, 0, 0)
        T(s * 24, -8, 3, 40, 14)

# ------------------------------------------------------------------ ship
def cog(M):
    """A single-masted cog with one great square sail. Deck at y = 0, waterline at y = -3, stern deck at y = 2.4."""
    L, B = 24., 4.2
    hullm, dark, carved, rope = 'planks:#8a6040', 'timber:#6a4a30', 'wood_carved:#8a6040', 'rope:#7a6448'
    T = lambda z: (z + L / 2) / L
    def half(t): return B * (lerp(.62, 1, smooth(t / .4)) if t < .5 else max(.0, 1 - ((t - .5) / .5) ** 2) ** .7)
    def sheer(t): return 1.1 + 1.6 * max(0, (t - .6) / .4) ** 2 + .5 * max(0, (.3 - t) / .3)
    def keel(t): return -5.2 + 4.6 * max(0, (t - .72) / .28) ** 2 + 2.2 * max(0, (.15 - t) / .15)
    def P(t, a, off=0.):
        z = (t - .5) * L; w = half(t) + off; s = abs(a); ang = s * PI / 2
        x = math.copysign(w * math.sin(ang) ** .55, a); y = lerp(sheer(t), keel(t), math.cos(ang) ** 1.7)
        return (x, y, z - (1 - s) * 2.2 * max(0, (t - .75) / .25))
    n, k = (28, 8) if M.hi else (14, 5)
    S = M.grid(lambda u, t: P(t, u * 2 - 1), k * 2, n, hullm, uvk=(14, L)); S.f = [tuple(reversed(f)) for f in S.f]; S.uv = [(b, a) for a, b in S.uv]
    for sg in (-1, 1):
        M.grid(lambda u, t, sg=sg: (lambda p: (p[0] - sg * .2, lerp(-.2, p[1], u), p[2]))(P(lerp(.02, .97, t), sg)), 1, n, 'planks:#5e4028', two=True)
        M.tube([P(i / n, sg) for i in range(n + 1)], .17, dark, n=5)
        for a in (.9, .8, .7): M.tube([P(i / n, sg * a, .06) for i in range(n)], .1, dark, n=4)
        if M.hi:
            for i in range(9):
                t = .22 + i * .065; p = V(P(t, sg * .85, .1)); M.box(.3, .3, .3, p.x, p.y, p.z, dark, c=True, b=.03)
    M.add([P(0, lerp(-1, 1, i / 12)) for i in range(13)], [tuple(range(13))], hullm, two=True, smooth=False)
    D = M.grid(lambda u, t: (lambda tt: ((u * 2 - 1) * (half(tt) * .97 - .15), 0, (tt - .5) * L))(lerp(.01, .97, t)), 2, n, 'deck', uvk=(8, L))
    D.f = [tuple(reversed(f)) for f in D.f]; D.uv = [(b, a) for a, b in D.uv]
    # stem post curling up at the bow
    M.tube([(0, -1.5, L / 2 - 2.4), (0, 1, L / 2 - .3), (0, 3.2, L / 2 + .5), (0, 4.6, L / 2 + .3)], [.3, .3, .26, .16], dark, n=6, res=8)
    # stern castle: a boxy overhanging deck with carved panels
    zc, zs, Y, hw, hs = -6.5, -13., 2.4, 3.9, 3.3
    M.slab([(-3.3, -zc), (3.3, -zc), (2.6, L / 2), (-2.6, L / 2)], Y - .25, 0, 0, 0, hullm, b=0)
    M.slab([(-hw, -zc), (hw, -zc), (hs, -zs), (-hs, -zs)], .3, 0, Y - .3, 0, dark, b=.04)
    M.slab([(-hw + .1, -zc + .1), (hw - .1, -zc + .1), (hs - .1, -zs - .1), (-hs + .1, -zs - .1)], .02, 0, Y - .02, 0, 'deck', b=0)
    with M.at(0, 0, zc):
        doorway(M, 0, 1.2, 1.95, DARK, dark, 'arch', step=False)
        for s in (-1, 1):
            window(M, s * 1.5, .9, .6, .7, 'rect', dark, f=.08)
            for i in range(6 if M.hi else 1): M.box(.8, .08 if M.hi else Y, .32 if M.hi else 2, s * 2.7, (i * .4) if M.hi else 0, 2. - i * .34 if M.hi else 1, PLANK, b=0)
    def rail(a, b, bays):
        a, b = V((a[0], Y, a[1])), V((b[0], Y, b[1])); d = b - a; ln = d.length; yaw = math.atan2(-d.z, d.x)
        with M.at(a.x, Y, a.z, ry=yaw):
            w = ln / bays
            M.box(ln + .2, .16, .3, ln / 2, .95, 0, dark, b=.03); M.box(ln, .14, .24, ln / 2, 0, 0, dark, b=.02)
            for i in range(bays + 1): M.box(.2, 1.2, .24, i * w, -.1, 0, dark, b=.03); M.box(.16, .7, .2, i * w, -.95, 0, dark, b=0, taper=1.3)
            for i in range(bays):
                M.box(w - .2, .62, .1, (i + .5) * w, .14, 0, carved, b=0)
                if M.hi: M.ext(arch(w * .45, .45, 5, .5), .14, (i + .5) * w, .22, 0, dark, b=0)
    rail((hs, zs), (-hs, zs), 5); rail((hw, zc), (hs, zs), 5); rail((-hs, zs), (-hw, zc), 5)
    rail((-hw, zc), (-3.1, zc), 1); rail((-2.2, zc), (2.2, zc), 4); rail((3.1, zc), (hw, zc), 1)
    for i in range(6):
        x = lerp(-hs, hs, i / 5); M.beam((x * .78, .6, -L / 2 + .2), (x, Y - .25, zs + .15), .18, .2, dark, b=0)
    for s in (-1, 1):
        for i in range(5):
            z = lerp(zc - .5, -L / 2 + .3, i / 4); x = lerp(hw, hs, (zc - z) / (zc - zs)); M.beam((s * (x - .9), .7, z), (s * (x - .1), Y - .25, z), .18, .2, dark, b=0)
        M.box(.24, 1.5, .24, s * hs, Y, zs, dark, b=.03); M.cyl(.3, .5, s * (hs + .3), Y + .85, zs, 'rope:#8a7050', rx=0, rz=PI / 2, n=10, c=True)
        lantern(M, s * hs, Y + 1.5, zs, 1.8); lantern(M, s * (hs + .35), Y - .5, zs - .1, 1.6)
        M.box(.5, .06, .06, s * (hs + .2), Y + .4, zs - .1, IRON, b=0)
    M.mark('light', 0, Y + 1.8, zs - .8, intensity=8, range=9, color='#ffb060', night=True)
    M.mark('stern', 0, Y, -10, info=1)
    M.ext([(0, -5), (1.4, -5), (1.1, -1.5), (.4, 1.2), (0, 1.2)], .3, 0, 0, -L / 2, dark, ry=PI / 2, b=.03)
    # mast, crow's nest and pennant
    z, H = 1.5, 25.
    M.cyl(.42, H, 0, 0, z, 'timber:#5a3c28', r2=.16, n=12); M.cyl(.7, .5, 0, 0, z, dark, n=10)
    if M.hi:
        for y in (1.2, 3, 6, 9, 12, 15, 18): M.cyl(lerp(.42, .16, y / H) + .04, .25, 0, y, z, rope, n=12, b=0)
    M.lathe([(0, 20.2), (.5, 20.2), (1.3, 20.8), (1.45, 21.9), (1.3, 21.9), (1.15, 20.9), (0, 20.9)], 0, 0, z, dark, n=12)
    M.grid(lambda u, t: (math.sin(u * 6) * .2, H - .2 - t * 1.1 * (1 - u * .9) - u * .5, z - u * 4.5), 6, 1, 'linen:#8a2a24:t', two=True, wind=lambda u, t: u * 1.5, noao=True)
    # one great square sail
    yy, ww, hh = 19.4, 14.5, 14.4
    M.tube([(-ww / 2 - .8, yy, z + .6), (0, yy, z + .6), (ww / 2 + .8, yy, z + .6)], [.12, .26, .12], 'timber:#5a3c28', n=8)
    def sf(u, t):
        q = 1 - t; x = (u - .5) * 2
        return V((x * ww / 2 * (1 + .1 * q), yy - .15 - q * hh + 1.1 * (1 - x * x) * q ** 3, z + .75 + (1 - x * x * .8) * math.sin(min(1, q * .85 + .08) * PI * .92) * 2.6 + q * .8))
    wind = lambda u, t: .5 * math.sin(u * PI) * (1 - t)
    M.grid(sf, 14, 12, 'sail:#d8c8a8:u1.5', two=True, wind=wind, noao=True)
    for e in (0, 1):
        E = M.tube([sf(e, i / 8) for i in range(9)], .06, rope, n=4, noao=True); E.wind = [0.] * len(E.v)
    if M.hi:
        for i in range(1, 7):  # seams between the cloths
            u = i / 7; M.grid(lambda a, t, u=u: sf(u + (a - .5) * .004, t) + V((0, 0, -.03)), 1, 12, 'sail:#c8b898', two=True, wind=lambda a, t, u=u: wind(u, t), noao=True)
        for u, t, s in ((.25, .7, .06), (.7, .4, .05), (.4, .25, .04)):
            M.grid(lambda a, b, u=u, t=t, s=s: sf(u + (a - .5) * s * 1.6, t + (b - .5) * s * 1.6) + V((0, 0, -.04)), 2, 2, 'sail:#ccbc9c', two=True, wind=lambda a, b, u=u, t=t: wind(u, t), noao=True)
    for e in (0, 1):
        c = sf(e, 0); sg = 1 if e else -1; M.rod(c, (sg * 3.6, 1.2, -3.5), .05, rope, n=4)
        M.rod((sg * ww / 2, yy, z + .6), (0, 23.5, z), .04, rope, n=3)
    # shrouds strung with blocks
    for sg in (-1, 1):
        for i in range(3 if M.hi else 2):
            a, b = V((sg * 3.7, 1.3, -4.5 + i * 1.6)), V((sg * .35, 20.3, z)); M.rod(a, b, .05, rope, n=4)
            if M.hi and i == 0:
                for j in range(9):
                    p = a.lerp(b, .12 + j * .09); M.ball(.2, p.x, p.y, p.z, 'wood_fine:#5a3a22', sq=(1, 1.5, 1), n=6)
        if M.hi:
            for j in range(14):
                t = .06 + j * .06; M.rod(V((sg * 3.7, 1.3, -4.5)).lerp(V((sg * .35, 20.3, z)), t), V((sg * 3.7, 1.3, -1.3)).lerp(V((sg * .35, 20.3, z)), t), .025, rope, n=3)
    M.rod((0, 23, z), (0, 4.4, L / 2 + .3), .06, rope, n=4); M.rod((0, 23, z), (0, Y + 1, zs + 3), .05, rope, n=4)
    if M.hi:
        M.box(2.4, .3, 2.4, 0, 0, -2.5, dark); M.box(2, .32, 2, 0, 0, -2.5, 'matte:#1e140c', b=0)
        for i in range(5): M.box(2, .34, .1, 0, 0, -3.3 + i * .4, dark, b=0)
        barrel(M, 2.4, 0, 5, cheap=True); barrel(M, 2.9, 0, 4.2, cheap=True); barrel(M, -2.6, 0, -4.8, cheap=True)

@bld('ship', ['galleon', 'pirate', 'furled', 'cog'], surface='wood', r=3)
def ship(M, v):
    """Deck at y = 0, waterline at y = -3, bow toward +Z."""
    M.aoR = 4; M.ground = False; M.bev = .04
    if v == 'cog': return cog(M)
    pir = v == 'pirate'; L, B = 28., 4.4
    hullm = 'planks:#4a3428' if pir else 'planks:#8a5a34'; trim = 'wood_painted:#6a1a1a:t' if pir else 'wood_painted:#2a4a7a:t'; gold = BRASS if pir else GOLD
    def half(t):  # t 0 stern .. 1 bow
        return B * (lerp(.72, 1, smooth(t / .35)) if t < .5 else max(.0, 1 - ((t - .5) / .5) ** 2.2) ** .75)
    def sheer(t): return .9 + 1.2 * max(0, (t - .7) / .3) ** 2 + .6 * max(0, (.3 - t) / .3)
    def keel(t): return -5.5 + 4.5 * max(0, (t - .75) / .25) ** 2 + 2.5 * max(0, (.12 - t) / .12)
    def P(t, a, off=0.):  # a -1..1 across the section
        z = (t - .5) * L; w = half(t) + off; top, bot = sheer(t), keel(t); s = abs(a); ang = s * PI / 2
        x = math.copysign(w * math.sin(ang) ** .6, a); y = lerp(top, bot, math.cos(ang) ** 1.6)
        x *= 1 - .06 * max(0, (s - .85) / .15)
        return (x, y, z - (1 - s) * 1.5 * max(0, (t - .8) / .2))
    n, k = (28, 8) if M.hi else (14, 5)
    S = M.grid(lambda u, t: P(t, u * 2 - 1), k * 2, n, hullm, uvk=(14, L)); S.f = [tuple(reversed(f)) for f in S.f]
    S.uv = [(b, a) for a, b in S.uv]
    # inner bulwark
    for sg in (-1, 1):
        M.grid(lambda u, t, sg=sg: (lambda p: (p[0] - sg * .2, lerp(-.2, p[1], u), p[2]))(P(lerp(.02, .97, t), sg)), 1, n, 'planks:#6a4a30', two=True)
        M.tube([P(i / n, sg) for i in range(n + 1)], .16, 'timber:#4a3020', n=5)
        for a, mm, r in ((.86, trim, .14), (.74, gold, .08)):
            M.tube([P(i / n, sg * a, .05) for i in range(n)], r, mm, n=4)
        if M.hi:
            for i in range(7):
                t = .25 + i * .075; p = V(P(t, sg * .8, .02))
                with M.at(p.x, p.y, p.z, ry=sg * PI / 2): M.box(.7, .6, .1, 0, -.3, 0, 'matte:#1a120c', b=0); M.box(.8, .08, .7, 0, .35, .3, trim, rx=-.5, b=0)
    # transom
    ring_ = [P(0, lerp(-1, 1, i / 12)) for i in range(13)]
    M.add(ring_, [tuple(range(13))], hullm, two=True, smooth=False)
    # deck
    M.grid(lambda u, t: (lambda tt: ((u * 2 - 1) * (half(tt) * .95 - .1), 0, (.5 - lerp(.01, .97, t)) * -L))(lerp(.01, .97, t)), 2, n, 'deck', uvk=(8, L))
    D = M.pieces[-1]; D.f = [tuple(reversed(f)) for f in D.f]; D.uv = [(b, a) for a, b in D.uv]
    # stern castle
    zc = -9.; hw = half((zc + L / 2) / L) * .93; hs = half(0) * .93
    M.slab([(-hw, -zc), (hw, -zc), (hs, L / 2), (-hs, L / 2)], 3.0, 0, 0, 0, hullm, b=0)
    M.slab([(-hw - .2, -zc - .2), (hw + .2, -zc - .2), (hs + .2, L / 2 + .3), (-hs - .2, L / 2 + .3)], .2, 0, 3.0, 0, 'deck', b=0)
    with M.at(0, 0, zc):
        doorway(M, 0, 1.2, 2.2, DARK, gold, 'arch', step=False)
        for s in (-1, 1):
            window(M, s * 1.7, 1.1, .8, .9, 'rect', gold, f=.08)
            for i in range(8 if M.hi else 1): M.box(.9, .1 if M.hi else 3, .35 if M.hi else 2.6, s * (hw - .6), (i * .375) if M.hi else 0, 2.6 - i * .33 if M.hi else 1.3, PLANK, b=0)
    for s in (-1, 1):
        M.beam((s * (hw + .1), 4.1, zc), (s * (hs + .1), 4.1, -L / 2 - .2), .14, .14, gold, b=0)
        for i in range(9 if M.hi else 3):
            t = i / (8 if M.hi else 2); M.box(.1, 1, .1, s * lerp(hw + .1, hs + .1, t), 3.15, lerp(zc, -L / 2 - .2, t), 'timber:#4a3020', b=0)
    M.beam((-hw, 4.1, zc + .1), (hw, 4.1, zc + .1), .14, .14, gold, b=0)
    with M.at(0, 0, -L / 2 - .05, ry=PI):
        M.box(hs * 2 + .6, 1.3, .3, 0, 3.0, .1, 'wood_carved', b=.05); M.box(hs * 2 + .8, .15, .45, 0, 4.3, .1, gold, b=0); M.box(hs * 2 + .6, .15, .4, 0, 2.9, .1, gold, b=0)
        shield(M, 0, 3.65, .3, 1.2, 'crest2' if not pir else 'crest3')
        for i in range(4): window(M, (i - 1.5) * 1.25, 1.0, .8, 1.3, 'arch', gold, f=.1)
        for s in (-1, 1): lantern(M, s * hs, 4.4, .1, 2.2, gold)
    M.box(.3, 6, 1.2, 0, -5, -L / 2 - .3, 'timber:#4a3020')
    # forecastle
    zf = 9.5; o = [(half((z + L / 2) / L) * .93, -z) for z in [lerp(zf, 13.3, i / 5) for i in range(6)]]
    M.slab([(-x, y) for x, y in reversed(o)] + o, 1.6, m=hullm, b=0); M.slab([(-x, y) for x, y in reversed(o)] + o, .15, 0, 1.6, 0, 'deck', b=0)
    M.rod((0, 1.5, 11), (0, 5, 20), .3, 'timber:#5a3c28', r2=.12, n=8)
    if not pir: M.ball(.5, 0, .6, 14.1, GOLD, sq=(.8, 1.4, 1), n=8)
    # masts and sails
    sailm = 'sail:#4a403c' if pir else 'sail'
    masts = [(2., 24., 1.), (8., 19., .8), (-6.5, 17., .7)]
    for mi, (z, H, s) in enumerate(masts):
        M.cyl(.38 * s + .05, H, 0, 0, z, 'timber:#5a3c28', r2=.15, n=10)
        M.cyl(1.3 * s, .2, 0, H * .62, z, PLANK, n=10); M.lathe([(1.3 * s, H * .62), (1.4 * s, H * .62 + .9)], 0, 0, z, 'timber:#5a3c28', n=10, two=True)
        for j, (yy, ww, hh) in enumerate(((H * .58, 13 * s, H * .36), (H * .9, 9 * s, H * .24))):
            M.rod((-ww / 2 - .5, yy, z + .5), (ww / 2 + .5, yy, z + .5), .16 * s + .04, 'timber:#5a3c28', n=6)
            if v == 'furled': M.tube([(-ww / 2, yy - .25, z + .6), (0, yy - .4, z + .6), (ww / 2, yy - .25, z + .6)], [.2, .4, .2], sailm, n=8, res=6); continue
            def sf(u, t, yy=yy, ww=ww, hh=hh, z=z):
                q = 1 - t; return ((u - .5) * ww * (1 + .08 * q), yy - q * hh + .5 * math.sin(u * PI) * q * q, z + .6 + math.sin(u * PI) * math.sin(min(1, q * .8 + .1) * PI * .95) * ww * .13 + q * .6)
            M.grid(sf, 10, 6, sailm, two=True, wind=lambda u, t: .5 * math.sin(u * PI) * (1 - t), noao=True)
            if mi == 0 and j == 0:
                if pir:
                    c = V(sf(.5, .5)) + V((0, 0, .25)); M.ball(1.3, c.x, c.y + .6, c.z, 'matte:#e8e0d0', sq=(1, 1, .15), n=12, noao=True); M.box(1.3, .8, .2, c.x, c.y - 1.1, c.z, 'matte:#e8e0d0', b=0)
                    for e in (-1, 1): M.ball(.35, c.x + e * .5, c.y + .6, c.z + .15, 'matte:#1a1a1a', sq=(1, 1, .3), n=8, noao=True); M.box(5, .4, .1, c.x, c.y - .2, c.z - .12, 'matte:#e8e0d0', rz=e * .6, c=True, b=0)
                else:
                    for e in (-1, 1): M.grid(lambda u, t, e=e: V(sf(.5 + e * .44 + (u - .5) * .06, t)) + V((0, 0, .04)), 1, 6, 'sail:#c8a040', two=True, wind=lambda u, t: .5 * .2 * (1 - t), noao=True)
                    pic_poly(M, circle(2.2, 20), 4.4, 4.4, 0, sf(.5, .5)[1], sf(.5, .5)[2] + .12, 'crest2')
        M.grid(lambda u, t, z=z, H=H: (math.sin(u * 6) * .15, H - .2 - t * 1.0 * (1 - u * .9) - u * .45, z - u * 4), 6, 1, f'linen:{"#1a1a1a" if pir else "#2a4a90"}:t', two=True, wind=lambda u, t: u * 1.5, noao=True)
        # shrouds
        for sg in (-1, 1):
            for i in range(3 if M.hi else 1):
                zz = z - 1.5 + i * .9; w0 = half((zz + L / 2) / L)
                M.rod((sg * w0, 1, zz), (sg * .4, H * .62, z), .04, 'rope:#6a5a48', n=3)
            if M.hi and mi == 0:
                for r in range(10):
                    t = .08 + r * .085; w0 = half((z + L / 2) / L); y = lerp(1, H * .62, t); x = sg * lerp(w0, .4, t)
                    M.rod((x, y, lerp(z - 1.5, z, t)), (x, y, lerp(z + .3, z, t)), .025, 'rope:#6a5a48', n=3)
    for a, b in (((0, 24, 2), (0, 19, 8)), ((0, 19, 8), (0, 5, 20)), ((0, 17, -6.5), (0, 22, 2)), ((0, 17, -6.5), (0, 4, -14))): M.rod(a, b, .04, 'rope:#6a5a48', n=3)
    if v != 'furled':
        M.add([(0, 15, 8.6), (0, 5.2, 19), (0, 5, 11.5), (.8, 8, 13)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], sailm, two=True, noao=True)
    if M.hi:
        M.box(2.4, .25, 2.4, 0, 0, -2.5, 'timber:#4a3020'); M.cyl(.5, 1, 0, 0, 5.5, OAK, n=10)
        for i in range(4): a = i * PI / 4; M.box(2.4, .08, .08, 0, .85, 5.5, OAK, ry=a, b=0)
