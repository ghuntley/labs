"""Scanned CC0 furniture, rocks and odds and ends from Poly Haven, simplified in Blender and
gathered into shared texture atlases so that a whole room draws in a few calls."""
import os, sys, pickle, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
from PIL import Image
import gltf, fetch
from pack import OUT, WORK, save_img

# asset: (atlas, texels, triangles)
SCANS = {
    # the farmhouse
    'sofa_03': ('a', 512, 5000), 'ArmChair_01': ('a', 512, 3500), 'GreenChair_01': ('a', 512, 3000), 'dining_chair_02': ('a', 512, 2500),
    'wooden_table_02': ('a', 512, 400), 'painted_wooden_nightstand': ('a', 256, 500), 'ClassicNightstand_01': ('a', 256, 1500),
    'fancy_picture_frame_01': ('a', 512, 1000), 'fancy_picture_frame_02': ('b', 512, 2500), 'hanging_picture_frame_01': ('a', 256, 1200),
    'vintage_grandfather_clock_01': ('a', 512, 4000), 'mantel_clock_01': ('a', 256, 1500), 'wooden_crate_02': ('a', 512, 2000),
    'vintage_suitcase': ('a', 256, 1500), 'WoodenTable_01': ('a', 512, 1000), 'side_table_tall_01': ('a', 256, 1500),
    'tea_set_01': ('a', 512, 4000), 'jug_01': ('a', 256, 800), 'food_apple_01': ('a', 128, 200), 'wooden_bowl_01': ('a', 128, 500),
    'pot_enamel_01': ('a', 256, 1200), 'vintage_electric_kettle': ('a', 256, 1500), 'ceramic_vase_01': ('a', 128, 600), 'baseball_01': ('a', 128, 200),
    'alarm_clock_01': ('a', 128, 800), 'book_encyclopedia_set_01': ('a', 512, 3000), 'vintage_wooden_drawer_01': ('b', 512, 2500), 'Television_01': ('b', 256, 1200),
    # school, laboratory and the haunted house
    'Rockingchair_01': ('b', 512, 4000), 'SchoolDesk_01': ('b', 512, 1500), 'SchoolChair_01': ('b', 256, 1200), 'metal_office_desk': ('b', 512, 3000),
    'wooden_bookshelf_worn': ('b', 512, 3000), 'wine_barrel_01': ('b', 512, 2000), 'wooden_crate_01': ('b', 256, 1500), 'wooden_bucket_01': ('b', 256, 1200),
    'vintage_microscope': ('b', 256, 3000), 'chemistry_set': ('b', 512, 6000), 'clipboard': ('b', 256, 600), 'wall_clock': ('b', 256, 800),
    'painted_wooden_stool': ('b', 256, 700), 'painted_wooden_chair_02': ('b', 256, 1300), 'brass_pot_01': ('b', 256, 1000),
    'painted_wooden_cabinet': ('b', 512, 2300), 'GothicCabinet_01': ('b', 512, 5000), 'small_wooden_table_01': ('b', 256, 1500), 'ornate_mirror_01': ('b', 256, 1500),
    # outdoors
    'rock_moss_set_01': ('c', 1024, 9000), 'boulder_01': ('c', 1024, 2000), 'namaqualand_boulder_03': ('c', 512, 2000), 
    'namaqualand_boulder_02': ('c', 512, 1600), 'dead_tree_trunk_02': ('c', 512, 2500), 'tree_stump_01': ('c', 512, 1500), 'rock_07': ('c', 256, 500),
}
SIZE = 2048
_layout, _cache = None, {}


def src(asset):
    if asset not in _cache: _cache[asset] = gltf.read(fetch.model(asset))
    return _cache[asset]


def solid(m): return m['a'] and m['mode'] == 'OPAQUE'


