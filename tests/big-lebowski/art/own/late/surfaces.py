"""Surfaces and scanned models for the `late` sets.
    /tmp/bl/env/bin/python tests/big-lebowski/art/own/late/surfaces.py [tex|paint|models|crags]"""
import os, sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../..')); sys.path.insert(0, HERE)
import extkit
from atlas import CELLS

O = 'late'
# name: (poly haven id, kind, tile, depth, options)
HAVEN = {
    'late_concrete': ('concrete_layers_02', 'stone', 3.0, .012, dict(sat=.6, gain=1.25)),
    'late_terrazzo': ('terrazzo_tiles', 'floor', 1.6, .003, dict(gain=1.5, sat=.7, rough=.35)),
    'late_lino': ('old_linoleum_flooring_01', 'floor', 2.0, .003, dict(sat=.55, rough=.4)),
    'late_tile': ('long_white_tiles', 'glaze', 1.2, .008, dict(rough=.2, clip=1)),
    'late_rock': ('rock_face_03', 'stone', 5.0, .08, dict(clip=1)),
    'late_cliffrock': ('cliff_side', 'stone', 7.0, .15, dict(sat=.45, gain=1.45)),
    'late_trail': ('rocky_trail', 'ground', 3.0, .04, dict(sat=.5, gain=1.3)),
    'late_teak': ('teak_veneer', 'polish', 1.5, .002, dict(rough=.4)),
    'late_walnut': ('american_walnut_veneer', 'polish', 1.5, .002, dict(rough=.38)),
    'late_slats': ('hinoki_planks', 'wood', 1.6, .012, dict(clip=1)),
    'late_stucco': ('white_stucco', 'plaster', 2.5, .01, {}),
    'late_block': ('concrete_block_wall', 'stone', 2.4, .02, dict(clip=1, gain=1.6)),
    'late_walk': ('concrete_pavement', 'floor', 3.0, .012, dict(clip=1, gain=1.3)),
    'late_dry': ('withered_grass', 'ground', 3.0, .04, {}),
    'late_marble': ('marble_tiles', 'glaze', 2.4, .003, dict(rough=.2, sss=.3)),
    'late_gingham': ('fabric_pattern_07', 'cloth', .6, .003, dict(sheen=.4)),
}

MODELS = {
    'late_lounge': ('mid_century_lounge_chair', 1800),
    'late_desk': ('metal_office_desk', 1600),
    'late_gnome': ('garden_gnome', 1500),
    'late_hydrant': ('fire_hydrant', 700, 'aged'),
    'late_trashcan': ('metal_trash_can', 700, 'rust'),
    'late_trashbag': ('trashbag', 400),
    'late_carton': ('cardboard_box_01', 200),
    'late_aircon': ('exterior_aircon_unit', 500, 'rusted'),
    'late_utilbox': ('utility_box_01', 400),
    'late_boulder': ('namaqualand_boulder_05', 1400),
    'late_boulder2': ('boulder_01', 1200),
    'late_covered': ('covered_car', 1200),
    'late_register': ('CashRegister_01', 1200),
    'late_tv': ('television_02', 600),
    'late_wetfloor': ('WetFloorSign_01', 300),
    'late_monobloc': ('plastic_monobloc_chair_01', 500),
    'late_ottoman': ('Ottoman_01', 400),
    'late_sofa': ('sofa_03', 2000),
}

# Scanned crags for the bluff and the beach, in an atlas of their own.
CRAGS = {
    'late_crag1': ('rock_face_01', 5000), 'late_crag2': ('rock_face_02', 5000),
    'late_crag3': ('namaqualand_boulder_04', 2000), 'late_crag4': ('namaqualand_cliff_02', 6000),
}


def crags():
    """Packs CRAGS into the surface `late_crags`."""
    import glob
    extkit.models('late_crags', CRAGS, cell=1024)
    t = f'{extkit.GAME}/assets/tex/x'
    for f in glob.glob(f'{t}/late_crags_scan*'): os.replace(f, f.replace('late_crags_scan', 'late_crags'))
    # bring all four to one sun-bleached coastal stone
    a = np.asarray(Image.open(f'{t}/late_crags.webp').convert('RGB'), np.float32) / 255; a = a.copy(); h = a.shape[0] // 2
    for y in (0, h):
        for x in (0, h):
            q = a[y:y + h, x:x + h]; g = q @ np.array([.3, .59, .11], np.float32); m = np.median(g)
            q = g[..., None] + (q - g[..., None]) * .55
            a[y:y + h, x:x + h] = np.clip(q * (.56 / max(m, .05)) * np.array([1.06, 1.0, .92], np.float32), 0, 1)
    Image.fromarray((a * 255).astype(np.uint8)).save(f'{t}/late_crags.webp', 'WEBP', quality=82, method=5)
    e = extkit.load('late_crags')['surf']['late_crags_scan']; os.remove(f'{extkit.GAME}/js/ext/late_crags.js')
    d = extkit.load(O); d['surf']['late_crags'] = {**e, 'tex': 'x/late_crags'}; extkit.save(O, d)

FONTS = {'sans': ['liberation/LiberationSans-Bold.ttf', 'dejavu/DejaVuSans-Bold.ttf'], 'reg': ['liberation/LiberationSans-Regular.ttf', 'dejavu/DejaVuSans.ttf'],
         'ital': ['liberation/LiberationSans-BoldItalic.ttf', 'dejavu/DejaVuSans-Bold.ttf'], 'serif': ['liberation/LiberationSerif-Bold.ttf', 'dejavu/DejaVuSerif-Bold.ttf'],
         'serifit': ['liberation/LiberationSerif-BoldItalic.ttf', 'dejavu/DejaVuSerif-Bold.ttf'], 'mono': ['liberation/LiberationMono-Bold.ttf', 'dejavu/DejaVuSansMono-Bold.ttf']}


