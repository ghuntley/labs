"""Turns a scene description into world-space geometry, tracer lights and an environment."""
import math, os
import numpy as np
from . import tracer as T, sky as skymod, sources
from .materials import Material, FAMILIES, MAPS
from .util import color, light_color, unit, direction, basis, matrix, placement, tp, td, log, LUM, jsonable, digest, r
from .scene import present
import kitgeo


class Item:
    """One placed piece of geometry."""
    __slots__ = ('mesh', 'mats', 'src', 'M', 'e', 'lit', 'tag', 'detail', 'inst', 'group', 'local', 'scale', 'vis', 'on')

    def __init__(self, **k):
        for s in self.__slots__:
            setattr(self, s, k.get(s))


_meshes = {}


def load_mesh(scene, e):
    """-> (kitgeo.Mesh, folder its textures are relative to, cache key)."""
    if 'live' in e:
        return scene.live[e['live']], scene.root, 'live:' + e['live']
    if isinstance(e.get('mesh'), dict) and 'codec' in e['mesh'] or (isinstance(e.get('mesh'), dict) and 'arrays' in e['mesh']):
        d = e['mesh']
        if 'codec' in d:
            return kitgeo.decode(scene.desc, scene.arrays, d), scene.root, None
        arr = {k: scene.arrays[v] for k, v in d['arrays'].items()}
        return kitgeo.decode({**d, 'side': []}, arr), scene.root, None
    if isinstance(e.get('mesh'), str) and e['mesh'] in (scene.desc.get('geometry') or {}):
        k = 'emb:' + e['mesh']
        cache = scene.__dict__.setdefault('_emb', {})
        if k not in cache:
            cache[k] = load_mesh(scene, {'mesh': scene.desc['geometry'][e['mesh']]})[0]
        return cache[k], scene.root, k
    if 'pos' in e and not isinstance(e.get('file'), str) and np.size(e['pos']) > 3:
        return kitgeo.Mesh(e['pos'], e.get('idx'), e.get('nrm'), e.get('uv'), col=e.get('col')), scene.root, None
    f = e.get('file')
    if not f and e.get('prop'):
        f = _find_prop(scene, e['prop'])
    if not f and e.get('nature'):
        f = _find_nature(scene, e['nature'])
    if not f:
        raise ValueError(f'mesh entry without geometry: {e}')
    only = e.get('node')
    if f.startswith('polyhaven:'):
        i, _, node = f[10:].partition('/')
        only = only or node or None
        return sources.scan(i, e.get('maxTris'), e.get('texSize'), only, e.get('origin'), e.get('res', '1k')), scene.root, f'{f}|{only}|{e.get("maxTris")}'
    path = scene.resolve(f)
    key = (os.path.abspath(path), only, e.get('maxTris'))
    if key not in _meshes:
        if not os.path.exists(path):
            raise FileNotFoundError(path)
        m = sources.load_gltf(path, only) if path.endswith(('.gltf', '.glb')) else kitgeo.load(path)
        if e.get('maxTris') and m.tris > e['maxTris']:
            m = reduce(m, e['maxTris'])
        _meshes[key] = m
    return _meshes[key], os.path.dirname(os.path.abspath(path)), str(key)


def reduce(m, target):
    k = target / m.tris
    parts = []
    for t in m.split():
        goal = max(8, int(len(t) * k))
        s, _ = kitgeo.simplify(m, goal, t, 0.05)
        if len(s) > goal * 1.4:
            s, _ = kitgeo.simplify(m, goal, t, 0.1, kitgeo.PERMISSIVE)
        parts.append(s if len(s) else t[:goal])
    out = m.remap(np.arange(len(m)), np.concatenate(parts), [len(p) for p in parts])
    return out.subset(np.ones(out.tris, bool))


def _find_prop(scene, i):
    try:
        from build import props
        info = props.info(i)
        if hasattr(props, 'path_of') and os.path.exists(props.path_of(i)):
            return props.path_of(i)
        if info and info.get('file'):
            return info['file']
    except Exception:  # noqa: BLE001
        pass
    return f'props/{i}.bin'


