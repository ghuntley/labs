"""Surface detail for the Blender-made props, which carry no UVs.
Each layer is one kind of stuff, projected onto props in the shader (js/gfx/models.js).
detail_n.webp stacks the layers top to bottom: normal X/Y and roughness variation.
detail_a.webp stacks the matching albedo variation (R, 0.5 means no change) and height (G, 1 = the surface plane)."""
import json, os
import numpy as np, cv2
from PIL import Image
from textures import get, img, save, nrm, fbm, SRC, OUT
from relief import integrate, shape

S = 512
# layer: (poly haven id or None for a generated one, albedo contrast, roughness contrast, normal strength)
LAYERS = [
    ('american_walnut_veneer', .13, .10, 1.0),   # 0 wood
    (None, .05, .12, .5),                   # 1 brushed metal
    ('rock_surface', .13, .10, 1.0),        # 2 stone
    ('hessian_230', .08, .05, 1.0),         # 3 cloth
    ('brown_leather', .10, .12, 1.0),       # 4 leather and hide
    ('concrete_wall_008', .05, .10, .5),    # 5 paint and plastic
    ('rusty_metal_04', .14, .12, 1.0),      # 6 rust
    ('concrete_floor_02', .09, .08, 1.0),  # 7 concrete
]


def fetch(pid, keys):
    files = json.loads(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json'))
    for k in keys:
        if k in files:
            f = files[k]['1k']; f = f.get('jpg') or f.get('png'); p = f'{SRC}/{pid}_{k}' + os.path.splitext(f['url'])[1]
            get(f['url'], p); return img(p, S)


def even(x, k):
    """Remove broad blotches, which would show the tiling, and centre on 0.5."""
    pad = np.pad(x, S // 4, mode='wrap'); low = cv2.GaussianBlur(pad, (0, 0), S / 10)[S // 4:-S // 4, S // 4:-S // 4]
    x = x - low; return .5 + np.clip(x / (x.std() + 1e-6), -3, 3) * k


def brushed():
    rng = np.random.default_rng(5)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f)
    amp = np.exp(-(fx / 3) ** 2) / (1 + (np.abs(fy) / 60) ** 2); amp[np.abs(fy) < 8] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real; z /= z.std()
    smudge = fbm(S, 6, 2.4, 3)
    return z, nrm(z, .15) * .5 + .5, z * .5 + smudge


def main():
    os.makedirs(SRC, exist_ok=True); A, N = [], []
    for pid, ka, kr, kn in LAYERS:
        if pid: a, n, r = fetch(pid, ['Diffuse', 'diff']) @ np.float32([.3, .59, .11]), fetch(pid, ['nor_gl']), fetch(pid, ['Rough', 'rough', 'arm'])[..., 1]
        else: a, n, r = brushed()
        xy = (n[..., :2] - n[..., :2].mean((0, 1))) * kn
        N.append(np.dstack([.5 + xy, even(r, kr)]))
        h = shape(integrate(n), 0.5, 93); A.append(np.dstack([even(a, ka), h, np.full_like(h, .5)]))
    save(np.vstack(N), 'detail_n', 75)
    save(np.vstack(A), 'detail_a', 65)


if __name__ == '__main__': main()
