"""Bakes a scene description into a set: unwrap, trace, denoise, encode."""
import glob, math, os, shutil, time
from types import SimpleNamespace
import numpy as np
import cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from . import tracer as T, lmap, sky as skymod
from .compile import Compiled, runtime_light, load_mesh
from .scene import Scene, for_variant, gather
from .util import LUM, log, r, u8, save_img, load_img, enc_log, log_scale, rgbe, tonemap, jsonable, digest, unit, basis, color, flat
import kitgeo, kitpack

QUALITY = {
    #          density  spp  direct  probe spp  vertex spp  max atlas  pano spp
    'preview': dict(dk=0.4, spp=32, dspp=12, pspp=96, vspp=24, maxSize=512, pano=8, maxv=20000, maxp=3000),
    'draft': dict(dk=0.7, spp=96, dspp=24, pspp=256, vspp=64, maxSize=1024, pano=16, maxv=50000, maxp=8000),
    'final': dict(dk=1.0, spp=320, dspp=48, pspp=768, vspp=160, maxSize=2048, pano=48, maxv=120000, maxp=16000),
}

# What a bake spends its bytes on. 'lite' suits minor sets; 'volume' ships only the irradiance volume.
PROFILES = {
    'full': {},
    'lite': dict(budgetKB=150, lossless=False, webp=90, compact=True, keys=2, probeSize=128),
    'volume': dict(lightmaps=False, vertexLight=False, compact=True, keys=2, probeSize=128, budgetKB=60, fine=1.6),
}


def settings(desc, quality=None, over=None):
    b = {**(desc.get('bake') or {}), **(over or {})}
    q = quality or b.get('quality', 'final')
    Q = dict(QUALITY[q])
    relight = desc.get('mode') == 'relight'
    prof = b.get('profile') or ('volume' if b.get('volumeOnly') else 'full')
    if prof not in PROFILES:
        raise KeyError(f'unknown bake profile {prof}; known: {", ".join(PROFILES)}')
    s = dict(density=16.0, bounces=4, bounce=1.0, clamp=None, aoRadius=1.0, cell=0.2, exposure=1.0 if relight else 'auto',
             exposureKey=0.2, exposureBias=0.0, ambient=(0, 0, 0), emitters=True, chunk=0, lods=True, sunMask=True,
             texSize=1024, knee=8.0, keys=3, twoSided=relight, probes=True, lightmaps=True, vertexLight=True,
             balance=0.0 if relight else 0.35, sunMax=0 if relight else 6.0, skyMax=0 if relight else 0.45)
    s.update(Q)
    s.update(PROFILES[prof])
    s.update(b)
    s['quality'], s['profile'] = q, prof
    if s.get('budgetKB'):
        fit_budget(s, b)
    if 'samples' in b:
        s['spp'] = int(b['samples'])
        s['vspp'] = max(16, s['spp'] // 2)
        s['pspp'] = max(64, s['spp'] * 2)
    if 'maxSize' in b and q != 'final':
        s['maxSize'] = min(b['maxSize'], Q['maxSize'])
    s['texel'] = s['density'] * Q['dk']
    return s


def fit_budget(S, given):
    """Divide `budgetKB` (kilobytes of light per variant) among lightmap, vertex samples and probes."""
    B = max(8.0, float(S['budgetKB'])) * 1000
    S['budget'] = B
    S.setdefault('compact', B < 400e3)
    S.setdefault('probeSize', 256 if B > 300e3 else 128)
    if B < 300e3 and 'keys' not in given:
        S['keys'] = 2
    fixed = 3000 + (5000 if S['probes'] else 0) + (3000 if S.get('compact') else 26000)
    left = max(B - fixed, B * 0.5)
    per_probe, per_vert = (10, 4.0) if S.get('compact') else (16, 5.2)
    surf = S['lightmaps'] or S['vertexLight']
    share = 0.2 if surf else 1.0
    if 'maxp' not in given:
        S['maxp'] = int(min(S['maxp'], max(64, left * share / per_probe)))
    if surf:
        left -= S['maxp'] * per_probe
        if 'maxv' not in given:
            S['maxv'] = int(min(S['maxv'], max(200, left * (0.3 if S['lightmaps'] else 1.0) / per_vert)))
        if S['lightmaps']:
            S['lmBudget'] = max(4000, left - S['maxv'] * per_vert)
            S.setdefault('losslessKB', S['lmBudget'] * 0.8 / 1000)
            # aim for a size that lossy encoding at fair quality can hold
            side = int(math.sqrt(S['lmBudget'] / 0.16) // 8 * 8)
            S['maxSize'] = int(max(64, min(S['maxSize'], side)))


# ------------------------------------------------------------------ tracer scene
def group_scale(C, g):
    sc = C.d.get('_scale', 1.0)
    if not g:
        return 1.0
    return float(sc.get(g, sc.get('*', 1.0)) if isinstance(sc, dict) else sc)


class World:
    def __init__(self, C, S, texsize=128):
        self.C, self.S = C, S
        self.T = T.Tracer()
        ek = C.d.get('_emit', 1.0)
        self.tm, tex_ix, mat_ix, self.means = [], {}, {}, {}

        def tex(m, k, size):
            key = (m.maps.get(k) or m.bake_map if k == 'map' else m.maps.get(k)) or (m.key, k)
            key = (key, size)
            if key not in tex_ix:
                t = m.texture(k, size)
                tex_ix[key] = -1 if t is None else self.T.texture(t)
                if t is not None:
                    self.means[tex_ix[key]] = t[..., :3].reshape(-1, 3).mean(0)
            return tex_ix[key]

        def tmat(i, cast=True, glow=True):
            key = (i, cast, glow)
            if key in mat_ix:
                return mat_ix[key]
            m = C.mats[i]
            if m.kind in ('glass', 'decal') or (not m.cast and m.kind != 'backdrop' and not (m.glows and m.emit)):
                mat_ix[key] = -1
                return -1
            flags = T.TWO if (m.bake_two or S['twoSided'] or m.kind == 'occluder') else 0
            cut = m.kind in ('cutout', 'foliage')
            t = tex(m, 'map', 256 if cut else texsize)
            if cut and t >= 0:
                flags |= T.CUT
            op = 1.0
            if cut and t < 0:
                op = 0.6 if m.kind == 'foliage' else m.opacity
            elif m.opacity < 0.999 and not cut:
                op = m.opacity
            em = m.emissive * m.emit_scale * ek * group_scale(C, m.src.get('group'))
            et = -1
            if m.glows and m.em_from_map:
                et = tex(m, 'emissiveMap', 64)
                if et < 0:
                    et = -2 if t >= 0 else -1
            if m.kind == 'backdrop':
                flags |= T.SKY
            elif m.kind == 'occluder':
                flags |= T.INVIS
            if m.glows and (not m.emit or not glow):
                flags |= T.VISONLY
            if not (cast and m.cast) and m.kind not in ('backdrop', 'occluder'):
                if not (m.glows and m.emit and glow):
                    flags |= T.NOSHADOW
            alb = np.zeros(3) if m.kind in ('emissive', 'unlit') else m.albedo
            if m.kind == 'water':
                alb, t = m.avg * 0.5 + 0.02, -1
            mat_ix[key] = len(self.tm)
            self.tm.append(T.material(alb, t, em, flags, op, m.rough, m.metal, et, m.cutoff, m.trans))
            return mat_ix[key]

        P, N, UV, I, M, Cc = [], [], [], [], [], []
        off, anycol = 0, any(it.mesh.col is not None for it in C.items)
        for it in C.items:
            if not it.on:
                continue
            if it.e.get('bake') is False:
                continue
            g = it.mesh
            idx, tm = g.idx, g.tri_mat()
            if it.group is not None and g.lods:
                tm, idx = np.repeat(np.arange(len(g.counts)), g.lod_counts[0]), g.lods[0]
            mp = np.array([tmat(i, it.e.get('cast', True), it.e.get('emit', True)) for i in it.mats])
            if it.lit == 'occluder':
                mp = np.array([tmat(self._occ()) for _ in it.mats])
            mm = mp[tm]
            keep = mm >= 0
            if not keep.any():
                continue
            vcol = g.col[:, :3].astype(np.float32) / 255 if g.col is not None else None
            if 'emit' in g.a and it.e.get('emit', True):
                mm, vcol = self._vertex_emit(g, idx, mm, vcol)
            uv = g.uv if g.uv is not None else np.zeros((len(g), 2), np.float32)
            sc = np.array([C.mats[i].size or 1.0 for i in it.mats], np.float32)
            if (sc != 1).any():
                vs = np.ones(len(g), np.float32)
                vs[g.idx.ravel()] = np.repeat(sc[g.tri_mat()], 3)
                uv = uv / vs[:, None]
            P.append(g.pos); N.append(g.nrm); UV.append(uv); I.append(idx[keep] + off); M.append(mm[keep])
            if anycol:
                Cc.append(vcol if vcol is not None else np.ones((len(g), 3), np.float32))
            off += len(g)
        if not P:
            P, N, UV, I, M = [np.zeros((0, 3))], [np.zeros((0, 3))], [np.zeros((0, 2))], [np.zeros((0, 3), int)], [np.zeros(0, int)]
            anycol = False
        self.P, self.N, self.UV = (np.concatenate(a).astype(np.float32) for a in (P, N, UV))
        self.I, self.M = np.concatenate(I).astype(np.int32), np.concatenate(M).astype(np.int32)
        self.C3 = np.concatenate(Cc) if anycol else None
        self._fix_winding()
        self.tm = np.array(self.tm or [T.material()], np.float32)
        auto = self._emitters() if S['emitters'] and len(self.I) else []
        self.T.geometry(self.P, self.N, self.I, self.UV, self.M, self.tm, self.C3)
        if auto:
            A = np.array(auto)
            h = self.T.cast(A[:, 1:4], A[:, 8:11], 0.2)
            auto = [l for l, x in zip(auto, h) if x[1] < 0]
        self.nauto = len(auto)
        self.records = list(C.records) + auto
        b = C.bounds
        box = np.r_[np.minimum(b[:3], np.maximum(C.full[:3], b[:3] - 60)), np.maximum(b[3:], np.minimum(C.full[3:], b[3:] + 60))]
        self.box = box
        self.T.lights(self.records, box, 3.0)
        if C.portals:
            self.T.portals(C.portals)
        if C.sky:
            self.T.sky(C.sky['light'])
        if C.sun:
            self.T.sun(C.sun['dir'], C.sun['E'], C.sun['angle'], C.sun['baked'])
        # clamp fireflies relative to how bright this scene is
        ref = max([float(np.max(l[4:7])) for l in C.records] + [float(C.sun['E'].max()) if C.sun else 0,
                  float(skymod.irradiance(C.sky['light']).max()) if C.sky else 0, 1.0])
        self.opts = (S['bounces'], S['clamp'] or max(20.0, ref * 6), S['bounce'], S['ambient'])
        self.T.options(*self.opts)

    def solo(self, group=None):
        """Light the world with one group alone; solo() restores everything."""
        C, tr = self.C, self.T
        tr.cache()
        if group is None:
            tr.lights(self.records, self.box, 3.0); tr.portals(C.portals); tr.options(*self.opts)
            if C.sky:
                tr.sky(C.sky['light'])
            if C.sun:
                tr.sun(C.sun['dir'], C.sun['E'], C.sun['angle'], C.sun['baked'])
            if getattr(self, 'cached', None):
                tr.cache(*self.cached)
            return
        tr.lights([l for l, src in zip(C.records, C.rec_src) if src.get('group') == group], self.box, 3.0)
        tr.portals([]); tr.sky(np.zeros(3)); tr.sun((0, 1, 0), (0, 0, 0))
        tr.options(self.opts[0], self.opts[1], self.opts[2], (0, 0, 0))

    def build_cache(self, cell=None, limit=60000, spp=64):
        """Precompute the light arriving over all surfaces near the play area, so that gather rays
        read a settled value instead of tracing on. Removes most bounce noise."""
        S, b = self.S, self.C.bounds
        if not len(self.I) or not S.get('cache', True):
            return 0
        t = time.time()
        ext = b[3:] - b[:3]
        cell = cell or float(np.clip(max(ext[0], ext[2]) / 40, 0.12, 1.5))
        pad = 0.4 if self.C.d.get('indoor') else 8.0
        A, B, Cc = (self.P[self.I[:, k]].astype(np.float64) for k in range(3))
        cr = np.cross(B - A, Cc - A); ar = np.linalg.norm(cr, axis=1) / 2
        fn = cr / np.maximum(ar * 2, 1e-12)[:, None]
        lo, hi = np.minimum(np.minimum(A, B), Cc), np.maximum(np.maximum(A, B), Cc)
        fl = self.tm[self.M, 7].astype(int)
        ok = np.all((hi > b[:3] - pad) & (lo < b[3:] + pad), 1) & (ar > 1e-7) & ((fl & (T.NOSHADOW | T.SKY | T.INVIS)) == 0)
        idx = np.nonzero(ok)[0]
        if not len(idx):
            return 0
        # clip the area of huge triangles to the region of interest
        span = np.maximum(np.minimum(hi[idx], b[3:] + pad) - np.maximum(lo[idx], b[:3] - pad), 0)
        full = np.maximum(hi[idx] - lo[idx], 1e-6)
        frac = np.clip(np.prod(np.sort(np.clip(span / full, 0, 1) + (full < 1e-5), 1)[:, 1:], 1), 0, 1)
        area = ar[idx] * frac
        while area.sum() / (cell * 0.6) ** 2 > limit * 1.5:
            cell *= 1.2
        rng = np.random.default_rng(7)
        want = ar[idx] / (cell * 0.5) ** 2
        want = np.minimum(want, (area / (cell * 0.5) ** 2) / np.maximum(frac, 0.02) + 1)
        cnt = np.floor(want + rng.random(len(idx))).astype(int)
        tri = np.repeat(idx, cnt)
        u, v = rng.random(len(tri)), rng.random(len(tri))
        f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]
        P = A[tri] + (B[tri] - A[tri]) * u[:, None] + (Cc[tri] - A[tri]) * v[:, None]
        keep = np.all((P > b[:3] - pad) & (P < b[3:] + pad), 1)
        P, tri = P[keep], tri[keep]
        I3 = self.I[tri]
        N = self.N[I3].mean(1).astype(np.float64); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        G = fn[tri]
        N = np.where((N * G).sum(1, keepdims=True) < 0, G, N)
        two = ((fl[tri] & T.TWO) > 0) | (self.tm[self.M[tri], 13] > 0)
        P, N, G = np.r_[P, P[two]], np.r_[N, -N[two]], np.r_[G, -G[two]]
        # one point per small cell and facing
        ax = np.abs(G).argmax(1); face = ax * 2 + (G[np.arange(len(G)), ax] > 0)
        _, first = np.unique(np.c_[np.floor(P / (cell * 0.6)).astype(np.int64), face], axis=0, return_index=True)
        P, N, G = P[first], N[first], G[first]
        if len(P) < 16:
            return 0
        O = P + G * 0.004
        # points sealed in a gap (under a rug, behind panelling) would only darken their neighbours
        open_ = self.T.ao(O, G, 12, 0.1)[:, 0] > 0.08
        P, N, O = P[open_], N[open_], O[open_]
        if len(P) < 16:
            return 0
        self.T.cache()
        o = self.T.fill(O, N, spp)
        good = o[:, 3] < 0.3
        P, N, E = P[good], N[good], o[good, :3]
        if len(P) < 16:
            return 0
        E = lmap.smooth_pts(P, N, E, cell * 0.7, 6)
        self.T.cache(P, N, E, cell)
        self.cached = (P, N, E, cell)
        log(f'cache: {len(P)} points every {cell:.2f} m in {time.time() - t:.1f}s')
        return len(P)

    def _vertex_emit(self, g, idx, mm, vcol):
        """Triangles with per-vertex emission get glowing tracer materials, bucketed by colour and strength."""
        e = g.a['emit'].reshape(len(g), -1)[:, 0][idx].mean(1) * self.C.d.get('_emit', 1.0)
        on = np.nonzero((e > 0.02) & (mm >= 0))[0]
        if not len(on):
            return mm, vcol
        c = vcol[idx[on]].mean(1) if vcol is not None else np.ones((len(on), 3), np.float32)
        rad = c * e[on, None]
        peak = rad.max(1)
        q = np.c_[np.round(rad / np.maximum(peak, 1e-6)[:, None] * 6), np.round(np.log2(np.maximum(peak, 1e-3)) * 2), mm[on]].astype(int)
        _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
        inv = inv.ravel()
        avg = np.zeros((len(first), 3)); np.add.at(avg, inv, rad); avg /= np.bincount(inv)[:, None]
        base = len(self.tm)
        for j, f in enumerate(first):
            m = list(self.tm[mm[on[f]]])
            m[4:7] = [float(x) for x in avg[j] * self.S.get('emitScale', 1.0)]
            m[11] = -1
            self.tm.append(m)
        mm = mm.copy(); mm[on] = base + inv
        return mm, vcol

    def _occ(self):
        return self.C.material('_', {'kind': 'occluder', 'color': [0.3, 0.3, 0.3]})

    def _fix_winding(self):
        """Trust shading normals over winding, so that inside-out triangles are not read as back faces."""
        if not len(self.I):
            return
        a, b, c = (self.P[self.I[:, k]] for k in range(3))
        fn = np.cross(b - a, c - a)
        flip = (fn * self.N[self.I].sum(1)).sum(1) < 0
        self.I[flip] = self.I[flip][:, ::-1]

    def _emitters(self, cell=1.0, maxn=256):
        """Glowing triangles become area lights, which sample without noise."""
        em, fl = self.tm[:, 4:7], self.tm[:, 7].astype(int)
        on = (em.max(1) > 0) & ((fl & (T.VISONLY | T.SKY)) == 0)
        if not on.any():
            return []
        sel = np.nonzero(on[self.M])[0]
        if not len(sel):
            return []
        tri = self.I[sel]
        A, B, Cc = self.P[tri[:, 0]], self.P[tri[:, 1]], self.P[tri[:, 2]]
        cr = np.cross(B - A, Cc - A)
        ar = np.linalg.norm(cr, axis=1) / 2
        fn = cr / np.maximum(ar * 2, 1e-12)[:, None]
        cen = (A + B + Cc) / 3
        mi = self.M[sel]
        rad = em[mi].copy()
        means = self.means
        for j in np.unique(mi):
            et = int(self.tm[j, 11])
            et = int(self.tm[j, 3]) if et == -2 else et
            if et >= 0:
                rad[mi == j] *= means.get(et, 1.0)
        b = self.C.bounds
        near = np.all((cen > b[:3] - 20) & (cen < b[3:] + 20), 1) & (ar > 1e-8)
        ax = np.abs(fn).argmax(1)
        face = ax * 2 + (fn[np.arange(len(fn)), ax] > 0)
        idx = np.nonzero(near)[0]
        out = []
        dedupe = self.S.get('emitDedupe', 0.8 if self.C.relight else 0)
        if len(idx):
            cell = self.S.get('emitCell', cell)
            while True:
                _, inv = np.unique(np.c_[np.floor(cen[idx] / cell).astype(int), face[idx]], axis=0, return_inverse=True)
                inv = inv.ravel()
                if inv.max() < maxn:
                    break
                cell *= 1.4
            o = np.argsort(inv, kind='stable')
            for q in np.split(o, np.nonzero(np.diff(inv[o]))[0] + 1):
                q = idx[q]
                w = ar[q]
                tot = w.sum()
                flux = (rad[q] * w[:, None]).sum(0)
                if flux.max() < self.S.get('minFlux', 0.03):
                    continue
                c = (cen[q] * w[:, None]).sum(0) / tot
                n = unit((fn[q] * w[:, None]).sum(0))
                u, v = basis(n)
                pts = np.concatenate([A[q], B[q], Cc[q]]) - c
                hu, hv = max(np.abs(pts @ u).max(), 0.02), max(np.abs(pts @ v).max(), 0.02)
                k = math.sqrt(min(1, tot / (4 * hu * hv)))
                hu, hv = hu * k, hv * k
                c = c + n * (0.03 + float(np.percentile(pts @ n, 90)))
                if dedupe and any(np.linalg.norm(np.asarray(l[1:4]) - c) < dedupe + max(hu, hv) * 0.5 for l in self.C.records):
                    continue
                two = T.L_TWO if (fl[mi[q[0]]] & T.TWO) else 0
                out.append(T.light(T.RECT, c, flux / (4 * hu * hv), float(np.clip(math.sqrt(flux.max() / 0.01), 1.5, 30)), n, 0, u * hu, v * hv, flags=two))
        self.tm[on, 7] = fl[on] | T.VISONLY
        return out


# ------------------------------------------------------------------ geometry for shipping
KEEP = ('pos', 'nrm', 'uv', 'col', 'tan', 'mask')
RELIEF = {'relief0': (30, 30, 30, 30), 'relief1': (8, 8, 8, 8), 'relief2': (30, 30, 30, 1.5)}   # neutral values of py/surface


class Geo:
    """Flat arrays with a material per triangle."""

    def __init__(self, a, I, M, extra=None):
        self.a, self.I, self.M = a, np.asarray(I, np.int64).reshape(-1, 3), np.asarray(M, np.int32)
        self.x = extra or {}

    P = property(lambda s: s.a['pos'])
    N = property(lambda s: s.a['nrm'])

    def __len__(self):
        return len(self.a['pos'])

    def remap(self, order, I, M=None):
        return Geo({k: v[order] for k, v in self.a.items()}, I, self.M if M is None else M, {k: v[order] for k, v in self.x.items()})

    def take(self, sel):
        I = self.I[sel]
        u, inv = np.unique(I, return_inverse=True)
        return self.remap(u, inv.reshape(-1, 3), self.M[sel])

    def areas(self):
        p = self.P[self.I]
        return 0.5 * np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)


