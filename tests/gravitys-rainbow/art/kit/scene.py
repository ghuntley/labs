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
        _lay = json.loads(subprocess.check_output(['node', '-e', f"import('{GAME}/js/core/layouts.js').then(m=>console.log(JSON.stringify(m.LAYOUTS)))"]))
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

class Inst:
    def __init__(s, name, M, **o): s.name, s.M, s.o = name, M, o


class Set(Geo):
    """One set under construction. Build with the methods of Geo, arch, furn and more; `s.save()` writes
    the scene for ../pipe/build.py."""
    def __init__(s, id, layout=None, **cfg):
        super().__init__(id)
        s.id = id; s.v = ''; s.build = ''
        G = json.loads(json.dumps(layout or layouts().get(id) or dict(walk=[[-5, -5, 5, 5]], block=[], marks={'start': [0, 0, 0, 0]})))
        s.G = G; s.over = {}
        s.L = dict(areas=G['walk'], blocks=G.get('block', []), marks={k: [m[0], m[2], m[3] if len(m) > 3 else 0] for k, m in G['marks'].items()})
        s.use = {}
        s.R = random.Random(id); s.rng = s.R
        s.cfg = dict(cfg); s.cfg.setdefault('look', {}); s.cfg.setdefault('extra', {}); s.cfg.setdefault('fx', []); s.cfg.setdefault('shots', {})
        s.meta = dict(spots={}, seats=[], lifts=[], look=s.cfg['look'], cams=[], probes=[], crowdAt=[])
        s.env = dict(sky=None, sun=None, amb=(0, 0, 0), bounces=3, bounce=1.0, clamp=40)
        s.density = 16.0; s.lmmax = 2048; s.spp = 128; s.cell = 0.2; s.vol = None; s.volcell = 0.75; s.exposure = None; s.xkey = 0.12; s.xk = 1.0
        s.h = 0; s.lmk = 1.0; s.emitk = 1.0; s.occ = []; s.only = None; s.bake = {}
        s.opts = {}   # per texture layer: extra material options for the pipeline, e.g. s.opts['brick'] = dict(wet=0.3)

    # -- facts for the game
    def __setitem__(s, k, v): s.cfg['extra'][k] = v
    def __getitem__(s, k): return s.cfg['extra'][k]
    def look(s, **k): s.cfg['look'].update(k); return s
    def mk(s, name): return s.L['marks'][name]
    def at3(s, name): return tuple(s.G['marks'][name][:3])
    def setmark(s, name, x, y, z, yaw=None):
        """Move a gameplay mark (in the current frame)."""
        p = s.w(x, y, z); old = s.G['marks'].get(name, [0, 0, 0, 0])
        m = [*r3(p), round(float(old[3] if yaw is None else s.yaw() + yaw), 3)]
        s.G['marks'][name] = m; s.over.setdefault('marks', {})[name] = m; s.L['marks'][name] = [m[0], m[2], m[3]]
        return tuple(m[:3])
    def block(s, x0, z0, x1, z1, h=1.0):
        """Add a collision box (current frame, axis aligned in world)."""
        a, b = s.w(x0, 0, z0), s.w(x1, 0, z1)
        s.L['blocks'].append([*r3([min(a[0], b[0]), min(a[2], b[2]), max(a[0], b[0]), max(a[2], b[2]), h], 2)]); s.over['block'] = s.L['blocks']
    def layout(s, **k):
        for a, v in k.items():
            s.G[a] = v; s.over[a] = v
            if a == 'walk': s.L['areas'] = v
            if a == 'block': s.L['blocks'] = v
    def shot(s, name, pos, at, fov=60, **k): s.cfg['shots'][name] = dict(pos=r3(pos), at=r3(at), fov=fov, **k)
    def spawnshot(s, name, mark=None, fov=62, pitch=-0.05):
        x, y, z, yaw = s.G['marks'][mark or name]; s.shot(name, (x, y + 1.62, z), (x + math.sin(yaw) * 5, y + 1.62 + pitch * 5, z + math.cos(yaw) * 5), fov)
    def spotmark(s, name, x, y, z, *rest): s.meta['spots'][name] = [round(float(a), 3) for a in s.w(x, y, z)] + [round(float(a), 4) for a in rest]
    def screen(s, x, y, z, w, h, ry=0.0, name='screen'): s.spotmark(name, x, y, z, s.yaw() + ry, w, h)
    def seat(s, x, z, y=0.0, ry=0.0):
        p = s.w(x, 0, z); s.meta['seats'].append([*r3([p[0], p[1] + y, p[2], s.yaw() + ry])])
    def sit(s, mark, name='chair', back=0.05, **k):
        """A chair for the cast member who sits at `mark`."""
        s.cfg['extra'].setdefault('sit', []).append(mark); return s.seatmark(mark, name, back, **k)
    def lift(s, *a): pass
    def vista(s, pos, at): s.shot('vista', pos, at)
    def fx(self, _name, /, pos=None, **k):
        if 'p' in k: pos = k.pop('p')
        if pos is not None: k['pos'] = r3(self.w(pos))
        self.cfg['fx'].append(dict(name=_name, **k))
    def steam(s, x, y, z, k=1.0): s.fx('steam', (x, y, z), scale=k)
    def smoke(s, x, y, z, k=1.0, **o): s.fx('smoke', (x, y, z), scale=k, **o)
    def fire(s, x, y, z, k=1.0): s.fx('fire', (x, y, z), scale=k)
    def weather(s, kind='rain', k=0.6): s.cfg['fx'].append(dict(weather=kind, k=k))
    def indoors(s, x0, y0, z0, x1, y1, z1): s.cfg['extra'].setdefault('indoors', []).append(r3([x0, y0, z0, x1, y1, z1], 2))
    def flooris(s, kind, x0=None, z0=None, x1=None, z1=None):
        if x0 is None: s.cfg['extra']['floor'] = kind
        else: s.cfg['extra'].setdefault('floors', []).append([x0, z0, x1, z1, kind])
    def gameprop(s, id, x, y, z, ry=0.0, sc=1.0): s.cfg.setdefault('props', []).append(dict(id=id, pos=r3(s.w(x, y, z)), yaw=round(s.yaw() + ry, 3), scale=sc))
    def crowd(s, kind, count, area=None, paths=None, seed=1, **k):
        d = dict(kind=kind, count=count, seed=seed, **k)
        if area: d['area'] = list(area)
        if paths: d['paths'] = paths
        s.cfg.setdefault('spawns', {}).setdefault('crowd', []).append(d)
    def probe(s, x, y, z, box=None):
        s.meta['probes'].append(dict(pos=r3([x, y, z]), **({'box': r3(box)} if box else {})))
    def crowd_at(s, *a, **k): pass
    def poses(s, pose='sit'): return []

    # -- environment
    def sun(s, d, c=5500, i=3.0, ang=0.012):
        """d points toward the sun. Or pass (elevation, azimuth) in degrees; azimuth 0 = +z, 90 = +x."""
        if len(d) == 2: el, az = map(math.radians, d); d = (math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el))
        s.env['sun'] = dict(d=list(norm(d)), c=[float(x) for x in lightc(c) * i], ang=ang)
    def sky(s, hdri=None, i=1.0, rot=0.0, tint='#ffffff', **k):
        """hdri: Poly Haven id. Or procedural: sky(top=, hor=, bot=). i=1 lights a white card to about 1."""
        s.env['sky'] = dict(hdri=hdri, i=i, rot=rot, tint=tint, **k)

    # -- placement
    def put(s, name, x=0, y=0, z=0, ry=0, sc=1, rx=0, rz=0, m=None, **o):
        """Place a library piece (or any Poly Haven model id). o: tint, light (multiplier or 0), lc, lod, tag, fit, fitw, nocast, far, inst, solid."""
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
        if o.pop('solid', False):
            C = tp(M, np.array([[a, 0, b] for a in (pc.lo[0], pc.hi[0]) for b in (pc.lo[2], pc.hi[2])]))
            s.L['blocks'].append(r3([C[:, 0].min(), C[:, 2].min(), C[:, 0].max(), C[:, 2].max(), tp(M, (0, pc.hi[1], 0))[1]], 2)); s.over['block'] = s.L['blocks']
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
        if not any(a[0] + r <= x <= a[2] - r and a[1] + r <= z <= a[3] - r for a in L['areas']): return False
        return not any(b[0] - r < x < b[2] + r and b[1] - r < z < b[3] + r for b in L['blocks'])
    def clear_of_marks(s, x, z, r=0.8): return all(math.hypot(x - m[0], z - m[1]) > r for m in s.L['marks'].values())

    def save(s, **k):
        import export
        return export.save(s, **k)
