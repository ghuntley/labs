"""Surfaces for the streets: shop interiors, fascias, building fronts, paving and the masonry of Calton Road.
python3 north/street.py [shops signs fronts flags masonry]"""
from nk import *
from atlas import ROOMS, SHOPS, MANNEQUINS, SIGNS, BLADES, CARDS, BOARD, FRONTS, BAYS


# ------------------------------------------------------------ interiors
def shops():
    S = Sheet(SHOPS, .1)
    for k in ROOMS:
        im = gen('shop_' + k)
        if k == 'picnic': im = im.crop((0, 0, im.width, int(im.height * .82)))
        a = arr(im, SHOPS.sizes[k])
        # even out the exposure of the set, keeping dark trades darker
        L = float(lum(a).mean()); want = {'pub': .2, 'jewels': .22, 'offy': .24, 'tartan': .26, 'books': .3}.get(k, .36)
        a = np.clip(a * np.clip(want / L, .7, 1.5), 0, 1)
        S.put(k, grade(a, 1, 1.05))
    # mannequins cut from their green screen
    a = arr(gen('mannequins')); c, al = key(a, .2, .4)
    lab, n = ndimage.label(ndimage.binary_closing(al > .5, iterations=2))
    objs = [o for o in ndimage.find_objects(lab) if (o[0].stop - o[0].start) > 150]
    objs.sort(key=lambda o: (o[0].start // 300, o[1].start)); out = []
    for i, o in enumerate(objs[:MANNEQUINS]):
        cc, aa = c[o], al[o]; cc = bleed(cc, ndimage.binary_erosion(aa > .5, iterations=1).astype(np.float32))
        w, h = SHOPS.sizes[f'd{i}']; S.put(f'd{i}', cc)
        out.append(dict(a=round(aa.shape[1] / aa.shape[0], 3), s=cutout(arr(im8(aa), (w, h)), 48)))
    keep('dummies', out)
    for k, v in (('white', .8), ('dark', .05), ('warm', (.9, .7, .45))): S.put(k, np.ones((4, 4, 3)) * v)
    preview(S.col, 'shops')
    lit('n_shops', S.col, 1.0, 2048, kb=420, q=76)


# ------------------------------------------------------------ signs
WEIGHT = {'playfair': 700, 'cinzel': 700, 'roboto': 800, 'oswald': 600}


def fascia(k, seed):
    t, bg, fg, face, style, _, sub = SIGNS[k]; w, h = BOARD.sizes[k]; K = 3; W, H = w * K, h * K
    wg = WEIGHT.get(face)
    im = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(im)
    def words(dr, fill, off=0):
        big = H * (.62 if not sub else .5); y = H * (.5 if not sub else .42)
        if style == 'script': big *= 1.12
        say(dr, (W / 2 + off, y + off), t, face, big, fill, W * (.8 if style != 'street' else .86), wght=wg, track=.06 if face == 'cinzel' else 0)
        if sub: say(dr, (W / 2 + off, H * .8 + off), sub, 'oswald', H * .15, fill, W * .6, wght=500, track=.18)
    L = Image.new('L', (W, H), 0); words(ImageDraw.Draw(L), 255)
    B, Fc = C(bg), C(fg); metal = 0.; rough = .45
    if style == 'gilt':
        d.rectangle([H * .07, H * .07, W - H * .07, H - H * .07], outline=fg, width=5); d.rectangle([H * .12, H * .12, W - H * .12, H - H * .12], outline=fg, width=2)
        for x in (H * .5, W - H * .5): d.polygon([(x, H * .36), (x + H * .14, H / 2), (x, H * .64), (x - H * .14, H / 2)], outline=fg, width=4)
        words(d, rgb(bg, .35), 7); rough = .3
    elif style == 'stripe':
        for i, y in enumerate((.16, .84)): d.rectangle([0, H * y - 9, W, H * y + 9], fill=fg)
        d.rectangle([W * .1, H * .1, W * .9, H * .9], fill=bg); rough = .35
    elif style == 'box':
        d.rectangle([0, 0, W, H], outline=(150, 150, 150), width=10); rough = .3
    elif style == 'street':
        d.rectangle([14, 14, W - 14, H - 14], outline=fg, width=8); rough = .35
    elif style == 'script':
        words(d, rgb(bg, .5), 6)
    else:
        d.rectangle([12, 12, W - 12, H - 12], outline=fg, width=4)
    a = arr(im, (w, h)); m = arr(L, (w, h))
    col = mix(a, Fc, m)
    if style == 'gilt':
        g = np.linspace(1.15, .8, h)[:, None, None]; col = mix(a, np.clip(Fc * g, 0, 1), m); metal = m * .6
    if style == 'box':  # tubes behind the plastic
        y = np.linspace(0, 1, h)[:, None, None]; col = col * (.9 + .12 * np.exp(-((y - .5) / .3) ** 2))
    col = age(col, seed, .7 if k in LEITH else .3)
    return col, .4 + .3 * ndimage.gaussian_filter(m, 1), rough - .1 * m, metal


LEITH = {'volley', 'turf', 'video', 'snooker', 'offsales', 'chippy', 'fruit', 'pawn', 'charity', 'laundry', 'cafe', 'tolet', 'hardware', 'tvrental', 'kebab', 'newsagent'}
SHORT = {'chemist': 'CHEMIST', 'records': 'RECORDS', 'modes': 'Claudette', 'electrical': 'TV', 'tartan': 'TARTAN', 'shoes': 'SHOES', 'travel': 'TRAVEL', 'books': 'BOOKS',
         'burgers': 'BURGERS', 'hifi': 'HI-FI', 'sport': 'SPORT', 'jewels': 'JEWELS', 'society': 'FBS', 'video2': 'VIDEO', 'volley': 'BAR', 'video': 'VIDEO', 'pawn': 'LOANS', 'cafe': 'CAFE'}


def blade(k, seed):
    t, bg, fg, face, style, _, _ = SIGNS[k]; w, h = BOARD.sizes['b_' + k]; im, d = canvas(w, h, bg, 3); W = w * 3; c = W / 2; r = W * .2; cy = W * .36
    d.rectangle([14, 14, W - 14, W - 14], outline=fg, width=8)
    if k == 'chemist':
        d.rectangle([c - r * .35, cy - r, c + r * .35, cy + r], fill='#30c060'); d.rectangle([c - r, cy - r * .35, c + r, cy + r * .35], fill='#30c060')
    elif k == 'records':
        d.ellipse([c - r, cy - r, c + r, cy + r], fill='#111111', outline=fg, width=5); d.ellipse([c - r * .35, cy - r * .35, c + r * .35, cy + r * .35], fill=fg)
    elif k == 'pawn':
        for dx, dy in ((-.6, -.4), (.6, -.4), (0, .6)): d.ellipse([c + dx * r - r * .45, cy + dy * r - r * .45, c + dx * r + r * .45, cy + dy * r + r * .45], fill='#e0b840')
    elif k == 'travel':
        d.ellipse([c - r, cy - r, c + r, cy + r], fill='#f0b020')
        for i in range(3): d.rectangle([c - r * 1.3, cy + r * (.3 + i * .3), c + r * 1.3, cy + r * (.42 + i * .3)], fill=bg)
    elif k in ('electrical', 'hifi', 'video', 'video2'):
        d.rounded_rectangle([c - r * 1.2, cy - r * .8, c + r * 1.2, cy + r * .8], 16, outline=fg, width=12); d.line([c - r * .5, cy - r * 1.3, c, cy - r * .8, c + r * .5, cy - r * 1.3], fill=fg, width=8)
    elif k == 'books':
        d.polygon([(c, cy - r * .5), (c - r * 1.2, cy - r * .8), (c - r * 1.2, cy + r * .6), (c, cy + r * .9), (c + r * 1.2, cy + r * .6), (c + r * 1.2, cy - r * .8)], outline=fg, width=10); d.line([c, cy - r * .5, c, cy + r * .9], fill=fg, width=8)
    elif k == 'burgers':
        d.pieslice([c - r * 1.2, cy - r, c + r * 1.2, cy + r * .6], 180, 360, fill=fg); d.rounded_rectangle([c - r * 1.25, cy - r * .05, c + r * 1.25, cy + r * .3], 12, fill='#5a2a10'); d.rounded_rectangle([c - r * 1.1, cy + r * .45, c + r * 1.1, cy + r * .8], 12, fill=fg)
    elif k == 'tartan':
        for i in range(-3, 4):
            d.rectangle([c + i * r * .35 - 8, cy - r, c + i * r * .35 + 8, cy + r], fill='#a02020'); d.rectangle([c - r, cy + i * r * .35 - 8, c + r, cy + i * r * .35 + 8], fill='#a02020')
    elif k in ('cafe', 'volley'):
        d.polygon([(c - r * .6, cy - r), (c + r * .6, cy - r), (c + r * .45, cy + r), (c - r * .45, cy + r)], fill='#d89020' if k == 'volley' else fg); d.rectangle([c - r * .62, cy - r, c + r * .62, cy - r * .6], fill='#f8f0e0')
    elif k == 'jewels':
        d.polygon([(c - r, cy - r * .3), (c - r * .5, cy - r * .8), (c + r * .5, cy - r * .8), (c + r, cy - r * .3), (c, cy + r)], outline=fg, width=10); d.line([c - r, cy - r * .3, c + r, cy - r * .3], fill=fg, width=8)
    else: say(d, (c, cy), SHORT[k][0].upper(), face, r * 2.4, fg, wght=WEIGHT.get(face))
    say(d, (c, W * .77), SHORT[k], face, W * .2, fg, W * .82, wght=WEIGHT.get(face))
    return age(arr(im, (w, h)), seed, .5)


def card(k, seed):
    w, h = BOARD.sizes['c_' + k]; R = random.Random(seed); im, d = canvas(w, h, '#f4f2ea', 3); W, H = w * 3, h * 3
    def lines(y0, y1, x0=.12, x1=.88, col='#555555', gap=.05):
        y = y0
        while y < y1: d.rectangle([W * x0, H * y, W * (x0 + (x1 - x0) * R.uniform(.6, 1)), H * y + 7], fill=col); y += gap
    def bg(c): d.rectangle([0, 0, W, H], fill=c)
    if k == 'sale': bg('#d01818'); say(d, (W / 2, H * .36), 'SALE', 'anton', H * .34, 'white', W * .86); say(d, (W / 2, H * .7), 'NOW ON', 'archivo', H * .12, '#ffe040', W * .8)
    elif k == 'half': bg('#f4d020'); say(d, (W / 2, H * .25), 'HALF', 'anton', H * .26, '#c01818', W * .86); say(d, (W / 2, H * .52), 'PRICE', 'anton', H * .26, '#c01818', W * .86); say(d, (W / 2, H * .8), '50% OFF', 'archivo', H * .12, '#111111', W * .8)
    elif k == 'open': bg('#1a1a1a'); d.rectangle([20, 20, W - 20, H - 20], outline='#e0c070', width=8); say(d, (W / 2, H * .35), 'OPEN', 'archivo', H * .2, '#e0c070', W * .8); lines(.55, .9, .2, .8, '#cccccc', .08)
    elif k == 'closed': say(d, (W / 2, H * .35), 'CLOSED', 'archivo', H * .2, '#b01010', W * .84); say(d, (W / 2, H * .65), 'OPEN 11', 'oswald', H * .14, '#111111', W * .8, wght=600)
    elif k == 'closing': bg('#f8f040'); say(d, (W / 2, H * .2), 'CLOSING', 'anton', H * .2, '#d01818', W * .9); say(d, (W / 2, H * .42), 'DOWN', 'anton', H * .22, '#d01818', W * .9); say(d, (W / 2, H * .66), 'EVERYTHING', 'archivo', H * .1, '#111111', W * .9); say(d, (W / 2, H * .82), 'MUST GO', 'archivo', H * .12, '#111111', W * .9)
    elif k == 'offer':
        bg('#ffffff'); pts = [(W / 2 + math.cos(i * math.pi / 12) * W * (.46 if i % 2 else .36), H * .45 + math.sin(i * math.pi / 12) * W * (.46 if i % 2 else .36)) for i in range(24)]
        d.polygon(pts, fill='#ff6a10'); say(d, (W / 2, H * .45), '£9.99', 'anton', H * .18, '#111111', W * .6); say(d, (W / 2, H * .88), 'SPECIAL OFFER', 'archivo', H * .07, '#111111', W * .9)
    elif k == 'summer': bg('#f2ece0'); say(d, (W / 2, H * .35), 'Summer', 'playfair', H * .16, '#8a1c1c', W * .84, wght=600); say(d, (W / 2, H * .55), 'COLLECTION', 'cinzel', H * .08, '#333333', W * .8, wght=600); d.line([W * .2, H * .68, W * .8, H * .68], fill='#8a1c1c', width=5)
    elif k == 'newin': bg('#202020'); say(d, (W / 2, H * .4), 'NEW', 'bebas', H * .36, '#f0f0f0', W * .8); say(d, (W / 2, H * .7), 'SEASON', 'bebas', H * .2, '#e8a0b8', W * .8)
    elif k in ('bill1', 'bill2'):
        d.rectangle([0, 0, W, H * .16], fill='#c01818' if k == 'bill1' else '#1a3a8a'); say(d, (W / 2, H * .08), 'EVENING POST' if k == 'bill1' else 'DAILY COURIER', 'archivo', H * .08, 'white', W * .92)
        for i, t in enumerate(('TRAM PLAN', 'SHOCK', 'FOR CITY') if k == 'bill1' else ('HIBS', 'IN CUP', 'THRILLER')): say(d, (W / 2, H * (.32 + i * .25)), t, 'anton', H * .24, '#111111', W * .92)
    elif k == 'menu':
        bg('#1c2420'); say(d, (W / 2, H * .1), 'MENU', 'marker', H * .1, '#f0f0e0')
        for i, t in enumerate(('TEA', 'COFFEE', 'ROLL & SAUSAGE', 'SOUP', 'FISH SUPPER', 'GINGER', 'MILKSHAKE')):
            say(d, (W * .08, H * (.24 + i * .105)), t, 'hand', H * .08, '#e8e8e0', W * .6, 'lm'); say(d, (W * .92, H * (.24 + i * .105)), f'{40 + i * 25}p', 'hand', H * .08, '#f0d060', anchor='rm')
    elif k == 'prices':
        bg('#f0f0f0')
        for i in range(4):
            for j in range(2):
                x, y = W * (.05 + j * .47), H * (.03 + i * .245); d.rectangle([x, y, x + W * .43, y + H * .22], fill=R.choice(['#f8e040', '#ff9040', '#ffffff', '#90e0ff']))
                say(d, (x + W * .215, y + H * .11), f'£{R.choice([49, 99, 149, 199, 299])}', 'anton', H * .12, '#c01010', W * .38)
    elif k in ('cards1', 'cards2'):
        bg('#d8d4c8')
        for i in range(4):
            for j in range(3):
                x, y = W * (.04 + j * .32), H * (.03 + i * .245); c1 = R.choice(['#e88aa0', '#88b8e8', '#f0d070', '#a0d8a0', '#c8a0e0', '#f0a070']); d.rectangle([x, y, x + W * .28, y + H * .22], fill=c1)
                cx, cy, r = x + W * .14, y + H * .11, W * .07; d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=R.choice(['#d03050', '#ffffff', '#3050a0', '#f0a020']))
    elif k == 'clock':
        bg('#2a2a26'); c, cy, r = W / 2, H / 2, W * .48; d.ellipse([c - r, cy - r * 1.33, c + r, cy + r * 1.33], fill='#f0ead8', outline='#b09040', width=14)
        for i in range(12):
            a = i * math.pi / 6; d.line([c + math.sin(a) * r * .78, cy - math.cos(a) * r * 1.04, c + math.sin(a) * r * .92, cy - math.cos(a) * r * 1.22], fill='#111111', width=10)
        d.line([c, cy, c + r * .45, cy - r * .35], fill='#111111', width=16); d.line([c, cy, c + r * .3, cy + r * .9], fill='#111111', width=10)
    elif k == 'credit': bg('#1a4a9a'); say(d, (W / 2, H * .25), '0%', 'anton', H * .3, 'white'); say(d, (W / 2, H * .52), 'INTEREST', 'archivo', H * .1, '#ffe040', W * .86); say(d, (W / 2, H * .66), 'FREE CREDIT', 'archivo', H * .1, '#ffe040', W * .86); lines(.78, .95, col='#c0d0f0')
    return age(arr(im, (w, h)), seed, .3)


def signs():
    S = Sheet(BOARD, .3)
    for i, k in enumerate(SIGNS):
        col, h, r, m = fascia(k, i); S.put(k, col, h, r, m, pad=1)
    for i, k in enumerate(BLADES): S.put('b_' + k, blade(k, 100 + i), rough=.35, pad=1)
    for i, k in enumerate(CARDS): S.put('c_' + k, card(k, 200 + i), rough=.6, pad=1)
    preview(S.col, 'signs')
    S.emit('label', kb=300, k=1.5, bump=.6, nsize=512, hsize=512)
    glow('n_signlit', 'n_signs', .8)


# ------------------------------------------------------------ fronts
def crop_tile(a, x0, y0, w, h, band=10):
    """A crop of whole repeats whose edges are eased into each other."""
    out = a[y0:y0 + h, x0:x0 + w].copy()
    if x0 + w + band <= a.shape[1]:
        t = np.linspace(0, 1, band)[None, :, None]; out[:, :band] = a[y0:y0 + h, x0 + w:x0 + w + band] * (1 - t) + out[:, :band] * t
    if y0 + h + band <= a.shape[0]:
        t = np.linspace(0, 1, band)[:, None, None]; out[:band] = a[y0 + h:y0 + h + band, x0:x0 + w] * (1 - t) + out[:band] * t
    return out


def fronts():
    S = Sheet(FRONTS, .3)
    crops = {'grand': (29, 300, 968, 708), 'modern': (45, 40, 925, 968), 'stone': (21, 20, 980, 560)}
    for k, (x, y, w, h) in crops.items():
        a = arr(gen('facade_' + k)); w = min(w, 1024 - x); h = min(h, 1024 - y)
        if k == 'stone':  # four storeys from three
            t = crop_tile(a, x, y, w, h, 20); t = np.concatenate([t, np.roll(t, w // 2, 1)], 0)
        else: t = crop_tile(a, x, y, w, h)
        t = arr(im8(t), FRONTS.sizes[k])
        L = lum(t); loc = ndimage.gaussian_filter(L, 40)
        if k == 'modern': glass = ss(.62, .5, ndimage.uniform_filter(L, 9))
        else: glass = ss(.36, .26, ndimage.uniform_filter(L, 7)) if k == 'grand' else ss(.33, .24, ndimage.uniform_filter(L, 5))
        glass = ndimage.gaussian_filter(glass, 1.5)
        hgt = np.clip(.6 + (ndimage.gaussian_filter(L, 2) - loc) * 1.5 - glass * .4, 0, 1)
        S.put(k, t, hgt, .85 - .7 * glass, 0, 1 - .3 * glass)
    W_ = arr(gen('windows2')); H, W = W_.shape[:2]
    for i in range(8):
        cx, cy = i % 4, i // 4; cell = W_[cy * H // 2 + 6:(cy + 1) * H // 2 - 6, cx * W // 4 + 40:(cx + 1) * W // 4 - 40]
        S.put(f'w{i}', grade(cell, 1.0), .5, .12, 0)
    # venetian blinds and a net curtain for shop windows
    w, h = FRONTS.sizes['blind']; y = np.arange(h)[:, None]; sl = (y % 10) / 10
    S.put('blind', np.ones((h, w, 3)) * C('#c8c4b4') * (.65 + .35 * sl)[..., None], np.broadcast_to(sl, (h, w)), .5)
    x, y = np.meshgrid(np.arange(w), np.arange(h)); f = .5 + .5 * np.sin(x / 9 + np.sin(y / 60)); lace = (np.sin(x / 3) * np.sin(y / 3) > .3) * .1
    S.put('net', np.ones((h, w, 3)) * C('#d8d4c8') * (.7 + .3 * f - lace)[..., None], f, .9)
    preview(S.col, 'fronts')
    S.emit('stone', kb=300, k=2.5, bump=1, nsize=1024, hsize=512)


# ------------------------------------------------------------ ground and walls
def flags():
    """Long sawn flags of a city pavement, laid along the street. One tile is 4.8 m."""
    S = 1024; D, I, U, V, n = courses(S, 8, 71, (.16, .3))
    cf = scan('concrete2', S, 2); sc = scan('stoneface', S); dt = scan('dirt', S)
    ox, oy = per(I, n, 72, 0, S), per(I, n, 73, 0, S)
    fine = warp(cf.det(16), oy, ox); hd = warp(cf.hdet(16), ox, oy); det = warp(sc.det(12), ox, oy); g = grain(S, 74, .9)
    nick = ss(.75, .9, noise(S, 40, 75, 3)) * .003
    face = ss(.0006, .0022 + nick, D)
    lvl = per(I, n, 76, .8, .9) + (U - .5) * per(I, n, 77, -.05, .05) + (V - .5) * per(I, n, 78, -.04, .04)
    h = .35 + face * (lvl - .35 + hd * .012 + g * .006)
    base = mix(fill(S, '#8a8070'), '#7a746a', per(I, n, 79)); base = mix(base, '#8e7e68', ss(.7, 1, per(I, n, 80)) * .7)
    col = base * (1 + det[..., None] * .04 + fine[..., None] * .05 + g[..., None] * .025) * (.95 + .1 * per(I, n, 81))[..., None]
    stain = ss(.5, 2.2, z(dt.L) * .7 + z(noise(S, 5, 82, 5)) * .7)
    col = mix(col, col * np.array([.74, .72, .68]), stain * .55) * (1 - (1 - ss(0, .01, D)) * .12)[..., None]
    d1, _, gi = cells(S, 700, 83); nzf = noise(S, 60, 84, 2)
    gum = (1 - ss(.0016, .0026, d1 + (nzf - .5) * .0012)) * (per(gi, 700, 85) > .8) * per(gi, 700, 86, .3, .8)
    col = mix(col, col * .45, gum)
    col = mix(tone('#57524a', g, .1), col, ss(.15, .75, face))
    preview(col, 'flags')
    emit('n_flags', col, 4.8, 'floor', h, .8 + .04 * hd - .08 * stain + .1 * (1 - face), k=1.6, ao=1 - (1 - face) * .35, kb=120, depth=.008, wet=1)


def masonry():
    """Big squared blocks of grey-brown sandstone, soot lying in broad patches. One tile is 4 m."""
    S = 1024; D, I, U, V, n = courses(S, [1, .8, 1.15, .9, 1.05, .75, 1.2, .95, 1], 91, (.14, .32))
    sc = scan('stoneface', S); rk = scan('rock', S); dt = scan('dirt', S)
    ox, oy = per(I, n, 92, 0, S), per(I, n, 93, 0, S)
    det = warp(sc.det(10), ox, oy); hd = warp(rk.hdet(14), ox, oy); rd = warp(rk.det(10), oy, ox); dd = warp(dt.det(6), oy, ox)
    fine = noise(S, 90, 94, 2); chip = ss(.65, .85, noise(S, 28, 95, 3)) * .005
    face = ss(.0015, .006 + chip, D + (fine - .5) * .0015)
    rough_ = per(I, n, 96) > .6
    h = face * (per(I, n, 97, .75, .9) + hd * np.where(rough_, .07, .025) + (U - .5) * per(I, n, 98, -.06, .06)) + (1 - face) * (.2 + fine * .1)
    base = mix(fill(S, '#76726a'), '#68655e', per(I, n, 99)); base = mix(base, '#80766a', ss(.7, 1, per(I, n, 100)) * .5)
    col = base * (1 + det[..., None] * .08 + rd[..., None] * .07 + dd[..., None] * .05) * (.92 + .15 * per(I, n, 101))[..., None]
    st = noise(S, 30, 102, 3, 2); bl = noise(S, 4, 103, 5)
    s = per(I, n, 104) * .3 + bl * .6 + (st - .5) * .3 + (1 - V) * .08
    sm = ss(.4, .95, s) * .5 + ss(.93, 1, per(I, n, 105)) * .3 * (.6 + .4 * fine)
    col = mix(col, tone('#3a3a38', det, .2), sm)
    col *= (1 - (1 - ss(0, .01, D)) * .15)[..., None]
    col = mix(tone('#5e5b55', z(fine), .12), col, ss(.1, .6, face))
    preview(col, 'masonry')
    emit('n_masonry', col, 4, 'stone', h, .85 + .05 * hd, k=3.5, kb=130, depth=.025, clip=1)


if __name__ == '__main__': run(dict(shops=shops, signs=signs, fronts=fronts, flags=flags, masonry=masonry))
