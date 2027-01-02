"""Furnishings of Solomon's temple and the Standard TempleOS PC."""
from kit import *

G = GOLD; G2 = GOLD2; GP = GOLD.but(r=.18, d=1)
FLAME = S('#ffb050', .5, e=6)
OLIVEW = S('#8a6a40', .5, d=3, v=.12)

def feather(L, W, th=.02):
    return loft([ring((0, 0, 0), W * .3, th, 6, 'y'), ring((0, L * .3, 0), W, th, 6, 'y'), ring((0, L * .75, 0), W * .85, th * .7, 6, 'y'), ring((0, L, 0), W * .1, th * .3, 6, 'y')])

def wingfan(m, o, sx, span, surf, lift=.5, fwd=0., rows=3, n=11, curl=.0):
    """layered feathered wing reaching out along sx*x"""
    o = Vector(o)
    arm = lambda t: o + Vector((sx * span * t, span * (lift * math.sin(t * PI * .75)) - span * curl * t * t, span * fwd * t * t))
    m.add(sweep([arm(t) for t in (0, .25, .5, .75, .95)], [span * .06, span * .05, span * .04, span * .025, span * .01], 8), surf)
    for r in range(rows):
        k = n - r * 2; ln = (.62, .36, .2)[r]
        for i in range(k):
            t = .08 + .9 * i / (k - 1); p = arm(t) + Vector((0, 0, span * .012 * r + (i % 2) * span * .006))
            ang = (.15 + 1.25 * t ** 1.3)  # 0 = down, 1.57 = outward
            d = Vector((sx * math.sin(ang), -math.cos(ang), fwd * t * .8)).normalized()
            L = span * ln * (.75 + .35 * math.sin(t * PI * .8)); Wd = span * (.055 - r * .008)
            f = feather(L, Wd, span * .012)
            # keep the flat of the feather facing z
            zax = Vector((0, 0, 1)); xax = d.cross(zax).normalized(); zax = xax.cross(d)
            mm = Matrix((xax, d, zax)).transposed().to_4x4(); mm.translation = p
            m.add(f, surf.but(c=tuple(c * (.9 + .1 * ((i * 7) % 3) / 2) for c in surf.c)), mm, sharp=80)

def figure(h=1.0, arms='down', detail=4000):
    """robed statue body, 1.8 units tall before scaling"""
    s = h
    P = lambda x, y, z: (x * s, y * s, z * s)
    B = [hull([(0, .3 * s, .24 * s), (.5 * s, .23 * s, .18 * s), (1.0 * s, .17 * s, .13 * s), (1.3 * s, .19 * s, .13 * s), (1.45 * s, .21 * s, .11 * s), (1.52 * s, .08 * s, .07 * s)], 20, ax='y'),
         limb([P(0, 1.48, 0), P(0, 1.6, .01)], [.055 * s, .05 * s]), blob(P(0, 1.68, .015), .105 * s, (.85, 1.1, 1)), blob(P(0, 1.62, .05), .07 * s, (.9, 1, 1)),
         blob(P(0, 1.665, .118), .018 * s, (.8, 1.4, 1)), blob(P(0, 1.72, -.03), .118 * s, (.95, 1, 1.05)), limb([P(0, 1.7, -.07), P(0, 1.5, -.1)], [.1 * s, .08 * s])]
    for sx in (1, -1):
        sh = P(sx * .2, 1.43, 0)
        if arms == 'down': pts = [sh, P(sx * .26, 1.15, .02), P(sx * .27, .9, .08)]
        elif arms == 'pray': pts = [sh, P(sx * .24, 1.18, .08), P(sx * .04, 1.3, .24)]
        else: pts = [sh, P(sx * .36, 1.25, .12), P(sx * .42, 1.3, .38)]
        B.append(limb(pts, [.065 * s, .055 * s, .04 * s])); B.append(blob(pts[-1], .045 * s))
    bm = fuse(B, .014 * s, detail * 2, 4)
    def fold(v):
        if v.y < 1.0 * s:
            a = math.atan2(v.x, v.z); k = 1 + .07 * math.sin(a * 11 + v.y / s * 2) * (1 - v.y / s)
            v.x *= k; v.z *= k
        return v
    deform(bm, fold); return decimate(bm, detail)

def cherub():
    """ten cubits high, wings of five cubits touching wall and wing"""
    m = Model('cherub', sharp=70)
    m.add(figure(2.4, 'pray', 6000), G, p=(0, .5, 0))
    m.add(lathe([(1.1, 0), (1.1, .2), (.95, .3), (.9, .45), (.8, .5)], 8), G2, sharp=30)
    for sx in (1, -1): wingfan(m, (sx * .3, 3.9, -.3), sx, 2.9, G, .32, .05, 3, 13)
    return m

