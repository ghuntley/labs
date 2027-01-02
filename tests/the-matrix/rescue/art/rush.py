"""The armoury racks smeared along their length, for the shot in which they rush past (view/armoury.js).
Built from the rendered bays in tex/racks_c.webp. Writes tex/rush_c.webp: R cover, G body, B glints.
    python3 tests/the-matrix/rescue/art/rush.py
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from tex import OUT, save, ss, norm01

A = np.asarray(Image.open(f'{OUT}/racks_c.webp').convert('RGBA')).astype(np.float32) / 255
n = A.shape[0] // 2; w = int(n / 2.4 * 1.8); x0 = (n - w) // 2
cell = lambda k: A[(k // 2) * n:(k // 2 + 1) * n, (k % 2) * n + x0:(k % 2) * n + x0 + w]
R = np.random.default_rng(7)
row = np.concatenate([cell(k) for k in (0, 1, 2, 0, 3, 1)], 1)
row = np.stack([np.asarray(Image.fromarray(row[..., i]).resize((1024, 512), Image.BILINEAR)) for i in range(4)], -1)
H, W = row.shape[:2]
a = row[..., 3]; l = row[..., 1] * a


def streak(f, s): return ndi.gaussian_filter1d(f, s, axis=1, mode='wrap')
def field(sy, sx):
    v = ndi.gaussian_filter(R.standard_normal((H, W)).astype(np.float32), (sy, sx), mode='wrap'); return v / v.std()


# gaps open between clumps of guns, and more light comes through the upper ranks
y = (np.arange(H, dtype=np.float32) / H)[:, None]
gap = ss(0.3, 1.2, field(60, 22) + 0.5 * (0.5 - y))
cover = streak(a * (1 - 0.8 * gap), 12)
body = streak(l, 12) / np.maximum(streak(a, 12), 1e-3)
fine = field(1.2, 40); mid = field(4, 30); band = field(14, 120)
# ghosts of the uprights
post = np.zeros((1, W), np.float32); post[0, ::W // 6] = 1; post = streak(post, 7); post /= post.max()
c = cover * 1.6 + 0.15 + fine * 0.08 + mid * 0.16 + band * 0.08 + post * 0.5
c = ss(0.25, 0.8, c) * ss(0.02, 0.2, streak(a, 60))
b = np.clip(norm01(body, 5, 99.5) * 0.6 + 0.15 + mid * 0.18 + fine * 0.12, 0, 1)
glint = ss(1.4, 2.8, field(1.0, 22) + mid * 0.6) * ss(0.3, 0.7, c)
save('rush_c', np.dstack([c, b, glint]), 85)
