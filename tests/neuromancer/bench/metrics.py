# metrics.py dir...  exposure and contrast of each shot (0-255 luma): mean, p5, p50, p95, crushed %, clipped %, saturation, detail
import sys, glob, os
import numpy as np
from PIL import Image, ImageFilter
for d in sys.argv[1:]:
    rows = []
    for f in sorted(glob.glob(f'{d}/*.jpg')):
        im = Image.open(f).convert('RGB'); im.thumbnail((640, 640))
        a = np.asarray(im).astype(np.float32); l = a @ np.array([.2126, .7152, .0722], np.float32)
        mx, mn = a.max(2), a.min(2); sat = ((mx - mn) / np.maximum(mx, 1)).mean()
        det = np.abs(np.diff(l, axis=1)).mean()
        r = [l.mean(), *np.percentile(l, [5, 50, 95]), (l < 8).mean() * 100, (l > 250).mean() * 100, sat, det]; rows.append(r)
        flag = (' DARK' if r[0] < 28 else '') + (' BRIGHT' if r[0] > 150 else '') + (' FLAT' if r[3] - r[1] < 70 else '') + (' MILKY' if r[1] > 45 else '')
        print(f'{os.path.basename(f)[:-4]:20s} ' + ' '.join(f'{v:6.1f}' for v in r[:6]) + f'  {sat:.2f} {det:5.1f}{flag}')
    if rows: print(f'{"MEAN " + os.path.basename(d):20s} ' + ' '.join(f'{v:6.1f}' for v in np.mean(rows, 0)[:6]) + f'  {np.mean(rows, 0)[6]:.2f} {np.mean(rows, 0)[7]:5.1f}')
