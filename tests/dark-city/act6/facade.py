"""Paints the front of the hotel: ochre render cracked and fallen away from the brick beneath, sooted round
the one lit window. Also the lit face of its sign.
   python3 facade.py [upper lower sign grime]"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
from common import *


def tex(a, k, mode='RGB'): return image(f'{SRC}/ph/{a}/{k}.jpg', mode=mode)


def tiled(a, shape, px, off=(0, 0)):
    """Repeats a square map over `shape` at `px` pixels a repeat."""
    t = resize(a, (px, px)); y = (np.arange(shape[0]) + off[0]) % px; x = (np.arange(shape[1]) + off[1]) % px
    return t[y][:, x]


def lum(a): return a @ np.array([.3, .59, .11], np.float32)


def walk(d, r, x, y, ang, length, width, S, depth=0):
    """A crack running across the wall in straight jags, forking now and then."""
    done = 0; base = ang
    while done < length:
        st = r.uniform(.15, .45); a = base + r.normal(0, .35); base += r.normal(0, .1)
        x2, y2 = x + math.cos(a) * st * S, y + math.sin(a) * st * S
        w = max(1., width * (1 - done / length) ** .6)
        d.line([(x, y), (x2, y2)], fill=255, width=max(1, int(round(w))))
        if depth < 1 and r.random() < .15: walk(d, r, x2, y2, base + r.choice([-1, 1]) * r.uniform(.6, 1.1), (length - done) * .5, w * .7, S, depth + 1)
        x, y = x2, y2; done += st


def tear(d, r, P, cx, cy, ln, wd, ang):
    """A broad, angular patch of lost render, drawn along a wandering spine."""
    c, s = math.cos(ang), math.sin(ang); n = 11; L, R = [], []
    off = 0
    for i in range(n + 1):
        t = i / n; u = (t * 2 - 1) * ln; off += r.normal(0, wd * .15)
        k = wd * (math.sin(math.pi * t) ** .5) * (1.2 - .4 * t)
        for side, out in ((1, L), (-1, R)):
            v = off + side * k * r.uniform(.7, 1.25)
            out.append(P(cx + u * c - v * s, cy + u * s + v * c))
    d.polygon(L + R[::-1], fill=255)


def front(name, box, size, tears, seed, hero, chips=()):
    W, H = size; sh = (H, W); x0, y0, x1, y1 = box; S = W / (x1 - x0)
    r = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); X = x0 + (xx + .5) / S; Y = y1 - (yy + .5) / S
    P = lambda x, y: ((x - x0) * S, (y1 - y) * S)
    big = lambda sc, s, o=5: fbm(sh, sc * S, o, seed * 10 + s, tile=False)

    # ---- where the render has gone
    n1, n2, n3 = big(2.2, 1), big(.5, 2, 4), big(.12, 3, 3)
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for t in tears: tear(d, r, P, *t)
    m = np.asarray(im) > 0
    sd = (nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)) / S
    course, brick = .11, .32; brickpx = int(1.44 * 1.4 * S)
    row = np.floor(Y / course); col = np.floor((X + (row % 2) * brick / 2) / brick)
    jit = (np.sin(row * 12.9898 + col * 78.233) * 43758.5453) % 1
    gone = sd + (n2 - .5) * .22 + (n3 - .5) * .05 + (jit - .5) * .08 > 0
    gone &= np.abs(X) > SW + .12
    gone = nd.binary_opening(gone, iterations=2); gone = nd.binary_closing(gone, iterations=2)
    lab, k = nd.label(gone); area = nd.sum(gone, lab, range(1, k + 1)); gone = np.isin(lab, 1 + np.nonzero(area > .02 * S * S)[0])
    # small chips knocked out of the render
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for cx, cy, rad in chips:
        a = np.sort(r.uniform(0, math.tau, 6)); q = rad * 1.3 * r.uniform(.6, 1.3, 6)
        d.polygon([P(cx + math.cos(t) * e * 1.3, cy + math.sin(t) * e) for t, e in zip(a, q)], fill=255)
    chip = np.asarray(im) > 0
    lost = gone | chip
    din = nd.distance_transform_edt(lost) / S; dout = nd.distance_transform_edt(~lost) / S
    G = nd.gaussian_filter(lost.astype(np.float32), .7)

    # ---- cracks
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    edge = np.argwhere((dout > 0) & (dout < .05))
    for _ in range(12 if hero else 8):
        ey, ex = edge[r.integers(len(edge))]
        walk(d, r, ex, ey, r.uniform(0, math.tau), r.uniform(.8, 2.4), r.uniform(.02, .035) * S, S)
    for cx, cy, rad in chips:
        a = r.uniform(0, math.tau)
        for t in (a, a + r.uniform(2, 3.5)): walk(d, r, *P(cx, cy), t, r.uniform(.3, .8), .018 * S, S, 1)
    crack = nd.gaussian_filter(np.asarray(im, np.float32) / 255, .6) * (1 - G)

    # ---- render
    pl = tiled(tex('yellow_plaster', 'diff'), sh, int(3.2 * S)); pl2 = tiled(tex('clay_plaster', 'diff'), sh, int(2.6 * S), (300, 170))
    det = lum(pl) / lum(pl).mean(); det2 = lum(pl2) / lum(pl2).mean()
    tone = big(5, 4); fine = big(.8, 5, 4)
    ochre = rgb('a8862a')
    c = ochre * (1 + (det - 1) * .5 + (det2 - 1) * .5)[..., None] * (.92 + .16 * tone)[..., None] * (.95 + .1 * fine)[..., None]
    c = mix(c, c * np.array([.88, .9, .85]), ss(.55, .8, big(3, 6)) * .4)
    streak = fbm(sh, (6 * S, .5 * S), 4, seed + 7, tile=False)
    c *= (1 - ss(.65, .95, streak) * .06)[..., None]
    # lifted, paler lips and dirt along the breaks
    c = mix(c, c * 1.18, ss(.05, 0, dout) * .6)
    c *= (1 - ss(.35, 0, dout) * .12 * n2)[..., None]
    c *= (1 - crack * .6)[..., None]

    # ---- brick, the colour of old ochre mortar
    br = tiled(tex('brick_wall_005', 'diff'), sh, brickpx); bl = lum(br)
    fu = (X + (row % 2) * brick / 2) / brick - col; fv = Y / course - row
    joint = ss(.012, .004, np.minimum(np.minimum(fu, 1 - fu) * brick, np.minimum(fv, 1 - fv) * course) + (n3 - .5) * .006)
    b = (1 + np.clip(bl / bl.mean() - 1, -.6, .8) * .4)[..., None] * rgb('8a6c2c') * (.88 + .22 * jit)[..., None]
    b = mix(b, rgb('a08648'), joint * .6)
    b *= (.92 + .16 * fine)[..., None]
    scrap = ss(.7, .76, big(.35, 8, 4)) * ss(.3, .05, din)
    b = mix(b, c * .85, scrap * .7)
    # the shadow the lip of render throws, light coming from above right
    o = max(1, int(.07 * S)); thrown = nd.gaussian_filter(np.roll(np.roll(1 - G, o, 0), -o // 2, 1), o * .5)
    b *= (1 - .4 * thrown - .15 * ss(.08, 0, din))[..., None]
    col_ = mix(c, b, G)

    # ---- soot
    strip = np.abs(X) < SW
    if hero:
        soot = np.where(strip, np.maximum(ss(4.0, 1.6, Y + (n1 - .5) * .8) * (Y > 0), (Y <= 0) * 1.), 0)
        soot = np.maximum(soot, ss(y0 + 1.0, y0 + .45, Y + (n1 - .5) * .3 + (n2 - .5) * .15) * .85)
        soot = np.maximum(soot, ss(y1 - 2.5, y1, Y + (streak - .5)) * .35)
    else:
        soot = ss(y1 - 1.2, y1, Y + (n2 - .5) * .5) * .45
    col_ = np.where(strip[..., None], col_ * .72, col_)
    col_ = mix(col_, np.array([.07, .065, .06]) * (.7 + .6 * fine)[..., None], np.clip(soot, 0, 1) * .93)

    # ---- relief, in metres
    pd = tiled(tex('clay_plaster', 'disp', 'L'), sh, int(2.6 * S), (300, 170))
    bd = tiled(tex('brick_wall_005', 'disp', 'L'), sh, brickpx)
    hp = .035 + (pd - .5) * .004 + (fine - .5) * .003 + ss(.15, 0, dout) * .006 - crack * .02
    hb = .008 + (1 - joint) * .008 + bd * .006 + scrap * .01
    h = nd.gaussian_filter(mix(hp, hb, G), .8)
    nrm = normal_map(h, S * 1.3, tile=False)
    dn = tiled(tex('yellow_plaster', 'nor'), sh, int(3.2 * S)); bn = tiled(tex('brick_wall_005', 'nor'), sh, brickpx)
    nrm = blend_normals(nrm, mix(mix(np.array([.5, .5, 1.]), dn, .5), mix(np.array([.5, .5, 1.]), bn, .4), G))
    nrm[..., 2] = np.clip(h / .05, 0, 1)          # height rides in blue for parallax
    ao = np.clip(1 - .4 * ss(.15, 0, din) * G - crack * .5, 0, 1)
    rough = np.clip(.82 + (fine - .5) * .2 + G * .1 - soot * .05, 0, 1)
    save(name + '_c', col_, 84); save(name + '_n', nrm, 86)
    save(name + '_m', resize(np.stack([ao, rough, np.zeros(sh)], -1), (H // 2, W // 2)), 80)


def upper():
    front('front', UPPER, (1024, 2048), [(-4.5, .8, 3.4, 1.2, 1.4), (-3.2, 4.4, 2.4, 1.2, .7), (2.8, 2.6, 2.0, .6, 1.0),
                                         (-2.8, 10.5, 2.4, 1.0, .7), (3.2, 12.5, 3.0, .9, 2.1), (-3.8, 15.5, 1.5, .8, 1.2), (3.6, 8, 1.3, .6, .6)], 3, True,
          [(-2.6, .3, .1), (-1.4, 2.2, .08), (1.8, -.2, .1), (3.6, -1.0, .12), (4.2, 1.4, .08), (-2.0, 7.5, .12), (2.2, 9.5, .12)])


def lower():
    front('below', LOWER, (512, 1024), [(-3.4, -9, 2.4, .9, 2.2), (3.2, -14, 2.6, .9, 1.0), (-2.8, -20, 2.2, .9, .9)], 5, False,
          [(2.4, -6, .14), (-2.2, -5.5, .12), (2.0, -9, .12), (-3, -14, .14), (3, -19, .14)])


def sign():
    """Five letters one above another, lit from within."""
    W, H = 256, 1280
    f = ImageFont.truetype(f'{SRC}/fonts/oswald.ttf', 230); f.set_variation_by_axes([600])
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for i, ch in enumerate('HOTEL'): d.text((W / 2, 128 + i * 256), ch, font=f, fill=255, anchor='mm')
    a = np.asarray(im, np.float32) / 255
    core = nd.gaussian_filter(nd.binary_erosion(a > .5, iterations=7).astype(np.float32), 4)
    halo = nd.gaussian_filter(a, 14)
    dirt = fbm((H, W), 60, 4, 9, tile=False)
    c = np.array([.1, .09, .05]) * (.6 + .8 * dirt)[..., None] + halo[..., None] * np.array([.3, .36, .36]) * .6
    c = mix(c, mix(np.array([.72, .82, .86]), np.array([1., 1., .96]), core) * (.8 + .25 * dirt)[..., None], a)
    save('sign', c, 88)


def grime():
    """Weathering for the great masses, tiling every 8 m: r tone with rain streaks, g and b the slope of the surface."""
    n = 512; sh = (n, n)
    pl = lum(image(f'{SRC}/ph/clay_plaster/diff.jpg', n)); pl = pl / pl.mean() - 1
    d = image(f'{SRC}/ph/clay_plaster/disp.jpg', n, 'L')
    broad = spectral(n, 1.8, 71, 2); streak = spectral(n, 1.5, 72, 3, stretch=(6, 1))
    tone = .5 + pl * .8 + (broad - .5) * .5 - ss(.55, .9, streak) * .3
    h = nd.gaussian_filter(d, 1.2, mode='wrap') * .6 + spectral(n, 1.6, 73, 4) * .4
    nm = normal_map(h, 14)
    save('grime', np.stack([np.clip(tone, 0, 1), nm[..., 0], nm[..., 1]], -1), 85)


if __name__ == '__main__':
    for n in sys.argv[1:] or ['upper', 'lower', 'sign', 'grime']: globals()[n]()