def geo_of(mesh, mats, C, scale_uv=True, **extra):
    a = {k: v for k, v in mesh.a.items() if k not in ('uv1', 'joints', 'weights')}
    if 'uv' not in a:
        a['uv'] = np.zeros((len(mesh), 2), np.float32)
    M = np.asarray(mats, np.int32)[mesh.tri_mat()]
    if scale_uv:
        # surfaces keep metric UVs; textures the set carries itself get their repeat baked in
        sc = np.array([1.0 if C.mats[i].surface or not C.mats[i].size else C.mats[i].size for i in mats], np.float32)
        if (sc != 1).any():
            vs = np.ones(len(mesh), np.float32)
            vs[mesh.idx.ravel()] = np.repeat(sc[mesh.tri_mat()], 3)
            a['uv'] = a['uv'] / vs[:, None]
    return Geo(a, mesh.idx, M, {k: np.full(len(mesh), v) for k, v in extra.items()})


def concat(gs):
    names = list(dict.fromkeys(k for g in gs for k in g.a))
    a = {}
    for k in names:
        ref = next(g.a[k] for g in gs if k in g.a)
        fill = np.asarray(RELIEF.get(k) or kitgeo.DEFAULTS.get(k, np.zeros(ref.shape[1:])), ref.dtype)
        a[k] = np.concatenate([g.a[k] if k in g.a else np.broadcast_to(fill, (len(g),) + ref.shape[1:]) for g in gs])
    off = np.cumsum([0] + [len(g) for g in gs[:-1]])
    x = {k: np.concatenate([g.x[k] for g in gs]) for k in gs[0].x}
    return Geo(a, np.concatenate([g.I + o for g, o in zip(gs, off)]), np.concatenate([g.M for g in gs]), x)


