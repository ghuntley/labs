# Packs the pictures that hang in the game into one atlas: public-domain paintings from museum
# open-access collections, plus a drawn anatomy chart and poster.
#   python3 tests/feed/art/pictures.py <cache dir>
import sys, os, json, math, random, urllib.request
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageEnhance
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import GAME

CACHE = (sys.argv[1] if len(sys.argv) > 1 else '/tmp/feed/src') + '/art'
os.makedirs(CACHE, exist_ok=True)
H = {'User-Agent': 'FeedGameBuild/1.0 (https://labs.ghuntley.com)'}
# name: (source, crop as fractions)
SRC = {
    'boat': ('aic:a4:3192ae4d-ffca-fe91-af12-2ca681f43e13', (.42, 0, 1, 1)),       # Martin Johnson Heade, York Harbor, Coast of Maine
    'ships': ('w1:https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Clipper_Ship_Southern_Cross_Leaving_Boston_Harbor_1851FXD.jpg/960px-Clipper_Ship_Southern_Cross_Leaving_Boston_Harbor_1851FXD.jpg', None),
    'anc1': ('cma:109247', None), 'anc2': ('cma:99429', (0, 0, 1, .72)), 'anc3': ('cma:141936', (.25, 0, .9, 1)),
    'hope': ('cma:169662', (.36, .3, .97, .98)),
}
ORDER = ['boat', 'ships', 'anc1', 'anc2', 'anc3', 'hope', 'chart', 'poster']


def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60).read()


def load(src):
    k, rest = src.split(':', 1)
    if k == 'cma':
        p = f'{CACHE}/{rest}.jpg'
        if not os.path.exists(p): open(p, 'wb').write(get(json.loads(get(f'https://openaccess-api.clevelandart.org/api/artworks/{rest}'))['data']['images']['web']['url']))
    elif k == 'aic':
        n, i = rest.split(':'); p = f'{CACHE}/{n}.jpg'
        if not os.path.exists(p): open(p, 'wb').write(get(f'https://www.artic.edu/iiif/2/{i}/full/843,/0/default.jpg'))
    else:
        p = f'{CACHE}/{k}.jpg'
        if not os.path.exists(p): open(p, 'wb').write(get(rest))
    return Image.open(p).convert('RGB')


