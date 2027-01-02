"""Turns detailed folk parts into light crowd parts: fewer triangles, one shared atlas, a short skeleton."""
from src import *

C_SKIN, C_HAIR, C_CLOTH, C_METAL, C_EYE, C_SHINE = 0, 1, 2, 3, 4, 5
LUM = np.array([0.2126, 0.7152, 0.0722])
HAIRY = {CLS[k] for k in ('hair', 'fur', 'brow', 'lash', 'card')}
SKINNY = {CLS[k] for k in ('skin', 'lip', 'mouth')}
METALLY = {CLS[k] for k in ('metal', 'mail')}
SHINY = {CLS[k] for k in ('gloss', 'gem', 'silk', 'horn')}
CLOTHY = {CLS[k] for k in ('cloth', 'velvet', 'silk', 'felt', 'knit', 'brocade') if k in CLS}


def kind_of(cls):
    out = np.full(len(cls), C_CLOTH)
    out[np.isin(cls, list(SKINNY))] = C_SKIN; out[np.isin(cls, list(HAIRY))] = C_HAIR
    out[np.isin(cls, list(METALLY))] = C_METAL; out[np.isin(cls, list(SHINY))] = C_SHINE
    return out


# ------------------------------------------------------------------ source
class Source:
    """A detailed part with weights on the crowd skeleton."""

    def __init__(self, ref, rig, opt=None):
        opt = opt or {}; self.opt = opt; self.ref = ref; self.rig = rig
        pk, pt = ref.split('/'); P = self.pack = Pack.get(pk); p = P.M['parts'][pt]
        self.meta = PARTS.get(ref, {}); self.kind = p['kind']; self.eyes = p.get('eyes')
        v = P.arr(p['pos'], 3).astype(float); n = P.arr(p['nrm'], 3).astype(float)
        f = P.arr(p['idx'], 3).astype(np.int64); s = P.arr(p['s'], 4).astype(float)
        J = P.arr(p['j'], 4).astype(int); W = P.arr(p['w'], 4).astype(float) / 255
        dye = P.arr(p['dye'], 4)[:, :2].astype(float) if p['dye'] else np.zeros((len(v), 2))
        self.morphs = {}
        for k, M in p['morphs'].items():
            d = np.zeros_like(v); d[P.arr(M['i'])] = P.arr(M['d'], 3); self.morphs[k] = d
        m = Mesh(v, f, n, uv=P.arr(p['uv'], 2).astype(float), cls=s[:, 0], ao=s[:, 1] / 255, p1=s[:, 2] / 255, emit=s[:, 3] / 255, dye=dye)
        self.names = p['bones']
        dense = np.zeros((len(v), len(self.names)))
        for k in range(4): np.add.at(dense, (np.arange(len(v)), J[:, k]), W[:, k])
        self.dense = dense
        self.m = m
        self._curl()
        self._weights()
        if self.kind == 'face': self._face()
        self.remap = {SI[a]: SI.get(b, 0) for a, b in opt.get('remap', {}).items()}
        self.tint = None
        if opt.get('tint'): self._tint(opt['tint'])

    def _tint(self, t):
        """Lets the main cloth colour of an undyed garment take a dye."""
        m = self.m; uv = m.a['uv'][m.f].mean(1); cls = m.a['cls'][m.f[:, 0]].astype(int)
        c = lin(sample(self.pack.C, uv).astype(float)); ar = np.linalg.norm(m.fnormals(), axis=1)
        ok = np.isin(cls, list(CLOTHY)) & (m.a['dye'][m.f[:, 0]].max(1) == 0)
        if isinstance(t, str): ref = lin(t)
        else:
            if ok.sum() < 10: return
            ch = c[ok] / np.maximum(c[ok].sum(1, keepdims=True), 1e-3); w = ar[ok]
            # the most common chromaticity
            q = np.round(ch[:, :2] * 12).astype(int); key = q[:, 0] * 100 + q[:, 1]
            u, inv = np.unique(key, return_inverse=True); best = np.bincount(inv, w).argmax()
            sel = inv == best; ref = (c[ok][sel] * w[sel, None]).sum(0) / w[sel].sum()
        self.tint = ref

    def _tinted(self, c, cls):
        ref = self.tint; ch = c / np.maximum(c.sum(1, keepdims=True), 1e-3); rc = ref / max(ref.sum(), 1e-3)
        d = np.linalg.norm(ch - rc, axis=1); l = (c @ LUM) / max(ref @ LUM, 1e-3)
        return sstep(0.11, 0.05, d) * sstep(0.15, 0.35, l) * sstep(3.5, 2.2, l) * np.isin(cls, list(CLOTHY))

    def _curl(self):
        """Relax the fingers a little; the grip bone closes them further."""
        m, rig = self.m, self.rig
        if not any(re.match(r'(index|fingers|thumb)', n) for n in self.names): return
        c0 = 0.22; dv = np.zeros_like(m.v); dn = np.zeros_like(m.n)
        for s, sf in ((1, '_l'), (-1, '_r')):
            T = {}
            def about(piv, R): M = np.eye(4); M[:3, :3] = R; M[:3, 3] = piv - R @ piv; return M
            for a, b, k1, k2 in (('index1', 'index2', 1.35, 1.5), ('fingers1', 'fingers2', 1.4, 1.55)):
                A_ = about(rig.pos[a + sf], rot_axis((0, 0, 1), -c0 * k1 * s)); T[a + sf] = A_; T[b + sf] = A_ @ about(rig.pos[b + sf], rot_axis((0, 0, 1), -c0 * k2 * s))
            A_ = about(rig.pos['thumb1' + sf], rot_axis((0, 1, 0), c0 * 0.5 * s) @ rot_axis((0, 0, 1), -c0 * 0.35 * s)); T['thumb1' + sf] = A_; T['thumb2' + sf] = A_ @ about(rig.pos['thumb2' + sf], rot_axis((0, 1, 0), c0 * 0.5 * s))
            for nme, M in T.items():
                if nme not in self.names: continue
                w = self.dense[:, self.names.index(nme)][:, None]
                dv += w * (m.v @ M[:3, :3].T + M[:3, 3] - m.v); dn += w * (m.n @ M[:3, :3].T - m.n)
        m.v = m.v + dv; m.n = norm(m.n + dn)

    def _weights(self):
        rig, m = self.rig, self.m
        helpers = dict(rig.helpers); helpers.update(self.meta.get('helpers', {}))
        parent = dict(rig.parent); pos = dict(rig.pos)
        for b in self.meta.get('bones', []): parent[b[0]] = b[1]; pos[b[0]] = np.array(b[2:], float)
        out = np.zeros((len(m.v), NB)); x = m.v[:, 0]; y = m.v[:, 1]
        side = sstep(-0.09 * rig.k, 0.09 * rig.k, x)
        for i, nme in enumerate(self.names):
            w = self.dense[:, i]
            if w.max() <= 0: continue
            h = helpers.get(nme)
            if nme in BI and nme != 'jaw': out[:, BI[nme]] += w; continue
            mm = re.match(r'(index|fingers)[12](_[lr])', nme)
            if mm: out[:, BI['grip' + mm.group(2)]] += w; continue
            if h and h.get('k') == 'half':
                f = h.get('f', 0.5); out[:, BI[h['src']]] += w * f; out[:, BI[parent[nme]]] += w * (1 - f); continue
            if h and h.get('s') == 'skirt':
                out[:, BI['skirt_l']] += w * side; out[:, BI['skirt_r']] += w * (1 - side); continue
            if h and h.get('s') == 'cape':
                t = sstep(rig.pos['upperchest'][1], rig.pos['hips'][1], y)
                out[:, BI['upperchest']] += w * (1 - t) * 0.7; out[:, BI['spine']] += w * (1 - t) * 0.3 + w * t * 0.4
                out[:, BI['skirt_l']] += w * t * 0.6 * side; out[:, BI['skirt_r']] += w * t * 0.6 * (1 - side); continue
            if h and h.get('s') in ('hair', 'braid', 'plume', 'mane'):
                # long hair leans on the chest so turning heads do not swing it through the shoulders
                t = sstep(rig.pos['head'][1], rig.pos['upperchest'][1], y) * 0.8
                out[:, BI['head']] += w * (1 - t); out[:, BI['sway']] += w * t; continue
            q = nme
            while q not in BI: q = parent.get(q) or 'hips'
            if q == 'jaw': q = 'head'
            out[:, BI[q]] += w
        m.w = out / np.maximum(out.sum(1, keepdims=True), 1e-9)

    def _face(self):
        m, rig = self.m, self.rig
        rest = self.opt.get('face', {'smileL': 0.35, 'smileR': 0.35, 'cheekL': 0.15, 'cheekR': 0.15})
        d = np.zeros_like(m.v)
        for k, a in rest.items():
            if k in self.morphs: d += self.morphs[k] * a
        m.v = m.v + d
        so = self.meta.get('sockets', {}).get('mouth') or rig.sockets['mouth']
        self.mouth = rig.pos['head'] + np.array(so['pos'])
        jo = self.morphs.get('jawOpen')
        if jo is not None:
            mag = np.linalg.norm(jo, axis=1); piv = rig.pos['jaw']; ang = self.meta.get('jawRad', 0.3)
            full = np.linalg.norm((m.v - piv)[:, 1:], axis=1) * ang
            jw = np.clip(mag / np.maximum(full, 1e-4), 0, 1)
            hw = m.w[:, BI['head']].copy(); m.w[:, BI['head']] = hw * (1 - jw); m.w[:, BI['jaw']] = hw * jw
        # mouth half width from the teeth
        teeth = m.a['cls'] == CLS['gloss']
        self.mw = float(np.clip(np.abs(m.v[teeth, 0]).max() * 0.95, 0.018, 0.06)) if teeth.sum() > 4 else 0.032 * rig.k

    # ---- sampling the detailed surface
    def shade(self, bvh, i, bc):
        """Returns linear colour (dyed share neutralised), weights per slot, roughness, metal, class."""
        m = bvh.m; P = self.pack
        uv = bvh.sample(m.a['uv'], i, bc)
        c = lin(sample(P.C, uv).astype(float)); S = sample(P.S, uv).astype(float); K_ = sample(P.K, uv).astype(float)
        f0 = m.f[i, 0]; cls = m.a['cls'][f0].astype(int); d = m.a['dye'][f0].astype(int)
        wa = np.where(d[:, 0] > 0, K_[:, 1], 0); wb = np.where(d[:, 1] > 0, K_[:, 2], 0)
        ws = np.maximum(1, wa + wb); wa = wa / ws; wb = wb / ws
        out = c * (1 - wa - wb)[:, None]; W = np.zeros((len(i), len(SLOTS) + 1))
        if self.tint is not None:
            wt = self._tinted(c, cls) * (1 - wa - wb); g = np.minimum((c @ LUM) / max(self.tint @ LUM, 0.004) * 0.5, 1.0)
            out = out - c * wt[:, None] + (g * wt)[:, None]; W[:, SI['a']] += wt
        for col, w in ((0, wa), (1, wb)):
            for di in np.unique(d[:, col]):
                if di == 0: continue
                slot, ref, mode = P.dyes[di]; sel = d[:, col] == di
                slot = self.remap.get(slot, slot)
                if not slot: out[sel] += c[sel] * w[sel, None]; continue
                if mode == 0: g = c[sel] / np.maximum(ref, 0.004)
                else: g = np.repeat(((c[sel] @ LUM) / max(ref @ LUM, 0.004))[:, None], 3, 1)
                out[sel] += np.minimum(g * 0.5, 1.0) * w[sel, None]; W[sel, slot] += w[sel]
        metal = K_[:, 0].copy()
        ism = np.isin(cls, [CLS['metal']]); metal[ism] = 1 - metal[ism] * 0.8
        metal[cls == CLS['mail']] = 1
        metal[np.isin(cls, list(SKINNY | HAIRY))] = 0
        metal[cls == CLS['brocade']] *= 0.5
        metal[cls == CLS['gem']] = 0.4
        return out, W, S[:, 2], metal, cls, bvh.sample(m.a['ao'], i, bc), bvh.sample(m.a['emit'], i, bc)

    def refs(self):
        """Reference colour of each slot this part uses."""
        r = {}
        used, cnt = np.unique(self.m.a['dye'].astype(int), return_counts=True)
        best = {}
        for di, c in zip(used, cnt):
            if di == 0: continue
            slot, ref, _ = self.pack.dyes[di]; slot = self.remap.get(slot, slot)
            if slot and c > best.get(slot, 0): best[slot] = c; r[slot] = ref
        if self.tint is not None: r[SI['a']] = self.tint
        return r


