"""Contact sheet: sheet.py out.jpg a.jpg b.jpg ..."""
import sys, os
sys.path.append('/tmp/py')
from PIL import Image, ImageDraw
out, fs = sys.argv[1], sys.argv[2:]
ims = [Image.open(f).convert('RGB') for f in fs]
w, h = ims[0].size; cols = 2 if len(ims) <= 6 else 3 if len(ims) <= 18 else 4
if w < h: cols = min(len(ims), 5)
k = min(1, 1800 / (w * cols)); w, h = int(w * k), int(h * k)
S = Image.new('RGB', (w * cols, h * ((len(ims) + cols - 1) // cols)))
d = ImageDraw.Draw(S)
for i, im in enumerate(ims):
    x, y = (i % cols) * w, (i // cols) * h; S.paste(im.resize((w, h)), (x, y))
    d.text((x + 6, y + 4), os.path.basename(fs[i])[:-4], fill=(255, 255, 0), stroke_width=2, stroke_fill=(0, 0, 0))
S.save(out, quality=85)