def ark():
    m = Model('ark'); L, Wd, H = 1.25 * 1.4, .75 * 1.4, .75 * 1.4; y0 = .25
    m.add(box(L, H, Wd, .02, 2), G, p=(0, y0 + H / 2, 0))
    for y in (y0 + .04, y0 + H - .04): m.add(box(L + .08, .08, Wd + .08, .02), GP, p=(0, y, 0))
    m.add(box(L + .12, .06, Wd + .12, .02), GP, p=(0, y0 + H + .03, 0))
    for i in range(24):  # crown moulding
        t = i / 24; per = 2 * (L + Wd); d = t * per
        if d < L: x, z = -L / 2 + d, Wd / 2
        elif d < L + Wd: x, z = L / 2, Wd / 2 - (d - L)
        elif d < 2 * L + Wd: x, z = L / 2 - (d - L - Wd), -Wd / 2
        else: x, z = -L / 2, -Wd / 2 + (d - 2 * L - Wd)
        m.add(ball(.035, 6, 4), GP, p=(x * 1.04, y0 + H - .12, z * 1.06))
    for sz in (1, -1):
        for i in range(3): m.add(box(L * .26, H * .55, .03, .012), G2, p=((i - 1) * L * .31, y0 + H * .48, sz * Wd / 2))
        m.add(rod((-L * 1.25, y0 + .15, sz * (Wd / 2 + .07)), (L * 1.25, y0 + .15, sz * (Wd / 2 + .07)), .035, 10), GP)
        for sx in (1, -1): m.add(torus(.06, .018, 12, 6), GP, p=(sx * L * .4, y0 + .15, sz * (Wd / 2 + .07)), r=(0, 0, PI / 2))
    for sx in (1, -1):
        for sz in (1, -1): m.add(box(.12, y0 + .02, .12, .02), G2, p=(sx * (L / 2 - .06), y0 / 2, sz * (Wd / 2 - .06)))
        top = y0 + H + .06
        m.push(M((sx * L * .36, top, 0), (0, -sx * PI / 2, 0)))
        m.add(figure(.42, 'pray', 1500), GP, sharp=70)
        for k in (1, -1): wingfan(m, (k * .06, .6, -.05), k, .75, GP, .55, .75, 2, 8)
        m.pop()
    return m

def menorah():
    m = Model('menorah'); lights = []
    m.add(lathe([(.32, 0), (.32, .06), (.22, .12), (.2, .25), (.1, .32), (.05, .45), (.07, .5), (.04, .56), (.035, 1.75)], 12), G)
    for y in (.7, .95, 1.2, 1.45): m.add(lathe([(.035, y - .06), (.07, y - .02), (.075, y + .02), (.035, y + .05)], 10), GP)
    def cup(x, y):
        m.add(lathe([(.02, y - .1), (.05, y - .05), (.04, y - .02), (.08, y + .04), (.085, y + .07), (.06, y + .06)], 10), GP, p=(x, 0, 0))
        m.add(lathe([(0, y + .06), (.025, y + .1), (.015, y + .15), (0, y + .2)], 6), FLAME, p=(x, 0, 0)); lights.append([round(x, 3), y + .12, 0])
    top = 1.8; cup(0, top)
    for i in (1, 2, 3):
        R = .17 * i
        for sx in (1, -1):
            pts = [(sx * R * math.sin(a), top - .1 - R + R * (1 - math.cos(a)) , 0) for a in [k * PI / 2 / 8 for k in range(9)]]
            m.add(tube(pts, .022, 6), G); cup(sx * R, top)
            for a in (.6, 1.1): m.add(ball(.04, 8, 6), GP, p=(sx * R * math.sin(a), top - .1 - R * math.cos(a), 0))
    m.meta['lights'] = lights
    return m