def clean(g):
    I = g.I
    ok = (g.areas() > 1e-10) & (I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])
    return g if ok.all() else g.take(ok)


def subdivide(g, edge, limit=60000):
    """Bisect long edges so that vertex light has somewhere to land."""
    budget = len(g.I) + limit
    for _ in range(12):
        P, I = g.P, g.I
        L = np.stack([np.linalg.norm(P[I[:, (k + 1) % 3]] - P[I[:, k]], axis=1) for k in range(3)], 1)
        long_ = L.max(1) > edge
        if not long_.any() or len(I) + long_.sum() > budget:
            break
        k = L[long_].argmax(1)
        T3 = I[long_][np.arange(len(k))[:, None], (k[:, None] + np.arange(3)) % 3]
        ue, inv = np.unique(np.sort(T3[:, :2], 1), axis=0, return_inverse=True)
        n = len(g); mid_i = inv.ravel() + n

        def mid(v):
            m = (v[ue[:, 0]].astype(np.float64) + v[ue[:, 1]]) / 2
            return np.concatenate([v, (np.round(m) if v.dtype.kind in 'ui' else m).astype(v.dtype)])
        a = {q: mid(v) for q, v in g.a.items()}
        a['nrm'][n:] = kitgeo.normalize(a['nrm'][n:])
        x = {q: np.concatenate([v, v[ue[:, 0]]]) for q, v in g.x.items()}
        new = np.concatenate([np.c_[T3[:, 0], mid_i, T3[:, 2]], np.c_[mid_i, T3[:, 1], T3[:, 2]]])
        g = Geo(a, np.concatenate([I[~long_], new]), np.concatenate([g.M[~long_], g.M[long_], g.M[long_]]), x)
    return g


def inset(g, cell):
    """Per-vertex offset toward the middle of the faces it belongs to, so that samples for corners
    tucked under a frame or into a wall are taken where the face is seen."""
    c = g.P[g.I].mean(1)
    acc = np.zeros((len(g), 3)); cnt = np.zeros(len(g))
    for k in range(3):
        np.add.at(acc, g.I[:, k], c - g.P[g.I[:, k]]); np.add.at(cnt, g.I[:, k], 1)
    d = acc / np.maximum(cnt, 1)[:, None]
    l = np.linalg.norm(d, axis=1, keepdims=True)
    return (d / np.maximum(l, 1e-9) * np.minimum(l * 0.6, cell * 0.5)).astype(np.float32)


def classify(C, S, it, g, mi):
    m = C.mats[mi]
    if it.lit == 'occluder' or m.kind == 'occluder':
        return None
    if m.kind == 'emissive' and m.src.get('group'):
        return it.lit if it.lit in ('lightmap', 'vertex', 'probe') else 'vertex' if S['vertexLight'] else 'probe'
    if m.kind in ('emissive', 'unlit', 'backdrop'):
        return 'none'
    if it.lit in ('lightmap', 'vertex', 'probe', 'none'):
        mode = it.lit
    elif m.kind in ('glass', 'water'):
        mode = 'probe'
    elif m.kind in ('cutout', 'foliage', 'decal') or it.tag:
        mode = 'vertex'
    elif it.vis and np.ptp(g.P, 0).max() < 2.5:
        mode = 'vertex'   # dressing that comes and goes stays out of the shared atlas
    elif it.inst:
        mode = 'vertex'
    else:
        ext = np.sort(np.ptp(g.P, 0))
        area = g.areas().sum()
        dens = len(g.I) / max(area, 1e-6)
        mode = 'lightmap' if (ext[1] > 0.4 and area > 0.5 and dens < 600) or (ext[2] > 3 and ext[1] > 0.2 and dens < 300) else 'vertex'
    if mode == 'lightmap' and not S['lightmaps']:
        mode = 'vertex'
    if mode == 'vertex' and not S['vertexLight']:
        mode = 'probe'
    return mode


def thin_outside(g, b, k):
    """Faces that look away from the play area, or lie well outside it, get fewer texels."""
    if k >= 1 or not len(g.I):
        return g
    p = g.P[g.I]; c = p.mean(1)
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    n *= np.where((n * g.N[g.I[:, 0]]).sum(1, keepdims=True) < 0, -1, 1)
    q = c + n * 0.25
    out = np.any((q < b[:3] - 0.05) | (q > b[3:] + 0.05), 1) & np.any((c < b[:3] + 0.01) | (c > b[3:] - 0.01), 1)
    if not out.any() or out.all():
        return g
    # split vertices along the boundary so each side is its own island
    a, o = g.take(~out), g.take(out)
    o.x['dk'] = o.x['dk'] * k; o.x['isl'] = o.x['isl'] + g.x['isl'].max() + 1
    return concat([a, o])


def add_relief(g, C, S):
    """Gives surface-shaded parts of a batch the relief data py/surface wants for cut silhouettes and edge wear.
    Done here because the runtime cannot redo it without losing the link between vertices and their baked light."""
    from .materials import relief_tool
    if not S.get('relief', True) or 'relief0' in g.a:
        return g
    depth = np.array([C.mats[i].depth if C.mats[i].surface and C.mats[i].kind == 'opaque' else 0.0 for i in range(len(C.mats))])
    sel = depth[g.M] > 0
    if not sel.any() or sel.sum() > S.get('reliefTris', 150000):
        return g
    tool = relief_tool()
    if tool is None:
        return g
    parts = [] if sel.all() else [g.take(~sel)]
    # one pass per depth band, so that brick is cut and plaster is not
    band = np.where(depth[g.M] >= 0.006, 1, 0)
    for b in (0, 1):
        m = sel & (band == b)
        if not m.any():
            continue
        sub = g.take(m)
        try:
            r = tool.analyse(sub.P, sub.N, sub.I.ravel(), depth=float(depth[sub.M].max()), cut=bool(b))
        except Exception as e:  # noqa: BLE001
            log(f'relief skipped: {e}')
            return g
        if r is not None and len(r['idx']) == sub.I.size:
            sub = sub.remap(r['src'], np.asarray(r['idx']).reshape(-1, 3))
            for k in RELIEF:
                sub.a[k] = np.asarray(r[k], np.float32).reshape(-1, 4)
        parts.append(sub)
    return concat(parts) if len(parts) > 1 else parts[0]


