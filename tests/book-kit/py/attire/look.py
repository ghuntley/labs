"""Clothing for one figure during cast's offline build.

By default a figure wears shared wardrobe items, refitted to its body at runtime; all that is stored per
figure is the measured cage of its body (a few kilobytes). With `"fit": "unique"` in the recipe, or build
options only a rebuild can honour, the garments are cut and baked for this body alone.

Environment: ATTIRE_LIB  folder of shared items (default <out_dir>/../attire, then $ATTIRE_OUT)
             ATTIRE_BUDGET_MB  megabytes all unique looks of one build may use; later ones fall back to shared.
"""
import os, json, fcntl, traceback
import numpy as np
from .geo import OUT
from . import recipe as rc
import kitpack

# Expected kilobytes of a unique look per quality.
COST = {'hero': 1000, 'support': 500, 'extra': 220, 'crowd': 130}


def _manifest(d):
    p = os.path.join(d, 'index.bin')
    return kitpack.load(p)[0].get('items', {}) if os.path.exists(p) else None


def library(out_dir, want=()):
    """Folder of shared items and its manifest. Ids missing locally are fetched from the shared library when it is reachable."""
    def find():
        for d in (os.environ.get('ATTIRE_LIB'), os.path.join(os.path.dirname(os.path.abspath(out_dir)), 'attire'), OUT):
            if d and _manifest(d) is not None: return os.path.abspath(d), _manifest(d)
        return None, {}
    d, items = find()
    need = [i for i in want if i and i not in items and rc.ITEMS.get(i, {}).get('ready')]
    if need and not os.environ.get('ATTIRE_LIB') and (d is None or d == os.path.abspath(OUT)):
        import subprocess
        from .geo import KIT
        os.makedirs(OUT, exist_ok=True)
        with open(os.path.join(OUT, '.fetch.lock'), 'w') as lk:
            fcntl.flock(lk, fcntl.LOCK_EX)
            if any(i not in (_manifest(OUT) or {}) for i in need):
                subprocess.run(['node', os.path.join(KIT, 'tools/attire/fetch.mjs'), '--all'], capture_output=True)
        d, items = find()
    return d, items


def file_of(e, F):
    if not e: return None
    if isinstance(e, str): return e
    sex = 'm' if F.sex >= 0.5 else 'f'
    return ((F.minor and ((F.age < 11 and e.get('c')) or e.get('t'))) or e.get(sex) or e.get('file') or e.get('m') or e.get('f') or e.get('t') or e.get('c')) or None


def resolve(R, F, items):
    """Shared files realising a recipe, and the ids not found."""
    want = [i['id'] for i in R['items'] if i['id'] != rc.MODEST_BASE]; out, missing = [], []
    whole = items.get(R['outfit']) if R['outfit'] else None
    rest = want
    if whole:
        has = whole.get('items') or rc.ITEMS.get(R['outfit'], {}).get('items', [])
        out.append(file_of(whole, F)); rest = [i for i in want if i not in has]
    for i in rest:
        f = file_of(items.get(i), F)
        (out if f else missing).append(f or i)
    return out, missing


def cover_colors(R, palettes):
    """Colours and fabric for the fixed clothing under a minor's garments."""
    by = {i['id']: i for i in R['items']}; out = {}; rank = {'top': 9, 'bottom': 9}
    for pal in palettes:
        seen = set()
        for p in sorted(pal, key=lambda p: p['name'] != 'main'):
            i = p.get('item')
            if i in seen or i not in by: continue
            seen.add(i); it = by[i]; slot = rc.ITEMS.get(i, {}).get('slot')
            c = it['colors'].get(p['name']) or (None if p.get('fixed') else R['palette'].get(p['name'])) or p.get('color')
            fab = it['fabrics'].get(p['name']) or p['fabric']
            if not c: continue
            c = rc.modest_color(list(c), None, R['seed'])
            t = {'top': 0, 'full': 1, 'outer': 2, 'armour': 3}.get(slot); b = {'bottom': 0, 'full': 1}.get(slot)
            if t is not None and t < rank['top']: rank['top'] = t; out['top'] = c; out['fabric'] = fab
            if b is not None and b < rank['bottom']: rank['bottom'] = b; out['bottom'] = c; out.setdefault('fabric', fab)
    return out or None


def _spend(out_dir, kb, budget_mb):
    """Reserves space in the build's budget for unique looks."""
    if not budget_mb: return True
    with open(os.path.join(out_dir, '.attire-budget'), 'a+') as f:
        fcntl.flock(f, fcntl.LOCK_EX); f.seek(0); used = float(f.read() or 0)
        if used + kb > budget_mb * 1000: return False
        f.seek(0); f.truncate(); f.write(str(used + kb)); return True


def _hex(c):
    return '#' + ''.join('%02x' % int(round(255 * (v * 12.92 if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055))) for v in np.clip(c, 0, 1))


def _form(body):
    from . import form
    b = body.get('body') if isinstance(body, dict) else body
    if b is not None and hasattr(b, 'fitR'): return form.from_cast(b)
    return form.Form(body)


def dress(body, recipe, out_dir, name='look', quality='hero'):
    empty = dict(file=None, hide=None, scalp=None, colliders=[], sockets={}, hides_hair=False, files=[])
    try: return _dress(body, recipe, out_dir, name, quality) or empty
    except Exception:
        traceback.print_exc(); print(f'attire: {name} keeps its base clothing'); return empty


