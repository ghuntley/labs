# Pressure suit built in the T-pose of the shared rig, one part per bone. Faces +z.
import json, os, math
from kit import *
rig = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rig.json')))
J = {b: Vector(rig['J'][i * 3:i * 3 + 3]) for i, b in enumerate(rig['bones'])}
M('suitw', '#d9d7d0', .8, 0, 0, 3); M('suitg', '#8d9094', .7, 0, 0, 3); M('accent', '#d8641e', .6, 0, 0, 13)

def limb(m, bone, child, r0, r1, mat='suitw', bands=()):
    m.part(bone, tuple(J[bone])); a, b = J[bone], J[child]; L = (b - a).length
    prof = [(0, -r0 * .9), (r0 * .7, -r0 * .65), (r0, -r0 * .1)]
    for i in range(1, 8):
        t = i / 8; r = r0 + (r1 - r0) * t; prof.append((r * (1.04 if i % 2 else .97), L * t))
    prof += [(r1, L), (r1 * .7, L + r1 * .6), (0, L + r1 * .85)]
    X = look(a, b); m.lathe(prof, mat, n=14, m=X, smooth=70)
    for t, w, mt in bands:
        r = (r0 + (r1 - r0) * t) * 1.07; m.lathe([(r * .95, L * t - w), (r, L * t - w * .8), (r, L * t + w * .8), (r * .95, L * t + w)], mt, n=14, m=X)

def torso(m, ys, mat):
    rings = []
    for y, w, d, z in ys:
        rings.append([(p[0], y, p[1] + z) for p in superellipse(w, d, 20, 2.6)])
    m.loft(rings, mat, smooth=70)

def suit():
    m = Model('suit', ao=.25)
    m.part('hips', tuple(J['hips']))
    torso(m, [(.80, .10, .08, 0), (.84, .17, .12, 0), (.92, .19, .135, 0), (1.02, .185, .135, 0), (1.06, .17, .12, 0)], 'suitw')
    torso(m, [(.97, .195, .145, 0), (1.03, .195, .145, 0)], 'suitg')
    m.part('spine', tuple(J['spine']))
    torso(m, [(1.0, .17, .125, 0), (1.08, .18, .135, 0), (1.12, .175, .13, 0), (1.18, .19, .14, 0), (1.22, .18, .13, 0)], 'suitw')
    m.part('chest2', tuple(J['chest2']))
    torso(m, [(1.14, .18, .135, 0), (1.2, .205, .155, .005), (1.32, .225, .165, .005), (1.42, .23, .155, 0), (1.48, .19, .13, 0), (1.53, .12, .11, 0)], 'suitw')
    m.box((.24, .16, .08), (0, 1.3, .18), 'offwhite', bevel=.02, seg=2)
    for i in range(3): m.box((.04, .03, .01), (-.06 + i * .06, 1.33, .222), ('lampa', 'lampg', 'dgrey')[i], bevel=0)
    m.box((.16, .04, .01), (0, 1.27, .222), 'dgrey', bevel=0)
    m.box((.46, .62, .22), (0, 1.3, -.25), 'white', bevel=.05, seg=2)
    m.box((.36, .2, .05), (0, 1.42, -.37), 'suitg', bevel=.02); m.box((.47, .06, .23), (0, 1.12, -.25), 'accent', bevel=.01)
    for sx in (-1, 1):
        m.cyl(.03, .08, (sx * .25, 1.55, -.25), 'dgrey', rot=(0, 0, 90), n=8); m.cyl(.03, .08, (sx * .25, 1.05, -.25), 'dgrey', rot=(0, 0, 90), n=8)
        m.tube(curve([(sx * .1, 1.25, .2), (sx * .2, 1.15, .15), (sx * .24, 1.15, 0), (sx * .2, 1.15, -.16)], 4), .018, 'suitg', 6)
    m.cyl(.14, .06, (0, 1.53, 0), 'steel', n=20)
    m.part('head', tuple(J['head']))
    c = (0, 1.68, .01)
    m.ball(.165, c, 'white', (1, 1.05, 1.08), 24)
    m.ball(.15, (0, 1.685, .06), 'visor', (1, .82, .95), 24)
    for sx in (-1, 1): m.box((.04, .05, .08), (sx * .165, 1.72, .03), 'dgrey'); m.box((.03, .035, .01), (sx * .165, 1.72, .072), 'lamp', bevel=0)
    m.box((.05, .02, .2), (0, 1.85, -.02), 'accent', bevel=.005)
    for s, sx in (('L', 1), ('R', -1)):
        limb(m, 'ua' + s, 'fa' + s, .085, .07, bands=((.3, .025, 'accent'),))
        limb(m, 'fa' + s, 'hand' + s, .07, .055, bands=((.85, .015, 'steel'),))
        m.part('hand' + s, tuple(J['hand' + s])); h = J['hand' + s]
        m.ball(.06, (h.x + sx * .07, h.y, h.z), 'suitg', (1.5, .7, 1), 12); m.ball(.025, (h.x + sx * .06, h.y - .01, h.z + .06), 'suitg', (1.6, 1, 1), 8)
        limb(m, 'th' + s, 'sh' + s, .11, .085, bands=((.5, .03, 'suitg'),))
        limb(m, 'sh' + s, 'ft' + s, .085, .07, bands=((.1, .03, 'suitg'),))
        m.part('ft' + s, tuple(J['ft' + s])); f = J['ft' + s]
        m.box((.14, .13, .28), (f.x, .075, f.z + .06), 'suitg', bevel=.04, seg=2); m.box((.15, .03, .3), (f.x, .015, f.z + .06), 'rubber', bevel=.01)
    return m

ALL = [suit]