def _find_nature(scene, i):
    return f'mesh/{i}.bin'


class Compiled:
    def __init__(self, scene, desc, preview=False):
        self.scene, self.d = scene, desc
        self.mats, self.mat_ix = [], {}
        self.items, self.lights, self.fx = [], [], list(desc.get('fx') or [])
        self.colliders = list(desc.get('colliders') or [])
        self.credits = set()
        self.relight = desc.get('mode') == 'relight'
        self.variant = desc.get('_variant', 'default')
        self.names = list(scene.desc.get('variants') or {}) or ['default']
        self._geometry()
        self._bounds()
        self._lights()
        self._env()

    # ------------------------------------------------------------ materials
    def material(self, mid, params=None, folder=None, tint=None, override=None):
        table = self.d.get('materials') or {}
        params = dict(params or {})
        if override is not None:
            mid, params = (override, {}) if isinstance(override, str) else ('_', override)
        key = digest([mid, params, folder, None if tint is None else list(map(float, tint))])
        if key in self.mat_ix:
            return self.mat_ix[key]
        base = self.scene.root
        if mid in table:
            spec = table[mid]
            spec = {'surface': spec} if isinstance(spec, str) else dict(spec)
            if params:
                if spec.get('surface'):
                    spec['params'] = {**spec.get('params', {}), **params}
                else:
                    spec.update(params)
        elif mid in FAMILIES or mid == '_' or any(k in params for k in ('map', 'family', 'kind', 'color')):
            spec = dict(params)
            if mid not in ('standard', '_'):
                spec.setdefault('family', mid)
            base = folder or base
        else:
            spec = {'surface': mid, 'params': params}
        if tint is not None:
            t = color(tint)
            if spec.get('surface'):
                p = dict(spec.get('params') or {})
                p['tint'] = [float(x) for x in color(p.get('tint')) * t]
                spec['params'] = p
            else:
                spec['color'] = [float(x) for x in color(spec.get('color')) * t]
                if spec.get('avg') is not None:
                    spec['avg'] = [float(x) for x in color(spec['avg']) * t]

        def res(p):
            if os.path.isabs(p):
                return p
            q = os.path.join(base, p)
            return q if os.path.exists(q) else self.scene.resolve(p)
        m = Material(spec, res, self.scene.arrays, name=str(mid))
        if m.src.get('credit'):
            self.credits.add(m.src['credit'])
        for i, o in enumerate(self.mats):
            if o.key == m.key:
                self.mat_ix[key] = i
                return i
        self.mat_ix[key] = len(self.mats)
        self.mats.append(m)
        return len(self.mats) - 1

    # ------------------------------------------------------------ geometry
    def _matrices(self, e):
        ms = e.get('matrices')
        if ms is None:
            if np.size(e.get('pos', 0)) > 3:   # inline geometry
                return [placement({k: v for k, v in e.items() if k != 'pos'})]
            return [placement(e)]
        if isinstance(ms, dict):
            ms = self.scene.arrays[ms['array']].reshape(-1, 16)
        ms = np.asarray(ms, float) if not (len(ms) and isinstance(ms[0], dict)) else ms
        if isinstance(ms, np.ndarray) and ms.ndim == 1:
            ms = ms.reshape(-1, 16)
        return [placement(m) if isinstance(m, dict) else matrix(m) for m in ms]

    def _geometry(self):
        entries = [(e, False) for e in self.d.get('meshes') or []] + [(e, True) for e in self.d.get('instances') or []]
        count = {}
        loaded = []
        for e, inst in entries:
            if e.get('per') and self.variant in e['per']:
                e = {**e, **e['per'][self.variant]}
            vis = None
            if e.get('variants') is not None or e.get('notIn'):
                vis = tuple(n for n in self.names if present(e, n))
                if not vis:
                    continue
                if len(vis) == len(self.names):
                    vis = None
            if e.get('static') is False and not e.get('tag'):
                e = {**e, 'tag': e.get('id') or f'dyn{len(loaded)}'}
            try:
                m, folder, key = load_mesh(self.scene, e)
            except FileNotFoundError as err:
                if self.d.get('strict'):
                    raise
                log(f'skipping missing mesh {err}')
                continue
            if not m.tris:
                continue
            Ms = self._matrices(e)
            count[key] = count.get(key, 0) + len(Ms)
            loaded.append((e, inst, m, folder, key, Ms, vis))
        limit = (self.d.get('bake') or {}).get('instanceMin', 6)
        hide, show = self.d.get('_hide', set()), self.d.get('_show', set())
        for gi, (e, inst, m, folder, key, Ms, vis) in enumerate(loaded):
            tag = e.get('tag') or ''
            here = vis is None or self.variant in vis
            on = here and not (tag and (tag in hide or (e.get('hidden') and tag not in show)))
            scope = {'variants': list(vis)} if vis else {}
            if m.meta.get('credit'):
                self.credits.add(m.meta['credit'])
            remap = e.get('materials') or {}
            over = e.get('material')
            if over is None and e.get('albedo') is not None:
                over = {'color': e['albedo'], **({'alphaTest': e['alphaTest']} if e.get('alphaTest') else {})}
            mats = [self.material(mid, p, folder, e.get('tint'), remap.get(mid, over)) for mid, p in m.materials]
            prop = m.meta.get('prop') or {}
            keep = e.get('instanced', 'auto')
            keep = (inst and key is not None and count[key] >= limit and not e.get('tag')) if keep == 'auto' else bool(keep)
            if self.relight:
                keep = False
            for M in Ms:
                sc = float(np.linalg.norm(M[:3, 0]))
                w = m if np.allclose(M, np.eye(4)) else m.transformed(M)
                it = Item(mesh=w, local=m, mats=mats, src=key, M=M, e=e, lit=e.get('lit', 'auto'), tag=e.get('tag') or '',
                          detail=int(e.get('detail', 0)), inst=inst, group=gi if keep else None, scale=sc, vis=vis, on=on)
                self.items.append(it)
                k = e.get('light', 1.0)
                if k and on:
                    for L in prop.get('lights') or m.meta.get('lights') or []:
                        L = move_light(L, M, float(k))
                        if e.get('group'):
                            L['group'] = e['group']
                        self.lights.append(L)
                for f in prop.get('fx') or []:
                    p = f.get('pos') or m.sockets.get(f.get('socket'), [0, 0, 0])
                    self.fx.append({**f, 'pos': r(tp(M, p)), **scope})
                if inst and e.get('collide', True):
                    for c in prop.get('colliders') or []:
                        self.colliders.append({**move_collider(c, M), **scope})

    def _bounds(self):
        b = self.d.get('bounds')
        pts = [np.array(it.mesh.bounds) for it in self.items if it.lit != 'occluder'] or [np.array([[-5, 0, -5], [5, 3, 5.]])]
        pts = np.array(pts)
        self.full = np.r_[pts[:, 0].min(0), pts[:, 1].max(0)]
        if b is not None:
            self.bounds = np.array(b, float)
        else:
            self.bounds = self.full.astype(float).copy()
            if not self.d.get('indoor'):
                self.bounds[4] = min(self.bounds[4], self.bounds[1] + 12)

    # ------------------------------------------------------------ lights
    def _lights(self):
        scale, over = self.d.get('_scale', 1.0), self.d.get('_set') or {}
        out = []
        for i, L in enumerate(list(self.d.get('lights') or []) + self.lights):
            L = dict(L)
            L.setdefault('id', f'l{i}')
            L.update(over.get(L['id'], {}))
            k = scale.get(L.get('group', ''), scale.get('*', 1.0)) if isinstance(scale, dict) else scale
            L['intensity'] = float(L.get('intensity', 5.0)) * float(k)
            if L.get('flicker') and not L.get('group'):
                L['group'] = f"flicker:{L['flicker'] if isinstance(L['flicker'], str) else 'on'}"
            if L['intensity'] <= 0 or L.get('mode') == 'off':
                continue
            out.append(L)
        self.lights = out
        self.records, self.rec_src = [], []
        for L in out:
            if L.get('mode', 'baked') == 'dynamic':
                continue
            self.records.append(compile_light(L))
            self.rec_src.append(L)

    def _env(self):
        sun = self.d.get('sun')
        sd = None
        if isinstance(sun, dict):
            sd = direction(sun.get('dir') if sun.get('dir') is not None else sun if 'elevationDeg' in sun or 'azimuthDeg' in sun else None, (0.4, 0.8, 0.45))
        self.sky = skymod.build(self.d.get('sky'), sd, self.scene.resolve, self.scene.arrays)
        if isinstance(self.d.get('sky'), dict) and str(self.d['sky'].get('hdri', '')).startswith('polyhaven:'):
            self.credits.add(self.d['sky']['hdri'])
        self.sun = None
        if isinstance(sun, dict):
            base = self.sky['sun'] if self.sky and self.sky['sun'] is not None else None
            if 'dir' not in sun and 'elevationDeg' not in sun and base is not None:
                sd = base[0]
            if 'intensity' not in sun and 'color' not in sun and 'temp' not in sun and base is not None:
                E = np.asarray(base[1], float)
            else:
                E = light_color(sun) * float(sun.get('intensity', 3.5))
            self.sun = dict(dir=unit(sd), E=np.asarray(E, float), angle=float(sun.get('angularRadius', 0.012)), baked=sun.get('mode') == 'baked', src=sun)
        elif sun is None and self.sky and self.sky['sun'] is not None:
            self.sun = dict(dir=unit(self.sky['sun'][0]), E=np.asarray(self.sky['sun'][1], float), angle=0.012, baked=False, src={})
        if self.sun is not None and self.sun['E'].max() <= 0:
            self.sun = None
        self.portals = []
        for p in self.d.get('portals') or []:
            g = color(p.get('tint')) * float(p.get('gain', 1.0))
            self.portals.append(T.portal(p['pos'], p.get('normal', p.get('dir')), p['size'], p.get('up'), g, p.get('reach', 40.0)))


