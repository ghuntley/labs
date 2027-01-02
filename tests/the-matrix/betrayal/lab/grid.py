#!/usr/bin/env python3
"""Contact sheet: grid.py out.jpg cols width img... (labels are file names)."""
import sys, os
from PIL import Image, ImageDraw
out, cols, w, *fs = sys.argv[1:]; cols, w = int(cols), int(w)
ims = [Image.open(f).convert('RGB') for f in fs]; h = round(w * ims[0].height / ims[0].width)
S = Image.new('RGB', (cols * w, (len(ims) + cols - 1) // cols * h)); d = ImageDraw.Draw(S)
for i, (f, im) in enumerate(zip(fs, ims)):
    x, y = i % cols * w, i // cols * h; S.paste(im.resize((w, h), Image.LANCZOS), (x, y)); t = os.path.basename(f).rsplit('.', 1)[0]
    d.rectangle([x, y, x + 6 * len(t) + 6, y + 13], fill=0); d.text((x + 3, y + 1), t, fill=(255, 255, 0))
S.save(out, quality=88)
