"""Builds the sculpted cast. Usage: python3 build.py [name ...]
Sculpts are meshed, decimated in Blender, then baked to PBR atlases."""
import sys, importlib, time
from kit import *

# name: (module, tris, voxel, atlas, ao, soft, smooth)
CAST = {
    'donut': ('beasts', 7000, 0.006, 1024, 0.12, 0.05, 8), 'dingo': ('beasts', 5000, 0.007, 768, 0.12, 0.04, 6),
    'llama': ('beasts', 5000, 0.007, 768, 0.12, 0.04, 6), 'rat': ('beasts', 2400, 0.008, 512, 0.1, 0.04, 6),
    'ralph': ('beasts', 3500, 0.008, 512, 0.1, 0.04, 6), 'roach': ('beasts', 3000, 0.007, 512, 0.1, 0.015, 2),
    'grub': ('beasts', 1400, 0.01, 384, 0.1, 0.08, 6), 'sticker': ('beasts', 1200, 0.01, 384, 0.1, 0.05, 2),
    'slime': ('beasts', 1200, 0.012, 384, 0.1, 0.05, 2), 'horror': ('beasts', 2400, 0.008, 512, 0.1, 0.05, 4),
    'vespa': ('beasts', 4000, 0.007, 768, 0.1, 0.02, 3), 'mongo': ('beasts', 3500, 0.007, 512, 0.1, 0.03, 5),
}
for n, t, a in (('goblin', 4500, 768), ('mordecai', 5000, 768), ('bugaboo', 4500, 768), ('bopca', 3500, 512), ('trog', 4000, 768), ('juicer', 7000, 1024),
                ('tuskling', 3500, 768), ('maestro', 6000, 1024), ('clurichaun', 3500, 512), ('kobold', 3000, 512), ('fairy', 3000, 512), ('zev', 4000, 512),
                ('hoarder', 7000, 1024), ('thug', 3000, 512)):
    CAST[n] = ('folk', t, 0.006, a, 0.12, 0.035, 6)
for n, t, h, a in (('swineball', 8000, 0.012, 1024), ('tentacle', 3000, 0.01, 768), ('krakaren', 7000, 0.012, 1024), ('elemental', 7000, 0.01, 1024), ('odette', 6000, 0.007, 1024), ('pupa', 1500, 0.012, 384)):
    CAST[n] = ('bosses', t, h, a, 0.2, 0.05, 5)


def one(n):
    mod, tris, h, size, ao, soft, sm = CAST[n]
    t = time.time(); print('==', n, flush=True)
    g, S = getattr(importlib.import_module(mod), n)()
    bake = dict(ao=ao, cav=ao / 20, search=max(h * 4, 0.012), bump=h * 0.4)
    p = Part('body', g, h, tris, soft=soft, smooth=sm, bake=bake, wfn=getattr(g, 'wfn', None))
    parts = [p]
    ref = copy.copy(p)
    if hasattr(g, 'face'):
        c, r = g.face
        m = np.linalg.norm(p.v[p.f].mean(1) - A(c), axis=1) < r
        if m.sum() > 50 and (~m).sum() > 50: parts.append(split(p, m, 'face', 1.8))
    for name, sc, gt, o in getattr(g, 'gear', []):
        o = dict(o); gh = o.pop('h', h)
        if 'bone' not in o: o.setdefault('wfn', transfer(ref))
        q = Part(name, sc, gh, gt, bake=dict(ao=ao * 0.7, cav=ao / 25, search=max(gh * 4, 0.012)), **o)
        parts.append(cull_inside(q, g))
    extra = dict(getattr(g, 'extra', {}))
    if hasattr(g, 'B'): extra['grip'] = grip_frames(g.B)
    if hasattr(g, 'gear'): extra['gear'] = [x[0] for x in g.gear]
    build(n, parts, OUT, S, size, extra=extra, q=78)
    print(f'   {n} done in {time.time() - t:.0f}s', flush=True)


if __name__ == '__main__':
    for n in sys.argv[1:] or list(CAST):
        try: one(n)
        except Exception:
            import traceback; traceback.print_exc()