def move_light(L, M, k=1.0):
    L = dict(L)
    for a in ('pos', 'target', 'to'):
        if L.get(a) is not None:
            L[a] = [float(x) for x in tp(M, L[a])]
    for a in ('dir', 'axis', 'up'):
        if L.get(a) is not None:
            L[a] = [float(x) for x in unit(td(M, L[a]))]
    L['intensity'] = float(L.get('intensity', 5.0)) * k
    L.pop('id', None)
    return L


def move_collider(c, M):
    c = dict(c)
    s = float(np.linalg.norm(M[:3, 0]))
    if 'c' in c:
        c['c'] = r(tp(M, c['c']), 3)
    if c.get('type') == 'box':
        c['h'] = r(np.asarray(c['h']) * s, 3)
        c['yaw'] = round(c.get('yaw', 0) + math.atan2(M[0, 2], M[2, 2]), 4)
    else:
        for k in ('r', 'h'):
            if k in c:
                c[k] = round(c[k] * s, 3)
    return c


def light_frame(L):
    """Normalised geometry of a light descriptor."""
    t = {'rect': 'area', 'rectangle': 'area', 'line': 'tube', 'strip': 'tube'}.get(L.get('type', 'point'), L.get('type', 'point'))
    p = np.array(L['pos'], float)
    if L.get('target') is not None:
        d = unit(np.array(L['target'], float) - p)
    else:
        d = direction(L.get('dir'), (0, -1, 0))
    o = dict(type=t, pos=p, dir=d)
    if t == 'tube':
        if L.get('to') is not None:
            q = np.array(L['to'], float)
            o['pos'], ax = (p + q) / 2, (q - p) / 2
        else:
            ax = unit(L.get('axis', (1, 0, 0))) * float(L.get('length', 1.0)) / 2
        o['u'] = ax
    if t in ('area', 'beam'):
        w, h = L.get('size', (1, 1))
        u, v = basis(direction(L.get('normal'), d) if t == 'beam' else d, L.get('up'))
        o['u'], o['v'] = u * w / 2, v * h / 2
    return o


