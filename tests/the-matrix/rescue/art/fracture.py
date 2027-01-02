"""Damage fields for the lobby's cladding, read by ruin.py.

    python3 tests/the-matrix/rescue/art/fracture.py      (needs numpy, scipy, pillow)

Each clad slab breaks into angular shards along its own fracture pattern. Shards inside the damaged
region fall away, so every opening has straight-edged, stepped outlines that follow the slab joints.
Behind them the concrete core is gouged out and carries the relief of a scanned rock face.
Writes /tmp/art/fracture.npz with, per face: `lost` (signed metres inside the opening), `depth` (metres
behind the face of the cladding) and `shade` (occlusion and the shadow of light from above).
"""
import os, sys, json, subprocess
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tex import ph, g1, norm01, ss, HERE

L = json.load(open('/tmp/art/layout.json'))['LOBBY'] if os.path.exists('/tmp/art/layout.json') else None
if L is None:
    subprocess.run(['node', os.path.join(HERE, 'layout.mjs'), '/tmp/art/layout.json'], check=True); L = json.load(open('/tmp/art/layout.json'))['LOBBY']
PS, TOP, ROWS = L['pillarS'], 3.3, [0.6, 1.95]
STEP = 0.01
LIP = 0.045

SCAN = norm01(g1(ph('rock_face_03', 'Displacement', 512)), 0.5, 99.5).astype(np.float32)
SCAN2 = norm01(g1(ph('rock_boulder_dry', 'Displacement', 512)), 0.5, 99.5).astype(np.float32)


def sample(img, u, v, tile):
    n = img.shape[0]
    return ndi.map_coordinates(img, [(-v / tile * n) % n, (u / tile * n) % n], order=1, mode='grid-wrap')


def fbm(shape, seed, cells=4, oct=4):
    R = np.random.default_rng(seed); out = np.zeros(shape, np.float32); amp = 1; tot = 0
    for o in range(oct):
        k = cells * 2 ** o; g = R.random((int(k * shape[0] / shape[1]) + 2, k + 2)).astype(np.float32)
        out += amp * ndi.zoom(g, (shape[0] / (g.shape[0] - 1), shape[1] / (g.shape[1] - 1)), order=3)[:shape[0], :shape[1]]
        tot += amp; amp *= 0.5
    return norm01(out / tot)


def blur(a, s, wrap):
    return ndi.gaussian_filter(a, s, mode=('nearest', 'wrap' if wrap else 'nearest'))


