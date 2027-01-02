# The shared library of placeable pieces: scanned props and modelled fittings.
# A piece stands on y=0, centred in x and z, front toward +z.
import os, io, re, json, pickle, math, glob
import numpy as np
from common import *
import surf, baker, gltf, fetch
from geo import Geo, Mesh, Mat, Part, norm, weld, Ry, T as Tr, Sc, xf, glow, glass, paint
from mesh import Geo2, flatten, concat, clean, lod, lod_mesh, light_points

KIT = f'{WORK}/kit'; os.makedirs(KIT, exist_ok=True)
REG = {}

class Piece:
    def __init__(s, name, g, **meta):
        s.name, s.g, s.meta = name, g, meta
        s.lo, s.hi = g.bounds(); s.lights = []; s.marks = {}; s.lods = []
    @property
    def size(s): return s.hi - s.lo

def piece(name=None, **meta):
    """Register a modelled piece: f(g: Geo) builds it. g.lights and g.marks carry over."""
    def w(f): REG[name or f.__name__] = ('fn', f, meta); return f
    return w
def scan(name, src, tris=3000, res=512, **meta): REG[name] = ('scan', src, dict(meta, tris=tris, res=res))

def _img(p, mode, size):
    from PIL import Image
    im = Image.open(io.BytesIO(p) if isinstance(p, bytes) else p).convert(mode)
    if im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255

def _alpha_for(src, cpath):
    """Poly Haven keeps opacity in a separate map."""
    if not isinstance(cpath, str): return None
    f = fetch.ph_files(src); base = os.path.basename(cpath)
    stem = re.sub(r'_(diff|diffuse|col|basecolor)[^/]*$', '', base, flags=re.I)
    cands = [k for k in f if re.search(r'alpha|opacity|mask', k, re.I)]
    if not cands: return None
    pre = stem[len(src):].strip('_') if stem.startswith(src) else ''
    pick = [k for k in cands if pre and pre.lower() in k.lower()] or [k for k in cands if k.lower() in ('alpha', 'opacity', 'mask')] or cands
    e = f[pick[0]].get('1k') or next(iter(f[pick[0]].values())); fmt = 'png' if 'png' in e else 'jpg'
    return fetch.save(e[fmt]['url'], f'{SRC}/ph2/models/{src}/textures/{pick[0]}.{fmt}')

