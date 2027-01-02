# Contact sheet of stills: python3 sheet.py dir out.jpg [cols] [width]
import sys, glob
from PIL import Image, ImageDraw
fs = sorted(glob.glob(sys.argv[1] + '/*.jpg') + glob.glob(sys.argv[1] + '/*.png'))
cols = int(sys.argv[3]) if len(sys.argv) > 3 else 3
W = int(sys.argv[4]) if len(sys.argv) > 4 else 480
ims = [Image.open(f).convert('RGB') for f in fs]
H = int(W * ims[0].height / ims[0].width)
S = Image.new('RGB', (W * cols, H * ((len(ims) + cols - 1) // cols)))
D = ImageDraw.Draw(S)
for i, (f, im) in enumerate(zip(fs, ims)):
    x, y = (i % cols) * W, (i // cols) * H
    S.paste(im.resize((W, H)), (x, y))
    n = f.split('/')[-1].rsplit('.', 1)[0]
    D.rectangle([x, y, x + 7 * len(n) + 6, y + 13], fill='black'); D.text((x + 3, y + 1), n, fill='yellow')
S.save(sys.argv[2], quality=85)
