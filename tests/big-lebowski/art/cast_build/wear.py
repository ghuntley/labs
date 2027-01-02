"""The wardrobe: every garment, accessory and hairstyle, packed into wear.bin.
   python wear.py [name ...]   rebuild the named items (others come from the cache); add `some` to skip missing ones, `rehide` to recompute what they cover."""
import sys, os, pickle, json, inspect, traceback, time
import numpy as np
from geo import *
import wearpack, wardrobe, hairstyles
from wearpack import WearPack, hidden_body, to_wrist, vertex_ao, pack_hair, pack_rigid
from garment import form


def hide_of(F, g, opt):
    hide = opt.get('hide', True)
    if hide == 'feet': return wearpack.hidden_feet(F, g)
    if hide is True: return hidden_body(F, g, **opt.get('hideopt', {}))
    if callable(hide) and len(inspect.signature(hide).parameters) == 1: return hide(F)
    if callable(hide): return hidden_body(F, g, extra=lambda P: hide(F, P), **opt.get('hideopt', {}))
    return hide


def rehide():
    """Recompute what each cached garment covers."""
    for n, (kind, body, fn, opt) in wardrobe.ITEMS.items():
        p = f'{CACHE}/i_{n}.pkl'
        if kind != 'wear' or not os.path.exists(p): continue
        r = pickle.load(open(p, 'rb')); F = form(body)
        if not opt.get('keep'): r['g'] = to_wrist(F, r['g'])
        r['hide'] = hide_of(F, r['g'], opt)
        pickle.dump(r, open(p, 'wb'))


def build_item(name):
    kind, body, fn, opt = wardrobe.ITEMS[name]
    if kind == 'wear':
        F = form(body); r = fn(F, name)
        g, mp = r[0], r[1]; cloth = r[2] if len(r) > 2 else None
        if not opt.get('keep'): g = to_wrist(F, g)
        g.va['ao'] = vertex_ao(g, F, bare=(lambda P: opt['bare'](F, P)) if 'bare' in opt else None)
        for k in list(g.va):
            if k not in ('ao', 'cu', 'cv', 'cw'): del g.va[k]
        g.W = g.W.astype(np.float32)
        if cloth is not None and 'W' in cloth: cloth['W'] = cloth['W'].astype(np.float32)
        return dict(kind=kind, body=body, g=g, map=mp, cloth=cloth, hide=hide_of(F, g, opt))
    g, mp = fn(name)
    return dict(kind=kind, g=g, map=mp)


def build_hair(name):
    hairstyles.CUR = name
    r = hairstyles.STYLES[name]()
    if isinstance(r, tuple): hm, extra = r
    else: hm, extra = r, {}
    return dict(kind='hair', hm=hm.done(), extra=extra)


def job(a):
    kind, name = a; t = time.time()
    try:
        r = build_item(name) if kind == 'i' else build_hair(name)
        data = pickle.dumps(r); open(f'{CACHE}/{kind}_{name}.pkl', 'wb').write(data)
        return f'{name} {time.time() - t:.1f}s'
    except Exception:
        if os.path.exists(f'{CACHE}/{kind}_{name}.pkl'): os.remove(f'{CACHE}/{kind}_{name}.pkl')
        return f'FAILED {name}\n' + traceback.format_exc()


def main(only=None):
    only = only if only is not None else sys.argv[1:]
    if 'rehide' in only: rehide()
    jobs = [('i', n) for n in wardrobe.ITEMS] + [('h', n) for n in hairstyles.STYLES]
    named = lambda j: j[1] in only or any(o.endswith('*') and j[1].startswith(o[:-1]) for o in only) or (j[0] == 'h' and 'hair' in only)
    some = 'some' in only   # build only what is named, and pack whatever exists
    def want(j):
        if some: return named(j)
        if not os.path.exists(f'{CACHE}/{j[0]}_{j[1]}.pkl'): return True
        if j[0] == 'i' and not os.path.exists(f'{OUT}/wear/{j[1]}.webp') and not wardrobe.ITEMS[j[1]][3].get('nomap'): return True
        if j[0] == 'h' and not os.path.exists(f'{OUT}/hair/{j[1]}.webp'): return True
        return 'all' in only or j[1] in only or any(o.endswith('*') and j[1].startswith(o[:-1]) for o in only) or (j[0] == 'h' and 'hair' in only)
    todo = [j for j in jobs if want(j)]
    if not os.path.exists(f'{OUT}/fabric/cotton.webp'):
        import fabric; fabric.main()
    if not os.path.exists(f'{OUT}/pattern/plaid.webp') or 'pattern' in only:
        import patterns; patterns.main()
    # warm shared caches before forking
    import people
    for b in sorted({wardrobe.ITEMS[n][1] for k, n in todo if k == 'i' and wardrobe.ITEMS[n][1]}):
        form(b).mhv()
    wearpack.cage(); wearpack.head_cage()
    nj = int(os.environ.get('JOBS', 4))
    if len(todo) > 2 and nj > 1:
        import subprocess
        env = {**os.environ, 'NUMBA_NUM_THREADS': '1', 'OMP_NUM_THREADS': '1', 'OPENBLAS_NUM_THREADS': '1'}
        ps = [subprocess.Popen([sys.executable, os.path.abspath(__file__), '--jobs'] + [f'{k}:{n}' for k, n in todo[i::nj]], env=env) for i in range(nj)]
        for p in ps: p.wait()
    else:
        for j in todo: print(job(j), flush=True)
    wp = WearPack()
    for k, n in jobs:
        p = f'{CACHE}/{k}_{n}.pkl'
        if not os.path.exists(p): continue
        r = pickle.load(open(p, 'rb'))
        if k == 'h': pack_hair(wp, 'h_' + n, r['hm'], **r['extra']); continue
        opt = {a: b for a, b in wardrobe.ITEMS[n][3].items() if a not in ('hide', 'hideopt', 'nomap', 'bare')}
        if r['map']:
            from PIL import Image
            w = Image.open(f"{OUT}/{r['map']}").size[0]
            if w <= 256: opt['small'] = 1
            if w >= 1024: opt['big'] = 1
        if r['kind'] == 'wear': wp.wear(n, r['g'], form(r['body']), r['map'], r['hide'], r['cloth'], **opt)
        else: pack_rigid(wp, n, r['g'], map=r['map'], **opt)
    wp.save()
    json.dump(sorted(wp.credits.values()), open(os.path.join(HERE, 'credits.json'), 'w'), indent=0)
    # drop textures of items that no longer exist
    import glob
    live = {it.get('map') or it.get('tex') for it in wp.pk.meta['items'].values()} | {it.get('cmap') for it in wp.pk.meta['items'].values()}
    if any(it['kind'] == 'hair' and not it.get('tex') for it in wp.pk.meta['items'].values()):
        live.add('hair/strands.webp')
        if not os.path.exists(f'{OUT}/hair/strands.webp'): import hair; hair.atlas()
    for f in ([] if some else glob.glob(f'{OUT}/wear/*.webp') + glob.glob(f'{OUT}/hair/*.webp')):
        if os.path.relpath(f, OUT) not in live: os.remove(f)
    import credits; credits.main()


if __name__ == '__main__':
    if sys.argv[1:2] == ['--jobs']:
        for a in sys.argv[2:]: print(job(a.split(':')), flush=True)
    else: main()
