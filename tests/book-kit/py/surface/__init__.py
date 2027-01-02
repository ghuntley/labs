"""Offline access to the kit's surface library.

    import surface                      # PYTHONPATH=tests/book-kit/py
    s = surface.get('brick_red')        # dict with attribute access
    s.sizeM, s.avg, s.rough, s.metal, s.depthM, s.files['a']
    m = surface.maps('brick_red', 256)  # float arrays: albedo (linear), normal, rough, metal, ao, height, ...
"""
import difflib, fnmatch, json, os, re, shutil, sys, tarfile

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.abspath(os.path.join(HERE, '../..'))
HOME = os.environ.get('KIT_HOME', '/tmp/kit')
LIB = os.environ.get('SURFACE_LIB', os.path.join(HOME, 'lib/surface'))
STORE = os.environ.get('SURFACE_STORE', '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/surface')
if os.path.dirname(HERE) not in sys.path:
    sys.path.append(os.path.dirname(HERE))

_cat = None


class Surface(dict):
    __getattr__ = dict.get


def catalog():
    global _cat
    if _cat is None:
        with open(os.path.join(HERE, 'catalog.json')) as f:
            _cat = json.load(f)
        # the shared library may hold surfaces published after this checkout
        pub = os.path.join(STORE, 'catalog.json')
        if os.path.exists(pub):
            with open(pub) as f:
                P = json.load(f)
            for k, s in P['items'].items():
                o = _cat['items'].get(k)
                if o is None or (s.get('ready') and (not o.get('ready') or P.get('rev', 0) > _cat.get('rev', 0))):
                    _cat['items'][k] = s
    return _cat['items']


def ids(tag=None, ready=None):
    """Ids carrying tag (a tag, group, kind or glob). ready=True keeps only built ones."""
    out = []
    for k, s in catalog().items():
        if ready is not None and bool(s.get('ready')) != ready:
            continue
        if tag is None or tag in s['tags'] or fnmatch.fnmatch(k, tag):
            out.append(k)
    return out


def has(id):
    return id in catalog()


_alias = None


def _aliases():
    global _alias
    if _alias is None:
        t = open(os.path.join(KIT, 'runtime/surface/aliases.js')).read()
        _alias = json.loads(t[t.index('{'):t.rindex('}') + 1])
    return _alias


def _words(s):
    s = re.sub(r'([a-z])([A-Z])', r'\1 \2', str(s)).lower()
    return [w for w in re.split(r'[^a-z]+', s) if len(w) > 1]


def find(query, ready=False):
    """Best id for a free-text material name or a list of tags. Mirrors runtime/surface/find.js."""
    C = catalog()
    pool = [k for k, s in C.items() if s.get('ready') or not ready]
    if isinstance(query, str):
        if query in pool:
            return query
        A = _aliases()
        q = query.lower()
        if A['exact'].get(q) in pool:
            return A['exact'][q]
        words = _words(query)
    else:
        A, words = _aliases(), [w.lower() for w in query]
    words = [A['words'].get(w, w) for w in words]
    words = [w for x in words for w in x.split()]
    best, score = None, 0.0
    for k in pool:
        s, parts = C[k], k.split('_')
        sc = 0.0
        for i, w in enumerate(words):
            wt = 1.0 + 0.1 * i
            if w == parts[0]:
                sc += 3 * wt
            elif w in parts:
                sc += 2 * wt
            elif w == s['kind'] or w == s['group']:
                sc += 2.5 * wt
            elif w in s['tags']:
                sc += 1.2 * wt
        if sc > 0:
            sc += (0.3 if s.get('ready') else 0) + (0.2 if k in A['prefer'] else 0) - 0.01 * len(k)
        if sc > score:
            best, score = k, sc
    if best is None and isinstance(query, str):
        m = difflib.get_close_matches(query.lower(), pool, 1, 0.6)
        best = m[0] if m else None
    return best


def standin(id):
    """The built id that stands in for id: itself when built, else the nearest built surface."""
    C = catalog()
    if id in C and C[id].get('ready'):
        return id
    if id in C:
        s = C[id]
        def near(k):
            o = C[k]
            return (len(set(o['tags']) & set(s['tags'])) + 4 * (o['kind'] == s['kind']) + 3 * (o['group'] == s['group'])
                    + 2 * (k.split('_')[0] == id.split('_')[0]) + (o['impact'] == s['impact']))
        return max(ids(ready=True), key=near)
    return find(id, ready=True) or 'concrete_wall'


