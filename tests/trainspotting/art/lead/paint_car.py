"""Paints the `l_car` atlas: number plates and lamp lenses. python lead/paint_car.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from kitl import *
from sheet import CAR, PLATES, SWATCH

S = Sheet(CAR)
for i, t in enumerate(PLATES):
    for k, bg in (('pf', '#e9e8e0'), ('pr', '#e8b21c')):
        w, h = CAR.sizes[k + '0']; im = Image.new('RGB', (w * 2, h * 2), bg); d = ImageDraw.Draw(im)
        d.rounded_rectangle((6, 6, w * 2 - 7, h * 2 - 7), 12, outline='#1a1a1a', width=4)
        # tall, narrow characters as on British plates
        tx = Image.new('L', (900, 130), 0); td = ImageDraw.Draw(tx); fit(td, (450, 68), t, 'narrow', 140, 255, stroke_width=3, stroke_fill=255)
        tx = tx.crop(tx.getbbox()).resize((int(w * (1.6 if len(t) > 7 else 1.4)), int(h * 1.4)), Image.LANCZOS)
        im.paste(Image.new('RGB', tx.size, '#141414'), ((w * 2 - tx.width) // 2, (h * 2 - tx.height) // 2), tx)
        for x in (.2, .8): d.ellipse((w * 2 * x - 5, 12, w * 2 * x + 5, 22), fill='#777777')
        c = A(im.resize((w, h), Image.LANCZOS)); u, v = grid(h, w)
        dirt = ss(.45, 1.1, v + (fbm(h, w, 3, i) - .5) * .6) * (.25 + .05 * (i % 4))
        c = c * (1 - dirt[..., None]) + C('#6a5c48') * dirt[..., None]
        S.put(f'{k}{i}', c, .35 + dirt, h=1 - c.mean(-1) * .5, bump=1.5)


def head(w, h, cells, seed):
    u, v = grid(h, w); asp = w / h
    x = (u * cells) % 1; dx, dy = (x - .5) * 2, (v - .5) * 2; r = np.sqrt(dx * dx * 1.1 + dy * dy)
    # a parabolic reflector: sky above mirrored below, dark ground above
    refl = .42 + .35 * ss(-.8, .8, dy) + .12 * np.exp(-((r - .85) ** 2) / .05) - .12 * np.exp(-((dy + .1) ** 2) / .08)
    refl *= .93 + .07 * np.cos(np.arctan2(dy, dx) * 24)
    bulb = np.exp(-(r * r) / .01) * .5; cap = ss(.12, .09, r) * .6
    flute = np.sin(u * asp * 110) * .5 + .5; band = (np.floor(u * cells * 6) % 3)
    prism = np.where(band > 0, flute, np.sin(v * 80) * .5 + .5)
    L = refl * (.85 + .2 * prism) * (.9 + .1 * (band > 0)); L = L * (1 - cap) + cap * .85 + bulb * .3
    edge = ss(0, .06, np.minimum(np.minimum(u, 1 - u) * asp, np.minimum(v, 1 - v)))
    sep = ss(0, .04, np.minimum(x, 1 - x))
    L = np.clip(L, 0, 1) * edge * (.4 + .6 * sep)
    c = L[..., None] * np.array([.95, .98, 1.03])
    S_ = (.08 + .1 * prism, .55 * edge, prism * .3 + (1 - np.clip(r, 0, 1)) * .5)
    return np.clip(c, 0, 1), S_


for k, n in (('head', 1), ('head2', 2)):
    w, h = CAR.sizes[k]; c, (r, m, hh) = head(w, h, n, 0); S.put(k, c, r, m, hh, 3)
w, h = CAR.sizes['round']; c, (r, m, hh) = head(w, h, 1, 0)
u, v = grid(h, w); rr = np.hypot(u - .5, v - .5) * 2; c = c * (1 - ss(.9, 1, rr))[..., None] + (.1 * np.sin(rr * 40) * .5)[..., None]
S.put('round', np.clip(c, 0, 1), r, m, hh, 3)


def lens(w, h, parts, vertical=False):
    """parts: [(u0, v0, u1, v1, colour)]"""
    u, v = grid(h, w); asp = w / h; c = np.full((h, w, 3), .03, np.float32); H = np.zeros((h, w), np.float32); M = np.zeros((h, w), np.float32)
    for u0, v0, u1, v1, col in parts:
        a, b = (u - u0) / (u1 - u0), (v - v0) / (v1 - v0); ins = (a > 0) & (a < 1) & (b > 0) & (b < 1)
        r = np.hypot((a - .5) * 2, (b - .5) * 2)
        rib = (np.sin(u * asp * 160) * .5 + .5) * .5 + (np.sin(v * 160) * .5 + .5) * .5
        L = (.6 + .45 * np.exp(-r * r * 1.5)) * (.8 + .3 * rib)
        e = ss(0, .05, np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)))
        cc = C(col) * (L * e)[..., None]
        c[ins] = cc[ins]; H[ins] = (rib * .4 + e * .5)[ins]; M[ins] = .35
    return np.clip(c, 0, 1), H, M


for k, parts in (('tail', [(.02, .04, .98, .55, '#b0100c'), (.02, .58, .6, .96, '#e07a10'), (.62, .58, .98, .96, '#b8b8b4')]),
                 ('tail2', [(.05, .02, .95, .3, '#e07a10'), (.05, .32, .95, .8, '#b0100c'), (.05, .82, .95, .98, '#b8b8b4')]),
                 ('amber', [(.03, .03, .97, .97, '#e07a10')]), ('red', [(.03, .03, .97, .97, '#b0100c')])):
    w, h = CAR.sizes[k]; c, H, M = lens(w, h, parts); S.put(k, c, .08, M, H, 3)

w, h = CAR.sizes['disc']; im = Image.new('RGB', (w * 4, h * 4), '#202020'); d = ImageDraw.Draw(im); d.ellipse((8, 8, 248, 248), fill='#7aa8c8'); d.ellipse((60, 60, 196, 196), fill='#e8e8e0'); fit(d, (128, 128), '95', 'bold', 80, '#202020'); S.put('disc', im, .5)
w, h = CAR.sizes['sticker']; im = Image.new('RGB', (w * 2, h * 2), '#e8e0c8'); d = ImageDraw.Draw(im); fit(d, (128, 64), 'NO SMOKING', 'narrow', 50, '#b01818', 230); S.put('sticker', im, .5)
for k, (r, mt) in SWATCH.items():
    w, h = CAR.sizes[k]; n = fbm(h, w, 6, len(k))
    c = np.full((h, w, 3), .96, np.float32) * (.94 + .06 * n)[..., None]
    S.put(k, c, r + (n - .5) * .1, mt, n * .3 if k in ('cloth', 'rubber', 'plastic') else None, 1.5)
S.save('trim')
