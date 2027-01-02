"""The prop library: registry, building, lookup and publishing.

    @prop('chest_oak', theme='tavern', role='storage', era='medieval', tags='wood chest')
    def chest(g): ...

    scan('armchair_leather', 'polyhaven:mid_century_lounge_chair', theme='domestic', role='seat', tags='armchair')

    python -m build.props build 'chest_*' [-j 3] [--force]
    python -m build.props list [theme]
    python -m build.props publish
"""
import os, sys, glob, json, re, fnmatch, hashlib, inspect, importlib, tarfile, shutil, time, argparse, traceback
import numpy as np
import kitpack
from .common import HERE, LIB, WORK, KIT, r3, jclean, lin
from . import geo, asset, lights as lights_

THEMES = 'domestic office lab medical library tavern throne military industrial street market spacecraft dungeon temple hand'.split()
STORE = os.environ.get('BUILD_STORE', '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/build')
REG = {}
VERSION = '4'

TOPS = {'table', 'coffee_table', 'side_table', 'desk', 'counter', 'shelf', 'cabinet', 'storage', 'container', 'wardrobe'}
SEATS = {'seat', 'sofa', 'bench'}
WALLISH = {'shelf', 'cabinet', 'wardrobe', 'sofa', 'bed', 'desk', 'counter', 'storage'}
FLAT = {'rug', 'litter', 'paper'}


def _words(v): return v.split() if isinstance(v, str) else list(v or [])


def _meta(id, theme, role, era='any', tags='', themes='', mount='floor', name=None, **k):
    m = dict(id=id, name=name or id.replace('_', ' ').capitalize(), theme=theme, themes=list(dict.fromkeys([theme] + _words(themes))), era=_words(era),
             role=role, tags=_words(tags), mount=mount)
    m['place'] = k.pop('place', {'wall': 'hang', 'ceiling': 'hang', 'surface': 'top', 'hand': 'hand'}.get(mount, 'wall' if role in WALLISH else 'free'))
    return m, k


INFO_KEYS = ('clearance', 'solid', 'hold', 'weight', 'hangY', 'manual', 'only', 'sockets', 'frames', 'tops', 'colliders', 'fx', 'lights', 'credit')


def prop(id, theme='domestic', role='clutter', res=1024, tris=None, **k):
    """Register a modelled prop. The function fills a Geo; `bake` options go to bake.finish."""
    def w(f):
        m, o = _meta(id, theme, role, **k); REG[id] = dict(kind='fn', fn=f, meta=m, o=o, res=res, tris=tris); return f
    return w


def variant(id, fn, *args, theme='domestic', role='clutter', res=1024, tris=None, **k):
    """One variant of a parametric builder fn(g, *args)."""
    m, o = _meta(id, theme, role, **k); REG[id] = dict(kind='fn', fn=fn, args=args, meta=m, o=o, res=res, tris=tris)


def scan(id, src, theme='domestic', role='clutter', tris=4000, res=1024, **k):
    m, o = _meta(id, theme, role, **k); REG[id] = dict(kind='scan', src=src, meta=m, o=o, res=res, tris=tris)


_loaded = False
def registry():
    global _loaded
    if not _loaded:
        _loaded = True
        for f in sorted(glob.glob(os.path.join(HERE, 'lib', '*.py'))):
            n = os.path.basename(f)[:-3]
            if not n.startswith('_'):
                importlib.import_module(f'.lib.{n}', __package__)
                for r in REG.values(): r.setdefault('lib', n)
    return REG


def _src(f):
    try: return inspect.getsource(f)
    except (OSError, TypeError): return repr(f)


def _shared(mod, src):
    """Source of the module-level helpers that `src` reaches, so that editing one helper rebuilds only its users."""
    import ast
    text = open(sys.modules[mod].__file__).read(); lines = text.splitlines(); defs = {}
    for n in ast.parse(text).body:
        names = [n.name] if isinstance(n, (ast.FunctionDef, ast.ClassDef)) else [t.id for t in n.targets if isinstance(t, ast.Name)] if isinstance(n, ast.Assign) else []
        for k in names: defs[k] = '\n'.join(lines[n.lineno - 1:n.end_lineno])
    seen, todo = {}, [src]
    while todo:
        for k in set(re.findall(r'[A-Za-z_]\w*', todo.pop())):
            if k in defs and k not in seen and defs[k] not in src: seen[k] = defs[k]; todo.append(defs[k])
    return '\n'.join(seen[k] for k in sorted(seen))


