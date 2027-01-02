"""Downtown intersection for the final call, plus a rooftop used for Smith's opening shot.
The wider city is generated at runtime from lib/city-plan.js.
blender -b --python tests/the-matrix/finale/art/city.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
from streetkit import *
import clutter as CL

k = Arch('city', 7727)
for m in ('conc', 'asphalt', 'pave', 'brick', 'brick2', 'shutter', 'awning', 'slab', 'gravel', 'corr', 'rust'): k.m(m)
k.m('stone', 'ashlar', '#e8e0cc'); k.m('dstone', 'conc', '#a8a8a0')
k.city_mats()
k.glow('sodium', '#ffb060', 1); k.glow('globe', '#fff0d0', 2)
k.col('edgey', '#b8a040', 'matte'); k.col('kerb', '#8a8880', 'matte'); k.glass('glass', '#a8c0b8', 0.2)
street_mats(k); k.m('stone2', 'ashlar', '#d0bca4'); k.m('stone3', 'ashlar', '#b4bcc0'); k.m('brick3', 'brick', '#c8b8a8')
k.fold({'matte': 'semi', 'satin': 'semi', 'chrome': 'metal'})
RN = random.Random(1999); rr = RN.uniform
k.flatcars = True
k.surf_in = {'zone_': {'dcard': 'dgrain', 'dsack': 'dgloss', 'dsheet': 'dmetal'}}; k.surf_max = 7
k.lite_cars = lambda p: math.hypot(p[0] - 14, p[2] - 14) > 30
k.bev_where = lambda k, p, s: 1.5 if s[0] > .1 and s[1] > .3 and s[2] > .6 and p[1] < 5 and math.hypot(p[0] - 12, p[2] - 12) < 40 else 0
A = k.anchor
P, RD, WK, E = 90, 9, 6, 81
Y = 0.15

# ground for the hero district
k.floor('asphalt', -E, -E, E, E, 0.0)
for s in (-1, 1):
    for t in (-1, 1):
        x0, x1 = sorted((s * RD, s * E)); z0, z1 = sorted((t * RD, t * E))
        k.span('pave', x0, 0, z0, x1, Y, z1, skip='y'); k.solid(x0, -1, z0, x1, Y, z1, 'concrete', tag='floor')
        k.span('kerb', min(s * RD, s * (RD + .25)), 0, z0, max(s * RD, s * (RD + .25)), Y + .01, z1, skip='y'); k.span('kerb', x0, 0, min(t * RD, t * (RD + .25)), x1, Y + .01, max(t * RD, t * (RD + .25)), skip='y')
        for d in np.arange(RD + 2, 50, 2.0):
            k.floor('black', min(s * RD, s * (RD + .25)), t * d - .008, max(s * RD, s * (RD + .25)), t * d + .008, Y + .012)
            k.floor('black', s * d - .008, min(t * RD, t * (RD + .25)), s * d + .008, max(t * RD, t * (RD + .25)), Y + .012)
for s in (-1, 1):
    k.zebra(0, s * 12, 4, 15, 'x'); k.zebra(s * 12, 0, 4, 15, 'z')
    for o in (-.15, .15): k.dashes((o, s * 16), (o, s * E), L=20, gap=.01); k.dashes((s * 16, o), (s * E, o), L=20, gap=.01)
    for o in (-4.5, 4.5): k.dashes((o, s * 16), (o, s * E), mat='paperw'); k.dashes((s * 16, o), (s * E, o), mat='paperw')
for i in range(14): k.fdec(k.pick(['manhole', 'crack', 'stain0']), k.r(-8, 8), .005, k.r(-60, 60), k.r(1, 2.5))


B0, B1 = RD + WK, E
# Podiums carry the street detail; the masses above them come from lib/city-plan.js.
# The south-east block is set back to leave a small plaza for the booth.


def parcel(L, mat, style, first=(), near=True, wide=False):
    """One building's worth of podium on a face frame: shops or a lobby below, its own window rhythm above."""
    det = 1 if near else 0; out = 2.2 if wide else 1.5
    (bay, win), fr = [((3.4, (1.4, 1.9)), 'dgrey'), ((4.2, (2.8, 1.8)), 'iron'), ((2.6, (1.1, 2.2)), 'cream'), ((5.0, (3.6, 2.0)), 'brass'), ((3.0, (1.8, 1.6)), 'dgrey')][style]
    k.cheap = not near
    k.facade((0, 0), (L, 0), 0, 14, mat, start=5.6, fh=3.6, bay=bay, win=win, frame=fr, ac=.04 if near else 0, lit=.12); k.cheap = False
    nb = max(1, int(L / bay)); bw = L / nb
    # piers and string courses
    if style in (0, 2, 4):
        for i in range(nb + 1):
            u = min(max(i * bw, .25), L - .25); k.span(mat, u - .25, 4.9, 0, u + .25, 13.3, .18, skip='zyY')
    else:
        for f in range(2): k.span('dgrey' if style == 1 else 'stone', 0, 5.6 + f * 3.6 - .45, 0, L, 5.6 + f * 3.6 - .1, .1, skip='z')
    k.span('stone' if style % 2 else 'dstone', 0, 4.75, 0, L, 5.05, .5, skip='z')
    if near:
        with k.trimwork():
            k.span('dstone', 0, 5.05, 0, L, 5.13, .6, -1, skip='z'); k.span('dstone', 0, 4.63, 0, L, 4.75, .3, -1, skip='zY')
            k.span('dstone', 0, 13.2, 0, L, 13.35, .25, -1, skip='z')
    k.span(mat, 0, 14, -.4, L, 14.9, 0); k.span('dstone', 0, 14.9, -.45, L, 15.05, .08)
    k.span('dstone', -.05, Y, 0, .45, 14.9, .55, skip='zy')
    if near: k.grime(L, 5, 13, int(L / 8), ('leak0', 'leak1'), s=(2, 3))
    # ground floor
    u = .6; plan = list(first)
    while L - .4 - u > 4:
        rem = L - .4 - u
        name = plan.pop(0) if plan else RN.choice(Arch.SHOPS + ['market', 'lobby'])
        w = rr(8, 10) if name == 'lobby' else rr(6, 8.5)
        if rem - w < 5: w = rem
        if w > 12: w /= 2
        a, b = u, u + w - .3
        if name == 'lobby': lobby(k, a, b, Y, RN, 'stone' if style % 2 else 'dstone', out, det)
        else:
            d = storefront(k, a, b, Y, name, RN, depth=.35 if wide else .25, awn=(name in ('cafe', 'flowers', 'fresh', 'deli', 'market', 'books')) if near else None, detail=det, mode='r', lit=near)
            c = (a + d - .6) / 2
            if near:
                if name in ('cafe', 'noodle', 'deli'):
                    if wide and d - a > 4:
                        for t in (-1.1, 1.1): cafe_table(k, (c + t, Y, 1.3), 0)
                    if not wide or d - a <= 4: aboard(k, (d - 1.1, Y, 1.1), .3, 'price1' if name != 'cafe' else 'price0')
                elif name == 'flowers': flower_stand(k, (c, Y, 1.5 if wide else 1.3), 0, RN)
                elif name in ('fresh', 'market'): produce(k, (c, Y, 1.0 if wide else .85), 0, RN)
                elif name == 'books':
                    k.box('dwood', (c, Y + .4, .8), (1.6, .8, .5), skip='y'); k.sgn('shelf', (c, Y + .81, .8), 1.5, .45, pitch=-PI / 2)
                if name == 'noodle': blade(k, a + .15, 7.2, 'cjk1', '#6a2018', 1.0, 3.2)
                elif name in ('cafe', 'liquor', 'pharmacy', 'bank', 'pawn') and RN.random() < .7: blade(k, a + .15, 6.4, name, RN.choice(TRIMS))
        u += w


