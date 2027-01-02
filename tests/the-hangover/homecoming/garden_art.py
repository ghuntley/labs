"""Textures for the wedding garden and the patio. python3 tests/the-hangover/homecoming/garden_art.py [step...]

Atlases (cells counted from the top left):
  leaves.webp  4x2  0-3 leaf sprays (oak, magnolia, sycamore, laurel), 4-7 canopy clumps (oak, sycamore, hanging, camphor)
  plants.webp  4x2  0 hydrangea, 1 box ball, 2 white roses, 3 agapanthus, 4 ferns, 5 rose shrub, 6 fountain grass, 7 ground cover
  flora.webp   4x3  0 rose ball, 1 swag, 2 mound, 3 cascade, 4 roses, 5 peonies, 6 orchids, 7 hydrangea,
                    8 garland, 9 column, 10 diagonal spray, 11 loose cluster
  tall.webp    4x1  0 cypress, 1 yew cone, 2 bird of paradise, 3 camellia
  trees.webp   2x1  0 oak, 1 slender tree
"""
import math, os, random, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'afternoon'))
from art import *

OUT = 'homecoming/garden/'
A = 'homecoming'


def tone(rgba, sat=1.0, gain=1.0, contrast=1.0, warm=0.0):
    """Grade only what shows, so that empty texels don't skew the result."""
    c, al = rgba[..., :3], rgba[..., 3]; m = al > .5
    L = lum(c)[..., None]; g = L + (c - L) * sat
    mean = g[m].mean(0) if m.any() else g.reshape(-1, 3).mean(0)
    g = (mean + (g - mean) * contrast) * gain * np.array([1 + warm, 1, 1 - warm], np.float32)
    return np.dstack([np.clip(g, 0, 1), al])


def green(rgba):
    """Nothing leafy is bluer than it is green."""
    c = rgba[..., :3].copy(); c[..., 2] = np.minimum(c[..., 2], c[..., 1] * .85)
    return np.dstack([c, rgba[..., 3]])


def atlas(*names, W=512, **kw):
    one = lambda n: cells(keyed2(n, A, 2, 2, W, W, **kw), 2, 2)
    return sheet(sum((one(n) for n in names), []), 4, len(names))


def foliage():
    l = atlas('leaves', 'canopy', lo=.1, hi=.3)
    save(tone(green(l), sat=.85, gain=.95, contrast=1.1), OUT + 'leaves.webp', 84)
    p = atlas('shrubs', 'border', anchor='b', lo=.1, hi=.3)
    save(tone(green(p), sat=.85, gain=.95), OUT + 'plants.webp', 84)
    f = atlas('flowers2', 'roses', 'garland', lo=.12, hi=.32, keep=.15)
    save(tone(f, sat=.8, gain=.95, warm=.02), OUT + 'flora.webp', 84)
    # packed roses for the balls on stands
    c = tileable(resize(gen('rosewall', A)[:560, :560], 512), .2); c = grade(c, sat=.8, gain=1.0, contrast=2.2); h = span(blur(lum(c), 3))
    ao = cavity(h, 1.6); c = c * (.55 + .45 * ao)[..., None]
    pbr(OUT + 'pomander', c, normal_from(h, 10), np.full((512, 512), .7, np.float32), ao, q=82)
    t = keyed2('tall', A, 4, 1, 320, 640, 'b', lo=.1, hi=.3)
    save(tone(green(t), sat=.85, gain=.95), OUT + 'tall.webp', 84)
    t = keyed2('trees', A, 2, 1, 640, 640, 'b', lo=.12, hi=.3)
    save(tone(derim(despill(t), 5), sat=.85, gain=1.0), OUT + 'trees.webp', 84)