def font(n, f='Arimo-Bold'):
    for p in (f'/usr/share/fonts/truetype/croscore/{f}.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(p): return ImageFont.truetype(p, n)
    return ImageFont.load_default()


def chart():
    """A schematic medical chart of a figure wired for the feed."""
    W, Hh = 600, 800; im = Image.new('RGB', (W, Hh), (236, 232, 220)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 70], fill=(40, 90, 120)); d.text((W / 2, 36), 'NEURAL INTEGRATION', font=font(36), fill='white', anchor='mm')
    cx, ink, fill = 300, (90, 60, 55), (222, 170, 150)
    def limb(a, b, w):
        d.line([a, b], fill=ink, width=w + 6); d.line([a, b], fill=fill, width=w)
        for p in (a, b): d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=fill)
    for s in (-1, 1):
        limb((cx + s * 70, 270), (cx + s * 110, 390), 34); limb((cx + s * 110, 390), (cx + s * 135, 500), 26)
        limb((cx + s * 35, 470), (cx + s * 45, 610), 48); limb((cx + s * 45, 610), (cx + s * 50, 740), 34)
    limb((cx, 200), (cx, 250), 36)
    d.rounded_rectangle([cx - 78, 245, cx + 78, 490], 40, fill=fill, outline=ink, width=3)
    d.ellipse([cx - 52, 100, cx + 52, 222], fill=fill, outline=ink, width=3)
    d.chord([cx - 44, 106, cx + 44, 190], 180, 360, fill=(200, 110, 130), outline=ink, width=2)
    r = random.Random(3)
    for i in range(14):
        x, y = cx + r.randint(-34, 34), r.randint(115, 145); d.arc([x - 10, y - 6, x + 10, y + 6], 0, 200, fill=(140, 60, 80), width=2)
    d.rectangle([cx - 8, 150, cx + 8, 166], fill=(40, 160, 220))
    blue = (40, 130, 200)
    d.line([(cx, 166), (cx, 470)], fill=blue, width=6)
    for s in (-1, 1):
        d.line([(cx, 260), (cx + s * 70, 272), (cx + s * 110, 390), (cx + s * 135, 500)], fill=blue, width=3)
        d.line([(cx, 470), (cx + s * 35, 480), (cx + s * 45, 610), (cx + s * 50, 740)], fill=blue, width=3)
        for k in range(6): d.arc([cx - 60, 280 + k * 20, cx + 60, 330 + k * 20], 200 if s < 0 else 270, 270 if s < 0 else 340, fill=ink, width=3)
    d.ellipse([cx + 5, 320, cx + 45, 365], fill=(180, 40, 50))
    for i, (x, y) in enumerate([(cx, 130), (cx, 158), (cx + 25, 340), (cx - 110, 390), (cx + 45, 610), (cx, 420)]):
        s = -1 if i % 2 == 0 else 1; ex = 20 if s < 0 else W - 130; ey = 120 + i * 100
        d.line([(x, y), (ex + (110 if s < 0 else 0), ey)], fill=(80, 80, 80), width=2)
        for k in range(3): d.rectangle([ex, ey - 12 + k * 12, ex + r.randint(60, 105), ey - 6 + k * 12], fill=(110, 110, 110))
    for (x, y) in [(cx, 135), (cx + 25, 342), (cx - 110, 390), (cx + 45, 610)]:
        for rr in (30, 18): d.ellipse([x - rr, y - rr, x + rr, y + rr], outline=(220, 30, 30), width=4)
    return im


def poster():
    """A faded lecture poster for a dead programming language."""
    W, Hh = 600, 800; im = Image.new('RGB', (W, Hh), (214, 196, 150)); d = ImageDraw.Draw(im); r = random.Random(5)
    d.rectangle([20, 20, W - 20, Hh - 20], outline=(120, 40, 30), width=8)
    d.text((W / 2, 110), 'FORTRAN', font=font(110, 'Tinos-Bold'), fill=(120, 40, 30), anchor='mm')
    d.text((W / 2, 200), 'VENI · VIDI · VICI', font=font(44, 'Tinos-Bold'), fill=(50, 40, 30), anchor='mm')
    d.rectangle([150, 260, 450, 470], fill=(50, 60, 55)); d.rectangle([170, 280, 430, 450], fill=(20, 40, 25))
    for i, t in enumerate(['10 PRINT "HELLO"', '20 GOTO 10', '30 REM VENI', '40 END']): d.text((185, 295 + i * 36), t, font=font(24, 'Cousine-Bold'), fill=(110, 230, 120))
    for i in range(9):
        x = 70
        while x < 500:
            w = r.randint(20, 80); d.rectangle([x, 520 + i * 26, min(530, x + w), 530 + i * 26], fill=(90, 75, 60)); x += w + 12
    return im.filter(ImageFilter.GaussianBlur(.8))


S = 512
atlas = Image.new('RGB', (S * 4, S * 2))
for i, n in enumerate(ORDER):
    if n in SRC:
        src, crop = SRC[n]; im = load(src)
        if crop: im = im.crop((int(crop[0] * im.width), int(crop[1] * im.height), int(crop[2] * im.width), int(crop[3] * im.height)))
        im = ImageOps.autocontrast(im, cutoff=.5, preserve_tone=True)
        print(n, round(im.width / im.height, 2))
    else: im = chart() if n == 'chart' else poster()
    atlas.paste(im.resize((S, S), Image.LANCZOS), ((i % 4) * S, (i // 4) * S))
atlas.save(f'{GAME}/assets/tex/art.webp', quality=82, method=6)
