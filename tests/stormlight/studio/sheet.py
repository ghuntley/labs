"""Contact sheets of captured shots.
  python sheet.py DIR OUT [cols] [per]            labelled sheets OUT0.jpg, OUT1.jpg, ...
  python sheet.py --cmp BEFORE AFTER OUT [per] [names]   before on the left, after on the right
"""
import sys, os, json, glob
from PIL import Image, ImageDraw

def names(d):
    f = f'{d}/stats.json'
    return json.load(open(f)) if os.path.exists(f) else {os.path.basename(p)[:-4]: {} for p in sorted(glob.glob(f'{d}/*.jpg'))}
def label(D, x, y, t): D.text((x + 5, y + 4), t, fill=(255, 255, 0), stroke_width=2, stroke_fill=0)
def tag(k, s): return f"{k} {s.get('env', '')} {s.get('mood', '')} {s.get('mean', '')}/{s.get('p5', '')}/{s.get('p95', '')}"

a = sys.argv[1:]
if a[0] == '--cmp':
    A, B, out = a[1:4]; per = int(a[4]) if len(a) > 4 else 3; SA, SB = names(A), names(B)
    ks = [k for k in SB if os.path.exists(f'{A}/{k}.jpg') and (len(a) < 6 or any(k.startswith(o) for o in a[5].split(',')))]
    w, h = 720, 405
    for n in range(0, len(ks), per):
        g = ks[n:n + per]; I = Image.new('RGB', (w * 2, h * len(g))); D = ImageDraw.Draw(I)
        for i, k in enumerate(g):
            for j, (d, S) in enumerate(((A, SA), (B, SB))):
                I.paste(Image.open(f'{d}/{k}.jpg').convert('RGB').resize((w, h), Image.LANCZOS), (j * w, i * h)); label(D, j * w, i * h, ('after ' if j else 'before ') + tag(k, S.get(k, {})))
        I.save(f'{out}{n // per}.jpg', quality=88); print(f'{out}{n // per}.jpg')
else:
    d, out = a[:2]; C = int(a[2]) if len(a) > 2 else 3; per = int(a[3]) if len(a) > 3 else 9; S = names(d); ks = list(S); w = 1600 // C; h = w * 9 // 16
    for n in range(0, len(ks), per):
        g = ks[n:n + per]; I = Image.new('RGB', (w * C, h * ((len(g) + C - 1) // C))); D = ImageDraw.Draw(I)
        for i, k in enumerate(g):
            x, y = (i % C) * w, (i // C) * h; I.paste(Image.open(f'{d}/{k}.jpg').convert('RGB').resize((w, h), Image.LANCZOS), (x, y)); label(D, x, y, tag(k, S[k]))
        I.save(f'{out}{n // per}.jpg', quality=88); print(f'{out}{n // per}.jpg')
