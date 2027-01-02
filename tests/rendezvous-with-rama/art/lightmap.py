# python3 lightmap.py <workdir> <outdir> : denoise and encode baked room lighting.
# Stored as sqrt(L / RANGE); the shader squares it and multiplies by RANGE.
import sys, os, glob, shutil, json
import numpy as np
from PIL import Image
from scipy import ndimage
RANGE = 4.0
work, out = sys.argv[1], sys.argv[2]
for f in sorted(glob.glob(os.path.join(work, '*.npy'))):
    name = os.path.basename(f)[:-4]; a = np.load(f)[::-1]  # row 0 = top
    mask = (a[..., 3] > 0).astype(np.float32); L = np.minimum(a[..., :3], 20)
    # edge-aware-ish smoothing: blend a small blur, keeping strong edges
    def blur(x, s): return ndimage.gaussian_filter(x * mask[..., None], (s, s, 0)) / np.maximum(ndimage.gaussian_filter(mask, s), 1e-3)[..., None]
    med = np.stack([ndimage.median_filter(L[..., i], 3) for i in range(3)], -1)
    b1, b2 = blur(med, 1.2), blur(med, 3)
    l1, l2 = b1.mean(-1), b2.mean(-1)
    k = np.clip(np.abs(l1 - l2) / (l2 + .02) * 3, 0, 1)[..., None]
    L = b2 * (1 - k) + b1 * k
    # normalise exposure per room so the 90th percentile sits near 1
    lum = L.mean(-1)[mask > 0]; ex = 1.0 / max(np.percentile(lum, 90), 1e-3)
    print(name, 'exposure', round(float(ex), 2), 'cover', round(float(mask.mean()), 2))
    enc = np.sqrt(np.clip(L * ex / RANGE, 0, 1))
    Image.fromarray((enc * 255 + .5).astype(np.uint8)).save(os.path.join(out, f'lm_{name}.webp'), quality=90, method=6)
    shutil.copy(os.path.join(work, name + '.bin'), os.path.join(out, f'room_{name}.bin'))