def font(k, s):
    for f in FONTS[k]:
        p = '/usr/share/fonts/truetype/' + f
        if os.path.exists(p): return ImageFont.truetype(p, int(s))
    return ImageFont.load_default(int(s))


def text(d, xy, s, k, size, fill, maxw=None, anchor='mm'):
    f = font(k, size)
    if maxw:
        w = d.textlength(s, font=f)
        if w > maxw: f = font(k, size * maxw / w)
    d.text(xy, s, font=f, fill=fill, anchor=anchor)


def noise(n, scale, seed=0, m=None):
    r = np.random.default_rng(seed); a = ndimage.gaussian_filter(r.random((m or n, n)), scale, mode='wrap')
    return (a - a.min()) / (a.max() - a.min() + 1e-9)


def fbm(n, seed=0, base=64, o=5, m=None):
    t = sum(noise(n, max(.6, base / 2 ** i), seed + i, m) / 2 ** i for i in range(o)); return (t - t.min()) / (t.max() - t.min())


def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


def grad(w, h, a, b):
    t = np.linspace(0, 1, h)[:, None, None]; return Image.fromarray((np.broadcast_to(C(a) * (1 - t) + C(b) * t, (h, w, 3)) * 255).astype(np.uint8))


# ------------------------------------------------------------------ tiling surfaces
def tiling():
    N = 512; y, x = np.mgrid[0:N, 0:N] / N
    # glossy dream checkerboard, two by two squares per tile
    k = ((x * 2).astype(int) + (y * 2).astype(int)) % 2
    fx, fy = (x * 2) % 1, (y * 2) % 1; edge = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy))
    vein = fbm(N, 3, 40); col = np.where(k[..., None] == 1, C('#e9e6de') * (.93 + .08 * vein[..., None]), C('#141418') * (.8 + .6 * vein[..., None]))
    extkit.surface(O, 'late_checker', col, kind='glaze', tile=1.0, rough=.12 + .1 * vein, height=np.clip(edge * 60, 0, 1), depth=.003, coat=.8)
    # lacquered maple lane boards
    b = (x * 13).astype(int); r = np.random.default_rng(5); tone = r.uniform(.85, 1.08, 13)[b]
    grain = ndimage.gaussian_filter(r.random((N, N)), (30, 1), mode='wrap'); grain = (grain - grain.mean()) / grain.std()
    seam = ((x * 13) % 1 < .04)
    col = C('#c89a60') * (tone + grain * .04)[..., None] * np.where(seam, .7, 1)[..., None]
    extkit.surface(O, 'late_maple', col, kind='polish', tile=.36, rough=.14 + .03 * grain, height=np.where(seam, .2, .8), depth=.001, coat=1.0)
    # speckled formica
    sp = r.random((N, N)); sp = ndimage.gaussian_filter(sp, .8, mode='wrap'); fl = (sp > sp.mean() + 1.6 * sp.std())
    col = C('#d8ccb0') * (.95 + .08 * fbm(N, 8, 30)[..., None]); col[fl] *= .7
    extkit.surface(O, 'late_formica', col, kind='glaze', tile=.8, rough=.25, height=fbm(N, 9, 8), depth=.001, relief=.3)
    # acoustic ceiling tile
    fx, fy = (x * 2) % 1, (y * 4) % 1; grid = (np.minimum(fx, 1 - fx) < .012) | (np.minimum(fy, 1 - fy) < .024)
    pits = ndimage.gaussian_filter(r.random((N, N)), 1.2, mode='wrap'); pits = (pits - pits.mean()) / pits.std()
    col = C('#cfc8b8') * (1 - .08 * (pits > 1.3))[..., None] * (.92 + .1 * fbm(N, 11, 50)[..., None]); col[grid] = C('#e8e4da')
    extkit.surface(O, 'late_ceiling', col, kind='chalk', tile=1.2, rough=.9, height=np.where(grid, 1., .5 + .1 * pits), depth=.006)
    # chintz upholstery under a plastic cover
    im = Image.new('RGB', (N, N), '#c9b48e'); d = ImageDraw.Draw(im); rr = random.Random(4)
    def wrapdraw(f, px, py):
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): f(px + ox, py + oy)
    for i in range(70):
        px, py, a = rr.uniform(0, N), rr.uniform(0, N), rr.uniform(0, 6.28); c = rr.choice(['#6f7a4a', '#7d8a58', '#5e6a44'])
        wrapdraw(lambda X, Y: d.polygon([(X, Y), (X + 30 * math.cos(a - .3), Y + 30 * math.sin(a - .3)), (X + 52 * math.cos(a), Y + 52 * math.sin(a)), (X + 30 * math.cos(a + .3), Y + 30 * math.sin(a + .3))], fill=c), px, py)
    for i in range(16):
        px, py, R = (i % 4 + rr.uniform(.2, .8)) * 128, (i // 4 + rr.uniform(.2, .8)) * 128, rr.uniform(22, 36); c = rr.choice([('#a8483a', '#c8705a'), ('#b8703a', '#d8a060'), ('#8a3a40', '#b8606a')])
        def rose(X, Y):
            for j in range(7):
                a = j * .9; d.ellipse([X + R * .5 * math.cos(a) - R * .5, Y + R * .5 * math.sin(a) - R * .5, X + R * .5 * math.cos(a) + R * .5, Y + R * .5 * math.sin(a) + R * .5], fill=c[0])
            for j in range(5):
                a = j * 1.26; d.ellipse([X + R * .25 * math.cos(a) - R * .3, Y + R * .25 * math.sin(a) - R * .3, X + R * .25 * math.cos(a) + R * .3, Y + R * .25 * math.sin(a) + R * .3], fill=c[1])
            d.ellipse([X - R * .15, Y - R * .15, X + R * .15, Y + R * .15], fill='#6a2a20')
        wrapdraw(rose, px, py)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
    extkit.surface(O, 'late_floral', a, kind='cloth', tile=.7, rough=.3, height=fbm(N, 12, 20), depth=.004, coat=.7)
    # channel-tufted vinyl
    ch = np.sin((x * 6 % 1) * math.pi) ** .6; wr = fbm(N, 14, 16)
    extkit.surface(O, 'late_tuft', C('#a8201c') * (.6 + .4 * ch)[..., None] * (.9 + .15 * wr[..., None]), kind='leather', tile=.6, rough=.32 + .1 * wr, height=ch * .9 + wr * .1, depth=.015, relief=6, coat=.3)
    # honey travertine
    st = ndimage.gaussian_filter(r.random((N, N)), (40, 3), mode='wrap'); st = (st - st.min()) / (st.max() - st.min())
    pit = ndimage.gaussian_filter(r.random((N, N)), (5, 1.2), mode='wrap'); pit = np.clip((pit - pit.mean()) / pit.std() - 1.5, 0, 1)
    col = C('#b98a52') * (.78 + .4 * st[..., None]) * (1 - .4 * pit[..., None])
    extkit.surface(O, 'late_travertine', col, kind='glaze', tile=1.8, rough=.28 + .4 * pit, height=.8 - pit * .7 + st * .1, depth=.004, sss=.3, seams=[1.2, 1.8])
    # pool mosaic
    n = 16; ix, iy = (x * n).astype(int), (y * n).astype(int); t = r.uniform(.8, 1.15, (n, n))[iy, ix]
    g = ((x * n) % 1 < .08) | ((y * n) % 1 < .08)
    col = C('#3aa8c8') * t[..., None]; col[g] = C('#a8c8c8')
    extkit.surface(O, 'late_pool', col, kind='glaze', tile=.8, rough=.2, height=np.where(g, 0., 1.), depth=.004)
    # bamboo blind
    sl = np.sin((y * 24 % 1) * math.pi); t = r.uniform(.8, 1.1, 24)[(y * 24).astype(int)]
    cord = ((x * 3) % 1 < .02)
    col = C('#b08a58') * (t * (.6 + .4 * sl))[..., None]; col[cord] = C('#5a4030')
    extkit.surface(O, 'late_bamboo', col, kind='wood', tile=.5, rough=.7, height=sl, depth=.008, relief=4)
    # lit city windows for night backdrops
    im = Image.new('RGB', (N, N), '#05060a'); d = ImageDraw.Draw(im); rr = random.Random(2)
    for j in range(16):
        for i in range(16):
            if rr.random() < .35: d.rectangle([i * 32 + 8, j * 32 + 8, i * 32 + 24, j * 32 + 26], fill=rr.choice(['#ffc070', '#ffd8a0', '#c0d8ff', '#ff9a50']))
    extkit.surface(O, 'late_citywin', im, tile=40, emit=1.2)


# ------------------------------------------------------------------ the atlas
def figure(d, x, y, s, c, bulk=1.):
    d.ellipse([x - 12 * s, y - 90 * s, x + 12 * s, y - 64 * s], fill=c)
    d.polygon([(x - 26 * s * bulk, y - 60 * s), (x + 26 * s * bulk, y - 60 * s), (x + 14 * s, y - 10 * s), (x - 14 * s, y - 10 * s)], fill=c)
    d.line([(x - 8 * s, y - 12 * s), (x - 16 * s, y + 50 * s)], fill=c, width=int(13 * s)); d.line([(x + 8 * s, y - 12 * s), (x + 16 * s, y + 50 * s)], fill=c, width=int(13 * s))


def paint(name, w, h):
    r = random.Random(name); im = Image.new('RGB', (w, h), '#ddd'); d = ImageDraw.Draw(im); m = w * .86
    if name == 'poster_wind':
        im = grad(w, h, '#1a1410', '#6a1a14'); d = ImageDraw.Draw(im)
        for i in range(9): d.arc([20 + i * 6, 80 + i * 14, w - 20, 300 - i * 6], 200, 340, fill='#e8d8b0', width=3)
        d.line([(w / 2, 280), (w / 2 - 10, 200), (w / 2 + 40, 130)], fill='#f0e0c0', width=12); d.ellipse([w / 2 - 24, 170, w / 2 + 4, 198], fill='#f0e0c0')
        d.line([(w / 2, 280), (w / 2 + 60, 300)], fill='#f0e0c0', width=10)
        text(d, (w / 2, 40), 'DANCE QUINTET', 'serif', 34, '#f0d8a0', m); text(d, (w / 2, 72), 'Cycle: "My Recurring' , 'serifit', 22, '#f0d8a0', m); text(d, (w / 2, 96), 'Lower Back"', 'serifit', 22, '#f0d8a0', m)
        text(d, (w / 2, h - 50), 'Choreography by MARTY', 'sans', 20, '#f0d8a0', m); text(d, (w / 2, h - 24), 'ONE NIGHT ONLY', 'reg', 16, '#c8a880', m)
    elif name == 'poster_canyon':
        im = grad(w, h, '#e8a040', '#8a2a14'); d = ImageDraw.Draw(im)
        d.ellipse([w * .3, h * .3, w * .7, h * .3 + w * .4], fill='#ffe0a0')
        d.polygon([(0, h), (0, h * .45), (60, h * .45), (80, h * .6), (170, h * .6), (190, h * .4), (w, h * .4), (w, h)], fill='#3a140c')
        figure(d, w / 2, h * .72, 1.0, '#140806'); d.rectangle([w / 2 - 26, h * .72 - 86, w / 2 + 26, h * .72 - 80], fill='#140806'); d.rectangle([w / 2 - 12, h * .72 - 100, w / 2 + 12, h * .72 - 84], fill='#140806')
        text(d, (w / 2, 44), 'OUTCAST', 'serif', 54, '#fff0d0', m); text(d, (w / 2, 92), 'CANYON', 'serif', 54, '#fff0d0', m)
        text(d, (w / 2, h - 22), 'Written by A. D. Sellers', 'serifit', 20, '#f0d0a0', m)
    elif name in ('poster_flex', 'poster_fury'):
        flex = name == 'poster_flex'
        im = grad(w, h, '#ff3a9a' if flex else '#102040', '#30d0e0' if flex else '#e05010'); d = ImageDraw.Draw(im)
        for i in range(12): a = i * .52; d.line([(w / 2, h * .55), (w / 2 + 400 * math.cos(a), h * .55 + 400 * math.sin(a))], fill='#ffffff' if flex else '#ffb030', width=4)
        figure(d, w / 2, h * .66, 1.6, '#c88a60', 1.5)
        for s in (-1, 1):
            d.line([(w / 2 + s * 55, h * .66 - 88), (w / 2 + s * 95, h * .66 - 90), (w / 2 + s * 95, h * .66 - 140)], fill='#c88a60', width=24)
            d.ellipse([w / 2 + s * 75 - 16, h * .66 - 116, w / 2 + s * 75 + 16, h * .66 - 86], fill='#c88a60')
        d.rectangle([w / 2 - 26, h * .66 - 30, w / 2 + 26, h * .66 + 10], fill='#20e060' if flex else '#3a4a20')
        text(d, (w / 2, 40), 'FLEX FRENZY' if flex else 'IRON JUSTICE', 'ital', 50, '#fff040', m); text(d, (w / 2, 84), "'91" if flex else 'IV: OVERTIME', 'ital', 40, '#ffffff', m)
        d.rectangle([0, h - 40, w, h], fill='#111'); text(d, (w / 2, h - 20), 'TREEHORN HOME VIDEO', 'sans', 20, '#f0c040', m)
    elif name == 'poster_pie':
        im = Image.new('RGB', (w, h), '#f2e6c8'); d = ImageDraw.Draw(im)
        text(d, (w / 2, 40), 'HOME OF THE', 'sans', 26, '#a02020', m); text(d, (w / 2, 84), 'SKY-HIGH PIE', 'serif', 44, '#a02020', m)
        d.polygon([(40, 260), (220, 260), (220, 170)], fill='#f8f4e8', outline='#a06030'); d.rectangle([40, 256, 220, 272], fill='#c08040')
        d.ellipse([190, 150, 220, 180], fill='#d01020'); text(d, (w / 2, 320), '95¢ A SLICE', 'sans', 34, '#206060', m)
    elif name == 'eyechart':
        im = Image.new('RGB', (w, h), '#f4f4f0'); d = ImageDraw.Draw(im); y = 50
        for s, t in zip([80, 50, 38, 30, 24, 18, 14, 11], ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P', 'F E L O P Z D', 'D E F P O T E C']):
            text(d, (w / 2, y), t, 'sans', s, '#111', m); y += s * .7 + 26
    elif name == 'anatomy':
        im = Image.new('RGB', (w, h), '#e8e0cc'); d = ImageDraw.Draw(im)
        text(d, (w / 2, 26), 'THE HUMAN FRAME', 'serif', 24, '#402020', m); figure(d, w / 2, 230, 1.9, '#c08070')
        for i in range(7): d.arc([w / 2 - 36, 130 + i * 10, w / 2 + 36, 150 + i * 10], 0, 180, fill='#f4ecd8', width=4)
        d.line([(w / 2, 110), (w / 2, 220)], fill='#f4ecd8', width=6)
        for i in range(6): d.line([(w / 2 + 30, 120 + i * 30), (w - 20, 110 + i * 34)], fill='#333', width=2)
    elif name == 'wanted':
        im = Image.new('RGB', (w, h), '#e0d4b8'); d = ImageDraw.Draw(im)
        text(d, (w / 2, 40), 'WANTED', 'serif', 56, '#222', m); d.rectangle([60, 80, w - 60, 240], fill='#8a8478'); figure(d, w / 2, 250, 1.6, '#3a3630')
        d.rectangle([0, 240, w, h], fill='#e0d4b8'); text(d, (w / 2, 270), 'FOR JAYWALKING', 'sans', 26, '#222', m); text(d, (w / 2, 310), 'IN MALIBU', 'sans', 30, '#222', m); text(d, (w / 2, 350), 'REWARD: A FIRM HANDSHAKE', 'reg', 16, '#333', m)
    elif name == 'menu':
        im = Image.new('RGB', (w, h), '#1c1c1c'); d = ImageDraw.Draw(im)
        text(d, (w / 2, 26), 'ALL DAY BREAKFAST', 'sans', 34, '#f0c040', m)
        for i, (a, b) in enumerate([('LINGONBERRY STACK', '4.25'), ('BLUEBERRY STACK', '3.95'), ('PIGS IN BLANKETS', '3.50'), ('TWO EGGS ANY WAY', '2.75'), ('WAFFLE DELUXE', '3.25'), ('COFFEE', '.75')]):
            text(d, (30, 66 + i * 32), a, 'mono', 24, '#eee', anchor='lm'); text(d, (w - 30, 66 + i * 32), b, 'mono', 24, '#eee', anchor='rm')
    elif name in ('cert', 'cert2'):
        im = Image.new('RGB', (w, h), '#f0e8d0'); d = ImageDraw.Draw(im); d.rectangle([10, 10, w - 10, h - 10], outline='#8a6a30', width=6)
        text(d, (w / 2, 50), 'COMMENDATION' if name == 'cert' else 'CERTIFICATE', 'serif', 30, '#402a10', m * .9)
        text(d, (w / 2, 100), 'For Keeping It Peaceful' if name == 'cert' else 'of Civic Gratitude', 'serifit', 22, '#333', m * .9)
        for i in range(4): d.line([(50, 130 + i * 14), (w - 50, 130 + i * 14)], fill='#999', width=3)
        d.ellipse([w / 2 - 24, h - 70, w / 2 + 24, h - 22], fill='#c8a030')
    elif name in ('photo', 'photo2', 'portrait', 'portrait2'):
        bg = {'photo': '#6a7a80', 'photo2': '#8a7a60', 'portrait': '#5a4a40', 'portrait2': '#40506a'}[name]
        im = grad(w, h, bg, '#2a2420'); d = ImageDraw.Draw(im); n = 3 if name.startswith('photo') else 1
        for i in range(n):
            x = w * (i + .5) / n; s = w / n / 70; y = h * .95
            d.ellipse([x - 34 * s, y - 50 * s, x + 34 * s, y + 40 * s], fill=r.choice(['#a89870', '#303848', '#704030', '#e0e0d8']))
            d.rectangle([x - 6 * s, y - 62 * s, x + 6 * s, y - 44 * s], fill='#c89878'); d.ellipse([x - 14 * s, y - 96 * s, x + 14 * s, y - 58 * s], fill='#d0a080')
            d.chord([x - 15 * s, y - 99 * s, x + 15 * s, y - 70 * s], 180, 360, fill=r.choice(['#3a2a20', '#888', '#6a4a2a']))
            for e in (-5, 5): d.ellipse([x + e * s - 2 * s, y - 80 * s, x + e * s + 2 * s, y - 77 * s], fill='#302018')
            d.arc([x - 6 * s, y - 74 * s, x + 6 * s, y - 65 * s], 20, 160, fill='#703020', width=max(1, int(2 * s)))
        im = im.filter(ImageFilter.GaussianBlur(2))
    elif name in ('abstract', 'abstract2'):
        a = fbm(w, len(name), 60, m=h); b = fbm(w, 40 + len(name), 20, m=h)
        c1, c2, c3 = (C('#b01818'), C('#e8d8c0'), C('#181818')) if name == 'abstract' else (C('#d88a10'), C('#18406a'), C('#e8e0d0'))
        col = np.where((a > .55)[..., None], c1, np.where((a > .4)[..., None], c2, c3)) * (.8 + .3 * b[..., None])
        im = Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
        for i in range(14):
            x, y = r.uniform(0, w), r.uniform(0, h); d.line([(x, y), (x + r.uniform(-200, 200), y + r.uniform(-200, 200))], fill=r.choice(['#111', '#eee', '#e8c020']), width=r.randint(4, 22))
        im = im.filter(ImageFilter.GaussianBlur(1.5))
    elif name in ('sunset', 'seascape'):
        sea = name == 'seascape'
        im = grad(w, h, '#7aa0c0' if sea else '#5a3a7a', '#e8e0c8' if sea else '#f0a050'); d = ImageDraw.Draw(im)
        d.ellipse([w * .6, h * .3, w * .75, h * .3 + w * .15], fill='#fff0c8')
        d.rectangle([0, h * .58, w, h], fill='#2a5a80' if sea else '#6a4a3a')
        for i in range(60):
            y = r.uniform(h * .6, h); x = r.uniform(0, w); d.line([(x, y), (x + r.uniform(20, 80), y)], fill='#a8c8d8' if sea else '#8a6a4a', width=3)
        if sea: d.polygon([(0, h), (0, h * .35), (w * .2, h * .4), (w * .35, h)], fill='#6a5a48')
        else:
            d.polygon([(0, h * .6), (w * .15, h * .35), (w * .35, h * .35), (w * .45, h * .6)], fill='#8a3a2a'); d.polygon([(w * .7, h * .6), (w * .8, h * .45), (w, h * .42), (w, h * .6)], fill='#7a3a30')
        im = im.filter(ImageFilter.GaussianBlur(2.5))
    elif name == 'clock':
        im = Image.new('RGB', (w, h), '#c02020'); d = ImageDraw.Draw(im); d.ellipse([14, 14, w - 14, h - 14], fill='#f8f8f0')
        for i in range(12): a = i / 12 * 6.283; d.line([(w / 2 + 90 * math.sin(a), h / 2 - 90 * math.cos(a)), (w / 2 + 104 * math.sin(a), h / 2 - 104 * math.cos(a))], fill='#111', width=6)
        d.line([(w / 2, h / 2), (w / 2 + 50, h / 2 - 20)], fill='#111', width=10); d.line([(w / 2, h / 2), (w / 2 - 20, h / 2 - 85)], fill='#111', width=6)
    elif name == 'badge':
        im = Image.new('RGB', (w, h), '#4a2a18'); d = ImageDraw.Draw(im)
        d.polygon([(w / 2 + (100 if i % 2 == 0 else 60) * math.sin(i * math.pi / 7), h / 2 - (100 if i % 2 == 0 else 60) * math.cos(i * math.pi / 7)) for i in range(14)], fill='#d0a840')
        d.ellipse([w / 2 - 44, h / 2 - 44, w / 2 + 44, h / 2 + 44], fill='#2a4a8a'); text(d, (w / 2, h / 2), 'CHIEF', 'sans', 24, '#f0d080')
    elif name == 'cork':
        im = Image.new('RGB', (w, h), '#a07848'); d = ImageDraw.Draw(im)
        for i in range(900): d.point((r.uniform(0, w), r.uniform(0, h)), fill='#6a4a28')
        for i in range(11):
            x, y, s = r.uniform(10, w - 100), r.uniform(10, h - 110), r.uniform(60, 100); d.rectangle([x, y, x + s, y + s * 1.1], fill=r.choice(['#f4f0e4', '#f0e080', '#f0b0b0', '#b0d0f0']))
            for j in range(5): d.line([(x + 8, y + 16 + j * 10), (x + s - 10, y + 16 + j * 10)], fill='#666', width=2)
            d.ellipse([x + s / 2 - 5, y + 2, x + s / 2 + 5, y + 12], fill='#d01010')
    elif name == 'gauge':
        im = Image.new('RGB', (w, h), '#333'); d = ImageDraw.Draw(im); d.ellipse([10, 10, w - 10, h - 10], fill='#f0ead8')
        for i in range(13): a = -2.3 + i * .38; d.line([(w / 2 + 80 * math.sin(a), h / 2 - 80 * math.cos(a)), (w / 2 + 100 * math.sin(a), h / 2 - 100 * math.cos(a))], fill='#111', width=5)
        d.line([(w / 2, h / 2), (w / 2 + 60, h / 2 - 50)], fill='#c01010', width=7); text(d, (w / 2, h * .75), 'CM H2O', 'sans', 22, '#222')
    elif name == 'exit':
        im = Image.new('RGB', (w, h), '#f0f0e8'); d = ImageDraw.Draw(im); text(d, (w / 2, h / 2), 'EXIT', 'sans', 90, '#d01010', m)
    elif name == 'plaque':
        im = Image.new('RGB', (w, h), '#b08a40'); d = ImageDraw.Draw(im); d.rectangle([6, 6, w - 6, h - 6], outline='#5a4010', width=4)
        text(d, (w / 2, 44), 'OFFICER OF', 'serif', 34, '#3a2808', m); text(d, (w / 2, 86), 'THE DECADE', 'serif', 34, '#3a2808', m)
    elif name == 'sleeve': sleeve(d, w, h)
    elif name == 'flag':
        im = Image.new('RGB', (w, h), '#eee'); d = ImageDraw.Draw(im)
        for i in range(0, 13, 2): d.rectangle([0, i * h / 13, w, (i + 1) * h / 13], fill='#b02030')
        d.rectangle([0, 0, w * .42, h * 7 / 13], fill='#20306a')
        for j in range(5):
            for i in range(6): d.ellipse([10 + i * 25, 10 + j * 26, 18 + i * 25, 18 + j * 26], fill='#fff')
    elif name == 'caflag':
        im = Image.new('RGB', (w, h), '#f0ece0'); d = ImageDraw.Draw(im); d.rectangle([0, h * .84, w, h], fill='#b02030')
        d.ellipse([w * .3, h * .35, w * .68, h * .6], fill='#6a4428'); d.ellipse([w * .62, h * .38, w * .76, h * .54], fill='#6a4428')
        for x in (.36, .6): d.rectangle([w * x, h * .5, w * x + 24, h * .68], fill='#6a4428')
        d.rectangle([w * .25, h * .68, w * .8, h * .72], fill='#4a7a3a'); d.ellipse([30, 24, 60, 54], fill='#b02030')
    elif name == 'map':
        im = Image.new('RGB', (w, h), '#e8dcc0'); d = ImageDraw.Draw(im)
        for i in range(0, w, 30): d.line([(i, 0), (i + 20, h)], fill='#c8b898', width=3)
        for j in range(0, h, 30): d.line([(0, j), (w, j - 10)], fill='#c8b898', width=3)
        d.polygon([(0, h * .4), (w * .5, h * .55), (w * .6, h), (0, h)], fill='#80b0d0'); d.line([(0, h * .38), (w * .52, h * .53), (w * .62, h)], fill='#d04030', width=6)
        text(d, (w * .25, h * .8), 'PACIFIC', 'serifit', 24, '#2a5a80')
    elif name == 'vhs':
        im = Image.new('RGB', (w, h), '#111'); d = ImageDraw.Draw(im); n = 24
        for i in range(n):
            x = i * w / n; c = r.choice(['#d02060', '#20a0c0', '#e0a020', '#60b030', '#8030c0', '#e04020']); d.rectangle([x + 1, 0, x + w / n - 2, h], fill=c)
            d.rectangle([x + 6, 30, x + w / n - 7, h - 50], fill='#f4f0e8')
            for j in range(8): d.rectangle([x + 11, 40 + j * 18, x + w / n - 12, 50 + j * 18], fill='#222')
    elif name == 'tow':
        im = Image.new('RGB', (w, h), '#f0f0e8'); d = ImageDraw.Draw(im); d.rectangle([0, 0, w, 80], fill='#c01818')
        text(d, (w / 2, 42), 'OFFICIAL POLICE GARAGE', 'sans', 44, '#fff', m); text(d, (w / 2, 130), 'VICTORY IMPOUND', 'sans', 60, '#111', m); text(d, (w / 2, 200), 'RELEASE 10:30 - 5:00  NO CHECKS', 'sans', 30, '#c01818', m)
    elif name == 'nameplate':
        im = Image.new('RGB', (w, h), '#1a1410'); d = ImageDraw.Draw(im); text(d, (w / 2, h / 2), 'Francis Donnelly', 'serif', 56, '#e0c080', m)
    elif name == 'malibu':
        im = Image.new('RGB', (w, h), '#1e6a40'); d = ImageDraw.Draw(im); d.rounded_rectangle([6, 6, w - 6, h - 6], 12, outline='#fff', width=5)
        text(d, (w / 2, 40), 'NOW LEAVING', 'sans', 34, '#fff', m); text(d, (w / 2, 86), 'MALIBU', 'sans', 50, '#fff', m)
    elif name == 'billboard':
        im = grad(w, h, '#f0c020', '#e06010'); d = ImageDraw.Draw(im)
        for i, c in enumerate(['#c88030', '#4a2010', '#40a030', '#c88030', '#4a2010', '#c88030']): d.rounded_rectangle([60, 50 + i * 26, 260, 78 + i * 26], 12, fill=c)
        text(d, (510, 90), 'DOUBLE STACK', 'ital', 80, '#fff', 440); text(d, (510, 180), 'BURGER  NEXT RIGHT', 'sans', 44, '#3a1008', 440)
    elif name == 'billboard2':
        im = grad(w, h, '#20306a', '#c03080'); d = ImageDraw.Draw(im)
        text(d, (w / 2, 80), 'HURT? CALL SOL!', 'ital', 96, '#fff040', m); text(d, (w / 2, 180), '1-800-SUE-THEM   NO WIN NO FEE', 'sans', 44, '#fff', m)
    elif name == 'radford':
        im = Image.new('RGB', (w, h), '#1c4a9a'); d = ImageDraw.Draw(im); d.rectangle([5, 5, w - 5, h - 5], outline='#fff', width=4); text(d, (w / 2, h / 2), 'Radford Av', 'sans', 80, '#fff', m)
    elif name == 'open':
        im = Image.new('RGB', (w, h), '#f8f0d8'); d = ImageDraw.Draw(im); text(d, (w / 2, h / 2), 'OPEN 24 HOURS', 'sans', 70, '#c01818', m)
    elif name == 'stack':
        im = Image.new('RGB', (w, h), '#f8e8c0'); d = ImageDraw.Draw(im); text(d, (w / 2, 44), 'PANCAKES', 'serif', 64, '#a01818', m)
        d.ellipse([50, 270, w - 50, 340], fill='#fff')
        for i in range(6): d.ellipse([90, 250 - i * 22, w - 90, 310 - i * 22], fill='#d89840', outline='#a06020', width=4)
        d.rectangle([w / 2 - 20, 150, w / 2 + 20, 170], fill='#fff0a0')
    elif name == 'trophy':
        im = Image.new('RGB', (w, h), '#3a2414'); d = ImageDraw.Draw(im); d.rectangle([30, 30, w - 30, h - 30], fill='#c0a050')
        text(d, (w / 2, 90), 'GOLDEN', 'serif', 36, '#3a2808', 170); text(d, (w / 2, 140), 'REMOTE', 'serif', 36, '#3a2808', 170); text(d, (w / 2, 220), '1958', 'serif', 50, '#3a2808', 170)
        text(d, (w / 2, 300), 'A.D. SELLERS', 'serif', 26, '#3a2808', 170)
    return im


def sleeve(d, w, h):
    """Original sleeve for the band Autobahn: three figures in red before a receding motorway."""
    d.rectangle([0, 0, w, h], fill='#101018')
    hz = h * .42
    for i in range(8): d.rectangle([0, hz - 120 + i * 15, w, hz - 112 + i * 15], fill=(240, 60 + i * 20, 40))
    d.polygon([(w * .46, hz), (w * .54, hz), (w * 1.1, h), (-w * .1, h)], fill='#2a2a34')
    for s in (-1, 1): d.line([(w / 2 + s * w * .04, hz), (w / 2 + s * w * .6, h)], fill='#f0f0f0', width=5)
    for i in range(5): y = hz + (h - hz) * (i / 5) ** 1.6; d.line([(w / 2, y), (w / 2, y + 8 + i * 8)], fill='#f0c020', width=3 + i * 2)
    for k, x in enumerate((.24, .5, .76)):
        X, s = w * x, w / 300 * (1.15 if k == 1 else 1.0); Y = h * .86
        d.polygon([(X - 34 * s, Y - 110 * s), (X + 34 * s, Y - 110 * s), (X + 26 * s, Y + 60 * s), (X - 26 * s, Y + 60 * s)], fill='#d81c1c')
        d.polygon([(X - 5 * s, Y - 108 * s), (X + 5 * s, Y - 108 * s), (X + 7 * s, Y - 40 * s), (X, Y - 30 * s), (X - 7 * s, Y - 40 * s)], fill='#111')
        d.rectangle([X - 8 * s, Y - 122 * s, X + 8 * s, Y - 108 * s], fill='#d8b8a0')
        d.ellipse([X - 18 * s, Y - 162 * s, X + 18 * s, Y - 116 * s], fill='#e8c8b0')
        d.chord([X - 20 * s, Y - 168 * s, X + 20 * s, Y - 128 * s], 180, 360, fill=['#e8d080', '#f0e0a0', '#2a2018'][k])
        d.rectangle([X - 14 * s, Y - 144 * s, X + 14 * s, Y - 137 * s], fill='#111')
    d.rectangle([0, 0, w, h * .2], fill='#d81c1c'); text(d, (w / 2, h * .1), 'AUTOBAHN', 'ital', h * .16, '#fff', w * .92)
    d.rectangle([0, h * .9, w, h], fill='#101018'); text(d, (w / 2, h * .95), 'NAGELBETT  ·  1978', 'mono', h * .06, '#f0c020', w * .9)


def atlas():
    U = 128; A = Image.new('RGB', (16 * U, 16 * U), '#444')
    for n, (x, y, w, h) in CELLS.items(): A.paste(paint(n, w * U, h * U), (x * U, y * U))
    a = np.asarray(A, np.float32) / 255; g = fbm(16 * U, 77, 80, 4)
    a = a * (.9 + .12 * g[..., None])
    extkit.surface(O, 'late_art', a, kind='chalk', tile=0, rough=.55, height=np.full((256, 256), .5), depth=.001, relief=.2)


def inscription():
    W, H = 1536, 768; r = np.random.default_rng(21)
    st = ndimage.gaussian_filter(r.random((H, W)), (60, 4), mode='wrap'); st = (st - st.min()) / (st.max() - st.min())
    fine = fbm(W, 5, 30, m=H)
    col = C('#a87840') * (.75 + .4 * st[..., None]) * (.9 + .15 * fine[..., None])
    for x in range(0, W, 384): col[:, x:x + 3] *= .6
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
    lines = [('THE QUIET HOUR GATHERS US HOME', 70), ('AND THE LONG ROAD COMES TO REST.', 70), ('WHAT WAS LENT IS GENTLY GIVEN BACK,', 56),
             ('THE BURDEN SET DOWN, THE LAMP PUT BY.', 56), ('SLEEP, TRAVELLER, THE EVENING KEEPS YOU.', 56), ('— VERSES FOR THE DEPARTED, XII', 40)]
    y = 110
    for s, z in lines: text(d, (W / 2, y), s, 'serif', z, 255, W * .9); y += z * 1.75
    k = np.asarray(m, np.float32)[..., None] / 255
    col = col * (1 - k) + C('#e8c070') * k
    extkit.surface(O, 'late_epitaph', col, kind='glaze', tile=0, rough=.3 - .05 * k[..., 0], height=.7 - .6 * k[..., 0], depth=.01, metal=k[..., 0] * .8, sss=.2)


def carved():
    W, H = 512, 1024; y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    cx, cy = (x % 256) - 128, (y % 256) - 128
    rr = np.hypot(cx, cy); a = np.arctan2(cy, cx)
    rose = np.clip(np.cos(a * 8) * .5 + .5, 0, 1) * np.clip(1 - rr / 110, 0, 1) + (np.sin(rr * .25) * .15) * (rr < 110)
    frame = ((np.abs(cx) > 112) | (np.abs(cy) > 112)).astype(np.float32)
    h = ndimage.gaussian_filter(np.clip(rose * 1.4 + frame * .8, 0, 1), 1.5)
    col = C('#8a4a2a') * (.45 + .8 * h[..., None]) * (.85 + .3 * fbm(W, 3, 20, m=H)[..., None])
    extkit.surface(O, 'late_carved', col, kind='wood', tile=1.2, rough=.5, height=h, depth=.03, relief=8, clip=1)


def dreamtex():
    # distant wall of rental shoes: 4 x 4 cubbies, heels out, white size tags on each shelf
    N = 1024; im = Image.new('RGB', (N, N), '#050507'); d = ImageDraw.Draw(im); rr = random.Random(8); c = N // 4
    for j in range(4):
        for i in range(4):
            X, Y = i * c, j * c
            for k in range(40): d.line([(X, Y + c - 30 - k * 3), (X + c, Y + c - 30 - k * 3)], fill=(int(22 * (1 - k / 40)) + 4,) * 3, width=3)
            for s in (77, 179):
                x0 = X + s; base = Y + c - 26
                d.rounded_rectangle([x0 - 30, base - 92, x0 + 30, base - 8], 24, fill='#b0161c')
                d.rounded_rectangle([x0 - 22, base - 88, x0 + 22, base - 50], 18, fill='#cc2428')
                d.ellipse([x0 - 18, base - 96, x0 + 18, base - 78], fill='#1a0808')
                d.rectangle([x0 - 2, base - 78, x0 + 2, base - 16], fill='#6a0c10')
                d.rounded_rectangle([x0 - 16, base - 72, x0 - 10, base - 34], 3, fill='#e86060')
                d.rounded_rectangle([x0 - 32, base - 18, x0 + 32, base], 5, fill='#d8d4cc')
            d.rectangle([X, Y + c - 26, X + c, Y + c], fill='#2a2a2e'); d.rectangle([X, Y + c - 26, X + c, Y + c - 22], fill='#6a6a70')
            for s in (50, 152): d.rectangle([X + s, Y + c - 22, X + s + 54, Y + c - 4], fill='#c8c6c0')
            d.rectangle([X, Y, X + 8, Y + c], fill='#3a3a40'); d.rectangle([X + c - 8, Y, X + c, Y + c], fill='#26262a')
    extkit.surface(O, 'late_shoewall', im.filter(ImageFilter.GaussianBlur(1.2)), tile=1.6, emit=.8)
    # marbled bowling ball
    N = 512; w1 = fbm(N, 31, 60); w2 = fbm(N, 37, 30); y, x = np.mgrid[0:N, 0:N] / N
    sw = np.sin((x * 2 + y + w1 * 2.2 + w2 * .5) * 2 * math.pi) * .5 + .5
    sw2 = np.sin((x * 3 - y * 2 + w2 * 2 + w1 * 1.5) * 2 * math.pi) * .5 + .5
    col = C('#4a2812') * (1 - sw[..., None]) + C('#8a5a2c') * sw[..., None]
    col = col * (1 - .35 * (sw2 ** 4)[..., None]) + C('#b88a50') * (.35 * (sw2 ** 4))[..., None]
    extkit.surface(O, 'late_marbleball', col, kind='glaze', tile=.7, rough=.08, height=sw * .02, depth=.0005, coat=1.0, bump=.2)


if __name__ == '__main__':
    what = sys.argv[1:] or ['tex', 'paint', 'models', 'crags']
    if 'tex' in what:
        for n, (a, k, t, dp, o) in HAVEN.items(): extkit.haven(O, n, a, kind=k, tile=t, depth=dp, size=512, **o); print(n)
    if 'paint' in what: tiling(); atlas(); inscription(); carved(); dreamtex()
    if 'dream' in what: dreamtex()
    if 'models' in what: extkit.models(O, MODELS, cell=256)
    if 'crags' in what: crags()
    if 'cliff' in what:
        for n in ('late_cliffrock', 'late_trail'): a, k, t, dp, o = HAVEN[n]; extkit.haven(O, n, a, kind=k, tile=t, depth=dp, size=512, **o)