def stamp(id):
    r = registry()[id]; h = hashlib.md5((VERSION + json.dumps([r['meta'], r['o'], r['res'], r['tris'], r.get('src'), r.get('args')], sort_keys=True, default=str)).encode())
    if r['kind'] == 'fn':
        src = _src(r['fn']); shared = _shared(r['fn'].__module__, src); h.update(src.encode()); h.update(shared.encode()); src = src + shared
        for d in ('bake.py', 'kitbash.py', 'texlib.py', 'mat.py') + (('model.py',) if 'model.' in src else ()) + (('elements.py',) if 'E.' in src else ()):
            p = os.path.join(HERE, d)
            if os.path.exists(p): h.update(open(p, 'rb').read())
    else: h.update(open(os.path.join(HERE, 'scan.py'), 'rb').read())
    return h.hexdigest()[:12]


def path_of(id): return os.path.join(LIB, 'props', f'{id}.bin')


def complete(model, meta, o, g=None):
    """Fill in the catalogue facts every prop carries."""
    info = dict(meta); mesh = model.mesh; role = info['role']; mount = info['mount']
    lo, hi = (np.asarray(v, float) for v in mesh.bounds)
    sockets = dict(g.marks) if g is not None else {}; frames = dict(g.frames) if g is not None else {}
    for k, v in (o.get('sockets') or {}).items():
        if isinstance(v, dict): frames[k] = v; sockets[k] = v['pos']
        else: sockets[k] = list(v)
    if role in SEATS and 'seat' not in sockets:
        s = asset.find_seat(mesh); sockets['seat'] = s
        if role in ('sofa', 'bench') and hi[0] - lo[0] > 1.3:
            sockets['seat'] = [round(-0.25 * (hi[0] - lo[0]), 3), s[1], s[2]]; sockets['seat2'] = [round(0.25 * (hi[0] - lo[0]), 3), s[1], s[2]]
    for k, v in sockets.items(): frames.setdefault(k, dict(pos=v, fwd=[0, 0, 1], up=[0, 1, 0]))
    tops = o.get('tops', g.tops if g is not None and g.tops is not None else None)
    if tops is None: tops = asset.find_tops(mesh) if role in TOPS and mount in ('floor', 'wall') else []
    L = list(g.lights) if g is not None else []
    for l in o.get('lights') or []:
        l = dict(l); L.append(lights_.make(l.pop('type', 'point'), l.pop('pos'), l.pop('color', 3000), l.pop('intensity', 5), **l))
    fx = []
    for f in (list(g.fxs) if g is not None else []) + list(o.get('fx') or []):
        f = dict(f)
        if 'socket' not in f:
            n = 'flame' if 'flame' not in sockets else f'flame{sum(1 for s in sockets if s.startswith("flame")) + 1}'
            sockets[n] = f['pos']; frames[n] = dict(pos=f['pos'], fwd=[0, 0, 1], up=[0, 1, 0]); f['socket'] = n
        f.setdefault('pos', sockets[f['socket']]); fx.append(f)
    solid = o.get('solid', role not in FLAT and (hi[1] - lo[1]) > 0.06)
    cols = o.get('colliders') or (g.cols if g is not None and g.cols else None) or (asset.colliders(mesh, role) if solid and mount == 'floor' else [])
    info.update(tops=tops, sockets=sockets, frames=frames, colliders=cols, lights=L, fx=fx, solid=bool(solid))
    info['clearance'] = o.get('clearance', 0.6 if role in ('cabinet', 'wardrobe', 'shelf', 'desk', 'counter') else 0.4 if role in ('sofa', 'bed') else 0)
    for k in ('hold', 'weight', 'hangY', 'manual', 'only'):
        if k in o: info[k] = o[k]
    info.update(o.get('credit') or dict(source='Authored for book-kit', author='book-kit', licence='CC0 1.0', url=''))
    model.info = jclean(info); return model