def _dress(body, recipe, out_dir, name, quality):
    from . import fit, build, bake, export
    from .pack import Writer, clean
    spec = recipe if isinstance(recipe, dict) else {}
    F = _form(body)
    b = body.get('body') if isinstance(body, dict) else body
    tier = (getattr(b, 'meta', None) or {}).get('tier') or quality
    tier = spec.get('quality') or {'talk': 'extra'}.get(tier, tier)
    if tier not in build.QUALITY: tier = 'support'
    R = rc.normalize(recipe, F.minor, rc.color(F.skin) if F.skin is not None else None, rc.color(F.hair) if F.hair is not None else None)
    if R['refused']: print(f"attire: {name}: refused for a minor: {', '.join(R['refused'])}")
    worn = [i for i in R['items'] if i['id'] != rc.MODEST_BASE]
    res = dict(file=None, hide=None, scalp=None, colliders=[], sockets={}, hides_hair=False, files=[])

    # grooms
    hair = None
    if R['hair'] or R['beard']:
        try:
            from . import groom
            hair = groom.dress(F, R, out_dir, name, tier) if hasattr(groom, 'dress') else None
        except ImportError: hair = None
    if hair:
        res['scalp'], res['scalp_color'] = hair.get('scalp'), hair.get('scalp_color')
        if hair.get('stubble') is not None: res['stubble'] = np.asarray(hair['stubble'], float)
    if not any(rc.covers(i['id']) for i in worn):
        # nothing covers the body: cast keeps its own clothing and the runtime adds the rest
        for k in ('scalp', 'stubble'):
            if res.get(k) is not None and hasattr(b, 'paint'): b.paint(k, np.asarray(res[k], float), res.get('scalp_color'))
        return None

    lib, items = library(out_dir, [R['outfit']] + [i['id'] for i in worn])
    shared, missing = resolve(R, F, items)
    custom = any(set(i['opts']) - rc.LIVE_OPTS for i in worn)
    mode = spec.get('fit') or ('unique' if spec.get('unique') or custom else 'shared')
    OUTFITS, ITEMS = build.registry()
    if mode == 'unique':
        budget = spec.get('budget_mb') or float(os.environ.get('ATTIRE_BUDGET_MB') or 0)
        order = ['hero', 'support', 'extra', 'crowd']
        while not _spend(out_dir, COST[tier], budget):
            k = order.index(tier)
            if k >= 2: print(f'attire: {name}: over budget, using shared garments'); mode = 'shared'; break
            tier = order[k + 1]

    stem = f'{name}_attire'; w = Writer(type='look', id=name); files = []
    if mode == 'unique':
        base = dict((x if isinstance(x, str) else x[0], {} if isinstance(x, str) else x[1]) for x in OUTFITS.get(R['outfit'], {}).get('items', []))
        ids = [i for i in base if any(q['id'] == i for q in worn)]
        extra = [i['id'] for i in worn if i['id'] not in base]
        ids = build.layered(ids + extra) if extra else ids
        missing = [i for i in ids if i not in ITEMS]; ids = [i for i in ids if i in ITEMS]
        if not any(rc.covers(i) for i in ids): return None
        by = {i['id']: i for i in worn}
        opts = {i: {**base.get(i, {}), **{k: v for k, v in by[i]['opts'].items() if k not in rc.LIVE_OPTS}} for i in ids}
        gms, L = build.dress_items(F, ids, opts, log=lambda *a: None)
        q = build.QUALITY[tier]
        B = bake.bake(F, gms, q['res'], q['budget'], log=lambda *a: None)
        r = export.write(F, B, gms, stem + '_wear', out_dir, L, log=lambda *a: None, sub='')
        files.append(r['files'][0]); res['files'] += r['files']
        res['hide'] = None if F.minor else r['hide']
        metas = [r['meta']]
    else:
        metas = [kitpack.load(os.path.join(lib, f))[0] for f in shared]
        if not any(rc.covers(it['id']) and any(it['id'] == i['id'] for i in worn) for m in metas for it in m.get('items', [])):
            if missing: print(f"attire: {name}: not in the wardrobe at {lib}: {', '.join(missing)}")
            return None
        w.meta['shared'] = True
        if spec.get('trim_skin') and not F.minor:
            keep = {i['id'] for i in worn}
            res['hide'] = fit.covered(F, [os.path.join(lib, f) for f in shared], [it['id'] for m in metas for it in m['items'] if it['id'] not in keep])
    if missing: print(f"attire: {name}: unknown or unavailable: {', '.join(missing)}")
    if hair:
        files += [f['file'] if isinstance(f, dict) else f for f in hair.get('files', [])]
        res['files'] += [f for f in files if f not in res['files']] + list(hair.get('extra') or [])
    w.meta['files'] = files; w.meta['grooms'] = not hair
    fit.attach(F, w)
    if F.minor:
        c = cover_colors(R, [m['palette'] for m in metas])
        if c:
            res['cover'] = {k: (_hex(v) if k != 'fabric' else v) for k, v in c.items()}
            if hasattr(b, 'fitR'): w.meta['pad'] = 0.0
    for m in metas:
        for it in m.get('items', []):
            if it.get('hidesHair'): res['hides_hair'] = True
            res['sockets'].update(it.get('sockets') or {})
    w.meta.update(clean(dict(tier=tier, mode=mode)))
    w.save(os.path.join(out_dir, stem + '.bin')); res['file'] = stem + '.bin'
    return res
