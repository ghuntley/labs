# python3 export.py <workdir>
# Packs every baked model into assets/space/kit and writes js/areas/space/models.js.
import sys, os, json
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.append(os.path.join(HERE, '../../art'))
import area
from paint import find


def index(V, N, U):
    v, n, u = V.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2)
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    key = np.column_stack([np.round(v * 2000), np.round(n * 127), np.round(u * 32000)]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(first); rm = np.empty_like(order); rm[order] = np.arange(len(order)); f = first[order]
    return v[f], n[f], u[f], rm[inv.reshape(-1)].reshape(-1, 3)


def build(work, groups):
    A = area.Area('space')
    for grp, names in groups.items():
        out = []
        for name in names:
            f = f'{work}/{name}_m.npz'
            if not os.path.exists(f): continue
            M = np.load(f); J = json.load(open(f'{work}/{name}.json')); _, cfg = find(name)
            surf = 'space_' + name
            spec = dict(kind='custom', map=f'{name}.webp', nrm=f'{name}_n.webp', orm=f'{name}_o.webp', **cfg.get('spec', {}))
            if os.path.exists(f'{A.dir}/{name}_e.webp'): spec['emit'] = f'{name}_e.webp'
            A.surface(surf, **spec)
            meta = {k: v for k, v in J['meta'].items() if v}
            def mk(nm, V, N, U, **kw):
                m = A.mesh(nm, **kw, **meta); m.add(surf, *index(V, N, U))
                for k, p in J['marks'].items(): m.mark(k, p)
                out.append(m); return m
            if 'split' in cfg:
                for i, nm in enumerate(cfg['split']):
                    s = M['G'] == i; V = M['V'][s]; F = V.reshape(-1, 3); c = (F.min(0) + F.max(0)) / 2
                    old = area.read(f'{area.OUT}/kit/fleet.bin')[0]['models'][nm]
                    k = (old['hi'][2] - old['lo'][2]) / np.ptp(F[:, 2])  # keep the old size
                    mk(nm, (V - c) * k, M['N'][s], M['UV'][s])
                continue
            mid = cfg.get('midname', f'space_{name}_m'); far = cfg.get('farname', f'space_{name}_f')
            mk(name, M['V'], M['N'], M['UV'], lod=mid if 'MV' in M else None)
            if 'MV' in M: mk(mid, M['MV'], M['MN'], M['MU'])
            if 'FV' in M: mk(far, M['FV'], M['FN'], M['FU'])
        if out: A.export(grp, out)
    A.manifest()


GROUPS = {
    'fleet': ['warship1', 'warship2', 'warship3'],
    'wrecks': ['wrecks'],
    'craft': ['fighter', 'shuttle', 'mantis', 'claw', 'lifeboat', 'turret'],
    'craft2': ['racer', 'spaceplane', 'mosquito', 'target', 'jet', 'airliner'],
    'works': ['station', 'hubble', 'lens', 'liftcar', 'charge'],
}
if __name__ == '__main__': build(sys.argv[1], GROUPS)