def build(id, force=False, out=None):
    r = registry()[id]; st = stamp(id); out = out or os.path.join(LIB, 'props')
    sf = os.path.join(WORK, 'stamps', id); dst = os.path.join(out, f'{id}.bin')
    if not force and os.path.exists(dst) and os.path.exists(sf) and open(sf).read() == st: return False
    meta, o = r['meta'], dict(r['o']); extra = {k: v for k, v in o.items() if k not in INFO_KEYS}
    if r['kind'] == 'scan':
        if 'only' in o: extra['only'] = o.pop('only')   # for scans `only` selects parts of the source model
        from . import scan as sc, sources
        model = sc.load(id, r['src'], tris=r['tris'], res=r['res'], mount=meta['mount'], **extra)
        if r['src'].startswith(('polyhaven:', 'ph:')): o.setdefault('credit', sources.credit(r['src']))
        if model.found:
            o['fx'] = list(o.get('fx') or []) + [dict(name='candle', pos=q, scale=1.0) for q in model.found[:8]]
            c = np.mean(model.found, 0) + [0, 0.08, 0]
            o.setdefault('lights', [dict(type='point', pos=r3(c, 3), color=1900, intensity=extra['flames'][1], radius=0.05, flicker='candle', range=8)])
        complete(model, meta, o)
    else:
        from . import bake
        g = geo.Geo(id); g.bev = 0.004
        res = r['fn'](g, *r.get('args', ()))
        high = None
        if isinstance(res, geo.Geo): high = res
        elif isinstance(res, dict): extra.update(res)
        if isinstance(res, asset.Model): model = res
        else: model = bake.finish(g, id, res=r['res'], tris=r['tris'], high=high, mount=meta['mount'], **extra.get('bake', {}), **{k: v for k, v in extra.items() if k != 'bake'})
        complete(model, meta, o, g)
    for f in glob.glob(os.path.join(out, f'{id}_?.webp')): os.remove(f)
    model.save(out)
    os.makedirs(os.path.dirname(sf), exist_ok=True); open(sf, 'w').write(st)
    _mem.pop(id, None); _cat.pop(id, None)
    return True


def custom(id, g, out=None, theme='domestic', role='clutter', res=1024, tris=None, **k):
    """Bake and save a one-off prop without registering it. Returns its Model."""
    from . import bake
    meta, o = _meta(id, theme, role, **k)
    model = complete(bake.finish(g, id, res=res, tris=tris, mount=meta['mount'], **o.get('bake', {})), meta, o, g)
    model.save(out or os.path.join(LIB, 'props')); _mem[id] = model; _cat[id] = dict(model.info, file=f'props/{id}.bin'); return model


# ------------------------------------------------------------------ lookup
_mem, _cat = {}, {}
SEARCH = [LIB]


def _read_info(path):
    import zlib, struct
    d = zlib.decompressobj(); f = open(path, 'rb'); b = d.decompress(f.read(65536))
    n = struct.unpack('<I', b[4:8])[0]
    while len(b) < 8 + n: b += d.decompress(f.read(65536))
    return json.loads(b[8:8 + n])['meta'].get('prop', {})


def catalog():
    if not _cat.get('__all'):
        for root in SEARCH:
            for p in sorted(glob.glob(os.path.join(root, 'props', '*.bin'))):
                i = os.path.basename(p)[:-4]
                if i not in _cat: _cat[i] = dict(_read_info(p), id=i, file=f'props/{i}.bin')
        _cat['__all'] = True
    return {k: v for k, v in _cat.items() if k != '__all'}


def _ensure(id):
    if os.path.exists(path_of(id)): return
    if not fetch([id]) and id in registry(): build(id)
    if not os.path.exists(path_of(id)): raise KeyError(f'unknown prop {id}')


def info(id):
    if id not in _cat:
        _ensure(id); _cat[id] = dict(_read_info(path_of(id)), id=id, file=f'props/{id}.bin')
    return _cat[id]


def load(id, textures=True):
    k = (id, textures)
    if id in _mem: return _mem[id]
    if k not in _mem: _ensure(id); _mem[k] = asset.Model.load(path_of(id), textures)
    return _mem[k]


def find(role=None, theme=None, era=None, tag=None, q=None):
    out = []
    for i, e in sorted(catalog().items()):
        if role and e.get('role') != role: continue
        if theme and theme not in e.get('themes', [e.get('theme')]): continue
        if era and era not in e.get('era', []) and 'any' not in e.get('era', []): continue
        if tag and tag not in e.get('tags', []) and tag != e.get('role'): continue
        if q and not fnmatch.fnmatch(i, q): continue
        out.append(i)
    return out


