# Atlases of interior artwork: CC0 paintings, carpets and tapestries from the Art Institute of
# Chicago, maps drawn from Natural Earth (public domain), and procedural documents, posters,
# book spines, screens, signs and instrument panels.
#   python rooms_atlas.py <work dir> <assets/ext/rooms dir> <js/gfx/rooms/atlas.js>
import sys, os, json, math, random, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance, ImageOps, ImageChops
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
work, out, man = sys.argv[1:4]
os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
ART = json.load(open(os.path.join(HERE, 'rooms_art.json')))

def fetch(url, path):
    if not os.path.exists(path):
        subprocess.run(['curl', '-sSfL', '--retry', '4', '-A', 'labs-cryptonomicon/1.0', '-o', path, url], check=True)
    return path
def art(k):
    i, img = ART[k][:2]
    return Image.open(fetch(f'https://www.artic.edu/iiif/2/{img}/full/843,/0/default.jpg', f'{work}/{i}.jpg')).convert('RGB')
NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
def geo(n, f): return json.load(open(fetch(NE + f, f'{work}/{n}.geojson')))['features']

FONTS = {'serif': 'liberation/LiberationSerif-Regular.ttf', 'serifb': 'liberation/LiberationSerif-Bold.ttf', 'serifi': 'liberation/LiberationSerif-Italic.ttf',
         'sans': 'liberation/LiberationSans-Regular.ttf', 'sansb': 'liberation/LiberationSans-Bold.ttf', 'mono': 'liberation/LiberationMono-Regular.ttf',
         'monob': 'liberation/LiberationMono-Bold.ttf', 'cjk': 'wqy/wqy-microhei.ttc', 'heavy': 'dejavu/DejaVuSans-Bold.ttf'}
_f = {}
def F(n, s):
    k = (n, int(s))
    if k not in _f: _f[k] = ImageFont.truetype('/usr/share/fonts/truetype/' + FONTS[n], int(s))
    return _f[k]
R = random.Random(2702); NR = np.random.default_rng(2702)

