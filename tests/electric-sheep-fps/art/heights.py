# Displacement maps for parallax occlusion mapping.
# python3 heights.py <cache dir>
# mat/<k>_h.webp: height, 1 at the top of the surface.
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from pack import ROOT
from fetch import TEX

SRC = sys.argv[1]
S = 512
# shallow surfaces need less detail
SOFT = {'carpet', 'fabric', 'velvet', 'leather', 'lino', 'marble', 'polish', 'cfloor', 'plaster', 'walnut', 'wood', 'metal', 'rust', 'lam', 'terrazzo', 'paper', 'osb', 'jacquard'}
for k, (_, flags) in TEX.items():
    im = Image.open(f'{SRC}/tex/{k}_h.jpg')
    h = np.asarray(im.convert('F') if im.mode != 'I;16' else im, np.float32)
    h = np.asarray(Image.fromarray(h).resize((S, S), Image.LANCZOS))
    # drop slow drift so that the relief sits evenly under the polygon
    h = h - ndimage.gaussian_filter(h, S / 6, mode='wrap')
    lo, hi = np.percentile(h, [1, 98.5])
    h = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
    h = ndimage.gaussian_filter(h, 2.5 if k in SOFT else 0.8, mode='wrap')
    if k in SOFT: h = 1 - (1 - h) * 0.6  # shallow relief sits near the top
    im = Image.fromarray((h * 255 + .5).astype(np.uint8))
    if k in SOFT: im = im.resize((256, 256), Image.LANCZOS)
    im.save(f'{ROOT}/mat/{k}_h.webp', quality=80, method=5)
print('heights', len(TEX))
