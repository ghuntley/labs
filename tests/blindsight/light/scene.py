"""Turns a bsgeo.Scene into what the path tracer needs: materials, lights, sky and sun."""
import os, sys, json, math, subprocess, re
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'core')); sys.path.insert(0, os.path.join(HERE, '..', 'art'))
import numpy as np, cv2
import bsgeo
from bsgeo import OUT, ROOT, WORK
import tracer as T

LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
GAME = os.path.join(ROOT, 'games/blindsight')


def srgb2lin(c):
    c = np.asarray(c, np.float32); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
def lin2srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)
def col(c, d=(1, 1, 1)):
    if c is None: return np.array(d, np.float32)
    return np.array(bsgeo.rgb(c)[:3], np.float32)
def kelvin(t):
    t = t / 100
    r = 255 if t <= 66 else 329.698727446 * ((t - 60) ** -0.1332047592)
    g = 99.4708025861 * math.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * ((t - 60) ** -0.0755148492)
    b = 255 if t >= 66 else 0 if t <= 19 else 138.5177312231 * math.log(t - 10) - 305.0447927307
    c = srgb2lin(np.clip([r, g, b], 0, 255) / 255); return c / c.max()
def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def r3(v, n=3): return [round(float(x), n) for x in v]


# ------------------------------------------------------------------ tables from the game
_game = None
def game():
    """Legacy surface colours and the looks of every place, read from the game's own modules."""
    global _game
    if _game is None:
        js = f"""import {{ ALBEDO, SKIES }} from '{GAME}/js/gfx/baked.js'; import {{ finish, GRAIN }} from '{GAME}/js/gfx/finish.js'; import {{ LOOKS }} from '{GAME}/js/looks.js';
        const S = {{}}; for (const n of [...Object.keys(ALBEDO), ...GRAIN, 'cloth2', 'gut', 'gut2', 'screen', 'windows', 'plain']) {{ const F = finish(n), a = ALBEDO[n] || ALBEDO[F.src];
          const g = a ? Math.min(1.8, Math.max(0.9, Math.sqrt(0.3 / (a[0] * .3 + a[1] * .6 + a[2] * .1)))) : 1; S[n] = {{ src: F.src, grain: F.grain, g, metal: F.metal, rough: F.rough, double: F.double }}; }}
        console.log(JSON.stringify({{ S, SKIES, LOOKS }}));"""
        _game = json.loads(subprocess.run(['node', '--input-type=module', '-e', js], check=True, capture_output=True, text=True).stdout)
    return _game

def look_of(id, variant=None):
    L = game()['LOOKS']; s = id.split('.')[0]
    return L.get(f'{s}.{variant}') or L.get(id) or L.get(s)


# ------------------------------------------------------------------ materials
NOLIT = {'emissive', 'unlit', 'backdrop', 'occluder'}

def desc_of(S, name, params):
    d = S.d.get('materials', {}).get(name, name)
    if params: d = {**({'surface': d} if isinstance(d, str) else d), **params}
    return d
def is_legacy(d): return isinstance(d, str) or (bool(d.get('surface')) and not d.get('family'))
def kind_of(d):
    if is_legacy(d):
        n = d if isinstance(d, str) else d['surface']
        return {'glow': 'emissive', 'lamp': 'emissive', 'pane': 'unlit', 'leaf': 'foliage'}.get(n, 'opaque')
    return d.get('kind') or 'opaque'


