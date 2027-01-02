"""Lays labelled stills out in a grid.  python tools/face/sheet.py out.jpg DIR|files... [--cols 5] [--w 320] [--title T]"""
import sys, os, re, glob, argparse
from PIL import Image, ImageDraw, ImageFont
ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('src', nargs='+'); ap.add_argument('--cols', type=int, default=5); ap.add_argument('--w', type=int, default=320)
ap.add_argument('--title'); ap.add_argument('--order'); ap.add_argument('--q', type=int, default=88); ap.add_argument('--labels')
a = ap.parse_args()
files = []
for s in a.src: files += sorted(glob.glob(os.path.join(s, '*.jpg')), key=(os.path.basename if re.fullmatch(r'\d+\.jpg', os.path.basename((glob.glob(os.path.join(s, '*.jpg')) or ['x'])[0])) else os.path.getmtime)) if os.path.isdir(s) else [s]
if a.order: d = os.path.dirname(files[0]); files = [os.path.join(d, n + '.jpg') for n in a.order.split(',')]
labels = a.labels.split('|') if a.labels else [os.path.basename(f)[:-4].split('_', 1)[-1] if f.split('/')[-1].startswith(('phone_', 'viseme_', 'pose_')) else os.path.basename(f)[:-4] for f in files]
def font(n):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()
im0 = Image.open(files[0]); w = a.w; h = round(im0.height * w / im0.width); rows = -(-len(files) // a.cols); top = 44 if a.title else 0
S = Image.new('RGB', (w * a.cols, h * rows + top), (18, 18, 20)); D = ImageDraw.Draw(S); F = font(max(12, w // 18))
if a.title: D.text((12, 10), a.title, fill=(230, 230, 230), font=font(22))
for i, f in enumerate(files):
    x, y = i % a.cols * w, i // a.cols * h + top
    S.paste(Image.open(f).convert('RGB').resize((w, h), Image.LANCZOS), (x, y))
    if labels[i]:
        bb = D.textbbox((x + 8, y + h - 8), labels[i], font=F, anchor='ls'); D.rectangle((bb[0] - 4, bb[1] - 3, bb[2] + 4, bb[3] + 4), fill=(0, 0, 0)); D.text((x + 8, y + h - 8), labels[i], fill=(240, 240, 240), font=F, anchor='ls')
S.save(a.out, quality=a.q); print(a.out, S.size)