# ------------------------------------------------------------------ geometry reduction
def hemi(n=12):
    k = np.arange(n) + 0.5; r = np.sqrt(k / n) * 0.95; a = k * 2.39996
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def visibility(m, occ, reach, n=10, bias=0.0015):
    """Share of rays leaving each face that escape."""
    fn = norm(m.fnormals()); c = m.centers()
    up = np.where(np.abs(fn[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
    t = norm(np.cross(fn, up)); b = np.cross(fn, t); H = hemi(n)
    D = (H[None, :, :1] * t[:, None] + H[None, :, 1:2] * b[:, None] + H[None, :, 2:] * fn[:, None]).reshape(-1, 3)
    O = np.repeat(c + fn * bias, n, 0)
    tt, _, _ = occ.cast(O, D, reach)
    return (tt < 0).reshape(-1, n).mean(1)


def weld(m, tol=3e-4):
    """Position-welded copy keeping weights and attributes of the first vertex."""
    q = np.round(m.v / tol).astype(np.int64); _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    o = m.take(idx, inv[m.f])
    if m.n is not None:
        acc = np.zeros_like(o.v); np.add.at(acc, inv, m.n); o.n = norm(acc)
    f = o.f; keep = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    # drop doubled faces (two-sided sheets)
    key = np.sort(f, 1); _, first = np.unique(key, axis=0, return_index=True); k2 = np.zeros(len(f), bool); k2[first] = True
    return o.sub(keep & k2)


def area(m): return np.linalg.norm(m.fnormals(), axis=1) * 0.5


def grow(m, mask, it=1):
    for _ in range(it):
        v = np.zeros(len(m.v), bool); v[m.f[mask].ravel()] = True; mask = v[m.f].any(1)
    return mask


def fill_holes(m, pick):
    """Cap boundary loops chosen by pick(points)."""
    add_v, add_f, src = [], [], []
    for L in loops(m):
        P = m.v[L]
        r = pick(P)
        if r is None: continue
        ci = len(m.v) + len(add_v); add_v.append(r); src.append(L)
        for k in range(len(L)): add_f.append([L[(k + 1) % len(L)], L[k], ci])
    if not add_v: return m
    o = m.take(np.r_[np.arange(len(m.v)), [L[0] for L in src]], np.vstack([m.f, add_f]))
    o.v[len(m.v):] = add_v
    for k, L in enumerate(src):
        o.w[len(m.v) + k] = m.w[L].mean(0); o.n[len(m.v) + k] = norm(m.n[L].mean(0))
    return o


def reduce(pieces, budget, floor=12, power=0.8, flags=()):
    """Share a triangle budget among pieces by area and simplify each."""
    A_ = np.array([area(p).sum() for p in pieces]); N_ = np.array([len(p.f) for p in pieces])
    wgt = np.array([p.meta.get('imp', 1.0) for p in pieces]) * A_ ** power
    tgt = np.minimum(N_, np.maximum(floor, budget * wgt / wgt.sum()))
    for _ in range(4):
        spare = budget - tgt.sum(); free = tgt < N_
        if spare <= 1 or not free.any(): break
        tgt[free] = np.minimum(N_[free], tgt[free] + spare * wgt[free] / wgt[free].sum())
    jobs, who = [], []
    for i, p in enumerate(pieces):
        if tgt[i] < len(p.f) * 0.95:
            jobs.append(dict(v=p.v, f=p.f, target=tgt[i], err=1.0, flags=list(flags), attr=p.n, w=[0.3, 0.3, 0.3])); who.append(i)
    out = list(pieces)
    for i, f in zip(who, simplify(jobs)):
        if len(f) >= 2: out[i] = _take(pieces[i], f)
    return out


def _take(m, f):
    used, inv = np.unique(f, return_inverse=True); return m.take(used, inv.reshape(-1, 3))


class Piece:
    """One simplified piece of a part, with the detailed surface it is painted from."""
    def __init__(self, low, hi, src, reach=0.02, dens=1.0, extra=None):
        self.low, self.hi, self.src, self.reach, self.dens, self.extra = low, hi, src, reach, dens, extra or {}


def split(m):
    lab, _ = components(m.v, m.f)
    return [m.sub(lab == i) for i in range(lab.max() + 1)]


def thickness(p):
    """Typical width of a piece: twice area over the longest extent is generous; use area / perimeter-ish."""
    ext = np.sort(np.ptp(p.v, 0)); a = area(p).sum()
    return ext, a


def body_pieces(S, budget, occ=None, opt=None):
    """Garments, hair and hats."""
    opt = opt or {}; k = S.rig.k; m = S.m
    parts = split(m)
    info = [(area(p).sum(), np.sort(np.ptp(p.v, 0))) for p in parts]
    order = np.argsort([-a for a, _ in info])
    parts = [parts[i] for i in order]; info = [info[i] for i in order]
    total = sum(a for a, _ in info)
    keep, paint = [], []
    minA = opt.get('minA', 0.004) * k * k
    for p, (a, ext) in zip(parts, info):
        # cords, laces, buttons and studs are painted on
        thin = a / max(ext[2], 1e-3) < opt.get('thin', 0.03) * k
        band = ext[0] < 0.05 * k and ext[1] > 0.12 * k and not opt.get('bands')   # belts seen edge on
        small = a < minA or ext[2] < 0.035 * k
        if keep and (thin or small or band) and a < total * 0.15 and not opt.get('keepall'): paint.append(p)
        else: keep.append(p)
    # layers lying close over a larger piece are painted onto it
    gap = opt.get('layer', 0.03) * k
    layers = {i: [] for i in range(len(keep))}
    base = []
    bv = [p.bvh() for p in keep]
    for i, p in enumerate(keep):
        host = None
        if gap > 0 and base:
            c = p.centers(); fn = norm(p.fnormals()); ar = area(p)
            for j in base:
                ii, bc, d = bv[j].closest(c)
                if (ar[d < gap]).sum() > opt.get('cover', 0.8) * ar.sum():
                    # only what lies over the larger piece is painted on; what lies beneath stays hidden or separate
                    q = bv[j].sample(keep[j].v, ii, bc); nq = norm(bv[j].sample(keep[j].n, ii, bc))
                    side = ((c - q) * nq).sum(1); near = d < gap
                    if ar[near & (side > -0.002 * k)].sum() > 0.5 * ar[near].sum(): host = j; break
        if host is None: base.append(i)
        else: layers[host].append(p)
    groups = [(keep[i], layers[i]) for i in base]
    solid = merge([Mesh(p.v, p.f, p.n) for p, _ in groups] + ([occ] if occ is not None else []))
    B = solid.bvh()
    lows, his, deep = [], [], []
    reach = opt.get('reach', 0.6) * k
    for p, L in groups:
        vis = visibility(p, B, reach, 12)
        w = weld(p)
        i, _, _ = p.bvh().closest(w.centers()); ok = vis[i] > opt.get('vis', 0.08)
        if ok.sum() < 4: continue
        if ok.mean() < 0.98: ok = grow(w, ok, 1)
        lo = w if ok.all() else w.sub(ok)
        if L:
            # swell the host out to the layers it carries
            LB = merge(L).bvh(); t, _, _ = LB.cast(lo.v + lo.n * 0.04 * k, -lo.n, 0.04 * k)
            push = np.where(t >= 0, 0.04 * k - t, 0.0)
            push = np.maximum(lo.smoothed(3, 0.5, 0, None, push), push * 0.7)
            lo = lo.copy(); lo.v = lo.v + lo.n * push[:, None]
        lo.meta['imp'] = opt.get('imp', 1.0)
        lows.append(lo); his.append(merge([p] + L) if L else p); deep.append(bool(L))
    if not lows: return []
    red = reduce(lows, budget, opt.get('floor', 10), opt.get('power', 0.8))
    out = []
    for lo, hi, dp in zip(red, his, deep):
        src_hi = hi
        if paint:
            lo_b, hi_b = hi.v.min(0) - 0.03 * k, hi.v.max(0) + 0.03 * k
            near = [q for q in paint if (q.v.max(0) > lo_b).all() and (q.v.min(0) < hi_b).all()]
            if near: src_hi = merge([hi] + near)
        lo.a = {}
        out.append(Piece(lo, src_hi, S, (0.035 if dp else opt.get('bake', 0.02)) * k, opt.get('dens', 1.0)))
    return out


def eyeballs(eyes):
    return [sphere(e, r, 16, 10) for e, r in eyes]


def chin_of(S, B, lo):
    """Height of the underside of the chin, found by scanning up the front profile."""
    k = S.rig.k; ys = np.linspace(S.mouth[1] - 0.005, S.mouth[1] - 0.16 * k, 80)
    O = np.stack([np.zeros_like(ys), ys, np.full_like(ys, 0.6)], 1)
    t, _, _ = B.cast(O, np.tile([0, 0, -1.], (len(ys), 1)), 1.0); z = np.where(t < 0, -1, 0.6 - t)
    zmax = z[:20].max(); drop = zmax - z
    # where the profile has fallen back most of the way to the neck
    neck = np.median(z[-15:][z[-15:] > 0]) if (z[-15:] > 0).any() else zmax - 0.08
    thr = zmax - max(0.03 * k, (zmax - neck) * 0.55)
    i = np.argmax(z < thr) if (z < thr).any() else 30
    return float(ys[max(i, 8)])


def head_cage(S, hull, chin, cols=28, rows=22, warp=1.0):
    """A clean grid wrapped over the outside of a head."""
    k = S.rig.k; ey = S.eyes[0]['c'][1]
    lo, hi = hull.v.min(0), hull.v.max(0)
    zc = (lo[2] + hi[2]) / 2 - 0.015 * k
    B = hull.bvh()
    u = np.linspace(-1, 1, cols, endpoint=False)
    az = np.pi * np.sign(u) * (np.abs(u) ** warp)
    nd = max(3, rows // 4); nf = int(rows * 0.45); nc = max(2, rows // 6); nn = max(2, rows - nd - nf - nc)
    top = ey + 0.03 * k; ybot = chin + 0.02 * k; y0 = chin - 0.012 * k
    fr = np.clip(np.cos(az) * 1.3, 0, 1)
    # the neck opening may slope: stop where every direction still meets it
    yb = lo[1] + 0.004; ring = np.stack([np.sin(np.arange(16) * 0.3927), np.zeros(16), np.cos(np.arange(16) * 0.3927)], 1)
    for _ in range(12):
        tt, _, _ = B.cast(np.tile([0, yb, zc], (16, 1)), ring, 0.3)
        if (tt > 0).all() or yb > y0 - 0.01: break
        yb += 0.006
    y0 = max(y0, yb + 0.01)
    spec = [(np.full(cols, top), np.full(cols, lerp(1.5, 0.1, i / nd))) for i in range(nd)]
    spec += [(np.full(cols, lerp(top, ybot, i / (nf - 1))), np.zeros(cols)) for i in range(nf)]
    for i in range(1, nc + 1):
        f = i / (nc + 0.5); spec.append((lerp(lerp(ybot, y0, f), ybot + 0.01 * k, fr), -1.0 * f * fr))
    spec += [(np.full(cols, lerp(y0, yb, i / nn)), np.zeros(cols)) for i in range(1, nn + 1)]
    R = len(spec); O = np.zeros((R, cols, 3)); D = np.zeros((R, cols, 3))
    for i, (y, e) in enumerate(spec):
        O[i] = np.stack([np.zeros(cols), y, np.full(cols, zc)], 1)
        D[i] = np.stack([np.sin(az) * np.cos(e), np.sin(e), np.cos(az) * np.cos(e)], 1)
    far = 0.5
    t, _, _ = B.cast((O + D * far).reshape(-1, 3), -D.reshape(-1, 3), far)
    r = np.where(t < 0, np.nan, far - t).reshape(R, cols)
    idx = np.arange(cols)
    for i in range(R):
        bad = np.isnan(r[i])
        if bad.all(): r[i] = r[i - 1] if i else 0.05
        elif bad.any(): r[i] = np.interp(idx, idx[~bad], r[i][~bad], period=cols)
    G = O + D * r[..., None]
    # bridge the gaps between the lips and in the eye sockets
    sz = max(3, cols // 9) | 1
    closed = ndimage.grey_closing(r, size=(sz, sz), mode=('nearest', 'wrap'))
    closed = ndimage.gaussian_filter(closed, (sz / 5, sz / 5), mode=('nearest', 'wrap'))
    wgt = np.zeros_like(r)
    for e in S.eyes: wgt = np.maximum(wgt, sstep(e['r'] * 1.9, e['r'] * 1.1, np.linalg.norm(G - np.array(e['c']), axis=-1)))
    q = np.hypot(G[..., 0] / (S.mw * 1.5), (G[..., 1] - S.mouth[1]) / (0.02 * k))
    wgt = np.maximum(wgt, sstep(1.3, 0.8, q) * (G[..., 2] > zc))
    r = lerp(r, np.maximum(r, closed), wgt)
    G = O + D * r[..., None]
    # rows must keep descending
    for i in range(nd + 1, R): G[i, :, 1] = np.minimum(G[i, :, 1], G[i - 1, :, 1] - 0.0004)
    return G, dict(zc=zc, chin=chin, ey=ey)


def fill_holes_plain(m, apex, above):
    add = []
    for L in loops(m):
        if m.v[L, 1].mean() > above:
            add += [[L[(i + 1) % len(L)], L[i], len(m.v)] for i in range(len(L))]
    if not add: return m
    o = m.take(np.r_[np.arange(len(m.v)), 0], np.vstack([m.f, add])); o.v[-1] = apex; o.n[-1] = (0, 1, 0)
    if 'gv' in o.a: o.a['gv'][-1] = o.a['gv'].max() + 0.01
    return o


def seam_split(m, k):
    """Give a head its layout (magnified over the face), splitting triangles across the seam at the back."""
    az = m.a['az']; a = np.abs(az) / np.pi
    # the face keeps its scale; sides and back are squeezed
    u = np.sign(az) * np.where(a < 0.22, a * 1.9, 0.418 + (a - 0.22) * (0.582 / 0.78))
    uv = np.stack([u * 0.24, m.a['gv']], 1) * k; W_ = 0.48 * k
    f = m.f.copy(); extra = {}
    for ti in np.where(np.ptp(uv[f, 0], 1) > W_ * 0.5)[0]:
        for c in range(3):
            vi = f[ti, c]
            if uv[vi, 0] < 0: f[ti, c] = extra.setdefault(vi, len(m.v) + len(extra))
    src = np.array(list(extra.keys()), int)
    o = m.take(np.r_[np.arange(len(m.v)), src], f)
    o.a = {'kuv': np.vstack([uv, uv[src] + [W_, 0]]) if len(src) else uv}
    o.meta['keepuv'] = True
    return o


def head_pieces(S, budget, opt=None):
    opt = opt or {}; k = S.rig.k; m = S.m
    parts = split(m); parts.sort(key=lambda p: -len(p.f))
    skull, rest = parts[0], parts[1:]
    eyes = [(np.array(e['c']), e['r']) for e in S.eyes]
    balls = eyeballs(eyes)
    SB = skull.bvh()
    hull = [Mesh(skull.v, skull.f, skull.n)] + balls
    ears, vol, paint = [], [], []
    chin = chin_of(S, SB, skull.v.min(0))
    for p in rest:
        cls = int(np.bincount(p.a['cls'].astype(int)).argmax()); paint.append(p)
        if cls in (CLS['brow'], CLS['lash'], CLS['mouth'], CLS['gloss']): continue
        if cls == CLS['skin'] and abs(p.v[:, 0].mean()) > 0.05 * k: ears.append(p); continue
        _, _, d = SB.closest(p.v)
        if p.v[:, 1].min() < chin - 0.025 * k or np.percentile(d, 90) > 0.03 * k: vol.append(p)
        else: hull.append(Mesh(p.v, p.f, p.n))
    H = merge(hull)
    scale = math.sqrt(budget / 900)
    G, info = head_cage(S, H, chin, 72, 64)
    G = G[::-1].copy(); R_, C_ = G.shape[:2]
    # layout runs along the profile; rows over the face get more room
    seg = np.linalg.norm(np.diff(G, axis=0), axis=2); fr = seg[:, C_ // 2 - 8:C_ // 2 + 8].mean(1)
    ymid = G[1:, C_ // 2, 1]
    gain = np.where((ymid > chin - 0.005) & (ymid < info['ey'] + 0.055 * k), 1.3, 0.4)
    gv = np.r_[0, np.cumsum(np.clip(fr, 0.001, 0.012 * k) * gain)]
    # carry the neck down into the collar
    ybase = G[0, :, 1].min()
    if opt.get('neck', True):
        c0 = A(0, G[0, :, 1].mean(), info['zc']); ring = G[0] - c0; ring[:, 1] = 0
        ext = np.stack([c0 + ring * 1.25 + A(0, -0.07 * k, -0.005), c0 + ring * 1.02 + A(0, -0.025 * k, 0)])
        G = np.concatenate([ext, G]); gv = np.r_[0, 0.01, gv + 0.02]; R_ = G.shape[0]
    az = np.arctan2(G[..., 0], G[..., 2] - info['zc'])
    idx = np.arange(R_ * C_).reshape(R_, C_); nx = np.roll(idx, -1, 1)
    a_, b_, c_, d_ = idx[:-1].ravel(), nx[:-1].ravel(), nx[1:].ravel(), idx[1:].ravel()
    dense = Mesh(G.reshape(-1, 3), np.vstack([np.stack([a_, b_, c_], 1), np.stack([a_, c_, d_], 1)]), az=az.ravel(), gv=np.repeat(gv, C_)).normals()
    if ((dense.v - A(0, info['ey'], info['zc'])) * dense.n).sum() < 0: dense.flip()
    dense = fill_holes_plain(dense, A(0, H.v[:, 1].max(), info['zc']), info['ey'])
    dense.v = dense.smoothed(2, 0.4, -0.42); dense.normals()
    f = simplify([dict(v=dense.v, f=dense.f, target=budget, err=1.0, attr=dense.n, w=[0.2, 0.2, 0.2])])[0]
    low = seam_split(_take(dense, f), 1.0)
    # weights from the outside of the head
    OB = skull.bvh()
    i, bc, _ = OB.closest(low.v + norm(low.v - A(0, info['ey'] - 0.05, info['zc'])) * 0.004)
    low.w = OB.sample(skull.w, i, bc)
    dn = sstep(ybase, ybase - 0.06 * k, low.v[:, 1])[:, None]
    if dn.max() > 0:
        tgt = np.zeros(NB); tgt[BI['neck']] = 0.5; tgt[BI['upperchest']] = 0.5; low.w = low.w * (1 - dn) + tgt * dn
    # a crisp split at the lips so the jaw drops the chin cleanly
    jw = low.w[:, BI['jaw']]; below = sstep(S.mouth[1] + 0.004 * k, S.mouth[1] - 0.012 * k, low.v[:, 1])
    front = sstep(info['zc'], S.mouth[2] - 0.05 * k, low.v[:, 2]) * sstep(0.11 * k, 0.06 * k, np.abs(low.v[:, 0]))
    jw2 = np.maximum(jw, below * front * sstep(chin - 0.05 * k, chin - 0.01 * k, low.v[:, 1])) * below
    tot = low.w[:, BI['head']] + low.w[:, BI['jaw']]
    low.w[:, BI['jaw']] = tot * jw2; low.w[:, BI['head']] = tot * (1 - jw2)
    brows = [p for p in paint if int(p.a['cls'][0]) == CLS['brow']]
    hi_all = merge([skull] + [p for p in paint if not any(p is e for e in ears + brows)])
    S.cage = info
    out = [Piece(low, hi_all, S, 0.035 * k, opt.get('dens', 2.3), dict(face=True, eyes=eyes, zc=info['zc'], ybase=ybase, chin=chin, brows=merge(brows).bvh() if brows else None))]
    ex = []
    for p in ears:
        q = weld(p); q.meta['imp'] = 1; ex.append((q, p, True))
    for p in vol:
        q = weld(p); vis = visibility(q, merge([H, Mesh(p.v, p.f, p.n)]).bvh(), 0.2 * k, 8)
        q = q.sub(grow(q, vis > 0.1)); q.meta['imp'] = 1; ex.append((q, p, False))
    if ex:
        red = reduce([q for q, _, _ in ex], int((36 * len(ears) + 130 * len(vol)) * max(scale, 0.6) ** 1.5), 8)
        for lo, (q, p, ear) in zip(red, ex):
            lo.a = {}
            out.append(Piece(lo, p, S, 0.012 * k, 1.0 if ear else 1.5, dict(beard=not ear)))
    return out


def mitten(S):
    """Clean, light hands: a palm, two groups of fingers and a thumb. Painted from the detailed hand."""
    rig = S.rig; out = []
    w0, k1, k2, t1, t2 = (rig.pos[n + '_l'] for n in ('hand', 'fingers1', 'fingers2', 'thumb1', 'thumb2'))
    i1 = rig.pos['index1_l']; L = k1[0] - w0[0]; fl = (k2[0] - k1[0]) * 2.0
    V = S.m.v[S.m.v[:, 0] > 0]; palm = V[(V[:, 0] > w0[0] + L * 0.3) & (V[:, 0] < k1[0])]
    hw = (i1[2] - k1[2]) * 1.08; th = max(np.percentile(np.abs(palm[:, 1] - w0[1]), 80), hw * 0.3); th = min(th, hw * 0.45)
    zc = (i1[2] + k1[2]) / 2 - hw * 0.05; y = w0[1]
    def tube(P, R, seg, g):
        m = sweep(np.array(P), np.array(R), seg, up=(0, 1, 0), cap=(False, True), capn=1); m.a = {'g': g(m.v)}; return m
    X = lambda f: w0[0] + L * f
    parts = [tube([(X(-0.35), y, w0[2]), (X(0.1), y, zc), (X(0.6), y, zc), (X(1.02), y, zc)], [(hw * 0.62, th * 0.95), (hw * 0.8, th), (hw, th), (hw * 0.98, th * 0.8)], 8, lambda v: sstep(X(0.85), X(1.15), v[:, 0]) * 0.5)]
    for z0, wd, ln in ((0.5, 0.5, 1.0), (-0.5, 0.52, 0.92)):
        z = zc + z0 * hw; f = fl * ln
        P = [(X(0.9), y, z), (X(1.1), y - th * 0.1, z), (X(1.0) + f * 0.5, y - f * 0.14, z), (X(1.0) + f * 0.85, y - f * 0.36, z)]
        parts.append(tube(P, [(hw * wd, th * 0.75), (hw * wd, th * 0.7), (hw * wd * 0.95, th * 0.62), (hw * wd * 0.8, th * 0.5)], 6, lambda v: 0.4 + 0.6 * sstep(X(0.9), X(1.15), v[:, 0])))
    d = norm(t2 - t1); tl = np.linalg.norm(t2 - t1)
    parts.append(tube([t1 - d * tl * 0.3 + A(0, 0, -hw * 0.2), t1 + d * tl * 0.6, t2 + d * tl * 0.7 + A(tl * 0.2, 0, 0)], [(th * 0.9, th * 0.8), (th * 0.75, th * 0.7), (th * 0.6, th * 0.55)], 5, lambda v: 0 * v[:, 0]))
    m = merge(parts)
    for s, sf in ((1, '_l'), (-1, '_r')):
        q = m.copy() if s > 0 else m.mirrored()
        g = q.a['g']; q.w = np.zeros((len(q.v), NB)); q.w[:, BI['hand' + sf]] = 1 - g; q.w[:, BI['grip' + sf]] = g; q.a = {}
        out.append(Piece(q, S.m, S, 0.03 * rig.k, 0.5, dict(hand=True)))
    return out