def noise(w, h, s, seed=None):
    g = np.random.default_rng(seed if seed is not None else R.randrange(1 << 30)).random((max(2, h // s + 2), max(2, w // s + 2))).astype(np.float32)
    return np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC))
def arr(im): return np.asarray(im).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def age(im, k=1.0, folds=0):
    w, h = im.size; a = arr(im)
    n = noise(w, h, max(8, w // 5)) * .6 + noise(w, h, max(3, w // 24)) * .4
    y, x = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / (min(w, h) * .12)
    edge = np.clip(1 - e, 0, 1) ** 2
    a = a * (1 - (n[..., None] - .3) * .16 * k) * (1 - edge[..., None] * np.array([.08, .14, .24]) * k)
    a = a + NR.normal(0, .012, (h, w, 1))
    for i in range(folds):
        c = int(w * (i + 1) / (folds + 1)); a[:, c - 1:c + 1] *= .82; a[:, c + 1:c + 4] *= 1.05
    if folds: c = h // 2; a[c - 1:c + 1] *= .84; a[c + 1:c + 4] *= 1.04
    return img(a)
def trim(im, inset=.012):
    a = np.asarray(im).astype(np.float32)
    bg = np.median(np.concatenate([a[:4].reshape(-1, 3), a[-4:].reshape(-1, 3), a[:, :4].reshape(-1, 3), a[:, -4:].reshape(-1, 3)]), 0)
    m = ndimage.binary_closing(ndimage.binary_opening(np.abs(a - bg).max(2) > 28, iterations=2), iterations=6)
    lab, n = ndimage.label(m)
    if n: m = lab == (1 + np.argmax(ndimage.sum(m, lab, range(1, n + 1))))
    r = np.where(m.mean(1) > .75)[0]; c = np.where(m.mean(0) > .75)[0]
    if len(r) < 10 or len(c) < 10: return im
    y0, y1, x0, x1 = map(int, (r[0], r[-1], c[0], c[-1])); dy, dx = int((y1 - y0) * inset), int((x1 - x0) * inset)
    return im.crop((x0 + dx, y0 + dy, x1 - dx, y1 - dy))
def frac(im, x0, y0, x1, y1): w, h = im.size; return im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
def ctext(d, xy, s, f, fill, **k): d.text(xy, s, font=f, fill=fill, anchor='mm', **k)
def fit(s, n, w, mx=200):
    z = mx
    while z > 8 and F(n, z).getlength(s) > w: z -= 2
    return F(n, z)

# ------------------------------------------------------------------ packing
PAGES = {}  # page -> list of (name, image, rough)
def put(page, name, im, long=None, rough=.6, size=None):
    im = im.convert('RGB')
    if size: im = im.resize(size, Image.LANCZOS)
    elif long:
        k = long / max(im.size); im = im.resize((max(8, round(im.width * k)), max(8, round(im.height * k))), Image.LANCZOS)
    PAGES.setdefault(page, []).append((name, im, rough))

# ------------------------------------------------------------------ gallery
def canvas(im, lift=1.0):
    im = frac(im, .006, .006, .994, .994)
    a = arr(im); m = a.mean()
    if m < .32: a = a ** (math.log(.34) / math.log(max(m, .08)))  # open up darkened varnish a little
    return img(a * lift)
for k in 'mill delphi autumn pastoral mountain river seine tropic palm harbor coast honfleur salerno wreck portico lilies flowers fruit gent gent2 gent3 lady lady2 abstract'.split():
    put('art', k, canvas(art(k)), 440, .45)
put('art', 'horses', canvas(frac(art('horses'), .13, .17, .87, .75)), 512, .45)
for k in 'madonna virgin nativity throne adoration'.split(): put('art2', k, canvas(art(k)), 500, .4)
put('art2', 'triptych', canvas(art('triptych')), 640, .4); put('art2', 'diptych', canvas(art('diptych')), 560, .4)
put('art2', 'ink', frac(art('ink'), .02, .07, .98, .94), 560, .8)
def mount(im, w=256, h=640, silk=(92, 104, 96)):
    c = Image.new('RGB', (w, h), silk); d = ImageDraw.Draw(c)
    d.rectangle([0, 0, w, h * .2], fill=tuple(int(v * .8) for v in silk)); d.rectangle([0, h * .88, w, h], fill=tuple(int(v * .8) for v in silk))
    for x in (.3, .7): d.rectangle([w * x - 6, 0, w * x + 6, h * .2], fill=(150, 130, 90))
    d.rectangle([22, h * .22, w - 22, h * .86], fill=(160, 140, 100)); c.paste(im.resize((w - 56, int(h * .62))), (28, int(h * .23)))
    return age(c, .8)
put('art2', 'scroll', mount(art('scroll')), rough=.85); put('art2', 'scroll2', mount(art('scroll2'), silk=(110, 90, 70)), rough=.85)
def callig(chars, w=256, h=640):
    c = Image.new('RGB', (300, 700), (226, 216, 190)); d = ImageDraw.Draw(c)
    for i, ch in enumerate(chars): ctext(d, (150 + R.randint(-8, 8), 140 + i * 200), ch, F('cjk', 150), (30, 28, 26), stroke_width=4, stroke_fill=(30, 28, 26))
    d.rectangle([220, 620, 262, 662], fill=(170, 40, 30)); return mount(age(c, 1.2).filter(ImageFilter.GaussianBlur(.8)), w, h, (70, 80, 100))
put('art2', 'callig', callig('和敬清'), rough=.85)
put('art2', 'maples', frac(art('maples'), .01, .02, .99, .98), 900, .5)

def lancet(panel, w=256, h=768, hue=(30, 60, 150), seed=1):
    r = random.Random(seed); c = Image.new('RGB', (w, h), (10, 10, 12)); d = ImageDraw.Draw(c)
    pal = [hue, tuple(int(v * .7) for v in hue), (150, 30, 30), (190, 150, 50), (40, 110, 70)]
    s = 32
    for j in range(-1, h // s + 2):
        for i in range(-1, w // s + 2):
            x, y = i * s + (j % 2) * s // 2, j * s // 2 * 1.5
            edge = i <= 0 or i >= w // s - 1
            col = pal[2 + (j % 2)] if edge else pal[r.randrange(2)] if (i + j) % 5 else pal[4]
            col = tuple(int(v * r.uniform(.7, 1.15)) for v in col)
            d.polygon([(x, y - 22), (x + 15, y), (x, y + 22), (x - 15, y)], fill=col)
    p = ImageEnhance.Contrast(ImageEnhance.Color(panel).enhance(1.8)).enhance(1.3).resize((w - 64, int((w - 64) * 1.5)))
    for n, y in enumerate((150, 450)):
        q = p if n == 0 else ImageOps.mirror(p).transpose(Image.FLIP_LEFT_RIGHT).crop((20, 20, p.width - 20, p.height - 20)).resize(p.size)
        if n: q = ImageEnhance.Brightness(ImageOps.mirror(q)).enhance(.9)
        d.rectangle([26, y - 6, w - 26, y + p.height + 6], fill=(12, 12, 12)); d.rectangle([29, y - 3, w - 29, y + p.height + 3], fill=(200, 160, 60)); c.paste(q, (32, y))
    for y in range(64, h, 128): d.line([(0, y), (w, y)], fill=(10, 10, 10), width=5)
    d.rectangle([0, 0, w - 1, h - 1], outline=(10, 10, 10), width=8)
    a = arr(c) * (.75 + .5 * noise(w, h, 12)[..., None]); return img(a)
g1 = frac(art('glass'), .2, .12, .8, .72); g2 = trim(art('glass2')); g3 = trim(art('glass3'))
put('art2', 'glass', ImageEnhance.Brightness(ImageEnhance.Color(frac(g1, .04, .06, .96, 1)).enhance(1.8)).enhance(.7).resize((256, 640), Image.LANCZOS), rough=.2)
put('art2', 'glass2', lancet(g2), rough=.2); put('art2', 'glass3', lancet(frac(g3, .2, 0, .8, 1), hue=(120, 30, 40), seed=2), rough=.2)
put('art2', 'roundel', frac(art('roundel'), .04, .06, .96, .94), size=(384, 384), rough=.2)

# ------------------------------------------------------------------ textiles
def rug(k, portrait=True):
    im = trim(art(k), .015)
    if (im.height > im.width) != portrait: im = im.rotate(90, expand=True)
    a = arr(im); m = a.mean()
    if m < .3: a = a ** (math.log(.3) / math.log(m))
    return img(a)
for k in 'ushak swan lily prayer tekke'.split(): put('weave', k, frac(rug(k), .02, .02, .98, .97), size=(480, 640), rough=.95)
put('weave', 'runner', rug('runner'), size=(256, 768), rough=.95)
put('weave', 'verdure', trim(art('verdure')), 640, .95); put('weave', 'hunt', trim(art('hunt')), 560, .95)
put('weave', 'elephant', trim(art('elephant')), 560, .95)
def kilim(w=480, h=640, pal=((125, 62, 45), (185, 165, 130), (55, 60, 72), (150, 115, 65))):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); P = np.array(pal, np.float32) / 255
    e = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y))
    u = (x - w / 2) / 80; v = (y - h / 2) / 100; dm = np.abs((u + .5) % 1 - .5) + np.abs((v + .5) % 1 - .5)
    q = np.floor(dm * 8); idx = np.where(q < 1, 1, np.where(q < 2, 2, np.where(q < 3, 3, 0)))
    idx = np.where(e < 40, 2, idx); idx = np.where((e > 14) & (e < 26) & (((x + y) // 12) % 2 == 0), 1, idx)
    a = P[idx] * (.85 + .25 * noise(w, h, 60)[..., None]) * (.9 + .1 * ((y % 3) > 0))[..., None] * (.92 + .16 * noise(w, h, 2)[..., None])
    a = a * (.8 + .3 * noise(w, h, 150)[..., None]) * (.85 + .15 * (np.sin(y * .05) * .5 + .5))[..., None]
    return img(a)
put('weave', 'kilim', kilim(), rough=.95)
put('weave', 'kilim2', kilim(pal=((85, 95, 105), (180, 175, 165), (115, 108, 100), (135, 115, 90))), rough=.95)
def braid(w=512):
    y, x = np.mgrid[0:w, 0:w].astype(np.float32) - w / 2; r = np.hypot(x, y); t = np.arctan2(y, x)
    pal = np.array([(120, 50, 40), (160, 130, 90), (70, 80, 60), (190, 170, 130), (80, 60, 50), (90, 100, 120)], np.float32) / 255
    b = (r // 14).astype(int); a = pal[(b * 7 + b // 3) % 6] * (.75 + .3 * np.sin(t * 90 + r * .5)[..., None] * .5 + .2) * (.6 + .4 * np.sin((r % 14) / 14 * math.pi))[..., None]
    return img(a * (r < w / 2)[..., None] + (r >= w / 2)[..., None] * pal[0])
put('weave', 'braid', braid(), rough=.95)
def aisle(w=256, h=512):
    c = Image.new('RGB', (w, h), (110, 22, 24)); d = ImageDraw.Draw(c); g = (170, 130, 60)
    for x in (14, 30, w - 30, w - 14): d.line([(x, 0), (x, h)], fill=g, width=5 if x in (14, w - 14) else 2)
    for y in range(0, h, 32):
        for x in (22, w - 22): d.polygon([(x, y), (x + 5, y + 16), (x, y + 32), (x - 5, y + 16)], fill=g)
    for y in range(64, h, 128):
        d.polygon([(w / 2, y - 50), (w / 2 + 50, y), (w / 2, y + 50), (w / 2 - 50, y)], outline=(140, 50, 40), width=6); d.ellipse([w / 2 - 12, y - 12, w / 2 + 12, y + 12], fill=g)
    a = arr(c) * (.8 + .3 * noise(w, h, 64)[..., None]) * (.9 + .2 * noise(w, h, 2)[..., None]); return img(a)
put('weave', 'aisle', aisle(), rough=.95)
def banner(w=256, h=640, bg=(30, 90, 70), fg=(200, 160, 70)):
    c = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(c)
    d.rectangle([12, 12, w - 12, h - 12], outline=fg, width=8); d.rectangle([28, 28, w - 28, h - 28], outline=fg, width=2)
    def star(cx, cy, r, n=8):
        pts = [(cx + (r if i % 2 == 0 else r * .62) * math.cos(i * math.pi / n), cy + (r if i % 2 == 0 else r * .62) * math.sin(i * math.pi / n)) for i in range(2 * n)]
        d.polygon(pts, outline=fg, width=5); d.ellipse([cx - r * .35, cy - r * .35, cx + r * .35, cy + r * .35], outline=fg, width=4)
    star(w / 2, h / 2, 80, 12); star(w / 2, 130, 40); star(w / 2, h - 130, 40)
    for i in range(40, w - 30, 22):
        for y in (48, h - 48): d.polygon([(i, y - 8), (i + 8, y), (i, y + 8), (i - 8, y)], fill=fg)
    a = arr(c) * (.85 + .2 * noise(w, h, 3)[..., None]); return img(a)
put('weave', 'banner', banner(), rough=.8); put('weave', 'banner2', banner(bg=(120, 30, 30)), rough=.8); put('weave', 'banner3', banner(bg=(35, 50, 100), fg=(210, 200, 170)), rough=.8)
def quilt(w=512, h=512):
    pal = [(150, 90, 80), (200, 185, 160), (100, 120, 130), (170, 150, 100), (120, 130, 100)]
    c = Image.new('RGB', (w, h)); d = ImageDraw.Draw(c); s = 64
    for i in range(8):
        for j in range(8):
            a, b = R.sample(pal, 2); x, y = i * s, j * s; d.rectangle([x, y, x + s, y + s], fill=a)
            d.polygon([(x, y), (x + s, y), (x, y + s)] if (i + j) % 2 else [(x + s, y), (x + s, y + s), (x, y + s)], fill=b); d.rectangle([x, y, x + s, y + s], outline=(90, 80, 70))
    return img(arr(c) * (.9 + .15 * noise(w, h, 3)[..., None]))
put('weave', 'quilt', quilt(), rough=.95)

# ------------------------------------------------------------------ maps
LAND = geo('land', 'ne_50m_land.geojson'); CTRY = geo('countries', 'ne_50m_admin_0_countries.geojson')
def polys(g):
    return [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
def proj(box, w, h):
    x0, y0, x1, y1 = box
    def P(lo, la):
        if x1 > 180 and lo < x0 - 20: lo += 360
        return ((lo - x0) / (x1 - x0) * w, (y1 - la) / (y1 - y0) * h)
    return P
def drawgeo(d, feats, P, fill, line=None, width=1, shift=0, pick=None):
    for i, f in enumerate(feats):
        col = pick(i, f) if pick else fill
        for p in polys(f['geometry']):
            for s in ((0, 360) if shift else (0,)):
                pts = [P(lo + s, la) for lo, la in p[0]]
                xs = [q[0] for q in pts]
                if max(xs) < 0 or min(xs) > 4000: continue
                d.polygon(pts, fill=col, outline=line, width=width)
def mapimg(box, title, style='old', w=768, h=512, marks=(), routes=(), labels=()):
    S = 2; W, H = w * S, h * S; x0, y0, x1, y1 = box
    P = lambda lo, la: ((lo - x0) / (x1 - x0) * W, (y1 - la) / (y1 - y0) * H); sh = x1 > 180
    st = {'old': ((168, 186, 178), [(214, 196, 150), (206, 170, 130), (190, 196, 140), (220, 180, 160), (200, 190, 170)], (90, 70, 50), (226, 212, 176)),
          'chart': ((226, 222, 204), [(206, 190, 150)], (70, 70, 80), (232, 226, 206)),
          'new': ((120, 170, 205), [(150, 190, 120), (230, 200, 130), (220, 160, 130), (170, 200, 160), (200, 180, 210)], (90, 90, 90), (240, 240, 236)),
          'blue': ((28, 60, 110), [(40, 78, 130)], (200, 220, 240), (28, 60, 110))}[style]
    sea, lands, line, paper = st
    c = Image.new('RGB', (W, H), sea); d = ImageDraw.Draw(c)
    if style == 'chart':
        m = Image.new('L', (W, H)); drawgeo(ImageDraw.Draw(m), LAND, P, 255, shift=sh)
        dist = ndimage.distance_transform_edt(np.asarray(m) == 0)
        a = arr(c); shal = np.clip(1 - dist / 60, 0, 1)[..., None]; a = a * (1 - shal * .5) + np.array([.6, .75, .85]) * shal * .5
        a[(np.abs(dist - 25) < 1) | (np.abs(dist - 55) < 1)] *= .8; c = img(a); d = ImageDraw.Draw(c)
        for _ in range(260):
            x, y = R.randrange(W), R.randrange(H)
            if dist[y, x] > 10: d.text((x, y), str(int(dist[y, x] * 3 + R.randrange(20))), font=F('serifi', 16), fill=(110, 110, 120))
    step = 30 if x1 - x0 > 150 else 10 if x1 - x0 > 40 else 5 if x1 - x0 > 15 else 2
    gc = tuple(int(v * .85) for v in sea) if style != 'blue' else (60, 95, 150)
    for lo in range(int(x0 // step * step), int(x1) + 1, step): d.line([P(lo, y0), P(lo, y1)], fill=gc, width=2)
    for la in range(int(y0 // step * step), int(y1) + 1, step): d.line([P(x0, la), P(x1, la)], fill=gc, width=2)
    if len(lands) > 1: drawgeo(d, CTRY, P, None, line, 2, sh, lambda i, f: lands[(i * 7) % len(lands)])
    else: drawgeo(d, LAND, P, lands[0], line, 3, sh)
    if style in ('old', 'new'):
        for lo in range(int(x0 // step * step), int(x1) + 1, step): d.line([P(lo, y0), P(lo, y1)], fill=(150, 140, 120), width=1)
        for la in range(int(y0 // step * step), int(y1) + 1, step): d.line([P(x0, la), P(x1, la)], fill=(150, 140, 120), width=1)
    ink = (230, 240, 255) if style == 'blue' else (50, 40, 35)
    for col, pts, wd in routes:
        q = [P(*p) for p in pts]; d.line(q, fill=col, width=wd * 2, joint='curve')
        for p in q: d.ellipse([p[0] - 7, p[1] - 7, p[0] + 7, p[1] + 7], fill=col)
    for lo, la, s in labels: ctext(d, P(lo, la), s, F('serifi' if style != 'new' else 'sans', 30), ink)
    for lo, la in marks:
        x, y = P(lo, la); d.ellipse([x - 11, y - 11, x + 11, y + 11], fill=(190, 30, 30), outline=(60, 10, 10), width=3)
    if style in ('old', 'chart') and title:  # compass rose
        cx, cy, r = W - 150, H - 150, 90
        for i in range(16):
            a = i * math.pi / 8; L = r if i % 4 == 0 else r * .65 if i % 2 == 0 else r * .4
            d.polygon([(cx + L * math.cos(a), cy + L * math.sin(a)), (cx + 14 * math.cos(a + 1.57), cy + 14 * math.sin(a + 1.57)), (cx + 14 * math.cos(a - 1.57), cy + 14 * math.sin(a - 1.57))], fill=ink if i % 2 == 0 else (150, 60, 50))
        d.ellipse([cx - r * .7, cy - r * .7, cx + r * .7, cy + r * .7], outline=ink, width=3)
    c = c.resize((w, h), Image.LANCZOS); d = ImageDraw.Draw(c)
    d.rectangle([0, 0, w - 1, h - 1], outline=paper, width=14); d.rectangle([14, 14, w - 15, h - 15], outline=ink, width=2)
    if title:
        f = F('serifb' if style != 'new' else 'sansb', 22); tw = f.getlength(title)
        d.rectangle([26, 26, 50 + tw, 66], fill=paper, outline=ink, width=2); d.text((38, 34), title, font=f, fill=ink)
    return age(c, 1.3 if style in ('old', 'chart') else .4, 3 if style in ('old', 'chart') else 0)
RED, BLU, GRN = (170, 35, 30), (30, 60, 140), (30, 110, 60)
put('maps', 'atlantic', mapimg((-80, 20, 20, 68), 'NORTH ATLANTIC', 'chart', routes=[(RED, [(-63, 44), (-45, 52), (-25, 56), (-8, 55)], 2), (BLU, [(-8, 47), (-25, 48), (-40, 50)], 2)], marks=[(-40, 51), (-35, 53), (-30, 50), (-44, 48), (-22, 54)], labels=[(-40, 38, 'Atlantic Ocean'), (-19, 65, 'Iceland')]), rough=.8)
put('maps', 'med', mapimg((-8, 29, 38, 47), 'MEDITERRANEAN SEA', 'old', routes=[(RED, [(17.2, 40.4), (18.5, 36), (20, 32.2)], 3), (BLU, [(3, 36.8), (10, 37.6), (14.4, 35.9)], 2)], marks=[(18, 37), (19, 35), (12, 37.5)], labels=[(17, 30.5, 'LIBYA'), (27, 30.5, 'EGYPT'), (13, 43.5, 'ITALY')]), rough=.8)
put('maps', 'pacific', mapimg((110, -30, 215, 50), 'PACIFIC OCEAN', 'old', routes=[(RED, [(202, 21), (183, 28), (160, 20), (140, 15)], 2), (BLU, [(153, -27), (150, -10), (140, 0), (125, 12)], 2)], marks=[(183, 28), (160, -9), (152, -4), (145, 13)], labels=[(135, -22, 'AUSTRALIA'), (175, 5, 'Pacific Ocean'), (140, 40, 'JAPAN')]), rough=.8)
put('maps', 'luzon', mapimg((116, 5, 128, 20), 'PHILIPPINE ISLANDS', 'old', 512, 640, routes=[(RED, [(125, 11), (122, 12.5), (121, 14.6)], 2)], marks=[(121, 14.6), (120.6, 14.4), (121.3, 16.5)], labels=[(121.5, 17.5, 'LUZON'), (124.5, 8, 'MINDANAO')]), rough=.8)
put('maps', 'world', mapimg((-170, -58, 190, 80), 'THE WORLD', 'old', 1024, 512), rough=.8)
put('maps', 'globe', mapimg((-180, -90, 180, 90), '', 'old', 1024, 512).crop((16, 16, 1008, 496)).resize((768, 384)), rough=.4)
put('maps', 'asia', mapimg((95, -25, 145, 30), 'SOUTHEAST ASIA', 'new', routes=[(RED, [(104, 1.3), (121, 24), (135, -20), (104, 1.3)], 3), ((230, 120, 0), [(116, 6), (104, 1.3)], 2), ((230, 120, 0), [(116, 6), (120.5, 14.4), (121, 24)], 2)], marks=[(116, 6)], labels=[(117, 3, 'Kinakuta'), (104, -1, 'Singapore'), (124, 24, 'Taiwan'), (132, -22, 'AUSTRALIA')]), rough=.6)
put('maps', 'cables', mapimg((90, -40, 250, 55), 'SUBMARINE CABLE ROUTES', 'new', 768, 480, routes=[(RED, [(139, 35), (202, 21), (238, 37)], 2), ((240, 140, 0), [(121, 14), (145, 13), (202, 21)], 2), ((120, 40, 160), [(116, 6), (121, 14), (121, 25), (139, 35)], 2), ((20, 120, 60), [(104, 1), (116, 6), (130, -12), (151, -33)], 2)]), rough=.6)
put('maps', 'baltic', mapimg((8, 53, 34, 70), 'SUOMI', 'old', 512, 640, routes=[(RED, [(32, 62), (28, 62.5)], 4), (RED, [(32, 65), (28.5, 65)], 4), (RED, [(31, 60.5), (27.5, 60.8)], 4)], labels=[(26, 63.5, 'SUOMI'), (16, 62, 'SVERIGE')]), rough=.8)
put('maps', 'europe', mapimg((-12, 35, 40, 62), 'EUROPE', 'old', marks=[(-.1, 51.5), (13.4, 52.5), (12.5, 41.9), (2.3, 48.9)], routes=[(RED, [(30, 48), (20, 50)], 4)], labels=[(10, 51, 'GERMANY'), (2, 47, 'FRANCE')]), rough=.8)

def topo(w=640, h=448, seed=4):
    n = noise(w, h, 120, seed) * .6 + noise(w, h, 40, seed + 1) * .3 + noise(w, h, 12, seed + 2) * .1
    n = ndimage.gaussian_filter(n, 3); v = n * 30; f = np.abs(v - np.round(v)); g = np.hypot(*np.gradient(v)) + 1e-4
    line = np.clip(1 - f / g / 1.2, 0, 1) * np.where(np.round(v) % 5 == 0, 1, .55)
    base = np.where((n > .5)[..., None], np.array([.78, .84, .68]), np.array([.93, .9, .8]))
    a = base * (1 - line[..., None] * .6) + np.array([.5, .3, .15]) * line[..., None] * .6
    c = img(a); d = ImageDraw.Draw(c)
    for i in range(0, w, 64): d.line([(i, 0), (i, h)], fill=(120, 130, 150))
    for i in range(0, h, 64): d.line([(0, i), (w, i)], fill=(120, 130, 150))
    pts = [(0, 300)]
    for i in range(1, 12): pts.append((i * 64, pts[-1][1] + R.randint(-40, 30)))
    d.line(pts, fill=(70, 120, 190), width=4); d.line([(100, 0), (250, 200), (420, 260), (640, 420)], fill=(190, 60, 50), width=3)
    d.ellipse([380, 120, 440, 180], outline=(200, 20, 20), width=4); d.line([(395, 135), (425, 165)], fill=(200, 20, 20), width=4); d.line([(425, 135), (395, 165)], fill=(200, 20, 20), width=4)
    d.rectangle([0, 0, w - 1, h - 1], outline=(235, 230, 215), width=12); return age(c, .8, 2)
put('maps', 'topo', topo(), rough=.8)
def blueprint(w=640, h=448):
    c = Image.new('RGB', (w, h), (30, 62, 115)); d = ImageDraw.Draw(c); L = (215, 228, 240)
    for i in range(0, w, 32): d.line([(i, 0), (i, h)], fill=(45, 80, 135))
    for i in range(0, h, 32): d.line([(0, i), (w, i)], fill=(45, 80, 135))
    d.line([(0, 300), (150, 260), (260, 120), (380, 90), (480, 170), (640, 180)], fill=L, width=3)
    d.line([(480, 170), (600, 170)], fill=L, width=2)
    for o in (0, 14): d.line([(120, 270 + o), (260, 300 + o), (420, 300 + o)], fill=L, width=2); d.line([(540 + o, 175), (420 + o, 290)], fill=L, width=2)
    d.rectangle([400, 280, 500, 330], outline=L, width=3); d.rectangle([280, 330, 340, 360], outline=L, width=2); d.line([(300, 314), (300, 330)], fill=L, width=2)
    for x in range(400, 500, 10): d.line([(x, 280), (x + 10, 270)], fill=L)
    d.text((40, 40), 'SECTION A-A   1:500', font=F('mono', 20), fill=L); d.text((405, 340), 'VAULT', font=F('mono', 16), fill=L)
    d.rectangle([440, 380, 625, 432], outline=L, width=2); d.text((450, 388), 'GOLGOTHA WORKS', font=F('mono', 16), fill=L); d.text((450, 410), 'DWG 17  REV C', font=F('mono', 14), fill=L)
    d.rectangle([10, 10, w - 10, h - 10], outline=L, width=2); return age(c, .6, 2)
put('maps', 'blueprint', blueprint(), rough=.8)

# ------------------------------------------------------------------ documents
WORDS = 'the of convoy report signal position enemy at hours sector north west course speed knots request immediate supply fuel units proceed attack dawn weather clear group message received from command'.split()
def grp(n=5): return ''.join(R.choice('ABCDEFGHIJKLMNOPQRSTUVWXYZ') for _ in range(n))
def sheet(bg=(232, 226, 208), w=256, h=352): c = Image.new('RGB', (w, h), bg); return c, ImageDraw.Draw(c)
def typed(d, y, n, w=256, col=(50, 48, 50), f=None):
    f = f or F('mono', 11)
    for i in range(n):
        if i % 7 == 6: continue
        s = ''
        while len(s) < (30 if i % 7 != 5 else 14): s += R.choice(WORDS) + ' '
        d.text((24, y + i * 14), s[:32], font=f, fill=col)
def scrawl(d, x, y, w, col=(40, 50, 110), amp=4):
    pts = []; t = 0
    while t < w:
        pts.append((x + t, y + R.uniform(-amp, amp))); t += R.uniform(2, 5)
        if R.random() < .08: d.line(pts, fill=col, width=2) if len(pts) > 1 else None; pts = []; t += 8
    if len(pts) > 1: d.line(pts, fill=col, width=2)
c, d = sheet(); d.text((24, 22), 'MEMORANDUM', font=F('monob', 16), fill=(40, 40, 40)); typed(d, 60, 18); scrawl(d, 130, 320, 90); put('paper', 'doc', age(c), rough=.85)
c, d = sheet((236, 220, 190)); d.text((20, 16), 'YUH ABG  0412', font=F('monob', 15), fill=(40, 40, 40))
for i in range(18): d.text((18, 46 + i * 16), ' '.join(grp() for _ in range(5)), font=F('mono', 12), fill=(60, 50, 50))
d.rectangle([120, 300, 240, 336], outline=(170, 30, 30), width=3); ctext(d, (180, 318), 'MOST SECRET', F('sansb', 15), (170, 30, 30)); put('paper', 'cipher', age(c, 1.2), rough=.85)
c, d = sheet((226, 214, 180))
for i in range(8):
    for j in range(12):
        x, y = 16 + i * 28, 20 + j * 26; d.rectangle([x, y, x + 28, y + 26], outline=(110, 90, 70)); d.text((x + 2, y + 2), chr(0x4e00 + R.randrange(3000)), font=F('cjk', 13), fill=(40, 35, 30)); d.text((x + 3, y + 16), f'{R.randrange(10000):04}', font=F('mono', 9), fill=(60, 50, 40))
put('paper', 'codebook', age(c, 2.2), rough=.9)
c, d = sheet((238, 236, 228))
for i in range(16): d.line([(10, 40 + i * 19), (246, 40 + i * 19)], fill=(170, 190, 215)); scrawl(d, 24, 34 + i * 19, R.randint(120, 210))
put('paper', 'letter', age(c, .6), rough=.85)
c, d = sheet((205, 175, 120)); d.rectangle([60, 60, 196, 130], fill=(235, 230, 215), outline=(120, 100, 70)); ctext(d, (128, 82), 'FILE 2702', F('monob', 16), (40, 40, 40)); ctext(d, (128, 108), 'U-691', F('mono', 14), (40, 40, 40))
ctext(d, (128, 220), 'TOP SECRET', F('heavy', 30), (160, 35, 30)); put('paper', 'folder', age(c, 1.2), rough=.85)
c, d = sheet((230, 228, 220), 320, 400); ctext(d, (160, 30), 'The Daily Courier', F('serifb', 30), (30, 30, 30)); d.line([(12, 52), (308, 52)], fill=(30, 30, 30), width=3)
ctext(d, (160, 76), 'MARKETS IN TURMOIL', F('heavy', 24), (25, 25, 25)); c.paste(ImageOps.grayscale(art('coast')).resize((140, 110)).convert('RGB'), (16, 100))
for col in range(4):
    for y in range(100 if col > 1 else 220, 385, 7): d.line([(16 + col * 74, y), (16 + col * 74 + R.randint(55, 66), y)], fill=(120, 120, 120), width=3)
put('paper', 'news', age(c, .5, 1), rough=.9)
c, d = sheet((236, 228, 205), 512, 352)
for s in (0, 256):
    for i in range(24): d.line([(s + 28, 34 + i * 12), (s + 228 - (R.randint(0, 120) if i % 8 == 7 else 0), 34 + i * 12)], fill=(110, 105, 100), width=4)
a = arr(c); x = np.abs(np.arange(512) - 256) / 40; put('paper', 'openbook', img(a * (.6 + .4 * np.clip(x, 0, 1))[None, :, None]), rough=.85)
c, d = sheet((245, 245, 240))
for i in range(30): d.rectangle([0, i * 12, 256, i * 12 + 6], fill=(215, 232, 215)) if i % 2 else None; d.text((24, i * 12), ''.join(R.choice('0123456789ABCDEF  ') for _ in range(30)), font=F('mono', 10), fill=(70, 70, 90))
for i in range(0, 352, 16): d.ellipse([5, i + 4, 12, i + 11], fill=(150, 150, 150)); d.ellipse([244, i + 4, 251, i + 11], fill=(150, 150, 150))
put('paper', 'printout', c, rough=.85)

# ------------------------------------------------------------------ boards
def chalk(w=768, h=448, kind=0):
    c = Image.new('RGB', (w, h), (38, 52, 46)); a = arr(c) + (noise(w, h, 90)[..., None] - .4) * .08 + noise(w, h, 20)[..., None] * .03
    c = img(a); L = Image.new('L', (w, h)); d = ImageDraw.Draw(L)
    if kind == 0:
        nums = [18, 3, 27, 11, 18, 9, 22, 5, 14, 18, 30, 7, 11, 25, 3, 16, 18, 20, 9, 2, 27, 13, 18, 6, 24, 11, 29, 18, 5, 21]
        for i, n in enumerate(nums): d.text((40 + (i % 10) * 70, 40 + (i // 10) * 70), f'{n:02}', font=F('serifi', 44), fill=230)
        for i in range(16):
            hh = [120, 90, 80, 70, 60, 55, 50, 45, 40, 30, 28, 22, 20, 15, 12, 10][i]; d.rectangle([60 + i * 40, 410 - hh, 88 + i * 40, 410], outline=220, width=3)
    elif kind == 1:
        for i, s in enumerate(['zeta(s) = sum 1/n^s', 'AZURE = PUFFERFISH', '-> ARETHUSA', 'F(n) = F(n-1) + F(n-2)', 'p(x|y) = p(y|x)p(x)/p(y)']): d.text((40, 30 + i * 78), s, font=F('serifi', 40), fill=225)
        d.rectangle([30, 100, 470, 160], outline=220, width=3); d.ellipse([540, 250, 720, 410], outline=220, width=3); d.line([(560, 390), (700, 270)], fill=220, width=3)
    else:
        for i, (x, y) in enumerate([(384, 60), (180, 190), (384, 190), (590, 190), (110, 330), (250, 330), (520, 330), (660, 330)]):
            d.rectangle([x - 60, y - 28, x + 60, y + 28], outline=225, width=3); scrawl(d, x - 45, y, 90, 220)
            if 0 < i < 4: d.line([(384, 88), (x, y - 28)], fill=220, width=3)
            if i >= 4: d.line([(180 if i < 6 else 590, 218), (x, y - 28)], fill=220, width=3)
    m = arr(L.filter(ImageFilter.GaussianBlur(.8))) * (.55 + .5 * NR.random((h, w)))
    return img(arr(c) * (1 - m[..., None] * .85) + .85 * m[..., None] * .85)
put('paper', 'chalk', chalk(kind=0), rough=.9); put('paper', 'chalk2', chalk(kind=1), rough=.9); put('paper', 'chalk3', chalk(kind=2), rough=.9)
def white(w=768, h=448):
    c = img(np.ones((h, w, 3)) * .93 - noise(w, h, 80)[..., None] * .05); d = ImageDraw.Draw(c); B, Rd, K = (30, 60, 170), (190, 30, 30), (30, 30, 30)
    d.line([(60, 60), (60, 300), (330, 300)], fill=K, width=4); d.line([(60 + t * 2.6, 295 - math.exp(t / 22) * 2.4) for t in range(100)], fill=B, width=5)
    d.text((90, 70), 'growth', font=F('serifi', 30), fill=B)
    for i, (x, y) in enumerate([(450, 90), (650, 130), (520, 250), (680, 300)]):
        d.ellipse([x - 40, y - 30, x + 40, y + 30], outline=B, width=4); ctext(d, (x, y), ['MNL', 'CRG', 'MKT', 'QC'][i], F('sansb', 22), B)
    for a, b in [((490, 100), (610, 122)), ((470, 118), (505, 222)), ((560, 262), (640, 290))]: d.line([a, b], fill=K, width=4)
    d.rectangle([40, 330, 400, 425], outline=Rd, width=5); ctext(d, (220, 360), 'DO NOT ERASE', F('sansb', 34), Rd); ctext(d, (220, 402), '67 A8 3F 0C 91 E2', F('monob', 24), K)
    return c
put('paper', 'whiteboard', white(), rough=.25)
def cork(w=640, h=448):
    a = np.ones((h, w, 3)) * np.array([.62, .45, .28]) * (.8 + .4 * noise(w, h, 3)[..., None]); c = img(a); d = ImageDraw.Draw(c)
    docs = {n: im for n, im, _ in PAGES['paper'] + PAGES['maps']}
    for i in range(10):
        k = R.choice(['doc', 'cipher', 'letter', 'topo', 'folder', 'news']); s = docs[k].resize((120, 150) if k != 'topo' else (170, 120)).rotate(R.uniform(-8, 8), expand=True, fillcolor=(0, 0, 0))
        m = Image.new('L', (120, 150) if k != 'topo' else (170, 120), 255).rotate(0)
        x, y = min(w - s.width - 12, 20 + (i % 5) * 122 + R.randint(-10, 10)), 30 + (i // 5) * 210 + R.randint(-10, 20)
        mask = s.convert('L').point(lambda v: 255 if v > 5 else 0); c.paste((70, 50, 30), (x + 5, y + 6), mask); c.paste(s, (x, y), mask); d.ellipse([x + 55, y + 8, x + 67, y + 20], fill=(200, 30, 30))
    return c
put('paper', 'cork', cork(), rough=.9)

# ------------------------------------------------------------------ posters
def poster(bg, fg, acc, top, bot, motif, w=320, h=448):
    c = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(c)
    ctext(d, (w / 2, 50), top, fit(top, 'heavy', w - 40, 60), fg)
    for i, s in enumerate(bot.split('|')): ctext(d, (w / 2, h - 70 + i * 36), s, fit(s, 'heavy', w - 40, 34), fg)
    cx, cy = w / 2, h / 2 - 10
    if motif == 'lips':
        d.ellipse([cx - 120, cy - 120, cx + 120, cy + 120], fill=acc); d.chord([cx - 80, cy - 50, cx + 80, cy + 50], 0, 360, fill=(240, 230, 210)); d.line([(cx - 80, cy), (cx + 80, cy)], fill=bg, width=8); d.rounded_rectangle([cx - 14, cy - 110, cx + 14, cy + 110], 14, fill=fg)
    elif motif == 'mask':
        d.ellipse([cx - 90, cy - 120, cx + 90, cy + 100], fill=acc)
        for s in (-1, 1): d.ellipse([cx + s * 42 - 30, cy - 60, cx + s * 42 + 30, cy], fill=bg, outline=fg, width=6)
        d.rounded_rectangle([cx - 35, cy + 30, cx + 35, cy + 125], 12, fill=fg)
    elif motif == 'ship':
        d.rectangle([20, cy + 40, w - 20, cy + 120], fill=acc); d.polygon([(50, cy), (270, cy), (240, cy + 50), (80, cy + 50)], fill=fg); d.rectangle([120, cy - 50, 200, cy], fill=fg); d.rectangle([150, cy - 100, 175, cy - 50], fill=fg)
        for i in range(5): d.arc([30 + i * 55, cy + 70, 80 + i * 55, cy + 100], 180, 360, fill=bg, width=4)
    elif motif == 'eye':
        d.polygon([(cx, cy - 120), (cx + 130, cy + 110), (cx - 130, cy + 110)], outline=acc, width=8); d.ellipse([cx - 45, cy - 40, cx + 45, cy + 10], outline=fg, width=6); d.ellipse([cx - 14, cy - 29, cx + 14, cy - 1], fill=fg)
        for i in range(12): a = i * math.pi / 6; d.line([(cx + 70 * math.cos(a), cy - 15 + 60 * math.sin(a)), (cx + 100 * math.cos(a), cy - 15 + 85 * math.sin(a))], fill=acc, width=4)
    elif motif == 'chip':
        d.rectangle([cx - 70, cy - 70, cx + 70, cy + 70], fill=acc)
        for i in range(-60, 70, 20):
            for s in (-1, 1): d.line([(cx + s * 70, cy + i), (cx + s * 100, cy + i), (cx + s * 130, cy + i * 1.6)], fill=fg, width=4); d.line([(cx + i, cy + s * 70), (cx + i, cy + s * 110)], fill=fg, width=4)
    elif motif == 'fractal':
        y, x = np.mgrid[-1.2:1.2:240j, -2:1:260j]; z = 0; cc = x + 1j * y; n = np.zeros(cc.shape)
        for i in range(60): z = z * z + cc; n += np.abs(z) < 4; z = np.where(np.abs(z) < 4, z, 4)
        t = n / 60; a = np.stack([np.sin(t * 9) * .5 + .5, t, 1 - t], 2) * (n < 60)[..., None]; c.paste(img(a), (30, int(cy - 120)))
    elif motif == 'star':
        for i in range(24): a = i * math.pi / 12; d.polygon([(cx, cy), (cx + 140 * math.cos(a), cy + 140 * math.sin(a)), (cx + 140 * math.cos(a + .12), cy + 140 * math.sin(a + .12))], fill=acc)
        d.ellipse([cx - 60, cy - 60, cx + 60, cy + 60], fill=fg)
    return age(c, 1.0 if motif in ('lips', 'mask', 'ship', 'star') else .3)
put('paper', 'p_quiet', poster((225, 210, 175), (30, 30, 40), (170, 40, 35), 'KEEP QUIET', 'WALLS HAVE|EARS', 'lips'), rough=.8)
put('paper', 'p_mask', poster((40, 60, 90), (235, 225, 200), (120, 130, 90), 'BE READY', 'CARRY YOUR|GAS MASK', 'mask'), rough=.8)
put('paper', 'p_ship', poster((220, 200, 150), (25, 40, 70), (70, 110, 140), 'CONVOYS', 'KEEP THE|LIFELINE OPEN', 'ship'), rough=.8)
put('paper', 'p_dance', poster((150, 40, 40), (245, 230, 190), (220, 170, 60), 'DANCE', 'TONIGHT|ALL WELCOME', 'star'), rough=.8)
put('paper', 'p_ordo', poster((18, 18, 24), (230, 230, 230), (220, 170, 50), 'ORDO', 'TRUST THE|MATH', 'eye'), rough=.5)
put('paper', 'p_chip', poster((20, 40, 50), (120, 230, 160), (60, 70, 80), 'FINUX', 'FREE AS IN|FREEDOM', 'chip'), rough=.5)
put('paper', 'p_frac', poster((10, 10, 14), (230, 230, 230), (0, 0, 0), 'HACKERS', 'CONFERENCE|1996', 'fractal'), rough=.5)
def photoad(k, top, bot, w=448, h=320, col=(200, 50, 40)):
    c = ImageOps.fit(art(k), (w, h)); d = ImageDraw.Draw(c); d.rectangle([0, h - 80, w, h], fill=col); ctext(d, (w / 2, h - 52), top, fit(top, 'heavy', w - 30, 40), 'white'); ctext(d, (w / 2, h - 20), bot, F('sans', 20), 'white'); return c
put('paper', 'ad1', photoad('palm', 'VISIT THE ISLANDS', 'Seven thousand reasons to stay', col=(20, 110, 120)), rough=.4)
put('paper', 'ad2', photoad('seine', 'FLY PACIFIC', 'Nonstop to everywhere', col=(30, 50, 120)), rough=.4)
put('paper', 'ad3', photoad('tropic', 'KINAKUTA', 'Where tomorrow banks', col=(150, 110, 30)), rough=.4)

# ------------------------------------------------------------------ books
def spines(modern=False, w=1024, h=192, seed=0):
    r = random.Random(seed); c = Image.new('RGB', (w, h), (20, 14, 10)); d = ImageDraw.Draw(c)
    old = [(110, 30, 28), (40, 70, 50), (40, 50, 85), (100, 65, 35), (140, 110, 70), (60, 40, 30), (130, 50, 35), (70, 75, 60), (90, 30, 50)]
    new = [(150, 55, 45), (205, 195, 175), (45, 75, 115), (180, 145, 60), (40, 40, 45), (70, 110, 85), (110, 60, 100), (215, 212, 205), (170, 100, 50)]
    x = 0
    while x < w:
        col = r.choice(new if modern else old); run = r.choice([1, 1, 1, 2] if modern else [1, 1, 2, 3, 6]); bw = r.randint(16, 38); bh = r.randint(130, 186)
        for _ in range(run):
            k = r.uniform(.8, 1.15); cc = tuple(min(255, int(v * k)) for v in col); y = h - bh
            d.rectangle([x, y, x + bw - 2, h], fill=cc)
            if modern:
                d.rectangle([x, y + 10, x + bw - 2, y + 30], fill=r.choice(new)); d.rectangle([x + bw // 2 - 3, y + 45, x + bw // 2 + 2, h - 40], fill=(250, 250, 250) if sum(cc) < 450 else (30, 30, 30))
            else:
                g = (190, 155, 80)
                for yy in (12, 18, 60, bh - 30, bh - 22): d.line([(x + 2, y + yy), (x + bw - 4, y + yy)], fill=g, width=2)
                d.rectangle([x + 3, y + 24, x + bw - 5, y + 54], fill=(30, 22, 18) if r.random() < .6 else cc)
                for yy in (32, 40, 47): d.line([(x + 6, y + yy), (x + bw - 8, y + yy)], fill=g, width=2)
            x += bw
            if x >= w: break
        if r.random() < .12: x += r.randint(10, 40)
    a = arr(c); return img(a * (.85 + .25 * noise(w, h, 6)[..., None]))
put('paper', 'spines', spines(seed=1), rough=.6); put('paper', 'spines2', spines(seed=2), rough=.6); put('paper', 'spines3', spines(True, seed=3), rough=.5)

# ------------------------------------------------------------------ screens and machines
def screen(kind, w=384, h=288):
    c = Image.new('RGB', (w, h), (8, 12, 10)); d = ImageDraw.Draw(c); f = F('mono', 13)
    if kind in ('term', 'amber'):
        col = (90, 240, 120) if kind == 'term' else (255, 180, 60)
        lines = ['$ ssh tombstone', 'Last login: Thu Mar 21', '$ ordo -d mail.asc', 'decrypting stream...', 'From: root@eruditorum', 'Subject: Arethusa', ''] + [' '.join(f'{R.randrange(65536):04x}' for _ in range(8)) for _ in range(8)] + ['$ _']
        for i, s in enumerate(lines): d.text((14, 12 + i * 16), s, font=f, fill=col)
    elif kind == 'gui':
        d.rectangle([0, 0, w, h], fill=(0, 110, 120)); d.rectangle([0, h - 22, w, h], fill=(190, 190, 190))
        for (x, y, ww, hh, t) in [(20, 20, 230, 170, 'Plan Five'), (150, 80, 210, 160, 'Terminal')]:
            d.rectangle([x, y, x + ww, y + hh], fill=(240, 240, 240) if t[0] == 'P' else (10, 10, 10), outline=(120, 120, 120), width=3); d.rectangle([x, y, x + ww, y + 18], fill=(20, 40, 140)); d.text((x + 6, y + 2), t, font=F('sansb', 13), fill='white')
            for i in range(9):
                if t[0] == 'P': d.line([(x + 12, y + 32 + i * 14), (x + ww - R.randint(12, 80), y + 32 + i * 14)], fill=(90, 90, 90), width=3)
                else: d.text((x + 8, y + 24 + i * 14), ''.join(R.choice('01abcdef ') for _ in range(24)), font=F('mono', 12), fill=(200, 200, 200))
    elif kind == 'sheet':
        d.rectangle([0, 0, w, h], fill=(245, 245, 245)); d.rectangle([0, 0, w, 20], fill=(30, 90, 60))
        for i in range(6):
            for j in range(16): d.rectangle([i * 64, 20 + j * 16, i * 64 + 64, 36 + j * 16], outline=(190, 190, 190)); d.text((i * 64 + 6, 22 + j * 16), f'{R.randrange(99999)}', font=F('mono', 11), fill=(40, 40, 40))
        d.rectangle([150, 120, 370, 270], fill='white', outline=(60, 60, 60), width=2); d.line([(160 + t * 2, 260 - math.exp(t / 20) * 0.9) for t in range(100)], fill=(200, 40, 40), width=3)
    elif kind == 'net':
        d.rectangle([0, 0, w, h], fill=(6, 14, 30)); m = Image.new('L', (w, h)); drawgeo(ImageDraw.Draw(m), LAND, lambda lo, la: ((lo + 180) / 360 * w, (80 - la) / 140 * h * .7), 255)
        c.paste((20, 70, 110), (0, 0), m); d = ImageDraw.Draw(c)
        pts = [(R.uniform(40, w - 40), R.uniform(30, 150)) for _ in range(9)]
        for i in range(12): a, b = R.sample(pts, 2); d.arc([min(a[0], b[0]), min(a[1], b[1]) - 30, max(a[0], b[0]) + 1, max(a[1], b[1]) + 30], 180, 360, fill=(80, 220, 255), width=2)
        for p in pts: d.ellipse([p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4], fill=(255, 200, 80))
        for i in range(40): hh = R.randint(5, 60); d.rectangle([10 + i * 9, h - 10 - hh, 16 + i * 9, h - 10], fill=(60, 200, 140))
    elif kind == 'ghost':
        for i in range(16): d.text((20, 14 + i * 16), ''.join(R.choice('ETAOIN SHRDLU  ') for _ in range(40)), font=f, fill=(170, 190, 180))
        a = ndimage.gaussian_filter(arr(c), (0.6, 3, 0)) * 2.2 + NR.random((h, w, 1)) * .18; c = img(a)
    elif kind == 'tv':
        for i, col in enumerate([(190, 190, 190), (190, 190, 0), (0, 190, 190), (0, 190, 0), (190, 0, 190), (190, 0, 0), (0, 0, 190)]): d.rectangle([i * w / 7, 0, (i + 1) * w / 7, h * .7], fill=col)
        d.rectangle([0, h * .7, w, h], fill=(20, 20, 40))
    a = arr(c); y, x = np.mgrid[0:h, 0:w]; v = 1 - .35 * (((x / w - .5) ** 2 + (y / h - .5) ** 2) * 2); a = a * v[..., None] * (1 - .12 * (y % 3 == 0))[..., None]
    return img(a)
for k in 'term amber gui sheet net ghost tv'.split(): put('tech', 's_' + k, screen(k), rough=.15)

def rack(seed, w=256, h=768):
    r = random.Random(seed); c = Image.new('RGB', (w, h), (14, 15, 17)); d = ImageDraw.Draw(c); y = 8
    while y < h - 30:
        u = r.choice([1, 1, 2, 2, 4, 6]); hh = min(u * 22, h - 8 - y); t = r.random()
        base = r.choice([(52, 55, 60), (40, 42, 46), (150, 150, 145), (70, 75, 85), (30, 32, 36)])
        if t < .12: y += hh; continue
        d.rectangle([14, y + 1, w - 14, y + hh - 1], fill=base); d.line([(14, y + 1), (w - 14, y + 1)], fill=tuple(min(255, v + 40) for v in base))
        for s in (20, w - 24): d.rectangle([s, y + 5, s + 4, y + hh - 5], fill=(20, 20, 20))
        if t < .4:
            for i in range(24):
                for j in range(max(1, u)):
                    px, py = 34 + i * 8, y + 7 + j * 20
                    if py + 8 < y + hh: d.rectangle([px, py, px + 5, py + 7], fill=(10, 10, 10)); d.point((px + 2, py - 2), fill=(60, 255, 90) if r.random() < .7 else (255, 170, 30)); d.rectangle([px, py, px + 5, py + 4], fill=(60, 255, 90) if r.random() < .55 else (20, 40, 20))
        elif t < .75 and u > 1:
            n = 8 if u > 2 else 6
            for i in range(n):
                px = 34 + i * (188 // n); d.rectangle([px, y + 6, px + 188 // n - 4, y + hh - 6], fill=(25, 26, 28), outline=(80, 82, 86)); d.rectangle([px + 4, y + hh - 16, px + 12, y + hh - 9], fill=r.choice([(60, 255, 90), (60, 160, 255), (60, 255, 90), (255, 160, 30)]))
        else:
            for i in range(34, 170, 6): d.line([(i, y + 6), (i, y + hh - 6)], fill=(15, 15, 15), width=3)
            d.rectangle([180, y + 6, 220, min(y + hh - 6, y + 24)], fill=(40, 140, 200) if r.random() < .5 else (60, 180, 90))
        y += hh
    for i in range(r.randint(1, 3)):
        x0, y0 = r.randint(40, 210), r.randint(40, 400); col = r.choice([(40, 90, 200), (220, 180, 30), (200, 60, 40), (200, 200, 200)])
        d.line([(x0, y0), (x0 + r.randint(-20, 20), y0 + 60), (r.choice([10, w - 10]), y0 + 120)], fill=col, width=3, joint='curve')
    return c
for i in range(4): put('tech', f'rack{i}', rack(i), rough=.45)

def gauge(d, cx, cy, r, face=(225, 220, 200), ink=(20, 20, 20), rim=(150, 120, 60)):
    d.ellipse([cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6], fill=rim); d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=face)
    for i in range(41):
        a = math.radians(135 + i * 6.75); L = .78 if i % 5 == 0 else .88
        d.line([(cx + r * L * math.cos(a), cy + r * L * math.sin(a)), (cx + r * .95 * math.cos(a), cy + r * .95 * math.sin(a))], fill=ink, width=3 if i % 5 == 0 else 1)
    d.arc([cx - r * .9, cy - r * .9, cx + r * .9, cy + r * .9], -20, 45, fill=(190, 30, 30), width=5)
    a = math.radians(R.uniform(150, 380)); d.line([(cx, cy), (cx + r * .8 * math.cos(a), cy + r * .8 * math.sin(a))], fill=ink, width=4); d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=ink)
def panel(kind, w=768, h=512):
    bg = {'sub': (92, 100, 94), 'radio': (36, 38, 40), 'comp': (120, 124, 128), 'tab': (50, 52, 50)}[kind]
    c = img(np.ones((h, w, 3)) * np.array(bg) / 255 * (.9 + .2 * noise(w, h, 40)[..., None])); d = ImageDraw.Draw(c)
    d.rectangle([4, 4, w - 5, h - 5], outline=(20, 20, 20), width=4)
    for x in (16, w - 16):
        for y in (16, h - 16): d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=(160, 160, 160))
    if kind == 'sub':
        gauge(d, 170, 190, 130); gauge(d, 430, 130, 80); gauge(d, 630, 130, 80)
        for i in range(4): gauge(d, 390 + (i % 4) * 95 if i < 4 else 0, 300, 36)
        for i in range(8): x = 60 + i * 88; d.rectangle([x, 400, x + 50, 470], fill=(30, 30, 30)); d.line([(x + 25, 435), (x + 25, 410 if i % 3 else 460)], fill=(200, 200, 190), width=8); d.rectangle([x, 380, x + 50, 394], fill=(210, 200, 170))
        d.ellipse([560, 350, 580, 370], fill=(230, 40, 30))
    elif kind == 'radio':
        for j in range(3):
            y = 20 + j * 160; d.rectangle([24, y, w - 24, y + 150], fill=(48, 50, 52), outline=(15, 15, 15), width=3)
            d.rectangle([60, y + 25, 360, y + 85], fill=(220, 190, 120)); [d.line([(70 + i * 10, y + 60), (70 + i * 10, y + (40 if i % 5 == 0 else 50))], fill=(30, 20, 10), width=2) for i in range(29)]; d.line([(200 + j * 40, y + 28), (200 + j * 40, y + 82)], fill=(200, 20, 20), width=3)
            gauge(d, 450, y + 70, 45)
            for i in range(5): x = 90 + i * 130 if i < 3 else 560 + (i - 3) * 110; yy = y + 118 if i < 3 else y + 75; rr = 20 if i < 3 else 36; d.ellipse([x - rr, yy - rr, x + rr, yy + rr], fill=(15, 15, 15), outline=(110, 110, 110), width=2); d.line([(x, yy), (x + rr * .6, yy - rr * .6)], fill='white', width=3)
    elif kind == 'comp':
        for j in range(12):
            for i in range(32):
                x, y = 50 + i * 21, 40 + j * 22; on = R.random() < .4; d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(255, 170, 60) if on else (90, 50, 30), outline=(40, 40, 40))
        for i in range(32): x = 50 + i * 21; d.rectangle([x - 5, 320, x + 5, 350], fill=(30, 30, 30)); d.rectangle([x - 4, 322 + (i * 7 % 2) * 14, x + 4, 334 + (i * 7 % 2) * 14], fill=(220, 220, 210))
        for i in range(6): gauge(d, 100 + i * 115, 430, 45, rim=(60, 60, 60))
    else:
        for i in range(10):
            x = 40 + i * 70; d.rectangle([x, 40, x + 60, 100], fill=(15, 15, 15)); ctext(d, (x + 30, 70), f'{R.randrange(1000):03}', F('monob', 26), (230, 230, 220))
        d.rectangle([40, 140, w - 40, 470], fill=(25, 25, 25))
        for i in range(40):
            for j in range(18): d.ellipse([56 + i * 16.5, 156 + j * 17, 64 + i * 16.5, 164 + j * 17], fill=(120, 110, 90))
        for _ in range(26):
            a = (60 + R.randrange(40) * 16.5, 160 + R.randrange(18) * 17); b = (60 + R.randrange(40) * 16.5, 160 + R.randrange(18) * 17); m = ((a[0] + b[0]) / 2, max(a[1], b[1]) + 40)
            d.line([a, m, b], fill=R.choice([(180, 40, 30), (200, 170, 40), (50, 90, 170), (210, 210, 200)]), width=5, joint='curve')
    return age(c, .5)
for k in 'sub radio comp tab'.split(): put('tech', 'm_' + k, panel(k), rough=.5)
def drum(w=128):
    c = Image.new('RGB', (w, w), (30, 30, 30)); d = ImageDraw.Draw(c); d.ellipse([2, 2, w - 2, w - 2], fill=(235, 235, 235)); d.ellipse([22, 22, w - 22, w - 22], fill=(60, 55, 50))
    for i in range(26):
        a = i / 26 * math.tau; d.line([(64 + 44 * math.cos(a), 64 + 44 * math.sin(a)), (64 + 58 * math.cos(a), 64 + 58 * math.sin(a))], fill=(40, 40, 40), width=3)
    d.line([(64, 64), (64, 26)], fill=(230, 230, 230), width=5); d.ellipse([54, 54, 74, 74], fill=(180, 150, 80)); return c
put('tech', 'drum', drum(), rough=.4)
c = Image.new('RGB', (192, 192)); gauge(ImageDraw.Draw(c), 96, 96, 88); put('tech', 'gauge', c, rough=.2)
c = Image.new('RGB', (256, 256), (240, 238, 230)); d = ImageDraw.Draw(c)
for i in range(60): a = i / 60 * math.tau; L = 100 if i % 5 == 0 else 112; d.line([(128 + L * math.cos(a), 128 + L * math.sin(a)), (128 + 120 * math.cos(a), 128 + 120 * math.sin(a))], fill=(20, 20, 20), width=6 if i % 5 == 0 else 2)
d.line([(128, 128), (80, 90)], fill=(20, 20, 20), width=9); d.line([(128, 128), (215, 100)], fill=(20, 20, 20), width=6); put('tech', 'clock', c, rough=.3)
def keyboard(w=384, h=128):
    c = Image.new('RGB', (w, h), (150, 146, 136)); d = ImageDraw.Draw(c)
    for j in range(5):
        for i in range(15): d.rounded_rectangle([8 + i * 20, 10 + j * 22, 25 + i * 20, 29 + j * 22], 3, fill=(205, 200, 188) if 0 < i < 13 else (170, 166, 156))
        for i in range(3): d.rounded_rectangle([316 + i * 20, 10 + j * 22, 333 + i * 20, 29 + j * 22], 3, fill=(190, 186, 176))
    d.rounded_rectangle([68, 98, 208, 117], 3, fill=(205, 200, 188)); return c
put('tech', 'keys', keyboard(), rough=.5)

# ------------------------------------------------------------------ signs
def flights(w=768, h=384):
    c = Image.new('RGB', (w, h), (12, 16, 30)); d = ImageDraw.Draw(c); d.rectangle([0, 0, w, 48], fill=(230, 180, 30)); d.text((16, 8), 'DEPARTURES', font=F('heavy', 28), fill=(15, 15, 15))
    for i, (t, dst, g, s) in enumerate([('08:15', 'MANILA', 'A4', 'BOARDING'), ('08:40', 'TOKYO', 'B12', 'ON TIME'), ('09:05', 'KINAKUTA', 'A7', 'ON TIME'), ('09:30', 'SINGAPORE', 'C2', 'DELAYED'), ('10:10', 'SAN FRANCISCO', 'B3', 'ON TIME'), ('10:45', 'HONG KONG', 'A9', 'ON TIME'), ('11:20', 'SEATTLE', 'C5', 'ON TIME'), ('11:55', 'TAIPEI', 'B8', 'ON TIME')]):
        y = 60 + i * 40; f = F('monob', 26); d.line([(0, y + 36), (w, y + 36)], fill=(40, 45, 60), width=2)
        d.text((16, y + 4), t, font=f, fill=(255, 210, 80)); d.text((130, y + 4), dst, font=f, fill=(240, 240, 240)); d.text((420, y + 4), g, font=f, fill=(255, 210, 80)); d.text((540, y + 4), s, font=f, fill=(120, 230, 130) if s != 'DELAYED' else (255, 110, 90))
    return c
put('tech', 'flights', flights(), rough=.3)
def sign(s, bg, fg, w=512, h=96, font='heavy', arrow=False):
    c = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(c); d.rectangle([5, 5, w - 6, h - 6], outline=fg, width=2)
    ctext(d, (w / 2 + (20 if arrow else 0), h / 2), s, fit(s, font, w - (110 if arrow else 40), int(h * .55)), fg)
    if arrow: d.polygon([(24, h / 2), (56, h / 2 - 24), (56, h / 2 + 24)], fill=fg); d.rectangle([56, h / 2 - 8, 80, h / 2 + 8], fill=fg)
    return c
for k, s, bg, fg, *o in [('g_gates', 'GATES A1-A20', (25, 28, 35), (255, 205, 50), 'heavy', True), ('g_customs', 'CUSTOMS', (25, 28, 35), (255, 205, 50)), ('g_immig', 'IMMIGRATION', (25, 28, 35), (255, 205, 50)),
                         ('g_ocw', 'OVERSEAS WORKERS', (20, 80, 60), (255, 255, 255)), ('g_exit', 'EXIT', (20, 130, 60), (255, 255, 255)), ('g_recep', 'RECEPTION', (50, 30, 20), (215, 180, 110), 'serifb'),
                         ('g_secret', 'RESTRICTED AREA', (150, 30, 25), (245, 240, 230)), ('g_hut', 'HUT 8', (60, 70, 50), (235, 230, 215)), ('g_bar', 'BAR', (30, 20, 15), (220, 180, 100), 'serifb'),
                         ('g_epi', 'EPIPHYTE', (240, 240, 238), (30, 90, 70)), ('g_crypt', 'SYSTEMS CHAMBER', (30, 50, 80), (230, 240, 255)), ('g_jp', '寿司  酒処', (120, 25, 20), (245, 235, 215), 'cjk'),
                         ('g_visit', 'VISITORS', (220, 220, 210), (30, 30, 30)), ('g_ward', 'WARD C', (230, 230, 220), (30, 60, 50), 'serifb'), ('g_hard', 'HARD HATS REQUIRED', (230, 180, 30), (20, 20, 20)), ('g_cold', 'COLD STORAGE', (220, 225, 230), (30, 60, 110))]:
    put('tech', k, sign(s, bg, fg, font=o[0] if o else 'heavy', arrow=len(o) > 1), rough=.5)
def pigeon(w=512, h=256, mail=False):
    c = Image.new('RGB', (w, h), (90, 58, 36)); d = ImageDraw.Draw(c)
    for i in range(10):
        for j in range(5):
            x, y = 8 + i * 50, 8 + j * 48; d.rectangle([x, y, x + 42, y + 40], fill=(30, 20, 14))
            if mail: [d.rectangle([x + 3, y + 36 - k * 6, x + 39, y + 40 - k * 6], fill=R.choice([(230, 225, 210), (210, 190, 150), (200, 210, 220)])) for k in range(R.randint(0, 6))]
            elif R.random() < .7: d.line([(x + 21, y + 6), (x + 21, y + 24)], fill=(210, 170, 80), width=4); d.polygon([(x + 21, y + 20), (x + 30, y + 32), (x + 21, y + 38), (x + 12, y + 32)], fill=R.choice([(160, 40, 40), (40, 90, 60), (190, 150, 70)]))
    return age(c, .5)
put('tech', 'keyrack', pigeon(), rough=.6); put('tech', 'mail', pigeon(mail=True), rough=.8)
def xray(w=512, h=256):
    c = Image.new('L', (w, h), 20); d = ImageDraw.Draw(c); d.arc([40, -200, w - 40, 230], 20, 160, fill=90, width=70)
    for i in range(16):
        t = (i - 7.5) / 8; x = w / 2 + t * 200; y = 120 - t * t * 40; s = 10 + abs(t) * 6
        d.rounded_rectangle([x - s, y - 60, x + s, y - 6], 6, fill=200); d.rounded_rectangle([x - s, y + 6, x + s, y + 60 + (25 if abs(t) > .8 else 0)], 6, fill=210)
    a = ndimage.gaussian_filter(np.asarray(c).astype(np.float32) / 255, 3) + noise(w, h, 10) * .15; return img(np.stack([a * .85, a * .95, a], 2))
put('tech', 'xray', xray(), rough=.2)
def eyechart(w=192, h=320):
    c = Image.new('RGB', (w, h), (240, 240, 235)); d = ImageDraw.Draw(c); y = 40
    for i, s in enumerate(['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P', 'F E L O P Z D']): z = 70 / (1 + i * .8); ctext(d, (w / 2, y), s, F('serifb', z), (10, 10, 10)); y += z + 14
    return c
put('tech', 'eyechart', eyechart(), rough=.6)
def goods(kind, w=512, h=192):
    c = Image.new('RGB', (w, h), (25, 20, 18)); d = ImageDraw.Draw(c); x = 4
    while x < w - 20:
        if kind == 'bottles':
            bw = R.randint(26, 40); bh = R.randint(120, 180); col = R.choice([(40, 80, 40), (120, 70, 20), (150, 160, 150), (70, 20, 25), (160, 110, 40), (50, 60, 90)]); y = h - bh
            d.rounded_rectangle([x, y + bh * .35, x + bw - 4, h], 8, fill=col); d.rectangle([x + bw * .35, y, x + bw * .6, y + bh * .4], fill=col); d.rectangle([x + bw * .33, y, x + bw * .62, y + 14], fill=R.choice([(180, 150, 60), (150, 30, 30), (20, 20, 20)]))
            d.rectangle([x + 3, y + bh * .55, x + bw - 7, y + bh * .85], fill=R.choice([(230, 220, 190), (240, 240, 230), (30, 30, 30), (200, 160, 80)])); d.line([(x + 6, y + bh * .42), (x + 6, h - 8)], fill=tuple(min(255, v + 90) for v in col), width=3)
        else:
            bw = R.randint(40, 90); bh = R.randint(60, 180); col = R.choice([(200, 160, 40), (170, 50, 40), (60, 100, 150), (220, 215, 200), (160, 120, 80), (80, 120, 70)]); y = h - bh
            d.rectangle([x, y, x + bw - 4, h], fill=col); d.rectangle([x + 8, y + 12, x + bw - 12, y + bh * .5], fill=tuple(255 - v // 2 for v in col)); d.rectangle([x, y, x + bw - 4, h], outline=(30, 25, 20), width=2)
        x += bw + R.randint(0, 6)
    return age(c, .4)
put('tech', 'bottles', goods('bottles'), rough=.3); put('tech', 'goods', goods('goods'), rough=.7)
def misc(kind, w=256, h=256):
    c = Image.new('RGB', (w, h)); d = ImageDraw.Draw(c)
    if kind == 'chess':
        for i in range(8):
            for j in range(8): d.rectangle([i * 32, j * 32, i * 32 + 32, j * 32 + 32], fill=(220, 200, 160) if (i + j) % 2 else (110, 70, 40))
    elif kind == 'card':
        d.rectangle([0, 0, w, h], fill=(245, 245, 240)); ctext(d, (w / 2, h / 2), '♠', F('heavy', 150), (20, 20, 20)); d.text((14, 10), 'A', font=F('serifb', 50), fill=(20, 20, 20))
    elif kind == 'cardback':
        d.rectangle([0, 0, w, h], fill=(240, 240, 235)); d.rectangle([16, 16, w - 16, h - 16], fill=(150, 30, 40))
        for i in range(-h, w, 24): d.line([(i, 16), (i + h, h - 16)], fill=(200, 90, 90), width=2); d.line([(i + h, 16), (i, h - 16)], fill=(200, 90, 90), width=2)
        d.rectangle([0, 0, w, h], outline=(240, 240, 235), width=16)
    elif kind == 'cereal':
        d.rectangle([0, 0, w, h], fill=(240, 190, 30)); d.rectangle([0, 0, w, 90], fill=(30, 60, 150)); ctext(d, (w / 2, 45), 'CRUNCH', fit('CRUNCH', 'heavy', 220, 60), (250, 220, 60))
        d.chord([40, 120, 216, 240], 0, 180, fill=(240, 240, 240)); [d.rectangle([x, y, x + 18, y + 18], fill=(200, 130, 30), outline=(140, 80, 20)) for x, y in [(R.randint(60, 180), R.randint(120, 170)) for _ in range(30)]]
    elif kind == 'pizza':
        d.rectangle([0, 0, w, h], fill=(225, 215, 195)); d.ellipse([40, 40, 216, 216], outline=(180, 40, 30), width=10); ctext(d, (128, 128), 'PIZZA', F('heavy', 44), (180, 40, 30))
    elif kind == 'stencil':
        d.rectangle([0, 0, w, h], fill=(150, 118, 80)); [d.line([(0, y), (w, y)], fill=(90, 70, 45), width=3) for y in range(0, h, 64)]
        ctext(d, (128, 90), '2702', F('heavy', 70), (35, 30, 25)); ctext(d, (128, 170), 'THIS SIDE UP', F('heavy', 26), (35, 30, 25)); return age(c, 1.5)
    elif kind == 'carton':
        d.rectangle([0, 0, w, h], fill=(165, 128, 88)); d.rectangle([110, 0, 146, h], fill=(190, 160, 120)); d.rectangle([160, 150, 235, 220], fill=(235, 235, 230)); [d.line([(168 + i * 4, 190), (168 + i * 4, 212)], fill=(20, 20, 20), width=R.randint(1, 3)) for i in range(15)]; return age(c, .6)
    elif kind == 'darts':
        d.rectangle([0, 0, w, h], fill=(20, 20, 20))
        for i in range(20):
            for r, a, b in [(110, (20, 20, 20), (225, 210, 170)), (110, (180, 30, 30), (30, 120, 60)), (100, (20, 20, 20), (225, 210, 170)), (66, (180, 30, 30), (30, 120, 60)), (58, (20, 20, 20), (225, 210, 170))]: d.pieslice([128 - r, 128 - r, 128 + r, 128 + r], i * 18, i * 18 + 18, fill=a if i % 2 else b)
        d.ellipse([116, 116, 140, 140], fill=(30, 120, 60)); d.ellipse([122, 122, 134, 134], fill=(180, 30, 30))
    elif kind == 'menu':
        d.rectangle([0, 0, w, h], fill=(235, 225, 200))
        for i in range(6):
            for j, ch in enumerate(R.choice(['刺身盛り', '日本酒', '焼き鳥', '天ぷら', '枝豆', '味噌汁', '麦酒'])): d.text((215 - i * 40, 20 + j * 40), ch, font=F('cjk', 32), fill=(30, 25, 20))
        return age(c, 1)
    elif kind == 'tally':
        d.rectangle([0, 0, w, h], fill=(120, 118, 110))
        for g in range(9):
            x, y = 20 + (g % 3) * 80, 30 + (g // 3) * 75
            for i in range(4): d.line([(x + i * 12, y), (x + i * 12 + R.randint(-3, 3), y + 50)], fill=(50, 48, 45), width=4)
            d.line([(x - 8, y + 40), (x + 48, y + 10)], fill=(50, 48, 45), width=4)
        return age(c, 1)
    elif kind == 'vent':
        d.rectangle([0, 0, w, h], fill=(150, 152, 150)); [d.rectangle([16, y, w - 16, y + 10], fill=(30, 30, 32)) for y in range(20, h - 20, 20)]
    elif kind == 'perf':
        d.rectangle([0, 0, w, h], fill=(150, 155, 160)); d.rectangle([0, 0, w - 1, h - 1], outline=(70, 72, 75), width=4)
        for i in range(12):
            for j in range(12): d.ellipse([20 + i * 19, 20 + j * 19, 30 + i * 19, 30 + j * 19], fill=(25, 27, 30))
    elif kind == 'hazard':
        d.rectangle([0, 0, w, h], fill=(220, 170, 20)); [d.polygon([(i, 0), (i + 40, 0), (i + 40 + h, h), (i + h, h)], fill=(25, 25, 25)) for i in range(-h, w, 80)]; return age(c, 1)
    elif kind == 'label':
        d.rectangle([0, 0, w, h], fill=(225, 215, 185)); d.rectangle([10, 10, w - 10, h - 10], outline=(120, 30, 30), width=6); ctext(d, (128, 100), 'RESERVE', F('serifb', 44), (60, 30, 20)); ctext(d, (128, 160), '1938', F('serifi', 36), (60, 30, 20))
    elif kind == 'pages':
        d.rectangle([0, 0, w, h], fill=(215, 205, 180)); [d.line([(0, y), (w, y)], fill=(180, 170, 145)) for y in range(0, h, 4)]
    return c
for k in 'chess card cardback cereal pizza stencil carton darts menu tally vent perf hazard label pages'.split(): put('tech', k, misc(k), 192, .6)

# ------------------------------------------------------------------ pack
S, PAD = 2048, 6
index = {}
for page, items in PAGES.items():
    scale = 1.0
    while True:
        occ = []; placed = []; x = y = rowh = 0; ok = True
        # skyline-free shelf packer on a grid
        G = 8; grid = np.zeros((S // G, S // G), bool)
        for name, im, rough in sorted(items, key=lambda t: -t[1].height * 4096 - t[1].width):
            w, h = max(8, int(im.width * scale)), max(8, int(im.height * scale)); gw, gh = -(-(w + 2 * PAD) // G), -(-(h + 2 * PAD) // G)
            cs = np.pad(grid.cumsum(0).cumsum(1), ((1, 0), (1, 0))); n = S // G
            if gw > n or gh > n: ok = False; break
            tot = cs[gh:, gw:] - cs[:-gh, gw:] - cs[gh:, :-gw] + cs[:-gh, :-gw]; free = np.argwhere(tot == 0)
            if not len(free): ok = False; break
            gy, gx = free[0]; grid[gy:gy + gh, gx:gx + gw] = True; placed.append((name, im, rough, gx * G + PAD, gy * G + PAD, w, h))
        if ok: break
        scale *= .96
    A = np.zeros((S, S, 3), np.uint8) + 90; M = np.zeros((S // 4, S // 4), np.uint8) + 160
    for name, im, rough, x, y, w, h in placed:
        a = np.asarray(im.resize((w, h), Image.LANCZOS)); A[y - PAD:y + h + PAD, x - PAD:x + w + PAD] = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
        M[(y - PAD) // 4:(y + h + PAD) // 4, (x - PAD) // 4:(x + w + PAD) // 4] = int(rough * 255)
        index[name] = [page, round((x + 1) / S, 5), round((y + 1) / S, 5), round((x + w - 1) / S, 5), round((y + h - 1) / S, 5), round(w / h, 3)]
    Image.fromarray(A).save(f'{out}/{page}.webp', quality=80, method=6); Image.fromarray(M).convert('RGB').save(f'{out}/{page}_r.webp', quality=70)
    print(page, len(items), f'scale {scale:.2f}', os.path.getsize(f'{out}/{page}.webp') // 1024, 'KB')
with open(man, 'w') as f:
    f.write('// Generated by tests/cryptonomicon/art/rooms_atlas.py: name -> [page, u0, v0, u1, v1, aspect]\nexport const ATLAS = {\n')
    f.write(',\n'.join(f'  {k}: {json.dumps(v, separators=(",", ":"))}' for k, v in index.items()) + '\n};\n')
