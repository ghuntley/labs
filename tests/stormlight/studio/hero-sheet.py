"""Before/after sheet of close-ups: python hero-sheet.py BEFORE AFTER OUT.jpg name,name,... [cols] [size]"""
import sys, os
from PIL import Image, ImageDraw
a, b, out, names = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4].split(',')
cols = int(sys.argv[5]) if len(sys.argv) > 5 else 3; s = int(sys.argv[6]) if len(sys.argv) > 6 else 300
rows = (len(names) + cols - 1) // cols
I = Image.new('RGB', (cols * (2 * s + 8), rows * (s + 8)), (20, 20, 20)); D = ImageDraw.Draw(I)
for i, n in enumerate(names):
    x, y = (i % cols) * (2 * s + 8), (i // cols) * (s + 8)
    for j, d in enumerate((a, b)):
        I.paste(Image.open(f'{d}/{n}.jpg').convert('RGB').resize((s, s), Image.LANCZOS), (x + j * s, y))
        D.text((x + j * s + 6, y + 6), f"{n} {'after' if j else 'before'}", fill=(255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
q = 88
while True:
    I.save(out, quality=q)
    if os.path.getsize(out) < 950000 or q < 40: break
    q -= 6
