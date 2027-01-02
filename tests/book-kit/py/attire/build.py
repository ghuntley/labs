"""Builds attire assets.   python -m attire.build <id> ... [--body m] [--res 2048] [--out dir] [--fast]"""
import os, sys, json, time, argparse, importlib, traceback
import numpy as np
from .geo import *
from . import form, bake, export
from .garment import Layers, Garment
from .pack import Writer, clean
import kitpack

QUALITY = {'hero': dict(res=2048, budget=0.42), 'support': dict(res=1024, budget=0.28), 'extra': dict(res=512, budget=0.14), 'crowd': dict(res=256, budget=0.07)}


def registry():
    from .wardrobe import OUTFITS, ITEMS
    return OUTFITS, ITEMS


def dress_items(F, ids, opts=None, log=print):
    """Build garments in order, each over the ones before."""
    _, ITEMS = registry(); L = Layers(F); out = []
    for i in ids:
        o = {}
        if isinstance(i, (tuple, list)): i, o = i
        o = {**o, **((opts or {}).get(i, {}))}
        t = time.time(); gm = ITEMS[i](F, L, **o); gm.id = gm.id or i
        L.add(gm); out.append(gm); log(f'  built {i} in {time.time()-t:.1f}s')
    return out, L


def manifest_update(out, entries, file='index.bin', **top):
    import fcntl
    os.makedirs(out, exist_ok=True)
    with open(f'{CACHE}/manifest.lock', 'w') as lk:
        fcntl.flock(lk, fcntl.LOCK_EX); return _manifest(out, entries, top, file)


def _manifest(out, entries, top, file):
    p = f'{out}/{file}'
    man = kitpack.load(p)[0] if os.path.exists(p) else dict(kind='attire-index', v=1, items={})
    for k, v in entries.items():
        cur = man['items'].get(k, {}); cur = cur if isinstance(cur, dict) else {'file': cur}
        man['items'][k] = {**cur, **v}
    man.update(top)
    kitpack.Pack(**clean(man)).save(p + '.tmp'); os.replace(p + '.tmp', p)
    return man


def build_wear(F, id, ids, out=None, res=2048, budget=0.5, name=None, log=print, dev=True):
    out = out or OUT; name = name or id
    gms, L = dress_items(F, ids, log=log)
    B = bake.bake(F, gms, res, budget, log=log)
    r = export.write(F, B, gms, name, out, L, log=log)
    if dev and F.id.startswith('dev_'):
        os.makedirs(f'{HOME}/lib/attire-dev', exist_ok=True); r['hide'].astype(np.uint8).tofile(f'{HOME}/lib/attire-dev/hide_{name}.bin')
    sex = 'm' if F.sex >= 0.5 else 'f'
    e = {sex: f'items/{name}.bin', 'file': f'items/{name}.bin', 'tris': r['meta']['tris'], 'bytes': r['bytes']}
    if len(gms) > 1 or CATALOG_KIND(id) == 'outfit': e['items'] = [g.id for g in gms]
    manifest_update(out, {id: e})
    return r


def CATALOG_KIND(i):
    from .recipe import ITEMS
    return ITEMS.get(i, {}).get('kind')


def main(argv=None):
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='+'); ap.add_argument('--body'); ap.add_argument('--res', type=int); ap.add_argument('--out')
    ap.add_argument('--q', default='hero'); ap.add_argument('--fast', action='store_true')
    a = ap.parse_args(argv)
    q = dict(QUALITY['extra' if a.fast else a.q]);
    if a.res: q['res'] = a.res
    for i in a.ids:
        t = time.time(); print(i, flush=True)
        kind = CATALOG_KIND(i)
        if kind in ('hair', 'beard'):
            from . import groom
            groom.build(i, form.dev(a.body) if a.body else None, a.out)
            continue
        OUTFITS, ITEMS = registry()
        spec = OUTFITS.get(i, dict(items=[i]))
        F = form.dev(a.body) if a.body else form.base(spec.get('body', 'm'))
        build_wear(F, i, spec['items'], a.out, **{**q, **({} if a.fast or a.res else spec.get('q', {}))})
        print(f'  done in {time.time()-t:.0f}s', flush=True)


if __name__ == '__main__':
    main()
