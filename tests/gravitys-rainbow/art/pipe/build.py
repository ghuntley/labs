"""Bakes and packs one set.  python build.py <id> [--fast] [--src DIR] [--preview]
Reads $GR_HOME/work/<id>/scene.glb and scene.json (format in ../README.md) and writes
games/gravitys-rainbow/assets/sets/<id>/ and games/gravitys-rainbow/js/sets/data/<id>.js."""
import sys, os, io, json, math, time, hashlib, subprocess, shutil, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
import glb, baker, lmap, fetch

LUMW = np.array([0.2126, 0.7152, 0.0722], np.float32)
def log(*a): print('[build]', *a, flush=True)
def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def layout(id):
    js = f"import('{GAME}/js/core/layouts.js').then(m=>console.log(JSON.stringify(m.LAYOUTS[{json.dumps(id)}]||null)))"
    return json.loads(subprocess.check_output(['node', '-e', js])) or {'walk': [[-5, -5, 5, 5]], 'block': [], 'marks': {}}


# ------------------------------------------------------------------ textures
class Tex:
    def __init__(s, out, root): s.out, s.root, s.done, s.cache = out, root, {}, {}
    def path(s, p): return p if isinstance(p, bytes) or os.path.isabs(p) else os.path.join(s.root, p)
    def load(s, p, mode='RGB'):
        p = s.path(p); k = (hashlib.md5(p).hexdigest() if isinstance(p, bytes) else p, mode)
        if k not in s.cache:
            Image.MAX_IMAGE_PIXELS = None
            s.cache[k] = Image.open(io.BytesIO(p) if isinstance(p, bytes) else p).convert(mode)
        return s.cache[k]
    def arr(s, p, size, mode='RGB'):
        im = s.load(p, mode); w, h = fit(im.size, size)
        return np.asarray(im.resize((w, h), Image.LANCZOS) if (w, h) != im.size else im, np.float32) / 255
    def put(s, a, kind, q=82):
        im = Image.fromarray(u8(a)); b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5, alpha_quality=90)
        d = b.getvalue(); n = f'{kind}{hashlib.md5(d).hexdigest()[:10]}.webp'
        if n not in s.done: open(f'{s.out}/{n}', 'wb').write(d); s.done[n] = len(d)
        return n

def fit(sz, m):
    w, h = sz; k = min(1, m / max(w, h)); return max(4, int(w * k)), max(4, int(h * k))


# Material extras handed to the renderer unchanged (see ../README.md).
MAT_KEYS = ('wear', 'dirt', 'wet', 'sss', 'sheen', 'clearcoat', 'macro', 'tile', 'wind', 'imperf', 'wearColor', 'opacity', 'ior', 'scroll', 'unlit', 'flicker', 'rain', 'moss', 'snow', 'aniso', 'spec',
            'nocast', 'detile', 'puddle', 'wearMetal', 'wearRough', 'dirtColor', 'mossColor', 'sssColor', 'sheenColor', 'coatRough', 'windHeight',
            'frost', 'refract', 'waves', 'waveScale', 'flow', 'clarity', 'deep', 'shallow', 'foam', 'clue', 'fog', 'refl', 'pom', 'silhouette', 'caustic', 'vary', 'ground', 'emitRaw', 'sat', 'gain', 'swell', 'speed')


KINDS = ('opaque', 'cutout', 'foliage', 'blend', 'decal', 'glass', 'water', 'cloth', 'add')
KIND_ALIAS = {'cut': 'cutout', 'mask': 'cutout', 'leaf': 'foliage', 'leaves': 'foliage', 'fabric': 'cloth', 'additive': 'add', 'transparent': 'blend', 'alpha': 'blend'}


