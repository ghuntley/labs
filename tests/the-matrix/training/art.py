"""Pictures hung in the training sets, assembled from public-domain museum scans.

    PYTHONPATH=/tmp/py python3 tests/the-matrix/training/art.py [dojo]

Writes games/the-matrix/assets/training/art_<set>.webp, drawn by `S.art(set)` in view/kit.js.
Works come from the Cleveland Museum of Art Open Access collection (CC0); mountings and boards use
CC0 scans from Poly Haven. Downloads share the cache of scans.py. Layouts are mirrored in the builders.
"""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scans as SC

OUT = os.path.join(SC.GAME, 'assets/training')
USED = {}


def hexf(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def arr(im, w=None, h=None):
    im = im.convert('RGB')
    if w: im = im.resize((w, h), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def work(i, crop=(0, 0, 1, 1), kind='print'):
    """A CC0 work from the Cleveland Museum of Art, cropped to (x0, y0, x1, y1) in 0..1."""
    d = f'{SC.CACHE}/cma/{i}'
    meta = json.load(open(SC.fetch(f'https://openaccess-api.clevelandart.org/api/artworks/{i}', f'{d}/meta.json')))['data']
    if meta.get('share_license_status') != 'CC0': sys.exit(f'{i} is not CC0')
    USED[i] = meta
    im = Image.open(SC.fetch(meta['images'][kind]['url'], f'{d}/{kind}.jpg')).convert('RGB')
    W, H = im.size
    return im.crop((int(crop[0] * W), int(crop[1] * H), int(crop[2] * W), int(crop[3] * H)))


def surface(name, w, h, col, con=1.0, rep=1.0, turn=False):
    """A scanned surface recoloured to `col`, `rep` repeats across the width."""
    USED[name] = None
    s = SC.source(name); im = Image.open(s['Diffuse']).convert('L')
    if turn: im = im.transpose(Image.ROTATE_90)
    n = max(8, int(w / rep)); a = np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255
    a = np.tile(a, (h // n + 1, w // n + 1))[:h, :w]
    return np.clip(hexf(col) * np.maximum(0, 1 + (a / a.mean() - 1) * con)[..., None], 0, 1)


def tone(a, paper='#d6c8aa', ink='#16120f', keep=0.6):
    """Level a photographed sheet so its paper and ink sit at the given colours, keeping some of its own hue."""
    l = a.mean(2, keepdims=True); lo, hi = np.percentile(l, 1), np.percentile(l, 70)
    t = np.clip((l - lo) / max(1e-3, hi - lo), 0, 1.15)
    flat = hexf(ink) + (hexf(paper) - hexf(ink)) * t
    mean = np.median(a.reshape(-1, 3), 0)
    own = np.clip((a - lo) / np.maximum(mean - lo, 1e-3), 0, 1.2) * (hexf(paper) - hexf(ink)) + hexf(ink)
    return np.clip(flat * (1 - keep) + own * keep, 0, 1)


def mask(a):
    l = a.mean(2); lo, hi = np.percentile(l, 2), np.percentile(l, 70)
    return np.clip((hi * .85 - l) / max(1e-3, hi * .85 - lo - .05), 0, 1)


def scroll(w, h, im, silk='#6a5c40', paper='#d6c8aa'):
    """Mount a work on brocade, keeping its proportions."""
    img = surface('quatrefoil_jacquard_fabric', w, h, silk, 0.8, 1.2)
    band = surface('floral_jacquard', w, h, '#8c7444', 1.2, 2.5)
    ar = im.width / im.height
    pw = min(w * .82, h * .84 * ar); ph = pw / ar; pw, ph = int(pw), int(ph)
    x0 = (w - pw) // 2; y0 = int((h - ph) * .62); b = max(4, int(w * .035))
    img[y0 - b:y0, x0:x0 + pw] = band[y0 - b:y0, x0:x0 + pw]; img[y0 + ph:y0 + ph + b, x0:x0 + pw] = band[y0 + ph:y0 + ph + b, x0:x0 + pw]
    img[y0:y0 + ph, x0:x0 + pw] = tone(arr(im, pw, ph), paper)
    # wind strips hanging from the top batten
    sw = int(w * .05)
    for fx in (.33, .67):
        x = int(w * fx - sw / 2); y1 = y0 - b - 2
        img[:y1, x + sw:x + sw + 3] *= .75; img[:y1, x:x + sw] = band[:y1, x:x + sw] * 1.05
    # soft shading where the sheet leaves the battens
    y = np.linspace(0, 1, h)[:, None, None]
    return img * (0.85 + 0.15 * np.minimum(1, np.minimum(y, 1 - y) * 30))


def save(img, name, q=84):
    f = f'{OUT}/art_{name}.webp'
    Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)).save(f, quality=q, method=6)
    print(name, os.path.getsize(f) // 1024, 'KiB')


def dojo():
    # 1536 x 1536: four scrolls 384 x 1152 across the top, a framed work and eight name boards below.
    K = 384; A = np.zeros((4 * K, 4 * K, 3), np.float32)
    L = [(668914, (.06, .035, .94, .965), '#6a5a3c'), (668916, (.06, .035, .94, .965), '#6a5a3c'),
         (162869, (.02, .01, .97, .99), '#4a5048'), (149417, (.02, .02, .98, .98), '#5c4a3a')]
    ids = [i for i, _, _ in L] + [162868, 160290]
    with ThreadPoolExecutor(6) as e: list(e.map(work, ids))
    for n, (i, c, silk) in enumerate(L): A[:3 * K, n * K:(n + 1) * K] = scroll(K, 3 * K, work(i, c), silk)
    A[3 * K:, :2 * K] = tone(arr(work(162868, (.012, .115, .99, .925)), 2 * K, K), '#c8b494')
    src = work(160290, (.06, .01, .95, .95)); bw = K // 4; r = np.random.default_rng(6)
    W, H = src.size; cw = W / 4; ch = cw * 3.4
    # find the four columns of writing
    prof = ndimage.gaussian_filter1d(mask(arr(src, 400, 1200)).mean(0), 12)
    cols = [int((c + np.argmax(prof[int(c * 100 + 15):int(c * 100 + 85)]) / 100 + .15) * cw) for c in range(4)]
    boards = surface('fine_grained_wood', bw * 8, K, '#b89a70', 0.35, 1.5, True)
    for n in range(8):
        col, row = cols[n % 4], n // 4
        part = src.crop((int(col - cw * .45), int(row * ch + ch * .3), int(col + cw * .45), int((row + 1) * ch + ch * .3)))
        wood = boards[:, n * bw:(n + 1) * bw] * r.uniform(.82, 1.05)
        m = np.zeros((K, bw), np.float32); mw, mh = int(bw * .8), int(K * .72)
        m[int(K * .18):int(K * .18) + mh, (bw - mw) // 2:(bw - mw) // 2 + mw] = mask(arr(part, mw, mh))
        m = ndimage.gaussian_filter(m, .5)[..., None] * .92
        A[3 * K:, 2 * K + n * bw:2 * K + (n + 1) * bw] = wood * (1 - m) + hexf('#1a1410') * m
    save(A, 'dojo')


def credits():
    cred = os.path.join(OUT, 'CREDITS.md'); text = open(cred).read(); a, b = '<!-- art -->', '<!-- /art -->'
    rows = ''
    for i, m in USED.items():
        if m: rows += f"- [{m['title']}]({m['url']}) by {', '.join(c['description'] for c in m.get('creators') or []) or 'unknown artist'}, The Cleveland Museum of Art, CC0\n"
        else: s = SC.api('info', i); rows += f"- [{s['name']}](https://polyhaven.com/a/{i}) by {', '.join(s['authors'])}, Poly Haven, CC0\n"
    block = f"{a}\n## Pictures\n\n`art_*` pictures are assembled from these CC0 works and scans by `tests/the-matrix/training/art.py`.\n\n{rows}{b}"
    text = text[:text.index(a)] + block + text[text.index(b) + len(b):] if a in text else text.rstrip() + '\n\n' + block + '\n'
    open(cred, 'w').write(text)


if __name__ == '__main__':
    for n in sys.argv[1:] or ['dojo']: globals()[n]()
    credits()
