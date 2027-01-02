# Painted textures for the sets: signs, posters, dials, facades, documents.
# python3 gen.py <out> <fonts dir> <munch dir>
import sys, os, math, random, glob, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
OUT, FONTS, MUNCH = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
F = {'cond': 'barlowcondensed/BarlowCondensed-SemiBold.ttf', 'sans': 'barlow/Barlow-SemiBold.ttf', 'serif': 'instrumentserif/InstrumentSerif-Regular.ttf',
     'ital': 'instrumentserif/InstrumentSerif-Italic.ttf', 'type': 'courierprime/CourierPrime-Bold.ttf', 'wide': 'michroma/Michroma-Regular.ttf'}
def font(k, s): return ImageFont.truetype(f'{FONTS}/{F[k]}', s)
R = random.Random(11); NR = np.random.default_rng(11)

def noise(w, h, s=8, o=4):
    a = np.zeros((h, w), np.float32)
    for i in range(o):
        n = NR.random((s * 2 ** i, max(2, int(s * 2 ** i * w / h)))).astype(np.float32)
        a += cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC) / 2 ** i
    return (a - a.min()) / (a.max() - a.min())

def age(im, k=0.5):
    a = np.asarray(im.convert('RGB'), np.float32) / 255; h, w = a.shape[:2]
    n = noise(w, h, 4); g = NR.random((h, w)).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum.reduce([xx, yy, w - xx, h - yy]) / (0.15 * min(w, h))
    v = 1 - k * 0.5 * (1 - np.clip(e, 0, 1)) - k * 0.35 * n - 0.06 * g
    a = a * v[..., None] * np.array([1, 0.97, 0.9])
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))

def save(im, n): im.save(f'{OUT}/{n}.png')
def ctext(d, xy, t, f, fill, anchor='mm', **kw): d.text(xy, t, font=f, fill=fill, anchor=anchor, **kw)
def fit(t, k, w, s=200):
    while s > 8 and font(k, s).getlength(t) > w: s -= 2
    return font(k, s)

def sign(n, t, fg, bg, k='cond', w=1024, h=256, sub=None, border=True, aged=0.3):
    im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im)
    if border: d.rectangle([10, 10, w - 10, h - 10], outline=fg, width=6)
    ctext(d, (w / 2, h * (0.4 if sub else 0.5)), t, fit(t, k, w * 0.86, int(h * (0.55 if sub else 0.7))), fg)
    if sub: ctext(d, (w / 2, h * 0.78), sub, fit(sub, 'sans', w * 0.8, int(h * 0.18)), fg)
    save(age(im, aged) if aged else im, n)

def neon(n, t, fg, k='cond', w=1024, h=256):
    im = Image.new('RGB', (w, h), (0, 0, 0)); d = ImageDraw.Draw(im)
    f = fit(t, k, w * 0.88, int(h * 0.72))
    ctext(d, (w / 2, h / 2), t, f, fg); d.rounded_rectangle([12, 12, w - 12, h - 12], 30, outline=fg, width=7)
    g = im.filter(ImageFilter.GaussianBlur(10))
    a = np.asarray(im, np.float32) * 0.9 + np.asarray(g, np.float32) * 0.9
    save(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), n)