def _unpack(archive):
    p = os.path.join(STORE, archive)
    if not os.path.exists(p):
        return False
    os.makedirs(LIB, exist_ok=True)
    with tarfile.open(p) as t:
        t.extractall(LIB, filter='data')
    return True


def fetch(want=None, hero=False):
    """Unpacks library archives holding these ids (all when None) into LIB."""
    C = catalog()
    want = [standin(i) for i in want] if want is not None else ids(ready=True)
    need = set()
    if not os.path.isdir(os.path.join(LIB, 'shared')):
        need.add('shared.tar')
    for i in want:
        # textures unpacked before the surface was rebuilt would not match its catalogue entry
        was = os.path.join(LIB, i, 'info.json')
        if os.path.exists(was) and os.path.exists(os.path.join(STORE, C[i]['archive'])):
            o = json.load(open(was))
            if (o.get('bytes'), o.get('bytes2k')) != (C[i].get('bytes'), C[i].get('bytes2k')):
                shutil.rmtree(os.path.join(LIB, i))
        if not os.path.exists(os.path.join(LIB, i, f'{i}_a.webp')):
            need.add(C[i]['archive'])
        if hero and not os.path.exists(os.path.join(LIB, i, f'{i}_a_2k.webp')):
            need.add(C[i]['archive2k'])
    for a in sorted(need):
        _unpack(a)
    return want


def info(id):
    """Catalogue entry without touching files. Unknown ids resolve to the nearest."""
    C = catalog()
    k = id if id in C else (find(id) or 'concrete_wall')
    return Surface(C[k])


def get(id, res=1024):
    """Entry plus local texture files. res > 1024 asks for the 2K set.
    files: {'a','n','h'[,'e']} -> path. When id is not built, the stand-in's files come back and `standIn` names it."""
    k = standin(id)
    hero = res > 1024
    fetch([k], hero)
    s = Surface(catalog()[k])
    suf = '_2k' if hero and os.path.exists(os.path.join(LIB, k, f'{k}_a_2k.webp')) else ''
    s['files'] = {m: os.path.join(LIB, k, f'{k}_{m}{suf}.webp') for m in s['maps']}
    s['res'] = 2048 if suf else 1024
    if k != id:
        s['standIn'] = k
        s['asked'] = id
    return s


def resolve(id, res=512, params=None):
    """For bakers and previews: the entry plus paths to conventional images.
    albedo (sRGB, +alpha when cut out), normal (standard OpenGL RGB), orm (glTF: occlusion, roughness, metalness),
    height (grey), emissive (when present). `avg` includes params['tint'] when given."""
    import numpy as np
    from PIL import Image
    from .texlib import u8, to_srgb
    s = get(id, res)
    d = os.path.join(HOME, 'work/surface/std', f'{s["id"]}_{res}')
    names = dict(albedo='albedo.png', normal='normal.png', orm='orm.png', height='height.png')
    if 'e' in s.files:
        names['emissive'] = 'emissive.png'
    stamp = os.path.join(d, 'albedo.png')
    if not os.path.exists(stamp) or os.path.getmtime(stamp) < os.path.getmtime(s.files['a']):
        os.makedirs(d, exist_ok=True)
        m = maps(id, res)
        a = to_srgb(m['albedo'])
        if 'alpha' in m:
            a = np.dstack([a, m['alpha']])
        out = dict(normal=m['normal'] * 0.5 + 0.5, orm=np.dstack([m['ao'], m['rough'], m['metal']]), height=m['height'], albedo=a)
        if 'emissive' in m:
            out['emissive'] = to_srgb(m['emissive'])
        for k in sorted(out, key=lambda k: k == 'albedo'):
            Image.fromarray(u8(out[k])).save(os.path.join(d, names[k]), compress_level=1)
    s.update({k: os.path.join(d, f) for k, f in names.items()})
    if params:
        s['avg'] = avg(s['id'], params.get('tint'), params.get('recolor'))
        s['sizeM'] = s['sizeM'] * params.get('scale', 1)
        s['rough'] = params.get('rough', s['rough'])
    return s


def _lin(c):
    if isinstance(c, str):
        from .texlib import to_lin, hexc
        return [float(v) for v in to_lin(hexc(c))]
    return [c] * 3 if is_scalar(c) else list(c)


def is_scalar(c):
    return isinstance(c, (int, float))


