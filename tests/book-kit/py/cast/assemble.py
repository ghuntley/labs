"""From a resolved recipe to one assembled person on the shared topology."""
import functools
import numpy as np
from scipy.spatial import cKDTree
from .geo import *
from . import gnm, shape, head, faces, lids, teeth, anatomy, skel, growth, recipe
from .model import model, TOPO
from .skel import *
from .body import Body

ATH = {'torso/torso-vshape-incr': 0.5, 'stomach/stomach-tone-incr': 1.0, 'torso/torso-muscle-pectoral-incr': 0.5}


@functools.lru_cache(None)
def neck_blend():
    """1 where the head shape rules, 0 at the seam with the body."""
    H = gnm.head(); V = H.V
    bl = loops(lids.skin_tris())[0]
    d = cKDTree(V[bl]).query(V)[0]
    jaw = ss(0.175, 0.2, V[:, 1]) * ss(0.03, 0.07, V[:, 2])
    w = np.maximum(ss(0.0, 0.06, d) * ss(0.12, 0.21, V[:, 1]), jaw * ss(0.0, 0.04, d))
    w[~H.g('skin')] = 1
    return smooth(w, lids.adj(), 5) * (d > 1e-6)


def head_frame(V, r=None, HV=None):
    """Offset and scale from template head space to this body. Head size follows stature, age and sex,
    not the body's soft tissue."""
    b = model(); H = gnm.head()
    k = np.where(H.g('hockey_mask'))[0][::5]
    A, B = H.V[k], V[b.hm[k]]
    ca, cb = A.mean(0), B.mean(0)
    s = np.sqrt(((B - cb) ** 2).sum() / ((A - ca) ** 2).sum())
    if r is not None:
        # crown to menton of the template is 0.224 m
        adult = lerp(0.218, 0.232, r['sexK']) * (r['height'] / lerp(1.65, 1.78, r['sexK'])) ** 0.5
        kid = float(np.interp(r['age'], [4, 5, 6, 8, 10, 12, 14, 17], [0.192, 0.196, 0.199, 0.204, 0.209, 0.214, 0.219, 0.226]))
        from .recipe import height_for
        kid *= (r['height'] / height_for(r['age'], r['sexK'])) ** 0.4
        want = lerp(adult, min(kid, max(adult, lerp(0.218, 0.232, r['sexK']))), float(ss(17, 12, r['age']))) * r['build'].get('headSize', 1.0)
        s = want / 0.224
        if HV is not None:
            ids = anatomy.landmark_ids(); inv = _hinv()
            top, chin = inv[ids['crown'][0]], inv[ids['menton'][0]]
            own = HV[top, 1] - HV[chin, 1]
            s = lerp(s, want / own, 0.8 + 0.2 * float(ss(17, 12, r['age'])))
            # a shorter lower face sits lower, so the neck keeps its length
            drop = ((H.V[chin, 1] - ca[1]) - (HV[chin, 1] - ca[1])) * s
            return cb - ca * s + [0, drop * (0.8 - 0.5 * float(ss(12, 5, r['age']))), 0], s
    return cb - ca * s, s


@functools.lru_cache(None)
def _hinv():
    b = model(); inv = np.full(b.n, -1); inv[b.hm] = np.arange(len(b.hm)); return inv


def minor_body(r):
    """A child's or teenager's body: grown from measured proportions, its covered part a featureless garment form."""
    b = r['build']; g = lambda k: float(np.clip(b.get(k, 0.0), -1, 1))
    age = min(float(r['age']), 17.5)
    # sex differences in build emerge gradually through the teens and stay slight
    male = lerp(0.5, r['sexK'], 0.6 * float(ss(11, 18, age)))
    prop = {k: float(np.clip(b[k], 0.8, 1.25)) for k in ('armLength', 'legLength', 'torsoLength', 'neckLength', 'handSize', 'footSize') if k in b}
    bd = shape.make_body(sex=0.6, fat=-0.4, muscle=-0.4, adj={'bust': -1.5, 'belly': -0.5, 'hip': -0.4, 'seat': -0.4}, height=1.7, prop=prop, soft=0.6)
    V = shape.to_t(bd); J = bd['JT']
    tips = {f + s: J[fb(f, 3, s)] + bd['A'][fb(f, 3, s)] @ (bd['tips'][f + s] - bd['J'][fb(f, 3, s)]) for f in FINGERS for s in 'LR'}
    V, J, tips = growth.grow(V, J, tips, age, male, g('weight') * 0.7, max(g('muscle'), -0.5) * 0.5 * float(ss(10, 18, age)))
    m = model(); lo, hi = V[m.skin, 1].min(), V[m.skin, 1].max(); k = r['height'] / (hi - lo); o = np.array([0, lo, J['hips'][2]])
    f = lambda q: (q - o) * k
    V, J, tips = f(V), {n: f(p) for n, p in J.items()}, {n: f(p) for n, p in tips.items()}
    V = growth.envelope(V, J, ease=1 - 0.25 * float(ss(10, 4, age)), cov=growth.covered(growth.is_short(r)))
    return dict(V=V, J=J, tips=tips, A={n: np.eye(3) for n in CANON}, JT=place_helpers(dict(J)), k=k, height=r['height'])


