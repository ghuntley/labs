"""Builds nature library content and its manifest.

  python -m nature.library build [terrain|tex|plants|rocks|all] [--only id,id]
  python -m nature.library manifest
  python -m nature.library publish <dir>      # tar archives + catalog.json
"""
import argparse, glob, json, os, sys, tarfile, time
import numpy as np
from .common import OUT, WORK, out_path, kitpack, smooth


def record(meta, root=None):
    sub = {'ground': 'tex', 'atlas': 'tex', 'terrain': 'terrain'}.get(meta['kind'], 'mesh')
    json.dump(meta, open(out_path(f"{sub}/{meta['id']}.json", root), 'w'))
    return meta


def items(root=None):
    out = {}
    for f in sorted(glob.glob(os.path.join(root or OUT, '*', '*.json'))):
        m = json.load(open(f)); out[m['id']] = m
    return out


def manifest(root=None):
    it = items(root)
    slim = {k: {a: b for a, b in v.items() if a != 'credits'} for k, v in it.items()}
    return kitpack.Pack(kind='nature-manifest', v=1, items=slim).save(out_path('manifest.bin', root))


# ------------------------------------------------------------------ terrains
def _save_pair(id, far, near, biome, tags, view=None):
    from . import terrain as T
    files = []
    near.meta['far'] = id + '_far'
    if view: near.meta['view'] = view
    for tid, t, mr in ((id + '_far', far, 512), (id, near, 512)):
        f = f'terrain/{tid}.bin'; b = t.save(out_path(f), mr)
        t.preview(os.path.join(WORK, tid + '.jpg'))
        record(dict(id=tid, kind='terrain', file=f, files=[f], bytes=b, biome=biome, shape=t.shape, sizeM=t.size, tags=tags,
                    deps=[id + '_far'] if tid == id else [], credits=[]))
        print(tid, b // 1024, 'KB', f'{t.height.min():.0f}..{t.height.max():.0f}')


def t_meadow_valley():
    from . import terrain as T, noise as N
    far = T.generate('vista', 12000, 1024, seed=5, relief=1500)
    c = float(far.sample([0], [0])[0]); far.height -= c

    def shape(X, Z, h):
        # gentle swells and a shallow swale for the path
        return h + N.fbm(X / 70, Z / 70, 3, 4) * 2.2 + N.fbm(X / 14, Z / 14, 4, 3) * 0.25
    near = T.refine(far, 1024, 1024, seed=5, center=(0, -200), detail=0.5, drops=0.3, shape_fn=shape)
    _save_pair('meadow_valley', far, near, 'temperate', ['temperate', 'valley'])


def t_red_canyon():
    from . import terrain as T, noise as N
    S = 5000
    far = T.generate('canyon', S, 1024, seed=8, relief=280, width=0.03, wall=1.5, layers=5, wander=0.05, buttes=8, steep=0.12)
    zc = 300.0; xc = float(T._valley_axis(np.array([[zc]]), S, 8, 0.05)[0, 0])
    c = float(far.sample([xc], [zc])[0]); far.height -= c
    far_c = (round(xc), zc - 150)

    def shape(X, Z, h):
        # drifted sand, low ledges of bedrock and a braided wash on the floor
        floor = 1 - smooth(8, 30, h)
        drift = N.fbm(X / 60, Z / 45, 3, 4) * 2.2
        ledge = smooth(0.12, 0.2, N.fbm(X / 50, Z / 50, 9, 4)) * 1.6 + smooth(0.3, 0.36, N.fbm(X / 50, Z / 50, 9, 4)) * 1.4
        wash = -1.2 * (1 - smooth(0.0, 0.08, np.abs(N.fbm(X / 160, Z / 400, 12, 3))))
        return h + (drift + ledge + wash) * floor + N.fbm(X / 40, Z / 40, 3, 4) * 0.8 * (1 - floor)
    near = T.refine(far, 1024, 1024, seed=8, center=far_c, detail=0.8, drops=0.4, shape_fn=shape)
    _save_pair('red_canyon', far, near, 'desert', ['desert', 'canyon'], view=[xc, zc])


def t_north_coast():
    from . import terrain as T, noise as N
    S = 6000
    far = T.generate('coast', S, 1024, seed=4, relief=420, beach_w=90, beach_s=0.045, cliffs=0.9, cliff_h=0.2, drops=0.5, strength=0.6)
    # find the shoreline on x = 0
    zs = np.linspace(-600, 900, 600); hs = far.sample(np.zeros_like(zs), zs)
    zc = float(zs[np.argmax(hs > 0.5)])
    def shape(X, Z, h):
        # low dunes behind the beach
        dune = (N.ridged(X / 30, Z / 30, 5, 3) - 0.3) * 2.5 * smooth(2.5, 5, h) * (1 - smooth(10, 20, h))
        return h + dune
    near = T.refine(far, 1024, 1024, seed=4, center=(100, round(zc) - 100), detail=0.35, drops=0.15, shape_fn=shape)
    _save_pair('north_coast', far, near, 'coast', ['coast'], view=[0, zc])


TERRAINS = dict(meadow_valley=t_meadow_valley, red_canyon=t_red_canyon, north_coast=t_north_coast)


def build(what, only=None):
    if what in ('tex', 'all'):
        from . import textures
        for i in textures.T:
            if not only or i in only: textures.process(i)
    if what in ('terrain', 'all'):
        for k, f in TERRAINS.items():
            if not only or k in only: t = time.time(); f(); print(k, f'{time.time() - t:.0f}s')
    manifest()


def publish(dest):
    """Packs the built library into themed tar archives with a catalog."""
    os.makedirs(dest, exist_ok=True)
    it = items(); groups = {}
    for k, m in it.items():
        g = m.get('theme') or {'ground': 'ground', 'atlas': 'foliage', 'terrain': 'terrain'}.get(m['kind'], m['kind'])
        groups.setdefault(g, []).append(m)
    cat = {'v': 1, 'archives': {}, 'items': {}}
    for g, ms in groups.items():
        part, size, cur = 0, 0, []
        def flush():
            nonlocal part, size, cur
            if not cur: return
            name = f'{g}{"_" + str(part) if part else ""}.tar'; tmp = os.path.join(dest, name + '.tmp')
            with tarfile.open(tmp, 'w') as tf:
                for f in dict.fromkeys(f for m in cur for f in m['files']): tf.add(os.path.join(OUT, f), f)
            os.replace(tmp, os.path.join(dest, name))
            cat['archives'][name] = os.path.getsize(os.path.join(dest, name))
            for m in cur: cat['items'][m['id']] = {**m, 'archive': name}
            part += 1; size = 0; cur = []
        for m in ms:
            if size + m.get('bytes', 0) > 75e6: flush()
            cur.append(m); size += m.get('bytes', 0)
        flush()
    json.dump(cat, open(os.path.join(dest, 'catalog.json'), 'w'), indent=1)
    print(cat['archives'])


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('what', nargs='?', default='all'); ap.add_argument('--only')
    a = ap.parse_args()
    if a.cmd == 'build': build(a.what, a.only.split(',') if a.only else None)
    elif a.cmd == 'manifest': print(manifest())
    elif a.cmd == 'publish': publish(a.what)