class Mats:
    def __init__(s, base, opts, env=None):
        s.base, s.o, s.env = base, opts, env or {}; s.mats, s.keys, s.texs, s.tk, s.info = [], {}, [], {}, []

    def path(s, f):
        for p in (f, os.path.join(OUT, f), os.path.join(s.base, f), os.path.join(s.base, os.path.basename(f))):
            if os.path.isfile(p): return p
        return None

    def image(s, f, size=64, srgb=True):
        from PIL import Image
        p = s.path(f)
        if not p: print(f'[bake] missing texture {f}'); return None
        im = Image.open(p).convert('RGBA').resize((size, size), Image.BOX)
        a = np.asarray(im, np.float32)[::-1] / 255  # v up
        if srgb: a = np.concatenate([srgb2lin(a[..., :3]), a[..., 3:]], -1)
        return a.copy()

    def tex(s, key, make):
        if key not in s.tk:
            a = make()
            if a is None: s.tk[key] = -1
            else: s.tk[key] = len(s.texs); s.texs.append(np.ascontiguousarray(a, np.float32))
        return s.tk[key]

    def get(s, d, tint=None, nocast=False, hasuv=True):
        """-> (index or -1, uses vertex colour)"""
        key = json.dumps([d, tint, nocast, hasuv], sort_keys=True)
        if key in s.keys: return s.keys[key]
        r = s._make(d, col(tint) if tint is not None else np.ones(3, np.float32), nocast, hasuv)
        s.keys[key] = r; return r

    def _add(s, alb, t=-1, em=(0, 0, 0), flags=0, op=1.0, rough=0.6, metal=0.0, etex=0, vc=False):
        alb = np.minimum(np.asarray(alb, float), 0.95)
        s.mats.append(T.bmat(alb, t, em, flags, op, rough, metal, etex)); return (len(s.mats) - 1, vc)

    def _make(s, d, tint, nocast, hasuv):
        ek = s.o.get('emit', 1.0)
        if is_legacy(d):
            n = d if isinstance(d, str) else d['surface']; c = tint * col(None if isinstance(d, str) else d.get('tint'))
            if n == 'glow': return s._add((0, 0, 0), -1, c * 3 * s.env.get('glowK', 1) * ek, T.M_NOSHADOW | T.M_TWO, etex=2, vc=True)
            if n == 'lamp': return s._add((0, 0, 0), -1, c * (0.3 + 1.5 * s.env.get('lamp', 1)) * ek, T.M_NOSHADOW | T.M_TWO, etex=2, vc=True)
            if n == 'pane': return s._add((0, 0, 0), -1, col(s.env.get('pane', 0x8090b0)) * s.env.get('paneK', 1) * 0.8 * ek, T.M_TWO)
            if n == 'leaf':
                t = s.tex('leaf', lambda: s.image('tex/foliage.webp', 128)); return s._add(c * 1.25, t, flags=T.M_TWO, op=0.8, vc=True)
            if n.startswith('scan'):
                t = s.tex(n, lambda: s.image(f'tex/{n}.webp', 256)); return s._add(c * 1.15, t, flags=T.M_TWO | (T.M_NOSHADOW if nocast else 0), vc=True)
            F = game()['S'].get(n) or game()['S']['plain']
            t = -1 if F['grain'] else s.tex(F['src'], lambda: s.image(f"tex/{F['src']}.webp"))
            em, etex = (0, 0, 0), 0
            if n in ('screen', 'windows'):
                e = s.image(f'tex/{n}_e.webp'); em = e[..., :3].mean((0, 1)) * (1.8 if n == 'screen' else 1.4) * ek
            flags = (T.M_TWO if F['double'] else 0) | (T.M_NOSHADOW if nocast else 0)
            return s._add(c * F['g'], t, em, flags, 1, min(1, F['rough'] * 0.7), F['metal'], etex, True)
        k = d.get('kind') or 'opaque'
        if k == 'occluder': return s._add(col(d.get('avg'), (0.3, 0.3, 0.3)), flags=T.M_TWO)
        if k in ('glass', 'decal'): return (-1, False)
        flags = T.M_TWO if d.get('doubleSide') or k in ('foliage', 'cutout') else 0
        vc = bool(d.get('vertexColors'))
        bk = d.get('bake', 1.0) * ek   # how much of the glow lights the set
        if k in ('emissive', 'unlit', 'backdrop'):
            e = col(d.get('emissive', d.get('color'))) * d.get('emissiveIntensity', 1)
            f = d.get('emissiveMap') or d.get('map'); t = s.tex(f, lambda: s.image(f)) if f and hasuv else -1
            if 'avg' in d: e = col(d['avg']) * (d.get('emissiveIntensity', 1) if k == 'emissive' else 1); t = -1
            if k == 'backdrop': return s._add((0, 0, 0), t, e * bk, T.M_SKY | T.M_TWO, etex=2 if vc else 1, vc=vc) if d.get('bake') else (-1, False)
            if d.get('additive') and not d.get('bake'): return (-1, False)
            vis = T.M_VISONLY if (k == 'unlit' and not d.get('bake')) or bk <= 0 else 0
            return s._add((0, 0, 0), t, e * (bk if bk > 0 else 1), T.M_TWO | T.M_NOSHADOW | vis, etex=2 if vc else 1, vc=vc)
        if d.get('additive'): return (-1, False)
        c = col(d.get('color')) * tint
        t = -1
        if 'avg' in d: c = col(d['avg']) * tint
        elif d.get('map'):
            t = s.tex(d['map'], lambda: s.image(d['map'], 128 if k in ('cutout', 'foliage') else 64))
            if t >= 0 and not hasuv: c = c * s.texs[t][..., :3].mean((0, 1)); t = -1
        rough, metal = d.get('roughness', 1 if d.get('ormMap') else 0.6), d.get('metalness', 1 if d.get('ormMap') else 0)
        if d.get('ormMap'):
            o = s.image(d['ormMap'], 32, False)
            if o is not None: rough *= float(o[..., 1].mean()); metal *= float(o[..., 2].mean())
        em = np.zeros(3)
        if d.get('emissive') is not None or d.get('emissiveMap'):
            em = col(d.get('emissive')) * d.get('emissiveIntensity', 1) * bk
            if d.get('emissiveMap'):
                e = s.image(d['emissiveMap'], 64)
                if e is not None: em = em * e[..., :3].mean((0, 1))
        op = 0.98 if k == 'cutout' else 0.75 if k == 'foliage' else min(1.0, d.get('opacity', 1.0))
        if k in ('cutout', 'foliage') and t < 0: op = 0.6
        if nocast: flags |= T.M_NOSHADOW
        return s._add(c, t, em, flags, op, rough, metal, 0, vc)


