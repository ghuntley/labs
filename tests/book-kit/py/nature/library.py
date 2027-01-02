"""Builds nature library content and its manifest.

  python -m nature.library build [tex|cliffs|foliage|plants|rocks|terrain|all] [--only id,id]
  python -m nature.library manifest
  python -m nature.library publish <dir>      # tar archives + catalog.json
"""
import argparse, glob, json, os, tarfile, time
from .common import OUT, WORK, out_path, kitpack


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
def _save_pair(id, far, near, biome, tags, view=None, credits=(), step=None):
    near.meta['far'] = id + '_far'
    if view: near.meta['view'] = view
    for tid, t, mr in ((id + '_far', far, 512), (id, near, 512)):
        f = f'terrain/{tid}.bin'; b = t.save(out_path(f), mr, step and (step[0] if tid != id else step[1]))
        t.preview(os.path.join(WORK, tid + '.jpg'))
        record(dict(id=tid, kind='terrain', file=f, files=[f], bytes=b, biome=biome, shape=t.shape, sizeM=t.size, tags=tags,
                    deps=[id + '_far'] if tid == id else [], credits=list(credits)))
        print(tid, b // 1024, 'KB', f'{t.height.min():.0f}..{t.height.max():.0f}')


def _site(id, biome, tags):
    def run():
        from . import sites, dem
        far, near = getattr(sites, id)()
        _save_pair(id, far, near, biome, tags, credits=[dem.CREDIT], step=(0.12, 0.015))
    return run


TERRAINS = dict(meadow_valley=_site('meadow_valley', 'temperate', ['temperate', 'valley']), red_canyon=_site('red_canyon', 'desert', ['desert', 'canyon']), north_coast=_site('north_coast', 'coast', ['coast']))


def _jobs(what):
    if what == 'tex':
        from . import textures as X
        return {**{i: (lambda i=i: X.process(i)) for i in X.T}, **{i: (lambda i=i: X.procedural(i)) for i in X.PROC}}
    if what == 'cliffs':
        from . import cliffs as X
        return {**{i: (lambda i=i: X.build(i)) for i in X.KINDS}, 'crowns_aerial': X.crowns}
    if what == 'foliage':
        from . import foliage as X
        return {i: (lambda i=i: X.build(i)) for i, a in X.ATLASES.items() if a.get('v2')}
    if what == 'plants':
        from . import tree as X
        return {i: (lambda i=i: X.build(i)) for i in X.SPECIES}
    if what == 'rocks':
        from . import rock as X
        return {i: (lambda i=i: X.build(i)) for i in X.SETS}
    if what == 'terrain': return TERRAINS
    raise SystemExit(f'unknown part {what}')


PARTS = ('tex', 'cliffs', 'foliage', 'plants', 'rocks', 'terrain')
# built for earlier generators; nothing in the library uses them
RETIRED = ('foliage_temperate', 'foliage_dry', 'foliage_coast')


def build(what, only=None):
    for part in PARTS if what == 'all' else what.split(','):
        for k, f in _jobs(part).items():
            if only and k not in only: continue
            t = time.time(); f(); print(part, k, f'{time.time() - t:.0f}s', flush=True)
        manifest()


OWN = dict(source='nature kit', id='procedural', author='labs book-kit', licence='CC0 1.0', url='')


def publish(dest):
    """Packs the built library into themed tar archives with a catalog."""
    os.makedirs(dest, exist_ok=True)
    it = {k: m for k, m in items().items() if k not in RETIRED}; groups = {}
    for k, m in it.items():
        # plants and rocks inherit the credits of the textures they use
        if not m.get('credits'): m['credits'] = [c for d in m.get('deps', []) for c in it.get(d, {}).get('credits', [])]
        if not m['credits']: m['credits'] = [OWN]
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