def load_scan(name, src, tris=3000, res=512, only=None, drop=None, ry=0, scale=1.0, origin='base', emit=None, noglass=False, tint=None, rough=None, metal=None, leaf=False, path=None, **_):
    path = path or fetch.ph_model(src)
    parts, mats = gltf.read(path)
    if only: parts = [p for p in parts if re.search(only, p['name']) or re.search(only, p['top'] or '')]
    if drop: parts = [p for p in parts if not re.search(drop, p['name'])]
    if not parts: raise ValueError(f'{name}: nothing selected')
    total = sum(len(p['I']) for p in parts)
    byM = {}
    for p in parts: byM.setdefault(p['mat'], []).append(p)
    gs = []
    for mi, ps in byM.items():
        m = mats[mi]; mn = m['name'].lower()
        off = np.cumsum([0] + [len(p['P']) for p in ps[:-1]])
        P = np.concatenate([p['P'] for p in ps]); N = np.concatenate([p['N'] for p in ps]); UV = np.concatenate([p['UV'] for p in ps]); I = np.concatenate([p['I'] + o for p, o in zip(ps, off)])
        isglass = m['glass'] or 'glass' in mn
        if isglass and noglass: continue
        mat = None
        if emit and re.search(emit[0], mn): mat = glow(emit[1], emit[2])
        elif isglass: mat = glass('#8090a0', 0.2)
        elif not m['c']:
            c = tuple(lin2srgb(m['col'][:3])); mat = glow(tuple(lin2srgb(m['em'])), 3) if max(m['em']) > 0 else Mat('plain', c, m['rough'], m['metal'])
        else:
            iname = safe_name = surf.safe(f"s_{m['name'] or src}_{res}")
            if not surf.has_image(iname):
                c4 = _img(m['c'], 'RGBA', res); c = c4[..., :3] * lin2srgb(m['col'][:3])
                n = _img(m['n'], 'RGB', res)[..., :2] * 2 - 1 if m['n'] else np.zeros((res, res, 2), np.float32)
                if m['arm']:
                    a = _img(m['arm'], 'RGB', res); r = a[..., 1] * m['rough']; mt = a[..., 2] * m['metal']
                    if m['ao'] or True: c = c * (0.45 + 0.55 * a[..., :1]) if m['ao'] == m['arm'] or (isinstance(m['arm'], str) and '_arm' in m['arm']) else c
                else: r, mt = m['rough'], m['metal']
                o = None
                if m['mode'] != 'OPAQUE':
                    o = c4[..., 3]
                    if o.min() > 0.99 and not path.endswith('.glb'):
                        ap = _alpha_for(src, m['c']); o = _img(ap, 'L', res) if ap else None
                    if o is not None and o.min() > 0.9: o = None
                surf.image(iname, c, n, np.clip(r, 0.05, 1), mt, o, src='ph:' + src)
            tiled = UV.min() < -0.02 or UV.max() > 1.02
            if tiled:
                # shifted by whole tiles is fine; real tiling needs its own repeating layer
                sh = np.floor(UV.min(0) + 0.02)
                if (UV - sh).max() <= 1.02: UV = UV - sh; tiled = False
            if tiled:
                tname = iname + '_t'
                if not surf.has_image(tname):
                    M = surf.maps(iname); surf.image(tname, M['c'], M['n'], M['r'], M['m'], M.get('o'), tile=True, src='ph:' + src)
                iname = tname
            else: UV = np.clip(UV, 0.002, 0.998)
            mat = surf.pic(iname, tint or '#ffffff', r=rough, m=metal, mode='leaf' if leaf and surf.info(iname)['cut'] else None)
        g = flatten([Part(Mesh(P, N, UV, I), mat)])
        tgt = max(12, int(tris * len(I) / total))
        if len(I) > tgt * 1.1:
            J = lod(g, tgt, 0.02)
            if len(J) > tgt * 1.3: J = lod(g, tgt, 0.1, True)
            g = g.take(J) if len(J) <= tgt * 1.8 else lod_mesh(g, tgt, 0.1)
        gs.append(g)
    g = clean(concat(gs))
    M = Ry(math.radians(ry)) @ Sc(scale); g = g.xf(M)
    lo, hi = g.bounds()
    if origin == 'base': g.P = g.P - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2], np.float32)
    elif origin == 'top': g.P = g.P - np.array([(lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2], np.float32)
    elif origin == 'wall': g.P = g.P - np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]], np.float32)
    elif origin == 'wallbase': g.P = g.P - np.array([(lo[0] + hi[0]) / 2, lo[1], lo[2]], np.float32)
    return g


