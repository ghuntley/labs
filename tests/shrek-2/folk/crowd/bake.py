"""Atlas layout and transfer of colour from detailed parts onto light ones."""
from derive import *
import xatlas


def layout(pieces, size, pad=4):
    at = xatlas.Atlas()
    for p in pieces:
        m = p.low; d = p.dens
        if m.meta.get('keepuv'):
            q = np.hstack([m.a['kuv'] * d, np.zeros((len(m.v), 1))]); at.add_mesh(f32(q), np.ascontiguousarray(m.f, np.uint32))
        else: at.add_mesh(f32(m.v * d), np.ascontiguousarray(m.f, np.uint32), f32(m.n))
    co = xatlas.ChartOptions(); co.max_iterations = 2; co.max_cost = 4.0
    po = xatlas.PackOptions(); po.resolution = size; po.padding = pad; po.bilinear = True; po.blockAlign = True
    at.generate(co, po)
    if at.atlas_count > 1:
        po.texels_per_unit = at.texels_per_unit * 1.25 / math.sqrt(at.atlas_count)
        for _ in range(20):
            at.generate(co, po)
            if at.atlas_count == 1: break
            po.texels_per_unit *= 0.94
    for i, p in enumerate(pieces):
        vm, f, uv = at[i]
        o = p.low.take(vm.astype(np.int64), f.astype(np.int64)); o.a['st'] = uv.astype(float); o.a['vid'] = vm.astype(float)
        lost = (uv == 0).all(1)
        if lost.any():
            st = o.a['st']; known = ~lost
            if lost.all(): st[:] = 0.5
            else:
                for _ in range(6):
                    for a in range(3):
                        for b in (1, 2):
                            x, y = o.f[:, a], o.f[:, (a + b) % 3]; sel = ~known[x] & known[y]; st[x[sel]] = st[y[sel]]; known[x[sel]] = True
                st[~known] = st[known][0]
        p.low = o
    return at.texels_per_unit


def eye_colour(d, E, iris):
    """d: unit directions from the eye centre. Returns linear colour."""
    ir = E.get('size', 0.6) * 1.12
    rr = np.linalg.norm(d[:, :2], axis=1)
    scl = lin(E.get('sclera', '#dcd2c6')) * np.ones((len(d), 3))
    scl *= lerp(np.ones(3), A(0.93, 0.75, 0.7), sstep(ir, 1.0, rr)[:, None] * 0.8)
    r = rr / ir; inside = sstep(1.06, 0.94, r) * (d[:, 2] > 0)
    ic = lin(iris); ic2 = np.minimum(ic * 1.9 + 0.02, 1)
    col = lerp(ic2, ic, sstep(0.3, 0.8, r)[:, None]) * 1.25
    col = col * (1 + 0.6 * sstep(0.1, -0.5, d[:, 1]))[:, None]
    col = lerp(col, ic * 0.15, sstep(0.7, 1.0, r)[:, None])
    col = lerp(col, A(0.012, 0.008, 0.008), sstep(0.5, 0.4, r)[:, None])
    c = lerp(scl, col, inside[:, None])
    top, bot = E.get('lidTop', 0.45), E.get('lidBot', 0.5)
    occ = (1 - sstep(top - 0.4, top + 0.05, d[:, 1])) * (1 - 0.5 * sstep(bot - 0.4, bot + 0.05, -d[:, 1]))
    c = c * (0.35 + 0.65 * occ)[:, None]
    # catchlight
    g = sstep(0.16, 0.08, np.linalg.norm(d[:, :2] - [-0.16, 0.14], axis=1))
    return lerp(c, np.ones(3), g[:, None] * 0.9)


class Texels:
    def __init__(self, n):
        self.col = np.zeros((n, 3)); self.W = np.zeros((n, len(SLOTS) + 1)); self.rough = np.full(n, 0.8); self.metal = np.zeros(n)
        self.kind = np.full(n, C_CLOTH); self.ao = np.ones(n); self.emit = np.zeros(n)


