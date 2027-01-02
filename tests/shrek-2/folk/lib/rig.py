"""Skeletons, skin weights, and export of packs."""
import os, json, subprocess, shutil, math, re
import numpy as np
from kit import *
from surf import *

RIGS = json.load(open(os.path.join(HERE, 'rig.json')))


def side_name(n, s): return n + ('_l' if s > 0 else '_r')
def swap_name(n): return re.sub(r'_l(?=$|_)', '_R', n).replace('_r', '_l').replace('_R', '_r') if re.search(r'_[lr]($|_)', n) else n


class Skel:
    def __init__(self, kind='biped', k=1.0):
        R = RIGS[kind]; self.kind = kind
        self.names = list(R['bones']); self.parent = dict(R['parent'])
        self.pos = {n: np.array(R['rest'][n]) * k for n in self.names}
        self.idx = {n: i for i, n in enumerate(self.names)}
        self.helpers = {}   # name -> spec for runtime-driven bones
        self.sockets = {}

    def __getitem__(self, n): return self.pos[n].copy()

    def set(self, n, p, sym=True):
        """Set a joint; '_l' joints mirror to '_r'."""
        p = np.asarray(p, float)
        if n in self.pos: self.pos[n] = p.copy()
        elif n + '_l' in self.pos: n = n + '_l'; self.pos[n] = p.copy()
        else: raise KeyError(n)
        if sym and n.endswith('_l'): self.pos[n[:-2] + '_r'] = p * A(-1, 1, 1)
        return self

    def add(self, n, parent, p, **spec):
        """Helper bone driven by the runtime."""
        if n not in self.idx: self.idx[n] = len(self.names); self.names.append(n)
        self.parent[n] = parent; self.pos[n] = np.asarray(p, float).copy(); self.helpers[n] = spec
        return n

    def chain(self, prefix, parent, pts, **spec):
        """Chain of helper bones through pts[:-1]; the last point is the tip."""
        out = []; pts = np.asarray(pts, float)
        for i in range(len(pts) - 1):
            n = self.add(f'{prefix}{i + 1}', parent if i == 0 else out[-1], pts[i], **({'tip': [round(float(x), 4) for x in pts[-1] - pts[i]]} if i == len(pts) - 2 else {}), **spec)
            out.append(n)
        return out

    def sock(self, n, bone, p, **kw):
        self.sockets[n] = dict(bone=bone, pos=[round(float(x), 4) for x in np.asarray(p) - self.pos[bone]], **kw)

    # ---- weights
    def zeros(self, n): return np.zeros((n, len(self.names)), np.float32)

    def fit(self, W):
        return W if W.shape[1] == len(self.names) else np.pad(W, ((0, 0), (0, len(self.names) - W.shape[1])))

    def rigid(self, m, bone):
        m.w = self.zeros(len(m.v)); m.w[:, self.idx[bone]] = 1; return m

    def blend(self, m, d):
        """d: {bone: weights array or scalar}"""
        W = self.zeros(len(m.v))
        for b, w in d.items(): W[:, self.idx[b]] += np.broadcast_to(w, (len(m.v),))
        m.w = W / np.maximum(W.sum(1, keepdims=True), 1e-9); return m

    def along(self, m, bones, t, knots=None):
        """Blend along a chain by parameter t in [0,1]. knots: t at each bone's centre of influence."""
        n = len(bones); knots = np.linspace(0, 1, n) if knots is None else np.asarray(knots, float)
        t = np.clip(np.asarray(t, float), knots[0], knots[-1]); W = self.zeros(len(m.v))
        i = np.clip(np.searchsorted(knots, t, 'right') - 1, 0, n - 2) if n > 1 else np.zeros(len(t), int)
        if n == 1: return self.rigid(m, bones[0])
        f = np.clip((t - knots[i]) / (knots[i + 1] - knots[i]), 0, 1); r = np.arange(len(t))
        ids = np.array([self.idx[b] for b in bones])
        np.add.at(W, (r, ids[i]), 1 - f); np.add.at(W, (r, ids[i + 1]), f); m.w = W; return m

    def from_clay(self, m, clay, soft=0.03, it=10, alias=None, only=None):
        D = clay.tagdist(m.v); W = self.zeros(len(m.v))
        names = sorted(clay.tags, key=clay.tags.get)
        cols = []
        for n in names:
            b = (alias or {}).get(n, n)
            if b in self.idx and (only is None or b in only): cols.append((clay.tags[n], self.idx[b], soft[n] if isinstance(soft, dict) and n in soft else (soft.get('*', 0.03) if isinstance(soft, dict) else soft)))
        Dm = np.stack([D[:, c] for c, _, _ in cols], 1); sf = np.array([s for _, _, s in cols])
        E = np.exp(-(Dm - Dm.min(1, keepdims=True)) / sf)
        for j, (_, b, _) in enumerate(cols): W[:, b] += E[:, j]
        W /= W.sum(1, keepdims=True)
        if it: W = m.smoothed(it, 0.5, 0, None, W)
        m.w = (W / W.sum(1, keepdims=True)).astype(np.float32); return m

    def transfer(self, m, src, it=0, bvh=None):
        bvh = bvh or src.bvh(); W = bvh.transfer(self.fit(src.w), m.v)
        if it: W = m.smoothed(it, 0.5, 0, None, W)
        m.w = (W / np.maximum(W.sum(1, keepdims=True), 1e-9)).astype(np.float32); return m

    def mixw(self, m, bone, f):
        """Move fraction f of every vertex's weight to bone."""
        W = self.fit(m.w).astype(float); f = np.broadcast_to(np.asarray(f, float), (len(W),))[:, None]
        W = W * (1 - f); W[:, self.idx[bone]] += f[:, 0]; m.w = W.astype(np.float32); return m

    def mirror_w(self, W):
        W = self.fit(W); out = np.zeros_like(W)
        for n, i in self.idx.items(): out[:, self.idx.get(swap_name(n), i)] += W[:, i]
        return out

    def both(self, m):
        r = m.mirrored()
        if m.w is not None: r.w = self.mirror_w(m.w)
        return [m, r]

    def export(self):
        r4 = lambda v: [round(float(x), 4) for x in v]
        return dict(kind=self.kind, bones=[[n, self.parent[n], *r4(self.pos[n])] for n in self.names], helpers=self.helpers, sockets=self.sockets)


