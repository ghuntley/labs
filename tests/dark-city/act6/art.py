"""Draws the dial of the pocket watch into games/dark-city/assets/act6/.
python3 art.py     needs numpy, scipy, Pillow. Typefaces are cached in $ACT6_SRC (/tmp/dcprops)."""
import os, math, subprocess, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('ACT6_SRC', '/tmp/dcprops')
OUT = os.path.normpath(os.path.join(HERE, '../../../games/dark-city/assets/act6'))
os.makedirs(OUT, exist_ok=True)
FONTS = {
    'bodoni': ('ofl/bodonimoda/BodoniModa%5Bopsz,wght%5D.ttf', 'Bodoni Moda (OFL)'),
    'pinyon': ('ofl/pinyonscript/PinyonScript-Regular.ttf', 'Pinyon Script (OFL)'),
}
SUB_Y, SUB_R = -0.47, 0.27  # as in js/acts/act6/reel.js


def font(k, sz, w=600):
    p = f'{SRC}/fonts/{k}.ttf'
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        subprocess.run(['curl', '-sSfL', '--retry', '3', '-o', p, 'https://raw.githubusercontent.com/google/fonts/main/' + FONTS[k][0]], check=True)
    f = ImageFont.truetype(p, int(sz))
    if k == 'bodoni': f.set_variation_by_axes([w, 18])
    return f


def noise(n, f=4, seed=0, o=4):
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1
    for i in range(o):
        g = r.random((f * 2 ** i, f * 2 ** i)).astype(np.float32)
        out += amp * np.asarray(Image.fromarray(g, 'F').resize((n, n), Image.BICUBIC)); amp *= .5
    return (out - out.min()) / (out.max() - out.min())


def save(im, name, q=88):
    im.save(f'{OUT}/{name}.webp', 'WEBP', quality=q, method=6)
    print(name, im.size, f'{os.path.getsize(f"{OUT}/{name}.webp") // 1000}K', flush=True)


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
    F.ring(.955, .008); F.ring(.905, .006)
    for i in range(60):
        a = i / 60 * math.tau
        if i % 5: F.tick(a, .905, .955, .006)
        else:
            F.tick(a, .895, .965, .022)
            F.disc(.012, (math.sin(a) * .978, math.cos(a) * .978))
    for h in range(1, 13):
        if h == 6: continue
        a = h / 12 * math.tau; r = .745
        if h in (5, 7): a += .07 if h == 7 else -.07; r = .75
        F.text(str(h), math.sin(a) * r, math.cos(a) * r, .2 if h not in (5, 7) else .16, w=620, squeeze=.82)
    F.text('Meridian', 0, .34, .1, 'pinyon')
    F.disc(SUB_R + .02, (0, SUB_Y), 0)
    seconds(F, (0, SUB_Y), SUB_R)
    F.disc(.05)
    save(enamel(F.im, 2048, 4), 'dial')


def subdial():
    F = Face(2048); seconds(F, (0, 0), 1.); F.disc(.06)
    im = np.asarray(enamel(F.im, 1024, 9, 3), np.float32) / 255
    yy, xx = (np.mgrid[0:1024, 0:1024].astype(np.float32) / 1024 - .5) * 2; rr = np.hypot(xx, yy)
    im *= (1 - .035 * (np.sin(rr * 260) * .5 + .5))[..., None]  # snailed
    im *= (1 - .3 * np.clip((rr - .94) * 16, 0, 1))[..., None]
    save(Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)), 'seconds')


if __name__ == '__main__':
    dial(); subdial()
    with open(f'{OUT}/CREDITS.md', 'w') as f:
        f.write('# Opening credits\n\nThe watch dial, the hand that holds it and every model of the opening were made for this game by the scripts in `tests/dark-city/act6/` and `js/acts/act6/`.\n\n## Typefaces rasterised into the dial\n\n')
        for p, c in FONTS.values(): f.write(f'- {c}, https://github.com/google/fonts/tree/main/{p.rsplit("/", 1)[0]}\n')
