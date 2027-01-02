# Converts CC0 Poly Haven scans into the game's material set.
#   <name>.webp    albedo (ambient occlusion folded in lightly)
#   <name>_n.webp  R,G = tangent normal x,y   B = roughness
#   <name>_h.webp  height for parallax occlusion mapping (1 = top of the relief);
#                  bare metal scans carry R = height, G = metalness
# python textures.py [names...]      HEIGHT_ONLY=1 rebuilds only the height maps
import sys, io, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy import ndimage
from PIL import Image
from common import get, ph_files, out

# name: (source, size, saturation, gain, rough scale, rough bias)
M = {
    'snow': ('snow_02', 1024, 0.6, 1.0, 1.0, 0.0),
    'slush': ('snow_field_aerial', 1024, 0.7, 0.9, 0.8, 0.0),
    'mud': ('brown_mud_02', 1024, 0.8, 1.0, 0.75, 0.0),
    'regolith': ('moon_meteor_01', 1024, 0.3, 1.0, 1.0, 0.0),
    'basalt': ('dark_rock', 1024, 0.5, 1.25, 0.9, 0.0),
    'rock': ('rock_face_04', 1024, 0.6, 1.0, 1.0, 0.0),
    'cliff': ('cliff_side', 1024, 0.8, 1.0, 1.0, 0.0),
    'scree': ('rocks_ground_02', 1024, 0.6, 1.0, 1.0, 0.0),
    'gravel': ('pebbles', 1024, 0.4, 0.8, 1.0, 0.0),
    'burnt': ('burned_ground_01', 512, 0.6, 0.9, 0.5, 0.55),
    'meadow': ('aerial_grass_rock', 1024, 0.9, 1.0, 1.0, 0.0),
    'grass': ('leafy_grass', 1024, 0.9, 1.0, 0.5, 0.5),
    'forest': ('forest_ground_04', 1024, 0.9, 1.0, 1.0, 0.0),
    'leaves': ('leaves_forest_ground', 512, 1.0, 1.0, 0.5, 0.5),
    'soil': ('farm_soil', 1024, 0.9, 1.1, 1.0, 0.0),
    'dirt': ('raked_dirt', 512, 0.9, 1.0, 1.0, 0.0),
    'sand': ('coast_sand_01', 1024, 0.8, 1.15, 1.0, 0.0),
    'dune': ('aerial_beach_01', 512, 1.3, 1.0, 0.5, 0.55),
    'plate': ('metal_plate_02', 512, 0.5, 1.0, 0.9, 0.0),
    'tread': ('metal_plate', 512, 0.4, 1.0, 1.0, 0.0),
    'paint': ('blue_metal_plate', 512, 0.0, 1.6, 1.0, 0.0),
    'rubber': ('rubber_tiles', 512, 0.5, 1.4, 1.0, 0.0),
    'concrete': ('concrete_floor_02', 512, 0.6, 1.0, 1.0, 0.0),
    'slab': ('concrete_slab_wall', 512, 0.6, 1.0, 1.0, 0.0),
    'wall': ('concrete_wall_006', 512, 0.6, 1.1, 1.0, 0.0),
    'asphalt': ('asphalt_02', 512, 0.6, 1.1, 1.0, 0.0),
    'brick': ('factory_brick', 512, 0.8, 1.0, 1.0, 0.0),
    'paving': ('concrete_pavement', 512, 0.7, 1.0, 1.0, 0.0),
    'cobble': ('cobblestone_04', 512, 0.7, 1.0, 1.0, 0.0),
    'floor': ('wood_floor', 512, 0.9, 1.0, 1.0, 0.0),
    'planks': ('weathered_planks', 512, 0.9, 1.1, 1.0, 0.0),
    'plaster': ('painted_plaster_wall', 512, 0.7, 1.0, 1.0, 0.0),
    'tiles': ('large_grey_tiles', 512, 0.6, 1.1, 1.0, 0.0),
    'terrazzo': ('terrazzo_tiles', 512, 0.7, 1.1, 1.0, 0.0),
    'marble': ('marble_01', 512, 0.8, 1.0, 1.0, 0.0),
    'iron': ('corrugated_iron', 512, 0.6, 1.0, 1.0, 0.0),
    'bark': ('bark_willow', 512, 0.9, 1.1, 1.0, 0.0),
    'hessian': ('hessian_230', 512, 0.9, 1.0, 1.0, 0.0),
    'facade': ('concrete_tile_facade', 512, 0.6, 1.2, 1.0, 0.0),
    'stone': ('stacked_stone_wall', 512, 0.7, 1.0, 1.0, 0.0),
    'ashlar': ('seaworn_sandstone_brick', 512, 0.5, 1.0, 1.0, 0.0),
    'moss': ('mossy_rock', 512, 0.9, 1.0, 1.0, 0.0),
    'carpet': ('dirty_carpet', 512, 0.6, 1.6, 1.0, 0.0),
}


