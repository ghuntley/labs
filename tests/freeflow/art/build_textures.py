"""Fetches CC0 surface scans from Poly Haven and bakes the tileable noise texture."""
import io, json, os, sys, urllib.request
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/freeflow/engine/kit'
SETS = {'rock': 'rock_face_03', 'dirt': 'dry_ground_rocks', 'grass': 'aerial_grass_rock'}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'freeflow-asset-build'})).read()


for name, asset in ({} if os.environ.get('NOISE_ONLY') else SETS).items():
    files = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
    diff = Image.open(io.BytesIO(get(files['Diffuse']['1k']['jpg']['url']))).convert('RGB')
    nor = Image.open(io.BytesIO(get(files['nor_gl']['1k']['jpg']['url']))).convert('RGB')
    # Normalise brightness: the shader tints these with each arena's palette.
    a = np.asarray(diff, float) / 255
    lin = a ** 2.2; lin *= 0.36 / lin.mean()
    Image.fromarray((np.clip(lin, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{OUT}/{name}.jpg', quality=84)
    nor.resize((1024, 1024)).save(f'{OUT}/{name}_n.jpg', quality=88)

# Tileable noise: R,G = fbm, B = cellular. Stored without alpha so browsers never premultiply it.
N = 256; rng = np.random.default_rng(3)
def fbm(base, oct=5):
    out = np.zeros((N, N)); amp = 1; tot = 0
    for o in range(oct):
        f = base * 2 ** o
        g = rng.random((f, f))
        c = np.arange(N) * f / N
        z = ndimage.map_coordinates(g, np.meshgrid(c, c, indexing='ij'), order=3, mode='grid-wrap')
        out += z * amp; tot += amp; amp *= 0.5
    out /= tot; return (out - out.min()) / (out.max() - out.min())
pts = rng.random((90, 2)) * N
tiled = np.concatenate([pts + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)])
yy, xx = np.mgrid[0:N, 0:N]
d, _ = cKDTree(tiled).query(np.stack([xx.ravel(), yy.ravel()], 1), k=2)
cell = ((d[:, 1] - d[:, 0]) / 20).clip(0, 1).reshape(N, N)
img = np.stack([fbm(4), fbm(16, 3), cell], -1)
Image.fromarray((img * 255).astype(np.uint8), 'RGB').save(f'{OUT}/noise.png', optimize=True)
