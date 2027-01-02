"""Authoring for baked props. Extends the modelling kit of ../kit.py with richer finishes, decals, scanned models,
geometry that exists only to be baked, and hooks into Blender. Runs in plain Python.

  py forge.py [names...]      writes $PROPS_SRC/v2/src/<name.variant>.pkl"""
import os, sys, re, json, math, pickle, contextlib, zlib, importlib, glob, time, traceback, copy
import numpy as np
V2 = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [V2, os.path.dirname(V2)]
sys.dont_write_bytecode = True
import kit
from kit import *
from surfaces import SURF, NAMES, INDEX, DEFAULT

SRC = os.environ.get('PROPS_SRC', '/tmp/dcprops')
GAME = os.path.normpath(os.path.join(V2, '../../../../games/dark-city'))
WORK = f'{SRC}/v2'; os.makedirs(f'{WORK}/src', exist_ok=True)
vocab = open(f'{GAME}/js/core/vocab.js').read()
SIZES = {k: tuple(map(float, v.split(','))) for k, v in re.findall(r'(\w+): \[([\d., ]+)\]', vocab.split('export const PROPS')[1].split('};')[0])}
WALL = {'frame', 'wallMirror', 'clockWall', 'sconce', 'window', 'windowBlinds'}
HANG = {'bulb', 'chandelier', 'ceilingLamp'}
import models  # noqa: the first generation, for its metadata and as a starting point
OLD = dict(kit.LIB)

KEEP = {'glass': 'g', 'frost': 'f', 'water': 'w', 'mirror': 'm'}
PIC = {'print': dict(cls='paper', under='paper', show=.4, bump=.5), 'gloss': dict(cls='gloss', bump=.4, scr=.2), 'inlay': dict(cls='plain', bump=1., grime=.8),
       'weave': dict(cls='wool', under='carpet', show=.8, bump=1.), 'relief': dict(cls='plain', bump=1.5, grime=1.), 'lit': dict(cls='lit', grime=0, dust=0),
       'litsoft': dict(cls='litsoft', grime=0, dust=0), 'litlume': dict(cls='lume', grime=0, dust=0), 'cutout': dict(cls='cut', grime=0, dust=0)}
_AT = sorted(ATLAS.items())


def which_tile(uv):
    c = uv.mean(0)
    for k, (u0, v0, u1, v1) in _AT:
        if u0 - 2e-3 <= c[0] <= u1 + 2e-3 and v0 - 2e-3 <= c[1] <= v1 + 2e-3: return k, (u0, v0, u1, v1)
    return None, None


class Pc:
    """A piece of source geometry."""
    def __init__(s, **k): s.only = None; s.C = None; s.bg = 0; s.cg = 0.; s.__dict__.update(k)


def hexof(c): return '#%02x%02x%02x' % tuple(int(round(float(v) * 255)) for v in np.clip(c, 0, 1))


