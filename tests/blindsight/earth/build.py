# Builds sets: author -> unwrap -> bake -> export.
#   python build.py [set[:look] ...] [-f fast] [-n dry run] [-p preview]
import sys, os, time, math, json, pickle, importlib, glob, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
import scene, kit, surf, baker, lmap, sky, geo
from scene import Set, compile_light
from mesh import Geo2, flatten, concat, clean, light_points, lod
from geo import norm, subdivide, MODES

from scene import SETS, PLACES, world
import export
def load_sets():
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
        out['lm'] = (g, W, H)
    if groups['vl']:
        parts = []
        for p in groups['vl']:
            m = p.mesh; lo, hi = m.bounds()
            ext = (hi - lo).max(); md = surf.resolve(p.mat)['mode']
            if ext > S.cell * 3 and len(m.I) < 4000 and m.C is None and md not in NOLIGHT and md != 'water':
                m = subdivide(m, max(S.cell * (4 if md in ('decal', 'water', 'glass') else 2.5), ext / 40, getattr(S, 'subdiv', 0)))
            lvl = p.lod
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
    while np.prod(np.ceil(ext / cell)) > getattr(S, 'maxvol', 3000): cell *= 1.1
    dims = np.maximum(2, np.ceil(ext / cell).astype(int)); dims[1] = max(dims[1], 3)
    cs = np.full(3, cell); vol = np.r_[vol[:3], vol[:3] + dims * cell]; R['vol'] = vol; R['step'] = cell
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


def run(id, variants=None, fast=False, preview=False):
    spec = SETS[id]; allv = PLACES[id][1]; variants = variants or allv
    builds = {}
    for v in variants: builds.setdefault(allv[0] if spec['share'] else v, []).append(v)
    for b, vs in builds.items():
        name = id if spec['share'] else f'{id}_{b}'
        G = None; out = None
        for v in vs:
            log(f'=== {id}:{v}')
            S = Set(id, v, b); t = time.time(); spec['fn'](S); log(f'authored {S.tris()} tris, {len(S.insts)} pieces in {time.time() - t:.1f}s')
            if G is None:
                G = geometry(S); G['sig'] = (S.tris(), len(S.insts)); out = export.Out(name, S, G, sys.modules[__name__])
            elif G['sig'] != (S.tris(), len(S.insts)): raise RuntimeError(f'{id}:{v} geometry differs: {G["sig"]} vs {(S.tris(), len(S.insts))}')
            R = bake(S, G, fast); X = exposure_of(S, R); log(f'exposure {X:.3f}')
            out.variant(v, S, R, X)
            if preview: previews(S, R, X, f'{id}_{v}')
        out.save()

def tonemap(x):
    x = x * 0.8; a = x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14); return lin2srgb(np.clip(a, 0, 1))
def previews(S, R, X, name):
    os.makedirs(f'{WORK}/prev', exist_ok=True); cams = list(S.meta.get('cams', []))
    ims = [tonemap(R['B'].view(p, t, 70, 480, 270, 24) * X) for p, t in cams[:6]]
    if ims: save_img(np.concatenate(ims, 0), f'{WORK}/prev/{name}.jpg')

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('-')]
    load_sets(); bad = 0; todo = {}
    for a in args or list(SETS):
        id, _, v = a.partition(':')
        if v: todo.setdefault(id, []).append(v)
        else: todo[id] = None
    for id, vs in todo.items():
        try:
            if '-n' in sys.argv:
                for v in vs or PLACES[id][1]:
                    S = Set(id, v, PLACES[id][1][0] if SETS[id]['share'] else v); SETS[id]['fn'](S)
                    for p in S.parts: surf.resolve(p.mat)
                    print('ok', id, v, S.tris(), len(S.insts), sum(len(kit.get(i.name).g.I) for i in S.insts), len(S.lights))
            else: run(id, vs, '-f' in sys.argv, '-p' in sys.argv)
        except Exception: traceback.print_exc(); bad += 1; print('FAILED', id, flush=True)
    export.index()
    sys.exit(1 if bad else 0)
