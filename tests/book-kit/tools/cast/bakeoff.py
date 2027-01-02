"""Exports heads from each candidate source into one static format for harness/cast-bakeoff.js.

    python tools/cast/bakeoff.py [out=/tmp/kit/lib/bakeoff] [which ...]
"""
import os, sys, json, struct, zlib, glob
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HERE, '../../../..'))
sys.path.insert(0, os.path.join(HERE, '../../py'))
import numpy as np, cv2
import kitpack
from cast.geo import *
from cast import gnm, lids, mh, faces, head, shape, vitruvian as vit
from cast.look import srgb, lin, eye_texture, EYES
from cast.export import eye_mesh

OUT = os.environ.get('BAKE_OUT', '/tmp/kit/lib/bakeoff')
os.makedirs(OUT, exist_ok=True)


class Head:
    def __init__(self, name, eye, label=''):
        self.name, self.eye = name, np.array([0, eye[1], eye[2]]); self.pk = kitpack.Pack(name=name, label=label, parts=[])

    def tex(self, key, img):
        f = f'{self.name}_{key}.webp'; save_img(img, f'{OUT}/{f}', 92); return f

    def add(self, V, T, uv=None, N=None, map=None, nrm=None, rough=None, color=(0.6, 0.45, 0.38), r=0.5, alpha=False, col=None, kind='skin'):
        """uv with v up. Textures are arrays (sRGB for map, OpenGL normal for nrm)."""
        N = vnormals(V, T) if N is None else N
        u, t = submesh(T); i = len(self.pk.meta['parts'])
        self.pk.add(f'{i}p', V[u] - self.eye, 'f4'); self.pk.add(f'{i}n', N[u], 'f4'); self.pk.add(f'{i}i', t.ravel(), 'u4')
        e = dict(color=list(map_c(color)), r=r, alpha=alpha, kind=kind)
        if uv is not None: self.pk.add(f'{i}u', np.c_[uv[u, 0], 1 - uv[u, 1]], 'f4')
        if col is not None: self.pk.add(f'{i}c', col[u], 'f4')
        for k, im in (('map', map), ('nrm', nrm), ('rough', rough)):
            if im is None: continue
            if k == 'rough' and not isinstance(im, str) and im.ndim == 2: im = np.stack([im] * 3, -1)
            e[k] = im if isinstance(im, str) else self.tex(f'{i}{k}', im)
        self.pk.meta['parts'].append(e); return e

    def addc(self, V, T, TUV, N=None, **kw):
        """Per-corner UVs."""
        N = vnormals(V, T) if N is None else N
        src, uv, t = split_uv(T, TUV)
        if 'col' in kw: kw['col'] = kw['col'][src]
        return self.add(V[src], t, uv, N[src], **kw)

    def save(self): self.pk.save(f'{OUT}/{self.name}.bin'); print('wrote', self.name)


def map_c(c): return [float(x) for x in c]


def shared(key, fn):
    f = f's_{key}.webp'
    if not os.path.exists(f'{OUT}/{f}'): save_img(fn(), f'{OUT}/{f}', 92)
    return f


# ------------------------------------------------------------------ Rocketbox as shipped in games
def nmr(path):
    b = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; body = b[8 + n:]
    return json.loads(b[8:8 + n]), lambda r, t: np.frombuffer(body, dtype=t, count=r[1], offset=r[0])


def und(a, k): return (np.cumsum(a.reshape(k, -1).astype(np.int64), 1) & 0xffff).T


def unpack_n(img):
    xy = img[..., :2] * 2 - 1; z = np.sqrt(np.maximum(1 - (xy ** 2).sum(-1), 0.05))
    return np.dstack([xy * 0.5 + 0.5, z * 0.5 + 0.5]), img[..., 2]


def crop(V, T, eye, r=0.32): return T[(V[T][:, :, 1] > eye[1] - r).all(1) & (np.abs(V[T][:, :, 0]) < 0.3).all(1)]


