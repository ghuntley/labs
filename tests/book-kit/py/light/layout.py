"""Game layouts: the floor plan, obstacles, openings and marks a set is built around.

The schema is build's `dress` description plus a few aliases. Every field is optional.

    {
      "footprint": [x0, z0, x1, z1] | [[x, z], ...] | [[x0, z0, x1, z1], ...],   # or "areas", or "bounds": [x0,y0,z0,x1,y1,z1]
      "y": 0, "height": 2.8,                     # "ceil" and a numeric "ceiling" are read as height
      "openings": [{"kind": "door"|"window"|"arch"|"open"|"shopfront", "at": [x, z], "w": 1.3, "h": 1.6, "sill": 0.8, "id": "w1",
                    "normal": [x, 0, z]}],       # normal points indoors and is derived when absent
      "blocks": [[x0, z0, x1, z1], [x, z, r], [x0, y0, z0, x1, y1, z1], {"at": [x, z], "r": 0.5, "h": 1},
                 {"at": [x, z], "size": [w, h, d], "yaw": 0}],
      "colliders": [{"type": "box", "c": [x,y,z], "h": [hx,hy,hz], "yaw": 0}, {"type": "cyl", "c": .., "r": .., "h": ..}],
      "blockHeight": 1.0,                        # height given to flat blocks
      "marks": {"start": [x, y, z] | [x, y, z, yaw] | [x, z] | {"pos": [x, y, z], "yaw": 0}},
      "markFormat": "xyz" | "xzyaw",             # how three-number marks read
      "keepClear": [{"at": [x, z] | "mark", "r": 1}, [x0, z0, x1, z1]],
      "paths": [{"points": [[x, z] | "mark" | "door0", ...], "width": 1.2}],
      "anchors": [{"prop": "desk_oak", "at": [x, z], "yaw": 0}],
      "existing": [{"pos": [x, y, z], "size": [w, h, d], "yaw": 0, "top": 0.75}],
      "cameras": {"main": {"pos": [..], "target": [..], "fov": 50}},
      "portals": [{"pos", "normal", "size"}], "lights": [..], "sun": .., "sky": ..
    }

A list of such descriptions (one per room) is read as their union. A whole scene or inventory file is accepted too:
its own fields win over those of its nested "layout", "collision" or "rooms".
"""
import copy, json, math, os
import numpy as np

ALIAS = {'keep_clear': 'keepClear', 'skip_walls': 'skipWalls', 'block_height': 'blockHeight', 'mark_format': 'markFormat', 'ceil': 'height'}
LISTS = ('openings', 'blocks', 'colliders', 'keepClear', 'paths', 'anchors', 'existing', 'portals', 'lights')
GLAZED = ('window', 'shopfront', 'glazing', 'glass')


def _num(v):
    return isinstance(v, (int, float, np.floating, np.integer)) and not isinstance(v, bool)


def _p3(p, y=0.0):
    p = [float(v) for v in p]
    return [p[0], y, p[1]] if len(p) == 2 else p[:3]


def _xz(p):
    return [float(p[0]), float(p[-1] if len(p) >= 3 else p[1])]


def _seg(a, b, p):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / max(dx * dx + dz * dz, 1e-12)))
    return math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)


def _hits(c, x, z, r):
    dx, dz = x - c['c'][0], z - c['c'][2]
    if c.get('type') != 'box':
        return math.hypot(dx, dz) < c.get('r', 0) + r
    s, k = math.sin(c.get('yaw', 0) or 0), math.cos(c.get('yaw', 0) or 0)
    lx, lz = dx * k - dz * s, dx * s + dz * k
    return math.hypot(max(abs(lx) - c['h'][0], 0), max(abs(lz) - c['h'][2], 0)) < r


def _in_poly(P, x, z):
    inside = False
    for i in range(len(P)):
        (ax, az), (bx, bz) = P[i - 1], P[i]
        if (az > z) != (bz > z) and x < ax + (z - az) * (bx - ax) / (bz - az):
            inside = not inside
    return inside


def _area(P):
    return 0.5 * sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P)))


def _rect(a):
    a = [float(v) for v in a[:4]]
    return [min(a[0], a[2]), min(a[1], a[3]), max(a[0], a[2]), max(a[1], a[3])]


