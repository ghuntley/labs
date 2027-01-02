# python3 misc.py <outdir> : star sky and noise.
import sys, os
import numpy as np
from PIL import Image
from noise import spectral, to8, norm01
from fetch import stars
out = sys.argv[1]

# sky: NASA Deep Star Maps 2020
s = stars()
s = s / np.percentile(s, 99.9)
img = np.clip(((1 - np.exp(-s * 1.6)) ** (1 / 2.2) - .04) / .96, 0, 1)
Image.fromarray(to8(img)).resize((3072, 1536), Image.LANCZOS).save(f'{out}/sky.webp', quality=70, method=6)

n = 512
nz = np.stack([norm01(spectral(n, 2.6, 1, lo=2)), norm01(spectral(n, 1.8, 2, lo=8)), norm01(spectral(n, 1.2, 3, lo=40))], -1)
Image.fromarray(to8(nz)).save(f'{out}/noise.webp', quality=90, method=6)
for f in ('sky', 'noise'): print(f, os.path.getsize(f'{out}/{f}.webp') // 1024)
