"""Finishes baked maps: fills gutters, denoises occlusion and writes WebP. Also tiles preview sheets."""
import sys, os, glob
import numpy as np, cv2
from PIL import Image, ImageDraw


def fill(a, mask):
    """Smear covered texels outward (push-pull) so that mips never pick up black."""
    if mask.all() or not mask.any(): return a
    two = a.ndim == 2; x = a[..., None] if two else a
    pyr = [(x * mask[..., None], mask.astype(np.float32))]
    while pyr[-1][1].shape[0] > 4:
        c, w = pyr[-1]; h = c.shape[0] // 2
        c2 = c.reshape(h, 2, h, 2, -1).sum((1, 3)); w2 = w.reshape(h, 2, h, 2).sum((1, 3)); pyr.append((c2, w2))
    c, w = pyr[-1]; cur = c / np.maximum(w, 1e-6)[..., None]
    for c, w in pyr[-2::-1]:
        up = cv2.resize(cur, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR).reshape(c.shape)
        v = c / np.maximum(w, 1e-6)[..., None]; k = np.clip(w, 0, 1)[..., None]; cur = v * k + up * (1 - k)
    return cur[..., 0] if two else cur


def save(a, path, size, q):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if im.width != size: im = im.resize((size, size), Image.LANCZOS)
    im.save(path, quality=q, method=6, exact=True); print(f'  {os.path.basename(path)} {os.path.getsize(path) // 1024} KB')


if sys.argv[1] == 'sheet':
    fs = sorted(glob.glob(sys.argv[2] + '/*.png')); cols = min(6, len(fs)); W = 320
    g = Image.new('RGB', (W * cols, W * ((len(fs) + cols - 1) // cols))); d = ImageDraw.Draw(g)
    for i, f in enumerate(fs):
        x, y = i % cols * W, i // cols * W; g.paste(Image.open(f).convert('RGB'), (x, y)); d.text((x + 4, y + 4), os.path.basename(f)[4:-4], fill=(255, 255, 0))
    g.save(sys.argv[3], quality=85); print('preview', sys.argv[3]); sys.exit()

npz, dst, nsize, msize, q, k, cut = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), float(sys.argv[6]), sys.argv[7] == '1'
D = np.load(npz); col, rm, nor, ao = D['col'], D['rm'], D['nor'], D['ao']
mask = (col.sum(2) > 0.002) | (rm[..., 1:].sum(2) > 0.002) | (ao > 0.002)
ao = cv2.bilateralFilter(ao.astype(np.float32), 7, 0.25, 3)
ao = fill(ao, mask); col = fill(col, mask); rm = fill(rm, mask); nor = fill(nor, mask)
col = col * (1 - k + k * ao[..., None])
if cut: col = np.dstack([col, np.where(mask, rm[..., 0], 0)])
save(col, dst + '_c.webp', col.shape[0], q)
save(nor, dst + '_n.webp', nsize, max(60, q - 8))
save(np.dstack([ao, rm[..., 1], rm[..., 2]]), dst + '_m.webp', msize, max(60, q - 10))