def material(m, T, cfg):
    """glTF material + extras -> (runtime description, bake record)."""
    x = {**m['x'], **cfg.get('materials', {}).get(m['name'], {})}
    if isinstance(x.get('gr'), str): x.update(json.loads(x['gr']))
    kind = x.get('kind') or ('glass' if m['glass'] else 'cutout' if m['mode'] == 'MASK' else 'blend' if m['mode'] == 'BLEND' else 'opaque')
    if kind in ('glow', 'emit', 'unlit'): kind = 'opaque'; x['unlit'] = 1
    kind = KIND_ALIAS.get(kind, kind)
    if kind not in KINDS: log(f"material {m['name']}: unknown kind {kind!r}, using opaque"); kind = 'opaque'
    size = int(x.get('size', cfg.get('texsize', 1024)))
    src = dict(c=m['c'], n=m['n'], arm=m['arm'], ao=m['ao'], e=m['e'], h=x.get('height'))
    col, rough, metal = list(m['col']), m['rough'], m['metal']
    lib = x.get('ph') or x.get('acg')
    if lib:
        f = fetch.ph_tex(lib, '2k' if size > 1024 else '1k') if x.get('ph') else fetch.acg(lib, '2K' if size > 1024 else '1K')
        src.update({k: f.get(k) for k in ('c', 'n', 'arm', 'ao', 'r', 'm', 'o')}); src['h'] = x.get('height') or f.get('h')
        col, rough, metal = [1, 1, 1, 1], 1.0, 1.0 if (f.get('arm') or f.get('m')) else 0.0
        if f.get('o') and kind == 'opaque': kind = 'cutout'
    for k in ('c', 'n', 'e'):
        if x.get('map_' + k): src[k] = x['map_' + k]
    if 'color' in x: col = [*lin(x['color']).tolist(), col[3]] if isinstance(x['color'], str) else list(x['color']) + [1] * (4 - len(x['color']))
    rough = x.get('rough', rough); metal = x.get('metal', metal)
    alpha = kind in ('cutout', 'foliage', 'blend', 'decal')
    d = {'name': m['name'], 'kind': kind, 'color': r3(col, 4), 'rough': round(rough, 3), 'metal': round(metal, 3)}
    avg = np.ones(3); small = None
    if src['c']:
        a = T.arr(src['c'], size, 'RGBA' if alpha else 'RGB')
        if alpha and src.get('o'): a = a.copy(); a[..., 3] = cv2.resize(T.arr(src['o'], size, 'L'), (a.shape[1], a.shape[0]))
        avg = srgb2lin(a[..., :3]).reshape(-1, 3).mean(0); d['c'] = T.put(a, 'c', x.get('q', 84))
        sm = cv2.resize(a, (64, 64), interpolation=cv2.INTER_AREA); small = np.dstack([srgb2lin(sm[..., :3]), sm[..., 3] if alpha else np.ones((64, 64))])
    if src['n']: d['n'] = T.put(T.arr(src['n'], size), 'n', 88); d['ns'] = x.get('ns', m['ns'])
    depth = x.get('depth', 0)
    orm = None
    if src.get('arm'):
        orm = T.arr(src['arm'], min(size, 1024)).copy()
        if not lib and src.get('ao') != src['arm'] and '_arm' not in os.path.basename(str(src['arm']) if isinstance(src['arm'], str) else ''): orm[..., 0] = T.arr(src['ao'], min(size, 1024), 'L') if src.get('ao') else 1
    elif src.get('r') or src.get('ao') or src.get('m') or (src.get('h') and depth):
        ref = next(src[k] for k in ('r', 'ao', 'm', 'h') if src.get(k))
        w, h = fit(T.load(ref, 'L').size, min(size, 1024)); orm = np.ones((h, w, 3), np.float32); orm[..., 2] = 1 if src.get('m') else 0
        for i, k in ((0, 'ao'), (1, 'r'), (2, 'm')):
            if src.get(k): orm[..., i] = cv2.resize(T.arr(src[k], min(size, 1024), 'L'), (w, h))
        if not src.get('m'): d['metal'] = metal = x.get('metal', 0.0)
    if src.get('h') and depth:
        # with relief, height rides in the red channel and the shader derives cavity from it
        hh = cv2.resize(T.arr(src['h'], min(size, 1024), 'L'), (orm.shape[1], orm.shape[0]))
        lo, hi = np.percentile(hh, [1, 99.5]); orm[..., 0] = np.clip((hh - lo) / max(hi - lo, 1e-3), 0, 1)
        d['depth'] = depth
    if orm is not None: d['orm'] = T.put(orm, 'o', 86)
    em = np.array(m['em'], float)
    if 'emit' in x: em = lightc(x['emit']) * x.get('glow', 1.0)
    if em.max() > 0:
        d['emit'] = r3(em)
        if src.get('e'): d['e'] = T.put(T.arr(src['e'], min(size, 1024)), 'e')
    if m['two'] or x.get('two') or kind in ('foliage', 'cutout', 'cloth'): d['two'] = 1
    if alpha: d['cutoff'] = x.get('cutoff', m['cutoff'])
    for k in MAT_KEYS:
        if k in x: d[k] = x[k]
    if 'scroll' in d and isinstance(d['scroll'], str): d['scroll'] = json.loads(d['scroll'])
    d['avg'] = r3(avg * np.array(col[:3]))
    flags = (baker.M_TWO if d.get('two') else 0) | (baker.M_NOSHADOW if kind in ('glass', 'decal', 'blend', 'water', 'add') or x.get('nocast') else 0)
    if not x.get('lights'): flags |= baker.M_VISONLY
    op = 0.98 if kind in ('cutout', 'foliage') else 1
    return d, dict(alb=(np.array(col[:3]) * (1 if small is not None else avg)), em=em, flags=flags, op=op, rough=rough, metal=metal, tex=small, x=x)


# ------------------------------------------------------------------ geometry
class G:
    def __init__(s, P, N, UV, I, M, **x): s.P, s.N, s.UV, s.I, s.M, s.x = np.asarray(P, np.float32), np.asarray(N, np.float32), np.asarray(UV, np.float32), np.asarray(I, np.int32).reshape(-1, 3), np.asarray(M, np.int32), x
    def remap(s, u, I): return G(s.P[u], s.N[u], s.UV[u], I, s.M[u], **{k: v[u] for k, v in s.x.items()})
    def take(s, I): u, inv = np.unique(I, return_inverse=True); return s.remap(u, inv.reshape(-1, 3))
    def areas(s): a, b, c = (s.P[s.I[:, k]] for k in range(3)); return 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)

def cat(gs):
    off = np.cumsum([0] + [len(g.P) for g in gs])
    return G(*[np.concatenate([getattr(g, k) for g in gs]) for k in ('P', 'N', 'UV')], np.concatenate([g.I + o for g, o in zip(gs, off)]), np.concatenate([g.M for g in gs]),
             **{k: np.concatenate([g.x[k] for g in gs]) for k in gs[0].x})

def world(p):
    M = p['M']; P = p['P'] @ M[:3, :3].T + M[:3, 3]; N = norm(p['N'] @ np.linalg.inv(M[:3, :3]))
    return P, N, (p['I'][:, ::-1] if np.linalg.det(M[:3, :3]) < 0 else p['I'])