def neuromancer(who, expr=None, tag=''):
    d = f'{REPO}/games/neuromancer/assets/cast/{who}'; m, A = nmr(d + '.bin'); n = m['n']
    V = und(A(m['p'], '<i2'), 3).astype(np.uint16).view(np.int16) / 32767 * 2.5
    N = A(m['nr'], 'i1').reshape(3, n).T / 127; uv = und(A(m['t'], '<i2'), 2) / 65535; uv[:, 1] = 1 - uv[:, 1]
    I = und(A(m['i'], '<i2'), 1).ravel()
    if expr:
        at = und(A(m['si'], '<i2'), 1).ravel(); S = A(m['sd'], 'i1').reshape(len(m['sh']), 3, -1) / 127 * m['sc']
        for k, w in expr.items(): V[at] += S[m['sh'].index(k)].T * w
    h = Head(f'nm_{who}{tag}', m['eye'], 'Rocketbox, upgraded (Neuromancer)')
    img = load_img(d + '.webp', 'RGBA'); nr, ro = unpack_n(load_img(d + '_n.webp'))
    tm, tn, tr = h.tex('m', img), h.tex('n', nr), h.tex('r', np.dstack([ro] * 3))
    for g in m['G']:
        if g['g'] or g['c'] == 2: continue
        o, c = g['l'][0]; T = crop(V, I[o:o + c].reshape(-1, 3), m['eye'])
        if len(T): h.add(V, T, uv, N, map=tm, nrm=tn, rough=tr, alpha=g['c'] == 1, kind='hair' if g['c'] else 'skin')
    h.save()


def recursion(who):
    d = f'{REPO}/games/recursion/assets/cast/{who}'; m, A = nmr(d + '.bin'); n = m['n']
    V = und(A(m['p'], '<i2'), 3).astype(np.uint16).view(np.int16) / 32767 * 2.0
    N = A(m['nr'], 'i1').reshape(3, n).T / 127; uv = und(A(m['t'], '<u2'), 2) / 65535; uv[:, 1] = 1 - uv[:, 1]
    I = und(A(m['i'], '<u2'), 1).ravel().reshape(-1, 3)
    h = Head(f'rc_{who}', m['eye'], 'Rocketbox (Recursion)')
    img = load_img(d + '.webp', 'RGBA'); nr, ro = unpack_n(load_img(d + '_n.webp'))
    h.add(V, crop(V, I, m['eye']), uv, N, map=img, nrm=nr, rough=ro, alpha=True); h.save()


# ------------------------------------------------------------------ MakeHuman
def makehuman(name, male, race, skin, age=0.0, expr=None, brow='eyebrow001'):
    M = mh.base(); spec = mh.macro(male, age=age, race=race)
    v = M.shape(spec)
    for k, w in (expr or {}).items():
        i, d = mh.target(k); v[i] += d * w
    V = v * 0.1; eye = M.joint(V, 'l-eye')
    h = Head(name, eye, 'MPFB2 / MakeHuman')
    from glob import glob as G
    dd = (G(f'{mh.SYS}/skins/{skin}') + G(f'{SRC}/skins0*/skins/{skin}'))[0]
    tex = [l.split(None, 1)[1].strip() for l in open(G(dd + '/*.mhmat')[0]) if l.startswith('diffuseTexture')][0]
    k = (V[M.T][:, :, 1] > eye[1] - 0.32).all(1) & (np.abs(V[M.T][:, :, 0]) < 0.3).all(1)
    h.addc(V, M.T[k], M.TUV[k], map=load_img(f'{dd}/{tex}'))
    for pn, kind in (('high-poly', 'eye'), ('teeth_base', 'mouth'), ('tongue01', 'mouth'), (brow, 'hair'), ('eyelashes01', 'hair')):
        p = mh.proxy(pn); P = mh.fit(p, v) * 0.1
        t = p['tex'].get('diffuse') or (G(f'{mh.SYS}/eyes/materials/brown_eye.png') or [None])[0]
        im = load_img(t, 'RGBA', 1024)
        h.addc(P, p['T'], p['TUV'], map=im, alpha=kind in ('hair', 'eye'), r=0.15 if kind == 'eye' else 0.6, kind=kind)
    h.save()