class F(M):
    """A model under construction for baking."""
    def __init__(s, name='', v='plain', size=(1, 1, 1), lod=2., seed=0):
        s.src = []; s.mats = []; s._mk = {}; s.decals = []; s.o = {}; s.cur_m = None; s.only = None; s.remap = {}; s.keep = []; s.detail = lod; s.pid = 0
        s.bounds = None; s.legacy = False; s.bg = 0; s.cg = 0.; s.nbg = 0; s.credit = set()
        super().__init__(name, v, size, 1., seed)
        s.sub = 0; s.bev = min(.004, max(.0005, s.dim * .003))

    def n(s, k, least=3):
        return int(round(k * s.detail)) if k > 6 else k

    # ---- finishes
    def mat_(s, **d):
        k = json.dumps(d, sort_keys=True, default=str)
        if k not in s._mk: s._mk[k] = len(s.mats); s.mats.append(d)
        return s._mk[k]

    def m(s, spec, c=None, k=1., **kw):
        """Names a finish: 'wood#6a4428', '*cloth#553322' (recolourable), or a dict. Extra keywords adjust the recipe."""
        if isinstance(spec, (int, np.integer)):
            s.cur_m = int(spec); s._as('matte', '#808080', s.mats[spec].get('tint', False)); return s
        if isinstance(spec, dict):
            d = dict(spec); d.update(kw); s.cur_m = s.mat_(**d); s._as('matte', '#808080', d.get('tint', False)); return s
        if isinstance(spec, tuple): spec, c = spec
        if spec in s.remap: spec = s.remap[spec]; c = None
        elif spec.lstrip('*') in s.remap: spec = ('*' if spec[0] == '*' else '') + s.remap[spec.lstrip('*')]; c = None
        if isinstance(spec, dict): return s.m(spec, **kw)
        tint = spec.startswith('*'); name, _, hx = spec.lstrip('*').partition('#')
        if name in s.remap and not isinstance(s.remap[name], str):
            d = dict(s.remap[name]); d.setdefault('tint', tint)
            if 'c' not in d and d['kind'] not in ('scan', 'pic'): d['c'] = hexof(rgb(c if c is not None else '#' + hx if hx else DEFAULT.get(name, '#808080')) * k)
            return s.m(d, **kw)
        if name in s.remap: name = s.remap[name]
        col = np.clip(rgb(c if c is not None else '#' + hx if hx else DEFAULT.get(name, '#808080')) * k, 0, 1)
        s._as(name, col, tint)
        if name in KEEP or name in PIC: s.cur_m = None; s.kw = kw; return s
        d = dict(kind=name, **kw)
        if d.get('own'): d.pop('own'); hx = ''; c = None; name_own = True
        else: name_own = False
        if tint: d['tint'] = True
        if not name_own and (hx or c is not None or name in DEFAULT): d['c'] = hexof(col)
        s.cur_m = s.mat_(**d); return s
    __call__ = m

    def _as(s, name, col, tint):
        s.fname = name; s.mat = name if name in SURF else 'wood' if name in ('mahogany', 'pine', 'ply', 'wicker', 'caning') else 'steel' if name in ('blued', 'copper', 'nickel') else 'matte'
        s.S = SURF[s.mat]; s.si = INDEX[s.mat]; s.c = rgb(col) if isinstance(col, str) else np.asarray(col, float); s.tint = tint; s.kw = {}

    @contextlib.contextmanager
    def use(s, spec, c=None, k=1., **kw):
        o = (s.mat, s.S, s.si, s.c, s.tint, s.cur_m, s.fname, s.kw); s.m(spec, c, k, **kw)
        try: yield s
        finally: s.mat, s.S, s.si, s.c, s.tint, s.cur_m, s.fname, s.kw = o

    @contextlib.contextmanager
    def tone(s, k):
        o = (s.c, s.cur_m); s.c = np.clip(o[0] * k, 0, 1)
        if s.cur_m is not None and 'c' in s.mats[s.cur_m]: s.cur_m = s.mat_(**{**s.mats[s.cur_m], 'c': hexof(s.c)})
        try: yield s
        finally: s.c, s.cur_m = o

    @contextlib.contextmanager
    def baked(s):
        """Geometry inside is only baked into the textures of what lies beneath."""
        o = s.only; s.only = 'hi'
        try: yield s
        finally: s.only = o

    @contextlib.contextmanager
    def proxy(s):
        """Geometry inside is drawn but takes its look from the detailed source."""
        o = s.only; s.only = 'lo'
        try: yield s
        finally: s.only = o

    @contextlib.contextmanager
    def one(s):
        """Everything inside counts as a single piece of stock."""
        o = getattr(s, '_one', None); s.pid += 1; s._one = s.pid
        try: yield s
        finally: s._one = o

    def add(s, v, t, n=None, uv=None, c=None, e=None, lim=None):
        k0 = len(s.pieces); P = super().add(v, t, n, uv, c, e, lim)
        if P is None: return None
        s.pieces.pop()
        s.pid += 1; pid = getattr(s, '_one', None) or s.pid
        name = s.fname
        if name in KEEP:
            s.keep.append(dict(g=s.kw.get('g', KEEP[name]), P=P.v, N=P.n, I=P.t, c=np.array(P.c), part=s.cur, th=s.kw.get('th', 0.), uv=P.uv)); return P
        C = None
        if c is not None:
            C = np.asarray(P.c) / np.maximum(s.c, 1e-3) if np.asarray(c).size == len(P.v) else None
        if s.cur_m is None:
            tile, r = which_tile(P.uv)
            if tile is None: mi = s.mat_(kind='matte', c=hexof(s.c)); U = P.uv
            else:
                d = dict(kind='pic', img=tile, **PIC[name]); d.update(s.kw)
                if not np.allclose(s.c, 1): d['c'] = hexof(s.c)
                mi = s.mat_(**d); U = (P.uv - [r[0], r[1]]) / [r[2] - r[0], r[3] - r[1]]
        else:
            mi = s.cur_m; U = P.uv
            if s.jit and C is None: C = np.broadcast_to((np.asarray(P.c[0]) / np.maximum(s.c, 1e-3)) ** 2.2, (len(P.v), 3))
            elif C is not None: C = C ** 2.2
        q = Pc(P=P.v, N=P.n, UV=np.asarray(U, float), I=P.t, mat=mi, part=s.cur, piece=pid, C=C, only=s.only, bg=s.bg, cg=s.cg)
        s.src.append(q); return q

    def raw(s, P, I, N=None, UV=None, mat=None, C=None):
        """Adds a mesh in the current frame with the current finish (or material index `mat`)."""
        P = np.asarray(P, float); I = np.asarray(I, int)
        N = vnormals(P, I) if N is None else np.asarray(N, float)
        sc = np.linalg.norm(s.R, axis=0)
        W = P @ s.R.T + s.T; WN = nrm(N @ np.linalg.inv(s.R))
        if np.linalg.det(s.R) < 0: I = I[:, ::-1]
        if UV is None: UV = np.zeros((len(P), 2))
        s.pid += 1
        q = Pc(P=W, N=WN, UV=np.asarray(UV, float), I=I, mat=s.cur_m if mat is None else mat, part=s.cur, piece=getattr(s, '_one', None) or s.pid, C=C, only=s.only, bg=s.bg, cg=s.cg)
        s.src.append(q); return q

    # finer curves than the first generation
    def box(s, x0, y0, z0, x1, y1, z1, b=None, skip='', seg=1, sub=None):
        with s.one():
            if s.legacy and b is None: b = 0  # edges are rounded in the bake
            elif s.legacy and seg == 1 and b < s.dim * .006: b = 0
            return super().box(x0, y0, z0, x1, y1, z1, b, skip, seg, 0)
    def ext(s, pts, z0, z1, b=None, caps='fb', smooth=.7):
        with s.one():
            if s.legacy and (b is None or b < s.dim * .006): b = 0
            return super().ext(pts, z0, z1, b, caps, smooth)
    def lathe(s, prof, seg=16, *a, **k):
        with s.one(): return super().lathe(prof, seg, *a, **k)
    def tube(s, path, r, seg=8, *a, **k):
        with s.one(): return super().tube(path, r, seg, *a, **k)
    def wire(s, pts, r, seg=6, n=5, **k): s.tube(spline(pts, int(n * max(1, s.detail * .75))), r, seg, **k)
    def loft(s, *a, **k):
        with s.one(): return super().loft(*a, **k)

    # ---- pictures with their own mapping
    def image(s, img, x, y, z, w, h, f='f', cls='paper', lift=.0006, both=False, sub=(0, 0, 1, 1), **kw):
        """A picture on a quad of its own."""
        d = dict(kind='pic', img=img, cls=cls, **kw)
        with s.use(d), s.at(x, y, z, R=FACES[f]):
            u0, v0, u1, v1 = sub; q = [(-w / 2, -h / 2, lift), (w / 2, -h / 2, lift), (w / 2, h / 2, lift), (-w / 2, h / 2, lift)]; uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            s.raw(q, [[0, 1, 2], [0, 2, 3]], [(0, 0, 1)] * 4, uv)
            if both: s.raw([(a, b, -c) for a, b, c in q], [[0, 2, 1], [0, 3, 2]], [(0, 0, -1)] * 4, [(u1, v0), (u0, v0), (u0, v1), (u1, v1)])

    def round(s, img, x, y, z, r, f='f', cls='gloss', seg=40, lift=.0006, ry=None, **kw):
        ry = ry or r; a = np.linspace(0, TAU, seg + 1)[:-1]; ca, sa = np.cos(a), np.sin(a)
        with s.use(dict(kind='pic', img=img, cls=cls, **kw)), s.at(x, y, z, R=FACES[f]):
            v = np.vstack([[0, 0, lift], np.c_[ca * r, sa * ry, np.full(seg, lift)]]); uv = np.vstack([[.5, .5], np.c_[.5 + ca / 2, .5 + sa / 2]])
            s.raw(v, [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)], np.tile([0, 0, 1.], (seg + 1, 1)), uv)

    def skinmap(s, img, G, out=None, cls='paper', sub=(0, 0, 1, 1), **kw):
        """A picture stretched over a grid of points."""
        G = np.asarray(G, float); r, k, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, k)
        if out is not None:
            fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); o = out(v[t].mean(1)) if callable(out) else np.asarray(out, float)
            if (fn * o).sum() < 0: t = t[:, ::-1]
        U, W = np.meshgrid(np.linspace(sub[0], sub[2], k), np.linspace(sub[1], sub[3], r))
        with s.use(dict(kind='pic', img=img, cls=cls, **kw)): return s.raw(v, t, None, np.c_[U.ravel(), W.ravel()])

    # ---- decals and effects, in the current frame
    def decal(s, img, x, y, z, w, h, f='f', rot=0., **kw):
        R = s.R @ FACES[f] @ rotZ(rot); c = s.w((x, y, z)); u = R @ V(w, 0, 0); v = R @ V(0, h, 0)
        s.decals.append(dict(img=img, o=(c - u / 2 - v / 2).tolist(), u=u.tolist(), v=v.tolist(), **kw))

    def fx(s, fn, **kw):
        d = dict(fn=fn, **kw); W = lambda p: s.w(p).tolist()
        if 'at' in d: d['at'] = W(d['at'])
        if 'pts' in d: d['pts'] = W(d['pts'])
        if 'lines' in d: d['lines'] = [W(l) for l in d['lines']]
        if 'ring' in d and fn == 'bands': d['ring'] = W(d['ring'])
        if fn in ('bands', 'checker'):
            for k in ('ax', 'a', 'b'):
                if k in d: d[k] = (s.R @ V(d[k])).tolist()
        if 'box' in d:
            b = d['box']; cs = np.array([s.w((b[i], b[j], b[k])) for i in (0, 3) for j in (1, 4) for k in (2, 5)]); d['box'] = [*cs.min(0), *cs.max(0)]
        s.decals.append(d)

    def rub(s, x, y, z, r, k=1.): s.o.setdefault('rub', []).append([*s.w((x, y, z)).tolist(), r, k])

    def mid(s, spec, **kw):
        """Index of a finish, without selecting it."""
        if isinstance(spec, (int, np.integer)): return int(spec)
        with s.use(spec, **kw): return s.cur_m

    @contextlib.contextmanager
    def pair(s, cage, near=False):
        """Geometry inside bakes only onto itself: `with m.pair(.01): with m.baked(): ...; with m.proxy(): ...`
        `near` takes the nearest surface instead of the outermost, for light copies of the same surface."""
        o = s.bg, s.cg; s.nbg += 1; s.bg, s.cg = -s.nbg if near else s.nbg, cage
        try: yield s
        finally: s.bg, s.cg = o

    def sculpt(s, field, h, tris=3000, mats=None, lo=None, hi=None, uv=None, cage=None, C=None, warp_=None):
        """Meshes a distance field. The dense mesh is baked onto a lighter one of about `tris` triangles.
        mats: finishes by field id. uv: fn(P, N) -> uv in metres. C: fn(P, N) -> colour multipliers."""
        import native as nv
        P, N, I, ids = field.mesh(h, lo, hi)
        if warp_ is not None:
            P0 = P; P = warp_(P.copy()); N = nrm(N + smoothn(P, I) - smoothn(P0, I))
        table = np.array([s.mid(q) for q in mats] if mats else [s.cur_m], np.int32)
        tm = lambda I, ids: table[np.minimum(ids[I[:, 0]], len(table) - 1)] if len(table) > 1 else int(table[0])
        U = uv(P, N) if uv else np.zeros((len(P), 2)); col = C(P, N) if C else None
        if len(I) <= tris * 1.2 or s.only == 'hi': return s.raw(P, I, N, U, tm(I, ids), col)
        I2, P2, N2 = nv.simplify(P, I, tris, N, [.4, .4, .4], 1., nv.REGL, update=True)
        used, inv = np.unique(I2, return_inverse=True); I2 = inv.reshape(-1, 3)
        ext = float(np.linalg.norm(np.ptp(P, 0))); sc = float(np.linalg.norm(s.R, axis=0).mean())
        with s.pair((cage or max(h * 4, ext * .02)) * sc, True):
            with s.baked(): q = s.raw(P, I, N, U, tm(I, ids), col)
            with s.proxy():
                p2, n2 = P2[used].astype(float), nrm(N2[used])
                r = s.raw(p2, I2, n2, uv(p2, n2) if uv else None, tm(I2, ids[used]), C(p2, n2) if C else None); r.piece = q.piece
        return q

    def dense(s, P, I, tris, N=None, UV=None, mat=None, C=None, cage=None, keep_uv=True):
        """A dense mesh baked onto a simplified copy of itself."""
        import native as nv
        P = np.asarray(P, float); I = np.asarray(I, int); N = vnormals(P, I) if N is None else np.asarray(N, float)
        mat = s.cur_m if mat is None else mat
        if len(I) <= tris * 1.2 or s.only == 'hi': return s.raw(P, I, N, UV, mat, C)
        ku = UV is not None and keep_uv
        A = np.c_[N, UV] if ku else N; W = [.3, .3, .3] + ([2., 2.] if ku else [])
        I2, _, _ = nv.simplify(P, I, tris, A, W, 1.)
        if len(I2) > tris * 1.5: I2, _, _ = nv.simplify(P, I, tris, A, W, 1., nv.PERMISSIVE)
        used, inv = np.unique(I2, return_inverse=True)
        ext = float(np.linalg.norm(np.ptp(P, 0))); sc = float(np.linalg.norm(s.R, axis=0).mean())
        m2 = mat if np.isscalar(mat) else _carry(I, mat, I2, len(P))
        with s.pair((cage or ext * .015) * sc, True):
            with s.baked(): q = s.raw(P, I, N, UV, mat, C)
            with s.proxy(): r = s.raw(P[used], inv.reshape(-1, 3), N[used], None if UV is None else np.asarray(UV)[used], m2, None if C is None else np.asarray(C)[used]); r.piece = q.piece
        return q

    def glass(s, P, I, N=None, c='#c0d0d0', g='g', th=0.):
        P = np.asarray(P, float); I = np.asarray(I, int); N = vnormals(P, I) if N is None else np.asarray(N, float)
        if np.linalg.det(s.R) < 0: I = I[:, ::-1]
        s.keep.append(dict(g=g, P=P @ s.R.T + s.T, N=nrm(N @ np.linalg.inv(s.R)), I=I, c=np.broadcast_to(rgb(c), P.shape).copy(), part=s.cur, th=th, uv=np.zeros((len(P), 2))))

    def scan(s, key, **kw):
        """Places a scanned model. See scans.place."""
        import scans
        return scans.place(s, key, **kw)

    def inherit(s, name=None, v=None, keys=('at', 'seats', 'light', 'fx', 'water', 'beam', 'ramp', 't', 'open', 'flicker', 'on')):
        """Takes anchors, seats and lights from the first-generation model."""
        name = name or s.name; v = v or (s.v if s.v in OLD[name]['v'] else None); o = old(name, v)['meta']
        for k in keys:
            if k not in o: continue
            if k == 'at': s.anchors.update(copy.deepcopy(o[k]))
            elif k == 'seats': s.seats = copy.deepcopy(o[k])
            else: s.meta[k] = copy.deepcopy(o[k])
        return o

    def was(s, name=None):
        name = name or s.name; return old(name, s.v if s.v in OLD[name]['v'] else None)

    def legacy_(s, name=None, remap=None):
        """Builds the first-generation model here."""
        o = s.legacy, s.remap; s.legacy = True; s.remap = dict(remap or {})
        OLD[name or s.name]['fn'](s); s.legacy, s.remap = o

    def drop(s, fn):
        """Removes pieces for which fn(piece, finish) holds."""
        s.src = [q for q in s.src if not fn(q, s.mats[q.mat if np.isscalar(q.mat) else q.mat[0]])]

    def mesh_of(s, pieces=None):
        L = [q for q in (s.src if pieces is None else pieces) if q.only != 'lo']
        off = np.cumsum([0] + [len(q.P) for q in L])
        return np.concatenate([q.P for q in L]), np.concatenate([q.I + a for q, a in zip(L, off)])

    def hit(s, o, d=(0, -1, 0), pieces=None):
        """Where rays from o (world) first meet what has been built."""
        import native as nv
        P, I = s.mesh_of(pieces); o = np.atleast_2d(np.asarray(o, float)); d = np.broadcast_to(nrm(d), o.shape)
        t, _ = nv.cast(P, I, o, d); return o + d * t[:, None], t

    def height(s, x, z, top=5.):
        p, t = s.hit([(x, top, z)]); return float(p[0, 1]) if t[0] >= 0 else 0.

    # ---- editing what has been built
    @contextlib.contextmanager
    def grab(s):
        """Collects the pieces made inside, to be reshaped afterwards."""
        i = len(s.src); L = []
        yield L
        L.extend(s.src[i:])

    def since(s, i=0): return s.src[i:]
    def mark(s): return len(s.src)