def pom_rects(g, hasd, Bk=None):
    """Per-vertex UV rectangle of each flat rectangular face and the sides that are convex outer edges."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nv = len(g.P); B = np.zeros((nv, 4), np.float32); F = np.zeros(nv, np.uint8)
    if not hasd.any() or not len(g.I): return B, F
    I = g.I.astype(np.int64); P = g.P.astype(np.float64)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); fn = norm(fn)
    _, wid = np.unique(np.round(P * 2000).astype(np.int64), axis=0, return_inverse=True); wid = wid.ravel()
    e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); et = np.tile(np.arange(len(I)), 3)
    # split components by plane as well as by shared vertices
    _, comp = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nv, nv)), directed=False)
    tc = comp[I[:, 0]]
    we = np.sort(wid[e], 1); key = we[:, 0] * (wid.max() + 1) + we[:, 1]
    o = np.argsort(key, kind='stable'); ks = key[o]; same = np.nonzero(ks[1:] == ks[:-1])[0]
    cen = P[I].mean(1); pairs = {}
    for j in same:
        a, b = et[o[j]], et[o[j + 1]]
        if tc[a] != tc[b]: pairs.setdefault(tc[a], []).append((a, b, o[j])); pairs.setdefault(tc[b], []).append((b, a, o[j + 1]))
    order = np.argsort(tc, kind='stable'); bounds = np.r_[0, np.nonzero(np.diff(tc[order]))[0] + 1, len(order)]
    for s0, s1 in zip(bounds[:-1], bounds[1:]):
        ts = order[s0:s1]; c = tc[ts[0]]
        if not hasd[g.M[I[ts[0], 0]]]: continue
        n0 = fn[ts[0]]
        if (fn[ts] @ n0).min() < 0.999: continue
        vs = np.unique(I[ts]); uv = g.UV[vs].astype(np.float64); lo, hi = uv.min(0), uv.max(0); ext = hi - lo
        if ext.min() < 1e-4: continue
        t = g.UV[I[ts]].astype(np.float64)
        ua = 0.5 * np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 2, 0] - t[:, 0, 0]) * (t[:, 1, 1] - t[:, 0, 1])).sum()
        if ua < 0.97 * ext[0] * ext[1]: continue
        side, closed, tol = np.zeros(4), np.zeros(4), ext * 0.01 + 1e-4; segs = [[] for _ in range(4)]
        for a, b, k in pairs.get(c, []):
            q = g.UV[e[k]].mean(0); L = np.linalg.norm(g.UV[e[k][0]] - g.UV[e[k][1]])
            dd = [abs(q[0] - lo[0]) / tol[0], abs(q[1] - lo[1]) / tol[1], abs(q[0] - hi[0]) / tol[0], abs(q[1] - hi[1]) / tol[1]]
            sd = int(np.argmin(dd))
            if dd[sd] > 1: continue
            if (cen[b] - cen[a]) @ n0 < -1e-4 and fn[b] @ n0 < 0.7: side[sd] += L; segs[sd].append(P[e[k]])
            else: closed[sd] += L
        full = [ext[1], ext[0], ext[1], ext[0]]
        f = 16; mid = P[vs].mean(0)
        for i in range(4):
            if not (side[i] > 0.9 * full[i] and closed[i] < 0.05 * full[i]): continue
            if Bk is not None:
                # an edge buried against other geometry is an inside corner: carving it would open a crack
                sg = np.array(segs[i]); q = np.concatenate([sg[:, 0] * (1 - w) + sg[:, 1] * w for w in (0.2, 0.5, 0.8)])
                out_ = norm(np.cross(n0, sg[0, 1] - sg[0, 0])); out_ = out_ if out_ @ (q.mean(0) - mid) > 0 else -out_
                O = q - out_ * 0.01 + n0 * 0.01; Dr = np.tile(out_, (len(q), 1))
                O2 = q + out_ * 0.01 + n0 * 0.01; Dr2 = np.tile(-n0, (len(q), 1))  # a flush neighbour continues the surface
                O3 = q - out_ * 0.01 + n0 * 0.01; Dr3 = np.tile(n0, (len(q), 1))
                if (Bk.cast(np.r_[O, O2, O3], np.r_[Dr, Dr2, Dr3], 0.05)[:, 1] >= 0).reshape(3, -1).mean(1).max() > 0.15: continue
            f |= 1 << i
        B[vs] = [*lo, *hi]; F[vs] = f
    return B, F


def light_points(P, N, cell, maxn):
    P, N = P.astype(np.float64), N.astype(np.float64)
    ax = np.abs(N).argmax(1); face = ax * 2 + (N[np.arange(len(N)), ax] > 0)
    while True:
        _, inv, cnt = np.unique(np.c_[np.floor(P / cell + 0.5).astype(np.int64), face], axis=0, return_inverse=True, return_counts=True); inv = inv.ravel()
        if len(cnt) <= maxn: break
        cell *= 1.25
    k = len(cnt); sp = np.zeros((k, 3)); sn = np.zeros((k, 3)); np.add.at(sp, inv, P); np.add.at(sn, inv, N); sp /= cnt[:, None]; sn = norm(sn)
    d = np.linalg.norm(P - sp[inv], axis=1); o = np.lexsort((d, inv)); first = o[np.r_[0, np.nonzero(np.diff(inv[o]))[0] + 1]]
    return P[first], sn, inv, cell


# ------------------------------------------------------------------ lighting
def light(L):
    t = L.get('type', 'point'); c = L.get('color', 3000); i = L.get('power', 5); kw = {k: L[k] for k in ('shadow',) if k in L}
    if 'range' in L: kw['rng'] = L['range']
    if t == 'point': return baker.point(L['pos'], c, i, rad=L.get('radius', 0.05), **kw)
    if t == 'spot':
        d = L.get('dir') or (np.array(L['at']) - np.array(L['pos']))
        return baker.spot(L['pos'], d, c, i, cone=L.get('cone', 60), inner=L.get('inner'), rad=L.get('radius', 0.05), **kw)
    if t == 'rect': return baker.rect(L['pos'], L['u'], L['v'], c, i, two=L.get('two', False), d=L.get('dir'), **kw)
    if t == 'tube': return baker.tube(L['a'], L['b'], c, i, rad=L.get('radius', 0.02), **kw)
    raise ValueError(t)


def read_hdr(p):
    os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
    a = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    if a is None: raise IOError(p)
    a = a[..., :3][..., ::-1].astype(np.float32)
    return a


NIGHT_SKIES = ('kloppenheim_02', 'kloppenheim_07', 'qwantani_night', 'qwantani_moon', 'moonlit_golf', 'satara_night', 'dikhololo_night', 'rogland_clear_night', 'rogland_moonlit', 'moonless_golf')


def sky_of(cfg, root):
    """-> (light image, background image, sun) in the baker's equirect convention."""
    s = cfg.get('sky')
    if not s: return None, None, None
    if isinstance(s, list): return np.array(s, np.float32), None, None
    src = fetch.ph_hdri(s['hdri'], s.get('res', '2k')) if 'hdri' in s else os.path.join(root, s['file'])
    img = read_hdr(src) if not src.endswith('.npy') else np.load(src).astype(np.float32)
    img = img * s.get('power', 1.0) * np.array(s.get('tint', [1, 1, 1]), np.float32)
    if s.get('rotate'): img = np.roll(img, int(img.shape[1] * s['rotate'] / 360), 1)
    if 'ground' in s:
        h = img.shape[0]; k = np.clip((np.arange(h) / h - 0.5) * 20, 0, 1)[:, None, None]; img = img * (1 - k) + np.array(s['ground'], np.float32) * k
    small = cv2.resize(img, (512, 256), interpolation=cv2.INTER_AREA); sun = None
    if s.get('sun', True) and 'sun' not in cfg:
        lum = small @ LUMW; thr = max(np.percentile(lum, 99) * 4, 20)
        if lum.max() > thr:
            ys, xs = np.nonzero(lum > thr); w = lum[ys, xs] - thr
            u, v = (xs + .5) / 512, (ys + .5) / 256; ph, th = (u - .5) * 2 * np.pi, v * np.pi
            D = np.c_[np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)]
            sa = (2 * np.pi / 512) * (np.pi / 256) * np.sin(th)
            ex = small[ys, xs] - small[ys, xs] * (thr / lum[ys, xs])[:, None]
            E = (ex * sa[:, None]).sum(0) * s.get('sunPower', 1.0); d = norm((D * w[:, None]).sum(0))
            sun = {'dir': d.tolist(), 'color': E.tolist()}
            small[ys, xs] -= ex
    return np.minimum(small, s.get('clamp', 60)), img, sun


