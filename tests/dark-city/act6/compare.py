"""Sets stills of the fixed shots in bench.json beside the film frames they answer to.
   node tests/dark-city/act6/look.mjs /tmp/b bench
   python3 tests/dark-city/act6/compare.py /tmp/b out.jpg [before_dir]
REF=dir of film frames NNNNNN.jpg (/tmp/ref)  W=480  COLS=2  LIFT=0.6 (gamma laid on the dark film frames)  ONLY=a,b
Prints brightness and contrast of each still against its frame."""
import os, sys, json, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
src, out = sys.argv[1], sys.argv[2]; before = sys.argv[3] if len(sys.argv) > 3 else None
REF = os.environ.get('REF', '/tmp/ref'); W = int(os.environ.get('W', 480)); COLS = int(os.environ.get('COLS', 1 if before else 2))
lift = float(os.environ.get('LIFT', .6)); only = os.environ.get('ONLY')
lut = [min(255, int(255 * ((i / 255) ** lift))) for i in range(256)] * 3
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', max(11, W // 34))
except OSError: font = ImageFont.load_default()


def find(d, name):
    f = glob.glob(f'{d}/*_{name}.jpg'); return Image.open(f[0]).convert('RGB') if f else None


def stats(im):
    a = np.asarray(im, np.float32); l = a @ np.array([.2126, .7152, .0722], np.float32)
    p10, p50, p90 = np.percentile(l, [10, 50, 90]); return p10, p50, p90, l.mean(), a.reshape(-1, 3).mean(0)


def tag(d, x, y, t):
    w = d.textlength(t, font=font); d.rectangle([x, y, x + w + 10, y + font.size + 6], fill=(0, 0, 0)); d.text((x + 5, y + 2), t, fill=(235, 225, 200), font=font)


rows = []
for name, when, fr in json.load(open(f'{HERE}/bench.json')):
    if only and name not in only.split(','): continue
    im = find(src, name)
    if im is None: continue
    ref = Image.open(f'{REF}/{fr:06d}.jpg').convert('RGB')
    a, b = stats(ref), stats(im)
    print(f'{name:8s} film p10/50/90 {a[0]:3.0f} {a[1]:3.0f} {a[2]:3.0f} rgb {a[4].round().astype(int)}   ours {b[0]:3.0f} {b[1]:3.0f} {b[2]:3.0f} rgb {b[4].round().astype(int)}  contrast {b[2] / max(b[0], 1):.1f} (film {a[2] / max(a[0], 1):.1f})')
    cells = [(ref.point(lut), f'film {fr // 60}:{fr % 60:02d}')]
    if before and (o := find(before, name)): cells.append((o, 'before'))
    cells.append((im, name))
    rows.append(cells)
H = int(W * rows[0][-1][0].height / rows[0][-1][0].width); n = len(rows[0]); gap = 6
S = Image.new('RGB', (COLS * (n * W + gap) - gap, ((len(rows) + COLS - 1) // COLS) * (H + gap) - gap), (20, 20, 20)); d = ImageDraw.Draw(S)
for i, cells in enumerate(rows):
    for j, (im, t) in enumerate(cells):
        x, y = (i % COLS) * (n * W + gap) + j * W, (i // COLS) * (H + gap)
        h = min(H, int(W * im.height / im.width)); S.paste(im.resize((W, h), Image.LANCZOS), (x, y + (H - h) // 2)); tag(d, x, y, t)
S.save(out, quality=86)