def avg(id, tint=None, recolor=None):
    """Mean linear albedo, optionally multiplied by a tint."""
    a = _lin(recolor) if recolor is not None else info(id)['avg']
    return [min(1.0, x * t) for x, t in zip(a, _lin(tint))] if tint is not None else list(a)


def maps(id, res=512):
    """Decoded float32 maps, row 0 at the top (v = 0):
    albedo (linear HxWx3), normal (HxWx3, OpenGL), rough, metal, ao, height, cavity, and alpha / emissive when present."""
    import numpy as np
    from PIL import Image
    from .texlib import to_lin, resize, unit
    s = get(id, res)
    rd = lambda k: resize(np.asarray(Image.open(s.files[k])).astype(np.float32) / 255, res)
    a, n, h = rd('a'), rd('n'), rd('h')
    xy = n[..., :2] * 2 - 1
    z = np.sqrt(np.maximum(1 - (xy ** 2).sum(-1), 0.02))
    out = dict(albedo=to_lin(a[..., :3]), normal=unit(np.dstack([xy, z])), rough=n[..., 2], height=h[..., 0], ao=h[..., 1])
    if s['aux'] == 'metal':
        out['metal'], out['cavity'] = h[..., 2], 1 - h[..., 1]
    else:
        out['metal'], out['cavity'] = np.full_like(h[..., 0], s['metal']), h[..., 2]
    if a.shape[-1] == 4:
        out['alpha'] = a[..., 3]
    if 'e' in s.files:
        out['emissive'] = to_lin(rd('e')[..., :3])
    return out


def ship(want, dest, res=1024, hero=(), budget_mb=None):
    """Copies surfaces into a game's asset folder (games/<slug>/assets/kit/surface) and writes manifest.bin and CREDITS.md.
    res: default size; hero: ids shipped at 2K; budget_mb halves the largest until the set fits."""
    import kitpack
    from PIL import Image
    from .make import entry
    C = catalog()
    alias = {i: standin(i) for i in want}
    keep = list(dict.fromkeys(alias.values()))
    hero = {standin(i) for i in hero}
    fetch(keep, bool(hero))
    size = {i: 2048 if i in hero else res for i in keep}
    est = lambda i: C[i]['bytes2k'] if size[i] > 1024 else C[i]['bytes'] * (size[i] / 1024) ** 1.8
    if budget_mb:
        while sum(map(est, keep)) > budget_mb * 1e6:
            i = max(keep, key=est)
            if size[i] <= 256:
                break
            size[i] //= 2
    os.makedirs(os.path.join(dest, 'shared'), exist_ok=True)
    total = 0
    for i in keep:
        os.makedirs(os.path.join(dest, i), exist_ok=True)
        for m in C[i]['maps']:
            src = os.path.join(LIB, i, f'{i}_{m}{"_2k" if size[i] > 1024 else ""}.webp')
            dst = os.path.join(dest, i, f'{i}_{m}.webp')
            if size[i] >= 1024:
                shutil.copyfile(src, dst)
            else:
                im = Image.open(src)
                k = min(im.width, size[i])
                im.resize((k, k), Image.LANCZOS).save(dst, 'WEBP', quality=85, method=5)
            total += os.path.getsize(dst)
    shared = []
    sd = os.path.join(LIB, 'shared')
    for f in sorted(os.listdir(sd)) if os.path.isdir(sd) else []:
        shutil.copyfile(os.path.join(sd, f), os.path.join(dest, 'shared', f))
        shared.append(f[:-5])
        total += os.path.getsize(os.path.join(sd, f))
    p = kitpack.Pack(kind='surfaces', v=1, items={i: entry(C[i], size[i]) for i in keep}, shared=shared,
                     alias={a: b for a, b in alias.items() if a != b})
    total += p.save(os.path.join(dest, 'manifest.bin'))
    lines = ['# Surface credits', '']
    for i in keep:
        for c in [C[i]['credit']] + C[i].get('uses', []):
            lines.append(f'- {i}: {c["source"]}, {c["author"]}, {c["licence"]} {c["url"]}'.rstrip())
    open(os.path.join(dest, 'CREDITS.md'), 'w').write('\n'.join(lines) + '\n')
    return total


def prepare(mesh, depth=None, **opts):
    """Adds relief data for silhouette parallax and edge wear to a kitgeo.Mesh or a dict of CONTRACT arrays. See relief.py."""
    from .relief import prepare as p
    return p(mesh, depth, **opts)
