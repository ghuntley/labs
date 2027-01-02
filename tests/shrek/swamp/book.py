"""Illuminated pages, tooled cover and paper grain for the storybook.
python3 tests/shrek/swamp/book.py [art dir] [font dir]   (needs Pillow and numpy)
bookart/ holds the painted miniatures (see assets/swamp/CREDITS.md); fonts are MedievalSharp and Uncial Antiqua (OFL)."""
import os, sys, math, random, urllib.request
sys.path.insert(0, '/tmp/py')
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops, ImageEnhance
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'bookart')
FONTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/fonts'
OUT = os.path.join(HERE, '..', '..', '..', 'games', 'shrek', 'assets', 'swamp', 'book')
os.makedirs(OUT, exist_ok=True)
os.makedirs(FONTS, exist_ok=True)
for f in ['medievalsharp/MedievalSharp.ttf', 'uncialantiqua/UncialAntiqua-Regular.ttf']:
    p = os.path.join(FONTS, os.path.basename(f))
    if not os.path.exists(p):
        urllib.request.urlretrieve('https://github.com/google/fonts/raw/main/ofl/' + f, p)

W, H = 900, 1200
BLUE, RED, INK, GREEN = (28, 44, 112), (150, 34, 24), (58, 36, 20), (52, 92, 40)
GOLD = (206, 156, 58)
PAPER = np.array([242, 228, 196], np.float32)


def font(s, f='MedievalSharp.ttf'):
    return ImageFont.truetype(os.path.join(FONTS, f), int(s))


def art(n):
    return Image.open(os.path.join(ART, n + '.webp')).convert('RGB')


def noise(w, h, cells, seed, octaves=4, wrap=False):
    rng = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        c = cells * 2 ** o; cy = max(1, round(c * h / w))
        g = rng.random((cy, c)).astype(np.float32)
        ys = np.arange(h) * cy / h; xs = np.arange(w) * c / w
        y0 = ys.astype(int); x0 = xs.astype(int); fy = ys - y0; fx = xs - x0
        fy = (fy * fy * (3 - 2 * fy))[:, None]; fx = (fx * fx * (3 - 2 * fx))[None, :]
        y1 = (y0 + 1) % cy; x1 = (x0 + 1) % c
        a = g[y0][:, x0]; b = g[y0][:, x1]; cc = g[y1][:, x0]; d = g[y1][:, x1]
        out += amp * ((a + (b - a) * fx) * (1 - fy) + (cc + (d - cc) * fx) * fy); tot += amp; amp *= 0.5
    return out / tot


def normal_from(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8))


def gold_fill(mask, seed=1):
    """Burnished gold leaf inside a mask, with a raised bevel."""
    w, h = mask.size
    m = np.asarray(mask, np.float32) / 255
    b = np.asarray(mask.filter(ImageFilter.GaussianBlur(3)), np.float32) / 255
    shade = (np.roll(b, 3, (0, 1)) - np.roll(b, -3, (0, 1))) * -1.6
    n = noise(w, h, 6, seed, 3)
    yy = np.linspace(0, 1, h)[:, None]
    k = 0.82 + 0.35 * (n - 0.5) + 0.12 * np.sin(yy * 9 + n * 4) + shade
    c = np.array(GOLD, np.float32)[None, None] * k[..., None]
    c += np.clip(k - 1.05, 0, 1)[..., None] * np.array([160, 150, 110])
    return Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))


