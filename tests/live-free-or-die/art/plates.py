# python3 plates.py <outdir> [names...]
# Cuts wide backdrops for the terrestrial scenes out of CC0 panoramas from Poly Haven.
import sys, os, math, json
import numpy as np
from PIL import Image
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import get, CACHE
Image.MAX_IMAGE_PIXELS = None

SPAN, TALL = 150, 84   # degrees covered by a plate
# name: (panorama, yaw in degrees from the panorama centre, pitch, exposure, tint, saturation)
PLATES = {
    'woods': ('autumn_forest_01', -150, 3, 1.0, (1.05, 1.0, 0.92), 1.1),
    'farm': ('autumn_meadow', -20, 0, 1.0, (1.04, 1.0, 0.95), 1.05),
    'field': ('moonlit_golf', 20, 8, 0.6, (0.75, 0.85, 1.15), 0.7),
    'winter': ('snowy_forest_path_02', 45, 2, 0.95, (0.97, 1.0, 1.05), 0.9),
    'pub': ('cowboy_town_saloon', 120, 0, 1.1, (1.05, 1.0, 0.95), 1.0),
    'dinner': ('warm_restaurant_night', 150, 0, 0.95, (0.97, 1.0, 1.05), 0.85),
    'diner': ('comfy_cafe', -20, 0, 1.0, (1.05, 1.0, 0.94), 1.0),
    'hearing': ('music_hall_01', 0, 2, 0.95, (1.0, 1.0, 1.0), 0.75),
    'con': ('theater_01', 0, 2, 0.95, (1.0, 1.0, 1.0), 0.8),
    'studio': ('tv_studio', -30, 0, 0.95, (1.0, 1.0, 1.0), 0.9),
    'city': ('modern_evening_street', 120, 6, 1.0, (1.0, 1.0, 1.0), 1.0),
    'clinic': ('hospital_room_2', 150, 0, 0.9, (0.97, 1.0, 1.03), 0.9),
    'hangar': ('small_hangar_01', 60, 2, 1.0, (1.0, 1.0, 1.0), 0.95),
    'works': ('aircraft_workshop_01', 120, 2, 1.0, (1.0, 1.0, 1.0), 0.9),
    'port': ('hanger_exterior_cloudy', -20, 8, 1.0, (1.0, 1.0, 1.0), 0.95),
    'mine': ('drachenfels_cellar', -60, 2, 0.8, (1.0, 0.97, 0.95), 0.8),
    'store': ('gear_store', 60, 0, 1.0, (1.0, 1.0, 1.0), 0.9),
}

def pano(src):
    small = f'{CACHE}/pano/{src}_s.jpg'
    if not os.path.exists(small):
        os.makedirs(f'{CACHE}/pano', exist_ok=True)
        info = json.load(open(get(f'https://api.polyhaven.com/files/{src}', f'{CACHE}/pano/{src}.json')))
        im = Image.open(get(info['tonemapped']['url'], f'{CACHE}/pano/{src}.jpg')); im.draft('RGB', (5120, 2560))
        im.convert('RGB').resize((5120, 2560), Image.LANCZOS).save(small, quality=93)
    return np.asarray(Image.open(small)).astype(np.float32) / 255

def cut(P, yaw, pitch, w=2048, h=1152):
    # cylindrical-equirectangular window, matching the PLATE branch of sky.js
    v, u = (np.mgrid[0:h, 0:w] + 0.5); a = np.radians(yaw + (u / w - 0.5) * SPAN); b = np.radians(pitch + (0.5 - v / h) * TALL)
    x = ((a / (2 * np.pi) + 0.5) % 1) * P.shape[1]; y = (0.5 - b / np.pi) * P.shape[0]
    return np.stack([ndimage.map_coordinates(P[..., k], [y, x], order=1, mode='nearest') for k in range(3)], -1)

def one(job):
    name, out = job; src, yaw, pitch, ex, tint, sat = PLATES[name]
    c = cut(pano(src), yaw, pitch) * ex * np.array(tint)
    l = c.mean(-1, keepdims=True); c = np.clip(l + (c - l) * sat, 0, 1)
    p = f'{out}/{name}.webp'; Image.fromarray((c * 255 + .5).astype(np.uint8)).save(p, quality=74, method=6)
    return name, os.path.getsize(p) // 1024

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    with ProcessPoolExecutor(3) as ex:
        for n, k in ex.map(one, [(n, out) for n in (sys.argv[2:] or PLATES)]): print(n, k, 'KB', flush=True)
