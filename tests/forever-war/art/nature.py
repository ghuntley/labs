# Packs the reduced rock scans from rocks.py in the same layout as baked kits.
import sys, numpy as np, cv2
from PIL import Image
from common import Pack, out
from meshio import weld, pack_mesh, webp

work = sys.argv[1]
d = np.load(f'{work}/rocks_m.npz')
rd = lambda n, s: np.asarray(Image.open(f'{work}/rocks_{n}.png').convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
a, n, r = rd('a', 1536), rd('n', 1024), rd('r', 512)
l = a @ np.array([0.3, 0.59, 0.11], np.float32)
a = l[..., None] + (a - l[..., None]) * 0.55  # tame the orange so one set serves many worlds
webp(a, out('models/rocks.webp'), 80, 0.14); webp(n, out('models/rocks_n.webp'), 75, 0.12)
orm = np.stack([np.ones_like(r[..., 0]), np.clip(r[..., 0], 0.5, 1), np.zeros_like(r[..., 0])], -1)
webp(orm, out('models/rocks_m.webp'), 80)
pk = Pack(); meta = {'objs': {}, 'x': False}
for i, name in enumerate(d['names']):
    cols, ts, off = [], [], 0
    for p in ('', 'L'):
        k = d[p + 'G'] == i; u = d[p + 'U'][k].reshape(-1, 2).copy(); u[:, 1] = 1 - u[:, 1]
        c, t = weld([d[p + 'V'][k].reshape(-1, 3), d[p + 'N'][k].reshape(-1, 3), u], np.arange(k.sum() * 3).reshape(-1, 3))
        cols.append(c); ts.append(t + off); off += len(c[0])
    V, N, U = (np.concatenate([cols[0][j], cols[1][j]]) for j in range(3))
    meta['objs'][str(name)] = pack_mesh(pk, V, N, U, np.concatenate(ts), None, {'g': [[0, 0, ts[0].size]], 'lod': [[0, ts[0].size, ts[1].size]], 'marks': {}})
pk.save(out('models/rocks.bin'), meta)
print('rocks packed')
