"""Before and after strips from reel.mjs --dir, each pair beside a film frame. Keep the output out of the repo.

  compare.py OUT.jpg BEFORE_DIR AFTER_DIR name[=filmshot|filmsecond] ... [--n 6] [--w 180] [--crop 0.1]
"""
import os, sys, glob, json, argparse
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, '../tools'))
from ref import frame, font

ap = argparse.ArgumentParser()
ap.add_argument('out'); ap.add_argument('before'); ap.add_argument('after'); ap.add_argument('names', nargs='+')
ap.add_argument('--n', type=int, default=6); ap.add_argument('--w', type=int, default=180); ap.add_argument('--crop', type=float, default=0.08)
A = ap.parse_args()
refs = {s['name']: s.get('ref') for s in json.load(open(os.path.join(here, '../bench/shots.json')))}


def strip(d, n):
    fs = sorted(glob.glob(f'{d}/{n}-[0-9][0-9].jpg'))
    if len(fs) > A.n: fs = [fs[round(i * (len(fs) - 1) / (A.n - 1))] for i in range(A.n)]
    out = []
    for f in fs:
        im = Image.open(f).convert('RGB'); w, h = im.size; c = A.crop
        im = im.crop((int(w * c), int(h * c), int(w * (1 - c)), int(h * (1 - c * 0.5))))
        out.append(im.resize((A.w, int(A.w * im.height / im.width)), Image.LANCZOS))
    return out


rows = []
for spec in A.names:
    n, _, r = spec.partition('=')
    rows.append((n, float(r) if r.replace('.', '').isdigit() else refs.get(r), strip(A.before, n), strip(A.after, n)))
H = rows[0][3][0].height; FW = int(H * 1.25 * 16 / 9) if any(r[1] for r in rows) else 0
sheet = Image.new('RGB', (FW + A.w * A.n, H * 2 * len(rows) + 6 * len(rows)), (16, 16, 16)); d = ImageDraw.Draw(sheet)
F = font(15)


def tag(x, y, t, col=(255, 255, 255)):
    d.rectangle([x, y, x + 9 * len(t) + 8, y + 20], fill=(0, 0, 0)); d.text((x + 4, y + 2), t, fill=col, font=F)


for j, (n, r, b, a) in enumerate(rows):
    y = j * (H * 2 + 6)
    if r is not None:
        im = frame(r).convert('RGB'); im = im.resize((FW, FW * 9 // 16), Image.LANCZOS); sheet.paste(im, (0, y + (2 * H - im.height) // 2))
        tag(0, y + (2 * H - im.height) // 2, 'film')
    d.text((8, y + 8), n, fill=(255, 255, 255), font=F)
    for k, (lab, S, col) in enumerate((('before', b, (255, 170, 120)), ('after', a, (140, 230, 150)))):
        for i, im in enumerate(S): sheet.paste(im, (FW + i * A.w, y + k * H))
        tag(FW, y + k * H, lab if FW else f'{n} {lab}', col)
sheet.save(A.out, quality=85)
