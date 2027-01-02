# python3 plates.py <render dir> <assets dir> : pack the path-traced sets and their depth passes.
import sys, os
import numpy as np
from PIL import Image, ImageFilter

NAMES = ['vault', 'hall', 'tower', 'office', 'study', 'court', 'council', 'palace', 'terminus', 'snow', 'bridge', 'foundry', 'reactor', 'ruins']
src, out = sys.argv[1:3]
for n in NAMES:
    p = f'{src}/{n}.png'
    if not os.path.exists(p): continue
    im = Image.open(p).convert('RGB')
    im.save(f'{out}/p_{n}.webp', quality=88, method=6)
    dp = f'{src}/{n}_d.png'
    if os.path.exists(dp):
        d = np.asarray(Image.open(dp).convert('L')).astype(np.float32) / 255
        lo, hi = np.percentile(d, 1), np.percentile(d, 99.5)
        d = np.clip((d - lo) / max(hi - lo, .05), 0, 1) ** 1.3
        di = Image.fromarray((d * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(2.5))
    else:
        di = Image.fromarray(np.tile(np.linspace(0, 255, 216, dtype=np.uint8)[:, None], (1, 384)))
    di.convert('RGB').save(f'{out}/p_{n}_d.webp', quality=80, method=6)
    print(n, im.size, os.path.getsize(f'{out}/p_{n}.webp') // 1024, 'KB')
