"""Draws the pictures of act 3 into games/dark-city/assets/act3/.
python3 art.py [names...]     needs numpy, scipy, Pillow. Sources are cached in $ACT3_SRC (/tmp/dcprops)."""
import os, sys, math, subprocess, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps, ImageChops
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('ACT3_SRC', '/tmp/dcprops')
OUT = os.path.normpath(os.path.join(HERE, '../../../games/dark-city/assets/act3'))
os.makedirs(OUT, exist_ok=True)

# key: (source, credit)
ART = {
    'herring': ('aic:25865:5dca7347-c6dc-24dd-d073-d705b9cdc575', 'Winslow Homer, The Herring Net (1885)'),
    'waterfan': ('aic:38666:1de73bb7-52d6-e099-f4e1-763e201e78fa', 'Winslow Homer, The Water Fan (1898/99)'),
    'bass': ('aic:189152:2a4794cd-a78e-b43d-06e8-65573bf812e9', 'Winslow Homer, Life-Size Black Bass (1904)'),
    'stow': ('aic:16831:7daaf950-882c-d8cb-4bc3-b8b5aa77b988', 'Winslow Homer, Stowing Sail (1903)'),
    'manet': ('aic:44892:0cbe27e8-2fec-3445-bc48-ce40a8f2dc25', 'Édouard Manet, Fish (Still Life) (1864)'),
    'sea': ('aic:495:5a47a0b8-d21b-b5ae-c8f2-3b99476e6e75', 'Reinier Nooms, Coast Scene (c. 1655)'),
    'flowers': ('aic:110982:bdb9f780-83be-dd12-191d-54a77c5444ab', 'Odilon Redon, Still Life with Flowers (1905)'),
    'beach': ('loc:det/4a10000/4a17000/4a17100/4a17169r.jpg', 'Detroit Publishing Co., Bathing beach, Narragansett Pier, R.I. (c. 1900-1910)'),
    'board': ('loc:det/4a10000/4a18000/4a18200/4a18205r.jpg', 'Detroit Publishing Co., Atlantic City, N.J., roller chairs on the boardwalk (c. 1890-1910)'),
    'fam': ('loc:fsa/8c31000/8c31000/8c31069r.jpg', 'Marion Post Wolcott, family picnicking at Sarasota, Florida (1941), FSA/OWI'),
}
FONTS = {
    'deco': ('ofl/limelight/Limelight-Regular.ttf', 'Limelight (OFL)'),
    'script': ('ofl/lobster/Lobster-Regular.ttf', 'Lobster (OFL)'),
    'type': ('apache/specialelite/SpecialElite-Regular.ttf', 'Special Elite (Apache-2.0)'),
    'child': ('ofl/patrickhand/PatrickHand-Regular.ttf', 'Patrick Hand (OFL)'),
    'hand': ('ofl/caveat/Caveat%5Bwght%5D.ttf', 'Caveat (OFL)'),
    'serif': ('ofl/oldstandardtt/OldStandard-Regular.ttf', 'Old Standard TT (OFL)'),
    'serifb': ('ofl/oldstandardtt/OldStandard-Bold.ttf', 'Old Standard TT (OFL)'),
    'serifi': ('ofl/oldstandardtt/OldStandard-Italic.ttf', 'Old Standard TT (OFL)'),
    'sans': ('ofl/oswald/Oswald%5Bwght%5D.ttf', 'Oswald (OFL)'),
    'geo': ('ofl/josefinsans/JosefinSans%5Bwght%5D.ttf', 'Josefin Sans (OFL)'),
    'fat': ('apache/ultra/Ultra-Regular.ttf', 'Ultra (Apache-2.0)'),
}


