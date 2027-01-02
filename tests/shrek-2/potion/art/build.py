"""blender -b --python tests/shrek-2/potion/art/build.py -- <module> [module...]
Each module in this folder defines build(B). Run layout.mjs first (build.sh does both)."""
import sys, os, json, time, importlib, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import kit, glb
from kit import Mesh, gather, bake_ao, occluders


class Layout(dict):
    __getattr__ = dict.__getitem__
    def h(s, x, z):
        H = s.get('H')
        if not H: return 0.0
        x0, z0, x1, z1 = H['b']; n = H['n']
        fx = min(max((x - x0) / (x1 - x0) * n, 0), n - 1e-6); fz = min(max((z - z0) / (z1 - z0) * n, 0), n - 1e-6)
        i, j = int(fx), int(fz); u, v = fx - i, fz - j; a = H['h']; k = j * (n + 1) + i
        return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + n + 1] * (1 - u) + a[k + n + 2] * u) * v


def layout(name): return Layout(json.load(open(f"{os.environ.get('POT_LAYOUT', '/tmp/pot-layout')}/{name}.json")))


class Build:
    def __init__(s, name):
        s.name = name; s.nodes = {}; s.extras = {}; s.static = []; s.out = name

    def layout(s, n): return layout(n)

    def mesh(s, name='main', ao=1.5, ground=0.0, static=True, strength=1.0, rays=12, **ex):
        """A node of the output. Static nodes occlude one another."""
        m = Mesh(name, ao, ground, seed=sum(map(ord, name + s.name)))
        s.nodes[name] = dict(m=m, ex=ex, static=static, strength=strength, rays=rays); return m

    def part(s, name, ao=.6, ground=0.0, **ex): return s.mesh('part_' + name, ao, ground, False, **ex)
    def prop(s, name, ao=.6, ground=0.0, **ex): return s.mesh('prop_' + name, ao, ground, False, **ex)
    def model(s, name, ao=.5, ground=0.0, **ex): return s.mesh(name, ao, ground, False, **ex)

    def sub(s, parent, name, pivot, ao=.4, ground=None, **ex):
        """A moving sub-part of a model, authored around its own pivot."""
        return s.mesh(parent.name + '__' + name, ao, ground, False, pivot=[round(v, 4) for v in pivot], **ex)

    def spinner(s, name, pos, axis='z', speed=1.0, yaw=0, ao=0, **ex):
        return s.mesh(name, ao, None, False, pivot=list(pos), spin=[axis, speed], yaw=yaw, **ex)

    def finish(s):
        t = time.time(); G = {k: gather(v['m']) for k, v in s.nodes.items() if v['m'].chunks}
        occ = {k: occluders(g) for k, g in G.items() if s.nodes[k]['static'] and not s.nodes[k]['ex'].get('noocc')}
        g = glb.GLB(); ex = dict(s.extras); ex.setdefault('lights', []); ex.setdefault('inst', []); ex.setdefault('marks', {})
        for k, v in s.nodes.items():
            m = v['m']; ex['lights'] += m.lights; ex['inst'] += m.inst; ex['marks'].update(m.marks)
            for a, bb in m.extra.items():
                if isinstance(bb, list): ex.setdefault(a, []).extend(bb)
                else: ex[a] = bb
            if k not in G: continue
            others = [o for kk, o in occ.items() if kk != k and len(o)] if v['static'] else []
            if m.ao and not os.environ.get('NOAO'):
                bake_ao(G[k], m.ao, m.ground, v['rays'], v['strength'], np.concatenate(others) if others else None)
            e = {a: b for a, b in v['ex'].items() if a != 'noocc'}
            if m.marks and not v['static']: e['marks'] = m.marks
            g.add(k, G[k], e or None)
            print(f'  {k}: {m.count()} tris  ' + ' '.join(f"{a}={len(b['P'])}" for a, b in sorted(G[k].items(), key=lambda i: -len(i[1]['P']))[:8]), flush=True)
        print(f'  baked in {time.time() - t:.0f}s')
        g.save(s.out, {a: b for a, b in ex.items() if b})


if __name__ == '__main__':
    for name in sys.argv[sys.argv.index('--') + 1:]:
        t = time.time(); B = Build(name.replace('_', '-'))
        importlib.import_module(name).build(B); B.finish(); print(f'{name} done in {time.time() - t:.0f}s')