sign('s_happydog', 'HAPPY DOG PET SHOP', (250, 220, 120), (120, 20, 25), sub='GENUINE LIVE ANIMALS · EASY TERMS')
sign('s_vanness', 'VAN NESS PET HOSPITAL', (30, 70, 60), (225, 220, 205), 'serif', sub='DR. H. SLOAT · PICKUP & DELIVERY')
sign('s_rosen', 'ROSEN ASSOCIATION', (235, 225, 200), (25, 25, 28), 'wide', aged=0)
sign('s_justice', 'HALL OF JUSTICE', (220, 190, 120), (30, 34, 40), 'serif', sub='SAN FRANCISCO POLICE DEPARTMENT')
sign('s_bryant', 'INSP. H. BRYANT', (30, 30, 30), (200, 190, 160), 'type', 512, 128)
sign('s_garland', 'INSPECTOR GARLAND', (230, 200, 130), (40, 25, 20), 'serif', 512, 128)
sign('s_luft', 'MISS LUFT  PRIVATE', (20, 20, 60), (235, 230, 215), 'type', 512, 160, border=False)
sign('s_munch', 'EDVARD MUNCH', (240, 235, 225), (120, 40, 25), 'serif', sub='PAINTINGS & WOODCUTS 1892–1911 · FINAL DAYS', aged=0)
sign('s_conapt', '3967-C', (200, 195, 180), (50, 50, 48), 'wide', 512, 200, aged=0.8)
sign('s_check', 'CHECKPOINT', (20, 20, 20), (230, 170, 30), sub='HAVE IDENTIFICATION READY')
sign('s_police', 'POLICE', (240, 240, 240), (20, 40, 110), w=512, h=128, border=False)
sign('s_scav', 'BAY AREA SCAVENGERS CO.', (240, 230, 210), (40, 70, 60), 'serif', sub='OFFICES · GEARY STREET')
sign('s_francis', 'ST. FRANCIS', (230, 195, 120), (30, 40, 30), 'serif', 512, 128, aged=0)
sign('s_exit', 'EXIT', (255, 80, 60), (20, 5, 5), w=256, h=128, aged=0)
sign('s_prints', 'PRINTS & ART BOOKS', (40, 35, 30), (225, 215, 195), 'serif', aged=0)
sign('s_penfield', 'PENFIELD', (230, 210, 170), (30, 25, 20), 'wide', 512, 96, border=False, aged=0)
sign('s_vk', 'VOIGT-KAMPFF', (220, 215, 200), (25, 25, 25), 'wide', 512, 80, border=False, aged=0)
neon('n_animals', 'LIVE ANIMALS', (255, 60, 90)); neon('n_goats', 'GOATS', (60, 230, 255)); neon('n_open', 'OPEN', (255, 170, 40), w=512)
neon('n_pets', 'RARE PETS', (140, 255, 120)); neon('n_bar', 'COCKTAILS', (255, 90, 200), 'ital'); neon('n_hotel', 'HOTEL', (255, 120, 50))
neon('n_emigrate', 'EMIGRATE!', (80, 200, 255), 'wide'); neon('n_buster', 'BUSTER FRIENDLY', (255, 200, 60))

# posters
def poster(n, bg, fg, acc, title, lines, art):
    w, h = 512, 720; im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im); art(d, w, h)
    y = 70
    for t in title: ctext(d, (w / 2, y), t, fit(t, 'cond', 450, 110), fg); y += 95
    y = h - 40 - 34 * len(lines)
    for t in lines: ctext(d, (w / 2, y), t, fit(t, 'sans', 440, 28), fg); y += 34
    save(age(im, 0.6), n)
def mars(d, w, h):
    for i in range(60): d.point((R.randrange(w), R.randrange(250, 560)), fill=(255, 255, 255))
    d.ellipse([130, 270, 380, 520], fill=(200, 80, 40)); d.ellipse([170, 300, 260, 360], fill=(170, 60, 30)); d.arc([90, 350, 420, 450], 0, 180, fill=(250, 220, 150), width=6)
    d.polygon([(380, 260), (400, 330), (360, 330)], fill=(240, 240, 240))
poster('p_emigrate', (20, 30, 60), (245, 225, 180), None, ['EMIGRATE', 'OR DEGENERATE!'], ['THE CHOICE IS YOURS', 'U.N. COLONIZATION PROGRAM'], mars)
def smile(d, w, h):
    for i in range(16):
        a = i / 16 * 6.283; d.polygon([(256, 400), (256 + 400 * math.cos(a), 400 + 400 * math.sin(a)), (256 + 400 * math.cos(a + 0.2), 400 + 400 * math.sin(a + 0.2))], fill=(230, 120, 40))
    d.rectangle([0, 0, w, 230], fill=(250, 210, 60)); d.rectangle([0, 580, w, h], fill=(250, 210, 60))
    d.ellipse([156, 300, 356, 500], fill=(250, 230, 200), outline=(40, 20, 20), width=6)
    d.ellipse([205, 360, 230, 395], fill=(40, 20, 20)); d.ellipse([282, 360, 307, 395], fill=(40, 20, 20)); d.chord([196, 370, 316, 470], 0, 180, fill=(150, 30, 30))
poster('p_buster', (250, 210, 60), (120, 20, 20), None, ['BUSTER', 'FRIENDLY'], ['AND HIS FRIENDLY FRIENDS', '23 HOURS A DAY · BIG EXPOSÉ TONIGHT'], smile)
def flute(d, w, h):
    d.polygon([(256, 250), (420, 540), (92, 540)], outline=(220, 180, 90), width=8); d.ellipse([216, 400, 296, 480], outline=(220, 180, 90), width=6)
    for i in range(40): x, y = R.randrange(w), R.randrange(230, 560); d.ellipse([x, y, x + 4, y + 4], fill=(220, 200, 150))
