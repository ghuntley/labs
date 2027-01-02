"""python3 tests/dark-city/fx/sheet.py out.jpg cols a.png b.png ...  (or a directory)"""
import sys, os, glob
from PIL import Image, ImageDraw
out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
if len(files) == 1 and os.path.isdir(files[0]): files = sorted((glob.glob(files[0] + '/*.png') + glob.glob(files[0] + '/*.jpg')), key=os.path.getmtime)
W = int(os.environ.get('W', 1800)) // cols
im0 = Image.open(files[0]); H = W * im0.height // im0.width
sheet = Image.new('RGB', (W * cols, H * ((len(files) + cols - 1) // cols)))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    x, y = (i % cols) * W, (i // cols) * H
    sheet.paste(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS), (x, y))
    n = os.path.basename(f)[:-4]; d.rectangle([x, y, x + 7 * len(n) + 6, y + 13], fill=0); d.text((x + 3, y + 1), n, fill=(255, 255, 0))
sheet.save(out, quality=88)
