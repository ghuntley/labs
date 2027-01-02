"""Layered graffiti for the dead-end yard: four 2:1 panels in one 2048x1024 sheet.
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_walls.py"""
import os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from graffiti import *
from texlib import save

WORDS = ['SKEW', 'OMEN', 'RASK', 'TEKO', 'JIVE', 'MOZE', 'DUSK', 'PEST', 'NOVA', 'HEX', 'CRUX', 'WISP']
INKS = ['#151515', '#151515', '#cfcfc6', '#7a1a18', '#1c2a50', '#2a4a30', '#151515']
W, H = 1024, 512


def tags(w, R, n, size=(.1, .2), k=.85, edge=False):
    for i in range(n):
        s = H * R.uniform(*size); word = R.choice(WORDS); l = s * .62 * len(word)
        x, y = R.uniform(W * .05, W * .93 - l), R.uniform(H * .12, H * .85 - s)
        if edge: x = W * .05 if i % 2 == 0 else W * .92 - l; y = H * R.choice([.1, .78])
        handstyle(w, word, (x, y, x + l, y + s), R, R.choice(INKS), k=k, drip=R.randint(0, 3), flourish=R.random() < .6)


def panel(seed, word, pal, style, throw=None, buffed=False):
    R = random.Random(seed); w = Wall(W, H, seed)
    if buffed:
        buff(w, R, (W * .08, H * .2, W * .6, H * .8), '#7c786c'); buff(w, R, (W * .5, H * .3, W * .92, H * .75), '#6e6a62')
    tags(w, R, 9, k=.7)
    out = w.done(.5, .7, .9, .9)
    if throw:
        t = piece(seed + 1, throw[0], 480, 280, throw[1], 'bubble', bg=False, worn=.5, sat=.6, k=.8, S=2)
        out.alpha_composite(t, (W - 480, 170 if seed % 2 else 90))
    if word:
        pw = min(900, 150 * len(word) + 80) if not throw else 680
        p = piece(seed + 2, word, pw, 480 if not throw else 400, pal, style, bg=style != 'bubble', worn=.5, sat=.62, k=.86, S=1)
        out.alpha_composite(p, ((W - p.size[0]) // 2 if not throw else 10, (H - p.size[1]) // 2))
    w2 = Wall(W, H, seed + 3); tags(w2, R, 2, (.08, .11), .85, True)
    out.alpha_composite(w2.done(.35, .7, .9, .9))
    return out


SILVER = ('#c4c6c0', '#86888a', '#3a2a4a', '#ffffff', '#000000', '#000000')
P = [
    panel(11, 'ZEPHYR', ('#d8a030', '#b83a28', '#2a4a7a', '#e8e0c8', '#3a6a5a', '#1e3a3a'), 'wild'),
    panel(12, 'KROME', ('#8ab8c8', '#2a5a9a', '#6a2a4a', '#e0d8c0', '#8a5a3a', '#4a2a2a'), 'wild', ('SOK', SILVER)),
    panel(13, 'VASTO', ('#b0c068', '#3a7a50', '#3a2a5a', '#e8d8a0', '#6a4a7a', '#2a2a4a'), 'block'),
    panel(14, 'DOSE', ('#d8d0b8', '#a89a80', '#7a2a24', '#ffffff', '#000000', '#000000'), 'bubble', ('REK', SILVER), buffed=True),
]
sheet = Image.new('RGBA', (W * 2, H * 2), (0, 0, 0, 0))
for i, p in enumerate(P): sheet.paste(p, ((i % 2) * W, (i // 2) * H))
a = arr(sheet).copy(); idx = ndimage.distance_transform_edt(a[..., 3] < .05, return_distances=False, return_indices=True)
a[..., :3] = a[idx[0], idx[1], :3]
save("walls_c", img(a), 60, 1536)
if os.environ.get('PREVIEW'):
    bg = Image.new('RGBA', sheet.size, (125, 95, 80, 255)); bg.alpha_composite(sheet); bg.convert('RGB').resize((1280, 640)).save('/tmp/w/g2.jpg', quality=88)
