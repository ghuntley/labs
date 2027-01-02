"""Where hair and beards grow on a head, and a texture of combed locks."""
import numpy as np
from lib import *


class Scalp:
    """The surface hair grows from, as a radial shell around the middle of the skull."""
    def __init__(s, h):
        s.c = h.skull + [0, -.01 * h.k, 0]; s.k = k = h.k; s.NA, s.NE = 72, 40
        az = np.linspace(-np.pi, np.pi, s.NA, endpoint=False); el = np.linspace(-1.3, np.pi / 2, s.NE)
        A, E = np.meshgrid(az, el); d = s.dir(A, E).reshape(-1, 3)
        t, hit, _ = h.bvh.cast(s.c + d * .4, -d, .4); R = np.minimum(np.where(hit >= 0, .4 - t, np.nan), .17 * k).reshape(s.NE, s.NA)
        for i in range(s.NE):
            r = R[i]; ok = ~np.isnan(r); R[i] = np.interp(np.arange(s.NA), np.where(ok)[0], r[ok], period=s.NA) if ok.any() else .08
        s.R = ndimage.gaussian_filter(ndimage.median_filter(R, (3, 7), mode='wrap'), 1, mode=('nearest', 'wrap'))
    def dir(s, az, el): return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)
    def rad(s, az, el):
        i = (np.clip(el, -1.3, np.pi / 2) + 1.3) / (np.pi / 2 + 1.3) * (s.NE - 1); j = (az + np.pi) / (2 * np.pi) * s.NA
        R = np.concatenate([s.R, s.R[:, :1]], 1); return ndimage.map_coordinates(R, [np.ravel(i), np.ravel(j) % s.NA], order=1, mode='nearest').reshape(np.shape(i))
    def out(s, p):
        q = p - s.c; r = np.linalg.norm(q, axis=-1)
        return q / r[..., None], r - s.rad(np.arctan2(q[..., 0], q[..., 2]), np.arcsin(np.clip(q[..., 1] / r, -1, 1)))


def beardline(h, p, cheek=0., neck=0., stache=1.):
    """> 0 inside a full beard."""
    k = h.k; q = (p - h.mouth) / k; ax = np.abs(q[..., 0]); y = q[..., 1]; z = q[..., 2]
    az = np.abs(np.arctan2(q[..., 0], z + .13))
    top = np.interp(az, [0, .12, .22, .32, .5, .7, .85, 1.0, 1.2], [.022, .021, .014, .012 + cheek, .02 + cheek, .032 + cheek, .05 + cheek * .5, .075, .08])
    bot = np.interp(az, [0, .5, .9, 1.2], [-.085 - neck, -.08 - neck, -.06 - neck, -.03])
    d = np.minimum(np.minimum(top - y, y - bot), (1.12 - az) * .08)
    lips = (np.hypot(ax / (h.mouthW / k + .002), (y + .001) / .0095) - 1) * .012
    d = np.minimum(d, np.where(z > -.04, lips, 1))
    if stache < 1: d = np.where((ax < .032) & (y > 0), d - (1 - stache) * .03, d)
    return d * k
def only(kind, q):
    ax, y = np.abs(q[..., 0]), q[..., 1]
    if kind == 'stache': return ss(.036, .03, ax) * ss(.0, .006, y)
    if kind == 'goatee': return ss(.04, .03, ax)
    if kind == 'chin': return ss(.035, .025, ax) * ss(-.01, -.02, y)
    return 1.


def locks(S=512, seed=0, wave=.5, freq=3., n=1.):
    """Tileable-across texture of combed locks running down the image: grey value and height."""
    rng = np.random.default_rng(seed); y, x = np.mgrid[0:S, 0:S] / S
    def field(sy, sx, sd): return noise(S, (sy * S / 512, sx * S / 512), seed + sd)
    warp = field(60, 60, 1) * 18 * wave * S / 512 + np.sin(y * freq * 6.28) * 10 * wave * S / 512
    def samp(f): return ndimage.map_coordinates(f, [y * S, (x * S + warp) % S], order=1, mode='grid-wrap')
    big, mid, fine = samp(field(50, 9, 2)), samp(field(30, 3, 3)), samp(field(18, .8, 4))
    h = big * .6 + mid * .35 + fine * .2
    return np.clip(.5 + h * .22, 0, 1).astype(np.float32), h.astype(np.float32)