poster('p_opera', (25, 30, 70), (230, 200, 120), None, ['DIE ZAUBERFLÖTE', 'MOZART'], ['LUBA LUFT as PAMINA', 'WAR MEMORIAL OPERA HOUSE'], flute)
def shield(d, w, h):
    d.polygon([(256, 260), (400, 300), (380, 460), (256, 560), (132, 460), (112, 300)], fill=(200, 160, 60)); ctext(d, (256, 400), 'AJAX', font('cond', 90), (40, 40, 50))
poster('p_mountibank', (60, 60, 70), (240, 240, 230), None, ['MOUNTIBANK', 'LEAD SHIELDING'], ['AJAX MODEL · RATED FOR NOON FALLOUT'], shield)
def hill(d, w, h):
    d.polygon([(0, 600), (512, 280), (512, 600)], fill=(120, 95, 70)); d.ellipse([300, 330, 330, 360], fill=(40, 30, 25)); d.polygon([(315, 355), (290, 440), (340, 420)], fill=(40, 30, 25))
poster('p_mercer', (200, 180, 150), (60, 40, 30), None, ['ASCEND', 'TOGETHER'], ['YOU ARE NOT ALONE'], hill)

# dial
def dial(n, label):
    im = Image.new('RGB', (512, 512), (232, 224, 200)); d = ImageDraw.Draw(im); c = 256
    for i in range(41):
        a = math.radians(225 - i * 270 / 40); r0 = 170 if i % 5 == 0 else 195
        col = (40, 130, 60) if i < 24 else (190, 40, 30)
        d.line([(c + r0 * math.cos(a), c - r0 * math.sin(a)), (c + 220 * math.cos(a), c - 220 * math.sin(a))], fill=col, width=8 if i % 5 == 0 else 4)
    ctext(d, (c, 380), label, font('cond', 48), (40, 40, 40)); save(im, n)
dial('dial', 'EMPATHY')

def doc(n, head, w=512, h=660, bg=(225, 218, 200)):
    im = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(im)
    ctext(d, (w / 2, 60), head, fit(head, 'type', w - 80, 40), (40, 40, 60)); y = 120
    while y < h - 60:
        x = 50
        while x < w - 100:
            l = R.randrange(20, 80); d.rectangle([x, y, x + l, y + 7], fill=(80, 80, 100)); x += l + 12
            if R.random() < 0.08: break
        y += 22 if R.random() > 0.1 else 44
    save(age(im, 0.3), n)
doc('doc', 'S.F.P.D. · CONFIDENTIAL'); doc('doc2', 'NEXUS-6 SPECIFICATIONS', bg=(215, 220, 225))
def news():
    im = Image.new('RGB', (512, 660), (210, 205, 190)); d = ImageDraw.Draw(im)
    ctext(d, (256, 50), 'Chronicle', font('serif', 70), (30, 30, 30)); ctext(d, (256, 120), 'RECORD DUCK ON WEST COAST', fit('RECORD DUCK ON WEST COAST', 'cond', 460, 50), (30, 30, 30))
    d.rectangle([30, 160, 250, 330], fill=(110, 105, 100))
    for cx in (30, 190, 350):
        for y in range(350 if cx < 300 else 160, 630, 12): d.rectangle([cx, y, cx + 130 - R.randrange(20), y + 5], fill=(100, 100, 100))
    save(age(im, 0.5), 'news')
news()
def cover(n, t, sub, bg, fg):
    im = Image.new('RGB', (384, 512), bg); d = ImageDraw.Draw(im); d.rectangle([16, 16, 368, 496], outline=fg, width=4)
    y = 120
    for l in t: ctext(d, (192, y), l, fit(l, 'serif', 320, 80), fg); y += 80
    ctext(d, (192, 420), sub, fit(sub, 'sans', 300, 26), fg); save(age(im, 0.4), n)
cover('sidney', ["SIDNEY'S", 'Animal & Fowl', 'Catalogue'], 'JANUARY SUPPLEMENT', (60, 90, 60), (235, 220, 170))
cover('sidney2', ["SIDNEY'S", 'Animal & Fowl', 'Catalogue'], 'FEBRUARY SUPPLEMENT', (120, 50, 40), (235, 220, 170))
cover('score', ['Die', 'Zauberflöte'], 'W. A. MOZART', (90, 70, 50), (230, 210, 170))
cover('mag1', ['AMAZING', 'VOYAGES'], 'CANALS OF MARS', (180, 90, 40), (250, 240, 200))