# ------------------------------------------------------------------ GNM
def gnm_head(h, V, J, tex, nrm=None, rough=None, eye='brown', N=None, mouth=None):
    H = gnm.head(); k = H.faces(H.g('skin'))
    h.addc(V, H.T[k], gnm.head_uv(), N=N, map=tex, nrm=nrm, rough=rough, **({} if tex is not None else dict(color=(0.5, 0.42, 0.38))))
    kt = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kg = H.faces(H.g('tongue'))
    T = np.concatenate([H.T[kt], H.T[kg]]); uv = np.concatenate([H.TUV[kt] * [1, 0.75] + [0, 0.25], H.TUV[kg] * [0.5, 0.25]])
    h.addc(V, T, uv, map=mouth or shared('mouth', lambda: load_img(f'{REPO}/games/the-matrix/assets/cast/skin/mouth.webp')), r=0.4, kind='mouth')
    ev, euv, et = eye_mesh(32, 16); et_ = shared('eye_' + eye, lambda: eye_texture(hexc(EYES[eye]), 512))
    for j in (2, 3): h.add(ev * lids.EYE_R + J[j], et, euv, norm(ev), map=et_, r=0.1, kind='eye')


def gnm_old(name, skin, **kw):
    """GNM with the skins of the earlier pipeline, brows painted in."""
    from cast import texfields as tf
    hd = head.make_head(**kw); d = f'{REPO}/games/the-matrix/assets/cast/skin/'
    col = load_img(d + skin + '.webp').astype(float)
    b = tf.front_to_uv(tf.brow_strip(thick=1.1 if kw.get('male', 1) > 0.5 else 0.9), 1024, tf.BROW_BOX)
    col = lerp(col, np.array([0.16, 0.11, 0.08]), np.clip(b, 0, 1)[..., None] * 0.85)
    h1 = load_img(d + 'h1.webp')[:1024]; h0 = load_img(d + 'h0.webp')[:1024]
    nr, _ = unpack_n(h1)
    h = Head(name, hd['J'][2], 'GNM + earlier skins'); gnm_head(h, hd['V'], hd['J'], col, nr, h0[..., 1], N=hd['N']); h.save()


def gnm_clay(name, V=None, J=None, label='GNM'):
    H = gnm.head(); V = H.V if V is None else V; J = H.J if J is None else J
    h = Head(name, J[2], label); gnm_head(h, V, J, None); h.save()


# ------------------------------------------------------------------ Vitruvian
def vit_maps(dark=0.0, age=0.0, n=2048):
    c = lerp(vit.tex('Light_Skin_Color.1001', n), vit.tex('Dark_Skin_Color.1001', n) * 1.6, dark)
    hgt = vit.tex('Skin_Height.1001', n) + age * (vit.tex('Skin_Age_Height.1001', n) - 0.5)
    hgt = hgt - cv2.GaussianBlur(hgt, (0, 0), 24)
    return srgb(c), height_to_normal(hgt, 40 * n / 2048), np.clip(0.3 + 0.5 * vit.tex('Skin_Roughness.1001', n), 0, 1)