class Page:
    def __init__(self, name, side, seed):
        self.name, self.side, self.seed = name, side, seed
        self.rng = random.Random(seed)
        # ink layer on white, multiplied onto vellum at the end
        self.im = Image.new('RGB', (W, H), (255, 255, 255))
        self.d = ImageDraw.Draw(self.im)
        # wider outer margin
        self.x0, self.x1 = (78, W - 62) if side == 'L' else (62, W - 78)
        self.cx = (self.x0 + self.x1) // 2

    # ---- pictures
    def fit(self, im, w, h):
        k = min(w / im.width, h / im.height)
        return im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS)

    def vignette(self, n, box, flip=False, anchor=0.5, stretch=1.0):
        x, y, w, h = box
        im = art(n)
        if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if stretch != 1: im = im.resize((im.width, int(im.height * stretch)), Image.LANCZOS)
        im = self.fit(im, w, h)
        a = np.asarray(im, np.float32)
        a = np.clip((a - 0) * 255 / 240, 0, 255)  # clean the white ground
        im = Image.fromarray(a.astype(np.uint8))
        px, py = int(x + (w - im.width) / 2), int(y + (h - im.height) * anchor)
        reg = self.im.crop((px, py, px + im.width, py + im.height))
        self.im.paste(ImageChops.multiply(reg, im), (px, py))
        return px, py, im.width, im.height

    def panel(self, n, box, arch=False, focus=0.5):
        x, y, w, h = [int(v) for v in box]
        im = art(n); k = max(w / im.width, h / im.height)
        im = im.resize((math.ceil(im.width * k), math.ceil(im.height * k)), Image.LANCZOS)
        ox, oy = (im.width - w) // 2, int((im.height - h) * focus)
        im = im.crop((ox, oy, ox + w, oy + h))
        def shape(pad):
            m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
            X0, Y0, X1, Y1 = x - pad, y - pad, x + w + pad, y + h + pad
            if arch:
                hw = (X1 - X0) / 2; r = hw * 1.5; am = math.acos(1 - hw / r); rise = math.sin(am) * r; top = Y0 + rise
                pts = [(X0, Y1)] + [(X0 + r - math.cos(am * i / 24) * r, top - math.sin(am * i / 24) * r) for i in range(25)]
                pts += [(X0 + X1 - px, py) for px, py in reversed(pts[1:-1])] + [(X1, Y1)]
                d.polygon(pts, fill=255)
            else: d.rectangle([X0, Y0, X1, Y1], fill=255)
            return m
        self.im.paste(INK, (0, 0), shape(17))
        g = shape(14); self.im.paste(gold_fill(g, self.seed), (0, 0), g)
        self.im.paste(BLUE if self.seed % 2 else RED, (0, 0), shape(6))
        self.im.paste(INK, (0, 0), shape(2))
        full = Image.new('RGB', (W, H)); full.paste(im, (x, y))
        self.im.paste(full, (0, 0), shape(0))
        if not arch:
            for cx, cy in [(x - 10, y - 10), (x + w + 10, y - 10), (x - 10, y + h + 10), (x + w + 10, y + h + 10)]:
                self.lozenge(cx, cy, 15, RED if self.seed % 2 else BLUE)

    def lozenge(self, x, y, r, c):
        P = lambda r: [(x, y - r), (x + r, y), (x, y + r), (x - r, y)]
        self.d.polygon(P(r + 3), fill=INK); self.d.polygon(P(r), fill=GOLD); self.d.polygon(P(r * 0.55), fill=c)

    def band(self, i, y, h=74):
        x, w = self.x0 + 6, self.x1 - self.x0 - 12
        im = art('band%d' % i); k = h / im.height
        im = im.resize((int(im.width * k), h), Image.LANCZOS)
        strip = Image.new('RGB', (w, h))
        for o in range(0, w, im.width): strip.paste(im if (o // im.width) % 2 == 0 else im.transpose(Image.FLIP_LEFT_RIGHT), (o, 0))
        self.d.rectangle([x - 8, y - 8, x + w + 7, y + h + 7], fill=INK)
        m = Image.new('L', (w + 10, h + 10), 255); self.im.paste(gold_fill(m, self.seed + i), (x - 5, y - 5))
        self.d.rectangle([x - 1, y - 1, x + w, y + h], fill=INK)
        self.im.paste(strip, (x, y))

    # ---- pen flourishes
    def vine(self, x, y, L, ang=0.0, c=RED, amp=10, leaf=BLUE, seed=0):
        r = random.Random(seed + self.seed); ca, sa = math.cos(ang), math.sin(ang)
        T = lambda u, v: (x + u * ca - v * sa, y + u * sa + v * ca)
        per = 150; pts = [T(u, math.sin(u / per * math.tau) * amp) for u in range(0, int(L), 4)]
        self.d.line(pts, fill=INK, width=3, joint='curve')
        k = 0; u = per / 4
        while u < L - 10:
            s = 1 if k % 2 == 0 else -1; v = s * amp
            # curl
            cu, cv = u + 18, v + s * 16
            sp = [T(cu + math.cos(a) * (14 - a * 1.8), cv + s * math.sin(a) * (14 - a * 1.8)) for a in np.linspace(-1.6, 5.5, 24)]
            self.d.line([T(u, v)] + sp, fill=c, width=3, joint='curve')
            for j, (du, dv, col) in enumerate([(48, 14, leaf), (62, -4, c)]):
                self.leaf(T(u + du - 20, math.sin((u + du - 20) / per * math.tau) * amp), ang + s * (0.9 if j == 0 else -0.7), 22, col)
            gx, gy = T(u + 30, -s * (amp + 14)); self.d.ellipse([gx - 6, gy - 6, gx + 6, gy + 6], fill=GOLD, outline=INK, width=2)
            u += per / 2; k += 1

    def leaf(self, p, a, L, c):
        ca, sa = math.cos(a), math.sin(a)
        T = lambda u, v: (p[0] + u * ca - v * sa, p[1] + u * sa + v * ca)
        pts = [T(t * L, math.sin(math.pi * t) * L * 0.3) for t in np.linspace(0, 1, 8)] + [T(t * L, -math.sin(math.pi * t) * L * 0.3) for t in np.linspace(1, 0, 8)]
        self.d.polygon(pts, fill=c, outline=INK)

    def rule(self, x0, x1, y, c=RED):
        m = (x0 + x1) / 2
        self.d.line([(x0, y), (x1, y)], fill=c, width=3); self.d.line([(x0 + 30, y + 7), (x1 - 30, y + 7)], fill=BLUE, width=2)
        self.lozenge(m, y + 3, 11, c)
        for s in (-1, 1):
            for i in range(3):
                gx = m + s * (34 + i * 26); self.d.ellipse([gx - 4, y - 1, gx + 4, y + 7], fill=GOLD, outline=INK)

    # ---- lettering
    def initial(self, ch, x, y, s, k=0):
        im = art('init%d' % k).resize((s, s), Image.LANCZOS)
        # deepen the field so the letter reads
        a = np.asarray(im, np.float32); yy, xx = np.mgrid[0:s, 0:s] / s - 0.5
        inner = ((abs(xx) < 0.41) & (abs(yy) < 0.41))[..., None]
        a = np.where(inner, a * 0.62 + np.array(BLUE if k == 0 else RED) * 0.3, a)
        self.im.paste(Image.fromarray(a.astype(np.uint8)), (x, y))
        f = font(s * 0.78, 'UncialAntiqua-Regular.ttf')
        m = Image.new('L', (s, s), 0); ImageDraw.Draw(m).text((s / 2, s / 2), ch, font=f, anchor='mm', fill=255)
        bb = m.getbbox(); m = ImageChops.offset(m, int(s / 2 - (bb[0] + bb[2]) / 2), int(s / 2 - (bb[1] + bb[3]) / 2))
        self.im.paste((20, 12, 8), (x, y), m.filter(ImageFilter.MaxFilter(9)))
        self.im.paste((255, 236, 170) if k == 0 else (250, 240, 215), (x, y), m)
        g = gold_fill(m, self.seed + 3) if k == 0 else None
        if g: self.im.paste(ImageEnhance.Brightness(g).enhance(1.15), (x, y), m.filter(ImageFilter.MinFilter(5)))

    def words(self, text):
        """*red words* are rubricated."""
        out, red = [], False
        for w in text.split():
            if w.startswith('*'): red = True; w = w[1:]
            end = '*' in w; w = w.replace('*', '')
            out.append((w, RED if red else BLUE))
            if end: red = False
        return out

    def text(self, text, y, size=58, init=None, k=0, center=False, lead=1.16, x0=None, x1=None):
        x0 = self.x0 if x0 is None else x0; x1 = self.x1 if x1 is None else x1
        f = font(size); lh = int(size * lead); sp = f.getlength(' ')
        S = 0
        if init:
            S = lh * init; self.initial(text[0], x0, y + 4, S - 10, k); text = text[1:]
        ws = self.words(text); line = []; yy = y
        def avail(): return (x0 + S + 8 if yy < y + S - 10 else x0), x1
        def flush(line, yy):
            a, b = avail(); tw = sum(f.getlength(w) for w, _ in line) + sp * (len(line) - 1)
            x = (a + b - tw) / 2 if center else a
            for w, c in line:
                self.d.text((x, yy + lh * 0.8), w, font=f, fill=c, anchor='ls', stroke_width=max(1, size // 40), stroke_fill=c)
                x += f.getlength(w) + sp
        for w in ws:
            a, b = avail()
            tw = sum(f.getlength(q) for q, _ in line + [w]) + sp * len(line)
            if line and tw > b - a: flush(line, yy); line = []; yy += lh
            line.append(w)
        if line: flush(line, yy); yy += lh
        return max(yy, y + S)

    def title(self, text, y, size=84, c=RED, f='UncialAntiqua-Regular.ttf'):
        F = font(size, f)
        while F.getlength(text) > self.x1 - self.x0: size -= 2; F = font(size, f)
        self.d.text((self.cx, y), text, font=F, fill=c, anchor='mm')
        return y + size // 2

    def save(self):
        s = self.seed
        n1 = noise(W, H, 3, s, 5); n2 = noise(W, H, 40, s + 50, 3); n3 = noise(W, H, 9, s + 90, 4)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        u = xx / W if self.side == 'R' else 1 - xx / W  # 0 at the gutter
        edge = np.minimum(np.minimum((1 - u) * W, yy), H - yy)
        burn = np.clip(1 - (edge + (n3 - 0.5) * 70) / 90, 0, 1) ** 1.8
        gut = np.clip(1 - u * W / 90, 0, 1) ** 2
        base = PAPER[None, None] * (0.95 + 0.09 * n1[..., None]) * (0.975 + 0.05 * n2[..., None])
        stain = np.clip((n3 - 0.6) * 4, 0, 1)[..., None] * 0.06
        base = base * (1 - stain * np.array([0.6, 1.0, 1.6]))
        base = base * (1 - burn[..., None] * np.array([0.16, 0.24, 0.36]))
        base = base * (1 - gut[..., None] * np.array([0.22, 0.27, 0.32]))
        # foxing
        fox = Image.new('L', (W, H), 0); fd = ImageDraw.Draw(fox)
        for _ in range(26):
            fx, fy, r = self.rng.uniform(0, W), self.rng.uniform(0, H), self.rng.uniform(1.5, 7)
            fd.ellipse([fx - r, fy - r, fx + r, fy + r], fill=self.rng.randint(40, 130))
        fox = np.asarray(fox.filter(ImageFilter.GaussianBlur(2.5)), np.float32)[..., None] / 255
        base = base * (1 - fox * np.array([0.3, 0.45, 0.6]))
        ink = np.asarray(self.im, np.float32) / 255
        # pigment sits a little unevenly and lets the vellum through
        ink = 1 - (1 - ink) * (0.93 + 0.1 * n2[..., None])
        out = base * np.clip(ink, 0, 1)
        # a touch of opacity in dense paint
        out = out * 0.9 + (ink * 255 * 0.92) * 0.1
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(os.path.join(OUT, self.name + '.webp'), quality=80, method=6)


def pages():
    B = 1062  # foot band
    def full(p, y0, y1=B - 28): return (p.x0, y0, p.x1 - p.x0, y1 - y0)

    p = Page('l0', 'L', 1)
    p.vine(p.cx - 200, 300, 400, 0, seed=1); p.vine(p.cx - 200, 900, 400, 0, seed=2)
    p.vignette('crest', (p.cx - 150, 350, 300, 300))
    p.title('A Tale of', 720, 60, BLUE); p.title('True Love', 810, 84, RED, 'MedievalSharp.ttf')
    p.save()

    p = Page('r0', 'R', 2)
    y = p.text('Long ago, in a kingdom far from anywhere, there lived a *princess* of *rare beauty.*', 62, 62, init=3, k=0)
    p.vignette('princess', (p.x0 - 10, y + 14, p.x1 - p.x0 + 20, B - 40 - y), stretch=1.08); p.band(0, B); p.save()

    p = Page('l1', 'L', 3)
    y = p.text('But a *dreadful curse* lay upon her, and nothing could lift it', 62, 64, init=3, k=1)
    p.vignette('curse', full(p, y + 24, B - 36))
    p.vine(p.x0 + 60, y + 80, 480, math.pi / 2, c=BLUE, leaf=RED); p.vine(p.x1 - 60, y + 80, 480, math.pi / 2, c=BLUE, leaf=RED)
    p.band(2, B); p.save()

    p = Page('r1', 'R', 4)
    y = p.text('save the *first kiss*', 62, 70, center=True); y = p.text('of her one *true love.*', y, 70, center=True)
    p.panel('spell', (p.x0 + 22, y + 40, p.x1 - p.x0 - 44, B - 60 - y - 40), arch=True, focus=0.3); p.band(2, B); p.save()

    p = Page('l2', 'L', 5)
    y = p.text('So they shut her away in a *castle,* watched over by a fearsome *dragon* that breathed *fire.*', 62, 66, init=3, k=0)
    p.vine(p.x0 + 80, y + 50, p.x1 - p.x0 - 160, 0)
    p.vignette('fire', (p.x0 - 20, y + 90, p.x1 - p.x0 + 40, B - 120 - y), stretch=1.25); p.band(1, B); p.save()

    p = Page('r2', 'R', 6)
    p.vignette('tower', full(p, 60)); p.band(1, B); p.save()

    p = Page('l3', 'L', 7)
    y = p.text('Knight after *gallant knight* rode out to win her freedom.', 62, 70, init=3, k=1)
    p.vignette('knights', (p.x0 - 20, y + 20, p.x1 - p.x0 + 40, B - 44 - y), stretch=1.12); p.band(1, B); p.save()

    p = Page('r3', 'R', 8)
    p.vignette('dragon', full(p, 60, B - 140))
    p.title('Not one came home.', B - 80, 80, RED, 'MedievalSharp.ttf'); p.band(1, B); p.save()

    p = Page('l4', 'L', 9)
    p.panel('bed', (p.x0 + 20, 100, p.x1 - p.x0 - 40, 540))
    y = p.text('And there she waited, in the topmost chamber of the *highest tower,*', 700, 64, init=3, k=0)
    p.band(0, B); p.save()

    p = Page('r4', 'R', 10)
    y = p.text('For her *true love* to come and *kiss her.*', 62, 76, init=3, k=1)
    p.vignette('suitor', (p.x0 + 40, y + 16, p.x1 - p.x0 - 40, B - 44 - y)); p.band(2, B); p.save()

    p = Page('r5', 'R', 11)
    p.title('And so they wed', 110, 88, BLUE, 'MedievalSharp.ttf')
    p.vignette('wedding', full(p, 170)); p.band(0, B); p.save()

    p = Page('l6', 'L', 12)
    p.vine(p.x0 + 60, 110, p.x1 - p.x0 - 120, 0, c=GREEN, leaf=RED)
    y = p.text('And they all lived *muddily* ever after.', 180, 92, init=3, k=0)
    p.rule(p.x0 + 40, p.x1 - 40, y + 30, GREEN)
    p.vignette('crest', full(p, y + 60, B - 160))
    p.title('The End', B - 90, 96, GREEN, 'MedievalSharp.ttf'); p.band(0, B); p.save()

    p = Page('r6', 'R', 13)
    p.panel('end', (p.x0 + 22, 90, p.x1 - p.x0 - 44, B - 150), arch=True, focus=0.4); p.band(2, B); p.save()


def grain():
    S = 512
    h = noise(S, S, 4, 7, 5) * 0.7 + noise(S, S, 64, 8, 2) * 0.3
    normal_from(h, 9).save(os.path.join(OUT, 'paper_n.webp'), quality=85)
    # page edges: fine stacked leaves
    rng = np.random.default_rng(4); w, h = 256, 256
    rows = rng.random(h).astype(np.float32); rows = 0.75 + 0.25 * rows
    rows[::23] *= 0.7; rows[11::37] *= 0.8
    n = noise(w, h, 4, 3, 3)
    k = rows[:, None] * (0.85 + 0.25 * n)
    c = np.array([214, 190, 140], np.float32) * k[..., None]
    Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'edge.webp'), quality=85)
    normal_from(np.repeat(rows[:, None], w, 1) * 0.5 + n * 0.3, 3).save(os.path.join(OUT, 'edge_n.webp'), quality=85)


def cover():
    """Tooled calf binding: blind-stamped frames, four emblem panels, a gilt title."""
    w, h = 900, 1200
    hm = Image.new('L', (w, h), 128); d = ImageDraw.Draw(hm)
    gm = Image.new('L', (w, h), 0); g = ImageDraw.Draw(gm)
    def frame(i, wd, v): d.rounded_rectangle([i, i, w - i, h - i], radius=30, outline=v, width=wd)
    frame(60, 10, 70); frame(78, 5, 80); frame(150, 10, 70); frame(168, 5, 80)
    g.rounded_rectangle([90, 90, w - 90, h - 90], radius=26, outline=255, width=4)
    # running stamps between the frames
    def stamp(x, y, r=20):
        for a in range(4):
            cx, cy = x + math.cos(a * math.pi / 2 + 0.785) * r * 0.5, y + math.sin(a * math.pi / 2 + 0.785) * r * 0.5
            d.ellipse([cx - r * 0.45, cy - r * 0.45, cx + r * 0.45, cy + r * 0.45], fill=175)
        g.ellipse([x - 4, y - 4, x + 4, y + 4], fill=255)
    for i in range(11): stamp(120 + i * 66, 118); stamp(120 + i * 66, h - 118)
    for i in range(1, 15): stamp(120, 118 + i * 64.3); stamp(w - 120, 118 + i * 64.3)
    # title
    F = font(170, 'MedievalSharp.ttf')
    g.text((w / 2, 310), 'Shrek', font=F, anchor='mm', fill=255, stroke_width=3, stroke_fill=255)
    d.rounded_rectangle([215, 220, 685, 400], radius=20, fill=100)
    g.line([(260, 440), (640, 440)], fill=255, width=5)
    g.polygon([(450, 424), (466, 442), (450, 460), (434, 442)], fill=255)
    # four raised panels with emblems
    for i, (cx, cy) in enumerate([(335, 620), (565, 620), (335, 850), (565, 850)]):
        s = 100
        d.rounded_rectangle([cx - s, cy - s, cx + s, cy + s], radius=10, fill=170, outline=70, width=6)
        d.rounded_rectangle([cx - s + 14, cy - s + 14, cx + s - 14, cy + s - 14], radius=6, fill=105)
        g.rounded_rectangle([cx - s + 7, cy - s + 7, cx + s - 7, cy + s - 7], radius=8, outline=255, width=3)
        v = 200
        if i == 0:  # crown
            d.polygon([(cx - 60, cy + 40), (cx - 68, cy - 35), (cx - 30, cy), (cx, cy - 55), (cx + 30, cy), (cx + 68, cy - 35), (cx + 60, cy + 40)], fill=v)
            d.rectangle([cx - 60, cy + 48, cx + 60, cy + 62], fill=v)
            for px, py in [(-68, -40), (0, -60), (68, -40)]: g.ellipse([cx + px - 8, cy + py - 8, cx + px + 8, cy + py + 8], fill=255)
        elif i == 1:  # tower
            d.polygon([(cx - 30, cy + 65), (cx - 22, cy - 20), (cx + 22, cy - 20), (cx + 30, cy + 65)], fill=v)
            d.rectangle([cx - 34, cy - 40, cx + 34, cy - 14], fill=v); d.polygon([(cx - 42, cy - 40), (cx, cy - 80), (cx + 42, cy - 40)], fill=v)
            g.rounded_rectangle([cx - 8, cy - 2, cx + 8, cy + 26], radius=8, fill=255)
        elif i == 2:  # onion
            pts = [(cx + math.sin(t) * 55 * (1 - 0.5 * max(0, -math.cos(t))) , cy + 15 + math.cos(t) * 50 - max(0, -math.cos(t)) ** 6 * 30) for t in np.linspace(0, math.tau, 60)]
            d.polygon(pts, fill=v)
            for k in (-0.5, 0, 0.5): d.line([(cx + math.sin(t) * 55 * k, cy + 15 + math.cos(t) * 48 - max(0, -math.cos(t)) ** 6 * 25) for t in np.linspace(0, math.pi, 20)], fill=120, width=5)
            d.line([(cx, cy - 60), (cx - 18, cy - 80)], fill=v, width=8); d.line([(cx, cy - 60), (cx + 16, cy - 82)], fill=v, width=8)
        else:  # heart
            pts = [(cx + 3.6 * 16 * math.sin(t) ** 3, cy - 3.6 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in np.linspace(0, math.tau, 80)]
            d.polygon(pts, fill=v); g.line(pts, fill=255, width=4)
    hgt = np.asarray(hm.filter(ImageFilter.GaussianBlur(2.2)), np.float32) / 255
    gl = np.asarray(gm.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
    hgt = hgt - gl * 0.12
    n1 = noise(w, h, 4, 21, 5); n2 = noise(w, h, 90, 22, 2); n3 = noise(w, h, 14, 23, 4)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    edge = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy))
    wear = np.clip(1 - (edge + (n3 - 0.5) * 70) / 50, 0, 1)
    leather = np.array([128, 84, 50], np.float32) * (0.7 + 0.6 * n1[..., None]) * (0.88 + 0.24 * n2[..., None])
    rel = (hgt - 0.5)[..., None]
    sh = (np.roll(hgt, -4, (0, 1)) - np.roll(hgt, 4, (0, 1)))[..., None]
    leather = leather * (1 + rel * 1.1 + sh * 2.2)
    leather = leather * (1 - wear[..., None] * 0.5) + np.array([150, 108, 70]) * wear[..., None] * 0.5 * (0.7 + 0.6 * n3[..., None])
    # gilt rubs off in places
    gl2 = gl * np.clip((n3 - 0.3) * 5 + 0.6, 0, 1)
    gc = np.asarray(gold_fill(gm, 5), np.float32)
    col = leather * (1 - gl2[..., None]) + gc * gl2[..., None]
    Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'cover.webp'), quality=85, method=6)
    hh = hgt + (n2 - 0.5) * 0.06 + (n1 - 0.5) * 0.3
    normal_from(hh, 7).save(os.path.join(OUT, 'cover_n.webp'), quality=88)
    rough = np.clip(0.62 + (n1 - 0.5) * 0.4 - wear * 0.15, 0, 1) * (1 - gl2) + 0.32 * gl2
    orm = np.dstack([np.clip(hh, 0, 1), rough, gl2])
    Image.fromarray((orm * 255).astype(np.uint8)).resize((450, 600), Image.LANCZOS).save(os.path.join(OUT, 'cover_r.webp'), quality=88)


if __name__ == '__main__':
    pages(); grain(); cover()
