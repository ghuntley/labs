# compare.py out.jpg before_dir after_dir [filter,...]   side-by-side pairs
# compare.py out.jpg dir - [filter,...]                   one contact sheet
# W=640 (cell width) COLS=4 PER=0 (pairs per sheet; writes out-1.jpg, ...)
import sys, os, glob
from PIL import Image, ImageDraw
out, a, b = sys.argv[1:4]; flt = sys.argv[4].split(',') if len(sys.argv) > 4 else None
W = int(os.environ.get('W', 640)); COLS = int(os.environ.get('COLS', 4)); PER = int(os.environ.get('PER', 0))
names = sorted(os.path.basename(f) for f in glob.glob(f'{a if b == "-" else b}/*.jpg'))
names = [n for n in names if (not flt or any(f in n for f in flt)) and (b == '-' or os.path.exists(f'{a}/{n}'))]
def cell(f, label):
    im = Image.open(f).convert('RGB'); h = int(W * 9 / 16)
    k = min(W / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    c = Image.new('RGB', (W, h)); c.paste(im, ((W - im.width) // 2, 0))
    d = ImageDraw.Draw(c); d.rectangle([0, 0, len(label) * 6 + 6, 13], fill=0); d.text((3, 1), label, fill='yellow'); return c
def sheet(ns, o):
    if b == '-': cells = [cell(f'{a}/{n}', n[:-4]) for n in ns]; cols = min(COLS, len(ns))
    else: cells = [c for n in ns for c in (cell(f'{a}/{n}', n[:-4] + ' before'), cell(f'{b}/{n}', 'after'))]; cols = 2 if len(ns) < 5 or W > 500 else 4
    h = cells[0].height; rows = (len(cells) + cols - 1) // cols
    S = Image.new('RGB', (W * cols, h * rows))
    for i, c in enumerate(cells): S.paste(c, (i % cols * W, i // cols * h))
    S.save(o, quality=88); print(o)
if PER:
    for i in range(0, len(names), PER): sheet(names[i:i + PER], out.replace('.jpg', f'-{i // PER + 1}.jpg'))
elif names: sheet(names, out)
