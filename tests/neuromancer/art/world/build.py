# Builds sets: author -> unwrap -> bake -> export.
# blender -b --python build.py -- <set>[:variant] ...     (or plain python when the set needs no Blender)
import sys, os, time, math, json, pickle, importlib, glob, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
import scene, kit, surf, baker, lmap, sky, export, geo
from scene import Set, compile_light
from mesh import Geo2, flatten, concat, clean, light_points, lod
from geo import norm, subdivide, MODES

SETS = {}   # id -> dict(fn, variants={variant: build})
def world(id, variants=None, share=None):
    """Register a set builder f(s: Set). share: {variant: buildName} lets variants reuse one geometry build."""
    def w(f): SETS[id] = dict(fn=f, share=share or {}); return f
    return w
def load_sets():
    sys.modules.setdefault('build', sys.modules[__name__])
    for f in sorted(glob.glob(os.path.join(HERE, 'sets', '*.py'))):
        if not os.path.basename(f).startswith('_'): importlib.import_module('sets.' + os.path.basename(f)[:-3])

LUMW = np.array([0.2126, 0.7152, 0.0722], np.float32)
def log(*a): print('[build]', *a, flush=True)

VL_MODES = {'cut', 'leaf', 'glass', 'decal', 'water', 'mirror'}
NOLIGHT = {'emit', 'win', 'facade', 'screen', 'add', 'back', 'flick', 'pulse'}

# ------------------------------------------------------------------ geometry stage
def classify(p):
    d = surf.resolve(p.mat); mode = d['mode']
    if mode == 'hide' or mode == 'sky': return 'hide'
    if p.grp: return 'vl'
    if p.lod and mode not in NOLIGHT: return 'vl'
    if mode in NOLIGHT: return 'nl'
    if p.lit in ('lm', 'vl', 'nl', 'pr'): return {'pr': 'vl'}.get(p.lit, p.lit)
    if mode in VL_MODES: return 'vl'
    lo, hi = p.mesh.bounds(); ext = np.sort(hi - lo); area = p.mesh.area()
    # broad, simple surfaces take lightmaps; small or intricate ones take vertex light
    dens = len(p.mesh.I) / max(area, 1e-6)
    if ext[1] > 0.5 and area > 0.6 and dens < 400: return 'lm'
    if ext[2] > 3 and ext[1] > 0.25 and dens < 200: return 'lm'
    return 'vl'

