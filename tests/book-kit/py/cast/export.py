"""Turns an assembled person and its dressed body into a figure pack."""
import functools
import numpy as np
from .geo import *
from . import gnm, faces, lids, topo, anatomy, skel, base, growth, recipe
from .model import model, TOPO
from .skel import *
from .assemble import fit_index
from .pack import Writer

TIER_LODS = {'hero': [0, 1, 2, 3], 'support': [1, 2, 3], 'talk': [1, 2, 3], 'extra': [2, 3], 'crowd': [3]}
BODY_LOD = {'hero': 1, 'support': 2, 'talk': 2, 'extra': 2, 'crowd': 3}   # first LOD of the body; hands and limbs need less than the face
STEP = {'hero': 0.0001, 'support': 0.00015, 'talk': 0.00025, 'extra': 0.0004, 'crowd': 0.001}
REDUCED = ['eyeBlinkL', 'eyeBlinkR', 'eyeWideL', 'eyeWideR', 'eyeSquintL', 'eyeSquintR', 'eyeLookUp', 'eyeLookDown', 'browDownL', 'browDownR',
           'browInnerUp', 'browOuterUpL', 'browOuterUpR', 'cheekSquintL', 'cheekSquintR', 'noseSneerL', 'noseSneerR', 'jawOpen', 'mouthClose',
           'mouthFunnel', 'mouthPucker', 'mouthSmileL', 'mouthSmileR', 'mouthFrownL', 'mouthFrownR', 'mouthStretchL', 'mouthStretchR',
           'mouthPressL', 'mouthPressR', 'mouthRollLower', 'mouthUpperUpL', 'mouthUpperUpR', 'mouthLowerDownL', 'mouthLowerDownR']




def morph_set(tier):
    if tier in ('hero', 'support'): return None
    if tier == 'talk': return REDUCED + list(faces.VISEMES) + [k for k in faces.CORRECTIVES]
    if tier == 'extra': return REDUCED
    return []


def gl(uv): return np.stack([uv[:, 0], 1 - uv[:, 1]], 1)


def compact(src_n, lods):
    used = np.unique(np.concatenate([t.ravel() for t in lods])) if any(len(t) for t in lods) else np.zeros(0, int)
    rm = np.full(src_n, -1); rm[used] = np.arange(len(used))
    return used, [rm[t].reshape(-1, 3) for t in lods]


def by_region(lods, reg):
    """Sort triangles by region. Returns new lods and the span table."""
    out, table, o = [], [], 0
    for t in lods:
        r = reg[t]; r = np.where(r[:, 1] == r[:, 2], r[:, 1], r[:, 0])
        k = np.argsort(r, kind='stable'); t, r = t[k], r[k]
        spans = []
        if len(r):
            cut = np.r_[0, np.where(np.diff(r))[0] + 1, len(r)]
            spans = [[anatomy.REGIONS[r[a]], o + int(a) * 3, int(b - a) * 3] for a, b in zip(cut[:-1], cut[1:])]
        out.append(t); table.append(spans); o += t.size
    return out, table


