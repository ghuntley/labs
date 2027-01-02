# python3 fetch_sets.py : downloads the CC0 Poly Haven scans that sets.py furnishes its rooms with,
# and paints the displays shown on their screens.
import json, os, math, random
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFilter
from fetch import get, CACHE

TEX = ['metal_plate', 'metal_plate_02', 'blue_metal_plate', 'rusty_metal_02', 'green_metal_rust', 'corrugated_iron_02', 'worn_corrugated_iron',
       'concrete_wall_008', 'concrete_floor_worn_001', 'smooth_concrete_floor', 'hangar_concrete_floor', 'rock_face_03', 'cliff_side', 'dirty_carpet',
       'dark_paneled_wood', 'dark_wood', 'walnut_veneer', 'oak_veneer_01', 'wood_plank_wall', 'old_wood_floor', 'wooden_panels', 'beige_wall_001',
       'marble_01', 'marble_tiles', 'granite_tile', 'brown_leather', 'leather_red_02', 'fabric_leather_02', 'velour_velvet', 'rough_linen', 'rustic_stone_wall',
       'large_grey_tiles', 'anti_skid_tiles', 'rubber_tiles', 'ceiling_interior', 'red_brick_03',
       'snow_02', 'forest_leaves_04', 'aerial_grass_rock', 'aerial_rocks_02', 'bark_willow', 'pine_bark', 'rocky_terrain_02', 'leafy_grass', 'muddy_tracks', 'forest_floor', 'aerial_ground_rock', 'rough_wood']
MOD = ['Barrel_01', 'barrel_03', 'wine_barrel_01', 'wooden_crate_01', 'wooden_crate_02', 'old_military_crate', 'plastic_crate_01', 'cardboard_box_01', 'industrial_pastic_container',
       'metal_office_desk', 'classic_laptop', 'desk_lamp_arm_01', 'office_notepads', 'modern_arm_chair_01', 'mid_century_lounge_chair', 'dining_chair_02', 'bar_chair_round_01',
       'metal_stool_01', 'sofa_02', 'ArmChair_01', 'WoodenTable_01', 'round_wooden_table_01', 'dining_table', 'wooden_bookshelf_worn', 'book_encyclopedia_set_01', 
       'potted_plant_01', 'potted_plant_02', 'pachira_aquatica_01', 'calathea_orbifolia_01', 'anthurium_botany_01', 'crystalline_iceplant',
       'hanging_industrial_lamp', 'caged_hanging_light', 'mounted_fluorescent_lights', 'modern_ceiling_lamp_01', 'Chandelier_02', 'industrial_wall_sconce',
       'steel_frame_shelves_01', 'metal_tool_chest', 'tool_cart', 'portable_generator', 'propane_tank', 'power_box_01', 'utility_box_02', 'hand_truck',
       'chemistry_set', 'industrial_microscope', 'medical_box', 'vintage_radio_transceiver', 'vintage_spacecraft_instrument', 'Television_01', 'circuit_board',
       'wine_bottles_01', 'brass_goblets', 'brass_vase_01', 'ceramic_vase_01', 'jug_01', 'tea_set_01', 'wooden_bowl_01', 'pot_enamel_01', 'Lantern_01',
       'fancy_picture_frame_01', 'hanging_picture_frame_01', 'marble_bust_01', 'horse_statue_01', 'Rockingchair_01', 'mantel_clock_01', 'wooden_bucket_01', 
       'old_bed_frame', 'wheelchair_01', 'security_camera_01', 'korean_fire_extinguisher_01', 'rock_face_01', 'boulder_01', 'wall_clock', 'drawer_cabinet', 'modern_coffee_table_01']


def files(a, d):
    os.makedirs(d, exist_ok=True); return json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{d}/files.json')))


def tex(a):
    d = f'{CACHE}/tex/{a}'; f = files(a, d)
    diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'col1', 'Color') if k in f), None) or next(k for k in f if 'diff' in k.lower() or 'col' in k.lower())
    for k, src in (('Diffuse', diff), ('Rough', 'Rough'), ('nor_gl', 'nor_gl')):
        if src in f: get(f[src]['1k']['jpg']['url'], f'{d}/{k}.jpg')


def mod(a):
    d = f'{CACHE}/mod/{a}'; g = files(a, d)['gltf']['1k']['gltf']
    for rel, inc in g.get('include', {}).items():
        os.makedirs(os.path.dirname(f'{d}/{rel}'), exist_ok=True); get(inc['url'], f'{d}/{rel}')
    get(g['url'], f'{d}/{a}.gltf')


