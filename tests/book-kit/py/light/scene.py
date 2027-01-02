"""Scene description the baker reads. Stub."""
import json, os


class Scene:
    def __init__(self, id='scene', **kw):
        self.desc = dict(kind='light-scene', v=1, id=id, materials={}, meshes=[], instances=[], lights=[], portals=[], probes=[],
                         volumes=[], marks={}, colliders=[], cameras={}, fx=[], variants={}, bake={}, data={})
        self.desc.update(kw)

    @classmethod
    def load(cls, path):
        f = os.path.join(path, 'scene.json') if os.path.isdir(path) else path
        s = cls(); s.desc.update(json.load(open(f))); return s

    def save(self, path):
        os.makedirs(path, exist_ok=True); json.dump(self.desc, open(os.path.join(path, 'scene.json'), 'w'), indent=1, default=lambda o: o.tolist())

    def _push(self, k, d): self.desc[k].append(d); return d
    def material(self, name, **kw): self.desc['materials'][name] = kw; return name
    def add(self, mesh, material=None, matrix=None, **kw): return self._push('meshes', dict(mesh=mesh, material=material, matrix=matrix, **kw))
    def instance(self, file, **kw): return self._push('instances', dict(file=file, **kw))
    def light(self, type, pos, **kw): return self._push('lights', dict(type=type, pos=list(pos), **kw))
    def spot(self, pos, target, **kw): return self.light('spot', pos, target=list(target), **kw)
    def area(self, pos, dir, size, **kw): return self.light('area', pos, dir=list(dir), size=list(size), **kw)
    def tube(self, a, b, **kw): return self.light('tube', a, to=list(b), **kw)
    def portal(self, pos, normal, size, **kw): return self._push('portals', dict(pos=list(pos), normal=list(normal), size=list(size), **kw))
    def probe(self, pos, box=None, **kw): return self._push('probes', dict(pos=list(pos), box=box, **kw))
    def mark(self, name, pos, yaw=0.0, **kw): self.desc['marks'][name] = dict(pos=list(pos), yaw=yaw, **kw)
    def camera(self, name, pos, target, fov=50): self.desc['cameras'][name] = dict(pos=list(pos), target=list(target), fov=fov)
    def variant(self, name, **kw): self.desc['variants'][name] = kw
    def preset(self, name, **kw): self.desc['preset'] = name
    def layout(self, l): self.desc['layout'] = l
    def preview(self, out, **kw): raise NotImplementedError('the baker lands with the first drop')
    def bake(self, out, **kw): raise NotImplementedError('the baker lands with the first drop')