def pom_rects(g):
    """For silhouette parallax: per-vertex UV rectangle of each flat rectangular face, and which sides are open."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    hasd = np.array([bool(surf.info(s['t']).get('d')) and s['tile'] for s in g.surfs])
    B = np.zeros((g.nv, 4), np.float32); F = np.zeros(g.nv, np.uint8)
    if not hasd.any(): return B, F
    I = g.I; P = g.P.astype(np.float64)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); ar = np.linalg.norm(fn, axis=1); fn /= np.maximum(ar, 1e-12)[:, None]
    # regions: triangles connected through shared vertices with the same plane
    _, wid = geo.weld(P, 1e-4)
    e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); et = np.tile(np.arange(len(I)), 3)
    G = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(g.nv, g.nv)); _, comp = connected_components(G, directed=False)
    tc = comp[I[:, 0]]
    # welded edge -> triangles, to judge convexity
    we = np.sort(wid[e], 1); key = we[:, 0].astype(np.int64) * (wid.max() + 1) + we[:, 1]
    o = np.argsort(key); ks = key[o]; same = np.nonzero(ks[1:] == ks[:-1])[0]
    ta, tb = et[o[same]], et[o[same + 1]]
    cen = P[I].mean(1)
    pairs = {}
    for j, (a, b) in enumerate(zip(ta, tb)):
        k = o[same[j]]
        pairs.setdefault(tc[a], []).append((a, b, k)); pairs.setdefault(tc[b], []).append((b, a, k))
    order = np.argsort(tc, kind='stable'); bounds = np.r_[0, np.nonzero(np.diff(tc[order]))[0] + 1, len(order)]
    for s0, s1 in zip(bounds[:-1], bounds[1:]):
        ts = order[s0:s1]; c = tc[ts[0]]
        if not hasd[g.S[I[ts[0], 0]]]: continue
        n0 = fn[ts[0]]
        if (fn[ts] @ n0).min() < 0.999: continue
        vs = np.unique(I[ts]); uv = g.UV[vs].astype(np.float64); lo, hi = uv.min(0), uv.max(0); ext = hi - lo
        if ext.min() < 1e-4: continue
        t = g.UV[I[ts]].astype(np.float64); ua = 0.5 * np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 2, 0] - t[:, 0, 0]) * (t[:, 1, 1] - t[:, 0, 1])).sum()
        if ua < 0.97 * ext[0] * ext[1]: continue
        # a side is open when every neighbour across it folds away (convex) 
        side = np.zeros(4); closed = np.zeros(4); tol = ext * 0.01 + 1e-4
        for a, b, k in pairs.get(c, []):
            if tc[b] == c: continue
            q = g.UV[e[k]].mean(0); L = np.linalg.norm(g.UV[e[k][0]] - g.UV[e[k][1]])
            dd = [abs(q[0] - lo[0]) / tol[0], abs(q[1] - lo[1]) / tol[1], abs(q[0] - hi[0]) / tol[0], abs(q[1] - hi[1]) / tol[1]]
            sd = int(np.argmin(dd))
            if dd[sd] > 1: continue
            convex = (cen[b] - cen[a]) @ n0 < -1e-4 and fn[b] @ n0 < 0.7
            (side if convex else closed)[sd] += L
        full = [ext[1], ext[0], ext[1], ext[0]]
        bits = sum(1 << i for i in range(4) if side[i] > 0.9 * full[i] and closed[i] < 0.05 * full[i])
        B[vs] = [*lo, *hi]; F[vs] = bits | 16
    return B, F


def geometry(S):
    groups = {'lm': [], 'vl': [], 'nl': [], 'hide': []}
    for p in S.parts: groups[classify(p)].append(p)
    out = dict(groups=[])
    gnames = sorted({p.grp for p in S.parts if p.grp} | {i.o['grp'] for i in S.insts if i.o.get('grp')})
    gi = {n: i + 1 for i, n in enumerate(gnames)}; out['groups'] = gnames
    # lightmapped
    if groups['lm']:
        cnt = [0]
        def ex(p):
            cnt[0] += 1; return dict(isl=np.int32(cnt[0]), lmk=np.float32(p.tag or 1.0), nopom=np.uint8(p.lit == 'lm' and len(p.mesh.I) > 2000 and (p.mesh.N @ p.mesh.N.mean(0)).std() > 1e-4))
        g = clean(flatten(groups['lm'], ex))
        t = time.time(); g, W, H = lmap.unwrap(g, S.density, g.x['lmk'], S.lmmax); log(f'unwrap {len(g.I)} tris -> {W}x{H} in {time.time() - t:.1f}s')
        g.x['pb'], g.x['pf'] = pom_rects(g)
        # smooth curved ground has no single plane to march through
        g.x['pf'][g.x['nopom'] > 0] = 32
        out['lm'] = (g, W, H)
    if groups['vl']:
        parts = []
        for p in groups['vl']:
            m = p.mesh; lo, hi = m.bounds()
            ext = (hi - lo).max(); md = surf.resolve(p.mat)['mode']
            if ext > S.cell * 3 and len(m.I) < 4000 and m.C is None and md not in NOLIGHT and md != 'water':
                m = subdivide(m, max(S.cell * (4 if md in ('decal', 'water', 'glass') else 2.5), ext / 40, getattr(S, 'subdiv', 0)))
            lvl = p.lod
            if getattr(S, 'wrap', 0) and not lvl and md != 'water':
                # on a track, small trim drops out at a distance and on weak devices
                e = np.sort(hi - lo); lvl = 2 if e[2] < 0.35 else 1 if e[2] < 1.0 or (e[1] < 0.12 and e[2] < 6) else 0
            parts.append(geo.Part(m, p.mat, p.lit, p.grp, lvl, p.tag))
        g = clean(flatten(parts, lambda p: dict(g=np.int32(gi.get(p.grp, 0)), lod=np.uint8(p.lod))))
        sp, sn, la, lw = light_points(g, S.cell, getattr(S, 'maxpts', 60000))
        g.x['la'], g.x['lw'] = la, lw.astype(np.float32); out['vl'] = (g, sp, sn)
    if groups['nl']:
        out['nl'] = clean(flatten(groups['nl'], lambda p: dict(lod=np.uint8(p.lod))))
    out['hide'] = flatten(groups['hide']) if groups['hide'] else None
    out['gi'] = gi
    return out

# ------------------------------------------------------------------ baking scene
class BakeScene:
    def __init__(s): s.P, s.N, s.UV, s.I, s.M = [], [], [], [], []; s.mats, s.mk, s.texs, s.tk = [], {}, [], {}; s.off = 0; s.emitters = []
    def tex(s, n):
        if n == 'plain': return -1
        if n not in s.tk:
            t = surf.small(n)[::-1].copy()  # baker samples with v down the rows; our v runs up
            s.tk[n] = len(s.texs); s.texs.append(t)
        return s.tk[n]
    def mat(s, d, emitk=1.0, vis=False, tint=None):
        c = np.array(d['c']) * (1 if tint is None else np.array(tint)); mode = d['mode']
        if mode in ('emit', 'screen', 'flick', 'pulse') and d.get('z', 0) > 0.5: vis = True
        if mode == 'add' and d.get('z', 0) > 0.5: return -1
        key = (d['t'], *np.round(c, 3), d['e'], mode, d['m'], vis, d['cast'], d['x'])
        if key in s.mk: return s.mk[key]
        t = s.tex(d['t']); info = surf.info(d['t']); flags = 0; op = 1.0; em = np.zeros(3); alb = c; etex = 0
        if mode == 'add' and d['e'] > 0 and d.get('castadd', True):
            s.mk[key] = len(s.mats); s.mats.append(baker.bmat((0, 0, 0), t, c * d['e'] * emitk * 2.0, baker.M_NOSHADOW, 1, 0.5, 0, 1)); return s.mk[key]
        if mode in ('glass', 'decal', 'add') or (mode == 'water' and d.get('y', 0) > 0): return s.mk.setdefault(key, -1)
        if mode in ('cut', 'leaf'): flags |= baker.M_TWO; op = 0.98 if mode == 'cut' else 0.75
        if mode == 'water': alb = c * 0.5 + 0.02; t = -1
        if mode == 'sky': flags |= baker.M_SKY; em = c * d['e']; etex = 1
        elif mode in ('win', 'facade'):
            em = c * d['e'] * d['x'] * (0.25 if mode == 'win' else 0.12) * emitk; alb = np.full(3, 0.03); t = -1
        elif mode == 'back': return s.mk.setdefault(key, -1)
        elif d['e'] > 0:
            em = c * d['e'] * emitk; etex = 1
            if mode in NOLIGHT: alb = np.zeros(3)
        if vis and em.any(): flags |= baker.M_VISONLY
        if not d['cast'] and mode not in ('hide', 'sky'):
            if em.any() and not vis: pass
            elif mode != 'water': flags |= baker.M_NOSHADOW
        s.mk[key] = len(s.mats); s.mats.append(baker.bmat(alb, t, em, flags, op, d['r'], max(d['m'], 0), etex)); return s.mk[key]
    def add(s, g, I=None, M=None, **k):
        I = g.I if I is None else I
        if not len(I): return
        mp = np.array([s.mat(d, **k) for d in g.surfs]); tm = mp[g.S[I[:, 0]]]; keep = tm >= 0
        P, N = g.P, g.N
        if M is not None:
            R = M[:3, :3]; P = P @ R.T + M[:3, 3]; N = norm(N @ np.linalg.inv(R))
            if np.linalg.det(R) < 0: I = I[:, ::-1]
        s.P.append(P); s.N.append(N); s.UV.append(g.UV); s.I.append(I[keep] + s.off); s.M.append(tm[keep]); s.off += len(P)
    def raw(s, m):
        s.mats.append(baker.bmat((0.3, 0.3, 0.3), flags=baker.M_TWO)); k = len(s.mats) - 1
        s.P.append(m.P); s.N.append(m.N); s.UV.append(m.UV); s.I.append(m.I + s.off); s.M.append(np.full(len(m.I), k)); s.off += len(m.P)
    def done(s):
        s.aP, s.aN, s.aUV, s.aI, s.aM = (np.concatenate(a) for a in (s.P, s.N, s.UV, s.I, s.M)); s.amat = np.array(s.mats, np.float32)
        return s
    def emitter_lights(s, cell=1.0, maxn=400, near=None, minflux=0.02):
        """Turn glowing triangles into area lights so that they light the set without noise."""
        em = s.amat[:, 4:7]; fl = s.amat[:, 7].astype(int)
        on = (em.max(1) > 0) & ((fl & (baker.M_VISONLY | baker.M_SKY)) == 0)
        if not on.any(): return []
        sel = np.nonzero(on[s.aM])[0]; T = s.aI[sel]; A, B, C = s.aP[T[:, 0]], s.aP[T[:, 1]], s.aP[T[:, 2]]
        cr = np.cross(B - A, C - A); ar = np.linalg.norm(cr, axis=1) / 2; fn = cr / np.maximum(ar * 2, 1e-12)[:, None]; cen = (A + B + C) / 3
        mi = s.aM[sel]; rad = em[mi].copy()
        for j in np.unique(mi):
            t = int(s.amat[j, 3])
            if t >= 0 and s.amat[j, 11] > 0:
                w = mi == j; uv = s.aUV[T[w]].mean(1) % 1.0; tx = s.texs[t]
                # average over a few taps
                acc = 0
                for bw in ((1 / 3, 1 / 3, 1 / 3), (0.6, 0.2, 0.2), (0.2, 0.6, 0.2), (0.2, 0.2, 0.6)):
                    uv = (s.aUV[T[w]] * np.array(bw)[None, :, None]).sum(1) % 1.0
                    acc = acc + tx[(uv[:, 1] * 63.99).astype(int), (uv[:, 0] * 63.99).astype(int), :3]
                rad[w] *= acc / 4
        ax = np.abs(fn).argmax(1); face = ax * 2 + (fn[np.arange(len(fn)), ax] > 0)
        while True:
            key = np.c_[np.floor(cen / cell).astype(int), face]; _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
            if inv.max() < maxn: break
            cell *= 1.4
        out = []
        o = np.argsort(inv, kind='stable'); cuts = np.r_[0, np.nonzero(np.diff(inv[o]))[0] + 1, len(o)]
        for a, b in zip(cuts[:-1], cuts[1:]):
            q = o[a:b]; w = ar[q]; tot = w.sum()
            if tot < 1e-6: continue
            flux = (rad[q] * w[:, None]).sum(0)
            if flux.max() < minflux: continue
            c = (cen[q] * w[:, None]).sum(0) / tot; n = norm((fn[q] * w[:, None]).sum(0))
            if near is not None and (np.any(c < near[:3]) or np.any(c > near[3:])): continue
            u, v = baker.perp(n); pts = np.concatenate([A[q], B[q], C[q]]) - c
            hu, hv = max(np.abs(pts @ u).max(), 0.02), max(np.abs(pts @ v).max(), 0.02)
            k = math.sqrt(min(1, tot / (4 * hu * hv))); hu *= k; hv *= k
            L = flux / (4 * hu * hv); c = c + n * (0.03 + float(np.percentile(pts @ n, 90)))
            peak = L.max(); out.append([2, *c, *L, float(np.clip(math.sqrt(flux.max() / 0.01), 1.5, 30)), *n, 0, *(u * hu), 0, *(v * hv), 0, 0, 0, 0, 0])
        s.amat[on, 7] = (fl[on] | baker.M_VISONLY)
        return out
    def unblocked(s, B, L):
        """Drop emitter lights that face straight into a wall."""
        if not L: return L
        A = np.array(L); h = B.cast(A[:, 1:4], A[:, 8:11], 0.25)
        return [l for l, r in zip(L, h) if r[1] < 0]
    def baker(s): return baker.Baker(s.aP, s.aN, s.aUV, s.aI, s.aM, s.amat, s.texs)


def dirvec(o):
    d = o[:, 6:9] / np.maximum(o[:, 9:10], 1e-6); return d

def inst_mode(it, pc):
    m = it.o.get('lit') or pc.meta.get('lit')
    if m: return m
    ext = float(max(pc.size)) * np.linalg.norm(it.M[:3, 0])
    return 's' if ext > 0.45 else 'p'


def bake(S, G, fast=False):
    t0 = time.time(); bs = BakeScene(); ek = S.emitk
    if 'lm' in G: bs.add(G['lm'][0], emitk=ek)
    if 'vl' in G:
        g = G['vl'][0]; hidden = set(S.meta.get('hide', [])); on = np.array([True] + [n not in hidden for n in G['groups']])
        bs.add(g, g.I[on[g.x['g'][g.I[:, 0]]]], emitk=ek)
    if 'nl' in G: bs.add(G['nl'], emitk=ek, vis=not getattr(S, 'autolight', True))
    if G['hide'] is not None: bs.add(G['hide'])
    for m in S.occ: bs.raw(m)
    for it in S.insts:
        if (it.o.get('grp') and it.o['grp'] in S.meta.get('hide', [])) or it.o.get('nocast'): continue
        pc = kit.get(it.name); I = pc.lods[1] if len(pc.g.I) > 3000 else pc.g.I
        if len(pc.g.I) > 1500 and it.o.get('far'): I = pc.lods[2]
        bs.add(pc.g, I, it.M, emitk=ek * it.o.get('glow', 1.0), vis=bool(pc.lights) or not it.o.get('light', 1), tint=lin(it.o['tint']) if it.o.get('tint') else None)
    bs.done()
    S.lights = [L for L in S.lights if L['i'] > 0]
    lights = [compile_light(L) for L in S.lights]
    wrap = getattr(S, 'wrap', 0)
    if wrap:
        # a length of track that repeats along z: its neighbours shade and light it
        n0 = len(bs.aP); i0 = len(bs.aI)
        for j, o in enumerate((-wrap, wrap)):
            bs.aP = np.concatenate([bs.aP, bs.aP[:n0] + np.float32([0, 0, o])]); bs.aN = np.concatenate([bs.aN, bs.aN[:n0]]); bs.aUV = np.concatenate([bs.aUV, bs.aUV[:n0]])
            bs.aI = np.concatenate([bs.aI, bs.aI[:i0] + n0 * (j + 1)]); bs.aM = np.concatenate([bs.aM, bs.aM[:i0]])
    A = np.array(S.L['areas'], float); lo2, hi2 = A[:, :2].min(0), A[:, 2:].max(0)
    vol = S.vol or (lo2[0] - 1, 0, lo2[1] - 1, hi2[0] + 1, max(S.h or 0, 4) if S.h else 6, hi2[1] + 1.5)
    vol = np.array(vol, float); reach = getattr(S, 'emitreach', 15)
    auto = bs.emitter_lights(getattr(S, 'emitcell', 1.0), getattr(S, 'maxemit', 300), np.r_[vol[:3] - reach, vol[3:] + reach], getattr(S, 'minflux', 0.05)) if getattr(S, 'autolight', True) else []
    log(f'bake scene {len(bs.aI)} tris, {len(lights)} lights + {len(auto)} from emitters')
    B = bs.baker(); auto = bs.unblocked(B, auto)
    env = S.env; sk = sky.build(env['sky']); sun = env['sun']
    if sk:
        B.sky(sk['light'])
        if sun is None and sk['sun'] is not None: sun = dict(d=list(map(float, sk['sun'][0])), c=list(map(float, sk['sun'][1])), ang=0.01)
    if sun: B.sun(sun['d'], sun['c'], sun.get('ang', 0.01))
    B.opts(env['bounces'], env['clamp'], env['bounce'], env['amb'])
    allL = lights + auto
    if wrap:
        for o in (-wrap, wrap):
            for l in lights + auto:
                l = list(l); l[3] += o; allL.append(l)
    box = np.r_[np.minimum(vol[:3], bs.aP.min(0).clip(vol[:3] - 60, None)), np.maximum(vol[3:], bs.aP.max(0).clip(None, vol[3:] + 60))]
    B.lights(allL, box, 3.0)
    spp = max(16, S.spp // 4) if fast else S.spp; R = dict(sun=sun, sky=sk, vol=vol, lights=allL, nlights=len(lights), nauto=len(auto))

    # ---- lightmap
    if 'lm' in G:
        g, W, H = G['lm']; rs = lmap.raster(g, W, H); t = time.time()
        texel = np.linalg.norm(rs['Tu'], axis=1)
        eps = np.clip(texel * 0.05, 0.003, 0.03)[:, None]
        P = rs['P'] + rs['fn'] * eps
        J = np.c_[rs['Tu'] * 0.5, rs['Tv'] * 0.5]; J[rs['edge']] *= 0.3
        # pull jittered origins that would cross a wall back in: handled by rejecting back-facing samples
        o = B.surface(P, rs['N'], J, spp=spp, dspp=16 if fast else 48, ao=1.0)
        log(f'lightmap {len(P)} texels in {time.time() - t:.1f}s')
        R['lm'] = (rs, o)
    # ---- vertex samples
    if 'vl' in G:
        g, sp, sn = G['vl']; t = time.time()
        R['vl'] = B.surface(sp + sn * 0.015, sn, spp=spp // 2 + 16, dspp=24)
        log(f'{len(sp)} vertex samples in {time.time() - t:.1f}s')
    # ---- instances
    pts, nrm, spans = [], [], []; n = 0; pr = []
    for it in S.insts:
        pc = kit.get(it.name); mode = inst_mode(it, pc)
        if mode == 's':
            M = it.M; p = geo.tp(M, pc.sp); nn = norm(pc.sn @ np.linalg.inv(M[:3, :3]))
            pts.append(p + nn * 0.012); nrm.append(nn); spans.append(('s', n, len(p))); n += len(p)
        else:
            # just above the piece, outside its own shell
            cs = geo.tp(it.M, np.array([[x, y, z] for x in (pc.lo[0], pc.hi[0]) for y in (pc.lo[1], pc.hi[1]) for z in (pc.lo[2], pc.hi[2])]))
            c = cs.mean(0); c[1] = cs[:, 1].max() + 0.04; spans.append(('p', len(pr), 1)); pr.append(c)
    t = time.time()
    R['is'] = B.surface(np.concatenate(pts), np.concatenate(nrm), spp=max(24, spp // 3), dspp=16) if pts else np.zeros((0, 16), np.float32)
    R['ip'] = B.probes(np.array(pr), spp=128, dspp=16) if pr else np.zeros((0, 32), np.float32)
    R['spans'] = spans; log(f'{n} instance samples, {len(pr)} probes in {time.time() - t:.1f}s')
    # ---- volume
    ext = vol[3:] - vol[:3]; cell = S.volcell
    while np.prod(np.ceil(ext / cell)) > getattr(S, 'maxvol', 7000): cell *= 1.15
    dims = np.maximum(2, np.ceil(ext / cell).astype(int)); dims[1] = max(dims[1], 3)
    cs = ext / dims
    ax = [vol[i] + (np.arange(dims[i]) + 0.5) * cs[i] for i in range(3)]
    Z, Y, X = np.meshgrid(ax[2], ax[1], ax[0], indexing='ij'); gp = np.c_[X.ravel(), Y.ravel(), Z.ravel()]
    t = time.time(); R['grid'] = (dims, gp, B.probes(gp, spp=128 if fast else 384, dspp=32)); log(f'volume {dims} in {time.time() - t:.1f}s')
    R['B'] = B; R['bs'] = bs
    log(f'baked in {time.time() - t0:.1f}s')
    return R


# ------------------------------------------------------------------ finishing
def fix_invalid(P, N, o, bad):
    """Replace samples buried in geometry with their nearest valid neighbours."""
    if not bad.any() or bad.all(): return o
    good = np.nonzero(~bad)[0]; F = np.c_[P, N * 0.3]; tr = cKDTree(F[good])
    d, j = tr.query(F[bad], k=min(4, len(good))); j = np.asarray(j).reshape(bad.sum(), -1); d = np.asarray(d).reshape(bad.sum(), -1)
    w = 1 / (d + 0.02); w /= w.sum(1, keepdims=True); o = o.copy(); o[bad] = (o[good[j]] * w[..., None]).sum(1); return o

def smooth_pts(P, N, V, r, k=8):
    if len(P) < 4: return V
    F = np.c_[P, N * r]; d, j = cKDTree(F).query(F, k=min(k, len(P)))
    w = np.exp(-(d / r) ** 2) * np.clip((N[j] * N[:, None]).sum(2), 0, 1) ** 2 + 1e-6; w /= w.sum(1, keepdims=True)
    return (V[j] * w[..., None]).sum(1)

def exposure_of(S, R):
    if S.exposure: return S.exposure
    dims, gp, o = R['grid']; ok = (o[:, 25] < 0.2)
    inside = np.array([S.free(p[0], p[2], 0) for p in gp]) & (gp[:, 1] < getattr(S, 'xh', 2.6)) & ok
    if inside.sum() < 4: inside = ok if ok.sum() > 4 else np.ones(len(gp), bool)
    E = (o[:, 0:3] + o[:, 12:15]) @ LUMW
    if R['sun']: E = E + o[:, 24] * float(np.array(R['sun']['c']) @ LUMW) * 0.25
    e = E[inside]; avg = math.exp(np.mean(np.log(np.maximum(e, 1e-4)))) * 0.5 + np.percentile(e, 75) * 0.5
    # a mid-grey card under this light should land near S.xkey after exposure
    X = float(S.xkey / max(avg * 0.25 / math.pi, 1e-5))
    lo, hi = getattr(S, 'xrange', (0.05, 20)); return min(hi, max(lo, X)) * getattr(S, 'xk', 1.0)

def rolloff(E, knee=5.0):
    """Ease hot spots close to lamps so that they keep their colour and detail."""
    l = E @ LUMW; over = np.maximum(l - knee, 0)
    f = np.where(l > knee, (knee + over / (1 + over / (knee * 2.5))) / np.maximum(l, 1e-6), 1.0)
    return (E * f[..., None]).astype(np.float32)

def finish_lm(S, G, R, X):
    g, W, H = G['lm']; rs, o = R['lm']; ys, xs = rs['ys'], rs['xs']
    valid = o[:, 11] < 0.25
    def img(v):
        a = np.zeros((H, W) + v.shape[1:], np.float32); a[ys, xs] = v; return a
    mask = img(valid.astype(np.float32)) > 0; cover = img(np.ones(len(ys), np.float32)) > 0
    if not mask.any(): mask = cover
    D, Ind, dv = o[:, 0:3] * X, o[:, 3:6] * X, dirvec(o); sv = img(o[:, 10])
    # smooth across chart seams in world space, then let the denoiser finish in the atlas
    ok = valid if valid.any() else np.ones(len(valid), bool)
    if ok.sum() > 64:
        P, N = rs['P'][ok].astype(np.float32), rs['N'][ok].astype(np.float32)
        tx = np.maximum(np.linalg.norm(rs['Tu'][ok], axis=1), np.linalg.norm(rs['Tv'][ok], axis=1)).astype(np.float32)
        tx = np.clip(tx, 0.01, 4 * np.median(tx))
        J = lmap.neighbours(P, N, tx, 40 if len(P) < 400000 else 24)
        D, Ind, dv = D.copy(), Ind.copy(), dv.copy()
        I2 = lmap.wfilter(lmap.despeckle(Ind[ok], J, 3.0), P, N, J, tx * 3)
        Ind[ok] = lmap.wfilter(I2, P, N, J, tx * 3)
        dv[ok] = lmap.wfilter(dv[ok], P, N, J, tx * 2)
    D, Ind, dv = img(D), img(Ind), img(dv)
    # fill holes locally first so that the denoiser sees no black
    def prep(a): return lmap.fill(a, mask)
    Ind = baker.denoise(prep(Ind))
    D = prep(D); D = D * 0.4 + baker.denoise(D) * 0.6
    dv = baker.denoise(np.clip(prep(dv), -1, 1), directional=True)
    E = rolloff(np.maximum(D + Ind, 0), getattr(S, 'knee', 5.0))
    if R['sun']: sv = np.clip(cv2.GaussianBlur(prep(sv), (0, 0), 0.6), 0, 1)
    # beyond the padding, flatten to save bytes
    near = ndimage.binary_dilation(cover, iterations=4)
    return E, dv, sv, near

def sh_of(o, X, direct=True):
    a = o[:, 0:12].reshape(-1, 4, 3).copy()
    if direct: a += o[:, 12:24].reshape(-1, 4, 3)
    return a * X

def write(S, G, R, name, vname):
    X = exposure_of(S, R); log(f'exposure {X:.3f}')
    d = f'{OUT}/set'; os.makedirs(d, exist_ok=True)
    sun = R['sun']
    # ---------------- geometry pack
    gpath = f'{d}/{name}.bin'
    if not G.get('written'):
        pk = Pack(); tt = export.TexTable(); meta = dict(id=S.id, groups=G['groups'])
        if 'lm' in G:
            g, W, H = G['lm']
            ex = [('lm', lambda a: pk_lm(a, W, H))]
            if g.x['pf'].any() or any(surf.info(q['t']).get('d') for q in g.surfs):
                ex += [('pb', lambda a: delta32(np.round(a * 4096))), ('pf', lambda a: a.astype(np.uint8))]
            meta['lm'], _ = export.pack_geo(pk, g, tt, extra=ex); meta['lm']['size'] = [W, H]
        if 'vl' in G:
            g, sp, sn = G['vl']
            lods = None
            if g.x['lod'].any():
                tl = g.x['lod'][g.I[:, 0]]; lods = [g.I[tl <= 1], g.I[tl == 0]]
                lods = [l if len(l) else g.I[:1] for l in lods]
            meta['vl'], _ = export.pack_geo(pk, g, tt, lods=lods, extra=[('g', lambda a: a.astype(np.uint8))] if G['groups'] else []); meta['vl']['np'] = len(sp)
        if 'nl' in G:
            g = G['nl']; lods = None
            if g.x['lod'].any():
                tl = g.x['lod'][g.I[:, 0]]; lods = [l if len(l) else g.I[:1] for l in (g.I[tl <= 1], g.I[tl == 0])]
            meta['nl'], _ = export.pack_geo(pk, g, tt, lods=lods)
        # instances
        names = []; rows = []; extra = {}
        for i, it in enumerate(S.insts):
            if it.name not in names: names.append(it.name)
            M = it.M; rows.append(np.r_[names.index(it.name), M[:3, :].ravel()])
            e = {k: v for k, v in it.o.items() if k in ('anim', 'tag', 'glow', 'noshadow', 'far', 'dyn', 'thin')}
            if it.o.get('tint'): e['tint'] = r3(lin(it.o['tint']))
            if it.o.get('lod'): e['lod'] = it.o['lod']
            if it.o.get('grp'): e['g'] = G['gi'][it.o['grp']]
            if e: extra[i] = e
        meta['kit'] = names; meta['inst'] = pk.add(np.array(rows, np.float32).reshape(-1, 13)); meta['ix'] = extra
        meta['tex'] = tt.out()
        for n in names: write_piece(n)
        log(f'geometry {pk.save(gpath, meta) / 1e3:.0f} kB'); G['written'] = True

    # ---------------- lighting pack
    pk = Pack(); L = dict(geo=name, x=1.0)
    base = f'{d}/{vname}'
    for f in glob.glob(base + '_*.webp'): os.remove(f)
    if 'lm' in G:
        E, dv, sv, near = finish_lm(S, G, R, X)
        flat = lambda a: np.where(near[..., None] if a.ndim == 3 else near, a, lmap.pushpull(cv2.resize(a, None, fx=0.125, fy=0.125, interpolation=cv2.INTER_AREA), cv2.resize(near.astype(np.float32), None, fx=0.125, fy=0.125) > 0.5).repeat(8, 0).repeat(8, 1)[:a.shape[0], :a.shape[1]])
        E8 = enc_hdr(flat(E)); save_img(E8, base + '_lm.webp', 90)
        H, W = E.shape[:2]
        save_img(cv2.resize(flat(dv) * 0.5 + 0.5, (W // 2, H // 2), interpolation=cv2.INTER_AREA), base + '_ld.webp', 85)
        L['lm'] = 1
        if sun: save_img(np.repeat(flat(sv)[..., None], 3, 2), base + '_ls.webp', 88); L['ls'] = 1
    if 'vl' in G:
        g, sp, sn = G['vl']; o = fix_invalid(sp, sn, R['vl'], R['vl'][:, 11] > 0.3)
        V = np.c_[o[:, 0:3] + smooth_pts(sp, sn, o[:, 3:6], S.cell * 1.2), smooth_pts(sp, sn, dirvec(o), S.cell), o[:, 10]]
        L['vl'] = export.pack_light(pk, rolloff(V[:, :3] * X, getattr(S, 'knee', 5.0)), V[:, 3:6], V[:, 6] if sun else None)
    # instances
    kinds = []; 
    if len(R['is']):
        P = []; N = []
        for it, (k, a, n) in zip(S.insts, R['spans']):
            if k == 's': pc = kit.get(it.name); P.append(geo.tp(it.M, pc.sp)); N.append(norm(pc.sn @ np.linalg.inv(it.M[:3, :3])))
        P, N = np.concatenate(P), np.concatenate(N); o = fix_invalid(P, N, R['is'], R['is'][:, 11] > 0.35)
        out = np.zeros((len(o), 7), np.float32)
        for it, (k, a, n) in zip(S.insts, R['spans']):
            if k != 's': continue
            pc = kit.get(it.name); sl = slice(a, a + n); q = o[sl]; r = float(max(pc.size)) * float(np.linalg.norm(it.M[:3, 0])) / 6 * 1.2
            V = np.c_[q[:, 0:6], dirvec(q), q[:, 10]]
            V2 = smooth_pts(P[sl], N[sl], V, max(r, 0.08), 6)
            E = (V[:, :3] * 0.4 + V2[:, :3] * 0.6) + V2[:, 3:6]
            out[sl] = np.c_[rolloff(E * X, getattr(S, 'knee', 5.0)), V2[:, 6:9], V[:, 9] * 0.5 + V2[:, 9] * 0.5]
        L['is'] = export.pack_light(pk, out[:, :3], out[:, 3:6], out[:, 6] if sun else None)
    if len(R['ip']):
        sh = sh_of(R['ip'], X); c0 = rolloff(sh[:, 0], getattr(S, 'knee', 5.0)); sh = sh * (c0.sum(1) / np.maximum(sh[:, 0].sum(1), 1e-6))[:, None, None]; L['ip'] = pack_sh(pk, sh, R['ip'][:, 24] if sun else None)
    L['ik'] = ''.join(k for k, _, _ in R['spans'])
    # volume
    dims, gp, o = R['grid']; bad = o[:, 25] > 0.15
    o = fix_invalid(gp, np.zeros_like(gp), o, bad)
    ind, dr = sh_of(o, X, False), o[:, 12:24].reshape(-1, 4, 3) * X
    shp = (dims[2], dims[1], dims[0])
    ind = ndimage.gaussian_filter(ind.reshape(*shp, 12), (0.6, 0.6, 0.6, 0)).reshape(-1, 4, 3)
    L['vol'] = dict(lo=r3(R['vol'][:3]), hi=r3(R['vol'][3:]), n=[int(v) for v in dims], ind=pack_sh(pk, ind, o[:, 24] if sun else None), dir=pack_sh(pk, dr))
    if sun: L['sun'] = dict(d=r3(sun['d'], 4), c=r3(np.array(sun['c']) * X))
    # key lights for characters and highlights: the strongest authored lights
    keys = []
    for i, l in enumerate(R['lights']):
        l = np.array(l); t = int(l[0]); c = l[4:7] * X; p = l[1:4]
        power = c * (4 * np.linalg.norm(np.cross(l[12:15], l[16:19])) if t == 2 else 1)
        src = S.lights[i] if i < R['nlights'] else {}
        if src.get('key') is False or i >= R['nlights'] + R['nauto']: continue
        rec = dict(t=t, p=r3(p, 2), c=r3(power, 3), r=round(float(l[7]), 1))
        if t in (1, 2): rec['d'] = r3(l[8:11], 2)
        if t == 1: rec['k'] = [round(float(l[15]), 3), round(float(l[19]), 3)]
        if t == 3: rec['u'] = r3(l[12:15], 2)
        if t == 2: rec['a'] = round(float(math.sqrt(4 * np.linalg.norm(np.cross(l[12:15], l[16:19])))), 2)
        for a in ('vol', 'flick', 'spec'):
            if a in src: rec[a] = src[a]
        keys.append((float(power @ LUMW) * (3 if i < R['nlights'] else 1) * (10 if src.get('key') or src.get('vol') else 1), rec))
    keys.sort(key=lambda k: -k[0]); L['keys'] = [k for _, k in keys[:getattr(S, 'maxkeys', 48)]]
    # sky
    if R['sky'] is not None and S.env['sky'].get('show', True):
        im = R['sky']['show'] * X; w = S.env['sky'].get('w', 2048 if S.env['sky'].get('hdri') else im.shape[1])
        im = cv2.resize(im, (w, w // 2), interpolation=cv2.INTER_AREA)
        sk = S.env['sky'].get('share')
        if sk:
            K = R['sky']; raw = K['raw']; g = float(raw.mean())
            if not (os.path.exists(f'{WORK}/{sk}.sky.json') and os.path.exists(f'{OUT}/sky/{sk}.webp')):
                os.makedirs(f'{OUT}/sky', exist_ok=True); rg = sky.encode(np.minimum(cv2.resize(raw, (w, w // 2), interpolation=cv2.INTER_AREA) * (0.5 / g), 60), f'{OUT}/sky/{sk}.webp', 85)
                json.dump(dict(range=rg / (0.5 / g) / g), open(f'{WORK}/{sk}.sky.json', 'w'))
            J = json.load(open(f'{WORK}/{sk}.sky.json'))
            L['sky'] = dict(f=sk, range=J['range'] * g * X, turn=round(K['turn'], 4), tint=r3(K['tint']), sat=K['sat'])
        else: L['sky'] = dict(range=sky.encode(np.minimum(im, 60), base + '_sky.webp', 85))
    meta = {k: v for k, v in S.meta.items() if k != 'cams'}; meta['h'] = S.h
    if not meta['probes']:
        a = max(S.L['areas'], key=lambda a: (a[2] - a[0]) * (a[3] - a[1])); h = S.h or 12
        meta['probes'] = [dict(p=[(a[0] + a[2]) / 2, min(1.6, h / 2), (a[1] + a[3]) / 2], box=[a[0] - 0.4, 0, a[1] - 0.4, a[2] + 0.4, h, a[3] + 0.4] if S.h else None)]
    L['meta'] = meta; L['emit'] = round(float(getattr(S, 'emit_show', 1.0)), 4)
    n = pk.save(base + '.lit.bin', L)
    tot = n + sum(os.path.getsize(f) for f in glob.glob(base + '_*.webp'))
    log(f'lighting {vname}: {tot / 1e3:.0f} kB')
    return X

def pk_lm(a, W, H): return delta16(np.round(a / [W, H] * 65535))

def pack_sh(pk, sh, sun=None):
    """L1 SH: c0 as encoded irradiance, the rest relative to c0."""
    c0 = np.maximum(sh[:, 0], 1e-5); rel = np.clip(sh[:, 1:] / c0[:, None] / 2, -1, 1)
    o = dict(c=pk.add(delta8(u8(enc_hdr(sh[:, 0])))), d=pk.add(planar8(np.round(rel.reshape(len(sh), 9) * 127).astype(np.int8))))
    if sun is not None: o['s'] = pk.add(u8(sun))
    return o

_wp = set()
def write_piece(n):
    if n in _wp: return
    _wp.add(n); pc = kit.get(n); path = f'{OUT}/kit/{n}.bin'; stampf = f'{WORK}/kit/{n}.shipped'
    if os.path.exists(path) and os.path.exists(stampf) and open(stampf).read() == pc.stamp + '4':
        for s in pc.g.surfs: surf.ship(s['t'])
        return
    pk = Pack(); tt = export.TexTable(); g = pc.g
    g.x['ra'] = np.clip(g.x['ao'] / np.maximum(pc.sao[g.x['la'][:, 0]], 0.05), 0, 2)
    ex = [('ra', lambda a: u8(a / 2))]
    if pc.meta.get('free'):
        # a model that moves on its own needs no light samples, but takes parallax relief
        g = g.remap(np.arange(g.nv), g.I)
        for k in ('la', 'lw', 'ra'): g.x.pop(k, None)
        ex = []
        if any(surf.info(q['t']).get('d') for q in g.surfs):
            g.x['pb'], g.x['pf'] = pom_rects(g); ex = [('pb', lambda a: delta32(np.round(a * 4096))), ('pf', lambda a: a.astype(np.uint8))]
    m, _ = export.pack_geo(pk, g, tt, lods=pc.lods[1:], extra=ex)
    m.update(np=len(pc.sp), tex=tt.out(), marks=pc.marks, b=[r3(pc.lo), r3(pc.hi)])
    pk.save(path, m); open(stampf, 'w').write(pc.stamp + '4')


def vfile(id, v): return f'{id}-{v}' if v else id

def run(id, variants=None, fast=False, preview=False):
    spec = SETS[id]; allv = list(scene.layouts()['use'].get(id, {'': 0}))
    variants = allv if variants is None else variants
    builds = {}
    for v in variants: builds.setdefault(spec['share'].get(v, v), []).append(v)
    for b, vs in builds.items():
        G = None
        for v in vs:
            log(f'=== {id}:{v} (build {b or "base"})')
            S = Set(id, v, b); t = time.time(); spec['fn'](S); log(f'authored {S.tris()} tris, {len(S.insts)} pieces in {time.time() - t:.1f}s')
            if G is None: G = geometry(S); G['sig'] = (S.tris(), len(S.insts))
            elif G['sig'] != (S.tris(), len(S.insts)): raise RuntimeError(f'{id}:{v} geometry differs from build {b}: {G["sig"]} vs {(S.tris(), len(S.insts))}')
            R = bake(S, G, fast)
            X = write(S, G, R, vfile(id, b), vfile(id, v))
            if preview: previews(S, R, X, vfile(id, v))
            os.makedirs(f'{WORK}/cams', exist_ok=True)
            cams = ([[S.meta['vista']['pos'], S.meta['vista']['at']]] if 'vista' in S.meta else []) + S.meta['cams']
            json.dump(cams, open(f'{WORK}/cams/{vfile(id, v)}.json', 'w'))
            index(id, v)

def index(id, v):
    """js/gfx/world/index.js lists every built set."""
    f = f'{WORK}/index.json'
    have = sorted(os.path.basename(p)[:-8] for p in glob.glob(f'{OUT}/set/*.lit.bin'))
    open(f'{GAME}/js/gfx/world/index.js', 'w').write('// Generated by tests/neuromancer/art/world/build.py: the baked sets that exist.\nexport const BUILT = new Set(' + json.dumps(have) + ');\n')

def tonemap(x):
    x = x * 0.8; a = x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14); return lin2srgb(np.clip(a, 0, 1))
def previews(S, R, X, name):
    os.makedirs(f'{WORK}/prev', exist_ok=True); cams = list(S.meta.get('cams', []))
    if 'vista' in S.meta: cams.insert(0, (S.meta['vista']['pos'], S.meta['vista']['at']))
    ims = [tonemap(R['B'].view(p, t, 70, 480, 270, 24) * X) for p, t in cams[:6]]
    if ims: save_img(np.concatenate(ims, 0), f'{WORK}/prev/{name}.jpg')

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    fast = '-f' in args; prev = '-p' in args; args = [a for a in args if not a.startswith('-')]
    if '-k' in sys.argv:
        # ship free-standing models: build.py -k [name|prefix* ...]
        R = kit.registry(); bad = 0
        for n in [n for n in R if (any(n == a or (a.endswith('*') and n.startswith(a[:-1])) for a in args) if args else R[n][2].get('free'))]:
            try:
                t = time.time(); write_piece(n); pc = kit.get(n)
                print(f'{n}: {len(pc.g.I)} tris, {os.path.getsize(f"{OUT}/kit/{n}.bin") / 1e3:.0f} kB, {np.round(pc.size, 2)}, {time.time() - t:.1f}s', flush=True)
            except Exception: traceback.print_exc(); bad += 1; print('FAILED', n, flush=True)
        sys.exit(1 if bad else 0)
    load_sets(); bad = 0
    todo = {}
    for a in args or list(SETS):
        id, _, v = a.partition(':')
        if ':' in a: todo.setdefault(id, []).append(v)
        else: todo[id] = None
    dry = '-n' in sys.argv
    for id, vs in todo.items():
        if dry:
            try:
                for v in vs or list(scene.layouts()['use'].get(id, {'': 0})):
                    S = Set(id, v, SETS[id]['share'].get(v, v)); SETS[id]['fn'](S)
                    import surf as _s
                    for p in S.parts: _s.resolve(p.mat)
                    print('ok', id, v, S.tris(), len(S.insts), sum(len(kit.get(i.name).g.I) for i in S.insts), len(S.lights))
            except Exception: traceback.print_exc(); bad += 1; print('FAILED', id, flush=True)
            continue
        try: run(id, vs, fast, prev)
        except Exception: traceback.print_exc(); bad += 1; print('FAILED', id, flush=True)
    sys.exit(1 if bad else 0)
