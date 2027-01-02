"""Side-by-side comparison sheets for bench.mjs output. Keep them out of the repo: they hold film frames.

  sheet.py OUT.jpg --cols film,before=DIR,after=DIR [--only regex] [--w 480] [--per 8] [--stats]
Writes OUT.jpg, or OUT-1.jpg, OUT-2.jpg ... when there are more than --per rows.
--stats prints exposure figures (median, 10th and 90th percentile luma, saturation) per column.
"""
import os, re, sys, json, argparse
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ref import frame, font

ap = argparse.ArgumentParser()
ap.add_argument('out'); ap.add_argument('--cols', required=True); ap.add_argument('--only'); ap.add_argument('--w', type=int, default=480)
ap.add_argument('--per', type=int, default=8); ap.add_argument('--stats', action='store_true')
A = ap.parse_args()
cols = [(c.split('=', 1) + [None])[:2] for c in A.cols.split(',')]
refs, names = {}, []
here = os.path.dirname(os.path.abspath(__file__))
for s in json.load(open(os.path.join(here, '../bench/shots.json'))): refs[s['name']] = s.get('ref')
for _, d in reversed(cols):
    if not d: continue
    if os.path.exists(f'{d}/refs.json'): refs.update({k: v for k, v in json.load(open(f'{d}/refs.json')).items() if v is not None})
    if not names:
        names = [s['name'] for s in json.load(open(f'{d}/shots.json'))] if os.path.exists(f'{d}/shots.json') else sorted(f[:-4] for f in os.listdir(d) if f.endswith('.jpg') and f != 'sheet.jpg')
if A.only: names = [n for n in names if re.search(A.only, n)]
W, H = A.w, A.w * 9 // 16


def get(d, n):
    if d is None: return frame(refs[n]) if refs.get(n) is not None else None
    p = f'{d}/{n}.jpg'
    return Image.open(p).convert('RGB') if os.path.exists(p) else None


def stats(im):
    a = np.asarray(im.resize((160, 90)), np.float32)
    l = a @ [.2126, .7152, .0722]; mx, mn = a.max(2), a.min(2)
    return [*np.percentile(l, [50, 10, 90]), float(((mx - mn) / np.maximum(mx, 1)).mean() * 100)]


f = font(14); acc = {c: [] for c, _ in cols}
pages = [names[i:i + A.per] for i in range(0, len(names), A.per)]
for pi, page in enumerate(pages):
    sheet = Image.new('RGB', (W * len(cols), H * len(page)), '#111'); dr = ImageDraw.Draw(sheet)
    for r, n in enumerate(page):
        row = []
        for c, (label, d) in enumerate(cols):
            im = get(d, n)
            if im is None: continue
            st = stats(im); acc[label].append(st); row.append(f'{label} {st[0]:.0f}/{st[1]:.0f}/{st[2]:.0f} s{st[3]:.0f}')
            sheet.paste(im.resize((W, H), Image.LANCZOS), (c * W, r * H))
            t = f'{n} {label}' + (f' {refs[n]}' if d is None else '') + f'  L{st[0]:.0f}'
            dr.rectangle([c * W, r * H, c * W + 8 * len(t) + 6, r * H + 18], fill='black'); dr.text((c * W + 3, r * H + 1), t, fill='#ff0', font=f)
        if A.stats: print(f'{n:16s}', ' | '.join(row))
    o = A.out if len(pages) == 1 else re.sub(r'(\.\w+)$', rf'-{pi + 1}\1', A.out)
    sheet.save(o, quality=85); print(o)
if A.stats:
    for c, v in acc.items():
        if v: m = np.mean(v, 0); print(f'MEAN {c}: median {m[0]:.0f} p10 {m[1]:.0f} p90 {m[2]:.0f} sat {m[3]:.0f}')