# ------------------------------------------------------------------ geometry
def mat4(m): return np.eye(4) if m is None else np.array(m, float).reshape(4, 4).T
def xform(P, N, M):
    R = M[:3, :3]; return P @ R.T + M[:3, 3], norm(N @ np.linalg.inv(R))
def areas(P, I): return 0.5 * np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1)


def variant(S, name):
    v = dict(S.d.get('variants', {}).get(name) or {}) if name != 'default' or 'default' in S.d.get('variants', {}) else {}
    lights = []
    for l in v.get('lights') or S.d.get('lights') or []:
        k = v.get('lightScale', 1); k = k if isinstance(k, (int, float)) else k.get(l.get('group', ''), 1)
        l = {**l, 'intensity': l.get('intensity', 10) * k, **(v.get('set', {}).get(l.get('id')) or {})}
        if l['intensity'] > 0: lights.append(l)
    return dict(name=name, raw=v, lights=lights, sun=v['sun'] if 'sun' in v else S.d.get('sun'), sky=v['sky'] if 'sky' in v else S.d.get('sky'),
                hide=set(v.get('hide') or []), show=set(v.get('show') or []), opts={**(S.d.get('bake') or {}), **(v.get('bake') or {})})

def present(p, V):
    if p.get('only') and V['name'] not in p['only'] and p.get('tag') not in V['show']: return False
    return not (p.get('tag') and p['tag'] in V['hide'])


