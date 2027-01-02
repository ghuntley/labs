"""Decal atlas (4x4) with colour, alpha, normals and roughness. Built by surfaces.py; placed with kit.decal()."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

NAMES = 'soot drip scorch dirt crack crack2 damp oil skid gum rust poster notice tag tag2 patch'.split()


def register(S):
    noise, blur, ss, mix, grid, mask, col = S.noise, S.blur, S.ss, S.mix, S.grid, S.mask, S.col
    N = 256; x, y = grid(N, N); r = np.hypot(x - 0.5, y - 0.5) * 2
    edge = ss(0.0, 0.08, np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)))
    flat = lambda c: np.ones((N, N, 3), np.float32) * col(c)

    def cracks(seed, n=5):
        R = random.Random(seed)
        def walk(d, px, py, a, L, w, depth=0):
            pts = [(px, py)]
            for _ in range(int(L / 8)):
                a += R.uniform(-0.5, 0.5); px += math.cos(a) * 8; py += math.sin(a) * 8; pts.append((px, py))
                if depth < 2 and R.random() < 0.12: walk(d, px, py, a + R.choice((-1, 1)) * R.uniform(0.5, 1.1), L * 0.5, w * 0.6, depth + 1)
            for i in range(len(pts) - 1): d.line(pts[i:i + 2], max(0.8, w * (1 - i / len(pts))), 255)
        return mask(N, N, lambda d: [walk(d, 128, 128, i * 6.28 / n + R.uniform(-0.4, 0.4), R.uniform(70, 120), 3.5) for i in range(n)], False)

    def one(i, *_):
        k = NAMES[i]; n = noise(N, N, 4, 4, 5, 300 + i); f = noise(N, N, 24, 24, 3, 400 + i); R = random.Random(i)
        h = np.full((N, N), 0.5, np.float32); rough = np.full((N, N), 0.9, np.float32)
        blob = np.clip((1 - r) * 1.5 - (n - 0.5) * 1.6 - 0.25, 0, 1)
        if k == 'soot': c = flat('#141210'); a = blob * 0.75
        elif k == 'drip':
            st = noise(N, N, 20, 0.7, 3, 5); ln = noise(N, N, 10, 0.7, 2, 6)
            a = ss(0.5, 0.7, st) * ss(0.3 + ln * 0.9, 0.0, y) * ss(0.5, 0.25, np.abs(x - 0.5)) * 0.7 + ss(0.25, 0, y) * ss(0.5, 0.2, np.abs(x - 0.5)) * 0.4
            c = flat('#2a241a'); rough = rough * 0.8
        elif k == 'scorch':
            th = np.arctan2(y - 0.5, x - 0.5); rays = 0.5 + 0.5 * np.sin(th * 23 + n * 8)
            a = np.clip((1 - r * (0.85 + 0.3 * rays)) * 1.8 - (n - 0.5) * 1.2 - 0.3, 0, 1) * 0.85; c = mix(col('#3a2a1a'), col('#0c0a08'), a)
        elif k == 'dirt': c = flat('#2c261c'); a = blob * (0.35 + 0.4 * f) * 0.8
        elif k in ('crack', 'crack2'):
            m = cracks(i, 5 if k == 'crack' else 3)
            if k == 'crack2': m = np.maximum(m, cracks(77, 2))
            spall = ss(0.55, 0.7, n) * ss(0.6, 0.2, r) * (k == 'crack2')
            a = np.maximum(m, np.maximum(blur(m, 4, False) * 0.5, spall * 0.6)); c = mix(flat('#4a463e'), flat('#0e0d0c'), m)
            h = 0.5 - m * 0.5 - spall * 0.2 + (f - 0.5) * 0.1 * spall
        elif k == 'damp':
            d = (1 - r) + (n - 0.5) * 0.9; ring = np.exp(-((d - 0.35) / 0.03) ** 2) + 0.6 * np.exp(-((d - 0.6) / 0.03) ** 2)
            a = ss(0.3, 0.5, d) * 0.22 + ring * 0.25; c = flat('#4a3a22'); rough = rough * 0.7
        elif k == 'oil':
            a = ss(0.25, 0.5, blob) * 0.75; c = flat('#0a0a0c') + (np.dstack([np.sin(n * 30), np.sin(n * 30 + 2), np.sin(n * 30 + 4)]) * 0.5 + 0.5) * 0.05; rough = rough * 0.15
        elif k == 'skid':
            a = sum(np.exp(-((x - o - 0.1 * np.sin(y * 3)) / 0.06) ** 2) for o in (0.3, 0.7)) * (0.5 + 0.5 * noise(N, N, 60, 2, 2, 9)) * np.sin(y * math.pi) * 0.7
            c = flat('#101010'); rough = rough * 0.7
        elif k == 'gum':
            m = mask(N, N, lambda d: [d.dot(R.uniform(30, 226), R.uniform(30, 226), R.uniform(3, 8), R.randint(120, 255), R.uniform(3, 7)) for _ in range(45)], False)
            a = m * 0.7; c = flat('#1c1c1a'); h = 0.5 + m * 0.2; rough = rough * 0.6
        elif k == 'rust':
            st = noise(N, N, 16, 1, 4, 12); a = np.clip(ss(0.45, 0.7, st) * (1 - y) * 1.3, 0, 1) * ss(0.5, 0.15, np.abs(x - 0.5)) * 0.8
            c = mix(col('#5a2a10'), col('#8a4a1c'), f); h = 0.5 + (f - 0.5) * a * 0.5
        elif k in ('poster', 'notice'):
            im = Image.new('RGB', (N, N), (190, 180, 150) if k == 'poster' else (200, 200, 190)); d = ImageDraw.Draw(im)
            if k == 'poster':
                d.rectangle([40, 20, 216, 120], fill=(120, 30, 26)); d.text((128, 52), 'LIVE', font=S.tx.font('sans', 44), fill=(220, 200, 150), anchor='mm'); d.text((128, 96), 'TONIGHT', font=S.tx.font('sans', 30), fill=(220, 200, 150), anchor='mm')
                for j in range(8): d.rectangle([50, 135 + j * 11, 50 + R.randint(80, 156), 140 + j * 11], fill=(50, 45, 40))
            else:
                d.text((128, 50), 'NOTICE', font=S.tx.font('serif', 34), fill=(30, 30, 30), anchor='mm')
                for j in range(14): d.rectangle([54, 80 + j * 10, 54 + R.randint(90, 148), 83 + j * 10], fill=(80, 80, 80))
                d.ellipse([150, 180, 200, 230], outline=(150, 30, 30), width=4)
            c = np.asarray(im, np.float32) / 255 * (0.62 + 0.25 * n[..., None]) * (0.85 if k == 'notice' else 1.0) * (1 - 0.25 * ss(0.5, 1, y)[..., None])
            box = np.minimum(np.minimum(x - 0.14, 0.86 - x), np.minimum(y - 0.06, 0.94 - y))
            tear = box + (n - 0.5) * (0.4 if k == 'poster' else 0.0) - (0.03 if k == 'poster' else 0) - (np.clip(0.35 - np.hypot(x - 0.86, y - 0.94), 0, 1) * 0.6 if k == 'poster' else 0)
            a = ss(0, 0.01, tear); h = 0.6 + 0.3 * (noise(N, N, 5, 5, 3, i) - 0.5); rough = rough * 0.85
        elif k in ('tag', 'tag2'):
            word, fg = ('ZERO', '#b83a30') if k == 'tag' else ('K-OS', '#3a78b8')
            m = mask(N, N, lambda d: d.text(128, 124, word, 'ital', 80 if k == 'tag' else 84), False)
            u = mask(N, N, lambda d: d.line(S.tx_spline([(30, 190), (120, 176), (226, 186)]), 6), False)
            m = np.maximum(m, u); o = np.clip(blur(m, 4, False) * 3, 0, 1); spray = blur(m, 9, False)
            drips = mask(N, N, lambda d: [d.line([(px, 150), (px, 150 + R.uniform(20, 70))], 2.5) for px in [R.uniform(50, 200) for _ in range(6)]], False)
            a = np.clip(np.maximum(np.maximum(o, drips * 0.8), spray * 0.4), 0, 1) * np.clip(n * 1.8 + 0.1, 0, 1) * 0.9
            c = mix(flat('#141414'), flat(fg), np.maximum(m, drips)); rough = rough * 0.6; h = 0.5 + m * 0.1
        else:  # tar patch
            box = np.minimum(np.minimum(x - 0.1, 0.9 - x), np.minimum(y - 0.2, 0.8 - y)) + (n - 0.5) * 0.08
            a = ss(0, 0.02, box) * 0.75; c = flat('#1a1a1a') * (0.7 + 0.8 * f[..., None]); h = 0.5 + ss(0, 0.03, box) * 0.3 + (f - 0.5) * 0.2; rough = rough * 0.75
        return np.dstack([np.clip(c, 0, 1), np.clip(a * edge, 0, 1)]), np.clip(h, 0, 1), rough

    @S.surface('decals', decal=1)
    def decals(meta):
        c, h, rough = S.atlas_cells((N * 4, N * 4), 4, 4, one)
        return S.emit('decals', meta, c, h, rough, np.ones_like(h), tile=4.0, bump=0.01, wrap=False, nsize=512, orm=512)
