"""Bakes the light of a bsgeo.Scene in place. See README.md.
  python tests/blindsight/light/bake.py <set.bin> [--variant v | --all] [--quality draft|final] [--preview [out.jpg]]
"""
import os, sys, json, math, time, argparse, glob, copy, hashlib, gzip, struct
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
import scene as SC
from scene import bsgeo, OUT, WORK, LUM, norm, r3, col, desc_of, kind_of, is_legacy, mat4, xform, areas
from pack import Pack, TYPES
import tracer as T
import lmap

QUALITY = {
    'draft': dict(density=8, maxsize=1024, spp=32, dspp=12, cell=0.15, points=20000, vcell=0.8, probes=4000, vspp=96, refl=128, rspp=8, bounces=3),
    'final': dict(density=16, maxsize=2048, spp=160, dspp=40, cell=0.08, points=60000, vcell=0.6, probes=9000, vspp=320, refl=256, rspp=24, bounces=4),
}
def log(*a): print('[bake]', *a, flush=True)


# ------------------------------------------------------------------ encoding
TOP = (2 ** 12 - 1) / 255
def scale_for(E):
    m = float(np.percentile(E.max(-1), 99.5)) * 1.5 if E.size else 1.0
    return max(m, 0.05) / TOP
def enc(E, s): return np.clip(np.log2(1 + np.maximum(E, 0) / s * 255) / 12, 0, 1)
def u8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
def delta8(a):
    a = np.asarray(a).astype(np.int64).reshape(len(a), -1)
    return (np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)).T & 0xff).astype(np.uint8).ravel()
def save_img(a, path, q=90):
    from PIL import Image
    im = Image.fromarray(a if a.dtype == np.uint8 else u8(a)); im.save(path, quality=q, method=4, exact=True); return os.path.getsize(path)
def pack_sh(pk, name, sh):
    s = scale_for(sh[:, 0]); c0 = np.maximum(sh[:, 0], 1e-5)
    pk.add(name + '.c', delta8(u8(enc(sh[:, 0], s))))
    pk.add(name + '.d', delta8(np.round(np.clip(sh[:, 1:] / c0[:, None] / 2, -1, 1).reshape(len(sh), 9) * 127)))
    return s


# ------------------------------------------------------------------ geometry stage
def remap(m, vm, I):
    o = bsgeo.Mesh(m.pos[vm], I, mat=m.mat, materials=m.materials, sockets=m.sockets, meta=m.meta, **{k: v[vm] for k, v in m.a.items()})
    return o

def classify(S, p, o):
    lit = p.get('lit', 'auto')
    m = S.meshes[p['mesh']]
    if lit in ('none', 'occluder') or not len(m.idx): return 'none'
    ks = [kind_of(desc_of(S, n, q)) for n, q in m.materials]
    used = [ks[i] for i in np.unique(m.mat)]
    if all(k in SC.NOLIT for k in used): return 'none'
    if p.get('matrices'): return 'volume'
    if lit != 'auto': return lit
    if o.get('volumeOnly'): return 'volume'
    if p.get('tag') and (p.get('moves') or p['tag'] in o.get('moving', []) or str(p['tag']).startswith('sway')): return 'volume'
    if any(k in ('cutout', 'foliage', 'glass', 'decal') for k in used): return 'vertex'
    P, _ = xform(m.pos, m.a['nrm'], mat4(p.get('matrix')))
    ext = np.sort(np.ptp(P, 0)); A = areas(P, m.idx).sum(); dens = len(m.idx) / max(A, 1e-6)
    if len(m.idx) > o.get('maxMapTris', 60000): return 'vertex'
    if ext[1] > 0.5 and A > 0.6 and dens < 500: return 'map'
    if ext[2] > 3 and ext[1] > 0.25 and dens < 250: return 'map'
    return 'vertex'


def unwrap(S, which, Q, o):
    """Adds uv1 to the meshes of the listed pieces. Returns (W, H) or None."""
    import xatlas
    items, total = [], 0.0
    for i in which:
        p = S.d['pieces'][i]; m = S.meshes[p['mesh']]; P, N = xform(m.pos, m.a['nrm'], mat4(p.get('matrix')))
        k = float(p.get('density', 1.0)); c = P.mean(0)
        items.append((i, ((P - c) * k).astype(np.float32), N.astype(np.float32), m.idx.astype(np.uint32))); total += areas(P, m.idx).sum() * k * k
    maxsize = o.get('maxSize', Q['maxsize']); dens = o.get('density', Q['density'])
    if total * dens ** 2 / 0.6 > maxsize ** 2: dens *= math.sqrt(maxsize ** 2 / (total * dens ** 2 / 0.6))
    for _ in range(6):
        at = xatlas.Atlas()
        for _, P, N, I in items: at.add_mesh(P, I, N)
        co = xatlas.ChartOptions(); co.max_iterations = 1; co.normal_deviation_weight = 2.0
        po = xatlas.PackOptions(); po.texels_per_unit = dens; po.padding = 3; po.bilinear = True; po.blockAlign = True; po.resolution = 0
        at.generate(co, po)
        if at.atlas_count == 1 and max(at.width, at.height) <= maxsize: break
        dens *= 0.9 * min(1, maxsize / max(at.width, at.height)) if at.atlas_count == 1 else 0.7
    W, H = at.width, at.height; W2, H2 = (W + 15) // 16 * 16, (H + 15) // 16 * 16
    for j, (i, *_r) in enumerate(items):
        p = S.d['pieces'][i]; m = S.meshes[p['mesh']]; vm, I, uv = at.get_mesh(j); vm = vm.astype(np.int64); I = I.astype(np.int64).reshape(-1, 3)
        uv = uv * [W / W2, H / H2]
        if len(I) != len(m.idx): raise RuntimeError(f'unwrap changed triangle count of {p["mesh"]}')
        # xatlas keeps triangle order; make sure each corner still names the same vertex
        if not (vm[I] == m.idx).all():
            for r in (1, 2):
                J = np.roll(I, r, 1)
                if (vm[J] == m.idx).all(): I = J; break
            else: raise RuntimeError(f'unwrap reordered {p["mesh"]}')
        out = remap(m, vm, I); out.a['uv1'] = uv.astype(np.float64)
        if m.lods:
            _, chart = at.get_mesh_vertex_assignment(j)
            copies = {}
            for n, v in enumerate(vm): copies.setdefault(int(v), []).append(n)
            for li, lm in m.lods:
                J = np.zeros_like(li)
                for t, tri in enumerate(li):
                    cs = [copies.get(int(v)) for v in tri]
                    if any(c is None for c in cs):
                        J = None; break
                    best = None
                    for a in cs[0]:
                        pick = [next((x for x in c if chart[x] == chart[a]), None) for c in cs]
                        if None not in pick: best = pick; break
                    J[t] = best or [c[0] for c in cs]
                if J is None: out.lods = []; log(f'{p["mesh"]}: coarser levels dropped, they use vertices the full mesh lacks'); break
                out.lods.append((J, lm))
        S.meshes[p['mesh']] = out
    log(f'unwrapped {len(items)} pieces, {total:.0f} m2 at {dens:.1f} texels/m -> {W2}x{H2}')
    return [W2, H2]