class World:
    """Every triangle that blocks or bounces light in one variant."""
    def __init__(s, S, V, mats):
        s.mats = mats; P, N, UV, C, I, M = [], [], [], [], [], []; off = 0
        cap = V['opts'].get('maxTris', 6e6); total = 0
        for p in S.d['pieces']:
            if not present(p, V) or p.get('lit') == 'none' and not p.get('cast'): continue
            m = S.meshes[p['mesh']]
            if not len(m.idx): continue
            nocast = p.get('shadow') is False or p.get('cast') is False
            hasuv = 'uv' in m.a
            got = [mats.get({'kind': 'occluder'} if p.get('lit') == 'occluder' else desc_of(S, n, q), p.get('tint'), nocast, hasuv) for n, q in m.materials]
            mi = np.array([g[0] for g in got]); vc = np.array([g[1] for g in got])
            idx, mt = m.idx, m.mat
            Ms = [mat4(x) for x in p['matrices']] if p.get('matrices') else [mat4(p.get('matrix'))]
            if m.lods and len(idx) * len(Ms) > 400000: idx, mt = m.lods[-1]
            keep = mi[mt] >= 0; idx, mt = idx[keep], mt[keep]
            if not len(idx): continue
            total += len(idx) * len(Ms)
            if total > cap and p.get('matrices'): continue
            uv = m.a['uv'][:, :2] if hasuv else np.zeros((len(m.pos), 2))
            c = np.ones((len(m.pos), 3))
            if 'col' in m.a and vc.any():
                use = np.zeros(len(m.pos), bool); use[idx[vc[mt]].ravel()] = True; c[use] = m.a['col'][use, :3]
            for X in Ms:
                wp, wn = xform(m.pos, m.a['nrm'], X)
                P.append(wp); N.append(wn); UV.append(uv); C.append(c); I.append((idx[:, ::-1] if np.linalg.det(X[:3, :3]) < 0 else idx) + off); M.append(mi[mt]); off += len(wp)
        if not P:  # an empty set still traces
            P, N, UV, C, I, M = [np.array([[0, -1e4, 0], [1, -1e4, 0], [0, -1e4, 1.]])], [np.tile([0, 1, 0.], (3, 1))], [np.zeros((3, 2))], [np.ones((3, 3))], [np.array([[0, 2, 1]])], [np.array([mats.get({'kind': 'occluder'})[0]])]
        s.P, s.N, s.UV, s.C, s.I, s.M = (np.concatenate(a) for a in (P, N, UV, C, I, M)); s.amat = np.array(mats.mats, np.float32)

    def emitters(s, cell=1.0, maxn=250, near=None, minflux=0.03):
        """Glowing triangles become area lights, so that they light the set without noise."""
        em = s.amat[:, 4:7]; fl = s.amat[:, 7].astype(int)
        on = (em.max(1) > 0) & ((fl & (T.M_VISONLY | T.M_SKY)) == 0)
        sel = np.nonzero(on[s.M])[0]
        if not len(sel): return []
        Tr = s.I[sel]; A, B, C = s.P[Tr[:, 0]], s.P[Tr[:, 1]], s.P[Tr[:, 2]]
        cr = np.cross(B - A, C - A); ar = np.linalg.norm(cr, axis=1) / 2; fn = cr / np.maximum(ar * 2, 1e-12)[:, None]; cen = (A + B + C) / 3
        mi = s.M[sel]; rad = em[mi].astype(float).copy()
        for j in np.unique(mi):
            w = mi == j; t = int(s.amat[j, 3]); et = s.amat[j, 11]
            if t >= 0 and et > 0:
                tx = s.mats.texs[t]; n = tx.shape[0]; acc = 0
                for bw in ((1 / 3, 1 / 3, 1 / 3), (0.6, 0.2, 0.2), (0.2, 0.6, 0.2), (0.2, 0.2, 0.6)):
                    uv = (s.UV[Tr[w]] * np.array(bw)[None, :, None]).sum(1) % 1.0
                    acc = acc + tx[(uv[:, 1] * (n - 0.01)).astype(int), (uv[:, 0] * (n - 0.01)).astype(int), :3]
                rad[w] *= acc / 4
            if et > 1.5: rad[w] *= s.C[Tr[w]].mean(1)
        ax = np.abs(fn).argmax(1); face = ax * 2 + (fn[np.arange(len(fn)), ax] > 0)
        while True:
            _, inv = np.unique(np.c_[np.floor(cen / cell).astype(int), face], axis=0, return_inverse=True); inv = inv.ravel()
            if inv.max() < maxn: break
            cell *= 1.4
        out = []; o = np.argsort(inv, kind='stable'); cuts = np.r_[0, np.nonzero(np.diff(inv[o]))[0] + 1, len(o)]
        for a, b in zip(cuts[:-1], cuts[1:]):
            q = o[a:b]; w = ar[q]; tot = w.sum()
            if tot < 1e-7: continue
            flux = (rad[q] * w[:, None]).sum(0)
            if flux.max() < minflux: continue
            c = (cen[q] * w[:, None]).sum(0) / tot; n = norm((fn[q] * w[:, None]).sum(0))
            if near is not None and (np.any(c < near[:3]) or np.any(c > near[3:])): continue
            u, v = T.perp(n); pts = np.concatenate([A[q], B[q], C[q]]) - c
            hu, hv = max(np.abs(pts @ u).max(), 0.02), max(np.abs(pts @ v).max(), 0.02)
            k = math.sqrt(min(1, tot / (4 * hu * hv))); hu *= k; hv *= k
            c = c + n * (0.03 + float(np.percentile(pts @ n, 90)))
            out.append(record(2, c, flux / (4 * hu * hv), float(np.clip(math.sqrt(flux.max() / 0.01), 1.5, 30)), n, u=u * hu, v=v * hv, keyw=0.5))
        s.amat[on, 7] = fl[on] | T.M_VISONLY
        return out

    def baker(s): return T.Baker(s.P, s.N, s.UV, s.I, s.M, s.amat, s.mats.texs, s.C)