def screens():
    """Abstract instrument displays: orbits, plots, tables and a world map."""
    d = f'{CACHE}/scr'; os.makedirs(d, exist_ok=True)
    earth = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/earth/data/night.webp')).convert('L')
    mask = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/earth/data/mask.webp')).convert('RGB').split()[0]
    for i, hue in enumerate([(60, 170, 255), (255, 160, 60), (80, 230, 170), (255, 80, 70), (60, 170, 255), (200, 120, 255)]):
        R = random.Random(i); W, H = 768, 432; im = Image.new('RGB', (W, H), (4, 8, 14)); g = ImageDraw.Draw(im)
        dim = tuple(c // 4 for c in hue); mid = tuple(c // 2 for c in hue)
        for x in range(0, W, 48): g.line((x, 0, x, H), fill=(10, 18, 28))
        for y in range(0, H, 48): g.line((0, y, W, y), fill=(10, 18, 28))
        g.rectangle((6, 6, W - 6, H - 6), outline=mid, width=2); g.rectangle((6, 6, W - 6, 30), fill=dim)
        for k in range(6): g.rectangle((16 + k * 70, 14, 16 + k * 70 + R.randint(20, 55), 22), fill=hue)
        kind = i % 3
        if kind == 0:
            cx, cy = 250, 230; g.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill=(255, 220, 150))
            for r in (50, 80, 120, 165):
                g.ellipse((cx - r * 1.2, cy - r, cx + r * 1.2, cy + r), outline=mid, width=2); a = R.random() * 6.28
                px, py = cx + math.cos(a) * r * 1.2, cy + math.sin(a) * r; g.ellipse((px - 7, py - 7, px + 7, py + 7), fill=hue); g.line((cx, cy, px, py), fill=dim)
            for _ in range(120):
                a = R.random() * 6.28; r = R.gauss(142, 6); g.point((cx + math.cos(a) * r * 1.2, cy + math.sin(a) * r), fill=hue)
        elif kind == 1:
            m = mask.resize((460, 230)); e = earth.resize((460, 230))
            land = m.point(lambda v: 0 if v > 128 else 255); im.paste(Image.new('RGB', m.size, dim), (20, 90), land)
            im.paste(Image.new('RGB', m.size, hue), (20, 90), e.point(lambda v: min(255, v * 3)))
            g.rectangle((20, 90, 480, 320), outline=mid, width=2)
            for _ in range(5):
                x, y = R.randint(60, 440), R.randint(120, 290); g.ellipse((x - 12, y - 12, x + 12, y + 12), outline=(255, 90, 60), width=3)
            g.line([(20 + t * 4.6, 205 + 80 * math.sin(t / 12)) for t in range(101)], fill=hue, width=2)
        else:
            for p in range(3):
                y0 = 50 + p * 125; g.rectangle((20, y0, 480, y0 + 110), outline=dim, width=2); v = 0.5; pts = []
                for t in range(90): v = min(1, max(0, v + R.gauss(0, 0.08))); pts.append((25 + t * 5, y0 + 100 - v * 90))
                g.line(pts, fill=hue, width=3)
        for k in range(14):
            y = 50 + k * 26; g.rectangle((500, y, 500 + R.randint(40, 110), y + 10), fill=mid); g.rectangle((630, y, 630 + R.randint(20, 110), y + 10), fill=hue if R.random() < .7 else (255, 255, 255))
        glow = im.filter(ImageFilter.GaussianBlur(6)); Image.blend(im, glow, 0.25).save(f'{d}/s{i}.png')
    # a wide wall display of the inner system laced with beams
    W, H = 2048, 768; im = Image.new('RGB', (W, H), (3, 6, 12)); g = ImageDraw.Draw(im); R = random.Random(9); cx, cy = W // 2, H // 2
    for x in range(0, W, 64): g.line((x, 0, x, H), fill=(8, 16, 26))
    for y in range(0, H, 64): g.line((0, y, W, y), fill=(8, 16, 26))
    pts = []
    for r, c in ((90, (200, 180, 160)), (150, (255, 200, 120)), (210, (80, 160, 255)), (300, (255, 110, 70))):
        g.ellipse((cx - r * 2, cy - r, cx + r * 2, cy + r), outline=(30, 70, 110), width=2); a = R.random() * 6.28; p = (cx + math.cos(a) * r * 2, cy + math.sin(a) * r); pts.append(p)
        g.ellipse((p[0] - 10, p[1] - 10, p[0] + 10, p[1] + 10), fill=c)
    for _ in range(900):
        a = R.random() * 6.28; r = R.gauss(360, 18); g.point((cx + math.cos(a) * r * 2, cy + math.sin(a) * r), fill=(120, 140, 160))
    for _ in range(14):
        a = R.random() * 6.28; r = R.uniform(130, 330); p = (cx + math.cos(a) * r * 2, cy + math.sin(a) * r)
        g.line((pts[1], p), fill=(255, 170, 60), width=2); g.ellipse((p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5), fill=(255, 220, 150))
    g.ellipse((cx - 22, cy - 22, cx + 22, cy + 22), fill=(255, 230, 170))
    for s in (40, W - 300):
        for k in range(24): g.rectangle((s, 60 + k * 28, s + R.randint(60, 250), 72 + k * 28), fill=(40, 120, 190) if k % 5 else (255, 160, 60))
    Image.blend(im, im.filter(ImageFilter.GaussianBlur(10)), 0.3).save(f'{d}/wall.png')
    # view out of a window
    e = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/earth/data/color.webp')).convert('RGB').resize((2048, 1024)); e.save(f'{d}/earth.jpg', quality=90)
    Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/live-free-or-die/assets/giant.webp')).convert('RGB').save(f'{d}/giant.jpg', quality=90)


if __name__ == '__main__':
    def safe(fn):
        def w(n):
            try: fn(n)
            except Exception as e: print('FAIL', n, e)
        return w
    with ThreadPoolExecutor(10) as ex: list(ex.map(safe(tex), TEX)); list(ex.map(safe(mod), MOD))
    screens(); print('fetched')