def backdrops():
    for src, dst in (('treeline', 'wood0'), ('treeline2', 'wood1')):
        a = horizon(src, A, lo=.2, hi=.45, erode=1)
        # gaps deep inside the wood stay closed
        solid = ndimage.binary_fill_holes(ndimage.binary_closing(a[..., 3] > .5, iterations=6, border_value=1))
        a[..., 3] = np.maximum(a[..., 3], ndimage.binary_erosion(solid, iterations=8, border_value=1))
        a = tone(derim(despill(a), 8), sat=.85, contrast=1.05)
        H = a.shape[0]; y = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
        a[..., :3] *= 1 - .45 * ss(.55, 1, y)
        save(wrapx(a), OUT + dst + '.webp', 84)
    b = horizon('bed', A, lo=.2, hi=.45)
    b = tone(green(b), sat=.85)
    H = b.shape[0]; y = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    b[..., :3] *= 1 - .4 * ss(.6, 1, y)
    save(wrapx(b), OUT + 'bed.webp', 84)
    c = horizon('duskcity', A, lo=.15, hi=.4)
    save(wrapx(c), OUT + 'city.webp', 84)
    save(grade(resize(gen('interior', A), 512, 680), sat=.6, gain=.9), OUT + 'interior.webp', 82)


def lawn():
    layer(OUT + 'grass', 'Grass004', 1024, to='#4c5a2c', contrast=1.0, sat=.9, bump=1.0, q=70)
    layer(OUT + 'mulch', 'forest_ground_04', 512, to='#4a3a2c', contrast=1.0, q=74)
    a = scan('aerial_grass_rock', 512); L = span(lum(a['col']), 2, 98)
    save(np.dstack([noise(512, 4, 31, 5), L, noise(512, 9, 32, 4)]), OUT + 'macro.webp', 85)
    # Where beds replace lawn (r), shade under the trees (g). Covers x -48..80, z -64..64.
    S = 512; u, v = grid(S); x = u * 128 - 48; z = v * 128 - 64
    n = (noise(S, 16, 33, 4) - .5) * 2.5
    beds = np.maximum.reduce([ss(-10.5, -12, z + n * .4) * (x < 16), ss(-10.8, -12, x + n * .4), ss(-13.5, -15, z + n * .4) * (x >= 16), ss(45, 46.5, x + n * .4),
                              ss(-7.6, -8.6, z + np.abs(x) * .12 + n * .3) * (np.abs(x) < 9)])
    shade = np.maximum.reduce([ss(-6, -16, z + n * 2), ss(-7, -16, x + n * 2), ss(40, 50, x + n * 2)])
    save(np.dstack([beds, shade, np.zeros_like(beds)]), OUT + 'layout.webp', 88)


def slabs(S, cols, rows, src, col, seed, joint=.006, vary=.06, stagger=True, contrast=.8):
    """Cut stone laid in courses, each slab taken from a different part of one scan."""
    o = scan(src, S); base = grade(o['col'], to=col, contrast=contrast)
    r = np.random.default_rng(seed); u, v = grid(S)
    row = np.floor(v * rows).astype(int); uu = (u * cols + (row % 2) * .5 * stagger); c = np.floor(uu).astype(int) % cols
    fu, fv = uu % 1, (v * rows) % 1
    out = np.zeros_like(base); nor = np.zeros_like(base); rg = np.zeros((S, S), np.float32)
    for j in range(rows):
        for i in range(cols):
            m = (row == j) & (c == i); dy, dx = r.integers(0, S, 2)
            out[m] = np.roll(base, (dy, dx), (0, 1))[m] * (1 + r.uniform(-vary, vary))
            nor[m] = np.roll(o['nor'], (dy, dx), (0, 1))[m]; rg[m] = np.roll(o['rough'], (dy, dx), (0, 1))[m]
    e = np.minimum(np.minimum(fu, 1 - fu) / cols, np.minimum(fv, 1 - fv) / rows)
    h = ss(0, joint * 1.6, e)
    out = out * (.55 + .45 * h)[..., None]
    n2 = normal_from(blur(h, 1.2), 3)
    nor = np.dstack([np.clip(nor[..., :2] + n2[..., :2] - .5, 0, 1), nor[..., 2]])
    return out, nor, rg, h