def compile_light(L):
    f = light_frame(L)
    t = f['type']
    col = light_color(L) * L['intensity']
    flags = (0 if L.get('shadow', True) else T.L_NOSHADOW) | (T.L_TWO if L.get('twoSided') else 0) | \
        (T.L_MIXED if L.get('mode') == 'mixed' else 0) | (0 if L.get('key', True) else T.L_NOKEY) | (T.L_VISIBLE if L.get('visible') else 0)
    kw = dict(rng=L.get('range') or None, d=f['dir'], flags=flags, bounce=float(L.get('bounce', 1.0)), decay=float(L.get('decay', 2.0)),
              clear=float(L.get('clear', 0.0)))
    if t == 'beam':
        kw['rng'] = L.get('range') or 20.0
        return T.light(T.BEAM, f['pos'], col, radius=L.get('angularRadius', 0.012), u=f['u'], v=f['v'], panes=L.get('panes', (0, 0)), **kw)
    if t == 'area':
        return T.light(T.RECT, f['pos'], col, radius=0, u=f['u'], v=f['v'], soft=L.get('focus', 0.0), panes=(L.get('daylight', 0.0), 0), **kw)
    if t == 'tube':
        return T.light(T.TUBE, f['pos'], col, radius=L.get('radius', 0.03), u=f['u'], soft=L.get('focus', 0.0), near=L.get('near', 0.2), **kw)
    near, rad = L.get('near', 0.2), L.get('radius', 0.05)
    if t == 'spot':
        a = min(float(L.get('angle', 0.6)), 1.55)
        pen = float(L.get('penumbra', 0.4))
        return T.light(T.SPOT, f['pos'], col, radius=rad, cos_out=math.cos(a), cos_in=math.cos(a * (1 - pen)), near=near, **kw)
    return T.light(T.POINT, f['pos'], col, radius=rad, near=near, **kw)