def _carry(I, mat, I2, n):
    v = np.zeros(n, np.int32); v[I.ravel()] = np.repeat(mat, 3); return v[I2[:, 0]]


def warp(pieces, fn, renorm=True):
    """Moves vertices by fn(P) -> P and refreshes normals."""
    for q in pieces:
        P0 = q.P; q.P = fn(P0.copy())
        if renorm:
            a, b = smoothn(P0, q.I), smoothn(q.P, q.I)
            q.N = nrm(q.N + (b - a))


# ------------------------------------------------------------------ registry
NEW = {}


def model(name=None, v=None, **kw):
    """Registers a baked model. Unspecified settings come from the first generation."""
    def deco(fn):
        k = name or fn.__name__; old = OLD.get(k, {})
        e = {q: old[q] for q in ('kind', 'sfx', 'on', 'open', 't', 'contact', 'mount', 'size', 'pack') if q in old}
        e.update(kw); e['fn'] = fn; e['v'] = list(v or old.get('v') or ['plain'])[:1] if v is None else list(v)
        if k in NEW:  # further variants of the same id
            top = NEW[k]; top.setdefault('per', {q: dict(top) for q in top['v']})
            for q in e['v']:
                top['per'][q] = e
                if q not in top['v']: top['v'].append(q)
        else: NEW[k] = e
        return fn
    return deco