def finish(pc, cell=None, aor=None, ground=True):
    """Bake self-occlusion, choose light points and build LODs."""
    g = pc.g; size = float(np.linalg.norm(pc.size)); ext = float(max(pc.size))
    aor = aor or pc.meta.get('aor') or float(np.clip(ext * 0.5, 0.15, 3))
    cast = np.array([s['cast'] for s in g.surfs])[g.tri_s()]
    I = g.I[cast] if cast.any() else g.I
    P = g.P
    if ground and pc.meta.get('ground', True) and abs(pc.lo[1]) < 0.05:
        e = ext * 2; q = np.array([[-e, -0.002, -e], [-e, -0.002, e], [e, -0.002, e], [e, -0.002, -e]], np.float32)
        I = np.vstack([I, np.array([[0, 1, 2], [0, 2, 3]]) + len(P)]); P = np.vstack([P, q])
    B = baker.Baker(P, np.zeros_like(P), np.zeros((len(P), 2)), I, np.zeros(len(I)), [baker.bmat(flags=baker.M_TWO)])
    eps = max(0.002, ext * 0.002)
    ao = B.ao(g.P + g.N * eps, g.N, 48, aor)[:, 0]
    g.x['ao'] = ao.astype(np.float32)
    cell = cell or pc.meta.get('cell') or float(np.clip(ext / 6, 0.08, 1.5))
    sp, sn, asg, w = light_points(g, cell, pc.meta.get('maxpts', int(np.clip(60 + ext * 60, 80, 400))))
    sao = np.zeros(len(sp)); cnt = np.zeros(len(sp)); np.add.at(sao, asg[:, 0], ao); np.add.at(cnt, asg[:, 0], 1); sao /= np.maximum(cnt, 1)
    pc.sp, pc.sn, pc.sao = sp.astype(np.float32), sn.astype(np.float32), sao.astype(np.float32)
    g.x['la'] = asg; g.x['lw'] = w.astype(np.float32)
    # LODs share vertices where possible
    n = len(g.I); pc.lods = [g.I]
    for frac, err in pc.meta.get('lods') or ((0.4, 0.03), (0.12, 0.1)):
        if pc.meta.get('nolod'):
            # foliage: thin out whole cards instead of collapsing them
            leaf = np.array([q['mode'] == 'leaf' for q in g.surfs])[g.tri_s()]
            keep = ~leaf | ((np.arange(n) // 2) % (2 if frac > 0.3 else 3) == 0); pc.lods.append(g.I[keep]); continue
        if n < 300: pc.lods.append(pc.lods[-1]); continue
        J = lod(g, max(60, int(n * frac)), err, True)
        pc.lods.append(J if len(J) > 8 else pc.lods[-1])
    return pc


_loaded = False
def registry():
    global _loaded
    if not _loaded:
        _loaded = True
        import importlib
        for f in sorted(glob.glob(os.path.join(HERE, 'lib_*.py'))) + sorted(glob.glob(os.path.join(HERE, '*', 'lib_*.py'))):
            d = os.path.dirname(f)
            if d not in sys.path: sys.path.append(d)
            importlib.import_module(os.path.basename(f)[:-3])
    return REG

def _stamp(name):
    kind, f, meta = registry()[name]
    if kind == 'fn':
        import inspect
        mod = sys.modules[f.__module__]
        # the piece's own source plus the shared helpers of its module
        src = (inspect.getsource(f) + repr(getattr(f, 'args', '')) + _shared(f.__module__)).encode()
        deps = b''.join(open(os.path.join(HERE, d), 'rb').read() for d in ('geo.py', 'mesh.py', *getattr(mod, 'DEPS', ())) if os.path.exists(os.path.join(HERE, d)))
    else: src, deps = str(f).encode(), b'scan5'
    return hashlib.md5(src + deps + json.dumps(meta, sort_keys=True, default=str).encode()).hexdigest()[:10]

_sh = {}
def _shared(mod):
    if mod not in _sh:
        import ast
        text = open(sys.modules[mod].__file__).read(); tree = ast.parse(text); lines = text.splitlines(); out = []
        for n in tree.body:
            if isinstance(n, ast.FunctionDef) and any('piece' in ast.unparse(d) for d in n.decorator_list): continue
            out.append('\n'.join(lines[n.lineno - 1:n.end_lineno]))
        _sh[mod] = '\n'.join(out)
    return _sh[mod]

def family(name, f, *args, **meta):
    """Register one variant of a parametric builder f(g, *args)."""
    def w(g): return f(g, *args)
    w.__wrapped__ = f; w.__module__ = f.__module__; w.args = (f.__name__, args)
    REG[name] = ('fn', w, meta)

_mem = {}
def get(name):
    if name in _mem: return _mem[name]
    R = registry()
    if name not in R:
        # any Poly Haven model can be placed by its id
        if name in fetch.ph_info('models'): scan(name, name, 4000, 512)
        else: raise KeyError(f'unknown piece {name}')
    kind, f, meta = R[name]; st = _stamp(name); fn = f'{KIT}/{name}.{st}.pkl'
    if os.path.exists(fn): pc = pickle.load(open(fn, 'rb'))
    else:
        for old in glob.glob(f'{KIT}/{name}.*.pkl'): os.remove(old)
        if kind == 'scan': pc = Piece(name, load_scan(name, f, **meta), src='ph:' + f, **{k: v for k, v in meta.items() if k in ('cell', 'maxpts', 'ground', 'lit', 'tags')})
        else:
            g = Geo(name); g.lights = []; r = f(g)
            geo = r if isinstance(r, Geo2) else clean(flatten(g.parts))
            pc = Piece(name, geo, **meta); pc.lights = g.lights; pc.marks = g.marks
        finish(pc); pc.stamp = st
        pickle.dump(pc, open(fn + '.tmp', 'wb')); os.replace(fn + '.tmp', fn)
    _mem[name] = pc; return pc
