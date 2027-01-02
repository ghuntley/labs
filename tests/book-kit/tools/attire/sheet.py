"""Contact sheet from review shots.  python sheet.py out.jpg [--cols 4] [--h 600] [--crop x0,y0,x1,y1] img[=label] ..."""
import sys, os, argparse
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('imgs', nargs='+'); ap.add_argument('--cols', type=int, default=4)
ap.add_argument('--h', type=int, default=600); ap.add_argument('--w', type=int, default=0); ap.add_argument('--nolabel', action='store_true'); ap.add_argument('--title', default='')
a = ap.parse_args()
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', max(12, a.h // 36))
except OSError: font = ImageFont.load_default()
tiles = []
for s in a.imgs:
    f, _, lab = s.partition('=')
    crop = None
    if '#' in f: f, c = f.split('#'); crop = [float(v) for v in c.split(',')]
    im = Image.open(f).convert('RGB')
    if crop: im = im.crop((int(crop[0] * im.width), int(crop[1] * im.height), int(crop[2] * im.width), int(crop[3] * im.height)))
    if a.w:   # cover-fit
        k = max(a.w / im.width, a.h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        x, y = (im.width - a.w) // 2, (im.height - a.h) // 2; im = im.crop((x, y, x + a.w, y + a.h))
    else: im = im.resize((round(im.width * a.h / im.height), a.h), Image.LANCZOS)
    if not a.nolabel:
        d = ImageDraw.Draw(im); t = lab or os.path.splitext(os.path.basename(f))[0]
        bb = d.textbbox((8, 6), t, font=font); d.rectangle((bb[0] - 5, bb[1] - 4, bb[2] + 5, bb[3] + 4), fill=(0, 0, 0)); d.text((8, 6), t, fill=(255, 255, 255), font=font)
    tiles.append(im)
rows = [tiles[i:i + a.cols] for i in range(0, len(tiles), a.cols)]
W = max(sum(t.width for t in r) for r in rows); top = 0
if a.title: top = 40
S = Image.new('RGB', (W, top + a.h * len(rows)), (20, 20, 20))
if a.title:
    try: tf = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
    except OSError: tf = font
    ImageDraw.Draw(S).text((12, 8), a.title, fill=(255, 255, 255), font=tf)
for j, r in enumerate(rows):
    x = 0
    for t in r: S.paste(t, (x, top + j * a.h)); x += t.width
os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
S.save(a.out, quality=88); print(a.out, S.size)
