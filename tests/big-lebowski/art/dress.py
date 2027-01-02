"""Dresses a finished set: decals where weather and use would mark it, and small clutter scattered over the ground.
Nothing placed here collides or moves an anchor."""
import math, random, zlib
import numpy as np
from kit import nrm, V, gridtri

CELLS = ['crack', 'crack2', 'damp', 'drip', 'moss', 'soot', 'leaves', 'oil', 'grate', 'manhole', 'peel', 'scuff', 'notice', 'poster', 'repair', 'mud']
MASONRY = {'ashlar', 'rubble', 'oldstone', 'drystone', 'mossstone', 'brick', 'stone', 'concrete', 'cinder', 'warehouse'}
PLASTER = {'plaster', 'decay', 'stucco'}
HARD = {'paving', 'flag', 'slab', 'cobble', 'asphalt', 'road', 'checker', 'tarmac', 'sidewalk', 'concrete', 'cement', 'terracotta', 'lino', 'terrazzo'}
TARMAC = {'asphalt', 'road', 'tarmac'}
BOARDS = {'boards', 'parquet', 'planks', 'hardwood'}
DIRT = {'path', 'mud', 'gravel', 'soil', 'chaparral'}
# how neglected each place is
CLUTTER = ['pebble', 'twig', 'leaf', 'scrap', 'clod', 'weed', 'chip', 'book', 'can', 'cup', 'frond', 'butt']


def hint(m, kind, x, y, z, w, h):
    """Notes a place for a decal, in the current frame on a wall facing +Z."""
    if hasattr(m, 'hints'): m.hints.append((kind, m.w((x, y, z)), nrm(m.R @ V(0, 0, 1)), w, h))


