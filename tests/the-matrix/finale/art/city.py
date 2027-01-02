"""Downtown intersection for the final call, plus a rooftop used for Smith's opening shot.
The wider city is generated at runtime from lib/city-plan.js.
blender -b --python tests/the-matrix/finale/art/city.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *

k = Arch('city', 7727)
for m in ('conc', 'asphalt', 'pave', 'brick', 'brick2', 'shutter', 'awning', 'slab', 'gravel', 'corr', 'rust'): k.m(m)
k.m('stone', 'conc', '#e8e0cc'); k.m('dstone', 'conc', '#a8a8a0')
k.city_mats()
k.glow('sodium', '#ffb060', 1); k.glow('globe', '#fff0d0', 2)
k.col('edgey', '#b8a040', 'matte'); k.col('kerb', '#8a8880', 'matte'); k.glass('glass', '#a8c0b8', 0.2)
k.col('leaf', '#3e4c30', 'matte'); k.col('leaf2', '#4c5a36', 'matte'); k.col('bark', '#4a3c30', 'matte')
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
for s in (-1, 1):
    k.zebra(0, s * 12, 4, 15, 'x'); k.zebra(s * 12, 0, 4, 15, 'z')
    for o in (-.15, .15): k.dashes((o, s * 16), (o, s * E), L=20, gap=.01); k.dashes((s * 16, o), (s * E, o), L=20, gap=.01)
    for o in (-4.5, 4.5): k.dashes((o, s * 16), (o, s * E), mat='paperw'); k.dashes((s * 16, o), (s * E, o), mat='paperw')
for i in range(14): k.fdec(k.pick(['manhole', 'crack', 'stain0']), k.r(-8, 8), .005, k.r(-60, 60), k.r(1, 2.5))


def tower(x0, z0, x1, z1, h, sides, mat='stone', fac='fac1', base=14):
    """Detailed podium with a taller shaft above."""
    k.cityblock(x0, z0, x1, z1, base, sides, mat)
    k.tower(x0 + 1, z0 + 1, x1 - 1, z1 - 1, h - base, base - .2, fac)
    k.solid(x0 + 1, base, z0 + 1, x1 - 1, h, z1 - 1, 'concrete')
    for f in range(1, int((h - base) / 28) + 1): k.span('dstone', x0 + .6, base + f * 28 - .5, z0 + .6, x1 - .6, base + f * 28 + .5, z1 - .6)
    for cx in (x0 + 1, x1 - 1):
        for cz in (z0 + 1, z1 - 1): k.span('dstone', cx - .8, base, cz - .8, cx + .8, h + 1, cz + .8, skip='y')


B0, B1 = RD + WK, E
# south-east block is set back to leave a small plaza for the booth
tower(B0 + 8, B0 + 8, B1, B1, 70, 'nw', 'stone', 'fac1')
tower(-B1, B0, -B0, B1, 60, 'ne', 'dstone', 'fac3')
tower(B0, -B1, B1, -B0, 110, 'sw', 'stone', 'fac2')
# north-west: lower building whose roof carries the opening shot
RH = 42
k.cityblock(-B1, -B1, -B0, -B0, 14, 'se', 'brick2')
k.tower(-B1, -B1, -B0, -B0, RH - 14, 14, 'fac4', cap=False, plant=False); k.solid(-B1, 14, -B1, -B0, RH, -B0, 'concrete')
k.floor('gravel', -B1, -B1, -B0, -B0, RH + .02)
for (a, b, c, d) in ((-B1, -B0 - .4, -B0, -B0), (-B0 - .4, -B1, -B0, -B0), (-B1, -B1, -B0, -B1 + .4), (-B1, -B1, -B1 + .4, -B0)): k.span('conc', a, RH, b, c, RH + 1.0, d, skip='y')
for (x, z, s) in ((-40, -40, 5), (-30, -55, 4), (-55, -30, 6)):
    k.box('galv', (x, RH + 1.2, z), (s, 2.4, s * .7), .05); k.sgn('ac', (x, RH + 1.2, z + s * .35), s * .6, 1.8)
    k.cyl('dgrey', (x, RH + 2.4, z), (x, RH + 2.5, z), s * .25, n=12)
k.span('conc', -50, RH, -50, -45, RH + 3.5, -46); k.pipe('galv', [(-40, RH + .5, -40), (-40, RH + .5, -25), (-25, RH + .5, -25)], .4, 8)
with k.at(-60, RH, -60):
    for i in range(4): a = i * PI / 2 + .78; k.cyl('iron', (math.cos(a) * 2.5, 0, math.sin(a) * 2.5), (math.cos(a) * 2.5, 5, math.sin(a) * 2.5), .12, n=5)
    k.cyl('timberc', (0, 5, 0), (0, 10, 0), 3, n=16); k.cyl('dgrey', (0, 10, 0), (0, 12, 0), 3.2, .1, n=16)
A('roof', -22, RH, -22, PI * .75); A('roof2', -26, RH, -24, PI * .75)

# booth and plaza
BX, BZ = 17.5, 17.5
k.booth((BX, Y, BZ), PI * 1.25, 'steel', 'phone2')
A('booth', BX, Y, BZ, PI * .25); A('start', BX, Y, BZ, PI * .25); A('plaza', 14.2, Y, 14.2, -PI * .75); A('plaza2', 13, Y, 20, -PI / 2)


def tree(x, z, s=1):
    with k.at(x, Y, z, k.r(0, 6), s=s):
        k.span('dstone', -.8, 0, -.8, .8, .4, .8, .03, skip='y'); k.cyl('bark', (0, .4, 0), (0, 3.2, 0), .16, .1, n=7)
        g = displace(g_ball(1, 9, 6), .25, 2.5, k.r(0, 9))
        for i in range(9): k.add(k.pick(['leaf', 'leaf2']), g, T(k.r(-1.3, 1.3), k.r(3.5, 5.4), k.r(-1.3, 1.3)) @ R(i) @ S(1.0, .85, 1.0))
        k.post(0, 0, 0, .3, 3, 'wood')


for i in range(4): tree(19, 30 + i * 12); tree(30 + i * 12, 19)
for i in range(3):
    with k.at(21.5, Y, 36 + i * 12, -PI / 2):
        k.box('timberc', (0, .45, 0), (2, .06, .5)); k.box('timberc', (0, .75, -.25), (2, .4, .05))
        for s in (-.8, .8): k.box('iron', (s, .22, 0), (.06, .45, .5))
        k.solid(-1, 0, -.3, 1, .5, .3, 'wood')
# newsstand
with k.at(36, Y, 12.5, PI):
    k.box('green', (0, 1.2, 0), (3, 2.4, 1.6), .03); k.box('green', (0, 2.5, .3), (3.4, .15, 2.4)); k.sgn('shelf', (0, 1.5, .81), 2.6, 1.1)
    for i in range(5): k.sgn(f'poster{i}', (-1.2 + i * .6, .6, .81), .5)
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
for i in range(4):
    a = i * PI / 2
    with k.at(yaw=a): k.solid(-RD - WK, 0, 70, RD + WK, 4, 71, clip=True, id='pen')


if 'noao' in ARGS: k.done()
else: k.done(ao=k.bake(('static',), 4.0, 0.4, 6), pbits=17)
