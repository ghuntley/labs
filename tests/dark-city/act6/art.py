"""Draws the dial of the pocket watch into games/dark-city/assets/act6/.
python3 art.py     needs numpy, scipy, Pillow."""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
from common import SRC, SUB_Y, SUB_R, get, save, normal_map, fbm

FONTS = {
    'bodoni': ('ofl/bodonimoda/BodoniModa%5Bopsz,wght%5D.ttf', 'Bodoni Moda (OFL)'),
    'pinyon': ('ofl/pinyonscript/PinyonScript-Regular.ttf', 'Pinyon Script (OFL)'),
}


def font(k, sz, w=600):
    p = f'{SRC}/fonts/{k}.ttf'
    get('https://raw.githubusercontent.com/google/fonts/main/' + FONTS[k][0], p)
    f = ImageFont.truetype(p, int(sz))
    if k == 'bodoni': f.set_variation_by_axes([w, 18])
    return f


def noise(n, f=4, seed=0, o=4):
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1
    for i in range(o):
        g = r.random((f * 2 ** i, f * 2 ** i)).astype(np.float32)
        out += amp * np.asarray(Image.fromarray(g, 'F').resize((n, n), Image.BICUBIC)); amp *= .5
    return (out - out.min()) / (out.max() - out.min())




class Face:
    """A square drawing in units of the dial's radius, y up."""
    def __init__(s, n): s.n = n; s.im = Image.new('L', (n, n), 0); s.d = ImageDraw.Draw(s.im)
    def p(s, x, y): return ((x * .5 + .5) * s.n, (.5 - y * .5) * s.n)
    def L(s, v): return max(1, int(round(v * s.n / 2)))
    def ring(s, r, w, c=(0, 0)):
        x, y = s.p(*c); R = (r + w / 2) * s.n / 2; s.d.ellipse([x - R, y - R, x + R, y + R], outline=255, width=s.L(w))
    def disc(s, r, c=(0, 0), v=255):
        x, y = s.p(*c); R = r * s.n / 2; s.d.ellipse([x - R, y - R, x + R, y + R], fill=v)
    def tick(s, a, r0, r1, w, c=(0, 0)):
        dx, dy = math.sin(a), math.cos(a); nx, ny = dy * w / 2, -dx * w / 2
        s.d.polygon([s.p(c[0] + dx * r + nx * k, c[1] + dy * r + ny * k) for r, k in ((r0, -1), (r1, -1), (r1, 1), (r0, 1))], fill=255)
    def tri(s, a, r0, r1, w):
        dx, dy = math.sin(a), math.cos(a); nx, ny = dy * w / 2, -dx * w / 2
        s.d.polygon([s.p(dx * r1 + nx, dy * r1 + ny), s.p(dx * r1 - nx, dy * r1 - ny), s.p(dx * r0, dy * r0)], fill=255)
    def text(s, t, x, y, h, k='bodoni', w=600, squeeze=1., rot=0.):
        f = font(k, h * s.n / 2 / .72, w); b = f.getbbox(t)
        pad = 8; im = Image.new('L', (b[2] - b[0] + 2 * pad, b[3] - b[1] + 2 * pad), 0)
        ImageDraw.Draw(im).text((pad - b[0], pad - b[1]), t, font=f, fill=255)
        if squeeze != 1: im = im.resize((int(im.width * squeeze), im.height), Image.LANCZOS)
        if rot: im = im.rotate(math.degrees(rot), Image.BICUBIC, expand=True)
        cx, cy = s.p(x, y); s.im.paste(255, (int(cx - im.width / 2), int(cy - im.height / 2)), im)


def cracks(n, seed, count, reach=1.):
    r = random.Random(seed); im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    def walk(x, y, a, L, w):
        pts = [(x, y)]
        for i in range(int(L / (n * .01))):
            a += r.gauss(0, .12); x += math.cos(a) * n * .01; y += math.sin(a) * n * .01; pts.append((x, y))
            if r.random() < .03 and w > 1.5: walk(x, y, a + r.choice([-1, 1]) * .7, L * .4, w * .7)
        d.line(pts, fill=255, width=max(1, int(w)))
    for i in range(count):
        a = r.random() * 6.283; R = n * .5 * reach
        walk(n / 2 + math.cos(a) * R, n / 2 + math.sin(a) * R, a + math.pi + r.gauss(0, .5), n * r.uniform(.1, .35), n / 900)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(n / 2500)), np.float32) / 255


