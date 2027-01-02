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
        st = r.uniform(.12, .4); a = base + r.normal(0, .45); base += r.normal(0, .12)
        x2, y2 = x + math.cos(a) * st * S, y + math.sin(a) * st * S
        w = max(1., width * (1 - done / length) ** .6)
        d.line([(x, y), (x2, y2)], fill=255, width=max(1, int(round(w))))
        if depth < 2 and r.random() < .18: walk(d, r, x2, y2, base + r.choice([-1, 1]) * r.uniform(.6, 1.2), (length - done) * .6, w * .7, S, depth + 1)
        x, y = x2, y2; done += st


def tear(d, r, P, cx, cy, ln, wd, ang):
    """An angular patch of lost render, drawn along a wandering spine."""
    c, s = math.cos(ang), math.sin(ang); n = 14; L, R = [], []
    off = 0
    for i in range(n + 1):
        t = i / n; u = (t * 2 - 1) * ln; off += r.normal(0, wd * .25)
        k = wd * (math.sin(math.pi * t) ** .6) * (1.25 - .5 * t)
        for side, out in ((1, L), (-1, R)):
            v = off + side * k * r.uniform(.45, 1.35)
            out.append(P(cx + u * c - v * s, cy + u * s + v * c))
    d.polygon(L + R[::-1], fill=255)