def fix_invalid(P, N, o, bad):
    if not bad.any() or bad.all(): return o
    good = np.nonzero(~bad)[0]; F = np.c_[P, N * 0.3]; d, j = cKDTree(F[good]).query(F[bad], k=min(4, len(good)))
    j = np.asarray(j).reshape(bad.sum(), -1); d = np.asarray(d).reshape(bad.sum(), -1); w = 1 / (d + 0.02); w /= w.sum(1, keepdims=True)
    o = o.copy(); o[bad] = (o[good[j]] * w[..., None]).sum(1); return o

def rolloff(E, knee=6.0):
    l = E @ LUMW; over = np.maximum(l - knee, 0)
    return (E * np.where(l > knee, (knee + over / (1 + over / (knee * 2.5))) / np.maximum(l, 1e-6), 1.0)[..., None]).astype(np.float32)

def pano_dirs(w, h):
    u = (np.arange(w) + 0.5) / w; v = (np.arange(h) + 0.5) / h; ph, th = np.meshgrid((u - 0.5) * 2 * np.pi, v * np.pi)
    return np.stack([np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)], -1).astype(np.float32)


def clean_pano(img):
    """Denoise a reflection panorama, wrapping across its seam."""
    med = ndimage.median_filter(img @ LUMW, size=5, mode='wrap'); l = img @ LUMW
    img = (img * np.minimum(1, (med * 12 + 0.5) / np.maximum(l, 1e-6))[..., None]).astype(np.float32)  # lone fireflies
    k = 32; wide = np.concatenate([img[:, -k:], img, img[:, :k]], 1)
    try: return np.maximum(baker.denoise(wide)[:, k:-k], 0)
    except Exception as e: log('denoise skipped', e); return img


def room_box(B, pos):
    """Extent of the room around a point, or None in the open."""
    pos = np.asarray(pos, float); g = np.linspace(-1, 1, 7); a, b = np.meshgrid(g, g); a, b = a.ravel(), b.ravel(); ext = []
    for ax in range(3):
        for sg in (-1, 1):
            u, v = (ax + 1) % 3, (ax + 2) % 3
            O = np.tile(pos, (len(a), 1)); O[:, u] += a * (0.8 if u == 1 else 1.5); O[:, v] += b * (0.8 if v == 1 else 1.5)
            D = np.zeros((len(a), 3)); D[:, ax] = sg; D[:, u] = a * 0.25; D[:, v] = b * 0.25; D = norm(D)
            hit = B.cast(O, D, 80)
            ok = (hit[:, 1] >= 0) & (np.abs(hit[:, 2 + ax]) > 0.7)
            if ok.mean() < 0.45: return None
            ext.append(float(np.percentile(hit[ok, 0] * np.abs(D[ok, ax]), 70)))
    return r3([pos[0] - ext[0], pos[1] - ext[2], pos[2] - ext[4], pos[0] + ext[1], pos[1] + ext[3], pos[2] + ext[5]], 2)


def free_spot(B, pos):
    """Nudge a reflection probe out of nearby geometry."""
    pos = np.asarray(pos, float); D = pano_dirs(16, 8).reshape(-1, 3); best, bs = pos, -1
    for o in ([0, 0, 0], [0.7, 0, 0], [-0.7, 0, 0], [0, 0, 0.7], [0, 0, -0.7], [0, 0.5, 0], [1.4, 0, 1.4], [-1.4, 0, -1.4], [1.4, 0, -1.4], [-1.4, 0, 1.4]):
        p = pos + o; t = B.cast(np.tile(p, (len(D), 1)), D, 50)[:, 0]; s = float(np.percentile(t, 10))
        if s > 0.8 and not any(o): return pos
        if s > bs * 1.2: best, bs = p, s
    return best


def tonemap(x):
    x = x * 0.8; return lin2srgb(np.clip(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0, 1))