# ------------------------------------------------------------------ lights
def record(t, p, c, rng, d=(0, -1, 0), rad=0.0, u=(0, 0, 0), co=0, v=(0, 0, 0), ci=0, flags=0, soft=0, clear=0, near=0, group=0, keyw=1.0):
    return [t, *map(float, p), *map(float, c), float(rng), *map(float, d), float(rad), *map(float, u), float(co), *map(float, v), float(ci), float(flags), float(soft), float(clear), float(near), float(group), float(keyw), 0., 0.]

def radians(a): return math.radians(a) if a > 1.6 else a

def compile_light(l, groups):
    t = {'point': 0, 'spot': 1, 'area': 2, 'rect': 2, 'tube': 3}.get(l.get('type', 'point'), 0)
    p = np.array(l['pos'], float); c = (kelvin(l['kelvin']) if 'kelvin' in l else col(l.get('color'))) * l['intensity']
    d = norm(l.get('dir') or (0, -1, 0)); rad = l.get('radius', 0.05 if t < 2 else 0.03 if t == 3 else 0)
    flags = (T.F_NOSHADOW if l.get('shadow') is False else 0) | (T.F_TWO if l.get('twoSided') else 0) | (0 if l.get('visible') is False else T.F_VIS)
    if l.get('mode') == 'mixed': flags |= T.F_INDIRECT
    if l.get('key') is False: flags |= T.F_NOKEY
    u = v = np.zeros(3); co = ci = soft = 0.; power = float(c.max())
    if t == 1:
        a = min(radians(l.get('angle', 0.6)), 1.55); pen = l.get('penumbra', 0.4)
        co, ci = math.cos(a), math.cos(a * (1 - max(pen, 0.02)))
    elif t == 0 and l.get('dir') is not None: soft = l.get('focus', 0.6)
    elif t == 2:
        sz = l.get('size', (1, 1)); w, h = (sz, sz) if np.isscalar(sz) else sz[:2]
        up = np.array(l.get('up') or ((0, 0, -1) if abs(d[1]) > 0.95 else (0, 1, 0)), float)
        if abs(norm(up) @ d) > 0.99: up = np.array((1, 0, 0.) if abs(d[0]) < 0.9 else (0, 0, 1.))
        ax = norm(np.cross(up, d)); ay = np.cross(d, ax); u, v = ax * w / 2, ay * h / 2; power *= w * h; rad = 0
    elif t == 3:
        if l.get('to') is not None: b = np.array(l['to'], float); u = (b - p) / 2; p = p + u
        else:
            ln = l.get('size', 1.0); ln = ln if np.isscalar(ln) else ln[0]; u = norm(l.get('up') or l.get('axis') or (1, 0, 0)) * ln / 2
        if l.get('dir') is not None: soft = l.get('focus', 0.8)
    rng = l.get('range') or float(np.clip(math.sqrt(max(power, 1e-6) / 0.005), 2, 60))
    g = groups.index(l['group']) + 1 if l.get('group') in groups else 0
    return record(t, p, c, rng, d, rad, u, co, v, ci, flags, soft, l.get('clear', 0), l.get('near', 0), g, 3.0 if l.get('key') is True else 1.0)


