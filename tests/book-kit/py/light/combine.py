"""Joins several descriptions of one place into a single scene whose variants share geometry."""
import copy, hashlib, os
import numpy as np
from .scene import Scene, LISTS, DICTS
from .util import jsonable, digest, log

PER_VARIANT = ('sun', 'sky', 'lights', 'portals', 'probes', 'look', 'indoor', 'env', 'fx', 'reflectors', 'fogVolumes', 'shape', 'colliders')


def _walk(o, f):
    """Rewrite every {'array': name} reference."""
    if isinstance(o, dict):
        return {k: (f(v) if k == 'array' and isinstance(v, str) else _walk(v, f)) for k, v in o.items()}
    if isinstance(o, list):
        return [_walk(v, f) for v in o]
    return o


def _hash(*parts):
    h = hashlib.md5()
    for p in parts:
        h.update(np.ascontiguousarray(p).tobytes() if isinstance(p, np.ndarray) else str(p).encode())
    return h.hexdigest()[:12]


def _names(paths):
    ids = [os.path.splitext(os.path.basename(os.path.normpath(p)))[0] for p in paths]
    pre = os.path.commonprefix(ids)
    cut = max(pre.rfind('-'), pre.rfind('_'), pre.rfind(':')) + 1
    return [i[cut:] or i for i in ids], ids[0][:max(cut - 1, 0)]


