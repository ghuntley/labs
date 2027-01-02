"""Pictures, screens, signs and window views for the interiors.
python interiors_art.py SRC FONTS [name ...]
SRC holds the generated source images (see the credits in the interiors log); FONTS holds OFL fonts
(Ma Shan Zheng, Zhi Mang Xing, Long Cang, ZCOOL XiaoWei, Noto Sans SC, Noto Serif SC, Caveat) and
land.geojson from Natural Earth (public domain). Writes assets/interiors/*.webp and js/gfx/interiors_index.js."""
import sys, os, io, json, math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps, ImageEnhance, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/three-body-problem')
OUT = os.path.join(GAME, 'assets/interiors')
SRC, FONTS = sys.argv[1], sys.argv[2]
ONLY = set(sys.argv[3:])
os.makedirs(OUT, exist_ok=True)
INDEX = os.path.join(GAME, 'js/gfx/interiors_index.js')
REG = {}


def art(name, **o):
    def deco(f):
        REG[name] = (f, o); return f
    return deco


_fc = {}
SYS = {'sans': '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', 'sansb': '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
       'serif': '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf', 'serifb': '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
       'serifi': '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf', 'mono': '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
       'monob': '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 'dj': '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
       'brush': 'MaShanZheng-Regular.ttf', 'cursive': 'ZhiMangXing-Regular.ttf', 'hand': 'LongCang-Regular.ttf', 'xw': 'ZCOOLXiaoWei-Regular.ttf',
       'zh': 'NotoSansSC.ttf', 'zhb': 'NotoSansSC.ttf', 'song': 'NotoSerifSC.ttf', 'songb': 'NotoSerifSC.ttf', 'pen': 'Caveat.ttf'}


def F(k, s):
    s = max(6, int(s)); key = (k, s)
    if key not in _fc:
        p = SYS[k]; f = ImageFont.truetype(p if p.startswith('/') else os.path.join(FONTS, p), s)
        if k in ('zh', 'zhb', 'song', 'songb', 'pen'):
            try: f.set_variation_by_axes([{'zh': 400, 'zhb': 800, 'song': 450, 'songb': 900, 'pen': 600}[k]])
            except Exception: pass
        _fc[key] = f
    return _fc[key]


