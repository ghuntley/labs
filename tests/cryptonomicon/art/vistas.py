# Packs the views rendered by vistas.mjs into assets/vistas.webp, four across.
import sys, glob, os
from PIL import Image, ImageFilter
fs = sorted(glob.glob(sys.argv[1] + '/*.jpg')); W, H = 512, 288
sheet = Image.new('RGB', (W * 4, H * 4))
for i, f in enumerate(fs): sheet.paste(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(.6)), (i % 4 * W, i // 4 * H))
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/cryptonomicon/assets/vistas.webp')
sheet.save(out, quality=80, method=6); print(out, os.path.getsize(out) // 1024, 'K')