# facades: colour and emission
def facade(n, base, lit, style):
    w = h = 1024; cols, rows = [(8, 8), (12, 8), (16, 8), (6, 8)][style]
    col = np.ones((h, w, 3), np.float32) * np.array(base) * (0.7 + 0.6 * noise(w, h, 6))[..., None]
    streak = cv2.resize(NR.random((6, 200)).astype(np.float32), (w, h)); col *= (0.75 + 0.4 * streak)[..., None]
    col *= (0.92 + 0.16 * NR.random((h, w, 1))).astype(np.float32)
    em = np.zeros((h, w, 3), np.float32); cw, ch = w // cols, h // rows
    for j in range(rows):
        col[j * ch:j * ch + 10] *= 0.6; col[j * ch + 10:j * ch + 16] *= 1.25
        floor_on = R.random() < 0.6; fc = np.array(R.choice([(1, .68, .38), (1, .78, .52), (.65, .8, 1), (1, .58, .3)]))
        run = 0
        for i in range(cols):
            mx, my = [(cw // 5, ch // 4), (3, ch // 3), (cw // 4, ch // 5), (cw // 8, ch // 4)][style]
            x0, x1, y0, y1 = i * cw + mx, (i + 1) * cw - mx, j * ch + my + 8, (j + 1) * ch - my // 2
            g = np.linspace(1.6, 0.6, y1 - y0)[:, None, None]
            col[y0:y1, x0:x1] = np.array([0.06, 0.07, 0.08]) * R.uniform(0.6, 1.5) * g
            col[y0:y0 + 8, x0:x1] *= 0.4
            col[y1:y1 + 5, x0 - 3:x1 + 3] *= 1.35
            col[y1 + 5:min(h, y1 + 30), x0:x1] *= np.linspace(0.7, 1, min(h, y1 + 30) - y1 - 5)[:, None, None]
            if run > 0 or (floor_on and R.random() < lit * 1.2):
                if run <= 0: run = R.choice([0, 0, 1, 2, 3])
                else: run -= 1
                c = (fc if R.random() < 0.8 else np.array([.6, .8, 1.])) * R.uniform(0.25, 1)
                em[y0:y1, x0:x1] = c * np.linspace(1, 0.45, y1 - y0)[:, None, None]
                if R.random() < 0.5: em[y0:y0 + (y1 - y0) // R.randrange(2, 5), x0:x1] *= 0.3
                if R.random() < 0.4: em[y0:y1, x0:x0 + (x1 - x0) // 3] *= 0.2
                em[y0:y1, (x0 + x1) // 2 - 2:(x0 + x1) // 2 + 2] = 0
            elif lit == 0 and R.random() < 0.3: col[y0:y1, x0:x1] = np.array([0.25, 0.2, 0.15]) * R.uniform(0.5, 1)
    for i in range(cols):
        if style in (2, 3): col[:, i * cw:i * cw + 8] *= 1.3; col[:, i * cw + 8:i * cw + 14] *= 0.6
    save(Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)), n)
    save(Image.fromarray((np.clip(em, 0, 1) * 255).astype(np.uint8)), n + '_e')
facade('fac0', (0.42, 0.40, 0.37), 0.12, 0); facade('fac1', (0.30, 0.32, 0.35), 0.10, 1); facade('fac2', (0.45, 0.40, 0.34), 0.08, 2); facade('fac3', (0.36, 0.35, 0.33), 0.0, 3)

# rug, abstract art, opera backdrop, wallpaper
def rug(n, a, b, c):
    w, h = 1024, 700; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    e = np.minimum.reduce([xx, yy, w - xx, h - yy]); u, v = np.abs(xx - w / 2), np.abs(yy - h / 2)
    A, B, C = map(np.array, (a, b, c)); img = np.ones((h, w, 3)) * A
    # field of small lozenges
    p = 36; lu, lv = (u % p) - p / 2, (v % p) - p / 2; lz = np.abs(lu) + np.abs(lv)
    img[(lz < 12) & (lz > 7)] = A * 0.6 + B * 0.4; img[lz < 3] = C
    # medallion
    ang = np.arctan2(v, u); r = np.hypot(u * 0.75, v) + 10 * np.sin(ang * 16)
    img[r < 190] = C; img[r < 175] = B * 0.8; img[r < 165] = C * 1.3; img[(r < 150) & (lz < 10)] = A
    img[r < 80] = A; img[r < 60] = B; img[r < 30] = C
    cr = np.hypot((w / 2 - 110 - u) * 0.8, h / 2 - 110 - v); img[cr < 150] = C; img[(cr < 135) & (lz < 10)] = B * 0.7
    # border
    t = np.where((np.minimum(xx, w - xx) < np.minimum(yy, h - yy)), yy, xx)
    img[e < 110] = C; img[(e > 30) & (e < 90)] = A * 0.8
    q = np.abs((t % 60) - 30) + np.abs(e - 60); img[(q < 24) & (e > 30) & (e < 90)] = B * 0.85; img[(q < 10)] = C
    for k in (14, 22, 96, 104): img[np.abs(e - k) < 2.5] = B * 0.8
    img = cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.2)
    wear = noise(w, h, 5)
    img = img * (0.7 + 0.45 * wear)[..., None] * (0.85 + 0.3 * NR.random((h, w, 1)))
    l = img.mean(-1, keepdims=True); img = l + (img - l) * 0.75
    save(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)), n)
