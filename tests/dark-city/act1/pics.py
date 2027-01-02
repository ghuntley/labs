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

if __name__ == '__main__':
    for n in sys.argv[1:] or PICS: PICS[n]()