def runtime_light(L, gain, tint=1.0):
    """Descriptor for render's addLight."""
    f = light_frame(L)
    col = light_color(L) * tint
    rec = compile_light(L)
    o = {'id': L['id'], 'type': f['type'], 'pos': r(f['pos'], 3), 'color': r(col, 4), 'intensity': round(L['intensity'] * gain, 4),
         'range': round(rec[7], 2), 'radius': L.get('radius', 0.05)}
    mode = L.get('mode', 'baked')
    o['baked'] = mode == 'baked'
    if f['type'] == 'beam':
        o.update(type='spot', dir=r(f['dir'], 4), angle=0.5, penumbra=0.5, baked=True, specular=0)
    if f['type'] in ('spot', 'area'):
        o['dir'] = r(f['dir'], 4)
    if f['type'] == 'spot':
        o['angle'], o['penumbra'] = L.get('angle', 0.6), L.get('penumbra', 0.4)
    if f['type'] == 'area':
        o['size'] = list(L.get('size', (1, 1)))
        o['up'] = r(unit(f['v']), 4)
    if f['type'] == 'tube':
        o['length'], o['axis'] = round(float(np.linalg.norm(f['u']) * 2), 3), r(unit(f['u']), 4)
    if mode != 'baked':
        o['shadow'] = L.get('shadow', True) if mode == 'mixed' else L.get('shadow', False)
    for k in ('flicker', 'rate', 'volumetric', 'specular', 'priority', 'group', 'only', 'decay'):
        if k in L:
            o[k] = L[k]
    return o
