"""Turns an assembled person and its dressed body into a figure pack."""
import numpy as np
from .geo import *
from . import gnm, faces, lids, topo, anatomy, skel, base, growth, recipe
from .model import model, TOPO
from .skel import *
from .assemble import fit_index
from .pack import Writer

TIER_LODS = {'hero': [0, 1, 2, 3], 'support': [1, 2, 3], 'extra': [2, 3], 'crowd': [3]}
REDUCED = ['eyeBlinkL', 'eyeBlinkR', 'eyeWideL', 'eyeWideR', 'eyeSquintL', 'eyeSquintR', 'eyeLookUp', 'eyeLookDown', 'browDownL', 'browDownR',
           'browInnerUp', 'browOuterUpL', 'browOuterUpR', 'cheekSquintL', 'cheekSquintR', 'noseSneerL', 'noseSneerR', 'jawOpen', 'mouthClose',
           'mouthFunnel', 'mouthPucker', 'mouthSmileL', 'mouthSmileR', 'mouthFrownL', 'mouthFrownR', 'mouthStretchL', 'mouthStretchR',
           'mouthPressL', 'mouthPressR', 'mouthRollLower', 'mouthUpperUpL', 'mouthUpperUpR', 'mouthLowerDownL', 'mouthLowerDownR']


def morph_set(tier):
    if tier == 'hero': return None
    if tier == 'support': return REDUCED + [k for k in faces.CORRECTIVES]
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
    bulge = 1 + 0.09 * ss(0.62, 0.0, A)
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
                colliders=d['colliders'], shapes=names, attire=r.get('attire'), fitted=look.get('fitted'),
                face=dict(kind='human' if names else 'none', profile='human', channels=names, speech='shapes', lids='cast', maxActive=64,
                          jawRad=round(p.jaw, 4), jaw={k: v for k, v in faces.jaw_share().items() if k in p.morphs},
                          correctives={k: v[0] for k, v in faces.CORRECTIVES.items() if k in p.morphs}))


def write(p, body, look, path):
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
        cov = growth.covered(); hidden |= cov > 0.025; off_[cov[ids] > -0.03] = 0
    V[ids] -= p.N[ids] * off_[:, None]
    W = np.zeros((b.n, len(body.bones))); W[:, :NBONE] = b.Wh
    reg = anatomy.regions()
    if minor:   # the strip of skin tucked under the collar and hems counts as the neighbouring bare region
        from scipy.spatial import cKDTree
        inner = np.isin(reg, [anatomy.RI[n] for n in anatomy.expand(['torso', 'shoulder', 'thigh', 'knee'])])
        bare = np.where(~inner & b.skin & (cov < 0))[0]; fix = np.where(inner)[0]
        reg = reg.copy(); reg[fix] = reg[bare[cKDTree(b.B.V[bare]).query(b.B.V[fix])[1]]]
    HV = V[b.hm]; HT = lids.skin_tris(); N0 = vnormals(HV, HT)

    def skin_part(name, t, spec):
        lods = [t.L[i] for i in L]
        lods = [l[~hidden[t.src[l]].all(1)] for l in lods]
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
               table if spec.get('skin', True) else None, slot=name, skin=spec.get('skin', True), **spec.get('extra', {}))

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
    if minor:
        GV, GN, GL, GW, GC = base.modest(p, [(7000, 3200, 1500, 700)[i] for i in L])
        used, GL = compact(len(GV), GL)
        GW2 = np.zeros((len(used), len(body.bones))); GW2[:, :NBONE] = GW[used]
        lin = np.where(GC <= 0.04045, GC / 12.92, ((GC + 0.055) / 1.055) ** 2.4)
        w.part('cover', GV[used], GN[used], None, GL, GW2, 'cloth', dict(fabric='cotton', color=[1, 1, 1], roughness=0.9, vertexColors=True, doubleSide=True, avg=r4(lin.mean(0), 3)),
               {'color': lin[used]}, slot='cover', locked=True)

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