def top4(W):
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1).astype(float)
    if w.shape[1] < 4: pad = 4 - w.shape[1]; i = np.pad(i, ((0, 0), (0, pad))); w = np.pad(w, ((0, 0), (0, pad)))
    w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    q = np.round(w * 63).astype(int) * 4; q[:, 0] += 255 - q.sum(1)
    i = np.where(q > 0, i, 0)
    return i.astype(np.uint8), q.astype(np.uint8)


# ------------------------------------------------------------------ packs
class Pack:
    """A GLB of parts sharing one texture atlas."""

    def __init__(self, name, size=1024, ssize=None):
        self.name, self.size, self.ssize = name, size, ssize or size
        self.parts = []; self.extras = {}; self.dir = os.path.join(WORK, 'pack', name); self.dyes = []; self.opt = {}

    def dye(self, d, col, cls):
        """d: slot name or (slot, ref colour[, mode]). Returns 1-based index into the pack's dye table."""
        if not d: return 0
        if isinstance(d, str): d = (d,)
        ref = rgb(d[1]) if len(d) > 1 and d[1] is not None else rgb(col)
        mode = d[2] if len(d) > 2 else (0 if cls in ('skin', 'lip') or d[0] == 'skin' else 1)
        e = [d[0], '#%02x%02x%02x' % tuple(int(round(x * 255)) for x in np.clip(ref, 0, 1)), mode]
        if e not in self.dyes: self.dyes.append(e)
        return self.dyes.index(e) + 1

    def part(self, name, meshes, skel, kind='body', morphs=None, lods=((0.4, 0.02), (0.12, 0.08)), **extras):
        """meshes: list of Mesh with meta['mat'] and .w. morphs: list (per mesh) of {shape: delta} or None."""
        ms = []
        for i, m in enumerate(meshes):
            if m is None or not len(m.f): continue
            assert 'mat' in m.meta, f'{name}: mesh {i} has no material'
            assert m.w is not None, f'{name}: mesh {i} ({m.meta.get("name")}) has no weights'
            m = m.copy(); m.w = skel.fit(m.w)
            if m.n is None: m.normals()
            m.a['pid'] = np.full(len(m.v), float(len(ms))); m.a['oid'] = np.arange(len(m.v), dtype=float)
            mat = m.meta['mat']
            m.a['cls4'] = np.tile([CLS[mat.cls] / 255, 1.0, mat.kw.get('p1', 0.0), mat.emit], (len(m.v), 1))
            if 'ao' in m.a: m.a['cls4'][:, 1] = np.round(np.clip(m.a['ao'], 0, 1) * 32) / 32
            if 'p1' in m.a: m.a['cls4'][:, 2] = m.a['p1']
            if 'emit' in m.a: m.a['cls4'][:, 3] = m.a['emit']
            m.a['dye4'] = np.tile([self.dye(mat.kw.get('dye'), mat.col, mat.cls), self.dye(mat.kw.get('dye2'), mat.col, mat.cls), 0, 0], (len(m.v), 1)).astype(float)
            mode = m.meta.get('uvmode', mat.kw.get('uvmode'))
            if mode == 'auto': m.a.pop('kuv', None)
            elif 'kuv' not in m.a and m.meta.get('grid') and 'uv' in m.a: m.a['kuv'] = m.a['uv'] - m.a['uv'].min(0)
            if 'kuv' in m.a and mode != 'auto' and not m.meta.get('notex'):
                # islands that collapsed would be dropped by the charter; others are rescaled to true size
                e1 = m.a['kuv'][m.f[:, 1]] - m.a['kuv'][m.f[:, 0]]; e2 = m.a['kuv'][m.f[:, 2]] - m.a['kuv'][m.f[:, 0]]
                a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum(); a3 = np.linalg.norm(m.fnormals(), axis=1).sum()
                if a2 < 1e-12: m.a.pop('kuv')
                elif not m.meta.get('keepuv'):
                    r = math.sqrt(a3 / a2)
                    if abs(r - 1) > 0.05:
                        m.a['kuv'] = m.a['kuv'] * r
                        if 'duv' in m.a and mat.cls not in ('card', 'plume', 'lace') and (r > 1.6 or r < 0.6): m.a['duv'] = m.a['duv'] * r
            ms.append((m, (morphs[i] if morphs else None) or {}))
        p = dict(name=name, ms=ms, skel=skel, kind=kind, lods=lods, extras=extras); self.parts.append(p); return p

    def build(self, quality=86, debug=False):
        allm = [m for p in self.parts for m, _ in p['ms']]
        textured = [m for m in allm if not m.meta.get('notex')]
        un = unwrap(textured, self.size) if textured else []
        if un:
            C, S = bake(un, self.size)
            os.makedirs(OUT, exist_ok=True)
            save_img(os.path.join(OUT, self.name + '_c.webp'), C, quality)
            has_mask = S[..., 3:].max() > 0.01
            # the mask lives in its own image: browsers premultiply alpha and would wreck the normals
            save_img(os.path.join(OUT, self.name + '_s.webp'), S[..., :3], self.opt.get('sq', quality - 6), self.ssize)
            mp = os.path.join(OUT, self.name + '_m.webp')
            if has_mask: save_img(mp, S[..., 3:6] if self.dyes else S[..., 3], quality - 10, self.opt.get('msize') or (max(64, self.size // 2) if not self.dyes else max(128, self.size * 3 // 4)))
            elif os.path.exists(mp): os.remove(mp)
            kp = os.path.join(OUT, self.name + '_k.webp')
            if bake.crease is not None:
                # keep only the patch of the atlas that holds creases
                act = np.abs(bake.crease - 0.5).max(2) > 0.03; ys, xs = np.where(act)
                if len(ys):
                    n_ = self.size; side = min(n_, int(max(np.ptp(ys), np.ptp(xs)) * 1.1) + 8)
                    y0 = int(np.clip((ys.min() + ys.max()) // 2 - side // 2, 0, n_ - side)); x0 = int(np.clip((xs.min() + xs.max()) // 2 - side // 2, 0, n_ - side))
                    from scipy.ndimage import gaussian_filter
                    K_ = gaussian_filter(bake.crease[y0:y0 + side, x0:x0 + side], (1.0, 1.0, 0))
                    save_img(kp, K_, 85, min(self.opt.get('ksize', 512), side)); self.extras['crease'] = [round(x0 / n_, 5), round(y0 / n_, 5), round(n_ / side, 5)]
                elif os.path.exists(kp): os.remove(kp)
            elif os.path.exists(kp): os.remove(kp)
            if debug: save_img(f'/tmp/s/{self.name}_c.png', C); save_img(f'/tmp/s/{self.name}_s.png', S[..., :3])
            self.extras['tex'] = self.name; self.extras['mask'] = bool(has_mask)
            if self.dyes: self.extras['dyes'] = self.dyes
            # metres per uv unit, for detail tiling
            dens = []
            for m in un[:50]:
                e = m.f[:, :2]; dens.append(np.linalg.norm(m.v[e[:, 0]] - m.v[e[:, 1]], axis=1).sum() / max(np.linalg.norm(m.a['st'][e[:, 0]] - m.a['st'][e[:, 1]], axis=1).sum(), 1e-9))
            self.extras['uvm'] = float(np.median(dens))
        it = iter(un)
        shutil.rmtree(self.dir, ignore_errors=True); os.makedirs(self.dir)
        blob = bytearray()
        def put(a, t, c=1):
            a = np.ascontiguousarray(a, dtype={'f32': '<f4', 'u32': '<u4', 'u16': '<u2', 'i16': '<i2', 'u8': 'u1', 'i8': 'i1'}[t])
            while len(blob) % 4: blob.append(0)
            r = dict(o=len(blob), n=a.size // c, c=c, t=t); blob.extend(a.tobytes()); return r
        man = dict(bin='data.bin', parts=[], extras=self.extras, mq=self.opt.get('mq', 127))
        for p in self.parts:
            ms, morphs, off = [], {}, 0
            for m0, mo in p['ms']:
                m = m0 if m0.meta.get('notex') else next(it)
                if m0.meta.get('notex'): m.a['st'] = m.a.get('kuv', np.zeros((len(m.v), 2)))
                oid = m.a['oid'].astype(int)
                for k, d in mo.items(): morphs.setdefault(k, []).append((off, d[oid]))
                off += len(m.v); ms.append(m)
            g = merge(ms)
            used = np.where(g.w.max(0) > 1e-3)[0]
            J, Wt = top4(g.w[:, used])
            attr = dict(POSITION=put(g.v, 'f32', 3), NORMAL=put(g.n, 'f32', 3), TEXCOORD_0=put(np.round(np.clip(g.a['st'], 0, 1) * 4095) * 16, 'u16', 2),
                        JOINTS_0=put(J, 'u8', 4), WEIGHTS_0=put(Wt, 'u8', 4), _SURF=put(np.round(np.clip(g.a['cls4'], 0, 1) * 255), 'u8', 4))
            for k in ('_SURF', 'TEXCOORD_0', 'WEIGHTS_0'): attr[k]['norm'] = True
            if g.a['dye4'].max() > 0: attr['_DYE'] = put(g.a['dye4'], 'u8', 4)
            if any('aux' in m.a for m in ms):
                attr['_AUX'] = put(np.round(np.clip(np.vstack([m.a['aux'] if 'aux' in m.a else np.zeros((len(m.v), 4)) for m in ms]), 0, 1) * 255), 'u8', 4); attr['_AUX']['norm'] = True
            # explicit detail coordinates only where strand or weave direction matters
            flow = lambda m: 'duv' in m.a and (m.meta['mat'].cls in ('hair', 'brow', 'fur', 'feather', 'croc', 'card', 'plume', 'lace', 'strand') or m.meta.get('flow'))
            if any(flow(m) for m in ms):
                uvm = self.extras.get('uvm', 1.0); dv = np.vstack([m.a['duv'] if flow(m) else m.a['st'] * uvm for m in ms])
                attr['_DUV'] = put(np.round(np.clip(dv * 512, -8191, 8191)) * 4, 'i16', 2)
            ex = dict(kind=p['kind'], joints=[p['skel'].names[i] for i in used], **p['extras'])
            e = dict(name=p['name'], bits=self.opt.get('gbits', 12) if p['kind'] == 'groom' else self.opt.get('bits', 12), nv=len(g.v), attr=attr, idx=put(g.f, 'u32'), extras=ex, lods=[dict(ratio=min(r, cap / max(1, len(g.f))) if cap else r, err=er) for r, er, *c_ in (p['lods'] or []) for cap in [c_[0] if c_ else 0]])
            if any('far' in m.a for m in ms) and e['lods']:
                # faces marked far=0 (linings, hidden layers) leave before the last level is simplified
                fk = np.concatenate([m.a['far'] if 'far' in m.a else np.ones(len(m.v)) for m in ms])[g.f].min(1) > 0.5
                e['lods'][-1]['src'] = put(g.f[fk], 'u32')
            if any('lodk' in m.a for m in ms):
                # explicit thinning: a face survives level l while its 'lodk' is at least l
                lk_ = np.concatenate([m.a['lodk'] if 'lodk' in m.a else np.full(len(m.v), 9.) for m in ms]); fk = lk_[g.f].min(1)
                e['lods'] = [dict(idx=put(g.f[fk >= l - 1e-3], 'u32')) for l in (1, 2)]
            if morphs:
                e['morphs'] = []
                for k, lst in morphs.items():
                    D = np.zeros((len(g.v), 3))
                    for o, d in lst: D[o:o + len(d)] = d
                    mx = np.abs(D).max()
                    if mx < 1e-6: continue
                    i = np.where(np.abs(D).max(1) > max(mx * self.opt.get('mcut', 0.05), 3e-4))[0]
                    e['morphs'].append(dict(name=k, i=put(i, 'u32'), d=put(D[i], 'f32', 3)))
            man['parts'].append(e)
        open(os.path.join(self.dir, 'data.bin'), 'wb').write(blob)
        json.dump(man, open(os.path.join(self.dir, 'manifest.json'), 'w'))
        subprocess.check_call(['node', os.path.join(HERE, 'pack.mjs'), os.path.join(self.dir, 'manifest.json'), os.path.join(OUT, self.name + '.glb')])
