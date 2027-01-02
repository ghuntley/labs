"""The scene description the baker reads, and a Python builder for it.

    s = light.Scene('study', indoor=True)
    s.add(mesh, 'plaster_white')
    s.preset('afternoon')
    s.light('point', (0, 2.4, 0), temp=2700, intensity=8)
    s.bake('out/')
"""
import copy, json, math, os
import numpy as np
from .util import HOME, KIT, flat, matrix, xform, jsonable, placement, log
import kitgeo, kitpack

LISTS = ('meshes', 'instances', 'lights', 'portals', 'probes', 'volumes', 'colliders', 'fx', 'reflectors', 'fogVolumes')
DICTS = ('materials', 'marks', 'cameras', 'variants', 'bake', 'data', 'env')


def _m(M):
    return None if M is None else flat(matrix(M))


class Scene:
    def __init__(self, id='scene', root='.', **kw):
        self.root = os.path.abspath(root)
        self.arrays = {}
        self.live = {}          # in-memory meshes by key
        self.plan = None        # normalised layout
        self._scope = {}
        self.desc = {'kind': 'light-scene', 'v': 1, 'id': id}
        self.desc.update({k: [] for k in LISTS})
        self.desc.update({k: {} for k in DICTS})
        for k, v in kw.items():
            self.desc[k] = v

    # ------------------------------------------------------------ io
    @property
    def id(self):
        return self.desc['id']

    def __getitem__(self, k):
        return self.desc.get(k)

    def __setitem__(self, k, v):
        self.desc[k] = v

    def get(self, k, d=None):
        v = self.desc.get(k)
        return d if v is None else v

    @classmethod
    def load(cls, path):
        if isinstance(path, Scene):
            return path
        if isinstance(path, dict):
            return cls.from_desc(path)
        if hasattr(path, 'to_light'):
            return path.to_light()
        path = str(path)
        f = os.path.join(path, 'scene.json') if os.path.isdir(path) else path
        arrays = {}
        if f.endswith('.bin'):
            d, arrays = kitpack.load(f)
        else:
            d = json.load(open(f))
        return cls.from_desc(d, os.path.dirname(os.path.abspath(f)), arrays)

    @classmethod
    def from_desc(cls, d, root='.', arrays=None):
        s = cls(d.get('id', 'scene'), root)
        s.arrays = arrays or {}
        d = copy.deepcopy(d)
        if d.get('kind') == 'build-scene':
            env = d.get('env') or {}
            for k in ('sun', 'sky', 'indoor'):
                if k in env:
                    d.setdefault(k, env.pop(k))
            if 'exposure' in env:
                env.pop('exposure')
            if isinstance(d.get('sky'), dict):
                sk = d['sky']
                if 'top' in sk:
                    sk['zenith'] = sk.pop('top')
                if not sk.get('hdri'):
                    sk.pop('hdri', None)
            d['kind'] = 'light-scene'
        for k, v in d.items():
            if v is None:
                continue
            if k == 'volumes' and isinstance(v, dict):
                v = [v]
            if k == 'volume':
                k, v = 'volumes', [v]
            s.desc[k] = v
        if s.desc.get('layout'):
            try:
                s.layout(s.desc['layout'], keep=True)
            except Exception as e:  # noqa: BLE001  a layout in some other shape must not stop a bake
                log(f'layout ignored: {e}')
        return s

    def save(self, path):
        """Writes a folder with scene.json and meshes/*.bin."""
        os.makedirs(os.path.join(path, 'meshes'), exist_ok=True)
        d = copy.deepcopy({k: v for k, v in self.desc.items()})
        done = {}

        def absolute(p):
            q = self.resolve(p)
            return os.path.abspath(q) if q and os.path.exists(q) else p
        more = [e for v in (d.get('variants') or {}).values() for k in ('add', 'addMeshes', 'addInstances', 'addProps') for e in v.get(k) or []]
        for e in d['meshes'] + d['instances'] + more:
            k = e.pop('live', None)
            if k is not None:
                if k not in done:
                    done[k] = f'meshes/{k}.bin'
                    kitgeo.save(self.live[k], os.path.join(path, done[k]), keep_order=True)
                e['file'] = done[k]
            elif e.get('file'):
                e['file'] = absolute(e['file'])
        for m in d['materials'].values():
            if isinstance(m, dict):
                for k, v in m.items():
                    if isinstance(v, str) and (k == 'map' or k.endswith('Map')):
                        m[k] = absolute(v)
        json.dump(jsonable(d), open(os.path.join(path, 'scene.json'), 'w'), indent=1)
        return path

    def resolve(self, p):
        if not p or os.path.isabs(p):
            return p
        for base in [self.root, *self.get('search', []), os.path.join(HOME, 'lib'), os.path.join(HOME, 'lib/build'),
                     os.path.join(HOME, 'lib/nature'), os.path.join(KIT, 'assets'), os.path.join(KIT, 'assets/build'), os.getcwd()]:
            q = os.path.join(base, p)
            if os.path.exists(q):
                return q
        return os.path.join(self.root, p)

    # ------------------------------------------------------------ authoring
    def _push(self, k, d):
        d = {**self._scope, **{a: b for a, b in d.items() if b is not None}}
        self.desc[k].append(d)
        return d

    def _ref(self, mesh):
        if isinstance(mesh, (str, os.PathLike)):
            return {'file': str(mesh)}
        mesh = kitgeo.as_mesh(mesh)
        for k, v in self.live.items():
            if v is mesh:
                return {'live': k}
        k = f'm{len(self.live)}'
        self.live[k] = mesh
        return {'live': k}

    def _mat(self, m):
        if isinstance(m, dict):
            name = m.get('name') or f'mat{len(self.desc["materials"])}'
            self.desc['materials'][name] = m
            return name
        if isinstance(m, tuple):
            return self._mat({'surface': m[0], 'params': m[1]})
        return m

    def material(self, name, **kw):
        """Define a material; returns its name."""
        self.desc['materials'][name] = kw
        return name

    def add(self, mesh, material=None, matrix=None, **kw):
        """Add static geometry: a kitgeo.Mesh, a list of them, or a path (.bin, .gltf, .glb, 'polyhaven:id')."""
        if 'pos' in kw or 'yaw' in kw or 'scale' in kw:
            matrix = placement({k: kw.pop(k) for k in ('pos', 'yaw', 'scale', 'pitch', 'roll') if k in kw})
        return self._push('meshes', {**self._ref(mesh), 'material': self._mat(material), 'matrix': _m(matrix), **kw})

    def instance(self, mesh, matrix=None, matrices=None, **kw):
        e = {**self._ref(mesh), **kw}
        if matrices is not None:
            e['matrices'] = [_m(m) for m in matrices]
        else:
            e['matrix'] = _m(matrix if matrix is not None else placement({k: e.pop(k) for k in ('pos', 'yaw', 'scale', 'pitch', 'roll') if k in e}))
        return self._push('instances', e)

    def prop(self, id, **kw):
        """Place a prop from the build library."""
        e = self.instance('', **kw)
        e.pop('file')
        e['prop'] = id
        return e

    def occluder(self, box):
        from .shapes import box as mk
        b = np.asarray(box, float)
        return self.add(mk((b[:3] + b[3:]) / 2, b[3:] - b[:3]), lit='occluder')

    def light(self, type, pos, **kw):
        if 'color' in kw and isinstance(kw['color'], (int, float)):
            kw['temp'] = kw.pop('color')
        return self._push('lights', {'type': type, 'pos': [float(x) for x in pos], **kw})

    def point(self, pos, **kw):
        return self.light('point', pos, **kw)

    def spot(self, pos, target, **kw):
        return self.light('spot', pos, target=[float(x) for x in target], **kw)

    def area(self, pos, dir, size, **kw):
        return self.light('area', pos, dir=[float(x) for x in dir], size=list(size), **kw)

    def tube(self, a, b, **kw):
        return self.light('tube', a, to=[float(x) for x in b], **kw)

    def lamp(self, pos, intensity=5.0, temp=2700, id=None, through=0.6, down=1.3, up=0.6, clear=0.0, **kw):
        """A lamp under a fabric shade, centred on the bulb: soft light through the cloth and cones out of both openings.
        Give the shade itself cast=False, or set `clear` to its radius."""
        x, y, z = (float(v) for v in pos)
        id = id or f'lamp{len(self.desc["lights"])}'
        hue = {} if 'color' in kw else {'temp': temp}
        base = {**hue, **kw, **({'clear': clear} if clear else {})}
        out = [self.point(pos, **{'radius': 0.12, 'near': 0.3, 'specular': 0.25, **base, 'id': id, 'intensity': intensity * through})]
        for name, s, k, a, pen in (('down', -1, down, 1.1, 0.4), ('up', 1, up, 1.0, 0.6)):
            if k > 0:
                out.append(self.spot(pos, (x, y + s, z), **{'radius': 0.05, 'near': 0.25, 'angle': a, 'penumbra': pen, 'specular': 0.0, **base,
                                                            'id': f'{id}_{name}', 'intensity': intensity * k, 'key': False}))
        return out

    def sun(self, dir=None, **kw):
        self.desc['sun'] = False if dir is False else {**({'dir': dir} if dir is not None else {}), **kw}
        return self.desc['sun']

    def sky(self, preset=None, **kw):
        self.desc['sky'] = False if preset is False else ({**({'preset': preset} if preset else {}), **kw} if kw else preset)
        return self.desc['sky']

    def portal(self, pos, normal, size, **kw):
        return self._push('portals', {'pos': list(pos), 'normal': list(normal), 'size': list(size), **kw})

    def probe(self, pos, box=None, **kw):
        return self._push('probes', {'pos': list(pos), 'box': None if box is None else list(box), **kw})

    def volume(self, bounds, cell=None, **kw):
        return self._push('volumes', {'bounds': list(bounds), 'cell': cell, **kw})

    def mark(self, name, pos, yaw=0.0, **kw):
        self.desc['marks'][name] = {'pos': [float(x) for x in pos], 'yaw': float(yaw), **kw}

    def camera(self, name, pos, target, fov=50):
        self.desc['cameras'][name] = {'pos': list(pos), 'target': list(target), 'fov': fov}

    def collider(self, c, h, yaw=0.0, **kw):
        return self._push('colliders', {'type': 'box', 'c': list(c), 'h': list(h), 'yaw': yaw, **kw})

    def fx(self, name, pos, **kw):
        return self._push('fx', {'name': name, 'pos': list(pos), **kw})

    def settings(self, **kw):
        self.desc['bake'].update(kw)
        return self

    def variant(self, name, preset=None, **kw):
        """A lighting state sharing this scene's geometry. See `for_variant` for the fields it may override."""
        if preset:
            from .presets import expand
            kw = expand(preset, kw)
        self.desc['variants'][name] = kw
        return kw

    def preset(self, name, **kw):
        """Sun, sky, exposure and look from a named lighting preset (see light.presets.PRESETS)."""
        from .presets import expand
        for k, v in expand(name, kw).items():
            if k in ('bake', 'env') and isinstance(v, dict):
                self.desc[k].update(v)
            else:
                self.desc[k] = v
        return self

    def layout(self, l, portals=False, anchors=False, lighting=False, keep=False, variant=None):
        """Adopt a game layout (schema in light/layout.py): bounds, marks, colliders and cameras.
        portals: also add window portals. anchors: also place anchored props. lighting: also take lights, sun, sky, fx.
        keep: what the scene already holds wins. Returns the normalised layout, also kept as `s.plan`."""
        from . import layout as lay
        if isinstance(l, str) and not os.path.exists(l):
            l = self.resolve(l)
        L = lay.read(l, variant)
        d = self.desc
        if L['bounds'] is not None and not (keep and d.get('bounds')):
            d['bounds'] = list(L['bounds'])
        for k in ('marks', 'cameras'):
            mine = copy.deepcopy(L[k])
            d[k] = {**mine, **(d.get(k) or {})} if keep else {**(d.get(k) or {}), **mine}
        if not (keep and d.get('colliders')):
            d['colliders'] = list(d.get('colliders') or []) + copy.deepcopy(L['colliders'])
        if portals and not (keep and d.get('portals')):
            d['portals'] = list(d.get('portals') or []) + L.portals()
        if anchors:
            for a in L['anchors']:
                if a.get('prop') and a.get('at', a.get('pos')) is not None:
                    self.prop(a['prop'], pos=L.at(a.get('at', a.get('pos'))), yaw=a.get('yaw', 0.0))
        if lighting:
            for k in ('lights', 'fx'):
                if L.get(k) and not (keep and d.get(k)):
                    d[k] = list(d.get(k) or []) + copy.deepcopy(L[k])
            for k in ('sun', 'sky', 'indoor', 'look'):
                if k in L and not (keep and k in d):
                    d[k] = copy.deepcopy(L[k])
            if L.get('env'):
                d['env'] = {**L['env'], **(d.get('env') or {})}
        d['layout'] = L['src']
        self.plan = L
        return L

    def shell(self, floor='concrete', walls='plaster_white', ceiling='plaster_white', thick=0.2, doors=False, blocks=None):
        """Block out floor, walls with windows, ceiling and portals around the adopted layout, for a quick look.
        blocks: a material to also stand boxes on the colliders."""
        from . import layout as lay, shapes as S
        L = self.plan
        parts, holes = lay.shell(L, thick, ceiling is not None, floor is not None, doors)
        for k, m in (('floor', floor), ('walls', walls), ('ceiling', ceiling)):
            if k in parts and m is not None:
                self.add(parts[k], m)
        if blocks is not None:
            for c in L['colliders']:
                if c['type'] == 'box':
                    self.add(S.box((0, 0, 0), [max(v * 2, 0.02) for v in c['h']]), blocks, matrix=xform(c['c'], c.get('yaw', 0)))
                elif c.get('r'):
                    h = c.get('h', c['r'] * 2)
                    self.add(S.cylinder((c['c'][0], c['c'][1] - h / 2, c['c'][2]), c['r'], h, 16), blocks)
        if not self.desc.get('portals'):
            self.desc['portals'] = holes
        return parts

    def only(self, *variants):
        """`with s.only('night', 'dusk'):` geometry, lights and fx added inside exist in those variants only."""
        return _Scope(self, {'variants': list(variants)})

    # ------------------------------------------------------------ run
    def preview(self, out, **kw):
        from .pipeline import preview
        return preview(self, out, **kw)

    def bake(self, out, **kw):
        from .pipeline import bake
        return bake(self, out, **kw)


