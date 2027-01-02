"""Builds attire assets.   python -m attire.build <id> ... [--body m] [--res 2048] [--out dir] [--fast]"""
import os, sys, json, time, argparse, importlib, traceback
import numpy as np
from .geo import *
from . import form, bake, export
from .garment import Layers, Garment
from .pack import Writer, clean
import kitpack

QUALITY = {'hero': dict(res=2048, budget=0.42), 'support': dict(res=1024, budget=0.28), 'extra': dict(res=512, budget=0.14), 'crowd': dict(res=256, budget=0.07)}
SOLO = dict(res=1024, budget=0.3)   # a single garment shipped on its own


def registry():
    from .wardrobe import OUTFITS, ITEMS
    return OUTFITS, ITEMS


# Layering order for loose lists of items, innermost first.
ORDER = {'base': 0, 'feet': 1, 'bottom': 2, 'full': 3, 'top': 3, 'hands': 4, 'armour': 5, 'outer': 6, 'gear': 7, 'acc': 7, 'jewel': 8, 'face': 9, 'head': 10}


def layered(ids):
    """Sorts item ids so that each is built over what it is worn on. Items may set their own `layer`."""
    from .recipe import ITEMS as CAT
    _, ITEMS = registry()
    key = lambda i: getattr(ITEMS.get(i), 'layer', ORDER.get(CAT.get(i, {}).get('slot'), 5))
    return sorted(ids, key=key)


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


def body_key(F):
    if F.minor: return 'c' if F.age < 11 else 't'
    return 'm' if F.sex >= 0.5 else 'f'


def build_wear(F, id, ids, out=None, res=2048, budget=0.5, name=None, log=print, dev=True, over=()):
    out = out or OUT; key = body_key(F)
    if name is None:
        # a second cut of the same id for another body gets its own file
        p = f'{out}/index.bin'; cur = kitpack.load(p)[0]['items'].get(id, {}) if os.path.exists(p) else {}
        name = id if not cur or cur.get(key) == f'items/{id}.bin' or not any(k in cur for k in 'mftc') else f'{id}_{key}'
    gms, L = dress_items(F, list(over) + list(ids), log=log)
    # garments an item is cut over shape it but are not shipped with it
    gms = gms[len(over):]
    B = bake.bake(F, gms, res, budget, log=log)
    r = export.write(F, B, gms, name, out, L, log=log)
    if dev and F.id.startswith('dev_'):
        os.makedirs(f'{HOME}/lib/attire-dev', exist_ok=True); r['hide'].astype(np.uint8).tofile(f'{HOME}/lib/attire-dev/hide_{name}.bin')
    e = {key: f'items/{name}.bin', 'tris': r['meta']['tris'], 'bytes': r['bytes'], 'slots': sorted({s['name'] for s in r['meta']['palette']}),
         'fabrics': sorted({s['fabric'] for s in r['meta']['palette']})}
    if name == id: e['file'] = f'items/{name}.bin'
    else: del e['tris'], e['bytes']
    if len(gms) > 1 or CATALOG_KIND(id) == 'outfit': e['items'] = [g.id for g in gms]
    manifest_update(out, {id: e})
    return r


def CATALOG_KIND(i):
    from .recipe import ITEMS
    return ITEMS.get(i, {}).get('kind')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__); ap.add_argument('ids', nargs='+', help="ids, 'all', or 'solo' for every garment shipped on its own"); ap.add_argument('--body'); ap.add_argument('--res', type=int); ap.add_argument('--out')
    ap.add_argument('--q', default='hero'); ap.add_argument('--fast', action='store_true'); ap.add_argument('--jobs', type=int, default=1)
    a = ap.parse_args(argv)
    q = dict(QUALITY['extra' if a.fast else a.q])
    if a.res: q['res'] = a.res
    ids = a.ids
    if ids in (['all'], ['solo']):
        OUTFITS, ITEMS = registry()
        ids = (list(OUTFITS) if ids == ['all'] else []) + [i for i, f in ITEMS.items() if getattr(f, 'solo', False)]
    jobs = [(i, a.body, a.out, q, a.fast or bool(a.res)) for i in ids]
    if a.jobs > 1:
        import multiprocessing
        with multiprocessing.get_context('spawn').Pool(a.jobs) as pool: res = pool.map(_one, jobs, 1)
    else: res = [_one(j) for j in jobs]
    if not all(res): sys.exit(1)


def _one(job):
    i, body, out, q, fixed = job
    t = time.time(); print(i, flush=True)
    try:
        kind = CATALOG_KIND(i)
        if kind in ('hair', 'beard'):
            from . import groom
            groom.build(i, form.dev(body) if body else None, out)
            return True
        OUTFITS, ITEMS = registry()
        f = ITEMS.get(i)
        spec = OUTFITS.get(i) or dict(items=[(i, getattr(f, 'solo_opts', {}))], body=getattr(f, 'body', 'm'), over=getattr(f, 'over', ()), q=getattr(f, 'q', SOLO))
        F = form.dev(body) if body else form.base(spec.get('body', 'm'))
        build_wear(F, i, spec['items'], out, over=spec.get('over', ()), **{**q, **({} if fixed else spec.get('q', {}))})
        print(f'  {i} done in {time.time()-t:.0f}s', flush=True); return True
    except Exception:
        traceback.print_exc(); return False


if __name__ == '__main__':
    main()