def footprint(f):
    """-> (rects, polygons)."""
    if f is None:
        return [], []
    if isinstance(f, dict):
        if f.get('rects'):
            return footprint(f['rects'])
        if f.get('points'):
            return footprint(f['points'])
        if f.get('r') and f.get('at') is not None:
            (x, z), r = _xz(f['at']), float(f['r'])
            f = [[x + r * math.cos(t), z + r * math.sin(t)] for t in np.linspace(0, 2 * math.pi, 25)[:-1]]
        else:
            return [], []
    f = [list(v) if not _num(v) else v for v in f]
    if not f:
        return [], []
    if _num(f[0]):
        return ([_rect(f)] if len(f) >= 4 else []), []
    if len(f[0]) == 4:
        return [_rect(a) for a in f], []
    P = [_xz(p) for p in f]
    if len(P) > 1 and P[0] == P[-1]:
        P = P[:-1]
    if len(P) < 3:
        return [], []
    if _area(P) < 0:
        P = P[::-1]
    A = np.array(P)
    lo, hi = A.min(0), A.max(0)
    if len(P) == 4 and abs(_area(P) - np.prod(hi - lo)) < 1e-3 * max(1, np.prod(hi - lo)):
        return [[*map(float, lo), *map(float, hi)]], []
    return [], [P]


def collider(b, y=0.0, h=1.0):
    """Any accepted obstacle form -> {type:'box', c, h, yaw} or {type:'cyl', c, r, h}. None when unreadable."""
    if isinstance(b, dict):
        if 'c' in b:
            return {'type': 'cyl' if 'r' in b else 'box', **b}
        if 'box' in b:
            return collider(b['box'], y, h)
        if 'cyl' in b and len(b['cyl']) == 5:
            x, y0, z, r, hh = map(float, b['cyl'])
            return {'type': 'cyl', 'c': [x, y0 + hh / 2, z], 'r': r, 'h': hh}
        at = b.get('at', b.get('pos'))
        if at is None or isinstance(at, str):
            return None
        p = _p3(at, y)
        s = b.get('size')
        hh = float(b['h']) if _num(b.get('h')) else h
        if s is not None:
            w, sh, d = (s[0], s[1], s[2]) if len(s) == 3 else (s[0], hh, s[1])
            return {'type': 'box', 'c': [p[0], p[1] + sh / 2, p[2]], 'h': [w / 2, sh / 2, d / 2], 'yaw': float(b.get('yaw', 0))}
        return {'type': 'cyl', 'c': [p[0], p[1] + hh / 2, p[2]], 'r': float(b.get('r', 0.5)), 'h': hh}
    b = [float(v) for v in b]
    if len(b) == 3:
        return {'type': 'cyl', 'c': [b[0], y + h / 2, b[1]], 'r': b[2], 'h': h}
    if len(b) in (4, 5):
        hh = b[4] if len(b) == 5 else h
        b = [b[0], y, b[1], b[2], y + hh, b[3]]
    if len(b) != 6:
        return None
    lo, hi = np.minimum(b[:3], b[3:]), np.maximum(b[:3], b[3:])
    return {'type': 'box', 'c': [float(v) for v in (lo + hi) / 2], 'h': [float(v) for v in (hi - lo) / 2], 'yaw': 0}


def mark(m, y=0.0, fmt='xyz'):
    if isinstance(m, dict):
        p = m.get('pos', m.get('at', m.get('position')))
        if p is None:
            return None
        return {**{k: v for k, v in m.items() if k not in ('at', 'position')}, 'pos': _p3(p, y), 'yaw': float(m.get('yaw') or 0.0)}
    m = [float(v) for v in m]
    if len(m) == 3 and fmt == 'xzyaw':
        return {'pos': [m[0], y, m[1]], 'yaw': m[2]}
    return {'pos': _p3(m, y), 'yaw': m[3] if len(m) > 3 else 0.0}