def podium(x0, z0, x1, z1, sides, mats, firsts={}, wide=False):
    F = {'s': ((x0, z1), (x1, z1)), 'n': ((x1, z0), (x0, z0)), 'e': ((x1, z1), (x1, z0)), 'w': ((x0, z0), (x0, z1))}
    for s, (a, b) in F.items():
        if s not in sides: k.wall('conc', a, b, 0, 14); continue
        a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); d = (b - a) / L
        flip = np.linalg.norm(b) < np.linalg.norm(a)   # parcels are counted outward from the crossing
        cuts = [0, rr(20, 26)]; cuts.append(cuts[-1] + rr(16, 22)); cuts.append(L)
        for j in range(3):
            u0, u1 = (L - cuts[j + 1], L - cuts[j]) if flip else (cuts[j], cuts[j + 1])
            mat, style = mats[j % len(mats)]
            with k.face(a + d * u0, a + d * u1):
                first = list(firsts.get(s, ())) if j == 0 else ()
                parcel(u1 - u0, mat, style, first[::-1] if flip else first, near=j < 2, wide=wide)
    k.floor('roof', x0, z0, x1, z1, 14)
    k.solid(x0, 0, z0, x1, 14, z1, 'brick')


podium(B0 + 8, B0 + 8, B1, B1, 'nw', [('stone', 0), ('brick3', 2), ('stone3', 1)], {'w': ['cafe', 'flowers', 'books'], 'n': ['pharmacy', 'lobby', 'noodle']}, True)
podium(-B1, B0, -B0, B1, 'ne', [('stone2', 3), ('brick', 0), ('stone', 4)], {'e': ['lobby', 'deli', 'shoes'], 'n': ['bank', 'liquor', 'market']})
podium(B0, -B1, B1, -B0, 'sw', [('stone3', 1), ('stone2', 2), ('brick2', 0)], {'s': ['market', 'cafe', 'lobby'], 'w': ['lobby', 'hardware', 'deli']})
# north-west: lower building whose roof carries the opening shot
RH = 42
podium(-B1, -B1, -B0, -B0, 'se', [('brick2', 0), ('stone2', 4), ('brick', 2)], {'e': ['noodle', 'pawn', 'laundry'], 's': ['liquor', 'lobby', 'books']})
R0 = -46
k.tower(R0, R0, -B0, -B0, RH - 14, 14, 'fac4', cap=False, plant=False); k.solid(R0, 14, R0, -B0, RH, -B0, 'concrete')
k.floor('gravel', R0, R0, -B0, -B0, RH + .02)
for (a, b, c, d) in ((R0, -B0 - .4, -B0, -B0), (-B0 - .4, R0, -B0, -B0), (R0, R0, -B0, R0 + .4), (R0, R0, R0 + .4, -B0)): k.span('conc', a, RH, b, c, RH + 1.0, d, skip='y')
for (x, z, s) in ((-36, -38, 4), (-22, -40, 3), (-40, -22, 4)):
    with k.on('dsheet'): k.box('galv', (x, RH + 1.2, z), (s, 2.4, s * .7), .05)
    k.sgn('ac', (x, RH + 1.2, z + s * .35), s * .6, 1.8)
    k.cyl('dgrey', (x, RH + 2.4, z), (x, RH + 2.5, z), s * .25, n=12)
    with k.trimwork():
        k.lathe('galv', [(s * .27, 0), (s * .27, .25), (s * .25, .25), (s * .25, .1)], (x, RH + 2.4, z), 12)
        for d in (-1, 1): k.box('iron', (x + d * s * .4, RH + .1, z), (.15, .2, s * .8), -1, skip='y')
        with k.at(x + s / 2, RH, z, PI / 2): CL.grille(k, 0, .6, s * .45, 1.2)