def vitruvian(name, dark=0.0, age=0.0, **kw):
    V = vit.shape(**kw); e = vit.eyes(V)[0]; h = Head(name, e, 'CharMorph Vitruvian')
    c, nr, ro = vit_maps(dark, age)
    m = vit.mesh(); skinT = m['T'][m['tile'] <= 1004]; N = vnormals(V, skinT)
    T, U = vit.part(1001); h.addc(V, T, U, N=N, map=c, nrm=nr, rough=ro)
    T, U = vit.part(1008); h.addc(V, T, U, map=shared('vmouth', lambda: srgb(vit.tex('Mouth_Color.1008', 1024))), r=0.3, kind='mouth')
    T, U = vit.part(1005); E = vit.eyes(V); C = V[T].mean(1); q = C - np.where(C[:, :1] > 0, E[0], E[1]); k = ~((np.hypot(q[:, 0], q[:, 1]) < 0.0068) & (q[:, 2] > 0)); T, U = T[k], U[k]
    h.addc(V, T, U, map=shared('vsclera', lambda: srgb(vit.tex('Sclera_Color.1005', 512) * 1.2)), r=0.1, kind='eye')
    T, U = vit.part(1007); h.addc(V, T, U, map=shared('viris', lambda: srgb(vit.tex('Iris_Color.1007', 512) * 1.5)), r=0.3, kind='eye')
    T, U = vit.part(1006); h.addc(V, T, U, color=(0.01, 0.01, 0.01), r=0.3, kind='eye')
    h.save()


# ------------------------------------------------------------------ ICT
def ict(name, mix=None):
    v, vt, f, g = mh.read_obj(f'{SRC}/ict/generic_neutral_mesh.obj'); T, TU, _ = mh.triangulate(f)
    V = v.copy()
    for k, w in (mix or {}).items(): V += (mh.read_obj(f'{SRC}/ict/{k}.obj')[0] - v) * w
    V = V * 0.01; eye = V[21451:23021].mean(0)
    h = Head(name, eye, 'ICT-FaceKit')
    sel = lambda a, b: T[((T >= a) & (T <= b)).all(1)]
    h.add(V, sel(0, 14061)); h.add(V, sel(14062, 17038), color=(0.4, 0.12, 0.1), kind='mouth'); h.add(V, sel(17039, 21450), color=(0.7, 0.65, 0.55), kind='mouth')
    h.add(V, sel(21451, 24590), color=(0.7, 0.68, 0.65), r=0.1, kind='eye'); h.save()


if __name__ == '__main__':
    which = sys.argv[1:] or ['rb', 'mh', 'gnm', 'vit', 'ict']
    if 'rb' in which:
        neuromancer('armitage'); neuromancer('linda'); neuromancer('maelcum'); neuromancer('armitage', {'smile': 1}, '_smile')
        recursion('barry'); recursion('helena') if os.path.exists(f'{REPO}/games/recursion/assets/cast/helena.bin') else None
    if 'mh' in which:
        makehuman('mh_m', 1, (1, 0, 0), 'young_caucasian_male'); makehuman('mh_f', 0, (0, 1, 0), 'young_asian_female', brow='eyebrow010')
        makehuman('mh_d', 1, (0, 0, 1), 'mindfront_skin_male_african_middleage', age=0.4)
        makehuman('mh_m_smile', 1, (1, 0, 0), 'young_caucasian_male', expr={'mouthSmileLeft': 1, 'mouthSmileRight': 1})
    if 'gnm' in which:
        gnm_old('gnm_m', 'm_fair', male=1, seed=31); gnm_old('gnm_f', 'f_olive', male=0, anc={'east_asian': 1}, seed=280); gnm_old('gnm_d', 'm_dark2', male=1, anc={'african': 1}, seed=222, age=50)
    if 'vit' in which:
        vitruvian('vit_m', Gender_Male=1, Race_White=1); vitruvian('vit_f', 0.1, Gender_Female=1, Race_EastAsian=1); vitruvian('vit_d', 0.9, 0.3, Gender_Male=1, Race_African=1)
        vitruvian('vit_m_smile', Gender_Male=1, Race_White=1, Happy=1)
    if 'ict' in which:
        ict('ict_a'); ict('ict_b', {'identity000': 1.5, 'identity001': -1.0, 'identity002': 1.0}); ict('ict_a_smile', {'mouthSmile_L': 1, 'mouthSmile_R': 1})
