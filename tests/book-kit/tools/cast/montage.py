"""Lays images out in a labelled grid.  montage.py out.jpg cols [--w 512] [--title text] img[=label] ..."""
import sys, os, glob
from PIL import Image, ImageDraw, ImageFont


def font(n):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'] + glob.glob('/usr/share/fonts/**/*.ttf', recursive=True)[:1]:
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default(n)


def montage(items, out, cols, w=None, title=None, q=90):
    ims = [Image.open(p).convert('RGB') if isinstance(p, str) else p for p, _ in items]
    w = w or ims[0].width; h = round(ims[0].height * w / ims[0].width)
    rows = (len(ims) + cols - 1) // cols; top = 44 if title else 0
    S = Image.new('RGB', (cols * w, rows * h + top), (16, 16, 16)); d = ImageDraw.Draw(S, 'RGBA')
    if title: d.text((12, 10), title, fill=(235, 235, 235), font=font(22))
    f = font(max(13, w // 30))
    for i, (im, (_, lab)) in enumerate(zip(ims, items)):
        x, y = (i % cols) * w, (i // cols) * h + top
        S.paste(im.resize((w, h), Image.LANCZOS), (x, y))
        if lab:
            bb = d.textbbox((x + 8, y + 6), lab, font=f); d.rectangle((bb[0] - 5, bb[1] - 4, bb[2] + 5, bb[3] + 4), fill=(0, 0, 0, 150))
            d.text((x + 8, y + 6), lab, fill=(255, 255, 255), font=f)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True); S.save(out, quality=q)
    return out


if __name__ == '__main__':
    a = sys.argv[1:]; out, cols = a[0], int(a[1]); a = a[2:]; kw = {}
    while a and a[0].startswith('--'): k = a.pop(0)[2:]; kw[k] = a.pop(0)
    if 'w' in kw: kw['w'] = int(kw['w'])
    montage([(s.split('=', 1) + [''])[:2] for s in a], out, cols, **kw)
