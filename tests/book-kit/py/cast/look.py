"""Appearance of one person: materials and textures."""
import functools
import numpy as np
from .geo import *
from . import anatomy, gnm, topo
from .model import model

# sRGB albedo along the tone scale
TONE = [(0.0, '#e8c4b0'), (0.15, '#dcae94'), (0.3, '#c99878'), (0.45, '#b07e5e'), (0.6, '#8f5f43'), (0.75, '#6e4630'), (0.9, '#4e3123'), (1.0, '#3d261c')]
EYES = {'brown': '#5a3a22', 'dark': '#2e1d14', 'hazel': '#7a6234', 'amber': '#9a6a28', 'green': '#5d7048', 'blue': '#5a7896', 'grey': '#7c8488'}


def lin(c): c = np.asarray(c, float); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(np.asarray(c, float), 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
def color(c): return hexc(c) if isinstance(c, str) else srgb(c)   # -> sRGB


def tone(t, under=0.0):
    xs = [a for a, _ in TONE]; cs = np.array([hexc(c) for _, c in TONE])
    c = np.array([np.interp(t, xs, cs[:, i]) for i in range(3)])
    return np.clip(c * (1 + np.array([0.0, 0.03, -0.06]) * under), 0, 1)


def hair_color(r):
    h = r['hair']; return lerp(color(h['color']), hexc('#a8a49e'), h.get('grey', 0) * 0.8)


def eye_texture(c, n=256):
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n - 0.5; a = np.hypot(x, y) / 0.5 * 2.3
    ir = 0.42
    img = np.ones((n, n, 3)) * hexc('#d8cfc6') * (1 - 0.25 * ss(0.6, 1.4, a))[..., None]
    iris = c * (0.7 + 0.5 * ss(0.15, 0.35, a))[..., None] * (1 - 0.6 * ss(0.34, ir, a))[..., None]
    img = lerp(img, iris, ss(ir + 0.02, ir - 0.02, a)[..., None])
    return lerp(img, np.array([0.02, 0.02, 0.02]), ss(0.17, 0.14, a)[..., None])


def plain(p, body, ctx):
    """Vertex colours only, for quick previews and tests."""
    r = p.r; b = model(); H = gnm.head(); M = anatomy.masks()
    sk = tone(r['skin']['tone'], r['skin'].get('undertone', 0)); hc = hair_color(r)
    C = np.tile(sk, (b.n, 1))
    C = lerp(C, C * [0.95, 0.72, 0.72], M['lips'][:, None] * 0.8)
    C = lerp(C, hc, (M['brows'] * 0.75)[:, None])
    C = lerp(C, hc, (M['scalp'] * 0.8)[:, None])
    C[b.hm[H.g('mouth_sock')]] = [0.25, 0.08, 0.08]
    C[b.hm[H.g('teeth')]] = [0.85, 0.82, 0.75]; C[b.hm[H.g('gums', 'tongue')]] = [0.6, 0.3, 0.3]
    attrs = {'color': lin(C)}
    avg = r4(lin(sk), 3)
    ec = r['eyes']['color']; ec = EYES.get(ec, ec) if isinstance(ec, str) else ec
    key = r['eyes']['color'] if isinstance(r['eyes']['color'], str) and r['eyes']['color'] in EYES else 'x'
    et = ctx.shared(f'eye_{key}', lambda: eye_texture(color(ec)))
    skin = dict(family='skin', params=dict(color=[1, 1, 1], roughness=0.55, vertexColors=True, avg=avg), attrs=attrs, morphNormals=True)
    return dict(skin=avg, hair=r4(lin(hc), 3), head=skin, body={**skin, 'morphNormals': False},
                mouth=dict(family='standard', params=dict(color=[1, 1, 1], roughness=0.4, vertexColors=True), attrs=attrs, N=vnormals(p.V, b.B.T)),
                eyes=dict(family='eye', scale=p.eye, params=dict(color=[1, 1, 1], map=et, roughness=0.15)))


# ------------------------------------------------------------------ full appearance
# working resolution, albedo, normal, mask. Tiers without their own normal and mask use shared ones.
RES = {'hero': (2048, 2048, 1024, 1024), 'support': (1024, 1024, 512, 512), 'talk': (512, 512, 0, 0), 'extra': (512, 256, 0, 0), 'crowd': (512, 128, 0, 0)}
BAKE = 11   # raise when the skin baker changes, so reused textures are remade
QUALITY = {'hero': 86, 'support': 82, 'talk': 80, 'extra': 75, 'crowd': 70}


def linc(c):
    """Recipe colour -> linear."""
    return lin(hexc(c)) if isinstance(c, str) else np.asarray(c, float)


@functools.lru_cache(None)
def head_aux():
    """Per head vertex: thinness, curvature, blood flow, inside the mouth."""
    from . import skin, lids, texfields as tf
    H = gnm.head(); Z = skin.zones(1024); uv = tf.vuv(); A = lids.adj()
    g = lambda a: sample(np.asarray(a, float), uv) * H.g('skin')
    thin = g(Z['thin'])
    V = H.V; N = vnormals(V, lids.skin_tris())
    # curvature: how fast the normal turns per metre
    S_ = smoother(A); dN = S_ @ N - N; dV = S_ @ V - V
    e = np.sqrt(np.maximum(S_ @ (V ** 2).sum(1) - 2 * (V * (S_ @ V)).sum(1) + (V ** 2).sum(1), 1e-10))
    curv = np.clip(-(dN * N).sum(1) / (e ** 2) * 2, 0, None)   # ~ 1/r^2
    curv = np.clip(np.sqrt(smooth(curv, A, 4)) / 120, 0, 1)
    blood = np.clip(g(Z['cheek']) + g(Z['nose']) * 0.9 + g(Z['ears']) * 0.8 + g(Z['fore']) * 0.3 + g(Z['chin']) * 0.4, 0, 1) * 0.75 + 0.25
    inside = H.g('mouth_sock').astype(float)
    k = g(np.clip(Z['dneck'] / 0.06, 0, 1))
    return np.c_[thin, lerp(0.1, curv, k) * H.g('skin_exterior'), blood * H.g('skin_exterior'), inside]


@functools.lru_cache(None)
def body_aux():
    from . import bodyskin, skin
    from scipy.spatial import cKDTree
    ao, thin = bodyskin.vertex_fields(); n = len(ao); b = model()
    seam = np.unique(b.skinT[b.ishead[b.skinT].any(1) & ~b.ishead[b.skinT].all(1)])
    k = ss(0.0, 0.06, cKDTree(b.B.V[seam]).query(b.B.V)[0])
    # the shader maps this channel onto 0.35..1
    ao = lerp((skin.NECK_AO - 0.35) / 0.65, ao, k)
    return np.c_[thin, lerp(0.1, 0.3, k), lerp(0.25, 0.3, k), ao]


def shared_aux():
    b = model(); aux = np.zeros((b.n, 4)); aux[b.hm] = head_aux()
    return {'head': aux, 'body': body_aux()}


def _generic(kind):
    """Normal and mask maps shared by the cheaper tiers."""
    from . import skin, recipe
    age = {'kid': 10, 'adult': 32, 'old': 68}[kind]
    r = recipe.resolve('generic', dict(seed=1, sex=0.5, age=age, ancestry='european', skin=dict(stubble=0, moles=0, freckles=0), hair=dict(scalp=0)))
    def make():
        o = skin.compose(r, None, 512); nm, k = skin.pack_normal(o['normal'], 512, o['pores']); return dict(normal=nm, normalK=k, mask=o['mask'])
    return cached(f'generic{BAKE}_{kind}', make)


def make(p, body, ctx):
    from . import recipe
    r = p.r
    if ctx.get('fast') or r.get('look') == 'plain': return plain(p, body, ctx)
    from . import skin, eyes, lashes, mouth, bodyskin, portrait, lids, texfields as tf, head
    from .assemble import fit_index
    from .skel import BI
    b = model(); H = gnm.head(); tier = r['tier']; n, nc, nn, nm = RES[tier]
    minor = recipe.is_minor(r)
    idn = None if minor else p.hd.get('identity')
    hc = linc(r['hair']['color']); hc = lerp(hc, lin(hexc('#a8a49e')), r['hair'].get('grey', 0) * 0.8)
    ids, _, _ = fit_index()
    paint = []
    for pt in body.paints:
        full = np.zeros(b.n); full[ids] = pt['mask']
        if minor and pt['layer'] == 'stubble': continue
        paint.append((pt['layer'], skin.rs(tf.hb(full[b.hm], 1024), n), None if pt.get('color') is None else linc(pt['color'])))
    groom = None; at = r.get('attire')
    # hair that attire supplies tints the scalp at runtime
    outer = isinstance(at, dict) and bool(at.get('hair')) and r['hair'].get('style', 'auto') == 'auto'
    if outer: r = {**r, 'hair': {'scalp': 0.0, **r['hair']}}
    if not outer and r['hair'].get('style', 'auto') != 'none' and not any(l == 'scalp' for l, _, _ in paint) and not any(q.slot == 'hair' for q in body.parts):
        from . import groom as G
        groom = G.plan(r)
        if groom: paint.append(('scalp', G.scalp_mask(groom, n), hc * 0.8))
    kid, old = head.age_k(r['age']); q = QUALITY[tier]
    import hashlib
    key = [BAKE, idn, r['seed'], r['sexK'], r['age'], minor, {k: v for k, v in r['skin'].items() if k != 'bruises'}, r['brows'], {k: v for k, v in r['hair'].items() if k != 'style'}, r4(hc, 3), RES[tier],
           [(l, hashlib.sha1(np.round(m[::4, ::4], 2).tobytes()).hexdigest()[:8], None if c is None else r4(c, 3)) for l, m, c in paint]]
    def bake(tex):
        o = skin.compose(r, portrait.load(idn, n) if idn else None, n, hc, paint)
        out = dict(avg=r4(o['avg'], 4), map=tex('c', srgb(skin.rs(o['albedo'], nc)), q=q))
        if nn:
            nmap, out['normalK'] = skin.pack_normal(o['normal'], nn, o['pores']); out['normalPack'] = 2
            out['normalMap'] = tex('n', nmap, q=q); out['maskMap'] = tex('m', skin.rs(o['mask'], nm), q=85)
        return out
    o = ctx.reuse(key, bake); avg = o['avg']
    params = dict(kind='head', color=[1, 1, 1], roughness=0.5, **o)
    if tier != 'crowd':
        if not nn:
            g = 'kid' if kid > 0.4 else 'old' if old > 0.5 else 'adult'
            params['normalMap'] = ctx.shared(f'skin_{g}_n2', lambda: _generic(g)['normal'], q=80); params['normalK'] = _generic(g)['normalK']; params['normalPack'] = 2
            params['maskMap'] = ctx.shared('skin_m2', lambda: skin.rs(_generic('adult')['mask'], 256), q=85)
        params['detailMap'] = ctx.shared('pores2', skin.detail_map, q=92)
        params['scalpMap'] = ctx.shared('scalp', skin.scalp_map, q=85)
        params['detail'] = round(float((1 - 0.5 * min(kid, 1)) * lerp(0.8, 1.1, r['sexK'])), 2)
        if tier in ('hero', 'support', 'talk'):
            params['wrinkleMap'] = ctx.shared('wrinkle2', skin.wrinkle_map, q=92); params['wrinkleK'] = 0.5
            params['wrinkle'] = round(float(0.5 + 0.3 * old - 0.3 * min(kid, 1)), 2)
    aux = np.zeros((b.n, 4)); aux[b.hm] = head_aux()
    from . import base
    attrs = {'aux': aux}
    if r['skin'].get('bruises'):
        mk = np.zeros(b.n); mk[b.hm] = skin.bruises(r['skin']['bruises']); attrs['mark'] = mk
    look = dict(skin=avg, hair=r4(hc, 4), head=dict(family='skin', params=params, attrs=attrs, morphNormals=True), extras=[],
                cloth=ctx.shared('cloth', base.cloth_texture, q=88))

    # body
    bp = dict(kind='body', color=avg, roughness=0.52, avg=avg)
    if tier != 'crowd':
        bp['bodyMap'] = ctx.shared('body2', lambda: bodyskin.maps(1024)[0], q=90)
        bp['bodyNormalMap'] = ctx.shared('body_n2', lambda: bodyskin.maps(1024)[1], q=90)
        bp['bodyColorMap'] = ctx.shared('body_c2', lambda: bodyskin.maps(1024)[2], q=90); bp['bodyColorK'] = round(1 / bodyskin.COLOR_GAIN, 4)
        bp['detailMap'] = params['detailMap']
        bp['relief'] = round(float((1 - 0.55 * min(kid, 1)) * (0.85 + 0.4 * min(old, 1)) * lerp(0.85, 1.1, r['sexK'])), 2)
    look['body'] = dict(family='skin', params=bp, attrs={'aux': body_aux()})

    # mouth
    look['mouth'] = dict(family='skin', params=dict(kind='mouth', color=[1, 1, 1], roughness=0.35, map=ctx.shared('mouth_braces2', lambda: mouth.texture(512, True), q=90) if (r.get('teeth') or {}).get('braces') else ctx.shared('mouth2', mouth.texture, q=90), avg=[0.3, 0.2, 0.17]),
                         N=vnormals(p.V, b.B.T))

    # eyes
    ec = r['eyes']['color']; c0, c1 = eyes.colors(ec)
    key = ec if isinstance(ec, str) and ec in eyes.COLORS else 'c' + ''.join(f'{int(v * 255):02x}' for v in srgb(c0))
    lid = np.mean(p.lids, 0)
    look['eyes'] = dict(family='eye', scale=p.eye, params=dict(color=[1, 1, 1], roughness=0.1, map=ctx.shared(f'eye_{key}', lambda: eyes.fallback(c0)),
                        eyeMap=ctx.shared('eye2', eyes.texture, q=92), iris=r4(c0, 4), iris2=r4(c1, 4), lids=r4(lid, 3), lidCurve=r4(p.lidc, 3), irisSize=eyes.IRIS, radius=round(lids.EYE_R * p.s * p.eye, 5),
                        white=round(float(1 - 0.12 * old - 0.25 * float(ss(0.45, 1, r['skin']['tone']))), 3), age=round(float(old), 2)))

    # lashes and tear line
    if tier in ('hero', 'support') and p.morphs:
        HV, HJ = p.hd['V'], p.hd['J']; M = p.raw
        to = lambda X: X * p.s + p.off
        nb = len(body.bones)
        def W(k): w = np.zeros((k, nb)); w[:, BI['head']] = 1; return w
        gl = lambda uv: np.c_[uv[:, 0], 1 - uv[:, 1]]
        sc = r['eyes'].get('lashes', lerp(1.15, 0.9, r['sexK']) * (1 - 0.2 * old))
        _, _, luv, LT, kind = lashes.build(); LV0 = lashes.place(HV, HJ, sc); LV = p.mag(LV0)
        lc = np.minimum(hc * 0.6, 0.03) + 0.004
        look['extras'].append(dict(name='lashes', V=to(LV), N=np.tile([0, 0.3, 0.95], (len(LV), 1)), uv=gl(luv), T_lods=[LT], W=W(len(LV)), family='skin',
                                   params=dict(kind='lash', color=r4(lc, 4), roughness=0.8, lashMap=ctx.shared('lash2', lashes.texture, q=90), transparent=True, doubleSide=True, depth=round(float(lerp(1.0, 0.8, r['sexK']) * (1 - 0.25 * min(old, 1))), 2)),
                                   attrs={'aux': np.c_[kind, np.zeros((len(LV), 3))]}, morphs={k: ((p.mag(LV0 + d) - LV) * p.s, None) for k, d in lashes.morphs(HV, HJ, M, sc).items()},
                                   slot='lashes', shadow=False, maxLod=1, order=2))
        if tier == 'hero':
            TV0 = eyes.tear(HV, HJ); TV = p.mag(TV0); tuv, TT = eyes.grid(3, eyes.K, 4, [False, True, True, False])
            tm = {}
            for k, D in M.items():
                if np.abs(D[np.concatenate([np.r_[u, l] for _, u, l in eyes._rings()])]).max() < 3e-4: continue
                tm[k] = ((p.mag(eyes.tear(HV + D, HJ)) - TV) * p.s, None)
            C = np.where(TV[:, :1] > 0, HJ[2], HJ[3])
            look['extras'].append(dict(name='tear', V=to(TV), N=norm(TV - C), uv=tuv, T_lods=[TT], W=W(len(TV)), family='eye',
                                       params=dict(kind='tear', color=[1, 1, 1], roughness=0.05, transparent=True, doubleSide=True), morphs=tm, slot='lashes', shadow=False, maxLod=0, order=1))
    if groom:
        from . import groom as G
        look['extras'].append(G.build(groom, p, body, ctx, hc))
    return look