def src(n): return Image.open(os.path.join(SRC, n + '.jpg')).convert('RGB')
def fit(im, w, h, c=(.5, .5)): return ImageOps.fit(im, (w, h), Image.LANCZOS, centering=c)
def arr(im): return np.asarray(im).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def noise(w, h, scale, seed=0, oct=4):
    r = np.random.default_rng(seed); acc = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for o in range(oct):
        gw, gh = max(2, int(w / scale * 2 ** o)), max(2, int(h / scale * 2 ** o))
        acc += cv2.resize(r.random((gh, gw)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) * amp; tot += amp; amp *= .5
    return acc / tot


def grain(im, amt=.03, seed=0):
    a = arr(im); r = np.random.default_rng(seed); a[..., :3] += (r.random(a.shape[:2])[..., None] - .5) * amt; return img(a)


def age(im, k=.5, seed=0, folds=0):
    """Yellowing, foxing, edge darkening and creases."""
    a = arr(im); h, w = a.shape[:2]
    n = noise(w, h, w / 4, seed); y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    e = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / (min(w, h) * .12)
    d = (1 - np.clip(e, 0, 1)) ** 2 * .35 + (n - .5) * .35
    tint = np.array([.80, .68, .48], np.float32)
    a[..., :3] = a[..., :3] * (1 - np.clip(d, -.1, 1)[..., None] * k * (1.6 - tint))
    if folds:
        for i in range(1, folds + 1):
            cx = int(w * i / (folds + 1)); a[:, cx - 1:cx + 1, :3] *= .82; a[:, cx + 1:cx + 3, :3] *= 1.06
        cy = h // 2; a[cy - 1:cy + 1, :, :3] *= .82; a[cy + 1:cy + 3, :, :3] *= 1.06
    return grain(img(a), .04 * k + .01, seed)


def glow(im, r=6, k=.6):
    b = im.filter(ImageFilter.GaussianBlur(r)); return ImageChops.add(im, ImageEnhance.Brightness(b).enhance(k))


def scan(im, k=.12, step=3):
    a = arr(im); a[::step] *= 1 - k
    h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    v = 1 - .25 * (((x / w - .5) * 2) ** 2 + ((y / h - .5) * 2) ** 2) / 2
    return img(a * v[..., None])


def T(d, xy, s, k='sans', size=20, fill='#fff', anchor='la', **kw): d.text(xy, s, font=F(k, size), fill=fill, anchor=anchor, **kw)


def VT(d, x, y, s, k='brush', size=60, fill='#111', gap=1.1):
    for i, ch in enumerate(s): d.text((x, y + i * size * gap), ch, font=F(k, size), fill=fill, anchor='mt')


def seal(im, x, y, s, ch='印'):
    d = ImageDraw.Draw(im); d.rectangle([x, y, x + s, y + s], fill='#a8231c'); d.rectangle([x + 3, y + 3, x + s - 3, y + s - 3], outline='#e8d8c0', width=2)
    T(d, (x + s / 2, y + s / 2), ch, 'songb', s * .62, '#f0e0c8', 'mm')


# ---------------------------------------------------------------- source material
def ev(i):
    im = src('a_evidence'); w, h = im.size; c, r = i % 3, (i // 3) % 2
    return im.crop((c * w // 3 + 8, r * h // 2 + 8, (c + 1) * w // 3 - 8, (r + 1) * h // 2 - 8))


_tb = {}
def three_body(seed=0, n=6000, dt=.003):
    seed = [14, 40, 51, 13, 28][seed % 5]  # starts that stay bound for the whole run
    if seed not in _tb:
        r = np.random.default_rng(seed)
        P = np.array([[1, 0], [-.5, .87], [-.5, -.87]]) + r.normal(0, .1, (3, 2)); V = np.stack([-P[:, 1], P[:, 0]], 1) * .5 + r.normal(0, .1, (3, 2))
        V -= V.mean(0); P -= P.mean(0); out = []
        for _ in range(6000):
            D = P[None] - P[:, None]; q = (D ** 2).sum(-1) + .05; A = (D / q[..., None] ** 1.5).sum(1)
            V += A * dt; P = P + V * dt; out.append(P.copy())
        _tb[seed] = np.array(out)
    return _tb[seed][:n]


_geo = None
def countries():
    global _geo
    if _geo is None:
        _geo = []
        for f in json.load(open(os.path.join(FONTS, 'land.geojson')))['features']:
            g = f['geometry']; polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
            for p in polys: _geo.append((f['properties'].get('ADM0_A3', ''), p[0]))
    return _geo


def world(w, h, sea, land, coast, border=None, lon0=150, lat=(-58, 82), lw=1, hi=None, grat=None):
    """Equirectangular map centred on lon0, as Chinese maps are."""
    S = 2; im = Image.new('RGB', (w * S, h * S), sea); d = ImageDraw.Draw(im)
    def pr(lo, la):
        x = ((lo - lon0 + 180) % 360) / 360 * w * S; return (x, (lat[1] - la) / (lat[1] - lat[0]) * h * S)
    shapes = []
    if grat:
        for lo in range(-180, 180, 30): x = pr(lo, 0)[0]; d.line([x, 0, x, h * S], fill=grat, width=2)
        for la in range(-30, 90, 30): y = pr(0, la)[1]; d.line([0, y, w * S, y], fill=grat, width=2)
    for code, ring in countries():
        pts = [pr(*p[:2]) for p in ring]; xs = [p[0] for p in pts]
        if max(xs) - min(xs) > w * S / 2:
            for off in (0, -w * S, w * S): shapes.append((code, [((x if x > w * S / 2 else x + w * S) + off, y) for x, y in pts]))
        else: shapes.append((code, pts))
    for code, pts in shapes: d.polygon(pts, fill=(hi or {}).get(code, land), outline=coast)
    if border:
        for code, pts in shapes: d.line(pts, fill=border, width=lw)
    im = im.resize((w, h), Image.LANCZOS)
    return im, (lambda lo, la: tuple(v / S for v in pr(lo, la)))


CITIES = [(116.4, 39.9), (-74, 40.7), (-0.1, 51.5), (37.6, 55.7), (2.35, 48.85), (139.7, 35.7), (-122.4, 37.8), (13.4, 52.5), (72.9, 19.1), (151.2, -33.9), (-46.6, -23.5),
          (31.2, 30), (103.8, 1.35), (-118.2, 34), (121.5, 31.2), (6.1, 46.2), (-71, 42.4), (87.6, 43.8), (-66.7, 18.3), (-70.7, -23), (18.4, -33.9), (127, 37.5), (28, -26.2), (-99.1, 19.4)]


# ---------------------------------------------------------------- window views
for _v in ['city', 'citynight', 'compound', 'compoundnight', 'hutong', 'works', 'peak', 'camp', 'street', 'lake', 'dishes', 'ridges', 'garden']:
    art('v_' + _v, q=80)((lambda v: lambda: fit(src('v_' + v), 1280, 720))(_v))


# ---------------------------------------------------------------- paintings
def plain(name, s, w, h, c=(.5, .5), **o): art(name, **o)(lambda: fit(src(s), w, h, c))


plain('land0', 'a_land', 1024, 683, (.6, .5)); plain('land1', 'a_land2', 768, 512); plain('land2', 'a_art3', 768, 512)
plain('mended0', 'a_mended', 768, 576); plain('mended1', 'a_mended2', 768, 576)
plain('art0', 'a_art', 512, 640); plain('art1', 'a_art2', 512, 640); plain('art2', 'a_art3', 512, 640, (.62, .5)); plain('art3', 'a_nianhua', 512, 640)
plain('rug0', 'a_rug', 1024, 680); plain('rug1', 'a_rug2', 1024, 680); plain('kids0', 'a_kids', 1024, 512)
plain('books0', 'a_books', 768, 768); plain('files0', 'a_files', 768, 768); plain('bar0', 'a_bar', 1024, 768); plain('mural0', 'a_mural', 1280, 720)
plain('frenzy0', 'a_board', 1280, 640); plain('rose0', 'a_rose', 1024, 1024)


@art('stained0')
def _():
    im = src('a_stained'); a = arr(im).mean(2); xs = np.where(a.mean(0) > .06)[0]; ys = np.where(a.mean(1) > .04)[0]
    return im.crop((max(0, int(xs[0]) - 10), max(0, int(ys[0]) - 10), min(im.width, int(xs[-1]) + 10), min(im.height, int(ys[-1]) + 10))).resize((384, 1024), Image.LANCZOS)


def mount(inner, w=384, h=1024, silk=(122, 108, 84), top=150, bot=100, side=34, seed=0):
    a = np.ones((h, w, 3), np.float32) * np.array(silk, np.float32) / 255
    y, x = np.mgrid[0:h, 0:w]; a *= (1 + .06 * (((x // 6 + y // 6) % 2) * 2 - 1) * (((x + y) % 24) < 12))[..., None]
    a *= (.92 + .16 * noise(w, h, 60, seed))[..., None]
    im = img(a); d = ImageDraw.Draw(im)
    d.rectangle([side - 6, top - 6, w - side + 5, h - bot + 5], fill=tuple(int(c * .6) for c in silk))
    im.paste(fit(inner, w - side * 2, h - top - bot), (side, top))
    for fx in (.36, .64): d.rectangle([w * fx - 5, 0, w * fx + 5, top - 8], fill=tuple(min(255, int(c * 1.25)) for c in silk))
    return im


@art('ink0')
def _():
    im = src('a_ink'); d = ImageDraw.Draw(im); VT(d, 640, 70, '山静日长', 'brush', 46, '#222'); VT(d, 590, 90, '云深不知处', 'cursive', 34, '#333'); seal(im, 622, 290, 34, '静')
    return age(mount(im), .5, 1)


@art('ink1')
def _():
    im = src('a_ink2'); d = ImageDraw.Draw(im); VT(d, 90, 80, '清风徐来', 'brush', 50, '#222'); seal(im, 72, 320, 34, '竹')
    return age(mount(im, silk=(92, 104, 100), seed=2), .5, 2)


def callig(text, sub, silk, seed, font='brush'):
    w, h = 316, 774; im = Image.new('RGB', (w, h), '#e6dcc4'); d = ImageDraw.Draw(im); n = len(text); s = min(190, 640 / n)
    VT(d, w / 2 + 20, 50 + (640 - s * n) / 2, text, font, s, '#16130f', 1.0); VT(d, 34, 420, sub, 'cursive', 30, '#2a2620'); seal(im, 18, 440 + len(sub) * 33, 32, '心')
    return age(mount(im, silk=silk, seed=seed), .6, seed)


art('callig0')(lambda: callig('宁静致远', '癸未年秋月', (110, 84, 70), 3))
art('callig1')(lambda: callig('厚德载物', '书于清华园', (84, 96, 110), 4))
art('callig2')(lambda: callig('天道酬勤', '己未年春日', (120, 104, 76), 5, 'cursive'))


@art('game0')
def _():
    im = fit(src('a_game'), 768, 1024); a = arr(im); g = np.clip((np.arange(1024) - 700) / 200, 0, 1)[:, None, None] * .8
    im = img(a * (1 - g)); d = ImageDraw.Draw(im)
    T(d, (384, 860), '三 体', 'songb', 120, '#f0d8a8', 'mm'); T(d, (384, 960), 'T H R E E   B O D Y', 'serif', 40, '#c8a878', 'mm')
    return im


@art('photo0')
def _():
    bg = fit(src('a_mesh'), 640, 800).convert('L'); bg = ImageEnhance.Brightness(bg).enhance(1.1)
    fig = Image.open(os.path.join(SRC, 'fig0.png')).convert('RGBA')
    g = ImageOps.autocontrast(fig.convert('L'), cutoff=2); g = ImageEnhance.Contrast(g).enhance(1.25)
    al = fig.split()[3].filter(ImageFilter.GaussianBlur(1.5))
    g = g.resize((600, 750), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2)); al = al.resize((600, 750))
    bg.paste(g, (20, 90), al)
    a = arr(bg); y, x = np.mgrid[0:800, 0:640] / np.array([800, 640])[:, None, None]
    a = a * (1 - .5 * ((x - .5) ** 2 + (y - .5) ** 2)) ; a = .08 + a * .85
    r = np.random.default_rng(3); a += cv2.GaussianBlur(r.normal(0, .07, a.shape).astype(np.float32), (0, 0), .8)
    rgb = np.stack([a * 1.0, a * .97, a * .9], -1); im = img(rgb)
    out = Image.new('RGB', (640, 800), '#ddd6c6'); out.paste(im.resize((584, 730), Image.LANCZOS), (28, 28)); return age(out, .5, 7)


def negative(s, text, curve=0, seed=0):
    w, h = 768, 512; im = Image.new('RGB', (w, h), '#1c120c'); d = ImageDraw.Draw(im)
    for i in range(16):
        for y in (22, h - 50): d.rounded_rectangle([12 + i * 48, y, 40 + i * 48, y + 28], 5, fill='#f4ead8')
    g = arr(fit(src(s), 700, 380).convert('L')); g = 1 - g; g = .12 + g * .8
    fr = img(np.stack([g * 1.0, g * .93, g * .82], -1)); im.paste(fr, (34, 66))
    T(d, (60, 4), 'ILFORD  HP5', 'monob', 14, '#c8b090'); T(d, (600, 4), f'{[2, 16, 36][seed]}', 'monob', 14, '#c8b090')
    # digits take the opposite tone of what lies behind them
    m = Image.new('L', (w, h), 0); md = ImageDraw.Draw(m); f = F('monob', 78); tw = md.textlength(text, font=f); x = (w - tw) / 2
    for i, ch in enumerate(text):
        t = i / (len(text) - 1) - .5; md.text((x, h / 2 + curve * (t * 260 + 30 * math.sin(t * 5))), ch, font=f, fill=255, anchor='lm'); x += tw / len(text)
    a = arr(im); M = arr(m)[..., None]; L = cv2.GaussianBlur(a.mean(2), (0, 0), 14)[..., None]
    col = np.where(L > .55, .05, 1.0); return img(a * (1 - M) + col * M)


art('neg0')(lambda: negative('n1', '1199:49:33', 0, 0)); art('neg1')(lambda: negative('n2', '1197:21:08', -.8, 1)); art('neg2')(lambda: negative('n3', '1194:16:37', 0, 2))


# ---------------------------------------------------------------- screens
def panel(d, box, title, col='#4aa8e8', bg='#0a1622'):
    x0, y0, x1, y1 = box; d.rectangle(box, fill=bg, outline='#1e3a52', width=2); d.rectangle([x0, y0, x1, y0 + 26], fill='#13293e'); d.rectangle([x0, y0, x0 + 5, y0 + 26], fill=col)
    T(d, (x0 + 14, y0 + 13), title, 'zh', 16, '#b8d8f0', 'lm')


def rows(d, R, x, y, w, n, col='#7fb4d8', step=20, words=None):
    words = words or ['CERN', 'FNAL', 'KEK', 'DESY', 'IHEP', 'BNL', 'SLAC', 'JINR', 'LHC-B', 'ATLAS', 'RHIC', 'BEPC']
    for i in range(n):
        c = '#ff6a50' if R.random() < .18 else col
        T(d, (x, y + i * step), R.choice(words), 'mono', 14, c); T(d, (x + w * .42, y + i * step), f'{R.uniform(0, 99):6.2f}', 'mono', 14, c)
        bw = R.uniform(.1, 1) * w * .28; d.rectangle([x + w * .7, y + i * step + 4, x + w * .7 + bw, y + i * step + 12], fill=c)


def plot(d, box, f, col, lw=2, grid='#16304a'):
    x0, y0, x1, y1 = box
    for i in range(1, 8): d.line([x0 + (x1 - x0) * i / 8, y0, x0 + (x1 - x0) * i / 8, y1], fill=grid)
    for i in range(1, 5): d.line([x0, y0 + (y1 - y0) * i / 5, x1, y0 + (y1 - y0) * i / 5], fill=grid)
    d.rectangle(box, outline=grid, width=2)
    d.line([(x0 + i, y1 - (y1 - y0) * min(1, max(0, f(i / (x1 - x0))))) for i in range(0, int(x1 - x0), 2)], fill=col, width=lw)


def header(d, w, zh, en, col='#4aa8e8'):
    d.rectangle([0, 0, w, 44], fill='#0e2032'); d.line([0, 44, w, 44], fill=col, width=2)
    T(d, (18, 22), zh, 'zhb', 24, '#d8ecff', 'lm'); T(d, (18 + 26 * len(zh) + 20, 24), en, 'mono', 16, '#6a9ac0', 'lm'); T(d, (w - 18, 22), 'UTC+8  03:42:17', 'mono', 18, '#9cc8e8', 'rm')


@art('world0', q=82)
def _():
    W, H = 1600, 800; R = random.Random(4); im = Image.new('RGB', (W, H), '#050b12'); d = ImageDraw.Draw(im); header(d, W, '全球态势', 'GLOBAL SITUATION / FRONTIERS')
    mw, mh = 1180, 640; m, pr = world(mw, mh, '#07131f', '#16344c', '#3f86b8', '#24506e', hi={'CHN': '#1f4a66'})
    md = ImageDraw.Draw(m, 'RGBA')
    for lo in range(-180, 180, 15): x = pr(lo, 0)[0]; md.line([x, 0, x, mh], fill=(80, 150, 200, 28))
    for la in range(-45, 90, 15): y = pr(0, la)[1]; md.line([0, y, mw, y], fill=(80, 150, 200, 28))
    P = [pr(*c) for c in CITIES]
    for i in range(1, len(P)):
        a, b = P[0] if i % 2 else R.choice(P), P[i]
        if abs(a[0] - b[0]) > 700: continue
        mx, my = (a[0] + b[0]) / 2, min(a[1], b[1]) - abs(a[0] - b[0]) * .25
        md.line([((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * mx + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * my + t * t * b[1]) for t in np.linspace(0, 1, 30)], fill=(120, 210, 255, 110), width=2)
    for i, (x, y) in enumerate(P):
        c = (255, 80, 60) if i % 3 == 0 else (255, 190, 80)
        md.ellipse([x - 5, y - 5, x + 5, y + 5], fill=c + (255,)); md.ellipse([x - 12, y - 12, x + 12, y + 12], outline=c + (150,), width=2)
        if i % 4 == 0: md.ellipse([x - 22, y - 22, x + 22, y + 22], outline=c + (70,), width=2)
    for i, n in [(0, 'BEIJING'), (1, 'NEW YORK'), (2, 'LONDON'), (3, 'MOSCOW'), (9, 'SYDNEY'), (10, 'SAO PAULO'), (18, 'ARECIBO'), (19, 'ATACAMA')]:
        T(md, (P[i][0] + 14, P[i][1] - 10), n, 'mono', 14, '#cfe8ff')
    im.paste(glow(m, 5, .5), (10, 56)); d.rectangle([10, 56, 10 + mw, 56 + mh], outline='#1e3a52', width=2)
    panel(d, (1200, 56, 1590, 330), '对撞实验异常  COLLIDER ANOMALIES'); rows(d, R, 1214, 96, 360, 11)
    panel(d, (1200, 340, 1590, 520), '事件统计  INCIDENTS'); plot(d, (1214, 380, 1576, 506), lambda t: .1 + .8 * t ** 2.5 + .05 * math.sin(t * 40), '#ff7a50')
    panel(d, (1200, 530, 1590, 790), '科学边界  MEMBERS')
    for i in range(48):
        x, y = 1220 + (i % 12) * 30, 572 + (i // 12) * 30; d.rectangle([x, y, x + 22, y + 22], fill='#d8483a' if R.random() < .3 else '#2a6a98')
    T(d, (1214, 710), 'ACTIVE  1,284', 'monob', 22, '#cfe8ff'); T(d, (1214, 748), 'FLAGGED    72', 'monob', 22, '#ff7a60')
    for i in range(6):
        x = 10 + i * 198; d.rectangle([x, 706, x + 190, 790], fill='#0a1622', outline='#1e3a52', width=2)
        T(d, (x + 12, 716), ['NODES', 'LINKS', 'ALERTS', 'UPTIME', 'SECTOR', 'STATUS'][i], 'mono', 14, '#6a9ac0'); T(d, (x + 12, 740), ['24', '318', '07', '61:12', 'N-04', 'AMBER'][i], 'monob', 30, '#ffb050' if i in (2, 5) else '#cfe8ff')
    return scan(im, .08)


@art('world1')
def _():  # ETO network
    W, H = 1600, 800; R = random.Random(9); im = Image.new('RGB', (W, H), '#07090c'); d = ImageDraw.Draw(im); header(d, W, '组织网络分析', 'ETO NETWORK / 3BODY.NET', '#e0a040')
    mw, mh = 1100, 730; m, pr = world(mw, mh, '#0a0e12', '#1c2428', '#56666c', '#2c383c'); md = ImageDraw.Draw(m, 'RGBA')
    cols = [(235, 70, 55), (80, 150, 255), (90, 210, 130)]; P = [pr(*c) for c in CITIES]; hub = pr(-140, 8)
    for i, p in enumerate(P):
        c = cols[i % 3]; q = hub if i % 3 == 0 else P[0]
        if abs(p[0] - q[0]) < 650: md.line([p, q], fill=c + (120,), width=2)
        md.ellipse([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6], fill=c + (255,))
        for _ in range(3):
            x, y = p[0] + R.gauss(0, 22), p[1] + R.gauss(0, 18); md.line([p, (x, y)], fill=c + (90,)); md.ellipse([x - 3, y - 3, x + 3, y + 3], fill=c + (200,))
    md.rectangle([hub[0] - 14, hub[1] - 14, hub[0] + 14, hub[1] + 14], outline=(255, 220, 120, 255), width=3); T(md, (hub[0] + 20, hub[1] - 8), 'JUDGMENT DAY', 'monob', 16, '#ffd878')
    im.paste(glow(m, 4, .4), (10, 58)); d.rectangle([10, 58, 10 + mw, 58 + mh], outline='#2a3438', width=2)
    for i, (zh, en, s) in enumerate([('降临派', 'ADVENTISTS', 'f_adv'), ('拯救派', 'REDEMPTIONISTS', 'f_red'), ('幸存派', 'SURVIVORS', 'f_surv')]):
        y = 58 + i * 246; c = cols[i]; d.rectangle([1122, y, 1590, y + 236], fill='#0e1316', outline='#2a3438', width=2); d.rectangle([1122, y, 1130, y + 236], fill=c)
        im.paste(fit(src(s), 200, 200), (1146, y + 18)); T(d, (1362, y + 24), zh, 'zhb', 40, c); T(d, (1362, y + 84), en, 'monob', 20, '#d0d8dc')
        for j in range(5): d.rectangle([1362, y + 130 + j * 18, 1362 + R.uniform(60, 200), y + 140 + j * 18], fill=tuple(v // 2 for v in c))
    return scan(im, .08)


@art('canal0')
def _():
    W, H = 1600, 900; im = fit(src('a_canal'), W, H); a = arr(im)
    im = img(a * np.array([.75, .9, .95]) * .95); d = ImageDraw.Draw(im, 'RGBA')
    for i in range(0, W, 100): d.line([i, 0, i, H], fill=(160, 230, 255, 40))
    for i in range(0, H, 100): d.line([0, i, W, i], fill=(160, 230, 255, 40))
    # the cut runs from lower left to upper right
    A, B = np.array([150, 900.]), np.array([1480, 0.]); u = (B - A) / np.linalg.norm(B - A); n = np.array([-u[1], u[0]]); C = A + (B - A) * .66
    p, q = C - n * 105, C + n * 105
    for k in range(-3, 4): o = u * k * 7; d.line([tuple(p + o), tuple(q + o)], fill=(255, 200, 80, 230), width=2)
    for e in (p, q): d.ellipse([e[0] - 12, e[1] - 12, e[0] + 12, e[1] + 12], outline=(255, 200, 80, 255), width=4)
    d.line([tuple(q), (q[0] + 120, q[1] + 80), (q[0] + 420, q[1] + 80)], fill=(255, 200, 80, 255), width=3)
    d.rectangle([q[0] + 120, q[1] + 84, q[0] + 430, q[1] + 190], fill=(5, 12, 18, 200))
    T(d, (q[0] + 134, q[1] + 92), '古筝行动  GUZHENG', 'zhb', 26, '#ffc850'); T(d, (q[0] + 134, q[1] + 132), '50 x 160 m   Δ 0.5 m', 'dj', 20, '#e8f0f0'); T(d, (q[0] + 134, q[1] + 160), 'WIDTH 150 m', 'mono', 20, '#9cc8d8')
    S = np.array([638, 568.]); d.rectangle([S[0] - 90, S[1] - 70, S[0] + 90, S[1] + 70], outline=(255, 80, 60, 255), width=4)
    d.rectangle([S[0] - 90, S[1] - 108, S[0] + 170, S[1] - 74], fill=(160, 30, 20, 230)); T(d, (S[0] - 80, S[1] - 91), 'TARGET  60000 t', 'monob', 22, '#fff', 'lm')
    for k in range(4):
        c = A + (B - A) * (.5 + k * .035); d.line([tuple(c - u * 14 + n * 16), tuple(c), tuple(c - u * 14 - n * 16)], fill=(255, 120, 90, 230), width=4)
    d.rectangle([24, 24, 520, 150], fill=(5, 12, 18, 210)); T(d, (44, 36), '盖拉德水道', 'zhb', 40, '#e8f4ff'); T(d, (44, 96), 'GAILLARD CUT  9°04′N 79°40′W', 'dj', 24, '#9cc8d8')
    d.rectangle([24, 800, 420, 876], fill=(5, 12, 18, 210)); T(d, (44, 838), 'ETA  T-96:00:00', 'monob', 32, '#ffc850', 'lm')
    return scan(im, .06)


@art('screen0')
def _():
    W, H = 1280, 800; R = random.Random(2); im = Image.new('RGB', (W, H), '#060d15'); d = ImageDraw.Draw(im); header(d, W, '高能物理数据汇总', 'COLLISION RESULTS')
    panel(d, (12, 58, 380, 788), '实验室  FACILITIES'); rows(d, R, 26, 100, 340, 33)
    panel(d, (392, 58, 1268, 420), '截面 σ (pb)  RUN 0412–0977')
    plot(d, (420, 100, 1250, 400), lambda t: .5, '#3a7a50', 2)
    for i in range(160):
        t = i / 160; x = 424 + t * 820; y = 250 + R.gauss(0, 8 + 120 * t ** 2); y = min(396, max(104, y)); d.ellipse([x - 3, y - 3, x + 3, y + 3], fill='#ff7050' if t > .5 else '#70c8ff')
    T(d, (440, 112), 'σ = 1/s ∫ |M|² dΦ', 'dj', 22, '#cfe8ff'); T(d, (1000, 112), 'χ²/ndf = 48.7', 'dj', 22, '#ff7050')
    panel(d, (392, 432, 820, 788), '事例显示  EVENT')
    cx, cy = 606, 622
    for r in (40, 80, 120, 150): d.ellipse([cx - r, cy - r, cx + r, cy + r], outline='#1e4466', width=2)
    for i in range(70):
        a = R.uniform(0, 6.28); k = R.gauss(0, 1.5); L = R.uniform(60, 150)
        d.line([(cx + math.cos(a + k * s / 150) * s, cy + math.sin(a + k * s / 150) * s) for s in range(0, int(L), 8)], fill=R.choice(['#ffd060', '#60d0ff', '#ff8060', '#80ffb0']), width=2)
    panel(d, (832, 432, 1268, 788), '能谱  SPECTRUM')
    for i in range(40):
        v = 220 * math.exp(-((i - 14) / 6) ** 2) * R.uniform(.4, 1.2) + R.uniform(5, 40); d.rectangle([852 + i * 10, 770 - v, 860 + i * 10, 770], fill='#4a9ad8')
    return scan(glow(im, 4, .3), .08)


@art('screen1')
def _():  # nanolab
    W, H = 1280, 800; R = random.Random(5); im = Image.new('RGB', (W, H), '#071016'); d = ImageDraw.Draw(im); header(d, W, '反应腔监控', 'REACTION CHAMBER / FLYING BLADE', '#40d0e0')
    panel(d, (12, 58, 640, 788), '分子结构  LATTICE', '#40d0e0')
    r = 26
    for i in range(14):
        for j in range(16):
            cx = 60 + i * r * 1.5 + 10; cy = 130 + j * r * 1.732 + (i % 2) * r * .866
            if cx > 600 or cy > 700: continue
            pts = [(cx + r * math.cos(k * math.pi / 3), cy + r * math.sin(k * math.pi / 3)) for k in range(7)]
            d.line(pts, fill='#2a8aa8', width=2); d.ellipse([pts[0][0] - 4, pts[0][1] - 4, pts[0][0] + 4, pts[0][1] + 4], fill='#a0f0ff')
    T(d, (40, 740), 'σ_t > 100 GPa    d = 0.1 µm', 'dj', 24, '#a0f0ff')
    for i, (n, v, c) in enumerate([('温度 TEMP', '1 184 K', '#ffb050'), ('压力 PRESS', '3.2e-6 Pa', '#60d8f0'), ('生长速率 GROWTH', '0.42 nm/s', '#80f0a0')]):
        y = 58 + i * 246; panel(d, (652, y, 1268, y + 236), n, c); T(d, (672, y + 40), v, 'monob', 44, c)
        plot(d, (672, y + 110, 1250, y + 220), lambda t, i=i: .5 + .2 * math.sin(t * (9 + i * 5)) * (1 - t) + .03 * math.sin(t * 90 + i), c)
    return scan(glow(im, 4, .3), .08)


@art('orbitmap0')
def _():
    W, H = 1280, 720; im = Image.new('RGB', (W, H), '#04060c'); d = ImageDraw.Draw(im); R = random.Random(1)
    for _ in range(300): x, y = R.randrange(W), R.randrange(H); v = R.randrange(40, 140); d.point((x, y), (v, v, v + 20))
    cx, cy = 520, 380
    for r in (100, 200, 300): d.ellipse([cx - r, cy - r, cx + r, cy + r], outline='#141e30', width=1)
    d.line([cx - 330, cy, cx + 330, cy], fill='#141e30'); d.line([cx, cy - 330, cx, cy + 330], fill='#141e30')
    tr = three_body(0, 6000); s = 300 / np.abs(tr).max(); cols = [(255, 170, 70), (255, 90, 60), (255, 235, 180)]
    lay = Image.new('RGB', (W, H)); ld = ImageDraw.Draw(lay)
    for b in range(3):
        P = tr[::4, b] * s + [cx, cy]
        for i in range(len(P) - 1):
            k = .25 + .75 * (i / len(P)) ** 1.2; ld.line([tuple(P[i]), tuple(P[i + 1])], fill=tuple(int(c * k) for c in cols[b]), width=3)
        x, y = P[-1]; ld.ellipse([x - 10, y - 10, x + 10, y + 10], fill=cols[b])
    im = ImageChops.add(im, glow(lay, 8, .8)); d = ImageDraw.Draw(im); header(d, W, '三体运动模拟', 'N-BODY INTEGRATION', '#ffb050')
    panel(d, (960, 70, 1260, 690), '参数  PARAMETERS', '#ffb050', '#0a0e16')
    for i, (k, v) in enumerate([('m1', '1.000'), ('m2', '0.982'), ('m3', '1.104'), ('E', '-1.2847'), ('L', '0.3312'), ('dt', '4.0e-3'), ('RUN', '18 342'), ('λ', '+0.071')]):
        T(d, (980, 116 + i * 40), k, 'dj', 22, '#8090a8'); T(d, (1240, 116 + i * 40), v, 'mono', 22, '#ffd8a0', 'ra')
    plot(d, (980, 470, 1240, 660), lambda t: .3 + .25 * math.sin(t * 23) * math.sin(t * 5) + .3 * t, '#ffb050', 2, '#1c2434')
    return scan(im, .06)


def crt(im, k=.8): return scan(glow(im, 5, k), .25, 4)


@art('term0')
def _():
    W, H = 1024, 768; im = Image.new('RGB', (W, H), '#020c05'); d = ImageDraw.Draw(im); R = random.Random(3); g = '#58ff88'
    T(d, (40, 30), 'RED COAST  MONITORING SYSTEM   V2.3', 'monob', 30, g); d.line([40, 72, 984, 72], fill=g, width=2)
    lines = ['> RUN DECODE /AUTO', 'CHANNEL 07   FREQ 12000 MHZ   POL RHC', 'SIGNAL CLASS  AAAAA', 'RECOGNITION  99.5 %', 'SELF-INTERPRETING CODE ... OK', '']
    for i, l in enumerate(lines): T(d, (40, 96 + i * 40), l, 'mono', 28, g)
    for i in range(8): T(d, (40, 340 + i * 38), f'{0x3A00 + i * 16:04X}  ' + ' '.join(f'{R.randrange(256):02X}' for _ in range(14)), 'mono', 26, '#38c868')
    d.rectangle([40, 670, 700, 720], outline=g, width=2); d.rectangle([46, 676, 560, 714], fill='#38c868'); T(d, (720, 678), '78 %', 'monob', 30, g)
    return crt(im)


@art('scope0')
def _():
    W, H = 1024, 640; im = Image.new('RGB', (W, H), '#020c05'); d = ImageDraw.Draw(im); R = random.Random(8)
    for i in range(11): d.line([62 + i * 90, 70, 62 + i * 90, 570], fill='#0f4a22', width=1)
    for i in range(11): d.line([62, 70 + i * 50, 962, 70 + i * 50], fill='#0f4a22', width=1)
    for i in range(51): d.line([62 + i * 18, 314, 62 + i * 18, 326], fill='#1c7a38')
    for j, (amp, c) in enumerate([(1, '#60ff90'), (.6, '#2a9a50')]):
        d.line([(62 + i, 320 + j * 0 - amp * (110 * math.sin(i / 28) * math.exp(-((i - 450) / 260) ** 2) + R.gauss(0, 9))) for i in range(0, 900, 3)], fill=c, width=3)
    T(d, (62, 22), 'CH1  0.5V/DIV   20µS', 'dj', 28, '#60ff90'); T(d, (962, 22), 'TRIG ▲', 'dj', 28, '#60ff90', 'ra'); T(d, (62, 590), 'F = 2800 MHZ    P = 25 MW', 'mono', 28, '#40c870')
    return crt(im)


def cmb(col, bg, gridc, f, title, val, lw):
    W, H = 1280, 640; im = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(im)
    T(d, (30, 20), title, 'zh', 30, col); T(d, (W - 30, 14), val, 'monob', 48, col, 'ra')
    box = (90, 100, 1240, 560); plot(d, box, f, col, lw, gridc)
    for i in range(6): T(d, (80, 560 - i * 92), f'{2.6 + i * .05:.2f}', 'mono', 20, col, 'rm')
    for i in range(9): T(d, (90 + i * 143.75, 575), f'{i * 5:02d}', 'mono', 20, col, 'ma')
    T(d, (30, 604), 'COBE · WMAP · PLANCK · URUMQI 25m      K / min', 'dj', 20, col)
    return crt(im, .5)


_r = random.Random(1)
art('waveg0')(lambda: cmb('#50ff80', '#030a06', '#0f3a1e', lambda t: .5 + .01 * math.sin(t * 200) + _r.gauss(0, .008), '宇宙微波背景辐射', '2.726 K', 3))


def _morse(t):
    u = t * 46; k = 2
    for s in '.----.-----..---':
        w = 3 if s == '-' else 1
        if k <= u < k + w: return .85 + _r.gauss(0, .01)
        k += w + 1
    return .25 + _r.gauss(0, .01)


art('waver0')(lambda: cmb('#ff5a48', '#0e0303', '#4a1410', _morse, '宇宙微波背景辐射  异常', '±5.0 %', 5))


@art('tiles0')
def _():
    """4x4 atlas of small monitor screens."""
    R = random.Random(21); S = 384; im = Image.new('RGB', (S * 4, S * 3)); tr = three_body(1, 4000)
    for i in range(12):
        t = Image.new('RGB', (S, S), '#081018'); d = ImageDraw.Draw(t); c = R.choice(['#50b0ff', '#60e0a0', '#ffb050', '#80c8ff'])
        d.rectangle([0, 0, S, 30], fill='#16304a'); T(d, (10, 15), R.choice(['SYS', 'TRACK', 'COMM', 'DATA', 'RADAR', 'LOG']) + f'-{i:02d}', 'monob', 18, '#cfe8ff', 'lm')
        k = i % 6
        if k == 0: rows(d, R, 14, 48, 350, 16)
        elif k == 1:
            for r in (50, 100, 150): d.ellipse([192 - r, 206 - r, 192 + r, 206 + r], outline='#1e5a40', width=2)
            d.pieslice([42, 56, 342, 356], 300, 340, fill='#1a6a40'); d.line([192, 56, 192, 356], fill='#1e5a40'); d.line([42, 206, 342, 206], fill='#1e5a40')
            for _ in range(8): x, y = R.gauss(192, 60), R.gauss(206, 60); d.ellipse([x - 5, y - 5, x + 5, y + 5], fill='#80ffa0')
        elif k == 2:
            for j in range(3): plot(d, (14, 44 + j * 112, 370, 146 + j * 112), lambda u, j=j: .5 + .35 * math.sin(u * (10 + j * 7 + i)) * math.cos(u * 3 + j), c, 3)
        elif k == 3:
            m, pr = world(S, 240, '#0a1a2a', '#24506e', '#4a90c0'); t.paste(m, (0, 50))
            for cc in CITIES[:12]: x, y = pr(*cc); d.ellipse([x - 4, y + 46, x + 4, y + 54], fill='#ff6040')
            rows(d, R, 14, 304, 350, 3)
        elif k == 4:
            for j in range(16): v = R.uniform(30, 280); d.rectangle([20 + j * 22, 360 - v, 36 + j * 22, 360], fill=c)
        else:
            if i == 5:
                for b in range(3): d.line([tuple(p) for p in tr[::8, b] * (150 / np.abs(tr).max()) + [192, 206]], fill=['#ffb050', '#ff6040', '#ffe8b0'][b], width=2)
            else:
                for j in range(4): t.paste(ImageOps.grayscale(fit(ev(j + i % 3), 180, 160)).convert('RGB'), (8 + (j % 2) * 188, 42 + (j // 2) * 170))
        im.paste(scan(t, .1), ((i % 4) * S, (i // 4) * S))
    return im


# ---------------------------------------------------------------- paper
def topo_field(w, h, seed):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); n = noise(w, h, w / 2.5, seed, 5)
    return n * 1.2 + np.exp(-(((x - w * .52) / (w * .22)) ** 2 + ((y - h * .42) / (h * .2)) ** 2)) * .9


def contours(a, levels):
    q = np.floor(a * levels); e = (np.abs(np.diff(q, axis=0, prepend=q[:1])) + np.abs(np.diff(q, axis=1, prepend=q[:, :1]))) > 0
    return e, q


@art('topo0')
def _():
    W, H = 768, 1024; f = topo_field(W, H, 4); e, q = contours(f, 22)
    a = np.ones((H, W, 3), np.float32) * np.array([.88, .84, .72]); a *= (1 - .12 * (f - f.min()))[..., None]
    forest = noise(W, H, 200, 9) > .5; a[forest] *= np.array([.86, .95, .82])
    a[e] = a[e] * .4 + np.array([.5, .3, .15]) * .6; e2, _ = contours(f, 5.5); e2 = cv2.dilate(e2.astype(np.uint8), np.ones((2, 2))) > 0; a[e2] = (.5, .3, .15)
    im = img(a); d = ImageDraw.Draw(im)
    for i in range(48, W, 96): d.line([i, 0, i, H], fill=(90, 90, 110))
    for i in range(48, H, 96): d.line([0, i, W, i], fill=(90, 90, 110))
    d.line([(80 + 60 * math.sin(t / 90) + t * .15, t) for t in range(0, H, 10)], fill='#4a78a8', width=5)
    cx, cy = W * .52, H * .42
    for k in range(0, 360, 12): d.arc([cx - 210, cy - 210, cx + 210, cy + 210], k, k + 7, fill='#b01c18', width=7)
    d.polygon([(cx, cy - 30), (cx + 28, cy + 22), (cx - 28, cy + 22)], fill='#b01c18')
    T(d, (cx + 40, cy - 10), '雷达峰', 'brush', 54, '#a01818'); T(d, (cx, cy + 250), '军事禁区', 'zhb', 48, '#a01818', 'mm')
    d.rectangle([40, 830, 728, 990], fill='#e4dcc4', outline='#333', width=3); T(d, (384, 875), '通  告', 'songb', 50, '#a01818', 'mm'); T(d, (384, 945), '严禁擅自进入  违者后果自负', 'song', 36, '#222', 'mm')
    d.rectangle([14, 14, W - 14, H - 14], outline='#333', width=4)
    return age(im, .8, 4, 2)


@art('oldmap0')
def _():
    R = random.Random(2); pal = ['#d8c8a0', '#c8c8a0', '#d8b8a0', '#c0c8b0', '#dccca8']
    hi = {c: R.choice(pal) for c, _ in countries()}; hi['CHN'] = '#c87a68'; hi['RUS'] = '#c8a890'; hi['USA'] = '#a8b8c8'
    im, pr = world(1280, 800, '#b8c4bc', '#d8c8a0', '#5a4a38', '#7a6a58', hi=hi, grat='#9aa49c'); d = ImageDraw.Draw(im)
    b = pr(116.4, 39.9)
    for c in [(37.6, 55.7), (-0.1, 51.5), (139.7, 35.7), (77.2, 28.6)]:
        p = pr(*c); d.line([b, p], fill='#a01818', width=3); d.ellipse([p[0] - 8, p[1] - 8, p[0] + 8, p[1] + 8], outline='#a01818', width=4)
    d.ellipse([b[0] - 22, b[1] - 22, b[0] + 22, b[1] + 22], outline='#c01818', width=5)
    d.rectangle([30, 690, 330, 770], fill='#e0d4b4', outline='#4a3a28', width=3); T(d, (180, 730), '世界地图', 'songb', 50, '#8a1818', 'mm')
    d.rectangle([8, 8, 1272, 792], outline='#4a3a28', width=6)
    return age(im, .9, 6, 3)


def cloth(w, h, base, seed):
    a = np.ones((h, w, 3), np.float32) * np.array(base, np.float32) / 255; x = np.arange(w)[None, :]; y = np.arange(h)[:, None]
    L = x if w > h else y; n = noise(w, h, 300, seed)
    a *= (.9 + .1 * np.sin(L / 37 + n * 6) + .12 * (n - .5))[..., None]; return img(a)


def banner(text, seed, worn=0, vertical=False):
    W, H = (256, 1536) if vertical else (2048, 256); im = cloth(W, H, (150, 24, 20), seed); m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    n = len(text)
    if vertical:
        s = min(170, 1300 / n)
        for i, ch in enumerate(text): d.text((W / 2, H / 2 + (i - (n - 1) / 2) * s * 1.12), ch, font=F('songb', s), fill=255, anchor='mm')
    else:
        s = min(170, 1800 / n / 1.15)
        for i, ch in enumerate(text): d.text((W / 2 + (i - (n - 1) / 2) * s * 1.15, H / 2), ch, font=F('songb', s), fill=255, anchor='mm')
    a = arr(im); M = arr(m)[..., None]; nz = noise(W, H, 120, seed + 1)[..., None]
    ink = np.array([.93, .88, .76]); M = M * (1 - worn * np.clip((nz - .35) * 2.5, 0, .9))
    a = a * (1 - M) + ink * M * (.92 + .1 * nz)
    if worn:
        g = a.mean(2, keepdims=True); a = a * (1 - worn * .5) + g * worn * .5; a *= (1 - worn * .5 * np.clip(noise(W, H, 200, seed + 5)[..., None] - .3, 0, 1))
        a *= (1 - worn * .3 * (np.arange(H)[:, None, None] / H))
    return grain(img(a), .05, seed)


art('banner0')(lambda: banner('将革命进行到底', 1, .15)); art('banner1')(lambda: banner('团结起来争取更大的胜利', 2, .2))
art('oldbanner0')(lambda: banner('自力更生 艰苦奋斗', 6, .25)); art('oldbanner1')(lambda: banner('安全生产 质量第一', 3, .75))
art('vbanner0')(lambda: banner('抓革命 促生产', 4, .15, True)); art('vbanner1')(lambda: banner('备战备荒为人民', 5, .15, True))

FILLER = '关于目前形势的几点看法我们必须认真对待这个问题广大群众积极参加学习讨论提高认识明确方向坚持原则实事求是团结一致共同努力完成各项任务现将有关情况通知如下'


def dazibao(seed):
    R = random.Random(seed); W, H = 1536, 768; im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    heads = ['通告', '声明', '倡议书', '紧急通知', '几点意见', '公告']
    for i in range(11):
        w, h = R.randint(240, 380), R.randint(320, 520); c = R.choice(['#ddd4bc', '#cfc0a0', '#d8b0a4', '#e2dccb', '#c8ccb0', '#d8c890'])
        s = Image.new('RGB', (w, h), c); d = ImageDraw.Draw(s)
        if R.random() < .6:
            T(d, (w / 2, 60), R.choice(heads), 'brush', 70 if w > 300 else 56, R.choice(['#a01818', '#1a1a1a']), 'mm'); y0 = 110
        else: y0 = 24
        k = R.randrange(len(FILLER))
        for col in range((w - 30) // 34):
            txt = ''.join(FILLER[(k + col * 13 + j) % len(FILLER)] for j in range((h - y0 - 20) // 32)); VT(d, w - 32 - col * 34, y0, txt, 'hand', 30, '#262220', 1.06)
        s = age(s, .9, seed * 20 + i).convert('RGBA')
        m = Image.new('L', (w, h), 255); md = ImageDraw.Draw(m)
        if R.random() < .5: md.polygon([(w, h), (w - R.randint(40, 120), h), (w - 30, h - 40), (w, h - R.randint(50, 140))], fill=0)
        s.putalpha(m); s = s.rotate(R.uniform(-5, 5), expand=True, resample=Image.BICUBIC)
        x = int((i % 6) * (W - 420) / 5 + R.randint(0, 40)); y = R.randint(0, 120) if i < 6 else R.randint(H - s.height - 60 if H - s.height > 60 else 0, max(0, H - s.height))
        im.alpha_composite(s, (max(0, min(W - s.width, x)), max(0, min(H - s.height, y))))
    return im


art('dazibao0')(lambda: dazibao(1)); art('dazibao1')(lambda: dazibao(2))


def chalkbg(w, h, seed):
    a = np.ones((h, w, 3), np.float32) * np.array([.11, .16, .14]); n = noise(w, h, 260, seed); s = cv2.GaussianBlur(noise(w, h, 80, seed + 1), (0, 0), sigmaX=30, sigmaY=6)
    return img(a + (np.clip(n - .45, 0, 1) * .25 + (s - .5) * .3)[..., None])


def chalkify(bg, m, col=(.9, .9, .86), seed=0):
    a = arr(bg); M = arr(m)[..., None]; r = np.random.default_rng(seed).random(M.shape).astype(np.float32); M = M * (.55 + .45 * r)
    return img(a * (1 - M) + np.array(col) * M)


@art('chalk0')
def _():
    W, H = 1280, 640; m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    T(d, (60, 50), '牛顿第二定律', 'hand', 84, 255)
    for i, l in enumerate(['F = m a', 'a = F / m', '1 N = 1 kg m/s2']): T(d, (80, 190 + i * 100), l, 'pen', 84, 255)
    T(d, (70, 510), '力  质量  加速度', 'hand', 64, 230)
    d.line([700, 420, 1220, 420], fill=255, width=5); d.rectangle([820, 280, 1000, 418], outline=255, width=5); T(d, (910, 350), 'm', 'pen', 80, 255, 'mm')
    d.line([1000, 350, 1180, 350], fill=255, width=6); d.line([(1150, 330), (1182, 350), (1150, 370)], fill=255, width=6); T(d, (1090, 290), 'F', 'pen', 80, 255, 'mm')
    d.ellipse([1080, 70, 1180, 170], outline=240, width=4)
    for k in range(10): a = k * .628; d.line([1130 + 65 * math.cos(a), 120 + 65 * math.sin(a), 1130 + 90 * math.cos(a), 120 + 90 * math.sin(a)], fill=240, width=4)
    return chalkify(chalkbg(W, H, 1), m)


@art('chalkb0')
def _():
    W, H = 1280, 640; m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    T(d, (40, 520), 'G = 4πA / λ²', 'dj', 34, 120); T(d, (40, 570), 'f = 12 GHz', 'pen', 44, 120)
    return chalkify(chalkbg(W, H, 2), m)


EQ = ['iħ ∂ψ/∂t = Ĥψ', 'S = ∫ d⁴x √-g (R/16πG + L)', 'aᵢ = -G Σ mⱼ (rᵢ-rⱼ)/|rᵢ-rⱼ|³', 'E = T + V = const', 'd/dt (∂L/∂v) = ∂L/∂q', '<0|T φ(x)φ(y)|0>', 'λ = lim (1/t) ln|δ(t)/δ₀|',
      'Z = ∫ Dφ e^{iS[φ]}', 'H = Σ pᵢ²/2mᵢ - Σ Gmᵢmⱼ/rᵢⱼ', 'α′ ≈ 10⁻³³ cm ?', '∇·E = ρ/ε₀', 'dσ/dΩ ∝ |f(θ)|²']


def white(seed):
    R = random.Random(seed); W, H = 1280, 640; a = np.ones((H, W, 3), np.float32) * .9
    a -= (np.clip(cv2.GaussianBlur(noise(W, H, 100, seed), (0, 0), sigmaX=25, sigmaY=8) - .5, 0, 1) * .5)[..., None]; im = img(a); d = ImageDraw.Draw(im)
    eqs = R.sample(EQ, 7)
    for i, e in enumerate(eqs): T(d, (40 + R.randint(0, 30), 40 + i * 82), e, 'dj', R.randint(30, 38), R.choice(['#1c2c5a', '#1c2c5a', '#222', '#a02020']))
    d.rectangle([30, 40 + 82 * 2 - 12, 640, 40 + 82 * 2 + 56], outline='#b02020', width=4)
    tr = three_body(seed + 1, 4000); s = 230 / np.abs(tr).max()
    for b, c in enumerate(['#b02020', '#1c3c9a', '#207040']):
        P = tr[::10, b] * s + [990, 300]; d.line([tuple(p) for p in P], fill=c, width=3); x, y = P[-1]; d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=c)
    T(d, (800, 560), 'no closed form!', 'pen', 56, '#b02020')
    return im.filter(ImageFilter.GaussianBlur(.6))


art('white0')(lambda: white(1)); art('white1')(lambda: white(2))


@art('chart0')
def _():
    W, H = 960, 640; im = Image.new('RGB', (W, H), '#ece4cc'); d = ImageDraw.Draw(im); R = random.Random(3)
    for i in range(0, W, 16): d.line([i, 0, i, H], fill='#e0b0a0' if i % 80 else '#c88070')
    for i in range(0, H, 16): d.line([0, i, W, i], fill='#e0b0a0' if i % 80 else '#c88070')
    T(d, (40, 24), '发射时间表', 'songb', 48, '#222'); T(d, (320, 40), 'No. 0714', 'mono', 28, '#333')
    for i, (t, f, p) in enumerate([('06:00', '2800', '25'), ('09:30', '12000', '25'), ('13:15', '22', '18'), ('17:40', '8', '20'), ('22:05', '3600', '25')]):
        y = 110 + i * 44; T(d, (50, y), f'{t}    {f:>6} MHz    {p} MW', 'mono', 30, '#222')
        if i in (2, 3): d.ellipse([220, y - 8, 470, y + 42], outline='#c01818', width=4)
    pts = [(i, 520 - 160 * math.exp(-((i - 300) / 14) ** 2) - 130 * math.exp(-((i - 690) / 14) ** 2) + R.gauss(0, 5)) for i in range(20, 940, 3)]
    d.line(pts, fill='#1a2a6a', width=3)
    for x in (300, 690): d.ellipse([x - 50, 340, x + 50, 470], outline='#c01818', width=4)
    return age(im, .6, 3)


@art('schem0')
def _():
    W, H = 1280, 960; a = np.ones((H, W, 3), np.float32) * np.array([.10, .22, .42]) * (.9 + .2 * noise(W, H, 300, 2))[..., None]; im = img(a); d = ImageDraw.Draw(im); c = '#d8e8ff'
    for i in range(0, W, 40): d.line([i, 0, i, H], fill='#2a4a7a')
    for i in range(0, H, 40): d.line([0, i, W, i], fill='#2a4a7a')
    d.rectangle([20, 20, W - 20, H - 20], outline=c, width=4)
    cx, cy, f = 460, 480, 150
    par = lambda x, o=0: (cx + x, cy - x * x / (4 * f) + o)
    d.line([par(x) for x in range(-360, 361, 10)], fill=c, width=5); d.line([par(x, 50 - abs(x) / 9) for x in range(-360, 361, 10)], fill=c, width=3)
    for x in range(-360, 360, 40): d.line([par(x), par(x + 20, 50 - abs(x + 20) / 9), par(x + 40)], fill=c, width=2)
    F_ = (cx, cy - f)
    for x in (-240, -80, 80, 240): d.line([par(x), F_], fill=c, width=3)
    d.rectangle([cx - 18, cy - f - 30, cx + 18, cy - f + 10], outline=c, width=3)
    for x in range(-300, 301, 100):
        for y in range(60, int(par(x)[1]), 24): d.line([cx + x, y, cx + x, y + 12], fill='#8ab0e0', width=2)
    d.polygon([(cx - 60, 530), (cx + 60, 530), (cx + 130, 800), (cx - 130, 800)], outline=c); d.rectangle([cx - 220, 800, cx + 220, 850], outline=c, width=3)
    for y in range(560, 800, 60): w = 60 + (y - 530) / 270 * 70; d.line([cx - w, y, cx + w + 15, y + 60], fill=c, width=2); d.line([cx + w, y, cx - w - 15, y + 60], fill=c, width=2)
    d.line([cx - 360, 900, cx + 360, 900], fill=c, width=2); T(d, (cx, 880), 'D = 400', 'mono', 24, c, 'mm')
    ox, oy = 1050, 260
    for r in (50, 100, 150, 180): d.ellipse([ox - r, oy - r, ox + r, oy + r], outline=c, width=2)
    for k in range(16): d.line([ox, oy, ox + 180 * math.cos(k * .3927), oy + 180 * math.sin(k * .3927)], fill=c, width=1)
    for i, l in enumerate(['f/D = 0.42', 'G ≥ 80 dB', 'P = 25 MW', 'AZ 0–360°', 'EL 5–90°']): T(d, (900, 500 + i * 44), l, 'dj', 28, c)
    d.rectangle([880, 780, W - 20, H - 20], outline=c, width=3); T(d, (1070, 830), '天线总装图', 'songb', 44, c, 'mm'); T(d, (1070, 895), 'RC-01   1:500', 'mono', 26, c, 'mm')
    return age(im, .5, 8, 1)


@art('stars0')
def _():
    W = 1024; im = Image.new('RGB', (W, W), '#101a30'); d = ImageDraw.Draw(im); R = random.Random(12); c = W / 2; g = '#a89870'
    for r in range(90, 480, 95): d.ellipse([c - r, c - r, c + r, c + r], outline='#4a5068', width=2)
    d.ellipse([c - 470, c - 470, c + 470, c + 470], outline=g, width=4); d.ellipse([c - 440, c - 440, c + 440, c + 440], outline=g, width=2)
    for k in range(360):
        a = math.radians(k); l = 30 if k % 15 == 0 else 12 if k % 5 == 0 else 6; d.line([c + 440 * math.cos(a), c + 440 * math.sin(a), c + (440 + l) * math.cos(a), c + (440 + l) * math.sin(a)], fill=g, width=2 if k % 15 == 0 else 1)
        if k % 30 == 0: d.line([c, c, c + 440 * math.cos(a), c + 440 * math.sin(a)], fill='#3a4058')
    d.ellipse([c - 300, c - 380, c + 380, c + 300], outline='#8a5a40', width=2)
    for _ in range(1400):
        r = 435 * math.sqrt(R.random()); a = R.uniform(0, 6.28); s = R.random() ** 6 * 4 + .6; x, y = c + r * math.cos(a), c + r * math.sin(a); d.ellipse([x - s, y - s, x + s, y + s], fill='#e8e0c8')
    names = ['紫微', '天市', '太微', '角', '亢', '氐', '房', '心', '尾', '箕', '斗', '牛', '女', '虚', '危', '室', '壁', '奎', '娄', '胃', '昴', '毕', '参', '井', '鬼', '柳', '星', '张']
    for i, n in enumerate(names):
        a = i * 2.4; r = 80 + 330 * math.sqrt((i + .5) / len(names)); x, y = c + r * math.cos(a), c + r * math.sin(a); T(d, (x + 8, y - 30), n, 'song', 22, '#c8a870'); pts = [(x, y)]
        for _ in range(R.randint(3, 6)): a2 = R.uniform(0, 6.28); x += 34 * math.cos(a2); y += 34 * math.sin(a2); pts.append((x, y))
        d.line(pts, fill='#b8a880', width=2)
        for x, y in pts: d.ellipse([x - 5, y - 5, x + 5, y + 5], fill='#fff4d8')
    return age(im, .4, 12)


def doc(R, w=200, h=270, kind=None):
    kind = kind or R.choice(['type', 'type', 'form', 'note', 'photo', 'clip'])
    if kind == 'photo':
        im = Image.new('RGB', (w, int(w * .75)), '#eeeae0'); p = fit(ev(R.randrange(6)), w - 16, int(w * .75) - 16)
        if R.random() < .6: p = ImageOps.grayscale(p).convert('RGB')
        im.paste(p, (8, 8)); return im
    if kind == 'note':
        im = Image.new('RGB', (w // 2 + 30, w // 2 + 30), R.choice(['#ecd878', '#e8b0a0', '#b8d8c0', '#f0f0e0'])); d = ImageDraw.Draw(im)
        for i in range(3): T(d, (10, 14 + i * 32), R.choice(['3body?', 'check!', '03:00', 'ETO', 'call 7', 'why?', 'α Cen']), 'pen' if i != 2 else 'dj', 30 if i != 2 else 20, '#223')
        return im
    im = Image.new('RGB', (w, h), R.choice(['#ece8dc', '#e4dcc8', '#f0f0ea', '#d8ccb0'])); d = ImageDraw.Draw(im)
    if kind == 'form':
        T(d, (w / 2, 24), R.choice(['机密文件', '调查报告', '情况通报']), 'songb', 24, '#b02020', 'mm'); d.line([14, 42, w - 14, 42], fill='#b02020', width=2)
        for y in range(56, h - 20, 22): d.line([14, y, w - 14, y], fill='#888')
        for x in (14, w * .4, w - 14): d.line([x, 56, x, h - 30], fill='#888')
        d.ellipse([w - 70, h - 80, w - 20, h - 30], outline='#c02020', width=3)
    elif kind == 'clip':
        T(d, (10, 8), R.choice(['科学前沿', '物理学家', '最新消息', '天文观测']), 'songb', 30, '#111'); im.paste(ImageOps.grayscale(fit(ev(R.randrange(6)), w - 20, 90)).convert('RGB'), (10, 52))
        for y in range(152, h - 10, 8):
            for x in (10, w // 2 + 4): d.line([x, y, x + w // 2 - 16 - R.randint(0, 8), y], fill='#666', width=3)
    else:
        d.rectangle([16, 16, w * .6, 26], fill='#333')
        for y in range(44, h - 16, 11):
            if R.random() < .12: continue
            d.line([16, y, 16 + (w - 32) * R.uniform(.6, 1), y], fill='#777', width=3)
        if R.random() < .5: d.rectangle([14, 86, w - 30, 98], outline='#c02020', width=2)
    return im


def pin(im, s, x, y, R, rot=6):
    s = s.convert('RGBA').rotate(R.uniform(-rot, rot), expand=True, resample=Image.BICUBIC)
    sh = Image.new('RGBA', s.size, (0, 0, 0, 0)); sh.putalpha(s.split()[3].point(lambda v: v * .4)); im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4)), (x + 5, y + 6)) if x + 5 + s.width <= im.width and y + 6 + s.height <= im.height else None
    im.paste(s, (x, y), s); d = ImageDraw.Draw(im); px, py = x + s.width // 2, y + 14; d.ellipse([px - 7, py - 7, px + 7, py + 7], fill=R.choice(['#c02020', '#2050b0', '#d0a020'])); return (px, py)


def cork(w, h, seed):
    a = np.ones((h, w, 3), np.float32) * np.array([.62, .46, .30]); r = np.random.default_rng(seed).random((h, w)).astype(np.float32)
    return img(a * (.75 + .5 * cv2.GaussianBlur(r, (0, 0), 1.2)[..., None] * 1.0 + (noise(w, h, 200, seed)[..., None] - .5) * .2)).convert('RGBA')


def notes(seed):
    R = random.Random(seed); W, H = 1280, 800; im = cork(W, H, seed); P = []
    for i in range(6):
        for j in range(3): P.append(pin(im, doc(R, 180, 230), 20 + i * 205 + R.randint(0, 20), 15 + j * 255 + R.randint(0, 20), R))
    for _ in range(8): pin(im, doc(R, 200, 200, 'note'), R.randint(0, W - 160), R.randint(0, H - 160), R, 12)
    d = ImageDraw.Draw(im); hub = P[8]
    for p in R.sample(P, 8): d.line([hub, p], fill='#b01818', width=3)
    return im.convert('RGB')


art('notes0')(lambda: notes(1)); art('notes1')(lambda: notes(2))


@art('notice0')
def _():  # residential notice board
    R = random.Random(4); W, H = 1280, 800; im = Image.new('RGBA', (W, H), '#2e4a3a'); d = ImageDraw.Draw(im); T(d, (W / 2, 60), '通知栏', 'zhb', 70, '#f0e8d0', 'mm')
    for i, (h, c) in enumerate([('停水通知', '#f4f0e4'), ('收费公示', '#f4e0e0'), ('社区公告', '#f4f0e4'), ('防火须知', '#f8ecc0'), ('值班表', '#e4ecf4')]):
        s = Image.new('RGB', (220, 300), c); sd = ImageDraw.Draw(s); T(sd, (110, 40), h, 'zhb', 38, '#b02020' if i % 2 == 0 else '#222', 'mm')
        for y in range(90, 270, 18): sd.line([20, y, 200 - R.randint(0, 50), y], fill='#666', width=4)
        pin(im, s, 30 + i * 248, 130 + R.randint(0, 30), R, 3)
    for i in range(7):
        s = Image.new('RGB', (150, 200), R.choice(['#f0d0d0', '#d0e8d0', '#f4f4f4', '#f8e8a0'])); sd = ImageDraw.Draw(s); T(sd, (75, 40), R.choice(['维修', '搬家', '家教', '出租']), 'zhb', 40, '#222', 'mm')
        for y in range(90, 180, 20): sd.line([16, y, 134, y], fill='#777', width=4)
        pin(im, s, 30 + i * 178, 500 + R.randint(0, 60), R, 5)
    return age(im.convert('RGB'), .5, 4)


def faction(s, zh, en, col, lines, evs, seed):
    R = random.Random(seed); W, H = 900, 1200; im = Image.new('RGBA', (W, H), '#d8d4c8'); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 170], fill=col); T(d, (40, 85), zh, 'zhb', 96, '#f4f0e8', 'lm'); T(d, (W - 40, 70), en, 'sansb', 44 if len(en) < 12 else 34, '#f4f0e8', 'rm'); T(d, (W - 40, 122), f'FILE ETO-0{seed}', 'mono', 26, '#e0d8d0', 'rm')
    im.paste(fit(src(s), 500, 500), (40, 210)); d.rectangle([40, 210, 540, 710], outline='#222', width=4)
    for i, e in enumerate(evs): pin(im, (lambda p: (p.paste(fit(ev(e), 264, 200), (8, 8)), p)[1])(Image.new('RGB', (280, 216), '#f4f4f0')), 575, 215 + i * 250, R, 3)
    for i, l in enumerate(lines):
        y = 760 + i * 78; d.rectangle([44, y + 14, 64, y + 34], fill=col); T(d, (84, y), l, 'sansb' if i == 0 else 'sans', 40, '#1c1c1c')
    for i in range(3): pin(im, doc(R, 200, 150, 'type'), 40 + i * 280, 1010, R, 4)
    d = ImageDraw.Draw(im); d.line([(290, 215), (720, 230), (720, 480)], fill='#c01818', width=4)
    return grain(im.convert('RGB'), .03, seed)


art('faction0')(lambda: faction('f_adv', '降临派', 'ADVENTISTS', '#7a1410', ['Humanity must end.', 'Leader: M. Evans', 'Base: Judgment Day'], [0, 1], 1))
art('faction1')(lambda: faction('f_red', '拯救派', 'REDEMPTIONISTS', '#1c3a6a', ['Their Lord must be saved.', 'Recruiting: 3body.net', 'Goal: solve the problem'], [5, 3], 2))
art('faction2')(lambda: faction('f_surv', '幸存派', 'SURVIVORS', '#2a5a3a', ['Serve now, survive later.', 'Newest and smallest', 'Horizon: 450 years'], [2, 4], 3))


@art('menu0')
def _():
    W, H = 1280, 640; im = Image.new('RGB', (W, H), '#5a3a24'); d = ImageDraw.Draw(im)
    items = [('炒肝', 8), ('卤煮火烧', 12), ('包子', 5), ('炸灌肠', 6), ('豆腐脑', 3), ('油条', 2), ('二锅头', 10), ('拍黄瓜', 6)]
    for i, (n, p) in enumerate(items):
        x = 20 + i * 157; d.rectangle([x, 20, x + 140, H - 20], fill='#b3261c' if i % 2 == 0 else '#e8c060'); c = '#fff0c0' if i % 2 == 0 else '#8a1810'
        d.rectangle([x + 8, 28, x + 132, H - 28], outline=c, width=3); VT(d, x + 70, 60, n, 'brush', 96 if len(n) < 4 else 88, c, 1.05); T(d, (x + 70, 560), f'{p}元', 'zhb', 44, c, 'mm')
    return age(im, .6, 5)


@art('cafemenu0')
def _():
    W, H = 1280, 800; m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    T(d, (W / 2, 90), '云 鹤', 'brush', 120, 255, 'mm'); d.line([200, 170, 1080, 170], fill=200, width=3)
    L = [('美式咖啡', 'Americano', 18), ('拿铁', 'Latte', 22), ('卡布奇诺', 'Cappuccino', 22), ('摩卡', 'Mocha', 25), ('龙井', 'Longjing', 28), ('铁观音', 'Tieguanyin', 30), ('普洱', 'Pu\'er', 30), ('柠檬红茶', 'Lemon tea', 16)]
    for i, (z, e, p) in enumerate(L):
        x, y = 90 + (i // 4) * 600, 220 + (i % 4) * 130; T(d, (x, y), z, 'hand', 64, 255); T(d, (x + 4, y + 70), e, 'pen', 40, 200); T(d, (x + 500, y + 10), str(p), 'pen', 64, 255, 'ra')
    return chalkify(chalkbg(W, H, 7), m)


def sign(zh, en, bg, fg, w=1536, h=256, k='zhb', border=True):
    im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im)
    if border: d.rectangle([12, 12, w - 12, h - 12], outline=fg, width=4)
    if en: T(d, (w / 2, h * .40), zh, k, h * .46, fg, 'mm'); T(d, (w / 2, h * .78), en, 'sansb', h * .17, fg, 'mm')
    else: T(d, (w / 2, h / 2), zh, k, h * .6, fg, 'mm')
    return grain(im, .03)


art('sign0')(lambda: sign('作战指挥中心', 'BATTLE COMMAND CENTER', '#7a1612', '#f0d890', k='songb'))
art('sign1')(lambda: sign('纳米研究中心', 'NANOTECHNOLOGY RESEARCH CENTER', '#e8ecf0', '#1e4468'))
art('sign2')(lambda: sign('坦白从宽  抗拒从严', '', '#e8e6dc', '#1c3466', 1536, 256))
art('sign3')(lambda: sign('云鹤咖啡', 'YUNHE COFFEE', '#2a1e16', '#d8b878', 1024, 320, 'brush'))
art('sign4')(lambda: sign('职工食堂', '', '#d8d0b8', '#8a2018', 1024, 256, 'songb'))
art('sign5')(lambda: sign('专案组', 'TASK FORCE', '#1c2c44', '#e8ecf0', 1024, 256))
art('sign6')(lambda: sign('审讯室', 'INTERROGATION 2', '#2a3440', '#e0e4e8', 768, 256))
art('sign7')(lambda: sign('刑事侦查支队', 'CRIMINAL INVESTIGATION', '#1c3466', '#f0f0f0', 1280, 256))
art('exit0')(lambda: sign('安全出口', 'EXIT', '#0a8a40', '#f0fff4', 512, 192))


@art('clock0', alpha=1)
def _():
    S = 512; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = S / 2
    d.ellipse([4, 4, S - 4, S - 4], fill='#2a2a2a'); d.ellipse([30, 30, S - 30, S - 30], fill='#ece8dc')
    for k in range(60):
        a = k * math.pi / 30; r0 = 190 if k % 5 == 0 else 208; d.line([c + r0 * math.sin(a), c - r0 * math.cos(a), c + 220 * math.sin(a), c - 220 * math.cos(a)], fill='#222', width=8 if k % 5 == 0 else 3)
    for k in range(1, 13): a = k * math.pi / 6; T(d, (c + 155 * math.sin(a), c - 155 * math.cos(a)), str(k), 'sansb', 44, '#222', 'mm')
    for a, l, w, col in [(3.2 / 12 * 6.283, 110, 16, '#111'), (12 / 60 * 6.283, 170, 10, '#111'), (4.0, 180, 4, '#b01818')]: d.line([c - 30 * math.sin(a), c + 30 * math.cos(a), c + l * math.sin(a), c - l * math.cos(a)], fill=col, width=w)
    d.ellipse([c - 14, c - 14, c + 14, c + 14], fill='#111'); return im


@art('tally0', alpha=1)
def _():
    S = 512; im = Image.new('RGBA', (S, S), (30, 24, 20, 0)); d = ImageDraw.Draw(im); R = random.Random(3)
    strokes = [((.1, .1), (.9, .1)), ((.5, .1), (.5, .9)), ((.5, .5), (.85, .5)), ((.25, .45), (.25, .9)), ((0, .9), (1, .9))]
    for i in range(14):
        x, y = 40 + (i % 4) * 112, 40 + (i // 4) * 112
        for (a, b), (c, e) in strokes[:5 if i < 13 else 3]:
            j = lambda: R.uniform(-4, 4); d.line([x + a * 80 + j(), y + b * 80 + j(), x + c * 80 + j(), y + e * 80 + j()], fill=(28, 22, 18, 200), width=7)
    return im.filter(ImageFilter.GaussianBlur(1))


@art('calendar0')
def _():
    W, H = 512, 768; im = Image.new('RGB', (W, H), '#f0ece0'); d = ImageDraw.Draw(im); im.paste(fit(src('a_land2'), 472, 330), (20, 30))
    T(d, (40, 380), '6', 'serifb', 110, '#b02020'); T(d, (130, 420), '六月  June', 'songb', 40, '#333')
    for i in range(30):
        x, y = 30 + ((i + 2) % 7) * 66, 520 + ((i + 2) // 7) * 46; T(d, (x + 25, y), str(i + 1), 'sansb', 30, '#b02020' if (i + 2) % 7 in (0, 6) else '#333', 'mm')
    return age(im, .3, 2)


@art('pennant0', alpha=1)
def _():
    W, H = 512, 768; im = cloth(W, H, (160, 20, 24), 3).convert('RGBA'); d = ImageDraw.Draw(im)
    VT(d, W / 2 + 30, 130, '破案神速', 'brush', 110, '#f0c850', 1.05); VT(d, 110, 150, '赠刑侦支队', 'brush', 44, '#f0c850'); VT(d, 420, 380, '二〇〇五年', 'brush', 36, '#f0c850')
    m = Image.new('L', (W, H)); md = ImageDraw.Draw(m); md.polygon([(40, 20), (472, 20), (472, 600), (256, 720), (40, 600)], fill=255)
    d.line([(40, 600), (256, 720), (472, 600)], fill='#e0b040', width=18); d.line([(40, 20), (40, 600)], fill='#e0b040', width=12); d.line([(472, 20), (472, 600)], fill='#e0b040', width=12)
    im.putalpha(m); return im


@art('papers0')
def _():
    """4x2 atlas of loose sheets for tables and floors."""
    R = random.Random(8); im = Image.new('RGB', (1024, 720), '#ddd')
    for i, k in enumerate(['type', 'form', 'clip', 'type', 'form', 'type', 'clip', 'type']):
        s = doc(R, 256, 360, k)
        if i == 5:
            s = Image.new('RGB', (256, 360), '#f2f2ee'); d = ImageDraw.Draw(s)
            for y in range(20, 360, 12):
                for x in range(0, 256, 12): d.point((x, y), '#bbb')
            tr = three_body(4, 3000)
            for b in range(3): d.line([tuple(p) for p in tr[::10, b] * (110 / np.abs(tr).max()) + [128, 150]], fill='#234', width=2)
            T(d, (20, 290), 'why here?', 'pen', 40, '#a22')
        im.paste(s, ((i % 4) * 256, (i // 4) * 360))
    return im


@art('lattice0')
def _():
    S = 512; a = np.ones((S, S, 3), np.float32) * np.array([.92, .82, .62]) * (.85 + .25 * noise(S, S, 100, 3))[..., None]; im = img(a); d = ImageDraw.Draw(im); c = '#3a2216'
    d.rectangle([0, 0, S - 1, S - 1], outline=c, width=22)
    def frame(x0, y0, x1, y1, n):
        for i in range(n):
            o = i * 34; d.rectangle([x0 + o, y0 + o, x1 - o, y1 - o], outline=c, width=10)
            m = (x0 + x1) / 2; k = (y0 + y1) / 2
            if i < n - 1:
                for (p, q) in [((m, y0 + o), (m, y0 + o + 34)), ((m, y1 - o), (m, y1 - o - 34)), ((x0 + o, k), (x0 + o + 34, k)), ((x1 - o, k), (x1 - o - 34, k))]: d.line([p, q], fill=c, width=10)
    frame(56, 56, 456, 456, 4)
    for p in (150, 362):
        for q in ((p, 20, p, 56), (p, 456, p, 492), (20, p, 56, p), (456, p, 492, p)): d.line(q, fill=c, width=10)
    d.polygon([(256, 196), (316, 256), (256, 316), (196, 256)], fill='#b3201a'); T(d, (256, 256), '福', 'brush', 64, '#f0d8a0', 'mm')
    return im


@art('frieze0')
def _():
    W, H = 1536, 384; im = Image.new('RGB', (W, H), '#1d4a52'); d = ImageDraw.Draw(im); g = '#d0a848'
    for y in (14, 40, H - 40, H - 14): d.line([0, y, W, y], fill=g, width=6)
    d.rectangle([0, 44, W, 70], fill='#1c3466'); d.rectangle([0, H - 70, W, H - 44], fill='#1c3466')
    for i in range(3):
        cx, cy = 256 + i * 512, H / 2; d.polygon([(cx - 230, cy), (cx - 150, cy - 100), (cx + 150, cy - 100), (cx + 230, cy), (cx + 150, cy + 100), (cx - 150, cy + 100)], fill='#23407a' if i % 2 else '#7a2418', outline=g, width=8)
        for r, c in [(84, g), (70, '#2a6a5a'), (50, '#e8d8a8'), (30, '#a02a1a'), (12, g)]: d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c)
        for k in range(12): a = k * .5236; d.line([cx + 50 * math.cos(a), cy + 50 * math.sin(a), cx + 70 * math.cos(a), cy + 70 * math.sin(a)], fill=g, width=5)
        for s in (-1, 1):
            for r in (40, 26, 12): d.arc([cx + s * 140 - r, cy - r, cx + s * 140 + r, cy + r], 0, 300, fill=g, width=6)
    return age(im, .7, 3)


@art('hexagram0')
def _():
    S = 1024; a = np.ones((S, S, 3), np.float32) * np.array([.12, .09, .07]) * (.7 + .6 * noise(S, S, 200, 5))[..., None]; im = img(a); d = ImageDraw.Draw(im); c = S / 2; g = '#c8a050'
    for r, w in [(490, 8), (470, 3), (250, 6), (230, 3)]: d.ellipse([c - r, c - r, c + r, c + r], outline=g, width=w)
    tri = [7, 3, 5, 1, 6, 2, 4, 0]
    for i, t in enumerate(tri):
        L = Image.new('L', (S, S)); ld = ImageDraw.Draw(L)
        for j in range(3):
            y = 110 + (2 - j) * 52
            if (t >> j) & 1: ld.rectangle([c - 80, y, c + 80, y + 32], fill=255)
            else: ld.rectangle([c - 80, y, c - 14, y + 32], fill=255); ld.rectangle([c + 14, y, c + 80, y + 32], fill=255)
        im.paste(g, (0, 0), L.rotate(-i * 45, resample=Image.BICUBIC))
    d = ImageDraw.Draw(im); r = 180; d.ellipse([c - r, c - r, c + r, c + r], fill='#1a1410', outline=g, width=5); d.pieslice([c - r, c - r, c + r, c + r], 90, 270, fill=g)
    d.ellipse([c - r / 2, c - r, c + r / 2, c], fill=g); d.ellipse([c - r / 2, c, c + r / 2, c + r], fill='#1a1410')
    d.ellipse([c - 24, c - r / 2 - 24, c + 24, c - r / 2 + 24], fill='#1a1410'); d.ellipse([c - 24, c + r / 2 - 24, c + 24, c + r / 2 + 24], fill=g)
    return age(im, .8, 5)


plain('grand0', 'a_grand', 1280, 720); plain('galley0', 'a_kitchen', 1024, 576); plain('hood0', 'a_lab', 768, 576)


@art('prints0')
def _():
    """4x2 atlas of black and white landscape prints."""
    im = Image.new('RGB', (1024, 384), '#eee')
    for i, n in enumerate(['n1', 'n2', 'n3', 'v_compound', 'v_street', 'v_ridges', 'v_city', 'v_garden']):
        g = ImageOps.autocontrast(fit(src(n), 232, 168).convert('L'), cutoff=1).convert('RGB'); im.paste(g, ((i % 4) * 256 + 12, (i // 4) * 192 + 12))
    return im


@art('cmb0')
def _():
    W, H = 1024, 640; im = Image.new('RGB', (W, H), '#0c1020'); n = noise(W, H, 60, 21, 5); n2 = noise(W, H, 14, 22, 2); v = np.clip((n - .5) * 3 + (n2 - .5) * 1.2 + .5, 0, 1)
    stops = np.array([[0, .1, .5], [0, .6, .9], [.95, .9, .6], [.95, .5, .1], [.6, .1, .05]]); x = v * 4; i = np.minimum(x.astype(int), 3); f = (x - i)[..., None]
    c = img(stops[i] * (1 - f) + stops[i + 1] * f); m = Image.new('L', (W, H)); ImageDraw.Draw(m).ellipse([62, 110, 962, 560], fill=255); im.paste(c, (0, 0), m); d = ImageDraw.Draw(im)
    d.ellipse([62, 110, 962, 560], outline='#ccd', width=3)
    for k in (1, 2, 3): d.ellipse([512 - k * 112, 110, 512 + k * 112, 560], outline=(255, 255, 255), width=1)
    T(d, (512, 60), '宇宙微波背景辐射全天图', 'zhb', 44, '#e8ecf4', 'mm'); T(d, (512, 600), 'COSMIC MICROWAVE BACKGROUND   T = 2.725 K', 'mono', 24, '#9aa8c0', 'mm')
    return im


@art('gauges0')
def _():
    """Instrument panel of a 1960s helicopter."""
    W, H = 1024, 512; im = Image.new('RGB', (W, H), '#3c4440'); d = ImageDraw.Draw(im); R = random.Random(6)
    for i in range(6):
        for j in range(2):
            cx, cy, r = 100 + i * 165, 110 + j * 170, 68; d.ellipse([cx - r - 8, cy - r - 8, cx + r + 8, cy + r + 8], fill='#1c1e1e'); d.ellipse([cx - r, cy - r, cx + r, cy + r], fill='#0c0c0c')
            if (i, j) == (1, 0): d.pieslice([cx - r, cy - r, cx + r, cy + r], 180, 360, fill='#4a6a8a'); d.pieslice([cx - r, cy - r, cx + r, cy + r], 0, 180, fill='#6a4a2a'); d.line([cx - 40, cy, cx + 40, cy], fill='#f0c040', width=6); continue
            for k in range(28):
                a = math.radians(135 + k * 10); l = 14 if k % 3 == 0 else 7; d.line([cx + (r - 4) * math.cos(a), cy + (r - 4) * math.sin(a), cx + (r - 4 - l) * math.cos(a), cy + (r - 4 - l) * math.sin(a)], fill='#e8e4d0', width=3 if l > 8 else 1)
            d.arc([cx - r + 20, cy - r + 20, cx + r - 20, cy + r - 20], 200, 300, fill='#40a050', width=5); d.arc([cx - r + 20, cy - r + 20, cx + r - 20, cy + r - 20], 0, 40, fill='#c03020', width=5)
            a = math.radians(R.uniform(180, 330)); d.line([cx, cy, cx + 56 * math.cos(a), cy + 56 * math.sin(a)], fill='#f4f0e0', width=5); d.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill='#888')
    for i in range(16):
        x = 50 + i * 60; d.rectangle([x, 400, x + 36, 470], fill='#24282a'); d.ellipse([x + 8, 410, x + 28, 430], fill=R.choice(['#c03020', '#40a050', '#d0a020', '#555'])); d.rectangle([x + 14, 440, x + 22, 464], fill='#bbb')
    return grain(im, .05)


@art('quilted0')
def _():
    S = 512; y, x = np.mgrid[0:S, 0:S] / S * 4; u, v = (x + y) % 1, (x - y) % 1; h = np.sin(u * np.pi) * np.sin(v * np.pi)
    a = (.55 + .45 * h ** .5)[..., None] * np.array([.42, .46, .38]) * (.9 + .2 * noise(S, S, 60, 3))[..., None]; return grain(img(a), .06)


@art('news0')
def _():
    """Old newspapers pasted over a wall."""
    W, H = 1280, 1024; R = random.Random(3); im = Image.new('RGB', (W, H), '#a89878')
    for i in range(5):
        for j in range(4):
            v = R.randint(-22, 12); s = Image.new('RGB', (270, 270), (206 + v, 192 + v, 162 + v)); d = ImageDraw.Draw(s); T(d, (135, 26), R.choice(['生产通讯', '林区简报', '学习资料', '建设报']), 'songb', 34, '#8a2a20' if R.random() < .5 else '#222', 'mm')
            d.line([10, 50, 260, 50], fill='#333', width=2)
            for c in range(4):
                for y in range(62, 260, 9):
                    if R.random() < .08: d.rectangle([12 + c * 63, y, 68 + c * 63, y + 6], fill='#444')
                    else: d.line([12 + c * 63, y + 3, 68 + c * 63 - R.randint(0, 10), y + 3], fill='#777', width=3)
            if R.random() < .55: s.paste(ImageOps.grayscale(fit(src(R.choice(['v_camp', 'v_ridges', 'v_peak', 'v_hutong', 'v_works'])), 120, 80)).convert('RGB'), (R.choice([12, 75, 138]), R.choice([70, 100, 170])))
            im.paste(s.rotate(R.uniform(-2, 2), fillcolor='#a89878'), (i * 256 - 6 + R.randint(-4, 4), j * 256 - 6 + R.randint(-4, 4)))
    return age(im, 1.0, 9)


@art('safety0')
def _():
    W, H = 1024, 512; im = Image.new('RGB', (W, H), '#eef0f0'); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 90], fill='#1e5a9a'); T(d, (W / 2, 45), '实验室安全守则', 'zhb', 54, '#fff', 'mm')
    for i, (c, t) in enumerate([('#e0b020', '注意安全'), ('#c02020', '严禁烟火'), ('#1e5a9a', '必须戴手套'), ('#e0b020', '当心高压')]):
        x = 128 + i * 256
        if c == '#e0b020': d.polygon([(x, 140), (x + 100, 320), (x - 100, 320)], fill=c, outline='#111', width=8); T(d, (x, 260), '!', 'sansb', 110, '#111', 'mm')
        elif c == '#c02020': d.ellipse([x - 90, 140, x + 90, 320], outline=c, width=20); d.line([x - 60, 170, x + 60, 290], fill=c, width=20)
        else: d.ellipse([x - 90, 140, x + 90, 320], fill=c); d.rounded_rectangle([x - 35, 190, x + 35, 290], 20, fill='#fff')
        T(d, (x, 380), t, 'zhb', 40, '#222', 'mm')
    for i in range(3): d.line([60, 440 + i * 20, W - 60 - i * 120, 440 + i * 20], fill='#999', width=6)
    return im


@art('couplet0')
def _():
    W, H = 256, 1280; im = cloth(W, H, (170, 26, 22), 8); d = ImageDraw.Draw(im); VT(d, W / 2, 60, '春回大地千山秀', 'brush', 150, '#1a1210', 1.1); return age(im, .6, 3)


@art('couplet1')
def _():
    W, H = 256, 1280; im = cloth(W, H, (170, 26, 22), 9); d = ImageDraw.Draw(im); VT(d, W / 2, 60, '日照神州万木荣', 'brush', 150, '#1a1210', 1.1); return age(im, .6, 4)


@art('fu0', alpha=1)
def _():
    S = 512; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); d.polygon([(256, 4), (508, 256), (256, 508), (4, 256)], fill='#b01c18'); d.polygon([(256, 30), (482, 256), (256, 482), (30, 256)], outline='#e0b040', width=8)
    T(d, (256, 256), '福', 'brush', 260, '#e8c050', 'mm'); return im


@art('weave0')
def _():
    """A plain woven rug, to be tinted."""
    W, H = 768, 512; y, x = np.mgrid[0:H, 0:W]; e = np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y))
    a = .8 + .08 * np.sin(x * 1.6) * np.sin(y * 1.6) + .12 * (noise(W, H, 80, 4) - .5); a = np.where((e > 30) & (e < 44), .5, a); a = np.where((e > 52) & (e < 56), .6, a); a = np.where(e < 6, .6, a)
    return grain(img(np.stack([a, a, a], -1)), .06)


@art('spines0')
def _():
    """32 book spines, each 48 x 256."""
    R = random.Random(17); im = Image.new('RGB', (1536, 256)); d = ImageDraw.Draw(im)
    cols = [(104, 40, 34), (38, 62, 96), (44, 78, 58), (150, 120, 70), (58, 52, 48), (196, 184, 156), (214, 208, 192), (92, 70, 56), (120, 58, 44), (76, 88, 100), (60, 96, 104), (170, 150, 110)]
    titles = '物理学 天文学 数学分析 光学 力学 化学 历史 地理 哲学 文学选集 宇宙 星空 辞海 红楼梦 史记 唐诗 宋词 几何 代数 热学 电学 量子论 相对论 自然 科学 世界 文集 诗选 传记 画册 手册 年鉴'.split()
    for i in range(32):
        x = i * 48; c = tuple(max(0, min(255, v + R.randint(-12, 12))) for v in cols[i % 12]); light = sum(c) > 420; ink = (40, 34, 30) if light else (214, 190, 130) if R.random() < .6 else (226, 222, 210)
        d.rectangle([x, 0, x + 47, 255], fill=c)
        k = R.random()
        if k < .4:
            for y in (14, 22, 232, 240): d.line([x + 3, y, x + 44, y], fill=ink, width=2)
        elif k < .7: d.rectangle([x, 190, x + 47, 255], fill=tuple(int(v * .6) for v in c)); d.rectangle([x, 30, x + 47, 40], fill=ink)
        else: d.rectangle([x + 8, 24, x + 40, 170], fill=(220, 212, 190)); ink = (40, 34, 30)
        t = titles[i]; VT(d, x + 24, 50 if k >= .4 and k < .7 else 36, t, 'songb', 22 if len(t) < 4 else 20, ink, 1.15)
        if R.random() < .5: d.rectangle([x + 12, 214, x + 36, 236], fill=(225, 222, 210)); d.line([x + 16, 224, x + 32, 224], fill=(60, 60, 60), width=2)
    a = arr(im); u = (np.arange(1536) % 48) / 47; a *= (.62 + .45 * np.sin(u * np.pi) ** .7)[None, :, None]
    v = np.arange(256) / 255; a *= (1 - .25 * (np.abs(v - .5) * 2) ** 6)[:, None, None]; a *= (.9 + .2 * noise(1536, 256, 30, 5))[..., None]
    return grain(img(a), .05)


# ---------------------------------------------------------------- build
def main():
    idx = {}
    if os.path.exists(INDEX): idx = json.loads(open(INDEX).read().split('=', 1)[1].rstrip().rstrip(';'))
    for n, (f, o) in REG.items():
        if ONLY and not any(n.startswith(p) for p in ONLY): continue
        im = f(); q = o.get('q', 78); cap = (130 if max(im.size) >= 1500 else 80) * 1024
        while True:
            b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)
            if b.tell() <= cap or q <= 46: break
            q -= 8
        open(os.path.join(OUT, n + '.webp'), 'wb').write(b.getvalue())
        idx[n] = [im.width, im.height]; print(n, im.size, os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB', flush=True)
    idx = {k: idx[k] for k in sorted(idx) if k in REG}
    open(INDEX, 'w').write('// Generated by tests/three-body-problem/art/interiors_art.py: pixel size of each picture in assets/interiors.\nexport const ART = ' + json.dumps(idx, separators=(',', ':')).replace('],', '],\n') + ';\n')


main()
