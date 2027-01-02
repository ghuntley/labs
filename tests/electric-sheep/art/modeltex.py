# python3 modeltex.py <work dir> <out dir> [names...]   (out dir already holds the meshes)
import sys, os, json, glob
import numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import relief

def rd(f, s): return cv2.resize(np.asarray(Image.open(f).convert('RGB'), np.float32) / 255, (s, s), interpolation=cv2.INTER_AREA)
def save(a, f, q=84): Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f, quality=q, method=5)
def lum(a): return a @ np.array([.3, .59, .11], np.float32)

# Per-model grading: (saturation, gain, tint)
GRADE = {'ostrich': (0.5, 0.8, (1, 0.95, 0.9)), 'mercer': (0.45, 0.8, (1, 0.95, 0.88)), 'squirrel': (0.75, 0.9, (1, 1, 1)),
         'toad': (0.7, 0.9, (1, 1, 0.95)), 'goat': (0.6, 1.5, (1, 0.98, 0.96)), 'horse': (0.7, 0.9, (1, 1, 1)), 'sheep': (0.8, 0.85, (1, 0.97, 0.92))}

work, out = sys.argv[1:3]
for n in sys.argv[3:] or [os.path.basename(f)[:-5] for f in glob.glob(f'{work}/*.json')]:
    info = json.load(open(f'{work}/{n}.json')); S = info['size']; H = max(256, S // 2)
    c = rd(f'{work}/{n}_c.png', S)
    r = rd(f'{work}/{n}_r.png', H) if 'r' in info['maps'] else np.dstack([np.zeros((H, H)), np.full((H, H), .7), np.zeros((H, H))]).astype(np.float32)
    if info.get('prop'):
        ao = rd(f'{work}/{n}_ao.png', S)[..., :1]
        c = c * (0.35 + 0.65 * ao)
        orm = r  # emission, rough, metal
        save(orm, f'{out}/{n}_r.webp', 85)
    else:
        sat, gain, tint = GRADE.get(n, (0.9, 1.0, (1, 1, 1)))
        l = lum(c)[..., None]; c = (l + (c - l) * sat) * gain * np.array(tint, np.float32)
        if 'n' in info['maps']: nr = rd(f'{work}/{n}_n.png', H)
        else:  # derive relief from the coat
            h = cv2.GaussianBlur(lum(rd(f'{work}/{n}_c.png', H)), (0, 0), 1.0); h = h - cv2.GaussianBlur(h, (0, 0), 6)
            dx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) * 1.5; dy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) * 1.5
            nr = np.dstack([-dx, dy, np.ones_like(h)]); nr /= np.linalg.norm(nr, axis=-1, keepdims=True); nr = nr * .5 + .5
        rough = np.clip(r[..., 1], 0.55 if n not in ('toad', 'spider') else 0.35, 0.95)
        save(np.dstack([nr[..., 0], nr[..., 1], rough]), f'{out}/{n}_r.webp', 82)
    save(c, f'{out}/{n}.webp')
    print('tex', n)
    # relief for parallax occlusion mapping
    l = lum(rd(f'{work}/{n}_c.png', H)).astype(np.float32)
    if info.get('prop'): hgt = relief.prop(n, f'{out}/{n}.bin', H, rd(f'{work}/{n}_ao.png', H)[..., 0], l)
    else: hgt = relief.animal(n, f'{out}/{n}.bin', H, nr.astype(np.float32), l)
    save(hgt, f'{out}/{n}_h.webp', 82)