def combine(scenes, id=None, **kw):
    """scenes: {variant: scene} or a list of paths / 'name=path'. Geometry found in several of them is stored once.
    Each source keeps its own lights, sun, sky and settings. Returns a Scene ready to bake."""
    if not isinstance(scenes, dict):
        items = list(scenes)
        plain = [s.split('=', 1)[1] if isinstance(s, str) and '=' in s else s for s in items]
        auto, stem = _names([p if isinstance(p, str) else getattr(p, 'id', f'v{i}') for i, p in enumerate(plain)])
        scenes = {(s.split('=', 1)[0] if isinstance(s, str) and '=' in s else auto[i]): plain[i] for i, s in enumerate(items)}
        id = id or stem or None
    src = {n: Scene.load(s) for n, s in scenes.items()}
    names = list(src)
    first = src[names[0]]
    out = Scene(id or first.id, first.root)
    D = out.desc
    for k, v in first.desc.items():
        if k not in LISTS and k not in DICTS and k not in ('id', 'geometry', 'sun', 'sky', 'look', 'shape', 'layout'):
            D[k] = copy.deepcopy(v)
    D['bake'] = dict(first.get('bake', {}))
    D['search'] = list(dict.fromkeys([first.root] + [s.root for s in src.values()] + list(first.get('search', []))))
    D['geometry'] = {}
    D.update(kw)
    seen = {}          # signature -> entry
    relight = D.get('mode') == 'relight'
    mats, geos, arrs = {}, {}, {}

    for n, s in src.items():
        d = copy.deepcopy(s.desc)
        amap = {}

        def arr(a, s=s, amap=amap):
            if a not in amap:
                x = s.arrays[a]
                h = _hash(x, x.dtype, x.shape)
                if h not in arrs:
                    arrs[h] = f'a{len(arrs)}'
                    out.arrays[arrs[h]] = x
                amap[a] = arrs[h]
            return amap[a]
        mmap = {}
        for k, m in (d.get('materials') or {}).items():
            m = _walk(m, arr)
            if isinstance(m, dict) and s.root != first.root:
                m = {q: (os.path.abspath(s.resolve(v)) if isinstance(v, str) and (q == 'map' or q.endswith('Map')) and os.path.exists(s.resolve(v)) else v) for q, v in m.items()}
            h = digest(m)
            if h not in mats:
                mats[h] = k if k not in D['materials'] else f'{k}_{len(mats)}'
                D['materials'][mats[h]] = m
            mmap[k] = mats[h]
        mat = lambda m: mmap.get(m, m) if isinstance(m, str) else _walk(m, arr)

        shape = {}

        def geo(g, d=d):
            g = copy.deepcopy(g)
            for gr in g.get('groups') or []:
                gr['material'] = mat(gr.get('material'))
            if 'arrays' in g:
                g['arrays'] = {k: arr(v) for k, v in g['arrays'].items()}
            elif 'codec' in g:
                raise ValueError('combine reads captured or folder scenes; compressed embedded meshes are not supported')
            h = digest(g)
            if h not in geos:
                geos[h] = f'g{len(geos)}'
                D['geometry'][geos[h]] = g
            shape[geos[h]] = [g['arrays'].get(k) for k in ('pos', 'nrm', 'idx')] + [[gr['start'], gr['count']] for gr in g.get('groups') or []]
            return geos[h]

        count = {}
        for kind in ('meshes', 'instances'):
            for e in d.get(kind) or []:
                e = _walk(e, arr)
                if isinstance(e.get('mesh'), str) and e['mesh'] in (d.get('geometry') or {}):
                    e['mesh'] = geo(d['geometry'][e['mesh']])
                elif isinstance(e.get('mesh'), dict):
                    e['mesh'] = geo(e['mesh'])
                if 'live' in e:
                    m = s.live[e.pop('live')]
                    h = _hash(m.pos, m.idx, m.nrm, *[m.a[k] for k in sorted(m.a)], digest(m.materials))
                    if h not in geos:
                        geos[h] = f'l{len(geos)}'
                        out.live[geos[h]] = m
                    e['live'] = geos[h]
                if e.get('file') and s.root != first.root and not e['file'].startswith('polyhaven:') and os.path.exists(s.resolve(e['file'])):
                    e['file'] = os.path.abspath(s.resolve(e['file']))
                if 'material' in e:
                    e['material'] = mat(e['material'])
                if 'materials' in e:
                    e['materials'] = {k: mat(v) for k, v in e['materials'].items()}
                core = {k: v for k, v in e.items() if k != 'id'}
                if relight and e.get('mesh') in shape:
                    # host geometry is bound by shape; colours, glow and the host's own light may differ per variant
                    core = {k: v for k, v in core.items() if k not in ('material', 'materials', 'tint')}
                    core['mesh'] = shape[e['mesh']]
                sig = digest([kind, core])
                c = count[sig] = count.get(sig, 0) + 1
                key = (sig, c)
                if key in seen:
                    o = seen[key]
                    o['variants'].append(n)
                    diff = {k: e.get(k) for k in ('mesh', 'material', 'materials', 'tint') if e.get(k) != o.get(k)}
                    if diff:
                        o.setdefault('per', {})[n] = diff
                else:
                    seen[key] = {**e, 'variants': [n]}
                    D[kind].append(seen[key])
        v = {k: _walk(d[k], arr) for k in PER_VARIANT if k in d and d[k] is not None}
        v.setdefault('sun', False); v.setdefault('sky', False)
        for k in ('lights', 'portals', 'probes', 'fx', 'colliders'):
            v.setdefault(k, [])
        if d.get('bounds') is not None and d['bounds'] != first.get('bounds'):
            v['bounds'] = d['bounds']
        if d.get('volumes'):
            v['volumes'] = d['volumes']
        if d.get('lightScale') is not None:
            v['lightScale'] = d['lightScale']
        b = {k: x for k, x in (d.get('bake') or {}).items() if D['bake'].get(k) != x}
        if b:
            v['bake'] = b
        for k in ('marks', 'cameras', 'data'):
            extra = {}
            for q, x in (d.get(k) or {}).items():
                if q not in D[k]:
                    D[k][q] = x
                elif D[k][q] != x:
                    extra[q] = x
            if extra:
                v[k] = extra
        D['variants'][n] = v

    shared = 0
    keys = {}
    for e in D['meshes'] + D['instances']:
        if len(e['variants']) == len(names):
            del e['variants']; shared += 1
    # the same host key with different geometry in two variants needs two bindings
    for e in D['meshes']:
        if e.get('key'):
            c = keys[e['key']] = keys.get(e['key'], 0) + 1
            if c > 1:
                e['hostKey'], e['key'] = e['key'], f"{e['key']}|{c}"
    for k in ('fx', 'colliders', 'probes', 'reflectors', 'fogVolumes'):
        vals = [D['variants'][n].get(k) for n in names]
        if all(x == vals[0] for x in vals):
            D[k] = vals[0] or []
            for n in names:
                D['variants'][n].pop(k, None)
    for k in ('portals', 'indoor', 'env', 'volumes'):
        vals = [D['variants'][n].get(k) for n in names]
        if vals[0] is not None and all(x == vals[0] for x in vals):
            D[k] = vals[0]
            for n in names:
                D['variants'][n].pop(k, None)
    if not D['geometry']:
        del D['geometry']
    total = len(D['meshes']) + len(D['instances'])
    log(f'combined {len(names)} variants into {out.id}: {shared} of {total} pieces shared by all')
    return out


def save(scene, path):
    """Writes a combined scene: a .bin pack when it carries captured arrays, else a folder."""
    import kitpack
    if not scene.arrays:
        return scene.save(path)
    if not path.endswith('.bin'):
        path += '.bin'
    pk = kitpack.Pack(**jsonable(scene.desc))
    for k, a in scene.arrays.items():
        pk.add(k, a)
    pk.save(path, 6)
    return path
