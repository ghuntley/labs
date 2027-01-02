"""Textures for the Nebuchadnezzar, the Sentinel and the sewer cavern."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *


def wrapped(n, fn, box):
    x0, y0, x1, y1 = box
    for ox in (-n, 0, n):
        for oy in (-n, 0, n):
            if x1 + ox < 0 or x0 + ox > n or y1 + oy < 0 or y0 + oy > n: continue
            fn(ox, oy)


def hull(n=1024):
    r = random.Random(7)
    H = Image.new('L', (n, n), 90); C = Image.new('L', (n, n), 128); G = Image.new('L', (n, n), 0)
    dh, dc, dg = ImageDraw.Draw(H), ImageDraw.Draw(C), ImageDraw.Draw(G)
    # recursive panel split
    panels = []
    def split(x, y, w, h, d=0):
        if (w < 90 and h < 90) or (d > 3 and r.random() < 0.22) or d > 7: panels.append((x, y, w, h)); return
        t = r.uniform(0.3, 0.7)
        if w > h * r.uniform(0.8, 1.25): s = int(w * t); split(x, y, s, h, d + 1); split(x + s, y, w - s, h, d + 1)
        else: s = int(h * t); split(x, y, w, s, d + 1); split(x, y + s, w, h - s, d + 1)
    for i in range(4):
        for j in range(4): split(i * 256, j * 256, 256, 256)
    for x, y, w, h in panels:
        v = r.randint(110, 170); c = r.randint(105, 150)
        dh.rectangle([x + 1, y + 1, x + w - 2, y + h - 2], fill=v); dc.rectangle([x + 1, y + 1, x + w - 2, y + h - 2], fill=c)
        kind = r.random()
        if kind < 0.22 and w > 30 and h > 30:  # louvres
            dh.rectangle([x + 6, y + 6, x + w - 7, y + h - 7], fill=60); dc.rectangle([x + 6, y + 6, x + w - 7, y + h - 7], fill=70)
            if w > h:
                for i in range(x + 8, x + w - 10, 7): dh.rectangle([i, y + 8, i + 3, y + h - 9], fill=150)
            else:
                for i in range(y + 8, y + h - 10, 7): dh.rectangle([x + 8, i, x + w - 9, i + 3], fill=150)
        elif kind < 0.45:  # greeble field
            for _ in range(int(w * h / 500) + 2):
                gw, gh = r.randint(5, 30), r.randint(5, 22)
                if gw > w - 8 or gh > h - 8: continue
                gx, gy = r.randint(x + 4, x + w - gw - 4), r.randint(y + 4, y + h - gh - 4)
                dh.rectangle([gx, gy, gx + gw, gy + gh], fill=min(255, v + r.randint(15, 70))); dc.rectangle([gx, gy, gx + gw, gy + gh], fill=r.randint(80, 175))
        elif kind < 0.6 and w > 40 and h > 40:  # inset hatch
            dh.rounded_rectangle([x + 10, y + 10, x + w - 11, y + h - 11], 6, outline=70, width=2)
            dh.rectangle([x + w // 2 - 6, y + h // 2 - 2, x + w // 2 + 6, y + h // 2 + 2], fill=v + 50)
        elif kind < 0.7:  # pipes
            k = r.randint(2, 4)
            for i in range(k):
                o = 8 + i * 9
                if w > h and o < h - 10: dh.rectangle([x + 3, y + o, x + w - 4, y + o + 5], fill=200); dc.rectangle([x + 3, y + o, x + w - 4, y + o + 5], fill=r.choice([90, 160]))
                elif h >= w and o < w - 10: dh.rectangle([x + o, y + 3, x + o + 5, y + h - 4], fill=200); dc.rectangle([x + o, y + 3, x + o + 5, y + h - 4], fill=r.choice([90, 160]))
        elif kind < 0.74 and w > 40:
            dg.rectangle([x + 8, y + 8, x + min(w - 8, 60), y + 13], fill=255)
        if r.random() < 0.5:  # rivets
            for i in range(x + 5, x + w - 4, 12):
                for yy in (y + 5, y + h - 6): dh.ellipse([i - 1, yy - 1, i + 1, yy + 1], fill=min(255, v + 45))
    h = blur(arr(H), 0.8); c = arr(C); g = arr(G)
    cav = np.clip(1 + (h - blur(h, 5)) * 5, 0.35, 1.3)
    grime = fbm(n, 4, 6, 3); streak = fbm(n, (2, 48), 4, 9); fine = fbm(n, 64, 3, 5)
    rust = sstep(0.55, 0.8, grime * 0.7 + streak * 0.45)
    base = mix(hexc('#3a3d42'), hexc('#6b6d70'), np.clip((c - 0.3) * 2.4, 0, 1))
    base = mix(base, hexc('#7a6a3a'), g * 0.6)
    base = mix(base, hexc('#4a2f22'), rust * 0.55)
    col = base * (cav * (0.75 + 0.4 * fine) * (0.8 + 0.3 * streak))[..., None]
    edge = np.clip((h - blur(h, 2)) * 8, 0, 1)
    col = col + edge[..., None] * 0.08
    rough = np.clip(0.42 + rust * 0.3 + (fine - 0.5) * 0.25 - edge * 0.15, 0.2, 0.95)
    metal = np.clip(0.75 - rust * 0.5, 0, 1)
    pbr('hull', col, h + fine * 0.03, rough, metal, np.clip(cav, 0, 1), k=5, q=74, nsize=1024, osize=512)


def skin(n=512):
    """Dark oily machine plating with fine seams."""
    r = random.Random(3); H = Image.new('L', (n, n), 128); d = ImageDraw.Draw(H)
    for _ in range(60):
        x, y, w, h = r.randrange(n), r.randrange(n), r.randint(20, 120), r.randint(10, 60); v = r.randint(100, 170)
        wrapped(n, lambda ox, oy: d.rounded_rectangle([x + ox, y + oy, x + ox + w, y + oy + h], 6, fill=v, outline=70, width=2), (x, y, x + w, y + h))
    for _ in range(200):
        x, y = r.randrange(n), r.randrange(n); d.ellipse([x, y, x + 3, y + 3], fill=200)
    h = blur(arr(H), 1); f = fbm(n, 8, 5, 11); cav = np.clip(1 + (h - blur(h, 4)) * 5, 0.4, 1.3)
    col = mix(hexc('#23272c'), hexc('#4c5056'), f) * cav[..., None]
    pbr('skin', col, h, np.clip(0.3 + f * 0.25, 0, 1), 0.8 - f * 0.2, np.clip(cav, 0, 1), k=4, q=72, osize=256)


def tentacle():
    """One repeat of segmented tentacle: u around, v along. Perforated links with red emitters."""
    W, Hh = 256, 256
    y, x = np.mgrid[0:Hh, 0:W].astype(np.float32) / 256
    rows, cols = 4, 6
    fy = (y * rows) % 1; fx = (x * cols + (np.floor(y * rows) % 2) * 0.5) % 1
    link = sstep(0.0, 0.12, fy) * sstep(1.0, 0.88, fy)
    dx = (fx - 0.5); dy = (fy - 0.5) * 1.3
    dist = np.sqrt(dx * dx + dy * dy)
    hole = sstep(0.34, 0.26, dist); core = sstep(0.2, 0.1, dist) * (np.floor(x * cols) % 2)
    f = fbm(256, 8, 4, 21)
    h = link * 0.7 + 0.3 * np.sin(fy * math.pi) - hole * 0.6 + f * 0.08
    col = mix(hexc('#0c0d0f'), hexc('#3c4148'), link * (0.55 + 0.45 * np.sin(fy * math.pi)) * (0.7 + 0.5 * f))
    col = mix(col, hexc('#0a0606'), hole); col = mix(col, hexc('#c01018'), core)
    em = core[..., None] * hexc('#ff1018') + (hole * 0.12)[..., None] * hexc('#ff1010')
    save('tent_c', col, 80); save('tent_n', normal_map(h, 6), 75); save('tent_e', em, 80)


def cavern(n=1024):
    """Stained, streaked concrete of the old sewers."""
    big = fbm(n, 3, 6, 31); mid = fbm(n, 12, 5, 32); fine = fbm(n, 96, 3, 33)
    streak = fbm(n, (3, 24), 5, 34); streak2 = fbm(n, (5, 60), 4, 35)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    # formwork seams
    sy = np.abs(((y * 4) % 1) - 0.5); sx = np.abs(((x * 2 + (np.floor(y * 4) % 2) * 0.5) % 1) - 0.5)
    seam = np.maximum(sstep(0.494, 0.499, sy), sstep(0.496, 0.4995, sx))
    wet = sstep(0.45, 0.95, streak * 0.7 + big * 0.45)
    rust = sstep(0.55, 0.85, streak2 * 0.7 + mid * 0.45)
    col = mix(hexc('#45464a'), hexc('#85807a'), big * 0.6 + mid * 0.4)
    col = mix(col, hexc('#5e4a38'), rust * 0.45)
    col = mix(col, hexc('#262a2e'), wet * 0.55)
    col = col * (0.85 + 0.3 * fine)[..., None] * (1 - seam * 0.35)[..., None]
    h = mid * 0.5 + fine * 0.25 + big * 0.3 - seam * 0.4
    pbr('cavern', col, h, np.clip(0.85 - wet * 0.55 + (fine - 0.5) * 0.2, 0.2, 1), 0.0, 0.7 + 0.3 * mid, k=5, q=72, nsize=512, osize=256)


def rock(n=512):
    a = fbm(n, 4, 7, 41, 0.55); b = 1 - np.abs(fbm(n, 6, 5, 42) * 2 - 1); c = fbm(n, (16, 4), 4, 43)
    h = a * 0.6 + b ** 3 * 0.3 + c * 0.2
    cav = np.clip(1 + (h - blur(h, 8)) * 6, 0.4, 1.3)
    col = mix(hexc('#1c1e20'), hexc('#44464a'), h) * cav[..., None]
    pbr('rock', col, h, 0.75 + 0.2 * a, 0.0, np.clip(cav, 0, 1), k=14, q=72, osize=256)


def water(n=256):
    h = fbm(n, 6, 4, 51) + 0.5 * fbm(n, (12, 6), 3, 52)
    save('water_n', normal_map(h, 10), 80)


if __name__ == '__main__':
    for f in (sys.argv[1:] or ['hull', 'skin', 'tentacle', 'cavern', 'rock', 'water']): globals()[f]()
