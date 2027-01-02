# PBR material arrays for the real-time flights. Each set is three vertical strips of
# square layers: <set>.webp holds albedo, <set>_r.webp normal x, y and roughness, and
# <set>_h.webp the height that parallax occlusion mapping marches through.
# python3 flight.py <generated dir> <poly haven cache> <out dir>
import sys
import numpy as np, cv2
from PIL import Image

gen, cache, out = sys.argv[1:4]
S = 512

def load(name, k, mode='RGB'):
    return np.asarray(Image.open(f'{cache}/tex/{name}/{k}.jpg').convert(mode).resize((S, S), Image.LANCZOS), np.float32) / 255

def norm(h):
    lo, hi = np.percentile(h, [1, 99]); return np.clip((h - lo) / max(hi - lo, 1e-4), 0, 1)

def scan(name, tile=1, mean=None, sat=0.3, rough=0.8, contrast=1.0):
    c, n, r, h = load(name, 'diff'), load(name, 'nor')[..., :2] * 2 - 1, load(name, 'rough', 'L'), norm(load(name, 'disp', 'L'))
    if tile > 1:
        def rep(a):
            b = cv2.resize(a, (S // tile, S // tile), interpolation=cv2.INTER_AREA)
            return np.tile(b, (tile, tile) + (1,) * (b.ndim - 2))
        c, n, r, h = map(rep, (c, n, r, h))
    rel = c / c.reshape(-1, 3).mean(0); l = rel.mean(-1, keepdims=True)
    c = (1 + ((l + (rel - l) * sat) - 1) * contrast) * np.array(mean or (0.4, 0.4, 0.4))
    r = np.clip(rough + (r - r.mean()) * 1.5, 0.05, 1)
    return dict(c=np.clip(c, 0, 1), n=n, r=r, h=h)

def normals(h, k):
    p = np.pad(h, 1, mode='wrap')
    dx = (p[1:-1, 2:] - p[1:-1, :-2]) * k; dy = (p[2:, 1:-1] - p[:-2, 1:-1]) * k
    v = np.stack([-dx, dy, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return v[..., :2]

def facade(i, wall):
    """The painted facade of gen.py, rebuilt in relief: cornices and piers stand out,
    walls sit behind them and glazing is set deep. 1 is the outer face of the block."""
    col = np.asarray(Image.open(f'{gen}/fac{i}.png').convert('RGB'), np.float32) / 255
    cols = [8, 12, 16][i]; cw, ch = 1024 // cols, 128
    mx, my = [(cw // 5, ch // 4), (3, ch // 3), (cw // 4, ch // 5)][i]
    win = np.zeros((1024, 1024), np.float32); h = np.full((1024, 1024), 0.62, np.float32)
    for k in range(cols):
        x, b = k * cw, (k * cw - 18) % 1024
        if i == 0 and k % 4 == 0: h[:, x:x + 18] = 0.95; h[:, b:b + 18] = 0.95
        if i == 1 and k % 3 == 0: h[:, x:x + 7] = 1.0; h[:, b + 11:b + 18] = 1.0
        if i == 2: h[:, x:x + 12] = 0.9 if k % 2 else 1.0
    # joints between the panels of the wall
    seam = np.zeros((1024, 1024), np.float32)
    for x in range(0, 1024, 64 if i != 1 else 85): seam[:, x:x + 3] = 1
    for y in range(0, 1024, 64): seam[y:y + 3] = 1
    h -= seam * 0.08
    for j in range(8):
        y = j * ch
        if i == 0: h[y:y + 16] = 1.0 if j % 4 == 0 else np.maximum(h[y:y + 16], 0.8)
        if i == 1: h[y:y + 30] = np.maximum(h[y:y + 30], 0.7); h[y + 30:y + 50] = 1.0  # sunshades
        if i == 2 and j % 4 == 0: h[y:y + 18] = 1.0
        for k in range(cols):
            x0, x1, y0, y1 = k * cw + mx, (k + 1) * cw - mx, y + my + 8, (j + 1) * ch - my // 2
            if i == 1 and k % 3 == 0: x0 += 4
            if i == 1 and k % 3 == 2: x1 -= 4
            win[y0:y1, x0:x1] = 1; h[y0:y1, x0:x1] = 0.08
            if i != 1: h[y1:y1 + 7, x0 - 4:x1 + 4] = 0.92
            mid = (x0 + x1) // 2; h[y0:y1, mid - 3:mid + 3] = 0.3
    down = lambda a: cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)
    col, win, h, seam = down(col), down(win), down(h), down(seam)
    grain = wall['c'] / wall['c'].reshape(-1, 3).mean(0)
    raised = np.clip((h - 0.62) * 3, 0, 1)[..., None]
    # weather gathers in the hollows and under every ledge; exposed arrises are rubbed pale
    wrap = lambda f, a: f(np.tile(a, (3, 3)))[S:2 * S, S:2 * S]
    cav = wrap(lambda a: cv2.GaussianBlur(a, (0, 0), 5), h) - h
    drip = wrap(lambda a: cv2.blur(np.roll(a, 8, 0), (3, 17)), h) - h
    c = col * (0.5 + 0.5 * grain) * (1 + 0.25 * raised)
    c *= (1 - np.clip(cav, 0, 0.5) * 0.9 - np.clip(drip, 0, 0.4) * 0.8 + np.clip(-cav, 0, 0.3) * 0.8 - seam * 0.35 * (h < 0.63))[..., None]
    c = c * (1 - win[..., None]) + col * win[..., None]
    h = cv2.GaussianBlur(np.clip(h + (wall['h'] - 0.5) * 0.06 * (1 - win), 0, 1), (0, 0), 0.7)
    n = normals(h, 7.0) + wall['n'] * 0.6 * (1 - win[..., None])
    r = wall['r'] * (1 - win) + 0.12 * win
    return dict(c=np.clip(c, 0, 1), n=np.clip(n, -1, 1), r=r, h=h)

def save(name, layers):
    img = lambda a: Image.fromarray((np.clip(np.concatenate(a, 0), 0, 1) * 255 + 0.5).astype(np.uint8))
    img([l['c'] for l in layers]).save(f'{out}/{name}.webp', quality=78, method=6)
    img([np.concatenate([l['n'] * 0.5 + 0.5, l['r'][..., None]], -1) for l in layers]).save(f'{out}/{name}_r.webp', quality=78, method=6)
    img([l['h'] for l in layers]).save(f'{out}/{name}_h.webp', quality=85, method=6)

save('city', [facade(0, scan('brick_wall_006', 4, rough=0.85)), facade(1, scan('precast_concrete_wall', 4, rough=0.6)), facade(2, scan('sandstone_blocks_08', 4, rough=0.75)),
              scan('precast_concrete_wall', mean=(0.36, 0.35, 0.33), rough=0.85), scan('corrugated_iron', mean=(0.4, 0.39, 0.38), rough=0.45, contrast=3),
              scan('worn_asphalt', mean=(0.3, 0.3, 0.3), rough=0.7)])
save('waste', [scan('rocks_ground_02', mean=(0.45, 0.41, 0.37), sat=0.2, rough=0.9, contrast=0.8), scan('rock_face_03', mean=(0.4, 0.37, 0.34), sat=0.2, rough=0.8, contrast=1.3),
               scan('aerial_rocks_02', mean=(0.43, 0.4, 0.36), sat=0.1, rough=0.9, contrast=0.6), scan('worn_asphalt', mean=(0.25, 0.245, 0.24), rough=0.75),
               scan('weathered_planks', mean=(0.3, 0.26, 0.22), rough=0.85), scan('rusty_metal_02', mean=(0.36, 0.27, 0.21), sat=0.8, rough=0.6, contrast=1.2),
               scan('concrete_wall_008', mean=(0.42, 0.4, 0.37), rough=0.85)])
