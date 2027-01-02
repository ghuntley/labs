"""Lays out the pictures of review.mjs: sheet.py dir out.jpg [ids...]"""
import sys, os, glob
from PIL import Image, ImageDraw
d, out, ids = sys.argv[1], sys.argv[2], [i.replace(':', '~') for a in sys.argv[3:] for i in a.split(',')]
ids = ids or sorted(os.path.basename(f)[:-4] for f in glob.glob(f'{d}/*.jpg') if not f.endswith('.old.jpg'))
pair = any(os.path.exists(f'{d}/{i}.old.jpg') for i in ids)
S = int(os.environ.get('S', 400)); C = int(os.environ.get('C', 2 if pair else 4)); W = S * (2 if pair else 1)
im = Image.new('RGB', (C * W, (len(ids) + C - 1) // C * S)); dr = ImageDraw.Draw(im)
for k, i in enumerate(ids):
    x, y = k % C * W, k // C * S
    for j, f in enumerate(([f'{d}/{i}.old.jpg'] if pair else []) + [f'{d}/{i}.jpg']):
        if os.path.exists(f): im.paste(Image.open(f).resize((S, S), Image.LANCZOS), (x + j * S, y))
    dr.text((x + 4, y + 3), i, fill=(255, 255, 160))
im.save(out, quality=88)
