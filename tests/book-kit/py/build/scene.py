import os
import numpy as np, kitpack
from .common import r3, jdump, jclean
from .geo import Geo, xf, join

class Scene(Geo):
    def __init__(s, id, seed=1, style='modern'):
        super().__init__(seed); s.id, s.style = id, style; s.cameras = {}; s.environment = {}
    def mark(s, name, pos, yaw=0.0): s.marks[name] = dict(pos=r3(s.w(pos)), yaw=yaw)
    def put(s, id, x=0, y=0, z=0, yaw=0, scale=1, **k):
        it = dict(prop=id, matrix=r3((s.M @ xf(x, y, z, yaw, s=scale)).T.ravel(), 5), **k); s.insts.append(it); return it
    def camera(s, name, pos, target, fov=50): s.cameras[name] = dict(pos=r3(pos), target=r3(target), fov=fov)
    def env(s, **k): s.environment.update(k)
    def save(s, d):
        lo, hi = s.bounds(); meshes = []
        if s.parts:
            groups, ms, o = [], [], 0
            for p in s.parts:
                groups.append(dict(start=o, count=p.mesh.I.size, material=p.mat.surface or 'prop', params=dict(color=list(p.mat.color)))); o += p.mesh.I.size
            g = join([p.mesh for p in s.parts])
            pk = kitpack.Pack(kind='mesh', v=1, groups=groups, lods=[[0, o]], bounds=r3([*lo, *hi]), sockets={})
            pk.add('pos', g.P, 'f4'); pk.add('nrm', g.N, 'f4'); pk.add('uv', g.UV * [1, -1], 'f4'); pk.add('idx', g.I.ravel(), 'u4')
            pk.save(f'{d}/meshes/shell.bin'); meshes.append(dict(id='shell', file='meshes/shell.bin', matrix=r3(np.eye(4).ravel()), cast=True, static=True))
        jdump(dict(kind='build-scene', v=1, id=s.id, bounds=r3([*lo, *hi]), meshes=meshes, instances=s.insts, lights=s.lights, env=s.environment,
                   portals=[], probes=[], marks=s.marks, colliders=s.cols, fx=s.fxs, decals=[], cameras=s.cameras, layout={}), f'{d}/scene.json')
        return f'{d}/scene.json'