rug('rug', (0.36, 0.12, 0.09), (0.62, 0.52, 0.38), (0.10, 0.12, 0.18)); rug('rug2', (0.12, 0.2, 0.16), (0.6, 0.5, 0.3), (0.07, 0.08, 0.07)); rug('rug3', (0.42, 0.37, 0.30), (0.55, 0.5, 0.42), (0.3, 0.26, 0.22))

def art(n, pal):
    im = Image.new('RGB', (512, 640), pal[0]); d = ImageDraw.Draw(im)
    for i in range(7):
        x, y, s = R.randrange(400), R.randrange(500), R.randrange(80, 300)
        (d.ellipse if i % 2 else d.rectangle)([x, y, x + s, y + s * R.uniform(0.5, 1.5)], fill=R.choice(pal[1:]))
    save(age(im.filter(ImageFilter.GaussianBlur(2)), 0.4), n)
art('art0', [(210, 200, 180), (190, 90, 40), (40, 60, 80), (220, 170, 60)]); art('art1', [(40, 50, 55), (200, 190, 170), (150, 60, 50), (90, 120, 120)]); art('art2', [(225, 220, 210), (30, 30, 30), (180, 150, 100)])

def backdrop():
    w, h = 1536, 768; yy, xx = np.mgrid[0:h, 0:w] / h
    a = np.stack([0.05 + 0.25 * yy, 0.08 + 0.2 * yy, 0.25 + 0.3 * yy], -1) * (0.8 + 0.4 * noise(w, h, 6))[..., None]
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for i in range(300): x, y, r = R.randrange(w), R.randrange(500), R.choice([1, 1, 2, 3]); d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 240, 200))
    d.ellipse([668, 120, 868, 320], fill=(240, 225, 180)); d.ellipse([720, 100, 900, 290], fill=(30, 40, 90))
    for cx, s in ((300, 260), (1250, 300), (1000, 180)):
        d.polygon([(cx - s, 700), (cx, 700 - s), (cx + s, 700)], fill=(150, 120, 90)); d.polygon([(cx, 700 - s), (cx + s, 700), (cx + s * 0.3, 700)], fill=(90, 75, 80))
    for i in range(9):
        x = 480 + i * 70; d.rectangle([x, 480, x + 36, 720], fill=(190, 160, 120)); d.rectangle([x + 24, 480, x + 36, 720], fill=(120, 100, 90))
    d.rectangle([450, 430, 1090, 485], fill=(200, 170, 125)); d.polygon([(450, 430), (770, 350), (1090, 430)], fill=(170, 140, 105))
    d.rectangle([0, 700, w, h], fill=(120, 100, 80))
    save(age(im.filter(ImageFilter.GaussianBlur(1.5)), 0.5), 'backdrop')
backdrop()

def wallpaper(n, a, b):
    w = h = 512; yy, xx = np.mgrid[0:h, 0:w]
    u, v = (xx % 128) / 128 - 0.5, (yy % 128) / 128 - 0.5
    r = np.hypot(u, v); t = np.arctan2(v, u)
    m = (np.abs(r - 0.28 - 0.08 * np.sin(t * 6)) < 0.03) | (r < 0.07) | (np.abs(np.abs(u) + np.abs(v) - 0.5) < 0.015)
    img = np.where(m[..., None], np.array(b), np.array(a)) * (0.85 + 0.2 * noise(w, h, 4))[..., None]
    save(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)), n)
wallpaper('wp0', (0.55, 0.47, 0.33), (0.42, 0.33, 0.2)); wallpaper('wp1', (0.16, 0.26, 0.2), (0.55, 0.45, 0.22)); wallpaper('wp2', (0.45, 0.12, 0.1), (0.6, 0.42, 0.2))

def keys():
    im = Image.new('RGB', (512, 256), (30, 28, 26)); d = ImageDraw.Draw(im)
    for j in range(4):
        for i in range(10):
            c = R.choice([(220, 200, 160), (200, 90, 50), (90, 140, 150), (220, 170, 60)])
            d.rounded_rectangle([14 + i * 49, 14 + j * 60, 52 + i * 49, 60 + j * 60], 6, fill=c)
            ctext(d, (33 + i * 49, 37 + j * 60), str(R.randrange(100)), font('cond', 22), (30, 30, 30))
    save(im, 'keys')
