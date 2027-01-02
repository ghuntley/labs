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
            s = cls(getattr(path, 'id', 'scene'))
            path.to_light(s)
            return s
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
        return s

    def save(self, path):
        """Writes a folder with scene.json and meshes/*.bin."""
        os.makedirs(os.path.join(path, 'meshes'), exist_ok=True)
        d = copy.deepcopy({k: v for k, v in self.desc.items()})
        done = {}

        def absolute(p):
            q = self.resolve(p)
            return os.path.abspath(q) if q and os.path.exists(q) else p
        for e in d['meshes'] + d['instances']:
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
        d = {a: b for a, b in d.items() if b is not None}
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

    def layout(self, l):
        """Adopt a game layout: {bounds, marks, colliders|blocks, areas, height}. Returns it normalised."""
        if isinstance(l, str):
            l = json.load(open(l))
        for k, m in (l.get('marks') or {}).items():
            if isinstance(m, dict):
                self.desc['marks'][k] = m
            else:
                m = list(m)
                self.mark(k, m[:3] if len(m) >= 3 else [m[0], 0, m[1]], m[3] if len(m) > 3 else 0)
        h = l.get('height', l.get('ceil', 3.0))
        for b in l.get('colliders', l.get('blocks', [])):
            if isinstance(b, (list, tuple)) and len(b) == 4:
                b = [b[0], 0, b[1], b[2], h, b[3]]
            self.desc['colliders'].append(b)
        if l.get('bounds'):
            b = list(l['bounds'])
            self.desc['bounds'] = b if len(b) == 6 else [b[0], 0, b[1], b[2], h, b[3]]
        elif l.get('areas'):
            a = np.array(l['areas'], float)
            self.desc['bounds'] = [a[:, 0].min(), 0, a[:, 1].min(), a[:, 2].max(), h, a[:, 3].max()]
        self.desc['layout'] = l
        return l

    # ------------------------------------------------------------ run
    def preview(self, out, **kw):
        from .pipeline import preview
        return preview(self, out, **kw)

    def bake(self, out, **kw):
        from .pipeline import bake
        return bake(self, out, **kw)


def for_variant(desc, name):
    """The description with one variant's overrides applied."""
    d = copy.deepcopy({k: v for k, v in desc.items() if k != 'variants'})
    v = copy.deepcopy((desc.get('variants') or {}).get(name) or {})
    if v.get('preset'):
        from .presets import expand
        v = expand(v.pop('preset'), v)
    for k in ('sun', 'sky', 'look', 'indoor'):
        if k in v:
            d[k] = v[k]
    for k in ('env', 'bake', 'data'):
        if k in v:
            d[k] = {**(d.get(k) or {}), **v[k]}
    if 'lights' in v:
        d['lights'] = v['lights']
    d['lights'] = list(d.get('lights') or []) + list(v.get('addLights') or [])
    d['_scale'] = v.get('lightScale', 1.0)
    d['_set'] = v.get('set') or {}
    d['_hide'] = set(v.get('hide') or [])
    d['_show'] = set(v.get('show') or [])
    d['_emit'] = v.get('emitScale', 1.0)
    return d
