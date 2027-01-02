"""Contact sheet: python sheet.py out.jpg [--cols 3] [--w 640] a.jpg b.jpg ...  (or a directory)"""
import sys, os, glob
from PIL import Image, ImageDraw
a = sys.argv[1:]; out = a.pop(0); cols, w = 3, 640
while a and a[0].startswith('--'):
    k, v = a.pop(0), a.pop(0)
    if k == '--cols': cols = int(v)
    if k == '--w': w = int(v)
fs = [f for x in a for f in (sorted(glob.glob(x + '/*.jpg') + glob.glob(x + '/*.png')) if os.path.isdir(x) else [x])]
ims = [Image.open(f).convert('RGB') for f in fs]; h = int(w * ims[0].height / ims[0].width); cols = min(cols, len(ims))
S = Image.new('RGB', (cols * w, h * ((len(ims) + cols - 1) // cols)))
for i, (f, im) in enumerate(zip(fs, ims)):
    x, y = i % cols * w, i // cols * h; S.paste(im.resize((w, h), Image.LANCZOS), (x, y))
    d = ImageDraw.Draw(S); t = os.path.join(os.path.basename(os.path.dirname(f)), os.path.basename(f)); d.rectangle([x, y, x + 7 * len(t) + 6, y + 14], fill=0); d.text((x + 3, y + 2), t, fill=(255, 255, 0))
S.save(out, quality=88)