def bake_piece(p, P, N):
    T = Texels(len(P))
    if p.extra.get('paint'):
        p.extra['paint'](T, P, N); return T
    S = p.src; hi = p.hi; B = hi.bvh(); R = p.reach
    D = N
    if p.extra.get('face') and 'zc' in p.extra:
        # look straight in over the face so features land where they belong
        rad = norm((P - A(0, S.cage['ey'] - 0.04, p.extra['zc'])) * A(1, 0.5, 1))
        fr = sstep(0.2, 0.7, rad[:, 2])[:, None]
        D = norm(lerp(lerp(N, rad, 0.6), A(0, 0, 1), fr * 0.7))
        R = 0.06 * S.rig.k
    if p.extra.get('hand'):
        T.col[:] = 0.5; T.W[:, SI['skin']] = 1; T.kind[:] = C_SKIN; T.rough[:] = 0.55; return T
    t, i, bc = B.cast(P + D * R, -D, R * 2)
    # ignore back faces met first (the far side of a thin shell seen from within is fine; a neighbour's inside is not)
    fn = norm(hi.fnormals())
    hit = i >= 0
    back = np.zeros(len(P), bool); back[hit] = (fn[i[hit]] * D[hit]).sum(1) < -0.2
    if back.any() and not p.extra.get('face'):
        j = np.where(back)[0]
        t2, i2, bc2 = B.cast(P[j] + D[j] * (R - t[j] - 0.0005)[:, None], -D[j], R * 2)
        ok = (i2 >= 0); ok[ok] = (fn[i2[ok]] * D[j[ok]]).sum(1) > 0
        i[j[ok]] = i2[ok]; bc[j[ok]] = bc2[ok]; t[j[ok]] += t2[ok]
    miss = i < 0
    if miss.any():
        i2, bc2, _ = B.closest(P[miss]); i[miss] = i2; bc[miss] = bc2; t[miss] = R * 2
    col, W, rough, metal, cls, ao, emit = S.shade(B, i, bc)
    W[W < 0.03] = 0
    T.col, T.W, T.rough, T.metal, T.kind, T.ao, T.emit = col, W, rough, metal, kind_of(cls), ao, emit
    if p.extra.get('face'):
        # the mouth line: anything seen inside the mouth reads as a dark seam
        inner = np.isin(cls, [CLS['mouth'], CLS['gloss']])
        H = B.sample(hi.v, i, bc); rel = H - S.mouth; k = S.rig.k
        hn = norm(B.sample(hi.n, i, bc))
        cav = (np.abs(rel[:, 0]) < S.mw * 1.3) & (np.abs(rel[:, 1]) < 0.03 * k) & (rel[:, 2] < -0.018 * k) & (hn[:, 2] < 0.5) & (cls == CLS['skin'])
        dark = inner | cav
        # below the chin nothing but skin and hair belongs
        low_ = P[:, 1] < p.extra.get('chin', -9) - 0.02 * k
        dark &= ~low_
        T.col[dark] = lin('#4a1c18'); T.W[dark] = 0; T.kind[dark] = C_SKIN; T.rough[dark] = 0.6
        sk = (T.W[:, SI['skin']] > 0.9) & (P[:, 1] < S.cage['ey']) & (P[:, 1] > S.mouth[1])
        if sk.sum() > 20:
            ref = np.median(T.col[sk], 0)
            bad = low_ & ((T.W[:, SI['skin']] + T.W[:, SI['hair']] < 0.8) | (P[:, 1] < p.extra.get('ybase', -9) - 0.004))
            T.col[bad] = ref * 0.85; T.W[bad] = 0; T.W[bad, SI['skin']] = 1; T.kind[bad] = C_SKIN; T.rough[bad] = 0.55; T.ao[bad] = 0.7
        if p.extra.get('brows') is not None:
            # brows are thin: sample around each texel so they stay whole
            BB = p.extra['brows']; cov = np.zeros(len(P)); near = np.where((np.abs(P[:, 1] - S.cage['ey'] - 0.028 * k) < 0.03 * k) & (P[:, 2] > S.cage['zc']))[0]
            if len(near):
                for dx, dy in ((0, 0), (0, 1), (0, -1), (1, 0), (-1, 0), (0.7, 0.7), (-0.7, -0.7), (0.7, -0.7), (-0.7, 0.7)):
                    _, ib, _ = BB.cast(P[near] + D[near] * R + A(dx, dy * 1.3, 0) * 0.0022 * k, -D[near], R * 2); cov[near] += (ib >= 0) / 9
                cov = np.clip(cov * 1.5, 0, 1)
                j = np.where(cov > 0)[0]
                if len(j):
                    ib, bb, _ = BB.closest(P[j]); c2, W2, *_ = S.shade(BB, ib, bb); c2 = c2 * 0.8
                    T.col[j] = lerp(T.col[j], c2, cov[j, None]); T.W[j] = lerp(T.W[j], W2, cov[j, None]); T.kind[j[cov[j] > 0.5]] = C_HAIR
        if p.extra.get('eyes'):
            E = S.meta.get('eyes', {}); iris = S.opt.get('iris', '#4a2c18')
            for e, r in p.extra['eyes']:
                # eyes are drawn a little larger than life so they read from a few metres
                g = S.opt.get('eyegrow', 1.08)
                near = np.where(np.linalg.norm(P - e, axis=1) < r * 2.2)[0]
                if not len(near): continue
                Q = e + (P[near] - e) / A(g, g * 1.06, 1)
                Dn = np.tile([0, 0, 1.], (len(near), 1))
                O = Q + Dn * R
                t3, i3, _ = B.cast(O, -Dn, R * 2); t3 = np.where(i3 < 0, 9, t3)
                o = O - e; b = o[:, 2]; disc = b * b - ((o * o).sum(1) - r * r)
                te = b - np.sqrt(np.maximum(disc, 0))
                sel = (disc > 0) & (te < t3 + 0.001)
                if sel.any():
                    j = near[sel]; d = norm(o[sel] - Dn[sel] * te[sel, None])
                    T.col[j] = eye_colour(d, E, iris); T.W[j] = 0; T.kind[j] = C_EYE; T.rough[j] = 0.3; T.ao[j] = 1; T.metal[j] = 0
                # a soft lash line around the opening
                ring = (disc > -r * r * 0.5) & ~sel
                if ring.any():
                    jj = near[ring]; q = (Q[ring] - e) / r
                    up = sstep(-0.1, 0.3, q[:, 1]) * sstep(1.25, 0.9, np.hypot(q[:, 0], q[:, 1] * 1.6))
                    T.col[jj] *= (1 - 0.35 * up)[:, None]
    return T