def key_record(r, src):
    """What the runtime needs to evaluate a light again (mirrors analytic() in trace.cpp)."""
    r = np.array(r); t = int(r[0]); c = r[4:7]; A = 4 * np.linalg.norm(np.cross(r[12:15], r[16:19])) if t == 2 else 0
    k = dict(t=t, p=r3(r[1:4]), c=r3(c * (A if t == 2 else 1), 4), r=round(float(r[7]), 2), n=round(float(A * 0.3 + 1e-3 if t == 2 else max(r[11] ** 2, r[23] ** 2, 0.01)), 4))
    if t in (1, 2) or r[21] > 0: k['d'] = r3(r[8:11])
    if t == 0 and r[21] > 0: k['f'] = round(float(r[21]), 2)
    if t == 1: k['k'] = r3([r[15], r[19]], 4)
    if t == 2 and int(r[20]) & T.F_TWO: k['two'] = 1
    if t == 3:
        k['u'] = r3(r[12:15])
        if r[21] > 0: k['f'] = round(float(r[21]), 2)
    if r[24]: k['g'] = int(r[24]) - 1
    if src:
        if src.get('id') is not None: k['id'] = src['id']
        if 'volumetric' in src: k['vol'] = float(src['volumetric'])
        if src.get('key') is True: k['w'] = 3
    return k


# ------------------------------------------------------------------ sky
def dirs(w, h):
    u = (np.arange(w) + 0.5) / w; v = (np.arange(h) + 0.5) / h; ph, th = np.meshgrid((u - 0.5) * 2 * np.pi, v * np.pi)
    return np.dstack([np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)]).astype(np.float32)
def solid(w, h):
    th = (np.arange(h) + 0.5) / h * np.pi; return (np.sin(th) * (np.pi / h) * (2 * np.pi / w))[:, None].astype(np.float32)
def gradient(top, hor, bot, w=256, h=128):
    y = dirs(w, h)[..., 1:2]
    return np.where(y > 0, hor + (top - hor) * np.clip(y, 0, 1) ** 0.6, hor + (bot - hor) * np.clip(-y, 0, 1) ** 0.5).astype(np.float32)
def up_irr(img):
    h, w = img.shape[:2]; return (img * (solid(w, h) * np.maximum(dirs(w, h)[..., 1], 0))[..., None]).sum((0, 1))

def load_rgb(f):
    from PIL import Image
    return np.asarray(Image.open(f).convert('RGB'), np.float32) / 255

def look_env(o):
    """Sun and sky of a look from looks.js, as the game lights with them."""
    info = game()['SKIES'].get(o.get('sky')); az = o.get('az', 0.8); el = o.get('el', info['el'] if info else 0.6); gain = o.get('gain', 1)
    tint = col(o.get('tint')); power = o.get('power', 2.6)
    if o.get('sun') is not None: sc = col(o['sun'])
    elif info: sc = col(info['sun']) * 0.65 + 0.35
    else: sc = np.ones(3, np.float32)
    lel = max(el, o.get('minEl', 0.16)); sd = [math.cos(az) * math.cos(lel), math.sin(lel), math.sin(az) * math.cos(lel)]
    hor = col(info['hor']) * tint * gain if info else col(o.get('hor'), (0, 0, 0)); zen = col(info['zen']) * tint * gain if info else col(o.get('zen'), (0, 0, 0))
    hor2, zen2 = col(o.get('hor'), hor), col(o.get('zen'), zen); gnd = col(o.get('ground'), hor * 0.35)
    w, h = 256, 128; D = dirs(w, h)
    f = os.path.join(OUT, f"tex/sky_{o.get('sky')}.webp")
    if info and os.path.exists(f):
        im = load_rgb(f) ** 2 * 6; im = np.minimum(cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA), 5)
        rot = az - (info['u'] - 0.5) * 2 * math.pi; im = np.roll(im, int(round(rot / (2 * math.pi) * w)), 1) * tint * gain
        im = np.where(D[..., 1:2] < -0.04, gnd, im)
    else: im = gradient(zen2, hor2, gnd, w, h)
    f = os.path.join(OUT, f"tex/env_{o.get('ibl')}.webp")
    if o.get('ibl') and os.path.exists(f):
        e = np.roll(load_rgb(f) ** 2 * 12, int(round(az / (2 * math.pi) * 256)), 1); base = (hor2 * 0.6 + zen2 * 0.4) * 0.7 + gnd * 0.3; k = o.get('iblK', 0.75)
        im = im * (1 - k) + base * e * k
    return dict(dir=sd, color=sc, intensity=power * o.get('sunK', 1)), (im * o.get('amb', 1)).astype(np.float32)


