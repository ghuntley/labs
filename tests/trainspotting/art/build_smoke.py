"""Bakes billows of smoke for js/gfx/fx.js. Each is a small volume of turbulent density, marched through by light.
python build_smoke.py OUT
smoke.webp is 4 x 4 cells. Rows are four billows, columns four stages as each thins and curls apart.
R: light reaching the eye from above (+v). G: light from the viewer's side. B: cover."""
import sys
import numpy as np
from scipy import ndimage
from PIL import Image
from multiprocessing import Pool

N = 128
OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/trainspotting/assets'


def fbm(rng, f0=3, octaves=5, gain=.55):
    out = np.zeros((N, N, N), np.float32); a = 1.
    for o in range(octaves):
        f = f0 * 2 ** o
        if f > N: break
        g = rng.standard_normal((f + 3, f + 3, f + 3)).astype(np.float32)
        z = ndimage.zoom(g, N / (f + 3), order=3)[:N, :N, :N]
        out += a * z / z.std(); a *= gain
    return out / out.std()


ax = np.linspace(-1, 1, N, dtype=np.float32)
Y, X, Z = np.meshgrid(ax[::-1], ax, ax, indexing='ij')  # row 0 is the top


def march(d, sigma):
    """d[y, x, z], viewer at z = 0."""
    step = 2. / N
    tau = d * sigma * step
    T = np.exp(-np.cumsum(tau, 2) + tau)  # transmittance to each voxel from the eye
    w = T * (1 - np.exp(-tau))
    def through(axis, rev=False):
        t = np.flip(tau, axis) if rev else tau
        c = np.cumsum(t, axis) - t * .5
        c = np.flip(c, axis) if rev else c
        return .7 * np.exp(-c) + .2 * np.exp(-c * .35) + .1 * np.exp(-c * .12)  # a few octaves of multiple scattering
    cover = w.sum(2)
    up = (w * through(0)).sum(2) / np.maximum(cover, 1e-4)
    front = (w * through(2)).sum(2) / np.maximum(cover, 1e-4)
    # fill empty texels so that filtering does not darken edges
    m = cover > .01
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    up, front = up[tuple(idx)], front[tuple(idx)]
    return np.stack([up, front, cover], -1)


def billow(seed):
    rng = np.random.default_rng(100 + seed)
    base = np.full((N, N, N), -9., np.float32)
    for i in range(40):  # a heap of lobes, smaller ones toward the outside
        c = rng.standard_normal(3); c /= np.linalg.norm(c)
        o = rng.uniform(0, .5) if i else 0; c = c * o; r = .38 - o * .42 + rng.uniform(-.04, .05)
        dist = np.sqrt((X - c[0]) ** 2 + (Y - c[1]) ** 2 + (Z - c[2]) ** 2)
        base = np.maximum(base, (r - dist) * 3)
    warp = [fbm(rng, 3, 4, .5) for _ in range(3)]
    fine = fbm(rng, 4, 5, .6)
    puff = np.zeros_like(fine); a = 1.
    for o in range(4):  # rounded billows with creases between them
        puff += a * np.abs(fbm(rng, 4 * 2 ** o, 1)); a *= .55
    puff = (puff - puff.mean()) / puff.std()
    idx = np.indices((N, N, N), dtype=np.float32)
    rr = np.sqrt(X ** 2 + Y ** 2)
    edge = np.clip((.95 - rr) / .3, 0, 1)
    cells = []
    for k in range(4):
        t = k / 3
        amp = N * (.035 + .06 * t)
        co = [idx[j] + warp[j] * amp for j in range(3)]
        f = ndimage.map_coordinates(base, co, order=1, mode='nearest')
        p = ndimage.map_coordinates(puff, co, order=1, mode='wrap')
        n = ndimage.map_coordinates(fine, [c + t * 6 for c in co], order=1, mode='wrap')
        f = f + p * (.22 + .1 * t) + n * (.2 + .3 * t) - .3 * t + .05
        d = np.clip(f * (1.1 - .5 * t) + .2, 0, 1) ** 1.6 * edge
        d *= .45 + .55 * np.clip(n * .5 + .5, 0, 1)
        cells.append(march(d, 6 - 3 * t))
    return np.concatenate(cells, 1)


if __name__ == '__main__':
    with Pool(4) as p: rows = p.map(billow, range(4))
    a = np.concatenate(rows, 0)
    a[..., :2] = np.clip(a[..., :2] * 1.15, 0, 1)
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)
    im.save(f'{OUT}/tex/smoke.webp', 'WEBP', quality=88, method=5)
    if len(sys.argv) > 2:
        prev = (a[..., 2] * (.2 + .9 * a[..., 0]) + .1 * (1 - a[..., 2]))
        Image.fromarray((np.clip(prev, 0, 1) * 255).astype(np.uint8)).save(sys.argv[2])
