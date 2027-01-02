"""Study the reference frames (never commit them).

  PY=/tmp/bl/env/bin/python
  $PY ref.py sheet OUT.jpg START END [STEP] [--cols 6] [--w 320] [--subs]   contact sheet, optionally with subtitles
  $PY ref.py pick OUT.jpg 120 340 560 ... [--cols 3] [--w 640]              chosen frames
  $PY ref.py cuts START END [THRESH]                                         seconds where the picture changes
  $PY ref.py subs START END                                                  subtitles in that span
  $PY ref.py compare OUT.jpg RENDER FRAME                                    render beside a reference frame
"""
import os, re, sys, glob, textwrap, zipfile, io
import numpy as np
from PIL import Image, ImageDraw, ImageFont

B = os.environ.get('BL_HOME', '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/big-lebowski')
F = os.environ.get('FRAMES', '/tmp/bl/frames')
OFFSET = int(os.environ.get('SUB_OFFSET', '0'))  # script/subtitles-by-second.txt shares the frames' clock


def frame(t):
    n = f'{int(t):06d}.jpg'
    if os.path.exists(f'{F}/{n}'): return Image.open(f'{F}/{n}').convert('RGB')
    a = int(t) // 600 * 600
    z = glob.glob(f'{B}/reference/frames-{a:04d}-*.zip')[0]
    return Image.open(io.BytesIO(zipfile.ZipFile(z).read(n))).convert('RGB')


def subs():
    out = []
    for l in open(f'{B}/script/subtitles-by-second.txt', encoding='utf8'):
        m = re.match(r'(\d+) \[[\d:]+\] (.*)', l)
        if m: out.append((int(m[1]) + OFFSET, m[2]))
    return out


def font(s):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, s)
    return ImageFont.load_default(s)


def sheet(out, ts, cols=6, w=320, step=0):
    h = w * 9 // 16; cap = 44 if step else 0; S = subs() if step else []
    im = Image.new('RGB', (cols * w, ((len(ts) + cols - 1) // cols) * (h + cap)), '#111'); d = ImageDraw.Draw(im); f = font(13)
    for i, t in enumerate(ts):
        x, y = i % cols * w, i // cols * (h + cap)
        im.paste(frame(t).resize((w, h), Image.BILINEAR), (x, y))
        lab = f'{t} {t // 3600}:{t // 60 % 60:02d}:{t % 60:02d}'
        d.rectangle([x, y, x + 9 * len(lab) - 8, y + 16], fill='black'); d.text((x + 2, y + 1), lab, fill='#ff0', font=f)
        if step:
            txt = ' '.join(s for k, s in S if t <= k < t + step)
            d.multiline_text((x + 3, y + h + 1), '\n'.join(textwrap.wrap(txt, w // 7)[:3]), fill='#ddd', font=font(12), spacing=1)
    im.save(out, quality=85)


def small(t): return np.asarray(frame(t).resize((32, 18), Image.BILINEAR), np.float32) / 255


def cuts(a, b, th=.16):
    prev, out = small(a), []
    for t in range(a + 1, b):
        c = small(t); d = float(np.abs(c - prev).mean()); prev = c
        if d > th: out.append((t, round(d, 2)))
    return out


if __name__ == '__main__':
    A = sys.argv[1:]
    def opt(k, d):
        if k in A: i = A.index(k); v = A[i + 1]; del A[i:i + 2]; return int(v)
        return d
    cols, w = opt('--cols', 0), opt('--w', 0); ws = '--subs' in A
    if ws: A.remove('--subs')
    c = A[0]
    if c == 'sheet':
        a, b, st = int(A[2]), int(A[3]), int(A[4]) if len(A) > 4 else 1
        sheet(A[1], list(range(a, b, st)), cols or 6, w or 320, st if ws else 0)
    elif c == 'pick': sheet(A[1], [int(x) for x in A[2:]], cols or 3, w or 640)
    elif c == 'cuts': print(' '.join(str(t) for t, _ in cuts(int(A[1]), int(A[2]), float(A[3]) if len(A) > 3 else .16)))
    elif c == 'subs':
        for t, s in subs():
            if int(A[1]) <= t < int(A[2]): print(t, s)
    elif c == 'compare':
        r = Image.open(A[2]).convert('RGB').resize((960, 540)); im = Image.new('RGB', (1920, 540)); im.paste(frame(int(A[3])).resize((960, 540)), (0, 0)); im.paste(r, (960, 0)); im.save(A[1], quality=85)
