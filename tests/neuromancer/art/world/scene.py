# Authoring a set: geometry, placed pieces, lights and the facts the game needs.
import json, math, os, random, subprocess, contextlib
import numpy as np
from common import *
import geo, kit, surf, baker
from geo import *

_lay = None
def layouts():
    global _lay
    if _lay is None:
        f = f'{WORK}/layouts.json'
        if not os.path.exists(f): subprocess.run(['node', os.path.join(HERE, 'layouts.mjs'), f], check=True)
        _lay = json.load(open(f))
    return _lay

# ------------------------------------------------------------------ lights, kept in a transformable form
def _light(g, kind, **k):
    L = dict(kind=kind, **k)
    for a in ('p', 'a', 'b'):
        if a in L: L[a] = [float(v) for v in g.w(L[a])]
    for a in ('d', 'u', 'v'):
        if a in L and L[a] is not None: L[a] = [float(v) for v in td(g.M, L[a])]
    g.lights.append(L); return L

def _install():
    def point(s, p, c=3000, i=5, rng=None, rad=0.05, **k): return _light(s, 'point', p=p, c=c, i=i, rng=rng, rad=rad, **k)
    def spot(s, p, d=(0, -1, 0), c=3000, i=10, cone=60, inner=None, rng=None, rad=0.05, **k): return _light(s, 'spot', p=p, d=d, c=c, i=i, cone=cone, inner=inner, rng=rng, rad=rad, **k)
    def spot_at(s, p, t, c=3000, i=10, cone=60, **k): return s.spot(p, A(t) - A(p), c, i, cone, **k)
    def area(s, p, u, v, c=3000, i=5, d=None, rng=None, **k):
        """Rectangular light; u and v are half axes; i is radiance. Faces cross(u,v) or d."""
        return _light(s, 'rect', p=p, u=u, v=v, c=c, i=i, d=d if d is not None else np.cross(u, v), rng=rng, **k)
    def panel_light(s, p, w, h, d=(0, -1, 0), c=3000, i=5, **k):
        """Rectangular light of w x h facing d."""
        u, v = baker.perp(d)
        if abs(A(d)[1]) > 0.9: u, v = A((1, 0, 0)), A((0, 0, 1))
        return s.area(p, u * w / 2, v * h / 2, c, i, d=d, **k)
    def strip(s, a, b, c=3000, i=5, rng=None, rad=0.03, d=None, soft=0.7, **k): return _light(s, 'tube', a=a, b=b, c=c, i=i, rng=rng, rad=rad, d=d, soft=soft, **k)
    Geo.point, Geo.spot, Geo.spot_at, Geo.area, Geo.alight, Geo.strip = point, spot, spot_at, area, panel_light, strip
_install()

def xlight(L, M, k=1.0, c=None):
    L = dict(L)
    for a in ('p', 'a', 'b'):
        if a in L: L[a] = list(tp(M, L[a]))
    for a in ('d', 'u', 'v'):
        if L.get(a) is not None: L[a] = list(td(M, L[a]))
    L['i'] = L['i'] * k
    if c is not None: L['c'] = c
    return L

def compile_light(L):
    o = _compile(L)
    # soften the near field so that surfaces beside a lamp keep their detail
    o[23] = L.get('near', 0.3 if L['kind'] == 'tube' else 0.25)
    return o
def _compile(L):
    k = L['kind']; sh = L.get('shadow', True); o = dict(c=L['c'], i=L['i'], rng=L.get('rng'), shadow=sh)
    if k == 'point': return baker.point(L['p'], rad=L['rad'], **o)
    if k == 'spot': return baker.spot(L['p'], L['d'], cone=L['cone'], inner=L.get('inner'), rad=L['rad'], **o)
    if k == 'rect': return baker.rect(L['p'], L['u'], L['v'], d=L['d'], two=L.get('two', False), **o)
    if k == 'tube': return baker.tube(L['a'], L['b'], rad=L['rad'], d=L.get('d'), soft=L.get('soft', 0.7), **o)


class Inst:
    def __init__(s, name, M, **o): s.name, s.M, s.o = name, M, o


