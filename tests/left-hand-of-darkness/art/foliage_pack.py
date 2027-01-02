# python3 tests/left-hand-of-darkness/art/foliage_pack.py <render dir>
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import GAME
NAMES = ['hemmen', 'thore', 'serem', 'vate', 'grass', 'grain', 'fern', 'twig']
atlas = Image.new('RGBA', (2048, 1024))
for i, n in enumerate(NAMES):
    a = np.asarray(Image.open(f'{sys.argv[1]}/{n}.png').convert('RGBA')).copy()
    m = a[..., 3] > 100
    ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    a[..., :3] = a[..., :3][ind[0], ind[1]]
    a[:3, :, 3] = 0; a[-3:, :, 3] = 0; a[:, :3, 3] = 0; a[:, -3:, 3] = 0
    atlas.paste(Image.fromarray(a), ((i % 4) * 512, (i // 4) * 512))
atlas.save(f'{GAME}/assets/tex/foliage.webp', quality=85, method=6, exact=True)