def files_of(id, root=LIB):
    import zlib, struct
    meta, _ = kitpack.load(os.path.join(root, 'props', f'{id}.bin'))
    fs = [f'props/{id}.bin']
    for g in meta.get('groups', []):
        for k in asset.TEXKEYS:
            f = g.get('params', {}).get(k)
            if f and f'props/{f}' not in fs: fs.append(f'props/{f}')
    return fs


def write_catalog(root=LIB, ids=None):
    items = {}
    for p in sorted(glob.glob(os.path.join(root, 'props', '*.bin'))):
        i = os.path.basename(p)[:-4]
        if ids is None or i in ids: items[i] = dict(_read_info(p), id=i, file=f'props/{i}.bin')
    kitpack.Pack(kind='props', v=1, items=items).save(os.path.join(root, 'catalog.bin'))
    return items


# ------------------------------------------------------------------ shared library
def fetch(ids=None, themes=None):
    c = os.path.join(STORE, 'catalog.json')
    if not os.path.exists(c): return []
    items = json.load(open(c))['items']
    want = [i for i in items if (ids is None and themes is None) or (ids and i in ids) or (themes and items[i]['theme'] in themes)]
    for a in sorted({items[i]['archive'] for i in want if not os.path.exists(path_of(i))}):
        with tarfile.open(os.path.join(STORE, a)) as t: t.extractall(LIB, filter='data')
    return want


def credits_md(items):
    L = ['# Credits: props', '', 'Scanned and modelled props from the sources below were simplified, re-textured and repacked by `tests/book-kit/py/build`.',
         'Props marked "Authored for book-kit" are original work released as CC0 1.0; their textures derive from CC0 scans listed in runtime/build/CREDITS.md.', '',
         '| Prop | Source | Author | Licence |', '| --- | --- | --- | --- |']
    for i, e in sorted(items.items()):
        s = f'[{e.get("source")}]({e["url"]})' if e.get('url') else e.get('source', '')
        L.append(f'| {i} | {s} | {e.get("author", "")} | {e.get("licence", "")} |')
    return '\n'.join(L) + '\n'


def publish(ids=None):
    os.makedirs(STORE, exist_ok=True)
    cpath = os.path.join(STORE, 'catalog.json')
    old = json.load(open(cpath))['items'] if os.path.exists(cpath) else {}
    _cat.clear(); items = {i: e for i, e in catalog().items() if (ids is None and i in registry()) or (ids and i in ids)}
    themes = sorted({e['theme'] for e in items.values()})
    for t in themes:
        keep = [i for i, e in old.items() if e['theme'] == t and i not in items]
        if keep: fetch(keep); items.update({i: old[i] for i in keep})
        group = sorted(i for i, e in items.items() if e['theme'] == t)
        chunks, cur, size = [], [], 0
        for i in group:
            b = items[i].get('bytes', 0)
            if cur and size + b > 75e6: chunks.append(cur); cur, size = [], 0
            cur.append(i); size += b
        chunks.append(cur)
        for n, ch in enumerate(chunks):
            name = f'{t}.tar' if n == 0 else f'{t}-{n + 1}.tar'; tmp = os.path.join(WORK, name)
            with tarfile.open(tmp, 'w') as tar:
                for i in ch:
                    items[i]['archive'] = name
                    for f in files_of(i): tar.add(os.path.join(LIB, f), arcname=f)
            shutil.copyfile(tmp, os.path.join(STORE, name + '.tmp')); os.replace(os.path.join(STORE, name + '.tmp'), os.path.join(STORE, name))
    allitems = {**{i: e for i, e in old.items() if e['theme'] not in themes}, **items}
    json.dump(dict(v=1, themes=THEMES, items=allitems), open(cpath + '.tmp', 'w'), separators=(',', ':')); os.replace(cpath + '.tmp', cpath)
    open(os.path.join(STORE, 'CREDITS.md'), 'w').write(credits_md(allitems))
    return len(allitems)


