"""Contact sheet: python3 sheet.py out.jpg cols width files..."""
import sys, os
from PIL import Image, ImageDraw
out, cols, w, fs = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in fs]; h = int(w * ims[0].height / ims[0].width)
S = Image.new('RGB', (cols * w, h * ((len(ims) + cols - 1) // cols))); d = ImageDraw.Draw(S)
for i, (f, im) in enumerate(zip(fs, ims)):
    x, y = (i % cols) * w, (i // cols) * h; S.paste(im.resize((w, h)), (x, y)); d.text((x + 4, y + 3), os.path.basename(f)[:-4], fill='yellow', stroke_width=1, stroke_fill='black')
S.save(out, quality=85)