def refit(name, v=None, remap=None, **kw):
    """Bakes a first-generation model with the new finishes."""
    def build(m):
        m.legacy = True; m.remap = dict(remap or {}); OLD[name]['fn'](m)
        if kw.get('after'): kw['after'](m)
    e = {k: x for k, x in kw.items() if k != 'after'}
    if 'fit' in OLD[name]: e.setdefault('fit', OLD[name]['fit'])
    model(name, v, **e)(build)


_OLD = {}


def old(name, v=None):
    """Metadata of the first-generation model, read from its shipped bundle: parts, anchors, seats, bounds."""
    v = v or OLD[name]['v'][0]
    if not _OLD:
        import gzip, struct
        for f in glob.glob(f'{GAME}/assets/props/*.bin'):
            if f.endswith('_lo.bin'): continue
            raw = gzip.decompress(open(f, 'rb').read()); h = json.loads(raw[8:8 + struct.unpack_from('<I', raw, 4)[0]])
            for key, r in h['m'].items():
                lo = np.array(r['lo']); hi = lo + np.array(r['sc']) * 65535
                _OLD[key] = dict(parts={p['n']: {a: b for a, b in p.items() if a not in 'ng' or len(a) > 1} for p in r['parts']},
                                 meta={a: b for a, b in r.items() if a not in ('lo', 'sc', 'parts', 'k')}, lo=lo, hi=hi,
                                 tris=sum(n[2] // 3 for q, n in h['views'].items() if q.startswith(r['k'] + '.') and q.endswith('i')))
    return _OLD.get(f'{name}.{v}')


# ------------------------------------------------------------------ assembly
def gather(L, parts):
    if not L: return None
    off = np.cumsum([0] + [len(q.P) for q in L]); anyc = any(q.C is not None for q in L)
    o = dict(P=np.concatenate([q.P for q in L]).astype(np.float32), N=np.concatenate([q.N for q in L]).astype(np.float32), UV=np.concatenate([q.UV for q in L]).astype(np.float32),
             I=np.concatenate([q.I + a for q, a in zip(L, off)]).astype(np.uint32),
             mat=np.concatenate([np.broadcast_to(np.asarray(q.mat, np.int32), len(q.I)) for q in L]),
             part=np.concatenate([np.full(len(q.I), parts.index(q.part), np.int32) for q in L]),
             piece=np.concatenate([np.full(len(q.I), q.piece, np.int32) for q in L]))
    o['bg'] = np.concatenate([np.full(len(q.I), q.bg, np.int32) for q in L]); o['cg'] = np.concatenate([np.full(len(q.I), q.cg, np.float32) for q in L])
    if anyc: o['C'] = np.concatenate([np.ones((len(q.P), 3)) if q.C is None else q.C for q in L]).astype(np.float32)
    return o


def fit(m, size, how, mount):
    allv = np.concatenate([q.P for q in m.src] + [k['P'] for k in m.keep]); lo, hi = allv.min(0), allv.max(0); k = np.asarray(size) / (hi - lo)
    if how == 'soft': u = float(np.exp(np.log(k).mean())); k = k * np.clip(u / k, .95, 1.05)
    elif how != 'each': k = np.full(3, k.min() if how is True else k['xyz'.index(how)])
    c = (lo + hi) / 2; src = np.array([c[0], hi[1] if mount == 'hang' else lo[1], lo[2] if mount == 'wall' else c[2]]); dst = np.array([0, size[1] if mount == 'hang' else 0, 0])
    transform(m, k, dst - src * k)


def transform(m, k, t, R=None):
    k = np.broadcast_to(np.asarray(k, float), (3,)); R = np.eye(3) if R is None else np.asarray(R, float); A = R @ np.diag(k); t = np.asarray(t, float)
    f = lambda p: np.asarray(p, float) @ A.T + t; r = lambda p: [round(float(x), 4) for x in f(p)]; d_ = lambda p: (A @ np.asarray(p, float))
    for q in m.src:
        q.P = f(q.P); q.N = nrm(q.N @ np.linalg.inv(A))
        if q.cg > 0: q.cg *= float(k.mean())
    for q in m.keep: q['P'] = f(q['P']); q['N'] = nrm(q['N'] @ np.linalg.inv(A))
    for d in m.parts.values():
        d['p'] = r(d['p'])
        if 'move' in d: d['move'] = [round(float(x), 4) for x in d_(d['move'])]
        if R is not None and not np.allclose(R, np.eye(3)):
            for a in ('rot', 'turn', 'spin'):
                if a in d: d[a] = [round(float(x), 4) for x in R @ np.asarray(d[a], float)]
    if 'light' in m.meta: m.meta['light']['pos'] = r(m.meta['light']['pos'])
    m.anchors = {a: r(p) for a, p in m.anchors.items()}; m.seats = [r(s[:3]) + s[3:] for s in m.seats]
    for e in m.meta.get('fx', []): e['pos'] = r(e['pos'])
    for d in m.decals:
        for a in ('o', 'at', 'pts', 'ring'):
            if a in d and not np.isscalar(d[a]): d[a] = f(d[a]).tolist()
        if 'lines' in d: d['lines'] = [f(l).tolist() for l in d['lines']]
        if 'box' in d:
            b = d['box']; cs = f([[b[i], b[j], b[l]] for i in (0, 3) for j in (1, 4) for l in (2, 5)]); d['box'] = [*cs.min(0).tolist(), *cs.max(0).tolist()]
        if d.get('fn') in ('bands', 'checker'):
            for a in ('ax', 'a', 'b'):
                if a in d: d[a] = nrm(d_(d[a])).tolist()
        for a in ('u', 'v'):
            if a in d: d[a] = d_(d[a]).tolist()
    if 'rub' in m.o: m.o['rub'] = [[*f(q[:3]).tolist(), *q[3:]] for q in m.o['rub']]


def build(name, v):
    e = NEW[name].get('per', {}).get(v, NEW[name]); base = name.split(':')[-1]
    size = e.get('size') or SIZES.get(base) or (.3, .3, .3)
    m = F(name, v, size, e.get('detail', 1.5))
    mount = e.get('mount') or ('wall' if name in WALL else 'hang' if name in HANG else 'held' if name.startswith('h:') else 'floor')
    if name.startswith('h:'):
        from held import AXIS
        g = e.get('grip') or (old(name) or {}).get('meta', {}).get('grip', 'point'); m.meta['grip'] = g; m.meta['axis'] = AXIS[g]
    e['fn'](m)
    if e.get('fit'): fit(m, size, e['fit'], mount)
    if mount == 'floor':
        for q in m.src:
            if q.P[:, 1].min() > -.03: q.P = q.P.copy(); q.P[:, 1] = np.maximum(q.P[:, 1], 0)
    used = {q.part for q in m.src} | {k['part'] for k in m.keep}
    for p in list(used):
        while m.parts[p].get('up'): p = m.parts[p]['up']; used.add(p)
    parts = {k: d for k, d in m.parts.items() if k in used or k == ''}
    names = list(parts)
    split = any(q.only for q in m.src)
    if split:
        loose = any(q.only and not q.bg for q in m.src)
        for q in m.src:
            if q.bg or q.only: continue
            # what is drawn as modelled takes its own surface, unless loose detail lies over it
            if not loose: q.bg = 100000 + q.piece; q.cg = -1.
    hi = gather([q for q in m.src if q.only != 'lo'], names)
    lo = gather([q for q in m.src if q.only != 'hi'], names) if split else None
    meta = dict(m.meta); meta['mount'] = mount
    if m.anchors: meta['at'] = m.anchors
    if m.seats: meta['seats'] = m.seats
    for k in ('kind', 'sfx', 'on', 'open', 't', 'contact'):
        if k in e: meta.setdefault(k, e[k])
    o = {k: x for k, x in e.items() if k in ('res', 'tris', 'age', 'ao', 'cav', 'bevel', 'edge', 'cage', 'dust', 'back', 'cull', 'mid', 'low', 'midn', 'lown', 'err', 'rays', 'aok', 'ground', 'under', 'mutual', 'q', 'inside', 'front')}
    o.update(m.o)
    if m.credit: o['credit'] = sorted(m.credit)
    if 'res' not in o: o['res'] = 512
    if 'tris' not in o:
        was = old(name, v if name in OLD and v in OLD[name]['v'] else None) if name in OLD else None
        o['tris'] = int(np.clip((was['tris'] if was else 2500) * 2.2, 1500, 14000))
    if was_ := (old(name, v if v in OLD[name]['v'] else None) if name in OLD else None):
        o.setdefault('midn', int(max(was_['tris'] * 1.15, 500)))
        o.setdefault('lown', int(max(was_['tris'] * .45, 250)))
    keep = [dict(k, part=names.index(k['part'])) for k in m.keep]
    S = dict(key=f'{name}.{v}', parts=parts, meta=meta, mats=m.mats, hi=hi, lo=lo, keep=keep, decals=m.decals, opts=o, bounds=m.bounds)
    return S


def load_all():
    sys.modules.setdefault('forge', sys.modules[__name__])
    for f in sorted(glob.glob(f'{V2}/m_*.py')): importlib.import_module(os.path.basename(f)[:-3])


def main(args):
    load_all()
    import forge; reg = forge.NEW; bad = 0
    for name, e in reg.items():
        for v in e['v']:
            key = f'{name}.{v}'; mod = e.get('per', {}).get(v, e)['fn'].__module__
            if args and name not in args and key not in args and mod not in args: continue
            t0 = time.time()
            try:
                S = forge.build(name, v)
                pickle.dump(S, open(f'{WORK}/src/{key.replace(":", "~")}.pkl', 'wb'))
                allv = np.concatenate([S['hi']['P']] + [k['P'] for k in S['keep']]); ext = np.ptp(allv, 0)
                want = SIZES.get(name); note = ''
                if want and v in ('poor', 'plain', 'grand'):
                    note = ' '.join(f'{"whd"[i]} {ext[i]:.3f}/{want[i]}' for i in range(3) if abs(ext[i] - want[i]) > max(.1 * want[i], .012))
                print(f'{key:24s} {len(S["hi"]["I"]):7d} tris {len(S["mats"]):3d} mats {time.time() - t0:5.1f}s {note}', flush=True)
            except Exception:
                traceback.print_exc(); print('FAIL', key, flush=True); bad += 1
    return bad


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    sys.exit(1 if main(a) else 0)
