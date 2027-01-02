# python3 cards.py <assets> <work> : helper images used inside the Blender sets.
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from noise import spectral, to8, ss, norm01
A, W = sys.argv[1:3]; os.makedirs(W, exist_ok=True)
g = np.asarray(Image.open(f'{A}/galaxy.webp').convert('RGB')).astype(np.float32) / 255
g = g ** 2.2; g = g / np.maximum(1 - g, .05)
Image.fromarray(to8((1 - np.exp(-g * 1.8)) ** (1 / 2.2))).save(f'{W}/galaxy_card.png')

def screen(name, col, seed, kind):
    r = random.Random(seed); im = Image.new('RGB', (1024, 640), (4, 8, 12)); d = ImageDraw.Draw(im)
    dim = tuple(int(c * .35) for c in col)
    for x in range(0, 1024, 64): d.line([(x, 0), (x, 640)], fill=tuple(int(c * .1) for c in col))
    for y in range(0, 640, 64): d.line([(0, y), (1024, y)], fill=tuple(int(c * .1) for c in col))
    d.rectangle([8, 8, 1015, 631], outline=col, width=3)
    if kind == 0:  # curves
        for k in range(40):
            y = 320.; pts = []
            for x in range(40, 990, 20): y += r.gauss(-1.5, 9) * (x / 300); pts.append((x, y))
            d.line(pts, fill=dim if k else col, width=1 if k else 4)
    elif kind == 1:  # text columns
        for c in range(3):
            for row in range(26):
                x = 40 + c * 320; y = 40 + row * 22
                while x < 300 + c * 320:
                    w = r.randint(10, 60); d.rectangle([x, y, x + w, y + 9], fill=col if r.random() < .15 else dim); x += w + 10
    elif kind == 2:  # orbits
        for k in range(1, 7): d.ellipse([512 - k * 48, 320 - k * 48, 512 + k * 48, 320 + k * 48], outline=dim, width=2); a = r.random() * 6.3; d.ellipse([512 + k * 48 * math.cos(a) - 8, 320 + k * 48 * math.sin(a) - 8, 512 + k * 48 * math.cos(a) + 8, 320 + k * 48 * math.sin(a) + 8], fill=col)
        for k in range(12): h = r.randint(20, 200); d.rectangle([40 + k * 14, 600 - h, 50 + k * 14, 600], fill=col)
    else:  # glyphs
        for row in range(9):
            for c in range(16):
                if r.random() < .8:
                    x, y = 50 + c * 58, 50 + row * 62
                    for _ in range(3): d.line([(x + r.choice([0, 18, 36]), y + r.choice([0, 20, 40])), (x + r.choice([0, 18, 36]), y + r.choice([0, 20, 40]))], fill=col, width=4)
    im.save(f'{W}/{name}.png')
screen('scr_red', (255, 60, 40), 1, 3); screen('scr_curve', (255, 90, 60), 2, 0); screen('scr_text', (120, 200, 255), 3, 1)
screen('scr_orbit', (90, 220, 255), 4, 2); screen('scr_amber', (255, 170, 60), 5, 0); screen('scr_amber2', (255, 170, 60), 6, 1)

# Spaceship-and-Sun emblem
im = Image.new('L', (1024, 1024), 0); d = ImageDraw.Draw(im)
for k in range(24):
    a = k / 24 * 2 * math.pi; L = 480 if k % 2 else 400
    d.polygon([(512 + 230 * math.cos(a - .09), 512 + 230 * math.sin(a - .09)), (512 + L * math.cos(a), 512 + L * math.sin(a)), (512 + 230 * math.cos(a + .09), 512 + 230 * math.sin(a + .09))], fill=255)
d.ellipse([312, 312, 712, 712], fill=255)
sh = Image.new('L', (1024, 1024), 0); e = ImageDraw.Draw(sh); e.ellipse([180, 462, 844, 562], fill=255); e.polygon([(300, 480), (220, 400), (400, 480)], fill=255); e.polygon([(300, 544), (220, 624), (400, 544)], fill=255)
sh = sh.rotate(35, resample=Image.BICUBIC)
m = np.asarray(im).astype(float) / 255; s = np.asarray(sh).astype(float) / 255; halo = np.asarray(sh.filter(ImageFilter.MaxFilter(31))).astype(float) / 255
Image.fromarray(to8(np.clip(m * (1 - halo) + s, 0, 1))).save(f'{W}/emblem.png')