def prepare(S, Q, force=False):
    o = S.d.get('bake') or {}
    have = S.d.get('lit')
    if have and not force and len(have['modes']) == len(S.d['pieces']): return False
    modes = [classify(S, p, o) for p in S.d['pieces']]
    seen = set()
    for i, p in enumerate(S.d['pieces']):
        if modes[i] != 'map': continue
        if p['mesh'] in seen or any(q['mesh'] == p['mesh'] and modes[j] != 'map' for j, q in enumerate(S.d['pieces'])):
            n = f'{p["mesh"]}~{i}'; S.meshes[n] = S.meshes[p['mesh']].copy(); p['mesh'] = n
        seen.add(p['mesh'])
    which = [i for i, m in enumerate(modes) if m == 'map']
    size = unwrap(S, which, Q, o) if which else None
    for i, p in enumerate(S.d['pieces']):
        m = S.meshes[p['mesh']]
        # legacy surfaces are split and reshaped when loaded; this lets their vertices find their light again
        if modes[i] == 'vertex' and any(is_legacy(desc_of(S, n, q)) for n, q in m.materials): m.a['bsv'] = np.arange(len(m.pos), dtype=float)[:, None]
    used = {p['mesh'] for p in S.d['pieces']}
    S.meshes = {k: v for k, v in S.meshes.items() if k in used}
    S.d['lit'] = dict(modes=''.join({'map': 'm', 'vertex': 'v', 'volume': 'o', 'none': 'n'}[m] for m in modes), size=size)
    S.d['baked'] = {}
    return True


def save_set(S, path, extra):
    def keep(pk):
        for k, (a, sc) in extra.items():
            pk.add(k, a)
            if sc is not None: pk.meta.setdefault('scale', {})[k] = sc
    S.save(path, keep)


def load_set(path):
    head, v = bsgeo.load(path); S = bsgeo.Scene.load(path)
    keys = {d['key'] for d in head['meshes'].values()}
    raw = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]
    R = {b: a for a, b in TYPES.items()}; extra = {}
    for k, (t, off, c) in head['views'].items():
        if k.split('.')[0] in keys and k.split('.', 1)[-1] in ('pos', 'idx', *head['meshes'][next(m for m, d in head['meshes'].items() if d['key'] == k.split('.')[0])]['attrs']): continue
        extra[k] = (np.frombuffer(raw, '<' + R[t], c, 8 + n + off).copy(), head.get('scale', {}).get(k))
    return S, extra


# ------------------------------------------------------------------ finishing helpers
def fix_invalid(P, N, o, bad):
    if not bad.any() or bad.all(): return o
    good = np.nonzero(~bad)[0]; F = np.c_[P, N * 0.3]
    d, j = cKDTree(F[good]).query(F[bad], k=min(4, len(good))); j = np.asarray(j).reshape(bad.sum(), -1); d = np.asarray(d).reshape(bad.sum(), -1)
    w = 1 / (d + 0.02); w /= w.sum(1, keepdims=True); o = o.copy(); o[bad] = (o[good[j]] * w[..., None]).sum(1); return o

def smooth_pts(P, N, V, r, k=8):
    if len(P) < 4: return V
    F = np.c_[P, N * r]; d, j = cKDTree(F).query(F, k=min(k, len(P)), workers=-1)
    w = np.exp(-(d / r) ** 2) * np.clip((N[j] * N[:, None]).sum(2), 0, 1) ** 2 + 1e-6; w /= w.sum(1, keepdims=True)
    return (V[j] * w[..., None]).sum(1)

def rolloff(E, knee):
    if not knee: return E
    l = E @ LUM; over = np.maximum(l - knee, 0)
    f = np.where(l > knee, (knee + over / (1 + over / (knee * 2.5))) / np.maximum(l, 1e-6), 1.0)
    return E * f[..., None]

def dirvec(o): return o[:, 6:9] / np.maximum(o[:, 9:10], 1e-6)