def layout():
    """(asset, material) -> (atlas, x, y, size) in texels."""
    global _layout
    if _layout: return _layout
    _layout = {}
    for at in 'abc':
        want = []
        for a, (k, px, _) in SCANS.items():
            if k != at: continue
            P, M = src(a); used = sorted({p['mat'] for p in P if solid(M[p['mat']])})
            for i in used: want.append((px if len(used) == 1 else max(128, px // 2) if 'canvas' not in M[i]['name'] and 'artwork' not in M[i]['name'] else px, a, i))
        grid = np.zeros((SIZE // 128, SIZE // 128), bool)
        for px, a, i in sorted(want, key=lambda w: -w[0]):
            n = px // 128
            spot = next(((x, y) for y in range(0, len(grid) - n + 1, n) for x in range(0, len(grid) - n + 1, n) if not grid[y:y + n, x:x + n].any()), None)
            if not spot: raise RuntimeError(f'atlas {at} is full at {a}')
            grid[spot[1]:spot[1] + n, spot[0]:spot[0] + n] = True; _layout[(a, i)] = (at, spot[0] * 128, spot[1] * 128, px)
    return _layout


def atlases():
    L = layout()
    for at in 'abc':
        A = np.full((SIZE, SIZE, 3), 0.5, np.float32); N = np.tile(np.array([0.5, 0.5, 0.8], np.float32), (SIZE // 2, SIZE // 2, 1))
        rd = lambda p, n: np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255
        for (a, i), (k, x, y, px) in L.items():
            if k != at: continue
            m = src(a)[1][i]; c = rd(m['a'], px); h = px // 2
            arm = rd(m['arm'], h) if m['arm'] else np.tile([1, 0.7, 0.], (h, h, 1))
            if m['arm'] and 'arm' in os.path.basename(m['arm']):
                ao = np.asarray(Image.fromarray(arm[..., 0].astype(np.float32)).resize((px, px), Image.BILINEAR)); c = c * (0.6 + 0.4 * ao[..., None])
            nr = rd(m['n'], h) if m['n'] else np.tile([0.5, 0.5, 1.], (h, h, 1))
            A[y:y + px, x:x + px] = c
            N[y // 2:y // 2 + h, x // 2:x // 2 + h] = np.dstack([nr[..., 0], nr[..., 1], np.clip(arm[..., 1], 0.25, 1)])
        save_img(A, f'tex/scan{at}.webp', 80); save_img(N, f'tex/scan{at}_n.webp', 80)
        print('atlas', at, flush=True)


def mesh(asset):
    """Simplified parts of one asset: [(material, v, n, uv, t, name)]."""
    path = f'{WORK}/scan_{asset}.pkl'
    if os.path.exists(path): return pickle.load(open(path, 'rb'))
    P, M = src(asset); total = sum(len(p['t']) for p in P if solid(M[p['mat']])); k = min(1, SCANS[asset][2] / total); out = []
    # merge parts sharing a material unless the asset is a set of separate things
    groups = {}
    for p in P:
        m = M[p['mat']]
        if not solid(m) and asset != 'chemistry_set': continue
        key = (re.sub(r'_lid$', '', p['name']) if asset in ('rock_moss_set_01', 'tea_set_01') else re.sub(r'_(bottom|top|clasp|handle)$', '', p['name']) if asset == 'vintage_suitcase' else '', p['mat'])
        groups.setdefault(key, []).append(p)
    for (name, i), ps in groups.items():
        off = np.cumsum([0] + [len(p['v']) for p in ps])
        v, n, uv = (np.concatenate([p[f] for p in ps]) for f in ('v', 'n', 'uv')); t = np.concatenate([p['t'] + o for p, o in zip(ps, off)])
        if k < 0.9 and len(t) > 200: v, t, uv, n = bl.simplify(v, t, uv, max(150, int(len(t) * k)))
        out.append((i, v, n, uv, np.asarray(t), name))
    pickle.dump(out, open(path, 'wb')); return out


def scan(m, asset, at=(0, 0, 0), ry=0, s=1, fit=None, part=None, col='#ffffff', rot=None, raw=False, sink=0.0):
    """Place a scanned model. By default it stands centred on `at`. fit=(x, y, z) stretches it to that size (None keeps proportion)."""
    ps = [p for p in mesh(asset) if not part or part in p[5]]; M = src(asset)[1]; L = layout()
    V = np.concatenate([p[1] for p in ps]); lo, hi = V.min(0), V.max(0); ext = hi - lo
    c = np.zeros(3) if raw else np.array([(lo[0] + hi[0]) / 2, lo[1] + ext[1] * sink, (lo[2] + hi[2]) / 2])
    sc = np.broadcast_to(np.asarray(s, float), 3).copy()
    if fit:
        known = [f / e for f, e in zip(fit, ext) if f]; sc = np.array([f / e if f else np.mean(known) for f, e in zip(fit, ext)])
    for i, v, n, uv, t, _ in ps:
        g = (v - c, t, uv)
        if not solid(M[i]): m.raw(g, 'glass', '#8090a0', at, rot or (0, ry, 0), tuple(sc), nrm=n); continue
        k, x, y, px = L[(asset, i)]; pad = 2
        u = np.clip(uv, 0, 1) * (px - 2 * pad) + pad
        u = np.stack([(x + u[:, 0]) / SIZE, 1 - (y + px - u[:, 1]) / SIZE], 1)
        m.raw((g[0], t, u), 'scan' + k, col, at, rot or (0, ry, 0), tuple(sc), uv='keep', nrm=n)
    return ext * sc


if __name__ == '__main__':
    bl.reset(); atlases()
    for a in SCANS: print(a, sum(len(p[4]) for p in mesh(a)), flush=True)
