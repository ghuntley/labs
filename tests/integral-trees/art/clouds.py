"""Ray-marches volumetric weightless clouds into a 2x2 sheet of sprites.
Red holds sunlight from above the sprite, green sunlight from behind the viewer, blue sunlight from behind the cloud,
alpha the coverage. The game turns each sprite so that its top faces the sun.
Also writes the tileable volume the sky marches its clouds through, as an 8x8 sheet of slices.
  python3 clouds.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from PIL import Image
from pack import save_img

X, Y, Z = 288, 192, 112
N = 96


def spectral3(n, beta, seed, lo=1):
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(n) * n
    F = np.sqrt(f[:, None, None] ** 2 + f[None, :, None] ** 2 + f[None, None, :] ** 2); F[0, 0, 0] = 1
    amp = F ** (-beta / 2); amp[F < lo] = 0
    o = np.real(np.fft.ifftn(np.fft.fftn(r.normal(size=(n, n, n))) * amp))
    return ((o - o.mean()) / o.std()).astype(np.float32)


def worley3(n, cells, seed):
    r = np.random.default_rng(seed)
    g = np.stack(np.meshgrid(*[np.arange(cells)] * 3, indexing='ij'), -1).reshape(-1, 3)
    pts = ((g + r.random(g.shape)) / cells) % 1
    q = (np.stack(np.meshgrid(*[np.arange(n)] * 3, indexing='ij'), -1).reshape(-1, 3) + .5) / n
    d, _ = cKDTree(pts, boxsize=1).query(q)
    return (1 - np.clip(d * cells, 0, 1)).reshape(n, n, n).astype(np.float32)


def tiled(a, shape, off):
    idx = [(np.arange(s) + o) % a.shape[0] for s, o in zip(shape, off)]
    return a[np.ix_(*idx)]


def stretched(a, shape, k):
    """Sample a tileable volume scaled by k."""
    idx = [np.arange(s) / k for s in shape]
    g = np.meshgrid(*idx, indexing='ij')
    return ndimage.map_coordinates(a, g, order=1, mode='grid-wrap')


BILLOW = worley3(N, 4, 1) * .6 + worley3(N, 8, 2) * .28 + worley3(N, 16, 3) * .12
BILLOW = (BILLOW - BILLOW.mean()) / BILLOW.std()
WISP = spectral3(N, 2.6, 4, 2)
FINE = worley3(N, 12, 5) * .6 + worley3(N, 24, 6) * .4
FINE = (FINE - FINE.mean()) / FINE.std()


def density(seed):
    r = np.random.default_rng(100 + seed)
    shape = (Y, X, Z)
    y, x, z = np.meshgrid(np.linspace(-1, 1, Y, dtype=np.float32), np.linspace(-1.5, 1.5, X, dtype=np.float32), np.linspace(-.58, .58, Z, dtype=np.float32), indexing='ij')
    sx, sy, bend = [(.95, .38, .12), (.62, .5, -.08), (1.08, .26, .22), (.85, .42, -.18)][seed % 4]
    base = np.full(shape, -3, np.float32)
    for i in range(34):
        u = r.uniform(-1, 1); env = np.sqrt(max(0, 1 - u * u)) * .8 + .2
        rad = r.uniform(.16, .3) * (.5 + .7 * env) * (sy / .36) ** .6
        c = (u * sx * .9, r.normal(0, sy * .4) * env + bend * np.sin(u * 2.6 + seed), r.normal(0, .1))
        d = 1 - np.sqrt(((x - c[0]) / 1.25) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / rad
        base = np.maximum(base, d)
    base = ndimage.gaussian_filter(np.maximum(base, -1.2), 3)
    off = r.integers(0, N, 3)
    big = stretched(np.roll(BILLOW, off, (0, 1, 2)), shape, 1.7)
    wisp = stretched(np.roll(WISP, off[::-1], (0, 1, 2)), shape, 2.2)
    fine = tiled(FINE, shape, off)
    mid = tiled(BILLOW, shape, off[::-1])
    d = base + .3 * big + .2 * wisp + .1 * mid + .035 * fine
    edge = np.minimum.reduce([1 - np.abs(x) / 1.5, 1 - np.abs(y), 1 - np.abs(z) / .58])
    d -= np.clip(1 - edge * 4, 0, 1) ** 1.5 * 2.5
    core = np.clip(d * 2.0, 0, 1) ** 1.3
    # a thin veil of vapour around the body
    veil = np.clip((d + .35) * 2, 0, 1) * np.clip(.6 + .4 * wisp, 0, 1) * .08
    return ((core + veil) * .13).astype(np.float32)


def depth_from(D, axis, rev=False):
    A = np.flip(D, axis) if rev else D
    c = np.cumsum(A, axis) - A * .5
    return np.flip(c, axis) if rev else c


def tilted(D):
    """Depth toward a light above and a little in front, so that billows on the face catch light."""
    S = np.zeros_like(D); acc = np.zeros(D.shape[1:], np.float32)
    for j in range(D.shape[0]):
        acc = acc * .97 + D[j]
        S[j] = acc
        acc = acc * .6 + .4 * np.concatenate([acc[:, 1:], acc[:, -1:]], 1)
    return S


def shade(tau):
    # ever softer extinction stands in for multiple scattering
    return .5 * np.exp(-tau) + .32 * np.exp(-tau * .25) + .18 * np.exp(-tau * .06)


def render(seed):
    D = density(seed)
    T = np.exp(-np.cumsum(D, 2) + D); w = T * (1 - np.exp(-D)); cover = w.sum(2)
    top = ndimage.gaussian_filter(.5 * depth_from(D, 0) + .6 * tilted(D), 1.5)
    front = ndimage.gaussian_filter(depth_from(D, 2) * .7 + .35 * depth_from(D, 0), 1.5)
    back = ndimage.gaussian_filter(depth_from(D, 2, True), 2)
    powder = 1 - .5 * np.exp(-D * 30)
    m = cover > .08
    _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True)
    out = []
    for L in (shade(top), shade(front) * powder, shade(back * .8)):
        v = (L * w).sum(2) / np.maximum(cover, 1e-4)
        v = v[iy, ix]
        lo, hi = np.percentile(v[cover > .5], [2, 99.5])
        out.append(np.clip((v - lo * .8) / (hi - lo * .8), 0, 1))
    img = out + [cover]
    return np.stack([np.asarray(Image.fromarray(c.astype(np.float32)).resize((768, 512), Image.BICUBIC)) for c in img], -1)


def volume():
    n = 64; n01 = lambda a: (a - a.min()) / (a.max() - a.min())
    base = n01(spectral3(n, 3.0, 31, 2)) * .55 + n01(worley3(n, 4, 32) * .65 + worley3(n, 8, 33) * .35) * .45
    detail = n01(worley3(n, 6, 34) * .6 + worley3(n, 12, 35) * .3 + n01(spectral3(n, 2, 36, 8)) * .2)
    base = n01(base); base = np.clip((base - base.mean()) / base.std() * .17 + .5, 0, 1)
    sheet = np.zeros((n * 8, n * 8, 3), np.float32)
    for z in range(n): sheet[z // 8 * n:z // 8 * n + n, z % 8 * n:z % 8 * n + n, :2] = np.dstack([base[z], detail[z]])
    save_img(sheet, 'tex/volume.webp', 92)


if __name__ == '__main__':
    volume()
    if 'volume' in sys.argv: sys.exit()
    sheet = np.zeros((1024, 1536, 4), np.float32)
    for i in range(4):
        sheet[(i // 2) * 512:(i // 2 + 1) * 512, (i % 2) * 768:(i % 2 + 1) * 768] = render(i)
        print('cloud', i, flush=True)
    save_img(sheet, 'tex/puffs.webp', 85)
