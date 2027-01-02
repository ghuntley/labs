"""Lays out frames from studio.mjs or the bench.
  python3 strips.py out.jpg DIR[,DIR2] [--only regex] [--w 320] [--cols N]
One row per item (and per directory). With --cols, single frames are packed into a grid."""
import argparse, glob, json, os, re
from PIL import Image, ImageDraw
ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('dirs'); ap.add_argument('--only'); ap.add_argument('--w', type=int, default=320)
ap.add_argument('--cols', type=int); ap.add_argument('--crop', help='x0,y0,x1,y1 as fractions')
A = ap.parse_args()
dirs = A.dirs.split(',')


def frames(d):
    F = {}
    for f in glob.glob(d + '/*.jpg'):
        m = re.match(r'(.+)-s?(\d+)\.jpg$', os.path.basename(f))
        if m and (not A.only or re.search(A.only, m[1])): F.setdefault(m[1], []).append((int(m[2]), f))
    return {k: [f for _, f in sorted(v)] for k, v in sorted(F.items())}


def notes(d):
    p = d + '/notes.json'; return json.load(open(p)) if os.path.exists(p) else {}


def cell(f, label):
    im = Image.open(f).convert('RGB')
    if A.crop:
        c = [float(v) for v in A.crop.split(',')]; im = im.crop((int(c[0] * im.width), int(c[1] * im.height), int(c[2] * im.width), int(c[3] * im.height)))
    im = im.resize((A.w, round(A.w * im.height / im.width)), Image.LANCZOS)
    if label:
        d = ImageDraw.Draw(im); d.rectangle([0, 0, 6 * len(label) + 6, 13], fill=0); d.text((3, 1), label, fill=(255, 255, 0))
    return im


D = [(frames(d), notes(d), os.path.basename(d.rstrip('/'))) for d in dirs]
ids = list(dict.fromkeys(k for F, _, _ in D for k in F))
rows = []
if A.cols:
    cells = [cell(F[k][0], (f'{n} ' if len(D) > 1 else '') + k) for k in ids for F, _, n in D if k in F]
    rows = [cells[i:i + A.cols] for i in range(0, len(cells), A.cols)]
else:
    for k in ids:
        for F, N, n in D:
            if k in F: rows.append([cell(f, ((f'{n} ' if len(D) > 1 else '') + k + ' ' if i == 0 else '') + N.get(os.path.basename(f)[:-4], '')) for i, f in enumerate(F[k])])
W, H = rows[0][0].size
g = Image.new('RGB', (W * max(map(len, rows)), H * len(rows)))
for r, row in enumerate(rows):
    for c, im in enumerate(row): g.paste(im, (c * W, r * H))
g.save(A.out, quality=88); print(A.out, g.size)
