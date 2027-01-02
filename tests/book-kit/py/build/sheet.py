"""Contact sheets and side-by-side comparisons for review.

    python -m build.sheet props <dir from tools/build/sheet.mjs> out.jpg
    python -m build.sheet compare out.jpg a.jpg b.jpg ... [--labels A,B] [--cols 2]
"""
import sys, os, json, argparse
from PIL import Image, ImageDraw, ImageFont


def _font(n):
    try: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
    except OSError: return ImageFont.load_default()


def tile(files, labels, out, cols=6, w=256, h=None):
    ims = [Image.open(f).convert('RGB') for f in files]
    h = h or round(w * ims[0].height / ims[0].width); rows = (len(ims) + cols - 1) // cols
    S = Image.new('RGB', (cols * w, rows * h), (20, 20, 20)); d = ImageDraw.Draw(S); F = _font(max(11, w // 40))
    for i, (im, l) in enumerate(zip(ims, labels)):
        k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        x, y = (im.width - w) // 2, (im.height - h) // 2; X, Y = (i % cols) * w, (i // cols) * h
        S.paste(im.crop((x, y, x + w, y + h)), (X, Y))
        if l:
            b = d.textbbox((X + 6, Y + 4), l, font=F); d.rectangle((b[0] - 3, b[1] - 2, b[2] + 3, b[3] + 2), fill=(0, 0, 0)); d.text((X + 6, Y + 4), l, font=F, fill=(235, 235, 235))
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True); S.save(out, quality=88); return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('args', nargs='+'); ap.add_argument('--cols', type=int); ap.add_argument('--w', type=int); ap.add_argument('--labels')
    a = ap.parse_args()
    if a.cmd == 'props':
        d, out = a.args; ids = json.load(open(f'{d}/ids.json'))
        tile([f'{d}/{i}.jpg' for i in ids], ids, out, a.cols or 6, a.w or 256)
    else:
        out, *fs = a.args; tile(fs, a.labels.split(',') if a.labels else [''] * len(fs), out, a.cols or 2, a.w or 800)
