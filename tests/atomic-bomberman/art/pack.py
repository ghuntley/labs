# Packs baked renders into atlases. python pack.py <render dir> <game dir>
# Expects <render dir>/bomber, <render dir>/props and <render dir>/final.
import sys, os, json, glob
import numpy as np
from PIL import Image

src, game = sys.argv[1:3]
assets = os.path.join(game, 'assets')
os.makedirs(assets, exist_ok=True)
meta = {}


def load(p):
    return Image.open(p).convert('RGBA')


def atlas(frames, cols):
    w, h = frames[0].size
    rows = (len(frames) + cols - 1) // cols
    A = Image.new('RGBA', (w * cols, h * rows), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        A.paste(f, ((i % cols) * w, (i // cols) * h))
    return A


def bleed(im):
    """Fill transparent pixels with nearby colour so filtering has no dark fringe."""
    a = np.asarray(im).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3:] / 255
    acc, wt = rgb * al, al.copy()
    out = rgb.copy()
    for _ in range(4):
        acc2 = sum(np.roll(acc, s, ax) for s in (1, -1) for ax in (0, 1)) + acc
        wt2 = sum(np.roll(wt, s, ax) for s in (1, -1) for ax in (0, 1)) + wt
        acc, wt = acc2, wt2
    fill = acc / np.maximum(wt, 1e-4)
    out = np.where(al > 0.02, rgb, fill)
    return Image.fromarray(np.concatenate([out, a[..., 3:]], -1).clip(0, 255).astype(np.uint8))


# Bomber: colour atlas on top, tint mask below.
if os.path.exists(f'{src}/bomber/bomber.json'):
    names = json.load(open(f'{src}/bomber/bomber.json'))
    crop = (8, 0, 120, 116)
    col, msk = [], []
    for n in names:
        im = load(f'{src}/bomber/b_{n}.png').crop(crop)
        m = np.asarray(Image.open(f'{src}/bomber/b_{n}_mask.png')).astype(np.float32)
        if m.ndim == 3: m = m[..., 0]
        m = m / (65535 if m.max() > 255 else 255)
        al = np.asarray(load(f'{src}/bomber/b_{n}.png'))[..., 3] / 255
        m = np.clip(m / np.maximum(al, 0.05), 0, 1)  # un-premultiply edges
        col.append(bleed(im))
        msk.append(Image.fromarray((m * 255).astype(np.uint8)).crop(crop))
    cols = 10
    A, B = atlas(col, cols), atlas([m.convert('RGBA') for m in msk], cols)
    both = Image.new('RGBA', (A.width, A.height * 2), (0, 0, 0, 255))
    both.paste(A, (0, 0)); both.paste(B, (0, A.height))
    both.save(f'{assets}/bomber.webp', quality=88, method=6, exact=True)
    # feet anchor in frame pixels
    import math
    size, scale, tz, el = 128, 2.3, 0.84, math.radians(28)
    fy = size / 2 + tz * math.cos(el) / scale * size
    meta['bomber'] = {'w': crop[2] - crop[0], 'h': crop[3] - crop[1], 'cols': cols, 'ax': 64 - crop[0], 'ay': round(fy, 1),
                      'unit': round(size / scale, 2), 'rows': A.height // (crop[3] - crop[1]), 'frames': names}

if os.path.exists(f'{src}/props/props.json'):
    names = json.load(open(f'{src}/props/props.json'))
    fr = [bleed(load(f'{src}/props/p_{n}.png').resize((96, 96), Image.LANCZOS)) for n in names]
    atlas(fr, 8).save(f'{assets}/props.webp', quality=88, method=6, exact=True)
    meta['props'] = {'w': 96, 'h': 96, 'cols': 8, 'frames': names}

themes = ['meadow', 'temple', 'foundry', 'mine', 'jungle', 'rink', 'manor', 'reactor']
if os.path.exists(f'{src}/final/common_pillar0.png'):
    fr, names = [], []
    # frame is 2 x 2.25 cells at 96 px; centre at (0.75, 1.6). Crop to x -0.6..1.1, y -1.25..0.65
    U = 96
    box = (int(0.15 * U), int(0.4 * U), int(1.85 * U), int(2.25 * U))
    for t in themes + ['common']:
        for k in ('pillar0', 'pillar1', 'brick0', 'brick1'):
            p = f'{src}/final/{t}_{k}.png'
            if not os.path.exists(p): continue
            im = load(p).crop(box)
            a = np.asarray(im).astype(np.float32)
            # soften and fade the caught shadow toward the frame edge
            h, w = a.shape[:2]
            yy, xx = np.mgrid[0:h, 0:w]
            edge = np.minimum.reduce([xx, yy, w - 1 - xx, h - 1 - yy]) / 10
            shadow = a[..., :3].max(-1) < 12
            a[..., 3] = np.where(shadow, a[..., 3] * 0.75 * np.clip(edge, 0, 1), a[..., 3])
            fr.append(Image.fromarray(a.astype(np.uint8))); names.append(f'{t}_{k}')
        bg = f'{src}/final/{t}_bg.png'
        if os.path.exists(bg):
            B = Image.open(bg).convert('RGBA')
            B.convert('RGB').save(f'{assets}/{t}.webp', quality=80, method=6)
            # Menu thumbnail: the diorama with a few blocks in place.
            import random
            rnd, px = random.Random(3), B.width / 25
            spr = {k: load(f'{src}/final/{t}_{k}.png').resize((int(2 * px), int(2.25 * px)), Image.LANCZOS) for k in ('pillar0', 'brick0', 'brick1')}
            for y in range(11):
                for x in range(15):
                    k = 'pillar0' if x % 2 and y % 2 else ('brick1' if rnd.random() < .3 else 'brick0') if rnd.random() < .55 else None
                    if k: B.alpha_composite(spr[k], (int((x + 5.5 - .75) * px), int((y + 4.5) * .8 * px - 1.6 * px)))
            B.crop((int(3 * px), int(1.6 * px), int(17 * px), int(1.6 * px + 14 * px * .625))).resize((320, 200), Image.LANCZOS).convert('RGB').save(f'{assets}/thumb-{t}.webp', quality=75)
    atlas(fr, 8).save(f'{assets}/tiles.webp', quality=86, method=6)
    meta['tiles'] = {'w': fr[0].width, 'h': fr[0].height, 'cols': 8, 'unit': U, 'ax': 0.75 * U - box[0], 'ay': 1.6 * U - box[1], 'frames': names}

path = os.path.join(game, 'client', 'atlas.js')
old = {}
if os.path.exists(path):
    old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
old.update(meta)
with open(path, 'w') as f:
    f.write('// Generated by tests/atomic-bomberman/art/pack.py\nexport const ATLAS = ' + json.dumps(old, separators=(',', ':')) + ';\n')