def fetch(url, out):
    if os.path.exists(out): return out
    os.makedirs(os.path.dirname(out), exist_ok=True)
    subprocess.run(['curl', '-sSfL', '--retry', '3', '-A', 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130', '-H', 'AIC-User-Agent: dark-city-build', '-o', out, url], check=True)
    return out


def art(k):
    s = ART[k][0].split(':')
    url = f'https://www.artic.edu/iiif/2/{s[2]}/full/843,/0/default.jpg' if s[0] == 'aic' else f'https://tile.loc.gov/storage-services/service/pnp/{s[1]}'
    return Image.open(fetch(url, f'{SRC}/art/{k}.jpg')).convert('RGB')


_f = {}
def font(k, sz, w=600):
    key = (k, int(sz), w)
    if key not in _f:
        f = ImageFont.truetype(fetch('https://raw.githubusercontent.com/google/fonts/main/' + FONTS[k][0], f'{SRC}/fonts/{k}.ttf'), max(4, int(sz)))
        if 'wght' in FONTS[k][0]: f.set_variation_by_axes([w])
        _f[key] = f
    return _f[key]


def C(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def A(im): return np.asarray(im, np.float32) / 255
def I(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def noise(w, h, f=4, seed=0, o=4):
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for i in range(o):
        nx = max(2, int(f * 2 ** i)); ny = max(2, int(f * 2 ** i * h / w))
        g = r.random((ny, nx)).astype(np.float32)
        out += amp * np.asarray(Image.fromarray(g, 'F').resize((w, h), Image.BICUBIC)); tot += amp; amp *= .5
    out /= tot; return (out - out.min()) / (out.max() - out.min())


def age(im, k=1., seed=1, folds=0):
    """Yellows, stains and creases paper."""
    w, h = im.size; a = A(im.convert('RGB'))
    n = noise(w, h, 3, seed, 5); g = np.random.default_rng(seed).random((h, w)).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w] / np.array([h, w], np.float32)[:, None, None]
    edge = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy))
    burn = np.clip(1 - edge * 9, 0, 1) ** 2 * (.5 + n)
    stain = np.clip((n - .55) * 3, 0, 1)
    tint = np.array([1., .93, .78], np.float32)
    a = a * (1 - .35 * k + .35 * k * tint)
    a = a * (1 - (.28 * burn + .16 * stain)[..., None] * k * np.array([.8, 1., 1.3], np.float32))
    a = a * (1 + (g[..., None] - .5) * .07 * k)
    for i in range(folds):
        p = int((i + 1) / (folds + 1) * w); a[:, p - 2:p] *= .82; a[:, p:p + 2] = a[:, p:p + 2] * 1.08
    if folds: p = h // 2; a[p - 2:p] *= .85; a[p:p + 2] *= 1.06
    return I(a)


def save(im, name, q=84):
    im.save(f'{OUT}/{name}.webp', 'WEBP', quality=q, method=6)
    print(name, im.size, f'{os.path.getsize(f"{OUT}/{name}.webp") // 1000}K', flush=True)


def fit(d, s, k, w, h, wt=600):
    sz = h
    while sz > 6:
        f = font(k, sz, wt); b = d.textbbox((0, 0), s, font=f)
        if b[2] - b[0] <= w and b[3] - b[1] <= h: return f
        sz *= .95
    return font(k, 6, wt)


def say(d, s, x, y, k, w, h, fill, anchor='mm', wt=600, **kw):
    f = fit(d, s, k, w, h, wt); d.text((x, y), s, font=f, fill=fill, anchor=anchor, **kw); return f


def grad(w, h, *cs):
    cs = np.array([C(c) for c in cs], np.float32) / 255; t = np.linspace(0, len(cs) - 1, h)
    col = np.stack([np.interp(t, range(len(cs)), cs[:, i]) for i in range(3)], -1)
    return I(np.repeat(col[:, None], w, 1))


def cover(im, w, h, cx=.5, cy=.5): return ImageOps.fit(im, (w, h), Image.LANCZOS, centering=(cx, cy))


def smooth(pts, n=12):
    P = [pts[0]] + list(pts) + [pts[-1]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = [np.array(p, float) for p in P[i - 1:i + 3]]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    out.append(tuple(pts[-1])); return out


JOBS = {}
def job(f): JOBS[f.__name__] = f; return f


# ------------------------------------------------------------------ subway
@job
def transit():
    W, H = 2048, 1500
    im = Image.new('RGB', (W, H), C('#e6dcc0')); d = ImageDraw.Draw(im)
    R = random.Random(4)
    # sea along the right, a river through the middle
    coast = smooth([(1560, -20), (1500, 250), (1600, 480), (1540, 700), (1640, 900), (1700, 1080), (1640, 1250), (1700, 1520)])
    d.polygon(coast + [(W + 20, H + 20), (W + 20, -20)], fill=C('#a9c3c4'))
    d.line(coast, fill=C('#7d9c9e'), width=5)
    river = smooth([(300, -20), (420, 300), (380, 600), (560, 900), (520, 1200), (640, 1520)])
    d.line(river, fill=C('#a9c3c4'), width=46, joint='curve')
    for _ in range(9):
        x, y = R.randint(150, 1400), R.randint(200, 1300); d.rounded_rectangle([x, y, x + R.randint(60, 160), y + R.randint(50, 120)], 20, fill=C('#c5cba4'))
    for x in range(0, W, 128): d.line([(x, 0), (x, H)], fill=C('#d2c6a6'), width=2)
    for y in range(0, H, 128): d.line([(0, y), (W, y)], fill=C('#d2c6a6'), width=2)
    for i in range(16): d.text((64 + i * 128, 170), 'ABCDEFGHJKLMNPQR'[i], font=font('serif', 22), fill=C('#9a8c70'), anchor='mm')
    names = ['Fourth & Main', 'Street Point', 'Central', 'Junction', 'Grand Ave', 'Canal St', 'Market', 'Union Sq', 'Ninth St', 'Harbor', 'Mill Rd', 'Park Row', 'Depot', 'Foundry', 'Old Town', 'Bridge St', 'Elm', 'Kingsway', 'Exchange', 'Reservoir', 'Gasworks', 'North Gate', 'South Ferry', 'Museum', 'Orchard', 'Tannery', 'Court St', 'Lantern Hill', 'Viaduct', 'Arcade']
    R.shuffle(names); ni = [0]
    lines = [
        ('#3d5f9a', [(180, 420), (520, 420), (760, 660), (1100, 660), (1300, 460), (1420, 460)]),
        ('#b5442e', [(700, 230), (700, 600), (760, 660), (760, 1000), (980, 1220), (1300, 1220)]),
        ('#d0a02a', [(200, 1150), (450, 1150), (760, 840), (1100, 840), (1380, 1120)]),
        ('#7a5a8a', [(1050, 240), (1050, 500), (1100, 660), (1100, 1000), (900, 1340)]),
        ('#6a4a30', [(250, 700), (560, 700), (700, 840), (700, 1100), (820, 1300)]),
        ('#3f9a5a', [(420, 300), (600, 480), (760, 660), (900, 900), (1250, 900), (1450, 760), (1610, 760)]),
    ]
    stops = []
    for col, pts in lines:
        path = smooth(pts, 16)
        d.line(path, fill=C('#2a2620'), width=24, joint='curve'); d.line(path, fill=C(col), width=17, joint='curve')
        acc = 0; last = path[0]; stops.append(path[0])
        for p in path[1:]:
            acc += math.dist(p, last); last = p
            if acc > 150: acc = 0; stops.append(p)
        if col != '#3f9a5a': stops.append(path[-1])
    placed = []
    for p in stops:
        if any(math.dist(p, q) < 70 for q in placed): continue
        placed.append(p); x, y = p
        d.ellipse([x - 13, y - 13, x + 13, y + 13], fill=C('#f4eedc'), outline=C('#2a2620'), width=5)
        d.text((x + 18, y - 16), names[ni[0] % len(names)], font=font('serifi', 25), fill=C('#2a2620'), anchor='ls', stroke_width=3, stroke_fill=C('#e6dcc0')); ni[0] += 1
    x, y = 1610, 760
    d.ellipse([x - 20, y - 20, x + 20, y + 20], fill=C('#f4eedc'), outline=C('#1e5a34'), width=8)
    d.text((x + 34, y + 4), 'Shell Beach', font=font('serifb', 50), fill=C('#1e4a2c'), anchor='lm', stroke_width=4, stroke_fill=C('#e6dcc0'))
    d.rectangle([0, 0, W, 140], fill=C('#23304a'))
    say(d, 'CITY RAPID TRANSIT', 70, 72, 'deco', 900, 70, C('#e8d8a8'), 'lm')
    say(d, 'Official Map of Lines and Stations', W - 70, 74, 'serifi', 600, 40, C('#e8d8a8'), 'rm')
    d.rectangle([90, 1290, 470, 1440], fill=C('#efe6cc'), outline=C('#2a2620'), width=3)
    for i, (col, n) in enumerate([('#3d5f9a', 'Blue Line'), ('#3f9a5a', 'Green Line'), ('#b5442e', 'Red Line'), ('#d0a02a', 'Yellow Line')]):
        cx, cy = 110 + (i % 2) * 180, 1330 + (i // 2) * 60
        d.line([(cx, cy), (cx + 40, cy)], fill=C(col), width=14); d.text((cx + 50, cy), n, font=font('serif', 24), fill=C('#2a2620'), anchor='lm')
    d.text((1850, 400), 'T H E   S E A', font=font('serifi', 40), fill=C('#5a7a80'), anchor='mm')
    cx, cy = 1850, 1250
    d.polygon([(cx, cy - 90), (cx + 18, cy), (cx, cy + 90), (cx - 18, cy)], fill=C('#3a4a50')); d.polygon([(cx - 90, cy), (cx, cy - 18), (cx + 90, cy), (cx, cy + 18)], fill=C('#5a7a80'))
    d.text((cx, cy - 115), 'N', font=font('serifb', 40), fill=C('#3a4a50'), anchor='mm')
    d.rectangle([6, 6, W - 7, H - 7], outline=C('#23304a'), width=12)
    save(age(im, .8, 3, 3), 'transit', 86)


def skyline(d, w, base, hmax, col, seed, x0=0):
    R = random.Random(seed); x = x0
    while x < x0 + w:
        bw = R.randint(30, 90); bh = R.randint(int(hmax * .3), hmax)
        d.rectangle([x, base - bh, x + bw, base], fill=col)
        if R.random() < .5: d.rectangle([x + bw * .2, base - bh - 30, x + bw * .8, base - bh], fill=col)
        if R.random() < .3: d.polygon([(x + bw * .3, base - bh - 30), (x + bw * .5, base - bh - 110), (x + bw * .7, base - bh - 30)], fill=col)
        x += bw - 5


@job
def exhibition():
    W, H = 2048, 640
    im = grad(W, H, '#1a1c26', '#2c2a30'); d = ImageDraw.Draw(im)
    skyline(d, W, 330, 230, C('#8a7a5a'), 2); skyline(d, W, 360, 170, C('#4a4a58'), 5); skyline(d, W, 400, 110, C('#2a2c38'), 8)
    d.rectangle([0, 380, W, H], fill=C('#1c1e28'))
    say(d, '11th NOVEMBER', 80, 300, 'sans', 700, 150, C('#c9c2a8'), 'lm', 400)
    say(d, 'EXHIBITION', W - 70, 290, 'deco', 1150, 200, C('#e0b860'), 'rm')
    say(d, 'ARTISTS of', 900, 500, 'sans', 420, 80, C('#d8c8a0'), 'rm', 400)
    say(d, 'City Art', 940, 490, 'script', 800, 170, C('#d0603a'), 'lm')
    d.rectangle([10, 10, W - 10, H - 10], outline=C('#7a2a20'), width=20)
    save(age(im, .7, 5), 'exhibition')


def fishshape(d, x, y, s, col, flip=1, fin=None):
    fin = fin or col
    d.polygon([(x - flip * s * .7, y), (x - flip * s * 1.3, y - s * .45), (x - flip * s * 1.15, y), (x - flip * s * 1.3, y + s * .45)], fill=fin)
    d.polygon([(x - flip * s * .3, y - s * .3), (x - flip * s * .1, y - s * .7), (x + flip * s * .3, y - s * .3)], fill=fin)
    d.ellipse([x - s * .85, y - s * .42, x + s * .85, y + s * .42], fill=col)
    d.ellipse([x + flip * s * .5 - s * .08, y - s * .16, x + flip * s * .5 + s * .08, y], fill=(20, 20, 20))


def poster(i):
    W, H = 512, 768; R = random.Random(i)
    if i == 0:  # travel
        im = grad(W, H, '#e8a040', '#f0d080', '#3a7a8a', '#1e4a5a'); d = ImageDraw.Draw(im)
        for k in range(18):
            a = k / 18 * math.pi; d.polygon([(256, 400), (256 + 600 * math.cos(a), 400 - 600 * math.sin(a)), (256 + 600 * math.cos(a + .08), 400 - 600 * math.sin(a + .08))], fill=C('#f4c060'))
        d.ellipse([156, 300, 356, 500], fill=C('#fff0c0')); d.rectangle([0, 400, W, H], fill=C('#2a6a80'))
        for k in range(14): y = 420 + k * 16; d.line([(R.randint(0, 300), y), (R.randint(250, 512), y)], fill=C('#8ac0c0'), width=4)
        d.rectangle([120, 380, 512, 392], fill=C('#3a2a20'))
        for x in range(130, 512, 40): d.rectangle([x, 392, x + 8, 450], fill=C('#3a2a20'))
        say(d, 'VISIT', 256, 70, 'deco', 300, 50, C('#7a2a1a')); say(d, 'Shell Beach', 256, 150, 'script', 460, 100, C('#a02a1a'))
        d.rectangle([0, 640, W, H], fill=C('#f0e0b8')); say(d, 'BY THE GREEN LINE EXPRESS', 256, 700, 'sans', 440, 44, C('#1e4a2c'))
    elif i == 1:  # aquarium
        im = grad(W, H, '#1e5a5a', '#0c1e2a'); d = ImageDraw.Draw(im)
        for k in range(7):
            x = 40 + k * 75; d.line(smooth([(x, H), (x + 25, 650), (x - 20, 560), (x + 10, 480 - R.randint(0, 80))]), fill=C('#3a8a50'), width=14)
        fishshape(d, 230, 380, 120, C('#e8a030'), 1, C('#c05a20')); fishshape(d, 360, 520, 50, C('#e86a50'), -1); fishshape(d, 130, 540, 40, C('#80c0e0'))
        for k in range(12): x, y, r = 400 + R.randint(-30, 30), 330 - k * 14, R.randint(4, 12); d.ellipse([x - r, y - r, x + r, y + r], outline=C('#c0f0f0'), width=3)
        say(d, "NEPTUNE'S", 256, 90, 'deco', 450, 80, C('#f0d080')); say(d, 'KINGDOM', 256, 180, 'deco', 420, 80, C('#f0d080'))
        say(d, 'AVENUE C  ·  ADMISSION 10¢', 256, 720, 'sans', 420, 36, C('#f0e8d0'))
    elif i == 2:  # cigarettes / coffee
        im = Image.new('RGB', (W, H), C('#8a2a20')); d = ImageDraw.Draw(im)
        d.ellipse([76, 200, 436, 560], fill=C('#e8d8b0'))
        d.rounded_rectangle([170, 330, 320, 470], 20, fill=C('#3a2418')); d.arc([290, 350, 370, 440], -90, 90, fill=C('#3a2418'), width=16); d.ellipse([140, 460, 350, 490], fill=C('#3a2418'))
        for k in range(3): x = 210 + k * 35; d.line(smooth([(x, 315), (x + 12, 290), (x - 10, 265), (x + 5, 240)]), fill=C('#8a6a50'), width=6)
        say(d, 'MIDNIGHT', 256, 100, 'fat', 440, 80, C('#f0d8a0')); say(d, 'COFFEE', 256, 620, 'fat', 400, 80, C('#f0d8a0')); say(d, 'Keeps you up all night', 256, 700, 'serifi', 380, 36, C('#f0d8a0'))
    elif i == 3:  # theatre
        im = Image.new('RGB', (W, H), C('#1c1a24')); d = ImageDraw.Draw(im)
        d.polygon([(256, 180), (90, 620), (420, 620)], fill=C('#3a3648'))
        d.ellipse([226, 330, 286, 390], fill=C('#0c0c10')); d.polygon([(256, 390), (200, 600), (312, 600)], fill=C('#a02a30'))
        for s in (0, 1):
            for k in range(5): x = k * 18 if not s else W - 18 - k * 18; d.rectangle([x, 0, x + 18, H], fill=(120 + (k % 2) * 30, 20, 24))
        say(d, 'TONIGHT', 256, 90, 'deco', 300, 60, C('#e0c070')); say(d, 'The Stranger', 256, 180, 'script', 320, 80, C('#f0e0c0')); say(d, 'ROYAL THEATRE', 256, 690, 'sans', 300, 40, C('#e0c070'))
    elif i == 4:  # automat
        im = Image.new('RGB', (W, H), C('#e8dcc0')); d = ImageDraw.Draw(im)
        d.rectangle([0, 0, W, 200], fill=C('#2a4a3a')); say(d, 'AUTOMAT', 256, 105, 'deco', 440, 100, C('#f0c060'))
        for r in range(4):
            for c in range(4):
                x, y = 56 + c * 102, 240 + r * 100; d.rectangle([x, y, x + 92, y + 90], fill=C('#b8a070'), outline=C('#5a4a30'), width=5)
                d.pieslice([x + 16, y + 40, x + 76, y + 100], 180, 360, fill=R.choice([C('#a04a2a'), C('#d8a040'), C('#6a8a40'), C('#f0f0e0')]))
        say(d, 'GOOD FOOD · FIVE CENTS', 256, 700, 'sans', 420, 44, C('#2a4a3a'))
    else:  # notice
        im = Image.new('RGB', (W, H), C('#ddd2b4')); d = ImageDraw.Draw(im)
        d.rectangle([20, 20, W - 20, H - 20], outline=C('#222222'), width=6)
        say(d, 'NOTICE', 256, 100, 'serifb', 380, 80, C('#222222')); say(d, 'TO PASSENGERS', 256, 180, 'serif', 360, 40, C('#222222'))
        for k in range(16): y = 250 + k * 24; d.line([(70, y), (W - 70 - (R.randint(50, 200) if k % 5 == 4 else 0), y)], fill=C('#55504a'), width=7)
        say(d, 'By order of the Transit Authority', 256, 690, 'serifi', 360, 28, C('#222222'))
    return age(im, .9, 10 + i, 1 if i % 2 else 0)


@job
def posters():
    S = Image.new('RGB', (1536, 1536))
    for i in range(6): S.paste(poster(i), ((i % 3) * 512, (i // 3) * 768))
    save(S, 'posters', 82)


# ------------------------------------------------------------------ Karl's rooms
def chart():
    W, H = 768, 576; R = random.Random(7)
    im = Image.new('RGB', (W, H), C('#d8cba8')); d = ImageDraw.Draw(im)
    land = smooth([(-10, -10), (300, -10), (260, 120), (330, 200), (240, 300), (280, 420), (180, 500), (200, 590), (-10, 590)], 8)
    for k in range(5, 0, -1): d.line([(x + k * 9, y) for x, y in land], fill=C('#b8b8a0'), width=2)
    d.polygon(land, fill=C('#c4b088')); d.line(land, fill=C('#4a3a28'), width=3)
    cx, cy = 560, 300
    for k in range(16):
        a = k / 16 * math.tau; d.line([(cx, cy), (cx + 900 * math.cos(a), cy + 900 * math.sin(a))], fill=C('#b0a080'), width=1)
    for k in range(8):
        a = k / 8 * math.tau; r = 70 if k % 2 == 0 else 40
        d.polygon([(cx + r * math.cos(a), cy + r * math.sin(a)), (cx + 10 * math.cos(a + .8), cy + 10 * math.sin(a + .8)), (cx, cy)], fill=C('#3a2a1c'))
        d.polygon([(cx + r * math.cos(a), cy + r * math.sin(a)), (cx + 10 * math.cos(a - .8), cy + 10 * math.sin(a - .8)), (cx, cy)], fill=C('#8a3a28'))
    for _ in range(120):
        x, y = R.randint(340, 740), R.randint(30, 540)
        if math.dist((x, y), (cx, cy)) > 90: d.text((x, y), str(R.randint(3, 60)), font=font('serifi', 13), fill=C('#5a4a38'))
    d.rectangle([30, 30, 220, 120], fill=C('#e4d8b8'), outline=C('#3a2a1c'), width=3)
    say(d, 'CHART of the', 125, 55, 'serifi', 170, 20, C('#3a2a1c')); say(d, 'COAST', 125, 92, 'serifb', 170, 34, C('#3a2a1c'))
    for k in range(0, W, 24): d.rectangle([k, 0, k + 12, 8], fill=C('#3a2a1c')); d.rectangle([k, H - 8, k + 12, H], fill=C('#3a2a1c'))
    d.rectangle([0, 0, W - 1, H - 1], outline=C('#3a2a1c'), width=8)
    return age(im, 1, 21, 1)


def plate():
    W, H = 768, 576; im = Image.new('RGB', (W, H), C('#e2d6b8')); d = ImageDraw.Draw(im)
    say(d, 'FISHES OF THE COAST', W / 2, 40, 'serifb', 500, 34, C('#3a2a1c'))
    cols = ['#6a7a80', '#a0603a', '#5a7a50', '#8a7a40', '#4a5a7a', '#9a5048']
    nm = ['Gadus', 'Scomber', 'Perca', 'Labrus', 'Clupea', 'Mullus']
    for i in range(6):
        x, y = 140 + (i % 3) * 245, 170 + (i // 3) * 240
        fishshape(d, x + 15, y, 80, C(cols[i]), 1, tuple(int(c * .7) for c in C(cols[i])))
        for k in range(6): d.arc([x - 20 + k * 14, y - 25, x + k * 14, y + 25], -60, 60, fill=C('#e2d6b8'), width=2)
        say(d, f'Fig. {i + 1}.  {nm[i]}', x, y + 70, 'serifi', 180, 20, C('#3a2a1c'))
    d.rectangle([8, 8, W - 8, H - 8], outline=C('#3a2a1c'), width=4)
    return age(im, 1, 22)


def trim(im, k):
    w, h = im.size; return im.crop((int(w * k), int(h * k), int(w * (1 - k)), int(h * (1 - k))))


def sepia(im):
    g = ImageOps.autocontrast(im.convert('L'), 1)
    return ImageOps.colorize(g, C('#2a1c10'), C('#f0e0c0'))


def crayon():
    W, H = 768, 576; R = random.Random(3); im = Image.new('RGB', (W, H), C('#ece6d6')); d = ImageDraw.Draw(im)
    def ln(p, c, w=7):
        for _ in range(3): d.line([(x + R.uniform(-3, 3), y + R.uniform(-3, 3)) for x, y in p], fill=C(c), width=w, joint='curve')
    for k in range(6): ln([(x, 380 + k * 22 + 10 * math.sin(x / 30 + k)) for x in range(20, 750, 20)], '#3a6ac0', 6)
    for k in range(5): ln([(20, 520 + k * 10), (750, 520 + k * 10)], '#d8b040', 9)
    ln([(384 + 60 * math.cos(a / 8), 110 + 60 * math.sin(a / 8)) for a in range(52)], '#e8a020', 9)
    for k in range(12): a = k / 12 * math.tau; ln([(384 + 80 * math.cos(a), 110 + 80 * math.sin(a)), (384 + 115 * math.cos(a), 110 + 115 * math.sin(a))], '#e8a020')
    ln([(120, 360), (150, 400), (260, 400), (290, 360), (120, 360)], '#a03a2a'); ln([(205, 360), (205, 250), (260, 340), (205, 340)], '#555555')
    ln([(560, 470), (560, 420)], '#333333'); ln([(545, 500), (560, 470), (575, 500)], '#333333'); ln([(535, 435), (585, 435)], '#333333'); ln([(560 + 14 * math.cos(a), 405 + 14 * math.sin(a)) for a in range(8)], '#333333')
    d.text((40, 30), 'SHELL BEACH', font=font('child', 54), fill=C('#c03a2a'))
    return age(im, .6, 23)


def pennant():
    W, H = 768, 576; im = Image.new('RGB', (W, H), C('#1e3a6a')); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 60, H], fill=C('#e8e0c8')); say(d, 'MARINERS', 300, H / 2, 'fat', 420, 150, C('#e8c060'))
    return age(im, .6, 24)


@job
def karl():
    cells = [cover(art('herring'), 768, 576), cover(art('waterfan'), 768, 576), cover(art('bass'), 768, 576), cover(art('stow'), 768, 576),
             cover(art('manet'), 768, 576), cover(art('sea'), 768, 576), cover(art('flowers'), 768, 576), sepia(cover(trim(art('beach'), .04), 768, 576)),
             sepia(cover(trim(art('board'), .08), 768, 576)), sepia(cover(trim(art('fam'), .1), 768, 576)), chart(), plate(), crayon(), pennant(), cover(poster(0), 768, 576, .5, .25), cover(poster(1), 768, 576, .5, 0)]
    S = Image.new('RGB', (2048, 1536))
    for i, c in enumerate(cells): S.paste(c.resize((512, 384), Image.LANCZOS), ((i % 4) * 512, (i // 4) * 384))
    save(S, 'karl', 84)


def credits():
    L = ['# Act 3 credits', '', 'Models and drawn artwork for the third act were made for this game by the scripts in `tests/dark-city/act3/`.', '',
         '## Artworks: Art Institute of Chicago (CC0)', '']
    L += [f'- {c}, https://www.artic.edu/artworks/{s.split(":")[1]}' for s, c in ART.values() if s.startswith('aic')]
    L += ['', '## Photographs: Library of Congress, Prints & Photographs Division (public domain)', '']
    L += [f'- {c}, https://tile.loc.gov/storage-services/service/pnp/{s.split(":")[1]}' for s, c in ART.values() if s.startswith('loc')]
    L += ['', '## Typefaces rasterised into the artwork', '']
    L += sorted({f'- {c}, https://github.com/google/fonts/tree/main/{p.rsplit("/", 1)[0]}' for p, c in FONTS.values()})
    open(f'{OUT}/CREDITS.md', 'w').write('\n'.join(L) + '\n')


if __name__ == '__main__':
    for n in sys.argv[1:] or JOBS: JOBS[n]()
    credits()