def light_points(P, N, cell, maxn):
    while True:
        ax = np.abs(N).argmax(1); face = ax * 2 + (N[np.arange(len(N)), ax] > 0)
        _, inv, cnt = np.unique(np.c_[np.floor(P / cell + 0.5).astype(np.int64), face], axis=0, return_inverse=True, return_counts=True); inv = inv.ravel()
        if len(cnt) <= maxn: break
        cell *= 1.25
    k = len(cnt); sp = np.zeros((k, 3)); sn = np.zeros((k, 3)); np.add.at(sp, inv, P); np.add.at(sn, inv, N); sp /= cnt[:, None]; sn = norm(sn)
    d = np.linalg.norm(P - sp[inv], axis=1) - 0.2 * cell * (N * sn[inv]).sum(1)
    o = np.lexsort((d, inv)); first = o[np.r_[0, np.nonzero(np.diff(inv[o]))[0] + 1]]
    return P[first], sn, inv, cell


def box6(b):
    if b is None: return None
    if isinstance(b, dict):
        if 'min' in b: return np.r_[b['min'], b['max']].astype(float)
        return np.array([b['x0'], b.get('y0', 0), b['z0'], b['x1'], b.get('y1', b.get('h', 4)), b['z1']], float)
    b = np.array(b, float).ravel()
    if len(b) == 4: return np.array([b[0], 0, b[1], b[2], 5, b[3]])
    return b


def volume_box(S, W, o):
    b = box6(o.get('volume')) if o.get('volume') is not None else box6(S.d.get('bounds'))
    if b is not None: return b
    pts = []
    for p in S.d['pieces']:
        if p.get('lit') in ('occluder', 'none'): continue
        m = S.meshes[p['mesh']]
        if not len(m.pos) or all(kind_of(desc_of(S, n, q)) in ('backdrop', 'occluder') for n, q in m.materials): continue
        bb = m.bounds; c = np.array([[x, y, z] for x in bb[::3] for y in bb[1::3] for z in bb[2::3]])
        for X in (p.get('matrices') or [p.get('matrix')]): X = mat4(X); pts.append(c @ X[:3, :3].T + X[:3, 3])
    pts = np.concatenate(pts) if pts else W.P
    lo, hi = pts.min(0), pts.max(0)
    if not S.d.get('indoor', True):
        L = game_layout(S)
        if L and L.get('bounds'):
            g = L['bounds']; lo = np.array([g['x0'] - 3, max(lo[1], -2) if not L.get('ground') else min(L['ground']['y']) - 0.5, g['z0'] - 3]); hi = np.array([g['x1'] + 3, lo[1] + 8, g['z1'] + 3])
        else: hi = np.minimum(hi, lo + [80, 10, 80]) if (hi - lo).max() > 120 else hi
    return np.r_[lo, hi]

def game_layout(S):
    try:
        from_id = (S.d.get('bake') or {}).get('layout') or S.d['id']
        d = os.environ.get('BS_LAYOUT', '/tmp/bs-layout')
        if not os.path.isdir(d):
            import subprocess; subprocess.run(['node', os.path.join(SC.HERE, '../core/layout.mjs'), d], check=True, stdout=subprocess.DEVNULL)
        fs = [f'{d}/{from_id}.json', f'{d}/{from_id}.default.json'] + sorted(glob.glob(f'{d}/{from_id}.*.json'))
        for f in fs:
            if os.path.exists(f): return json.load(open(f))
    except Exception as e: log('no layout:', e)
    return None