def floors():
    # the aisle: pale limestone flags
    c, n, r, h = slabs(1024, 2, 2, 'Travertine009', '#c4bcac', 3, vary=.03, contrast=.8, stagger=False)
    pbr(OUT + 'flags', c, n, np.clip(.62 + (r - r.mean()) + (1 - h) * .3, 0, 1), .6 + .4 * h, q=76)
    # the patio: warmer, larger stone
    c, n, r, h = slabs(1024, 3, 3, 'Travertine005', '#8a8074', 5, vary=.06, contrast=.9)
    pbr(OUT + 'patio', c, n, np.clip(.7 + (r - r.mean()) * .6 + (1 - h) * .2, 0, 1), .6 + .4 * h, q=76)
    # dance floor: black and ivory lacquered squares, 2x2 per repeat
    S = 1024; u, v = grid(S); chk = ((u > .5) ^ (v > .5)).astype(np.float32)
    o = scan('Marble021', S); d = lum(o['col']); d = (d - d.mean()) / max(d.std(), 1e-3)
    col = mix(np.ones((S, S, 3), np.float32) * C('#a8a298'), C('#1c1a1a'), chk) * (1 + np.clip(d, -3, 3) * .03)[..., None]
    e = np.minimum(np.abs((u * 2 + .5) % 1 - .5), np.abs((v * 2 + .5) % 1 - .5)) / 2
    h = ss(0, .004, e); col *= (.5 + .5 * h)[..., None]
    scuff = noise(S, 12, 8, 5)
    pbr(OUT + 'dance', col, normal_from(blur(h, 1), 2), np.clip(.22 + (scuff - .5) * .25 + (1 - h) * .4, 0, 1), .7 + .3 * h, q=78)
    surface(OUT + 'wall', 'sandstone_blocks_05', 1024, to='#8c8274', sat=.7, h=True, q=76)


def cloth():
    # silk for the drapes: photographed folds, softened, over a fine scanned weave
    S = 512; o = scan('crepe_satin', S); c = tileable(gen('silk', A, S), .25)
    h = span(blur(lum(c), 3)); col = grade(c, sat=.6, to='#e6dccb', contrast=.7)
    n2 = normal_from(h, 10); nor = np.dstack([np.clip(n2[..., :2] + (o['nor'][..., :2] - .5) * 1.2, 0, 1), n2[..., 2]])
    pbr(OUT + 'silk', col, nor, np.clip(.55 - (h - .5) * .2, 0, 1), .8 + .2 * h, q=80)
    # upholstery for the patio
    c = tileable(gen('cushion', A, 512)); c = grade(c, sat=.8, gain=.62, contrast=1.2)
    w = scan('rough_linen', 512)
    pbr(OUT + 'cushion', c, w['nor'], np.full((512, 512), .85, np.float32), w['ao'], q=78)


def petals():
    """Scattered rose petals on nothing, repeating."""
    S = 1024; r = random.Random(7); im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    def petal(sz, col):
        P = 64; u, v = grid(P); x = (u - .5) * 2; y = (v - .5) * 2
        w = .75 * (1 - .35 * y); d = np.sqrt((x / w) ** 2 + (y / .9) ** 2)
        al = 1 - ss(.85, 1, d); sh = .78 + .22 * ss(-.8, .8, -y) - .12 * ss(.5, 1, d)
        c = np.clip(C(col) * sh[..., None], 0, 1)
        return img(np.dstack([c, al])).resize((sz, sz), Image.LANCZOS)
    kinds = [petal(s, c) for s in (22, 28, 34) for c in ('#f4ece0', '#f0dcd0', '#faf6ee', '#e8c8b8')]
    for i in range(260):
        p = r.choice(kinds).rotate(r.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        x, y = r.randrange(S), r.randrange(S)
        for dx in (0, -S):
            for dy in (0, -S):
                if x + dx + p.width > 0 and y + dy + p.height > 0: im.alpha_composite(p, (max(0, x + dx), max(0, y + dy)), (max(0, -(x + dx)), max(0, -(y + dy))))
    a = arr(im); save(cutout(a[..., :3], a[..., 3]), OUT + 'petals.webp', 80)


def lantern():
    """Paper lantern skin: ribs and a warm falloff toward the poles."""
    W, H = 128, 256; u, v = grid(W, H)
    rib = .9 + .1 * ss(0, .25, np.abs(((v * 16) % 1) - .5) * 2)
    glow = .6 + .4 * np.exp(-((v - .55) / .4) ** 2)
    fib = .94 + .08 * noise(W, 16, 5, 3, H=H)
    c = C('#ffd9a8') * (rib * glow * fib)[..., None]
    save(c, OUT + 'lantern.webp', 85)


if __name__ == '__main__':
    for f in (foliage, backdrops, lawn, floors, cloth, petals, lantern):
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()