class Set(Geo):
    def __init__(s, id, v='', build=None):
        super().__init__(id + ':' + (build or ''))
        D = layouts(); s.id, s.v, s.build = id, v, build if build is not None else v
        s.L = D['layouts'].get(id, dict(areas=[[-5, -5, 5, 5]], blocks=[], marks={'start': [0, 0, 0]}, ceil=3))
        s.use = D['use'].get(id, {})
        s.R = random.Random(id)          # stable across lighting variants
        s.rng = s.R
        s.meta = dict(amb='room', music='calm', crowd=s.L.get('crowd', 0), spots={}, seats=[], lifts=[], steam=[], fires=[], look={}, fx=[], anim=[], cams=[], probes=[], crowdAt=[])
        s.env = dict(sky=None, sun=None, amb=(0, 0, 0), bounces=3, bounce=1.0, clamp=40)
        s.density = 12.0                 # lightmap texels per metre
        s.lmmax = 2048; s.spp = 160; s.cell = 0.25; s.vol = None; s.volcell = 0.75; s.exposure = None; s.xkey = 0.15
        s.h = s.L.get('ceil') or 0
        s.lmk = 1.0; s.emitk = 1.0; s.occ = []
        s.only = None

    # -- facts
    def __setitem__(s, k, v): s.meta[k] = v
    def __getitem__(s, k): return s.meta[k]
    def look(s, **k): s.meta['look'].update(k); return s
    def mk(s, name): return s.L['marks'][name]
    def spotmark(s, name, x, y, z, *rest): s.meta['spots'][name] = [round(float(a), 3) for a in s.w(x, y, z)] + [round(float(a), 4) for a in rest]
    def screen(s, x, y, z, w, h, ry=0.0, name='screen'): s.spotmark(name, x, y, z, s.yaw() + ry, w, h)
    def seat(s, x, z, y=0.0):
        p = s.w(x, 0, z); s.meta['seats'].append([round(float(p[0]), 3), round(float(p[2]), 3), round(float(y), 3)])
    def lift(s, x0, z0, x1, z1, y): s.meta['lifts'].append([x0, z0, x1, z1, y])
    def vista(s, pos, at): s.meta['vista'] = dict(pos=list(pos), at=list(at))
    def steam(s, x, y, z): s.meta['steam'].append([round(float(a), 2) for a in s.w(x, y, z)])
    def fire(s, x, y, z, k=1.0): s.meta['fires'].append([round(float(a), 2) for a in s.w(x, y, z)] + [k])
    def fx(self, _kind, /, **k):
        if 'p' in k: k['p'] = [round(float(a), 3) for a in self.w(k['p'])]
        self.meta['fx'].append(dict(k, k=_kind))
    def probe(s, x, y, z, box=None):
        """Reflection probe at a point; box=(x0,y0,z0,x1,y1,z1) for parallax correction."""
        s.meta['probes'].append(dict(p=[x, y, z], box=list(box) if box else None))
    def crowd_at(s, x, z, ry=0.0, pose='', y=0.0):
        p = s.w(x, y, z); s.meta['crowdAt'].append([round(float(p[0]), 2), round(float(p[2]), 2), round(s.yaw() + ry, 2), pose, round(float(p[1]), 2)])
    def poses(s, pose='sit'):
        """Marks where the story seats someone, over every variant."""
        out = []
        for u in s.use.values():
            for m, p, who in u['poses']:
                if p == pose and m in s.L['marks'] and m not in out: out.append(m)
        return out

    # -- environment
    def sun(s, d, c=5500, i=3.0, ang=0.01): s.env['sun'] = dict(d=list(norm(d)), c=[float(x) for x in lightc(c) * i], ang=ang)
    def sky(s, hdri=None, i=1.0, rot=0.0, tint='#ffffff', **k):
        """hdri: Poly Haven id. Or procedural: sky(top=, hor=, bot=)."""
        s.env['sky'] = dict(hdri=hdri, i=i, rot=rot, tint=tint, **k)

    # -- placement
    def put(s, name, x=0, y=0, z=0, ry=0, sc=1, rx=0, rz=0, m=None, **o):
        """Place a library piece. o: tint, lit ('s'|'p'), light (multiplier or 0), lc, lod, anim, tag, fit."""
        pc = kit.get(name)
        if 'fit' in o: sc = o.pop('fit') / pc.size[1]
        if 'fitw' in o: sc = o.pop('fitw') / max(pc.size[0], pc.size[2])
        M = s.M @ (xf(x, y, z, ry, rx, rz, sc) if m is None else m)
        o.setdefault('lod', s.lod)
        if s.grp: o.setdefault('grp', s.grp)
        it = Inst(name, M, **o); s.insts.append(it)
        k = o.get('light', 1.0)
        if k:
            for L in pc.lights: s.lights.append(xlight(L, M, k, o.get('lc')))
        return it
    def size(s, name): return kit.get(name).size
    def pmark(s, it, k): return tp(it.M, kit.get(it.name).marks[k][:3])
    def blocker(s, x0, y0, z0, x1, y1, z1):
        """Invisible occluder for the bake."""
        s.occ.append(geo.rbox(x1 - x0, y1 - y0, z1 - z0).xf(s.M @ T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)))

    def add(s, mat, mesh, m=None, lit=None):
        n = len(s.parts); super().add(mat, mesh, m, lit)
        if len(s.parts) > n: s.parts[-1].tag = s.lmk
        return s

    # -- layout helpers
    def free(s, x, z, r=0.3):
        L = s.L
        if L.get('round') and math.hypot(x, z) > L['round'] - r: return False
        if not any(a[0] + r <= x <= a[2] - r and a[1] + r <= z <= a[3] - r for a in L['areas']): return False
        for b in L['blocks']:
            if len(b) == 3:
                if math.hypot(x - b[0], z - b[1]) < b[2] + r: return False
            elif b[0] - r < x < b[2] + r and b[1] - r < z < b[3] + r: return False
        return True
    def clear_of_marks(s, x, z, r=0.8): return all(math.hypot(x - m[0], z - m[1]) > r for m in s.L['marks'].values())