def pillar():
    """Jachin and Boaz: bronze, with lily capitals, nets and pomegranates"""
    m = Model('pillar'); R, H = 1.0, 9.0
    m.add(lathe([(1.5, 0), (1.5, .5), (1.3, .6), (1.3, .8), (1.15, .9)], 24), STONE)
    m.add(torus(1.08, .14, 28, 8), BRONZE, p=(0, 1.0, 0))
    def shaft(u, v):
        a = u * 2 * PI; r = R * (1 - .1 * v) - .035 * abs(math.sin(a * 10)); return (r * math.sin(a), 1 + v * H, r * math.cos(a))
    bm = grid(80, 6, shaft); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); m.add(bm, BRONZE, sharp=60)
    y = 1 + H
    m.add(lathe([(.9, y), (1.0, y + .1), (1.0, y + .2), (1.25, y + .7), (1.35, y + 1.2), (1.2, y + 1.7), (1.0, y + 1.9), (1.05, y + 2.0), (1.5, y + 2.6), (1.6, y + 2.8), (0, y + 2.8)], 28), BRONZE)
    for i in range(16):  # network
        for d in (1, -1):
            pts = []
            for k in range(7):
                t = k / 6; a = i * 2 * PI / 16 + d * t * .8; yy = y + .25 + t * 1.6; r = 1.05 + .33 * math.sin(t * PI) + .03
                pts.append((r * math.sin(a), yy, r * math.cos(a)))
            m.add(tube(pts, .025, 4, cap=False), G2)
    for row, (yy, r) in enumerate(((y + .45, 1.2), (y + 1.6, 1.3))):
        for i in range(20):
            a = (i + row * .5) * 2 * PI / 20; m.add(ico(.1, 1), G, p=(r * math.sin(a), yy, r * math.cos(a)))
    for i in range(12):  # lily petals
        a = i * 2 * PI / 12; d = Vector((math.sin(a), 0, math.cos(a)))
        m.add(sweep([d * 1.0 + Vector((0, y + 1.95, 0)), d * 1.35 + Vector((0, y + 2.4, 0)), d * 1.75 + Vector((0, y + 2.75, 0)), d * 1.95 + Vector((0, y + 2.65, 0))], [.12, .22, .16, .03], 6, 3, flat=.3, up=tuple(d)), G)
    return m

def sea():
    """the molten sea on twelve oxen"""
    m = Model('sea'); y = 1.7
    m.add(lathe([(0, y), (1.6, y), (2.5, y + .5), (2.9, y + 1.4), (3.0, y + 2.2), (3.3, y + 2.5), (3.25, y + 2.6), (2.85, y + 2.3), (2.7, y + 1.4), (2.3, y + .7), (0, y + .3)], 40), BRONZE, sharp=60)
    for row in (0, 1):
        for i in range(36):
            a = (i + row * .5) * 2 * PI / 36; r = 2.93 + row * .05; m.add(ico(.1, 1), G2, p=(r * math.sin(a), y + 1.6 + row * .3, r * math.cos(a)))
    m.add(cyl(2.82, .05, 40), S('#2a5a6a', .05, .5, v=0), p=(0, y + 2.25, 0))
    for k in range(4):
        for i in (-1, 0, 1):
            a = k * PI / 2 + i * .36
            m.push(M((2.3 * math.sin(a), 0, 2.3 * math.cos(a)), (0, a, 0)))
            B = [blob((0, 1.15, 0), .38, (.9, 1, 2.0)), limb([(0, 1.2, .6), (0, 1.25, 1.05)], [.26, .2]), limb([(0, 1.25, 1.05), (0, 1.0, 1.4)], [.19, .12])]
            B += [limb([(sx * .2, 1.0, z), (sx * .2, .05, z)], [.13, .08]) for sx in (1, -1) for z in (.5, -.5)]
            m.add(fuse(B, .06, 500, 3), BRONZE, sharp=70)
            for sx in (1, -1): m.add(sweep([(sx * .12, 1.38, 1.05), (sx * .3, 1.45, 1.1), (sx * .35, 1.65, 1.2)], [.05, .035, .01], 5, 2), G2)
            m.pop()
    return m

def altar():
    m = Model('altar', finish='panel', seam=1.5)
    for i in range(8): m.add(box(.5, .9, .05), G2, p=(-2.6 + i * .74, .6, -3.01))
    m.add(box(6.2, .14, 6.2, .03), G2, p=(0, .07, 0)); m.add(box(6.12, .1, 6.12, .03), G2, p=(0, 1.2, 0))
    for k in range(4):  # bronze network around the upper stage
        for i in range(7):
            for d in (1, -1): m.add(box(.06, 1.1, .05), G2, M(r=(0, k * PI / 2, 0)) @ M((-1.8 + i * .6, 1.9, 2.32), (0, 0, d * .6)))
    m.add(box(6, 1.2, 6, .05), BRONZE, p=(0, .6, 0)); m.add(box(4.6, 1.4, 4.6, .05), BRONZE, p=(0, 1.9, 0)); m.add(box(4.9, .15, 4.9, .03), G2, p=(0, 2.65, 0))
    for sx in (1, -1):
        for sz in (1, -1): m.add(sweep([(sx * 2.2, 2.7, sz * 2.2), (sx * 2.35, 3.1, sz * 2.35), (sx * 2.3, 3.4, sz * 2.3)], [.25, .15, .03], 8), G2)
    for i in range(8): m.add(box(.5, .9, .05), G2, p=(-2.6 + i * .74, .6, 3.01)); m.add(box(.05, .9, .5), G2, p=(3.01, .6, -2.6 + i * .74)); m.add(box(.05, .9, .5), G2, p=(-3.01, .6, -2.6 + i * .74))
    m.add(box(3.6, .1, 3.6), S('#ff5010', .8, e=2.5, d=2, v=.3), p=(0, 2.75, 0))
    rng = random.Random(2)
    for i in range(9):
        a = rng.uniform(0, PI); m.add(rod((math.cos(a) * 1.3, 2.9 + i * .04, math.sin(a) * 1.3), (-math.cos(a) * 1.3, 3.0 + i * .04, -math.sin(a) * 1.3), .13, 7), S('#2a1a10', .9, d=3))
    m.meta['lights'] = [[0, 3.4, 0]]
    return m