# ------------------------------------------------------------------ one variant
class Job:
    def __init__(s, S, V, Q, base):
        s.S, s.V, s.Q, s.o = S, V, Q, V['opts']; o = s.o
        s.env = SC.look_of(o.get('env') or S.d['id'], None if '.' in S.d['id'] else V['name']) or {}
        s.mats = SC.Mats(base, o, s.env); s.W = SC.World(S, V, s.mats)
        s.vol = volume_box(S, s.W, o)
        live = [l for l in V['lights'] if l.get('mode') != 'dynamic']
        for l in live:
            if (l.get('flicker') or l.get('pulse')) and not l.get('group'): l['group'] = str(l.get('id'))
        s.groups = list(o.get('groups', []))
        for l in sorted(live, key=lambda l: not l.get('live')):
            if (l.get('flicker') or l.get('pulse') or l.get('live')) and l.get('group') and l['group'] not in s.groups and l.get('mode') != 'mixed': s.groups.append(l['group'])
        if len(s.groups) > 3: log(f'only three animated groups are kept; {s.groups[3:]} stay steady')
        s.groups = s.groups[:3]
        s.src = live; L = [SC.compile_light(l, s.groups) for l in live]
        reach = o.get('emitReach', 10)
        auto = s.W.emitters(o.get('emitCell', 1.0), o.get('maxEmitters', 250), np.r_[s.vol[:3] - reach, s.vol[3:] + reach], o.get('minFlux', 0.03)) if o.get('autoLight', True) else []
        s.B = B = s.W.baker()
        if auto:
            A = np.array(auto); h = B.cast(A[:, 1:4], A[:, 8:11], 0.2); auto = [l for l, r in zip(auto, h) if r[1] < 0]
        s.L = L + auto
        s.sun, s.sky = SC.build_env(S, V, s.mats)
        if s.sky is not None: B.sky(s.sky)
        if s.sun: B.sun(s.sun['d'], s.sun['c'], s.sun['ang'])
        B.opts(o.get('bounces', Q['bounces']), o.get('clamp', 40), o.get('bounce', 1.0), col(o.get('ambient'), (0, 0, 0)))
        lo = np.minimum(s.vol[:3], np.maximum(s.W.P.min(0), s.vol[:3] - 50)); hi = np.maximum(s.vol[3:], np.minimum(s.W.P.max(0), s.vol[3:] + 50))
        B.lights(s.L, np.r_[lo, hi], 3.0)
        log(f'{V["name"]}: {len(s.W.I)} tris, {len(L)} lights + {len(auto)} from glowing surfaces, sun {"yes" if s.sun else "no"}, sky {"yes" if s.sky is not None else "no"}')
        if not s.L and not s.sun and s.sky is None and 'ambient' not in o: log('WARNING: nothing lights this set')

    # ---- volume
    def volume(s):
        o, Q = s.o, s.Q; ext = np.maximum(s.vol[3:] - s.vol[:3], 0.5); cell = o.get('cell', Q['vcell']); cap = o.get('maxProbes', Q['probes'])
        while np.prod(np.maximum(2, np.ceil(ext / cell))) > cap: cell *= 1.1
        dims = np.maximum(2, np.ceil(ext / cell).astype(int)); dims[1] = max(dims[1], 3); cs = ext / dims
        ax = [s.vol[i] + (np.arange(dims[i]) + 0.5) * cs[i] for i in range(3)]
        Z, Y, X = np.meshgrid(ax[2], ax[1], ax[0], indexing='ij'); gp = np.c_[X.ravel(), Y.ravel(), Z.ravel()]
        t = time.time(); sp = s.B.relax(gp, float(cs.min()) * 0.3)
        r = s.B.probes(sp, spp=o.get('vspp', Q['vspp']), dspp=32)
        bad = r[:, 25] > 0.2
        if bad.mean() > 0.9: bad = np.zeros(len(r), bool)
        keys = s.B.keys(sp, 12) if s.L else np.tile(np.array([[-1, 0]] * 4, np.float32), (len(sp), 1, 1))
        if bad.any():
            good = np.nonzero(~bad)[0]; _, j = cKDTree(gp[good]).query(gp[bad]); keys[bad] = keys[good[j]]
        s.dims, s.cs, s.gp, s.sp, s.bad, s.keys = dims, cs, gp, sp, bad, keys
        s.pr = fix_invalid(gp, np.zeros_like(gp), r, bad)
        log(f'volume {tuple(int(d) for d in dims)} ({cs.max():.2f} m) in {time.time() - t:.1f}s')

    def exposure(s):
        r = s.pr; E = (r[:, 0:3] + r[:, 12:15]) @ LUM
        if s.sun: E = E + r[:, 24] * float(s.sun['c'] @ LUM) * 0.25
        ok = ~s.bad
        if s.S.d.get('indoor', True):
            low = ok & (s.gp[:, 1] < s.vol[1] + 3.0)
            if low.sum() > 20: ok = low
        e = E[ok] if ok.any() else E; e = e[e > 1e-4] if (e > 1e-4).sum() > 8 else e
        s.level = float(math.exp(np.mean(np.log(np.maximum(e, 1e-4)))) * 0.5 + np.percentile(e, 75) * 0.5) if len(e) else 0.5
        x = s.o.get('exposure', 1.0)
        if x == 'auto':
            lo, hi = s.o.get('exposureRange', (0.1, 10)); x = float(np.clip(s.o.get('target', 0.6) / max(s.level, 1e-4), lo, hi))
        s.X = float(x) * s.o.get('exposureK', 1.0); s.knee = s.o.get('knee', 8.0)
        log(f'mean irradiance {s.level:.3f}, exposure {s.X:.2f}')

    def group_share(s):
        """Each group's share of the direct light around every probe; bounced light is assumed to follow it."""
        if not s.groups: return
        shp = (int(s.dims[2]), int(s.dims[1]), int(s.dims[0])); r = s.pr[:, 27:31].reshape(*shp, 4).copy(); r[s.bad.reshape(shp)] = 0
        f = ndimage.gaussian_filter(r, (1.5, 1.5, 1.5, 0)).reshape(-1, 4); whole = r.reshape(-1, 4).sum(0) + 1e-6
        f = f + whole / whole[3] * 1e-3; s.gshare = f[:, :3] / f[:, 3:]; s.gtree = cKDTree(s.gp)

    def share(s, o, P):
        if not s.groups: return np.zeros((len(o), 3), np.float32)
        _, j = s.gtree.query(P); il = o[:, 3:6] @ LUM; tot = np.maximum(o[:, 17] + il, 1e-5)
        return np.clip((o[:, 14:17] + s.gshare[j] * il[:, None]) / tot[:, None], 0, 1)

    # ---- lightmap
    def lightmap(s, G):
        rs = G['rs']; Q = s.Q; t = time.time()
        sel = np.array([SC.present(s.S.d['pieces'][i], s.V) for i in G['owner']])[rs['t']]
        texel = np.linalg.norm(rs['Tu'], axis=1); eps = np.clip(texel * 0.05, 0.003, 0.03)[:, None]
        P = rs['P'] + rs['fn'] * eps; J = np.c_[rs['Tu'] * 0.5, rs['Tv'] * 0.5]; J[rs['edge']] *= 0.3
        o = np.zeros((len(P), 20), np.float32); o[:, 11] = 1
        o[sel] = s.B.surface(P[sel], rs['N'][sel], J[sel], spp=s.o.get('spp', Q['spp']), dspp=Q['dspp'], ao=s.o.get('aoRadius', 0.6))
        log(f'lightmap {int(sel.sum())} texels in {time.time() - t:.1f}s')
        W, H = rs['W'], rs['H']; ys, xs = rs['ys'], rs['xs']
        valid = o[:, 11] < 0.25
        if not valid.any(): valid = sel if sel.any() else np.ones(len(o), bool)
        def img(v):
            a = np.zeros((H, W) + v.shape[1:], np.float32); a[ys, xs] = v; return a
        mask = img(valid.astype(np.float32)) > 0; cover = img(np.ones(len(ys), np.float32)) > 0
        D, Ind, dv = o[:, 0:3] * s.X, o[:, 3:6] * s.X, dirvec(o).copy()
        share = s.share(o, rs['P'])
        if valid.sum() > 64:
            Pv, Nv = rs['P'][valid].astype(np.float32), rs['N'][valid].astype(np.float32)
            tx = np.maximum(np.linalg.norm(rs['Tu'][valid], axis=1), np.linalg.norm(rs['Tv'][valid], axis=1)).astype(np.float32); tx = np.clip(tx, 0.01, 4 * np.median(tx))
            if 'J' not in G or G.get('nJ') != len(Pv): G['J'] = lmap.neighbours(Pv, Nv, tx, 40 if len(Pv) < 400000 else 24); G['nJ'] = len(Pv)
            Jn = G['J']; Ind = Ind.copy()
            Ind[valid] = lmap.wfilter(lmap.wfilter(lmap.despeckle(Ind[valid], Jn, 3.0), Pv, Nv, Jn, tx * 2.5), Pv, Nv, Jn, tx * 2.5)
            dv[valid] = lmap.wfilter(dv[valid], Pv, Nv, Jn, tx * 2)
        prep = lambda a: lmap.fill(a, mask)
        Ind = T.denoise(prep(img(Ind))); D = prep(img(D)); D = D * 0.4 + T.denoise(D) * 0.6
        dv = T.denoise(np.clip(prep(img(dv)), -1, 1), directional=True)
        E = rolloff(np.maximum(D + Ind, 0), s.knee)
        a = np.clip(cv2.GaussianBlur(prep(img(o[:, 10] if s.sun else o[:, 12])), (0, 0), 0.7), 0, 1)
        near = ndimage.binary_dilation(cover, iterations=4)
        def flat(a):
            sm = cv2.resize(a, (W // 8, H // 8), interpolation=cv2.INTER_AREA); mk = cv2.resize(near.astype(np.float32), (W // 8, H // 8), interpolation=cv2.INTER_AREA) > 0.3
            f = lmap.pushpull(sm, mk).repeat(8, 0).repeat(8, 1)[:H, :W]
            return np.where(near[..., None] if a.ndim == 3 else near, a, f)
        half = lambda a: cv2.resize(a, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
        out = dict(E=flat(E), D=np.dstack([half(flat(dv)) * 0.5 + 0.5, half(flat(a))]))
        if s.groups: out['G'] = half(flat(prep(img(share))))
        return out

    # ---- vertex light
    def vertices(s, G):
        if not len(G['vp']): return None
        t = time.time(); Q = s.Q; P, N, cell = G['vp'], G['vn'], G['vcell']
        o = s.B.surface(P + N * 0.012, N, spp=s.o.get('spp', Q['spp']) // 2 + 16, dspp=max(12, Q['dspp'] // 2), ao=s.o.get('aoRadius', 0.6))
        o = fix_invalid(P, N, o, o[:, 11] > 0.3)
        V = np.c_[o[:, 0:6], dirvec(o), o[:, 10] if s.sun else o[:, 12], s.share(o, P)]
        F = smooth_pts(P, N, V, cell * 1.3)
        E = rolloff(((V[:, :3] * 0.5 + F[:, :3] * 0.5) + F[:, 3:6]) * s.X, s.knee)
        log(f'{len(P)} vertex samples in {time.time() - t:.1f}s')
        return dict(E=E, D=F[:, 6:9], A=V[:, 9] * 0.5 + F[:, 9] * 0.5, G=F[:, 10:13])

    # ---- reflections
    def probe_spots(s):
        P = s.S.d.get('probes') or []
        out = []
        for p in P:
            if p.get('only') and s.V['name'] not in p['only']: continue
            b = box6(p.get('box')); out.append(dict(pos=np.array(p['pos'], float), box=b))
        if out or s.o.get('reflections') is False: return out if s.o.get('reflections') is not False else []
        cap = s.o.get('maxReflections', 8); good = np.nonzero(~s.bad & (s.pr[:, 26] > 0.4))[0]
        if not len(good): good = np.arange(len(s.gp))
        gp = s.gp[good]
        def snap(c, lo, hi):
            ins = np.all((gp >= lo) & (gp <= hi), 1); q = gp[ins] if ins.any() else gp; fr = s.pr[good, 26]; fr = fr[ins] if ins.any() else fr
            return q[np.argmin(np.linalg.norm(q - c, axis=1) - 0.5 * np.minimum(fr, 3))]
        if not s.S.d.get('indoor', True):
            c = (s.vol[:3] + s.vol[3:]) / 2; c[1] = s.vol[1] + 2.5; return [dict(pos=snap(c, s.vol[:3], s.vol[3:]), box=None)]
        L = game_layout(s.S); boxes = []
        if L:
            for r in L.get('rooms') or []: boxes.append(np.array([r['x0'], 0, r['z0'], r['x1'], r.get('h') or L.get('ceil') or 3, r['z1']], float))
            for z in L.get('zones') or []:
                if 'r' in z: b = np.array([z['x'] - z['r'], 0, z['z'] - z['r'], z['x'] + z['r'], L.get('ceil') or 3.5, z['z'] + z['r']])
                else: b = np.array([z['x0'], 0, z['z0'], z['x1'], L.get('ceil') or 3.2, z['z1']], float)
                if L.get('drum') and b[3] - b[0] > 9 and b[5] - b[2] > 20: b = np.array([-7.5, 0, b[2], 7.5, 14, b[5]])
                c = (b[:3] + b[3:]) / 2
                if (b[3] - b[0]) * (b[5] - b[2]) > 12 and not any(np.all((c[[0, 2]] > q[[0, 2]]) & (c[[0, 2]] < q[[3, 5]])) for q in boxes): boxes.append(b)
        if not boxes: boxes = [s.vol.copy()]
        boxes.sort(key=lambda b: -(b[3] - b[0]) * (b[5] - b[2]))
        for b in boxes[:cap]:
            c = (b[:3] + b[3:]) / 2; c[1] = b[1] + min(1.6, (b[4] - b[1]) / 2); p = snap(c, b[:3], b[3:])
            out.append(dict(pos=p, box=s.fit_box(p, b)))
        return out

    def fit_box(s, p, b):
        """Grow or shrink a guessed box to the walls around the probe."""
        b = b.copy(); D, ax = [], []
        for a in range(3):
            for sg in (-1, 1):
                for i in (-0.3, 0, 0.3):
                    for j in (-0.3, 0, 0.3):
                        d = np.zeros(3); d[a] = sg; d[(a + 1) % 3] = i; d[(a + 2) % 3] = j; D.append(norm(d)); ax.append((a, sg))
        D = np.array(D); h = s.B.cast(np.tile(p, (len(D), 1)), D, 60)
        for k in range(6):
            a, sg = ax[k * 9]; q = slice(k * 9, k * 9 + 9); hit = h[q, 1] >= 0
            if hit.sum() < 4: continue
            dist = float(np.percentile((h[q, 0] * np.abs(D[q, a]))[hit], 75))
            b[a + (3 if sg > 0 else 0)] = p[a] + sg * max(dist, 0.5)
        return b

    def reflections(s):
        spots = s.probe_spots()
        if not spots: return None
        t = time.time(); w = s.o.get('reflectionSize', s.Q['refl']); bands, meta = [], []
        tree = cKDTree(s.gp)
        for sp in spots:
            im = s.B.pano(sp['pos'], w, w // 2, s.Q['rspp']) * s.X
            im = T.denoise(np.minimum(im, 200)); im = np.maximum(im, 0)
            # tame pinpoints so that rough reflections stay calm
            lim = max(float(np.percentile(im @ LUM, 99)) * 4, 8.0); l = im @ LUM; im = im * np.minimum(1, lim / np.maximum(l, 1e-6))[..., None]
            _, j = tree.query(sp['pos']); r = s.pr[j]; ref = float(((r[0:3] + r[12:15]) @ LUM) * s.X)
            if s.sun: ref += float(r[24] * (s.sun['c'] @ LUM) * s.X) * 0.25
            bands.append(lmap.prefilter(im.astype(np.float32)))
            m = dict(pos=r3(sp['pos']), ref=round(max(ref, 1e-3), 4))
            if sp['box'] is not None: m['box'] = r3(sp['box'], 2)
            meta.append(m)
        log(f'{len(spots)} reflection probes in {time.time() - t:.1f}s')
        return np.concatenate(bands, 0), meta, w

    def preview(s, path, cams=None, X=None):
        cams = cams or s.o.get('cams')
        if not cams:
            L = game_layout(s.S); cams = []
            if L and L.get('marks'):
                ms = list(L['marks'].values()); a = ms[0]; b = max(ms, key=lambda m: (m['x'] - a['x']) ** 2 + (m['z'] - a['z']) ** 2)
                ya, yb = a.get('y', 0) + a.get('eye', 1.6), b.get('y', 0) + 1.3
                if (a['x'] - b['x']) ** 2 + (a['z'] - b['z']) ** 2 > 0.25: cams.append([[a['x'], ya, a['z']], [b['x'], yb, b['z']]]); cams.append([[b['x'], yb + 0.3, b['z']], [a['x'], ya - 0.3, a['z']]])
                else: cams.append([[a['x'], ya, a['z']], [a['x'] + math.sin(a.get('yaw', 0)), ya, a['z'] + math.cos(a.get('yaw', 0))]])
            if not cams:
                c = (s.vol[:3] + s.vol[3:]) / 2; e = (s.vol[3:] - s.vol[:3]) * 0.4; cams = [[c + e * [1, 0, 1], c], [c - e * [1, 0, 1], c]]
        ims = [s.B.view(c[0], c[1], c[2] if len(c) > 2 else 70, 640, 360, 32) for c in cams[:6]]
        if X is None:
            x = s.o.get('exposure', 1.0); X = float(np.clip(0.12 / max(np.mean([i.mean() for i in ims]), 1e-4), 0.1, 10)) if x == 'auto' else float(x)
        k = s.env.get('exp', 1.3) if s.o.get('previewExposure') is None else s.o['previewExposure']
        def tm(x): x = x * X * k / 0.6 * 0.72; return SC.lin2srgb(np.clip(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0, 1))
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True); save_img(np.concatenate([tm(T.denoise(i)) for i in ims], 0), path, 88); log('preview', path)


def geometry(S, Q):
    """Sample positions shared by every variant."""
    o = S.d.get('bake') or {}; modes = S.d['lit']['modes']; G = dict(vmap={})
    P, N, I, UV, own, off = [], [], [], [], [], 0; VP, VN, spans = [], [], []; vo = 0
    for i, p in enumerate(S.d['pieces']):
        if modes[i] not in 'mv': continue
        m = S.meshes[p['mesh']]; M = mat4(p.get('matrix')); wp, wn = xform(m.pos, m.a['nrm'], M)
        if modes[i] == 'm':
            lit = np.array([kind_of(desc_of(S, n, q)) not in SC.NOLIT for n, q in m.materials])[m.mat]
            idx = m.idx[lit]
            P.append(wp); N.append(wn); UV.append(m.a['uv1']); I.append(idx + off); own.append(np.full(len(idx), i)); off += len(wp)
        else:
            # sample a little inside each vertex's own faces, so that corners do not sit in the next wall
            cen = wp[m.idx].mean(1); acc = np.zeros_like(wp); cnt = np.zeros(len(wp))
            for k in range(3): np.add.at(acc, m.idx[:, k], cen); np.add.at(cnt, m.idx[:, k], 1)
            to = acc / np.maximum(cnt, 1)[:, None] - wp; l = np.linalg.norm(to, axis=1, keepdims=True)
            sp = np.where(cnt[:, None] > 0, wp + to / np.maximum(l, 1e-9) * np.minimum(l * 0.5, 0.02), wp)
            VP.append(sp); VN.append(wn); spans.append((i, vo, len(wp))); vo += len(wp)
    if P:
        W, H = S.d['lit']['size']; G['owner'] = np.concatenate(own)
        G['rs'] = lmap.raster(np.concatenate(P), np.concatenate(N), np.concatenate(I), np.concatenate(UV) * [W, H], W, H)
    G['vp'] = np.zeros((0, 3))
    if VP:
        A, B = np.concatenate(VP), np.concatenate(VN); L = S.d['lit']
        sp, sn, inv, cell = light_points(A, B, L.get('vcell') or o.get('vertexCell', Q['cell']), L.get('vmax') or o.get('maxPoints', Q['points']))
        G.update(vp=sp, vn=sn, vcell=cell, vinv=inv, vmap={i: (a, n) for i, a, n in spans})
        if 'vix' not in L:
            # which sample each vertex reads is the same in every variant, so it is stored once in the set
            L.update(vcell=o.get('vertexCell', Q['cell']), vmax=o.get('maxPoints', Q['points']), vix={str(i): [a, n] for i, a, n in spans}, vn=len(sp))
            d = np.diff(inv.astype(np.int64), prepend=0); z = ((d << 1) ^ (d >> 63)).astype(np.uint32)
            G['vix'] = np.ascontiguousarray(z.view(np.uint8).reshape(-1, 4)[:, :3].T).ravel()
        elif L['vn'] != len(sp): raise RuntimeError('vertex samples changed; rerun with --rewrap')
    return G


def write(job, G, base, rel):
    """Writes <base>.lit.bin and its images. `rel` is the same stem as the runtime will ask for it."""
    S, X, o = job.S, job.X, job.o; stem = os.path.basename(base)
    for f in glob.glob(glob.escape(base) + '_l*.webp'): os.remove(f)
    pk = Pack(kind='bake', ver=2, id=S.d['id'], variant=job.V['name'], gain=o.get('gain', 1.0), spec=o.get('spec', 1.0), level=round(job.level * X, 4), exposure=round(X, 4), indoor=bool(S.d.get('indoor', True)))
    M = pk.meta; M['lightmaps'] = []; M['bind'] = {}; size = 0
    def img(a, suf, q):
        nonlocal size; size += save_img(a, f'{base}_{suf}.webp', q); return f'{rel}_{suf}.webp'
    modes = S.d['lit']['modes']
    if 'rs' in G:
        R = job.lightmap(G); s = scale_for(R['E'])
        lm = dict(map=img(enc(R['E'], s), 'lm', o.get('webp', 90)), dir=img(R['D'], 'ld', 85), scale=round(s, 6))
        if 'G' in R: lm['grp'] = img(R['G'], 'lg', 80)
        M['lightmaps'].append(lm)
        for i, p in enumerate(S.d['pieces']):
            if modes[i] == 'm' and SC.present(p, job.V): M['bind'][i] = dict(map=0)
    R = job.vertices(G)
    if R is not None:
        s = scale_for(R['E']); q = lambda a, b: np.minimum(255, (np.round(np.clip(a, 0, 1) * (255 / b)) * b)).astype(np.uint8)
        E, D, A, Gr = q(enc(R['E'], s), 2), q(R['D'] * 0.5 + 0.5, 8), q(R['A'], 8 if job.sun else 255), q(R['G'], 8)
        allv = np.concatenate([E, A[:, None], D, Gr if job.groups else Gr[:, :0]], 1)
        for i, (a, n) in G['vmap'].items():
            if SC.present(S.d['pieces'][i], job.V): M['bind'][i] = dict(v=[a, n])
        pk.add('vl', delta8(allv)); M['vertex'] = dict(n=len(allv), w=allv.shape[1], scale=round(s, 6), ix=1)
    # volume
    r = job.pr; shp = (int(job.dims[2]), int(job.dims[1]), int(job.dims[0]))
    ind = ndimage.gaussian_filter((r[:, 0:12] * X).reshape(*shp, 12), (0.6, 0.6, 0.6, 0)).reshape(-1, 4, 3); dr = r[:, 12:24].reshape(-1, 4, 3) * X
    if job.knee:
        c0 = ind[:, 0] + dr[:, 0]; f = (rolloff(c0, job.knee).sum(1) / np.maximum(c0.sum(1), 1e-6))[:, None, None]; ind, dr = ind * f, dr * f
    V = M['volume'] = dict(min=r3(job.gp[0], 4), step=r3(job.cs, 5), dims=[int(d) for d in job.dims])
    V['i'] = pack_sh(pk, 'vi', ind); V['d'] = pack_sh(pk, 'vd', dr)
    if job.sun: pk.add('vs', u8(r[:, 24]))
    if job.groups:
        il = r[:, 0:3] @ LUM; tot = np.maximum(r[:, 30] + il, 1e-5); pk.add('vg', u8((r[:, 27:30] + job.gshare * il[:, None]) / tot[:, None]))
    # keys: only the lights some probe chose
    K = job.keys; used = sorted({int(k) for k in K[..., 0].ravel() if k >= 0}); ix = {k: n for n, k in enumerate(used)}
    recs = []
    for k in used:
        l = list(job.L[k]); l[4:7] = [c * X for c in l[4:7]]; recs.append(SC.key_record(l, job.src[k] if k < len(job.src) else None))
    M['keys'] = recs
    if recs:
        ki = np.vectorize(lambda k: ix.get(int(k), 0))(K[..., 0]); kv = u8(np.where(K[..., 0] >= 0, np.maximum(K[..., 1], 0.02), 0))
        pk.add('ki', ki.T.copy(), 'u1' if len(recs) < 256 else 'u2'); pk.add('kv', kv.T.copy())
    if job.groups:
        M['groups'] = []
        for g in job.groups:
            ls = [l for l in job.src if l.get('group') == g]; f = next((l['flicker'] for l in ls if l.get('flicker')), None); pu = next((l['pulse'] for l in ls if l.get('pulse')), None)
            M['groups'].append({k: v for k, v in dict(name=g, flicker=f, pulse=pu, ids=[l.get('id') for l in ls], tag=next((l['tag'] for l in ls if l.get('tag')), None)).items() if v is not None})
    if job.sun: M['sun'] = dict(dir=r3(job.sun['d'], 4), color=r3(job.sun['c'] * X, 4), look=job.sun['look'])
    M['live'] = [l.get('id') for l in job.V['lights'] if l.get('mode') in ('mixed', 'dynamic')]
    R = job.reflections()
    if R:
        A, meta, w = R; s = scale_for(A.reshape(-1, 3)) * 2; M['probes'] = dict(map=img(enc(A, s), 'lp', 88), scale=round(s, 6), w=w, list=meta)
    if o.get('runtime'): M['runtime'] = o['runtime']
    pk.save(base + '.lit.bin'); size += os.path.getsize(base + '.lit.bin'); log(f'{stem}: {size / 1e3:.0f} kB')
    return rel + '.lit.bin'


def signature(S, V):
    return hashlib.sha1(json.dumps([V['lights'], V['sun'], V['sky'], V['opts'], [SC.present(p, V) for p in S.d['pieces']]], sort_keys=True, default=str).encode()).hexdigest()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('set', nargs='+'); ap.add_argument('--variant', '-v', action='append'); ap.add_argument('--all', action='store_true', help='bake every variant (the default)')
    ap.add_argument('--quality', '-q', default='final', choices=list(QUALITY)); ap.add_argument('--preview', '-p', nargs='?', const='', help='render path-traced previews only')
    ap.add_argument('--cam', action='append', help='x,y,z,tx,ty,tz[,fov] for --preview'); ap.add_argument('--rewrap', action='store_true', help='discard the lightmap layout and every earlier bake')
    ap.add_argument('--set', dest='over', action='append', default=[], metavar='key=json', help='override a bake option')
    a = ap.parse_args(argv); Q = QUALITY[a.quality]
    for path in a.set:
        if not os.path.exists(path): path = os.path.join(OUT, path)
        path = os.path.abspath(path); t0 = time.time(); S, extra = load_set(path)
        over = {}
        for kv in a.over:
            k, v = kv.split('=', 1)
            try: over[k] = json.loads(v)
            except ValueError: over[k] = v
        names = list(dict.fromkeys(['default'] + list(S.d.get('variants') or {})))
        todo = a.variant or names
        for n in todo:
            if n not in names: sys.exit(f'no variant {n}; have {names}')
        def var(n):
            V = SC.variant(S, n); V['opts'] = {**V['opts'], **over}; return V
        stem = path[:-4] if path.endswith('.bin') else path
        if a.preview is not None:
            cams = [[list(map(float, c.split(',')))[:3], list(map(float, c.split(',')))[3:6]] + list(map(float, c.split(',')))[6:] for c in a.cam] if a.cam else None
            for n in (a.variant or ['default']):
                out = a.preview or os.path.join(WORK, 'preview', f'{os.path.basename(stem)}.{n}.jpg')
                if a.preview and len(todo if a.variant else [0]) > 1: out = out.replace('.jpg', f'.{n}.jpg')
                Job(S, var(n), Q, os.path.dirname(path)).preview(out, cams)
            continue
        if prepare(S, Q, a.rewrap):
            save_set(S, path, extra); S, extra = load_set(path)
        rel = os.path.relpath(stem, os.path.abspath(OUT))
        if S.d.get('baked') and 'vix' not in S.d['lit'] and 'v' in S.d['lit']['modes'] and a.variant: print('[bake] older vertex format; rebaking every variant'); todo = names
        G = geometry(S, Q); baked = S.d.setdefault('baked', {}); sigs = {}
        if 'vix' in G: extra['lit.vix'] = (G['vix'], None)
        for n in names:
            if n in baked and n not in todo: sigs.setdefault(signature(S, var(n)), baked[n])
        for n in todo:
            V = var(n); share = V['raw'].get('share')
            if share:
                if share not in baked: sys.exit(f'{n} shares {share}, which is not baked yet')
                baked[n] = baked[share]; continue
            sg = signature(S, V)
            if sg in sigs: baked[n] = sigs[sg]; log(f'{n}: same light as {sigs[sg]}'); continue
            job = Job(S, V, Q, os.path.dirname(path)); job.volume(); job.exposure(); job.group_share()
            suf = '' if n == 'default' else '.' + n
            baked[n] = sigs[sg] = write(job, G, stem + suf, rel + suf)
            save_set(S, path, extra)
        save_set(S, path, extra); log(f'done in {time.time() - t0:.0f}s')


if __name__ == '__main__': main()
