"""Packs rendered portraits (closed and open mouth side by side) and room plates into the game.
python pack.py faces OUT_DIR RENDER_DIR...   |   python pack.py plates OUT_DIR RENDER_DIR"""
import sys, glob, os
import numpy as np
from PIL import Image

kind, out, *src = sys.argv[1:]
os.makedirs(out, exist_ok=True)
if kind == 'faces':
    for d in src:
        for f in sorted(glob.glob(f'{d}/*_0.png')):
            n = min(512, Image.open(f).width); sheet = Image.new('RGBA', (n * 2, n))
            for i in (0, 1):
                im = Image.open(f[:-6] + f'_{i}.png').convert('RGBA').resize((n, n), Image.LANCZOS)
                a = np.asarray(im).astype(np.float32)
                a[..., 3] *= np.clip((n - 1 - np.arange(n)) / (n * 0.156), 0, 1)[:, None]  # fade the shoulders out
                sheet.paste(Image.fromarray(a.astype(np.uint8)), (i * n, 0))
            sheet.save(f'{out}/{os.path.basename(f)[:-6]}.webp', quality=82, method=4)
else:
    for f in sorted(glob.glob(f'{src[0]}/*.png')):
        Image.open(f).convert('RGB').save(f'{out}/{os.path.basename(f)[:-4]}.webp', quality=80, method=4)