def front(name, box, size, tears, seed, hero):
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
    course = .075 * 1.6; brickpx = int(1.44 * 1.6 * S)
    row = np.floor(Y / course); col = np.floor((X + (row % 2) * .18) / .36)
    jit = (np.sin(row * 12.9898 + col * 78.233) * 43758.5453) % 1
    gone = sd + (n2 - .5) * .3 + (n3 - .5) * .08 + (jit - .5) * .1 > 0
    gone &= np.abs(X) > SW + .12
    gone = nd.binary_opening(gone, iterations=2); gone = nd.binary_closing(gone, iterations=2)
    lab, k = nd.label(gone); area = nd.sum(gone, lab, range(1, k + 1)); gone = np.isin(lab, 1 + np.nonzero(area > .02 * S * S)[0])
    din = nd.distance_transform_edt(gone) / S; dout = nd.distance_transform_edt(~gone) / S
    G = nd.gaussian_filter(gone.astype(np.float32), .7)

    # ---- cracks
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    edge = np.argwhere((dout > 0) & (dout < .05))
    for _ in range(16 if hero else 12):
        if len(edge) and r.random() < .85: ey, ex = edge[r.integers(len(edge))]
        else: ey, ex = r.integers(H), r.integers(W)
        walk(d, r, ex, ey, r.uniform(0, math.tau), r.uniform(1, 3), r.uniform(.025, .045) * S, S)
    crack = nd.gaussian_filter(np.asarray(im, np.float32) / 255, .6) * (1 - G)

    # ---- render
    pl = tiled(tex('yellow_plaster', 'diff'), sh, int(3.2 * S)); pl2 = tiled(tex('clay_plaster', 'diff'), sh, int(2.6 * S), (300, 170))
    det = lum(pl) / lum(pl).mean(); det2 = lum(pl2) / lum(pl2).mean()
    tone = big(5, 4); fine = big(.8, 5, 4)
    ochre = rgb('a8842e')
    c = ochre * (1 + (det - 1) * .6 + (det2 - 1) * .8)[..., None] * (.9 + .2 * tone)[..., None] * (.95 + .1 * fine)[..., None]
    c = mix(c, c * np.array([.85, .88, .85]), ss(.55, .8, big(3, 6)) * .5)
    # rain streaks
    streak = fbm(sh, (6 * S, .3 * S), 4, seed + 7, tile=False)
    c *= (1 - ss(.6, .9, streak) * .14)[..., None]
    # lifted, paler lips and dirt along the breaks
    c = mix(c, c * 1.15, ss(.05, 0, dout) * .6)
    c *= (1 - ss(.4, 0, dout) * .15 * n2)[..., None]
    c *= (1 - crack * .8)[..., None]

    # ---- brick
    br = tiled(tex('brick_wall_005', 'diff'), sh, brickpx); bl = lum(br)
    b = mix(bl[..., None] * np.ones(3), br, .45) * np.array([1.1, .8, .48]) * .95
    b *= (.8 + .35 * fine)[..., None]
    # mortar and scraps of render left clinging
    scrap = ss(.68, .74, big(.35, 8, 4)) * ss(.3, .05, din)
    b = mix(b, c * .8, scrap * .8)
    b *= (1 - .55 * ss(.12, 0, din))[..., None]
    col_ = mix(c, b, G)

    # ---- soot
    strip = np.abs(X) < SW
    if hero:
        rr = np.hypot(X, Y)
        soot = np.where(strip, np.maximum(ss(5.5, 1.5, Y + (n1 - .5) * 2 + (streak - .5) * 2) * (Y > 0), (Y <= 0) * 1.), 0)
        soot = np.maximum(soot, ss(2.2, 1.0, np.hypot(X * .8, Y - .4) + (n2 - .5)) * .3)
        soot = np.maximum(soot, ss(y0 + 1.1, y0 + .2, Y + (n1 - .5) * .6 + (n2 - .5) * .3) * .85)
        soot = np.maximum(soot, ss(y1 - 2.5, y1, Y + (streak - .5) * 2) * .4)
    else:
        soot = ss(y1 - 1.5, y1, Y + (n2 - .5)) * .5 + ss(.6, .9, streak) * ss(y1 - 8, y1, Y) * .4
    col_ = np.where(strip[..., None], col_ * .72, col_)
    col_ = mix(col_, np.array([.07, .065, .06]) * (.7 + .6 * fine)[..., None], np.clip(soot, 0, 1) * .93)

    # ---- relief, in metres
    pd = tiled(tex('clay_plaster', 'disp', 'L'), sh, int(2.6 * S), (300, 170))
    bd = tiled(tex('brick_wall_005', 'disp', 'L'), sh, brickpx)
    hp = .035 + (pd - .5) * .004 + (fine - .5) * .003 + ss(.15, 0, dout) * .006 - crack * .02
    hb = .004 + bd * .014 + scrap * .012
    h = nd.gaussian_filter(mix(hp, hb, G), .8)
    nrm = normal_map(h, S * 1.3, tile=False)
    dn = tiled(tex('yellow_plaster', 'nor'), sh, int(3.2 * S)); bn = tiled(tex('brick_wall_005', 'nor'), sh, brickpx)
    nrm = blend_normals(nrm, mix(mix(np.array([.5, .5, 1.]), dn, .5), bn, G))
    nrm[..., 2] = np.clip(h / .05, 0, 1)          # height rides in blue for parallax
    ao = np.clip(1 - .5 * ss(.15, 0, din) * G - crack * .6, 0, 1)
    rough = np.clip(.82 + (fine - .5) * .2 + G * .1 - soot * .05, 0, 1)
    save(name + '_c', col_, 84); save(name + '_n', nrm, 86)
    save(name + '_m', resize(np.stack([ao, rough, np.zeros(sh)], -1), (H // 2, W // 2)), 80)


def upper():
    front('front', UPPER, (1024, 2048), [(-3.3, 2.6, 2.8, .75, 1.0), (-4.6, .6, 1.2, .5, 1.3), (3.0, 3.4, 2.6, .6, 1.05), (4.3, 6.5, 1.2, .5, .6),
                                         (-2.8, 10.5, 2.4, .8, .7), (3.0, 12.5, 3.0, .7, 2.1), (-3.8, 15.5, 1.5, .7, 1.2), (2.2, 16, 1.2, .5, .4)], 3, True)


def lower():
    front('below', LOWER, (512, 1024), [(-3.2, -8, 2.6, .8, 2.2), (3.0, -12, 3.0, .8, 1.0), (-2.8, -17, 2.5, .9, .9), (3.4, -21, 2, .8, 2.0)], 5, False)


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
    c = np.array([.03, .05, .07]) * (.6 + .8 * dirt)[..., None] + halo[..., None] * np.array([.25, .4, .55]) * .8
    c = mix(c, mix(np.array([.62, .8, .95]), np.array([1., 1., 1.]), core) * (.8 + .25 * dirt)[..., None], a)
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