class Layout(dict):
    """A normalised layout. Keys: bounds, areas, polygons, rooms, y, height, openings, colliders, marks, keepClear, paths,
    anchors, existing, cameras, src."""
    __getattr__ = dict.get

    def at(self, name, dy=0.0):
        """Position of a mark or opening, or of an [x, z] / [x, y, z] point."""
        if isinstance(name, str):
            if name in self['marks']:
                p = self['marks'][name]['pos']
            else:
                o = next((o for o in self['openings'] if o['id'] == name), None)
                if o is None:
                    raise KeyError(f'no mark or opening {name!r}; marks: {", ".join(self["marks"])}')
                p = [o['at'][0], self['y'], o['at'][1]]
        else:
            p = _p3(name, self['y'])
        return [p[0], p[1] + dy, p[2]]

    def yaw(self, name):
        return self['marks'][name].get('yaw', 0.0)

    @property
    def center(self):
        b = self['bounds'] or [0] * 6
        return [(b[0] + b[3]) / 2, self['y'], (b[2] + b[5]) / 2]

    @property
    def size(self):
        b = self['bounds'] or [0] * 6
        return [b[3] - b[0], b[4] - b[1], b[5] - b[2]]

    def inside(self, x, z):
        return any(a[0] <= x <= a[2] and a[1] <= z <= a[3] for a in self['areas']) or any(_in_poly(P, x, z) for P in self['polygons'])

    def free(self, x, z, r=0.3, clear=True):
        """True when a disc of radius r at (x, z) is on the floor and clear of obstacles, kept-clear zones and paths."""
        if not all(self.inside(x + dx, z + dz) for dx, dz in ((r, 0), (-r, 0), (0, r), (0, -r))):
            return False
        if any(_hits(c, x, z, r) for c in self['colliders']):
            return False
        if clear:
            if any(_hits(c, x, z, r) for c in self['keepClear']):
                return False
            for p in self['paths']:
                if any(_seg(a, b, (x, z)) < r + p['width'] / 2 for a, b in zip(p['points'], p['points'][1:])):
                    return False
        return True

    def walls(self):
        """Boundary segments: [{a:[x,z], b:[x,z], mid, normal:[x,z] (inward), yaw, length, openings:[{..., t}]}].
        `t` is the distance of an opening's centre from `a`; `yaw` faces inward."""
        out = []

        def add(a, b, n):
            a, b = [float(a[0]), float(a[1])], [float(b[0]), float(b[1])]
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 1e-4:
                return
            # shapes.wall puts its inner face toward (-dz, dx)
            if (-(b[1] - a[1])) * n[0] + (b[0] - a[0]) * n[1] < 0:
                a, b = b, a
            out.append({'a': a, 'b': b, 'mid': [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'normal': [float(n[0]), float(n[1])],
                        'yaw': math.atan2(n[0], n[1]), 'length': L, 'openings': []})
        A = self['areas']
        inn = lambda x, z: any(a[0] < x < a[2] and a[1] < z < a[3] for a in A)
        xs = sorted({v for a in A for v in (a[0], a[2])}); zs = sorted({v for a in A for v in (a[1], a[3])})
        e = 0.005

        def run(fixed, cuts, horiz, d):
            s0 = None
            for i, c in enumerate(cuts):
                on = False
                if i < len(cuts) - 1:
                    m = (c + cuts[i + 1]) / 2
                    on = (inn(m, fixed + d * e) and not inn(m, fixed - d * e)) if horiz else (inn(fixed + d * e, m) and not inn(fixed - d * e, m))
                if on and s0 is None:
                    s0 = c
                if not on and s0 is not None:
                    add(*(([s0, fixed], [c, fixed], [0, d]) if horiz else ([fixed, s0], [fixed, c], [d, 0])))
                    s0 = None
        for z in zs:
            run(z, xs, True, 1); run(z, xs, True, -1)
        for x in xs:
            run(x, zs, False, 1); run(x, zs, False, -1)
        for P in self['polygons']:
            for i in range(len(P)):
                a, b = P[i], P[(i + 1) % len(P)]
                L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
                add(a, b, [-(b[1] - a[1]) / L, (b[0] - a[0]) / L])
        for o in self['openings']:
            if not out:
                break
            w = min(out, key=lambda w: _seg(w['a'], w['b'], o['at']))
            if _seg(w['a'], w['b'], o['at']) > 1.5:
                continue
            d = np.subtract(w['b'], w['a']) / w['length']
            hw = min(o['w'], w['length']) / 2
            t = float(np.clip(np.dot(np.subtract(o['at'], w['a']), d), hw, max(hw, w['length'] - hw)))
            w['openings'].append({**o, 't': t})
        return out

    def portals(self):
        """Portals given in the layout, else one per window."""
        if self.get('given'):
            return copy.deepcopy(self['given'])
        return [{'pos': [o['at'][0], self['y'] + o['sill'] + o['h'] / 2, o['at'][1]], 'normal': list(o['normal']), 'size': [o['w'], o['h']]}
                for o in self['openings'] if o['kind'] in GLAZED and o.get('normal') and not o.get('inner') and not o.get('exterior')]


def _clean(d):
    d = {ALIAS.get(k, k): v for k, v in d.items() if v is not None}
    if not _num(d.get('height')) and _num(d.get('ceiling')):
        d['height'] = d['ceiling']
    return d


def _flatten(src, variant=None):
    """Merge nested descriptions under the top-level one."""
    if isinstance(src, (list, tuple)):
        src = {'layout': list(src)}
    top = _clean(src)
    V = top.get('variants')
    if isinstance(V, dict) and V and not top.get('kind'):
        v = V.get(variant) if variant else next(iter(V.values()))
        if isinstance(v, dict) and v.get('kind'):
            top = {**_clean(v), **{k: x for k, x in top.items() if k != 'variants'}}
    nested = []
    if isinstance(top.get('collision'), dict):
        nested.append(_clean(top['collision']))
    lay = top.get('layout')
    rooms = [_clean(r) for r in (lay if isinstance(lay, list) else [lay]) if isinstance(r, dict) and r]
    if not rooms and isinstance(top.get('rooms'), list):
        rooms = [_clean(r) for r in top['rooms'] if isinstance(r, dict)]
    nested += rooms
    if not nested:
        return top, [top]
    out = {}
    for n in nested:
        for k, v in n.items():
            if k in LISTS and isinstance(v, list):
                out.setdefault(k, []).extend(v)
            elif k in ('marks', 'cameras') and isinstance(v, dict):
                out.setdefault(k, {}).update(v)
            elif k == 'height' and _num(v) and _num(out.get(k)):
                out[k] = max(out[k], v)
            elif k == 'y' and _num(v) and _num(out.get(k)):
                out[k] = min(out[k], v)
            else:
                out.setdefault(k, v)
    if len(rooms) > 1:
        out['_prints'] = [r.get('footprint', r.get('areas')) for r in rooms]
        out.pop('footprint', None)
    if top.get('footprint') is not None or top.get('areas') is not None:
        for k in ('footprint', 'areas', '_prints'):
            out.pop(k, None)
    for k, v in top.items():
        if k in ('marks', 'cameras') and isinstance(v, dict):
            out[k] = {**out.get(k, {}), **v}
        elif v in ([], {}) and k in out:
            continue
        else:
            out[k] = v
    if isinstance(top.get('walkable'), dict) and not any(k in out for k in ('footprint', 'areas', '_prints')):
        out['footprint'] = top['walkable'].get('outline')
    return out, rooms or [out]


def read(src, variant=None):
    """Load and normalise a layout from a path, a dict or a list of dicts."""
    if isinstance(src, Layout):
        return src
    if isinstance(src, (str, os.PathLike)):
        src = json.load(open(src))
    L, rooms = _flatten(src, variant)
    num = lambda k, d: float(L[k]) if _num(L.get(k)) else d
    y, h, bh = num('y', 0.0), num('height', 3.0), num('blockHeight', 1.0)
    areas, polys = [], []
    for f in L.get('_prints') or [L.get('footprint', L.get('areas', L.get('area') if isinstance(L.get('area'), list) else None))]:
        a, p = footprint(f)
        areas += a; polys += p
    b = L.get('bounds')
    if b is not None:
        b = [float(v) for v in b]
        if len(b) == 4:
            b = [b[0], y, b[1], b[2], y + h, b[3]]
        else:
            y, h = num('y', b[1]), num('height', b[4] - b[1])
        if not areas and not polys:
            areas = [[b[0], b[2], b[3], b[5]]]
    elif areas or polys:
        pts = np.array([q for a in areas for q in (a[:2], a[2:])] + [q for P in polys for q in P], float)
        lo, hi = pts.min(0), pts.max(0)
        b = [float(lo[0]), y, float(lo[1]), float(hi[0]), y + h, float(hi[1])]

    fmt = L.get('markFormat', 'xyz')
    marks = {k: m for k, m in ((k, mark(v, y, fmt)) for k, v in (L.get('marks') or {}).items()) if m}
    out = Layout(bounds=b, areas=areas, polygons=polys, rooms=rooms, y=y, height=h, marks=marks, src=src)
    obs = L.get('colliders') or L.get('blocks') or []
    out['colliders'] = [c for c in (collider(c, y, bh) for c in obs) if c]
    ops, count = [], {}
    for o in L.get('openings') or []:
        if not isinstance(o, dict) or o.get('at') is None or isinstance(o['at'][0], str):
            continue
        kind = o.get('kind', 'door')
        win = kind in GLAZED
        stem = 'window' if win else 'door'
        i = count[stem] = count.get(stem, -1) + 1
        ops.append({**o, 'id': o.get('id', f'{stem}{i}'), 'kind': kind, 'at': _xz(o['at']),
                    'w': float(o.get('w', o.get('width', 1.2 if win else 1.0))), 'h': float(o.get('h', o.get('height', 1.5 if win else 2.1))),
                    'sill': float(o.get('sill', 0.9 if win else 0.0))})
    out['openings'] = ops
    if any(not o.get('normal') for o in ops):
        walls = out.walls()
        for o in ops:
            if not o.get('normal') and walls:
                w = min(walls, key=lambda w: _seg(w['a'], w['b'], o['at']))
                o['normal'] = [w['normal'][0], 0.0, w['normal'][1]]

    def pt(p):
        try:
            return _xz(out.at(p))
        except (KeyError, TypeError, ValueError, IndexError):
            return None
    out['keepClear'] = []
    for c in L.get('keepClear') or []:
        if isinstance(c, str):
            c = {'at': c, 'r': 0.8}
        if isinstance(c, dict) and 'at' in c:
            c = {**c, 'at': pt(c['at'])}
        c = collider(c, y, h)
        if c:
            out['keepClear'].append(c)
    out['paths'] = []
    for q in list(L.get('paths') or []) + list(L.get('routes') or []):
        pts = (q.get('points') or q.get('path') or q.get('marks') or []) if isinstance(q, dict) else q
        pts = [p for p in map(pt, pts) if p]
        if len(pts) > 1:
            out['paths'].append({'points': pts, 'width': float(q.get('width', 1.2)) if isinstance(q, dict) else 1.2})
    an = L.get('anchors') or []
    out['anchors'] = [{'id': k, **v} for k, v in an.items()] if isinstance(an, dict) else list(an)
    out['existing'] = list(L.get('existing') or [])
    out['cameras'] = dict(L.get('cameras') or {})
    out['given'] = list(L.get('portals') or [])
    out['lights'] = list(L.get('lights') or [])
    for k in ('sun', 'sky', 'indoor', 'fx', 'env', 'look'):
        if k in L:
            out[k] = L[k]
    return out


def _triangulate(P):
    """Ear clipping of a counter-clockwise polygon."""
    P = [tuple(p) for p in P]
    idx, tris = list(range(len(P))), []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1
        for i in range(len(idx)):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            A, B, C = P[a], P[b], P[c]
            if cr(A, B, C) <= 1e-9:
                continue
            if any(cr(A, B, P[j]) >= 0 and cr(B, C, P[j]) >= 0 and cr(C, A, P[j]) >= 0 for j in idx if j not in (a, b, c)):
                continue
            tris.append((a, b, c)); idx.pop(i)
            break
        else:
            break
    if len(idx) == 3:
        tris.append(tuple(idx))
    return np.array(tris, int).reshape(-1, 3)


def _cap(L, y, up):
    import kitgeo
    V, I = [], []
    for a in L['areas']:
        o = len(V); V += [(a[0], a[1]), (a[2], a[1]), (a[2], a[3]), (a[0], a[3])]; I += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    for P in L['polygons']:
        o = len(V); V += [tuple(p) for p in P]; I += [tuple(t + o) for t in _triangulate(P)]
    V = np.array(V, float); I = np.array(I, int)
    # counter-clockwise in (x, z) faces down
    return kitgeo.Mesh(np.c_[V[:, 0], np.full(len(V), y), V[:, 1]], I[:, ::-1] if up else I, np.tile([0, 1.0 if up else -1.0, 0], (len(V), 1)), V)


def shell(L, thick=0.2, ceiling=True, floor=True, doors=False):
    """Blockout geometry around a layout. -> ({'floor','ceiling','walls': Mesh}, [portals])."""
    from . import shapes as S
    import kitgeo
    y, h = L['y'], L['height']
    out, holes = {}, []
    if floor:
        out['floor'] = S.world_uv(_cap(L, y, True))
    if ceiling:
        out['ceiling'] = S.world_uv(_cap(L, y + h, False))
    walls = []
    for w in L.walls():
        cut = sorted((o for o in w['openings'] if (doors or o['kind'] != 'door') and o['kind'] not in ('niche', 'hatch')), key=lambda o: o['t'])
        kept, end = [], -1e9
        for o in cut:
            ow = min(o['w'], w['length'] - 0.02)
            if o['t'] - ow / 2 >= end and ow > 0.05 and o['sill'] < h:
                kept.append((o, (o['t'], ow, o['sill'], min(h, o['sill'] + o['h'])))); end = o['t'] + ow / 2
        m, hs = S.wall(w['a'], w['b'], h, thick, [c for _, c in kept], y=y)
        walls.append(m)
        holes += [{k: [float(x) for x in v] for k, v in q.items()} for q in hs]
    if walls:
        out['walls'] = kitgeo.merge(walls)
    return out, holes
