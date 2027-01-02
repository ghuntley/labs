"""Contact sheets and before/after comparisons of bench captures.
  python3 sheet.py grid <dir> <out.jpg> [cols] [width] [regex]
  python3 sheet.py pair <before> <after> <out.jpg> [width] [regex] [pairs-per-row]
  python3 sheet.py stats <dir>          exposure numbers per shot
"""
import sys, os, re, glob
from PIL import Image, ImageDraw, ImageStat


def files(d, rx='.'):
    return [f for f in sorted(glob.glob(os.path.join(d, '*.jpg'))) if re.search(rx, os.path.basename(f))]


def load(f, w):
    i = Image.open(f).convert('RGB')
    h = int(i.height * w / i.width)
    if h > w * 0.75:  # tall shots fit the same cell
        h = int(w * 9 / 16); j = i.resize((int(i.width * h / i.height), h), Image.LANCZOS)
        c = Image.new('RGB', (w, h)); c.paste(j, ((w - j.width) // 2, 0)); return c
    return i.resize((w, h), Image.LANCZOS)


def label(d, x, y, t):
    d.rectangle([x, y, x + 7 * len(t) + 8, y + 15], fill=(0, 0, 0)); d.text((x + 4, y + 2), t, fill=(255, 230, 120))


def grid(cells, cols, w, out):
    h = max(c[1].height for c in cells); rows = (len(cells) + cols - 1) // cols
    S = Image.new('RGB', (cols * w, rows * h)); d = ImageDraw.Draw(S)
    for k, (t, i) in enumerate(cells):
        x, y = k % cols * w, k // cols * h; S.paste(i, (x, y)); label(d, x, y, t)
    S.save(out, quality=86); print(out)


def name(f): return os.path.basename(f)[:-4]


a = sys.argv[1:]
if a[0] == 'grid':
    cols = int(a[3]) if len(a) > 3 else 4; w = int(a[4]) if len(a) > 4 else 480
    grid([(name(f), load(f, w)) for f in files(a[1], a[5] if len(a) > 5 else '.')], cols, w, a[2])
elif a[0] == 'pair':
    w = int(a[4]) if len(a) > 4 else 640; per = int(a[6]) if len(a) > 6 else 1; cells = []
    for f in files(a[2], a[5] if len(a) > 5 else '.'):
        b = os.path.join(a[1], os.path.basename(f))
        if os.path.exists(b): cells += [(name(f) + ' before', load(b, w)), (name(f) + ' after', load(f, w))]
    grid(cells, 2 * per, w, a[3])
elif a[0] == 'stats':
    for f in files(a[1]):
        i = Image.open(f).convert('L'); hst = i.histogram(); n = sum(hst)
        def pct(p):
            s = 0
            for v, c in enumerate(hst):
                s += c
                if s >= p * n: return v
        p10, p50, p90, p99 = pct(.1), pct(.5), pct(.9), pct(.99)
        sat = ImageStat.Stat(Image.open(f).convert('HSV')).mean[1]
        flag = ' CRUSHED' if p90 < 40 else ' WASHED' if p10 > 70 else ' BLOWN' if sum(hst[250:]) > .05 * n else ' FLAT' if p90 - p10 < 30 else ''
        print(f'{name(f):18} p10 {p10:3} p50 {p50:3} p90 {p90:3} p99 {p99:3} sat {sat:3.0f}{flag}')
