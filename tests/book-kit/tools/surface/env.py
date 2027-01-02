"""Prepares a photographed sky for the surface test yard (harness/surface.js). Optional: without it the
yard uses a procedural sky.

  python tools/surface/env.py [polyhaven_hdri ...]      -> /tmp/kit/lib/sfenv/<id>.{bin,json}

The sun is cut out of the panorama, since the yard lights with its own directional light.
"""
import json, os, sys
import numpy as np, cv2

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../py'))
from surface import sources

out = os.path.join(sources.HOME, 'lib/sfenv')
os.makedirs(out, exist_ok=True)
for i in sys.argv[1:] or ['qwantani_late_afternoon_puresky']:
    p = sources.save(sources.ph_files(i)['hdri']['2k']['hdr']['url'], f'{sources.HOME}/src/{i}.hdr')
    a = cv2.imread(p, cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
    W, H = 1024, 512
    a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
    lum = a @ [0.2126, 0.7152, 0.0722]
    y, x = np.unravel_index(np.argmax(cv2.GaussianBlur(lum.astype(np.float32), (0, 0), 3)), lum.shape)
    el, az = (0.5 - (y + 0.5) / H) * np.pi, ((x + 0.5) / W - 0.5) * 2 * np.pi
    d = [np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)]
    lat = (0.5 - (np.arange(H) + 0.5) / H) * np.pi
    w = np.cos(lat)[:, None] * (2 * np.pi / W) * (np.pi / H)      # solid angle per texel
    cap = np.percentile(lum, 99.5) * 2.0
    sky = a * np.minimum(1, cap / np.maximum(lum, 1e-6))[..., None]
    sun = ((a - sky) * w[..., None]).sum((0, 1))
    up = (sky * w[..., None] * np.maximum(np.sin(lat), 0)[:, None, None]).sum((0, 1))
    s = 1.0 / max(up.mean(), 1e-3)
    sky, sun = sky * s, sun * s
    if 'puresky' in i:
        g = np.clip(-lat / 0.15, 0, 1)[:, None, None]
        sky = sky * (1 - g) + g * np.array([0.16, 0.14, 0.12])
    sky[::-1].astype(np.float16).tofile(f'{out}/{i}.bin')
    json.dump(dict(w=W, h=H, dir=[float(v) for v in d], sun=[float(v) for v in sun], up=[float(v) for v in up * s]), open(f'{out}/{i}.json', 'w'))
    print(f'{out}/{i}.bin')
