"""Foliage atlas: 0 oak, 1 small leaves, 2 pine bough, 3 palm, 4 grass, 5 broad leaves, 6 fern, 7 distant conifer.
Cells 0-6 come from the Blender-rendered atlas of tests/hyperion/art/foliage.py; cell 7 is assembled from boughs."""
import os, random
import numpy as np
from PIL import Image, ImageEnhance, ImageDraw
from scipy import ndimage
here = os.path.dirname(os.path.abspath(__file__))
A = Image.open(f'{here}/../../../games/hyperion/assets/tex/foliage.webp').convert('RGBA')
bough = A.crop((1024, 0, 1536, 512))
cell = Image.new('RGBA', (512, 512)); d = ImageDraw.Draw(cell); R = random.Random(4)
d.polygon([(248, 512), (264, 512), (258, 40), (254, 40)], fill=(60, 45, 35, 255))
for i in range(90):
    t = i / 90; y = 450 - t * 420; w = int((1 - t) ** .9 * 150 + 30)
    for s in (1, -1):
        b = bough.resize((w, int(w * .8)))
        if s < 0: b = b.transpose(Image.FLIP_LEFT_RIGHT)
        b = ImageEnhance.Brightness(b).enhance(.55 + .4 * t + R.random() * .2).rotate(-s * R.uniform(5, 25), expand=True)
        cell.alpha_composite(b, (max(0, min(512 - b.width, 256 + (0 if s > 0 else -b.width) + R.randint(-8, 8))), max(0, int(y - b.height / 2))))
a = np.asarray(cell).copy(); m = a[..., 3] > 100
ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
a[..., :3] = a[..., :3][ind[0], ind[1]]
A.paste(Image.fromarray(a), (1536, 512))
A.save(f'{here}/../../../games/three-body-problem/assets/mat/foliage.webp', quality=82, method=5, exact=True)