def enamel(ink, n, seed, ncr=7):
    yy, xx = (np.mgrid[0:n, 0:n].astype(np.float32) / n - .5) * 2; rr = np.hypot(xx, yy)
    a = noise(n, 3, seed, 6); b = noise(n, 12, seed + 1, 4); g = np.random.default_rng(seed).random((n, n)).astype(np.float32)
    base = np.array([.93, .91, .80], np.float32); old = np.array([.72, .64, .44], np.float32)
    st = np.clip((a - .45) * 1.2, 0, 1) * .5 + np.clip((rr - .7) * 2.2, 0, 1) * .5
    col = base * (1 - st[..., None]) + old * st[..., None]
    col = col * (1 + (g[..., None] - .5) * .025)
    spots = np.clip((b - .8) * 6, 0, 1) * np.clip((a - .5) * 4, 0, 1); col *= 1 - spots[..., None] * np.array([.06, .09, .15], np.float32)
    cr = cracks(n, seed, ncr); col *= 1 - cr[..., None] * np.array([.35, .4, .5], np.float32)
    k = np.asarray(ink.resize((n, n), Image.LANCZOS), np.float32)[..., None] / 255
    k = k * (.93 + .07 * b[..., None])
    col = col * (1 - k) + np.array([.05, .045, .05], np.float32) * k
    global LAST; LAST = (k[..., 0], cr, a, b, rr)
    return Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8))


def seconds(F, c, R):
    F.ring(.92 * R, .016 * R, c); F.ring(.83 * R, .013 * R, c)
    for i in range(60):
        a = i / 60 * math.tau; big = i % 5 == 0
        F.tick(a, (.76 if big else .83) * R, .92 * R, (.028 if big else .012) * R, c)
    for i in range(1, 7):
        a = i / 6 * math.tau
        F.text(str(i * 10), c[0] + math.sin(a) * .6 * R, c[1] + math.cos(a) * .6 * R, .15 * R, w=500, squeeze=.85)


def dial():
    F = Face(4096)
    F.ring(.955, .007); F.ring(.915, .006)
    for i in range(60):
        a = i / 60 * math.tau
        F.tick(a, .915, .955, .005 if i % 5 else .01)
        if not i % 5: F.tri(a, .885, .915, .035)
    for h in range(1, 13):
        if h == 6: continue
        a = h / 12 * math.tau; r = .75
        if h in (5, 7): a += .1 if h == 7 else -.1; r = .76
        F.text(str(h), math.sin(a) * r, math.cos(a) * r, .19 if h not in (5, 7) else .15, w=560, squeeze=.85)
    F.text('Meridian', 0, .34, .1, 'pinyon')
    F.disc(SUB_R + .02, (0, SUB_Y), 0)
    seconds(F, (0, SUB_Y), SUB_R)
    F.disc(.05)
    im = np.asarray(enamel(F.im, 2048, 4), np.float32) / 255
    k, cr, a, b, rr = LAST
    yy, xx = (np.mgrid[0:2048, 0:2048].astype(np.float32) / 2048 - .5) * 2
    edge = np.clip((rr - .9) * 10, 0, 1) ** 2
    ds = np.hypot(xx, -yy - SUB_Y) - SUB_R
    lip = np.exp(-np.maximum(ds, 0) / .012)
    im = im * (1 - .35 * edge - .25 * lip)[..., None]
    save('dial', im, 90)
    # ink stands a hair proud of the glaze; the glaze itself is faintly uneven
    h = nd.gaussian_filter(k, 1.5) * .5 - cr * .8 + (fbm(2048, 300, 3, 8) - .5) * 6 - lip * 2
    save('dial_n', normal_map(h, 1.2, tile=False)[::2, ::2], 90)
    rough = .16 + .25 * k + .3 * cr + .12 * (b - .5) + .1 * edge
    save('dial_m', np.stack([1 - .6 * edge, rough, np.zeros_like(rough)], -1)[::4, ::4], 88)


def subdial():
    F = Face(2048); seconds(F, (0, 0), 1.); F.disc(.06)
    im = np.asarray(enamel(F.im, 1024, 9, 3), np.float32) / 255
    yy, xx = (np.mgrid[0:1024, 0:1024].astype(np.float32) / 1024 - .5) * 2; rr = np.hypot(xx, yy)
    im *= (1 - .035 * (np.sin(rr * 260) * .5 + .5))[..., None]  # snailed
    im *= (1 - .3 * np.clip((rr - .94) * 16, 0, 1))[..., None]
    save('seconds', im, 90)
    k, cr, a, b, rr = LAST
    save('seconds_n', normal_map(nd.gaussian_filter(k, 1.2) * .5 - cr * .8 + np.sin(rr * 260) * .12, 1.2, tile=False), 88)


if __name__ == '__main__':
    dial(); subdial()