# ------------------------------------------------------------------ main
def build(id, src, fast=False, preview=False, dest=None):
    t0 = time.time(); cfg = json.load(open(f'{src}/scene.json'))
    out = dest or f'{ASSETS}/sets/{id}'; tmp = f'{src}/out'; shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp)
    L = layout(id); ov = cfg.get('layout', {})
    L = {**L, **{k: v for k, v in ov.items() if k != 'marks'}, 'marks': {**L['marks'], **ov.get('marks', {})}}
    parts, gm = glb.read(f'{src}/scene.glb')
    seen = {}
    for extra in cfg.get('include', []):
        f = extra['file']; over = extra.get('mat', {}); sk = (f, json.dumps(over, sort_keys=True))
        if sk not in seen:
            ps, ms = glb.read(os.path.join(src, f))
            for m in ms: m['x'] = {**m['x'], **over.get('*', {}), **over.get(m['name'], {})}
            seen[sk] = (ps, len(gm)); gm += ms
        ps, base = seen[sk]
        M = np.array(extra.get('matrix', np.eye(4).ravel().tolist())).reshape(4, 4).T
        for p in ps: parts.append({**p, 'M': M @ p['M'], 'mat': p['mat'] + base, 'key': (f,) + tuple(p['key']), 'x': {**p['x'], **extra.get('x', {})}})
    T = Tex(tmp, src); used = sorted({p['mat'] for p in parts}); remap = {m: i for i, m in enumerate(used)}
    mats = [material(gm[m], T, cfg) for m in used]; D = [m[0] for m in mats]; K = [m[1] for m in mats]
    log(f'{len(parts)} parts, {len(D)} materials, {sum(T.done.values()) / 1e6:.1f} MB textures')

    # ---- sort parts
    count = {}
    for p in parts: count[p['key']] = count.get(p['key'], 0) + 1
    groups = {'lm': [], 'vl': [], 'pr': [], 'none': []}; inst = {}; bP, bN, bU, bI, bM = [], [], [], [], []; off = 0
    tags = sorted({str(p['x']['tag']) for p in parts if p['x'].get('tag')})
    simp, lods = {}, {}
    for p in parts:
        cap = p['x'].get('tris')
        if cap and len(p['I']) > cap:
            k = (p['key'], cap)
            if k not in lods: lods[k] = baker.simplify(p['P'], p['I'], cap, np.c_[p['N'], p['UV']], [0.5, 0.5, 0.5, 1, 1], 0.05)
            count[k] = count[p['key']]; p = {**p, 'I': lods[k].astype(np.int64), 'key': k}
        mi = remap[p['mat']]; x = {**{k: v for k, v in K[mi]['x'].items() if k in ('bake', 'density', 'cast', 'detail')}, **p['x']}; kind = D[mi]['kind']
        P, N, I = world(p)
        if not len(I): continue
        a = 0.5 * np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1); I = I[a > 1e-10]; area = a.sum()
        if not len(I): continue
        mode = x.get('bake')
        if mode != 'hidden' and x.get('cast', 1) and kind not in ('decal', 'add'):
            J = I
            if len(I) > 20000:
                if p['key'] not in simp: simp[p['key']] = baker.simplify(p['P'], p['I'], 12000, err=0.02)
                J = simp[p['key']]
                if np.linalg.det(p['M'][:3, :3]) < 0: J = J[:, ::-1]
            bP.append(P); bN.append(N); bU.append(p['UV']); bI.append(J + off); bM.append(np.full(len(J), mi)); off += len(P)
        if mode == 'hidden':
            bP.append(P); bN.append(N); bU.append(p['UV']); bI.append(I + off); bM.append(np.full(len(I), mi)); off += len(P); continue
        tag = tags.index(str(x['tag'])) + 1 if x.get('tag') else 0; det = int(x.get('detail', 0))
        if x.get('inst') or (x.get('inst') is None and count[p['key']] >= 6 and len(I) * count[p['key']] > 30000 and not tag):
            inst.setdefault((p['key'], mi, det), {'p': p, 'M': []})['M'].append(p['M']); continue
        if not mode:
            ext = np.sort(P.max(0) - P.min(0)); dens = len(I) / max(area, 1e-6)
            if kind in ('glass', 'water', 'add') or D[mi].get('unlit'): mode = 'none' if kind in ('add',) or D[mi].get('unlit') else 'probe'
            elif kind in ('foliage', 'decal', 'blend'): mode = 'probe' if kind != 'decal' else 'vertex'
            elif tag: mode = 'vertex'
            elif (ext[1] > 0.5 and area > 0.6 and dens < 300) or (ext[2] > 3 and ext[1] > 0.25 and dens < 150): mode = 'lightmap'
            else: mode = 'vertex'
        mode = {'lightmap': 'lm', 'vertex': 'vl', 'probe': 'pr', 'none': 'none'}[mode]
        if mode == 'lm' and tag: mode = 'vl'
        n = len(P); C = p['C'] if p['C'] is not None else np.tile([0, 0, 0, 1.], (n, 1))
        UV = p['UV'] / D[mi]['tile'] if D[mi].get('tile') else p['UV']
        g_ = (G(P, N, UV, I, np.full(n, mi), C=C.astype(np.float32), tag=np.full(n, tag, np.int32), det=np.full(n, det, np.int32), den=np.full(n, x.get('density', 1.0), np.float32)))
        groups[mode].append(g_.take(g_.I) if len(np.unique(I)) < n else g_)

    # ---- bake scene
    texs, bm = [], []
    for k in K:
        ti = -1
        if k['tex'] is not None: ti = len(texs); texs.append(k['tex'])
        bm.append(baker.bmat(k['alb'], ti, k['em'], k['flags'], k['op'], k['rough'], k['metal'], 1 if ti >= 0 and k['em'].max() > 0 else 0))
    A = np.array(L['walk'], float); lo2, hi2 = A[:, :2].min(0), A[:, 2:].max(0)
    vol = np.array(cfg.get('volume', [lo2[0] - 1, 0, lo2[1] - 1, hi2[0] + 1, cfg.get('height', 4), hi2[1] + 1]), float)
    aP = np.concatenate(bP) if bP else np.zeros((3, 3)); aI = np.concatenate(bI) if bI else np.array([[0, 1, 2]])
    aN = np.concatenate(bN) if bN else np.tile([0, 1, 0.], (3, 1)); aU = np.concatenate(bU) if bU else np.zeros((3, 2)); aM = np.concatenate(bM) if bM else np.array([0])
    wrap = cfg.get('wrap', 0)  # a length that repeats along z is shaded by its neighbours
    if wrap:
        n0 = len(aP); aP, aN, aU, aI, aM = np.concatenate([aP, aP + [0, 0, wrap], aP - [0, 0, wrap]]), np.tile(aN, (3, 1)), np.tile(aU, (3, 1)), np.concatenate([aI, aI + n0, aI + 2 * n0]), np.tile(aM, 3)
    B = baker.Baker(aP, aN, aU, aI, aM, bm or [baker.bmat()], texs)
    skyl, skybg, sun = sky_of(cfg, src)
    if cfg.get('sun'):
        s = cfg['sun']; d = s.get('dir')
        if d is None: el, az = math.radians(s.get('elevation', 30)), math.radians(s.get('azimuth', 0)); d = [math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)]
        sun = {'dir': list(norm(np.array(d, float))), 'color': list(lightc(s.get('color', 5500)) * s.get('power', 3)), 'angle': s.get('angle', 0.012)}
    if skyl is not None: B.sky(skyl)
    if sun: B.sun(sun['dir'], sun['color'], sun.get('angle', 0.012))
    bc = cfg.get('bake', {}); B.opts(bc.get('bounces', 3), bc.get('clamp', 30), bc.get('bounce', 1.0), bc.get('ambient', [0, 0, 0]))
    lights = [light(l) for l in cfg.get('lights', []) if l.get('bake', True)]
    if wrap: lights += [[*l[:3], l[3] + o, *l[4:]] for l in lights for o in (wrap, -wrap)]
    B.lights(lights, np.r_[np.minimum(vol[:3], aP.min(0).clip(vol[:3] - 60, None)), np.maximum(vol[3:], aP.max(0).clip(None, vol[3:] + 60))], 3.0)
    spp = bc.get('spp', 128); spp = max(16, spp // 4) if fast else spp
    log(f'bake scene {len(aI)} tris, {len(lights)} lights')

    # ---- probes and exposure
    ext = vol[3:] - vol[:3]; cell = bc.get('cell', 1.0)
    while np.prod(np.ceil(ext / cell)) > bc.get('probes', 6000): cell *= 1.15
    dims = np.maximum(2, np.ceil(ext / cell).astype(int)); dims[1] = max(dims[1], 3); cs = ext / dims
    ax = [vol[i] + (np.arange(dims[i]) + 0.5) * cs[i] for i in range(3)]
    Z, Y, X_ = np.meshgrid(ax[2], ax[1], ax[0], indexing='ij'); gp = np.c_[X_.ravel(), Y.ravel(), Z.ravel()]
    po = B.probes(gp, spp=128 if fast else 384, dspp=32); ok = po[:, 25] < 0.25
    if ok.any() and not ok.all():
        _, j = cKDTree(gp[ok]).query(gp[~ok]); po[~ok] = po[ok][j]
    inside = np.zeros(len(gp), bool)
    for r in A: inside |= (gp[:, 0] > r[0]) & (gp[:, 0] < r[2]) & (gp[:, 2] > r[1]) & (gp[:, 2] < r[3])
    inside &= (gp[:, 1] < vol[1] + 2.8) & ok
    if inside.sum() < 4: inside = ok if ok.sum() > 4 else np.ones(len(gp), bool)
    E = (po[:, 0:3] + po[:, 12:15]) @ LUMW
    if sun: E = E + po[:, 24] * float(np.array(sun['color']) @ LUMW) * 0.25
    e = E[inside]; avg = math.exp(np.mean(np.log(np.maximum(e, 1e-4)))) * 0.5 + np.percentile(e, 75) * 0.5
    X = bc.get('exposure') or float(np.clip(bc.get('key', 0.11) / max(avg * 0.25 / math.pi, 1e-5), 0.02, 40)) * bc.get('gain', 1.0)
    log(f'probes {dims.tolist()}, exposure {X:.3f}')
    if preview:
        shots = list(cfg.get('shots', {}).values())[:8]
        ims = [tonemap(B.view(s['pos'], s['at'], s.get('fov', 60), 480, 270, 16) * X) for s in shots]
        if ims: save_img(np.concatenate(ims, 0), f'{src}/preview.jpg'); log('preview', f'{src}/preview.jpg')
        return

    meta = {'id': id, 'materials': D, 'tags': tags}
    W_ = glb.Writer(); hasd = np.array([bool(d.get('depth')) for d in D])
    knee = bc.get('knee', 6.0)

    def emit(g, mode):
        keyv = g.M.astype(np.int64) * 100000 + g.x['tag'] * 10 + g.x['det']; tk = keyv[g.I[:, 0]]
        for k in np.unique(tk):
            s = g.take(g.I[tk == k]); mi, tag, det = int(s.M[0]), int(s.x['tag'][0]), int(s.x['det'][0])
            at = {'POSITION': s.P, 'NORMAL': s.N, 'TEXCOORD_0': s.UV}
            if 'lm' in s.x: at['TEXCOORD_1'] = s.x['lm'].astype(np.float32)
            if 'L' in s.x: at['_LIGHT'] = (u8(s.x['L']), True); at['_LDIR'] = (u8(s.x['D'] * 0.5 + 0.5), True)
            if s.x['C'][:, :3].any() or (s.x['C'][:, 3] < 1).any(): at['_MASK'] = (u8(s.x['C']), True)
            if 'F' in s.x and s.x['F'].any(): at['_RECT'] = s.x['B']; at['_EDGE'] = s.x['F'].astype(np.float32)
            ex = {'m': mi, 'mode': mode}
            if tag: ex['tag'] = tags[tag - 1]
            if det: ex['detail'] = det
            W_.mesh(f'{mode}{len(W_.g["meshes"])}', at, s.I, extras=ex)

    def rects(g):
        if hasd[g.M].any(): g.x['B'], g.x['F'] = pom_rects(g, hasd, B)
        return g

    tris = 0
    if groups['lm']:
        gs = groups['lm']
        for i, g in enumerate(gs): g.x['isl'] = np.full(len(g.P), i)
        g = rects(cat(gs)); dens = bc.get('density', 24) * (0.5 if fast else 1)
        g, W, H = lmap.unwrap(g, dens, g.x['den'], bc.get('maxsize', 2048))
        rs = lmap.raster(g, W, H); t = time.time(); texel = np.linalg.norm(rs['Tu'], axis=1)
        P = rs['P'] + rs['fn'] * np.clip(texel * 0.05, 0.003, 0.03)[:, None]; J = np.c_[rs['Tu'] * 0.5, rs['Tv'] * 0.5]; J[rs['edge']] *= 0.3
        o = B.surface(P, rs['N'], J, spp=spp, dspp=16 if fast else 48, ao=1.0); log(f'lightmap {W}x{H}, {len(P)} texels, {time.time() - t:.0f}s')
        ys, xs = rs['ys'], rs['xs']; valid = o[:, 11] < 0.25
        if not valid.any(): valid[:] = True
        def img(v): a = np.zeros((H, W) + v.shape[1:], np.float32); a[ys, xs] = v; return a
        mask = img(valid.astype(np.float32)) > 0; cover = img(np.ones(len(ys), np.float32)) > 0
        Dl, Il, dv = o[:, 0:3] * X, o[:, 3:6] * X, o[:, 6:9] / np.maximum(o[:, 9:10], 1e-6)
        if valid.sum() > 64:
            Pv, Nv = rs['P'][valid].astype(np.float32), rs['N'][valid].astype(np.float32)
            tx = np.maximum(np.linalg.norm(rs['Tu'][valid], axis=1), np.linalg.norm(rs['Tv'][valid], axis=1)).astype(np.float32); tx = np.clip(tx, 0.01, 4 * np.median(tx))
            Jn = lmap.neighbours(Pv, Nv, tx, 32 if len(Pv) < 400000 else 20)
            Il[valid] = lmap.wfilter(lmap.wfilter(lmap.despeckle(Il[valid], Jn, 3.0), Pv, Nv, Jn, tx * 3), Pv, Nv, Jn, tx * 3); dv[valid] = lmap.wfilter(dv[valid], Pv, Nv, Jn, tx * 2)
        prep = lambda a: lmap.fill(img(a), mask)
        Ii = baker.denoise(prep(Il)); Di = prep(Dl); Di = Di * 0.4 + baker.denoise(Di) * 0.6
        dvi = baker.denoise(np.clip(prep(dv), -1, 1), directional=True)
        Ei = rolloff(np.maximum(Di + Ii, 0), knee); near = ndimage.binary_dilation(cover, iterations=4)
        enc = enc_hdr(Ei); enc[~near] = enc_hdr(np.median(Ei[mask], 0)); save_img(enc, f'{tmp}/lm.webp', 92)
        half = lambda a: cv2.resize(a, (max(4, W // 2), max(4, H // 2)), interpolation=cv2.INTER_AREA)
        dd = dvi * 0.5 + 0.5; dd[~near] = 0.5; save_img(half(dd), f'{tmp}/lmdir.webp', 85)
        aux = np.dstack([prep(o[:, 10]) if sun else np.zeros((H, W), np.float32), prep(o[:, 12]), prep(o[:, 13])]); aux[~near] = 0.5
        if sun: aux[..., 0] = np.where(near, ndimage.grey_dilation(aux[..., 0], size=(5, 5)), 0.5)  # a generous mask for the real-time shadow map
        save_img(half(aux), f'{tmp}/lmaux.webp', 85)
        meta['lightmap'] = {'e': 'lm.webp', 'dir': 'lmdir.webp', 'aux': 'lmaux.webp', 'size': [W, H]}
        g.x['lm'] = g.x['lm'] / [W, H]; emit(g, 'lm'); tris += len(g.I)
    if groups['vl']:
        g = rects(cat(groups['vl'])); sp, sn, inv, c = light_points(g.P, g.N, bc.get('vcell', 0.12), bc.get('vmax', 150000) // (3 if fast else 1)); t = time.time()
        o = B.surface(sp + sn * 0.012, sn, spp=spp // 2 + 16, dspp=24); o = fix_invalid(sp, sn, o, o[:, 11] > 0.3)
        V = np.c_[rolloff((o[:, 0:3] + o[:, 3:6]) * X, knee), o[:, 10], o[:, 6:9] / np.maximum(o[:, 9:10], 1e-6)]
        if len(sp) > 8:
            F = np.c_[sp, sn * c]; d, j = cKDTree(F).query(np.c_[g.P, g.N * c], k=6, workers=-1)
            w = np.exp(-(d / (c * 1.2)) ** 2) + 1e-5; w /= w.sum(1, keepdims=True); Vv = (V[j] * w[..., None]).sum(1)
        else: Vv = V[inv]
        log(f'{len(sp)} vertex samples, {time.time() - t:.0f}s')
        g.x['L'] = np.c_[enc_hdr(Vv[:, :3]), Vv[:, 3]]; g.x['D'] = np.c_[Vv[:, 4:7], np.zeros(len(Vv))]; emit(g, 'vl'); tris += len(g.I)
    for mode in ('pr', 'none'):
        if groups[mode]: g = rects(cat(groups[mode])); emit(g, mode); tris += len(g.I)

    # ---- instances, each with one probe sample
    ibuf = []
    for (key, mi, det), it in inst.items():
        p = it['p']; Ms = np.array(it['M']); c = (p['P'].min(0) + p['P'].max(0)) / 2; top = p['P'].max(0)[1]
        q = np.einsum('nij,j->ni', Ms[:, :3, :3], np.array([c[0], top, c[2]])) + Ms[:, :3, 3] + [0, 0.05, 0]
        o = B.probes(q, spp=96, dspp=16); sh = (o[:, 0:12] + o[:, 12:24]).reshape(-1, 4, 3) * X
        UV = p['UV'] / D[mi]['tile'] if D[mi].get('tile') else p['UV']
        rec = np.concatenate([Ms[:, :3, :].transpose(0, 2, 1).reshape(len(Ms), 12), sh.reshape(len(Ms), 12), o[:, 24:25]], 1).astype(np.float32)
        start = sum(len(r) for r in ibuf); ibuf.append(rec)
        ex = {'m': mi, 'mode': 'inst', 'first': start, 'count': len(Ms)}
        if det: ex['detail'] = det
        W_.mesh(f'inst{len(W_.g["meshes"])}', {'POSITION': p['P'].astype(np.float32), 'NORMAL': p['N'].astype(np.float32), 'TEXCOORD_0': UV.astype(np.float32)}, p['I'], extras=ex)
        tris += len(p['I']) * len(Ms)
    if ibuf: np.concatenate(ibuf).tofile(f'{tmp}/inst.bin'); meta['instances'] = 'inst.bin'

    # ---- probe volume, x fastest then y then z: c0, cx, cy, cz (rgb each) and sun visibility
    sh = (po[:, 0:12] + po[:, 12:24]).reshape(-1, 4, 3) * X
    np.concatenate([sh.reshape(-1, 12), po[:, 24:25]], 1).astype(np.float16).tofile(f'{tmp}/probes.bin')
    meta['probes'] = {'file': 'probes.bin', 'min': r3(vol[:3]), 'max': r3(vol[3:]), 'dims': dims.tolist()}

    # ---- reflections and sky
    refl = cfg.get('reflections') or [[float((r[0] + r[2]) / 2), 1.6, float((r[1] + r[3]) / 2)] for r in sorted(A.tolist(), key=lambda r: -(r[2] - r[0]) * (r[3] - r[1]))[:3]]
    meta['reflections'] = []
    for i, rp in enumerate(refl):
        pos = rp['pos'] if isinstance(rp, dict) else rp
        box = rp.get('box') if isinstance(rp, dict) else None
        if not cfg.get('reflections'): pos = free_spot(B, pos)
        if box is None and not wrap and bc.get('autoBox', True): box = room_box(B, pos)
        pano = clean_pano(B.pano(pos, 512, 256, 12 if fast else 32) * X); save_img(enc_hdr(pano), f'{tmp}/refl{i}.webp', 90)
        meta['reflections'].append({'file': f'refl{i}.webp', 'pos': r3(pos), **({'box': box} if box else {'open': 1})})
    if skybg is not None and cfg['sky'].get('show', True):
        w = cfg['sky'].get('width', 2048); bg = cv2.resize(skybg, (w, w // 2), interpolation=cv2.INTER_AREA) * X * cfg['sky'].get('showGain', 1.0)
        save_img(enc_hdr(bg), f'{tmp}/sky.webp', 92); meta['sky'] = 'sky.webp'
        if cfg['sky'].get('showGain', 1.0) != 1.0: meta['skyGain'] = cfg['sky']['showGain']  # chosen by hand: the renderer leaves it alone
        src_ = str(cfg['sky'].get('hdri') or cfg['sky'].get('name') or '')
        if not src_ and os.path.exists(f'{src}/CREDITS.md'): src_ = ' '.join(w for w in NIGHT_SKIES if w in open(f'{src}/CREDITS.md').read())  # the kit names its sky there
        if cfg['sky'].get('night', any(w in src_ for w in ('night', 'moonlit', 'kloppenheim_02', 'kloppenheim_07', 'dikhololo'))): meta['night'] = 1
    elif skyl is not None and skyl.ndim == 1: meta['skyColor'] = r3(skyl * X)
    if sun: meta['sun'] = {'dir': r3(sun['dir'], 4), 'color': r3(np.array(sun['color']) * X)}
    for d in D:
        if 'emit' in d: d['emit'] = r3(np.array(d['emit']) * (X if bc.get('exposeEmit', True) else 1))
    meta['lights'] = []
    for l in cfg.get('lights', []):
        if l.get('live') or l.get('bake') is False:
            c = lightc(l.get('color', 3000)) * l.get('power', 5) * X; q = {k: v for k, v in l.items() if k not in ('color', 'power')}
            if 'at' in l and 'dir' not in l: q['dir'] = r3(norm(np.array(l['at'], float) - l['pos']))
            meta['lights'].append({**q, 'color': r3(c)})
    meta['exposure'] = round(X, 4); meta['tris'] = int(tris)
    for k in ('layout', 'look', 'shots', 'fx', 'props', 'spawns', 'water', 'extra', 'audio', 'hide', 'wrap'):
        if k in cfg: meta[k] = cfg[k]

    W_.save(f'{src}/raw.glb')
    subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), f'{src}/raw.glb', f'{tmp}/geo.bin'], check=True)
    meta['geo'] = 'geo.bin'
    for f in ('CREDITS.md', 'extra'):  # hand-made files survive a rebake
        if os.path.isdir(f'{out}/{f}'): shutil.copytree(f'{out}/{f}', f'{tmp}/{f}')
        elif os.path.exists(f'{out}/{f}'): shutil.copy(f'{out}/{f}', f'{tmp}/{f}')
    shutil.rmtree(out, ignore_errors=True); shutil.copytree(tmp, out)
    os.makedirs(f'{GAME}/js/sets/data', exist_ok=True)
    open(f'{out}/data.js' if dest else f'{GAME}/js/sets/data/{id}.js', 'w').write('// Generated by tests/gravitys-rainbow/art/pipe/build.py\nexport default ' + json.dumps(meta, separators=(',', ':')) + ';\n')
    size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(out) for f in fs)
    log(f'{id}: {tris} tris, {len(W_.g["meshes"])} draws, {size / 1e6:.2f} MB (geometry {os.path.getsize(out + "/geo.bin") / 1e6:.2f}), {time.time() - t0:.0f}s')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('id'); ap.add_argument('--fast', action='store_true'); ap.add_argument('--preview', action='store_true'); ap.add_argument('--src')
    ap.add_argument('--out', help='write the baked set and its data.js here instead of into the game')
    a = ap.parse_args(); build(a.id, a.src or f'{WORK}/{a.id}', a.fast, a.preview, a.out)