class _Scope:
    def __init__(self, s, kw):
        self.s, self.kw = s, kw

    def __enter__(self):
        self.was, self.s._scope = self.s._scope, self.kw
        return self.s

    def __exit__(self, *a):
        self.s._scope = self.was


ADDS = {'add': 'meshes', 'addMeshes': 'meshes', 'addInstances': 'instances', 'addProps': 'instances', 'addFx': 'fx', 'addColliders': 'colliders'}
SCOPED = ('meshes', 'instances', 'lights', 'portals', 'fx', 'colliders', 'probes', 'reflectors', 'fogVolumes')


def _names(v):
    return [v] if isinstance(v, str) else list(v or [])


def present(e, name):
    """Does an entry with `variants` / `notIn` exist in variant `name`?"""
    if not isinstance(e, dict):
        return True
    if e.get('variants') is not None and name not in _names(e['variants']):
        return False
    return name not in _names(e.get('notIn'))


def gather(desc):
    """Move geometry that variants add into the shared lists, tagged with the variants that own it."""
    V = desc.get('variants') or {}
    if not any(k in (v or {}) for v in V.values() for k in ADDS):
        return desc
    d = {**desc, 'variants': {}}
    for k in set(ADDS.values()):
        d[k] = list(desc.get(k) or [])
    for n, v in V.items():
        v = dict(v or {})
        for k, dst in ADDS.items():
            for e in v.pop(k, None) or []:
                if dst == 'instances' and 'prop' not in e and 'file' not in e and 'mesh' not in e and 'live' not in e and 'nature' not in e:
                    continue   # an inventory note, not geometry
                if isinstance(e, dict):
                    d[dst].append({**e, 'variants': [n]})
        d['variants'][n] = v
    return d