class Layout:
    """How the scene's geometry is split for baking and shipping. Shared by every variant."""

    def __init__(self, C, S):
        self.C, self.S = C, S
        self.chunks, self.insts, self.lm, self.vl, self.bind = [], [], None, None, []
        self.scopes = [None]   # distinct sets of variants that own geometry; 0 is everyone
        (self._relight if C.relight else self._set)()

    def scope(self, it):
        if it.vis not in self.scopes:
            self.scopes.append(it.vis)
        return self.scopes.index(it.vis)

    def live(self, name):
        """Per scope: does it exist in variant `name`?"""
        return np.array([s is None or name in s for s in self.scopes])

    # ---- authored sets
    def _set(self):
        C, S = self.C, self.S
        buckets, groups = {}, {}
        for n, it in enumerate(C.items):
            if it.group is not None:
                groups.setdefault((it.src, tuple(it.mats), it.detail, self.scope(it)), []).append(it)
                continue
            g = clean(geo_of(it.mesh, it.mats, C, isl=n, dk=np.float32(it.e.get('density', 1.0))))
            if not len(g.I):
                continue
            modes = {}
            for mi in np.unique(g.M):
                sub = g if len(it.mats) == 1 else g.take(g.M == mi)
                modes.setdefault(classify(C, S, it, sub, mi), []).append(mi)
            for mode, mis in modes.items():
                if mode is None:
                    continue
                sub = g if len(modes) == 1 else g.take(np.isin(g.M, mis))
                if mode == 'vertex':
                    ext = np.ptp(sub.P, 0).max()
                    if not it.inst and ext > S['cell'] * 3 and len(sub.I) < 20000:
                        sub = subdivide(sub, max(S['cell'] * 3, 0.4, ext / 32), 8000)
                    elif it.inst and ext > S['cell'] * 2:
                        # a canvas or table top made of two triangles needs samples inside it
                        sub = subdivide(sub, max(S['cell'] * 2, 0.25, ext / 12), 1500)
                cell = (0, 0)
                if S['chunk'] and not it.tag:
                    c = sub.P.mean(0)
                    cell = (int(c[0] // S['chunk']), int(c[2] // S['chunk']))
                buckets.setdefault((mode, it.tag, it.detail, cell, bool(it.e.get('cast', True)), self.scope(it)), []).append(sub)
        lm = [g for k, gs in buckets.items() if k[0] == 'lightmap' for g in gs]
        if lm:
            keys = [k for k in buckets if k[0] == 'lightmap']
            parts = []
            for ci, k in enumerate(keys):
                for g in buckets[k]:
                    g.x['ck'] = np.full(len(g), ci, np.int32)
                    parts.append(g)
            g = concat(parts)
            if C.d.get('bounds') is not None:
                g = thin_outside(g, C.bounds, S.get('outsideDensity', 0.2))
            t = time.time()
            vm, I, uv, W, H = lmap.unwrap(g.P, g.N, g.I, S['texel'], g.x['isl'], g.x['dk'], S['maxSize'])
            log(f'unwrapped {len(g.I)} triangles into {W}x{H} in {time.time() - t:.1f}s')
            g = g.remap(vm, I)
            g.a['uv1'] = (uv / [W, H]).astype(np.float32)
            ck = g.x['ck'][g.I[:, 0]]
            self.lm = dict(g=g, uv=uv, W=W, H=H, scope=np.array([k[5] for k in keys])[ck])
            for ci, k in enumerate(keys):
                buckets[k] = [g.take(ck == ci)]
        nv = 0
        vparts = []
        vsc = []
        for (mode, tag, detail, cell, cast, sc), gs in buckets.items():
            g = concat(gs)
            if mode != 'none':
                g = add_relief(g, C, S)
            ch = dict(mode=mode, tag=tag, detail=detail, cast=cast, g=g, vis=self.scopes[sc])
            self._order(ch, lods=S['lods'] and mode == 'vertex' and len(g.I) > 3000)
            if mode == 'vertex':
                ch['v0'] = nv
                nv += len(ch['g'])
                vparts.append(ch['g']); vsc.append(np.full(len(ch['g']), sc))
            self.chunks.append(ch)
        if vparts:
            P = np.concatenate([g.P for g in vparts]); N = np.concatenate([g.N for g in vparts])
            self._points(P, N, np.concatenate([self._soft(g) for g in vparts]), np.concatenate([inset(g, S['cell']) for g in vparts]), np.concatenate(vsc))
        for (src, mats, detail, sc), its in groups.items():
            g = geo_of(its[0].local, mats, C)
            ch = dict(mode='probe', g=g, detail=detail, M=np.array([it.M for it in its]), cast=bool(its[0].e.get('cast', True)), vis=self.scopes[sc])
            self._order(ch, lods=S['lods'] and len(g.I) > 500)
            self.insts.append(ch)

    def _soft(self, g):
        """Per vertex: how much light passes through (cloth, leaves)."""
        t = np.array([m.trans for m in self.C.mats], np.float32)
        out = np.zeros(len(g), np.float32)
        out[g.I.ravel()] = np.repeat(t[g.M], 3)
        return out

    def _points(self, P, N, soft=None, pull=None, scope=None):
        if scope is None or not scope.any():
            sp, sn, nb, w, cell = lmap.light_points(P, N, self.S['cell'], self.S['maxv'], pull)
            ss = np.zeros(len(sp), int)
        else:
            # samples are never shared between geometry that exists in different variants
            parts, nb, w, off, cell = [], np.zeros((len(P), 3), np.int32), np.zeros((len(P), 3)), 0, 0
            for sc in np.unique(scope):
                i = np.nonzero(scope == sc)[0]
                cap = max(64, int(self.S['maxv'] * len(i) / len(P)))
                a, b, c, d, cl = lmap.light_points(P[i], N[i], self.S['cell'], cap, None if pull is None else pull[i])
                nb[i], w[i] = c + off, d
                parts.append((a, b, np.full(len(a), sc))); off += len(a); cell = max(cell, cl)
            sp, sn, ss = (np.concatenate(x) for x in zip(*parts))
        # keep the two strongest references per vertex
        o = np.argsort(-w, 1)[:, :2]
        nb, w = np.take_along_axis(nb, o, 1), np.take_along_axis(w, o, 1)
        w = w / w.sum(1, keepdims=True)
        w = np.round(w[:, 1] * 15) / 15
        nb = np.where((w == 0)[:, None] & (np.arange(2) == 1), nb[:, :1], nb)
        self.vl = dict(P=sp, N=sn, nb=nb, w=np.c_[1 - w, w].astype(np.float32), cell=cell, n=len(P), vP=P, vN=N, scope=ss,
                       vscope=np.zeros(len(P), int) if scope is None else scope)
        if soft is not None and soft.any():
            tr = np.zeros(len(sp), np.float32); np.maximum.at(tr, nb[:, 0], soft)
            self.vl['trans'] = tr; self.vl['vsoft'] = soft

    def _order(self, ch, lods=False):
        """Sort by material, build LODs and fix the final vertex order."""
        g, C = ch['g'], self.C
        um, inv = np.unique(g.M, return_inverse=True)
        attrs = {k: v for k, v in g.a.items() if k not in ('pos', 'nrm', 'uv')}
        mesh = kitgeo.Mesh(g.P, g.I, g.N, g.a['uv'], mat=inv.ravel(), materials=[(str(int(i)), {}) for i in um], extra=attrs)
        if lods:
            kitgeo.make_lods(mesh, (0.5, 0.2), err=(0.01, 0.04), min_tris=200)
        mesh, _ = kitgeo.optimize(mesh)
        ch['mesh'] = mesh
        ch['g'] = Geo(mesh.a, mesh.idx, np.array([int(m) for m, _ in mesh.materials])[mesh.tri_mat()])

    # ---- captured host scenes: geometry stays where it is
    def _relight(self):
        C, S = self.C, self.S
        lm, vl, nv = [], [], 0
        if not (S['lightmaps'] or S['vertexLight']):
            return
        for n, it in enumerate(C.items):
            key = it.e.get('key')
            if not key or it.lit == 'occluder':
                continue
            g = geo_of(it.mesh, it.mats, C, False)
            comp, ncomp = components(g)
            ar = g.areas()
            mode = np.zeros(len(g.I), np.int8)   # 0 probe, 1 lightmap, 2 vertex
            if it.lit in ('lightmap', 'vertex', 'probe', 'none'):
                mode[:] = {'lightmap': 1, 'vertex': 2}.get(it.lit, 0)
            else:
                mode = classify_parts(C, S, g, comp, ncomp, ar)
            if not S['lightmaps']:
                mode[mode == 1] = 2
            if not S['vertexLight']:
                mode[mode == 2] = 0
            if not mode.any():
                continue
            if (mode == 1).any() and (mode != 1).any() and not S.get('hybrid', True):
                mode[:] = 1 if ar[mode == 1].sum() > ar[mode != 1].sum() else 2
            if not (mode == 1).any():
                self.bind.append(dict(key=key, mode='vertex', v0=nv, n=len(g), **self._own(it)))
                vl.append((g.P, g.N, inset(g, S['cell']), np.full(len(g), self.scope(it)))); nv += len(g)
                continue
            mode[mode == 0] = 2
            lm.append((key, g, mode, comp + n * 1000000, it))
        if lm:
            # unwrap only the lightmapped triangles of every host mesh together
            Ps, Ns, Is, isl, dk, off, src = [], [], [], [], [], 0, []
            for i, (key, g, mode, comp, it) in enumerate(lm):
                sel = np.nonzero(mode == 1)[0]
                Ps.append(g.P); Ns.append(g.N); Is.append(g.I[sel] + off); off += len(g)
                isl.append(comp[sel]); dk.append(np.full(len(sel), it.e.get('density', 1.0), np.float32)); src.append(sel)
            P, N, I = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Is)
            _, isl = np.unique(np.concatenate(isl), return_inverse=True)
            dk = np.concatenate(dk)
            vi, vs = np.zeros(len(P), np.int64), np.ones(len(P), np.float32)
            vi[I.ravel()] = np.repeat(isl, 3); vs[I.ravel()] = np.repeat(dk, 3)
            t = time.time()
            vm, J, uv, W, H = lmap.unwrap(P, N, I, S['texel'], vi, vs, S['maxSize'])
            log(f'unwrapped {len(I)} host triangles into {W}x{H} in {time.time() - t:.1f}s')
            if len(J) != len(I):
                raise RuntimeError('unwrap changed the triangle count')
            self.lm = dict(g=Geo({'pos': P[vm], 'nrm': N[vm]}, J, np.zeros(len(J), np.int32)), uv=uv, W=W, H=H,
                           scope=np.concatenate([np.full(len(s), self.scope(x[4])) for x, s in zip(lm, src)]))
            base = toff = 0
            for (key, g, mode, comp, it), sel in zip(lm, src):
                Jm = J[toff:toff + len(sel)]; toff += len(sel)
                used, inv = np.unique(Jm, return_inverse=True)
                remap, nuv = [vm[used] - base], [uv[used] / [W, H]]
                out = np.zeros_like(g.I); out[sel] = inv.reshape(-1, 3)
                e = dict(key=key, mode='lightmap', n=len(g), **self._own(it))
                rest = mode != 1
                if rest.any():
                    ru, rinv = np.unique(g.I[rest], return_inverse=True)
                    out[rest] = rinv.reshape(-1, 3) + len(used)
                    remap.append(ru); nuv.append(np.full((len(ru), 2), -1.0))
                    e.update(v0=nv, vn=len(ru), split=len(used))
                    vl.append((g.P[ru], g.N[ru], inset(g, S['cell'])[ru], np.full(len(ru), self.scope(it)))); nv += len(ru)
                e.update(remap=np.concatenate(remap), I=out, uv=np.concatenate(nuv).astype(np.float32))
                self.bind.append(e)
                base += len(g)
        if vl:
            P, N, pull, sc = (np.concatenate(a) for a in zip(*vl))
            self._points(P, N, None, pull, sc)

    @staticmethod
    def _own(it):
        o = {}
        if it.vis:
            o['variants'] = list(it.vis)
        if it.e.get('hostKey'):
            o['host'] = it.e['hostKey']
        return o


def components(g):
    """Connected pieces of a mesh, joined through shared positions."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    q = np.round(g.P * 500).astype(np.int64)
    _, w = np.unique(q, axis=0, return_inverse=True)
    w = w.ravel(); T3 = w[g.I]; n = w.max() + 1
    G = coo_matrix((np.ones(len(T3) * 2, np.int8), (T3[:, :2].ravel(), T3[:, 1:].ravel())), shape=(n, n))
    k, lab = connected_components(G, directed=False)
    _, comp = np.unique(lab[T3[:, 0]], return_inverse=True)
    comp = comp.ravel()
    return comp, int(comp.max()) + 1 if len(comp) else 0


def classify_parts(C, S, g, comp, n, ar):
    """Per triangle: 1 lightmap for broad simple pieces, 2 vertex light for dense or small ones, 0 neither."""
    P = g.P[g.I]
    lo = np.full((n, 3), np.inf); hi = np.full((n, 3), -np.inf)
    np.minimum.at(lo, comp, P.min(1)); np.maximum.at(hi, comp, P.max(1))
    area = np.bincount(comp, ar, n); cnt = np.bincount(comp, minlength=n)
    ext = np.sort(hi - lo, 1)
    dens = cnt / np.maximum(area, 1e-6)
    big = ((ext[:, 1] > 0.35) & (area > 0.4) & (dens < 400)) | ((ext[:, 2] > 2.5) & (ext[:, 1] > 0.15) & (dens < 250))
    # long thin trims and coarse small boxes still read better from a lightmap than from eight vertices
    coarse = (dens < 60) & (area > 0.08) & (ext[:, 2] > 0.5)
    b, pad = C.bounds, S.get('reach', 6.0)
    near = np.all((hi > b[:3] - pad) & (lo < b[3:] + pad), 1)
    # ground planes kilometres wide would eat the atlas
    huge = area > max(4 * np.prod(np.sort(b[3:] - b[:3])[1:]), 400) * 2
    mode = np.where(~near | huge, 0, np.where(big | coarse, 1, 2)).astype(np.int8)[comp]
    kinds = np.array([{'cutout': 2, 'foliage': 2, 'decal': 2, 'glass': 0, 'water': 0, 'emissive': 0, 'unlit': 0, 'backdrop': 0}.get(m.kind, 9) for m in C.mats], np.int8)
    k = kinds[g.M]
    return np.where(k == 9, mode, k).astype(np.int8)


# ------------------------------------------------------------------ tracing
def volumes_for(C, S):
    vols = C.d.get('volumes') or []
    if not vols:
        b = C.bounds.copy()
        ext = b[3:] - b[:3]
        # long corridors are sized by their area, so that they do not pay for a square
        span = max(min(max(ext[0], ext[2]), math.sqrt(ext[0] * ext[2]) * 1.5), 1e-3)
        cell = S.get('volumeCell') or float(np.clip(span / 24, 0.35, 4.0))
        cell /= S.get('fine', 1.0)
        vols = [{'bounds': list(b), 'cell': cell}]
    out = []
    for v in vols:
        b = np.array(v.get('bounds', C.bounds), float)
        ext = np.maximum(b[3:] - b[:3], 0.1)
        cell = float(v.get('cell') or 0.5)
        cap = min(v.get('max', 12000), S['maxp'] if not S.get('budget') else max(32, S['maxp'] // len(vols)))
        while np.prod(np.maximum(2, np.round(ext / cell))) > cap:
            cell *= 1.1
        dims = np.maximum(2, np.round(ext / cell).astype(int))
        dims[1] = max(dims[1], 3)
        step = ext / dims
        ax = [b[i] + (np.arange(dims[i]) + 0.5) * step[i] for i in range(3)]
        Z, Y, X = np.meshgrid(ax[2], ax[1], ax[0], indexing='ij')
        out.append(dict(lo=b[:3] + step / 2, step=step, dims=dims, P=np.c_[X.ravel(), Y.ravel(), Z.ravel()], bounds=b))
    return out


def voff(v):
    return min(0.02, max(0.006, v['cell'] * 0.08))


def detail_ao(L, S, tr, name=None):
    """Occlusion finer than the sample spacing, relative to what each sample sees.
    Each scope is measured once, in the first variant that has it."""
    v = L.vl
    if not S.get('detailAO', True):
        return
    done = v.setdefault('measured', set())
    todo = [i for i, on in enumerate(L.live(name)) if on and i not in done]
    if not todo:
        return
    done.update(todo)
    rad = float(np.clip(v['cell'] * 2.5, 0.2, 1.0))
    vi, si = np.nonzero(np.isin(v['vscope'], todo))[0], np.nonzero(np.isin(v['scope'], todo))[0]
    if not len(vi):
        return
    a = tr.ao(v['vP'][vi] + v['vN'][vi] * 0.004, v['vN'][vi], 32 if S['quality'] != 'preview' else 12, rad)[:, 0]
    b = np.ones(len(v['P']), np.float32)
    b[si] = tr.ao(v['P'][si] + v['N'][si] * voff(v), v['N'][si], 48, rad)[:, 0]
    ref = (b[v['nb'][vi]] * v['w'][vi]).sum(1)
    d = np.clip((a + 0.2) / (ref + 0.2), 0.375, 1.5).astype(np.float32)
    if 'vsoft' in v:
        d = np.where(v['vsoft'][vi] > 0, 1 + (d - 1) * 0.5, d)
    v.setdefault('detail', np.ones(v['n'], np.float32))[vi] = d


def _some(fn, n, keep):
    """Trace only the samples in `keep`; the rest come back marked invalid."""
    if keep is None or keep.all():
        return fn(slice(None))
    out = np.zeros((n, 20), np.float32)
    out[:, 11] = 1
    i = np.nonzero(keep)[0]
    if len(i):
        out[i] = fn(i)
    return out


def trace(C, S, L, W):
    R = {}
    t0 = time.time()
    tr = W.T
    k = 1
    if W.build_cache(spp={'preview': 24, 'draft': 64}.get(S['quality'], 128)):
        k = 3   # cached gathers are cheap, so take more of them
    live = L.live(C.variant)
    if L.lm and S['lightmaps']:
        g, uv, w, h = L.lm['g'], L.lm['uv'], L.lm['W'], L.lm['H']
        rs = L.lm.get('rs') or lmap.rasterize(g.P, g.N, g.I, uv, w, h)
        L.lm['rs'] = rs
        fn = rs['fn'] * np.where((rs['fn'] * rs['N']).sum(1, keepdims=True) < 0, -1, 1)
        texel = np.linalg.norm(rs['Tu'], axis=1)
        eps = np.clip(texel * 0.05, 0.003, 0.03)[:, None]
        J = np.c_[rs['Tu'] * 0.5, rs['Tv'] * 0.5]
        J[rs['edge']] *= 0.3
        t = time.time()
        O = rs['P'] + fn * eps
        R['lm'] = _some(lambda i: tr.surface(O[i], rs['N'][i], J[i], S['spp'] * k, S['dspp'], S['aoRadius']), len(O), live[L.lm['scope'][rs['t']]])
        log(f'lightmap: {len(fn)} texels x {S["spp"] * k} paths in {time.time() - t:.1f}s')
    if L.vl and S['vertexLight']:
        t = time.time()
        off = voff(L.vl)
        O, on = L.vl['P'] + L.vl['N'] * off, live[L.vl['scope']]
        R['vl'] = _some(lambda i: tr.surface(O[i], L.vl['N'][i], None, S['vspp'] * k, max(8, S['dspp'] // 2), S['aoRadius']), len(O), on)
        if 'trans' in L.vl and (on & (L.vl['trans'] > 0)).any():
            # thin cloth and leaves also carry the light that reaches their far side
            i = np.nonzero((L.vl['trans'] > 0) & on)[0]
            P, N, kt = L.vl['P'][i], L.vl['N'][i], L.vl['trans'][i][:, None]
            back = tr.surface(P - N * off, -N, None, S['vspp'] * k, max(8, S['dspp'] // 2), S['aoRadius'])
            front = R['vl'][i]
            front[:, 0:6] = front[:, 0:6] * (1 - kt * 0.5) + back[:, 0:6] * kt
            front[:, 6:9] = front[:, 6:9] + back[:, 6:9] * kt; front[:, 9] += back[:, 9] * kt[:, 0]
            front[:, 11] = np.minimum(front[:, 11], back[:, 11]); front[:, 17] = 0
            R['vl'][i] = front
        log(f'vertex light: {len(L.vl["P"])} samples in {time.time() - t:.1f}s')
    R['vols'] = volumes_for(C, S)
    for v in R['vols']:
        t = time.time()
        v['o'], v['k'] = tr.probes(v['P'], S['pspp'] * min(k, 2), max(16, S['dspp']), v['step'], max(1, S['keys']))
        log(f'volume {"x".join(map(str, v["dims"]))}: {len(v["P"])} probes in {time.time() - t:.1f}s')
    group_shares(C, S, W, R)
    R['probes'] = []
    if S['probes']:
        plist = list(C.d.get('probes') or [])
        if not plist:
            b = C.bounds
            c = (b[:3] + b[3:]) / 2
            c[1] = b[1] + min(1.6, (b[4] - b[1]) / 2)
            plist = [{'pos': list(c), 'box': list(b) if C.d.get('indoor') else None}]
        for p in plist[:8]:
            w = int(p.get('size', S.get('probeSize', 256)))
            if S.get('budget'):
                w = min(w, S.get('probeSize', 256))
            img = tr.pano(p['pos'], w, S['pano'])
            R['probes'].append({**p, 'img': np.maximum(T.denoise(img), 0)})
    log(f'traced in {time.time() - t0:.1f}s')
    return R


def live_groups(C, S):
    """Light groups whose share of the bake is stored, so the runtime can dim or flicker them."""
    want = S.get('liveGroups', 'auto')
    if not want:
        return []
    have = list(dict.fromkeys(l['group'] for l in C.rec_src if l.get('group')))
    if want is True:
        return have[:8]
    if want != 'auto':
        return [g for g in have if g in want]
    flick = list(dict.fromkeys(l['group'] for l in C.rec_src if l.get('flicker') and l.get('group')))
    return (flick + [g for g in have if g not in flick])[:S.get('maxLiveGroups', 4)]


def group_shares(C, S, W, R):
    """Per probe, the fraction of baked light each live group contributes."""
    groups = live_groups(C, S)
    if not groups:
        return
    t = time.time()
    for v in R['vols']:
        nx, ny, nz = v['dims']
        n = len(v['P'])
        # measure on a thinned grid and spread the result
        stride = max(1, int(round((n / 600) ** (1 / 3))))
        idx = np.arange(n).reshape(nz, ny, nx)[::stride, ::stride, ::stride].ravel()
        idx = idx[v['o'][idx, 37] > 0.5]
        v['share'], v['shareAt'] = {}, idx
    spp = 48 if S['quality'] == 'preview' else 128
    for g in groups:
        W.solo(g)
        for v in R['vols']:
            idx = v['shareAt']
            if not len(idx):
                continue
            o = W.T.probes(v['P'][idx], spp, 16, v['step'])
            mine = (o[:, 0:3] + o[:, 12:15]) @ LUM
            tot = (v['o'][idx, 0:3] + v['o'][idx, 12:15]) @ LUM
            f = np.clip(mine / np.maximum(tot, 1e-7), 0, 1)
            d, j = cKDTree(v['P'][idx]).query(v['P'], k=min(6, len(idx)))
            d, j = d.reshape(len(v['P']), -1), j.reshape(len(v['P']), -1)
            w = 1 / (d + v['step'].min() * 0.5) ** 2
            v['share'][g] = ((f[j] * w).sum(1) / w.sum(1)).astype(np.float32)
    W.solo()
    log(f'group shares for {", ".join(groups)} in {time.time() - t:.1f}s')


# ------------------------------------------------------------------ finishing
def host_level(C):
    """Area-weighted level of the irradiance the host used, when it was captured. Averaged in sqrt so hot spots count less."""
    tot = area = 0.0
    b = C.bounds
    for it in C.items:
        e = it.mesh.a.get('hostE')
        if e is None or not it.on:
            continue
        p = it.mesh.pos[it.mesh.idx]
        a = 0.5 * np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
        c = p.mean(1)
        a = a * np.all((c > b[:3] - 0.2) & (c < b[3:] + 0.2), 1)
        tot += float((np.sqrt(np.maximum(e.reshape(-1)[it.mesh.idx].mean(1), 0)) * a).sum()); area += float(a.sum())
    return (tot / area) ** 2 if area > 0 else None


def exposure_gain(C, S, R):
    bias = 2.0 ** float(S['exposureBias'])
    if S['exposure'] == 'match':
        want = host_level(C)
        src = R.get('lm', R.get('vl'))
        if want:
            have = 0
            if src is not None:
                o = src[(src[:, 11] < 0.25) & (src[:, 17] < 0.9)]
                have = float(np.sqrt(np.maximum((o[:, 0:3] + o[:, 3:6]) @ LUM, 0)).mean() ** 2) if len(o) else 0
            else:
                # without surface samples, read the probes the way a wall would
                o = np.concatenate([v['o'][v['o'][:, 37] > 0] for v in R['vols']])
                if len(o):
                    sh = (o[:, :12] + o[:, 12:24]).reshape(-1, 4, 3) @ LUM
                    e = np.concatenate([sh[:, 0] + s * sh[:, a] for a in (1, 2, 3) for s in (1, -1)])
                    have = float(np.sqrt(np.maximum(e, 0)).mean() ** 2)
            if have > 1e-6:
                return float(np.clip(want / have, 0.05, 40)) * bias
        return exposure_gain(C, {**S, 'exposure': 'auto'}, R)
    if S['exposure'] != 'auto':
        return float(S['exposure']) * bias
    E = []
    for v in R['vols']:
        o = v['o']
        ok = (o[:, 37] > 0) & (v['P'][:, 1] < v['bounds'][1] + max(2.6, v['step'][1] * 2))
        if ok.sum() < 4:
            ok = o[:, 37] > 0
        if not ok.any():
            ok = np.ones(len(o), bool)
        e = (o[:, 0:3] + o[:, 12:15]) @ LUM
        if C.sun and not C.sun['baked']:
            e = e + o[:, 24] * float(C.sun['E'] @ LUM) * 0.25
        E.append(e[ok])
    e = np.concatenate(E)
    avg = 0.5 * math.exp(np.mean(np.log(np.maximum(e, 1e-4)))) + 0.5 * float(np.percentile(e, 75))
    # a 25% grey card under this light lands near exposureKey
    return float(np.clip(S['exposureKey'] / max(avg * 0.25 / math.pi, 1e-6), 0.02, 60)) * bias


def rolloff(E, knee):
    """Ease hot spots beside lamps so that they keep colour and detail."""
    if not knee:
        return E
    l = E @ LUM
    over = np.maximum(l - knee, 0)
    f = np.where(l > knee, (knee + over / (1 + over / (knee * 2.5))) / np.maximum(l, 1e-6), 1.0)
    return (E * f[..., None]).astype(np.float32)


def dirvec(o):
    return o[:, 6:9] / np.maximum(o[:, 9:10], 1e-8)


def isolated(mask, cover):
    """Valid texels stranded among hidden ones."""
    f = lambda a: ndimage.uniform_filter(a.astype(np.float32), 7)
    return mask & (f(mask) < 0.15 * f(cover))


def encode_lightmap(E, mask=None, want='auto'):
    """-> (image, encoding, scale). sqrt keeps gradients finer; log covers extreme ranges."""
    v = (E[mask] if mask is not None and mask.any() else E.reshape(-1, 3)).max(1)
    v = v[v > 1e-6]
    if want != 'log' and len(v):
        p10, p50, p99, p998 = np.percentile(v, [10, 50, 99, 99.8])
        # spend the 8 bits where most surfaces are; the brightest slivers ease into the top
        top = float(f'{max(min(p998 * 1.02, max(p99 * 1.15, p50 * 6)), 1e-4):.4g}')
        if want == 'sqrt' or p50 > top / 60:
            k = top * 0.7
            pk = np.maximum(E.max(-1, keepdims=True), 1e-9)
            over = np.maximum(pk - k, 0)
            E = E * np.where(pk > k, (k + (top - k) * (1 - np.exp(-over / (top - k)))) / pk, 1.0)
            return np.sqrt(np.clip(E / top, 0, 1)), 'sqrt', top
    sc = log_scale(E)
    return enc_log(E, sc), 'log', sc


def save_lightmap(enc, path, S):
    """Lossless when it fits the budget, since lossy blocks show on smooth walls."""
    import io
    from PIL import Image
    want = S.get('lossless', 'auto')
    if want:
        # chroma varies slowly; coarsening it a little saves a third of the bytes
        y = enc.mean(-1, keepdims=True)
        c = np.round((enc - y) * 255 / 2) * 2 / 255
        im = Image.fromarray(u8(np.clip(y + c, 0, 1)))
        b = io.BytesIO(); im.save(b, 'webp', lossless=True, quality=50, method=4)
        if want is True or b.tell() <= S.get('losslessKB', 700) * 1000:
            open(path, 'wb').write(b.getvalue())
            return b.tell()
    return save_img(enc, path, S.get('webp', 95))


def fit_lightmap(enc, path, S, room):
    """Save within `room` bytes: lower the quality, then the resolution."""
    n = save_lightmap(enc, path, {**S, 'losslessKB': min(S.get('losslessKB', 700), room / 1000)})
    if n <= room:
        return n
    H, W = enc.shape[:2]
    img = enc
    for _ in range(6):
        for q in (92, 86, 80):
            n = save_img(img, path, q)
            if n <= room:
                return n
        k = max(0.5, math.sqrt(room / n) * 0.95)
        w, h = max(16, int(img.shape[1] * k)), max(16, int(img.shape[0] * k))
        if (h, w) == img.shape[:2]:
            break
        img = cv2.resize(enc.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA)
    return n


def finish_lm(C, S, L, R, X):
    rs, o, W, H = L.lm['rs'], R['lm'], L.lm['W'], L.lm['H']
    ys, xs = rs['ys'], rs['xs']
    valid = (o[:, 11] < 0.25) & (o[:, 17] < 0.9)
    if not valid.any():
        valid[:] = True

    def img(v):
        a = np.zeros((H, W) + v.shape[1:], np.float32)
        a[ys, xs] = v
        return a
    mask, cover = img(valid.astype(np.float32)) > 0, img(np.ones(len(ys), np.float32)) > 0
    D, Ind, dv = o[:, 0:3] * X, o[:, 3:6] * X, dirvec(o).copy()
    if valid.sum() > 64:
        P, N = rs['P'][valid].astype(np.float32), rs['N'][valid].astype(np.float32)
        tx = np.maximum(np.linalg.norm(rs['Tu'][valid], axis=1), np.linalg.norm(rs['Tv'][valid], axis=1)).astype(np.float32)
        tx = np.clip(tx, 0.005, 4 * np.median(tx))
        J = lmap.neighbours(P, N, tx, 24 if len(P) < 400000 else 16)
        guide = lmap.wfilter(o[valid][:, 12:13], P, N, J, tx * 1.5)[:, 0]
        Ind[valid] = lmap.smooth_indirect(Ind[valid], guide, P, N, tx, S.get('smooth', 1.0))
        # isolated survivors inside hidden regions are unreliable
        lone = isolated(mask, cover)[ys, xs] & valid
        if lone.any() and (~lone & valid).sum() > 64:
            valid = valid & ~lone; mask = img(valid.astype(np.float32)) > 0
        dv[valid] = lmap.wfilter(lmap.wfilter(dv[valid], P, N, J, tx * 2.5), P, N, J, tx * 2.5)
    prep = lambda a: lmap.fill(img(a), mask)
    I0 = prep(Ind)
    Ind = T.denoise(I0)
    # the denoiser now and then paints a speck into an even area: hold it near what went in
    l0, l1 = I0 @ LUM, np.maximum(Ind @ LUM, 1e-7)
    ref = cv2.GaussianBlur(l0, (0, 0), 1.5)
    calm = cv2.GaussianBlur(np.abs(l0 - ref), (0, 0), 2.5) < 0.06 * ref
    held = np.clip(l1, ref * 0.93, ref * 1.07)
    Ind = Ind * np.where(calm & mask, held / l1, 1.0)[..., None].astype(np.float32)
    D = prep(D)
    if D.max() > 0:
        D = D * 0.35 + T.denoise(D) * 0.65
    dv = T.denoise(np.clip(prep(dv), -1, 1), directional=True)
    E = rolloff(np.maximum(D + Ind, 0), S['kneeAbs'])
    vis = np.clip(cv2.GaussianBlur(prep(o[:, [10, 13, 12]]), (0, 0), 0.6), 0, 1)
    near = ndimage.binary_dilation(cover, iterations=4)
    small = cv2.resize(near.astype(np.float32), (W // 8, H // 8), interpolation=cv2.INTER_AREA) > 0.3

    rim = ndimage.binary_dilation(mask, iterations=3)

    def flatten(a):
        a = np.where(rim[..., None], a, cv2.GaussianBlur(a, (0, 0), 3))
        lo = lmap.pushpull(lmap.fill(cv2.resize(a, (W // 8, H // 8), interpolation=cv2.INTER_AREA), small), small)
        return np.where(near[..., None], a, cv2.resize(lo, (W, H), interpolation=cv2.INTER_LINEAR))
    L.lm['mask'] = mask
    return flatten(E), flatten(dv), flatten(vis)


def finish_vl(C, S, L, R, X):
    P, N, cell = L.vl['P'], L.vl['N'], L.vl['cell']
    on = L.live(C.variant)[L.vl['scope']] if 'scope' in L.vl else None
    if on is not None and not on.all():
        # samples of absent geometry are zero, which costs next to nothing
        out = np.zeros((len(P), 7), np.float32)
        if on.any():
            sub = {'P': P[on], 'N': N[on], 'cell': cell, **({'trans': L.vl['trans'][on]} if 'trans' in L.vl else {})}
            out[on] = finish_vl(C, S, SimpleNamespace(vl=sub), {'vl': R['vl'][on]}, X)
        return out
    o = lmap.fix_invalid(P, N, R['vl'], (R['vl'][:, 11] > 0.3) | (R['vl'][:, 17] > 0.92))
    D = o[:, 0:3] * 0.5 + lmap.smooth_pts(P, N, o[:, 0:3], cell, 6) * 0.5
    Ind = lmap.smooth_pts(P, N, o[:, 3:6], cell * 1.4, 10)
    if 'trans' in L.vl:
        i = np.nonzero(L.vl['trans'] > 0)[0]
        if len(i) > 8:
            # folds are finer than the samples: share light across them
            flat_n = N[i] * 0.3
            Ind[i] = lmap.smooth_pts(P[i], flat_n, Ind[i], cell * 2.5, 16)
            D[i] = lmap.smooth_pts(P[i], flat_n, D[i], cell * 1.8, 12)
    E = (D + Ind) * X
    E = rolloff(E, S['kneeAbs'])
    V = np.c_[E, lmap.smooth_pts(P, N, dirvec(o), cell * 1.2), o[:, 10] * 0.6 + lmap.smooth_pts(P, N, o[:, 10:11], cell, 6)[:, 0] * 0.4]
    return V.astype(np.float32)


def write_refs(pk, L):
    v = L.vl
    if not v:
        return
    pk.add('vl.a', d32(v['nb'][:, 0]))
    pk.add('vl.b', d32(v['nb'][:, 1] - v['nb'][:, 0]))
    det = np.clip(np.round((v.get('detail', np.ones(v['n'])) ) * 8), 0, 15).astype(np.uint8)   # 0..1.875 in eighths
    pk.add('vl.w', ((np.round(v['w'][:, 1] * 15).astype(np.uint8) << 4) | det))
    pk.meta['vrefs'] = {'n': v['n'], 'samples': len(v['P'])}


def d8(a):
    """Planar byte deltas, which zlib likes."""
    a = np.asarray(a).view(np.uint8).reshape(len(a), -1) if len(a) else np.zeros((0, 1), np.uint8)
    return np.ascontiguousarray((np.diff(a.astype(np.int16), axis=0, prepend=0) & 255).astype(np.uint8).T).ravel()


def d32(a):
    a = np.asarray(a, np.int64).ravel()
    d = np.diff(a, prepend=0)
    z = ((d << 1) ^ (d >> 63)).astype(np.uint32)
    return np.ascontiguousarray(z.view(np.uint8).reshape(-1, 4).T).ravel()


def pack_sh(pk, name, sh, scale, compact=False):
    sh = sh.reshape(-1, 4, 3)
    c0 = np.maximum(sh[:, 0], 1e-6)
    pk.add(name + '.c', d8(u8(enc_log(sh[:, 0], scale))))
    if compact:
        # one direction for all three channels
        rel = np.clip((sh[:, 1:] @ LUM) / np.maximum(sh[:, 0] @ LUM, 1e-6)[:, None] / 2, -1, 1)
        pk.add(name + '.l', d8((np.round(rel * 31) * 4).astype(np.int8)))
        return
    rel = np.clip(sh[:, 1:] / c0[:, None] / 2, -1, 1).reshape(len(sh), 9)
    pk.add(name + '.d', d8((np.round(rel * 63) * 2).astype(np.int8)))


def finish_vol(v, X, W, C, S, table, G=None):
    o, K = v['o'].copy(), v['k']
    nx, ny, nz = v['dims']
    shape = (nz, ny, nx)
    bad = o[:, 37] < 0.5
    if bad.all():
        bad[:] = False
    # free distance per axis in cells; neighbours that see each other may be blended
    ax = np.array([0, 0, 1, 1, 2, 2])
    occ = o[:, 28:34] / v['step'][ax]
    sh = (o[:, :24] * X * np.tile(np.ones(3) if G is None else G, 8)).astype(np.float32).reshape(*shape, 24)
    w = (~bad).reshape(shape).astype(np.float32)
    G = occ.reshape(*shape, 6)
    # one gentle smoothing pass that does not cross walls
    acc, ws = sh * w[..., None] * 2, w * 2
    for a, axis in ((0, 2), (2, 1), (4, 0)):
        for sgn, (mine, theirs) in ((1, (a, a + 1)), (-1, (a + 1, a))):
            src = [slice(None)] * 3; dst = [slice(None)] * 3
            if sgn > 0:
                dst[axis], src[axis] = slice(0, -1), slice(1, None)
            else:
                dst[axis], src[axis] = slice(1, None), slice(0, -1)
            src, dst = tuple(src), tuple(dst)
            link = ((G[dst][..., mine] > 0.98) & (G[src][..., theirs] > 0.98)) * w[src] * 0.5
            acc[dst] += sh[src] * link[..., None]
            ws[dst] += link
    sm = acc / np.maximum(ws, 1e-6)[..., None]
    # direct light keeps more of its contrast
    sm[..., 12:] = sm[..., 12:] * 0.4 + sh[..., 12:] * 0.6
    sm = sm.reshape(-1, 24)
    vis = o[:, [26, 24]].copy()
    if bad.any():
        good = np.nonzero(~bad)[0]
        _, j = cKDTree(v['P'][good]).query(v['P'][bad])
        sm[bad], vis[bad] = sm[good[j]], vis[good[j]]
        occ[bad] = 0
    # keys
    n, k = K.shape[:2]
    kid = np.full((n, k), 65535, np.uint16)
    kval = np.zeros((n, k), np.float32)
    for i in range(n):
        if bad[i]:
            continue
        for s in range(k):
            if K[i, s, 7] < 0.5:
                continue
            li = int(K[i, s, 0])
            if li not in table:
                table[li] = len(table)
            kid[i, s] = table[li]
            kval[i, s] = float(K[i, s, 1:4] @ LUM) * X
    return dict(ind=sm[:, :12], dir=sm[:, 12:], vis=vis, occ=occ, kid=kid, kval=kval, bad=bad)


def key_record(W, C, li, X):
    """What the runtime needs to aim and colour a key light."""
    if li < 0:
        p = C.portals[-1 - li]
        c, u, v, n = (np.array(p[i:i + 3]) for i in (0, 3, 6, 9))
        return {'id': f'portal{-1 - li}', 'type': 'area', 'pos': r(c, 3), 'u': r(u, 3), 'v': r(v, 3), 'dir': r(n, 3), 'portal': True}
    l = np.array(W.records[li])
    t = int(l[0])
    src = C.rec_src[li] if li < len(C.rec_src) else {}
    o = {'id': src.get('id', f'e{li}'), 'type': ['point', 'spot', 'area', 'tube', 'area'][t], 'pos': r(l[1:4], 3)}
    if t in (T.RECT, T.TUBE, T.BEAM):
        o['u'] = r(l[12:15], 3)
    if t in (T.RECT, T.BEAM):
        o['v'] = r(l[16:19], 3)
    if t == T.BEAM:
        o['beam'] = r(-l[8:11], 3)
    if src.get('group'):
        o['group'] = src['group']
    return o


def ship_texture(path, out, size, kind):
    from PIL import Image
    name = f'tex/{digest([path, os.path.getsize(path), size, kind])}.webp'
    dst = os.path.join(out, name)
    if not os.path.exists(dst):
        Image.MAX_IMAGE_PIXELS = None
        im = Image.open(path)
        im = im.convert('RGBA' if kind == 'alpha' else 'RGB')
        if max(im.size) > size:
            k = size / max(im.size)
            im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        save_img(im, dst, 85 if kind == 'data' else 82)
    return name


def write_geo(C, S, L, out, name):
    pk = kitpack.Pack(kind='setgeo', v=1)
    used = sorted({int(m) for ch in L.chunks + L.insts for m, _ in ch['mesh'].materials})
    remap = {m: i for i, m in enumerate(used)}
    mats, dims = [], {}
    for i in used:
        m = C.mats[i]
        o = m.out()
        if not m.surface:
            size = int(m.src.get('texSize', S['texSize']))
            maps = {}
            for k, p in m.maps.items():
                kind = 'alpha' if k == 'map' and m.kind in ('cutout', 'foliage', 'decal') else 'color' if k in ('map', 'emissiveMap') else 'data'
                maps[k] = ship_texture(p, out, max(256, size // 2) if kind == 'data' and size > 256 and S.get('halfData', True) else size, kind)
            for f in maps.values():
                if f not in dims:
                    from PIL import Image
                    with Image.open(os.path.join(out, f)) as im:
                        dims[f] = list(im.size)
            if m.glows and m.em_from_map and 'emissiveMap' not in maps and 'map' in maps:
                maps['emissiveMap'] = maps['map']
            if maps:
                o['maps'] = maps
        mats.append(o)

    def enc(ch, key):
        mesh = ch['mesh']
        mesh.materials = [(str(remap[int(m)]), {}) for m, _ in mesh.materials]
        mesh.meta = {}
        d = kitgeo.encode(pk, mesh, key=key, keep_order=True, exact=[k for k in mesh.a if k.startswith('relief')])
        d['mats'] = [int(g['material']) for g in d['groups']]
        return d
    chunks = []
    for i, ch in enumerate(L.chunks):
        e = {'lit': ch['mode'], 'mesh': enc(ch, f'c{i}')}
        for k in ('tag', 'detail'):
            if ch[k]:
                e[k] = ch[k]
        if not ch['cast']:
            e['cast'] = False
        if 'v0' in ch:
            e['v0'] = ch['v0']
        if ch.get('vis'):
            e['variants'] = list(ch['vis'])
        chunks.append(e)
    insts, rows, at = [], [], 0
    for i, ch in enumerate(L.insts):
        e = {'mesh': enc(ch, f'i{i}'), 'at': at, 'count': len(ch['M'])}
        if ch['detail']:
            e['detail'] = ch['detail']
        if not ch['cast']:
            e['cast'] = False
        if ch.get('vis'):
            e['variants'] = list(ch['vis'])
        rows.append(ch['M'][:, :3, :].reshape(-1, 12))
        at += len(ch['M'])
        insts.append(e)
    if rows:
        pk.add('inst', np.concatenate(rows).astype(np.float32))
    pk.meta.update(materials=mats, chunks=chunks, instances=insts, lightmaps=[[L.lm['W'], L.lm['H']]] if L.lm else [])
    hidden = sorted({it.tag for it in C.items if it.tag and it.e.get('hidden')})
    if hidden:
        pk.meta['hidden'] = hidden
    if dims:
        pk.meta['tex'] = dims
    write_refs(pk, L)
    n = pk.save(os.path.join(out, name))
    log(f'geometry {name}: {n / 1e3:.0f} kB, {sum(c["mesh"].tris for c in L.chunks)} triangles in {len(chunks)} batches')
    return n


def white_balance(R, k):
    """Per-channel gain that pulls the average light part of the way to neutral, as eyes adapt."""
    if not k:
        return np.ones(3, np.float32)
    acc = np.zeros(3)
    for v in R['vols']:
        o = v['o'][v['o'][:, 37] > 0]
        e = o[:, 0:3] + o[:, 12:15]
        acc += (e / np.maximum(e @ LUM, 1e-6)[:, None] * np.sqrt(np.maximum(e @ LUM, 0))[:, None]).sum(0)
    if acc.min() <= 1e-9:
        return np.ones(3, np.float32)
    g = (float(acc @ LUM) / acc) ** k
    g = np.clip(g, 0.7, 1.45)
    return (g / float(g @ LUM)).astype(np.float32)


def ease_sun(E, cap):
    """Keeps direct sun inside a room from clipping to white once the room is exposed."""
    l = float(E @ LUM)
    if not cap or l <= cap:
        return E
    over = l - cap
    return E * ((cap + over / (1 + over / (cap * 0.6))) / l)


def backdrop_gain(img, cap):
    """Brings a bright view through windows down toward what the eye holds together with the room."""
    if not cap:
        return 1.0
    s = skymod.resize(img, 128)
    l = s[16:40] @ LUM
    avg = math.exp(np.mean(np.log(np.maximum(l, 1e-5))))
    return 1.0 if avg <= cap else float((cap * (avg / cap) ** 0.2) / avg)


def write_light(C, S, L, W, R, out, vname):
    X = exposure_gain(C, S, R)
    G = white_balance(R, S['balance'])
    auto = exposure_gain(C, {**S, 'exposure': 'auto', 'exposureBias': 0}, R)
    # `ref` is the gain that would normalise this light; shaping and rolloff work relative to it
    S = {**S, 'kneeAbs': (S['knee'] or 0) * (X / auto if S['exposure'] != 'auto' else 1)}
    log(f'{vname}: gain {X:.3f}, balance {np.round(G, 2)}')
    unit_ = X / auto if S['exposure'] != 'auto' else 1.0   # one display-referred unit in shipped units
    XE = (G * X).astype(np.float32)
    for f in ('lm', 'ld', 'lv', 'sky', *[f'p{i}' for i in range(8)]):
        f = os.path.join(out, f'{vname}_{f}.webp')
        if os.path.exists(f):
            os.remove(f)
    pk = kitpack.Pack(kind='light', v=1, gain=X, ref=round(auto / X, 4))
    meta = pk.meta
    has_sun = bool(C.sun and not C.sun['baked'] and S['sunMask'])
    compact = bool(S.get('compact'))
    size = 0
    if 'vl' in R:
        V = finish_vl(C, S, L, R, XE)
        sc = log_scale(V[:, :3])
        pk.add('vl.e', d8(u8(enc_log(V[:, :3], sc))))
        pk.add('vl.d', d8((np.round(np.clip(V[:, 3:6], -1, 1) * (15 if compact else 63)) * (8 if compact else 2)).astype(np.int8)))
        if has_sun:
            pk.add('vl.s', d8(u8(V[:, 6:7])))
        meta['vlight'] = {'n': len(V), 'scale': sc, 'hasSun': has_sun}
    # volumes and keys
    table, vols, levels = {}, [], []
    kcol = {}
    for v in R['vols']:
        K = v['k'].reshape(-1, 8)
        K = K[K[:, 7] > 0.5]
        for li in np.unique(K[:, 0]).astype(int):
            kcol[li] = kcol.get(li, 0) + K[K[:, 0] == li, 1:4].sum(0)
    for i, v in enumerate(R['vols']):
        f = finish_vol(v, X, W, C, S, table, G)
        tot = f['ind'][:, :3] + f['dir'][:, :3]
        levels.append((tot @ LUM)[~f['bad']])
        sc = log_scale(np.r_[f['ind'][:, :3], f['dir'][:, :3]])
        n = f'vol{i}'
        pack_sh(pk, n, f['ind'], sc, compact)
        hasdir = bool(f['dir'][:, :3].max() > 1e-5)
        if hasdir:
            pack_sh(pk, n + 'x', f['dir'], sc, compact)
        pk.add(n + '.v', d8(u8(f['vis'])))
        pk.add(n + '.o', d8(np.clip(np.round(f['occ'] * 127), 0, 255).astype(np.uint8)))
        e = {'name': n, 'min': r(v['lo'], 4), 'step': r(v['step'], 5), 'dims': [int(x) for x in v['dims']], 'scale': sc, 'direct': hasdir}
        if (f['kid'] != 65535).any():
            e['keys'] = int(f['kid'].shape[1])
            e['kscale'] = ks = log_scale(f['kval'][:, :, None])
            if compact and len(table) < 255:
                pk.add(n + '.k', np.where(f['kid'] == 65535, 255, f['kid']).astype(np.uint8))
            else:
                pk.add(n + '.k', f['kid'])
            pk.add(n + '.kv', u8(enc_log(f['kval'], ks)))
        if v.get('share'):
            e['shares'] = list(v['share'])
            pk.add(n + '.g', d8((np.round(np.stack(list(v['share'].values()), 1) * 63) * 4).astype(np.uint8)))
        vols.append(e)
    meta['volumes'] = vols
    keys = []
    for li, _ in sorted(table.items(), key=lambda kv: kv[1]):
        rec = key_record(W, C, li, X)
        c = np.asarray(kcol[li], float) * G
        rec['color'] = r(c / max(float(c @ LUM), 1e-9), 3)   # unit luminance
        keys.append(rec)
    meta['keys'] = keys
    lv = np.concatenate(levels) if levels else np.zeros(1)
    meta['avg'] = round(float(max(np.mean(lv), 1e-4)), 5)
    # environment
    if C.sun:
        E = C.sun['E'] * XE
        if C.d.get('indoor') and not C.sun['baked']:
            E = ease_sun(E, (S['sunMax'] or 0) * unit_)
        m = float(E.max())
        meta['sun'] = {'dir': r(C.sun['dir'], 5), 'color': r(E / m, 4), 'intensity': round(m, 4), 'angularRadius': C.sun['angle'],
                       'baked': C.sun['baked'], **{k: C.sun['src'][k] for k in ('softness', 'range', 'cascades', 'strength') if k in C.sun['src']}}
    if C.sky:
        show, lt = C.sky['show'] * XE, C.sky['light'] * XE
        if C.d.get('indoor'):
            k = backdrop_gain(lt, (S['skyMax'] or 0) * unit_)
            show, lt = show * k, lt * k
        img = skymod.resize(show, 32 if C.relight else 64 if compact else 128)
        meta['sky'] = {'w': img.shape[1], 'h': img.shape[0], 'sh': r(skymod.sh(lt), 5), 'up': r(skymod.irradiance(lt), 4),
                       'down': r(skymod.irradiance(lt, (0, -1, 0)), 4), 'visible': bool(C.sky['visible'])}
        if C.sky.get('nature'):
            meta['sky']['nature'] = C.sky['nature']
        pk.add('sky', rgbe(img).reshape(-1, 4))
        if C.sky['photo'] and C.sky['visible'] and not C.relight:
            cap = int(S.get('skySize', 2048 if not S.get('budget') else 1024 if S['budget'] > 400e3 else 512))
            big = skymod.resize(show, min(show.shape[1], cap))
            rng = float(max(np.percentile(big.max(-1), 99.8) * 1.25, 1e-3))
            meta['sky'].update(file=f'{vname}_sky.webp', range=round(rng, 5))
            size += save_img(np.sqrt(np.clip(big / rng, 0, 1)), os.path.join(out, f'{vname}_sky.webp'), 88)
    meta['lights'] = [runtime_light(l, X, G) for l in C.lights]
    probes = []
    for i, p in enumerate(R['probes']):
        img = p['img'] * XE
        if C.d.get('indoor') and S['sunMax']:
            img = rolloff(img, 12.0 * unit_)
        sc = log_scale(img)
        e = {'file': f'{vname}_p{i}.webp', 'scale': sc, 'pos': r(p['pos'], 3), 'w': img.shape[1], 'h': img.shape[0], 'avg': round(float((skymod.sh(img)[:3]) @ LUM), 5)}
        size += save_img(enc_log(img, sc), os.path.join(out, e['file']), 92)
        for k in ('box', 'blend', 'intensity'):
            if p.get(k) is not None:
                e[k] = p[k]
        probes.append(e)
    meta['probes'] = probes
    meta['indoor'] = bool(C.d.get('indoor'))
    meta['bounds'] = r(C.bounds, 3)
    for k in ('env', 'look', 'reflectors', 'fogVolumes'):
        if C.d.get(k):
            meta[k] = C.d[k]
    if C.d.get('_hide') or C.d.get('_show'):
        meta['hide'], meta['show'] = sorted(C.d['_hide']), sorted(C.d['_show'])
    if C.d.get('shape'):
        meta['shape'] = C.d['shape']
    # what this variant changes about the set itself
    own = (W.C.scene.desc.get('variants') or {}).get(vname) or {}
    for k in ('data', 'marks', 'cameras'):
        if isinstance(own.get(k), dict) and own[k]:
            meta[k] = norm_marks(own[k]) if k == 'marks' else own[k]
    if 'colliders' in own:
        meta['colliders'] = C.colliders
    if 'fx' in own:
        meta['fx'] = C.fx
    if 'portals' in own or own.get('addPortals'):
        meta['portals'] = C.d.get('portals') or []
    if S['profile'] != 'full':
        meta['profile'] = S['profile']
    groups = {m.src['group'] for m in C.mats if m.src.get('group')}
    if groups:
        meta['groups'] = {g: round(group_scale(C, g), 4) for g in sorted(groups)}
    if S['exposure'] == 'auto':
        meta['exposed'] = True   # the gain already puts this light at exposure 1
    meta['emit'] = round(float(C.d.get('_emit', 1.0)) * (X if S.get('exposeEmission', True) else 1.0), 4)
    if 'lm' in R:
        E, dv, vis = finish_lm(C, S, L, R, XE)
        enc, how, sc = encode_lightmap(E, L.lm.get('mask'), S.get('encoding', 'auto'))
        H, Wd = E.shape[:2]
        half = lambda a: cv2.resize(a, (max(4, Wd // 2), max(4, H // 2)), interpolation=cv2.INTER_AREA)
        e = {'map': f'{vname}_lm.webp', 'encoding': how, 'scale': sc, 'hasSun': has_sun, 'w': Wd, 'h': H}
        if S.get('dirMap', True):
            e['dir'] = f'{vname}_ld.webp'
            size += save_img(half(dv) * 0.5 + 0.5, os.path.join(out, e['dir']), 80 if compact else 85)
        if has_sun:
            e['vis'] = f'{vname}_lv.webp'
            size += save_img(half(vis) if compact else vis, os.path.join(out, e['vis']), 85)
        if S.get('budget'):
            import zlib
            used = size + len(zlib.compress(bytes(pk.buf), 6)) + 2000
            size += fit_lightmap(enc, os.path.join(out, e['map']), S, max(S['budget'] - used, S['budget'] * 0.25))
        else:
            size += save_lightmap(enc, os.path.join(out, e['map']), S)
        meta['lightmaps'] = [e]
    pk.meta = jsonable(meta)
    size += pk.save(os.path.join(out, f'{vname}.lit.bin'))
    log(f'light {vname}: {size / 1e3:.0f} kB' + (f' of {S["budget"] / 1e3:.0f} kB' if S.get('budget') else ''))
    return size, X


def write_bind(L, out, name):
    """How a relight bake attaches to host meshes."""
    pk = kitpack.Pack(kind='bind', v=1)
    ents, rm, ix, uv = [], [], [], []
    a = b = 0
    for e in L.bind:
        own = {k: e[k] for k in ('variants', 'host') if k in e}
        if e['mode'] == 'vertex':
            ents.append({'key': e['key'], 'lit': 'vertex', 'n': e['n'], 'v0': e['v0'], **own})
        else:
            ents.append({'key': e['key'], 'lit': 'lightmap', 'n': e['n'], 'at': a, 'count': len(e['remap']), 'i0': b, 'ni': e['I'].size,
                         **({k: e[k] for k in ('v0', 'vn', 'split')} if 'v0' in e else {}), **own})
            rm.append(e['remap']); ix.append(e['I'].ravel()); uv.append(e['uv'])
            a += len(e['remap']); b += e['I'].size
    if rm:
        pk.add('remap', d32(np.concatenate(rm)))
        pk.add('index', d32(np.concatenate(ix)))
        q = np.round(np.maximum(np.concatenate(uv), 0) * 65535).astype(np.int64)
        pk.add('u', d32(q[:, 0])); pk.add('v', d32(q[:, 1]))
    write_refs(pk, L)
    pk.meta.update(entries=ents, nv=a, ni=b, lightmaps=[[L.lm['W'], L.lm['H']]] if L.lm else [])
    return pk.save(os.path.join(out, name))


def norm_marks(m):
    out = {}
    for k, v in (m or {}).items():
        if isinstance(v, dict):
            out[k] = {'yaw': 0, **v}
        else:
            v = list(v)
            out[k] = {'pos': v[:3] if len(v) >= 3 else [v[0], 0, v[1]], 'yaw': v[3] if len(v) > 3 else 0}
    return out


def bake(scene, out, quality=None, variants=None, **over):
    """Bake every variant of a scene into <out>/<id>/. Returns a summary dict."""
    scene = Scene.load(scene)
    desc = gather(scene.desc)
    S = settings(desc, quality, over)
    dst = os.path.join(out, scene.id)
    os.makedirs(dst, exist_ok=True)
    names = list((desc.get('variants') or {}).keys()) or ['default']
    default = desc.get('default') if desc.get('default') in names else names[0]
    todo = [v for v in names if not variants or v in variants]
    if not todo:
        raise KeyError(f'{scene.id} has none of the variants {variants}; it has {names}')
    per = {v: settings(for_variant(desc, v), quality, over) for v in names}
    # the shared layout serves the richest variant
    rich = max(names, key=lambda v: (per[v]['lightmaps'], per[v]['vertexLight'], per[v]['maxSize']))
    if (per[rich]['lightmaps'], per[rich]['vertexLight']) != (S['lightmaps'], S['vertexLight']) or per[rich]['maxSize'] > S['maxSize']:
        S = per[rich]
    base = Compiled(scene, for_variant(desc, default))
    L = Layout(base, S)

    def world(v):
        C = base if v == default else Compiled(scene, for_variant(desc, v))
        return C, per[v], World(C, per[v])
    first = world(todo[0])
    if L.vl:
        detail_ao(L, S, first[2].T, todo[0])
        for sc in L.scopes[1:]:
            if todo[0] not in sc:
                _, _, W = world(sc[0])
                detail_ao(L, S, W.T, sc[0])
                W.T.close()
    man_path = os.path.join(dst, 'set.bin')
    man = kitpack.load(man_path)[0] if variants and os.path.exists(man_path) else {}
    gname = 'geo.bind.bin' if base.relight else 'geo.bin'
    shared = write_bind(L, dst, gname) if base.relight else write_geo(base, S, L, dst, gname)
    scoped = lambda k, have: list(have) + [e for e in desc.get(k) or [] if e not in have] if any(isinstance(e, dict) and ('variants' in e or 'notIn' in e) for e in desc.get(k) or []) else have
    man.update(kind='set', v=1, id=scene.id, mode='relight' if base.relight else 'set', bounds=r(base.bounds, 3),
               default=man.get('default', default), marks=norm_marks(desc.get('marks')), colliders=scoped('colliders', base.colliders),
               cameras=desc.get('cameras') or {}, portals=desc.get('portals') or [], fx=scoped('fx', base.fx), data=desc.get('data') or {})
    if base.relight and not L.bind:
        man['volumeOnly'] = True
    else:
        man.pop('volumeOnly', None)
    man.setdefault('variants', {})
    credits = set(base.credits)
    for v in todo:
        C, Sv, W = first if v == todo[0] else world(v)
        log(f'{scene.id}:{v} {len(W.I)} triangles, {len(C.records)} lights + {W.nauto} from emitters, {len(C.portals)} portals')
        R = trace(C, Sv, L, W)
        n, X = write_light(C, Sv, L, W, R, dst, v)
        credits |= C.credits
        man['variants'][v] = {'geo': gname, 'light': f'{v}.lit.bin', 'kb': round(n / 1000)}
        W.T.close()
    if credits:
        man['credits'] = sorted(credits | set(man.get('credits') or []))
    tex = sum(os.path.getsize(f) for f in glob.glob(os.path.join(dst, 'tex/*')))
    man['cost'] = {'geoKB': round(shared / 1000), 'texKB': round(tex / 1000), 'lightKB': sum(x.get('kb', 0) for x in man['variants'].values())}
    if not base.relight:
        man['cost'].update(tris=int(sum(c['mesh'].tris for c in L.chunks) + sum(c['mesh'].tris * len(c['M']) for c in L.insts)),
                           calls=int(sum(len(c['mesh'].materials) for c in L.chunks + L.insts)))
    pk = kitpack.Pack(**jsonable(man))
    pk.save(man_path)
    allb = sum(os.path.getsize(f) for f in glob.glob(os.path.join(dst, '**/*'), recursive=True) if os.path.isfile(f))
    log(f'{scene.id}: {allb / 1e6:.2f} MB in {dst}')
    return {'dir': dst, 'bytes': allb, 'variants': todo, 'cost': man['cost']}


def auto_cameras(C):
    cams = dict(C.d.get('cameras') or {})
    if not cams:
        b = C.bounds
        c, e = (b[:3] + b[3:]) / 2, (b[3:] - b[:3]) / 2
        y = b[1] + min(1.6, e[1])
        k = 0.8 if C.d.get('indoor') else 1.6
        cams['auto'] = {'pos': [c[0] + e[0] * k, y if C.d.get('indoor') else y + e[1], c[2] + e[2] * k], 'target': [c[0], y * 0.8 + b[1] * 0.2, c[2]], 'fov': 60}
    return cams


def preview(scene, out, variant=None, width=640, height=360, spp=48, cameras=None, exposure=None):
    """Path-traced stills straight from the description, without baking."""
    scene = Scene.load(scene)
    names = list((scene.desc.get('variants') or {}).keys()) or ['default']
    v = variant or (scene.get('default') if scene.get('default') in names else names[0])
    d = for_variant(gather(scene.desc), v)
    S = settings(d, 'preview')
    C = Compiled(scene, d)
    W = World(C, S, 512)
    os.makedirs(out, exist_ok=True)
    files = []
    for name, cam in auto_cameras(C).items():
        if cameras and name not in cameras:
            continue
        img = W.T.view(cam['pos'], cam.get('target', cam.get('at')), cam.get('fov', 55), width, height, spp)
        X = exposure
        if X is None:
            if S['exposure'] != 'auto' and not C.relight:
                X = float(S['exposure'])
            else:
                l = img @ LUM
                X = 0.16 / max(math.exp(np.mean(np.log(np.maximum(l, 1e-4)))), 1e-5) * 2 ** S['exposureBias']
        f = os.path.join(out, f'{scene.id}-{v}-{name}.jpg')
        save_img(tonemap(img * X), f, 90)
        files.append(f)
        log(f'preview {f} (exposure {X:.2f})')
    W.T.close()
    return files
