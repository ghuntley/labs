"""Plain stand-in geometry for every planned set that has no builder yet.
blender -b --python blockout.py -- [names]"""
import os, sys, math, zlib
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from common import *
from plan import PLAN


def block(name, P):
    W, D, H = P['W'], P['D'], P['H']; seed = zlib.crc32(name.encode()) % 1000
    if H:
        ops = {'n': [win(W / 2, min(1.6, W * .4), min(1.5, H * .45), min(.9, H * .5))]} if W > 3 else {}
        if W > 3: ops['s'] = [dr(W / 2)]
        s = room(name, W, D, H, ('plaster', '#b8b0a0'), ('boards', None), ops, 'street', cornice=False, seed=seed, light=1.5, rng=max(W, D))
        n = max(1, int(D // 7))
        for i in range(n): ceil_light(s, 0, -D / 2 + D * (i + .5) / n, H, 1.0, 9)
    else:
        size = max(W, D) + 60; grassy = name in ('park', 'moor', 'pitch', 'deep')
        s = land(name, size, (-W / 2, -D / 2, W / 2, D / 2), ('grass' if grassy else 'asphalt', 'path', 'paving', 'mud'), seed, 33, grass=0, hills=10); s.shape(lambda x, z: 0 * x)
        if not grassy:
            for sx in (-1, 1):
                s.m('ashlar'); s.box(sx * W / 2 - (0 if sx > 0 else 8), 0, -D / 2, sx * W / 2 + (8 if sx > 0 else 0), 14, D / 2)
                pavement(s, min(sx * W / 2, sx * (W / 2 - 4)), -D / 2, max(sx * W / 2, sx * (W / 2 - 4)), D / 2)
        if name == 'pitch':
            s.m('matte', '#e8e8e0')
            for x in (-10, 10): s.box(x - .05, 0, -16, x + .05, .02, 16)
            for z in (-16, 0, 16): s.box(-10, 0, z - .05, 10, .02, z + .05)
            for z in (-16, 16):
                for x in (-2, 2): s.cyl(x, 0, z, .06, 2, 8)
                s.rod((-2, 2, z), (2, 2, z), .06)
            for x in (-13, 13):
                for z in (-14, 14): s.m('metal', '#555555'); s.cyl(x, 0, z, .15, 10, 8); s.light(x * .8, 9, z, '#fff0d8', 3, 30)
    s.meta['bare'] = 1
    for k, v in P['a'].items():
        x, z, r = v[:3]; y = v[3] if len(v) > 3 else None
        A(s, k, x, z, ry=math.atan2(math.sin(r), math.cos(r)), y=y)
    if name == 'princes': s.paths['run'] = [[5, 120], [5, -100], [0, -110]]
    if name == 'leith': s.paths['run'] = [[7, 60], [7, -62]]
    return s


only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for name, P in PLAN.items():
    if only and name not in only: continue
    if not only and os.path.exists(os.path.join(HERE, 'sets', name + '.py')): continue
    block(name, P).save(rays=6)
