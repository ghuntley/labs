"""Contact sheets in the order of the fixed shot list.  sheet.py out.jpg dir [--cols 6] [--w 400] [--vs olddir] [names...]"""
import sys, os, re
from PIL import Image, ImageDraw
a = sys.argv[1:]; out, d = a.pop(0), a.pop(0); o = {'--cols': '6', '--w': '400', '--vs': ''}
while a and a[0] in o: k = a.pop(0); o[k] = a.pop(0)
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../harness/props.js')).read()
order = re.findall(r"^  (\w+): \{ bench", src, re.M); have = [f[:-4] for f in sorted(os.listdir(d)) if f.endswith('.jpg')]
names = a or ([n for n in order if n in have] + [n for n in have if n not in order])
cols, w = int(o['--cols']), int(o['--w']); im0 = Image.open(f'{d}/{names[0]}.jpg'); h = w * im0.height // im0.width
cells = [(f'{x}/{n}.jpg', (('before ' if x == o['--vs'] else 'after ') if o['--vs'] else '') + n) for n in names for x in ([o['--vs'], d] if o['--vs'] else [d])]
S = Image.new('RGB', (cols * w, h * ((len(cells) + cols - 1) // cols)))
for i, (f, t) in enumerate(cells):
    x, y = i % cols * w, i // cols * h; S.paste(Image.open(f).convert('RGB').resize((w, h), Image.LANCZOS), (x, y))
    g = ImageDraw.Draw(S); g.rectangle([x, y, x + 6 * len(t) + 8, y + 13], fill=0); g.text((x + 4, y + 1), t, fill=(255, 230, 120))
S.save(out, quality=86)
