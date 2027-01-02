import sys, glob
from PIL import Image, ImageDraw
fs = sorted(glob.glob(sys.argv[1] + '/*.png')); n = 4; s = 320
W = Image.new('RGB', (n * s, s * ((len(fs) + n - 1) // n)))
for i, f in enumerate(fs):
    W.paste(Image.open(f).convert('RGB').resize((s, s)), ((i % n) * s, (i // n) * s)); ImageDraw.Draw(W).text(((i % n) * s + 4, (i // n) * s + 4), f.split('/')[-1], fill='yellow')
W.save(sys.argv[2])