def bake(pieces, size, ss=2):
    """Returns colour (sRGB), mask and assigns dye pairs and surface kinds to vertices."""
    N = size * ss
    vo = np.cumsum([0] + [len(p.low.v) for p in pieces]); fo = np.cumsum([0] + [len(p.low.f) for p in pieces])
    st = f32(np.vstack([p.low.a['st'] for p in pieces])); F_ = i32(np.vstack([p.low.f + o for p, o in zip(pieces, vo)]))
    I = np.zeros(N * N, np.int32); Bc = np.zeros((N * N, 2), np.float32)
    K.raster_uv(ptr(st), ptr(F_), len(F_), N, N, ptr(I), ptr(Bc))
    valid = np.where(I >= 0)[0]; who = np.searchsorted(fo, I[valid], 'right') - 1
    order = np.argsort(who, kind='stable'); valid, who = valid[order], who[order]
    cuts = np.searchsorted(who, np.arange(len(pieces) + 1))
    C = np.zeros((N * N, 3), np.float32); M = np.zeros((N * N, 3), np.float32)
    for pi, p in enumerate(pieces):
        m = p.low; sel = valid[cuts[pi]:cuts[pi + 1]]
        fi = I[sel] - fo[pi]; f = m.f[fi]; b = Bc[sel].astype(float); w = np.stack([1 - b[:, 0] - b[:, 1], b[:, 0], b[:, 1]], 1)
        smp = lambda X: np.einsum('ij,ij...->i...', w, X[f])
        # every face gets at least its centre sampled
        cen = m.centers(); cn = norm(m.n[m.f].mean(1))
        T = bake_piece(p, np.vstack([cen, smp(m.v)]), np.vstack([cn, norm(smp(m.n))]))
        nf = len(m.f); allf = np.r_[np.arange(nf), fi]
        # up to three dye slots per piece; with two or fewer the third channel carries the material
        tot = T.W[nf:].sum(0) if len(fi) else T.W.sum(0); tot[0] = 0
        sl = [int(s_) for s_ in np.argsort(-tot) if tot[s_] > tot.sum() * 0.004][:3]
        sl = sorted(sl) + [0, 0, 0]; sl = sl[:3]
        cnt = np.bincount(allf, minlength=nf)
        kacc = np.zeros((nf, 6)); np.add.at(kacc, (allf, T.kind), 1); kind = kacc.argmax(1)
        avg = lambda X: np.bincount(allf, X, nf) / cnt
        Wt = T.W[nf:]
        ws = [Wt[:, s_] if s_ else np.zeros(len(fi)) for s_ in sl]
        col = T.col[nf:].copy()
        refs = p.src.refs() if p.src else p.extra.get('refs', {})
        tsum = np.maximum(Wt.sum(1), 1e-3)
        for s_ in range(1, len(SLOTS) + 1):
            if s_ in sl or Wt[:, s_].max(initial=0) <= 0: continue
            ref = np.asarray(refs.get(s_, [0.3, 0.3, 0.3])); col = col + col * (Wt[:, s_] / tsum)[:, None] * (ref * 2 - 1)
        # a little of the baked occlusion goes into the colour so creases survive at a distance
        col = col * (0.7 + 0.3 * T.ao[nf:])[:, None]
        met = T.metal[nf:]; rg = T.rough[nf:]
        mat = np.where(met > 0.35, 0.04 + np.clip(rg, 0, 1) * 0.3, 0.46 + np.clip((rg - 0.1) / 0.9, 0, 1) * 0.54)
        mat = np.where(T.emit[nf:] > 0.05, 0.40, mat)
        C[sel] = col; M[sel] = np.stack([ws[0], ws[1], ws[2] if sl[2] else mat], 1)
        nv = len(m.v); ka = np.zeros((nv, 6)); c_ = np.zeros(nv); acc = np.zeros((nv, 4))
        per = np.stack([avg(T.ao), avg(T.rough), avg(T.metal), avg(T.emit)], 1)
        for c in range(3): np.add.at(ka, (m.f[:, c], kind), 1); np.add.at(acc, m.f[:, c], per); np.add.at(c_, m.f[:, c], 1)
        acc /= np.maximum(c_, 1)[:, None]
        m.a['slots'] = np.tile(np.array(sl, float), (nv, 1)); m.a['kind'] = ka.argmax(1).astype(float)
        m.a['ao'], m.a['rough'], m.a['metal'], m.a['emit'] = acc.T.copy()
    mask = (I >= 0).reshape(N, N)
    Ci = dilate(C.reshape(N, N, 3), mask); Mi = dilate(M.reshape(N, N, 3), mask)
    if ss > 1:
        Ci = Ci.reshape(size, ss, size, ss, 3).mean((1, 3)); Mi = Mi.reshape(size, ss, size, ss, 3).mean((1, 3))
    return srgb(Ci), Mi


def lower(pieces, ratio, floor=8, drop=0.0, flags=()):
    """Coarser index lists over the same vertices, one per piece."""
    jobs, who, out = [], [], []
    for i, p in enumerate(pieces):
        m = p.low; n = len(m.f); a = area(m).sum()
        tgt = max(floor, int(n * ratio))
        out.append(m.f)
        if a < drop: out[i] = m.f[:0]; continue
        if tgt >= n: continue
        jobs.append(dict(v=m.v, f=m.f, target=tgt, err=1.0, attr=np.hstack([m.a['st'] * 4, m.n]), w=[1, 1, 0.2, 0.2, 0.2], flags=list(flags))); who.append(i)
    for i, f in zip(who, simplify(jobs)):
        if len(f): out[i] = f
    return out