def body_for(r):
    if recipe.is_minor(r): return minor_body(r)
    b = r['build']; kid, old = 0.0, head.age_k(r['age'])[1]
    g = lambda k: b.get(k, 0.0)
    male = lerp(r['sexK'], 0.6, min(kid, 1))
    fat = g('weight') * 1.4 - 0.4 + 0.15 * old
    mus = g('muscle') * 1.3 + 0.25 * male - 0.6 * kid - 0.3 * old
    adj = {'belly': -0.7 * (1 - max(g('weight'), 0)) * (1 - kid) - 0.2 * kid + 1.2 * g('belly'),
           'bust': -0.6 * male * (1 - kid) - 1.5 * kid + 1.2 * g('bust') * (1 - kid),
           'hip': -0.5 * kid + g('hips'), 'seat': -0.5 * kid, 'waist': 1.2 * g('waist'), 'neck': g('neck'),
           'arm': g('arms'), 'forearm': 0.7 * g('arms'), 'thigh': g('legs'), 'calf': 0.7 * g('legs'), 'shoulders': g('shoulders')}
    adj = {k: v for k, v in adj.items() if abs(v) > 1e-3}
    sk = {'shoulders': 0.05 * male - 0.02 * (1 - male) - 0.03 * kid + 0.06 * g('shoulders'), 'hips': 0.04 * g('hips')}
    prop = {k: b[k] for k in ('armLength', 'legLength', 'torsoLength', 'neckLength', 'handSize', 'footSize', 'shoulderWidth') if k in b}
    define = max(g('muscle'), 0) * 1.1 * (0.4 + 0.6 * male) * (1 - kid)
    return shape.make_body(sex=male, fat=fat, muscle=mus, adj=adj, skel=sk, detail=ATH if define > 0.1 else None, detail_k=define,
                           define=define, child=kid, height=r['height'], prop=prop, soft=0.5 * min(kid, 1))


class Person:
    """Assembled geometry over all model vertices, in T-pose."""


