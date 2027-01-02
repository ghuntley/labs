"""Strand cards for hair, brows, lashes, fur and frayed cloth, and the shared texture they sample.
Each tile is a vertical strip: u across, v from root (0) to tip (1)."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sdf import *
from geo import *

# name: (x0, x1) in the 1024x512 sheet
TILES = {'dense': (0, 256), 'lock': (256, 448), 'wisp': (448, 576), 'lash': (576, 704), 'brow': (704, 832), 'fur': (832, 928), 'fray': (928, 1024)}
W, H = 1024, 512


def build(out):
    from PIL import Image, ImageDraw, ImageFilter
    from scipy import ndimage
    SS = 3; rng = np.random.default_rng(11)
    A_ = Image.new('L', (W * SS, H * SS), 0); L_ = Image.new('L', (W * SS, H * SS), 128); I_ = Image.new('L', (W * SS, H * SS), 128)
    da, dl, di = ImageDraw.Draw(A_), ImageDraw.Draw(L_), ImageDraw.Draw(I_)

    def strand(x0, x1, pts, w0, w1, lum, ident, alpha=255):
        n = len(pts)
        for i in range(n - 1):
            t = i / (n - 1); w = max(1, int(round((w0 + (w1 - w0) * t) * SS)))
            seg = [(float(np.clip(p[0], x0 + 3, x1 - 3) * SS), float(p[1] * SS)) for p in pts[i:i + 2]]
            a = int(alpha * (1 - 0.6 * sstep(0.7, 1, t)))
            da.line(seg, fill=a, width=w); dl.line(seg, fill=int(np.clip(lum * (0.75 + 0.35 * t), 0, 1) * 255), width=w); di.line(seg, fill=int(ident * 255), width=w)

    def path(x, y0, y1, drift, wave, ph, n=14, pull=None):
        t = np.linspace(0, 1, n); xs = x + drift * t + wave * np.sin(t * 5 + ph) * t
        if pull is not None: xs = xs + (pull[0] - xs) * pull[1] * t ** 1.2
        return np.stack([xs, y0 + (y1 - y0) * t], 1)

    # dense sheet: full coverage at the root, ragged ends
    x0, x1 = TILES['dense']
    clumps = rng.uniform(x0 + 10, x1 - 10, 14)
    for _ in range(900):
        x = rng.uniform(x0 + 4, x1 - 4); c = clumps[np.abs(clumps - x).argmin()]
        strand(x0, x1, path(x, 0, H * rng.uniform(0.7, 0.99), rng.normal(0, 4), rng.uniform(0, 3), rng.uniform(0, 6), pull=(c, 0.5)), 2.2, 0.8, rng.uniform(0.3, 0.8), rng.random())
    # single tapered lock
    x0, x1 = TILES['lock']; cx = (x0 + x1) / 2
    for _ in range(420):
        x = cx + np.clip(rng.normal(0, 34), -85, 85); c = cx + rng.choice([-30, 0, 25]) + rng.normal(0, 5)
        strand(x0, x1, path(x, rng.uniform(0, 30), H * rng.uniform(0.6, 0.99), rng.normal(0, 5), rng.uniform(1, 5), rng.uniform(0, 6), pull=(c, 0.8)), 2.0, 0.7, rng.uniform(0.3, 0.85), rng.random())
    # sparse flyaways
    x0, x1 = TILES['wisp']; cx = (x0 + x1) / 2
    for _ in range(40):
        x = cx + rng.normal(0, 18)
        strand(x0, x1, path(x, rng.uniform(0, 60), H * rng.uniform(0.5, 0.98), rng.normal(0, 14), rng.uniform(3, 10), rng.uniform(0, 6)), 1.8, 0.8, rng.uniform(0.4, 0.9), rng.random())
    # lashes: clumps of curved hairs from a solid root line
    x0, x1 = TILES['lash']
    da.rectangle([(x0 + 3) * SS, 0, (x1 - 3) * SS, 40 * SS], fill=255); dl.rectangle([(x0 + 3) * SS, 0, (x1 - 3) * SS, 40 * SS], fill=60)
    for c in np.linspace(x0 + 10, x1 - 10, 9):
        L = H * rng.uniform(0.8, 0.98)
        for _ in range(6):
            x = c + rng.normal(0, 5)
            strand(x0, x1, path(x, 0, L * rng.uniform(0.7, 1), 4, 0, 0, pull=(c + 3, 0.7)), 5, 1.5, 0.3, rng.random())
    # brow hairs: short tapered strokes fanning slightly
    x0, x1 = TILES['brow']; cx = (x0 + x1) / 2
    for _ in range(34):
        x = rng.uniform(x0 + 8, x1 - 8); y0 = rng.uniform(0, 160)
        strand(x0, x1, path(x, y0, min(H * 0.99, y0 + H * rng.uniform(0.5, 0.9)), rng.normal(0, 8), 3, rng.uniform(0, 6)), 5, 1.5, rng.uniform(0.35, 0.7), rng.random(), 220)
    # fur tuft
    x0, x1 = TILES['fur']; cx = (x0 + x1) / 2
    for _ in range(70):
        x = cx + rng.uniform(-40, 40)
        strand(x0, x1, path(x, 0, H * rng.uniform(0.4, 0.98), rng.normal(0, 8), 2, rng.uniform(0, 6), pull=(cx + rng.normal(0, 10), 0.6)), 4, 1.2, rng.uniform(0.3, 0.9), rng.random())
    # frayed threads: fine, sparse, uneven
    x0, x1 = TILES['fray']
    for _ in range(46):
        x = rng.uniform(x0 + 5, x1 - 5)
        strand(x0, x1, path(x, 0, H * rng.uniform(0.25, 0.97) ** 1.3, rng.normal(0, 10), 5, rng.uniform(0, 6)), 2.6, 1.6, rng.uniform(0.4, 0.8), rng.random())

    dn = lambda im: np.asarray(im.resize((W, H), Image.BOX), float) / 255
    a, l, i = dn(A_), dn(L_), dn(I_)
    # bleed values into empty texels
    on = a > 0.5
    _, (iy, ix) = ndimage.distance_transform_edt(~on, return_indices=True)
    l = np.where(on, l, l[iy, ix]); i = np.where(on, i, i[iy, ix])
    from PIL import Image as Im
    Im.fromarray((np.dstack([l, i, np.zeros_like(l) + 0.5, a]) * 255).astype(np.uint8)).save(out, quality=90, exact=True, method=5)


def tile_uv(tile, u, v):
    x0, x1 = TILES[tile]
    return np.stack([(x0 + 4 + np.asarray(u) * (x1 - x0 - 8)) / W, 0.01 + np.asarray(v) * 0.98], -1)


def card(C, w, nrm, tile='lock', col='#553322', across=2, cup=0.0, v=(0, 1), u=(0, 1), shade=None, tip=None, ao=(0.6, 1.0)):
    """A strip along C facing nrm. w: half width. shade: normals to light it with (defaults to nrm)."""
    C = np.asarray(C, float); K = len(C); w = np.broadcast_to(np.asarray(w, float), K)
    nrm = np.broadcast_to(np.asarray(nrm, float), C.shape)
    T = unit(np.gradient(C, axis=0)); X = unit(np.cross(nrm, T)); N = np.cross(T, X)
    s = np.linspace(-1, 1, across)
    P = C[:, None] + X[:, None] * (s[None, :, None] * w[:, None, None]) - N[:, None] * (cup * s[None, :, None] ** 2 * w[:, None, None])
    t = np.linspace(0, 1, K)
    uu, vv = np.meshgrid(u[0] + (u[1] - u[0]) * (s * 0.5 + 0.5), v[0] + (v[1] - v[0]) * t)
    m = grid(P, uv=tile_uv(tile, uu, vv)).flip()
    sh = N if shade is None else np.broadcast_to(np.asarray(shade, float), C.shape)
    m.a['n'] = unit(np.repeat(sh, across, 0))
    # strand direction for anisotropic light
    m.a['duv'] = np.stack([np.tile(s, K) * w.mean(), np.repeat(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]), across)], 1)
    m.a['uv1'] = tile_uv(tile, uu, vv).reshape(-1, 2)
    m.paint(col, 'hair')
    if tip is not None: m.tint(tip, sstep(0.2, 1, m['t']) * 0.7)
    m.a['ao'] = ao[0] + (ao[1] - ao[0]) * sstep(0, 0.6, m['t'])
    return m


if __name__ == '__main__':
    from model import GAME
    out = os.path.join(GAME, 'assets/heroes/cards.webp'); build(out); print(os.path.getsize(out) // 1024, 'KiB')