def shards(U, V, us, vs, seed, size=0.16):
    """Label every texel with the shard it belongs to. Shards never cross a joint."""
    R = np.random.default_rng(seed); lab = np.zeros(U.shape, np.int32); n = 0; cen = []
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            u0, u1, v0, v1 = us[i], us[i + 1], vs[j], vs[j + 1]
            m = (U >= u0) & (U <= u1) & (V >= v0) & (V <= v1)
            k = max(3, int((u1 - u0) * (v1 - v0) / size ** 2))
            # shards cluster around a few impacts, so sizes vary
            hits = np.stack([R.uniform(u0, u1, 3), R.uniform(v0, v1, 3)], 1)
            P = np.concatenate([np.stack([R.uniform(u0, u1, k // 2), R.uniform(v0, v1, k // 2)], 1), hits[R.integers(0, 3, k - k // 2)] + R.normal(0, 0.12, (k - k // 2, 2))])
            P = np.clip(P, [u0, v0], [u1, v1])
            _, idx = cKDTree(P * [1, 0.8]).query(np.stack([U[m], V[m] * 0.8], 1))
            lab[m] = idx + n; n += k; cen.append(P)
    return lab, np.concatenate(cen)


def field(W, H, us, vs, blobs, gouges, seed, wrap=False, deep=0.3, keep=0.12, size=0.16):
    """blobs: [(u, v, ru, rv, weight)] where cladding is lost. gouges: [(u, v, ru, rv, depth)] in the core."""
    nu, nv = int(round(W / STEP)) + (0 if wrap else 1), int(round(H / STEP)) + 1
    V, U = np.mgrid[0:nv, 0:nu].astype(np.float32); U *= W / (nu if wrap else nu - 1); V *= H / (nv - 1)
    du = (lambda a, b: (a - b + W / 2) % W - W / 2) if wrap else (lambda a, b: a - b)
    def gauss(u, v, ru, rv, X=U, Y=V): return np.exp(-((du(X, u) / ru) ** 2 + ((Y - v) / rv) ** 2))
    R = np.random.default_rng(seed); off = R.uniform(0, 5, 2)
    warp = fbm(U.shape, seed, 8 if wrap else 5, 4) - 0.5
    fine = fbm(U.shape, seed + 1, 40 if wrap else 24, 2) - 0.5
    lab, cen = shards(U + fine * 0.012, V + np.roll(fine, 37, 0) * 0.012, us, vs, seed + 2, size)
    score = sum(w * gauss(u, v, ru, rv, cen[:, 0], cen[:, 1]) for u, v, ru, rv, w in blobs) + R.normal(0, 0.13, len(cen))
    gone = (score > 0.5)[lab]
    edge = (V < keep) | (V > H - keep)
    if not wrap: edge |= (U < 0.06) | (U > W - 0.06)
    gone &= ~edge
    gone = ndi.binary_opening(gone, iterations=2)
    # signed distance in metres
    pad = 40 if wrap else 0
    G = np.pad(gone, ((0, 0), (pad, pad)), mode='wrap') if wrap else gone
    d = (ndi.distance_transform_edt(G) - ndi.distance_transform_edt(~G)) * STEP
    d = ndi.gaussian_filter(d, 0.8)
    if wrap: d = d[:, pad:-pad]
    # core
    g = np.zeros_like(U)
    Uw, Vw = U + warp * 0.25, V + np.roll(warp, 91, 1) * 0.25
    for u, v, ru, rv, dep in gouges: g = np.maximum(g, dep * gauss(u, v, ru, rv, Uw, Vw))
    g = np.maximum(g, 0.02)
    s1 = sample(SCAN, U + off[0], V + off[1], 1.7); s2 = sample(SCAN2, U + off[1], V + off[0], 0.9)
    relief = (1 - s1) * 0.8 + (1 - s2) * 0.2
    ramp_in = ss(0.0, 0.12, d)
    depth = LIP + 0.012 + ramp_in * (g * (0.55 + 0.9 * relief) + 0.035 * relief)
    depth = np.minimum(depth, deep)
    D = np.where(d > 0, depth, 0).astype(np.float32)
    # occlusion from how far below its surroundings a point lies, and shadow cast down from above
    cav = np.maximum(D - blur(D, 5, wrap), 0) * 9 + np.maximum(D - blur(D, 18, wrap), 0) * 3.5
    sh = np.zeros_like(D)
    for k in range(1, 30, 2):
        above = np.roll(D, -k, 0)
        sh = np.maximum(sh, (D - above) - k * STEP * 0.55)
    sh = blur(ss(0.0, 0.05, sh), 1.5, wrap)
    gy = np.gradient(blur(D, 2, wrap), axis=0) / STEP   # >0: deeper above, so the surface faces up
    shade = np.clip((1 - np.clip(cav, 0, 0.7)) * (1 - 0.5 * sh) * np.clip(0.95 + 0.3 * gy, 0.65, 1.2) * (1 - 0.25 * ss(0.1, deep, D)), 0.15, 1)
    return d.astype(np.float32), depth.astype(np.float32), shade.astype(np.float32)


def pillar(var, stage):
    """Unwrapped around the shaft: face k spans u in [k*PS, (k+1)*PS]. The leading corner is at u = PS."""
    R = np.random.default_rng(100 + var)
    W = 4 * PS; c = PS; c2 = (0.0, 2 * PS)[var]; c3 = 3 * PS
    big = stage == 2; k = 1.0 if big else 0.62
    y0 = (1.55, 1.85)[var]
    blobs = [(c, y0, 0.5 * k, 0.95 * k, 1.3), (c - 0.35, y0 - 0.45, 0.3 * k, 0.4 * k, 1.0 if big else 0.3), (c + 0.4, y0 + 0.4, 0.3 * k, 0.45 * k, 1.0 if big else 0.3),
             (c2, 1.7 + 0.2 * var, 0.42 * k, 0.7 * k, 1.2), (c3, 1.6, 0.3 * k, 0.5 * k, 1.0 if big else 0.0)]
    gouges = [(c, y0, 0.42 * k, 0.9 * k, 0.3 * k), (c2, 1.7 + 0.2 * var, 0.36 * k, 0.65 * k, 0.26 * k), (c3, 1.6, 0.3, 0.5, 0.18 * k)]
    for i in range(16):
        f = [0, 1, 0, 1, 0, 1, 2, 3][i % 8]; u = f * PS + R.uniform(0.15, PS - 0.15); v = R.uniform(0.8, 2.7); r = R.uniform(0.1, 0.2)
        if not big and i % 3: continue
        blobs.append((u, v, r * (1.5 if big else 1.1), r * (1.8 if big else 1.2), 0.95))
        gouges.append((u, v, r * 1.6, r * 1.8, r * 0.8))
    if big:
        for i in range(5):
            u = c + (i - 2) * 0.22 + R.uniform(-0.05, 0.05); v = y0 + (i - 2) * 0.18 * (1 if var else -1)
            gouges.append((u, v, 0.2, 0.25, 0.2))
    us = [i * PS / 2 for i in range(9)]
    return field(W, TOP, us, [0, *ROWS, TOP], blobs, gouges, 20 + var, wrap=True, deep=0.36)


def panel(stage):
    R = np.random.default_rng(77); big = stage == 2
    blobs, gouges = [], []
    for i in range(12):
        u, v, r = R.uniform(0.3, 2.7), R.uniform(0.4, 2.0), R.uniform(0.12, 0.24)
        if not big and i >= 5: continue
        r *= 1.5 if big else 1.0
        blobs.append((u, v, r, r * 1.2, 1.0)); gouges.append((u, v, r * 1.3, r * 1.5, 0.07))
    if big:
        blobs.append((1.4, 1.2, 0.8, 0.45, 1.1)); gouges.append((1.4, 1.2, 0.8, 0.5, 0.09))
    return field(3.0, 2.4, [0, 1, 2, 3], [0, 1.2, 2.4], blobs, gouges, 41, deep=0.11, keep=0.08, size=0.2)


if __name__ == '__main__':
    out = {}
    for var, tag in ((0, 'a'), (1, 'b')):
        for st in (1, 2): out[f'skin{st}{tag}'] = np.stack(pillar(var, st))
    for st in (1, 2): out[f'panel{st}'] = np.stack(panel(st))
    np.savez_compressed('/tmp/art/fracture.npz', **out)
    if '--show' in sys.argv:
        from PIL import Image
        rows = []
        for k, (d, dep, sh) in out.items():
            im = np.where(d > 0, 0.15 + 0.85 * sh, 0.12)[::-1]
            rows.append(Image.fromarray((im * 255).astype(np.uint8)))
        S = Image.new('L', (sum(r.width for r in rows[:4]), 330 + 240))
        x = 0
        for r in rows[:4]: S.paste(r, (x, 0)); x += r.width
        S.paste(rows[4], (0, 330)); S.paste(rows[5], (300, 330)); S.save('/tmp/o/frac.jpg')
    print('== fracture fields', len(out))