# How much broad undulation to take out of each height map (0 keeps it all),
# so the relief goes to stones, joints and grain. None: the surface is flat.
FLAT = {'terrazzo', 'marble', 'tiles', 'plaster', 'carpet', 'hessian', 'wall'}  # smooth, or too fine to march
LEVEL = {'brick': 0.9, 'ashlar': 0.9, 'stone': 0.7, 'tread': 0.9, 'concrete': 0.8, 'floor': 0.8, 'planks': 0.6,
         'iron': 0.0, 'rubber': 0.3, 'slab': 0.3, 'paint': 0.0, 'plate': 0.5, 'facade': 0.5, 'paving': 0.7, 'cobble': 0.8,
         'forest': 0.8, 'regolith': 0.7, 'scree': 0.7, 'gravel': 0.8, 'dirt': 0.7}
METAL = {'plate', 'tread', 'iron'}
MID = {'paint': 0.8, 'ashlar': 0.8, 'iron': 0.5, 'tread': 0.55, 'bark': 0.6, 'cobble': 0.6}


def relief(name, src):
    if name in FLAT:
        return
    h = load(src, 'Displacement', 512)[..., 0].astype(np.float64)
    k = LEVEL.get(name, 0.5)
    h = h - k * ndimage.gaussian_filter(h, 512 / 10, mode='wrap')
    h = ndimage.gaussian_filter(h, 1.0, mode='wrap')  # soften stair steps before marching
    lo, hi = np.percentile(h, [1.5, 98.5])
    h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    # Most of a surface lies near the top of its relief; hollows are the exception.
    # Without this a few proud features would sink the whole face.
    med, want = float(np.median(h)), MID.get(name, 0.62)
    if med < want:
        h = h ** (np.log(want) / np.log(max(med, 0.05)))
    size = 384 if M[name][1] > 512 else 256
    if name in ('brick', 'stone', 'ashlar', 'cobble', 'iron', 'bark', 'planks'):
        size = 384
    h = np.asarray(Image.fromarray((h * 255 + 0.5).astype(np.uint8)).resize((size, size), Image.LANCZOS)) / 255.0
    if name in METAL:
        m = load(src, 'arm', size)[..., 2]
        save(np.stack([h, m, np.full_like(h, 0.5)], -1), out(f'mat/{name}_h.webp'), 75, 0.3)
    else:
        save(h, out(f'mat/{name}_h.webp'), 72, 0.2)


def load(src, key, size):
    f = ph_files(src)
    if key not in f:
        return None
    e = f[key]['1k']
    e = e.get('jpg') or e.get('png')
    im = Image.open(get(e['url'], f'ph/{src}/{os.path.basename(e["url"])}')).convert('RGB')
    if im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255


def save(a, path, q, budget=0.11):
    """Lossy webp, lowering quality until the file fits `budget` bytes per pixel."""
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5)
        if b.tell() <= budget * im.width * im.height or q <= 40: break
        q -= 8
    open(path, 'wb').write(b.getvalue())


def one(name):
    src, size, sat, gain, rs, rb = M[name]
    relief(name, src)
    if os.environ.get('HEIGHT_ONLY'):
        return name, os.path.getsize(out(f'mat/{name}_h.webp')) if name not in FLAT else 0
    a = load(src, 'Diffuse', size)
    n = load(src, 'nor_gl', size)
    arm = load(src, 'arm', size)
    if arm is None:
        r = load(src, 'Rough', size)
        ao = load(src, 'AO', size)
        arm = np.ones_like(a)
        if r is not None: arm[..., 1] = r[..., 0]
        if ao is not None: arm[..., 0] = ao[..., 0]
    l = (a * [0.3, 0.59, 0.11]).sum(-1, keepdims=True)
    a = (l + (a - l) * sat) * gain
    a = a * (0.55 + 0.45 * arm[..., :1])
    n = n.copy(); n[..., :2] += 0.5 - n[..., :2].mean((0, 1))  # a tilted scan would tilt the whole ground
    d = np.stack([n[..., 0], n[..., 1], np.clip(arm[..., 1] * rs + rb, 0.04, 1)], -1)
    save(a, out(f'mat/{name}.webp'), 72)
    ds = 384 if size <= 512 else 640
    d = np.asarray(Image.fromarray((d * 255).astype(np.uint8)).resize((ds, ds), Image.LANCZOS)) / 255.0
    save(d, out(f'mat/{name}_n.webp'), 70, 0.14)
    return name, os.path.getsize(out(f'mat/{name}.webp')) + os.path.getsize(out(f'mat/{name}_n.webp'))


if __name__ == '__main__':
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(one, sys.argv[1:] or list(M)))
    print(sum(s for _, s in res) / 1e6, 'MB')