k.span('conc', -34, RH, -31, -30, RH + 3.2, -28); k.pipe('galv', [(-36, RH + .5, -38), (-36, RH + .5, -25), (-25, RH + .5, -25)], .4, 8, 3)
with k.own(7730), k.trimwork():
    k.span('dstone', -34.2, RH + 3.2, -31.2, -29.8, RH + 3.4, -27.8, -1)
    with k.at(-30, RH, -29.5, PI / 2): k.fdoor(0, 0, 1.1, 2.2, 'door3'); CL.cagelamp(k, 0, 2.7)
    for (a, b, c, d) in ((R0, -B0 - .45, -B0 + .05, -B0 + .05), (-B0 - .45, R0, -B0 + .05, -B0)): k.span('dstone', a, RH + 1.0, b, c, RH + 1.1, d, -1, skip='y')
    for i in range(8): k.box('conc', (-28 - (i % 4) * 1.0, RH + .06, -27 - (i // 4) * 1.0), (.95, .08, .95), -1, skip='y')
    CL.roofplant(k, -44, -34, -38, -28, RH, 3); CL.roofplant(k, -30, -44, -26, -36, RH, 2)
    for i in range(8): k.fdec(k.pick(['stain0', 'stain1', 'puddle']), k.r(-30, -18), RH + .025, k.r(-30, -18), k.r(1.5, 3))
    for y in (6, 7.5, 9): k.cyl('iron', (-41, RH + y, -41), (-41, RH + y + .08, -41), 3.04, n=16, caps=False)
with k.at(-41, RH, -41):
    for i in range(4): a = i * PI / 2 + .78; k.cyl('iron', (math.cos(a) * 2.5, 0, math.sin(a) * 2.5), (math.cos(a) * 2.5, 5, math.sin(a) * 2.5), .12, n=5)
    k.cyl('timberc', (0, 5, 0), (0, 10, 0), 3, n=16); k.cyl('dgrey', (0, 10, 0), (0, 12, 0), 3.2, .1, n=16)
A('roof', -22, RH, -22, PI * .75); A('roof2', -26, RH, -24, PI * .75)

# booth and plaza
BX, BZ = 17.5, 17.5
k.booth((BX, Y, BZ), PI * 1.25, 'steel', 'phone2')
with k.at(BX, Y, BZ, PI * 1.25), k.trimwork():
    # the booth is seen closer than anything else downtown
    w = .55
    k.box('dgrey', (0, .01, 0), (1.2, .02, 1.2), -1, skip='y'); k.box('steel', (0, 2.65, 0), (.9, .05, .9), .015)
    k.box('dgrey', (0, 2.265, 0), (1.0, .01, 1.0), -1, skip='Y')
    for i in range(4):
        with k.at(yaw=i * PI / 2):
            for y in (2.27, 2.57): k.box('steel', (0, y, .615), (1.26, .03, .03), -1, skip='z')
            k.box('steel', (w, .06, w), (.1, .12, .1), -1, skip='y')
            if i:
                k.box('steel', (0, .12, w), (1.1, .12, .03), -1); CL.seams(k, -w, .06, w, .18, w + .015, 4, 1)
                k.box('steel', (0, 2.24, w), (1.1, .05, .04), -1); k.box('steel', (0, 1.7, w), (1.1, .025, .025), -1, skip='xX')
                for s in (-1, 1): k.box('black', (s * (w - .04), 1.25, w), (.015, 2.0, .03), -1, skip='yY')
    k.sgn('notice', (.3, 1.5, -w + .01), .16, .2); k.box('steel', (.33, 1.0, -w + .1), (.3, .03, .2), -1); k.box('yellow', (.33, 1.05, -w + .1), (.24, .07, .18), -1)
A('booth', BX, Y, BZ, PI * .25); A('start', BX, Y, BZ, PI * .25); A('plaza', 14.2, Y, 14.2, -PI * .75); A('plaza2', 13, Y, 20, -PI / 2)




def plant(x, z, h=7.5, spread=2.4, raised=True, cards=100):
    with k.at(x, Y, z):
        if raised:
            pit(k, 'dstone', 1.8, .45)
            for i in range(6): a = i * TAU / 6 + rr(0, .5); shrub(k, (math.cos(a) * .5, .5, math.sin(a) * .5), .42, RN, 4)
        else:
            k.floor('soil', -.6, -.6, .6, .6, .012)
            for i in range(7): k.box('iron', (0, .02, -.54 + i * .18), (1.2, .02, .06), skip='y')
        with k.at(0, .35 if raised else 0, 0, rr(0, 6)): tree(k, RN.randrange(9999), h, spread, cards)
        k.post(0, 0, 0, .3, 3, 'wood')


for i in range(4):
    n = 130 if i < 2 else 80
    plant(19, 30 + i * 12, rr(7.2, 8.0), rr(2.6, 3.0), cards=n); plant(30 + i * 12, 19, rr(7.2, 8.0), rr(2.6, 3.0), cards=n)
# kerbside trees on the other three corners
for s, t in ((-1, 1), (1, -1), (-1, -1)):
    for j, d in enumerate((38, 47, 64)):
        n = 80 if j < 2 else 60
        plant(s * 10.1, t * d, rr(6.8, 7.6), 2.4, False, n); plant(s * (d + 3), t * 10.1, rr(6.8, 7.6), 2.4, False, n)
for i in range(3):
    with k.at(19, Y, 33 + i * 12, -PI / 2):
        for j in range(4): k.box('timberc', (0, .45, -.2 + j * .13), (2, .04, .1))
        for j in range(3): k.box('timberc', (0, .62 + j * .13, -.27 - j * .02), (2, .1, .04))
        for s in (-.8, .8): k.box('iron', (s, .22, .2), (.06, .45, .06)); k.box('iron', (s, .47, -.3), (.06, .95, .06)); k.box('iron', (s, .66, 0), (.06, .04, .55))
        k.solid(-1, 0, -.3, 1, .5, .3, 'wood')
# newsstand
with k.at(36, Y, 12.5, PI):
    k.box('green', (0, 1.2, 0), (3, 2.4, 1.6), .03); k.box('green', (0, 2.5, .3), (3.4, .15, 2.4)); k.sgn('shelf', (0, 1.5, .81), 2.6, 1.1)
    for i in range(5): k.sgn(f'poster{i}', (-1.2 + i * .6, .6, .81), .5)
    k.box('green', (0, 2.75, .1), (2.4, .35, 1.2)); k.box('cream', (0, 2.5, 1.51), (3.4, .08, .02))
    k.box('dwood', (0, .95, 1.0), (3, .05, .4))
    for i in range(6): k.box('paperw', (-1.2 + i * .48, 1.02, 1.0), (.36, .1, .28), yaw=rr(-.1, .1)); k.fdec('news', -1.2 + i * .48, 1.07, 1.0, .22, roll=0, mat='sign')
    for s in (-1, 1):
        for j in range(2): k.sgn(f'poster{(j * 3 + s + 5) % 8}', (s * 1.5, 1.4, -.38 + j * .76), .65, .95, s * PI / 2)
    for i in range(3): k.sgn(f'poster{i + 5}', (-1 + i, 1.4, -.8), .8, 1.15, PI)
    k.solid(-1.5, 0, -.8, 1.5, 2.5, .8, 'metal')

# street furniture
for s in (-1, 1):
    for t in (-1, 1):
        k.trafficlight((s * 9.8, Y, t * 9.8), 0 if t < 0 else PI, 6)
        for d in (30, 55, 78):
            k.streetlamp((s * 9.7, Y, t * d), -s * PI / 2); k.streetlamp((s * d, Y, t * 9.7), 0 if t < 0 else PI)
        k.hydrant((s * 9.8, Y, t * 24)); k.bin((s * 22, Y, t * 10))
k.mailbox((10.2, Y, 27), -PI / 2)
# traffic
C = ['#5a6064', '#6a2a24', '#2a3a4a', '#8a8478']
k.place_car((-6.8, 0, 26), PI, 'bus', '#a8aca4'); k.place_car((-40, 0, 2.3), PI / 2, 'bus', '#8a9488')
spots = [(6.8, 30, 0), (6.8, 44, 0), (2.3, 22, 0), (2.3, 52, 0), (-2.3, 40, PI), (-6.8, 48, PI), (-2.3, -24, PI), (-6.8, -40, PI), (6.8, -55, 0), (2.3, -64, 0)]
for i, (x, z, yw) in enumerate(spots):
    tx = i % 3 == 0; k.place_car((x, 0, z), yw, 'taxi' if tx else 'sedan', '#c8a020' if tx else C[i % 4])
    tx = i % 4 == 1; k.place_car((z + 3, 0, -x), yw + PI / 2, 'taxi' if tx else ('van' if i == 6 else 'sedan'), '#c8a020' if tx else C[(i + 1) % 4])
# dressing around the plaza
for i, c in enumerate(('#2a4468', '#8a2420', '#c8a020', '#2e5040')): newsbox(k, (9.9, Y, 19.2 + i * .52), PI / 2, c)
for i, c in enumerate(('#8a2420', '#2a4468', '#c8c4b8')): newsbox(k, (25 + i * .52, Y, 9.9), 0, c)
for i, c in enumerate(('#2a4468', '#c8a020', '#8a2420')): newsbox(k, (-9.9, Y, 18 + i * .52), -PI / 2, c); newsbox(k, (18 + i * .52, Y, -9.9), PI, c)
for d in (42, 48, 60, 66, 72):
    meter(k, (9.6, Y, d), PI / 2); meter(k, (d, Y, 9.6), 0); meter(k, (-d, Y, 9.6), 0); meter(k, (9.6, Y, -d), PI / 2)
shelter(k, (10.6, Y, 63), PI / 2); shelter(k, (-10.6, Y, 33.5), -PI / 2, 'poster5'); shelter(k, (33.5, Y, -10.6), PI, 'poster1')
# a second pair of cafe tables under parasols between the trees
for d in (42, 54):
    cafe_table(k, (d, Y, 19), .4, '#b8ac90'); cafe_table(k, (d + 2.8, Y, 19.3), -.3, '#8a4a40')
for d in (37, 61):
    with k.at(19, Y, d):
        pit(k, 'dstone', 1.6, .5)
        for i in range(5): shrub(k, ((i % 2 - .5) * .6 if i < 4 else 0, .65 + (i == 4) * .2, (i // 2 - .5) * .6 if i < 4 else 0), .55, RN, 6)
# street names on the signal posts
for s, t in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
    with k.at(s * 9.8, Y, t * 9.8):
        for nm, yy, yw in (('st_wabash', 4.3, 0), ('st_lake', 4.0, PI / 2)):
            with k.at(0, yy, 0, yw):
                k.box('green', (0, 0, .14), (1.3, .28, .02)); k.sgn(nm, (0, 0, .15), 1.3, .27); k.sgn(nm, (0, 0, .13), 1.3, .27, PI)
# wear on the paving
for i in range(18): k.fdec(RN.choice(['stain0', 'stain1', 'crack']), rr(10, 22), Y, rr(10, 60), rr(1, 2.4), roll=rr(0, 6))
for i in range(14): k.fdec(RN.choice(['stain0', 'stain2', 'crack']), rr(24, 60), Y, rr(10, 22), rr(1, 2.4), roll=rr(0, 6))

for i in range(4):
    a = i * PI / 2
    with k.at(yaw=a): k.solid(-RD - WK, 0, 70, RD + WK, 4, 71, clip=True, id='pen')


with k.own(7740), k.trimwork():
    # The pavements are full of people, so dressing here lies flat or sits in the gutters.
    for i in range(36):
        s, t = k.pick([-1, 1]), k.pick([-1, 1]); d = k.r(16, 50); x, z = (s * 8.7, t * d) if i % 2 else (s * d, t * 8.7)
        CL.scrap(k, (x, 0, z), .09)
    for i in range(12): CL.leaves(k, (19 + k.r(-1.5, 1.5), Y, 30 + (i % 3) * 12 + k.r(-1.5, 1.5)), 8, .8)
    for i in range(8): CL.leaves(k, (30 + (i % 3) * 12 + k.r(-1.5, 1.5), Y, 19 + k.r(-1.5, 1.5)), 8, .8)
    for s, t in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
        CL.litter(k, (s * 22.6, Y, t * 9.6), 3, .3); k.fdec('drain', s * 8.5, .004, t * 18, .9, roll=PI / 2); k.fdec('drain', s * 20, .004, t * 8.5, .9, roll=0)
        if s < 0 or t < 0:
            for i in range(8): k.fdec(k.pick(['stain0', 'stain1', 'crack2']), s * k.r(10, 14), Y, t * k.r(12, 50), k.r(1, 2)); k.fdec(k.pick(['stain0', 'stain2', 'crack']), s * k.r(16, 50), Y, t * k.r(10, 14), k.r(1, 2))
    for i in range(10): k.fdec(k.pick(['stain1', 'crack2', 'puddle']), k.r(-30, 30), .004, k.r(-7, 7), k.r(1.5, 3))
    CL.newsbundle(k, (38.0, Y, 12.8), 0); CL.flatcard(k, (34.0, Y, 12.9), PI / 2)
    k.fdec('manhole', 4, .005, 20, .9); k.fdec('manhole', 22, .005, -3, .9)

k.flatten()
# Foliage keeps its own group so that it casts dappled shadows; everything else shares one stand-in.
P_ = k.groups['static']['parts']; k.group('leaves'); k.groups['leaves']['parts']['tx_leaves__leaves'] = P_.pop('tx_leaves__leaves'); k.cur = 'static'
post = k.zones(lambda c, lo, hi: 'city', min_cast=0.3, ground=0.3)
if 'noao' in ARGS: k.done(post=post)
else: k.done(ao=k.bake(('static',), 4.0, 0.4, 6), pbits=17, post=post)