def eye_mesh(seg=24, rings=12):
    """Eyeball of radius 1 looking down +z, with a corneal bulge. uv is a front projection."""
    ang = np.concatenate([np.linspace(0, 0.6, rings // 2 + 2)[1:], np.linspace(0.6, 2.3, rings // 2 + 1)[1:]])
    V = [[0, 0, 1.0]]
    for a in ang:
        for i in range(seg):
            t = 2 * np.pi * i / seg; V.append([np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), np.cos(a)])
    V = np.array(V); T = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
    for r in range(len(ang) - 1):
        for i in range(seg):
            a, b, c, d = 1 + r * seg + i, 1 + r * seg + (i + 1) % seg, 1 + (r + 1) * seg + i, 1 + (r + 1) * seg + (i + 1) % seg
            T += [[a, c, d], [a, d, b]]
    A = np.r_[0, np.repeat(ang, seg)]
    d = norm(np.c_[V[:, :2], np.zeros(len(V))])[:, :2]
    uv = 0.5 + d * (A / 2.3 * 0.5)[:, None]
    bulge = 1 + 0.04 * ss(0.5, 0.0, A)   # kept shallow so that it never cuts through the lids; the shader bends the normal further
    return V * bulge[:, None], uv, np.array(T)


def figure_meta(p, body, look):
    r, d = p.r, p.desc
    extra = [dict(name=h, parent=pa, pos=r4(p.J[h], 5), drive=dict(kind=k, of=dr, k=f)) for h, pa, k, dr, f in HELPERS] + body.extra
    names = [k for k in p.morphs if not k.startswith('c_')]
    return dict(id=r['id'], person=r.get('person', r['id']), costume=r.get('costume', ''), seed=r['seed'], sex=r['sex'], sexK=r['sexK'], age=r['age'],
                minor=bool(r.get('minor')), height=r['height'], build=r['buildName'], girth=d['measures']['girth'], tier=r['tier'], topo=TOPO, tags=r['tags'], twist='cast',
                skin=look.get('skin'), hair=look.get('hair'), joints=r4([p.J[b] for b in CANON], 5), extra=extra,
                drives={b: [k, dr, f] for b, k, dr, f in TWISTS}, measures=d['measures'],
                landmarks={k: r4(v) for k, v in d['landmarks'].items()}, lmbone=d['lmbone'], sockets={**d['sockets'], **look.get('sockets', {})},
                colliders=d['colliders'], shapes=names, attire=r.get('attire'), fitted=look.get('fitted'), state=r.get('state'),
                face=dict(kind='human' if names else 'none', profile='human', channels=names, speech='shapes', lids='cast', maxActive=64,
                          jawRad=round(p.jaw, 4), calRev=faces.CAL_REV, calibrate=faces.CALIBRATE, strength=faces.STRENGTH, boost=faces.BOOST, jaw={k: v for k, v in faces.jaw_share().items() if k in p.morphs},
                          correctives={k: v[0] for k, v in faces.CORRECTIVES.items() if k in p.morphs}))


# ------------------------------------------------------------------ shared rig
OWN = ('eyeBlinkL', 'eyeBlinkR')   # fitted to each head


@functools.lru_cache(None)
def rig_part(name):
    """Shared layout of one skin part: region-sorted LODs and the vertex prefix each LOD needs."""
    t = getattr(topo, name)(); reg = anatomy.regions()[t.src]
    lods, table = by_region(list(t.L), reg) if name != 'mouth' else (list(t.L), None)
    return t, lods, table, [int(l.max()) + 1 if len(l) else 0 for l in lods]


def write_rig(path, aux=None, tiers=('hero',)):
    """Everything figures of one topology have in common: UVs, weights, triangles, regions and face shapes."""
    from .assemble import neck_blend
    H = gnm.head(); b = model(); w = Writer(); w.pk.meta['kind'] = 'castrig'; w.pk.meta['topo'] = TOPO
    w.pk.meta['sets'] = {k: morph_set(k) for k in TIER_LODS}
    first = min(TIER_LODS[t][0] for t in tiers)
    HT = lids.skin_tris(); N0 = vnormals(H.V, HT); nb = neck_blend()[:, None]
    for name in ('head', 'body', 'mouth'):
        t, lods, table, pre = rig_part(name)
        f0 = min(BODY_LOD[k] for k in tiers) if name == 'body' else first
        nv = pre[f0]; src = t.src[:nv]; pre_ = name + '.'
        A = {'uv': w.q(pre_ + 'uv', gl(t.uv[:nv]))}
        i, wt = top4(b.Wh[src]); w.pk.add(pre_ + 'skinIndex', i); w.pk.add(pre_ + 'skinWeight', wt)
        A['skinIndex'] = dict(e='raw'); A['skinWeight'] = dict(e='raw', norm=1)
        if aux and name in aux: w.pk.add(pre_ + 'aux', np.round(np.clip(aux[name][src], 0, 1) * 255), 'u1'); A['aux'] = dict(e='raw', norm=1)
        L = [l if j >= f0 else l[:0] for j, l in enumerate(lods)]
        idx = np.concatenate([l.ravel() for l in L]).astype(np.int64)
        from .pack import _planes
        w.pk.add(pre_ + 'index', _planes(idx, 32)); A['index'] = dict(e='i', n=len(idx))
        spans, o = [], 0
        for l in L: spans.append([o, int(l.size)]); o += int(l.size)
        e = dict(name=name, nv=nv, prefix=pre, lods=spans, attrs=A, first=f0)
        if table: e['regions'] = _shift(table, lods, f0)
        if hasattr(t, 'hsrc'):
            mo = {}
            for k, D in faces.morphs().items():
                D = D * nb; d = D[t.hsrc[:nv]]
                if np.abs(d).max() < 2e-4: continue
                mo[k] = (d, (vnormals(H.V + D, HT) - N0)[t.hsrc[:nv]] if name == 'head' else None)
            e['morphs'] = w.morphs(pre_, mo, 2e-4, 40)
        w.pk.meta['parts'].append(e)
    return w.save(path)


def _shift(table, lods, f0):
    off = sum(int(l.size) for l in lods[:f0])
    return [[[r, s - off, c] for r, s, c in tb] if j >= f0 else [] for j, tb in enumerate(table)]


def tris(pt):
    return pt['ref']['tris'] if 'ref' in pt else pt['lods'][0][1] // 3


@functools.lru_cache(None)
def upper_field():
    """> 0 on the head, arms and trunk down to the hips, in template space."""
    b = model(); V = b.B.V; arm = wsum(b.W, ARM['L'] + ARM['R'] + HAND['L'] + HAND['R'])
    return np.where(arm > 0.3, 1.0, V[:, 1] - 0.93)


def graft(p, upper):
    """Where an upper body joins whatever carries it: the ring of the cut, in bind space."""
    b = model(); T = b.skinT[b.ext[b.skinT].all(1)]; near = b.skin & (np.abs(upper) < 0.01)
    P = anatomy.section(p.V, T[(np.abs(upper[T]) < 0.15).all(1)], np.array([0, p.V[near, 1].mean(), 0]), np.array([0, 1., 0]))
    c = (P.min(0) + P.max(0)) / 2; a = np.arctan2(P[:, 2] - c[2], P[:, 0] - c[0]); o = np.argsort(a)
    t = np.linspace(-np.pi, np.pi, 32, endpoint=False); ring = np.stack([np.interp(t, a[o], P[o, i], period=2 * np.pi) for i in range(3)], 1)
    return dict(bone='hips', pos=r4(c), radius=r4([np.abs(P[:, 0] - c[0]).max(), np.abs(P[:, 2] - c[2]).max()]), ring=r4(ring))


def write(p, body, look, path, rig=None):
    """look: materials and per-vertex data from the appearance stage."""
    b = model(); H = gnm.head(); r = p.r
    L = TIER_LODS[r['tier']]
    w = Writer(**figure_meta(p, body, look))
    ids, _, inv = fit_index()
    hidden = np.zeros(b.n, bool); hidden[ids] = body.hidden
    V = p.V.copy(); off_ = body.offset.copy()
    minor = recipe.is_minor(r)
    if minor:
        assert p.cover is not None, 'a minor must be built through assemble()'
        cov = p.cov; hidden |= cov > 0.025; off_[cov[ids] > -0.03] = 0
    V[ids] -= p.N[ids] * off_[:, None]
    W = np.zeros((b.n, len(body.bones))); W[:, :NBONE] = b.Wh
    reg = anatomy.regions()
    if minor:   # the strip of skin tucked under the collar and hems counts as the neighbouring bare region
        from scipy.spatial import cKDTree
        inner = np.isin(reg, [anatomy.RI[n] for n in anatomy.expand(['torso', 'shoulder', 'thigh'] + ([] if growth.is_short(r) else ['knee']))])
        bare = np.where(~inner & b.skin & (cov < 0))[0]; fix = np.where(inner)[0]
        reg = reg.copy(); reg[fix] = reg[bare[cKDTree(b.B.V[bare]).query(b.B.V[fix])[1]]]
    HV = V[b.hm]; HT = lids.skin_tris(); N0 = vnormals(HV, HT)

    # clothing cast supplies itself
    own, under, gone = [], None, np.zeros(b.n, bool); nb = len(body.bones); tex = look.get('cloth')
    upper = None
    if r.get('extent') == 'upper':
        upper = upper_field(); gone = upper < (0.03 if minor or look.get('base') else 0.0); hidden |= gone
        w.pk.meta['graft'] = graft(p, upper)
        w.pk.meta['colliders'] = [c for c in w.pk.meta['colliders'] if c['bone'][:-1] not in ('th', 'sh') and c['bone'] != 'hips']
    if minor:
        worn = look.get('fitted') or look.get('worn') or any(pt.slot not in ('hair', 'beard', 'brows', 'head', 'face') for pt in body.parts)
        own.append(base.modest(p, L, nb, base.worn_colors(body) if worn else None, tex, upper))
        sh = None if worn or upper is not None else base.shoes(p, L, nb, tex)
        if sh: own.append(sh)
    elif look.get('base'):
        g, under = base.dress(p, L, nb, tex, upper); own.append(g)

    def mark(name, src):
        if under is not None and under[src].any(): w.bits(name + '.under', under[src]); return {'under': 'base'}
        return {}

    def ref_part(name, spec):
        t, lods, table, pre = rig_part(name)
        f0 = BODY_LOD[r['tier']] if name == 'body' else L[0]
        nv0 = pre[f0]; cut = []
        for l in lods[f0:]:
            c = hidden[t.src[l]].all(1) | gone[t.src[l]].any(1)
            if minor and spec.get('skin', True): c |= (cov[t.src] > 0.06)[l].any(1)
            cut.append(c)
        kept = [l[~c] for l, c in zip(lods[f0:], cut)]; cut = np.concatenate(cut)
        keep = np.zeros(nv0, bool); keep[np.unique(np.concatenate([k.ravel() for k in kept]))] = True
        if not cut.any(): keep[:] = True
        if not keep.any(): return
        used = np.where(keep)[0]; src = t.src[used]
        ref = dict(file=rig, key=name, lod=f0, tris=len(kept[0]))
        morphs = None
        if hasattr(t, 'hsrc') and p.morphs:
            ref.update(scale=round(float(p.s), 5), set=r['tier'])
            if name == 'head':
                morphs = {}
                for k in OWN:
                    D = p.morphs[k]; morphs[k] = (D[t.hsrc[used]], (vnormals(HV + D, HT) - N0)[t.hsrc[used]] if spec.get('morphNormals') else None)
        attrs = {k: a[src] for k, a in spec.get('attrs', {}).items() if k != 'aux'}
        N = spec['N'][src] if 'N' in spec else p.N[src]
        ex = dict(spec.get('extra', {}))
        if spec.get('skin', True): ex.update(mark(name, src))
        if minor and table:   # skin tucked under the hems counts as the neighbouring bare region
            r0 = anatomy.regions()[src]; ch = r0 != reg[src]; lab = {}
            for q in np.unique(r0[ch]): lab[anatomy.REGIONS[q]] = anatomy.REGIONS[np.bincount(reg[src][(r0 == q) & ch]).argmax()]
            if lab: ref['relabel'] = lab
        w.ref_part(name, V[src], N, ref, spec['family'], spec['params'], cut, keep, attrs, morphs, STEP[r['tier']] * (2 if name == 'body' else 1),
                   slot=name, skin=spec.get('skin', True), **ex)

    def skin_part(name, t, spec):
        if rig: return ref_part(name, spec)
        lods = [t.L[i] for i in L]
        lods = [l[~(hidden[t.src[l]].all(1) | gone[t.src[l]].any(1))] for l in lods]
        if minor and spec.get('skin', True):   # no skin at all well inside the garment, at any LOD
            deep = cov[t.src] > 0.06
            lods = [l[~deep[l].any(1)] for l in lods]
        used, lods = compact(len(t.src), lods)
        if not len(used): return
        src = t.src[used]
        lods, table = by_region(lods, reg[src])
        morphs = None
        if hasattr(t, 'hsrc'):
            hs = t.hsrc[used]; morphs = {}
            for k, D in p.morphs.items():
                d = D[hs]
                if np.abs(d).max() < 2e-4: continue
                dn = (vnormals(HV + D, HT) - N0)[hs] if spec.get('morphNormals') else None
                morphs[k] = (d, dn)
        attrs = {k: a[src] for k, a in spec.get('attrs', {}).items()}
        N = spec['N'][src] if 'N' in spec else p.N[src]
        w.part(name, V[src], N, gl(t.uv[used]), lods, W[src], spec['family'], spec['params'], attrs, morphs,
               table if spec.get('skin', True) else None, slot=name, skin=spec.get('skin', True), **spec.get('extra', {}), **(mark(name, src) if spec.get('skin', True) else {}))

    skin_part('head', topo.head(), look['head'])
    skin_part('body', topo.body(), look['body'])
    if 'mouth' in look and p.morphs: skin_part('mouth', topo.mouth(), {**look['mouth'], 'skin': False})

    # eyes
    if 'eyes' in look:
        ev, euv, et = eye_mesh(*[(24, 12), (16, 8), (12, 6), (8, 4)][L[0]])
        R = lids.EYE_R * p.s * look['eyes'].get('scale', 1.0)
        P = np.concatenate([ev * R + p.J['eyeL'], ev * R + p.J['eyeR']])
        EW = np.zeros((len(P), len(body.bones))); EW[:len(ev), BI['eyeL']] = 1; EW[len(ev):, BI['eyeR']] = 1
        side = np.r_[np.ones(len(ev)), np.zeros(len(ev))]
        w.part('eyes', P, np.tile(norm(ev), (2, 1)), gl(np.tile(euv, (2, 1))), [np.concatenate([et, et + len(ev)])], EW, look['eyes']['family'],
               look['eyes']['params'], {'aux': np.c_[side, np.zeros((len(P), 3))]}, slot='eyes', shadow=False, maxLod=max(len(L) - 2, 1))
    for e in look.get('extras', []):
        assert not (minor and e['name'] == 'cover')
        w.part(**e)
    for g in own: w.part(**g)

    # worn parts
    for part in body.parts:
        if minor and part.name in ('cover', 'head', 'body'): raise ValueError(f'reserved part name {part.name}')
        PW = body.pad(part.W); PV = body.to_bind(part.V, PW); PN = norm(body.dir_to_bind(part.N, PW))
        lods = part.lods
        if isinstance(lods, str):
            lods = [part.T] + [simplify(PV, part.T, int(len(part.T) * f), part.uv, [0.2, 0.2]) for f in (0.45, 0.2, 0.08)][:len(L) - 1]
        mo = {k: (d, None) for k, d in (part.morphs or {}).items()} or None
        ex = dict(slot=part.slot or part.name, shadow=part.shadow, data=part.data)
        if getattr(part, 'runtime_hide', None): ex['hide'] = part.runtime_hide
        w.part(part.name, PV, PN, part.uv, lods, PW, part.material.get('family', 'cloth'), part.material.get('params', {}), part.attrs, mo, **ex)
    return w.save(path), w.pk.meta
