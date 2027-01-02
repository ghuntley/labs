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
        f = f'{WORK}/layouts.{os.getpid()}.json'
        subprocess.run(['node', os.path.join(HERE, 'layouts.mjs'), f], check=True)
        _lay = json.load(open(f)); os.remove(f)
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
        D = layouts().get(id, {}); s.id, s.v, s.build = id, v, build if build is not None else v
        s.def_ = D; b = D.get('bounds') or [-5, -5, 5, 5]; room = D.get('room')
        s.L = dict(areas=[b], blocks=[], marks=D.get('marks', {}), ceil=room[4] if room else 0)
        s.marks_ = D.get('marks', {}); s.props = D.get('props', {}); s.shots = D.get('shots', {})
        s.R = random.Random(id)          # stable across lighting variants
        s.rng = s.R
        s.meta = dict(spots={}, pivots={}, look={}, fx=[], cams=[], probes=[], screens={}, lamps=[])
        s.env = dict(sky=None, sun=None, amb=(0, 0, 0), bounces=3, bounce=1.0, clamp=40)
        s.density = 14.0                 # lightmap texels per metre
        s.lmmax = 1536; s.spp = 128; s.cell = 0.25; s.vol = None; s.volcell = 1.0; s.maxvol = 2500; s.exposure = None; s.xkey = 0.15
        s.h = s.L.get('ceil') or 0
        s.lmk = 1.0; s.emitk = 1.0; s.occ = []
        s.maxkeys = 16; s.maxpts = 20000; s.autolod = 0.12
        for sh in list(s.shots.values())[:4]: s.meta['cams'].append([sh['pos'], sh['at']])

    # -- facts
    def __setitem__(s, k, v): s.meta[k] = v
    def __getitem__(s, k): return s.meta[k]
    def look(s, **k): s.meta['look'].update(k); return s
    def mk(s, name): return s.marks_[name]
    def at_mark(s, name, y=None):
        x, yy, z, ry = s.marks_[name]; return s.at(x, yy if y is None else y, z, ry)
    def spotmark(s, name, x, y, z, *rest): s.meta['spots'][name] = [round(float(a), 3) for a in s.w(x, y, z)] + [round(float(a), 4) for a in rest]
    def screen(s, name, x, y, z, w, h, ry=0.0):
        """Where the game hangs a live monitor or canvas."""
        s.meta['screens'][name] = [round(float(a), 3) for a in s.w(x, y, z)] + [round(s.yaw() + ry, 4), w, h]
    def vista(s, pos, at): s.meta['vista'] = dict(pos=list(pos), at=list(at))
    def fx(self, _kind, /, **k):
        if 'p' in k: k['p'] = [round(float(a), 3) for a in self.w(k['p'])]
        self.meta['fx'].append(dict(k, k=_kind))
    def probe(s, x, y, z, box=None):
        """Reflection probe at a point; box=(x0,y0,z0,x1,y1,z1) for parallax correction."""
        s.meta['probes'].append(dict(p=[x, y, z], box=list(box) if box else None))
    def real(s, x, y, z, c=4000, i=10, rng=12, **k):
        """A live light for the characters and for the renderer's own baker."""
        col = [round(float(v), 3) for v in lightc(c)]
        s.meta['lamps'].append(dict(p=[round(float(a), 2) for a in s.w(x, y, z)], c=col, i=i, r=rng, **k))
    @contextlib.contextmanager
    def part(s, name, x=0, y=0, z=0, ry=0, cast=True):
        """Geometry built inside moves as one piece about this pivot. The frame inside is the pivot's."""
        p = s.w(x, y, z); s.meta['pivots'][name] = [round(float(a), 4) for a in p] + [round(s.yaw() + ry, 5)]
        if not cast: s.meta.setdefault('nocast', []).append(name)
        with s.mode(grp=name), s.at(x, y, z, ry): yield s
    def prop_part(s, name, sub=None, cast=True):
        """A moving part that belongs to the set prop `name`, pivoted on the prop."""
        at = s.props[name]['at']; return s.part(name + ('.' + sub if sub else ''), at[0], at[1], at[2], at[3] if len(at) > 3 else 0, cast)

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
        return any(a[0] + r <= x <= a[2] - r and a[1] + r <= z <= a[3] - r for a in s.L['areas'])
    def clear_of_marks(s, x, z, r=0.8): return all(math.hypot(x - m[0], z - m[2]) > r for m in s.L['marks'].values())

def _emit(s, fx, x, y, z, scale=1.0, **k):
    """A standing effect (fire, smoke, steam...) drawn by the game's effects. It adds no light of its own."""
    s.meta.setdefault('emit', []).append(dict(fx=fx, at=[round(float(a), 3) for a in s.w(x, y, z)], scale=scale, **k))
def _flame(s, x, y, z, size=0.06):
    """A small candle flame, drawn in one batch with all the others."""
    s.meta.setdefault('flames', []).extend([round(float(a), 3) for a in s.w(x, y, z)] + [round(size, 3)])
Set.emit, Set.flame = _emit, _flame