keys()
def readout(n, t, c=(255, 150, 50)):
    im = Image.new('RGB', (256, 96), (10, 6, 4)); d = ImageDraw.Draw(im); ctext(d, (128, 48), t, font('wide', 56), c); save(im, n)
readout('r594', '594'); readout('r481', '481', (120, 220, 255))

def cork():
    im = Image.new('RGB', (768, 512), (140, 100, 65)); 
    a = np.asarray(im, np.float32) * (0.8 + 0.4 * NR.random((512, 768, 1))); im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    pts = []
    for i in range(9):
        x, y = 40 + (i % 5) * 145 + R.randrange(30), 40 + (i // 5) * 230 + R.randrange(60)
        d.rectangle([x, y, x + 100, y + 130], fill=R.choice([(225, 220, 205), (230, 220, 160), (200, 210, 220)]))
        if i % 2: d.rectangle([x + 15, y + 15, x + 85, y + 90], fill=(90, 90, 95)); d.ellipse([x + 32, y + 25, x + 68, y + 65], fill=(150, 140, 130))
        else:
            for k in range(8): d.line([x + 10, y + 20 + k * 12, x + 90, y + 20 + k * 12], fill=(90, 90, 90), width=3)
        pts.append((x + 50, y + 8))
    for p, q in zip(pts, pts[3:]): d.line([p, q], fill=(170, 30, 30), width=3)
    for p in pts: d.ellipse([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6], fill=(200, 30, 30))
    save(im, 'cork')
cork()

def citymap():
    im = Image.new('RGB', (768, 768), (200, 195, 175)); d = ImageDraw.Draw(im)
    d.polygon([(500, 0), (768, 0), (768, 768), (560, 768), (600, 400)], fill=(140, 160, 170))
    for i in range(0, 768, 28): d.line([(i, 0), (i + 60, 768)], fill=(150, 140, 125), width=2); d.line([(0, i), (560, i - 40)], fill=(150, 140, 125), width=2)
    d.line([(100, 700), (520, 150)], fill=(170, 60, 50), width=6)
    for i in range(6): x, y = R.randrange(150, 500), R.randrange(150, 650); d.ellipse([x - 12, y - 12, x + 12, y + 12], outline=(180, 20, 20), width=5)
    save(age(im, 0.4), 'map')
citymap()

sizes = {}
for f in glob.glob(f'{MUNCH}/*.jpg'):
    n = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGB'); save(im, 'munch_' + n); sizes[n] = im.size[0] / im.size[1]
json.dump(sizes, open(f'{OUT}/munch.json', 'w'))

# ---------------------------------------------------------------- dressing for finish.py
def rgba(col, a, n):
    a = np.clip(a, 0, 1); c = np.broadcast_to(np.array(col, np.float32), (*a.shape, 3)) if np.ndim(col) == 1 else col
    save(Image.fromarray((np.dstack([np.clip(c, 0, 1), a]) * 255).astype(np.uint8), 'RGBA'), n)

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def stencil(n, t, col=(225, 220, 205), w=1024, h=256, k='cond', wear=0.5):
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    lines = t.split('\n'); f = min((fit(l, k, w * 0.92, int(h * 0.9 / len(lines))) for l in lines), key=lambda f: f.size)
    d.multiline_text((w / 2, h / 2), t, font=f, fill=255, anchor='mm', align='center', spacing=int(f.size * 0.12))
    a = np.asarray(im, np.float32) / 255
    a = a * ss(wear * 0.6, wear * 0.6 + 0.25, noise(w, h, 6, 5)) * (0.75 + 0.25 * NR.random((h, w)))
    rgba(np.array(col) / 255, a, n)

def hazard(n='d_hazard'):
    w, h = 1024, 128; yy, xx = np.mgrid[0:h, 0:w]; s = ((xx + yy) // 64) % 2
    c = np.where(s[..., None] == 0, np.array([0.8, 0.58, 0.1]), np.array([0.07, 0.07, 0.07]))
    rgba(c, ss(0.25, 0.45, noise(w, h, 3, 5)) * 0.95, n)

def paint(n='d_paint'):
    w, h = 1024, 128; yy, xx = np.mgrid[0:h, 0:w]
    e = 1 - np.abs(yy / h - 0.5) * 2
    rgba((0.85, 0.85, 0.85), ss(0.3, 0.55, noise(w, h, 3, 5) + e * 0.2 - 0.1) * ss(0.0, 0.15, e + noise(w, h, 8) * 0.1), n)

def damp(n):
    """Water damage: a soft bloom with darker tide lines."""
    S = 512; yy, xx = (np.mgrid[0:S, 0:S] - S / 2) / (S / 2)
    r = np.hypot(xx, yy) + (noise(S, S, 3, 5) - 0.5) * 0.7
    body = (1 - ss(0.2, 0.75, r)) * 0.35
    tide = sum(np.exp(-((r - t) / 0.018) ** 2) * k for t, k in ((0.72, 0.5), (0.55, 0.3), (0.4, 0.2)))
    a = (body + tide * (0.4 + noise(S, S, 5))) * (1 - ss(0.8, 0.98, np.hypot(xx, yy)))
    rgba((0.2, 0.14, 0.08), cv2.GaussianBlur(a.astype(np.float32), (0, 0), 1.5), n)

def run(n):
    """Rain and rust running down from a ledge."""
    w, h = 512, 1024; yy, xx = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    s = cv2.resize(NR.random((1, 90)).astype(np.float32), (w, 1), interpolation=cv2.INTER_CUBIC)
    L = 0.25 + 0.75 * cv2.resize(NR.random((1, 40)).astype(np.float32), (w, 1), interpolation=cv2.INTER_CUBIC)
    a = ss(0.35, 0.9, s) * np.clip(1 - yy / L, 0, 1) ** 1.5 + 0.5 * np.exp(-yy * 9)
    a = a * (0.5 + noise(w, h, 6)) * (1 - ss(0.3, 0.5, np.abs(xx - 0.5))) * ss(0, 0.02, yy)
    rgba((0.14, 0.1, 0.07), a * 0.8, n)

def oil(n):
    S = 512; yy, xx = (np.mgrid[0:S, 0:S] - S / 2) / (S / 2)
    r = np.hypot(xx, yy) + (noise(S, S, 4, 5) - 0.5) * 0.8
    a = (1 - ss(0.25, 0.7, r)) * (0.5 + 0.5 * noise(S, S, 8)) * (1 - ss(0.75, 0.98, np.hypot(xx, yy)))
    rgba((0.03, 0.028, 0.025), a * 0.8, n)

def crack(n):
    S = 768; im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
    def go(x, y, a, L, w):
        while L > 0 and 10 < x < S - 10 and 10 < y < S - 10:
            a += R.uniform(-0.45, 0.45); nx, ny = x + math.cos(a) * 10, y + math.sin(a) * 10
            d.line([x, y, nx, ny], fill=255, width=max(1, int(w))); x, y = nx, ny; L -= 10; w *= 0.975
            if R.random() < 0.07 and w > 2: go(x, y, a + R.choice([-0.9, 0.9]), L * 0.5, w * 0.6)
    go(S / 2, 20, 1.57, 720, 6)
    rgba((0.05, 0.045, 0.04), np.asarray(im.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255, n)

def stripe_paper(n):
    """Quiet striped wallpaper."""
    S = 512; yy, xx = np.mgrid[0:S, 0:S]
    u = (xx % 64) / 64; v = ((yy + (xx // 64) % 2 * 64) % 128) / 128
    band = (u < 0.42).astype(np.float32); pin = (np.abs(u - 0.5) < 0.02).astype(np.float32)
    motif = (np.abs(np.hypot((u - 0.75) * 2, (v - 0.5) * 2) - 0.22) < 0.04).astype(np.float32)
    base, alt = np.array([0.56, 0.58, 0.52]), np.array([0.47, 0.5, 0.45])
    k = np.clip(band * 0.8 + pin + motif * 0.8, 0, 1)[..., None]
    img = (base * (1 - k) + alt * k) * (0.94 + 0.08 * NR.random((S, S, 1)))
    save(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), n)

def print_(n, sky, land, sun, kind):
    """A framed mid-century landscape print."""
    w, h = 480, 600; yy, xx = np.mgrid[0:h, 0:w] / h
    a = np.ones((h, w, 3)) * np.array(sky) * (0.85 + 0.3 * yy)[..., None]
    cx, cy = (0.5, 0.36) if kind == 0 else (0.3, 0.3)
    a[np.hypot(xx - cx, yy - cy) < 0.13] = sun
    for i, c in enumerate(land):
        ridge = 0.55 + i * 0.13 + 0.06 * np.sin(xx * (5 + i * 2) + i * 2 + kind) + 0.02 * np.sin(xx * 17 + i)
        a[yy > ridge] = c
    if kind == 1:
        for x in (0.55, 0.62, 0.68):
            a[(np.abs(xx - x) < (yy - 0.35) * 0.18) & (yy > 0.35 + (x - 0.55)) & (yy < 0.85)] = np.array(land[-1]) * 0.7
    a = a * (0.93 + 0.1 * noise(w, h, 16))[..., None]
    im = Image.new('RGB', (w + 120, h + 120), (215, 208, 190)); im.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)), (60, 60))
    save(age(im, 0.25), n)

def schematic(n='schem'):
    w, h = 768, 560; im = Image.new('RGB', (w, h), (30, 60, 100)); d = ImageDraw.Draw(im); c = (200, 215, 230)
    for i in range(0, w, 32): d.line([i, 0, i, h], fill=(45, 78, 120))
    for i in range(0, h, 32): d.line([0, i, w, i], fill=(45, 78, 120))
    d.ellipse([200, 170, 520, 330], outline=c, width=4); d.ellipse([500, 110, 610, 210], outline=c, width=4)
    for x in (250, 300, 430, 480): d.line([x, 310, x + 10, 450], fill=c, width=6); d.ellipse([x - 8, 370, x + 16, 394], outline=c, width=3)
    for i in range(7): d.arc([260 + i * 30, 190, 300 + i * 30, 310], 270, 90, fill=c, width=3)
    d.arc([90, 120, 260, 300], 120, 300, fill=c, width=4); d.rectangle([330, 220, 400, 270], outline=c, width=3)
    for p, q in (((360, 220), (300, 80)), ((560, 160), (680, 80)), ((490, 380), (640, 400)), ((240, 250), (90, 400))):
        d.line([p, q], fill=c, width=2); d.line([q, (q[0] + 60, q[1])], fill=c, width=2)
    ctext(d, (560, 510), 'FELINE CHASSIS · MK IV', font('type', 28), c); d.rectangle([8, 8, w - 8, h - 8], outline=c, width=4)
    save(age(im, 0.4), n)

def booth_inside(n='booth_in'):
    w, h = 768, 448; im = Image.new('RGB', (w, h), (22, 30, 34)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, 60], fill=(60, 75, 80)); d.rectangle([200, 20, 560, 40], fill=(170, 200, 210))
    for i in range(3):
        x = 90 + i * 210; d.rectangle([x, 150, x + 170, 280], fill=(10, 12, 14)); d.rectangle([x + 12, 162, x + 158, 268], fill=[(60, 140, 120), (150, 110, 50), (60, 100, 150)][i])
        for k in range(6): d.line([x + 24, 176 + k * 15, x + 60 + R.randrange(80), 176 + k * 15], fill=(200, 230, 220), width=4)
    d.rectangle([0, 320, w, h], fill=(14, 16, 18)); d.rectangle([40, 300, 700, 325], fill=(40, 45, 48))
    save(age(im.filter(ImageFilter.GaussianBlur(3)), 0.6), n)

hazard(); paint(); damp('d_damp0'); damp('d_damp1'); run('d_run0'); run('d_run1'); oil('d_oil0'); oil('d_oil1')
crack('d_crack0'); crack('d_crack1')
stencil('d_stop', 'STOP', (230, 225, 210), 1024, 512); stencil('d_lane', 'LANE 2', (225, 180, 60)); stencil('d_sfpd', 'S.F.P.D.', (225, 225, 220), 768, 256)
stencil('d_fl14', '14', (220, 215, 200), 512, 512, wear=0.6)
stencil('d_condemned', 'CONDEMNED', (170, 45, 35), 1024, 256, wear=0.55)
stripe_paper('wp3'); schematic(); booth_inside()
print_('print0', (0.78, 0.7, 0.55), [(0.62, 0.45, 0.3), (0.45, 0.3, 0.22), (0.25, 0.2, 0.18)], (0.75, 0.35, 0.18), 0)
print_('print1', (0.62, 0.68, 0.66), [(0.42, 0.5, 0.5), (0.3, 0.38, 0.38), (0.18, 0.24, 0.25)], (0.85, 0.75, 0.5), 1)
sign('s_wedge', 'FLYING WEDGE', (235, 235, 230), (20, 40, 100), sub='S.F.P.D. SCREENING POINT · ALL VEHICLES STOP')
sign('s_lift', 'CAPACITY 12 PERSONS', (40, 30, 20), (180, 150, 90), 'serif', 512, 128, sub='INSPECTED 1991', aged=0.2)
sign('s_hv', 'DANGER · HIGH VOLTAGE', (30, 25, 20), (220, 170, 30), w=512, h=128, aged=0.6)
