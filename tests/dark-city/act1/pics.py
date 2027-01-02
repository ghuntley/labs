"""Pictures held up to the camera in act 1. python3 pics.py [name ...]"""
import os, sys, math, textwrap
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from texlib import *

SHARED = os.path.normpath(os.path.join(OUT, '../pictures'))
shared = lambda n: Image.open(f'{SHARED}/{n}.webp').convert('RGB')
PICS = {}
def pic(f): PICS[f.__name__] = f; return f

WORDS = ('the police said last night that a man was seen near the scene shortly before midnight inspectors have declined to say whether '
         'the latest death is connected with those reported earlier this month residents of the district were questioned and released '
         'no weapon was recovered and the motive remains unknown anyone with information is asked to come forward detectives continued '
         'their inquiries along the waterfront and in the hotels of the east side where the victim had been living under another name').split()

def column(d, x, y, w, h, r, size=13, ink=(40, 36, 32)):
    F = font('serif', size); yy = y
    while yy < y + h - size:
        line = ''
        while True:
            wd = WORDS[r.integers(len(WORDS))]
            if F.getlength(line + ' ' + wd) > w: break
            line = (line + ' ' + wd).strip()
        if r.random() < 0.08: line = line[:len(line) // 2] + '.'
        d.text((x, yy), line, font=F, fill=ink); yy += size * 1.25

def clipping(w, h, head, sub, seed, photo=None):
    r = rng(seed); im = Image.new('RGB', (w, h), (214, 204, 178)); d = ImageDraw.Draw(im)
    y = 22
    for l in head:
        F = draw_text(d, w / 2, y, l, 'serifb', 62, (24, 20, 18), 'ma', w - 36); y += F.size * 1.08
    y += 8; draw_text(d, w / 2, y, sub, 'serifi', 22, (40, 34, 30), 'ma', w - 40); y += 36
    d.line([(18, y), (w - 18, y)], fill=(30, 26, 22), width=3); y += 14
    cw = (w - 54) / 2
    if photo:
        ph = ImageOps.grayscale(cover(shared(photo), int(cw), int(cw * 1.1), 0.5, 0.3)).convert('RGB')
        im.paste(ImageOps.colorize(ph.convert('L'), (30, 26, 22), (210, 200, 176)), (18, int(y)))
        column(d, 18, y + cw * 1.1 + 12, cw, h - y - cw * 1.1 - 24, r)
    else: column(d, 18, y, cw, h - y - 12, r)
    column(d, 36 + cw, y, cw, h - y - 12, r)
    a = aged(arr(im), seed, 1.3)
    X, Y = grid(h, w)
    for c, ax in ((h * 0.48, Y), (w * 0.52, X)):  # fold creases
        a = a * (1 - 0.25 * np.exp(-((ax - c) / 2.5) ** 2) + 0.08 * np.exp(-((ax - c - 6) / 4) ** 2))[..., None]
    # torn edges
    e = np.minimum(np.minimum(X, w - 1 - X), np.minimum(Y, h - 1 - Y))
    m = sstep(0, 2, e - 4 - noise(h, w, 18, seed, 3, False) * 10)
    return Image.fromarray((np.dstack([np.clip(a, 0, 1), m]) * 255).astype(np.uint8))

def drop(bg, im, x, y, rot):
    im = im.rotate(rot, Image.BICUBIC, expand=True)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sh.putalpha(im.getchannel('A').point(lambda v: v * 0.6))
    pad = Image.new('RGBA', bg.size); pad.paste(sh, (x - im.width // 2 + 10, y - im.height // 2 + 14)); bg.alpha_composite(pad.filter(ImageFilter.GaussianBlur(10)))
    bg.alpha_composite(im, (x - im.width // 2, y - im.height // 2))

@pic
def clippings():
    W, H = 1024, 768
    X, Y = grid(H, W)
    weave = 0.5 + 0.5 * np.sin((X + Y) * 1.3) * np.sin((X - Y) * 0.4)
    bg = solid(H, W, '#4a4238') * (0.75 + 0.3 * weave + 0.3 * (noise(H, W, 200, 3, 4, False) - 0.5))[..., None]
    bg = img(bg).convert('RGBA')
    drop(bg, clipping(380, 520, ['MANHUNT', 'WIDENS'], 'Suspect still at large', 3, 'portrait3'), 250, 400, 13)
    drop(bg, clipping(380, 520, ['NO CLUES IN', 'SIXTH SLAYING'], 'Inspector vows to press on', 4), 790, 420, -11)
    drop(bg, clipping(400, 560, ['KILLER STALKS', 'THE CITY'], 'Police baffled by strange markings', 5, 'portrait1'), 640, 390, -4)
    drop(bg, clipping(420, 580, ['KILLER', 'STRIKES AGAIN'], 'Another woman found dead', 6, 'portrait4'), 400, 380, 5)
    save('clippings', grain(vignette(arr(bg.convert('RGB')), 0.6), 0.015), 84)

@pic
def wallet():
    W, H = 1024, 640
    n = noise(H, W, 10, 5, 3, False); n2 = noise(H, W, 120, 6, 4, False)
    bg = solid(H, W, '#1c1612') * (0.7 + 0.5 * n2)[..., None]
    m = Mask(W, H).rect(50, 110, W - 50, H - 110, r=36).get()
    X, Y = grid(H, W)
    lea = solid(H, W, '#4a2c1c') * (0.7 + 0.4 * n + 0.3 * (n2 - 0.5))[..., None]
    lea *= (0.55 + 0.45 * sstep(0, 60, np.abs(X - W / 2)))[..., None]
    lea *= (0.7 + 0.3 * blur(m, 14))[..., None]
    a = mix(bg, lea, m)
    st = Mask(W, H).rect(66, 126, W - 66, H - 126, r=26, wd=3).get() * ((X + Y) % 16 < 10)
    a = mix(a, col('#a08060'), st * 0.7)
    im = img(a).convert('RGBA')
    # licence
    c = Image.new('RGB', (400, 270), (206, 204, 184)); d = ImageDraw.Draw(c)
    d.rectangle([0, 0, 400, 44], fill=(52, 70, 84)); draw_text(d, 200, 23, "OPERATOR'S LICENSE", 'sans', 26, (230, 226, 210), wght=600)
    d.rectangle([6, 50, 393, 263], outline=(90, 100, 100), width=2)
    d.ellipse([300, 150, 380, 230], outline=(150, 60, 50), width=3); d.ellipse([312, 162, 368, 218], outline=(150, 60, 50), width=1)
    for i, (k, v) in enumerate([('No.', 'C 481 2296'), ('Name', 'JOHN MURDOCH'), ('Address', '412 Avenue F, Apt 9B'), ('Height', "6' 0\"    Eyes  Hazel"), ('Issued', 'March 14')]):
        draw_text(d, 20, 62 + i * 32, k, 'serifi', 15, (80, 84, 84), 'la'); draw_text(d, 100, 60 + i * 32, v, 'type', 21 if i == 1 else 18, (25, 25, 30), 'la')
    draw_text(d, 110, 240, 'John Murdoch', 'hand', 30, (30, 40, 100), 'lm')
    lic = img(aged(arr(c), 8, 0.8)).convert('RGBA')
    drop(im, lic, 285, 320, 2)
    # photograph
    p = Image.new('RGB', (300, 360), (226, 220, 204)); p.paste(cover(shared('emma'), 270, 330, 0.5, 0.25), (15, 15))
    drop(im, img(aged(arr(p), 9, 0.6)).convert('RGBA'), 740, 320, -3)
    a = arr(im.convert('RGB'))
    # sheen of the celluloid windows
    for cx in (285, 740):
        win = ((np.abs(X - cx) < 205) & (np.abs(Y - 320) < 185)).astype(np.float32)
        a = a + (win * sstep(60, 0, np.abs((X - cx) + (Y - 320) * 0.8 + 60)) * 0.08)[..., None]
    save('wallet', grain(vignette(a, 0.5), 0.012), 86)


@pic
def fingertips():
    W, H = 1024, 768; X, Y = grid(H, W)
    a = solid(H, W, '#14181a') * (0.6 + 0.8 * noise(H, W, 300, 2, 4, False))[..., None]
    a = a + (sstep(700, 0, np.hypot(X - 800, Y - 100)) * 0.12)[..., None] * col('#c8b080')
    skinN = noise(H, W, 8, 3, 3, False)
    for i, (cx, cy, R, tilt) in enumerate([(250, 330, 120, -0.22), (512, 250, 132, -0.04), (775, 320, 122, 0.16)]):
        c, s_ = math.cos(tilt), math.sin(tilt)
        u = (X - cx) * c + (Y - cy) * s_; v = -(X - cx) * s_ + (Y - cy) * c
        wd = R * (1 + 0.06 * np.clip(v / 400, 0, 1))
        d = np.where(v < 0, np.hypot(u, v * 0.85), np.abs(u)) - wd
        m = sstep(2, -2, d)
        a = a * (1 - 0.6 * sstep(60, -10, d))[..., None]
        q = np.clip(u / wd, -1, 1); qv = np.clip(np.minimum(v, 0) / (R / 0.85), -1, 0)
        nz = np.sqrt(np.clip(1 - q * q - qv * qv, 0, 1))
        lam = np.clip(0.25 + 0.75 * (q * 0.45 - qv * 0.35 + nz * 0.8), 0, 1.2)
        # spiral ridges
        ru, rv = u - 6, (v - 30) * 0.8
        rr = np.hypot(ru, rv) + (noise(H, W, 80, 10 + i, 2, False) - 0.5) * 10; th = np.arctan2(rv, ru)
        ridge = np.sin(rr / 8 * 6.2832 - th)
        pad = sstep(R * 1.9, R * 0.9, v) * sstep(1.0, 0.6, np.abs(q))
        crease = np.exp(-((v - R * 2.2 - 8 * np.cos(u / 40)) / 5) ** 2) + np.exp(-((v - R * 2.4) / 4) ** 2) * 0.7
        base = mix(solid(H, W, '#b07a62'), col('#c88a78'), sstep(R * 1.5, 0, rr))
        f = base * lam[..., None] * (1 + 0.11 * ridge * pad - 0.35 * crease + (skinN - 0.5) * 0.1)[..., None]
        f = f + (np.clip(ridge, 0, 1) * pad * np.clip(lam - 0.75, 0, 1) * 0.35)[..., None]
        a = mix(a, f, m)
    save('fingertips', grain(vignette(blur(a, 0.8), 0.7), 0.015), 86)


@pic
def card():
    W, H = 1024, 640; X, Y = grid(H, W)
    bg = solid(H, W, '#1e2a28') * (0.6 + 0.7 * noise(H, W, 220, 4, 4, False))[..., None]
    bg = bg + (sstep(500, 0, np.hypot(X - 200, Y - 80)) * 0.10)[..., None] * col('#e0b070')
    im = img(bg).convert('RGBA')
    w, h = 800, 460; ink = (34, 30, 28)
    c = Image.new('RGB', (w, h), (224, 216, 196)); d = ImageDraw.Draw(c)
    d.rectangle([22, 22, w - 23, h - 23], outline=(120, 108, 92), width=2); d.rectangle([30, 30, w - 31, h - 31], outline=(150, 138, 120), width=1)
    draw_text(d, w / 2, 150, 'Daniel P. Schreber, M.D.', 'serifb', 60, ink, maxw=680)
    d.line([(250, 205), (550, 205)], fill=(90, 80, 70), width=2)
    draw_text(d, w / 2, 245, 'PSYCHIATRIST', 'serif', 32, ink, spacing=9)
    draw_text(d, w / 2, 300, 'Consulting hours by appointment', 'serifi', 24, (70, 62, 56))
    draw_text(d, 60, 390, '1106 South-East Drive', 'serif', 26, ink, 'lm')
    draw_text(d, w - 60, 390, 'Tel. MAin 4-0614', 'serif', 26, ink, 'rm')
    a = aged(arr(c), 12, 0.35)
    cx, cy = grid(h, w)
    a = a * (1 - 0.12 * np.exp(-((cx - w * 0.63 + (cy - h / 2) * 0.2) / 3) ** 2) + 0.05 * np.exp(-((cx - w * 0.63 + (cy - h / 2) * 0.2 - 7) / 5) ** 2))[..., None]
    drop(im, img(a).convert('RGBA'), W // 2, H // 2, -4)
    save('card', grain(vignette(arr(im.convert('RGB')), 0.55), 0.012), 86)

if __name__ == '__main__':
    for n in sys.argv[1:] or PICS: PICS[n]()
