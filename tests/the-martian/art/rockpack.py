"""python3 rockpack.py <work.npz> <assets>
Packs the measured boulders: a distance field per rock for traced relief, an atlas of colour and normals,
an enclosing hull for tracing and a lighter mesh for the distance."""
import sys, os, glob, math
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import CACHE, PROPS
from pack import Pack

N, PAD, F = 256, 4, 128  # texels per rock, border, texels of the distance field
M = N + 2 * PAD


def oct_dir(u, v):
    u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); u, v = u.copy(), v.copy()
    for _ in range(2):
        m = np.abs(u) > 1; u[m] = np.sign(u[m]) * 2 - u[m]; v[m] = -v[m]
        m = np.abs(v) > 1; v[m] = np.sign(v[m]) * 2 - v[m]; u[m] = -u[m]
    y = 1 - np.abs(u) - np.abs(v); x, z = u.copy(), v.copy(); m = y < 0
    x[m] = (1 - np.abs(v[m])) * np.where(u[m] >= 0, 1, -1); z[m] = (1 - np.abs(u[m])) * np.where(v[m] >= 0, 1, -1)
    d = np.stack([x, y, z], -1); return d / np.linalg.norm(d, axis=-1, keepdims=True)


def oct_uv(d):
    d = d / np.abs(d).sum(-1, keepdims=True); x, y, z = d[..., 0], d[..., 1], d[..., 2]
    fx = (1 - np.abs(z)) * np.where(x >= 0, 1, -1); fz = (1 - np.abs(x)) * np.where(z >= 0, 1, -1)
    return np.where(y < 0, fx, x), np.where(y < 0, fz, z)


def grid(n, pad):
    t = (np.arange(n + 2 * pad) - pad + .5) / n * 2 - 1; return oct_dir(*np.meshgrid(t, t))


def look(img, d, n=N, pad=PAD):
    u, v = oct_uv(d); co = [(v * .5 + .5) * n - .5 + pad, (u * .5 + .5) * n - .5 + pad]
    if img.ndim == 2: return ndimage.map_coordinates(img, co, order=1, mode='nearest')
    return np.stack([ndimage.map_coordinates(img[..., k], co, order=1, mode='nearest') for k in range(img.shape[-1])], -1)


def ico(sub):
    t = (1 + 5 ** .5) / 2
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    V = [np.array(p, float) / np.linalg.norm(p) for p in V]
    Fc = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(sub):
        mid, G = {}, []
        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid: p = V[a] + V[b]; mid[k] = len(V); V.append(p / np.linalg.norm(p))
            return mid[k]
        for a, b, c in Fc:
            ab, bc, ca = m(a, b), m(b, c), m(c, a); G += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        Fc = G
    return np.array(V), np.array(Fc)


def normals(P, Fc):
    n = np.zeros_like(P); f = np.cross(P[Fc[:, 1]] - P[Fc[:, 0]], P[Fc[:, 2]] - P[Fc[:, 0]])
    for k in range(3): np.add.at(n, Fc[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def sample(img, uv):
    h, w = img.shape[:2]; co = [(1 - uv[..., 1] % 1) * h - .5, (uv[..., 0] % 1) * w - .5]
    return np.stack([ndimage.map_coordinates(img[..., k], co, order=1, mode='wrap') for k in range(3)], -1)


def main(src, out):
    g = np.load(src); dirs = g['dirs'].astype(float)
    A = np.zeros((2 * M, 2 * M, 3), np.float32); B = np.zeros_like(A)
    pk = Pack(parts=[], field=F, pad=2, n=N, border=PAD)
    fields = []
    for i, name in enumerate(PROPS):
        R, UV, NR, c, e = (g[f'{k}{i}'].astype(float) for k in ('R', 'UV', 'N', 'c', 'e'))
        tex = lambda k: np.asarray(Image.open(glob.glob(f'{CACHE}/ph/{name}/textures/*_{k}_1k.jpg')[0]).convert('RGB'), np.float32) / 255
        col, arm = sample(tex('diff'), UV), sample(tex('arm'), UV)
        # the buried underside has no scan worth keeping
        under = np.clip((-dirs[..., 1] - .45) / .3, 0, 1)
        top = dirs[..., 1] > 0
        L = col @ [.3, .59, .11]; d = (L / L[top].mean()) ** .9
        alb = np.array([.42, .30, .24]) * np.clip(d, .3, 2.2)[..., None]
        alb = alb * (1 - under[..., None]) + np.array([.36, .26, .21]) * under[..., None]
        # distance field, lightly smoothed; the traced relief supplies the finest grain
        Rs = ndimage.gaussian_filter(R, 1.2)
        fd = grid(F, 2); Rf = look(Rs, fd)
        fields.append(Rf)
        # normals from the field, blended with the scan's own
        P = c + dirs * Rs[..., None] * e
        Pf = c + dirs * ndimage.gaussian_filter(R, .7)[..., None] * e
        gn = np.cross(np.gradient(Pf, axis=0), np.gradient(Pf, axis=1)); gn /= np.maximum(np.linalg.norm(gn, axis=-1, keepdims=True), 1e-12)
        gn *= np.sign((gn * dirs).sum(-1, keepdims=True) + 1e-9)
        nr = NR / np.maximum(np.linalg.norm(NR, axis=-1, keepdims=True), 1e-9)
        nr = np.where(((nr * gn).sum(-1, keepdims=True) > .3) & (under[..., None] < .5), nr * .6 + gn * .4, gn)
        nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
        cav = np.clip((ndimage.gaussian_filter(R, 8) - R) * 6, 0, .6)
        ao = np.clip(arm[..., 0] * .5 + .5 - cav, .2, 1) * (1 - under * .5)
        y, x = (i // 2) * M, (i % 2) * M
        A[y:y + M, x:x + M] = alb * (.45 + .55 * ao)[..., None]
        B[y:y + M, x:x + M] = nr * .5 + .5
        # hull that encloses the whole field, and a light mesh that follows it
        for lod, sub in (('', 3), ('_lo', 2), ('_far', 1)):
            V, Fc = ico(sub)
            if lod == '':
                from scipy.spatial import cKDTree
                pts = fd.reshape(-1, 3); rr = Rf.ravel(); tree = cKDTree(V)
                _, near = tree.query(pts, 6); r = look(Rf, V, F, 2).copy()
                np.maximum.at(r, near.ravel(), np.repeat(rr, 6)); r = r * 1.06 + .02
            else: r = look(ndimage.gaussian_filter(Rf, 3 if sub == 2 else 8), V, F, 2) - .03
            Pm = c + V * r[:, None] * e; Nm = normals(Pm, Fc)
            if (Nm * V).sum() < 0: Fc = Fc[:, ::-1]; Nm = -Nm
            k = f'r{i}{lod}'; ent = pk.mesh(k, Pm, Nm, None, Fc.ravel()); ent.update(name=k, i=i, c=[round(float(q), 4) for q in c], e=[round(float(q), 4) for q in e], rmax=round(float(Rf.max()), 3))
            pk.meta['parts'].append(ent)
    fl = np.concatenate(fields, 1)  # one row of four
    pk.add('field', np.round(fl / 2 * 65535), '<u2')
    pk.save(f'{out}/m/rocks.bin')
    for a, s in ((A, ''), (B, '_n')):
        p = f'{out}/m/rocks{s}.webp'; Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p, quality=85, method=5); print(p, os.path.getsize(p) // 1024, 'KB')


if __name__ == '__main__': main(*sys.argv[1:3])
