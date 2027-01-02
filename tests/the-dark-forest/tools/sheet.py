"""Contact sheets and before/after comparisons of captured shots.
  python3 sheet.py out.jpg before_dir after_dir [names...]     pairs, before on the left
  python3 sheet.py out.jpg dir [names...]                      a grid of one set
  COLS=2 W=1920"""
import os, sys
from PIL import Image, ImageDraw

out, *rest = sys.argv[1:]
dirs = [d for d in rest[:2] if os.path.isdir(d)]; names = rest[len(dirs):]
names = names or sorted(f[:-4] for f in os.listdir(dirs[-1]) if f.endswith('.jpg'))
W = int(os.environ.get('W', 1920)); k = len(dirs)
cols = int(os.environ.get('COLS', (1 if len(names) <= 3 else 2) if k == 2 else min(4, len(names))))
cw = W // (cols * k); ch = cw * 9 // 16
im = Image.new('RGB', (W, ch * ((len(names) + cols - 1) // cols))); d = ImageDraw.Draw(im)
for i, n in enumerate(names):
    for j, dd in enumerate(dirs):
        x, y = (i % cols * k + j) * cw, i // cols * ch; f = f'{dd}/{n}.jpg'
        if os.path.exists(f):
            t = Image.open(f).convert('RGB'); s = min(cw / t.width, ch / t.height); t = t.resize((max(1, round(t.width * s)), max(1, round(t.height * s))), Image.LANCZOS)
            im.paste(t, (x + (cw - t.width) // 2, y + (ch - t.height) // 2))
        label = n + ((' before', ' after')[j] if k == 2 else '')
        d.rectangle([x, y, x + 8 + 6 * len(label), y + 14], fill=0); d.text((x + 3, y + 1), label, fill=(255, 255, 0))
im.save(out, quality=88); print(out)
