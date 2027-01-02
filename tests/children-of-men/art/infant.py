"""The newborn's head: a child's head reshaped to an infant's proportions, eyes shut, cheeks full and flushed.
Built by build_cast.py into cast/infant.bin. It lies as the swaddle does: crown toward +Z, face toward +Y."""
import numpy as np
from scipy import ndimage


def build(B, out):
    d = B.load('Male_Child_01'); K = np.load(f'{B.SRC}/npz/keys_Male_Child_01.npz')
    i = [j for j, m in enumerate(d['mats']) if m.endswith('_head')][0]
    t = d['t'][d['m'] == i]; u, inv = np.unique(t, return_inverse=True)
    p = B.sub(d, lambda m: m.endswith('_head'), 512, 'head', 256, morph=True)
    eye = d['P']['LEye']; o = np.array([0, eye[1], eye[2]])
    v = d['v'][u] + d['k_blink'][u] * 1.0 + K['aa'][u] * .1 - o
    x, y, z = v.T.copy(); ax = np.abs(x); front = np.clip((z + .06) / .05, 0, 1)
    g = lambda cx, cy, sx, sy: np.exp(-((ax - cx) / sx) ** 2 - ((y - cy) / sy) ** 2) * front
    # shorter lower face, a smaller nose, full cheeks and a broader skull
    y2 = np.where(y < 0, y * .72, y * 1.18)
    nose = g(0, -.022, .016, .022); z2 = z - .013 * nose
    cheek = g(.036, -.04, .024, .022)
    x2 = x * (1.12 + .1 * np.clip(y / .08, 0, 1)) + np.sign(x) * .01 * cheek
    z2 = z2 + .01 * cheek - .006 * g(0, -.085, .03, .02) - .004 * g(.025, 0, .02, .012)
    # draw the neck in under the chin
    neck = np.clip((-y - .09) / .04, 0, 1)
    x2 *= 1 - .3 * neck; z2 = z2 * (1 - .3 * neck) - .01 * neck
    q = np.stack([x2, y2, z2], 1)
    keep = (y > -.125)[inv.reshape(-1, 3)].all(1) & ~(p.mouth[inv.reshape(-1, 3)] > .5).all(1)

    S = 512; R, hit = B.raster(p, np.c_[d['v'][u] - o, g(.036, -.04, .024, .022), nose], 256)
    R = np.stack([B.up(R[..., k], S) for k in range(5)], -1); X, Y, Z, ch, ns = [R[..., k] for k in range(5)]
    a = p.col
    face = (np.abs(np.abs(X) - .035) < .01) & (np.abs(Y + .03) < .01) & (Z > -.01)
    skin = np.median(a[face], 0)
    # soften the brows and even out the skin
    soft = ndimage.gaussian_filter(a, (5, 5, 0)); brow = np.exp(-((np.abs(X) - .027) / .022) ** 2 - ((Y - .016) / .01) ** 2) * (Z > -.02)
    a = a * (1 - .9 * brow[..., None]) + (skin * .97) * .9 * brow[..., None]
    # the child's own hair gives way to scalp
    L = B.lum(p.col); away = ((Y > .025) | (Z < -.06) | ((np.abs(X) > .05) & (Y > -.01)))
    own = ndimage.gaussian_filter(((L < B.lum(skin) * .6) & away).astype(np.float32), 3)
    scalp = np.clip(own * 1.6, 0, 1)[..., None]
    a = (a * .5 + soft * .5) * (1 - scalp) + skin * .95 * scalp
    rng = np.random.default_rng(3)
    def nz(s): n = ndimage.gaussian_filter(rng.random((S, S)).astype(np.float32), s); return (n - n.mean()) / n.std()
    flush = np.clip(.35 + .5 * ch + .4 * ns + .12 * nz(10), 0, 1)[..., None]
    a = a * (np.array([1.02, .97, .96]) * (1 - flush) + np.array([1.04, .86, .85]) * flush)
    lid = np.exp(-((np.abs(X) - .025) / .014) ** 2 - ((Y + .004) / .006) ** 2) * (Z > -.01)
    a = a * (1 - .1 * lid[..., None])
    # a newborn's thin dark hair
    strand = ndimage.gaussian_filter(rng.random((S, S)).astype(np.float32), (6, .8)); strand = (strand - strand.mean()) / strand.std()
    hair = np.clip((ndimage.gaussian_filter(own, 6) - .45) / .5, 0, 1) * np.clip(.6 + .1 * strand + .1 * nz(8), 0, .85)
    a = a * (1 - hair[..., None]) + np.array([.24, .16, .11]) * hair[..., None]
    p.col = a; p.nor = p.nor * .4 + np.array([.5, .5, 1.]) * .6
    B.finish(p, np.full((256, 256), .5) + .1 * B.up(hair.astype(np.float32), 256), np.ones((256, 256)))
    p.skin = np.ones(len(u))

    c = np.array([0, .0, -.06]); s = .6
    q = (q - c) * s
    M = np.array([[1, 0, 0], [0, 0, 1], [0, 1, 0.]])  # x, y->z, z->y
    p.v = q @ M.T + [0, .04, .172]
    t2 = inv.reshape(-1, 3)[keep][:, ::-1]
    uu, inv2 = np.unique(t2, return_inverse=True)
    p.v, p.uv, p.skin, p.t = p.v[uu], p.uv[uu], p.skin[uu], inv2.reshape(-1, 3)
    _, w = np.unique(np.round(p.v * 20000), axis=0, return_inverse=True); w = w.ravel()
    fn = np.cross(p.v[p.t[:, 1]] - p.v[p.t[:, 0]], p.v[p.t[:, 2]] - p.v[p.t[:, 0]]); n = np.zeros((w.max() + 1, 3))
    for k in range(3): np.add.at(n, w[p.t[:, k]], fn)
    p.n = B.norm(n[w]); p.W = B.rigid(p.v, 'hips'); p.k = {}
    pk = B.Pack(id='infant'); pk.meta['parts'] = [B.emit(pk, 'p0', p, 85)]; pk.save(f'{out}/cast/infant.bin')
