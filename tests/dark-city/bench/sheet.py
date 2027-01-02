#!/usr/bin/env python3
"""Side-by-side sheets of benchmark shots and their film frames, with measured brightness and colour.

  sheet.py out.jpg --cols film,before=/path/before,after=/path/after [--tag act1,face] [--only regex]
           [--w 480] [--rows 6] [--lift 1.0] [--list shots.json] [--quiet]

Film frames are read from $DC_REF (default /tmp/dcref), filled on demand from the reference archive.
--lift 0.7 raises the shadows of every column alike, to inspect detail. Numbers are always measured on the originals.
The last lines summarise the medians over all shots shown.
"""
import argparse, glob, io, json, os, re, statistics, zipfile
from PIL import Image, ImageDraw, ImageStat

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.environ.get('DC_REF_ZIP', '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/dark-city/reference')
CACHE = os.environ.get('DC_REF', '/tmp/dcref')
_z = {}

def frame(s):
    s = int(s); p = f'{CACHE}/{s:06d}.jpg'
    if not os.path.exists(p):
        a = s // 600 * 600
        if a not in _z:
            z = zipfile.ZipFile(glob.glob(f'{REF}/frames-{a:04d}-*.zip')[0]); _z[a] = (z, sorted(n for n in z.namelist() if n.endswith('.jpg')))
        z, n = _z[a]; os.makedirs(CACHE, exist_ok=True)
        with open(p, 'wb') as f: f.write(z.read(n[s - a]))
    return Image.open(p).convert('RGB')

def stats(im):
    im = im.convert('RGB').resize((160, 80)); r, g, b = ImageStat.Stat(im).mean
    h = im.convert('L').histogram(); n = sum(h)
    def q(f):
        c = 0
        for i, v in enumerate(h):
            c += v
            if c >= f * n: return i
        return 255
    return dict(p10=q(.1), p50=q(.5), p90=q(.9), p99=q(.99), rg=r / max(g, 1), bg=b / max(g, 1), sat=ImageStat.Stat(im.convert('HSV')).mean[1] / 255)

def fmt(s): return f"p10 {s['p10']:3.0f} p50 {s['p50']:3.0f} p90 {s['p90']:3.0f} p99 {s['p99']:3.0f}  R/G {s['rg']:.2f} B/G {s['bg']:.2f} sat {s['sat']:.2f}"

def find(d, i):
    for e in ('.jpg', '.png', '.webp'):
        if os.path.exists(f'{d}/{i}{e}'): return f'{d}/{i}{e}'

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--cols', default='film')
    ap.add_argument('--only'); ap.add_argument('--tag'); ap.add_argument('--w', type=int, default=480); ap.add_argument('--rows', type=int, default=6)
    ap.add_argument('--lift', type=float, default=1.0); ap.add_argument('--list', default=os.path.join(HERE, 'shots.json')); ap.add_argument('--quiet', action='store_true')
    A = ap.parse_args()
    cols = [(c.split('=')[0], c.split('=', 1)[1] if '=' in c else None) for c in A.cols.split(',')]
    L = json.load(open(A.list))
    if A.only: L = [s for s in L if re.search(A.only, s['id'])]
    if A.tag: L = [s for s in L if any(x in (s.get('act'), s.get('ch'), s.get('set'), *s.get('tags', [])) for x in A.tag.split(','))]
    dirs = [d for _, d in cols if d]
    if dirs: L = [s for s in L if find(dirs[-1], s['id'])]
    W = A.w; H = W * 9 // 16; acc = {c: [] for c, _ in cols}
    lut = [int(255 * (v / 255) ** A.lift) for v in range(256)] * 3
    for k in range(0, len(L), A.rows):
        part = L[k:k + A.rows]; g = Image.new('RGB', (W * len(cols), H * len(part))); d = ImageDraw.Draw(g)
        for r, s in enumerate(part):
            for c, (name, path) in enumerate(cols):
                if path is None:
                    if s.get('ref') is None: continue
                    im = frame(s['ref']); label = f"film {s['ref']}s"
                else:
                    f = find(path, s['id'])
                    if not f: continue
                    im = Image.open(f).convert('RGB'); label = f"{name} {s['id']}"
                st = stats(im); acc[name].append(st)
                if not A.quiet: print(f"{s['id']:20s} {name:8s} {fmt(st)}")
                if A.lift != 1: im = im.point(lut)
                sc = min(W / im.width, H / im.height); im = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.LANCZOS)
                x, y = c * W, r * H; g.paste(im, (x + (W - im.width) // 2, y + (H - im.height) // 2))
                d.rectangle([x, y, x + 6 * len(label) + 6, y + 13], fill=0); d.text((x + 3, y + 1), label, fill=(255, 255, 0))
        o = A.out if len(L) <= A.rows else re.sub(r'(\.\w+)$', rf'-{k // A.rows + 1}\1', A.out)
        g.save(o, quality=86); print(o)
    for name, v in acc.items():
        if v: print(f"{'median of ' + str(len(v)):20s} {name:8s} {fmt({k: statistics.median(x[k] for x in v) for k in v[0]})}")

if __name__ == '__main__': main()