def incense():
    m = Model('incense')
    m.add(box(.6, 1.1, .6, .02), G, p=(0, .55, 0)); m.add(box(.72, .08, .72, .02), GP, p=(0, 1.12, 0)); m.add(box(.7, .1, .7, .02), G2, p=(0, .05, 0)); m.add(box(.66, .06, .66, .01), GP, p=(0, .9, 0))
    for sx in (1, -1):
        for sz in (1, -1): m.add(cyl(.05, .14, 6, .01), GP, p=(sx * .3, 1.22, sz * .3))
    m.add(lathe([(.05, 1.16), (.18, 1.22), (.2, 1.28)], 12), GP); m.add(cyl(.16, .03, 10), S('#ff6020', .8, e=3), p=(0, 1.27, 0))
    m.meta['lights'] = [[0, 1.35, 0]]
    return m

def table():
    m = Model('table')
    m.add(box(1.6, .08, .8, .02), G, p=(0, 1.0, 0)); m.add(box(1.66, .05, .86, .01), GP, p=(0, 1.06, 0)); m.add(box(1.5, .12, .7), G2, p=(0, .9, 0))
    for sx in (1, -1):
        for sz in (1, -1): m.add(lathe([(.05, 0), (.04, .2), (.06, .3), (.035, .5), (.05, .9)], 8), G, p=(sx * .7, 0, sz * .3))
        for i in range(6): m.add(ball(.16, 12, 6, (1, .28, .8)), S('#c89a58', .8, d=2, v=.1, k='wax'), p=(sx * .38, 1.13 + i * .085, 0))
        m.add(lathe([(.06, 0), (.02, .05), (.02, .15), (.08, .22), (.09, .3)], 10), GP, p=(sx * .7, 1.08, .25))
    return m

def panel():
    """carved wall panel: palm between open flowers, overlaid with gold. Faces +z."""
    m = Model('panel', ground=False, ao=1.5); Wd, H = 2.4, 4.0
    m.add(box(Wd, H, .1), G2.but(r=.45, c='#a8742c'), p=(0, H / 2, 0))
    for x in (-1, 1): m.add(box(.14, H, .2, .03), GP, p=(x * (Wd / 2 - .07), H / 2, .06))
    for y in (.07, H - .07, 1.0): m.add(box(Wd, .14, .2, .03), GP, p=(0, y, .06))
    m.add(sweep([(0, 1.1, .08), (.03, 1.8, .08), (0, 2.6, .08)], [.1, .08, .07], 8, flat=.5, up=(0, 0, 1)), G)
    for i in range(8): m.add(torus(.09, .02, 8, 4), G, p=(0, 1.25 + i * .17, .08), sc=(1, 1, .6))
    for i in range(9):
        a = -1.9 + i * 3.8 / 8; d = Vector((math.sin(a), math.cos(a), 0)); o = Vector((0, 2.6, .1))
        m.add(sweep([o, o + d * .45 + Vector((0, .15, .03)), o + d * .85 + Vector((0, .05, 0)), o + d * 1.0 + Vector((0, -.2, -.02))], [.04, .1, .07, .01], 6, 3, flat=.35, up=(0, 0, 1)), G)
    def flower(c, r):
        for i in range(8):
            a = i * PI / 4; m.add(ball(r * .5, 8, 4, (.45, 1, .25)), G, p=(c[0] + math.sin(a) * r * .55, c[1] + math.cos(a) * r * .55, .08), r=(0, 0, -a))
        m.add(ball(r * .28, 8, 6, (1, 1, .6)), GP, p=(c[0], c[1], .1))
    flower((-.6, .52), .3); flower((.6, .52), .3); flower((0, .52), .22); flower((-.7, 1.6), .22); flower((.7, 1.6), .22)
    return m