def assemble(r, hd=None, morph_names=None):
    b = model(); H = gnm.head()
    recipe.guard(r)
    if r['minor']: hd = None   # minors come only from the parametric pipeline
    bd = body_for(r)
    if hd is None and r['face'].get('identity') and not r['minor']:
        hd = head.fitted_head(r['face']['identity'], r['sexK'], r['seed'], r['age'], r['face'], fat=r['build'].get('weight', 0.0))
    if hd is None:
        hd = head.make_head(r['sexK'], r['ancestry'], r['seed'], r['age'], r['face'], fat=r['build'].get('weight', 0.0))
    p = Person(); p.r = r; p.hd = hd
    V = shape.to_t(bd)
    from .bodyskin import hand_relief
    kid, old = head.age_k(r['age'])
    V = V + vnormals(V, b.skinT) * (hand_relief() * (1 - 0.7 * min(kid, 1)) * (0.8 + 0.3 * r['sexK'] + 0.4 * min(old, 1)) * r['height'] / 1.75)[:, None]
    off, s = head_frame(V, r, hd['V'])
    w = neck_blend()[:, None]
    ek = hd.get('eye', 1.0); mag = lambda P: head.enlarge_eyes(P, hd['J'], ek)
    HV = mag(hd['V'] + teeth.tidy())
    if r['minor']: w = w * (1 - ss(-0.03, 0.0, growth.covered()[b.hm]))[:, None]
    V[b.hm] = lerp(V[b.hm], HV * s + off, w)
    J = dict(bd['JT'])
    J['eyeL'], J['eyeR'] = hd['J'][2] * s + off, hd['J'][3] * s + off
    hinge, ang = faces.jaw_hinge()
    J['jaw'] = (hinge + (hd['J'][2:].mean(0) - H.J[2:].mean(0)) * [0, 1, 1]) * s + off
    # the new head changes stature a little: restore the requested height
    k = r['height'] / V[b.skin, 1].max()
    V = V * k; J = {n: v * k for n, v in J.items()}; off, s = off * k, s * k; p.off, p.s = off, s
    p.jaw = ang; p.V = V; p.J = J
    # normals: full-resolution, with the head's own shading normals
    N = vnormals(V, b.skinT)
    if 'N' in hd: N[b.hm] = norm(lerp(N[b.hm], hd['N'], w * H.g('skin_exterior')[:, None]))
    p.cover = None
    if r['minor']:
        p.cov = growth.covered(growth.is_short(r)); p.cover = p.cov > 0
        N = norm(lerp(N, vnormals(smooth(V, b.A, 6), b.skinT), p.cover[:, None]))
    p.N = N
    M = dict(faces.morphs()); M.update(faces.blink(hd['V'], hd['J']))
    p.raw = {k: D * w for k, D in M.items() if morph_names is None or k in morph_names}   # in head units, before the eyes grow
    p.mag = mag; p.eye = ek
    p.morphs = {k: (D if ek == 1 else mag(hd['V'] + D) - mag(hd['V'])) * s for k, D in p.raw.items()}  # head-indexed
    tips = {f + sd: J[fb(f, 3, sd)] + bd['A'][fb(f, 3, sd)] @ (bd['tips'][f + sd] - bd['J'][fb(f, 3, sd)]) * k for f in FINGERS for sd in 'LR'}
    p.desc = anatomy.describe(V, J, tips, anatomy.HC * s + off)
    p.lids = [lids.opening(hd['V'], hd['J'][2], 1), lids.opening(hd['V'], hd['J'][3], -1)]
    p.lidc = np.mean([lids.contour(hd['V'], hd['J'][j], sg, 8) for j, sg in ((2, 1), (3, -1))], 0)
    return p


@functools.lru_cache(None)
def fit_index():
    """Model vertices that make up the fitting body (exterior skin)."""
    b = model(); T = b.skinT[b.ext[b.skinT].all(1)]
    # keep the largest connected piece
    lab = components(T, b.n); u = np.unique(T); big = np.bincount(lab[u]).argmax()
    T = T[lab[T[:, 0]] == big]
    ids, TT = submesh(T)
    inv = np.full(b.n, -1); inv[ids] = np.arange(len(ids))
    return ids, TT, inv


def fit_body(p, morph_names=None):
    b = model(); ids, T, inv = fit_index(); d = p.desc
    hsel = inv[b.hm]; ok = hsel >= 0
    morphs = {}
    for k, D in p.morphs.items():
        if morph_names is not None and k not in morph_names: continue
        F = np.zeros((len(ids), 3)); F[hsel[ok]] = D[ok]
        if np.abs(F).max() > 2e-4: morphs[k] = F
    r = p.r
    meta = dict(id=r['id'], sex=r['sex'], sexK=r['sexK'], age=r['age'], minor=bool(r.get('minor')), height=r['height'], build=r['buildName'], tier=r['tier'])
    masks = {k: v[ids] for k, v in anatomy.masks().items()}
    if r.get('minor'):
        masks['covered'] = p.cover[ids].astype(float); masks['beard'] = masks['beard'] * 0; masks['moustache'] = masks['moustache'] * 0
    body = Body(V=p.V[ids], VT=p.V[ids], N=p.N[ids], T=T, W=b.Wh[ids].copy(), bones=list(BONES), parents=list(PARENTS),
                J=dict(p.J), JT=dict(p.J), fitR=np.tile(np.eye(3), (NBONE, 1, 1)), region=anatomy.regions()[ids], regions=list(anatomy.REGIONS),
                masks=masks, measures=d['measures'], landmarks=d['landmarks'], landmarksT=d['landmarks'],
                lmbone=d['lmbone'], curves=d['curves'], curvesT=d['curves'], face68=d['face68'], sockets=d['sockets'], colliders=d['colliders'],
                meta=meta, recipe={k: v for k, v in r.items() if not k.startswith('_')}, topo=TOPO, morphs=morphs)
    return body.in_pose('A')
