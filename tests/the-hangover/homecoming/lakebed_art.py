"""Textures for the dry lake. python3 tests/the-hangover/homecoming/lakebed_art.py"""
import math, os, random, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'afternoon'))
from art import *

OUT = 'homecoming/lakebed/'
G = lambda n, **kw: gen(n, 'homecoming', **kw)


def ground():
    layer(OUT + 'clay', 'dry_ground_01', 1024, to='#c8b8a0', contrast=1.0, bump=1.2)
    layer(OUT + 'grit', 'dry_ground_rocks', 1024, to='#b09c80', contrast=1.0, bump=1.0, q=70)
    # broad variation seen from afar, from an aerial scan
    a = scan('aerial_ground_rock', 512); L = span(lum(a['col']), 2, 98)
    n1, n2 = noise(512, 4, 11, 5), noise(512, 9, 12, 4)
    save(np.dstack([n1, L, n2]), OUT + 'macro.webp', 85)


def layout():
    """Where the playa gives way to grit (r), where feet and tyres have scuffed it (g), and salt bloom (b).
    Covers x and z from -128 to 128, north at the top."""
    S = 1024; u, v = grid(S); x = u * 256 - 128; z = v * 256 - 128
    n = noise(S, 10, 21, 5); f = noise(S, 40, 22, 3)
    west = ss(-9, -16, x + (n - .5) * 10)
    east = ss(70, 120, x + (n - .5) * 40) * .6; ends = ss(80, 125, np.abs(z - 5) + (n - .5) * 30) * .6
    # the call and the tackle happen on rougher ground
    call = (1 - ss(5, 16, np.hypot((x - 13) * .8, z - 12) + (n - .5) * 12)) * .7
    patches = ss(.62, .75, n + (f - .5) * .2) * .6
    r = np.clip(np.maximum.reduce([west, east, ends, call, patches]), 0, 1)
    scuff = np.maximum(1 - ss(2, 7, np.hypot(x * 1.3, (z + 1) * .6)), 1 - ss(2, 6, np.hypot(x - 10, z - 11.5)))
    scuff = np.clip(scuff * (.5 + f), 0, 1)
    salt = ss(.55, .75, noise(S, 6, 23, 5)) * (1 - r)
    save(np.dstack([r, scuff, salt]), OUT + 'layout.webp', 88)


def tracks():
    """A tyre track pressed into dust, repeating along v."""
    W, H = 128, 512; u, v = grid(W, H)
    o = scan('gravelly_sand', 512); d = lum(o['col'])[:, :W]; d = (d - d.mean()) / d.std()
    across = np.abs(u - .5) * 2
    body = 1 - ss(.55, .85, across + d * .06)
    tread = (np.sin((v * 24 + across * 1.2) * math.tau) > .2).astype(np.float32) * (across < .6)
    tread = blur(tread, 1.2)
    lip = ss(.6, .75, across) * (1 - ss(.8, 1.0, across))
    fade = .7 + .3 * noise(W, 1, 5, 2, H=H)
    col = np.ones((H, W, 3), np.float32) * C('#6e5c48')
    col = mix(col, C('#e8dcc8'), lip)
    al = np.clip(body * (.6 + .3 * tread + d * .1) + lip * .3, 0, 1) * fade
    save(np.dstack([col, al]), OUT + 'track.webp', 85)


def ranges():
    haze = C('#a9b6c2')
    a = horizon('range1', 'homecoming', crop=(300, 712))
    c = grade(a[..., :3], sat=.8, contrast=1.0); H = c.shape[0]; y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    c = mix(c, haze, .22 + .3 * ss(.6, 1, y) * np.ones_like(a[..., 3]))
    c = mix(c, C('#8a7c6c'), ss(.85, 1, y) * .7 * np.ones_like(a[..., 3]))
    save(wrapx(np.dstack([c, a[..., 3]])), OUT + 'range.webp', 84)
    b = horizon('range2', 'homecoming', crop=(350, 720), lo=.15, hi=.4)
    c = b[..., :3]; H = c.shape[0]; y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    L = span(lum(c), 1, 99); c = mix(C('#5c6878') * np.ones_like(c), C('#8e98a4'), L)
    c = mix(c, haze, .12 + .5 * ss(.4, 1, y) * np.ones_like(L))
    save(wrapx(np.dstack([c, b[..., 3]])), OUT + 'far.webp', 84)
    r = gen('bigrock', 'homecoming'); edge = np.median(r[:8].reshape(-1, 3), 0)
    s = (np.minimum(r[..., 0], r[..., 2]) - r[..., 1]) / (min(edge[0], edge[2]) - edge[1])
    al = 1 - ss(.15, .45, s); al = ndimage.grey_erosion(al, size=3)
    inner = ndimage.grey_erosion(al, size=9) > .95
    idx = ndimage.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    c = grade(r[idx[0], idx[1]], sat=.75, gain=1.1, contrast=.8)
    t = trim(np.dstack([c, al]), 2); H = t.shape[0]; y = np.linspace(0, 1, H, dtype=np.float32)[:, None] * np.ones(t.shape[1])
    c = mix(t[..., :3], haze, .4 + .2 * ss(.6, 1, y)); c = mix(c, C('#8a7c6c'), ss(.85, 1, y) * .7)
    save(np.dstack([c, t[..., 3]]), OUT + 'bigrock.webp', 84)


def scrub():
    s = keyed('scrub', 'homecoming', 2, 2, 512, 512, 'b', lo=.06, hi=.25, dry=True)
    c = grade(s[..., :3], sat=.8, gain=.9)
    save(np.dstack([c, s[..., 3]]), OUT + 'scrub.webp', 85)
    a = horizon('scrubline', 'homecoming', crop=(400, 720), lo=.15, hi=.4)
    a = a[:int(a.shape[0] * .55)]
    c = a[..., :3].copy(); c[..., 2] = np.minimum(c[..., 2], c[..., 0] * .9); c = grade(c, sat=.7); H = c.shape[0]; y = np.linspace(0, 1, H, dtype=np.float32)[:, None] * np.ones(c.shape[1])
    c = mix(c * .8, C('#8a7c6c'), .3 + .4 * ss(.7, 1, y))
    save(wrapx(np.dstack([c, a[..., 3]])), OUT + 'scrubline.webp', 84)


def sign():
    o = scan('rough_wood', 512); w = np.rot90(o['col'])[:200, :512].copy(); w = grade(w, to='#5a4030')
    im = Image.new('L', (512, 200), 0); d = ImageDraw.Draw(im)
    d.rectangle([10, 10, 501, 189], outline=255, width=5); text(d, (256, 72), 'BIG ROCK', 'serifb', 74, 255, fit=440); text(d, (256, 145), 'DRY LAKE', 'serifb', 54, 255, fit=400)
    m = arr(im) * ss(.25, .5, noise(512, 30, 3, 4, H=200) + .15)
    save(mix(w, C('#d8ccb0'), m * .85), OUT + 'sign.webp', 82)


if __name__ == '__main__':
    for f in (ground, layout, tracks, ranges, scrub, sign):
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()