def for_variant(desc, name):
    """The description with one variant's overrides applied. Geometry stays whole; `Compiled` marks what is absent."""
    d = copy.deepcopy({k: v for k, v in desc.items() if k != 'variants'})
    v = copy.deepcopy((desc.get('variants') or {}).get(name) or {})
    if v.get('preset'):
        from .presets import expand
        v = expand(v.pop('preset'), v)
    for k in SCOPED[2:]:
        if d.get(k):
            d[k] = [e for e in d[k] if present(e, name)]
    for k in ('sun', 'sky', 'look', 'indoor', 'portals', 'probes', 'fx', 'reflectors', 'fogVolumes', 'shape', 'colliders', 'bounds', 'volumes'):
        if k in v:
            d[k] = v[k]
    for k in ('env', 'bake', 'data', 'marks', 'cameras'):
        if isinstance(v.get(k), dict):
            d[k] = {**(d.get(k) or {}), **v[k]}
    if 'lights' in v:
        d['lights'] = [{**l, **v['lights'].get(l.get('id', ''), {})} for l in d.get('lights') or []] if isinstance(v['lights'], dict) else v['lights']
    d['lights'] = list(d.get('lights') or []) + list(v.get('addLights') or [])
    if v.get('addPortals'):
        d['portals'] = list(d.get('portals') or []) + list(v['addPortals'])
    d['_variant'] = name
    d['_scale'] = v.get('lightScale', d.get('lightScale', 1.0))
    d['_set'] = v.get('set') or {}
    d['_hide'] = set(v.get('hide') or [])
    d['_show'] = set(v.get('show') or [])
    d['_emit'] = v.get('emitScale', 1.0)
    return d