def load_hdr(name, mats):
    import fetch
    p = mats.path(name)
    if not p:
        a = fetch.HDRI.get(name) or fetch.PROBES.get(name) or name
        p = fetch.get(fetch.files(a)['hdri']['1k']['hdr']['url'], f'{fetch.CACHE}/{a}/1k.hdr')
    os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
    im = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    if im is None: raise RuntimeError(f'cannot read {p}')
    im = im[..., 2::-1].astype(np.float32)
    if im.max() > 255 and not p.endswith(('.hdr', '.exr')): im /= 65535
    return cv2.resize(im, (512, 256), interpolation=cv2.INTER_AREA)


def build_env(S, V, mats):
    """-> (sun dict or None, sky image or None, whether the sun came from the game's look)"""
    sun, sky, fromlook = V['sun'], V['sky'], False
    look = V['opts'].get('env') or (sky.get('look') if isinstance(sky, dict) else None)
    if isinstance(sun, str): look, sun = sun, None
    if isinstance(sky, str): look, sky = sky, None
    auto = not S.d.get('indoor', True) and sun is None and sky is None and V['opts'].get('autoEnv', True)
    if look or auto:
        o = look_of(look or S.d['id'], None if look else V['name'])
        if o is None and look: raise RuntimeError(f'no look {look}')
        if o:
            ls, li = look_env(o)
            if sun is None: sun = ls; fromlook = True
            if sky is None: sky = {'img': li}
            elif 'img' not in sky and not any(k in sky for k in ('zenith', 'horizon', 'hdri')): sky = {**sky, 'img': li}
    img = None
    if sky:
        k = sky.get('intensity', 1.0); tint = col(sky.get('tint'))
        if 'img' in sky: img = sky['img']
        elif sky.get('hdri'):
            img = load_hdr(sky['hdri'], mats); w = img.shape[1]; D = dirs(w, img.shape[0])
            l = img @ LUM; med = np.median(l[:len(l) // 2]); thr = max(med * 40, 1e-3)
            if sky.get('extractSun', True) and l.max() > thr * 2:
                c = D[np.unravel_index(l.argmax(), l.shape)]; near = (D @ c) > math.cos(math.radians(6))
                ring = ((D @ c) > math.cos(math.radians(10))) & ~near; base = np.median(img[ring], 0)
                ex = np.maximum(img - base, 0) * near[..., None]; E = (ex * solid(w, len(l))[..., None]).sum((0, 1))
                img = np.where(near[..., None], np.minimum(img, base * 1.5), img)
            else: c, E = None, 0
            ref = float((up_irr(img) + (E * max(c[1], 0.2) if c is not None else 0)) @ LUM)
            g = math.pi / max(ref, 1e-6) if sky.get('normalize', True) else 1.0
            turn = sky.get('rotate', 0.0)
            if c is not None and sun is not None and 'rotate' not in sky:   # line the photograph up with the authored sun
                sd = norm(sun['dir']); turn = math.atan2(sd[2], sd[0]) - math.atan2(c[2], c[0])
            img = np.roll(img, int(round(turn / (2 * math.pi) * w)), 1) * g
            if c is not None and sun is None:
                cs, sn = math.cos(turn), math.sin(turn); sun = dict(dir=[c[0] * cs - c[2] * sn, c[1], c[0] * sn + c[2] * cs], color=list(E * g * k * tint), intensity=1.0)
            if sky.get('ground') is not None:
                q = np.clip(-D[..., 1:2] * 8, 0, 1); img = img * (1 - q) + col(sky['ground']) * q
        else:
            z = col(sky.get('zenith'), (0.3, 0.4, 0.6)); hz = col(sky.get('horizon'), z); img = gradient(z, hz, col(sky.get('ground'), hz * 0.35))
        img = (img * k * tint).astype(np.float32)
    if sun:
        c = col(sun.get('color')) * sun.get('intensity', 3.0)
        sun = dict(d=norm(sun['dir']), c=c, ang=sun.get('angle', 0.012), look=fromlook) if c.max() > 0 else None
    return sun, img
