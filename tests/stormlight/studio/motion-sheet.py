"""Strips of motion frames. python motion-sheet.py BEFORE AFTER OUT.jpg names [cols] [crop]
Each sequence shows a row of BEFORE above the same row of AFTER. Pass - for BEFORE to show one set."""
import sys, json, os
from PIL import Image, ImageDraw
A, B, out, names = sys.argv[1:5]; C = int(sys.argv[5]) if len(sys.argv) > 5 else 6; crop = float(sys.argv[6]) if len(sys.argv) > 6 else 1
sets = [(d, t) for d, t in ((A, 'before'), (B, 'after' if A != '-' else '')) if d != '-']
w = 1800 // C; h = int(w * 9 / 16 / crop); rows = []
for n in names.split(','):
    for d, t in sets:
        s = json.load(open(f'{d}/motion.json')).get(n)
        if not s: continue
        L = s['labels']; pick = [round(i * (len(L) - 1) / max(1, min(C, len(L)) - 1)) for i in range(min(C, len(L)))]
        rows.append([(f'{d}/{n}_{i:02d}.jpg', f"{t} {n} {L[i]}" + (f" slide {s['slide']}" if 'slide' in s and i == 0 else '')) for i in pick])
I = Image.new('RGB', (w * C, h * len(rows))); D = ImageDraw.Draw(I)
for r, row in enumerate(rows):
    for c, (f, t) in enumerate(row):
        im = Image.open(f); cw = im.width * crop; x0 = (im.width - cw) / 2
        I.paste(im.crop((int(x0), 0, int(x0 + cw), im.height)).resize((w, h), Image.LANCZOS), (c * w, r * h))
        D.text((c * w + 4, r * h + 3), t, fill=(255, 255, 0), stroke_width=2, stroke_fill=0)
q = 88
while True:
    I.save(out, quality=q)
    if os.path.getsize(out) < 950000 or q < 40: break
    q -= 8