def chain():
    m = Model('chain', ground=False, ao=0)
    for i in range(40):
        t = i / 39; x = (t - .5) * 6; y = -1.0 * (1 - (2 * t - 1) ** 2); a = math.atan(8 * (t - .5) / 6)
        m.add(torus(.08, .02, 10, 5), GP, M((x, y, 0), (0, 0, a)) @ M(r=(PI / 2 if i % 2 else 0, 0, 0), s=(1.4, 1, 1)))
    return m

def veil():
    m = Model('veil', ground=False, ao=0)
    cols = ['#2a3a8a', '#5a2a7a', '#9a1a2a', '#5a2a7a']
    for i in range(8):
        x0 = i * .5
        bm = grid(8, 10, lambda u, v: (x0 + u * .5, 8 * (1 - v), .12 * math.sin((x0 + u * .5) * 9) * (.5 + v)))
        m.add(solid(bm, .03), S(cols[i % 4], .85, d=4, v=.1), sharp=80)
    m.add(box(4, .2, .3), G, p=(2, 7.9, 0)); m.add(box(4, .12, .32), G, p=(2, .3, 0))
    return m

def pc():
    """The Standard TempleOS PC: 2.5 x 1.5 x 1.5, the Ark's proportions, with stained glass."""
    m = Model('pc'); L, H, Wd = 1.5, .9, .9; y0 = .12
    case = S('#d8ccb0', .4, .1, d=1, v=.03)
    m.add(box(L, H, Wd, .03, 2), G2, p=(0, y0 + H / 2, 0))
    for y in (y0 + .03, y0 + H - .03): m.add(box(L + .06, .07, Wd + .06, .02), GP, p=(0, y, 0))
    for sx in (1, -1):
        for sz in (1, -1):
            m.add(box(.1, H, .1, .02), GP, p=(sx * L / 2, y0 + H / 2, sz * Wd / 2)); m.add(lathe([(.07, 0), (.05, .06), (.07, y0)], 8), GP, p=(sx * (L / 2 - .08), 0, sz * (Wd / 2 - .08)))
    pal = ['#ff3030', '#3060ff', '#30c060', '#ffc030', '#c040ff', '#30d0e0']
    rng = random.Random(4)
    for sz in (1, -1):  # stained glass lancets
        for w_ in range(3):
            cx = (w_ - 1) * .44; z = sz * (Wd / 2 + .005)
            m.add(box(.36, .66, .02), S('#151515', .5), p=(cx, y0 + H / 2, z))
            for i in range(4):
                for j in range(7):
                    if j == 6 and i in (0, 3): continue
                    c = pal[(i + j * 2 + w_) % 6] if (i in (1, 2) and 2 <= j <= 4) else pal[rng.randrange(6)]
                    m.add(box(.07, .075, .02), S(c, .2, e=1.6, v=.2), p=(cx - .12 + i * .08, y0 + .2 + j * .085, z + sz * .006))
        m.add(rod((-L * .85, y0 + .12, sz * (Wd / 2 + .1)), (L * .85, y0 + .12, sz * (Wd / 2 + .1)), .025, 8), GP)
        for sx in (1, -1): m.add(torus(.045, .014, 10, 5), GP, p=(sx * .55, y0 + .12, sz * (Wd / 2 + .1)), r=(0, 0, PI / 2))
    # front: drive bays, eight serial ports, power lamp
    x = L / 2 + .005
    m.add(box(.02, .7, .7), S('#202226', .5, .5), p=(x, y0 + H / 2, 0))
    for i in range(3): m.add(box(.03, .08, .5, .01), case, p=(x + .01, y0 + .7 - i * .11, 0))
    for i in range(8): m.add(box(.03, .04, .06), S('#40ff80' if i % 3 else '#ffb040', .3, e=3), p=(x + .01, y0 + .25 + (i // 4) * .07, -.21 + (i % 4) * .14))
    m.add(cyl(.04, .04, 12), S('#60c0ff', .3, e=5), p=(x + .01, y0 + .16, 0), r=(0, 0, PI / 2))
    return m

def crt():
    """beige CRT; the screen opening is centred at meta.screen"""
    m = Model('crt'); beige = S('#d6ccb4', .45, d=1, v=.03); dk = S('#8a8270', .6)
    sw, sh, cy = .64, .48, .42
    m.add(lathe([(.2, 0), (.2, .03), (.1, .06), (.1, .12)], 16), dk)
    m.add(hull([(-.55, .16, .14, cy, 0, 4), (-.3, .3, .25, cy, 0, 5), (0, .4, .32, cy, 0, 8), (.12, .4, .32, cy, 0, 10)], 24), beige, sharp=50)
    for (w, h, x, y) in ((.8, .08, 0, cy + sh / 2 + .04), (.8, .1, 0, cy - sh / 2 - .05), (.08, sh, sw / 2 + .04, cy), (.08, sh, -sw / 2 - .04, cy)):
        m.add(box(w, h, .08, .015, 2), beige, p=(x, y, .15))
    m.add(box(sw, sh, .01), S('#050505', .1), p=(0, cy, .125))
    m.add(box(.03, .015, .01), S('#40ff60', .3, e=4), p=(.3, cy - sh / 2 - .05, .192))
    for i in range(4): m.add(cyl(.012, .012, 8), dk, p=(.08 + i * .045, cy - sh / 2 - .05, .193), r=(PI / 2, 0, 0))
    m.add(box(.12, .02, .006), dk, p=(-.26, cy - sh / 2 - .05, .192))
    for i in range(6): m.add(box(.3, .01, .015), dk, p=(0, cy + .27 - i * .012, -.12 - i * .04), r=(-.4, 0, 0))
    m.meta['screen'] = [0, cy, .14, sw, sh]
    return m

def keyboard():
    m = Model('keyboard', ao=.5); beige = S('#d6ccb4', .45); key = S('#e8e0cc', .5, v=.05)
    m.add(box(.62, .035, .22, .01), beige, p=(0, .02, 0), r=(.08, 0, 0))
    for j in range(5):
        for i in range(16):
            if j == 4 and 4 < i < 11: continue
            m.add(box(.03, .02, .03, taper=(.8, .8)), key if (i + j) % 7 else S('#a09880', .5), p=(-.27 + i * .036, .048 - j * .003, -.075 + j * .037))
    m.add(box(.2, .02, .03), key, p=(.02, .036, .073))
    m.add(ball(.05, 10, 6, (.8, .5, 1.3)), beige, p=(.45, .02, 0)); m.add(box(.005, .01, .02), S('#333333'), p=(.45, .045, -.03))
    return m

def desk():
    m = Model('desk')
    m.add(box(2.2, .08, 1.1, .02, 2), CEDAR, p=(0, .86, 0)); m.add(box(2.24, .03, 1.14, .01), GP, p=(0, .81, 0))
    for sx in (1, -1):
        for sz in (1, -1): m.add(lathe([(.06, 0), (.07, .1), (.04, .2), (.06, .4), (.04, .7), (.06, .8)], 10), CEDAR, p=(sx * .98, 0, sz * .43))
    m.add(box(1.9, .12, .9), DARKWOOD, p=(0, .74, 0))
    for x in (-.6, 0, .6): m.add(box(.5, .09, .02, .005), CEDAR, p=(x, .74, .455)); m.add(ball(.018, 6, 4), GP, p=(x, .74, .475))
    for sx in (1, -1): m.add(box(.05, .05, .86), CEDAR, p=(sx * .98, .2, 0))
    m.add(box(1.96, .05, .05), CEDAR, p=(0, .2, 0))
    return m

def lectern():
    m = Model('lectern')
    m.add(lathe([(.35, 0), (.35, .08), (.15, .15), (.08, .3), (.1, .6), (.07, .9), (.15, 1.05)], 12), G)
    m.push(M((0, 1.12, 0), (.45, 0, 0)))
    m.add(box(.8, .05, .55, .015), CEDAR); m.add(box(.8, .06, .04), GP, p=(0, .04, .27))
    for sx in (1, -1):
        m.add(box(.34, .03, .44, .01), S('#6a1a1a', .6, d=1), p=(sx * .175, .04, 0), r=(0, 0, sx * .06))
        m.add(box(.31, .04, .41, .01), S('#efe4c8', .8, e=.15), p=(sx * .165, .07, 0), r=(0, 0, sx * .08))
        for i in range(7): m.add(box(.22, .005, .012), S('#4a3a2a', .8), p=(sx * .165, .093, -.14 + i * .045), r=(0, 0, sx * .08))
    m.pop(); return m

def scales():
    """TOSTheme's balance and sword"""
    m = Model('scales', ground=False)
    m.add(rod((0, -1.3, 0), (0, 1.3, 0), .05, 10), G); m.add(ball(.12, 12, 8), GP, p=(0, 1.3, 0)); m.add(lathe([(.4, -1.6), (.4, -1.5), (.1, -1.3)], 16), G)
    j = m.joint((0, 1.1, 0), (0, 0, 1), .06)
    m.add(rod((-1.1, 1.1, 0), (1.1, 1.1, 0), .04, 8), G, j=j)
    for sx in (1, -1):
        m.add(ball(.07, 8, 6), GP, p=(sx * 1.1, 1.1, 0), j=j)
        for k in range(3):
            a = k * 2.09; m.add(rod((sx * 1.1, 1.1, 0), (sx * 1.1 + .3 * math.sin(a), .1, .3 * math.cos(a)), .01, 4), GP, j=j)
        m.add(lathe([(0, -.02), (.2, 0), (.34, .1), (.32, .11), (0, .03)], 16), GP, p=(sx * 1.1, 0, 0), j=j)
    m.push(M((0, 0, .5), (0, 0, .6)))
    m.add(loft([[(.07 * w, y, 0), (0, y, .02), (-.07 * w, y, 0), (0, y, -.02)] for y, w in ((-.8, 1), (.9, .8), (1.2, .02))]), CHROME, sharp=20)
    m.add(box(.6, .07, .09, .02), G, p=(0, -.82, 0))
    m.add(rod((0, -.85, 0), (0, -1.2, 0), .035, 8), S('#4a2a1a', .6)); m.add(ball(.06, 8, 6), GP, p=(0, -1.24, 0))
    m.pop(); return m

def harp():
    m = Model('harp')
    m.add(box(.5, .15, .3, .03), G2, p=(0, .08, 0))
    m.add(sweep([(-.15, .1, 0), (-.3, .8, 0), (-.25, 1.6, 0)], [.06, .05, .05], 8), G)
    m.add(sweep([(.1, .1, 0), (.35, .7, 0), (.55, 1.25, 0)], [.1, .08, .05], 8), CEDAR)
    m.add(sweep([(-.25, 1.6, 0), (.05, 1.55, 0), (.3, 1.25, 0), (.55, 1.25, 0)], [.05, .05, .04, .05], 8), G)
    top = spline([(-.25, 1.6, 0), (.05, 1.55, 0), (.3, 1.25, 0), (.55, 1.25, 0)], 6)
    for i in range(2, 17):
        p = Vector(top[i]); t = (p.x - .1) / .45
        yb = .1 + max(0, min(1, t)) * 1.15
        if p.y - yb > .1: m.add(rod((p.x, yb, 0), p, .005, 3), S('#f0e0b0', .3, .8))
    return m

def brazier():
    m = Model('brazier')
    for i in range(3):
        a = i * 2.09; m.add(sweep([(math.sin(a) * .4, 0, math.cos(a) * .4), (math.sin(a) * .15, .5, math.cos(a) * .15), (math.sin(a) * .3, .95, math.cos(a) * .3)], [.03, .03, .03], 6), BRONZE)
    m.add(lathe([(.05, .85), (.3, .92), (.45, 1.1), (.42, 1.12), (.05, .95)], 16), BRONZE); m.add(cyl(.38, .05, 12), S('#ff5010', .8, e=3, v=.3), p=(0, 1.07, 0))
    m.meta['lights'] = [[0, 1.3, 0]]; return m

def plinth():
    m = Model('plinth')
    for k in range(4):
        mm = M(r=(0, k * PI / 2, 0))
        m.add(box(.6, .5, .03, .01), STONE.but(c='#b8a684'), mm @ M((0, .6, .455))); m.add(torus(.16, .02, 16, 4), G, mm @ M((0, .6, .475), (PI / 2, 0, 0)))
    m.add(box(1.0, .06, 1.0, .02), STONE, p=(0, .97, 0)); m.add(box(1.04, .08, 1.04, .02), STONE, p=(0, .24, 0))
    m.add(box(1.2, .2, 1.2, .03), STONE, p=(0, .1, 0)); m.add(box(.9, .8, .9, .03), STONE.but(c='#d8c8a8'), p=(0, .6, 0)); m.add(box(1.1, .12, 1.1, .03), G, p=(0, 1.06, 0))
    return m

def portal():
    """stone gateway that leads to another part of the system"""
    m = Model('portal')
    for i in range(11): m.add(box(.22, .16, 1.08, .02), STONE.but(c='#b8a480'), p=(-2.1 + i * .42, 4.2, 0))
    for sx in (1, -1):
        m.add(lathe([(.25, 0), (.25, .15), (.12, .3), (.16, .5), (0, .9)], 8), G, p=(sx * 2.2, 5.15, 0))
        m.add(box(.5, .5, 1.1, .04), G2, p=(0, 4.6, 0), r=(0, 0, PI / 4)) if sx > 0 else None
        for i in range(6): m.add(box(.7 + (i % 2) * .06, .6, .8 + (i % 2) * .06, .04), STONE.but(c='#c8b48e' if i % 2 else '#bfa985'), p=(sx * 1.7, .7 + i * .6, 0))
        m.add(box(.7, .4, .8, .05), STONE, p=(sx * 1.7, .2, 0)); m.add(box(.9, .4, 1.0, .04), STONE, p=(sx * 1.7, .2, 0)); m.add(box(.9, .3, 1.0, .04), G, p=(sx * 1.7, 4.1, 0))
        m.add(box(.12, 3.4, .9), GP, p=(sx * 1.7, 2.1, 0))
    m.add(box(4.6, .7, 1.0, .05), STONE, p=(0, 4.6, 0)); m.add(box(5.0, .2, 1.2, .04), G, p=(0, 5.05, 0))
    m.add(torus(.45, .06, 20, 6), GP, p=(0, 5.7, 0), r=(PI / 2, 0, 0)); m.add(ico(.25, 2), S('#ffffff', .2, e=3, t=1), p=(0, 5.7, 0))
    return m

def door():
    m = Model('door', ground=False)
    m.add(box(2.4, 6, .2, .03), G2, p=(1.2, 3, 0))
    for i in range(3):
        m.add(box(1.8, 1.6, .28, .05), G, p=(1.2, 1.1 + i * 1.9, 0)); m.add(torus(.5, .06, 16, 6), GP, p=(1.2, 1.1 + i * 1.9, .15), r=(PI / 2, 0, 0))
    return m

def column():
    """gilded interior pilaster"""
    m = Model('column')
    m.add(box(1.0, .6, 1.0, .04), G2, p=(0, .3, 0))
    def flute(u, v):
        a = u * 2 * PI; r = .38 - .04 * v - .025 * abs(math.sin(a * 8)); return (r * math.sin(a), .6 + v * 11, r * math.cos(a))
    bm = grid(48, 1, flute); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); m.add(bm, G, sharp=60)
    for i in range(8): a = i * PI / 4; m.add(ball(.1, 6, 4, (1, 1.6, .5)), G, p=(math.sin(a) * .5, 12.0, math.cos(a) * .5), r=(.4, a, 0))
    for y in (1, 4, 8, 11.4): m.add(torus(.38, .06, 16, 6), GP, p=(0, y, 0))
    m.add(lathe([(.34, 11.6), (.6, 12.2), (.6, 12.4)], 16), GP); m.add(box(1.3, .3, 1.3, .03), G2, p=(0, 12.55, 0))
    return m

def laver():
    m = Model('laver', finish='panel', seam=.8)
    for k in range(4):
        mm = M(r=(0, k * PI / 2, 0)); m.add(box(1.1, .6, .04, .015), G2, mm @ M((0, 1.0, .81))); m.add(torus(.2, .03, 14, 4), BRONZE, mm @ M((0, 1.0, .84), (PI / 2, 0, 0)))
    for sx in (1, -1):
        for sz in (1, -1):
            for i in range(3): m.add(box(.04, .64, .04), BRONZE, p=(sx * .9, .4, sz * .55), r=(i * PI / 3, 0, 0))
    m.add(box(1.6, 1.0, 1.6, .04), BRONZE, p=(0, 1.0, 0))
    for sx in (1, -1):
        for sz in (1, -1): m.add(torus(.35, .06, 14, 6), BRONZE, p=(sx * .9, .4, sz * .55), r=(0, 0, PI / 2)); m.add(cyl(.08, .2, 8), G2, p=(sx * .9, .4, sz * .55), r=(0, 0, PI / 2))
    m.add(lathe([(.3, 1.5), (.9, 1.8), (1.0, 2.2), (.9, 2.2), (.3, 1.7)], 20), BRONZE); m.add(cyl(.9, .04, 20), S('#2a5a6a', .05, .5), p=(0, 2.1, 0))
    return m

def scroll():
    m = Model('scroll', ground=False)
    m.add(box(.5, .01, .36), S('#e8d8b0', .8, e=.2))
    for sx in (1, -1): m.add(cyl(.04, .38, 10), S('#d8c8a0', .8), p=(sx * .26, 0, 0), r=(PI / 2, 0, 0)); m.add(cyl(.015, .52, 6), DARKWOOD, p=(sx * .26, 0, 0), r=(PI / 2, 0, 0))
    return m

def tablets():
    m = Model('tablets')
    for sx in (1, -1):
        poly = [(-.25, 0), (.25, 0), (.25, .6)] + [(.25 * math.cos(a), .6 + .25 * math.sin(a)) for a in [k * PI / 8 for k in range(1, 8)]] + [(-.25, .6)]
        m.add(extrude(poly, .08, 'z', .015), S('#8a8478', .8, d=2, v=.1), p=(sx * .28, 0, 0))
        for i in range(5): m.add(box(.3, .025, .01), S('#ffd890', .5, e=1.5), p=(sx * .28, .62 - i * .11, .042))
    return m

ALL = [cherub, ark, menorah, pillar, sea, altar, incense, table, panel, chain, veil, pc, crt, keyboard, desk, lectern, scales, harp, brazier, plinth, portal, door, column, laver, scroll, tablets]