def ship(ids, dest, tex=None, budget_mb=None):
    """Copy props into a game's assets/kit/build, shrinking textures to fit."""
    from PIL import Image
    import io
    os.makedirs(os.path.join(dest, 'props'), exist_ok=True)
    files = {i: files_of(i) for i in ids}
    size = {}
    for i, fs in files.items():
        for f in fs[1:]:
            im = Image.open(os.path.join(LIB, f)); size[f] = min(max(im.size), tex or 4096)
    def enc(f):
        src = os.path.join(LIB, f); im = Image.open(src)
        if max(im.size) <= size[f]: return open(src, 'rb').read()
        k = size[f] / max(im.size); b = io.BytesIO(); im.resize((max(4, int(im.width * k)), max(4, int(im.height * k))), Image.LANCZOS).save(b, 'WEBP', quality=82, method=4); return b.getvalue()
    data = {f: enc(f) for f in size}
    fixed = sum(os.path.getsize(os.path.join(LIB, fs[0])) for fs in files.values())
    while budget_mb and fixed + sum(map(len, data.values())) > budget_mb * 1e6:
        f = max(data, key=lambda f: len(data[f]))
        if size[f] <= 128: break
        size[f] //= 2; data[f] = enc(f)
    for fs in files.values(): shutil.copyfile(os.path.join(LIB, fs[0]), os.path.join(dest, fs[0]))
    for f, b in data.items(): open(os.path.join(dest, f), 'wb').write(b)
    items = write_catalog(dest)
    open(os.path.join(dest, 'CREDITS.md'), 'w').write(credits_md(items))
    return fixed + sum(map(len, data.values()))


def _one(a):
    id, force = a; t = time.time()
    try:
        did = build(id, force); e = _read_info(path_of(id))
        return f'{"built" if did else "kept "} {id:28s} {str(e["tris"]):22s} {e["tex"]:5d}px {e["bytes"] / 1e3:6.0f}K  {"x".join(f"{v:.2f}" for v in e["size"])}  {time.time() - t:.1f}s'
    except Exception:
        return f'FAIL {id}\n{traceback.format_exc()}'


def main(argv=None):
    ap = argparse.ArgumentParser(prog='build.props'); ap.add_argument('cmd'); ap.add_argument('ids', nargs='*'); ap.add_argument('-j', type=int, default=3)
    ap.add_argument('--force', action='store_true'); ap.add_argument('--to'); ap.add_argument('--tex', type=int); ap.add_argument('--budget-mb', type=float)
    a = ap.parse_args(argv)
    if a.cmd == 'build':
        R = registry(); ids = [i for i in R if not a.ids or any(fnmatch.fnmatch(i, p) or R[i]['meta']['theme'] == p or R[i]['lib'] == p for p in a.ids)]
        from concurrent.futures import ThreadPoolExecutor
        from . import sources
        def dl(i):
            s = R[i].get('src', '')
            if s.startswith(('polyhaven:', 'ph:')):
                try: sources.ph_model(s.split(':', 1)[1], '2k' if R[i]['res'] > 1024 else '1k')
                except Exception as e: print('download failed', i, e)
        with ThreadPoolExecutor(8) as ex: list(ex.map(dl, ids))
        os.environ['OMP_NUM_THREADS'] = str(max(1, 4 // a.j))
        if a.j > 1 and len(ids) > 1:
            import multiprocessing as mp
            with mp.get_context('spawn').Pool(a.j) as p:
                for r in p.imap_unordered(_one, [(i, a.force) for i in ids]): print(r, flush=True)
        else:
            for i in ids: print(_one((i, a.force)), flush=True)
        write_catalog()
    elif a.cmd == 'list':
        for i, e in sorted(catalog().items()):
            if not a.ids or any(p in (e['theme'], e['role']) or fnmatch.fnmatch(i, p) for p in a.ids): print(f'{i:28s} {e["theme"]:11s} {e["role"]:13s} {e["size"]} {e["tris"][0]} tris {e["bytes"] // 1000}K')
    elif a.cmd == 'publish': print(publish(a.ids or None), 'props published')
    elif a.cmd == 'ship': print(f'{ship(a.ids, a.to, a.tex, a.budget_mb) / 1e6:.2f} MB in {a.to}')
    elif a.cmd == 'catalog': write_catalog()


if __name__ == '__main__':
    from build import props as _p   # one module instance, shared with the lib files
    _p.main()
