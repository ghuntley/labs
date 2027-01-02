# Converts scanned displacement maps into height fields for parallax occlusion mapping.
# python3 heights.py <cache dir>
# mat/<k>_h.webp: 1 is the top of the relief, 0 the deepest crevice.
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
sys.path.insert(0, os.path.dirname(__file__))
from pack import ROOT
from fetch import TEX

SRC = sys.argv[1]
DEEP = {'brick', 'mbrick', 'cinder', 'stone', 'rstone', 'panels', 'planks', 'siding', 'paving', 'roof', 'corr', 'shutter', 'rock', 'rubble', 'bark', 'gravel', 'desert', 'leaves', 'forest'}
for k in TEX:
    s = 512 if k in DEEP else 256
    f = f'{SRC}/tex/{k}_h.jpg'
    if os.path.exists(f): h = np.asarray(Image.open(f).convert('L').resize((s, s), Image.LANCZOS), np.float32) / 255
    else: h = np.asarray(Image.open(f'{SRC}/tex/{k}_d.jpg').convert('L').resize((s, s), Image.LANCZOS), np.float32) / 255
    # drop broad swells so the whole range goes to local relief
    h = h - 0.7 * gaussian_filter(h, s / 8, mode='wrap')
    h = gaussian_filter(h, 0.8, mode='wrap')
    lo, hi = np.percentile(h, [1, 97])
    h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    Image.fromarray((h * 255 + .5).astype(np.uint8)).convert('RGB').save(f'{ROOT}/mat/{k}_h.webp', quality=70, method=5)
