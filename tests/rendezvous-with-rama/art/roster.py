# Who wears what. Builds one figure per character from Microsoft Rocketbox avatars (MIT),
# using the fitting and recolouring code in tests/hyperion/art.
#   sh tests/rendezvous-with-rama/art/fetch_cast.sh <cache dir>
#   python3 tests/rendezvous-with-rama/art/roster.py <cache dir> [names...]
import sys, os, json, struct, zlib
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../hyperion/art'))
import cast as H
from cast import Fig, B, NB, arr, img, remap, REG, lum

OUT = os.path.normpath(os.path.join(HERE, '../../../games/rendezvous-with-rama/assets/cast'))
CACHE = sys.argv[1]
DT = np.dtype([('p', '<i2', 4), ('n', 'i1', 4), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])


def save(p, meta, arrays):
    off = 0; blobs = []
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); bb = a.tobytes(); meta[k] = [off, a.size]; pad = (-len(bb)) % 4; blobs.append(bb + b'\0' * pad); off += len(bb) + pad
    h = json.dumps(meta, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
    c = zlib.compressobj(9, zlib.DEFLATED, -15); open(p, 'wb').write(c.compress(b'RMA1' + struct.pack('<I', len(h)) + h + b''.join(blobs)) + c.flush())


def finish(f):
    """Surface classes for the blue channel: below .4 is skin (which scatters light), above .5 is the roughness of cloth, leather and hair."""
    ss = H.sstep
    L = lum(f.bimg); grain = np.clip((L - ndimage.gaussian_filter(L, 8)) * 2, -.1, .1)
    cloth = np.clip(f.brough + .05 + grain, .62, .95)
    cloth = cloth * (1 - f.feet) + (.55 + grain * .3) * f.feet
    if getattr(f, 'trim', None) is not None: cloth = cloth * (1 - f.trim) + .52 * f.trim
    body = np.where(f.skinm > .5, .25, cloth)
    # head: skin wherever the colour is near that of the cheeks, and across the face regardless
    yy, xx = np.mgrid[0:512, 0:512] / 512
    ref = np.median(f.himg[165:200, 200:312].reshape(-1, 3), 0)
    ch = f.himg / (f.himg.sum(-1, keepdims=True) + 1e-3); d = np.linalg.norm(ch - ref / ref.sum(), axis=-1)
    ratio = lum(f.himg) / (lum(ref) + 1e-3)
    oval = ((xx - .5) / .15) ** 2 + ((yy - .34) / .17) ** 2
    skin = np.maximum(ss(.09, .05, d) * ss(.35, .55, ratio) * (1 - ((yy > .6) & (xx > .32))), ss(1.1, .8, oval))
    skin = ndimage.gaussian_filter(skin.astype(np.float32), 3)
    hl = lum(f.himg); hg = np.clip((hl - ndimage.gaussian_filter(hl, 6)) * 3, -.1, .1)
    # the T-zone is a little oilier than the cheeks
    tz = np.exp(-(((xx - .5) / .05) ** 2 + ((yy - .3) / .1) ** 2))
    head = np.where(skin > .5, np.clip(.25 - .1 * tz + hg, .08, .36), .62)
    return body.astype(np.float32), head.astype(np.float32)


def write(f, name, scale=1.0, size=768):
    c = np.repeat(f.keep, 3)
    f.nrm[1024:, 512:, 2] = .6
    body, head = finish(f)
    f.put('body', f.bimg, f.bn, body); f.add(f.bP[c], f.bN[c], remap(f.bUV[c], 'body'), f.bW[c])
    f.put('head', f.himg, f.hn, head); f.add(f.hP, f.hN, remap(f.hUV, 'head'), f.hW)
    if f.hair is not None and f.hairimg is not None and len(f.hair[0]):
        h = arr(f.hairimg); m = h[..., 3] > .3
        if m.any():
            ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); h[..., :3] = h[..., :3][ind[0], ind[1]]
        f.put('hair', h, None, .6); P, N, UV, W = f.hair; f.add(P, N, remap(UV, 'hair', .01), W, .6, 0, True)
    parts = sorted(f.parts, key=lambda p: p[6])
    P, N, UV, W = [np.concatenate([p[i] for p in parts]) for i in range(4)]
    n_op = sum(len(p[0]) for p in parts if not p[6])
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1, keepdims=True) + 1e-9
    w8 = (np.round(w * 51) * 5).astype(int); w8[:, 0] += 255 - w8.sum(1); idx[w8 == 0] = 0
    rec = np.zeros(len(P), DT)
    rec['p'][:, :3] = np.round(P / 2.5 * 8191) * 4; rec['n'][:, :3] = np.round(N * 63) * 2
    uv = np.stack([UV[:, 0], 1 - UV[:, 1]], 1)
    rec['uv'] = np.round(np.clip(uv, 0, 1) * 8191) * 8; rec['j'] = idx; rec['w'] = w8
    _, first, inv = np.unique(rec.view('V24'), return_index=True, return_inverse=True)
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
    v = rec[first[order]]; I = rank[inv.ravel()].astype('<u2')
    alpha = len(I) - n_op
    save(f'{OUT}/{name}.bin', {'J': np.round(f.J, 4).ravel().tolist(), 'sc': 2.5, 'f': int(f.raw.female), 'eye': np.round(f.eye, 3).tolist(), 'n': len(v),
                               'r': [n_op, alpha], 'suit': 0, 's': scale}, {'v': v.view('u1').ravel(), 'i': I})
    col = img(f.col if alpha else f.col[..., :3])
    col.resize((size, size * 3 // 2), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=80, method=5)
    img(f.nrm).resize((512, 768), Image.BILINEAR).save(f'{OUT}/{name}_n.webp', quality=78, method=5)
    print(name, len(v), 'verts', flush=True)


F = lambda b, h=None: Fig(CACHE, b, h)
R = {}
def who(fn): R[fn.__name__] = fn; return fn


def skin_match(f):
    """Bring borrowed hands and forearms to the colour of the face."""
    m = (f.hands > .8)
    if m.any():
        k = np.clip(f.skin / (np.median(f.bimg[m], 0) + 1e-3), .4, 2.2); f.tint_skin(k)


def uniform(head, col, trim, body='Pilot_Male_02', grey=0):
    f = F(body, head); skin_match(f)
    gold = ((f.bimg[..., 0] > f.bimg[..., 2] * 1.5) & (lum(f.bimg) > .3)).astype(np.float32)
    shirt = (lum(f.bimg) > .6).astype(np.float32) * (1 - gold)
    f.paint(f.all * (1 - gold) * (1 - shirt), col, contrast=.8, flat=.3)
    f.paint(gold, '#%02x%02x%02x' % tuple(int(v * 255) for v in H.hexc(trim) * .55 + np.array([.62, .55, .4]) * .45), contrast=.6); f.paint(shirt, '#c8ccd0', contrast=.6)
    f.trim = ndimage.gaussian_filter(gold, 1)
    if grey: f.tint_head(grey=grey)
    return f


def coverall(head, col, trim, female=False):
    f = F('Military_Female_01' if female else 'Military_Male_05', head)
    f.paint(f.all, col, contrast=.5, flat=.9, keep_skin=False)
    ax = np.abs(f.x); ua, fa = f.J[B['uaL'], 0], f.J[B['faL'], 0]
    band = ((np.abs(ax - (ua + fa) / 2) < .03) & (f.arms > .5)) | ((np.abs(f.y - .42) < .025) & (f.legs > .5)) | ((f.y > f.J[B['uaL'], 1] - .02) & (ax > .09) & (ax < ua + .04))
    f.paint(band.astype(np.float32), trim, contrast=.5, flat=.9, keep_skin=False)
    f.paint(f.hands, '#3a3c40', contrast=.6, flat=.6, keep_skin=False); f.boots('#2a2a2c'); f.brough = .7
    return f


def dress(body, top=None, legs=None, head=None, grey=0, k=.85, flat=.5, hair=None):
    f = F(body, head)
    if head: skin_match(f)
    if top: f.paint(f.top, top, k=k, contrast=.8, flat=flat)
    if legs: f.paint(f.legs, legs, k=k, contrast=.8, flat=flat)
    if grey or hair: f.tint_head(grey=grey, hair=hair)
    return f


CREW = {  # head, uniform, accent
    'norton': ('Business_Male_02', '#26344e', '#d8641e'), 'mercer': ('Male_Adult_05', '#34403a', '#3f8f4f'), 'calvert': ('Male_Adult_08', '#2f4460', '#2f7fd0'),
    'myron': ('Male_Adult_13', '#4a4034', '#c9a020'), 'rodrigo': ('Male_Adult_20', '#33363e', '#8a8f98'), 'rousseau': ('Male_Adult_16', '#3e3a50', '#9050b0'),
    'mcandrews': ('Medical_Male_01', '#3c4650', '#7a8a9a'), 'kirchoff': ('Male_Adult_06', '#2a3550', '#4060c0'), 'crew': ('Business_Male_06', '#40464e', '#808890'),
}
def crewman(n, f):
    if n == 'norton': f.tint_head(grey=.4)
    if n == 'myron': f.widen(1.12, 1.2)
    if n == 'mercer': f.widen(1.1, 1.12)
    return f
for n, (h, c, t) in CREW.items():
    R[n] = (lambda n=n, h=h, c=c, t=t: crewman(n, uniform(h, c, t)))
    R[n + '_f'] = (lambda n=n, h=h, t=t: crewman(n, coverall(h, '#b9b5ab', t)))


@who
def ernst():
    f = F('Medical_Female_02'); f.gear('stetoskop'); return f
@who
def ernst_f(): return coverall('Medical_Female_02', '#c4c0b6', '#c03030', True)
@who
def barnes(): return dress('Female_Adult_04', '#2a6a6a', '#3a3e44')
@who
def barnes_f(): return coverall('Female_Adult_04', '#b9b5ab', '#20a0a0', True)
@who
def jimmy(): return dress('Male_Adult_10', '#8a2a2a', '#4a4a50', k=.6)
@who
def jimmy_f(): return coverall('Male_Adult_10', '#b9b5ab', '#e04040')

@who
def bose(): return dress('Business_Male_05', '#4a4038', '#3a332c', grey=.9, k=.7, flat=.2)
@who
def davidson(): return dress('Male_Adult_03')
@who
def price():
    return dress('Business_Female_02', grey=.85)
@who
def perera(): return dress('Business_Male_01', '#5a5044', '#4a4238', head='Male_Adult_17', grey=.3, k=.8, flat=.2)
@who
def solomons(): return dress('Male_Adult_02', '#6a7a5a', '#4a4a48')
@who
def taylor(): return dress('Male_Adult_07', '#6a2a30', '#2a2a30', k=.7)
@who
def sands(): return dress('Business_Male_03', '#55504a', '#4a463f', head='Male_Adult_14', grey=.9, k=.8, flat=.2)
@who
def mackay(): return dress('Business_Male_07', '#c8c0b0', '#4a4438', k=.6)
@who
def hermian():
    f = dress('Business_Male_04', '#1c1c1e', '#18181a', k=.9, flat=.4); f.tint_head((.95, .78, .66), sat=.9); f.tint_skin((.95, .78, .66)); return f
@who
def delegate1(): return dress('Business_Female_01')
@who
def delegate2(): return dress('Female_Adult_06', '#7a5a2a', '#6a4a24', k=.5)
@who
def delegate3(): return dress('Business_Male_03', '#2a4a5a', '#243a46', head='Male_Adult_12', k=.8, flat=.2)


def build(n): write(R[n](), n)


if __name__ == '__main__':
    with Pool(3) as p: p.map(build, sys.argv[2:] or list(R))