class Dresser:
    def __init__(s, st, extra):
        from mathutils import Vector
        from mathutils.bvhtree import BVHTree
        s.st, s.Vec = st, Vector; s.r = random.Random(zlib.crc32(st.name.encode()))
        s.k = st.meta.get('neglect', .35 if st.indoor else .6)
        vs, ts, mats, off = [], [], [], 0
        s.names = []
        def add(name, v, t):
            nonlocal off
            s.names.append(name); vs.append(v); ts.append(t + off); mats.append(np.full(len(t), len(s.names) - 1)); off += len(v)
        for name, (v, n, uv, c, t) in st.arrays().items():
            if name not in ('leaf', 'glow', 'clear', 'chainlink', 'neon', 'dimglow'): add(name, v, t)
        for name, (v, n, uv, c, t) in extra: add('prop', v, t)
        s.bvh = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(ts).tolist(), all_triangles=True) if vs else None
        s.mats = np.concatenate(mats) if mats else None
        s.out = []; s.placed = []; s.clutter = []

    def cast(s, o, d, far=50.):
        if s.bvh is None: return None
        h = s.bvh.ray_cast(s.Vec(o), s.Vec(d), far)
        return None if h[0] is None else (np.array(h[0]), np.array(h[1]), s.names[s.mats[h[2]]], h[3])

    def ground(s, x, z, top=None):
        """(y, material) of whatever lies under (x, z)."""
        st = s.st
        if st.indoor:
            h = s.cast((x, 1.0 if top is None else top, z), (0, -1, 0), 3)
            return (h[0][1], h[2]) if h and h[1][1] > .9 else None
        g = st.h(x, z); h = s.cast((x, g + 1.2 if top is None else top, z), (0, -1, 0), 2.5)
        if h and h[0][1] > g - .05: return (h[0][1], h[2]) if h[1][1] > .9 else None
        for w in st.water:
            if w['r'][0] < x < w['r'][2] and w['r'][1] < z < w['r'][3] and g < w['y'] + .1: return None
        return g, st.layers[int(np.argmax([st.layer_at(x, z, i) for i in range(4)]))]

    def emit(s, kind, P, N, alpha=1., flip=False):
        """P: grid of points, rows bottom to top."""
        i = CELLS.index(kind); e = .006; u0, v0 = (i % 4) / 4 + e, 1 - (i // 4 + 1) / 4 + e; q = .25 - 2 * e
        P = np.asarray(P); r, c, _ = P.shape
        U, W = np.meshgrid(np.linspace(0, 1, c), np.linspace(0, 1, r))
        if flip: U = 1 - U
        uv = np.stack([u0 + U * q, v0 + W * q], -1).reshape(-1, 2)
        v = P.reshape(-1, 3); t = gridtri(r, c)
        if np.cross(v[t[0, 1]] - v[t[0, 0]], v[t[0, 2]] - v[t[0, 0]]) @ N < 0: t = t[:, ::-1]
        s.out.append((v, np.tile(N, (len(v), 1)), uv, np.full((len(v), 3), alpha), t))

    def crowded(s, p, d): return any(np.linalg.norm(p - q) < d for q in s.placed)

    def wall(s, kind, p, n, w, h, alpha=1., on=None, gap=1.):
        """Lays a decal on a flat wall if the whole of it has backing."""
        p, n = np.asarray(p, float), nrm(n)
        if s.crowded(p, gap): return False
        for sg in s.st.meta.get('signs', []):
            if np.linalg.norm(p - np.array(sg[1:4])) < max(sg[5], sg[6]) / 2 + max(w, h) / 2: return False
        T = nrm(np.cross([0, 1, 0], n)); B = np.cross(n, T)
        C = [[p + T * (i - .5) * w + B * (j - .5) * h for i in (0, .5, 1)] for j in (0, .5, 1)]
        for row in C:
            for c in row:
                hit = s.cast(c + n * .25, -n, .4)
                if not hit or abs(hit[3] - .25) > .012 or hit[1] @ n < .97 or (on and hit[2] not in on): return False
        s.emit(kind, [[C[0][0] + n * .006, C[0][2] + n * .006], [C[2][0] + n * .006, C[2][2] + n * .006]], n, alpha, kind not in ('notice', 'poster') and s.r.random() < .5)
        s.placed.append(p); return True

    def floor(s, kind, x, z, w, h=None, a=None, alpha=1., on=None, gap=1.5, top=None):
        h = h or w; a = s.r.uniform(0, 6.28) if a is None else a
        g = s.ground(x, z, top)
        if not g or (on and g[1] not in on): return False
        p = np.array([x, g[0], z])
        if s.crowded(p, gap): return False
        T = np.array([math.cos(a), 0, -math.sin(a)]); B = np.array([-math.sin(a), 0, -math.cos(a)])
        n = 3 if max(w, h) < 2.5 else 5; P = np.zeros((n, n, 3))
        for j in range(n):
            for i in range(n):
                c = p + T * (i / (n - 1) - .5) * w + B * (j / (n - 1) - .5) * h
                q = s.ground(c[0], c[2], g[0] + .5)
                if not q or abs(q[0] - g[0]) > (.03 if s.st.indoor else .12 + .1 * w) or (on and q[1] not in on) or q[1] in ('prop', 'rug', 'carpet'): return False
                P[j, i] = (c[0], q[0] + (.006 if s.st.indoor else .015), c[2])
        s.emit(kind, P, np.array([0, 1., 0]), alpha, s.r.random() < .5); s.placed.append(p); return True

    def bit(s, kind, x, y, z, sc=1.):
        s.clutter.append((CLUTTER.index(kind), x, y, z, s.r.uniform(0, 6.28), sc))

    def near_anchor(s, x, z, d): return any((x - a[0]) ** 2 + (z - a[2]) ** 2 < d * d for a in s.st.anchors.values())

    # ------------------------------------------------------------
    def hints(s):
        r = s.r; b = s.st.meta.get('bounds')
        for kind, p, n, w, h, a, fl, yaw in getattr(s.st, 'decals', []):
            T = np.array([math.cos(yaw), 0, -math.sin(yaw)]); B = np.cross(n, T) if not fl else np.array([-math.sin(yaw), 0, -math.cos(yaw)])
            q = p + n * .008
            s.emit(kind, [[q - T * w / 2 - B * h / 2, q + T * w / 2 - B * h / 2], [q - T * w / 2 + B * h / 2, q + T * w / 2 + B * h / 2]], n, a); s.placed.append(p)
        for kind, p, n, w, h in getattr(s.st, 'hints', []):
            if not (b[0] - 25 < p[0] < b[2] + 25 and b[1] - 25 < p[2] < b[3] + 25): continue
            if kind == 'sill' and r.random() < .25 + .5 * s.k:
                hh = min(h, r.uniform(.7, 1.6)); s.wall('drip', p - [0, hh / 2, 0], n, w, hh, .5 + .5 * s.k, gap=.5)
            elif kind == 'hearth':
                s.wall('soot', p + [0, h / 2, 0], n, w, h, .7, gap=.2)
            elif kind == 'step':
                q = p + n * .5; s.floor('scuff' if s.st.indoor else 'mud', q[0], q[2], 1.3, 1.0, math.atan2(n[0], n[2]), .6, gap=.5)

    def inside(s):
        st, r, k = s.st, s.r, s.k; x0, z0, x1, z1 = st.meta['bounds']; H = min(st.meta.get('H', 3), 6)
        area = (x1 - x0) * (z1 - z0); want = int(min(26, (3 + area / 12) * (.4 + k * 1.4))); got = 0
        for _ in range(want * 25):
            if got >= want: break
            x, z = r.uniform(x0, x1), r.uniform(z0, z1); roll = r.random()
            if roll < .6:
                a = r.choice((0, 1, 2, 3)) * math.pi / 2; d = (math.sin(a), 0, math.cos(a))
                y = r.choice((.6, 1.0, 1.5, 2.0, H - .7)); hit = s.cast((x, y, z), d, 30)
                if not hit: continue
                p, n, m, _ = hit
                if abs(n[1]) > .1: continue
                if n @ np.array(d) > 0: continue
                if m in PLASTER:
                    kind = r.choice(['crack', 'crack2', 'damp', 'damp'] + (['peel', 'peel', 'drip'] if k > .7 else []) + (['scuff'] if y < 1.2 else []))
                    sz = r.uniform(.7, 1.4) if kind != 'scuff' else .8
                    if kind == 'drip': p = p + [0, H - .2 - sz * .6 - y, 0]
                    ok = s.wall(kind, p, n, sz, sz * (1.2 if kind == 'drip' else 1), .35 + .5 * k, PLASTER, 1.2)
                elif m in MASONRY:
                    kind = r.choice(['damp', 'drip', 'crack2'] + (['moss'] if k > .5 and y < 1 else []))
                    sz = r.uniform(1, 2); ok = s.wall(kind, p, n, sz, sz * 1.3, .4 + .4 * k, MASONRY, 1.5)
                elif m in ('wood', 'panel', 'paint', 'panelling', 'tile') and y < 1.2: ok = s.wall('scuff', p, n, .7, .5, .5, {m}, 1.5)
                else: ok = False
            elif roll < .75 and k > .3:
                hit = s.cast((x, 1.5, z), (0, 1, 0), 8)
                ok = False
                if hit and hit[2] in PLASTER and hit[1][1] < -.97:
                    sz = r.uniform(.8, 1.6); p = hit[0]
                    C = [p + [i * sz / 2, 0, j * sz / 2] for j in (-1, 1) for i in (-1, 1)]
                    if not s.crowded(p, 2) and all((q := s.cast(c - [0, .3, 0], (0, 1, 0), .5)) and abs(q[3] - .3) < .01 for c in C):
                        C = [c - [0, .006, 0] for c in C]; s.emit(r.choice(['damp', 'crack']), [[C[0], C[1]], [C[2], C[3]]], np.array([0, -1., 0]), .3 + .4 * k); s.placed.append(p); ok = True
            else:
                g = s.ground(x, z)
                if not g: continue
                if g[1] in HARD: ok = s.floor(r.choice(['crack', 'damp', 'mud', 'crack2']), x, z, r.uniform(.8, 1.6), alpha=.3 + .4 * k, on=HARD)
                elif g[1] in BOARDS: ok = s.floor(r.choice(['scuff', 'damp', 'scuff']), x, z, r.uniform(.7, 1.3), alpha=.25 + .4 * k, on=BOARDS)
                else: ok = False
            got += ok
        # odds and ends along the foot of the walls
        if k < .2: return
        want = int(min(40, (6 + area / 6) * k * 1.5)); got = 0
        for _ in range(want * 20):
            if got >= want: break
            x, z = r.uniform(x0, x1), r.uniform(z0, z1); a = r.choice((0, 1, 2, 3)) * math.pi / 2; d = np.array([math.sin(a), 0, math.cos(a)])
            hit = s.cast((x, .3, z), d, 20)
            if not hit or hit[2] == 'prop': continue
            p = hit[0] - d * r.uniform(.12, .5)
            g = s.ground(p[0], p[2], .6)
            if not g or g[1] == 'prop' or g[0] > .3 or s.near_anchor(p[0], p[2], .7): continue
            if hit[2] in MASONRY or g[1] in ('flag', 'slab', 'cement'): kinds = ['chip', 'chip', 'scrap', 'can', 'cup'] if k > .5 else ['chip', 'scrap']
            else: kinds = ['scrap', 'scrap', 'book'] + (['can', 'cup', 'chip'] if k > .55 else [])
            kind = r.choice(kinds)
            for _ in range(r.randint(1, 3) if kind in ('chip', 'leaf') else 1):
                s.bit(kind, p[0] + r.uniform(-.1, .1), g[0], p[2] + r.uniform(-.1, .1), r.uniform(.7, 1.2)); got += 1

    def outside(s):
        st, r, k = s.st, s.r, s.k; x0, z0, x1, z1 = st.meta['bounds']
        town = st.layers[0] in TARMAC or st.layers[0] in ('concrete', 'sidewalk') or 'street' in st.meta or bool(st.meta.get('town'))
        # places people pass: along paths and around anchors
        seeds = [(a[0], a[2]) for a in st.anchors.values()]
        for P in st.paths.values():
            for (ax, az), (bx, bz) in zip(P, P[1:]):
                n = max(1, int(math.hypot(bx - ax, bz - az) / 6))
                seeds += [(ax + (bx - ax) * i / n, az + (bz - az) * i / n) for i in range(n)]
        seeds = [q for q in seeds if x0 - 5 < q[0] < x1 + 5 and z0 - 5 < q[1] < z1 + 5] or [((x0 + x1) / 2, (z0 + z1) / 2)]
        def spot(rad):
            x, z = r.choice(seeds); a = r.uniform(0, 6.28); d = rad * math.sqrt(r.random()); return x + math.cos(a) * d, z + math.sin(a) * d
        road = bool(st.meta.get('roadw')) and not st.meta.get('street')  # a long open road, as opposed to a city street
        # walls
        got = 0
        for _ in range(0 if road else 900):
            if got > 70: break
            x, z = spot(10); g = s.ground(x, z)
            if not g: continue
            a = r.uniform(0, 6.28); y = g[0] + r.choice((.5, .7, 1.2, 1.7, 2.4, 3.5))
            hit = s.cast((x, y, z), (math.sin(a), 0, math.cos(a)), 14)
            if not hit or abs(hit[1][1]) > .2: continue
            p, n, m, _ = hit; low = y - g[0] < 1
            if m in MASONRY:
                kind = r.choice(['moss', 'damp', 'mud'] if low else ['damp', 'crack', 'drip', 'crack2'] + (['notice', 'poster'] if town and y - g[0] < 2.5 else []))
                on = MASONRY
            elif m in PLASTER:
                kind = r.choice(['damp', 'moss', 'mud'] if low else ['crack', 'crack2', 'crack', 'drip', 'damp'] + (['peel'] if k > .6 else []) + (['notice', 'poster'] if (town) and y - g[0] < 2.5 else []))
                on = PLASTER
            elif m in ('planks', 'siding', 'blackwood', 'paint') and 1 < y - g[0] < 2.2 and r.random() < .3: kind, on = 'notice', {m}
            else: continue
            sz = {'notice': .6, 'poster': .8, 'moss': r.uniform(.8, 1.3)}.get(kind) or r.uniform(1, 1.8)
            if kind == 'moss': p = np.array([p[0], g[0] + sz * .42, p[2]])
            paper = kind in ('notice', 'poster')
            if paper and r.random() < .5: continue
            got += s.wall(kind, p, nrm(n * [1, 0, 1]), sz, sz * (1.3 if kind == 'drip' else .8 if kind == 'moss' else 1), 1 if paper else .5 + .4 * k, on, 2.5)
        # ground
        got = 0
        for _ in range(1500):
            if got > (160 if road else 90): break
            x, z = spot(4 if road else 10); g = s.ground(x, z)
            if not g: continue
            m = g[1]
            if m in TARMAC:
                kind = r.choice(['crack', 'crack2', 'repair', 'oil', 'oil', 'manhole', 'leaves'] if not road else ['crack', 'crack2', 'repair', 'repair', 'oil'])
                sz = .8 if kind == 'manhole' else r.uniform(1.4, 3)
                got += s.floor(kind, x, z, sz, alpha=.8, on=TARMAC, gap=8 if road else 3)
            elif m in HARD:
                kind = r.choice(['crack', 'crack', 'damp', 'leaves', 'oil', 'crack2', 'mud']); got += s.floor(kind, x, z, r.uniform(1, 2), alpha=.6, on=HARD, gap=3)
            elif m in DIRT and r.random() < .5:
                got += s.floor(r.choice(['mud', 'crack2' if m == 'chaparral' else 'leaves', 'damp']), x, z, r.uniform(1.2, 2.4), alpha=.5, on=DIRT, gap=4)
        # drains in the gutter beside each kerb
        for f in st.floors:
            if f[5] != .12 or f[6] != .12 or f[4] != 0 or st.meta.get('street'): continue
            cx, cz, hx, hz = f[1:5]; alongx = hx > hz; L = hx if alongx else hz
            for t in np.arange(-L + 6, L - 4, 22):
                for sg in (-1, 1):
                    x, z = (cx + t, cz + sg * (hz + .3)) if alongx else (cx + sg * (hx + .3), cz + t)
                    if x0 - 10 < x < x1 + 10 and z0 - 10 < z < z1 + 10: s.floor('grate', x, z, .7, .7, 0 if alongx else math.pi / 2, 1, TARMAC, .5)
        # clutter
        want = 900 if road else 700 if town else 1400; got = 0
        if k < .3: want = int(want * k * 2)  # tended grounds
        for _ in range(want * 4):
            if got >= want: break
            x, z = spot(7 if road else 16)
            if not (x0 - 8 < x < x1 + 8 and z0 - 8 < z < z1 + 8): continue
            g = s.ground(x, z)
            if not g: continue
            y, m = g
            if m in ('prop',) or (not town and y - st.h(x, z) > .3): continue
            # is there a wall or kerb close by? Litter gathers against them.
            a = r.uniform(0, 6.28); hit = s.cast((x, y + .06, z), (math.sin(a), 0, math.cos(a)), 1.2)
            edge = hit is not None and hit[2] != 'prop'
            if edge: x, z = hit[0][0] - math.sin(a) * r.uniform(.08, .4), hit[0][2] - math.cos(a) * r.uniform(.08, .4); g = s.ground(x, z, y + .4)
            if not g or g[1] == 'prop': continue
            y, m = g
            if m in HARD:
                if not edge and r.random() < .8: continue
                kinds = ['leaf', 'leaf', 'pebble', 'pebble', 'weed', 'scrap', 'scrap', 'butt'] if edge else ['leaf', 'pebble', 'butt', 'scrap']
                if r.random() < .12 * (.5 + k): kinds = [r.choice(['can', 'cup', 'frond'])]
            elif m in ('leaves', 'forest'): kinds = ['twig', 'twig', 'leaf', 'leaf', 'pebble']
            elif m in DIRT: kinds = ['pebble', 'pebble', 'pebble', 'twig', 'leaf', 'leaf'] + (['clod'] if m == 'soil' else []) if m != 'chaparral' else ['pebble', 'pebble', 'pebble', 'twig', 'twig', 'weed', 'clod']
            elif m == 'drygrass': kinds = ['weed', 'weed', 'twig', 'pebble', 'leaf']
            elif m == 'lawn':
                if r.random() < .85: continue
                kinds = ['leaf', 'leaf', 'twig'] + (['frond'] if r.random() < .1 else [])
            elif m in ('shingle', 'sand'): kinds = ['pebble', 'pebble', 'twig', 'weed'] if m == 'shingle' else ['twig', 'pebble', 'scrap', 'frond'] if r.random() < .15 else []
            elif m in ('grass', 'meadow'):
                if r.random() < .6 and not edge: continue
                kinds = ['weed', 'leaf', 'twig', 'pebble'] if not edge else ['weed', 'weed', 'leaf']
            else: continue
            if not kinds: continue
            if road and m in TARMAC and r.random() < .7: continue
            kind = r.choice(kinds)
            if kind in ('weed', 'clod') and s.near_anchor(x, z, 1.0): continue
            for _ in range(1 if kind in ('scrap', 'can', 'cup', 'frond') else r.randint(1, 4)):
                cx, cz = x + r.gauss(0, .35), z + r.gauss(0, .35); q = s.ground(cx, cz, y + .4)
                if q and abs(q[0] - y) < .15 and q[1] != 'prop': s.bit(kind, cx, q[0], cz, r.uniform(.6, 1.5)); got += 1


def dress(st, extra):
    if 'bounds' not in st.meta or st.meta.get('bare'): return
    d = Dresser(st, extra)
    d.hints()
    if not st.meta.get('nodress'): d.inside() if st.indoor else d.outside()
    keep = st.meta.get('clean', [])  # rectangles kept free of clutter and floor decals, e.g. bowling lanes
    inside = lambda x, z: any(a <= x <= c and b <= z <= e for a, b, c, e in keep)
    if keep:
        d.clutter = [c for c in d.clutter if not inside(c[1], c[3])]
        d.out = [o for o in d.out if not (o[1][0][1] > .7 and inside(o[0][:, 0].mean(), o[0][:, 2].mean()))]
    st.meta['wear'] = round(d.k, 2)
    if d.out: st.g['decal'] = d.out
    if d.clutter:
        r = random.Random(1); r.shuffle(d.clutter)  # any prefix is an even thinning
        st.clutter = np.array(d.clutter, np.float32)
    print(f'  dressed {st.name}: {len(d.out)} decals, {len(d.clutter)} bits')
