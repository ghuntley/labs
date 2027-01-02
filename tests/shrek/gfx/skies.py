"""Repacks CC0 Poly Haven HDRIs for image-based lighting.
    python3 tests/shrek/gfx/skies.py
Each becomes a 256x128 equirect WebP holding log-encoded radiance, normalised to mean
luminance 1 with the sun clamped away (the sun is a separate light) and rolled so that
its brightest azimuth sits at the centre column."""
import sys, os, json
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import hdri, out, GAME

H = {
    'meadow': 'meadow_2', 'clear': 'kloofendal_48d_partly_cloudy_puresky', 'field': 'sunflowers',
    'forest': 'mossy_forest', 'pines': 'stone_pines', 'swamp': 'misty_pines', 'woods': 'nature_reserve_forest',
    'golden': 'belfast_sunset_puresky', 'sunset': 'the_sky_is_on_fire', 'dawn': 'kiara_1_dawn',
    'dusk': 'qwantani_dusk_2_puresky', 'night': 'moonlit_golf', 'overcast': 'kloofendal_overcast_puresky',
    'storm': 'wasteland_clouds_puresky', 'fire': 'fireplace', 'cottage': 'cabin', 'cellar': 'castle_zavelstein_cellar',
    'hall': 'dancing_hall', 'cathedral': 'small_cathedral', 'cave': 'small_cave', 'attic': 'pine_attic',
    'forge': 'smelting_tower_interior', 'studio': 'studio_small_09', 'clouds': 'table_mountain_2_puresky',
}
W, RANGE = 256, 8.0   # stored = log2(1 + x * 4) / RANGE


def one(k):
    a = hdri(H[k]).astype(np.float32)
    a = np.nan_to_num(a, posinf=1e4)
    L = a @ np.array([.2126, .7152, .0722], np.float32)
    y, x = np.unravel_index(np.argmax(cv2.GaussianBlur(L, (0, 0), 4)), L.shape)
    a = np.roll(a, a.shape[1] // 2 - x, 1)
    med = np.median(L) + 1e-6
    L = a @ np.array([.2126, .7152, .0722], np.float32)
    cap = med * 12
    a = a * np.minimum(1, cap / np.maximum(L, 1e-6))[..., None]
    a = cv2.resize(a, (W, W // 2), interpolation=cv2.INTER_AREA)
    w = np.cos((np.arange(W // 2) + .5) / (W // 2) * np.pi - np.pi / 2)[:, None]
    L = a @ np.array([.2126, .7152, .0722], np.float32)
    a = a / ((L * w).sum() / (w.sum() * W))
    e = np.clip(np.log2(1 + a * 4) / RANGE, 0, 1)
    Image.fromarray((e * 255 + .5).astype(np.uint8)).save(out(f'assets/gfx/hdri/{k}.webp'), 'WEBP', quality=90, method=6)
    return k


if __name__ == '__main__':
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(one, H))
    d = os.path.join(GAME, 'assets/gfx/hdri')
    print(sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d)) // 1024, 'KiB')
